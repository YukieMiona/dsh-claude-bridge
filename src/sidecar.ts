import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { isClaudePermissionMode, type ClaudePermissionMode } from './permission-mode.ts'
import { chmod, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { existsSync, type BigIntStats } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import { hostname } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import {
  latestClaudeSessionBinding,
  latestClaudeTasks,
  normalizeActivity,
  mergeTasksEvent,
  normalizeTasksEvent,
  redactText,
  type ClaudeActivityEvent,
  type ClaudeActivityInput,
  type ClaudeActivityKind,
  type HandoffTiming,
  type ClaudeSessionBoundEvent,
  type ClaudeTaskInfo,
  type ClaudeTasksEvent,
  isWorkflowAgentParent,
} from './events.ts'
import { CLAUDE_ACTIVITY_EVENT, CLAUDE_PROGRESS_SUBTYPES, CLAUDE_UNKNOWN_MESSAGE_PREFIX, SDK_VERSION, claudeStatusTitle, type ClaudeRenderMode } from './constants.ts'
import {
  EMPTY_REWIND_STATE,
  MAX_REWIND_ANCHORS,
  MAX_REWIND_RANGES,
  MAX_REWIND_SNAPSHOTS,
  recordRewindAnchor,
  recordRewindSnapshot,
  type ClaudeRewindAnchor,
  type ClaudeRewindRange,
  type ClaudeRewindSnapshot,
  type ClaudeRewindState,
} from './rewind.ts'

const SIDECAR_SCHEMA_VERSION = 1
const MAX_ACTIVITIES = 10_000
/** A full window is cut down to this many rows at once, so the append hot
 *  path does not rebuild the window on every row once the cap is reached. */
const TRIMMED_ACTIVITIES = 9_000
/** Trailing window that coalesces per-token transcript persistence into one
 *  atomic disk write; live subscribers are notified synchronously regardless. */
const TEXT_FLUSH_MS = 150
/** A suggestion is one short prompt; anything longer is not worth ghosting. */
const MAX_PROMPT_SUGGESTION_CHARS = 1_000
/** Only messages after the last answer are ever looked up, so the newest ids
 *  are enough: one turn takes at most 64 steered messages. */
const MAX_RECEIVED_MESSAGES = 128

export interface ClaudeSidecarProjection {
  readonly schemaVersion: typeof SIDECAR_SCHEMA_VERSION
  readonly revision: number
  readonly binding?: ClaudeSessionBoundEvent
  readonly activities: readonly ClaudeActivityEvent[]
  readonly tasks?: ClaudeTasksEvent
  readonly rewind?: ClaudeRewindState
  /** The Claude permission mode the user picked in this plugin's selector;
   *  see permission-mode.ts for how it folds with the Host's sandbox mode. */
  readonly permissionMode?: ClaudePermissionMode
  /** Claude Code's guess at the user's next prompt, offered as ghost text in
   *  the composer until the next turn starts. */
  readonly promptSuggestion?: string
  /** The DSH messages that Claude session has, oldest first. A Host that ended
   *  without a keeper record leaves no other trace of them. */
  readonly received?: ClaudeReceivedMessages
}

export interface ClaudeReceivedMessages {
  readonly claudeSessionId: string
  readonly messageIds: readonly string[]
}

/** Change notification published to live subscribers after each accepted write.
 *
 *  `checkpoint` is the one kind that carries no change: it restates where the
 *  stream stands so a reader can notice it is behind. See {@link ClaudeSidecarRepository.checkpoint}. */
export type ClaudeSidecarDelta =
  | { kind: 'text'; turn: number; step: number; ordinal: number; append?: string; text?: string; renderer?: ClaudeRenderMode; answer?: true }
  | { kind: 'activity'; activity: ClaudeActivityEvent }
  | { kind: 'tasks'; value: ClaudeTasksEvent }
  | { kind: 'promptSuggestion'; value?: string }
  | { kind: 'sync' }
  | { kind: 'checkpoint' }

/** One delta as subscribers see it: numbered, so a reader that applies them in
 *  order can tell a missing one from a slow one.
 *
 *  The projection's own `revision` cannot do this job. Streaming prose notifies
 *  subscribers without touching disk (see {@link ClaudeSidecarRepository.appendTranscriptText}),
 *  so revisions and notifications advance on different clocks; this counter
 *  advances once per notification and nothing else reads it. */
export type ClaudeSidecarNotification = ClaudeSidecarDelta & { readonly seq: number }

export interface ClaudeSidecarRepositoryOptions {
  readonly root?: string
  readonly legacyRoot?: string
  /** How long a write waits while another Host holds the session lock. */
  readonly lockTimeoutMs?: number
}

function emptyProjection(): ClaudeSidecarProjection {
  return { schemaVersion: SIDECAR_SCHEMA_VERSION, revision: 0, activities: [] }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function finiteInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function string(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

function binding(value: unknown): ClaudeSessionBoundEvent | undefined {
  const input = record(value)
  if (input === undefined
    || !string(input.claudeSessionId, 512)
    || !string(input.sdkVersion, 128)
    || !string(input.cwd, 4_096)
    || (input.cliVersion !== undefined && !string(input.cliVersion, 128))) return undefined
  return {
    claudeSessionId: input.claudeSessionId,
    sdkVersion: input.sdkVersion,
    cwd: input.cwd,
    ...(input.cliVersion === undefined ? {} : { cliVersion: input.cliVersion }),
  }
}

/** An unreadable list counts as none: its messages then go to Claude again. */
function received(value: unknown): ClaudeReceivedMessages | undefined {
  const input = record(value)
  if (input === undefined || !string(input.claudeSessionId, 512) || !Array.isArray(input.messageIds)
    || !input.messageIds.every(id => string(id, 512))) return undefined
  return { claudeSessionId: input.claudeSessionId, messageIds: input.messageIds.slice(-MAX_RECEIVED_MESSAGES) }
}

// Keyed by the type so a new kind cannot be written without being readable:
// a hand-kept list missed `steering`, and one such row failed the whole document.
const ACTIVITY_KIND_RECORD: Readonly<Record<ClaudeActivityKind, true>> = {
  'text': true, 'steering': true, 'status': true, 'compaction': true, 'thinking': true, 'tool-call': true,
  'tool-result': true, 'permission': true, 'question': true, 'subagent': true, 'usage': true, 'warning': true, 'error': true,
}
const ACTIVITY_KINDS: ReadonlySet<string> = new Set(Object.keys(ACTIVITY_KIND_RECORD))
const ACTIVITY_PHASES = new Set(['started', 'updated', 'completed', 'denied', 'failed'])

function activity(value: unknown): ClaudeActivityEvent | undefined {
  const input = record(value)
  if (input === undefined
    || !finiteInteger(input.turn)
    || !finiteInteger(input.step)
    || !finiteInteger(input.ordinal)
    || typeof input.kind !== 'string'
    || !ACTIVITY_KINDS.has(input.kind)
    || (input.phase !== undefined && (typeof input.phase !== 'string' || !ACTIVITY_PHASES.has(input.phase)))) return undefined
  return normalizeActivity(input as unknown as ClaudeActivityEvent)
}

function rewind(value: unknown): ClaudeRewindState | undefined {
  const input = record(value)
  if (input === undefined
    || !Array.isArray(input.ranges) || input.ranges.length > MAX_REWIND_RANGES
    || !Array.isArray(input.anchors) || input.anchors.length > MAX_REWIND_ANCHORS) return undefined
  const ranges: ClaudeRewindRange[] = []
  for (const item of input.ranges) {
    const range = record(item)
    if (range === undefined || !finiteInteger(range.start) || !finiteInteger(range.end) || range.end < range.start) return undefined
    ranges.push({ start: range.start, end: range.end })
  }
  const anchors: ClaudeRewindAnchor[] = []
  for (const item of input.anchors) {
    const anchor = record(item)
    if (anchor === undefined || !finiteInteger(anchor.turn) || !string(anchor.uuid, 128)) return undefined
    anchors.push({ turn: anchor.turn, uuid: anchor.uuid })
  }
  // Documents written before working-tree snapshots existed carry no list;
  // they read as a session that simply has no tree to restore.
  const snapshots: ClaudeRewindSnapshot[] = []
  if (input.snapshots !== undefined) {
    if (!Array.isArray(input.snapshots) || input.snapshots.length > MAX_REWIND_SNAPSHOTS) return undefined
    for (const item of input.snapshots) {
      const snapshot = record(item)
      if (snapshot === undefined || !finiteInteger(snapshot.turn) || !string(snapshot.tree, 64)) return undefined
      snapshots.push({ turn: snapshot.turn, tree: snapshot.tree })
    }
  }
  const pending = record(input.pending)
  if (input.pending !== undefined && pending === undefined) return undefined
  if (pending === undefined) return { ranges, anchors, snapshots }
  if (pending.fresh === true) return { ranges, anchors, snapshots, pending: { fresh: true } }
  if (!string(pending.resumeAt, 128)) return undefined
  return { ranges, anchors, snapshots, pending: { resumeAt: pending.resumeAt } }
}

function tasks(value: unknown): ClaudeTasksEvent | undefined {
  const input = record(value)
  if (input === undefined || !Array.isArray(input.tasks)) return undefined
  return normalizeTasksEvent(input.tasks as ClaudeTaskInfo[])
}

export function parseClaudeSidecar(value: unknown): ClaudeSidecarProjection {
  return parseProjection(value, false)
}

function parseProjection(value: unknown, split: boolean): ClaudeSidecarProjection {
  const input = record(value)
  if (input === undefined
    || (!split && ('history' in input || 'slot' in input))
    || input.schemaVersion !== (split ? SPLIT_SCHEMA_VERSION : SIDECAR_SCHEMA_VERSION)
    || !finiteInteger(input.revision)
    || !Array.isArray(input.activities)
    || input.activities.length > MAX_ACTIVITIES) {
    throw new Error('dsh-claude: invalid sidecar document')
  }
  const activities = input.activities.map(activity)
  if (activities.some(item => item === undefined)) throw new Error('dsh-claude: invalid sidecar activity')
  // Pruned of progress telemetry on the way in — a projection written before the
  // plugin stopped recording it still carries up to a full window of those rows —
  // and put in canonical order, which is the invariant the append fast path in
  // mergeActivities relies on. Both happen once per document read, not once per
  // write: `#update` no longer re-parses the projection it already holds.
  // An unknown-type notice is evidence worth one row per type rather than the
  // batch the CLI sends, so its repetitions are pruned here as well.
  // Restore the order of interleaved rows before selecting the first warning for each title.
  if (split) (activities as ClaudeActivityEvent[]).sort(compareActivity)
  const retained: ClaudeActivityEvent[] = []
  const reportedUnknownTitles = new Set<string>()
  for (const item of activities as ClaudeActivityEvent[]) {
    if (isProgressActivity(item)) continue
    if (item.kind === 'warning' && item.title?.startsWith(CLAUDE_UNKNOWN_MESSAGE_PREFIX) === true) {
      if (reportedUnknownTitles.has(item.title)) continue
      reportedUnknownTitles.add(item.title)
    }
    retained.push(item)
  }
  if (!split) retained.sort(compareActivity)
  const parsedBinding = input.binding === undefined ? undefined : binding(input.binding)
  const parsedTasks = input.tasks === undefined ? undefined : tasks(input.tasks)
  const parsedRewind = input.rewind === undefined ? undefined : rewind(input.rewind)
  const parsedReceived = received(input.received)
  if (input.permissionMode !== undefined && !isClaudePermissionMode(input.permissionMode)) {
    throw new Error('dsh-claude: invalid sidecar permission mode')
  }
  if (input.promptSuggestion !== undefined && typeof input.promptSuggestion !== 'string') {
    throw new Error('dsh-claude: invalid sidecar prompt suggestion')
  }
  if ((input.binding !== undefined && parsedBinding === undefined)
    || (input.tasks !== undefined && parsedTasks === undefined)
    || (input.rewind !== undefined && parsedRewind === undefined)) {
    throw new Error('dsh-claude: invalid sidecar projection')
  }
  return {
    schemaVersion: SIDECAR_SCHEMA_VERSION,
    revision: input.revision,
    activities: retained,
    ...(parsedBinding === undefined ? {} : { binding: parsedBinding }),
    ...(parsedTasks === undefined ? {} : { tasks: parsedTasks }),
    ...(parsedRewind === undefined ? {} : { rewind: parsedRewind }),
    ...(input.permissionMode === undefined ? {} : { permissionMode: input.permissionMode }),
    ...(input.promptSuggestion === undefined ? {} : { promptSuggestion: input.promptSuggestion }),
    ...(parsedReceived === undefined ? {} : { received: parsedReceived }),
  }
}

function compareActivity(left: ClaudeActivityEvent, right: ClaudeActivityEvent): number {
  return left.turn - right.turn || left.step - right.step || left.ordinal - right.ordinal
}

function activityKey(value: ClaudeActivityEvent): string {
  return `${value.turn}:${value.step}:${value.ordinal}`
}

/** Durable titles of the progress frames {@link CLAUDE_PROGRESS_SUBTYPES} names.
 *
 *  A projection written before the plugin stopped recording that telemetry still
 *  carries up to a full window of those rows. Dropping them on the way in is what
 *  makes them stop costing anything: every later write rebuilds only the real
 *  activity, so the first write after the upgrade sheds the backlog instead of
 *  rebuilding ten thousand rows forever. */
const PROGRESS_STATUS_TITLES: ReadonlySet<string> = new Set(
  [...CLAUDE_PROGRESS_SUBTYPES].map(subtype => claudeStatusTitle(subtype)),
)

/** The same telemetry under the title it carried before it was classified as
 *  progress: the unknown-type fallback named those rows after the message type
 *  and filed them as warnings. */
const LEGACY_PROGRESS_TITLES: ReadonlySet<string> = new Set([
  `${CLAUDE_UNKNOWN_MESSAGE_PREFIX}tool_progress`,
])

function isProgressActivity(activity: ClaudeActivityEvent): boolean {
  if (activity.title === undefined) return false
  if (LEGACY_PROGRESS_TITLES.has(activity.title)) return true
  return activity.kind === 'status' && PROGRESS_STATUS_TITLES.has(activity.title)
}

function mergeActivities(
  existing: readonly ClaudeActivityEvent[],
  additions: readonly ClaudeActivityEvent[],
): ClaudeActivityEvent[] {
  // Progress telemetry never enters the projection, whoever offers it: a document
  // read off disk is pruned in `parseClaudeSidecar`, and this is the one door
  // every later activity comes through.
  const appended = additions.length === 1 ? additions[0] : undefined
  if (appended !== undefined && isProgressActivity(appended)) return existing as ClaudeActivityEvent[]
  // Appending one activity is the hot path: it runs once per SDK message inside
  // the streaming pump. `existing` is kept in canonical order (parse sorts, and
  // every branch below sorts), so an addition whose key sorts after the last
  // retained one is appended directly instead of rebuilding a Map and sorting
  // the whole window.
  const last = existing[existing.length - 1]
  if (appended !== undefined && (last === undefined || compareActivity(last, appended) < 0)) {
    return existing.length < MAX_ACTIVITIES
      ? [...existing, appended]
      : trimActivities([...existing, appended])
  }
  const merged = new Map(existing.map(item => [activityKey(item), item]))
  for (const item of additions) {
    if (!isProgressActivity(item)) merged.set(activityKey(item), item)
  }
  const sorted = [...merged.values()].sort(compareActivity)
  return sorted.length <= MAX_ACTIVITIES ? sorted : trimActivities(sorted)
}

/** The turns whose rows one write changed. Rows that only make room for new
 *  ones do not count: a reader keeps those it has. */
function turnsChangedBy(
  delta: ClaudeSidecarDelta,
  before: readonly ClaudeActivityEvent[],
  after: readonly ClaudeActivityEvent[],
): Iterable<number> {
  if (delta.kind === 'activity') return [delta.activity.turn]
  if (delta.kind !== 'sync') return []
  // A merge keeps the objects of the rows that it does not change.
  const old = new Set(before)
  const kept = new Set(after)
  return new Set([...before.filter(row => !kept.has(row)), ...after.filter(row => !old.has(row))].map(row => row.turn))
}

/** Cut a full window by what history loses least, not by age alone.
 *
 *  A long session that reached the cap at turn 84 had lost turns 1-65, while its root conversation (prose, tool calls, results) was
 *  only ~1,500 of the 10,000 rows. The rest was status chatter no transcript
 *  draws ("requesting", rate limit changes) and the internal calls of
 *  subagents. So rows of finished turns go in this order: status rows, then
 *  a subagent's own calls and results (its Agent card, lifecycle and final
 *  report stay), and only then the oldest rows. The running turn keeps all.
 *  @param sorted - the window in canonical order, longer than the cap. */
export function trimActivities(sorted: readonly ClaudeActivityEvent[]): ClaudeActivityEvent[] {
  let excess = sorted.length - TRIMMED_ACTIVITIES
  if (excess <= 0) return [...sorted]
  const currentTurn = sorted.reduce((turn, item) => Math.max(turn, item.turn), 0)
  const drop = new Set<ClaudeActivityEvent>()
  const tiers: ((item: ClaudeActivityEvent) => boolean)[] = [
    item => item.kind === 'status',
    // A Workflow agent's start and end rows stay: the team lists it by them.
    item => item.kind === 'subagent' && item.parentToolUseId !== undefined
      && !(isWorkflowAgentParent(item.parentToolUseId) && item.toolUseId === undefined),
  ]
  for (const tier of tiers) {
    for (const item of sorted) {
      if (excess === 0) break
      if (item.turn < currentTurn && !drop.has(item) && tier(item)) {
        drop.add(item)
        excess -= 1
      }
    }
  }
  const kept = drop.size === 0 ? [...sorted] : sorted.filter(item => !drop.has(item))
  if (excess <= 0) return kept
  // The running turn's start record stays: the working line counts from it.
  const start = kept.slice(0, excess).find(item => item.turn === currentTurn && item.kind === 'status' && item.phase === 'started' && item.title === 'Claude Code turn started')
  const rest = kept.slice(excess)
  return start === undefined ? rest : [start, ...rest.slice(1)]
}

function normalizeBinding(
  input: Omit<ClaudeSessionBoundEvent, 'sdkVersion'> & { sdkVersion?: string },
): ClaudeSessionBoundEvent {
  return {
    claudeSessionId: redactText(input.claudeSessionId, 512),
    sdkVersion: redactText(input.sdkVersion ?? SDK_VERSION, 128),
    cwd: redactText(input.cwd, 4_096),
    ...(input.cliVersion === undefined ? {} : { cliVersion: redactText(input.cliVersion, 128) }),
  }
}

/** Only disk documents can be split. The repository always returns a full v1 projection. */
const SPLIT_SCHEMA_VERSION = 2
const MAX_TAIL_ROWS = 256
const MAX_TAIL_BYTES = 256 * 1024

interface ActivityHistory {
  readonly digest: string
  readonly slot: 0 | 1
  readonly stamp: string
  readonly rows: ReadonlySet<ClaudeActivityEvent>
}

function digestOf(body: string | Uint8Array): string {
  return createHash('sha256').update(body).digest('hex')
}

// Two alternating slots bound the space left by interrupted writes. Only the head selects a slot.
function historyPath(target: string, slot: 0 | 1): string {
  return join(dirname(target), `${digestOf(basename(target))}.${slot}.history`)
}

/** The stamp and digest of the head this repository last read or wrote. */
interface HeadGeneration {
  readonly stamp: string
  readonly digest: string
}

function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT'
}

function stampOf(info: BigIntStats): string {
  return `${info.dev}:${info.ino}:${info.size}:${info.mtimeNs}`
}

// One module instance writes each session at a time. Reject overlapping repositories.
const publishing = new Set<string>()
async function stamp(path: string): Promise<string | undefined> {
  try {
    return stampOf(await stat(path, { bigint: true }))
  } catch (error) {
    if (missing(error)) return undefined
    throw error
  }
}

/** Read the bytes and the stamp of one file, so a concurrent rename cannot pair new bytes with an old stamp. */
async function readStamped(path: string): Promise<{ readonly data: string, readonly info: BigIntStats } | undefined> {
  let handle: FileHandle
  try {
    handle = await open(path, 'r')
  } catch (error) {
    if (missing(error)) return undefined
    throw error
  }
  try {
    const info = await handle.stat({ bigint: true })
    return { data: await handle.readFile('utf8'), info }
  } finally {
    await handle.close()
  }
}

// Hosts of several DSH profiles can share one sessions directory. A lock file per session
// serializes their writers. A crashed writer leaves its lock, so a lock becomes stale when its
// process no longer exists on this machine, or when it is older than any write can take.
const LOCK_TIMEOUT_MS = 5_000
const LOCK_STALE_MS = 10 * 60_000
const UNWRITTEN_LOCK_STALE_MS = 10_000
// A break lock is held for one read and one delete.
const BREAK_LOCK_STALE_MS = 30_000

interface SessionLock {
  readonly path: string
  readonly owner: string
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

function staleLock(text: string, age: number, maxAge = LOCK_STALE_MS): boolean {
  if (age > maxAge) return true
  const [host, pid] = text.split('\n')
  const id = Number(pid)
  // Creating the file and writing its owner are two steps.
  if (!host || !Number.isSafeInteger(id) || id <= 0) return age > UNWRITTEN_LOCK_STALE_MS
  return host === hostname() && !processExists(id)
}

// A writer that read a stale lock can act after another writer replaced it. So only the holder of
// the break lock deletes a stale lock, and it reads the lock again first: a fresh lock is never
// moved or deleted. Two writers can both delete a stale break lock, which needs a writer that died
// inside this function.
/** Returns true when the stale lock is gone. */
async function removeStaleLock(path: string): Promise<boolean> {
  const breaker: SessionLock = { path: `${path}.break`, owner: `${hostname()}\n${process.pid}\n${randomUUID()}\n` }
  try {
    await writeFile(breaker.path, breaker.owner, { mode: 0o600, flag: 'wx' })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    const holder = await readStamped(breaker.path)
    if (holder !== undefined && staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs), BREAK_LOCK_STALE_MS)) {
      await rm(breaker.path, { force: true })
    }
    return false
  }
  try {
    const holder = await readStamped(path)
    if (holder === undefined) return true
    if (!staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs))) return false
    await rm(path, { force: true })
    return true
  } finally {
    await unlockSession(breaker)
  }
}

