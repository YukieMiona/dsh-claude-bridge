import { mkdir, mkdtemp, realpath, rm, symlink, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { CLAUDE_REPOSITORY_SETUP_PATH } from '../src/constants.ts'
import { registerRepositorySetupRoute } from '../src/repository-setup-routes.ts'
import type { RepositorySetupService } from '../src/repository-setup.ts'

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

function context(): Context & { handler: Handler } {
  const target = { handler: async () => {} } as { handler: Handler }
  return Object.assign(target, {
    effect: (register: () => unknown, _label?: string) => {
      target.handler = (register() as { handler: Handler }).handler
    },
    // The setup prefix is a stream route: registerPluginRoute reports a failed
    // stream through the logger rather than the socket.
    logger: { info: () => {}, warn: () => {} },
    webServer: {
      register: (route: { kind: string; path: string; handler: Handler }) => {
        expect(route).toMatchObject({ kind: 'prefix', path: CLAUDE_REPOSITORY_SETUP_PATH })
        return route
      },
    },
  }) as unknown as Context & { handler: Handler }
}

function request(method: string, url: string, body?: unknown): IncomingMessage {
  const text = body === undefined ? '' : JSON.stringify(body)
  // `io.body()` consumes the request with `for await`, so the fake has to be a
  // real readable. A real IncomingMessage emits 'close' only once its response
  // has finished; a plain Readable fires it as soon as the body is drained,
  // which registerPluginRoute would read as the client disconnecting mid-setup.
  const stream = Readable.from(text.length === 0 ? [] : [Buffer.from(text)], { emitClose: false })
  Object.assign(stream, {
    method,
    url,
    headers: {
      host: 'localhost:56454',
      // The byte cap is checked against the declared length before a chunk is read.
      ...(text.length === 0 ? {} : { 'content-length': String(Buffer.byteLength(text)) }),
    },
    socket: { remoteAddress: '::1' },
  })
  return stream as unknown as IncomingMessage
}

function response(): ServerResponse & { statusCode: number; body: string; flushed: boolean } {
  return {
    statusCode: 0,
    body: '',
    flushed: false,
    headersSent: false,
    writableEnded: false,
    // registerPluginRoute wires disconnect teardown before its first await, so
    // a fake response has to accept listeners even when a test never fires one.
    on() { return this },
    flushHeaders() { this.flushed = true },
    writeHead(status: number) { this.statusCode = status; this.headersSent = true; return this },
    write(body: string) { this.body += body; return true },
    end(body?: string) { this.writableEnded = true; if (body !== undefined) this.body += body },
  } as unknown as ServerResponse & { statusCode: number; body: string; flushed: boolean }
}

function events(res: { body: string }): unknown[] {
  return res.body.trim().split('\n').filter(Boolean).map(line => JSON.parse(line) as unknown)
}

describe('repository setup route', () => {
  it('lists branches, prepares a worktree, and binds its lease', async () => {
    const ctx = context()
    const service = {
      listBranches: vi.fn(async () => ({ root: '/repo', current: 'main', dirty: false, branches: ['main'], remoteBranches: ['origin/main'] })),
      setup: vi.fn(async (_cwd, _branch, _worktree, _branchName, progress) => {
        progress('inspecting')
        progress('fetching')
        return { mode: 'worktree', root: '/repo', path: '/worktree', branch: 'claude/main-x', leaseId: 'lease-1' }
      }),
      bindLease: vi.fn(async () => undefined),
    } as unknown as RepositorySetupService
    registerRepositorySetupRoute(ctx, service)

    const branches = response()
    await ctx.handler(request('GET', `${CLAUDE_REPOSITORY_SETUP_PATH}/branches?cwd=${encodeURIComponent('/repo')}`), branches)
    expect(branches.statusCode).toBe(200)
    expect(service.listBranches).toHaveBeenCalledWith('/repo')

    const setup = response()
    await ctx.handler(request('POST', CLAUDE_REPOSITORY_SETUP_PATH, {
      cwd: '/repo', branch: 'main', worktree: true, branchName: 'feature/exact-name', intent: 'rename worktree branches',
    }), setup)
    expect(setup.statusCode).toBe(200)
    expect(setup.flushed).toBe(true)
    expect(service.setup).toHaveBeenCalledWith('/repo', 'main', true, 'feature/exact-name', expect.any(Function), 'rename worktree branches')
    expect(events(setup)).toEqual([
      { type: 'progress', stage: 'inspecting' },
      { type: 'progress', stage: 'fetching' },
      { type: 'complete', result: { mode: 'worktree', root: '/repo', path: '/worktree', branch: 'claude/main-x', leaseId: 'lease-1' } },
    ])

    const bind = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/bind`, { leaseId: 'lease-1', sessionId: 'session-1' }), bind)
    expect(bind.statusCode).toBe(200)
    expect(service.bindLease).toHaveBeenCalledWith('lease-1', 'session-1')
  })

  it('refreshes remote branches through a POST because pruning rewrites local refs', async () => {
    const ctx = context()
    const service = {
      refreshBranches: vi.fn(async () => ({
        root: '/repo', current: 'main', dirty: false, branches: ['main'], remoteBranches: ['origin/main', 'origin/psos-5697'],
      })),
    } as unknown as RepositorySetupService
    registerRepositorySetupRoute(ctx, service)

    const refreshed = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/branches/refresh`, { cwd: '/repo' }), refreshed)
    expect(refreshed.statusCode).toBe(200)
    expect(service.refreshBranches).toHaveBeenCalledWith('/repo')
    expect(JSON.parse(refreshed.body)).toMatchObject({ remoteBranches: ['origin/main', 'origin/psos-5697'] })

    const read = response()
    await ctx.handler(request('GET', `${CLAUDE_REPOSITORY_SETUP_PATH}/branches/refresh?cwd=/repo`), read)
    expect(read.statusCode).toBe(405)
  })

  it('streams bounded repository setup errors without leaking implementation details', async () => {
    const ctx = context()
    const service = {
      setup: vi.fn(async (_cwd, _branch, _worktree, _branchName, progress) => {
        progress('inspecting')
        throw new Error('raw git stderr')
      }),
    } as unknown as RepositorySetupService
    registerRepositorySetupRoute(ctx, service)

    const setup = response()
    await ctx.handler(request('POST', CLAUDE_REPOSITORY_SETUP_PATH, {
      cwd: '/repo', branch: 'main', worktree: true,
    }), setup)

    expect(setup.statusCode).toBe(200)
    expect(events(setup)).toEqual([
      { type: 'progress', stage: 'inspecting' },
      { type: 'error', code: 'repository-setup-unavailable', message: 'Repository setup is unavailable.' },
    ])
    expect(setup.body).not.toContain('raw git stderr')
  })

  it('rejects cross-origin and malformed requests', async () => {
    const ctx = context()
    registerRepositorySetupRoute(ctx, {} as RepositorySetupService)
    const forbiddenRequest = request('GET', `${CLAUDE_REPOSITORY_SETUP_PATH}/branches?cwd=/repo`)
    Object.assign(forbiddenRequest, { headers: { host: 'attacker.example', origin: 'https://attacker.example' } })
    const forbidden = response()
    await ctx.handler(forbiddenRequest, forbidden)
    expect(forbidden.statusCode).toBe(403)

    const malformed = response()
    await ctx.handler(request('POST', CLAUDE_REPOSITORY_SETUP_PATH, { cwd: '/repo', branch: 'main' }), malformed)
    expect(malformed.statusCode).toBe(409)
  })
})

