import type { MutableSessionEventSource, SessionEventSource } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ChatConversationViewNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { ConversationMatch, ConversationNodeDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TurnTailOwnerProps } from '@deepseek-ai/dsh-client-ui-chat/client'
import { editDiffs, fileEdit, inputString, type EditDiff, type FileEdit } from '../file-edit.ts'
import { TRUNCATED, isWorkflowAgentParent, type ClaudeActivityEvent, type ClaudeActivityPhase, type ClaudeTaskInfo, type ClaudeTaskStatus, type ClaudeUsage, type ClaudeWorkflowProgress } from '../events.ts'
import { API_RETRY_TITLE, CALL_RECORD_TYPE, PROSE_MARK, PROSE_RECORD_TYPE, RECAP_RECORD_TYPE, TASK_TOOL_NAMES, isClaudeProvider } from '../constants.ts'
import { isProjectedTaskActivity } from './task-projection.ts'
import { turnCutShort, turnEndedEarly, type ClaudeEarlyEnd } from './undrawn-prose.ts'

export interface ClaudeSubcall {
  toolUseId: string
  toolName?: string
  phase?: ClaudeActivityPhase
  summary?: string
  /** What the call did, read from its input: the URL fetched, the command
   *  run, the file read. The summary only names the tool. */
  description?: string
  isError?: boolean
}

export interface ClaudeActivityChatData {
  activity: ClaudeActivityEvent
  running: boolean
  subcalls: readonly ClaudeSubcall[]
}

/** One question Claude asked through AskUserQuestion, with what was chosen. */
export interface ClaudeQuestionAnswer {
  readonly question: string
  readonly answer: string
}

export interface ClaudeTranscriptTool {
  toolUseId: string
  toolName: string
  description: string
  summary?: string
  /** For AskUserQuestion: the answers given, in the order Claude asked. */
  answers?: readonly ClaudeQuestionAnswer[]
  input?: string
  output?: string
  phase?: ClaudeActivityPhase
  isError?: boolean
  /** Set once an edit of a file succeeded. */
  edit?: Partial<FileEdit>
  additions?: number
  deletions?: number
  diffs?: readonly EditDiff[]
  subcalls: readonly ClaudeSubcall[]
  /** A Workflow call's run, from the task board: its tool result only says
   *  that the run started, so the board is what shows it working. */
  workflow?: ClaudeWorkflowView
}

export interface ClaudeWorkflowView extends ClaudeWorkflowProgress {
  readonly name?: string
  readonly status: ClaudeTaskStatus
  readonly result?: string
  /** The CLI's closing line for the run: on a failure, the reason. */
  readonly summary?: string
  readonly usage?: ClaudeTaskInfo['usage']
}

export interface ClaudeCompaction {
  trigger?: 'manual' | 'auto'
  preTokens?: number
  postTokens?: number
}

export type ClaudeTranscriptItem =
  | { kind: 'text'; ordinal: number; text: string }
  | { kind: 'tools'; ordinal: number; tools: readonly ClaudeTranscriptTool[]; additions?: number; deletions?: number; files?: number }
  | { kind: 'activity'; ordinal: number; row: ClaudeActivityChatData }
  | { kind: 'compaction'; ordinal: number; compaction: ClaudeCompaction }

export interface ClaudeTurnMarker {
  readonly turn: number
  /** Only on a turn DSH cut short: the blocks of Claude prose the page draws
   *  for it (undrawn-prose.ts). */
  readonly drawn?: readonly string[]
  /** Only on a turn that ended early: the plugin renderer's prose that DSH got
   *  no message for is drawn at its foot, not in the step's group. */
  readonly early?: ClaudeEarlyEnd
  /** The page has no Claude message, or not the start, of this turn. Prose the
   *  sidecar has for it still shows; the rest of the turn's foot does not. */
  readonly proseOnly?: true
}

export interface ClaudeActivityStepMarker {
  readonly turn: number
  readonly step: number
}

/** One plugin-drawn root call (Agent, Workflow, …) or one plugin-drawn row
 *  (a task, a warning) placed by its record. */
export interface ClaudeCallMarker extends ClaudeActivityStepMarker {
  readonly toolUseId?: string
  /** The ordinal of the activity that first showed the row. */
  readonly ordinal?: number
}

interface ClaudeTurnProjectionState {
  readonly turn: number
  /** The steps with a Claude message. */
  readonly answered: readonly number[]
  readonly endedEarly: boolean
  readonly cutShort: boolean
}

declare module '@deepseek-ai/dsh-client-ui-conversation/client' {
  interface ConversationTurnDataMap {
    claudeCode: ClaudeTurnMarker
  }
}

declare module '@deepseek-ai/dsh-client-ui-chat/client' {
  interface ChatNodeDataMap {
    'claude-activity-step': ClaudeActivityStepMarker
    'claude-prose': ClaudeProseData
    'claude-call': ClaudeCallMarker
    'claude-recap': ClaudeRecapData
  }
}

function isTaskActivity(value: ClaudeActivityEvent): boolean {
  return (value.kind === 'tool-call' || value.kind === 'tool-result')
    && value.toolName !== undefined
    && TASK_TOOL_NAMES.has(value.toolName)
}

/** Log order. An ordinal counts within one step, and a subagent's or a
 *  Workflow agent's rows can span steps and turns. */
function byPosition(left: ClaudeActivityEvent, right: ClaudeActivityEvent): number {
  return left.turn - right.turn || left.step - right.step || left.ordinal - right.ordinal
}

export function presentable(activity: ClaudeActivityEvent): boolean {
  // A Workflow agent's work shows in its teammate tab, not in the conversation.
  if (isWorkflowAgentParent(activity.parentToolUseId)) return false
  if (isTaskActivity(activity)) return true
  if (activity.kind === 'tool-call' || activity.kind === 'tool-result') return false
  if (activity.isError === true) return true
  if (activity.title?.startsWith('Unknown Claude SDK message') === true) return false
  switch (activity.kind) {
    case 'subagent':
    case 'permission':
    case 'warning':
    case 'error':
      return true
    case 'steering':
      // The reader's own message, drawn where it reached the turn.
      return activity.summary !== undefined && activity.summary.length > 0
    case 'thinking':
      return activity.summary !== undefined && activity.summary.length > 0
    default:
      // 'compaction' stays out of the disclosure rows on purpose: the
      // transcript draws it as a divider instead, in `transcriptItemsForStep`.
      return false
  }
}

function running(activity: ClaudeActivityEvent): boolean {
  return activity.phase === 'started' || activity.phase === 'updated'
}

