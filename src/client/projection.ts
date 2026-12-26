import type { HostObservable, SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { ClaudeActivityEvent, ClaudeTasksEvent } from '../events.ts'
import type { ClaudeCommandView } from '../command-bridge.ts'
import type { RepositoryStatus } from '../repository-status.ts'
import type { ReviewComment } from '../review-comments.ts'
import type { ClaudeLoopView } from '../loop-schedule.ts'
import type { SideQuestionView } from '../side-question.ts'
import { CLAUDE_HISTORY_PATH, CLAUDE_PROJECTION_PATH, MAX_EXTRA_REPOSITORIES, PROJECTION_HISTORY_CHUNK, isClaudeRenderMode, type ClaudeProcessWait } from '../constants.ts'
import { MAX_MULTIPLEX_SESSIONS, ROUTE_BUDGET_MS } from '../plugin-budget.ts'
import { MAX_REWIND_RANGES, type ClaudeRewindRange } from '../rewind.ts'
import { isClaudePermissionMode, isClaudePermissionSelector, type ClaudePermissionModeView, type ClaudePermissionSelector } from '../permission-mode.ts'
import { pluginProjectionStream, pluginRead } from './plugin-transport.ts'

export interface ClaudeClientProjection {
  readonly schemaVersion: 1
  readonly revision: number
  readonly owned: boolean
  readonly commands: readonly ClaudeCommandView[]
  readonly activities: readonly ClaudeActivityEvent[]
  readonly tasks?: ClaudeTasksEvent
  /** Claude Code's guess at the next prompt, shown as composer ghost text. */
  readonly promptSuggestion?: string
  readonly repository?: RepositoryStatus
  /** Other checkouts the session wrote into, each with its own diff and PR. */
  readonly repositories?: readonly RepositoryStatus[]
  readonly reviewComments?: readonly ReviewComment[]
  /** Surface seq spans a rewind dropped; the chat suppresses their rows. */
  readonly rewind?: { readonly ranges: readonly ClaudeRewindRange[] }
  /** The Claude permission mode the next turn runs under, and whether a
   *  turn in flight holds it. Absent until the carrier's first metadata. */
  readonly permissionMode?: ClaudePermissionModeView
  /** Which access control to draw: this plugin's selector, or the Host's own.
   *  Absent until the first snapshot, when neither is drawn by this plugin. */
  readonly permissionSelector?: ClaudePermissionSelector
  /** What Claude Code has scheduled for this session (/loop wakeups, crons). */
  readonly loop?: ClaudeLoopView
  /** The last `/btw` of the session, until the person closes it. */
  readonly sideQuestion?: SideQuestionView
  readonly processWait?: ClaudeProcessWait
  /** Client-derived per-step activity slices with stable identities for
   *  untouched steps, so streaming re-renders only the active step. */
  readonly byStep?: ReadonlyMap<string, readonly ClaudeActivityEvent[]>
}

export const EMPTY_CLAUDE_PROJECTION: ClaudeClientProjection = {
  schemaVersion: 1,
  revision: 0,
  owned: false,
  commands: [],
  activities: [],
}

const RETRY_DELAY_MS = 2_000
/** The retry delay doubles while connections keep dying young, up to this. */
const MAX_RETRY_DELAY_MS = 60_000
/** A carrier that lived this long was healthy; the next failure starts over at the short delay. */
const HEALTHY_CARRIER_MS = 15_000
/** How long a hidden page keeps its carrier before letting it go. */
const HIDDEN_GRACE_MS = 60_000

function randomClientId(): string {
  const bytes = new Uint8Array(12)
  const source = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto
  if (typeof source?.getRandomValues === 'function') source.getRandomValues(bytes)
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256)
  return [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')
}

/** This page's name for its carrier, so the Host can tell its reconnect from another page's. */
export const CARRIER_CLIENT_ID = randomClientId()
/** Floor between carrier reopens forced by a desync. A carrier that is losing
 *  lines must not be answered with a reconnect per lost line. */
const RESYNC_COOLDOWN_MS = 5_000
/** Wait for the subscribed set to stop moving before reopening the carrier:
 *  mounting a session list changes it once per row. */
const SUBSCRIPTION_SETTLE_MS = 250
const NDJSON_SEPARATOR = String.fromCharCode(10)
/** Coalesce stream deltas into at most one React notification per frame. */
const FRAME_MS = 16
/** Typewriter smoothing: drain newly arrived prose over roughly this window,
 *  so the CLI's paragraph-sized deltas read as a continuous character flow. */
const REVEAL_WINDOW_MS = 1_200
/** A burst larger than this (redaction rewrite, reconnect catch-up) shows
 *  instantly instead of animating for a long stretch. */
const MAX_INSTANT_REVEAL = 4_000
const MAX_ACTIVITIES = 10_000
const MAX_COMMANDS = 2_000
const MAX_REPOSITORY_TEXT_CHARS = 1_024
const MAX_DIFF_CHARS = 256 * 1024
const MAX_CONFLICT_PATHS = 100
const MAX_REVIEW_COMMENTS = 50
/** Matches the server's cap on probed checkouts. */
const MAX_REPOSITORIES = MAX_EXTRA_REPOSITORIES
const MAX_REVIEW_COMMENT_CHARS = 2_000
const MAX_LOOP_JOBS = 64
const MAX_TRANSCRIPT_CHARS = 64_000

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function nonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function optionalBoundedString(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && value.length <= MAX_REPOSITORY_TEXT_CHARS)
}