describe('repository setup cleanup route', () => {
  it.each([
    { main: '/wt', others: ['/wt/module', '/wt-backup', '/WT'], archived: ['source', 's0'], deleted: false },
    { main: '/new', others: ['/wt/module'], archived: ['source', 's0'], deleted: false },
    { main: '/wt', others: ['/wt/module'], archived: ['source', 's0'], deleted: true },
    { main: '/wt', others: [], archived: ['source'], deleted: false, join: true },
    { main: '/wt', others: ['/wt'], archived: ['source', 's0'], deleted: true, legacy: true },
  ])('archives only sessions in the removed tree: %j', async ({ main, others, archived, deleted, join, legacy }) => {
    const headers = [{ id: 'source', cwd: '/wt' }, ...others.map((cwd, i) => ({ id: `s${i}`, cwd }))]
    const workspace = {
      id: 'ws', ...(legacy ? { path: main } : { defaultEnvironmentId: 'env' }),
      get sessionIds() { return headers.map(header => header.id) },
      getSessionHeaders: () => [...headers],
    }
    const registry = {
      list: () => [workspace],
      ...(legacy ? {} : { environments: {
        require: () => ({ id: 'env', resources: [{ kind: 'dir', path: main }] }),
        mainDirectory: () => main,
      } }),
      archiveSession: vi.fn(async () => { if (join) headers.push({ id: 'late', cwd: '/other' }) }),
      delete: vi.fn(async () => true),
    }
    const ctx = Object.assign(context(), { get: (key: string) => key === 'workspaceRegistry' ? registry : undefined })
    const service = { cleanupMerged: async () => ({ mode: 'worktree', root: '/repo', branch: 'feature' }) }
    registerRepositorySetupRoute(ctx, service as unknown as RepositorySetupService)
    const res = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: '/wt', sessionId: 'source' }), res)
    expect(res.statusCode).toBe(200)
    expect(registry.archiveSession.mock.calls).toEqual(archived.map(id => [id]))
    expect(registry.delete.mock.calls).toEqual(deleted ? [['ws']] : [])
  })

  it.each([
    { refuse: false, fromLease: false }, { refuse: true, fromLease: false }, { refuse: false, fromLease: true },
  ])('archives both path spellings before deleting the workspace: %j', async ({ refuse, fromLease }) => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-route-'))
    try {
      const path = join(root, 'link')
      const tree = join(root, 'tree')
      await mkdir(tree)
      await symlink(tree, path, 'dir')
      const cwd = await realpath(path)
      const calls: string[] = []
      const workspace = {
        id: 'ws', path: cwd, sessionIds: ['source', 'other'],
        getSessionHeaders: () => [{ id: 'source', cwd }, { id: 'other', cwd: join(path, 'src') }],
      }
      const registry = {
        list: () => [workspace],
        archiveSession: async (id: string) => {
          calls.push(`archive:${id}`)
          if (refuse && id === 'other') throw new Error('active session')
        },
        delete: async (id: string) => { calls.push(`delete:${id}`); return true },
      }
      const ctx = Object.assign(context(), { get: (key: string) => key === 'workspaceRegistry' ? registry : undefined })
      const service = { cleanupMerged: async () => {
        await unlink(path)
        calls.push('removed')
        return { mode: 'worktree', root, branch: 'feature', ...(fromLease ? { linkedPath: path } : {}) }
      } }
      registerRepositorySetupRoute(ctx, service as unknown as RepositorySetupService)
      const res = response()
      await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: fromLease ? cwd : path, sessionId: 'source' }), res)
      expect(res.statusCode).toBe(200)
      expect(JSON.parse(res.body)).not.toHaveProperty('linkedPath')
      expect(calls).toEqual(['removed', 'archive:source', 'archive:other', ...(refuse ? [] : ['delete:ws'])])
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })

  it('still reports the successful removal if the registry throws afterwards', async () => {
    const calls: string[] = []
    const registry = { list: () => { calls.push('read'); throw new Error('unavailable registry') } }
    const ctx = Object.assign(context(), { get: (key: string) => key === 'workspaceRegistry' ? registry : undefined })
    const result = { mode: 'worktree', root: '/repo', branch: 'feature' }
    const service = { cleanupMerged: async () => { calls.push('removed'); return result } }
    registerRepositorySetupRoute(ctx, service as unknown as RepositorySetupService)
    const res = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: '/wt', sessionId: 'source' }), res)
    expect(calls).toEqual(['removed', 'read'])
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toEqual(result)
  })

  it('cleans up merged checkouts through the service', async () => {
    const ctx = context()
    const service = {
      cleanupMerged: vi.fn(async () => ({ mode: 'worktree', root: '/repo', branch: 'PSOS-1' })),
    }
    const cleaned = vi.fn()
    registerRepositorySetupRoute(ctx, service as unknown as RepositorySetupService, undefined, cleaned)
    const cleanup = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: '/wt', baseBranch: 'main' }), cleanup)
    expect(cleanup.statusCode).toBe(200)
    expect(service.cleanupMerged).toHaveBeenCalledWith('/wt', 'main', undefined, undefined)
    expect(JSON.parse(cleanup.body)).toMatchObject({ mode: 'worktree', branch: 'PSOS-1' })
    // Status readers cache per path; the checkout that just changed must not
    // keep answering from before.
    expect(cleaned).toHaveBeenCalledWith('/wt', undefined)

    // A branch named in the body reaches the service and the listener alike.
    const named = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: '/clone', baseBranch: 'main', branch: 'PSOS-5567', pullRequestHead: 'abc' }), named)
    expect(named.statusCode).toBe(200)
    expect(service.cleanupMerged).toHaveBeenLastCalledWith('/clone', 'main', 'PSOS-5567', 'abc')
    expect(cleaned).toHaveBeenLastCalledWith('/clone', 'PSOS-5567')

    // A worktree with no pull request: no base to name, and nothing that
    // vouches for the commits of the branch.
    const unmerged = response()
    await ctx.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`, { path: '/wt' }), unmerged)
    expect(unmerged.statusCode).toBe(200)
    expect(service.cleanupMerged).toHaveBeenLastCalledWith('/wt', undefined, undefined, undefined)
  })

  it('kicks the worktree sweep the Client asks for, and answers without one', async () => {
    const sweep = vi.fn()
    const kicked = context()
    registerRepositorySetupRoute(kicked, {} as unknown as RepositorySetupService, sweep)
    const res = response()
    await kicked.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/sweep`, {}), res)
    expect(res.statusCode).toBe(200)
    expect(sweep).toHaveBeenCalledOnce()
    // A Host without the workspace registry has no sweep to kick; the route
    // still answers rather than failing the Client's deletion.
    const hostless = context()
    registerRepositorySetupRoute(hostless, {} as unknown as RepositorySetupService)
    const quiet = response()
    await hostless.handler(request('POST', `${CLAUDE_REPOSITORY_SETUP_PATH}/sweep`, {}), quiet)
    expect(quiet.statusCode).toBe(200)
  })
})
