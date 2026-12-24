import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, readdir, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { ClaudeSidecarRepository, parseClaudeSidecar } from '../src/sidecar.ts'
import { exportSidecars } from '../scripts/export-sidecars-v1.mts'

const probe = vi.hoisted(() => ({
  bytes: 0, historyWrites: 0, failTarget: '', failHistory: false,
  beforeHistoryRead: undefined as (() => Promise<void>) | undefined,
  beforeHeadRead: undefined as (() => Promise<void>) | undefined,
  beforeRename: undefined as ((to: string) => Promise<void> | void) | undefined,
  // Run after the code under test opened a session lock, or renamed or deleted one.
  afterLockOpen: undefined as (() => Promise<void> | void) | undefined,
  afterLockMove: undefined as (() => Promise<void> | void) | undefined,
}))
// Runs a hook once, before the code under test opens a sidecar head by either API.
async function headReadHook(path: unknown) {
  if (!String(path).endsWith('.json')) return
  const once = probe.beforeHeadRead
  probe.beforeHeadRead = undefined
  await once?.()
}
vi.mock('node:fs/promises', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...fs,
    async writeFile(...args: Parameters<typeof fs.writeFile>) {
      await fs.writeFile(...args)
      if (String(args[0]).endsWith('.tmp')) probe.bytes += (await fs.stat(String(args[0]))).size
    },
    async open(...args: Parameters<typeof fs.open>) {
      await headReadHook(args[0])
      const handle = await fs.open(...args)
      if (String(args[0]).endsWith('.lock')) await probe.afterLockOpen?.()
      return handle
    },
    async readFile(...args: Parameters<typeof fs.readFile>) {
      await headReadHook(args[0])
      if (String(args[0]).endsWith('.history')) {
        const once = probe.beforeHistoryRead
        probe.beforeHistoryRead = undefined
        await once?.()
      }
      return fs.readFile(...args)
    },
    async rename(...args: Parameters<typeof fs.rename>) {
      await probe.beforeRename?.(String(args[1]))
      if (String(args[1]).endsWith('.history')) {
        if (probe.failHistory) throw new Error('history failure')
        probe.historyWrites++
      }
      if (args[1] === probe.failTarget) throw new Error('injected rename failure')
      await fs.rename(...args)
      if (String(args[0]).endsWith('.lock')) await probe.afterLockMove?.()
    },
    async rm(...args: Parameters<typeof fs.rm>) {
      await fs.rm(...args)
      if (String(args[0]).endsWith('.lock')) await probe.afterLockMove?.()
    },
    async unlink(...args: Parameters<typeof fs.unlink>) {
      await fs.unlink(...args)
      if (String(args[0]).endsWith('.lock')) await probe.afterLockMove?.()
    },
  }
})

const roots: string[] = []
const id = 'large-session'
const name = `${Buffer.from(id).toString('base64url')}.json`
const row = (ordinal: number, text = 'a'.repeat(960)) => ({
  turn: 1, step: 1, ordinal, kind: 'text' as const, text,
})

async function seed(count = 1024) {
  const root = await mkdtemp(join(tmpdir(), 'sidecar-writes-'))
  roots.push(root)
  const head = join(root, name)
  const activities = Array.from({ length: count }, (_, i) => row(i, count > 1024 ? 'item' : undefined))
  const body = JSON.stringify({ schemaVersion: 1, revision: 20, activities })
  await writeFile(head, body, { mode: 0o600 })
  const open = () => new ClaudeSidecarRepository({ root })
  return { root, head, open, store: open(), bytes: Buffer.byteLength(body) }
}