function validateRepository(value: unknown): value is RepositoryStatus {
  const repository = record(value)
  if (repository === undefined
    || !['ready', 'not-repository', 'unavailable'].includes(String(repository.status))
    || typeof repository.cwd !== 'string'
    || repository.cwd.length > MAX_REPOSITORY_TEXT_CHARS
    || !optionalBoundedString(repository.root)
    || !optionalBoundedString(repository.branch)
    || !optionalBoundedString(repository.remote)
    || (repository.detached !== undefined && typeof repository.detached !== 'boolean')
    || (repository.worktree !== undefined && typeof repository.worktree !== 'boolean')
    || (repository.dirty !== undefined && typeof repository.dirty !== 'boolean')
    || (repository.upstream !== undefined && typeof repository.upstream !== 'boolean')
    || (repository.ahead !== undefined && !nonNegativeInteger(repository.ahead))
    || (repository.behind !== undefined && !nonNegativeInteger(repository.behind))
    || (repository.operation !== undefined && !['rebase', 'merge', 'cherry-pick', 'revert'].includes(String(repository.operation)))
    || (repository.pullRequestOnly !== undefined && typeof repository.pullRequestOnly !== 'boolean')
    || (repository.conflicts !== undefined && (!Array.isArray(repository.conflicts)
      || repository.conflicts.length > MAX_CONFLICT_PATHS
      || repository.conflicts.some(path => typeof path !== 'string' || path.length > MAX_REPOSITORY_TEXT_CHARS)))) return false
  if (repository.diff !== undefined) {
    const diff = record(repository.diff)
    if (diff === undefined
      || !nonNegativeInteger(diff.additions)
      || !nonNegativeInteger(diff.deletions)
      || !nonNegativeInteger(diff.files)
      || typeof diff.truncated !== 'boolean'
      || (diff.elided !== undefined && !(Array.isArray(diff.elided) && diff.elided.length <= 1_000 && diff.elided.every(item => typeof item === 'string')))
      || (diff.patch !== undefined && (typeof diff.patch !== 'string' || diff.patch.length > MAX_DIFF_CHARS))) return false
  }
  if (repository.pullRequest === undefined) return true
  const pullRequest = record(repository.pullRequest)
  if (pullRequest === undefined
    || !Number.isSafeInteger(pullRequest.number)
    || Number(pullRequest.number) <= 0
    || typeof pullRequest.title !== 'string'
    || pullRequest.title.length > MAX_REPOSITORY_TEXT_CHARS
    || typeof pullRequest.url !== 'string'
    || pullRequest.url.length > MAX_REPOSITORY_TEXT_CHARS
    || !['open', 'closed', 'merged'].includes(String(pullRequest.state))
    || typeof pullRequest.draft !== 'boolean'
    || !['approved', 'changes-requested', 'review-required', 'none'].includes(String(pullRequest.review))
    || !['passing', 'pending', 'failing', 'none'].includes(String(pullRequest.checks))
    || !optionalBoundedString(pullRequest.mergeState)
    || !optionalBoundedString(pullRequest.author)
    || !optionalBoundedString(pullRequest.baseBranch)
    || !optionalBoundedString(pullRequest.headCommit)
    || (pullRequest.createdAt !== undefined && (typeof pullRequest.createdAt !== 'string' || !Number.isFinite(Date.parse(pullRequest.createdAt))))
    || (pullRequest.mergedAt !== undefined && (typeof pullRequest.mergedAt !== 'string' || !Number.isFinite(Date.parse(pullRequest.mergedAt))))) return false
  try {
    const url = new URL(pullRequest.url)
    return url.protocol === 'https:' && url.hostname === 'github.com'
  } catch {
    return false
  }
}

/** Validate the public route envelope before publishing it to UI components. */
export function parseClaudeClientProjection(value: unknown): ClaudeClientProjection {
  let input = record(value)
  if (input === undefined
    || input.schemaVersion !== 1
    || !nonNegativeInteger(input.revision)
    || typeof input.owned !== 'boolean'
    || !Array.isArray(input.commands)
    || input.commands.length > MAX_COMMANDS
    || !Array.isArray(input.activities)
    || input.activities.length > MAX_ACTIVITIES) {
    throw new Error('invalid Claude sidecar projection')
  }
  for (const item of input.commands) {
    const command = record(item)
    if (command === undefined
      || typeof command.publicName !== 'string'
      || typeof command.claudeName !== 'string'
      || typeof command.description !== 'string'
      || (command.hint !== undefined && typeof command.hint !== 'string')
      || typeof command.prefixed !== 'boolean') throw new Error('invalid Claude command projection')
  }
  for (const item of input.activities) {
    const activity = record(item)
    if (activity === undefined
      || !nonNegativeInteger(activity.turn)
      || !nonNegativeInteger(activity.step)
      || !nonNegativeInteger(activity.ordinal)
      || typeof activity.kind !== 'string') throw new Error('invalid Claude sidecar activity')
  }
  const tasks = input.tasks === undefined ? undefined : record(input.tasks)
  if (tasks !== undefined && !Array.isArray(tasks.tasks)) throw new Error('invalid Claude tasks projection')
  if (input.repository !== undefined && !validateRepository(input.repository)) {
    throw new Error('invalid Claude repository projection')
  }
  // A list longer than this page expects is cut, not refused: the list is a
  // convenience beside the transcript, and refusing it refused the transcript.
  if (Array.isArray(input.repositories) && input.repositories.length > MAX_REPOSITORIES) {
    input = { ...input, repositories: input.repositories.slice(0, MAX_REPOSITORIES) }
  }
  if (input.repositories !== undefined && (!Array.isArray(input.repositories)
    || !input.repositories.every(validateRepository))) {
    throw new Error('invalid Claude repositories projection')
  }
  if (input.reviewComments !== undefined) {
    if (!Array.isArray(input.reviewComments) || input.reviewComments.length > MAX_REVIEW_COMMENTS) {
      throw new Error('invalid Claude review comment projection')
    }
    for (const item of input.reviewComments) {
      const comment = record(item)
      if (comment === undefined
        || typeof comment.id !== 'string' || comment.id.length === 0 || comment.id.length > 128
        || typeof comment.path !== 'string' || comment.path.length === 0 || comment.path.length > MAX_REPOSITORY_TEXT_CHARS
        || !nonNegativeInteger(comment.line)
        || (comment.side !== 'old' && comment.side !== 'new')
        || !optionalBoundedString(comment.root)
        || typeof comment.text !== 'string' || comment.text.length > MAX_REVIEW_COMMENT_CHARS) {
        throw new Error('invalid Claude review comment projection')
      }
    }
  }
  if (input.promptSuggestion !== undefined && typeof input.promptSuggestion !== 'string') {
    throw new Error('invalid Claude prompt suggestion projection')
  }
  if (input.permissionSelector !== undefined && !isClaudePermissionSelector(input.permissionSelector)) {
    throw new Error('invalid Claude permission selector projection')
  }
  if (input.permissionMode !== undefined) {
    const view = record(input.permissionMode)
    if (view === undefined || !isClaudePermissionMode(view.mode) || typeof view.locked !== 'boolean'
      || (view.autoSupported !== undefined && typeof view.autoSupported !== 'boolean')) {
      throw new Error('invalid Claude permission mode projection')
    }
  }
  if (input.loop !== undefined) {
    const loop = record(input.loop)
    const wakeup = loop?.wakeup === undefined ? undefined : record(loop.wakeup)
    const text = (value: unknown): boolean => value === undefined || (typeof value === 'string' && value.length <= MAX_REPOSITORY_TEXT_CHARS)
    const time = (value: unknown): boolean => value === undefined || (typeof value === 'number' && Number.isFinite(value))
    if (loop === undefined || !Array.isArray(loop.jobs) || loop.jobs.length > MAX_LOOP_JOBS
      || (loop.wakeup !== undefined && (wakeup === undefined || typeof wakeup.at !== 'number' || !Number.isFinite(wakeup.at) || !text(wakeup.reason) || !text(wakeup.prompt)))
      || loop.jobs.some(item => {
        const job = record(item)
        return job === undefined || typeof job.id !== 'string' || job.id.length > 128 || typeof job.prompt !== 'string' || job.prompt.length > MAX_REPOSITORY_TEXT_CHARS
          || typeof job.recurring !== 'boolean' || !text(job.schedule) || !text(job.human) || !time(job.nextAt)
      })) throw new Error('invalid Claude loop projection')
  }
  if (input.processWait !== undefined) {
    const wait = record(input.processWait)
    if (wait === undefined || !nonNegativeInteger(wait.busy) || !nonNegativeInteger(wait.limit) || wait.limit === 0) {
      throw new Error('invalid Claude process wait projection')
    }
  }
  if (input.sideQuestion !== undefined) {
    const view = record(input.sideQuestion)
    const text = (value: unknown): boolean => value === undefined || typeof value === 'string'
    if (view === undefined || typeof view.question !== 'string' || !text(view.answer) || !text(view.error)) throw new Error('invalid Claude side question projection')
  }
  if (input.rewind !== undefined) {
    const ranges = record(input.rewind)?.ranges
    if (!Array.isArray(ranges) || ranges.length > MAX_REWIND_RANGES) throw new Error('invalid Claude rewind projection')
    for (const item of ranges) {
      const range = record(item)
      if (range === undefined || !nonNegativeInteger(range.start) || !nonNegativeInteger(range.end)) {
        throw new Error('invalid Claude rewind projection')
      }
    }
  }
  return input as unknown as ClaudeClientProjection
}

