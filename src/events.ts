import type { SessionEvent } from '@deepseek-ai/dsh-session'
import {
  CLAUDE_ACTIVITY_EVENT,
  CLAUDE_SESSION_BOUND_EVENT,
  CLAUDE_TASKS_EVENT,
  isClaudeRenderMode,
  type ClaudeRenderMode,
} from './constants.ts'
import { fileEdit, type FileEdit } from './file-edit.ts'

export type ClaudeActivityKind =
  | 'text'
  /** A message the reader steered into this turn while it ran. It is drawn
   *  where it arrived, between the work before it and the work after it. */
  | 'steering'
  | 'status'
  /** Context compaction boundary; the transcript draws it as a divider. */
  | 'compaction'
  | 'thinking'
  | 'tool-call'
  | 'tool-result'
  | 'permission'
  | 'question'
  | 'subagent'
  | 'usage'
  | 'warning'
  | 'error'

export type ClaudeActivityPhase =
  | 'started'
  | 'updated'
  | 'completed'
  | 'denied'
  | 'failed'

// Only fixed, numeric durations can cross the sidecar boundary. Missing means unobserved.
const HANDOFF_FIELDS = [
  'hostLeadMs', 'admissionMs', 'prepareMs', 'readMs', 'suggestionMs', 'snapshotMs',
  'statusMs', 'composeMs', 'submitMs', 'historyVerifyMs', 'sdkWriteMs', 'keeperWriteMs',
  'firstFrameMs', 'firstBlockMs', 'firstTextMs',
  'initialReadMs', 'legacyImportMs', 'initialPermissionMs', 'processEnvMs', 'queryCreateMs',
  'initSentMs', 'initRoundTripMs', 'initWaitMs', 'initReadyMs',
  'permissionReadMs', 'permissionResolveMs', 'permissionSwitchMs',
  'stateQueueMs', 'stateCheckMs', 'historyReadMs', 'historyHashMs', 'historyRotateMs', 'headPublishMs',
  'suggestionVerifyMs', 'suggestionPublishMs', 'loopLagMaxMs', 'loopLagAtMs',
] as const
export type HandoffTiming = Partial<Record<typeof HANDOFF_FIELDS[number], number>>

export interface ClaudeUsage {
  /** One sample on the existing final usage activity of an ordinary turn. */
  handoff?: HandoffTiming
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  cumulativeCostUsd?: number
  /** Claude Code's own cost counter at this reading. Kept beside the session
   *  total so the next process's first reading can be told apart: a counter
   *  that continues from here was restored on resume, one below it restarted. */
  processCostUsd?: number
  /** Wall time from the turn being admitted to it settling. Measured here
   *  rather than derived on the client: only the turn-started record has a time. */
  durationMs?: number
  /** Wall time to the first visible token of the turn. */
  ttftMs?: number
  /** Time the main conversation's requests spent producing output, from each
   *  request's first content block to its closing usage frame, summed over
   *  the turn; and the output tokens of those same requests. Tool runs and
   *  waits between requests are outside it, so tokens / time is the model's
   *  own output speed. */
  decodeMs?: number
  decodeTokens?: number
}

export interface ClaudeSessionBoundEvent {
  claudeSessionId: string
  cliVersion?: string
  sdkVersion: string
  cwd: string
}

export interface ClaudeActivityEvent {
  turn: number
  step: number
  ordinal: number
  kind: ClaudeActivityKind
  phase?: ClaudeActivityPhase
  /** Claude task-board identity for lifecycle activity; never a transcript path. */
  taskId?: string
  toolUseId?: string
  /** Enclosing Claude tool call for subagent-nested activity. */
  parentToolUseId?: string
  toolName?: string
  title?: string
  summary?: string
  detail?: string
  /** What a file edit changes, read from the input before `detail` is cut. */
  edit?: FileEdit
  /** Redacted visible Claude prose used by the plugin-owned interleaved transcript. */
  text?: string
  isError?: boolean
  usage?: ClaudeUsage
  /** Which renderer this record was produced for. Stamped only when the Host
   *  drew the step natively, so a record written before the setting existed —
   *  and every record written under the plugin renderer — reads as 'plugin'.
   *  It travels with the data so a step always renders the way it was
   *  recorded, whatever the setting says now. */
  renderer?: ClaudeRenderMode
  /** Set on the turn's closing prose under the plugin renderer. Host 0.1.7
   *  folds a completed turn down to its final assistant answer, so that prose
   *  is also handed to the Host as the answer and the plugin transcript skips
   *  it instead of drawing it a second time inside the fold. */
  answer?: true
  /** Set on a plugin-drawn root call whose call record was written: the
   *  card draws at that record, in call order, not in the step's group. */
  anchored?: true
  /** Wall-clock start (epoch ms). Set on the turn-started status only: the
   *  working line above the composer counts from it, and a reloaded page
   *  gets the same clock. Every other record still carries no time. */
  at?: number
}

declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'claude-code/session-bound': ClaudeSessionBoundEvent
    'claude-code/activity': ClaudeActivityEvent
    'claude-code/tasks': ClaudeTasksEvent
  }
}

const SECRET_KEY = /(?:^|[_-])(password|passwd|secret|token|api[_-]?key|authorization|credential|private[_-]?key|session[_-]?key|env|environ|environment)(?:$|[_-])/i
const MAX_SUMMARY_CHARS = 1_000
/** A reasoning block gets its own, larger bound.
 *
 *  The generic budget is a row's summary: a line describing a tool. Thinking is
 *  the one summary a reader reads as prose, and at 1,000 characters the median
 *  row was exactly at the cap, so more than half of what Claude reasoned was a
 *  fragment that stopped mid-sentence. The bound still exists (a step can think
 *  for tens of thousands of characters, and this is a durable document), just
 *  wide enough to hold a thought. */
const MAX_THINKING_CHARS = 4_000
const MAX_DETAIL_CHARS = 4_000
/** The bound for a row nothing draws.
 *  A subagent's own tool calls and results are mirrored into the parent
 *  projection only to keep the agent-group card's step count honest; the card
 *  draws the call's name and the result's status, never the payload. */
const MAX_TELEMETRY_DETAIL_CHARS = 512
const MAX_TRANSCRIPT_TEXT_CHARS = 64_000
const MAX_DEPTH = 6
const MAX_ARRAY_ITEMS = 40
const MAX_OBJECT_KEYS = 60
export const REDACTED = '[REDACTED]'
export const TRUNCATED = '…[truncated]'

const SECRET_ASSIGNMENT = /((?:password|passwd|secret|token|api[_-]?key|authorization|credential|private[_-]?key|session[_-]?key)\s*(?:=|:)\s*)(?:"[^"]*"|'[^']*'|[^\s,;&]+)/giu
const BEARER_TOKEN = /(\bbearer\s+)[A-Za-z0-9._~+/=-]+/giu
const PREFIXED_TOKEN = /\b(?:sk-(?:ant-|proj-)?|xox[baprs]-|ghp_|github_pat_)[A-Za-z0-9_-]{8,}/giu

// Consume a failed header too: every later -eyJ in it faces the same two segments.
// Retrying from each such start makes a single long header quadratic.
const JWT_CANDIDATE = /\beyJ[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b)?/gu

/**
 * The scheme is bounded on purpose. Unbounded, this pattern is quadratic on any
 * long unbroken run that is not a URL: at every offset the greedy scheme run
 * scans to the end of the string before failing to find `://`, so redacting a
 * 70 kB token took 8 seconds and stalled whatever was normalizing it. No real
 * scheme comes close to 32 characters, and the bounded run matches every
 * userinfo URL the unbounded one did.
 */
