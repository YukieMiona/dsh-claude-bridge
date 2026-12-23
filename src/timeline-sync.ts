/** Claude Code's task list mirrored into the DSH Timeline task tree.
 *
 *  DSH-native models keep the panel's task tree current with timeline_tasks.
 *  Claude Code keeps its list with TaskCreate and TaskUpdate; the tree only
 *  moved when Claude remembered to call the bridged tool, and it fell behind.
 *  After each task call the supervisor reads Claude's
 *  task files and sends the difference here, so the tree follows the list.
 *
 *  Claude names a task's tree in metadata.tree (default CLAUDE_TODO_TREE_TITLE)
 *  and its parent task in metadata.parent. Each Claude
 *  task list (one per Claude session id) owns its trees: the tree description
 *  carries the list key, because a new list numbers its tasks from 1 again
 *  and would otherwise overwrite the tasks of the last one. A tree with that
 *  title that carries no key (made with timeline_tree) takes the tasks too. */
import type { ClaudeTaskRecord } from './claude-tasks.ts'

export const CLAUDE_TODO_TREE_TITLE = 'Claude 待办'

type TreeStatus = 'pending' | 'active' | 'done' | 'retired' | 'blocked' | 'paused'
interface TreeTask {
  readonly id: string
  readonly parent?: string | null
  readonly title: string
  readonly status: TreeStatus
  readonly description?: string
  readonly note?: string
  readonly details?: string
  readonly done?: readonly [number, number]
  readonly timeShare?: number
}

/**
 * How much of a Claude task the sync copies: the global setting
 * `timelineProgress` (global-settings.ts), default `metadata`.
 * - `status`: title and status only. Progress jumps from 0 to 100 %.
 * - `fields`: also the description, the active line as the note, and
 *   `blocked` while a task waits for an unfinished one.
 * - `metadata`: `fields`, plus the progress, weight and result Claude puts
 *   in TaskUpdate's metadata (SYSTEM_PROMPT_PROGRESS asks for them).
 * - `tool`: `fields`; Claude writes progress itself with timeline_tasks.
 */
export const TIMELINE_PROGRESS_MODES = ['status', 'fields', 'metadata', 'tool'] as const
export type TimelineProgressMode = typeof TIMELINE_PROGRESS_MODES[number]
export const DEFAULT_TIMELINE_PROGRESS: TimelineProgressMode = 'metadata'

export function isTimelineProgressMode(value: unknown): value is TimelineProgressMode {
  return typeof value === 'string' && (TIMELINE_PROGRESS_MODES as readonly string[]).includes(value)
}
interface TreeSnapshot { readonly id: string; readonly title: string; readonly description?: string; readonly tasks: readonly TreeTask[] }

/** Runs one DSH tool for the session; the text is its result. */
export type DshToolCall = (name: string, args: Record<string, unknown>) => Promise<{ readonly isError: boolean; readonly text: string }>

const TREE_STATUS: Record<ClaudeTaskRecord['status'], TreeStatus> = { pending: 'pending', in_progress: 'active', completed: 'done' }
const STATUS_NOTE: Record<TreeStatus, string> = {
  pending: 'Claude Code: pending',
  active: 'Claude Code: in progress',
  done: 'Claude Code: completed',
  retired: 'Claude Code: task deleted',
  blocked: 'Claude Code: waiting for another task',
  paused: 'Claude Code: paused',
}
const NOTE_MAX = 400
/** The Timeline's own limits (dsh-timeline records.ts): a longer value refuses the whole batch. */
const TITLE_MAX = 120
const DESCRIPTION_MAX = 320
const clip = (text: string, max: number): string => text.length > max ? `${text.slice(0, max - 1)}…` : text

/** The latest snapshot of every tree in the session log, oldest first, with
 *  whether the user removed it after it was written. */
export function sessionTrees(events: readonly { type: string; data: unknown }[]): ReadonlyArray<TreeSnapshot & { readonly removed: boolean }> {
  const latest = new Map<string, TreeSnapshot>()
  const removed = new Set<string>()
  for (const event of events) {
    if (event.type === 'plugin:timeline/remove') {
      const treeId = (event.data as { treeId?: unknown } | undefined)?.treeId
      if (typeof treeId === 'string') removed.add(treeId)
      continue
    }
    if (event.type !== 'plugin:timeline/tree') continue
    const tree = (event.data as { tree?: TreeSnapshot } | undefined)?.tree
    if (tree === undefined || typeof tree.id !== 'string' || typeof tree.title !== 'string') continue
    // A tree written again after a removal is back.
    removed.delete(tree.id)
    latest.delete(tree.id)
    latest.set(tree.id, tree)
  }
  return [...latest.values()].map(tree => ({ ...tree, removed: removed.has(tree.id) }))
}