/** Validate one incremental delta payload with the same rules as a snapshot. */
function validateEnvelopeFragment(fragment: Record<string, unknown>): void {
  parseClaudeClientProjection({ schemaVersion: 1, revision: 0, owned: false, commands: [], activities: [], ...fragment })
}

export function stepKeyOf(turn: number, step: number): string {
  return `${turn}:${step}`
}

function rowKey(row: { readonly turn: number; readonly step: number; readonly ordinal: number }): string {
  return `${row.turn}:${row.step}:${row.ordinal}`
}

/** The turns from `from` up to, not including, `before`. */
interface TurnRange { readonly from: number; readonly before: number }

const EMPTY_ACTIVITIES: readonly ClaudeActivityEvent[] = []

/** Identity-stable per-step slice; untouched steps never re-render while
 *  another step streams. Falls back to filtering for snapshot-only hooks. */
export function selectStepActivities(
  value: ClaudeClientProjection,
  turn: number,
  step: number,
): readonly ClaudeActivityEvent[] {
  const sliced = value.byStep?.get(stepKeyOf(turn, step))
  if (sliced !== undefined) return sliced
  const filtered = value.activities.filter(activity => activity.turn === turn && activity.step === step)
  return filtered.length === 0 ? EMPTY_ACTIVITIES : filtered
}

export interface ClaudeProjectionSource extends HostObservable<ClaudeClientProjection> {
  dispose(): void
  /** Apply one NDJSON line the store demultiplexed to this session. */
  feed(line: string): void
  /** `<origin>:<seq>`: this reducer has each change up to the count `seq` of
   *  the Host's counts `origin`. The carrier offers it, so the Host can answer
   *  with a `resume` line, or name the older turns that changed since. */
  resumeToken?(): string | undefined
  /** A new carrier is open. Its first lines can come before the snapshot or
   *  `resume` line that states where this session stands. */
  carrierOpened(): void
}

/** The part of `document` the carrier reads. */
export interface ClaudeCarrierDocument {
  readonly hidden?: boolean
  addEventListener: (type: 'visibilitychange', listener: () => void) => void
  removeEventListener?: (type: 'visibilitychange', listener: () => void) => void
}

function isAbort(error: unknown): boolean {
  return (error as { name?: unknown } | null | undefined)?.name === 'AbortError'
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, ms)
    ;(timer as { unref?: () => void }).unref?.()
  })
}

/** One session's reducer over the shared carrier's lines.
 *
 *  A source opens nothing. It used to hold a stream of its own, which made the
 *  plugin's connection count a function of how many sessions existed;
 *  {@link ClaudeProjectionStore} now owns the single carrier and feeds each
 *  session's lines here. `onDemand` reports whether anyone is watching, which
 *  is what the store uses to decide which sessions the carrier subscribes to. */
export interface ClaudeHistoryChunk {
  readonly activities: readonly ClaudeActivityEvent[]
  /** Present while still older turns of the range remain on the Host. */
  readonly historyBefore?: number
}

/** Ask the Host for the turns before `before`, down to `from`, about `rows` rows at most. */
export async function fetchClaudeHistory(sessionId: string, before: number, from: number, rows: number): Promise<ClaudeHistoryChunk> {
  const value = await pluginRead<unknown>(CLAUDE_HISTORY_PATH, 'fast', undefined, { query: { session: sessionId, before: String(before), from: String(from), rows: String(rows) } })
  const parsed = parseClaudeClientProjection({ schemaVersion: 1, revision: 0, owned: false, commands: [], activities: (value as { activities?: unknown } | undefined)?.activities })
  const next = (value as { historyBefore?: unknown } | undefined)?.historyBefore
  return { activities: parsed.activities, ...(nonNegativeInteger(next) ? { historyBefore: next } : {}) }
}