function subcallOf(value: ClaudeActivityEvent): ClaudeSubcall | undefined {
  if (value.kind !== 'subagent' || value.toolUseId === undefined) return undefined
  // Only the call record carries the input; its result's detail is output,
  // and the description it gives stays when the result merges onto the row.
  const description = value.phase === 'started' && value.toolName !== undefined && value.detail !== undefined
    ? toolDescription(value.toolName, inputRecord(value.detail))
    : undefined
  return {
    toolUseId: value.toolUseId,
    ...(value.toolName === undefined ? {} : { toolName: value.toolName }),
    ...(value.phase === undefined ? {} : { phase: value.phase }),
    ...(value.summary === undefined ? {} : { summary: value.summary }),
    ...(description === undefined ? {} : { description }),
    ...(value.isError === undefined ? {} : { isError: value.isError }),
  }
}

/** Row identity for lifecycle folding. A subagent reports progress once per
 *  tool it runs, so its dispatch, every one of those pings, and its terminal
 *  notification all address the SAME row — they are one piece of work being
 *  re-described, not a queue of separate steps.
 *
 *  `known` reports whether a row already exists under a candidate id, which is
 *  what lets a Task tool-result land on the row its tool-call opened. */
function foldKey(
  value: ClaudeActivityEvent,
  known: (id: string) => boolean,
): string | undefined {
  const taskCallId = value.toolUseId === undefined ? undefined : `task-${value.toolUseId}`
  const updatesExistingTask = value.kind === 'tool-result'
    && taskCallId !== undefined
    && known(taskCallId)
  if (!presentable(value) && !updatesExistingTask) return undefined
  if ((isTaskActivity(value) || updatesExistingTask) && taskCallId !== undefined) return taskCallId
  if (value.kind === 'subagent' && value.parentToolUseId !== undefined) return `task-${value.parentToolUseId}`
  if (value.kind === 'subagent' && value.taskId !== undefined) return `subagent-task-${value.taskId}`
  if (value.kind === 'subagent' && value.toolUseId !== undefined) return `call-${value.toolUseId}`
  // The CLI announces every retry of one failing request, up to ten of them.
  // They are one request being re-described, so they share a row and the
  // latest attempt count replaces the last instead of stacking underneath it.
  if (value.kind === 'warning' && value.title === API_RETRY_TITLE) return `api-retry-${value.turn}-${value.step}`
  return `act-${value.turn}-${value.step}-${value.ordinal}`
}

/** The task snapshot is authoritative over the lifecycle stream: a row whose
 *  task already settled must not keep pulsing just because the last ping it
 *  received said 'updated'. */
function settled(
  row: ClaudeActivityChatData,
  taskStatus: ReadonlyMap<string, ClaudeTaskStatus>,
): ClaudeActivityChatData {
  const taskId = row.activity.taskId
  const status = taskId === undefined ? undefined : taskStatus.get(taskId)
  if (status === undefined || status === 'running') return row
  const failed = status === 'failed' || status === 'stopped' || status === 'killed'
  const settledTitle = row.activity.title?.replace(/^Running\s+/u, '')
  return {
    ...row,
    running: false,
    activity: {
      ...row.activity,
      phase: failed ? 'failed' : 'completed',
      ...(settledTitle === undefined ? {} : { title: settledTitle }),
      ...(failed ? { isError: true } : {}),
    },
  }
}

/** Fold raw sidecar activity into the same lifecycle cards the old event
 *  projection rendered, keyed so a caller that interleaves these rows with
 *  other transcript items can look one up instead of re-folding per activity. */
function foldedRows(
  activities: readonly ClaudeActivityEvent[],
  tasks: readonly ClaudeTaskInfo[],
): ReadonlyMap<string, ClaudeActivityChatData> {
  const rows = new Map<string, ClaudeActivityChatData>()
  for (const value of activities) {
    const id = foldKey(value, candidate => rows.has(candidate))
    if (id === undefined) continue
    const previous = rows.get(id)
    if (previous === undefined) {
      rows.set(id, { activity: value, running: running(value), subcalls: [] })
      continue
    }
    if (value.kind === 'subagent' && value.parentToolUseId !== undefined) {
      const nested = subcallOf(value)
      if (nested === undefined) continue
      const nestedIndex = previous.subcalls.findIndex(item => item.toolUseId === nested.toolUseId)
      const subcalls = nestedIndex === -1
        ? [...previous.subcalls, nested]
        : previous.subcalls.map((item, position) => position === nestedIndex ? { ...item, ...nested } : item)
      rows.set(id, { ...previous, subcalls })
      continue
    }
    rows.set(id, {
      activity: {
        ...value,
        ...(value.toolName === undefined && previous.activity.toolName !== undefined
          ? { toolName: previous.activity.toolName }
          : {}),
      },
      running: running(value),
      subcalls: previous.subcalls,
    })
  }
  const taskStatus = new Map(tasks.map(task => [task.taskId, task.status]))
  return new Map([...rows].map(([id, row]) => [id, settled(row, taskStatus)]))
}

function inputRecord(detail: string | undefined): Record<string, unknown> | undefined {
  if (detail === undefined) return undefined
  try {
    const value: unknown = JSON.parse(detail)
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : undefined
  } catch {
    return undefined
  }
}

const ASK_USER_QUESTION = 'AskUserQuestion'

/** Question and answer pairs from a record's `answers` map.
 *
 *  Both sources share the shape: the bridge's completed question row stores
 *  `{ answers }`, and Claude's own AskUserQuestion result echoes its input
 *  with `answers` filled in. The map is keyed by the question text. */
function questionAnswers(detail: string | undefined): readonly ClaudeQuestionAnswer[] | undefined {
  const answers = inputRecord(detail)?.answers
  if (answers === null || typeof answers !== 'object' || Array.isArray(answers)) return undefined
  const pairs = Object.entries(answers as Record<string, unknown>)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0)
    .map(([question, answer]) => ({ question, answer }))
  return pairs.length === 0 ? undefined : pairs
}

/** Answers the question bridge recorded, by the tool call they belong to.
 *
 *  The bridge's row is the reliable copy: Claude's tool result carries the
 *  same answers only at the end of a bounded blob, which a long question can
 *  push past the cut. */
function answeredQuestions(activities: readonly ClaudeActivityEvent[]): ReadonlyMap<string, readonly ClaudeQuestionAnswer[]> {
  const answered = new Map<string, readonly ClaudeQuestionAnswer[]>()
  for (const activity of activities) {
    if (activity.kind !== 'question' || activity.phase !== 'completed' || activity.toolUseId === undefined) continue
    const pairs = questionAnswers(activity.detail)
    if (pairs !== undefined) answered.set(activity.toolUseId, pairs)
  }
  return answered
}

/** The answers a finished AskUserQuestion card shows: the bridge's copy first,
 *  then the one inside Claude's own result, for sessions recorded before the
 *  bridge kept it. A failed or cancelled call shows none. */