const URL_USERINFO = /([a-z][a-z0-9+.-]{0,31}:\/\/[^:\s/@]+:)[^@\s/]+@/giu
const URL_SECRET_PARAM = /([?&](?:password|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token)=)[^&#\s]+/giu

export function boundText(value: string, maxChars: number): string {
  if (value.length <= maxChars) return value
  return `${value.slice(0, Math.max(0, maxChars - TRUNCATED.length))}${TRUNCATED}`
}

export function redactText(value: string, maxChars = MAX_DETAIL_CHARS): string {
  return boundText(
    value
      .replace(JWT_CANDIDATE, (match, suffix: string | undefined) => suffix ? REDACTED : match)
      .replace(PREFIXED_TOKEN, REDACTED)
      .replace(BEARER_TOKEN, `$1${REDACTED}`)
      .replace(URL_USERINFO, `$1${REDACTED}@`)
      .replace(URL_SECRET_PARAM, `$1${REDACTED}`)
      .replace(SECRET_ASSIGNMENT, `$1${REDACTED}`),
    maxChars,
  )
}

/** How much of a value `redactValue` keeps: characters of each string, items
 *  of each list and keys of each object. */
export interface RedactLimits { readonly chars: number; readonly items: number; readonly keys: number }
const DETAIL_LIMITS: RedactLimits = { chars: MAX_DETAIL_CHARS, items: MAX_ARRAY_ITEMS, keys: MAX_OBJECT_KEYS }
export const NO_LIMITS: RedactLimits = { chars: Infinity, items: Infinity, keys: Infinity }

export function redactValue(value: unknown, limits = DETAIL_LIMITS, depth = 0, seen = new WeakSet<object>()): unknown {
  if (depth > MAX_DEPTH) return '[max-depth]'
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value
  if (typeof value === 'string') return redactText(value, limits.chars)
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'undefined') return null
  if (typeof value === 'function' || typeof value === 'symbol') return `[${typeof value}]`
  if (value instanceof Error) {
    return { name: value.name, message: redactText(value.message, MAX_SUMMARY_CHARS) }
  }
  if (typeof value !== 'object') return String(value)
  if (seen.has(value)) return '[circular]'
  seen.add(value)
  try {
    if (Array.isArray(value)) {
      const items = value.slice(0, limits.items).map(item => redactValue(item, limits, depth + 1, seen))
      if (value.length > limits.items) items.push(`[${value.length - limits.items} more items]`)
      return items
    }
    const result: Record<string, unknown> = {}
    const entries = Object.entries(value as Record<string, unknown>)
    for (const [key, item] of entries.slice(0, limits.keys)) {
      result[key] = SECRET_KEY.test(key) ? REDACTED : redactValue(item, limits, depth + 1, seen)
    }
    if (entries.length > limits.keys) result.__truncatedKeys = entries.length - limits.keys
    return result
  } finally {
    seen.delete(value)
  }
}

export function safeDetail(value: unknown, maxChars = MAX_DETAIL_CHARS): string | undefined {
  if (value === undefined) return undefined
  const redacted = redactValue(value)
  if (typeof redacted === 'string') return boundText(redacted, maxChars)
  return boundJson(redacted, maxChars)
}

/**
 * Serialize within `maxChars` and still parse. Cutting the serialized text
 * mid-way left readers nothing: an `Agent` call's long `prompt` swallowed the
 * `name` behind it, so the roster lost the teammate's name. Instead the
 * longest top-level string gives way, repeatedly, and every other field
 * survives whole. With no such string left, the nested ones (the answers of a
 * question) all get one shorter limit. Only a value that is still too long
 * then falls back to a cut.
 */
function boundJson(value: unknown, maxChars: number): string {
  let text = JSON.stringify(value)
  if (text.length <= maxChars || typeof value !== 'object' || value === null || Array.isArray(value)) {
    return boundText(text, maxChars)
  }
  const fields: Record<string, unknown> = { ...(value as Record<string, unknown>) }
  while (text.length > maxChars) {
    let longest: string | undefined
    for (const [key, item] of Object.entries(fields)) {
      if (typeof item === 'string' && item.length > TRUNCATED.length && (longest === undefined || item.length > (fields[longest] as string).length)) longest = key
    }
    if (longest === undefined) {
      for (let limit = Math.floor(maxChars / 2); limit >= TRUNCATED.length; limit = Math.floor(limit / 2)) {
        const shorter = JSON.stringify(fields, (_key, item: unknown) => typeof item === 'string' ? boundText(item, limit) : item)
        if (shorter.length <= maxChars) return shorter
      }
      return boundText(text, maxChars)
    }
    const item = fields[longest] as string
    // One raw character is at least one serialized one, so cutting the excess
    // always makes progress; escapes can only make it overshoot, never stall.
    fields[longest] = boundText(item, Math.max(TRUNCATED.length, item.length - (text.length - maxChars)))
    text = JSON.stringify(fields)
  }
  return text
}

function detailBudgetFor(activity: {
  kind: string
  parentToolUseId?: string
}): number {
  return activity.parentToolUseId !== undefined ? MAX_TELEMETRY_DETAIL_CHARS : MAX_DETAIL_CHARS
}