export function createClaudeProjectionSource(
  sessionId: string,
  onDemand: (active: boolean) => void = () => {},
  onDesync: (kind: string, detail: string) => void = () => {},
  loadHistory: (sessionId: string, before: number, from: number, rows: number) => Promise<ClaudeHistoryChunk> = fetchClaudeHistory,
): ClaudeProjectionSource {
  // The rule for older turns: this page has every row as of `position`, except
  // in the turns of `owed`. A snapshot restates the newest turns and adds each
  // older turn that can have changed since `position` to `owed`; an answer
  // takes its turns out. The history is complete when `owed` is empty.
  /** The last change this page got with none missing before it, and the newest turn it had then. */
  let position: { readonly origin: string; readonly seq: number; readonly turn: number } | undefined
  /** Turn ranges to ask the Host for, oldest first, apart from each other. */
  let owed: TurnRange[] = []
  /** The oldest turn that the last snapshot restated; nothing from here on is owed. */
  let restatedFrom = 0
  /** The request on its way, and the rows that lines brought since it left. */
  let asking: (TurnRange & { readonly newer: Set<string> }) | undefined
  let askedInVain = 0
  let askRows = PROJECTION_HISTORY_CHUNK
  let askAgain: ReturnType<typeof setTimeout> | undefined
  let snapshot = EMPTY_CLAUDE_PROJECTION
  let revision = 0
  /** Last carrier line this reducer applied, by the server's count. Undefined
   *  until a snapshot states where the stream stands. */
  let seq: number | undefined
  /** Whether the open carrier has stated this session's count yet, with a
   *  snapshot or a `resume` line. The Host subscribes before it reads the
   *  snapshot, so a session that is writing sends changes first. */
  let restated = false
  /** Whether a snapshot ever arrived. Changes that outrun the first one are
   *  kept but not shown: without it they read as a session with no plan, no
   *  repository and no owner. */
  let known = false
  let owned = false
  let commands: readonly ClaudeCommandView[] = []
  let tasks: ClaudeTasksEvent | undefined
  let promptSuggestion: string | undefined
  let repository: RepositoryStatus | undefined
  let repositories: readonly RepositoryStatus[] | undefined
  let reviewComments: readonly ReviewComment[] | undefined
  let rewind: ClaudeClientProjection['rewind']
  let permissionMode: ClaudePermissionModeView | undefined
  let permissionSelector: ClaudePermissionSelector | undefined
  let loop: ClaudeLoopView | undefined
  let sideQuestion: SideQuestionView | undefined
  let processWait: ClaudeProcessWait | undefined
  const byStep = new Map<string, ClaudeActivityEvent[]>()
  const stepOrder: { turn: number; step: number; key: string }[] = []
  /** Streaming prose still being revealed: full arrived text plus shown chars. */
  const reveal = new Map<string, { full: ClaudeActivityEvent; shown: number }>()
  let disposed = false
  let frame: ReturnType<typeof setTimeout> | number | undefined
  let usedAnimationFrame = false
  const listeners = new Set<() => void>()

  const ensureStep = (turn: number, step: number): ClaudeActivityEvent[] => {
    const key = stepKeyOf(turn, step)
    const existing = byStep.get(key)
    if (existing !== undefined) return existing
    const created: ClaudeActivityEvent[] = []
    byStep.set(key, created)
    const at = stepOrder.findIndex(entry => entry.turn > turn || (entry.turn === turn && entry.step > step))
    stepOrder.splice(at === -1 ? stepOrder.length : at, 0, { turn, step, key })
    return created
  }

  const upsertActivity = (activity: ClaudeActivityEvent): void => {
    const key = stepKeyOf(activity.turn, activity.step)
    // Copy-on-write: only the touched step's slice changes identity.
    const next = ensureStep(activity.turn, activity.step).slice()
    const index = next.findIndex(item => item.ordinal === activity.ordinal)
    if (index === -1) {
      const at = next.findIndex(item => item.ordinal > activity.ordinal)
      next.splice(at === -1 ? next.length : at, 0, activity)
    } else {
      next[index] = activity
    }
    byStep.set(key, next)
  }

  const reset = (activities: readonly ClaudeActivityEvent[]): void => {
    byStep.clear()
    stepOrder.length = 0
    reveal.clear()
    // Snapshot activities arrive globally sorted, so plain pushes stay ordered.
    for (const activity of activities) ensureStep(activity.turn, activity.step).push(activity)
  }

  /** Advance every pending typewriter reveal by one frame's worth of characters.
   *  The per-frame step scales with the backlog so any burst drains in roughly
   *  REVEAL_WINDOW_MS. Returns whether another frame is still needed. */
  const advanceReveals = (): boolean => {
    let remaining = false
    for (const [key, entry] of reveal) {
      const total = entry.full.text?.length ?? 0
      if (entry.shown >= total) {
        reveal.delete(key)
        continue
      }
      const step = Math.max(1, Math.ceil((total - entry.shown) * FRAME_MS / REVEAL_WINDOW_MS))
      entry.shown = Math.min(total, entry.shown + step)
      upsertActivity({ ...entry.full, text: (entry.full.text ?? '').slice(0, entry.shown) })
      if (entry.shown >= total) reveal.delete(key)
      else remaining = true
    }
    return remaining
  }

  const publish = (): void => {
    frame = undefined
    if (disposed) return
    const revealing = advanceReveals()
    const activities: ClaudeActivityEvent[] = []
    for (const entry of stepOrder) {
      const slice = byStep.get(entry.key)
      if (slice !== undefined) for (const item of slice) activities.push(item)
    }
    snapshot = {
      schemaVersion: 1,
      revision,
      owned,
      commands,
      activities,
      ...(tasks === undefined ? {} : { tasks }),
      ...(promptSuggestion === undefined ? {} : { promptSuggestion }),
      ...(repository === undefined ? {} : { repository }),
      ...(repositories === undefined ? {} : { repositories }),
      ...(reviewComments === undefined ? {} : { reviewComments }),
      ...(rewind === undefined ? {} : { rewind }),
      ...(permissionMode === undefined ? {} : { permissionMode }),
      ...(permissionSelector === undefined ? {} : { permissionSelector }),
      ...(loop === undefined ? {} : { loop }),
      ...(sideQuestion === undefined ? {} : { sideQuestion }),
      ...(processWait === undefined ? {} : { processWait }),
      byStep: new Map(byStep),
    }
    for (const listener of [...listeners]) listener()
    if (revealing) schedulePublish()
  }

  const cancelFrame = (): void => {
    if (frame === undefined) return
    if (usedAnimationFrame) {
      (globalThis as { cancelAnimationFrame?: (handle: number) => void }).cancelAnimationFrame?.(frame as number)
    } else {
      clearTimeout(frame as ReturnType<typeof setTimeout>)
    }
    frame = undefined
  }

  /** Add the turns from `from` up to `before` to those the Host is asked for. */
  const owe = (from: number, before: number): void => {
    let range = { from, before: Math.min(before, restatedFrom) }
    if (range.from >= range.before) return
    const apart: TurnRange[] = []
    for (const other of owed) {
      if (other.before < range.from || other.from > range.before) apart.push(other)
      else range = { from: Math.min(other.from, range.from), before: Math.max(other.before, range.before) }
    }
    owed = [...apart, range].sort((left, right) => left.from - right.from)
  }

  /** Put the Host's `rows` in place of the turns from `from` up to `before`,
   *  under the rows that lines brought while the answer was on its way. */
  const restate = (from: number, before: number, rows: readonly ClaudeActivityEvent[], newer: ReadonlySet<string>): void => {
    const kept: ClaudeActivityEvent[] = []
    for (let index = stepOrder.length - 1; index >= 0; index -= 1) {
      const { turn, key } = stepOrder[index]!
      if (turn < from || turn >= before) continue
      kept.push(...(byStep.get(key) ?? []).filter(item => newer.has(rowKey(item))))
      byStep.delete(key)
      stepOrder.splice(index, 1)
    }
    for (const item of rows) if (item.turn >= from && item.turn < before) ensureStep(item.turn, item.step).push(item)
    for (const item of kept) upsertActivity(item)
  }

  /** Fetch the owed turns a piece at a time, newest first, until none are left. */
  const loadOlder = (): void => {
    if (disposed || asking !== undefined) return
    clearTimeout(askAgain)
    const range = owed.pop()
    if (range === undefined) return
    const request = { ...range, newer: new Set<string>() }
    asking = request
    const askedAt = Date.now()
    loadHistory(sessionId, range.before, range.from, askRows).then((chunk) => {
      asking = undefined
      if (disposed) return
      askedInVain = 0
      const from = chunk.historyBefore ?? range.from
      // A snapshot that came first has restated the turns from `restatedFrom` on.
      restate(from, Math.min(range.before, restatedFrom), chunk.activities, request.newer)
      owe(range.from, from)
      revision += 1
      schedulePublish()
      loadOlder()
    }, () => {
      asking = undefined
      if (disposed) return
      owe(range.from, range.before)
      // An answer that did not arrive in its time is too much for this connection.
      if (Date.now() - askedAt >= ROUTE_BUDGET_MS.fast) askRows = Math.max(1, Math.floor(askRows / 2))
      askedInVain += 1
      askAgain = setTimeout(() => { if (listeners.size > 0) loadOlder() }, Math.min(MAX_RETRY_DELAY_MS, RETRY_DELAY_MS * 2 ** (askedInVain - 1)))
      ;(askAgain as { unref?: () => void }).unref?.()
    })
  }

  const schedulePublish = (): void => {
    if (disposed || !known || frame !== undefined || listeners.size === 0) return
    const raf = (globalThis as { requestAnimationFrame?: (callback: () => void) => number }).requestAnimationFrame
    if (typeof raf === 'function') {
      usedAnimationFrame = true
      frame = raf(publish)
    } else {
      usedAnimationFrame = false
      frame = setTimeout(publish, FRAME_MS)
    }
  }

  const applyText = (event: Record<string, unknown>): boolean => {
    const { turn, step, ordinal, append, text, renderer, answer } = event
    if (!nonNegativeInteger(turn) || !nonNegativeInteger(step) || !nonNegativeInteger(ordinal)) return false
    if (append !== undefined && (typeof append !== 'string' || append.length > MAX_TRANSCRIPT_CHARS)) return false
    if (text !== undefined && (typeof text !== 'string' || text.length > MAX_TRANSCRIPT_CHARS)) return false
    if (append === undefined && text === undefined) return false
    const revealKey = `${turn}:${step}:${ordinal}`
    const slice = byStep.get(stepKeyOf(turn, step))
    const existing = slice?.find(item => item.ordinal === ordinal)
    const pending = reveal.get(revealKey)
    if (existing === undefined && pending === undefined && typeof text !== 'string') {
      // ponytail: an append without its base waits for the next snapshot line
      return false
    }
    // Appends extend the full arrived text, which may be ahead of the
    // currently revealed prefix stored in byStep.
    const baseText = pending?.full.text ?? existing?.text ?? ''
    const fullText = (typeof text === 'string' ? text : `${baseText}${append as string}`).slice(0, MAX_TRANSCRIPT_CHARS)
    const template = pending?.full ?? existing ?? {
      turn,
      step,
      ordinal,
      kind: 'text' as const,
      phase: 'updated' as const,
      // The stamp travels with the prose so a natively drawn step is not also
      // drawn by the plugin transcript while it streams.
      ...(isClaudeRenderMode(renderer) ? { renderer } : {}),
    }
    // The answer stamp arrives on a later full-text line, after the base.
    const full = { ...template, text: fullText, ...(answer === true ? { answer: true as const } : {}) }
    const shown = Math.min(pending?.shown ?? existing?.text?.length ?? 0, fullText.length)
    // DSH draws natively stamped prose itself and the plugin transcript skips
    // it, so a typewriter reveal of it only re-published the projection every
    // frame for nothing (measured cost while streaming, 2026-12-05).
    if (full.renderer === 'native' || fullText.length - shown > MAX_INSTANT_REVEAL) {
      reveal.delete(revealKey)
      upsertActivity(full)
      return true
    }
    reveal.set(revealKey, { full, shown })
    upsertActivity({ ...full, text: fullText.slice(0, shown) })
    return true
  }

  /** This reducer is behind the server and cannot catch up on its own: only a
   *  fresh snapshot can. Reported as well as acted on, because a silent
   *  self-heal hides how often the carrier is losing lines.
   *
   *  Numbering stops until that snapshot arrives and states it again; every
   *  line in between would only be measured against a count already known to
   *  be wrong.
   *
   *  Before the open carrier has restated this session, that snapshot is on its
   *  way. Asking for another one would drop the carrier that brings it. */
  const desync = (kind: string, detail: string): void => {
    if (!restated) return
    seq = undefined
    onDesync(kind, `${sessionId}: ${detail}`)
  }

  /** A numbered line was applied. `position` follows only while no count is
   *  missing: after a hole it stays, until a snapshot fills the hole. */
  const advance = (count: number, turn?: unknown): void => {
    seq = count
    if (position === undefined || count !== position.seq + 1) return
    position = { ...position, seq: count, turn: nonNegativeInteger(turn) ? Math.max(position.turn, turn) : position.turn }
  }

  const applyLine = (line: string): void => {
    const trimmed = line.trim()
    if (trimmed.length === 0) return
    let value: unknown
    try {
      value = JSON.parse(trimmed)
    } catch {
      return
    }
    const event = record(value)
    if (event === undefined || typeof event.type !== 'string') return
    if (event.type === 'resume' || event.type === 'snapshot') restated = true
    // A checkpoint carries no change: it only restates where the stream ended,
    // which is the sole way a turn's LAST lost delta ever becomes visible.
    // The Host stands where this reducer does, so the snapshot it would send is
    // already held, but for the turns still owed. Anything else is a hole.
    if (event.type === 'resume') {
      if (position === undefined || event.seq !== position.seq) {
        desync('projection-gap', `resume at ${String(event.seq)}, applied ${String(position?.seq)}`)
        return
      }
      seq = position.seq
      loadOlder()
      return
    }
    if (event.type === 'checkpoint') {
      if (nonNegativeInteger(event.seq) && seq !== undefined && event.seq !== seq) {
        desync('projection-gap', `checkpoint at ${event.seq}, applied ${seq}`)
      }
      return
    }
    // A snapshot restates the whole projection rather than extending it, so it
    // is never measured against the count -- it IS the new count.
    if (event.type !== 'snapshot' && nonNegativeInteger(event.seq) && seq !== undefined && event.seq !== seq + 1) {
      desync('projection-gap', `expected ${seq + 1}, received ${event.seq}`)
    }
    try {
      switch (event.type) {
        case 'snapshot': {
          const next = parseClaudeClientProjection(event)
          const rewound = JSON.stringify(rewind?.ranges ?? []) !== JSON.stringify(next.rewind?.ranges ?? [])
          known = true
          seq = nonNegativeInteger(event.seq) ? event.seq : undefined
          revision = next.revision
          owned = next.owned
          commands = next.commands
          tasks = next.tasks
          promptSuggestion = next.promptSuggestion
          repository = next.repository
          repositories = next.repositories
          reviewComments = next.reviewComments
          rewind = next.rewind
          permissionMode = next.permissionMode
          permissionSelector = next.permissionSelector
          loop = next.loop
          sideQuestion = next.sideQuestion
          processWait = next.processWait
          // A trimmed snapshot restates only the newest turns. Older turns
          // already held stay on the page: fetching them again on every
          // reconnect is the cost the trimming exists to avoid.
          restatedFrom = nonNegativeInteger(event.historyBefore) ? event.historyBefore : 0
          for (const { full } of reveal.values()) upsertActivity(full)
          const kept: ClaudeActivityEvent[] = []
          for (const entry of stepOrder) {
            if (entry.turn >= restatedFrom) break
            for (const item of byStep.get(entry.key) ?? []) kept.push(item)
          }
          reset([...kept, ...next.activities])
          const stillOwed = owed
          owed = []
          for (const range of stillOwed) owe(range.from, range.before)
          if (position === undefined) owe(0, restatedFrom)
          // A count of another origin does not tell which turns changed.
          else if (position.origin !== event.origin) owe(rewound ? 0 : position.turn, restatedFrom)
          if (Array.isArray(event.changed)) for (const turn of event.changed) if (nonNegativeInteger(turn)) owe(turn, turn + 1)
          position = typeof event.origin === 'string' && seq !== undefined
            ? { origin: event.origin, seq, turn: next.activities.at(-1)?.turn ?? 0 }
            : undefined
          queueMicrotask(loadOlder)
          break
        }
        case 'text':
          if (!applyText(event)) {
            // Either the line is unusable, or it appends to prose this reducer
            // does not have -- and a base it never received is the same hole a
            // dropped delta leaves. Before the first snapshot there is no count
            // to be behind, and an early append is just arrival order.
            if (seq !== undefined) desync('projection-delta-rejected', 'text not applied')
            return
          }
          revision += 1
          break
        case 'activity':
          validateEnvelopeFragment({ activities: [event.activity] })
          upsertActivity(event.activity as ClaudeActivityEvent)
          asking?.newer.add(rowKey(event.activity as ClaudeActivityEvent))
          revision += 1
          break
        case 'tasks':
          validateEnvelopeFragment({ tasks: event.value })
          tasks = event.value as ClaudeTasksEvent
          revision += 1
          break
        case 'promptSuggestion':
          validateEnvelopeFragment(event.value === undefined ? {} : { promptSuggestion: event.value })
          promptSuggestion = event.value as string | undefined
          revision += 1
          break
        case 'meta':
          validateEnvelopeFragment({
            owned: event.owned,
            processWait: event.processWait,
            commands: event.commands,
            ...(event.repository === undefined ? {} : { repository: event.repository }),
            ...(event.repositories === undefined ? {} : { repositories: event.repositories }),
            ...(event.reviewComments === undefined ? {} : { reviewComments: event.reviewComments }),
            ...(event.permissionMode === undefined ? {} : { permissionMode: event.permissionMode }),
            ...(event.permissionSelector === undefined ? {} : { permissionSelector: event.permissionSelector }),
            ...(event.loop === undefined ? {} : { loop: event.loop }),
          })
          processWait = event.processWait as ClaudeProcessWait | undefined
          loop = event.loop as ClaudeLoopView | undefined
          owned = event.owned as boolean
          commands = event.commands as readonly ClaudeCommandView[]
          repository = event.repository as RepositoryStatus | undefined
          repositories = event.repositories as readonly RepositoryStatus[] | undefined
          reviewComments = event.reviewComments as readonly ReviewComment[] | undefined
          // A meta line without the mode is a Host that could not read it
          // this round; the last known mode stays rather than flickering off.
          if (event.permissionMode !== undefined) permissionMode = event.permissionMode as ClaudePermissionModeView
          permissionSelector = event.permissionSelector as ClaudePermissionSelector | undefined
          revision += 1
          break
        case 'sideQuestion':
          validateEnvelopeFragment({ sideQuestion: event.value })
          sideQuestion = event.value as SideQuestionView | undefined
          revision += 1
          break
        default:
          // A ping, or a kind this bundle predates. Its payload is ignored, but a
          // sequenced line still advances the count: leaving it where it was would
          // make the NEXT line read as a hole and drop a healthy stream into a
          // resync. Nothing visible changed, so nothing is published.
          if (nonNegativeInteger(event.seq)) advance(event.seq)
          return
      }
    } catch {
      // Keeping the last verified state visible is right -- mounted UI must not
      // disappear over one bad line -- but staying silent about it is what let a
      // dropped tool result read as a tool that never finished.
      desync('projection-delta-rejected', `rejected ${event.type}`)
      return
    }
    if (nonNegativeInteger(event.seq)) advance(event.seq, record(event.activity)?.turn ?? event.turn)
    schedulePublish()
  }

  return {
    getSnapshot: () => snapshot,
    feed: applyLine,
    carrierOpened: () => { restated = false },
    resumeToken: () => position === undefined ? undefined : `${position.origin}:${position.seq}`,
    subscribe(listener) {
      if (disposed) return () => {}
      listeners.add(listener)
      // EVERY subscriber renews the interest, not just the first one. The lane
      // set is an LRU, and a standing background watcher holds a listener on
      // sessions nobody is looking at -- so a first-subscriber-only signal let
      // the session the user then opened stay at the cold end and lose its
      // lane, which is a transcript that renders nothing.
      onDemand(true)
      return () => {
        listeners.delete(listener)
        if (listeners.size !== 0) return
        cancelFrame()
        onDemand(false)
      }
    },
    dispose() {
      disposed = true
      listeners.clear()
      cancelFrame()
      clearTimeout(askAgain)
      onDemand(false)
    },
  }
}