function cardAnswers(
  previous: ClaudeTranscriptTool,
  resultDetail: string | undefined,
  failed: boolean,
): readonly ClaudeQuestionAnswer[] | undefined {
  if (previous.toolName !== ASK_USER_QUESTION || failed) return undefined
  return previous.answers ?? questionAnswers(resultDetail)
}

/** Read the compaction figures the supervisor stored as redacted JSON detail.
 *  Every field is optional: an older CLI reports the boundary without metadata,
 *  and the divider still renders — just without the token counts. */
function compactionOf(activity: ClaudeActivityEvent): ClaudeCompaction {
  const detail = inputRecord(activity.detail)
  const trigger = detail?.trigger
  const preTokens = detail?.preTokens
  const postTokens = detail?.postTokens
  return {
    ...(trigger === 'manual' || trigger === 'auto' ? { trigger } : {}),
    ...(typeof preTokens === 'number' ? { preTokens } : {}),
    ...(typeof postTokens === 'number' ? { postTokens } : {}),
  }
}

const EDIT_TOOLS: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])

/** What an edit call changed; undefined for any other call. A call stored
 *  before `edit` was has only its input. When that was cut, its lines are not
 *  known, and its path only while the input still parses. */
function callEdit(call: ClaudeActivityEvent): Partial<FileEdit> | undefined {
  if (call.edit !== undefined) return call.edit
  if (call.toolName === undefined || !EDIT_TOOLS.has(call.toolName)) return undefined
  const input = inputRecord(call.detail)
  if (input !== undefined && call.detail?.includes(TRUNCATED) !== true && !/\[\d+ more items\]/u.test(call.detail ?? '')) return fileEdit(call.toolName, input)
  const path = inputString(input, 'file_path') ?? inputString(input, 'notebook_path')
  return path === undefined ? {} : { path }
}

/** Sum the lines of several edits; undefined when those of one are not known. */
function sumLines(edits: readonly Partial<FileEdit>[]): { additions: number; deletions: number } | undefined {
  let additions = 0
  let deletions = 0
  for (const { added, removed } of edits) {
    if (added === undefined || removed === undefined) return undefined
    additions += added
    deletions += removed
  }
  return { additions, deletions }
}

function askedQuestions(input: Record<string, unknown> | undefined): readonly string[] {
  const questions = input?.questions
  if (!Array.isArray(questions)) return []
  return questions
    .map(item => (item !== null && typeof item === 'object' ? (item as Record<string, unknown>).question : undefined))
    .filter((question): question is string => typeof question === 'string' && question.length > 0)
}

/** An MCP tool's name without its routing prefix: `mcp__plugin_x_server__read`
 *  reads as `server read`. Other names are unchanged. */
function shortToolName(toolName: string): string {
  const parts = toolName.split('__')
  if (parts[0] !== 'mcp' || parts.length < 3) return toolName
  return `${parts[1]!.split('_').pop()} ${parts.slice(2).join('__')}`
}

function toolDescription(
  toolName: string,
  input: Record<string, unknown> | undefined,
  failed = false,
  answers?: readonly ClaudeQuestionAnswer[],
): string {
  const path = inputString(input, 'file_path') ?? inputString(input, 'path')
  const pattern = inputString(input, 'pattern') ?? inputString(input, 'query')
  const description = inputString(input, 'description')
  // What a tool with no case of its own acted on: MCP tools take a uri, the
  // Skill tool a skill name, others a url or a command.
  const target = path ?? pattern ?? inputString(input, 'url') ?? inputString(input, 'uri')
    ?? inputString(input, 'skill') ?? inputString(input, 'command')
  let completed: string
  let failedAction: string
  switch (toolName) {
    case 'Grep':
      completed = path === undefined ? `Searched for ${pattern ?? 'matches'}` : `Searched ${path} for ${pattern ?? 'matches'}`
      failedAction = path === undefined ? `search for ${pattern ?? 'matches'}` : `search ${path} for ${pattern ?? 'matches'}`
      break
    case 'Glob':
      completed = `Searched for ${pattern ?? 'files'}`
      failedAction = `search for ${pattern ?? 'files'}`
      break
    case 'Read':
      completed = `Read ${path ?? 'a file'}`
      failedAction = `read ${path ?? 'a file'}`
      break
    case 'WebFetch': {
      const url = inputString(input, 'url') ?? 'a web page'
      completed = `Fetched ${url}`
      failedAction = `load ${url}`
      break
    }
    case 'WebSearch':
      completed = `Searched the web for ${pattern ?? 'results'}`
      failedAction = `search the web for ${pattern ?? 'results'}`
      break
    case 'Edit': case 'MultiEdit':
      completed = `Edited ${path ?? 'a file'}`
      failedAction = `edit ${path ?? 'a file'}`
      break
    case 'Write':
      completed = `Wrote ${path ?? 'a file'}`
      failedAction = `write ${path ?? 'a file'}`
      break
    case 'Bash': {
      const command = inputString(input, 'command') ?? 'a command'
      completed = description ?? `Ran ${command}`
      failedAction = description === undefined ? `run ${command}` : description
      break
    }
    // Leaving plan mode is Claude handing over a plan for approval, not a tool
    // acting on anything; the raw name says neither.
    case 'ExitPlanMode':
      completed = 'Proposed a plan'
      failedAction = 'propose a plan'
      break
    case ASK_USER_QUESTION: {
      // The row a reader scans should say what was decided, not the tool name
      // twice: one answered question reads as the question and its answer.
      const asked = askedQuestions(input)
      const single = answers?.length === 1 ? answers[0] : undefined
      if (single !== undefined) completed = `${single.question} · ${single.answer}`
      else if (answers !== undefined) completed = `Answered ${answers.length} questions`
      else if (asked.length === 1) completed = asked[0]!
      else completed = asked.length > 1 ? `Asked ${asked.length} questions` : 'Asked a question'
      failedAction = 'ask a question'
      break
    }
    case 'TaskStop': {
      const task = inputString(input, 'task_id') ?? inputString(input, 'shell_id')
      completed = task === undefined ? 'Stopped a task' : `Stopped task ${task}`
      failedAction = task === undefined ? 'stop a task' : `stop task ${task}`
      break
    }
    case 'SendMessage': {
      const to = inputString(input, 'to')
      completed = to === undefined ? 'Sent a message' : `Sent a message to ${to}`
      failedAction = to === undefined ? 'send a message' : `send a message to ${to}`
      break
    }
    case 'SubagentHandback':
      completed = 'Handed the result back'
      failedAction = 'hand the result back'
      break
    default:
      completed = description ?? `${shortToolName(toolName)}${target === undefined ? '' : ` ${target}`}`
      failedAction = completed.charAt(0).toLowerCase() + completed.slice(1)
  }
  return failed ? `Failed to ${failedAction}` : completed
}