async function lockSession(target: string, timeoutMs: number, closing: AbortSignal): Promise<SessionLock> {
  const path = `${target}.lock`
  const owner = `${hostname()}\n${process.pid}\n${randomUUID()}\n`
  const deadline = Date.now() + timeoutMs
  for (let attempt = 0; ; attempt++) {
    closing.throwIfAborted()
    try {
      await writeFile(path, owner, { mode: 0o600, flag: 'wx' })
      return { path, owner }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
    const holder = await readStamped(path)
    if (holder === undefined) continue
    if (staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs)) && await removeStaleLock(path)) continue
    if (Date.now() >= deadline) {
      const [host, pid] = holder.data.split('\n')
      throw new Error(`dsh-claude: sidecar lock ${path} is held by process ${pid || '?'} on ${host || '?'}`)
    }
    await new Promise(resolve => setTimeout(resolve, Math.min(5 * 2 ** attempt, 100)))
  }
}

async function assertLocked(lock: SessionLock): Promise<void> {
  const text = await readFile(lock.path, 'utf8').catch(error => {
    if (missing(error)) return undefined
    throw error
  })
  if (text !== lock.owner) throw new Error('dsh-claude: another writer took the sidecar lock')
}

/** Runs after the write settled, so it never turns a committed write into a failure. */
async function unlockSession(lock: SessionLock): Promise<void> {
  try {
    if (await readFile(lock.path, 'utf8') === lock.owner) await rm(lock.path, { force: true })
  } catch {
    // A lock left here becomes stale with this process or after LOCK_STALE_MS.
  }
}