/** The carrier URL, offering the Host what each lane already holds.
 *
 *  Every reopen used to restate every lane: opening one more session re-sent
 *  the snapshots of all the others, measured at about 28 MB for nine lanes in
 *  six minutes. A lane that is still current costs a `resume` line. */
export function carrierPath(lanes: readonly string[], tokenFor: (sessionId: string) => string | undefined): string {
  const have = lanes.flatMap(sessionId => {
    const token = tokenFor(sessionId)
    return token === undefined ? [] : [`${encodeURIComponent(sessionId)}:${token}`]
  })
  return `${CLAUDE_PROJECTION_PATH}/multi?sessions=${lanes.map(encodeURIComponent).join(',')}&client=${CARRIER_CLIENT_ID}`
    + (have.length === 0 ? '' : `&have=${have.join(',')}`)
}

/** Whether two lane sets carry the same sessions. Order is the LRU's business,
 *  not the carrier's: the server reads `sessions=` as a set. */
function sameLanes(before: readonly string[], after: readonly string[]): boolean {
  if (before.length !== after.length) return false
  const held = new Set(before)
  return after.every(sessionId => held.has(sessionId))
}

/**
 * Every session's projection over ONE connection.
 *
 * The plugin used to open an NDJSON stream per session, so its share of the
 * browser's small per-origin connection budget grew with the number of Claude
 * sessions — and the overview panel subscribes one per LISTED session, not per
 * open one. Past a handful of sessions the plugin's own settings panel could no
 * longer get a connection at all, which is the failure this class exists to
 * make impossible: the carrier is one connection whatever the session count.
 *
 * `source(sessionId)` keeps its shape, so consumers are unaware of any of this.
 */