export function normalizeActivity(
  activity: Omit<ClaudeActivityEvent, 'summary' | 'detail'> & {
    summary?: unknown
    detail?: unknown
  },
): ClaudeActivityEvent {
  const normalized: ClaudeActivityEvent = {
    turn: activity.turn,
    step: activity.step,
    ordinal: activity.ordinal,
    kind: activity.kind,
  }
  if (activity.phase !== undefined) normalized.phase = activity.phase
  if (activity.taskId !== undefined) normalized.taskId = redactText(activity.taskId, 128)
  if (activity.toolUseId !== undefined) normalized.toolUseId = redactText(activity.toolUseId, 256)
  if (activity.parentToolUseId !== undefined) normalized.parentToolUseId = redactText(activity.parentToolUseId, 256)
  if (activity.toolName !== undefined) normalized.toolName = redactText(activity.toolName, 256)
  if (activity.title !== undefined) normalized.title = redactText(activity.title, MAX_SUMMARY_CHARS)
  if (activity.summary !== undefined) {
    normalized.summary = redactText(
      typeof activity.summary === 'string' ? activity.summary : safeDetail(activity.summary) ?? '',
      // A steered message or plan note is the reader's own prose, read whole.
      activity.kind === 'thinking' || activity.kind === 'steering' ? MAX_THINKING_CHARS : MAX_SUMMARY_CHARS,
    )
  }
  const detail = safeDetail(activity.detail, detailBudgetFor(activity))
  if (detail !== undefined) normalized.detail = detail
  const edit = activity.edit ?? (activity.kind === 'tool-call' ? fileEdit(activity.toolName, activity.detail) : undefined)
  if (edit !== undefined) {
    normalized.edit = { path: redactText(String(edit.path), MAX_SUMMARY_CHARS), added: nonNegativeInteger(edit.added), removed: nonNegativeInteger(edit.removed) }
  }
  if (activity.text !== undefined) normalized.text = redactText(activity.text, MAX_TRANSCRIPT_TEXT_CHARS)
  if (activity.isError !== undefined) normalized.isError = activity.isError
  if (activity.usage !== undefined) {
    // Older readers accepted a null usage row as empty usage.
    const { handoff, ...usage } = activity.usage ?? {}
    normalized.usage = usage
    if (handoff && typeof handoff === 'object' && !Array.isArray(handoff)) {
      const durations: HandoffTiming = {}
      for (const name of HANDOFF_FIELDS) {
        const ms = handoff[name]
        if (typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 && ms <= Number.MAX_SAFE_INTEGER) {
          durations[name] = Math.round(ms)
        }
      }
      if (Object.keys(durations).length) normalized.usage.handoff = durations
    }
  }
  if (isClaudeRenderMode(activity.renderer)) normalized.renderer = activity.renderer
  if (activity.answer === true) normalized.answer = true
  if (activity.anchored === true) normalized.anchored = true
  if (typeof activity.at === 'number' && Number.isFinite(activity.at) && activity.at > 0) normalized.at = Math.floor(activity.at)
  return normalized
}


function nonNegativeInteger(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0
}

export type ClaudeTaskStatus = 'running' | 'completed' | 'failed' | 'stopped' | 'killed'

export interface ClaudeTaskUsage {
  totalTokens?: number
  toolUses?: number
  durationMs?: number
}

/** One agent of a Claude Code Workflow run, from the CLI's progress list. */
export interface ClaudeWorkflowAgent {
  readonly index: number
  readonly label: string
  readonly phaseIndex?: number
  /** As the CLI names it: `running`, `done`, `failed`, ... */
  readonly state: string
  readonly model?: string
  readonly lastToolName?: string
  readonly tokens?: number
  readonly toolCalls?: number
  /** The CLI's id for the agent; names its transcript file. */
  readonly agentId?: string
}

/** The parent call id the plugin gives a Workflow agent's rows. The CLI
 *  streams nothing of a workflow agent's own work; the plugin reads it from
 *  the agent's transcript and files it under this key, which no real call
 *  has, so the teammate tab reads it the way it reads an Agent call's rows. */
export const WORKFLOW_AGENT_PARENT_PREFIX = 'workflow-agent:'

export function workflowAgentParent(agentId: string): string {
  return `${WORKFLOW_AGENT_PARENT_PREFIX}${agentId}`
}