/** The call id a task's own lifecycle pings were dispatched from. */
function taskParentToolUseId(activities: readonly ClaudeActivityEvent[], taskId: string): string | undefined {
  for (const activity of activities) {
    if (activity.taskId !== taskId) continue
    const detail = inputRecord(activity.detail)
    const id = detail?.tool_use_id
    if (typeof id === 'string' && id.length > 0) return id
  }
  return undefined
}

/**
 * The tools one task ran, in the shape the transcript's tool cards take.
 *
 * The task's own activities are lifecycle pings whose detail is the raw
 * protocol message -- useful to nobody reading a panel. The work is in the
 * activities addressed to the call that dispatched the task: a subagent's
 * nested calls carry it as `parentToolUseId`, and a backgrounded command IS
 * that call. Both are folded here the way {@link transcriptItemsForStep} folds
 * a step, so one card renderer serves the transcript and the task panel.
 */
export function taskTools(
  activities: readonly ClaudeActivityEvent[],
  taskId: string,
  dispatchedBy?: string,
): readonly ClaudeTranscriptTool[] {
  const parent = dispatchedBy ?? taskParentToolUseId(activities, taskId)
  if (parent === undefined) return []
  const tools = new Map<string, ClaudeTranscriptTool>()
  const answered = answeredQuestions(activities)
  const ordered = [...activities].sort(byPosition)
  for (const activity of ordered) {
    const own = activity.parentToolUseId === parent
    const isRoot = activity.parentToolUseId === undefined && activity.toolUseId === parent
    if (!own && !isRoot) continue
    const toolUseId = activity.toolUseId
    if (toolUseId === undefined) continue
    const previous = tools.get(toolUseId)
    // The opening record is the one that names the tool; everything after it
    // is that call being answered.
    if (previous === undefined) {
      if (activity.toolName === undefined) continue
      const input = inputRecord(activity.detail)
      const recorded = activity.toolName === ASK_USER_QUESTION ? answered.get(toolUseId) : undefined
      tools.set(toolUseId, {
        toolUseId,
        toolName: activity.toolName,
        description: toolDescription(activity.toolName, input, false, recorded),
        ...(recorded === undefined ? {} : { answers: recorded }),
        ...(activity.summary === undefined ? {} : { summary: activity.summary }),
        ...(activity.detail === undefined ? {} : { input: activity.detail }),
        ...(activity.phase === undefined ? {} : { phase: activity.phase }),
        ...(activity.isError === undefined ? {} : { isError: activity.isError }),
        subcalls: [],
      })
      continue
    }
    const failed = activity.isError === true || activity.phase === 'failed'
    const answers = cardAnswers(previous, activity.detail, failed)
    tools.set(toolUseId, {
      ...previous,
      description: toolDescription(previous.toolName, inputRecord(previous.input), failed, answers),
      ...(answers === undefined ? {} : { answers }),
      ...(activity.detail === undefined ? {} : { output: activity.detail }),
      ...(activity.phase === undefined ? {} : { phase: activity.phase }),
      ...(activity.isError === undefined ? {} : { isError: activity.isError }),
    })
  }
  return [...tools.values()]
}

/**
 * One task's conversation as transcript items: the prose it wrote and the
 * tools it ran, in order, folded the way {@link transcriptItemsForStep} folds
 * a step. Only records addressed to the dispatching call take part; the
 * call itself and the task's lifecycle pings do not.
 */
export function teammateTranscript(
  activities: readonly ClaudeActivityEvent[],
  taskId: string,
  dispatchedBy?: string,
): readonly ClaudeTranscriptItem[] {
  const parent = dispatchedBy ?? taskParentToolUseId(activities, taskId)
  if (parent === undefined) return []
  const tools = new Map(taskTools(activities, taskId, parent).map(tool => [tool.toolUseId, tool] as const))
  const items: ClaudeTranscriptItem[] = []
  let group: { ordinal: number; tools: ClaudeTranscriptTool[] } | undefined
  const flush = (): void => {
    if (group !== undefined && group.tools.length > 0) items.push({ kind: 'tools', ordinal: group.ordinal, tools: group.tools })
    group = undefined
  }
  const own = activities.filter(activity => activity.parentToolUseId === parent).sort(byPosition)
  for (const activity of own) {
    if (activity.kind === 'text') {
      flush()
      if (activity.text !== undefined && activity.text.length > 0) items.push({ kind: 'text', ordinal: activity.ordinal, text: activity.text })
      continue
    }
    if (activity.toolUseId === undefined || activity.toolName === undefined) continue
    const tool = tools.get(activity.toolUseId)
    if (tool === undefined) continue
    group ??= { ordinal: activity.ordinal, tools: [] }
    group.tools.push(tool)
  }
  flush()
  return items
}

/** The turn's own accounting, drawn as a footer.
 *
 *  It hangs off the turn rather than the step that reported it: a turn waiting
 *  on background tasks reports usage per settled segment, and the task badge
 *  the plugin draws at the turn's foot would otherwise sit *under* a line that
 *  reads as a closing total. Every report is cumulative, so the newest one
 *  supersedes the ones before it. Natively drawn steps keep the Host's footer.
 */
export function latestTurnUsage(
  activities: readonly ClaudeActivityEvent[],
  turn: number,
): ClaudeUsage | undefined {
  let latest: ClaudeUsage | undefined
  for (const activity of activities) {
    if (activity.turn !== turn || activity.kind !== 'usage' || activity.renderer === 'native') continue
    if (activity.usage !== undefined) latest = activity.usage
  }
  return latest
}

/** What one turn changed on disk, for the Changes card at its foot. */
export interface ClaudeTurnChanges {
  /** Changed paths, each once, in the order the turn first touched them. */
  readonly paths: readonly string[]
  /** Both absent when the lines of one call are not known. */
  readonly additions?: number
  readonly deletions?: number
}

/** Sum the turn's successful root file edits: Edit, MultiEdit, Write and
 *  NotebookEdit. A call counts once a
 *  result without an error settled it; a denied, failed or unsettled call
 *  changed nothing. Host-drawn calls are stamped 'native' but keep their
 *  input, so the renderer does not matter here. A subagent's own calls are
 *  left out: their input is stored cut to a few hundred characters. */