export class ClaudeProjectionStore {
  readonly #sources = new Map<string, ClaudeProjectionSource>()
  /** Sessions with at least one live subscriber, newest interest last. */
  readonly #wanted = new Set<string>()
  readonly #open: (path: string, cancel: AbortSignal) => Promise<ReadableStreamDefaultReader<Uint8Array>>
  readonly #retryDelayMs: number
  readonly #settleMs: number
  readonly #report: (kind: string, detail: string) => void
  readonly #resyncCooldownMs: number
  #resyncedAt = 0
  /** Set while a hole waits for the floor between two resyncs. */
  #resyncTimer: ReturnType<typeof setTimeout> | undefined
  /** Whether the carrier is in a run of failures. One report per outage: the
   *  retry loop runs every couple of seconds and a beacon per attempt would
   *  be the plugin reporting its own noise. */
  #carrierFailing = false
  #controller: AbortController | undefined
  #settle: ReturnType<typeof setTimeout> | undefined
  #running = false
  #disposed = false
  /** Set while the page has been hidden long enough to give the carrier up. */
  #paused = false
  #hiddenTimer: ReturnType<typeof setTimeout> | undefined
  #unwatchVisibility: (() => void) | undefined
  readonly #maxRetryDelayMs: number
  readonly #hiddenGraceMs: number

