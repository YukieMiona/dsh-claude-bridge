import { isAbsolute, relative, sep } from 'node:path'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'

interface Member {
  readonly id: string
  readonly cwd?: string
}

interface Workspace {
  readonly id: string
  readonly path?: string
  readonly defaultEnvironmentId?: string
  readonly sessionIds: readonly string[]
  getSessionHeaders(): readonly Member[]
}

export interface WorktreeRegistry {
  list(): readonly Workspace[]
  readonly environments?: {
    require(id: string): { readonly id: string; readonly resources: readonly { readonly kind: string; readonly path: string }[] }
    mainDirectory(id: string): string
  }
  archiveSession(sessionId: string): Promise<void>
  delete(workspaceId: string): Promise<boolean>
}

function directory(path: string | undefined): string {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw new Error('Invalid workspace directory')
  return path
}

/** Read one complete registry entry. Both registry versions return one header
 *  for each member in order, including sessions that have been archived. */
function workspaceSnapshot(registry: WorktreeRegistry, workspace: Workspace) {
  const { sessionIds, defaultEnvironmentId } = workspace
  if (typeof workspace.id !== 'string' || !workspace.id) throw new Error('Missing workspace identity')
  const headers = workspace.getSessionHeaders()
  if (!Array.isArray(sessionIds) || !Array.isArray(headers) || headers.length !== sessionIds.length) {
    throw new Error('Incomplete workspace membership')
  }
  const members = new Map<string, string>()
  for (const { id, cwd } of headers) {
    if (typeof id !== 'string' || !id || id !== sessionIds[members.size] || members.has(id)) throw new Error('Invalid workspace member')
    members.set(id, directory(cwd))
  }
  if (registry.environments === undefined && !('defaultEnvironmentId' in workspace)) {
    const main = directory(workspace.path)
    return { main, directories: [main], members }
  }
  const store = registry.environments
  if (!store || typeof defaultEnvironmentId !== 'string' || !defaultEnvironmentId) throw new Error('Missing workspace environment')
  const environment = store.require(defaultEnvironmentId)
  if (environment.id !== defaultEnvironmentId || !Array.isArray(environment.resources) || !environment.resources.length) {
    throw new Error('Incomplete workspace environment')
  }
  const directories: string[] = []
  for (const resource of environment.resources) {
    if (resource.kind !== 'dir') throw new Error('Unknown workspace resource')
    directories.push(directory(resource.path))
  }
  const main = directory(store.mainDirectory(defaultEnvironmentId))
  if (!directories.includes(main)) throw new Error('Missing main directory')
  return { main, directories, members }
}

/** A partial list cannot prove that a worktree is unused. */
export function workspacePaths(registry: WorktreeRegistry): string[] {
  const workspaces = registry.list()
  if (!Array.isArray(workspaces)) throw new Error('Invalid workspace list')
  const paths = new Set<string>()
  for (const workspace of workspaces) {
    const { directories, members } = workspaceSnapshot(registry, workspace)
    for (const path of directories) paths.add(path)
    for (const cwd of members.values()) paths.add(cwd)
  }
  return [...paths]
}

function inWorktree(root: string, cwd: string): boolean {
  const path = relative(root, cwd)
  return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path)
}

/** The client can see a filtered member list. Only the registry can decide
 *  whether the initiating workspace has any other sessions after cleanup. */
export async function archiveCleanedWorkspace(roots: readonly string[], sessionId: string, registry: WorktreeRegistry): Promise<void> {
  const matches = (cwd: string): boolean => roots.some(root => inWorktree(root, cwd))
  const isRoot = (cwd: string): boolean => roots.some(root => relative(root, cwd) === '')
  const workspace = registry.list().find(item => item.sessionIds.includes(sessionId))
  if (!workspace) return
  const { members, main } = workspaceSnapshot(registry, workspace)
  const source = members.get(sessionId)
  if (!source || !matches(source)) return
  const archived = new Set<string>()
  for (const [id, cwd] of members) {
    if (!matches(cwd)) continue
    try {
      await registry.archiveSession(id)
      archived.add(id)
    } catch {
      // The Host refuses active sessions. Keep their workspace.
    }
  }
  if (!isRoot(main) || archived.size !== members.size) return
  const current = registry.list().find(item => item.id === workspace.id)
  if (!current) return
  const latest = workspaceSnapshot(registry, current)
  if (!isRoot(latest.main)) return
  for (const [id, cwd] of latest.members) if (!archived.has(id) || !matches(cwd)) return
  await registry.delete(current.id)
}

/** Archive each stored session that ran in the worktree at `worktreePath`. A
 *  session that the Host refuses, such as one that still works, stays. */
export async function archiveWorktreeSessions(
  worktreePath: string,
  persistence: Pick<SessionPersistence, 'list'>,
  registry: Pick<WorktreeRegistry, 'archiveSession'>,
): Promise<void> {
  for (const { header } of await persistence.list()) {
    if (header.cwd === undefined || !isAbsolute(header.cwd) || !inWorktree(worktreePath, header.cwd)) continue
    await registry.archiveSession(header.id).catch(() => undefined)
  }
}
