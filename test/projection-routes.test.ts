import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ClaudeSidecarRepository } from '../src/sidecar.ts'
import { CLAUDE_HISTORY_PATH, CLAUDE_PROJECTION_PATH } from '../src/constants.ts'
import { registerClaudeProjectionRoute } from '../src/projection-routes.ts'
import { SideQuestionStore } from '../src/side-question.ts'

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

function context(): Context & { handler: Handler } {
  const target = { handler: async () => {} } as { handler: Handler }
  return Object.assign(target, {
    effect: (register: () => unknown, _label?: string) => {
      const route = register() as { handler: Handler; kind?: string }
      // The history route registers beside the carrier; these tests drive the carrier.
      if (route.kind !== 'exact') target.handler = route.handler
    },
    // The projection route is a stream route: registerPluginRoute reports a
    // failed stream through the logger rather than the socket.
    logger: { info: () => {}, warn: () => {} },
    webServer: {
      register: (route: { kind: string; path: string; handler: Handler }) => {
        if (route.kind === 'prefix') expect(route).toMatchObject({ kind: 'prefix', path: CLAUDE_PROJECTION_PATH })
        else expect(route).toMatchObject({ kind: 'exact', path: CLAUDE_HISTORY_PATH })
        return route
      },
    },
  }) as unknown as Context & { handler: Handler }
}

/** A repository with the given reads and counts, in a Host process of its own. */
function repository(fake: { read: (sessionId: string) => Promise<unknown>; sequence?: (sessionId: string) => number; subscribe?: unknown }): ClaudeSidecarRepository {
  return {
    origin: () => 'host',
    changedTurns: () => [],
    readAt: async (sessionId: string, take: (projection: unknown, seq: number) => unknown) => take(await fake.read(sessionId), fake.sequence?.(sessionId) ?? 0),
    ...fake,
  } as unknown as ClaudeSidecarRepository
}

function request(url: string, overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  return {
    method: 'GET',
    url,
    headers: { host: 'localhost:56454' },
    // registerPluginRoute arms disconnect teardown before its first await, so
    // the fake has to accept listeners on both halves of the exchange.
    on() { return this },
    socket: { remoteAddress: '::1' },
    ...overrides,
  } as unknown as IncomingMessage
}

type FakeResponse = ServerResponse & {
  statusCode: number
  body: string
  headers: Record<string, string>
  flushed: boolean
  /** Fire these to simulate the browser dropping the connection. */
  closeHandlers: (() => void)[]
}

function response(): FakeResponse {
  const closeHandlers: (() => void)[] = []
  return {
    statusCode: 0,
    body: '',
    headers: {} as Record<string, string>,
    flushed: false,
    headersSent: false,
    writableEnded: false,
    closeHandlers,
    on(event: string, callback: () => void) {
      if (event === 'close') closeHandlers.push(callback)
      return this
    },
    flushHeaders() { this.flushed = true },
    writeHead(status: number, headers: Record<string, string> = {}) {
      this.statusCode = status
      this.headers = headers
      this.headersSent = true
      return this
    },
    write(chunk: string) { this.body += chunk; return true },
    end(chunk?: string) { this.writableEnded = true; if (chunk !== undefined) this.body += chunk },
  } as unknown as FakeResponse
}

function lines(res: FakeResponse): Record<string, unknown>[] {
  return res.body.split('\n').filter(line => line.length > 0).map(line => JSON.parse(line) as Record<string, unknown>)
}

/** The multiplexed carrier's URL: one connection, whatever the session count. */
function multi(...sessionIds: readonly string[]): string {
  return `${CLAUDE_PROJECTION_PATH}/multi?sessions=${sessionIds.map(id => encodeURIComponent(id)).join(',')}`
}

const settled = async (): Promise<void> => { await new Promise(resolve => setImmediate(resolve)) }

afterEach(() => { vi.restoreAllMocks() })