  constructor(options: {
    open?: (path: string, cancel: AbortSignal) => Promise<ReadableStreamDefaultReader<Uint8Array>>
    retryDelayMs?: number
    settleMs?: number
    /** Where a desync is reported; the DSH log by way of client diagnostics. */
    report?: (kind: string, detail: string) => void
    resyncCooldownMs?: number
    maxRetryDelayMs?: number
    hiddenGraceMs?: number
    /** The page whose visibility decides whether the carrier is worth holding. */
    document?: ClaudeCarrierDocument
  } = {}) {
    this.#open = options.open ?? ((path, cancel) => pluginProjectionStream(path, cancel))
    this.#retryDelayMs = options.retryDelayMs ?? RETRY_DELAY_MS
    this.#maxRetryDelayMs = options.maxRetryDelayMs ?? Math.max(MAX_RETRY_DELAY_MS, this.#retryDelayMs)
    this.#hiddenGraceMs = options.hiddenGraceMs ?? HIDDEN_GRACE_MS
    this.#watchVisibility(options.document ?? (globalThis as { document?: ClaudeCarrierDocument }).document)
    this.#settleMs = options.settleMs ?? SUBSCRIPTION_SETTLE_MS
    this.#report = options.report ?? (() => {})
    this.#resyncCooldownMs = options.resyncCooldownMs ?? RESYNC_COOLDOWN_MS
  }