export function isWorkflowAgentParent(parentToolUseId: string | undefined): boolean {
  return parentToolUseId?.startsWith(WORKFLOW_AGENT_PARENT_PREFIX) === true
}

/** A Workflow run's phases and agents. Each CLI progress message carries the
 *  whole list (`workflow_progress`), so a newer one replaces an older one. */
export interface ClaudeWorkflowProgress {
  readonly phases: readonly { readonly index: number; readonly title: string }[]
  readonly agents: readonly ClaudeWorkflowAgent[]
}

/** The mark for an agent's state, as the card and the job log show it. */
export function workflowGlyph(state: string): string {
  if (state === 'done' || state === 'completed') return '✓'
  if (state === 'failed' || state === 'error' || state === 'killed' || state === 'cancelled') return '×'
  return '●'
}

/** One log line per agent that is new or whose mark changed since
 *  `previous`. By mark, not raw state: `start` to `running` would repeat
 *  the same line. */
export function workflowLogLines(previous: ClaudeWorkflowProgress | undefined, next: ClaudeWorkflowProgress): string[] {
  const before = new Map((previous?.agents ?? []).map(agent => [agent.index, workflowGlyph(agent.state)]))
  const titles = new Map(next.phases.map(phase => [phase.index, phase.title]))
  return next.agents
    .filter(agent => before.get(agent.index) !== workflowGlyph(agent.state))
    .map(agent => {
      const phase = agent.phaseIndex === undefined ? undefined : titles.get(agent.phaseIndex)
      const model = agent.model?.replace(/^auto\//u, '')
      return `${workflowGlyph(agent.state)} ${phase === undefined ? '' : `${phase} / `}${agent.label}${model === undefined ? '' : ` · ${model}`}`
    })
}

/** The job list's progress line: the newest phase with agents, and how many are done. */
export function workflowProgressLine(progress: ClaudeWorkflowProgress): string | undefined {
  if (progress.agents.length === 0) return undefined
  const done = progress.agents.filter(agent => workflowGlyph(agent.state) !== '●').length
  const newest = Math.max(...progress.agents.map(agent => agent.phaseIndex ?? -1))
  const phase = progress.phases.find(item => item.index === newest)?.title
  return `${phase === undefined ? '' : `${phase} · `}${String(done)}/${String(progress.agents.length)}`
}

const MAX_WORKFLOW_PHASES = 50
const MAX_WORKFLOW_AGENTS = 300
const MAX_WORKFLOW_LABEL_CHARS = 160
/** The final result a settled Workflow card shows, cut to this length. */
export const MAX_WORKFLOW_RESULT_CHARS = 20_000

function finiteCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined
}

function shortText(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.length > 0 ? redactText(value, max) : undefined
}

/** A progress list as this plugin stores it (`{ phases, agents }`), back in
 *  the CLI's list form, so a stored board is checked by the same reader. */
function storedWorkflowList(value: unknown): unknown[] | undefined {
  if (value === null || typeof value !== 'object') return undefined
  const { phases, agents } = value as { phases?: unknown; agents?: unknown }
  if (!Array.isArray(phases) || !Array.isArray(agents)) return undefined
  return [
    ...phases.map(phase => ({ type: 'workflow_phase', ...(phase as object) })),
    ...agents.map(agent => ({ type: 'workflow_agent', ...(agent as object) })),
  ]
}

/** Read the CLI's `workflow_progress` list (not in the SDK's types, so read
 *  defensively). Undefined when it is absent or has nothing usable. */