afterEach(async () => {
  probe.failTarget = ''
  probe.failHistory = false
  probe.beforeHistoryRead = undefined
  probe.beforeHeadRead = undefined
  probe.beforeRename = undefined
  probe.afterLockOpen = undefined
  probe.afterLockMove = undefined
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

it('does not republish the entire history for each awaited activity', async () => {
  const { root, open, store, bytes } = await seed()
  probe.bytes = 0
  for (let i = 0; i < 13; i++) await store.appendActivity(id, row(1024 + i))
  const files = await readdir(root)
  expect(files).toContain(name)
  if (process.platform !== 'win32') {
    for (const file of files) expect((await stat(join(root, file))).mode & 0o777).toBe(0o600)
  }
  const restored = await open().read(id)
  expect(restored.revision).toBe(33)
  expect(restored.activities).toHaveLength(1037)
  expect(restored.activities.at(-1)).toMatchObject(row(1036))
  expect(probe.bytes).toBeGreaterThan(bytes)
  expect(probe.bytes).toBeLessThan(2 * bytes)
  expect(files).toHaveLength(2)
}, 30_000)

it('restores interleaved text, tasks, binding and ordered activity across cold reads', async () => {
  const { store, open, root } = await seed(300)
  await Promise.all([
    store.read(id),
    store.appendActivity(id, row(301)),
    store.appendActivity(id, row(300)),
    store.writeTasks(id, [{ taskId: 'build', description: 'compile', status: 'running' }]),
    store.writeBinding(id, { claudeSessionId: 'session', cwd: '/workspace' }),
  ])
  const reloaded = open()
  expect(await reloaded.read(id)).toEqual(await store.read(id))
  reloaded.appendTranscriptText(id, row(302, 'draft'))
  await reloaded.flushTranscriptText(id)
  await reloaded.writePermissionMode(id, 'plan')
  const next = await open().read(id)
  expect(next.revision).toBe(26)
  expect(next.activities.slice(-3).map(v => v.ordinal)).toEqual([300, 301, 302])
  expect(next.activities.at(-1)?.text).toBe('draft')
  expect(next.permissionMode).toBe('plan')
  expect(next.tasks?.tasks[0]?.taskId).toBe('build')
  expect(next.binding?.cwd).toBe('/workspace')
  expect(await readdir(root)).toHaveLength(2)
})

it('keeps a repeatedly edited earlier ordinal hot and removes discarded rows on rewind', async () => {
  const { store, open, root, bytes } = await seed(300)
  await store.appendActivity(id, row(300))
  await store.appendActivity(id, row(5, 'late result'))
  const reload = open()
  probe.bytes = 0
  await reload.appendActivity(id, row(5, 'edited'))
  await reload.appendActivity(id, row(5, 'final'))
  expect(probe.bytes).toBeLessThan(bytes)
  expect((await open().read(id)).activities[5]?.text).toBe('final')
  await reload.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  expect((await open().read(id)).activities).toEqual([])
  expect(await readdir(root)).toEqual([name])
})

it('does not publish or notify if the new history succeeds but the head rename fails', async () => {
  const { store, open, root, head } = await seed(300)
  const before = await store.appendActivity(id, row(300))
  const files = await readdir(root)
  const committed = await readFile(head, 'utf8')
  const listener = vi.fn()
  store.subscribe(id, listener)
  probe.failTarget = head
  await expect(store.appendActivity(id, row(2, 'changed'))).rejects.toThrow('injected rename failure')
  // The new slot stays unreferenced, because without proof of ownership it can be another writer's commit.
  expect((await readdir(root)).filter(file => !files.includes(file)).map(file => file.endsWith('.history'))).toEqual([true])
  expect(await readFile(head, 'utf8')).toBe(committed)
  expect(listener).not.toHaveBeenCalled()
  expect(await open().read(id)).toEqual(before)
  probe.failTarget = ''
  await store.appendActivity(id, row(301))
  const saved = await open().read(id)
  expect(saved.revision).toBe(before.revision + 1)
  expect(saved.activities[2]?.text).toBe(row(2).text)
  // A late edit rotates the history into the unreferenced slot, so at most two slots exist.
  await store.appendActivity(id, row(3, 'edited'))
  expect((await readdir(root)).filter(file => file.endsWith('.history'))).toHaveLength(1)
  expect((await open().read(id)).activities[3]?.text).toBe('edited')
})

it('rejects missing, corrupt or misdirected history instead of loading a partial session', async () => {
  const { store, open, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  const data = await readFile(path)
  await writeFile(path, '[]')
  const reader = open()
  await expect(reader.read(id)).rejects.toThrow('checksum')
  await rm(path)
  await expect(reader.read(id)).rejects.toMatchObject({ code: 'ENOENT' })
  await writeFile(path, data)
  expect((await reader.read(id)).activities).toHaveLength(301)
  const parsed = JSON.parse(await readFile(head, 'utf8'))
  await writeFile(head, JSON.stringify({ ...parsed, history: '../outside' }))
  await expect(open().read(id)).rejects.toThrow('invalid history digest')
})

it('redacts both files and keeps the history specific to one session', async () => {
  const { store, root, open } = await seed(300)
  await store.appendActivity(id, row(0, 'token=fixture-value'))
  await store.appendActivity(id, row(301, 'token=fixture-value'))
  const files = await readdir(root)
  expect(files).toHaveLength(2)
  for (const file of files) expect(await readFile(join(root, file), 'utf8')).not.toContain('fixture-value')
  await writeFile(join(root, `${Buffer.from('other').toString('base64url')}.json`), await readFile(join(root, name)))
  await expect(open().read('other')).rejects.toMatchObject({ code: 'ENOENT' })
})

it('rolls the history on large text and preserves the exact activity cap after a cold start', async () => {
  const { store, root, open } = await seed(10_000)
  await store.writeBinding(id, { claudeSessionId: 'session', cwd: '/workspace' })
  await store.appendActivity(id, row(10_000))
  const first = await open().read(id)
  expect(first.activities).toHaveLength(9_000)
  expect(first.activities[0]?.ordinal).toBe(1001)
  for (let i = 1; i <= 6; i++) await store.appendActivity(id, row(10_000 + i, 'x'.repeat(60_000)))
  expect(await readdir(root)).toHaveLength(2)
  expect(await open().read(id)).toEqual(await store.read(id))
}, 60_000)

it('exports a complete single-file v1 projection without overwriting either directory', async () => {
  const { store, root, head } = await seed(300)
  const target = await mkdtemp(join(tmpdir(), 'sidecar-export-'))
  roots.push(target)
  const destination = join(target, 'copy')
  const saved = await store.appendActivity(id, row(300))
  const before = await readFile(head, 'utf8')
  expect(await exportSidecars(root, destination)).toBe(1)
  expect(await readdir(destination)).toEqual([name])
  expect(parseClaudeSidecar(JSON.parse(await readFile(join(destination, name), 'utf8')))).toEqual(saved)
  await expect(exportSidecars(root, destination)).rejects.toThrow('Destination exists')
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects a version mismatch instead of silently treating the head as a complete v1 document', async () => {
  const { store, head, open } = await seed(300)
  await store.appendActivity(id, row(300))
  const doc = JSON.parse(await readFile(head, 'utf8'))
  await writeFile(head, JSON.stringify({ ...doc, schemaVersion: 1 }))
  await expect(open().read(id)).rejects.toThrow('invalid sidecar')
})

it.each(['missing', 'changed'])('rejects writes against %s cached history', async mode => {
  const { store, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const before = await readFile(head, 'utf8')
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  if (mode === 'missing') await rm(path)
  else await writeFile(path, '[]')
  await expect(store.appendActivity(id, row(301))).rejects.toThrow()
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects same-size history damage with the original timestamp', async () => {
  const { store, open, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  const original = await readFile(path, 'utf8')
  const before = await readFile(head, 'utf8')
  const time = new Date(1_700_000_000_000)
  await utimes(path, time, time)
  const writer = open()
  await writer.read(id)
  const changed = original.replace('aaaa', 'baaa')
  expect(changed === original).toBe(false)
  await writeFile(path, changed)
  await utimes(path, time, time)
  await expect(writer.appendActivity(id, row(301))).rejects.toThrow('checksum')
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects export into the source through a symlinked parent', async () => {
  const { root } = await seed(1)
  const base = await mkdtemp(join(tmpdir(), 'sidecar-alias-'))
  roots.push(base)
  const alias = join(base, 'alias')
  await symlink(root, alias, 'junction')
  await expect(exportSidecars(root, join(alias, 'inside'))).rejects.toThrow('outside the source')
  expect(await readdir(root)).toEqual([name])
})

it('does not overwrite a rewind from another repository with a stale cached generation', async () => {
  const { store, open } = await seed(300)
  await store.appendActivity(id, row(300))
  const stale = open()
  await stale.read(id)
  await store.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  await expect(stale.appendActivity(id, row(301))).rejects.toThrow('changed outside')
  expect((await open().read(id)).activities).toEqual([])
  // The rejection drops the stale cache, so the next write applies to the rewound session.
  expect((await stale.appendActivity(id, row(301))).activities.map(item => item.ordinal)).toEqual([301])
  expect((await open().read(id)).activities.map(item => item.ordinal)).toEqual([301])
})

it('reopens the head when the previous generation retires during a cold read', async () => {
  const { store, open } = await seed(300)
  await store.appendActivity(id, row(300))
  probe.beforeHistoryRead = async () => {
    await store.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  }
  expect((await open().read(id)).activities).toEqual([])
})

it('rejects a failed explicit transcript flush and keeps the text for retry', async () => {
  const { store, open } = await seed(256)
  store.appendTranscriptText(id, row(256))
  probe.failHistory = true
  await expect(store.flushTranscriptText(id)).rejects.toThrow('history failure')
  expect((await open().read(id)).activities).toHaveLength(256)
  probe.failHistory = false
  await store.flushTranscriptText(id)
  expect((await open().read(id)).activities).toHaveLength(257)
})

it('sorts late warnings before deduplicating their titles', async () => {
  const { store, open } = await seed(300)
  const warning = (ordinal: number) => ({ turn: 1, step: 1, ordinal, kind: 'warning' as const, title: 'Unknown Claude SDK message: example' })
  await store.appendActivity(id, warning(50))
  await store.appendActivity(id, warning(5))
  const next = await open().read(id)
  expect(next.activities.filter(v => v.kind === 'warning').map(v => v.ordinal)).toEqual([5])
})

it('amortizes multibyte text and repeated late edits across history rotations', async () => {
  const { store, open } = await seed(0)
  const large = '例'.repeat(60_000)
  probe.historyWrites = 0
  for (let i = 0; i < 10; i++) await store.appendActivity(id, row(i, large))
  const writes = probe.historyWrites
  for (let i = 0; i < 3; i++) await store.appendActivity(id, row(5, large + String(i)))
  expect(probe.historyWrites - writes).toBeLessThanOrEqual(1)
  expect(writes).toBeLessThan(5)
  expect((await open().read(id)).activities[5]?.text).toBe(large + '2')
}, 30_000)

const ordinals = (projection: { activities: readonly { ordinal: number }[] }) => projection.activities.map(item => item.ordinal)
const lockFiles = async (root: string) => (await readdir(root)).filter(file => !file.endsWith('.json') && !file.endsWith('.history'))

it('serializes the writers of two Hosts and rejects the stale one instead of losing an acknowledged row', async () => {
  const { root, head, open } = await seed(1)
  const first = open()
  await first.read(id)
  vi.resetModules()
  const { ClaudeSidecarRepository: OtherHost } = await import('../src/sidecar.ts')
  const second = new OtherHost({ root })
  await second.read(id)
  let racing: Promise<unknown> | undefined
  probe.beforeRename = async to => {
    if (to !== head || racing !== undefined) return
    racing = second.appendActivity(id, row(2, 'second'))
    // Without a lock the second Host commits here, and the first rename then overwrites its row.
    await Promise.race([racing.catch(() => undefined), new Promise(resolve => setTimeout(resolve, 250))])
  }
  expect(ordinals(await first.appendActivity(id, row(1, 'first')))).toEqual([0, 1])
  probe.beforeRename = undefined
  await expect(racing).rejects.toThrow('changed outside')
  expect(ordinals(await open().read(id))).toEqual([0, 1])
  expect(ordinals(await second.appendActivity(id, row(2, 'second')))).toEqual([0, 1, 2])
  expect(ordinals(await open().read(id))).toEqual([0, 1, 2])
  expect(await lockFiles(root)).toEqual([])
})

it('waits for a live lock holder, then refuses to write without changing the head', async () => {
  const { root, head } = await seed(1)
  const store = new ClaudeSidecarRepository({ root, lockTimeoutMs: 50 })
  const committed = await readFile(head, 'utf8')
  await writeFile(`${head}.lock`, `${hostname()}\n${process.pid}\nholder\n`)
  await expect(store.appendActivity(id, row(1))).rejects.toThrow(`held by process ${process.pid}`)
  expect(await readFile(head, 'utf8')).toBe(committed)
  await rm(`${head}.lock`)
  expect(ordinals(await store.appendActivity(id, row(1)))).toEqual([0, 1])
  expect(await lockFiles(root)).toEqual([])
})

it('replaces a lock whose process exited, an unwritten lock after a pause and any lock after ten minutes', async () => {
  const { root, head } = await seed(1)
  const store = new ClaudeSidecarRepository({ root, lockTimeoutMs: 50 })
  const lock = `${head}.lock`
  const exited = spawnSync(process.execPath, ['-e', '']).pid
  await writeFile(lock, `${hostname()}\n${exited}\nexited\n`)
  expect(ordinals(await store.appendActivity(id, row(1)))).toEqual([0, 1])
  await writeFile(lock, '')
  await expect(store.appendActivity(id, row(2))).rejects.toThrow('held by process ?')
  const pause = new Date(Date.now() - 60_000)
  await utimes(lock, pause, pause)
  expect(ordinals(await store.appendActivity(id, row(2)))).toEqual([0, 1, 2])
  await writeFile(lock, `${hostname()}\n${process.pid}\nstopped\n`)
  const old = new Date(Date.now() - 11 * 60_000)
  await utimes(lock, old, old)
  expect(ordinals(await store.appendActivity(id, row(3)))).toEqual([0, 1, 2, 3])
  expect(await lockFiles(root)).toEqual([])
})

function gate() {
  let open!: () => void
  const shut = new Promise<void>(resolve => { open = resolve })
  return { shut, open }
}

// A writer that read a stale lock can resume after another writer replaced that lock. If it moved
// the fresh lock, the lock came back after its owner released it, or a third writer took the
// free path and two writers published from the same head.
it.each([['two writers', false], ['a third writer', true]])('never moves a fresh lock that replaced the stale lock a writer read (%s)', async (_, third) => {
  const { root, head, open } = await seed(1)
  const lock = `${head}.lock`
  const exited = spawnSync(process.execPath, ['-e', '']).pid
  await writeFile(lock, `${hostname()}\n${exited}\nexited\n`)
  const host = async () => {
    vi.resetModules()
    const { ClaudeSidecarRepository: Host } = await import('../src/sidecar.ts')
    const store = new Host({ root, lockTimeoutMs: 2_000 })
    await store.read(id)
    return store
  }
  const [b, c, d] = [await host(), await host(), await host()]
  const bRead = gate(), bGo = gate()
  probe.afterLockOpen = async () => {
    probe.afterLockOpen = undefined
    bRead.open()
    await bGo.shut
  }
  const writes = [b.appendActivity(id, row(1, 'b'))]
  // b holds the stale lock bytes it opened.
  await bRead.shut
  const cAtHead = gate(), cGo = gate()
  probe.beforeRename = async to => {
    if (to !== head) return
    probe.beforeRename = undefined
    cAtHead.open()
    await cGo.shut
  }
  writes.push(c.appendActivity(id, row(2, 'c')))
  // c replaced the stale lock with its own and passed its lock check.
  await cAtHead.shut
  const bOn = gate(), bRestore = gate()
  probe.afterLockMove = async () => {
    probe.afterLockMove = undefined
    bOn.open()
    await bRestore.shut
  }
  probe.afterLockOpen = () => {
    probe.afterLockOpen = undefined
    bOn.open()
  }
  bGo.open()
  // b moved the lock path, or opened the lock again.
  await bOn.shut
  probe.afterLockOpen = undefined
  probe.afterLockMove = undefined
  const dGo = gate()
  if (third) {
    const dOn = gate()
    probe.afterLockOpen = () => {
      probe.afterLockOpen = undefined
      dOn.open()
    }
    probe.beforeRename = async to => {
      if (to !== head) return
      probe.beforeRename = undefined
      dOn.open()
      await dGo.shut
    }
    writes.push(d.appendActivity(id, row(3, 'd')))
    // d waits for the lock, or it took the free path and reached its commit.
    await dOn.shut
    probe.afterLockOpen = undefined
  }
  cGo.open()
  expect(ordinals(await writes[1]!)).toEqual([0, 2])
  bRestore.open()
  dGo.open()
  const results = await Promise.allSettled(writes)
  const acknowledged = results.flatMap((result, index) => result.status === 'fulfilled' ? [index + 1] : [])
  const saved = await open().read(id)
  expect(ordinals(saved)).toEqual([0, ...acknowledged])
  expect(saved.revision).toBe(20 + acknowledged.length)
  expect(await lockFiles(root)).toEqual([])
  expect(ordinals(await open().appendActivity(id, row(4)))).toEqual([0, ...acknowledged, 4])
}, 15_000)

it('waits while a live writer holds the break lock and clears a break lock whose writer exited', async () => {
  const { root, head, store } = await seed(1)
  const lock = `${head}.lock`
  const exited = spawnSync(process.execPath, ['-e', '']).pid
  await writeFile(lock, `${hostname()}\n${exited}\nexited\n`)
  await writeFile(`${lock}.break`, `${hostname()}\n${process.pid}\nbreaking\n`)
  const waiting = new ClaudeSidecarRepository({ root, lockTimeoutMs: 50 })
  await expect(waiting.appendActivity(id, row(1))).rejects.toThrow(`held by process ${exited}`)
  await writeFile(`${lock}.break`, `${hostname()}\n${exited}\ndied\n`)
  expect(ordinals(await store.appendActivity(id, row(1)))).toEqual([0, 1])
  expect(await lockFiles(root)).toEqual([])
})

it('does not publish after another writer took over its lock', async () => {
  const { store, root, head } = await seed(300)
  const committed = await readFile(head, 'utf8')
  const thief = `${hostname()}\n${process.pid}\nthief\n`
  probe.beforeRename = async to => {
    if (!to.endsWith('.history')) return
    probe.beforeRename = undefined
    await writeFile(`${head}.lock`, thief)
  }
  await expect(store.appendActivity(id, row(300))).rejects.toThrow('took the sidecar lock')
  expect(await readFile(head, 'utf8')).toBe(committed)
  expect(await readFile(`${head}.lock`, 'utf8')).toBe(thief)
  expect(await readdir(root)).toContain(name)
})

it('keeps writing after a touch that leaves the head and history bytes unchanged', async () => {
  const { store, root, head, open } = await seed(300)
  await store.appendActivity(id, row(300))
  const history = join(root, (await readdir(root)).find(file => file.endsWith('.history'))!)
  const later = new Date(Date.now() + 5_000)
  await utimes(head, later, later)
  await utimes(history, later, later)
  await store.appendActivity(id, row(301))
  await store.writeBinding(id, { claudeSessionId: 'claude-session', cwd: '/work' })
  await store.appendActivity(id, row(302))
  const saved = await open().read(id)
  expect(saved.activities).toHaveLength(303)
  expect(saved.binding?.claudeSessionId).toBe('claude-session')
})

it('stores the generation of the head bytes that a read returned', async () => {
  const { store, open } = await seed(1)
  await store.read(id)
  const reader = open()
  probe.beforeHeadRead = async () => {
    await store.appendActivity(id, row(1))
  }
  const seen = await reader.read(id)
  expect(seen.revision).toBe(21)
  expect(ordinals(seen)).toEqual([0, 1])
  expect((await reader.appendActivity(id, row(2))).revision).toBe(22)
})