export function turnChanges(activities: readonly ClaudeActivityEvent[], turn: number): ClaudeTurnChanges | undefined {
  const calls = new Map<string, ClaudeActivityEvent>()
  const settled = new Set<string>()
  const failed = new Set<string>()
  for (const activity of activities) {
    if (activity.turn !== turn || activity.toolUseId === undefined) continue
    // A subagent's calls keep only a short input; the lead's edits are the card.
    if (activity.parentToolUseId !== undefined) continue
    if (activity.kind === 'tool-call' && activity.toolName !== undefined) calls.set(activity.toolUseId, activity)
    else if (activity.kind === 'tool-result') {
      settled.add(activity.toolUseId)
      if (activity.isError === true || activity.phase === 'failed') failed.add(activity.toolUseId)
    } else if (activity.kind === 'permission' && (activity.phase === 'denied' || activity.phase === 'failed' || activity.isError === true || activity.phase === undefined)) {
      // An approval request ('started') and its approval ('completed') leave
      // the call to run; only a refusal keeps it from changing anything.
      failed.add(activity.toolUseId)
    }
  }
  const paths = new Set<string>()
  const edits: Partial<FileEdit>[] = []
  for (const [id, call] of calls) {
    if (!settled.has(id) || failed.has(id)) continue
    const edit = callEdit(call)
    if (edit === undefined) continue
    if (edit.path !== undefined) paths.add(edit.path)
    edits.push(edit)
  }
  return paths.size === 0 ? undefined : { paths: [...paths], ...sumLines(edits) }
}

const turnChangesCache = new WeakMap<readonly ClaudeActivityEvent[], Map<number, string>>()

/** The card's summary of `turn` as a string ('' when it changed nothing),
 *  so a turn tail that selects it re-renders only when it changes. Every
 *  turn of one activities array is worked out once, not once per tail. */
export function turnChangesKey(activities: readonly ClaudeActivityEvent[], turn: number): string {
  let byTurn = turnChangesCache.get(activities)
  if (byTurn === undefined) {
    byTurn = new Map()
    turnChangesCache.set(activities, byTurn)
  }
  let key = byTurn.get(turn)
  if (key === undefined) {
    const changes = turnChanges(activities, turn)
    key = changes === undefined ? '' : JSON.stringify(changes)
    byTurn.set(turn, key)
  }
  return key
}

/** Fold one step's shared ordinal stream into Claude Code-style prose and tool groups. */
export function transcriptItemsForStep(
  activities: readonly ClaudeActivityEvent[],
  turn: number,
  step: number,
  tasks: readonly ClaudeTaskInfo[] = [],
): readonly ClaudeTranscriptItem[] {
  // A natively stamped record is DSH's to paint: prose arrived as an assistant
  // text block, thinking as a reasoning block. Tool records under the native
  // renderer are unstamped and drawn here; older native steps stamped their
  // tools too, because the Host drew them from mirrored `tool/call` events.
  const ordered = activities
    .filter(activity => activity.turn === turn
      && activity.step === step
      && activity.renderer !== 'native'
      && isProjectedTaskActivity(activity, tasks))
    .slice()
    .sort((left, right) => left.ordinal - right.ordinal)
  const answered = answeredQuestions(activities.filter(activity => activity.turn === turn && activity.step === step))
  // Fold the whole step at once. Folding per activity would give every task
  // progress ping its own private row, so a single subagent would paint one
  // permanently-running line per tool it happened to use.
  const rows = foldedRows(ordered, tasks)
  const placed = new Set<string>()
  const items: ClaudeTranscriptItem[] = []
  let group: {
    ordinal: number
    tools: ClaudeTranscriptTool[]
    trailingActivities: ClaudeActivityEvent[]
  } | undefined
  /** Every tool card of the step by its call id, in whichever group it was
   *  drawn. A background Agent's subagent keeps working after the lead has
   *  written prose (which closes the Agent's group), so its calls, and any
   *  late result, must still reach the card they belong to. The group's tool
   *  list is the very array the transcript item holds, so updating it here
   *  updates the drawn card. */
  const homes = new Map<string, { tools: ClaudeTranscriptTool[]; index: number; call: ClaudeActivityEvent }>()
  /** Emit an activity's folded row where it first appears; later pings that
   *  fold onto the same row update it in place rather than stacking up. */
  const emitRow = (activity: ClaudeActivityEvent): void => {
    const id = foldKey(activity, candidate => rows.has(candidate))
    if (id === undefined || placed.has(id)) return
    const row = rows.get(id)
    if (row === undefined) return
    placed.add(id)
    items.push({ kind: 'activity', ordinal: activity.ordinal, row })
  }
  const flushGroup = (): void => {
    if (group === undefined || group.tools.length === 0) return
    const current = group
    items.push(toolsItem(current.ordinal, current.tools))
    group = undefined
    for (const activity of current.trailingActivities) emitRow(activity)
  }
  for (const activity of ordered) {
    if (activity.kind === 'text') {
      // A subagent's prose belongs to its own transcript (teammateTranscript).
      if (activity.parentToolUseId !== undefined) continue
      flushGroup()
      // The closing prose the Host now draws as the turn's native answer.
      if (activity.answer === true) continue
      if (activity.text !== undefined && activity.text.length > 0) {
        items.push({ kind: 'text', ordinal: activity.ordinal, text: activity.text })
      }
      continue
    }
    if (activity.kind === 'compaction') {
      flushGroup()
      items.push({ kind: 'compaction', ordinal: activity.ordinal, compaction: compactionOf(activity) })
      continue
    }
    if (activity.kind === 'tool-call' && activity.toolUseId !== undefined && activity.toolName !== undefined) {
      group ??= { ordinal: activity.ordinal, tools: [], trailingActivities: [] }
      homes.set(activity.toolUseId, { tools: group.tools, index: group.tools.length, call: activity })
      const input = inputRecord(activity.detail)
      const recorded = activity.toolName === ASK_USER_QUESTION ? answered.get(activity.toolUseId) : undefined
      group.tools.push({
        toolUseId: activity.toolUseId,
        toolName: activity.toolName,
        description: toolDescription(activity.toolName, input, false, recorded),
        ...(recorded === undefined ? {} : { answers: recorded }),
        ...(activity.summary === undefined ? {} : { summary: activity.summary }),
        ...(activity.detail === undefined ? {} : { input: activity.detail }),
        ...(activity.phase === undefined ? {} : { phase: activity.phase }),
        ...(activity.isError === undefined ? {} : { isError: activity.isError }),
        subcalls: [],
      })
      continue
    }
    if ((activity.kind === 'tool-result' || activity.kind === 'permission') && activity.toolUseId !== undefined && homes.has(activity.toolUseId)) {
      const home = homes.get(activity.toolUseId)!
      const index = home.index
      const previous = home.tools[index]
      if (previous !== undefined) {
        const failed = activity.isError === true || activity.phase === 'failed' || activity.kind === 'permission'
        const diffs = failed ? undefined : editDiffs(previous.toolName, inputRecord(previous.input))
        const edit = failed ? undefined : callEdit(home.call)
        const answers = activity.kind === 'permission' ? undefined : cardAnswers(previous, activity.detail, failed)
        home.tools[index] = {
          ...previous,
          description: toolDescription(previous.toolName, inputRecord(previous.input), failed, answers),
          ...(answers === undefined ? {} : { answers }),
          ...(activity.detail === undefined ? {} : { output: activity.detail }),
          ...(activity.phase === undefined ? {} : { phase: activity.phase }),
          ...(activity.isError === undefined ? {} : { isError: activity.isError }),
          ...(diffs === undefined ? {} : { diffs }),
          ...(edit === undefined ? {} : { edit, ...sumLines([edit]) }),
          ...(activity.kind === 'permission' ? { output: activity.summary, isError: true } : {}),
        }
      }
      continue
    }
    if (activity.kind === 'subagent' && activity.parentToolUseId !== undefined && homes.has(activity.parentToolUseId)) {
      const home = homes.get(activity.parentToolUseId)!
      const index = home.index
      const previous = home.tools[index]
      const nested = subcallOf(activity)
      if (previous !== undefined && nested !== undefined) {
        const nestedIndex = previous.subcalls.findIndex(item => item.toolUseId === nested.toolUseId)
        const subcalls = nestedIndex === -1
          ? [...previous.subcalls, nested]
          : previous.subcalls.map((item, position) => position === nestedIndex ? { ...item, ...nested } : item)
        home.tools[index] = { ...previous, subcalls }
      }
      continue
    }
    if (!presentable(activity)) continue
    if (group !== undefined) {
      // Only the next top-level assistant prose closes a tool group. Keep any
      // presentable task/warning metadata after that group without splitting
      // consecutive root tools that occurred between the same two prose spans.
      group.trailingActivities.push(activity)
      continue
    }
    emitRow(activity)
  }
  flushGroup()
  attachWorkflows(homes, tasks)
  return items
}

