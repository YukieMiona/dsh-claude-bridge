import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import { comparablePath } from './repository-setup.ts'

/** Archive each stored session that ran in the worktree at `worktreePath`. A
 *  session that the Host refuses, such as one that still works, stays. */
export async function archiveWorktreeSessions(
  worktreePath: string,
  persistence: Pick<SessionPersistence, 'list'>,
  registry: { archiveSession(sessionId: string): Promise<void> },
): Promise<void> {
  const target = comparablePath(worktreePath)
  for (const { header } of await persistence.list()) {
    if (header.cwd === undefined || comparablePath(header.cwd) !== target) continue
    await registry.archiveSession(header.id).catch(() => undefined)
  }
}
