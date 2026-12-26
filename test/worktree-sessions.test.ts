import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as plugin from '../src/index.ts'
import type { SessionPersistenceSnapshot } from '@deepseek-ai/dsh-session-persistence'
import { RepositorySetupService } from '../src/repository-setup.ts'
import { archiveWorktreeSessions } from '../src/worktree-sessions.ts'

const temporary: string[] = []

afterEach(async () => {
  await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

/** One entry of the session list, in the shape that the Host gives. */
function entry(id: string, cwd?: string): SessionPersistenceSnapshot {
  return { header: { id, createdAt: 0, ...(cwd === undefined ? {} : { cwd }) }, revision: `${id}-1` } as unknown as SessionPersistenceSnapshot
}

describe('sessions of a deleted worktree', () => {
  it('are archived when the sweep removes the worktree, and no others are', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-sessions-'))
    temporary.push(root)
    const [deleted, open] = [join(root, 'worktrees', 'deleted'), join(root, 'worktrees', 'open')]
    await mkdir(deleted, { recursive: true })
    await mkdir(open)
    const persistence = {
      list: async () => [
        entry('first', deleted), entry('running', deleted), entry('second', deleted), entry('nested', join(deleted, 'src')),
        entry('sibling', `${deleted}-other`), entry('other', open), entry('main', root), entry('none'),
      ],
    }
    const archived: string[] = []
    const registry = {
      archiveSession: async (id: string) => {
        // The Host refuses a session that still works.
        if (id === 'running') throw new Error('the session is active')
        archived.push(id)
      },
    }
    const service = new RepositorySetupService({
      resolveExecutable: async name => name,
      spawn: () => { throw new Error('unexpected command') },
    }, { leasePath: join(root, 'leases.json'), worktreeRoot: join(root, 'worktrees'), cleanupGraceMs: 0 })

    await service.cleanupOrphans([root, open], path => archiveWorktreeSessions(path, persistence, registry))

    expect(existsSync(deleted)).toBe(false)
    expect(existsSync(open)).toBe(true)
    expect(archived).toEqual(['first', 'second', 'nested'])
  })
})

describe('worktree reconciliation', () => {
  it('uses every environment and member directory, skipping incomplete passes until the next tick', async () => {
    const home = await mkdtemp(join(tmpdir(), 'dsh-claude-registry-'))
    temporary.push(home)
    vi.stubEnv('DSH_HOME', home)
    vi.stubEnv('DSH_CLAUDE_NATIVE_STEPS', '0')
    vi.stubEnv('IS_SANDBOX', '1')
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const sweep = vi.spyOn(RepositorySetupService.prototype, 'cleanupOrphans').mockResolvedValue()
    const host = new Context()
    const workspace = {
      id: 'ws', defaultEnvironmentId: 'env', sessionIds: ['member'],
      getSessionHeaders: () => [{ id: 'member', cwd: '/previous' }],
    }
    const resources = [{ kind: 'dir', path: '/repo' }, { kind: 'dir', path: '/extra' }]
    const read = vi.fn(() => ({ id: 'env', resources }))
    const list = vi.fn<() => object[]>(() => [workspace])
    const services = {
      llm: { registerAdapter: () => ({}) }, agents: { list: () => [] }, agentPresets: {}, commands: {},
      subprocess: { resolveExecutable: async () => undefined, spawn: () => { throw new Error('unexpected command') } },
      approval: {}, userQuestions: {}, attachments: {},
      workspaceRegistry: { list, environments: { require: read, mainDirectory: () => '/repo' } },
    }
    try {
      for (const [name, service] of Object.entries(services)) host.provide(name, service)
      await host.plugin(plugin as never, { keeper: false } as never)
      expect(read).toHaveBeenCalledWith('env')
      expect(sweep.mock.calls[0]?.[0]).toEqual(['/repo', '/extra', '/previous'])
      sweep.mockClear()
      read.mockImplementationOnce(() => { throw new Error('missing environment') })
      await vi.advanceTimersByTimeAsync(60_000)
      read.mockReturnValueOnce({ id: 'env', resources: [...resources, { kind: 'unknown', path: '/bad' }] })
      await vi.advanceTimersByTimeAsync(60_000)
      list.mockReturnValueOnce([workspace, { ...workspace, getSessionHeaders: () => [] }])
      await vi.advanceTimersByTimeAsync(60_000)
      list.mockReturnValueOnce([{ ...workspace, getSessionHeaders: () => [{ id: 'member' }] }])
      await vi.advanceTimersByTimeAsync(60_000)
      expect(sweep).not.toHaveBeenCalled()
      Reflect.deleteProperty(services.workspaceRegistry, 'environments')
      list.mockReturnValueOnce([{ id: 'old', path: '/legacy', sessionIds: [], getSessionHeaders: () => [] }])
      await vi.advanceTimersByTimeAsync(60_000)
      expect(sweep.mock.calls.map(([paths]) => paths)).toEqual([['/legacy']])
    } finally {
      await host.fiber.dispose()
      sweep.mockRestore()
      vi.useRealTimers()
      vi.unstubAllEnvs()
    }
  })
})