/** The short key of a Claude task list, kept in its trees' descriptions. */
export function listKey(claudeSessionId: string): string {
  return claudeSessionId.replace(/[^0-9a-f]/giu, '').slice(0, 8).toLowerCase()
}
const LIST_MARK = /Claude Code 任务列表 ([0-9a-f]{1,8})/u
/** The description of a tree this sync starts for one list. */
export function treeDescription(key: string): string {
  return `Claude Code 任务列表 ${key}，随 TaskCreate / TaskUpdate 自动同步。`
}
/** The list a tree belongs to: its key, null for a tree this sync started
 *  before trees carried one (the default tree only), undefined for a tree
 *  it does not own. */
function treeOwner(tree: Pick<TreeSnapshot, 'title' | 'description'>): string | null | undefined {
  const mark = LIST_MARK.exec(tree.description ?? '')
  if (mark !== null) return mark[1]!
  return tree.title === CLAUDE_TODO_TREE_TITLE ? null : undefined
}

/** The tree status a task should have: blocked while a task it waits for is unfinished. */
function wantedStatus(record: ClaudeTaskRecord, byId: ReadonlyMap<string, ClaudeTaskRecord>, mode: TimelineProgressMode): TreeStatus {
  const status = TREE_STATUS[record.status]
  // Progress reported before Claude marked the task in progress: the work has
  // started, and the Timeline refuses units on a pending task.
  if (mode === 'metadata' && status === 'pending' && (record.progress?.[0] ?? 0) > 0) return 'active'
  if (mode === 'status' || status !== 'pending') return status
  const waiting = (record.blockedBy ?? []).some(id => { const other = byId.get(id); return other !== undefined && other.status !== 'completed' })
  return waiting ? 'blocked' : status
}

/** Units done for an open task; the Timeline completes all units itself when a task is done. */
function wantedDone(record: ClaudeTaskRecord, status: TreeStatus): readonly [number, number] | undefined {
  // Done completes every unit itself; pending and blocked tasks hold none.
  if (record.progress === undefined || status === 'done' || status === 'blocked' || status === 'pending') return undefined
  const [done, total] = record.progress
  // An open task never reads as finished: the last unit lands with `done`.
  return [done >= total ? total - 1 : done, total]
}

/** The tree parent of each record: its Claude parent when that one is in the
 *  same records and no cycle leads back to it, else null. */
function parentsOf(records: readonly ClaudeTaskRecord[]): ReadonlyMap<string, string | null> {
  const byId = new Map(records.map(record => [record.id, record]))
  const result = new Map<string, string | null>()
  for (const record of records) {
    let parent = record.parent !== undefined && record.parent !== record.id && byId.has(record.parent) ? record.parent : undefined
    // Walk up: a parent chain that comes back to this task is no tree.
    const seen = new Set([record.id])
    for (let at = parent; at !== undefined; at = byId.get(at)?.parent) {
      if (seen.has(at)) { parent = undefined; break }
      seen.add(at)
      if (!byId.has(at)) break
    }
    result.set(record.id, parent === undefined ? null : `claude-${parent}`)
  }
  return result
}

/** Records in an order where each parent comes before its children. */
function parentsFirst(records: readonly ClaudeTaskRecord[], parents: ReadonlyMap<string, string | null>): ClaudeTaskRecord[] {
  const byTreeId = new Map(records.map(record => [`claude-${record.id}`, record]))
  const placed = new Set<string>()
  const ordered: ClaudeTaskRecord[] = []
  const place = (record: ClaudeTaskRecord): void => {
    const id = `claude-${record.id}`
    if (placed.has(id)) return
    placed.add(id)
    const parent = parents.get(record.id)
    const above = parent === null || parent === undefined ? undefined : byTreeId.get(parent)
    if (above !== undefined) place(above)
    ordered.push(record)
  }
  for (const record of records) place(record)
  return ordered
}

/** The timeline_tasks patches that bring one tree to the records that belong
 *  in it. A task that left the list is retired, unless it was done: a
 *  finished task stays in the tree as history. */
