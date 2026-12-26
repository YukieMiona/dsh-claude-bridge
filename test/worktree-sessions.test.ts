import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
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
      list: async () => [entry('first', deleted), entry('running', deleted), entry('second', deleted), entry('other', open), entry('main', root), entry('none')],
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
    expect(archived).toEqual(['first', 'second'])
  })
})
