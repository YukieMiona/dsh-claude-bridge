import { useSyncExternalStore } from 'react'
/** DSH subagents of a Claude session, for the Team tab.
 *
 *  A Claude lead can start DSH subagents over the mcp__dsh bridge. They are
 *  Host child sessions, listed in the parent's subagent catalog, so the Team
 *  tab (built from Claude's own Agent records) never showed them, and the
 *  Host roster that would is hidden for Claude sessions (host-chrome.ts).
 *  This reads the catalog the same way the Host's subagents section does. */

export type DshChildStatus = 'running' | 'completed' | 'inactive'

export interface DshChild {
  readonly id: string
  readonly label: string
  readonly modelName?: string
  readonly status: DshChildStatus
  /** The catalog mode; with the parent it makes the address the Host opens a child by. */
  readonly mode: string
}

interface ModelRoute { readonly provider: string; readonly model: string }
interface ChildProjections {
  readonly modelSelection?: { readonly lastUsed: ModelRoute | null; readonly next: ModelRoute | null }
  readonly subagentTiming?: { readonly lastTurnCompleted?: boolean }
  readonly subagentCatalog?: readonly unknown[]
}

/** The picker shares this catalog across sessions, including unopened children. */
interface ModelCatalogState {
  readonly value: { readonly groups: readonly {
    readonly id: string
    readonly models: readonly { readonly id: string; readonly name: string }[]
  }[] } | null
}

/** The part of the Host session list read here. */
export interface DshChildrenList {
  readonly projectionsBySession?: Readonly<Record<string, { readonly values?: ChildProjections } | undefined>>
  readonly byId?: Readonly<Record<string, {
    readonly title?: string
    readonly running?: boolean
    readonly projectionValues?: ChildProjections
  } | undefined>>
}

/** The part of the Host status table read here. */
export type DshChildrenStatus = ReadonlyMap<string, { readonly running: boolean | undefined }>

/** Direct DSH subagents of `sessionId`, newest first; external executions are left out. */
export function dshChildren(list: DshChildrenList, statuses: DshChildrenStatus | undefined, sessionId: string, catalog?: ModelCatalogState): DshChild[] {
  const entries = list.projectionsBySession?.[sessionId]?.values?.subagentCatalog ?? []
  const children: (DshChild & { readonly createdAt: number })[] = []
  for (const raw of entries) {
    const entry = raw as { id?: unknown; mode?: unknown; label?: unknown; createdAt?: unknown }
    if (typeof entry.id !== 'string' || entry.mode === 'external') continue
    const summary = list.byId?.[entry.id]
    const running = (statuses?.get(entry.id)?.running ?? summary?.running) === true
    const status: DshChildStatus = running ? 'running'
      : summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true ? 'completed' : 'inactive'
    const label = typeof entry.label === 'string' && entry.label.length > 0 ? entry.label : summary?.title ?? entry.id
    const selection = list.projectionsBySession?.[entry.id]?.values?.modelSelection ?? summary?.projectionValues?.modelSelection
    const route = selection?.lastUsed ?? selection?.next
    const modelName = route === null || route === undefined ? undefined : catalog?.value?.groups.find(group => group.id === route.provider)
      ?.models.find(model => model.id === route.model)?.name
    children.push({
      id: entry.id, label, status, ...(modelName ? { modelName } : {}),
      mode: typeof entry.mode === 'string' ? entry.mode : 'unknown',
      createdAt: typeof entry.createdAt === 'number' ? entry.createdAt : 0,
    })
  }
  return children.sort((left, right) => right.createdAt - left.createdAt).map(({ createdAt: _, ...child }) => child)
}

interface Store<T> { getSnapshot(): T; subscribe(listener: () => void): () => void }

export type ChildModelStore = Store<ModelCatalogState>

/** Read the list, running state and shared model catalog without opening any child. */
export function dshChildrenHook(
  list: Store<DshChildrenList> | undefined,
  statuses: () => Store<DshChildrenStatus> | undefined,
  models?: () => ChildModelStore | undefined,
): (sessionId: string) => readonly DshChild[] {
  const NONE: readonly DshChild[] = []
  const cache = new Map<string, { list: DshChildrenList; status: DshChildrenStatus | undefined; catalog: ModelCatalogState | undefined; value: readonly DshChild[] }>()
  // A slot that throws takes its whole row down; a status table that cannot
  // be read leaves the list's own running flag.
  const table = (): Store<DshChildrenStatus> | undefined => {
    try { return statuses() } catch { return undefined }
  }
  const subscribe = (listener: () => void): (() => void) => {
    const offs = [list?.subscribe(listener), table()?.subscribe(listener), models?.()?.subscribe(listener)]
    return () => { for (const off of offs) off?.() }
  }
  return function useDshChildren(sessionId: string): readonly DshChild[] {
    const read = (): readonly DshChild[] => {
      if (list === undefined) return NONE
      const snapshot = list.getSnapshot()
      const status = table()?.getSnapshot()
      const catalog = models?.()?.getSnapshot()
      const hit = cache.get(sessionId)
      if (hit !== undefined && hit.list === snapshot && hit.status === status && hit.catalog === catalog) return hit.value
      const value = dshChildren(snapshot, status, sessionId, catalog)
      const kept = hit !== undefined && JSON.stringify(hit.value) === JSON.stringify(value) ? hit.value : value
      cache.set(sessionId, { list: snapshot, status, catalog, value: kept })
      return kept
    }
    return useSyncExternalStore(subscribe, read, read)
  }
}