describe('Claude sidecar projection route', () => {
  it('returns only client-safe projection fields', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async (sessionId: string) => ({
        schemaVersion: 1 as const,
        revision: 3,
        binding: { claudeSessionId: 'private-resume-id', sdkVersion: 'x', cwd: '/tmp' },
        activities: [{ turn: 1, step: 1, ordinal: 0, kind: 'warning' as const }],
        contextUsage: { model: 'default', totalTokens: 1, maxTokens: 10, percentage: 10, categories: [] },
        tasks: { tasks: [] },
      }),
    })
    registerClaudeProjectionRoute(ctx, sidecar, sessionId => sessionId === 'session/a', () => [{
      publicName: 'ci-deploy',
      claudeName: 'awesome-skills:ci-deploy',
      description: 'Deploy through CI',
      prefixed: false,
    }], async () => ({
      status: 'ready',
      cwd: '/tmp',
      root: '/tmp',
      branch: 'feature/status',
      detached: false,
      worktree: false,
      dirty: true,
    }))
    const res = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/${encodeURIComponent('session/a')}`), res)
    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    const body = JSON.parse(res.body)
    expect(body).toMatchObject({
      revision: 3,
      owned: true,
      commands: [{ publicName: 'ci-deploy', claudeName: 'awesome-skills:ci-deploy' }],
      activities: [{ kind: 'warning' }],
      repository: { status: 'ready', branch: 'feature/status', dirty: true },
    })
    expect(body).not.toHaveProperty('binding')
    expect(JSON.stringify(body)).not.toContain('private-resume-id')
  })

  it('carries the repositories a session wrote into beside its own, on the snapshot and on meta lines', async () => {
    const activities = [{ turn: 1, step: 1, ordinal: 0, kind: 'tool-call' as const, toolName: 'Edit', detail: '{"file_path":"/b/x.ts"}' }]
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 2, activities }),
      sequence: () => 0,
      subscribe: () => () => undefined,
    })
    const seen: unknown[] = []
    const own = { status: 'ready' as const, cwd: '/a', root: '/a', branch: 'main', detached: false, worktree: false, dirty: false }
    const other = { status: 'ready' as const, cwd: '/b', root: '/b', branch: 'fix', detached: false, worktree: false, dirty: true }
    registerClaudeProjectionRoute(ctx, sidecar, () => true, () => [], async () => own, () => [], async (_sessionId, list) => {
      seen.push(list)
      return [other]
    })
    const unary = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/${encodeURIComponent('session/a')}`), unary)
    expect(JSON.parse(unary.body)).toMatchObject({ repository: { root: '/a' }, repositories: [{ root: '/b', dirty: true }] })
    expect(seen).toEqual([activities])

    const res = response()
    const pending = ctx.handler(request(multi('session/a')), res)
    await settled()
    // The unary read above already probed this session, so the carrier's
    // first snapshot carries both and no correcting meta line follows.
    expect(lines(res)).toEqual([
      expect.objectContaining({ type: 'snapshot', session: 'session/a', repository: expect.objectContaining({ root: '/a' }), repositories: [expect.objectContaining({ root: '/b' })] }),
    ])

    // A session nobody probed yet still gets them on a meta line.
    const fresh = response()
    const freshPending = ctx.handler(request(multi('session/b')), fresh)
    await settled()
    expect(lines(fresh)).toEqual([
      expect.objectContaining({ type: 'snapshot', session: 'session/b' }),
      // The session's own repository goes out before the other checkouts are probed.
      expect.objectContaining({ type: 'meta', session: 'session/b', repository: expect.objectContaining({ root: '/a' }) }),
      expect.objectContaining({ type: 'meta', session: 'session/b', repository: expect.objectContaining({ root: '/a' }), repositories: [expect.objectContaining({ root: '/b' })] }),
    ])
    expect(lines(fresh)[1]).not.toHaveProperty('repositories')
    for (const callback of fresh.closeHandlers) callback()
    await freshPending
    for (const callback of res.closeHandlers) callback()
    await pending
  })

  it('returns an empty projection for an unknown session', async () => {
    const ctx = context()
    registerClaudeProjectionRoute(ctx, { read: async () => ({ schemaVersion: 1, revision: 0, activities: [] }) } as ClaudeSidecarRepository, () => false)
    const res = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/unknown`), res)
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toEqual({ schemaVersion: 1, revision: 0, owned: false, commands: [], activities: [], reviewComments: [] })
  })

  it('rejects malformed, forbidden, and non-GET requests', async () => {
    const ctx = context()
    registerClaudeProjectionRoute(ctx, { read: async () => ({ schemaVersion: 1, revision: 0, activities: [] }) } as ClaudeSidecarRepository, () => false)
    const malformed = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/bad/segment`), malformed)
    expect(malformed.statusCode).toBe(400)
    const forbidden = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/session`, {
      headers: { host: 'attacker.example', origin: 'https://attacker.example' },
    }), forbidden)
    expect(forbidden.statusCode).toBe(403)
    const method = response()
    await ctx.handler(request(`${CLAUDE_PROJECTION_PATH}/session`, { method: 'POST' }), method)
    expect(method.statusCode).toBe(405)
  })

  it('never starts a metadata sweep while the last one is still running', async () => {
    // The sweep probes git and `gh pr view` per lane -- seconds of work -- on
    // a five second interval with nothing stopping the ticks from stacking.
    // At one or two lanes that never showed; once a standing watcher put every
    // listed session on the carrier it became sixteen serial network probes
    // per tick, piling up faster than they drain.
    vi.useFakeTimers()
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 1, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => {},
    })
    let probes = 0
    registerClaudeProjectionRoute(ctx, sidecar, () => true, () => [], async () => {
      probes += 1
      // A probe that is still out when the next tick lands.
      return await new Promise(() => {})
    })
    void ctx.handler(request(multi('session/a')), response())
    await vi.advanceTimersByTimeAsync(0)
    const afterFirstPaint = probes
    // Five intervals with the first sweep still in flight.
    await vi.advanceTimersByTimeAsync(5 * 5_000)

    expect(probes - afterFirstPaint).toBe(1)
    vi.useRealTimers()
  })

  it('keeps the heartbeat going while a metadata sweep is stuck', async () => {
    // The heartbeat is the only thing that keeps bytes on an idle carrier, and
    // an idle connection reaped by the far end is precisely the ending that
    // leaked the client's permit. It must not sit behind a `gh` probe.
    vi.useFakeTimers()
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 1, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => {},
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true, () => [], async () => await new Promise(() => {}))
    const res = response()
    void ctx.handler(request(multi('session/a')), res)
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(3 * 5_000)

    expect(lines(res).filter(line => line.type === 'ping')).toHaveLength(3)
    vi.useRealTimers()
  })

  it('sends the snapshot of a session later when it could not be read at first', async () => {
    // The page takes no hole for a loss before the snapshot of a session. With
    // the failure swallowed it waited for a line that never came.
    vi.useFakeTimers()
    const ctx = context()
    const failures = { 'session/a': 2 } as Record<string, number>
    const sidecar = repository({
      read: async (sessionId: string) => {
        if ((failures[sessionId] ?? 0) > 0) {
          failures[sessionId]! -= 1
          throw new Error('missing sidecar head')
        }
        return { schemaVersion: 1 as const, revision: 1, activities: [] }
      },
      sequence: () => 7,
      subscribe: () => () => {},
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true)
    const res = response()
    const snapshots = () => lines(res).filter(line => line.type === 'snapshot').map(line => [line.session, line.seq])
    void ctx.handler(request(multi('session/a', 'session/b')), res)
    await vi.advanceTimersByTimeAsync(0)
    expect(snapshots()).toEqual([['session/b', 7]])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(snapshots()).toEqual([['session/b', 7]])
    await vi.advanceTimersByTimeAsync(5_000)
    expect(snapshots()).toEqual([['session/b', 7], ['session/a', 7]])
    await vi.advanceTimersByTimeAsync(3 * 5_000)
    expect(snapshots()).toHaveLength(2)
    vi.useRealTimers()
  })

  it('carries every session on one stream, stamping each line with its session', async () => {
    const ctx = context()
    const listeners = new Map<string, (delta: unknown) => void>()
    const unsubscribed: string[] = []
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 2, activities: [] }),
      sequence: () => 0,
      subscribe: (sessionId: string, callback: (delta: unknown) => void) => {
        listeners.set(sessionId, callback)
        return () => { unsubscribed.push(sessionId) }
      },
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true)
    const res = response()
    const pending = ctx.handler(request(multi('session/a', 'session-b')), res)
    await settled()
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('ndjson')
    expect(lines(res)).toEqual([
      expect.objectContaining({ type: 'snapshot', session: 'session/a', revision: 2, owned: true, reviewComments: [] }),
      expect.objectContaining({ type: 'snapshot', session: 'session-b', revision: 2, owned: true, reviewComments: [] }),
    ])
    listeners.get('session/a')!({ kind: 'text', turn: 1, step: 1, ordinal: 0, append: 'Hi', seq: 1 })
    listeners.get('session-b')!({ kind: 'text', turn: 4, step: 2, ordinal: 7, append: 'There', seq: 1 })
    expect(lines(res).slice(2)).toEqual([
      { type: 'text', session: 'session/a', turn: 1, step: 1, ordinal: 0, append: 'Hi', seq: 1 },
      { type: 'text', session: 'session-b', turn: 4, step: 2, ordinal: 7, append: 'There', seq: 1 },
    ])
    for (const callback of res.closeHandlers) callback()
    await pending
    expect(unsubscribed).toEqual(['session/a', 'session-b'])
  })

  it('pushes a side question as it changes, and gives it to a page that comes back', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 0, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => undefined,
    })
    let answer: (text: string) => void = () => undefined
    const sideQuestions = new SideQuestionStore(() => new Promise(resolve => { answer = resolve }))
    registerClaudeProjectionRoute(ctx, sidecar, () => true, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, sideQuestions)
    const open = async () => {
      const res = response()
      const pending = ctx.handler(request(multi('session')), res)
      await settled()
      return { res, leave: async () => { for (const callback of res.closeHandlers) callback(); await pending } }
    }
    const first = await open()
    expect(lines(first.res)[0]).not.toHaveProperty('sideQuestion')
    sideQuestions.ask('elsewhere', 'not for this page')
    sideQuestions.ask('session', 'which port?')
    answer('3080')
    await settled()
    sideQuestions.close('session')
    expect(lines(first.res).filter(line => (line as { type: string }).type === 'sideQuestion')).toEqual([
      { type: 'sideQuestion', session: 'session', value: { question: 'which port?' } },
      { type: 'sideQuestion', session: 'session', value: { question: 'which port?', answer: '3080' } },
      { type: 'sideQuestion', session: 'session' },
    ])
    await first.leave()
    sideQuestions.ask('session', 'and now?')
    const second = await open()
    expect(lines(second.res)[0]).toMatchObject({ type: 'snapshot', sideQuestion: { question: 'and now?' } })
    await second.leave()
  })

  it('sends the process wait on first read and resume and clears it without a log change', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 0, activities: [] }),
      subscribe: () => () => undefined,
    })
    let wait: { busy: number; limit: number } | undefined = { busy: 4, limit: 4 }
    let notify: ((id: string) => void) | undefined
    const waits = {
      processWait: (id: string) => id === 'other' ? undefined : wait,
      subscribeProcessWait: (listener: (id: string) => void) => {
        notify = listener
        return () => { notify = undefined }
      },
    }
    registerClaudeProjectionRoute(ctx, sidecar, () => true, undefined, undefined, undefined, undefined,
      undefined, undefined, undefined, undefined, undefined, waits)
    const res = response()
    const pending = ctx.handler(request(`${multi('session', 'other', 'held')}&have=held:host:0`), res)
    await settled()
    try {
      expect(lines(res).find(line => line.session === 'session')).toMatchObject({ type: 'snapshot', processWait: wait })
      expect(lines(res).find(line => line.session === 'other')).not.toHaveProperty('processWait')
      expect(lines(res)).toContainEqual(expect.objectContaining({ type: 'meta', session: 'held', processWait: wait }))
      wait = undefined
      notify!('session')
      expect(lines(res).at(-1)).toMatchObject({ type: 'meta', session: 'session' })
      expect(lines(res).at(-1)).not.toHaveProperty('processWait')
    } finally {
      for (const callback of res.closeHandlers) callback()
      await pending
    }
    expect(notify).toBeUndefined()
  })

  it('pushes ownership the moment a preset switch settles, without waiting for the sweep', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 0, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => undefined,
    })
    let owned = false
    let settle: ((sessionId: string) => void) | undefined
    let released = false
    registerClaudeProjectionRoute(ctx, sidecar, () => owned, undefined, undefined, undefined, undefined, undefined, undefined, (listener) => {
      settle = listener
      return () => { released = true }
    })
    const res = response()
    const pending = ctx.handler(request(multi('session')), res)
    await settled()
    expect(lines(res)).toEqual([expect.objectContaining({ type: 'snapshot', owned: false })])
    owned = true
    settle!('elsewhere')
    settle!('session')
    await settled()
    expect(lines(res).slice(1)).toEqual([expect.objectContaining({ type: 'meta', session: 'session', owned: true, permissionSelector: 'plugin' })])
    for (const callback of res.closeHandlers) callback()
    await pending
    expect(released).toBe(true)
  })

  it('numbers the stream so the client can detect a line it never received', async () => {
    const ctx = context()
    const listeners = new Map<string, (delta: unknown) => void>()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 2, activities: [] }),
      sequence: () => 4,
      subscribe: (sessionId: string, callback: (delta: unknown) => void) => {
        listeners.set(sessionId, callback)
        return () => undefined
      },
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true)
    const res = response()
    const pending = ctx.handler(request(multi('session')), res)
    await settled()
    // The snapshot states where the stream stands, so the first delta after it
    // has a number to be contiguous with.
    expect(lines(res)).toEqual([expect.objectContaining({ type: 'snapshot', session: 'session', seq: 4 })])
    listeners.get('session')!({ kind: 'activity', activity: { turn: 1, step: 1, ordinal: 0, kind: 'status' }, seq: 5 })
    listeners.get('session')!({ kind: 'checkpoint', seq: 5 })
    expect(lines(res).slice(1)).toEqual([
      { type: 'activity', session: 'session', activity: { turn: 1, step: 1, ordinal: 0, kind: 'status' }, seq: 5 },
      { type: 'checkpoint', session: 'session', seq: 5 },
    ])
    for (const callback of res.closeHandlers) callback()
    await pending
  })

  it('answers a lane the page already holds with a resume line, and any other lane with its snapshot', async () => {
    const ctx = context()
    const sequences: Record<string, number> = { held: 4, moved: 6, restarted: 2 }
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 1, activities: [] }),
      sequence: (sessionId: string) => sequences[sessionId] ?? 0,
      subscribe: () => () => undefined,
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true)
    const res = response()
    // held: unchanged. moved: a delta was published since. restarted: the same
    // count, but of an earlier Host process. fresh: nothing offered.
    const pending = ctx.handler(request(`${multi('held', 'moved', 'restarted', 'fresh')}&have=held:host:4,moved:host:5,restarted:before:2,stranger:host:1`), res)
    await settled()
    const byLane = new Map(lines(res).filter(line => line.type !== 'meta' && line.type !== 'sideQuestion').map(line => [line.session, line]))
    expect(byLane.get('held')).toEqual({ type: 'resume', session: 'held', seq: 4 })
    expect(byLane.get('moved')).toMatchObject({ type: 'snapshot', origin: 'host', seq: 6 })
    expect(byLane.get('restarted')).toMatchObject({ type: 'snapshot', origin: 'host', seq: 2 })
    expect(byLane.get('fresh')).toMatchObject({ type: 'snapshot' })
    expect(byLane.has('stranger')).toBe(false)
    // A resumed lane still gets its metadata, which the snapshot would have carried.
    expect(lines(res)).toContainEqual(expect.objectContaining({ type: 'meta', session: 'held', owned: true }))
    // And its side question, or the news that there is none any more.
    expect(lines(res)).toContainEqual({ type: 'sideQuestion', session: 'held' })
    for (const callback of res.closeHandlers) callback()
    await pending
  })

  it('paints every lane before its repository probe, and follows with the probed meta', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 5, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => undefined,
    })
    registerClaudeProjectionRoute(
      ctx,
      sidecar,
      () => true,
      () => [],
      async sessionId => sessionId === 'wedged'
        ? await new Promise(() => undefined)
        : { status: 'ready', cwd: '/tmp', root: '/tmp', branch: 'main', detached: false, worktree: false, dirty: false },
    )
    const res = response()
    const pending = ctx.handler(request(multi('wedged', 'healthy')), res)
    // Synchronously, before a single probe has had the chance to resolve: the
    // headers are out, so the browser already knows the carrier is alive.
    expect(res.statusCode).toBe(200)
    expect(res.headers['content-type']).toContain('ndjson')
    expect(res.headers['cache-control']).toContain('no-store')
    expect(res.flushed).toBe(true)
    await settled()
    // Both lanes paint from memory; the repository rides a later meta line, so
    // a wedged probe costs its lane a status bar, never its transcript.
    expect(lines(res)).toEqual([
      expect.objectContaining({ type: 'snapshot', session: 'wedged', revision: 5 }),
      expect.objectContaining({ type: 'snapshot', session: 'healthy', revision: 5 }),
      expect.objectContaining({ type: 'meta', session: 'healthy', repository: expect.objectContaining({ branch: 'main' }) }),
    ])
    expect(lines(res)[0]).not.toHaveProperty('repository')
    expect(lines(res)[1]).not.toHaveProperty('repository')
    for (const callback of res.closeHandlers) callback()
    await pending
  })

  it('opens a later carrier with the last probed repository and mode, so a reconnect does not blank the composer', async () => {
    const ctx = context()
    const sidecar = repository({
      read: async () => ({ schemaVersion: 1 as const, revision: 5, activities: [] }),
      sequence: () => 0,
      subscribe: () => () => undefined,
    })
    registerClaudeProjectionRoute(
      ctx,
      sidecar,
      () => true,
      () => [],
      async () => ({ status: 'ready', cwd: '/tmp', root: '/tmp', branch: 'main', detached: false, worktree: false, dirty: false }),
      () => [],
      async () => [],
      async () => ({ mode: 'auto', locked: false }),
    )
    const first = response()
    const firstPending = ctx.handler(request(multi('session')), first)
    await settled()
    expect(lines(first)[0]).not.toHaveProperty('repository')
    for (const callback of first.closeHandlers) callback()
    await firstPending

    const second = response()
    const secondPending = ctx.handler(request(multi('session')), second)
    await settled()
    // The snapshot already carries both, and the probe that follows agrees, so
    // no correcting meta line is needed.
    expect(lines(second)).toEqual([
      expect.objectContaining({
        type: 'snapshot',
        session: 'session',
        repository: expect.objectContaining({ branch: 'main' }),
        permissionMode: { mode: 'auto', locked: false },
      }),
    ])
    for (const callback of second.closeHandlers) callback()
    await secondPending
  })

  it('tears the carrier down when the client leaves before the first snapshot resolves', async () => {
    const setIntervals = vi.spyOn(globalThis, 'setInterval')
    const clearIntervals = vi.spyOn(globalThis, 'clearInterval')
    const ctx = context()
    let unsubscribed = 0
    const sidecar = repository({
      // Never resolves: the client gives up while the snapshot is still being
      // assembled, which is the window the 53-open/33-close leak lived in.
      read: async () => await new Promise(() => undefined),
      subscribe: () => () => { unsubscribed += 1 },
    })
    registerClaudeProjectionRoute(ctx, sidecar, () => true)
    const res = response()
    const pending = ctx.handler(request(multi('session/a', 'session-b')), res)
    for (const callback of res.closeHandlers) callback()
    await pending
    expect(res.body).toBe('')
    expect(unsubscribed).toBe(2)
    const timer = setIntervals.mock.results.at(-1)?.value
    expect(timer).toBeDefined()
    expect(clearIntervals).toHaveBeenCalledWith(timer)
  })
})

describe('trimmed history', () => {
  const turn = (number: number, count: number) => Array.from({ length: count }, (_unused, ordinal) => ({ turn: number, step: 1, ordinal, kind: 'status' as const }))

  it('sends a short history whole, and only the newest turns of a long one', async () => {
    const { recentActivities, PROJECTION_RECENT_TURNS } = await import('../src/projection-routes.ts')
    const short = [...turn(1, 10), ...turn(2, 10)]
    expect(recentActivities(short)).toEqual({ activities: short })
    const long = [1, 2, 3, 4, 5, 6, 7].flatMap(number => turn(number, 200))
    const recent = recentActivities(long)
    expect(recent.historyBefore).toBe(7 - PROJECTION_RECENT_TURNS + 1)
    expect(new Set(recent.activities.map(activity => activity.turn))).toEqual(new Set([4, 5, 6, 7]))
    const fewTurns = [...turn(1, 500), ...turn(2, 500)]
    expect(recentActivities(fewTurns)).toEqual({ activities: fewTurns })
  })

  it('hands out older turns newest first, whole turns at a time, until none remain', async () => {
    const { historyChunk } = await import('../src/projection-routes.ts')
    const all = [...turn(1, 500), ...turn(2, 500), ...turn(3, 200), ...turn(4, 50)]
    const first = historyChunk(all, 4)
    expect(new Set(first.activities.map(activity => activity.turn))).toEqual(new Set([2, 3]))
    expect(first.historyBefore).toBe(2)
    const second = historyChunk(all, 2)
    expect(second.activities).toHaveLength(500)
    expect(second.historyBefore).toBeUndefined()
    // One oversized turn still goes out, so the walk always ends.
    expect(historyChunk([...turn(1, 3_000), ...turn(2, 5)], 2).activities).toHaveLength(3_000)
    expect(historyChunk(all, 1)).toEqual({ activities: [] })
    // Down to a turn, and in smaller pieces, when the page asks for that.
    expect(new Set(historyChunk(all, 4, 3).activities.map(activity => activity.turn))).toEqual(new Set([3]))
    expect(historyChunk(all, 4, 3).historyBefore).toBeUndefined()
    expect(historyChunk(all, 4, 0, 100)).toMatchObject({ historyBefore: 3 })
  })

  it('sends old task records at the weight new ones are stored', async () => {
    const { wireActivities } = await import('../src/projection-routes.ts')
    const task = (ordinal: number, phase: 'started' | 'updated' | 'completed', title: string, taskId = 't1') =>
      ({ turn: 1, step: 1, ordinal, kind: 'subagent' as const, phase, taskId, title, detail: '{"raw":true}' })
    const sent = wireActivities([
      task(0, 'started', 'x'.repeat(5_000)),
      task(1, 'updated', 'Running a'),
      task(2, 'updated', 'Running b'),
      task(3, 'updated', 'Other', 't2'),
      task(4, 'completed', 'done'),
      { turn: 1, step: 1, ordinal: 5, kind: 'tool-call' as const, detail: 'kept' },
      { turn: 1, step: 1, ordinal: 6, kind: 'subagent' as const, toolName: 'Write', detail: '{"file_path":"/w/a.ts"}' },
    ])
    expect(sent.map(item => [item.ordinal, item.title?.length ?? 0])).toEqual([[0, 401], [2, 9], [3, 5], [4, 4], [5, 0], [6, 0]])
    // A subagent's own tool call keeps its arguments.
    expect(sent.filter(item => item.detail !== undefined).map(item => item.kind)).toEqual(['tool-call', 'subagent'])
  })
})

describe('carrier identity', () => {
  it('admits each page under its own key, and never shares one between pages that give none', async () => {
    const { carrierKey, MAX_PROJECTION_CARRIERS } = await import('../src/projection-routes.ts')
    const url = (query: string) => new URL(`http://localhost${CLAUDE_PROJECTION_PATH}/multi?sessions=a${query}`)
    expect(carrierKey(url('&client=abcdef0123456789'))).toBe(carrierKey(url('&client=abcdef0123456789')))
    expect(carrierKey(url('&client=abcdef0123456789'))).not.toBe(carrierKey(url('&client=9876543210fedcba')))
    expect(carrierKey(url(''))).not.toBe(carrierKey(url('')))
    expect(carrierKey(url('&client=../x'))).not.toBe(carrierKey(url('&client=../x')))
    expect(MAX_PROJECTION_CARRIERS).toBeGreaterThan(1)
  })
})