/** Renaming the head is the commit point. Never report a failed write after that rename. */
async function publish(target: string, body: string): Promise<string> {
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, body, { mode: 0o600, flag: 'wx' })
    await chmod(temporary, 0o600)
    const version = await stamp(temporary)
    if (!version) throw new Error('dsh-claude: missing temporary sidecar')
    await rename(temporary, target)
    return version
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

export class ClaudeSidecarRepository {
  readonly root: string
  readonly legacyRoot: string | undefined
  readonly #pending = new Map<string, Promise<unknown>>()
  readonly #closing = new AbortController()
  /** Latest durable projection per session; disk is read once and written through. */
  readonly #latest = new Map<string, Promise<ClaudeSidecarProjection>>()
  readonly #history = new Map<string, ActivityHistory>()
  readonly #generation = new Map<string, HeadGeneration>()
  readonly #lockTimeoutMs: number
  readonly #listeners = new Map<string, Set<(delta: ClaudeSidecarNotification) => void>>()
  /** Names the counts of this process: after a restart they start again. */
  readonly #origin = Date.now().toString(36)
  /** Sessions that another writer changed: the counts from before miss its rows. */
  readonly #origins = new Map<string, string>()
  /** Notifications published per session, so a reader can spot a hole. */
  readonly #seq = new Map<string, number>()
  /** The count at which the rows of each turn last changed, per session. */
  readonly #turnSeq = new Map<string, Map<number, number>>()
  /** Streaming transcript segments not yet persisted, keyed by activity key. */
  readonly #live = new Map<string, Map<string, ClaudeActivityEvent>>()
  /** Monotonic revision boost so merged reads advance while text stays in memory. */
  readonly #boost = new Map<string, number>()
  readonly #flushTimers = new Map<string, ReturnType<typeof setTimeout>>()