export function treePatches(
  records: readonly ClaudeTaskRecord[],
  tree: Pick<TreeSnapshot, 'tasks'> | undefined,
  mode: TimelineProgressMode = 'status',
): Record<string, unknown>[] {
  const known = new Map((tree?.tasks ?? []).map(task => [task.id, task]))
  const byId = new Map(records.map(record => [record.id, record]))
  const patches: Record<string, unknown>[] = []
  const listed = new Set<string>()
  const rich = mode !== 'status'
  const withMetadata = mode === 'metadata'
  // Structure is part of the richer modes; status mode stays a flat list.
  const parents = rich ? parentsOf(records) : new Map<string, string | null>()
  // A task with children is a group: the Timeline derives its status and
  // progress and refuses the whole batch when a patch sets them.
  // The Timeline counts every live child in the tree, also finished ones that
  // left the list and ones the user added.
  const listedIds = new Set(records.map(record => `claude-${record.id}`))
  const groups = new Set([
    ...[...parents.values()].filter((parent): parent is string => parent !== null),
    ...[...known.values()].filter(task => task.status !== 'retired' && !listedIds.has(task.id) && typeof task.parent === 'string').map(task => task.parent!),
  ])
  for (const record of parentsFirst(records, parents)) {
    const id = `claude-${record.id}`
    listed.add(id)
    const before = known.get(id)
    const group = groups.has(id)
    const parent = parents.get(record.id) ?? null
    const wanted = wantedStatus(record, byId, mode)
    // Units already in the tree (Claude wrote them with timeline_tasks) mean
    // the work started; the Timeline refuses units on a pending task.
    const status = wanted === 'pending' && (before?.done?.[0] ?? 0) > 0 ? before!.status : wanted
    const title = clip(record.subject, TITLE_MAX)
    const description = rich ? clip(record.description ?? '', DESCRIPTION_MAX) : undefined
    const activeNote = rich && !group && status === 'active' && record.activeForm !== undefined ? clip(record.activeForm, NOTE_MAX) : undefined
    const done = withMetadata && !group ? wantedDone(record, status) : undefined
    const weight = withMetadata ? record.weight : undefined
    const details = withMetadata && status === 'done' && record.result !== undefined ? clip(record.result, 4000) : undefined
    if (before === undefined) {
      patches.push({
        id, title,
        ...(group ? {} : { status }),
        ...(parent === null ? {} : { parent }),
        // Entering blocked or paused needs a reason, also for a new task.
        ...(!group && (status === 'blocked' || status === 'paused') ? { note: STATUS_NOTE[status] } : {}),
        ...(description ? { description } : {}),
        ...(done === undefined ? {} : { done }),
        ...(weight === undefined ? {} : { weight }),
      })
      continue
    }
    const patch: Record<string, unknown> = { id }
    const notes: string[] = []
    // The timeline asks a note only for status and structure changes; one on
    // a rename too costs nothing and keeps the atomic batch from a refusal.
    if (before.title !== title) { patch.title = title; notes.push('Claude Code: renamed') }
    if (description !== undefined && (before.description ?? '') !== description) patch.description = description
    if (rich && (before.parent ?? null) !== parent) { patch.parent = parent; notes.push('Claude Code: moved') }
    if (!group && before.status !== status) { patch.status = status; notes.push(STATUS_NOTE[status]) }
    if (done !== undefined && (before.done?.[0] !== done[0] || before.done?.[1] !== done[1])) {
      patch.done = done
      notes.push(`Claude Code: ${done[0]} / ${done[1]}`)
    }
    if (weight !== undefined && before.timeShare !== weight) { patch.weight = weight; notes.push(`Claude Code: weight ${weight}`) }
    if (details !== undefined && (before.details ?? '') !== details) patch.details = details
    // The note is the task's current line: the active line, then what changed.
    // The Timeline needs one for a status, done or weight change.
    const noteChanged = activeNote !== undefined && (before.note ?? '') !== activeNote
    if (!rich) {
      // In status mode the note is the original one: the status note wins over the rename note.
      if (notes.length > 0) patch.note = 'status' in patch ? STATUS_NOTE[status] : notes[0]
    } else if (notes.length > 0 || noteChanged) {
      patch.note = clip([activeNote, ...notes].filter(part => part !== undefined).join(' · '), NOTE_MAX)
    }
    if (Object.keys(patch).length > 1) {
      patches.push(patch)
    }
  }
  const retiring = new Set([...known.values()]
    .filter(task => task.id.startsWith('claude-') && !listed.has(task.id) && task.status !== 'retired' && task.status !== 'done')
    .map(task => task.id))
  for (const id of retiring) {
    // The Timeline refuses a retired parent with live children. Unfinished
    // ones are retired here too; listed ones moved above; a finished one
    // moves to the top level to stay as history. Others (the user's) go
    // with the subtree.
    const children = [...known.values()].filter(child => child.parent === id && child.status !== 'retired' && !listed.has(child.id) && !retiring.has(child.id))
    for (const child of children.filter(child => child.id.startsWith('claude-') && child.status === 'done')) {
      patches.push({ id: child.id, parent: null, note: 'Claude Code: moved' })
    }
    const others = children.some(child => !child.id.startsWith('claude-') || child.status !== 'done')
    patches.push({ id, status: 'retired', note: STATUS_NOTE.retired, ...(others ? { subtree: true } : {}) })
  }
  return patches
}