/** Root calls of a step that a call record places on their own. */
export function anchoredCalls(activities: readonly ClaudeActivityEvent[]): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const activity of activities) {
    if (activity.anchored === true && activity.kind === 'tool-call' && activity.toolUseId !== undefined) ids.add(activity.toolUseId)
  }
  return ids
}

/** Rows of a step that a row record places on their own, by the ordinal of
 *  the activity that first showed each. */
export function anchoredRows(activities: readonly ClaudeActivityEvent[]): ReadonlySet<number> {
  const ordinals = new Set<number>()
  for (const activity of activities) {
    if (activity.anchored === true && activity.kind !== 'tool-call') ordinals.add(activity.ordinal)
  }
  return ordinals
}

/** The step's items without the calls and rows drawn at their own records. */
export function withoutAnchored(items: readonly ClaudeTranscriptItem[], anchored: ReadonlySet<string>, rows: ReadonlySet<number> = new Set()): readonly ClaudeTranscriptItem[] {
  if (anchored.size === 0 && rows.size === 0) return items
  const kept: ClaudeTranscriptItem[] = []
  for (const item of items) {
    if (item.kind === 'activity' && rows.has(item.ordinal)) continue
    if (item.kind !== 'tools') { kept.push(item); continue }
    const tools = item.tools.filter(tool => !anchored.has(tool.toolUseId))
    if (tools.length === item.tools.length) kept.push(item)
    else if (tools.length > 0) kept.push(toolsItem(item.ordinal, tools))
  }
  return kept
}

/** The one row first shown by the activity of `ordinal`. */
export function itemsForRow(items: readonly ClaudeTranscriptItem[], ordinal: number): readonly ClaudeTranscriptItem[] {
  const row = items.find(item => item.kind === 'activity' && item.ordinal === ordinal)
  return row === undefined ? [] : [row]
}

/** The one card of `toolUseId`, as a group of its own. */
export function itemsForCall(items: readonly ClaudeTranscriptItem[], toolUseId: string): readonly ClaudeTranscriptItem[] {
  for (const item of items) {
    if (item.kind !== 'tools') continue
    const tool = item.tools.find(candidate => candidate.toolUseId === toolUseId)
    if (tool !== undefined) return [toolsItem(item.ordinal, [tool])]
  }
  return []
}

function toolsItem(ordinal: number, tools: ClaudeTranscriptTool[]): ClaudeTranscriptItem {
  const edits = tools.flatMap(tool => tool.edit ?? [])
  if (edits.length === 0) return { kind: 'tools', ordinal, tools }
  return { kind: 'tools', ordinal, tools, ...sumLines(edits), files: new Set(edits.map(edit => edit.path)).size }
}

/** Give each Workflow card its run from the task board, joined by the call
 *  id the CLI puts on the run's task. The card shows the run's state rather
 *  than its tool result, which settles at once with "launched". */
function attachWorkflows(
  homes: ReadonlyMap<string, { tools: ClaudeTranscriptTool[]; index: number }>,
  tasks: readonly ClaudeTaskInfo[],
): void {
  for (const [toolUseId, home] of homes) {
    const tool = home.tools[home.index]
    if (tool?.toolName !== 'Workflow') continue
    const task = tasks.find(candidate => candidate.toolUseId === toolUseId && candidate.taskType === 'local_workflow')
    if (task === undefined) continue
    const workflow: ClaudeWorkflowView = {
      phases: task.workflow?.phases ?? [],
      agents: task.workflow?.agents ?? [],
      status: task.status,
      ...(task.workflowName === undefined ? {} : { name: task.workflowName }),
      ...(task.result === undefined ? {} : { result: task.result }),
      ...(task.summary === undefined ? {} : { summary: task.summary }),
      ...(task.usage === undefined ? {} : { usage: task.usage }),
    }
    const failed = task.status === 'failed' || task.status === 'killed' || task.status === 'stopped'
    home.tools[home.index] = {
      ...tool,
      workflow,
      ...(task.workflowName === undefined ? {} : { description: task.workflowName }),
      phase: task.status === 'running' ? 'updated' : failed ? 'failed' : 'completed',
      ...(failed ? { isError: true } : {}),
    }
  }
}

interface ClaudeActivityStepState extends ClaudeActivityStepMarker {
  readonly anchorSeq: number
  readonly assistantSeq?: number
}

/** Keep one sidecar-backed activity group at the live chat tail, then anchor it
 * before the native assistant message or at step settlement when none appears. */