export function workflowProgressOf(value: unknown): ClaudeWorkflowProgress | undefined {
  const list = Array.isArray(value) ? value : storedWorkflowList(value)
  if (list === undefined) return undefined
  const phases: { index: number; title: string }[] = []
  const agents: ClaudeWorkflowAgent[] = []
  for (const item of list) {
    if (item === null || typeof item !== 'object') continue
    const entry = item as Record<string, unknown>
    const index = finiteCount(entry.index)
    if (index === undefined) continue
    if (entry.type === 'workflow_phase' && phases.length < MAX_WORKFLOW_PHASES) {
      const title = shortText(entry.title, MAX_WORKFLOW_LABEL_CHARS)
      if (title !== undefined) phases.push({ index, title })
    } else if (entry.type === 'workflow_agent' && agents.length < MAX_WORKFLOW_AGENTS) {
      const phaseIndex = finiteCount(entry.phaseIndex)
      const model = shortText(entry.model, 64)
      const lastToolName = shortText(entry.lastToolName, 64)
      const tokens = finiteCount(entry.tokens)
      const toolCalls = finiteCount(entry.toolCalls)
      const agentId = shortText(entry.agentId, 64)
      agents.push({
        index,
        label: shortText(entry.label, MAX_WORKFLOW_LABEL_CHARS) ?? `agent ${String(index)}`,
        state: shortText(entry.state, 32) ?? 'running',
        ...(phaseIndex === undefined ? {} : { phaseIndex }),
        ...(model === undefined ? {} : { model }),
        ...(lastToolName === undefined ? {} : { lastToolName }),
        ...(tokens === undefined ? {} : { tokens }),
        ...(toolCalls === undefined ? {} : { toolCalls }),
        ...(agentId === undefined ? {} : { agentId }),
      })
    }
  }
  if (phases.length === 0 && agents.length === 0) return undefined
  return { phases, agents }
}

export interface ClaudeTaskInfo {
  taskId: string
  /** The tool call that dispatched the task; joins the task to its call's input. */
  toolUseId?: string
  description: string
  status: ClaudeTaskStatus
  /** DSH turn during which this task was first observed, when known. */
  originTurn?: number
  subagentType?: string
  taskType?: string
  lastToolName?: string
  summary?: string
  usage?: ClaudeTaskUsage
  /** True while the task runs detached (background command/subagent). */
  backgrounded?: boolean
  /** A Workflow run (`task_type` local_workflow): its name, its latest
   *  progress list, and its final result once settled. */
  workflowName?: string
  workflow?: ClaudeWorkflowProgress
  result?: string
}

/** Level snapshot of one session's Claude task board, REPLACE semantics. */
export interface ClaudeTasksEvent {
  tasks: readonly ClaudeTaskInfo[]
}

const MAX_TASKS_PER_SNAPSHOT = 50
const MAX_TASK_TEXT_CHARS = 300

const TASK_STATUSES: ReadonlySet<string> = new Set(['running', 'completed', 'failed', 'stopped', 'killed'])

function normalizeTaskUsage(input: ClaudeTaskUsage | undefined): ClaudeTaskUsage | undefined {
  if (input === undefined) return undefined
  const usage: ClaudeTaskUsage = {}
  if (input.totalTokens !== undefined) usage.totalTokens = nonNegativeInteger(input.totalTokens)
  if (input.toolUses !== undefined) usage.toolUses = nonNegativeInteger(input.toolUses)
  if (input.durationMs !== undefined) usage.durationMs = nonNegativeInteger(input.durationMs)
  return Object.keys(usage).length === 0 ? undefined : usage
}

/** Workflow runs kept on the board apart from other tasks: their cards read
 *  the run from here, and a long session's other tasks must not push it out. */
const MAX_WORKFLOWS_PER_SNAPSHOT = 20

/** The tasks a snapshot keeps, in their order: the newest Workflow runs, then
 *  the newest other tasks up to the cap. */
function keptTasks(tasks: readonly ClaudeTaskInfo[]): readonly ClaudeTaskInfo[] {
  if (tasks.length <= MAX_TASKS_PER_SNAPSHOT) return tasks
  const indexed = tasks.map((task, index) => ({ task, index }))
  const workflows = indexed.filter(item => item.task.taskType === 'local_workflow').slice(-MAX_WORKFLOWS_PER_SNAPSHOT)
  const others = indexed.filter(item => item.task.taskType !== 'local_workflow').slice(-(MAX_TASKS_PER_SNAPSHOT - workflows.length))
  return [...workflows, ...others].sort((left, right) => left.index - right.index).map(item => item.task)
}

/** The board a new snapshot writes over `previous`. A Claude process starts
 *  with an empty board, so the settled Workflow runs of an earlier process
 *  are carried over: their cards read the run from here. */
export function mergeTasksEvent(previous: ClaudeTasksEvent | undefined, tasks: readonly ClaudeTaskInfo[]): ClaudeTasksEvent {
  const current = new Set(tasks.map(task => task.taskId))
  // Only settled runs: a run still marked running belonged to a process that
  // is gone, or to a kept one whose next progress message brings it back.
  const carried = (previous?.tasks ?? []).filter(task => task.taskType === 'local_workflow' && task.status !== 'running' && !current.has(task.taskId))
  return normalizeTasksEvent([...carried, ...tasks])
}