/** Bring the trees of one Claude task list to its records. Each record goes
 *  to the tree named in its metadata.tree; a tree is started the first time
 *  one of its tasks appears, and a tree the user removed stays removed. */
export async function syncClaudeTree(
  call: DshToolCall,
  events: readonly { type: string; data: unknown }[],
  records: readonly ClaudeTaskRecord[],
  mode: TimelineProgressMode = 'status',
  claudeSessionId = '',
): Promise<void> {
  const key = listKey(claudeSessionId)
  const trees = sessionTrees(events)
  // Status mode keeps the one default tree.
  const titleOf = (record: ClaudeTaskRecord): string => mode !== 'status' && record.tree !== undefined ? clip(record.tree, TITLE_MAX) : CLAUDE_TODO_TREE_TITLE
  const byTitle = new Map<string, ClaudeTaskRecord[]>()
  for (const record of records) {
    const title = titleOf(record)
    byTitle.set(title, [...(byTitle.get(title) ?? []), record])
  }
  // This list's trees: those marked with its key, and the default tree from
  // before trees were marked. The newest of a title wins.
  // An unmarked default tree is this list's only when each of its Claude
  // tasks is the same task here (same id and title): a list started after it
  // numbers from 1 again and would overwrite its history.
  const listed = new Map(records.map(record => [`claude-${record.id}`, record]))
  // Ids gone from the list say nothing (deleted tasks), and a rename is one
  // mismatch: a new list differs on most ids it shares with the tree.
  const compare = (tree: TreeSnapshot): { same: number; other: number } => {
    const count = { same: 0, other: 0 }
    for (const task of tree.tasks) {
      const record = listed.get(task.id)
      if (record === undefined) continue
      const same = clip(record.subject, TITLE_MAX) === task.title
        || (record.description !== undefined && record.description !== '' && clip(record.description, DESCRIPTION_MAX) === task.description)
      count[same ? 'same' : 'other'] += 1
    }
    return count
  }
  const sameList = (tree: TreeSnapshot): boolean => {
    const { same, other } = compare(tree)
    return same >= other
  }
  const own = new Map<string, TreeSnapshot & { removed: boolean }>()
  for (const tree of trees) {
    const owner = treeOwner(tree)
    if (owner === undefined) continue
    if (owner === key || (owner === null && (key === '' || sameList(tree)))) own.set(tree.title, tree)
  }
  // A tree made with timeline_tree carries no key. When a record names its
  // title, the record goes there: a second tree of that title would split one
  // plan. Not when the tree holds the tasks of another list.
  const unmarked = trees.filter(tree => !tree.removed && treeOwner(tree) === undefined && byTitle.has(tree.title) && !own.has(tree.title)
    && (tree.tasks.every(task => !task.id.startsWith('claude-')) || (compare(tree).same > 0 && sameList(tree))))
  for (const tree of unmarked) own.set(tree.title, tree)
  // Trees this list owns that no record names any more still get their
  // unfinished tasks retired.
  for (const title of own.keys()) if (!byTitle.has(title)) byTitle.set(title, [])
  const failures: string[] = []
  for (const [title, group] of byTitle) {
    let tree: Pick<TreeSnapshot, 'id' | 'tasks'> | undefined = own.get(title)
    if (own.get(title)?.removed === true) continue
    const patches = treePatches(group, tree, mode)
    if (patches.length === 0) continue
    // One tree that fails does not hold the others back.
    if (tree === undefined) {
      if (group.length === 0) continue
      const started = await call('timeline_tree', { action: 'start', title, description: treeDescription(key) })
      if (started.isError) { failures.push(`timeline_tree ${title}: ${started.text}`); continue }
      const id = (JSON.parse(started.text) as { activeTree?: unknown }).activeTree
      if (typeof id !== 'string') { failures.push(`timeline_tree ${title}: no tree id`); continue }
      tree = { id, tasks: [] }
    }
    const written = await call('timeline_tasks', { tree: tree.id, tasks: patches })
    if (written.isError) failures.push(`timeline_tasks ${title}: ${written.text}`)
  }
  if (failures.length > 0) throw new Error(failures.join(' · '))
}