  source(sessionId: string): ClaudeProjectionSource {
    let source = this.#sources.get(sessionId)
    if (source === undefined) {
      source = createClaudeProjectionSource(
        sessionId,
        active => { this.#demand(sessionId, active) },
        (kind, detail) => { this.#resync(kind, detail) },
      )
      this.#sources.set(sessionId, source)
    }
    return source
  }

  /** Reopen the carrier so every lane is restated from a fresh snapshot.
   *
   *  One session noticed the hole, but the carrier is shared and a dropped
   *  line is a property of the carrier, so the others are suspect too --
   *  reopening restates all of them for the price of the one reconnect. */
  #resync(kind: string, detail: string): void {
    if (this.#disposed) return
    this.#report(kind, detail)
    if (this.#resyncTimer !== undefined) return
    const wait = this.#resyncedAt + this.#resyncCooldownMs - Date.now()
    const reopen = (): void => {
      this.#resyncTimer = undefined
      this.#resyncedAt = Date.now()
      this.#reopen()
    }
    if (wait <= 0) return reopen()
    this.#resyncTimer = setTimeout(reopen, wait)
    ;(this.#resyncTimer as { unref?: () => void }).unref?.()
  }

  /** A page nobody is looking at needs no live transcript. Left open, its
   *  carrier kept reconnecting and re-downloading snapshots for as long as the
   *  tab existed; it now lets go after a grace and reopens when shown again,
   *  when a fresh snapshot restates whatever it missed. */
  #watchVisibility(page: ClaudeCarrierDocument | undefined): void {
    if (page === undefined || typeof page.addEventListener !== 'function') return
    const changed = (): void => {
      if (this.#disposed) return
      if (page.hidden === true) {
        if (this.#hiddenTimer !== undefined || this.#paused) return
        const timer = setTimeout(() => {
          this.#hiddenTimer = undefined
          if (this.#disposed || page.hidden !== true) return
          this.#paused = true
          this.#controller?.abort()
          this.#controller = undefined
        }, this.#hiddenGraceMs)
        ;(timer as { unref?: () => void }).unref?.()
        this.#hiddenTimer = timer
        return
      }
      if (this.#hiddenTimer !== undefined) clearTimeout(this.#hiddenTimer)
      this.#hiddenTimer = undefined
      if (!this.#paused) return
      this.#paused = false
      this.#reopen()
    }
    page.addEventListener('visibilitychange', changed)
    this.#unwatchVisibility = () => { page.removeEventListener?.('visibilitychange', changed) }
    changed()
  }

  dispose(): void {
    this.#disposed = true
    if (this.#hiddenTimer !== undefined) clearTimeout(this.#hiddenTimer)
    this.#hiddenTimer = undefined
    this.#unwatchVisibility?.()
    if (this.#settle !== undefined) clearTimeout(this.#settle)
    this.#settle = undefined
    clearTimeout(this.#resyncTimer)
    this.#controller?.abort()
    this.#controller = undefined
    for (const source of this.#sources.values()) source.dispose()
    this.#sources.clear()
    this.#wanted.clear()
  }

  /** Note interest and reopen the carrier once the set stops moving. Mounting
   *  a session list would otherwise reopen it once per row. */
  #demand(sessionId: string, active: boolean): void {
    if (this.#disposed) return
    const before = this.#lanes()
    if (active) {
      // Re-inserting moves it to the end, so the LRU drops the coldest lane.
      this.#wanted.delete(sessionId)
      this.#wanted.add(sessionId)
    } else if (!this.#wanted.delete(sessionId)) return
    // Renewed interest in a session that already holds a lane changes nothing
    // the carrier can see; reopening for it would restate every lane on every
    // session the user opens.
    if (sameLanes(before, this.#lanes())) return
    if (this.#settle !== undefined) clearTimeout(this.#settle)
    const timer = setTimeout(() => {
      this.#settle = undefined
      this.#reopen()
    }, this.#settleMs)
    ;(timer as { unref?: () => void }).unref?.()
    this.#settle = timer
  }

  #lanes(): readonly string[] {
    const wanted = [...this.#wanted]
    // Newest interest wins a lane; an evicted session keeps its last snapshot.
    return wanted.slice(Math.max(0, wanted.length - MAX_MULTIPLEX_SESSIONS))
  }

  #reopen(): void {
    this.#controller?.abort()
    this.#controller = undefined
    if (this.#disposed || this.#paused || this.#wanted.size === 0) return
    void this.#run()
  }

  async #run(): Promise<void> {
    if (this.#running) return
    this.#running = true
    /** Connections in a row that died young; each doubles the wait before the next. */
    let young = 0
    try {
      while (!this.#disposed && !this.#paused && this.#wanted.size > 0) {
        const controller = new AbortController()
        this.#controller = controller
        const lanes = this.#lanes()
        const openedAt = Date.now()
        // Set when a reopen interrupts this carrier, to tell a deliberate
        // swap apart from a connection that failed on its own.
        let superseded = false
        try {
          const reader = await this.#open(
            carrierPath(lanes, sessionId => this.#sources.get(sessionId)?.resumeToken?.()),
            controller.signal,
          )
          this.#carrierFailing = false
          for (const sessionId of lanes) this.#sources.get(sessionId)?.carrierOpened()
          // A reopen has to interrupt the read, not wait for the next byte:
          // the carrier can sit silent for a long time between turns, and a
          // resync that lands after the next delta is no resync at all.
          const stop = (): void => {
            superseded = true
            void reader.cancel().catch(() => undefined)
          }
          controller.signal.addEventListener('abort', stop, { once: true })
          const decoder = new TextDecoder()
          let buffer = ''
          while (!controller.signal.aborted) {
            const chunk = await reader.read()
            buffer += decoder.decode(chunk.value, { stream: !chunk.done })
            const lines = buffer.split(NDJSON_SEPARATOR)
            buffer = lines.pop() ?? ''
            for (const line of lines) this.#dispatch(line)
            if (chunk.done) break
          }
          controller.signal.removeEventListener('abort', stop)
          await reader.cancel().catch(() => undefined)
        } catch (error) {
          if (isAbort(error)) {
            // A deliberate reopen; the loop re-reads the current lane set.
            if (this.#controller !== controller) continue
            return
          }
          // Everything else used to be swallowed here, and the loop went on
          // retrying every couple of seconds with nothing on screen and
          // nothing in the log to say why the transcript had stopped.
          if (!this.#carrierFailing) {
            this.#carrierFailing = true
            this.#report('projection-carrier-unavailable', error instanceof Error ? error.message : String(error))
          }
        } finally {
          if (this.#controller === controller) this.#controller = undefined
        }
        if (this.#disposed || this.#paused || this.#wanted.size === 0) return
        // A deliberate reopen is not a failed connection: re-read the lane set
        // now rather than making the user wait out the retry backoff.
        if (superseded) continue
        // A carrier that keeps being closed moments after it opens is being
        // closed by something a quick retry will not fix, and every retry
        // costs a whole snapshot. Wait longer each time.
        young = Date.now() - openedAt >= HEALTHY_CARRIER_MS ? 0 : young + 1
        await delay(Math.min(this.#maxRetryDelayMs, this.#retryDelayMs * 2 ** Math.max(0, young - 1)))
      }
    } finally {
      this.#running = false
    }
  }

  /** Route one carrier line to the session that owns it. A line for a session
   *  nobody is watching any more is dropped rather than reviving its lane. */
  #dispatch(line: string): void {
    if (line.length === 0) return
    let session: unknown
    try {
      session = (JSON.parse(line) as { session?: unknown }).session
    } catch {
      return
    }
    if (typeof session !== 'string') return
    this.#sources.get(session)?.feed(line)
  }
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SessionStandardProps {
    /** Plugin-owned sidecar projection for the rendered session. */
    useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
  }

  interface SessionMaybeStandardProps {
    useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection> | undefined
  }
}