export function normalizeTasksEvent(tasks: readonly ClaudeTaskInfo[]): ClaudeTasksEvent {
  return {
    tasks: keptTasks(tasks).map(task => {
      const usage = normalizeTaskUsage(task.usage)
      const workflow = task.workflow === undefined ? undefined : workflowProgressOf(task.workflow)
      return {
        taskId: redactText(String(task.taskId), 128),
        ...(task.toolUseId === undefined ? {} : { toolUseId: redactText(String(task.toolUseId), 128) }),
        description: redactText(String(task.description), MAX_TASK_TEXT_CHARS),
        status: TASK_STATUSES.has(task.status) ? task.status : 'running',
        ...(task.originTurn === undefined ? {} : { originTurn: nonNegativeInteger(task.originTurn) }),
        ...(task.subagentType === undefined ? {} : { subagentType: redactText(task.subagentType, 64) }),
        ...(task.taskType === undefined ? {} : { taskType: redactText(task.taskType, 64) }),
        ...(task.lastToolName === undefined ? {} : { lastToolName: redactText(task.lastToolName, 64) }),
        ...(task.summary === undefined ? {} : { summary: redactText(task.summary, MAX_TASK_TEXT_CHARS) }),
        ...(usage === undefined ? {} : { usage }),
        ...(task.backgrounded === true ? { backgrounded: true } : {}),
        ...(task.workflowName === undefined ? {} : { workflowName: redactText(task.workflowName, MAX_WORKFLOW_LABEL_CHARS) }),
        ...(workflow === undefined ? {} : { workflow }),
        ...(task.result === undefined ? {} : { result: redactText(task.result, MAX_WORKFLOW_RESULT_CHARS) }),
      }
    }),
  }
}

export function latestClaudeTasks(
  events: readonly SessionEvent[],
): ClaudeTasksEvent | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === CLAUDE_TASKS_EVENT) return event.data as ClaudeTasksEvent
  }
  return undefined
}

export type ClaudeActivityInput = Omit<
  ClaudeActivityEvent,
  'turn' | 'step' | 'ordinal' | 'summary' | 'detail'
> & {
  summary?: unknown
  detail?: unknown
}

export interface ClaudeActivityCursor {
  turn: number
  step: number
  nextOrdinal: number
}

/** Derive the current DSH turn/step; activity ordinals are completed from the sidecar. */
export function currentClaudeActivityCursor(events: readonly SessionEvent[]): ClaudeActivityCursor {
  let turn = 0
  let step = 0
  for (const event of events) {
    if (event.type !== 'step/start') continue
    const data = event.data as { turn: number; step: number }
    turn = data.turn
    step = data.step
  }
  if (turn < 1 || step < 1) {
    throw new Error('dsh-claude: Claude activity requires an open DSH step')
  }
  return { turn, step, nextOrdinal: 0 }
}

/** Whether the log can take a row for this step: it is the newest step that
 *  started, and it has not ended. */
export function stepIsOpen(events: readonly SessionEvent[], cursor: { readonly turn: number; readonly step: number }): boolean {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === 'step/end') return false
    if (event?.type !== 'step/start') continue
    const data = event.data as { turn: number; step: number }
    return data.turn === cursor.turn && data.step === cursor.step
  }
  return false
}

/** The newest turn the Host started (its `turn/start` event), or undefined.
 *  It leads the turn's first `step/start` by the time the step takes to begin. */
export function latestTurnStarted(events: readonly SessionEvent[]): number | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === 'turn/start') {
      const turn = (event.data as { turn?: unknown }).turn
      return typeof turn === 'number' ? turn : undefined
    }
  }
  return undefined
}

/** When the Host opened a turn (its `turn/start` event), the same time the
 *  Host's running row and turn header count from. */
export function turnStartTime(events: readonly SessionEvent[], turn: number): number | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === 'turn/start' && (event.data as { turn?: unknown }).turn === turn) return event.time
  }
  return undefined
}

export function latestClaudeSessionBinding(
  events: readonly SessionEvent[],
): ClaudeSessionBoundEvent | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type === CLAUDE_SESSION_BOUND_EVENT) {
      return event.data as ClaudeSessionBoundEvent
    }
  }
  return undefined
}