export const claudeActivityStepDefinition: ConversationNodeDefinition<ClaudeActivityStepState> = {
  kind: 'claude-activity-step',
  target: 'chat',
  match(event) {
    if (event.type === 'step/start') return { id: `${event.data.turn}:${event.data.step}`, role: 'start' }
    if (event.type === 'step/end') return { id: `${event.data.turn}:${event.data.step}`, role: 'update' }
    if (event.type !== 'assistant/message' || !isClaudeProvider(event.data.message.source.provider)) return null
    // Rows dsh-claude writes itself (native tool rows: a call announcement or
    // the prose before a tool) carry no stream. Only the Host's own step
    // message anchors the group, or each row would move it.
    if ((event.data.stream as readonly unknown[] | undefined)?.length === 0) return null
    return { id: `${event.data.turn}:${event.data.step}`, role: 'update' }
  },
  start(_context, match) {
    if (match.event.type !== 'step/start') throw new Error('Claude activity step requires step/start')
    return {
      turn: match.event.data.turn,
      step: match.event.data.step,
      anchorSeq: Number.MAX_SAFE_INTEGER - 1,
    }
  },
  update(context, match) {
    if (match.event.type === 'assistant/message') {
      return { ...context.state, assistantSeq: match.event.seq, anchorSeq: match.event.seq - 0.1 }
    }
    if (match.event.type === 'step/end') {
      return context.state.assistantSeq === undefined
        ? { ...context.state, anchorSeq: match.event.seq - 0.1 }
        : context.state
    }
    throw new Error('Claude activity step update requires assistant/message or step/end')
  },
  buildViewNode(context): ChatConversationViewNode | null {
    const state = context.state
    if (state === undefined) return null
    return {
      key: context.key,
      kind: 'claude-activity-step',
      id: context.id,
      target: 'chat',
      anchorSeq: state.anchorSeq,
      location: context.start?.location ?? { kind: 'unresolved' },
      visibility: 'visible',
      data: { turn: state.turn, step: state.step },
    }
  },
}

/** A plugin-drawn root call at the place it was made: the call record
 *  (server native-tool-rows.ts `anchor`) fixes its seq, so the card neither
 *  waits at the chat tail nor moves when the step's answer arrives. */
export const claudeCallDefinition: ConversationNodeDefinition<ClaudeCallMarker & { readonly anchorSeq: number }> = {
  kind: 'claude-call',
  target: 'chat',
  match(event) {
    if ((event.type as string) !== CALL_RECORD_TYPE) return null
    return { id: `call:${event.seq}`, role: 'start', exclusive: true }
  },
  start(_context, match) {
    const data = (match.event as unknown as { data: Record<string, unknown> }).data
    const { turn, step, toolUseId, ordinal } = data
    if (typeof turn !== 'number' || typeof step !== 'number' || (typeof toolUseId !== 'string' && typeof ordinal !== 'number')) {
      throw new Error('Claude call record requires turn, step and a toolUseId or an ordinal')
    }
    return { turn, step, ...(typeof toolUseId === 'string' ? { toolUseId } : { ordinal: ordinal as number }), anchorSeq: match.event.seq }
  },
  update(context) {
    return context.state
  },
  buildViewNode(context): ChatConversationViewNode | null {
    const state = context.state
    if (state === undefined) return null
    return {
      key: context.key,
      kind: 'claude-call',
      id: context.id,
      target: 'chat',
      anchorSeq: state.anchorSeq,
      location: context.start?.location ?? { kind: 'unresolved' },
      visibility: 'visible',
      // An Agent, Workflow or question card stays in view after the turn
      // folds, as Claude Code keeps its '⏺ Agent(...)' line.
      groupTree: 'turn',
      data: { turn: state.turn, step: state.step, ...(state.toolUseId === undefined ? {} : { toolUseId: state.toolUseId }), ...(state.ordinal === undefined ? {} : { ordinal: state.ordinal }) },
    }
  },
}

/** One block of Claude's thinking or prose written before a tool call
 *  (native tool rows, server native-tool-rows.ts `PROSE_MARK`). */
export interface ClaudeProseData {
  readonly kind: 'text' | 'reasoning'
  readonly text: string
}

interface ClaudeProseState {
  readonly anchorSeq: number
  readonly block: ClaudeProseData
  /** A marked row whose block a plugin record draws: claimed, not drawn. */
  readonly hidden: boolean
}

/** Where a block before a tool call draws: just ahead of the call's card and
 *  after the Host's turn-process control (call seq - 0.1), which the Host
 *  anchors at the first tool call. */
function beforeCall(callSeq: number, at: number, of: number): number {
  return callSeq - 0.05 + 0.04 * (at / of)
}

/** Where a marked row draws. A row written with its tool call carries its
 *  place in that batch (`{ at, of }`), so the call's seq is known. */
function proseAnchor(seq: number, mark: unknown): number {
  const place = mark as { at?: unknown; of?: unknown } | null
  if (typeof place !== 'object' || place === null) return seq
  const { at, of } = place
  if (typeof at !== 'number' || typeof of !== 'number' || of <= 0 || at < 0 || at >= of) return seq
  return beforeCall(seq + (of - at) + 1, at, of)
}

type ProseEvent = Parameters<ConversationNodeDefinition<ClaudeProseState>['match']>[0]

/** The block a prose event carries and where it draws, or undefined for any
 *  other event. Two shapes: the plugin record that draws it live, and the
 *  marked assistant row (sessions written before the records, or a Host that
 *  refused one). */
function proseOf(event: ProseEvent): ClaudeProseState | undefined {
  if ((event.type as string) === PROSE_RECORD_TYPE) {
    const data = (event as unknown as { data: Record<string, unknown> }).data
    const { kind, text, toCall, at, of } = data
    if ((kind !== 'text' && kind !== 'reasoning') || typeof text !== 'string') return undefined
    if (typeof toCall !== 'number' || typeof at !== 'number' || typeof of !== 'number' || of <= 0 || at < 0 || at >= of) return undefined
    return { anchorSeq: beforeCall(event.seq + toCall, at, of), block: { kind, text }, hidden: false }
  }
  if (event.type !== 'assistant/message') return undefined
  const message = event.data.message as unknown as { source: Record<string, unknown>; content: readonly { type: string; text?: unknown }[] }
  const mark = message.source[PROSE_MARK]
  if ((mark !== true && (typeof mark !== 'object' || mark === null)) || !isClaudeProvider(message.source.provider as string)) return undefined
  if ((event.data.stream as readonly unknown[] | undefined)?.length !== 0) return undefined
  const block = message.content.length === 1 ? message.content[0] : undefined
  if ((block?.type !== 'text' && block?.type !== 'reasoning') || typeof block.text !== 'string') return undefined
  const hidden = typeof mark === 'object' && (mark as { record?: unknown }).record === true
  return { anchorSeq: proseAnchor(event.seq, mark), block: { kind: block.type, text: block.text }, hidden }
}

/** The Host keeps the first visible chunk's position even after an empty
 *  block-end. When records take over, retire their prefix with the Host's
 *  settlement operation. The next chunk starts a fresh live anchor
 *  on the same assistant node. A replay already gives chunks new positions. */
export function watchClaudeProse(source: SessionEventSource): () => void {
  const feed = source as SessionEventSource & Partial<Pick<MutableSessionEventSource, 'settleAssistant'>>
  if (typeof feed.settleAssistant !== 'function') return () => {}
  return feed.subscribe(() => {
    const window = feed.getSnapshot()
    if (window.change.kind !== 'append') return
    for (const { event } of window.change.entries) {
      if ((event.type as string) !== PROSE_RECORD_TYPE || proseOf(event) === undefined) continue
      const { turn, step, at } = event.data as unknown as Record<string, unknown>
      if (at !== 0) continue
      const live = window.entries.find(entry => entry.type === 'transient' && entry.event.seq < event.seq
        && entry.event.data.turn === turn && entry.event.data.step === step)
      if (live?.type === 'transient') feed.settleAssistant?.(live.event.data.attemptId)
    }
  })
}