  constructor(options: ClaudeSidecarRepositoryOptions = {}) {
    this.root = options.root ?? dshHomePath('plugins', 'dsh-claude', 'sessions')
    this.legacyRoot = options.legacyRoot
      ?? (options.root === undefined ? dshHomePath('plugins', 'dsh-claude-code', 'sessions') : undefined)
    this.#lockTimeoutMs = options.lockTimeoutMs ?? LOCK_TIMEOUT_MS
  }

  async read(sessionId: string): Promise<ClaudeSidecarProjection> {
    return await this.readAt(sessionId, projection => projection)
  }

  /** Hand `take` the projection and the count it stands at, in one step. After
   *  `read` settles, a change can come first: the count then includes a change
   *  that the projection does not have. */
  async readAt<T>(sessionId: string, take: (projection: ClaudeSidecarProjection, seq: number) => T): Promise<T> {
    await this.#pending.get(sessionId)?.catch(() => undefined)
    const base = await this.#base(sessionId)
    return take(this.#merged(sessionId, base), this.sequence(sessionId))
  }

  /** Names the counts of one session. A count is valid only with its origin. */
  origin(sessionId: string): string {
    return this.#origins.get(sessionId) ?? this.#origin
  }

  /** The turns whose rows changed after the count `seq`, dropped ones included. */
  changedTurns(sessionId: string, seq: number): number[] {
    return [...this.#turnSeq.get(sessionId) ?? []].filter(([, changed]) => changed > seq).map(([turn]) => turn)
  }

  /** Observe accepted changes for one session; returns the unsubscriber. */
  subscribe(sessionId: string, listener: (delta: ClaudeSidecarNotification) => void): () => void {
    let set = this.#listeners.get(sessionId)
    if (set === undefined) {
      set = new Set()
      this.#listeners.set(sessionId, set)
    }
    set.add(listener)
    return () => {
      set.delete(listener)
      if (set.size === 0) this.#listeners.delete(sessionId)
    }
  }

  /** Record streaming assistant prose without touching the disk on the hot
   *  path: subscribers are notified synchronously (as an append when the
   *  redacted text grows in place) and persistence is coalesced. */
  appendTranscriptText(
    sessionId: string,
    value: { turn: number; step: number; ordinal: number; text: string; renderer?: ClaudeRenderMode; answer?: true },
  ): void {
    const normalized = normalizeActivity({ kind: 'text', phase: 'updated', ...value })
    const key = activityKey(normalized)
    let overlay = this.#live.get(sessionId)
    if (overlay === undefined) {
      overlay = new Map()
      this.#live.set(sessionId, overlay)
    }
    const previous = overlay.get(key)
    overlay.set(key, normalized)
    this.#boost.set(sessionId, (this.#boost.get(sessionId) ?? 0) + 1)
    const text = normalized.text ?? ''
    const base = {
      turn: normalized.turn,
      step: normalized.step,
      ordinal: normalized.ordinal,
      ...(normalized.renderer === undefined ? {} : { renderer: normalized.renderer }),
      ...(normalized.answer === true ? { answer: true as const } : {}),
    }
    // Redaction may rewrite earlier characters once a secret completes, so a
    // non-prefix update falls back to a full-text replacement.
    // Becoming the answer changes no text, so it is always sent in full.
    this.#notify(sessionId, previous?.text !== undefined && text.startsWith(previous.text) && (normalized.answer === true) === (previous.answer === true)
      ? { kind: 'text', ...base, append: text.slice(previous.text.length) }
      : { kind: 'text', ...base, text }, [normalized.turn])
    this.#scheduleTextFlush(sessionId)
  }

  /** Persist any pending streaming transcript now (segment close, turn end). */
  flushTranscriptText(sessionId: string): Promise<void> {
    const timer = this.#flushTimers.get(sessionId)
    if (timer !== undefined) {
      clearTimeout(timer)
      this.#flushTimers.delete(sessionId)
    }
    return this.#flushLive(sessionId)
  }

  /** Settles when every row handed over so far is on disk or was refused. */
  async drain(): Promise<void> {
    await Promise.allSettled([...this.#live.keys()].map(sessionId => this.flushTranscriptText(sessionId)))
    while (this.#pending.size > 0) await Promise.allSettled([...this.#pending.values()])
  }

  /** Write no more. A write that waits for its turn or for another Host's
   *  lock is refused, like every later one, and the one on its way to disk
   *  ends first. Whoever writes these files next then meets none of them. */
  async close(): Promise<void> {
    this.#closing.abort(new Error('dsh-claude: the sidecar is closed'))
    while (this.#pending.size > 0) await Promise.allSettled([...this.#pending.values()])
  }

  /** How many notifications this session has published. */
  sequence(sessionId: string): number {
    return this.#seq.get(sessionId) ?? 0
  }

  /** Restate where the stream stands without changing anything.
   *
   *  A reader detects a lost delta from the hole the NEXT one leaves, which
   *  never comes when the lost delta was the last of a turn -- exactly the
   *  case that leaves a finished tool group pulsing forever. Called at turn
   *  settlement, this gives that reader the one line it needs to disagree. */
  checkpoint(sessionId: string): void {
    this.#deliver(sessionId, { kind: 'checkpoint', seq: this.sequence(sessionId) })
  }

  #notify(sessionId: string, delta: ClaudeSidecarDelta, turns: Iterable<number>): void {
    const seq = this.sequence(sessionId) + 1
    this.#seq.set(sessionId, seq)
    let changed = this.#turnSeq.get(sessionId)
    if (changed === undefined) this.#turnSeq.set(sessionId, changed = new Map())
    for (const turn of turns) changed.set(turn, seq)
    this.#deliver(sessionId, { ...delta, seq } as ClaudeSidecarNotification)
  }

  #deliver(sessionId: string, notification: ClaudeSidecarNotification): void {
    const set = this.#listeners.get(sessionId)
    if (set === undefined) return
    for (const listener of [...set]) {
      try {
        listener(notification)
      } catch {
        // A subscriber failure must never affect durable state.
      }
    }
  }

  #merged(sessionId: string, base: ClaudeSidecarProjection): ClaudeSidecarProjection {
    const overlay = this.#live.get(sessionId)
    const boost = this.#boost.get(sessionId) ?? 0
    if ((overlay === undefined || overlay.size === 0) && boost === 0) return base
    return {
      ...base,
      revision: base.revision + boost,
      ...(overlay === undefined || overlay.size === 0
        ? {}
        : { activities: mergeActivities(base.activities, [...overlay.values()]) }),
    }
  }

  #base(sessionId: string): Promise<ClaudeSidecarProjection> {
    const cached = this.#latest.get(sessionId)
    if (cached !== undefined) return cached
    // A simultaneous cold read and write must not load different history generations.
    const loading = this.#readNow(sessionId)
    this.#latest.set(sessionId, loading)
    void loading.catch(() => {
      if (this.#latest.get(sessionId) === loading) this.#latest.delete(sessionId)
    })
    return loading
  }

  #scheduleTextFlush(sessionId: string): void {
    if (this.#flushTimers.has(sessionId)) return
    const timer = setTimeout(() => {
      this.#flushTimers.delete(sessionId)
      // The overlay remains available for the next append or explicit flush.
      void this.#flushLive(sessionId).catch(() => undefined)
    }, TEXT_FLUSH_MS)
    timer.unref?.()
    this.#flushTimers.set(sessionId, timer)
  }

  async #flushLive(sessionId: string): Promise<void> {
    const overlay = this.#live.get(sessionId)
    if (overlay === undefined || overlay.size === 0) return
    const entries = [...overlay.entries()]
    await this.#update(sessionId, current => ({
      ...current,
      activities: mergeActivities(current.activities, entries.map(([, value]) => value)),
    }))
    for (const [key, value] of entries) {
      if (overlay.get(key) === value) overlay.delete(key)
    }
    if (overlay.size === 0) this.#live.delete(sessionId)
  }

  writeBinding(
    sessionId: string,
    value: Omit<ClaudeSessionBoundEvent, 'sdkVersion'> & { sdkVersion?: string },
  ): Promise<ClaudeSidecarProjection> {
    const normalized = normalizeBinding(value)
    return this.#update(sessionId, current => ({ ...current, binding: normalized }))
  }

  appendActivity(
    sessionId: string,
    value: ClaudeActivityInput & { turn: number; step: number; ordinal: number },
    timing?: HandoffTiming,
  ): Promise<ClaudeSidecarProjection> {
    const normalized = normalizeActivity(value)
    return this.#update(sessionId, current => ({
      ...current,
      activities: mergeActivities(current.activities, [normalized]),
    }), false, { kind: 'activity', activity: normalized }, timing)
  }

  /** Keep which DSH messages a Claude session has. */
  writeReceived(sessionId: string, claudeSessionId: string, messageIds: readonly string[]): Promise<ClaudeSidecarProjection> {
    const value = received({ claudeSessionId, messageIds })
    return this.#update(sessionId, current => (value === undefined ? current : { ...current, received: value }), true)
  }

  /** Record the mode the selector picked. No delta: the projection carries
   *  it as metadata, which the carrier refreshes on its own cadence. */
  writePermissionMode(sessionId: string, mode: ClaudePermissionMode): Promise<ClaudeSidecarProjection> {
    return this.#update(sessionId, current => ({ ...current, permissionMode: mode }), true)
  }

  /** Offer (or, with undefined, withdraw) the next-prompt suggestion. A write
   *  that changes nothing is skipped, so clearing at every turn start is free. */
  writePromptSuggestion(sessionId: string, value: string | undefined, timing?: HandoffTiming): Promise<ClaudeSidecarProjection> {
    const text = value === undefined ? undefined : redactText(value, MAX_PROMPT_SUGGESTION_CHARS)
    return this.#update(sessionId, ({ promptSuggestion: _previous, ...current }) => ({
      ...current,
      ...(text === undefined ? {} : { promptSuggestion: text }),
    }), true, text === undefined ? { kind: 'promptSuggestion' } : { kind: 'promptSuggestion', value: text }, timing)
  }

  writeTasks(sessionId: string, value: readonly ClaudeTaskInfo[]): Promise<ClaudeSidecarProjection> {
    // The board that is written depends on the stored one; the delta sent
    // to readers is filled in once it is known.
    const delta: { kind: 'tasks'; value: ClaudeTasksEvent } = { kind: 'tasks', value: normalizeTasksEvent(value) }
    return this.#update(sessionId, current => {
      delta.value = mergeTasksEvent(current.tasks, value)
      return { ...current, tasks: delta.value }
    }, false, delta)
  }

  /** Land one planned rewind: hidden ranges, surviving anchors, and the fork
   *  target the next Claude spawn consumes.
   *
   *  `droppedFromTurn` also drops the discarded turns' activity. The hidden
   *  ranges are surface seqs and activity records carry none, so a reader that
   *  works in turns — the plan panel, the task board — has nothing to filter
   *  on and would go on showing a plan the session no longer contains. This
   *  projection is rebuildable from the session log, so trimming it is not
   *  losing anything the log still holds. */
  writeRewind(sessionId: string, value: ClaudeRewindState, droppedFromTurn?: number): Promise<ClaudeSidecarProjection> {
    return this.#update(sessionId, current => ({
      ...current,
      rewind: value,
      ...(droppedFromTurn === undefined ? {} : {
        activities: current.activities.filter(activity => activity.turn < droppedFromTurn),
      }),
    }), false, { kind: 'sync' })
  }

  /** Remember where Claude's chain ended for one completed DSH turn. */
  recordRewindAnchor(sessionId: string, turn: number, uuid: string): Promise<ClaudeSidecarProjection> {
    return this.#update(sessionId, current => ({
      ...current,
      rewind: recordRewindAnchor(current.rewind ?? EMPTY_REWIND_STATE, { turn, uuid }),
    }))
  }

  /** Remember the working tree one DSH turn was admitted against. */
  recordRewindSnapshot(sessionId: string, turn: number, tree: string): Promise<ClaudeSidecarProjection> {
    return this.#update(sessionId, current => ({
      ...current,
      rewind: recordRewindSnapshot(current.rewind ?? EMPTY_REWIND_STATE, { turn, tree }),
    }))
  }

  /** Disarm the fork target once a Claude process has resumed at it, so a
   *  later respawn continues the rewound session instead of re-truncating it. */
  clearRewindPending(sessionId: string): Promise<ClaudeSidecarProjection> {
    return this.#update(sessionId, current => (current.rewind?.pending === undefined ? current : {
      ...current,
      rewind: { ranges: current.rewind.ranges, anchors: current.rewind.anchors, snapshots: current.rewind.snapshots },
    }))
  }

  importLegacy(sessionId: string, events: readonly SessionEvent[]): Promise<ClaudeSidecarProjection> {
    const importedActivities = events
      .filter(event => event.type === CLAUDE_ACTIVITY_EVENT)
      .map(event => activity(event.data))
      .filter((item): item is ClaudeActivityEvent => item !== undefined)
    const importedBinding = latestClaudeSessionBinding(events)
    const importedTasks = latestClaudeTasks(events)
    return this.#update(sessionId, current => ({
      ...current,
      activities: mergeActivities(importedActivities, current.activities),
      ...(current.binding !== undefined || importedBinding === undefined ? {} : { binding: normalizeBinding(importedBinding) }),
      ...(current.tasks !== undefined || importedTasks === undefined ? {} : { tasks: normalizeTasksEvent(importedTasks.tasks) }),
    }), true, { kind: 'sync' })
  }

  /** Whether this plugin keeps a record for the session: Claude Code ran it
   *  at least once. Read without loading the record. */
  hasRecord(sessionId: string): boolean {
    try {
      return existsSync(this.#path(sessionId))
    } catch {
      return false
    }
  }

  #path(sessionId: string, root = this.root): string {
    if (sessionId.length === 0 || sessionId.length > 1_024) throw new Error('dsh-claude: invalid session id')
    return join(root, `${Buffer.from(sessionId).toString('base64url')}.json`)
  }

  /** Apply one change to the in-memory projection and persist it.
   *
   *  Every change below is built from values the matching normalizer already
   *  produced — the very ones `parseClaudeSidecar` would run again — so
   *  re-parsing the document here re-redacted and re-bounded every retained
   *  activity on every write. On a session holding a full activity window that
   *  was tens of milliseconds per SDK message, inside the streaming pump.
   *  Untrusted data still enters through exactly one door: `#readNow` parses the
   *  document that comes off disk. What is left to check here are the invariants
   *  a change itself could break. */
  #update(
    sessionId: string,
    change: (current: ClaudeSidecarProjection) => Omit<ClaudeSidecarProjection, 'revision' | 'schemaVersion'> & Partial<Pick<ClaudeSidecarProjection, 'revision' | 'schemaVersion'>>,
    skipUnchanged = false,
    delta?: ClaudeSidecarDelta,
    timing?: HandoffTiming,
  ): Promise<ClaudeSidecarProjection> {
    const queued = timing ? performance.now() : 0
    const previous = this.#pending.get(sessionId) ?? Promise.resolve()
    const operation = previous.catch(() => undefined).then(async () => {
      this.#closing.signal.throwIfAborted()
      if (timing) timing.stateQueueMs = (timing.stateQueueMs ?? 0) + (performance.now() - queued)
      const current = await this.#base(sessionId)
      const changed = change(current)
      if (changed.activities.length > MAX_ACTIVITIES) {
        throw new Error('dsh-claude: activity window overflow')
      }
      if (skipUnchanged && isDeepStrictEqual(changed, current)) return current
      const next: ClaudeSidecarProjection = {
        ...changed,
        schemaVersion: SIDECAR_SCHEMA_VERSION,
        revision: current.revision + 1,
      }
      await this.#writeNow(sessionId, next, timing)
      this.#latest.set(sessionId, Promise.resolve(next))
      if (delta !== undefined) this.#notify(sessionId, delta, turnsChangedBy(delta, current.activities, next.activities))
      return next
    })
    this.#pending.set(sessionId, operation)
    void operation.finally(() => {
      if (this.#pending.get(sessionId) === operation) this.#pending.delete(sessionId)
    }).catch(() => undefined)
    return operation
  }

  async #readNow(sessionId: string, retry = true): Promise<ClaudeSidecarProjection> {
    const target = this.#path(sessionId)
    const file = await readStamped(target)
    if (file === undefined) {
      if (!retry) throw new Error('dsh-claude: missing sidecar head')
      this.#generation.delete(sessionId)
      this.#history.delete(sessionId)
      if (this.legacyRoot === undefined) return emptyProjection()
      try {
        return parseClaudeSidecar(JSON.parse(await readFile(this.#path(sessionId, this.legacyRoot), 'utf8')))
      } catch (error) {
        if (missing(error)) return emptyProjection()
        throw error
      }
    }
    // Record the generation of the bytes that were parsed, and only after they were accepted.
    const generation: HeadGeneration = { stamp: stampOf(file.info), digest: digestOf(file.data) }
    const head = record(JSON.parse(file.data))
    if (head?.schemaVersion !== SPLIT_SCHEMA_VERSION) {
      const projection = parseClaudeSidecar(head)
      this.#generation.set(sessionId, generation)
      this.#history.delete(sessionId)
      return projection
    }
    const { history: digest, slot } = head
    if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('dsh-claude: invalid history digest')
    if ((slot !== 0 && slot !== 1) || !Array.isArray(head.activities)) throw new Error('dsh-claude: invalid split sidecar')
    const path = historyPath(target, slot)
    const version = await stamp(path)
    let data: string
    try {
      data = await readFile(path, 'utf8')
      if (!version || digestOf(data) !== digest) throw new Error('dsh-claude: sidecar history checksum mismatch')
    } catch (error) {
      // A writer can retire this slot while a cold reader opens it. Reopen only a changed head.
      if (retry && await stamp(target) !== generation.stamp) return this.#readNow(sessionId, false)
      throw error
    }
    const prefix: unknown = JSON.parse(data)
    if (!Array.isArray(prefix) || !prefix.length) throw new Error('dsh-claude: invalid sidecar history')
    const projection = parseProjection({ ...head, activities: prefix.concat(head.activities) }, true)
    // Late activity can sort before the history. Identify the rows after validation and sorting.
    // If an upgrade pruned or redacted them, rebuild the history on the next write.
    const hotKeys = new Set(head.activities.map(activityKey))
    const rows = projection.activities.filter(row => !hotKeys.has(activityKey(row)))
    this.#generation.set(sessionId, generation)
    this.#history.set(sessionId, { digest, slot, stamp: version, rows: new Set(JSON.stringify(rows) === data ? rows : []) })
    return projection
  }

  async #writeNow(sessionId: string, projection: ClaudeSidecarProjection, timing?: HandoffTiming): Promise<void> {
    const checking = timing ? performance.now() : 0
    await mkdir(this.root, { recursive: true, mode: 0o700 })
    await chmod(this.root, 0o700)
    const target = this.#path(sessionId)
    if (publishing.has(target)) throw new Error('dsh-claude: concurrent sidecar writer')
    publishing.add(target)
    try {
      const lock = await lockSession(target, this.#lockTimeoutMs, this.#closing.signal)
      try {
        await this.#checkGeneration(sessionId, target)
        if (timing) timing.stateCheckMs = (timing.stateCheckMs ?? 0) + (performance.now() - checking)
        await this.#publishProjection(sessionId, target, projection, lock, this.#history.get(sessionId), timing)
      } finally {
        await unlockSession(lock)
      }
    } finally {
      publishing.delete(target)
    }
  }

  /** Refuse to write over a head or history that changed since this repository read or wrote it. */
  async #checkGeneration(sessionId: string, target: string): Promise<void> {
    const known = this.#generation.get(sessionId)
    const head = await stamp(target)
    let current = head === known?.stamp
    // A touch, restore or sync can change the stamp alone. Equal bytes are not another writer.
    if (!current && head !== undefined && known !== undefined) {
      const file = await readStamped(target)
      current = file !== undefined && digestOf(file.data) === known.digest
      if (file !== undefined && current) this.#generation.set(sessionId, { stamp: stampOf(file.info), digest: known.digest })
    }
    const previous = this.#history.get(sessionId)
    if (current && previous) {
      const path = historyPath(target, previous.slot)
      if (await stamp(path) !== previous.stamp) {
        const file = await readStamped(path)
        current = file !== undefined && digestOf(file.data) === previous.digest
        if (file !== undefined && current) this.#history.set(sessionId, { ...previous, stamp: stampOf(file.info) })
      }
    }
    if (current) return
    // Reload on the next write. Otherwise one rejection would refuse every later write of the session.
    this.#latest.delete(sessionId)
    this.#generation.delete(sessionId)
    this.#history.delete(sessionId)
    this.#origins.set(sessionId, Date.now().toString(36))
    throw new Error('dsh-claude: sidecar changed outside this repository')
  }

  async #publishProjection(
    sessionId: string,
    target: string,
    projection: ClaudeSidecarProjection,
    lock: SessionLock,
    previous?: ActivityHistory,
    timing?: HandoffTiming,
  ): Promise<void> {
    const rows = projection.activities
    // Merges preserve unchanged objects. Keep late insertions and replacements in the head,
    // even when their ordinal sorts near the start of the conversation.
    let history = previous
    let tail = previous ? rows.filter(row => !previous.rows.has(row)) : rows
    // A single Unicode row can approach the byte target. Amortize rotations over several rows.
    const overflow = tail.length > MAX_TAIL_ROWS || (tail.length >= 8 && Buffer.byteLength(JSON.stringify(tail)) > MAX_TAIL_BYTES)
    const invalidated = previous && (!previous.rows.size || rows.length !== tail.length + previous.rows.size)
    if (overflow || invalidated) {
      if (overflow) tail = tail.slice(-Math.min(16, Math.floor(tail.length / 4)))
      const hot = new Set(tail)
      const stable = rows.filter(row => !hot.has(row))
      history = undefined
      if (stable.length) {
        const rotating = timing ? performance.now() : 0
        const data = JSON.stringify(stable)
        const digest = digestOf(data)
        const slot = previous?.slot === 0 ? 1 : 0
        await assertLocked(lock)
        const version = await publish(historyPath(target, slot), data)
        history = { digest, slot, stamp: version, rows: new Set(stable) }
        if (timing) timing.historyRotateMs = (timing.historyRotateMs ?? 0) + (performance.now() - rotating)
      }
    }
    // Equal timestamps and sizes do not prove that the on-disk bytes survived unchanged.
    // Check the raw bytes without parsing, normalizing or serializing the archived objects.
    if (history && history === previous) {
      const start = timing ? performance.now() : 0
      const data = await readFile(historyPath(target, history.slot))
      const hashing = timing ? performance.now() : 0
      if (digestOf(data) !== history.digest) throw new Error('dsh-claude: sidecar history checksum mismatch')
      if (timing) {
        const end = performance.now()
        timing.historyReadMs = (timing.historyReadMs ?? 0) + (hashing - start)
        timing.historyHashMs = (timing.historyHashMs ?? 0) + (end - hashing)
        timing.historyVerifyMs = (timing.historyVerifyMs ?? 0) + (end - start)
      }
    }
    const head = history === undefined ? projection : {
      ...projection, schemaVersion: SPLIT_SCHEMA_VERSION, history: history.digest, slot: history.slot, activities: tail,
    }
    const headStart = timing ? performance.now() : 0
    const body = `${JSON.stringify(head)}\n`
    await assertLocked(lock)
    // A failed head rename leaves a new slot unreferenced. The next rotation replaces it.
    // Do not delete it: after a takeover of a stale lock, that slot can hold another writer's commit.
    const version = await publish(target, body)
    if (timing) timing.headPublishMs = (timing.headPublishMs ?? 0) + (performance.now() - headStart)
    this.#generation.set(sessionId, { stamp: version, digest: digestOf(body) })
    if (history) this.#history.set(sessionId, history)
    else this.#history.delete(sessionId)
    // The old head remains recoverable until its replacement has been published.
    if (previous && previous !== history) {
      await rm(historyPath(target, previous.slot), { force: true }).catch(() => undefined)
    }
  }
}
