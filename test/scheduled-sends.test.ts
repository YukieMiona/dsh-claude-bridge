import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SCHEDULED_SEND_MAX_PER_SESSION, SCHEDULED_SEND_STALE_MS, SCHEDULED_SEND_WAKE_ATTEMPTS, SCHEDULED_SEND_WAKE_RETRY_MS, ScheduledSendStore, scheduledSendWaker, type ScheduledSendDelivery } from '../src/scheduled-sends.ts'

const roots: string[] = []
const stores: ScheduledSendStore[] = []
afterEach(async () => {
  await Promise.all(stores.splice(0).map(store => store.flushed()))
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

async function harness(live = true) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-claude-sends-'))
  roots.push(root)
  const file = join(root, 'nested', 'scheduled-sends.json')
  const state = { now: 1_000_000, live }
  const delivered: Array<{ sessionId: string; text: string; automatic?: true }> = []
  const make = () => {
    const store = new ScheduledSendStore({
      file,
      now: () => state.now,
      deliver: (sessionId, text, automatic): ScheduledSendDelivery => {
        if (!state.live) return 'unavailable'
        delivered.push({ sessionId, text, ...(automatic ? { automatic } : {}) })
        return 'sent'
      },
    })
    stores.push(store)
    return store
  }
  return { file, state, delivered, make, store: make() }
}

describe('scheduled sends', () => {
  it('sends a message once when it is due and forgets it', async () => {
    const h = await harness()
    h.store.add('s1', '  run the tests  ', h.state.now + 60_000)
    expect(h.store.tick()).toBe(0)
    h.state.now += 60_000
    expect(h.store.tick()).toBe(1)
    expect(h.delivered).toEqual([{ sessionId: 's1', text: 'run the tests' }])
    expect(h.store.list('s1')).toEqual([])
    expect(h.store.tick()).toBe(0)
  })

  it('still knows after a restart which send is automatic', async () => {
    const h = await harness()
    h.store.add('s1', 'from a script', h.state.now, undefined, true)
    h.store.add('s1', 'from the owner', h.state.now)
    await h.store.flushed()
    const restarted = h.make()
    await restarted.load()
    expect(restarted.tick()).toBe(2)
    expect(h.delivered).toEqual([{ sessionId: 's1', text: 'from a script', automatic: true }, { sessionId: 's1', text: 'from the owner' }])
  })

  it('keeps a repeating send and folds missed occurrences into one', async () => {
    const h = await harness()
    h.store.add('s1', 'status?', h.state.now + 60_000, 3_600_000)
    h.state.now += 60_000 + 3 * 3_600_000 + 5_000
    expect(h.store.tick()).toBe(1)
    expect(h.delivered).toHaveLength(1)
    const [next] = h.store.list('s1')
    expect(next?.at).toBe(1_000_000 + 60_000 + 4 * 3_600_000)
    expect(h.store.tick()).toBe(0)
  })

  it('holds a due message until the session has a live agent, and drops a one-off left too long', async () => {
    const h = await harness(false)
    h.store.add('s1', 'hello', h.state.now + 1_000)
    h.state.now += 2_000
    expect(h.store.tick()).toBe(0)
    expect(h.store.list('s1')).toMatchObject([{ text: 'hello', waiting: true }])
    h.state.live = true
    expect(h.store.tick()).toBe(1)
    expect(h.store.list('s1')).toEqual([])

    h.state.live = false
    h.store.add('s1', 'stale', h.state.now + 1_000)
    h.state.now += SCHEDULED_SEND_STALE_MS + 2_000
    h.store.tick()
    expect(h.store.list('s1')).toEqual([])
  })

  it('survives a restart, and cancels only within the owning session', async () => {
    const h = await harness()
    const kept = h.store.add('s1', 'later', h.state.now + 60_000)
    const other = h.store.add('s2', 'other', h.state.now + 60_000)
    if (typeof kept === 'string' || typeof other === 'string') throw new Error('add failed')
    await h.store.flushed()
    expect(JSON.parse(await readFile(h.file, 'utf8'))).toMatchObject({ version: 1, sends: [{ text: 'later' }, { text: 'other' }] })

    const restarted = h.make()
    await restarted.load()
    expect(restarted.list('s1')).toMatchObject([{ id: kept.id, text: 'later' }])
    expect(restarted.cancel('s1', other.id)).toBe(false)
    expect(restarted.cancel('s2', other.id)).toBe(true)
    expect(restarted.list('s2')).toEqual([])
  })

  it('refuses empty text, far-off times, too-short repeats and a full session', async () => {
    const h = await harness()
    expect(h.store.add('s1', '   ', h.state.now)).toBe('invalid')
    expect(h.store.add('s1', 'x', h.state.now + 400 * 24 * 3_600_000)).toBe('invalid')
    expect(h.store.add('s1', 'x', h.state.now, 1_000)).toBe('invalid')
    for (let index = 0; index < SCHEDULED_SEND_MAX_PER_SESSION; index += 1) expect(typeof h.store.add('s1', `m${index}`, h.state.now + 60_000)).toBe('object')
    expect(h.store.add('s1', 'one more', h.state.now + 60_000)).toBe('full')
    expect(typeof h.store.add('s2', 'elsewhere', h.state.now + 60_000)).toBe('object')
  })

  it('treats a damaged file as empty', async () => {
    const h = await harness()
    h.store.add('s1', 'x', h.state.now + 60_000)
    await h.store.flushed()
    await writeFile(h.file, '{ not json')
    const restarted = h.make()
    await restarted.load()
    expect(restarted.list('s1')).toEqual([])
  })
})

describe('scheduledSendWaker', () => {
  const settle = () => new Promise(resolve => setTimeout(resolve, 0))
  function waker(results: Array<'ok' | 'fail'>) {
    const state = { now: 0, resumes: 0, cancelled: [] as string[], warnings: [] as string[] }
    const wake = scheduledSendWaker({
      resume: async () => {
        state.resumes += 1
        if ((results.shift() ?? 'ok') === 'fail') throw new Error('no such session')
      },
      cancelAll: sessionId => { state.cancelled.push(sessionId) },
      warn: message => { state.warnings.push(message) },
      now: () => state.now,
    })
    return { state, wake }
  }

  it('resumes once per retry window, not on every tick', async () => {
    const { state, wake } = waker(['fail', 'fail'])
    wake('s1')
    await settle()
    wake('s1')
    state.now += SCHEDULED_SEND_WAKE_RETRY_MS - 1
    wake('s1')
    await settle()
    expect(state.resumes).toBe(1)
    state.now += 1
    wake('s1')
    await settle()
    expect(state.resumes).toBe(2)
    expect(state.cancelled).toEqual([])
  })

  it('cancels the sends of a session that cannot be resumed', async () => {
    const { state, wake } = waker(Array.from({ length: SCHEDULED_SEND_WAKE_ATTEMPTS }, () => 'fail' as const))
    for (let attempt = 0; attempt < SCHEDULED_SEND_WAKE_ATTEMPTS; attempt += 1) {
      wake('gone')
      await settle()
      state.now += SCHEDULED_SEND_WAKE_RETRY_MS
    }
    expect(state.cancelled).toEqual(['gone'])
    expect(state.warnings.at(-1)).toContain('cancelled the scheduled sends of gone')
  })

  it('forgets a session once it resumed', async () => {
    const { state, wake } = waker(['fail', 'ok', 'fail', 'fail'])
    wake('s1')
    await settle()
    state.now += SCHEDULED_SEND_WAKE_RETRY_MS
    wake('s1')
    await settle()
    // The success reset the count: two more failures stay under the limit.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      state.now += SCHEDULED_SEND_WAKE_RETRY_MS
      wake('s1')
      await settle()
    }
    expect(state.resumes).toBe(4)
    expect(state.cancelled).toEqual([])
  })
})