/** Claude's thinking and prose between the Host's tool cards. The Host keeps
 *  one assistant node per step and replaces its content with each message,
 *  so marked rows are claimed (`exclusive`) and drawn in place by the plugin.
 *  Live, the web client holds those rows back until a reload, so the plugin
 *  record written with each block draws it instead, and its row is hidden. */
export const claudeProseDefinition: ConversationNodeDefinition<ClaudeProseState> = {
  kind: 'claude-prose',
  target: 'chat',
  match(event) {
    if (proseOf(event) === undefined) return null
    return { id: `prose:${event.seq}`, role: 'start', exclusive: true }
  },
  start(_context, match) {
    const prose = proseOf(match.event)
    if (prose === undefined) throw new Error('Claude prose requires a prose record or a marked assistant/message')
    return prose
  },
  update(context) {
    return context.state
  },
  buildViewNode(context): ChatConversationViewNode | null {
    const state = context.state
    if (state === undefined || state.hidden || state.block.text.trim() === '') return null
    return {
      key: context.key,
      kind: 'claude-prose',
      id: context.id,
      target: 'chat',
      anchorSeq: state.anchorSeq,
      location: context.start?.location ?? { kind: 'unresolved' },
      visibility: 'visible',
      // Prose stays out of the turn's fold ('turn' rows are skipped by it), so
      // Claude's reply reads through as in Claude Code; thinking joins the
      // folded run with the tool cards, as Host reasoning does.
      ...(state.block.kind === 'text' ? { groupTree: 'turn' as const } : {}),
      data: state.block,
    }
  },
}

/** The away recap drawn at its record (server away-summary-routes.ts). */
export interface ClaudeRecapData {
  readonly text: string
}

/** One recap line where the record was written. It stays out of the turn
 *  fold, like prose, and carries no controls. */
export const claudeRecapDefinition: ConversationNodeDefinition<ClaudeRecapData & { readonly anchorSeq: number }> = {
  kind: 'claude-recap',
  target: 'chat',
  match(event) {
    if ((event.type as string) !== RECAP_RECORD_TYPE) return null
    return { id: `recap:${event.seq}`, role: 'start', exclusive: true }
  },
  start(_context, match) {
    const text = (match.event as unknown as { data: { text?: unknown } }).data.text
    return { text: typeof text === 'string' ? text : '', anchorSeq: match.event.seq }
  },
  update(context) {
    return context.state
  },
  buildViewNode(context): ChatConversationViewNode | null {
    const state = context.state
    if (state === undefined || state.text.trim() === '') return null
    return {
      key: context.key,
      kind: 'claude-recap',
      id: context.id,
      target: 'chat',
      anchorSeq: state.anchorSeq,
      location: context.start?.location ?? { kind: 'unresolved' },
      visibility: 'visible',
      groupTree: 'turn',
      data: { text: state.text },
    }
  },
}

/** The blocks of Claude prose the page draws for a turn, without blank ones. A
 *  marked row whose record draws it is no second one, and a live page does not
 *  have it yet. */
export function drawnBlocks(matches: readonly Pick<ConversationMatch, 'event'>[]): string[] {
  return matches.flatMap(({ event }) => {
    const prose = proseOf(event)
    if (prose !== undefined) return prose.hidden || prose.block.kind !== 'text' ? [] : [prose.block.text]
    if (event.type !== 'assistant/message') return []
    return event.data.message.content.flatMap(block => block.type === 'text' ? [block.text] : [])
  }).filter(text => text.trim() !== '')
}

/** Publish a marker for turns containing standard assistant output from the
 *  Claude adapter, and for every turn that ended early. */
export const claudeTurnDefinition: ConversationNodeDefinition<ClaudeTurnProjectionState> = {
  kind: 'claudeCode',
  match(event) {
    if (event.type === 'turn/start') return { id: String(event.data.turn), role: 'start' }
    if (event.type === 'turn/end') return { id: String(event.data.turn), role: 'update' }
    if ((event.type as string) === PROSE_RECORD_TYPE) return { id: String((event.data as unknown as { turn: number }).turn), role: 'update' }
    if (event.type !== 'assistant/message' || !isClaudeProvider(event.data.message.source.provider)) return null
    return { id: String(event.data.turn), role: 'update' }
  },
  start(_context, match) {
    if (match.event.type !== 'turn/start') throw new Error('Claude turn marker requires turn/start')
    return { turn: match.event.data.turn, answered: [], endedEarly: false, cutShort: false }
  },
  update(context, match) {
    const { state } = context
    if (match.event.type === 'turn/end') {
      const { reason } = match.event.data
      return turnEndedEarly(reason) ? { ...state, endedEarly: true, cutShort: turnCutShort(reason) } : state
    }
    if (match.event.type !== 'assistant/message' || state.answered.includes(match.event.data.step)) return state
    return { ...state, answered: [...state.answered, match.event.data.step] }
  },
  buildLocationData(context, scope) {
    const { state } = context
    if (scope !== 'turn') return null
    const publish = (value: ClaudeTurnMarker) => ({ kind: 'turn' as const, turn: value.turn, key: 'claudeCode' as const, value })
    if (state === undefined) {
      // The loaded page starts inside the turn.
      const end = context.matches.at(-1)?.event
      if (end?.type !== 'turn/end' || !turnEndedEarly(end.data.reason)) return null
      const cut = turnCutShort(end.data.reason)
      // With no drawn prose on it, nothing tells which rows the older page draws.
      const drawn = cut ? drawnBlocks(context.matches) : []
      const answered = context.matches.flatMap(({ event }) => event.type === 'assistant/message' ? [event.data.step] : [])
      return publish({ turn: end.data.turn, early: { answered, cut }, proseOnly: true, ...(drawn.length === 0 ? {} : { drawn }) })
    }
    if (state.answered.length === 0 && !state.endedEarly) return null
    return publish({
      turn: state.turn,
      ...(state.cutShort ? { drawn: drawnBlocks(context.matches) } : {}),
      ...(state.endedEarly ? { early: { answered: state.answered, cut: state.cutShort } } : {}),
      ...(state.answered.length > 0 ? {} : { proseOnly: true }),
    })
  },
}

/** Only turns with a marker render the sidecar-backed tail. The turn tail is
 *  a list Slot since Host 0.1.7, so every entry sees every turn and filters here. */
export function selectClaudeTurn(owner: Pick<TurnTailOwnerProps, 'turn'>): ClaudeTurnMarker | null {
  return owner.turn.data.get('claudeCode') ?? null
}
