import { randomUUID } from 'node:crypto'
import { ALREADY_SENT_TO_CLAUDE, FOREIGN_TURN_LABEL, REATTACHED_TURN_LABEL, TASK_REACTION_LABEL } from './turn-labels.ts'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import {
  query as claudeQuery,
  type EffortLevel,
  type McpSdkServerConfigWithInstance,
  type Options as ClaudeOptions,
  type PermissionMode,
  type Query,
  type SDKControlGetContextUsageResponse,
  type SDKMessage,
  type SDKUserMessage,
  type Settings as ClaudeSettings,
  type SlashCommand,
  USAGE_LIMIT_ERROR_PREFIXES,
} from '@anthropic-ai/claude-agent-sdk'
import type { SavedLoop } from './loop-store.ts'
import { DSH_TOOL_BRIDGE_SERVER } from './dsh-tool-bridge.ts'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ApprovalService } from '@deepseek-ai/dsh-user-approval'
import type { UserQuestionService } from '@deepseek-ai/dsh-user-questions'
import type { SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'
import { AsyncQueue } from './async-queue.ts'
import { terminalCommand } from './claude-setup.ts'
import { signInHelp } from './setup-help.ts'
import { isGatewayModel } from './magpie.ts'
import { isClaudeProvider, API_RETRY_TITLE, CLAUDE_CODE_PROVIDER, DEFAULT_CLAUDE_RENDER_MODE, LATE_ORDINAL_BASE, TASK_TOOL_NAMES, type ClaudeProcessWait, type ClaudeRenderMode } from './constants.ts'
import {
  currentClaudeActivityCursor,
  latestTurnStarted,
  turnStartTime,
  redactText,
  stepIsOpen,
  type ClaudeActivityCursor,
  type ClaudeActivityInput,
  type ClaudeTaskInfo,
  type ClaudeUsage,
  type HandoffTiming,
  MAX_WORKFLOW_RESULT_CHARS,
  isWorkflowAgentParent,
  workflowAgentParent,
  workflowLogLines,
  workflowProgressLine,
  type ClaudeWorkflowAgent,
} from './events.ts'
import { WorkflowTranscripts } from './workflow-transcripts.ts'
import { createAutoModeEscalation, createPermissionBridge } from './permission.ts'
import { PlanFeedbackGate } from './plan-feedback.ts'
import { createUserQuestionBridge, replayedQuestionResult } from './user-question.ts'
import type { ClaudeRegionBlockedError, RegionGate, RegionWatch } from './region-gate.ts'
import { rewoundMessageIds } from './rewind.ts'
import { ClaudeSidecarRepository, type ClaudeSidecarProjection } from './sidecar.ts'
import { claudePermissionMode, type ClaudePermissionMode, type ClaudePermissionSelector } from './permission-mode.ts'
import { normalizeSdkMessage, type NormalizedSdkMessage } from './sdk-messages.ts'
import { NativeToolRows, type NativeRowsSupport, type ProseBlock } from './native-tool-rows.ts'
import { CLAUDE_TURN_SOURCE } from './prompt-sources.ts'
import { promptUsage, tokenUsage } from './token-usage.ts'
import { NativeSteps, type ProxyResult, type StepToolCall } from './native-steps.ts'
import { claudeTasksDir, readClaudeTaskRecords, todosOf, type ClaudeTaskRecord } from './claude-tasks.ts'
import { syncClaudeTree, type DshToolCall, type TimelineProgressMode } from './timeline-sync.ts'
import { timelineProgressMode, timelineProgressPrompt } from './live-settings.ts'
import { claudeModelRow, claudeModelValue, recordClaudeModels } from './model-catalog.ts'
import { readPlanUsageFrom } from './plan-usage.ts'
import {
  LOOP_WAKEUP_GRACE_MS,
  createdCron,
  deletedCronId,
  holdsProcess,
  isLoopCommand,
  promptText,
  rateLimitResetAt,
  resumePrompt,
  scheduledTurnLabel,
  scheduledWakeup,
  loopView,
  syncCrons,
  type ClaudeLoopView,
  type ClaudeGoalView,
  goalCommand,
  type LoopSchedule,
  type PendingWakeup,
} from './loop-schedule.ts'
// A namespace import: a Host whose dsh-session predates plugin records
// (before 0.2.1) must still load the plugin; its rows then draw themselves.
import * as dshSession from '@deepseek-ai/dsh-session'
import { createManagedClaudeSpawner, type ClaudeProcess } from './spawn.ts'
import { readKeeperInfo } from './keeper-client.ts'
import { claimKeeper, detachedKeepers, endedKeeperRecords, hasAdoptRecord, keeperTrace, KeeperClaudeProcess, removeAdoptRecord, writeAdoptRecord, type KeeperAdoptRecord, type KeeperLaunch } from './keeper-spawn.ts'
import { captureWorktreeTree } from './worktree-snapshot.ts'
import { hostJobKind, hostJobProgress, type ClaudeHostJobs } from './host-jobs.ts'
import type {} from '@deepseek-ai/dsh-tool-todo'
import { ClaudeTaskBoard, carriedTodos, todosFromTodoWrite, type TodoItem } from './todo-bridge.ts'

/** How long a new Claude Code process may take to answer `initialize`.
 *  Start-up loads the user's settings, plugins and SessionStart hooks, and on
 *  a small or busy host that alone has measured 11–24 s; a model or effort
 *  switch pays it again because it rebuilds the process. A limit close to that
 *  fails turns that would have worked a moment later. */
export const CLAUDE_INITIALIZATION_TIMEOUT_MS = 90_000
export const CLAUDE_INTERRUPT_TIMEOUT_MS = 5_000
/** How long an unload waits for the sidecar rows that are still on their way.
 *  DSH ends its process 5 s after the signal to stop, whatever still runs. */
const SIDECAR_DRAIN_TIMEOUT_MS = 3_000
/** Control requests must settle; a wedged one must not clog the metadata chain. */
export const CLAUDE_METADATA_TIMEOUT_MS = 15_000
/** A side question waits for a whole answer of the model. */
export const CLAUDE_SIDE_QUESTION_TIMEOUT_MS = 180_000
/** How often a side question without a slot looks for one. */
const SIDE_QUESTION_LOOK_AGAIN_MS = 500
/** Why a process can end while its session goes on. The reasons that end the
 *  session, the region check and a failure of Claude Code are not here. */
const ENDS_THAT_SPARE_A_QUESTION: ReadonlySet<string | undefined> = new Set([
  'process limit reached', 'process limit lowered', 'turn interrupt cleanup', 'model or effort switch', 'proxy change', 'stale process replaced',
])
/** A blocking Bash call that runs this long is moved to the background on its
 *  own, where the Host job list can show and stop it. One minute caught
 *  ordinary test and build runs, and Claude Code then told the model the user
 *  had moved them, which the user had not. */
export const CLAUDE_FOREGROUND_BASH_BACKGROUND_MS = 5 * 60_000
/** How long a request to move a command to the background may go unanswered. */
export const CLAUDE_BACKGROUND_REQUEST_TIMEOUT_MS = 8_000
/** Bound on steered messages that Claude has not read yet, so a misbehaving
 *  caller cannot fill the CLI's input without limit. It does not count the
 *  messages of the whole turn: a turn of two hours with subagents took 64, and
 *  from then on each notice waited for its end. A message past the bound is
 *  not lost: it opens the next turn. */
export const MAX_UNREAD_STEERED_PROMPTS = 64

/** DSH message ids kept per Claude session (see #received). */
const MAX_STEERED_MESSAGE_IDS = 500

/** What {@link ClaudeSupervisor.deliverSteering} did with one steered message. */
export type ClaudeSteeringOutcome = 'delivered' | 'unavailable' | 'next-turn'

/** The steering entry point this package publishes on the Cordis service named
 *  by `CLAUDE_STEERING_SERVICE`. */
export interface ClaudeSteeringService {
  /**
   * Hand one user message to the turn `sessionId` is running.
   * @param sessionId - DSH session id whose Claude preset is running.
   * @param prompt - the message content, already the user's own.
   * @returns `delivered` once the running turn owns it, `unavailable` when there
   *   is no running turn to steer — keep the message for a later turn.
   */
  deliver(sessionId: string, prompt: SDKUserMessage['message']['content']): ClaudeSteeringOutcome
}
/** How long a disconnect waits for the dead process to be reaped, so the
 *  failure can say how it ended. A process that died for its own reasons
 *  resolves immediately; this only bounds the case where it has not died. */
export const DISCONNECT_EXIT_WAIT_MS = 1_000

const PLUGIN_UNLOADED = 'plugin unloaded'

export type ClaudeSupervisorState =
  | 'starting'
  | 'idle'
  | 'running'
  | 'interrupting'
  | 'disconnected'
  | 'outcome-unknown'
  | 'disposed'

export interface ClaudeSupervisorConfig {
  /** Finds Claude Code. Called for each process start, so a new install or a
   *  changed path needs no Host restart. Rejects with the text that tells the
   *  user what to do. */
  locateExecutable: () => Promise<string>
  /** The same lookup without the region check, for a Claude that already runs
   *  in a keeper: attaching to it starts nothing. */
  findExecutable?: () => Promise<string>
  idleTimeoutMs: number
  maxProcesses: number
  defaultModel: string
  /** Which renderer the visible turn is produced for; read per message so a
   *  Settings change lands on the next turn without a Host restart. */
  renderMode?: ClaudeRenderMode
  /** After this long a blocking Bash call is moved to the background; 0 disables it. */
  foregroundBashBackgroundMs?: number
  /** How long a scheduled or reattached Claude turn waits for its DSH turn
   *  to open before it runs unshown. Undefined: 120 s. */
  scheduledTurnAdoptionTimeoutMs?: number
  /** Whether the running Host loads the native tool rows (`probeNativeToolRows`).
   *  Undefined or not ok: the plugin keeps drawing Claude's tools. */
  nativeToolRows?: () => NativeRowsSupport | undefined
  /** Start Claude through a keeper process outside the Host's service
   *  Read per process start. Undefined: the Host owns it. */
  keeper?: () => KeeperLaunch | undefined
}

export type ClaudeTurnStreamEvent =
  | { type: 'text-delta'; text: string }
  /** One settled Claude thinking block, forwarded only for the native
   *  renderer, which draws it as a DSH reasoning block. */
  | { type: 'thinking'; text: string }
  /** Native tool rows: the thinking and prose after the turn's last tool
   *  call, in Claude's order. Earlier segments went to the log as marked
   *  rows the plugin draws between the tool cards. */
  | { type: 'blocks'; blocks: readonly ProseBlock[] }
  /** Native tool rows: Claude's prose as it arrives, drawn live in the
   *  step's own block. The segment still settles it (rows or final blocks);
   *  `live-reset` clears the live block once the segment went to the log. */
  | { type: 'live-text'; text: string }
  /** Native tool rows: one settled thinking block, drawn at once in the
   *  step's own message, ahead of the prose that follows it. Claude settles
   *  its thinking before the text starts; held for the final blocks, it
   *  pushed the streamed text out and drew it again below (2026-12-10). */
  | { type: 'live-reasoning'; text: string }
  /** `retracted`: a cut dropped this many characters from the end of the
   *  turn's streamed prose (a retried or refused response). */
  | { type: 'live-reset'; retracted?: number }
  /** The segment broke (a tool call) but kept its prose: a paragraph break. */
  | { type: 'live-break' }
  /** Claude started its first output of the turn (a thinking, text or tool
   *  block of the main thread), sent once per turn so the Host can see
   *  activity before any block settles. */
  | { type: 'output-started'; kind: 'thinking' | 'text' | 'tool' }
  | { type: 'usage'; usage: ClaudeUsage }
  | { type: 'segment-complete'; text: string }
  /** The turn's closing prose, sent under the plugin renderer just before
   *  `complete` so the Host has a final answer to keep outside its fold. */
  | { type: 'answer'; text: string }
  /** `visible`: the turn has no Claude output, so the adapter shows `text`
   *  as its answer. A Host turn with an empty answer is drawn blank. */
  | { type: 'complete'; text: string; visible?: true }
  /** Native steps: the proxied calls of one Claude model response. The
   *  adapter ends the DSH step with them as `tool-call` blocks. */
  | { type: 'tool-calls'; calls: readonly StepToolCall[] }

export type ClaudeThinkingMode = 'off' | 'ultracode' | EffortLevel

export type { DshSandboxMode } from './permission-mode.ts'
export { claudePermissionMode } from './permission-mode.ts'

/** What a running process accepts as a live settings change. `effortLevel` here
 *  is the full {@link EffortLevel}: unlike the settings file, this request takes
 *  the session-scoped `max` too. */
type ClaudeFlagSettings = Parameters<Query['applyFlagSettings']>[0]

/** Appended to the Claude Code system prompt on every session.
 *
 *  The plan panel opens on exactly one signal: an `ExitPlanMode` call, whose
 *  argument is the plan (see `planText` in permission.ts). Claude Code's own
 *  plan mode says to make that call once the plan file is written, but
 *  user-installed skills routinely say the opposite — "confirm the design in
 *  prose before proceeding" — and a turn that ends on that question hands DSH
 *  nothing to show: no record, no button, no panel, until the user types
 *  "continue" and Claude makes the call it skipped. This line settles the
 *  conflict in favour of the handoff, so the plan reaches the panel the moment
 *  it is done rather than one message later. */
export const PLAN_MODE_HANDOFF_PROMPT =
  'When you are in plan mode and the plan is written, end the turn by calling ExitPlanMode with the plan. '
  + 'Do not end a plan-mode turn by asking the user for confirmation in prose: '
  + 'the user reads and approves the plan through ExitPlanMode, and a turn that stops short of that call shows them nothing.'

/** Appended alongside the plan-mode rule.
 *
 *  The Host's chat opens a Markdown file link in the right Sidebar preview,
 *  but an inline-code path stays inert unless a first-party DSH write tool or
 *  `present` produced it — Claude's tools are neither. The native agent is
 *  told to link files by the Host's `ui:deliverable-file-references` prompt
 *  section, which never reaches Claude; this is its equivalent, minus the
 *  `present` tool Claude does not have. */
export const FILE_LINK_PROMPT =
  'Outside commands, configuration expressions, and code blocks, write every mention of an existing file as a Markdown link, '
  + 'including repeats and tables, so the user can open it: [name](<path>), where path is relative to the working directory or absolute, '
  + 'enclosed in angle brackets. Append #L24 or #L24-L30 to the path for known lines. Use the filename as the label, '
  + 'adding only enough parent directories to distinguish files; keep full paths out of labels. Never write a file path as bare inline code.'

export const SYSTEM_PROMPT_APPEND = `${PLAN_MODE_HANDOFF_PROMPT}\n\n${FILE_LINK_PROMPT}`

/** The append for a new Claude process; the Timeline progress setting adds its lines (live-settings.ts). */
export function systemPromptAppend(mode: TimelineProgressMode): string {
  const progress = timelineProgressPrompt(mode)
  return progress === '' ? SYSTEM_PROMPT_APPEND : `${SYSTEM_PROMPT_APPEND}\n\n${progress}`
}

/** The live equivalent of a thinking mode, or undefined when the mode is a
 *  start-time shape the CLI will not take later: `off` disables thinking through
 *  a query option, `ultracode` is a settings bundle, and "no explicit mode" is
 *  the CLI's own default. Those still rebuild the process. */
function liveEffortSettings(mode: ClaudeThinkingMode | undefined): ClaudeFlagSettings | undefined {
  switch (mode) {
    case 'low':
    case 'medium':
    case 'high':
    case 'xhigh':
    case 'max':
      // ultracode false: one set at session start, or in the user's settings,
      // would otherwise stay on.
      return { effortLevel: mode, ultracode: false }
    default:
      return undefined
  }
}

/** One DSH message of a turn, as Claude would read it. */
export interface ClaudeTurnInput {
  /** The DSH message id. Without one the input is always sent. */
  readonly id?: string
  /** The Host's session-auto-resume of a turn a restart cut short. */
  readonly autoResume?: true
  readonly prompt: SDKUserMessage['message']['content']
}

export interface ClaudeTurnRequest {
  agent: Agent
  /** A ready prompt, sent as it is (its id is `messageId`). Give this or `inputs`. */
  prompt?: SDKUserMessage['message']['content']
  /** The turn's DSH messages. After admission, and after a keeper takeover
   *  or adoption restored what the kept Claude holds, the supervisor drops
   *  the ones the Claude session about to run the turn already has, and
   *  then sends the rest, draws a kept turn, or closes. Deciding before
   *  admission missed the restored ids (2026-12-13). */
  inputs?: {
    readonly parts: readonly ClaudeTurnInput[]
    /** Builds the prompt from the parts left to send. Called once, and only
     *  when the turn sends: what it takes along (review comments, runtime
     *  context) then reaches Claude. A turn that sends nothing leaves them. */
    readonly compose: (parts: readonly ClaudeTurnInput[]) => SDKUserMessage['message']['content']
  }
  model?: string
  thinkingMode?: ClaudeThinkingMode
  /** The renderer this turn is produced for, frozen by the caller before the
   *  turn starts. The setting is live, so reading it per record would let a
   *  mid-turn switch stamp one step's records with both renderers -- which the
   *  Client reads as "natively drawn" for the whole step, while the adapter,
   *  which froze its own answer at turn start, streamed nothing natively.
   *  Omitted falls back to the shared config. */
  renderMode?: ClaudeRenderMode
  signal?: AbortSignal
  /** The DSH message this turn answers. Lets the supervisor recognise the
   *  follow-up turns it asked the agent for itself. */
  messageId?: string
  /** Native steps: Claude tool names whose root calls go through the DSH
   *  loop (native-steps.ts). Empty or omitted: every call keeps the rows path. */
  proxiedTools?: ReadonlySet<string>
}

export interface ClaudeSupervisorSnapshot {
  sessionId: string
  claudeSessionId?: string
  state: ClaudeSupervisorState
  cwd: string
  model: string
  thinkingMode?: ClaudeThinkingMode
  lastUsedAt: number
  /** A turn is running and its Claude lives in a live keeper, so a Host
   *  restart leaves it running and the next Host adopts it. */
  keptTurn?: true
}

export class ClaudeTurnBusyError extends Error {
  constructor(sessionId: string) {
    super(`Claude Code session ${sessionId} already has an active or interrupting turn`)
    this.name = 'ClaudeTurnBusyError'
  }
}

export class ClaudeOutcomeUnknownError extends Error {
  constructor(message = 'Claude Code exited after activity; side-effect outcome is unknown and the prompt was not replayed') {
    super(message)
    this.name = 'ClaudeOutcomeUnknownError'
  }
}

export class ClaudeProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ClaudeProtocolError'
  }
}

/** The SDK has this request, but its type file does not list it. The SDK
 *  version is pinned, so it is there. */
interface SideQuestionQuery {
  /** `synthetic`: Claude Code wrote the text itself, such as an API error. */
  askSideQuestion(question: string, options: { signal: AbortSignal }): Promise<{ readonly response: string; readonly synthetic: boolean } | null>
}

/** A metadata request gave way to a user turn before it started. The caller
 *  asks again later; the turn must not wait behind metadata processes. */
export class ClaudeMetadataDeferredError extends Error {
  constructor() {
    super('Claude metadata request deferred for a user turn')
    this.name = 'ClaudeMetadataDeferredError'
  }
}

export class ClaudeProcessLimitError extends Error {
  constructor(maxProcesses: number) {
    super(`Claude Code process limit reached (${maxProcesses}) and no idle session can be evicted`)
    this.name = 'ClaudeProcessLimitError'
  }
}

export type ClaudeQueryFactory = (params: {
  prompt: AsyncIterable<SDKUserMessage>
  options: ClaudeOptions
}) => Query

interface RequestProse {
  readonly segmentLength: number
  readonly lastText?: string
  readonly textLength: number
  readonly transcriptTextLength: number
  readonly sawTextDelta: boolean
  streamed: boolean
  kept: boolean
}

interface ActiveTurn {
  agent: Agent
  /** Whether this turn belongs to a /loop: it ran the `/loop` command, a
   *  scheduled wakeup, or changed the schedule. */
  loopTurn?: boolean
  /** When a `rate_limit_event` rejected this turn, the epoch ms the quota resets. */
  rateLimitResetAt?: number
  /** A result that named no prompt while this turn waited for its own. The
   *  turn ends on it when the prompt finishes without ever being named. Once
   *  Claude goes on instead, it is settled as progress and holds no text. */
  unattributedResult?: { result: Extract<NormalizedSdkMessage, { kind: 'result' }>; settled: boolean } | undefined
  /** Whether this turn sent Claude a prompt of its own. False for a turn that
   *  only draws a scheduler-fired turn: that turn's result is then its answer. */
  promptSent?: boolean
  handoff?: { timing: HandoffTiming; submitted: number }
  cursor: ClaudeActivityCursor
  /** Where each running task's progress line sits, by step and task id. */
  progressOrdinals: Map<string, number>
  /** Rows of this turn placed by a row record (`rowIdentity`), with the
   *  ordinal of the record that placed each. */
  placedRows: Map<string, number>
  /** Last complete text block recorded per subagent call: the CLI re-sends a
   *  message's blocks as each one completes, and one copy is enough. */
  subagentText: Map<string, string>
  /** Whether this turn is produced for DSH's own renderer. Frozen at admission
   *  so every record of the turn carries one answer. */
  native: boolean
  /** Claude's root tool calls as the Host's own tool rows (native renderer,
   *  probe passed). Undefined: the plugin draws the tools. */
  rows?: NativeToolRows
  /** Native steps: proxied calls, their results and the step gate. */
  steps?: NativeSteps
  /** With `steps`: the prose before the proxied calls of the response not
   *  yet sent as a step. */
  stepProse: ProseBlock[]
  /** With `rows`: thinking and prose since the last tool call, in order. */
  segment: ProseBlock[]
  /** Thinking and earlier text held open in the adapter. A row takes the
   *  whole segment. A final message keeps these blocks in place. */
  liveDrawn: Set<ProseBlock>
  /** Text blocks the live block holds now (since it last ended). */
  liveText: Set<ProseBlock>
  /** The main thread's provider request in flight: where its streamed prose
   *  started, and whether Claude Code kept the response. The CLI retracts a
   *  response it cannot use (a tool call written as text) and asks again;
   *  that response's deltas streamed, but no assistant message follows. */
  request: RequestProse | undefined
  /** A tool call or progress segment came since the last text block: the
   *  next text starts a block of its own instead of joining it. */
  segmentBreak?: boolean
  output: AsyncQueue<ClaudeTurnStreamEvent>
  promptUuid: ReturnType<typeof randomUUID>
  /** Every prompt this turn gave Claude: the one that opened it, plus any
   *  steered message delivered into it while it ran. A result naming one of
   *  these is this turn's own; anything else is stale or a protocol violation. */
  ownedPromptUuids: Set<string>
  /** Messages steered into this turn that Claude has not read (`#acknowledge`).
   *  The steering bound counts these, not ownedPromptUuids: a turn reattached
   *  after a restart inherits every prompt the process had open, and on
   *  2026-12-10 that alone shut steering off, so a subagent's notice waited
   *  for a turn that a /goal kept from ending. */
  unreadSteered: Set<string>
  deferredForGateway?: Set<string>
  /** `preparing`: DSH shows the turn, but it gave Claude nothing yet and draws
   *  nothing that Claude does (`claudeWorks`). The prompt goes out seconds
   *  after the admission when the worktree snapshot is large. */
  phase: 'preparing' | 'primary' | 'waiting-tasks' | 'follow-up'
  sawActivity: boolean
  sawTextDelta: boolean
  text: string
  /** Visible prose for the current top-level assistant segment. */
  transcriptText: string
  /** Stable sidecar ordinal reused while the current assistant segment grows. */
  transcriptTextOrdinal: number | undefined
  thinking: string
  /** Newest single-call prompt accounting; what DSH's context meter divides. */
  requestUsage: ClaudeUsage | undefined
  /** The sample that a compaction inside the turn made out of date. It still
   *  stands for the turn's end, but no later step or row repeats it. */
  compactedUsage?: ClaudeUsage
  /** When this turn was admitted, and when it first put a token on screen.
   *  The transcript has no other clock: activities carry no timestamps. */
  startedAt: number
  firstOutputAt: number | undefined
  /** First output of the provider request now streaming, and the output time
   *  and tokens of the requests that have finished (see ClaudeUsage.decodeMs). */
  requestOutputAt: number | undefined
  /** Whether this turn already sent `output-started`. */
  outputStarted: boolean
  decodeMs: number
  decodeTokens: number
  aborted: boolean
  deniedToolUseIds: Set<string>
  /** Root tool calls still waiting for their result, by toolUseId, with the
   *  tool name a result carries none of. Emptied as results arrive, so what
   *  remains when a turn ends is exactly what never got an answer. */
  openCalls: Map<string, string>
  /** The last list written to the Host to-do dock, so an unchanged one is not rewritten. */
  todoSnapshot?: string
  /** Auto-background timers of the root Bash calls still running, by toolUseId. */
  backgroundTimers: Map<string, ReturnType<typeof setTimeout>>
  signal?: AbortSignal
  abortListener?: () => void
}

interface CallHome { readonly turn: number; readonly step: number }
interface CallHomes {
  readonly calls: Map<string, CallHome>
  /** Next late ordinal by `turn:step`. */
  readonly nextOrdinals: Map<string, number>
}
/** Root calls whose step is remembered per session; the oldest goes first. */
const MAX_CALL_HOMES = 2_000

interface SupervisorEntry {
  sessionId: string
  ownerAgent: Agent
  /** Set when the plugin ends the process itself, naming the caller's cause. */
  disposeReason?: string
  /** Set when the region check ended this process. */
  regionStop?: ClaudeRegionBlockedError
  /** This process under the region check. */
  regionWatch?: RegionWatch
  /** The Claude Code that this process runs. */
  executablePath: string
  cwd: string
  model: string
  /** Higher for a process that started later (#processRank). */
  processRank: number
  /** The concrete model the newest system/init named. */
  reportedModel: string | undefined
  /** The model whose context window this process has reported. */
  windowLearnedFor: string | undefined
  /** The window is asked for now. */
  windowAsked: boolean
  /** Another turn ended meanwhile. */
  windowWantedAgain: boolean
  thinkingMode: ClaudeThinkingMode | undefined
  permissionMode: PermissionMode
  state: ClaudeSupervisorState
  lastUsedAt: number
  /** Side questions (`/btw`) that this process answers now. */
  asides: number
  input: AsyncQueue<SDKUserMessage>
  query: Query
  /** Official SDK initialization control request; no stdin nudge is required. */
  sdkInitialization: Promise<void>
  lifetime: AbortController
  process: ClaudeProcess | undefined
  claudeSessionId: string | undefined
  active: ActiveTurn | undefined
  idleTimer: ReturnType<typeof setTimeout> | undefined
  /** Reads the transcripts of running Workflow agents (#readWorkflowAgents). */
  workflowPoll?: ReturnType<typeof setInterval> | undefined
  /** The reads in order; the last one settles when all are done. */
  workflowReading?: Promise<void>
  /** Workflow agents whose rows were started or ended, by agent id. */
  workflowAgents?: Map<string, 'started' | 'ended'>
  /** Keys of the Workflow agent rows written (#writtenWorkflowRows). */
  workflowWritten?: Set<string>
  /** Whether the message stream has emitted system/init for session binding. */
  initialized: boolean
  expectedResume: string | undefined
  /** Newest main-chain entry uuid Claude emitted; the anchor a rewind of the
   *  next turn forks at. Sidechain (subagent) entries are not chain entries. */
  lastChainUuid: string | undefined
  /** Whether this process consumed an armed rewind fork target at spawn. */
  consumedRewind: boolean
  /** SDK message types this process has already reported as unknown, so a type
   *  that arrives in a batch leaves one row of evidence instead of one per
   *  frame. A later process records its own first sighting. */
  reportedUnknownTypes: Set<string>
  /** Live Claude task board (subagents and background tasks), keyed by task id. */
  tasks: Map<string, ClaudeTaskInfo>
  /** Root ScheduleWakeup / CronCreate / CronDelete calls awaiting their result. */
  scheduleCalls: Map<string, { toolName: string; input: unknown }>
  /** Set while a turn the CLI's scheduler started waits for DSH to open a
   *  turn for it. `followupId` is the DSH message the supervisor asked for. */
  adoption?: { followupId: string; label: string; attached: Promise<boolean>; attach: () => void; ownedPromptUuids?: readonly string[] }
  /** Claude runs a turn that no DSH turn draws: attaching timed out, no agent
   *  was reachable, an earlier Host left it, or it started while the DSH turn
   *  was being prepared. The process is busy until its result. */
  orphanScheduledTurn?: boolean
  /** An adopted keeper replays what Claude wrote while no Host was attached.
   *  The pump waits here until a DSH turn can show it. */
  pumpHold?: Promise<void>
  releasePump?: () => void
  /** Scheduler-fired turns that have started and not yet reported a result.
   *  Their results name no user message, which is the only way to tell them
   *  from the answer to a prompt this plugin sent. */
  scheduledTurnsOpen: number
  /** The command of each root Bash call, by toolUseId, so a call that goes to
   *  the background shows its command in the Host job list (`$ <command>`);
   *  the task frame carries only the description. Bounded, oldest out. */
  bashCommands: Map<string, string>
  /** Whether this CLI names the prompt each result answers. When it does, a
   *  result naming none is never the answer to a prompt this plugin sent.
   *  Undefined until its first init: a kept Claude can answer before one. */
  namesPrompts: boolean | undefined
  /** Uuids of prompts sent to this process whose results have not arrived. A
   *  result for one that the running DSH turn does not own is a late answer to
   *  an earlier turn, not a protocol violation. */
  sentPrompts: Set<string>
  /** DSH messages written into this process (a turn's prompt or a steered
   *  message) whose turn the CLI has not started yet, by CLI prompt uuid.
   *  This live process holds them in its input queue, so they count as
   *  received for the turns it runs; they become #received of its Claude
   *  session at the CLI's acknowledgement (#acknowledge). A process that
   *  ends takes them along: a new process must get them again (S8). */
  pendingIds: Map<string, readonly string[]>
  /** The pump waits on the SDK iterator: nothing the CLI sent is queued
   *  unread, so a frame read later came after a prompt written now. */
  pumpReading: boolean
  /** Prompt uuids written while the pump was not reading (busy with a frame,
   *  or held). A system/init already queued in the SDK iterator may predate
   *  them, so such an init does not acknowledge them (L1). Cleared once the
   *  pump has read everything queued (#pumpReads). */
  initUnsure: Set<string>
  /** Claude's task-tool list (TaskCreate / TaskUpdate), mirrored into the Host to-do dock. */
  taskBoard: ClaudeTaskBoard
  /** Last time a task snapshot was persisted (progress throttling). */
  taskSnapshotAt: number
  /** Pending throttled snapshot flush timer. */
  taskSnapshotTimer: ReturnType<typeof setTimeout> | undefined
  /** Newest cost counter this process reported; undefined before its first. */
  costReading: number | undefined
  pump: Promise<void>
}

/** Whether Claude has a turn to do: one that a DSH turn gave it or draws, or
 *  one that waits for a DSH turn to draw it. */
function claudeWorks(entry: SupervisorEntry): boolean {
  return (entry.active !== undefined && entry.active.phase !== 'preparing')
    || entry.adoption !== undefined
    || entry.orphanScheduledTurn === true
}

/** The folder a session's CLI runs in. */
function agentCwd(agent: Agent): string {
  return agent.session.header.cwd ?? process.cwd()
}

function abortFailure(): Error {
  const error = new Error('Claude Code turn aborted')
  error.name = 'AbortError'
  return error
}

function signalAborted(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true
}

// Observe late timer ticks only during one admission attempt. Include an overdue
// final tick even when submission runs before the next timers phase.
function sampleAdmissionLag() {
  const admitted = performance.now()
  const interval = 50
  let last = admitted
  let peak: number | undefined
  let at = 0
  function observe(now: number) {
    const lag = now - last - interval
    last = now
    if (lag >= 0 && (peak === undefined || lag > peak)) {
      peak = lag
      at = now - admitted
    }
  }
  const timer = setInterval(() => observe(performance.now()), interval)
  timer.unref?.()
  return {
    admitted,
    record(timing: HandoffTiming, submitted: number) {
      observe(submitted)
      if (peak === undefined) return
      timing.loopLagMaxMs = peak
      timing.loopLagAtMs = at
    },
    dispose() { clearInterval(timer) },
  }
}

interface TurnAdmission {
  readonly queued: number
  readonly queuedAt: number
  request: ClaudeTurnRequest
  resolve: (output: AsyncIterable<ClaudeTurnStreamEvent>) => void
  reject: (error: unknown) => void
  delivered: boolean
  admitting: boolean
  waitedForCapacity: boolean
  processWait?: ClaudeProcessWait
  cancellation: AbortController
  completion: Promise<void>
  complete: () => void
  abortListener?: () => void
}

interface MetadataAdmission {
  sessionId: string
  cancellation: AbortController
  started: boolean
  /** Cancelled because a user turn arrived, not because the caller stopped. */
  deferred: boolean
  completion: Promise<void>
  complete: () => void
}

async function withTimeout<T>(operation: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs)
        timer.unref?.()
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

async function withAbort<T>(operation: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return operation
  if (signal.aborted) {
    // The operation runs already. Nobody else waits for it, and a rejection
    // that nobody takes ends the Node process.
    operation.catch(() => undefined)
    throw abortFailure()
  }
  let abortListener: (() => void) | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_resolve, reject) => {
        abortListener = () => { reject(abortFailure()) }
        signal.addEventListener('abort', abortListener, { once: true })
      }),
    ])
  } finally {
    if (abortListener !== undefined) signal.removeEventListener('abort', abortListener)
  }
}

/** The uuid of one main-chain transcript entry, or undefined for anything a
 *  rewind must not fork at: stream partials, results, and sidechain traffic. */
function chainEntryUuid(message: SDKMessage): string | undefined {
  if (message.type !== 'assistant' && message.type !== 'user') return undefined
  const envelope = message as { uuid?: unknown; parent_tool_use_id?: unknown }
  if (typeof envelope.parent_tool_use_id === 'string') return undefined
  return typeof envelope.uuid === 'string' && envelope.uuid.length > 0 ? envelope.uuid : undefined
}

/** The reader's own words out of a steered prompt, for the row that shows it. */
function steeredText(prompt: SDKUserMessage['message']['content']): string {
  if (typeof prompt === 'string') return prompt
  return prompt
    .filter((block): block is Extract<typeof block, { type: 'text' }> => block.type === 'text')
    .map(block => block.text)
    .join('\n')
}

function sdkUserMessage(prompt: SDKUserMessage['message']['content'], uuid: ReturnType<typeof randomUUID>): SDKUserMessage {
  return {
    type: 'user',
    message: { role: 'user', content: prompt },
    parent_tool_use_id: null,
    uuid,
  }
}

/** Sent by the Host, not typed by the user. It used to forbid further tools,
 *  which stopped work that had only been waiting on a check: the model
 *  reported, then sat on unshipped changes until the user wrote again. */
const TASK_ACTIVITY_LABEL_CHARS = 400
/** How often a running Workflow's agent transcripts are read. */
const WORKFLOW_POLL_MS = 2_000

/** Names one Workflow agent row, to write it once: a call or a result by its
 *  call id, prose by its text. Undefined for the start and end rows. */
function workflowRowKey(activity: Pick<ClaudeActivityInput, 'kind' | 'phase' | 'parentToolUseId' | 'toolUseId' | 'toolName' | 'text'>): string | undefined {
  if (activity.kind === 'text') return `${activity.parentToolUseId ?? ''}|text|${activity.text ?? ''}`
  if (activity.toolUseId === undefined) return undefined
  return `${activity.parentToolUseId ?? ''}|${activity.toolName === undefined ? 'result' : 'call'}|${activity.toolUseId}`
}

/** The task a Workflow agent was given: the first user message of its
 *  transcript, after the CLI's preface ("... The computed task text
 *  follows:"), whose lines the CLI indents by two spaces. */
function workflowAgentPrompt(lines: readonly unknown[] | undefined): string | undefined {
  for (const line of lines ?? []) {
    if (line === null || typeof line !== 'object') continue
    const record = line as { type?: unknown; message?: { content?: unknown } }
    if (record.type !== 'user' || typeof record.message?.content !== 'string') continue
    const text = record.message.content
    const marker = text.indexOf('follows:\n')
    const task = marker === -1 ? text : text.slice(marker + 'follows:\n'.length).replace(/^ {2}/gmu, '')
    return redactText(task.trim(), TASK_ACTIVITY_DETAIL_CHARS)
  }
  return undefined
}

/** How a Workflow agent ended, from the CLI's state word; undefined while it runs. */
function workflowAgentEnd(state: string): 'completed' | 'failed' | undefined {
  if (state === 'done' || state === 'completed' || state === 'succeeded') return 'completed'
  if (['failed', 'error', 'crashed', 'refused', 'killed', 'stopped', 'cancelled'].includes(state)) return 'failed'
  return undefined
}
const TASK_ACTIVITY_DETAIL_CHARS = 2_000

/** A task record as it is stored: its label kept short, and the raw SDK frame
 *  it came from dropped when it is only progress or is large. A whole shell
 *  script as a title, repeated in the summary and again inside the frame, made
 *  two thirds of a long session's history. */
export function slimTaskActivity(activity: ClaudeActivityInput): ClaudeActivityInput {
  // A tool call a subagent made keeps its arguments: the paths in them are how
  // the checkouts a session wrote to are found. Its result (no tool name, but
  // still under a parent call) keeps its bounded output for the same row.
  if (activity.kind !== 'subagent' || activity.toolName !== undefined || activity.parentToolUseId !== undefined) return activity
  const cap = (value: unknown): unknown => typeof value === 'string' && value.length > TASK_ACTIVITY_LABEL_CHARS
    ? `${value.slice(0, TASK_ACTIVITY_LABEL_CHARS)}…`
    : value
  const { detail, ...rest } = activity
  const size = detail === undefined ? 0 : typeof detail === 'string' ? detail.length : (JSON.stringify(detail) ?? '').length
  const keepDetail = detail !== undefined && activity.phase !== 'updated' && size <= TASK_ACTIVITY_DETAIL_CHARS
  return {
    ...rest,
    ...(typeof rest.title === 'string' ? { title: cap(rest.title) as string } : {}),
    ...(rest.summary === undefined ? {} : { summary: cap(rest.summary) }),
    ...(keepDetail ? { detail } : {}),
  }
}


const BACKGROUND_TASK_REPORT_PROMPT = [
  '[Automatic note from the DSH host, not a message from the user.]',
  'The background tasks launched by your preceding response have now all settled.',
  'If their outcomes are not yet reported, say briefly whether each completed or failed, without repeating the earlier progress update.',
  'Then carry on with any work that was waiting on them; if nothing is left to do, the brief report is enough.',
].join(' ')

function usageSummary(usage: ClaudeUsage): string {
  const input = usage.inputTokens ?? 0
  const output = usage.outputTokens ?? 0
  const cost = usage.cumulativeCostUsd === undefined
    ? ''
    : ` · $${usage.cumulativeCostUsd.toFixed(4)} cumulative`
  return `${input} input / ${output} output tokens${cost}`
}

/** Whether a usage limit ended a failed turn: the `blocking_limit` reason, or a
 *  line that starts with one of the CLI's limit texts, such as `You've hit your
 *  limit` or `You've reached your Fable limit for this week`. */
function usageLimitReached(terminalReason: string | undefined, texts: readonly (string | undefined)[]): boolean {
  if (terminalReason === 'blocking_limit') return true
  return texts.some(text => text?.split('\n').some(line => {
    const head = line.trim().replaceAll('’', "'")
    return USAGE_LIMIT_ERROR_PREFIXES.some(prefix => head.startsWith(prefix))
  }))
}

function errorSummary(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** How the CLI process ended, in words a reader can act on.
 *
 *  Without this the transcript can only say that a turn's outcome is unknown,
 *  which is true and useless: an exit code is the CLI saying it finished, a
 *  signal is something else ending it, and `killedByPlugin` says whether that
 *  something was this plugin's own teardown. The status is captured by
 *  {@link ClaudeProcess} either way — it was simply never read. */
function exitStatus(process: ClaudeProcess | undefined, reason?: string): string {
  if (process === undefined) return 'no process was running'
  const signal = process.signalCode
  const code = process.exitCode
  const parts: string[] = []
  if (signal !== null) parts.push(`killed by ${signal}`)
  if (code !== null) parts.push(`exit code ${code}`)
  const requested = reason === undefined ? 'requested by this plugin' : `requested by this plugin: ${reason}`
  if (parts.length === 0) parts.push(process.killed ? requested.replace('requested', 'terminated') : 'no exit status was reported')
  else if (process.killed) parts.push(requested)
  return parts.join(', ')
}

/** Root-call activity summary; subagent dispatches lead with Claude's own task description. */
const MAX_REMEMBERED_BASH_COMMANDS = 64

/** Keep a root Bash call's command until its task, if any, registers. */
function rememberBashCommand(commands: Map<string, string>, toolUseId: string, toolName: string, input: unknown): void {
  if (toolName !== 'Bash' || input === null || typeof input !== 'object') return
  const command = (input as Record<string, unknown>).command
  if (typeof command !== 'string' || command.trim().length === 0) return
  commands.set(toolUseId, command)
  while (commands.size > MAX_REMEMBERED_BASH_COMMANDS) commands.delete(commands.keys().next().value as string)
}

/** What the Host job list shows for a task. The Host draws a Bash job as
 *  `$ <label>`, so a background command is labelled with its command; other
 *  tasks, and a command never seen, keep the CLI's description. */
function hostJobLabel(task: { taskType?: string; toolUseId?: string; description: string }, commands: ReadonlyMap<string, string>): string {
  if (hostJobKind(task.taskType) !== 'bash' || task.toolUseId === undefined) return task.description
  return commands.get(task.toolUseId) ?? task.description
}

/** The SDK option that hands Claude the bridged DSH tools, when there are any. */
function dshToolServers(bridge: McpSdkServerConfigWithInstance | undefined): { mcpServers?: Record<string, McpSdkServerConfigWithInstance> } {
  return bridge === undefined ? {} : { mcpServers: { [DSH_TOOL_BRIDGE_SERVER]: bridge } }
}

function rootCallSummary(toolName: string, input: unknown): string {
  if (TASK_TOOL_NAMES.has(toolName)) {
    const description = input !== null && typeof input === 'object'
      ? (input as Record<string, unknown>).description
      : undefined
    if (typeof description === 'string' && description.length > 0) return description
    return 'Claude dispatched a subagent'
  }
  return `Claude called ${toolName}`
}

/** Keeper adoption: how often a failed agent resume is tried, and the pause
 *  between tries, while the Host may still be loading its sessions. */
const KEEPER_AGENT_RETRY = { attempts: 4, delayMs: 5_000 }

/** Records the plugin draws even under the native renderer: Claude's root tool
 *  cards, their results and denials, and the subagent calls nested in them,
 *  unless the Host draws that call from its own tool rows. */
function pluginDrawnUnderNative(activity: ClaudeActivityInput, rows: NativeToolRows | undefined, steps?: NativeSteps): boolean {
  // A call of a native step is drawn by the Host from its own step rows.
  const drew = activity.toolUseId !== undefined
    && (rows?.drew(activity.toolUseId) === true || steps?.owns(activity.toolUseId) === true)
  // A permission prompt can be recorded before its call row is written, so
  // it is decided by tool name; the Host's approval dialog showed it already.
  const permissionDrawn = drew || rows?.draws(activity.toolName) === true
  return ((activity.kind === 'tool-call' || activity.kind === 'tool-result') && !drew)
    || (activity.kind === 'permission' && activity.toolUseId !== undefined && !permissionDrawn)
    || (activity.kind === 'subagent' && activity.parentToolUseId !== undefined)
}

/** The row a plugin-drawn activity shows as, for row records: the same rows
 *  the client folds (conversation-sidecar.ts foldKey), so one record per row.
 *  Undefined for records that draw no row of their own: calls and results
 *  (cards), a subagent's calls (inside its card), thinking and status. */
export function rowIdentity(activity: ClaudeActivityInput, step: number, ordinal: number): string | undefined {
  if (activity.kind === 'subagent') {
    if (activity.parentToolUseId !== undefined) return undefined
    if (activity.taskId !== undefined) return `${String(step)}:task:${activity.taskId}`
    if (activity.toolUseId !== undefined) return `${String(step)}:call:${activity.toolUseId}`
    return undefined
  }
  if (activity.kind === 'warning' && activity.title === API_RETRY_TITLE) return `${String(step)}:retry`
  if (activity.kind === 'warning' || activity.kind === 'error' || activity.kind === 'permission') return `${String(step)}:${String(ordinal)}`
  if (activity.kind === 'steering' && typeof activity.summary === 'string' && activity.summary.length > 0) return `${String(step)}:${String(ordinal)}`
  return undefined
}

/** Whether the record at `ordinal` is drawn at a row record. The first record
 *  of a row writes one (`anchor`). A task's progress ping reuses its row's
 *  ordinal and replaces the stored record whole, so every record at the
 *  placed ordinal carries the flag, not only the first. */
export function placeRow(placed: Map<string, number>, identity: string | undefined, ordinal: number, anchor: () => boolean): boolean {
  if (identity === undefined) return false
  if (!placed.has(identity) && anchor()) placed.set(identity, ordinal)
  return placed.get(identity) === ordinal
}

/** Root tool calls that change what Claude Code's own scheduler holds. */
const SCHEDULE_TOOLS = new Set(['ScheduleWakeup', 'CronCreate', 'CronDelete'])

/** How long the message stream waits for DSH to open a turn for a turn the
 *  CLI's scheduler started, before letting its output fall through unseen. */
const SCHEDULED_TURN_ADOPTION_TIMEOUT_MS = 120_000

/** The answer of a follow-up turn whose scheduled run another turn drew. */
export const SCHEDULED_TURN_ALREADY_SHOWN = '_This scheduled run is shown in the previous turn._'

/** A session's scheduler bookkeeping. It outlives any one process: the
 *  fallback must still fire after the process that held the schedule is gone. */
type LoopState = LoopSchedule & {
  fallback?: ReturnType<typeof setTimeout>
  /** The turn a usage limit refused, while the gateway is asked when its
   *  window starts again. A newer turn of the loop clears it: from then on
   *  the loop goes by that turn, and the answer is out of date. */
  refused?: ActiveTurn
}

/** The prompt size of the newest request, unless a compaction came after it. */
function currentPromptUsage(active: ActiveTurn): ClaudeUsage | undefined {
  return active.requestUsage === undefined || active.requestUsage === active.compactedUsage ? undefined : promptUsage(active.requestUsage)
}

export class ClaudeSupervisor {
  readonly #entries = new Map<string, SupervisorEntry>()
  // The SDK can finish before DSH drains the turn's native steps. Its process
  // can then go idle or be evicted while DSH still owns the answers.
  readonly #nativeTurns = new Map<string, Pick<ActiveTurn, 'agent' | 'output' | 'signal'> & { turn: number; steps: NativeSteps }>()
  readonly #interruptions = new Map<string, Promise<void>>()
  readonly #loops = new Map<string, LoopState>()
  /** The `/goal` each session is being held to, as far as the prompts and
   *  results show: Claude Code reports no goal state of its own over the SDK. */
  readonly #goals = new Map<string, ClaudeGoalView>()
  /** Follow-up turns the supervisor asked an agent for, by DSH message id. */
  readonly #issuedFollowups = new Map<string, { sessionId: string; kind: 'scheduled' | 'resume' }>()
  /** Scheduled follow-ups whose turn already ran. Their text is a label, never
   *  Claude input: the Host drops the empty answer of a closed one from the
   *  model view, and the label then read as unread input (2026-12-13). Bounded. */
  readonly #handledFollowups = new Set<string>()
  /** The newest DSH turn whose request reached admission, per session. A newer
   *  running turn has not asked for its Claude turn yet. */
  readonly #admittedTurns = new Map<string, number>()
  /** DSH message ids each Claude conversation holds, by Claude (SDK) session
   *  id: the CLI started or answered the turn that carried them, a keeper
   *  record said so, or a turn chose not to send them to that conversation.
   *  An id counts as received only by the conversation it is listed under.
   *  The same conversation resumed (--resume) has them; a new one does not.
   *  Kept in the sidecar too, for a Host that ends without a keeper record.
   *  Bounded, oldest out. */
  readonly #received = new Map<string, Set<string>>()
  /** DSH sessions whose Claude this Host took over mid-turn from a keeper,
   *  with that Claude session id. The Host's auto-resume of the same turn
   *  finds the work going on: its notice is not sent. Used once. */
  readonly #keptMidTurn = new Map<string, string | undefined>()
  /** DSH sessions adopted mid-turn from a record without ids (a plugin before
   *  2026-12-13), with the record's write time. Once, at the next turn: its
   *  inputs written before the record are taken as received by the kept
   *  Claude (the earlier Host sent them; the kept Claude works on them). */
  readonly #legacyKept = new Map<string, number>()
  readonly #runtime: Pick<SubprocessRuntime, 'spawn' | 'resolveExecutable'>
  readonly #regionGate: Pick<RegionGate, 'ensure' | 'watch'> | undefined
  readonly #approval: Pick<ApprovalService, 'request'>
  readonly #userQuestions: Pick<UserQuestionService, 'ask'>
  /** Lets the plan panel answer a plan's approval with revisions. */
  readonly planFeedback = new PlanFeedbackGate()
  readonly #config: ClaudeSupervisorConfig
  readonly #queryFactory: ClaudeQueryFactory
  readonly #runDetached: <T>(operation: () => T) => T
  readonly #sidecar: ClaudeSidecarRepository
  /** Per session: the step each root call's card was drawn in. */
  readonly #callHomes = new Map<string, CallHomes>()
  /** Per session: the Timeline tree sync in flight. */
  readonly #treeSyncs = new Map<string, Promise<void>>()
  readonly #defaultPermissionMode: () => Promise<ClaudePermissionMode | undefined>
  readonly #permissionSelector: () => Promise<ClaudePermissionSelector>
  /** Where a process death is reported. The transcript keeps the failure; this
   *  is what makes it findable afterwards. */
  readonly #logger: { warn(message: string): void } | undefined
  readonly #hostJobs: ClaudeHostJobs | undefined
  readonly #workflowTranscripts: WorkflowTranscripts
  readonly #resolveAgent: (sessionId: string) => Agent | undefined
  readonly #hostStopping: () => boolean
  readonly #saveLoop: ((sessionId: string, loop: SavedLoop | undefined) => void) | undefined
  readonly #limitResetAt: (() => Promise<number | undefined>) | undefined
  readonly #processEnv: (model: string) => Promise<Record<string, string> | undefined>
  readonly #dshTools: (sessionId: string) => McpSdkServerConfigWithInstance | undefined
  readonly #dshToolCall: (sessionId: string) => DshToolCall | undefined
  readonly #contextWindows = new Map<string, { readonly tokens: number; readonly processRank: number }>()
  #startedProcesses = 0
  /** The last slash-command catalog read in each working folder, and the
   *  request in flight for a folder with no catalog yet. */
  readonly #commandCatalogs = new Map<string, readonly SlashCommand[]>()
  readonly #catalogRequests = new Map<string, Promise<readonly SlashCommand[]>>()
  #disposed = false
  #admissionGate: Promise<void> = Promise.resolve()
  /** FIFO user turns live outside the gate while capacity-blocked, so
   *  best-effort metadata can still enter the serialized path and fail. */
  readonly #turnAdmissions: TurnAdmission[] = []
  readonly #processWaitListeners = new Set<(sessionId: string) => void>()
  readonly #metadataAdmissions = new Set<MetadataAdmission>()
  #admissionDrainScheduled = false
  /** Prevent a capacity change between a failed attempt and parking the head
   *  from becoming a lost wake-up. */
  #admissionRevision = 0
  #blockedAdmissionRevision: number | undefined

  constructor(dependencies: {
    runtime: Pick<SubprocessRuntime, 'spawn' | 'resolveExecutable'>
    /** Asked before a turn sends anything; ends the processes on an
     *  unsupported region (region-gate.ts). */
    regionGate?: Pick<RegionGate, 'ensure' | 'watch'>
    approval: Pick<ApprovalService, 'request'>
    userQuestions: Pick<UserQuestionService, 'ask'>
    config: ClaudeSupervisorConfig
    queryFactory?: ClaudeQueryFactory
    runDetached?: <T>(operation: () => T) => T
    sidecar?: ClaudeSidecarRepository
    /** The mode a session runs under until it chooses one; absent, the DSH
     *  sandbox alone decides (see permission-mode.ts). */
    defaultPermissionMode?: () => Promise<ClaudePermissionMode | undefined>
    /** Which access control the session obeys; `native` ignores both the
     *  session's recorded choice and the default and reads the sandbox alone. */
    permissionSelector?: () => Promise<ClaudePermissionSelector>
    /** Where a process death is reported. The transcript keeps the failure;
     *  this is what makes it findable afterwards. */
    logger?: { warn(message: string): void }
    /** Mirror of detached tasks into the Host's background-job list. */
    hostJobs?: ClaudeHostJobs
    workflowTranscripts?: WorkflowTranscripts
    /** Resolve an agent across sessions, decoupled from single-process lifecycles. */
    resolveAgent?: (sessionId: string) => Agent | undefined
    /** Whether the Host itself is shutting down or unloading this plugin.
     *  The Host aborts running turns before it unloads plugins, so this is
     *  what tells that abort from a user's stop. */
    hostStopping?: () => boolean
    /** Write a session's schedule to disk so a restart can start it again. */
    saveLoop?: (sessionId: string, loop: SavedLoop | undefined) => void
    /** When an exhausted subscription window starts again (epoch ms), from a
     *  gateway that knows it; undefined when none does. */
    limitResetAt?: () => Promise<number | undefined>
    /** The DSH tools a session's Claude may call, as an in-process MCP server
     *  (see dsh-tool-bridge.ts); undefined offers none. Built per process. */
    dshTools?: (sessionId: string) => McpSdkServerConfigWithInstance | undefined
    /** Runs one DSH tool for a session (the Timeline task tree sync). */
    dshToolCall?: (sessionId: string) => DshToolCall | undefined
    /** Environment a Claude Code process for this CLI model id needs on top of
     *  the Host's own: a gateway model gets the gateway's address and key.
     *  Undefined leaves the process on the Host's environment. */
    processEnv?: (model: string) => Promise<Record<string, string> | undefined>
  }) {
    this.#runtime = dependencies.runtime
    this.#regionGate = dependencies.regionGate
    this.#approval = dependencies.approval
    this.#userQuestions = dependencies.userQuestions
    this.#config = dependencies.config
    this.#queryFactory = dependencies.queryFactory ?? (params => claudeQuery(params))
    this.#runDetached = dependencies.runDetached ?? (operation => operation())
    this.#sidecar = dependencies.sidecar ?? new ClaudeSidecarRepository()
    this.#defaultPermissionMode = dependencies.defaultPermissionMode ?? (async () => undefined)
    this.#permissionSelector = dependencies.permissionSelector ?? (async () => 'plugin')
    this.#logger = dependencies.logger
    this.#hostJobs = dependencies.hostJobs
    this.#workflowTranscripts = dependencies.workflowTranscripts ?? new WorkflowTranscripts()
    this.#resolveAgent = dependencies.resolveAgent ?? (() => undefined)
    this.#hostStopping = dependencies.hostStopping ?? (() => false)
    this.#saveLoop = dependencies.saveLoop
    this.#limitResetAt = dependencies.limitResetAt
    this.#dshTools = dependencies.dshTools ?? (() => undefined)
    this.#dshToolCall = dependencies.dshToolCall ?? (() => undefined)
    this.#processEnv = dependencies.processEnv ?? (async () => undefined)
  }

  snapshots(): ClaudeSupervisorSnapshot[] {
    return [...this.#entries.values()].map(entry => ({
      sessionId: entry.sessionId,
      ...(entry.claudeSessionId === undefined ? {} : { claudeSessionId: entry.claudeSessionId }),
      state: entry.state,
      cwd: entry.cwd,
      model: entry.model,
      ...(entry.thinkingMode === undefined ? {} : { thinkingMode: entry.thinkingMode }),
      lastUsedAt: entry.lastUsedAt,
      ...((entry.state === 'running' || entry.state === 'interrupting') && entry.active !== undefined && claudeWorks(entry)
        && entry.process instanceof KeeperClaudeProcess && entry.process.exitCode === null
        ? { keptTurn: true as const }
        : {}),
    }))
  }

  /** The slash commands for a session.
   *
   *  Each request for a session without a process starts and resumes a CLI.
   *  After a plugin reload every loaded Claude session asks at once, so on
   *  2026-11-25 this started 20 processes in 6 minutes. The catalog depends on
   *  the working folder (project commands and skills), not on the session, so
   *  a session without a process takes the catalog of its folder, and only
   *  the first session of a folder starts a process for it. */
  supportedCommands(agent: Agent, model = this.#config.defaultModel): Promise<readonly SlashCommand[]> {
    const cwd = agentCwd(agent)
    const read = () => this.#runMetadata(agent, model, query => query.supportedCommands())
      .then(commands => { this.#commandCatalogs.set(cwd, commands); return commands })
    if (this.#hasLiveEntry(agent)) return read()
    const cached = this.#commandCatalogs.get(cwd)
    if (cached !== undefined) return Promise.resolve(cached)
    const pending = this.#catalogRequests.get(cwd)
    if (pending !== undefined) return pending
    const request = read().finally(() => { this.#catalogRequests.delete(cwd) })
    this.#catalogRequests.set(cwd, request)
    return request
  }

  #hasLiveEntry(agent: Agent): boolean {
    const state = this.#entries.get(agent.id as string)?.state
    return state !== undefined && state !== 'disposed' && state !== 'disconnected' && state !== 'outcome-unknown'
  }

  /** Cache a window under both the selector id the caller asked for and the
   *  concrete model the CLI reports, so either name resolves it later.
   *
   *  A selector is an alias: a CLI update moves it to another model, and a
   *  settings change gives the same model another window. A process reads both
   *  once, when it starts, so the newest process holds the current answer and
   *  an older one that is still running must not put its own back.
   *
   *  Returns false when the answer holds no window. */
  #recordContextWindow(entry: SupervisorEntry, usage: SDKControlGetContextUsageResponse): boolean {
    const tokens = usage.rawMaxTokens > 0 ? usage.rawMaxTokens : usage.maxTokens
    if (!(tokens > 0)) return false
    const { processRank } = entry
    for (const name of [entry.model, usage.model]) {
      const known = this.#contextWindows.get(name)
      if (known === undefined || known.processRank <= processRank) this.#contextWindows.set(name, { tokens, processRank })
    }
    return true
  }

  /** Tells which of two processes started later. One that this Host starts
   *  counts up. A kept one is from an earlier Host, so it ranks below all of
   *  those whatever its clock said; two kept ones compare by their keeper's
   *  start, and one without a readable start is the oldest. */
  #processRank(attachKeeper: string | undefined): number {
    if (attachKeeper === undefined) return ++this.#startedProcesses
    return (readKeeperInfo(attachKeeper)?.startedAt ?? 0) - Number.MAX_SAFE_INTEGER
  }

  /** Learn the context window once for each Claude process and each model that
   *  the process reports, when a turn finishes on it.
   *
   *  DSH hides its context meter entirely unless the route publishes a
   *  capacity, and these numbers move with Claude releases — so none are
   *  hardcoded; the CLI is asked over the session's own live process.
   *
   *  Turn completion is the earliest honest moment to ask. `entry.model` is
   *  already the model that just ran, so no model switch is provoked — which
   *  rules out asking from `resolveModel`, since DSH resolves every model in
   *  the catalog to build its picker and `#metadataEntry` would switch the live
   *  session once per entry. And nothing is lost by waiting: the meter needs a
   *  usage sample too, and no turn has reported one before the first turn ends.
   *
   *  Best-effort — a failure keeps what is known (with nothing known, the meter
   *  stays hidden) and the next completed turn tries again. Not awaited by the
   *  pump: the next turn's messages must not wait for the answer. A turn that
   *  ends during a question has its own after the answer, if it still needs one. */
  async #learnContextWindow(entry: SupervisorEntry): Promise<void> {
    if (entry.windowAsked) {
      entry.windowWantedAgain = true
      return
    }
    const model = entry.reportedModel ?? entry.model
    if (entry.windowLearnedFor === model) return
    entry.windowAsked = true
    entry.windowWantedAgain = false
    try {
      const usage = await withTimeout(
        entry.query.getContextUsage(),
        CLAUDE_METADATA_TIMEOUT_MS,
        'Claude context window probe',
      )
      if (this.#recordContextWindow(entry, usage)) entry.windowLearnedFor = model
    } catch {
      // Intentionally silent: this is opportunistic chrome, never turn-critical.
    }
    entry.windowAsked = false
    if (entry.windowWantedAgain) await this.#learnContextWindow(entry)
  }

  contextWindow(model: string): number | undefined {
    return this.#contextWindows.get(model)?.tokens
  }

  /** Raw `/usage` payload, read over a session's existing process. Only the
   *  idle-time metadata bridge uses this; a user-triggered refresh runs
   *  probePlanUsage instead so it never waits on, or perturbs, a session. */
  planUsage(agent: Agent, model = this.#config.defaultModel): Promise<unknown> {
    // Plan limits belong to the account: read them only over a process that
    // already runs. Starting one for them repeated the reload burst.
    if (!this.#hasLiveEntry(agent)) return Promise.reject(new ClaudeMetadataDeferredError())
    return this.#runMetadata(agent, model, query => readPlanUsageFrom(query))
  }

  /** Whether a steered message can reach this session's turn right now.
   *
   *  Asked before the caller takes the message out of the agent inbox: a
   *  message removed for a turn that cannot take it would have to be put back,
   *  and a restored message has already lost the insertion that would wake an
   *  idle driver. */
  /** DSH closed `turn` of the session. A Claude turn that still writes into
   *  it (DSH ended it on an error while Claude worked on) stops writing rows
   *  there; Claude itself goes on. */
  dshTurnEnded(sessionId: string, turn: number): void {
    if (this.#nativeTurns.get(sessionId)?.turn === turn) this.#nativeTurns.delete(sessionId)
    const active = this.#entries.get(sessionId)?.active
    if (active === undefined || active.cursor.turn !== turn || active.rows === undefined || !active.rows.writing) return
    active.rows.detach()
    this.#logger?.warn(`dsh-claude: DSH ended turn ${turn} of ${sessionId} while Claude Code still runs it; no more rows go into that turn`)
  }

  /** Whether `runTurn` would refuse a new turn now: a Claude turn runs,
   *  steerable or not. A stop on its way is no such case, because `runTurn`
   *  waits for it. */
  isBusy(sessionId: string): boolean {
    return this.#entries.get(sessionId)?.active !== undefined && !this.#interruptions.has(sessionId)
  }

  /** Settles once the turn that is being prepared for this session has given
   *  Claude its prompt, or ended without it. Undefined when there is none. */
  turnPrepared(sessionId: string): Promise<void> | undefined {
    return this.#turnAdmissions.find(admission => (admission.request.agent.id as string) === sessionId)?.completion
  }

  canSteer(sessionId: string): boolean {
    const entry = this.#entries.get(sessionId)
    const active = entry?.active
    if (entry === undefined || active === undefined || entry.state !== 'running' || active.aborted) return false
    // Claude would read the message before the prompt of the turn.
    if (active.phase === 'preparing') return false
    return active.unreadSteered.size < MAX_UNREAD_STEERED_PROMPTS
  }

  #loop(sessionId: string): LoopState {
    let loop = this.#loops.get(sessionId)
    if (loop === undefined) {
      loop = { crons: new Map() }
      this.#loops.set(sessionId, loop)
    }
    return loop
  }

  /** Write the session's schedule as it stands. Not called while the plugin
   *  only shuts down: the file must keep what a restart has to start again. */
  #persistLoop(sessionId: string): void {
    if (this.#saveLoop === undefined || this.#disposed) return
    const loop = this.#loops.get(sessionId)
    if (loop === undefined) {
      this.#saveLoop(sessionId, undefined)
      return
    }
    const crons = new Map([...(loop.pausedCrons ?? []), ...loop.crons])
    this.#saveLoop(sessionId, {
      ...(loop.command === undefined ? {} : { command: loop.command }),
      ...(loop.wakeup === undefined ? {} : { wakeup: loop.wakeup }),
      crons: [...crons],
    })
  }

  /** Start the schedules an earlier run saved.
   *
   *  A session with crons gets its process back (Claude Code restores the
   *  crons of a session it resumes, and the restored crons keep the process
   *  from the idle reaper). A pending wakeup gets its safety net again, which
   *  restarts the loop through its `/loop` command when nothing else fires.
   *  @param ensureAgent - the session's live agent, resumed when dormant. */
  /** Take back the Claude processes the last Host left running in keepers.
   *  A process that was mid-turn gets a DSH turn that shows the rest of its
   *  work; an idle one simply serves the session's next turn. */
  async adoptKeepers(
    ensureAgent: (sessionId: string) => Promise<Agent | undefined>,
    root?: string,
    retry: { readonly attempts: number; readonly delayMs: number } = KEEPER_AGENT_RETRY,
  ): Promise<void> {
    // A keeper that was mid-turn first: its page shows the turn stopped until
    // the reattached turn opens. An idle one only serves the next turn. The
    // sort is stable, so one session's keepers stay newest first.
    this.#restoreEnded(root)
    const found = detachedKeepers(root).sort((left, right) => Number(right.record.midTurn) - Number(left.record.midTurn))
    keeperTrace(`pass start: ${String(found.length)} detached keeper(s)${found.map(({ dir, record }) => ` ${dir}=${record.sessionId}${record.midTurn ? '(mid-turn)' : ''}`).join('')}`, root)
    // Resolve every session's agent at once: a resume takes 20-60 s on a
    // loaded Host (measured 2026-12-06), and one after another the last
    // mid-turn keeper waited for all the others.
    const resolving = new Map<string, Promise<Agent | undefined>>()
    const resolve = async (sessionId: string): Promise<Agent | undefined> => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await ensureAgent(sessionId)
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error)
          keeperTrace(`${sessionId}: agent failed (attempt ${String(attempt)}): ${reason}`, root)
          // The Host can still be loading its sessions: try again a little later.
          if (attempt >= retry.attempts || this.#disposed) throw error
          await new Promise(done => { setTimeout(done, retry.delayMs).unref?.() })
        }
      }
    }
    for (const { record } of found) {
      if (resolving.has(record.sessionId)) continue
      keeperTrace(`${record.sessionId}: resolving agent`, root)
      const pending = resolve(record.sessionId)
      // Only a session of this Host resolves: the keeper is not another DSH's.
      pending.then(agent => {
        if (agent?.id !== record.sessionId) return
        for (const kept of found) if (kept.record.sessionId === record.sessionId) claimKeeper(kept.dir)
      }, () => undefined)
      resolving.set(record.sessionId, pending)
    }
    for (const { dir, record, writtenAt } of found) {
      if (this.#disposed) return
      const sessionId = record.sessionId
      let agent: Agent | undefined
      try {
        agent = await resolving.get(sessionId)
      } catch (error) {
        this.#logger?.warn(`dsh-claude: keeper ${dir} not adopted: ${error instanceof Error ? error.message : String(error)}`)
      }
      keeperTrace(`${sessionId}: agent ${agent === undefined ? 'missing' : 'ready'}; waiting for the admission gate`, root)
      // Not this profile's session, or gone: the keeper ends at its orphan limit.
      if (agent?.id !== sessionId) continue
      // Through the admission gate, as a user turn: the two must not both
      // start a process for one session, and the process limit holds.
      const operation = this.#admissionGate.then(() => this.#adoptKeeper(agent, dir, record, writtenAt))
      this.#admissionGate = operation.then(() => undefined, () => undefined)
      try {
        await operation
      } catch (error) {
        keeperTrace(`${sessionId}: adoption failed: ${error instanceof Error ? error.message : String(error)}`)
        this.#logger?.warn(`dsh-claude: keeper ${dir} for ${sessionId} could not be adopted: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    keeperTrace('pass end')
  }

  /** What the Claude of a keeper that ended while no Host ran had
   *  acknowledged: its Claude session's transcript holds those ids, and a
   *  resume of that session must not get them again. Its pending ids died
   *  with the process (S8). Each record is read once, then removed. */
  #restoreEnded(root?: string, sessionId?: string): void {
    for (const { dir, record } of endedKeeperRecords(root)) {
      if (sessionId !== undefined && record.sessionId !== sessionId) continue
      // A record without ids (a plugin before 2026-12-13) cannot tell whether
      // its Claude started the cut-short turn. Its parts go again: a part sent
      // twice is recoverable, a part never sent is lost (L3, F4).
      if (record.messageIds !== undefined && record.claudeSessionId !== undefined) this.#receive(record.sessionId, record.claudeSessionId, record.messageIds)
      removeAdoptRecord(dir)
    }
  }

  /** This session's keeper that the last Host left, if keepers are on. */
  #keptFor(sessionId: string): { readonly dir: string; readonly record: KeeperAdoptRecord; readonly writtenAt: number } | undefined {
    const launch = this.#config.keeper?.()
    if (launch === undefined) return undefined
    return detachedKeepers(launch.root).find(kept => kept.record.sessionId === sessionId)
  }

  async #adoptKeeper(agent: Agent, dir: string, record: KeeperAdoptRecord, writtenAt: number): Promise<void> {
    const sessionId = record.sessionId
    if (this.#disposed) return
    // A user turn took it over, or started its own process first.
    if (!hasAdoptRecord(dir)) {
      keeperTrace(`${sessionId}: ${dir} has no adopt record any more`)
      return
    }
    if (this.#entries.has(sessionId)) {
      keeperTrace(`${sessionId}: not adopted, a process already runs`)
      this.#logger?.warn(`dsh-claude: keeper ${dir} not adopted: ${sessionId} already runs a Claude Code process`)
      return
    }
    keeperTrace(`${sessionId}: adopting ${dir}`)
    await this.#makeRoom(true)
    const entry = await this.#createEntry(agent, record.model, record.thinkingMode as ClaudeThinkingMode | undefined, undefined, undefined, dir)
    keeperTrace(`${sessionId}: attached; waiting for SDK initialization`)
    record = this.#restoreKept(entry, record, writtenAt)
    this.#entries.set(sessionId, entry)
    try {
      await entry.sdkInitialization
    } catch (error) {
      // No kept Claude goes on with the cut-short turn: its auto-resume is
      // sent. The acknowledged ids stay; the Claude session's transcript has them.
      // #legacyKept stays too: for a record without ids it is the only mark
      // that the kept Claude already has the parts of the cut-short turn.
      this.#keptMidTurn.delete(sessionId)
      if (this.#entries.get(sessionId) === entry) this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, 'keeper adoption failed')
      throw error
    }
    if (this.#disposed) {
      // dispose() took its snapshot before this entry was added: hand the
      // keeper on again, record included.
      this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, PLUGIN_UNLOADED)
      return
    }
    removeAdoptRecord(dir)
    keeperTrace(`${sessionId}: adopted${record.midTurn ? ', mid-turn: asking for a reattached turn' : ''}`)
    this.#logger?.warn(`dsh-claude: adopted Claude Code for ${sessionId} from keeper ${dir}${record.midTurn ? ', mid-turn' : ''}`)
    this.#notifyCapacityChange()
    if (record.midTurn) {
      // Not awaited: the follow-up turn needs this gate. The pump stays held
      // until that turn attaches, so the replay is drawn in it.
      void this.#adoptScheduledTurn(entry, { kind: 'scheduled-turn', commandUuid: '', source: 'reattached', ownedPromptUuids: record.promptUuids })
        .finally(() => { entry.releasePump?.() })
    } else {
      entry.releasePump?.()
      if (entry.state === 'idle') this.#armIdleTimer(entry)
    }
  }

  async restoreLoops(saved: ReadonlyMap<string, SavedLoop>, ensureAgent: (sessionId: string) => Promise<Agent | undefined>): Promise<void> {
    for (const [sessionId, entry] of saved) {
      if (this.#disposed) return
      const loop = this.#loop(sessionId)
      if (entry.command !== undefined) loop.command ??= entry.command
      if (entry.wakeup !== undefined) loop.wakeup ??= entry.wakeup
      for (const [id, cron] of entry.crons) if (!loop.crons.has(id)) loop.crons.set(id, cron)
      let agent: Agent | undefined
      try {
        agent = await ensureAgent(sessionId)
      } catch (error) {
        this.#logger?.warn(`dsh-claude: /loop in ${sessionId} could not be restored: ${error instanceof Error ? error.message : String(error)}`)
      }
      if (agent === undefined) {
        this.#logger?.warn(`dsh-claude: /loop in ${sessionId} was lost: the session could not be opened after the restart`)
        this.#clearLoop(sessionId)
        continue
      }
      // No process holds the wakeup after a restart, so nothing else fires it:
      // the safety net fires at the wakeup time itself, not after a grace.
      if (loop.wakeup !== undefined) this.#armLoopFallback(sessionId, loop.wakeup.scheduledFor)
      if (loop.crons.size > 0 && !this.#entries.has(sessionId)) {
        try {
          await this.#runMetadata(agent, this.#config.defaultModel, query => query.supportedCommands())
          this.#logger?.warn(`dsh-claude: restored the scheduled tasks of ${sessionId} after a restart`)
        } catch (error) {
          this.#logger?.warn(`dsh-claude: scheduled tasks of ${sessionId} wait for the session to run again: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
  }

  /** What this session has scheduled, for the composer's loop indicator. */
  loopView(sessionId: string): ClaudeLoopView | undefined {
    const view = loopView(this.#loops.get(sessionId))
    const goal = this.#goals.get(sessionId)
    if (goal === undefined) return view
    return { ...(view ?? { jobs: [] }), goal: { ...goal } }
  }

  #clearLoop(sessionId: string): void {
    const loop = this.#loops.get(sessionId)
    if (loop?.fallback !== undefined) clearTimeout(loop.fallback)
    this.#loops.delete(sessionId)
    for (const [id, issued] of this.#issuedFollowups) {
      if (issued.sessionId === sessionId) this.#issuedFollowups.delete(id)
    }
  }

  /** Stop the plugin's part in a loop: no fallback, no restart. Claude Code's
   *  own schedule ends with the process, which the callers are ending too. */
  #endLoop(sessionId: string, reason: string): void {
    const loop = this.#loops.get(sessionId)
    if (loop === undefined) return
    if (loop.wakeup !== undefined || loop.crons.size > 0) {
      this.#logger?.warn(`dsh-claude: /loop in ${sessionId} ended: ${reason}`)
    }
    this.#clearLoop(sessionId)
    this.#persistLoop(sessionId)
  }

  /** Whether this process holds a schedule (or a scheduler-fired turn), or
   *  runs a background subagent or command, and so must not be reaped as idle
   *  or evicted first: all of these live in the process, and a killed process
   *  ends them. A subagent the lead left running when its turn ended was
   *  killed by the idle timeout or by another session's eviction. */
  #holdsSchedule(entry: SupervisorEntry): boolean {
    return entry.adoption !== undefined
      || entry.orphanScheduledTurn === true
      || holdsProcess(this.#loops.get(entry.sessionId))
      || [...entry.tasks.values()].some(task => task.status === 'running')
  }

  /** Record what a root ScheduleWakeup / CronCreate / CronDelete call left in
   *  Claude Code's scheduler. Read off the tool result, not the call: the CLI
   *  clamps and aligns the delay, and a rejected call schedules nothing. */
  #recordSchedule(entry: SupervisorEntry, active: ActiveTurn | undefined, call: { toolName: string; input: unknown }, output: unknown): void {
    // A result drained while the session is being torn down must not revive
    // a schedule the teardown just forgot.
    if (this.#disposed || entry.state === 'disposed') return
    this.#applySchedule(entry, active, call, output)
    this.#persistLoop(entry.sessionId)
  }

  #applySchedule(entry: SupervisorEntry, active: ActiveTurn | undefined, call: { toolName: string; input: unknown }, output: unknown): void {
    const loop = this.#loop(entry.sessionId)
    delete loop.refused
    if (active !== undefined) active.loopTurn = true
    if (call.toolName === 'ScheduleWakeup') {
      const wakeup = scheduledWakeup(call.input, output)
      if (wakeup === undefined) return
      if (wakeup === null) {
        delete loop.wakeup
        this.#armLoopFallback(entry.sessionId, undefined)
        return
      }
      loop.wakeup = wakeup
      this.#armLoopFallback(entry.sessionId, wakeup.scheduledFor + LOOP_WAKEUP_GRACE_MS)
      return
    }
    if (call.toolName === 'CronCreate') {
      const cron = createdCron(call.input, output)
      if (cron !== undefined) {
        const { id, ...tracked } = cron
        loop.crons.set(id, tracked)
      }
      return
    }
    const id = deletedCronId(call.input)
    if (id !== undefined) loop.crons.delete(id)
  }

  /** Take Claude Code's own end-of-turn list of scheduled jobs as the truth.
   *  It restores a session's jobs when a process resumes, so after a model
   *  switch, an eviction or a Host restart this is the only way the plugin
   *  learns the process it just started holds a schedule. */
  #syncSchedule(entry: SupervisorEntry, reported: unknown): void {
    if (this.#disposed || entry.state === 'disposed' || !Array.isArray(reported)) return
    if (reported.length === 0 && !this.#loops.has(entry.sessionId)) return
    const loop = this.#loop(entry.sessionId)
    syncCrons(loop, reported)
    // The CLI's own list now says what it restored.
    delete loop.pausedCrons
    this.#persistLoop(entry.sessionId)
  }

  /** Arm the safety net for a wakeup the CLI owes. It does nothing when the
   *  CLI fires on time (the scheduled turn clears the wakeup first); it exists
   *  for a process that died, was evicted, or was replaced in the meantime. */
  #armLoopFallback(sessionId: string, at: number | undefined): void {
    const loop = this.#loops.get(sessionId)
    if (loop === undefined) return
    if (loop.fallback !== undefined) clearTimeout(loop.fallback)
    delete loop.fallback
    if (at === undefined) return
    const timer = setTimeout(() => { this.#fireLoopFallback(sessionId) }, Math.max(at - Date.now(), 1_000))
    timer.unref?.()
    loop.fallback = timer
  }

  #fireLoopFallback(sessionId: string): void {
    const loop = this.#loops.get(sessionId)
    if (loop === undefined) return
    delete loop.fallback
    if (loop.wakeup === undefined) return
    const entry = this.#entries.get(sessionId)
    if (entry !== undefined && (entry.active !== undefined || entry.adoption !== undefined || entry.orphanScheduledTurn === true)) {
      // A busy CLI fires a due wakeup once the running turn ends.
      this.#armLoopFallback(sessionId, Date.now() + LOOP_WAKEUP_GRACE_MS)
      return
    }
    const prompt = resumePrompt(loop)
    delete loop.wakeup
    this.#persistLoop(sessionId)
    if (prompt === undefined) {
      this.#logger?.warn(`dsh-claude: /loop wakeup for ${sessionId} was lost and no /loop command is known to restart it`)
      return
    }
    this.#followup(sessionId, prompt, 'restarting a /loop whose wakeup was lost with its process', 'resume')
  }

  /** A turn Claude Code's scheduler started on its own. With a DSH turn open,
   *  its output simply joins that turn. Otherwise DSH needs a turn to draw it
   *  in: ask the agent for one and hold the message stream until it attaches,
   *  so nothing the CLI emits meanwhile is dropped as turn-less. Control
   *  traffic (permission prompts, setPermissionMode) is not held: the SDK
   *  answers it before messages reach this stream. */
  async #adoptScheduledTurn(entry: SupervisorEntry, message: Extract<NormalizedSdkMessage, { kind: 'scheduled-turn' }>): Promise<void> {
    const loop = this.#loops.get(entry.sessionId)
    let wakeup: PendingWakeup | undefined
    let onlyCronPrompt: string | undefined
    if (message.source === 'loop_wakeup' || message.source === 'schedule_wakeup') delete loop?.refused
    if (loop !== undefined && message.source === 'loop_wakeup') {
      wakeup = loop.wakeup
      if (wakeup !== undefined) {
        delete loop.wakeup
        this.#armLoopFallback(entry.sessionId, undefined)
      }
    } else if (loop !== undefined && message.source === 'schedule_wakeup') {
      const crons = [...loop.crons.entries()]
      if (crons.length === 1) {
        onlyCronPrompt = crons[0]![1].prompt
        crons[0]![1].lastFiredAt = Date.now()
      }
      // The CLI deletes a one-shot cron once it fires. The frame does not say
      // which cron fired, so only an unambiguous one-shot is forgotten here;
      // anything else ages out with the CLI's own seven-day expiry.
      if (crons.length === 1 && !crons[0]![1].recurring) loop.crons.delete(crons[0]![0])
    }
    if (loop !== undefined) this.#persistLoop(entry.sessionId)
    if (entry.active !== undefined) {
      entry.active.loopTurn = true
      if (entry.active.phase === 'preparing') entry.orphanScheduledTurn = true
      return
    }
    if (entry.idleTimer !== undefined) {
      clearTimeout(entry.idleTimer)
      entry.idleTimer = undefined
    }
    const label = message.source === 'foreign' ? FOREIGN_TURN_LABEL : message.source === 'reattached' ? REATTACHED_TURN_LABEL : message.source === 'task-reaction' ? TASK_REACTION_LABEL : scheduledTurnLabel(wakeup, onlyCronPrompt)
    const followupId = randomUUID()
    let settle: (attached: boolean) => void = () => undefined
    const attached = new Promise<boolean>(resolve => { settle = resolve })
    const timer = setTimeout(() => { settle(false) }, this.#config.scheduledTurnAdoptionTimeoutMs ?? SCHEDULED_TURN_ADOPTION_TIMEOUT_MS)
    timer.unref?.()
    const adoption = { followupId, label, attached, attach: () => { clearTimeout(timer); settle(true) }, ...(message.ownedPromptUuids === undefined ? {} : { ownedPromptUuids: message.ownedPromptUuids }) }
    entry.adoption = adoption
    if (message.source !== 'reattached') this.#saveRecovery(entry)
    // A user turn already being admitted for this session draws the scheduled
    // turn itself; asking for a follow-up as well would leave an empty turn
    // queued behind it.
    const userTurnPending = this.#turnAdmissions.some(admission => (
      (admission.request.agent.id as string) === entry.sessionId
      && (admission.request.messageId === undefined || !this.#issuedFollowups.has(admission.request.messageId))
    )) || this.#turnNotAdmittedYet(entry)
    if (!userTurnPending) {
      const requested = this.#followup(entry.sessionId, label, `Claude Code ${message.source}`, 'scheduled', followupId)
      if (requested === undefined) {
        clearTimeout(timer)
        settle(false)
      }
    }
    if (message.source === 'reattached') keeperTrace(`${entry.sessionId}: reattached turn ${userTurnPending ? 'left to a pending user turn' : 'requested'}`)
    const ok = await attached
    if (message.source === 'reattached') keeperTrace(`${entry.sessionId}: reattached turn ${ok ? 'attached' : 'not attached'}`)
    if (entry.adoption === adoption) delete entry.adoption
    if (!ok && entry.state !== 'disposed') {
      // The CLI runs the turn regardless; keep its process from being reaped
      // under it, and re-arm the idle timer once its result arrives.
      entry.orphanScheduledTurn = true
      this.#logger?.warn(`dsh-claude: no DSH turn opened for a scheduled Claude Code turn in ${entry.sessionId}; its output is not shown`)
    }
  }

  /** The session's agent runs a DSH turn whose request has not reached
   *  admission yet: the Host started it, and its runTurn follows and draws
   *  the scheduled turn. A follow-up asked for now became an empty turn
   *  (2026-12-13). A running turn that was admitted already ran its Claude
   *  turn and will not draw a scheduled one. */
  #turnNotAdmittedYet(entry: SupervisorEntry): boolean {
    const agent = entry.ownerAgent
    if (agent.status !== 'running') return false
    const started = latestTurnStarted(agent.session.snapshotEvents())
    if (started === undefined) return false
    const admitted = this.#admittedTurns.get(entry.sessionId)
    return admitted === undefined || started > admitted
  }

  /** A /loop turn ended. If it left nothing scheduled the loop is over —
   *  unless a usage limit cut it short, which the model could not answer by
   *  rescheduling: then restart it once the quota resets, at the reset time
   *  the CLI reported, never a guess. */
  #afterLoopTurn(entry: SupervisorEntry, active: ActiveTurn, result: Extract<NormalizedSdkMessage, { kind: 'result' }>): void {
    if (!active.loopTurn) return
    const loop = this.#loops.get(entry.sessionId)
    if (loop === undefined || loop.wakeup !== undefined) return
    // The refused turn still waits for its reset time. A turn that leaves it
    // there, such as the reaction to a background task, is none of the loop
    // and must not end it.
    if (loop.refused !== undefined) return
    const now = Date.now()
    for (const cron of loop.crons.values()) if (cron.expiresAt > now) return
    const resetAt = active.rateLimitResetAt
    const limited = resetAt !== undefined && resetAt > now && (!result.success || result.terminalReason === 'blocking_limit')
    const prompt = limited ? resumePrompt(loop) : undefined
    if (resetAt === undefined || prompt === undefined) {
      // A finished loop's command must not restart some later loop.
      delete loop.command
      this.#persistLoop(entry.sessionId)
      return
    }
    loop.wakeup = { scheduledFor: resetAt, prompt, reason: 'usage limit reset', synthetic: true }
    this.#persistLoop(entry.sessionId)
    this.#armLoopFallback(entry.sessionId, resetAt + 60_000)
    this.#logger?.warn(`dsh-claude: /loop in ${entry.sessionId} hit a usage limit; restarting it after ${new Date(resetAt).toISOString()}`)
  }

  /** Behind a gateway a used-up subscription arrives as a failed request
   *  (HTTP 429), with no rate-limit event to carry the reset time. Ask the
   *  gateway when the window starts again, so the loop restarts then. The turn
   *  is over by now, and DSH or the owner can open the next one meanwhile. So
   *  the answer counts only while this turn is the last one of its loop. */
  async #afterRefusedLoopTurn(
    entry: SupervisorEntry,
    active: ActiveTurn,
    result: Extract<NormalizedSdkMessage, { kind: 'result' }>,
    limitResetAt: () => Promise<number | undefined>,
  ): Promise<void> {
    const loop = this.#loops.get(entry.sessionId)
    if (loop === undefined) return
    loop.refused = active
    const resetAt = await limitResetAt().catch(() => undefined)
    if (this.#loops.get(entry.sessionId) !== loop || loop.refused !== active) return
    delete loop.refused
    if (resetAt !== undefined) active.rateLimitResetAt = resetAt
    this.#afterLoopTurn(entry, active, result)
  }

  /** Ask the session's agent for a follow-up turn. Returns the DSH message id
   *  it was asked with, which `runTurn` later recognises. */
  #followup(sessionId: string, text: string, reason: string, kind: 'scheduled' | 'resume', id: string = randomUUID()): string | undefined {
    const agent = this.#resolveAgent(sessionId) ?? this.#entries.get(sessionId)?.ownerAgent
    if (agent === undefined) {
      this.#logger?.warn(`dsh-claude: cannot open a turn for ${sessionId} (${reason}): agent unavailable`)
      return undefined
    }
    this.#issuedFollowups.set(id, { sessionId, kind })
    try {
      agent.followup({
        id: id as any,
        role: 'user' as const,
        source: { kind: CLAUDE_TURN_SOURCE } as never,
        content: [{ type: 'text' as const, text }],
      })
      return id
    } catch (error) {
      this.#issuedFollowups.delete(id)
      this.#logger?.warn(`dsh-claude: cannot open a turn for ${sessionId} (${reason}): ${error instanceof Error ? error.message : String(error)}`)
      return undefined
    }
  }

  /** The turn for a follow-up whose scheduled turn is already gone (it timed
   *  out, a user prompt took it over, or its process ended). Nothing is sent:
   *  sending the label would run the loop body a second time. */
  #closedTurn(sessionId: string, text = SCHEDULED_TURN_ALREADY_SHOWN): AsyncIterable<ClaudeTurnStreamEvent> {
    this.#logger?.warn(`dsh-claude: Claude Code turn in ${sessionId} was already handled; its DSH turn closes without Claude`)
    const output = new AsyncQueue<ClaudeTurnStreamEvent>()
    output.push({ type: 'complete', text, visible: true })
    output.close()
    return output
  }

  /** Deliver one more user message into the turn a session is already running.
   *
   *  Claude Code reads a message pushed into its input stream at the next model
   *  step of the running turn, which is what steering means here: the turn is
   *  not restarted and its context is not reloaded. The turn then owns one more
   *  prompt uuid, so the result that answers the message it was already working
   *  on no longer looks like a protocol violation.
   *
   *  `unavailable` means there is no live turn to steer, and the caller must
   *  keep its message for a later turn rather than drop it. */
  deliverSteering(
    sessionId: string,
    prompt: SDKUserMessage['message']['content'],
    /** The DSH messages this prompt carries, so a later step does not send them again. */
    messageIds: readonly string[] = [],
    /** Whether the prompt holds only DSH notices (a subagent finished). */
    notice = false,
  ): ClaudeSteeringOutcome {
    const entry = this.#entries.get(sessionId)
    const active = entry?.active
    if (entry === undefined || active === undefined || !this.canSteer(sessionId)) return 'unavailable'
    // The owner picked a gateway model during this turn: keep the message in
    // DSH for the next turn. A limit is known only when the turn ends, and the
    // old CLI can discard unread input on a limit. After a limit the resume
    // starts the kept message on the gateway model; after a success DSH starts
    // it; after another error it waits in the queue, as DSH keeps any queued
    // input after a failed turn. A notice is not kept: the turn that runs can
    // be waiting for the subagent it names.
    const target = active.agent.model?.current()
    if (!notice && messageIds.length && target && isClaudeProvider(target.provider) && isGatewayModel(target.model)
      && !isGatewayModel(claudeModelValue(entry.model))) {
      const deferred = active.deferredForGateway ??= new Set<string>()
      for (const id of messageIds) deferred.add(id)
      return 'next-turn'
    }
    const uuid = randomUUID()
    if (messageIds.length > 0) entry.pendingIds.set(uuid, [...messageIds])
    const goal = goalCommand(promptText(prompt))
    if (goal?.kind === 'set') this.#goals.set(sessionId, { condition: goal.condition, setAt: Date.now(), rounds: 0 })
    else if (goal?.kind === 'clear') this.#goals.delete(sessionId)
    active.ownedPromptUuids.add(uuid)
    active.unreadSteered.add(uuid)
    active.promptSent = true
    entry.sentPrompts.add(uuid)
    this.#writePrompt(entry, prompt, uuid)
    // Drawn where it arrived. This turn's prose settles as one node when the
    // turn ends, so a message recorded on DSH's surface instead would sit above
    // everything the turn did — reading as the question the whole answer was
    // for. In the transcript it lands between the work before it and the work
    // after it, which is where the reader typed it.
    void this.#appendSafely(active, {
      kind: 'steering',
      phase: 'completed',
      title: 'Steered into the running turn',
      summary: steeredText(prompt),
    })
    return 'delivered'
  }

  /** Whether the Claude this session runs now has the DSH message
   *  `messageId` (steered into a turn, or sent as a turn's prompt), or must
   *  never get it (the label of a scheduled follow-up whose turn ran). */
  wasSteered(sessionId: string, messageId: string): boolean {
    const entry = this.#entries.get(sessionId)
    return this.#handledFollowups.has(messageId) || (entry !== undefined && this.#holds(entry, messageId))
  }

  /** The Claude session a process runs, or will resume once it starts. */
  #conversationOf(entry: SupervisorEntry): string | undefined {
    return entry.claudeSessionId ?? entry.expectedResume
  }

  /** Whether the Claude conversation of `entry` has DSH message `id`: this
   *  live process holds it in its input queue, or its Claude session
   *  acknowledged it. */
  #holds(entry: SupervisorEntry, id: string): boolean {
    for (const ids of entry.pendingIds.values()) if (ids.includes(id)) return true
    const conversation = this.#conversationOf(entry)
    return conversation !== undefined && this.#received.get(conversation)?.has(id) === true
  }

  /** Note that the Claude session `conversation` has these DSH messages. */
  #receive(sessionId: string, conversation: string | undefined, ids: Iterable<string>): void {
    if (conversation === undefined) return
    let added = false
    let received = this.#received.get(conversation)
    if (received === undefined) {
      this.#received.set(conversation, received = new Set())
      if (this.#received.size > MAX_STEERED_MESSAGE_IDS) this.#received.delete(this.#received.keys().next().value!)
    }
    for (const id of ids) {
      if (!received.delete(id)) added = true
      received.add(id)
      if (received.size > MAX_STEERED_MESSAGE_IDS) received.delete(received.values().next().value!)
    }
    if (!added) return
    void this.#sidecar.writeReceived(sessionId, conversation, [...received]).catch((error: unknown) => {
      this.#logger?.warn(`dsh-claude: could not keep which messages Claude has in ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
    })
  }

  /** What the bound Claude session has, as an earlier Host kept it: all that
   *  is left when that Host ended without a keeper record. */
  #restoreReceived(sessionId: string, { binding, received }: ClaudeSidecarProjection): void {
    if (received !== undefined && received.claudeSessionId === binding?.claudeSessionId) this.#receive(sessionId, received.claudeSessionId, received.messageIds)
  }

  /** The CLI took the prompt `uuid` (it started or answered its turn), so
   *  the Claude session holds it durably: the CLI writes a user message to
   *  the session transcript when its turn starts, and a later --resume of
   *  the same session reads it from there. Before that, the prompt lives
   *  only in this process's input queue and dies with it (S8). */
  #acknowledge(entry: SupervisorEntry, uuid: string): void {
    entry.active?.unreadSteered.delete(uuid)
    const ids = entry.pendingIds.get(uuid)
    if (ids === undefined || entry.claudeSessionId === undefined) return
    entry.pendingIds.delete(uuid)
    entry.initUnsure.delete(uuid)
    this.#receive(entry.sessionId, entry.claudeSessionId, ids)
  }

  /** Capture only transitions. An unanswered prompt can survive a Host crash,
   *  but a folded steering prompt can remain in sentPrompts even when idle. */
  #keeperRecord(entry: SupervisorEntry): KeeperAdoptRecord {
    return {
      sessionId: entry.sessionId,
      model: entry.model,
      ...(entry.thinkingMode === undefined ? {} : { thinkingMode: entry.thinkingMode }),
      midTurn: claudeWorks(entry),
      promptUuids: [...new Set([...(entry.active?.ownedPromptUuids ?? []), ...entry.sentPrompts])],
      ...(entry.claudeSessionId === undefined ? {} : { claudeSessionId: entry.claudeSessionId }),
      messageIds: [...(entry.claudeSessionId === undefined ? [] : this.#received.get(entry.claudeSessionId) ?? [])],
      pendingIds: [...entry.pendingIds].map(([uuid, ids]) => ({ uuid, ids })),
    }
  }

  #saveRecovery(entry: SupervisorEntry, submitting = false): void {
    if (!(entry.process instanceof KeeperClaudeProcess) || entry.process.detached || entry.state === 'disposed') return
    try {
      const record = this.#keeperRecord(entry)
      // A crash before the SDK writes a queued prompt leaves no receipt.
      const verifyPrompts = submitting && entry.active ? [...entry.active.ownedPromptUuids] : undefined
      writeAdoptRecord(entry.process.dir, verifyPrompts ? { ...record, verifyPrompts } : record, true)
      if (!record.midTurn) entry.process.forgetReceipts()
    } catch (error) {
      this.#logger?.warn(`dsh-claude: could not save the keeper state for ${entry.sessionId}: ${errorSummary(error)}`)
    }
  }

  /** A keeper's record: what its Claude holds, bound to its Claude session. */
  #restoreKept(entry: SupervisorEntry, record: KeeperAdoptRecord, writtenAt: number): KeeperAdoptRecord {
    if (entry.process instanceof KeeperClaudeProcess) record = entry.process.confirmed(record)
    for (const uuid of record.promptUuids) entry.sentPrompts.add(uuid)
    if (record.messageIds !== undefined) this.#receive(entry.sessionId, record.claudeSessionId ?? this.#conversationOf(entry), record.messageIds)
    else if (record.midTurn) this.#legacyKept.set(entry.sessionId, writtenAt)
    for (const pending of record.pendingIds ?? []) entry.pendingIds.set(pending.uuid, pending.ids)
    if (record.midTurn) {
      this.#keptMidTurn.set(entry.sessionId, record.claudeSessionId ?? this.#conversationOf(entry))
      entry.orphanScheduledTurn = true
    }
    this.#saveRecovery(entry)
    return record
  }

  /** Ids of a turn's parts that the kept Claude got from the earlier Host,
   *  for a record without ids, once: the parts written to the DSH session
   *  before that Host wrote the record. A message typed after the restart
   *  is newer and is sent. */
  #legacyReceived(sessionId: string, parts: readonly ClaudeTurnInput[], events: readonly { type: string; data: unknown; time: number }[]): Set<string> {
    const writtenAt = this.#legacyKept.get(sessionId)
    if (writtenAt === undefined) return new Set()
    this.#legacyKept.delete(sessionId)
    const times = new Map<string, number>()
    for (const event of events) {
      const id = event.type === 'user/message' ? (event.data as { id?: unknown }).id : undefined
      if (typeof id === 'string') times.set(id, event.time)
    }
    return new Set(parts.flatMap(part => {
      const at = part.id === undefined ? undefined : times.get(part.id)
      return at !== undefined && at <= writtenAt && part.autoResume !== true ? [part.id!] : []
    }))
  }

  /** Native steps: the Host started the next step of `agent`'s running
   *  turn. Moves the turn's cursor to that step and lets the pump go on.
   *  Returns false when no native-step turn is running for the agent. */
  continueTurn(agent: Agent, signal?: AbortSignal): boolean {
    const sessionId = agent.id as string
    const entry = this.#entries.get(sessionId)
    const active = entry?.active
    if (entry === undefined || active === undefined || active.agent !== agent || active.steps === undefined) return false
    let turn = this.#nativeTurns.get(sessionId)?.turn ?? active.cursor.turn
    try {
      const next = currentClaudeActivityCursor(agent.session.snapshotEvents())
      turn = next.turn
      if (next.turn === active.cursor.turn && next.step !== active.cursor.step) {
        // Mutated in place: the rows and records read this object.
        active.cursor.step = next.step
        active.cursor.nextOrdinal = 0
      }
    } catch {
      // No open step: keep the cursor; the rows then stay in the last step.
    }
    // The Claude turn goes on in this DSH step, possibly of a later DSH turn
    // after dshTurnEnded dropped the record. Its new proxied calls are
    // answered here, and a Stop of this step refuses them.
    this.#nativeTurns.set(sessionId, {
      agent, turn, output: active.output, steps: active.steps,
      ...(signal === undefined ? {} : { signal }),
    })
    this.#watchStop(entry, active, signal)
    active.steps.release()
    return true
  }

  /** Let a Stop of the DSH turn that draws `active` interrupt the Claude turn.
   *  Each DSH turn has its own signal, so a later turn that goes on with the
   *  same Claude turn moves the listener to its signal. One with no signal
   *  cannot be stopped this way, and the Stop of an older turn is not its own. */
  #watchStop(entry: SupervisorEntry, active: ActiveTurn, signal: AbortSignal | undefined): void {
    if (active.signal !== undefined && active.abortListener !== undefined) {
      if (active.signal === signal) return
      active.signal.removeEventListener('abort', active.abortListener)
      delete active.signal
      delete active.abortListener
    }
    if (signal === undefined) return
    const abortListener = () => {
      if (this.#abortedByHostStop(signal, entry)) {
        void this.#leaveRunningForRestart(entry)
        return
      }
      void this.#startInterrupt(entry)
    }
    active.signal = signal
    active.abortListener = abortListener
    if (signal.aborted) abortListener()
    else signal.addEventListener('abort', abortListener, { once: true })
  }

  /** Only the adapter stream that received the calls can claim their answers. */
  proxyResult(agent: Agent, events: AsyncIterable<ClaudeTurnStreamEvent>, toolUseId: string, signal: AbortSignal): Promise<ProxyResult> {
    const turn = this.#nativeTurns.get(agent.id as string)
    if (turn?.agent !== agent || turn.output !== events || turn.signal?.aborted) {
      return Promise.resolve({ text: 'dsh-claude: no Claude Code turn is running for this call', isError: true })
    }
    return turn.steps.wait(toolUseId, signal)
  }

  consumedStep(agent: Agent, events: AsyncIterable<ClaudeTurnStreamEvent>, callIds: readonly string[]): void {
    const turn = this.#nativeTurns.get(agent.id as string)
    // After dshTurnEnded the record is gone, but the Claude turn still holds the answers.
    const active = this.#entries.get(agent.id as string)?.active
    const steps = turn?.agent === agent && turn.output === events ? turn.steps
      : active?.agent === agent && active.output === events ? active.steps : undefined
    steps?.consumed(callIds)
  }

  runTurn(request: ClaudeTurnRequest): Promise<AsyncIterable<ClaudeTurnStreamEvent>> {
    const interruption = this.#interruptions.get(request.agent.id as string)
    if (interruption !== undefined) return interruption.then(() => this.runTurn(request))
    return new Promise((resolve, reject) => {
      let complete: (() => void) | undefined
      const completion = new Promise<void>(done => { complete = done })
      const admission: TurnAdmission = {
        queued: performance.now(),
        queuedAt: Date.now(),
        request,
        resolve,
        reject,
        delivered: false,
        admitting: false,
        waitedForCapacity: false,
        cancellation: new AbortController(),
        completion,
        complete: () => { complete?.() },
      }
      if (request.signal !== undefined) {
        const abortListener = () => {
          if (!admission.admitting) {
            this.#finishTurnAdmission(admission, { error: abortFailure() })
          } else if (admission.waitedForCapacity && !admission.delivered) {
            this.#setProcessWait(admission, undefined)
            admission.delivered = true
            admission.reject(abortFailure())
          }
          this.#admissionRevision += 1
          this.#blockedAdmissionRevision = undefined
          this.#scheduleTurnAdmissions()
        }
        admission.abortListener = abortListener
        request.signal.addEventListener('abort', abortListener, { once: true })
      }
      // Metadata requests share the admission gate, and each one for a session
      // with no process starts and resumes a CLI. After a plugin reload every
      // loaded Claude session asks at once, so a user turn waited minutes
      // behind them. A request that has not started yet gives way.
      this.#deferMetadataAdmissions()
      this.#turnAdmissions.push(admission)
      if (this.#blockedAdmissionRevision !== undefined) this.#setProcessWait(admission, this.#turnAdmissions[0]?.processWait)
      this.#scheduleTurnAdmissions()
    })
  }

  processWait(sessionId: string): ClaudeProcessWait | undefined {
    return this.#turnAdmissions.find(admission => (admission.request.agent.id as string) === sessionId)?.processWait
  }

  subscribeProcessWait(listener: (sessionId: string) => void): () => void {
    this.#processWaitListeners.add(listener)
    return () => { this.#processWaitListeners.delete(listener) }
  }

  #setProcessWait(admission: TurnAdmission, wait: ClaudeProcessWait | undefined): void {
    if (admission.processWait?.busy === wait?.busy && admission.processWait?.limit === wait?.limit) return
    if (wait === undefined) delete admission.processWait
    else admission.processWait = wait
    for (const listener of this.#processWaitListeners) listener(admission.request.agent.id as string)
  }

  async #drainTurnAdmissions(): Promise<void> {
    while (this.#turnAdmissions.length > 0) {
      const admission = this.#turnAdmissions[0]!
      if (signalAborted(admission.request.signal)) {
        this.#finishTurnAdmission(admission, { error: abortFailure() })
        continue
      }
      const attemptedRevision = this.#admissionRevision
      admission.admitting = true
      const lag = sampleAdmissionLag()
      try {
        const output = await this.#runTurnAdmitted(admission, lag)
        this.#finishTurnAdmission(admission, { output })
      } catch (error) {
        if (
          error instanceof ClaudeProcessLimitError
          && !signalAborted(admission.request.signal)
          && !admission.cancellation.signal.aborted
          && !this.#disposed
        ) {
          admission.admitting = false
          admission.waitedForCapacity = true
          if (attemptedRevision === this.#admissionRevision) {
            this.#blockedAdmissionRevision = attemptedRevision
            // Only the head attempts admission. Everyone behind it waits too.
            const wait = { busy: this.#entries.size, limit: this.#config.maxProcesses }
            for (const queued of this.#turnAdmissions) this.#setProcessWait(queued, wait)
            return
          }
          continue
        }
        this.#finishTurnAdmission(admission, { error })
      } finally {
        lag.dispose()
      }
    }
  }

  #finishTurnAdmission(
    admission: TurnAdmission,
    outcome: { output: AsyncIterable<ClaudeTurnStreamEvent> } | { error: unknown },
  ): void {
    if (this.#turnAdmissions[0] === admission) this.#turnAdmissions.shift()
    else {
      const index = this.#turnAdmissions.indexOf(admission)
      if (index >= 0) this.#turnAdmissions.splice(index, 1)
    }
    this.#setProcessWait(admission, undefined)
    admission.admitting = false
    if (admission.request.signal !== undefined && admission.abortListener !== undefined) {
      admission.request.signal.removeEventListener('abort', admission.abortListener)
    }
    if (!admission.delivered) {
      admission.delivered = true
      if ('error' in outcome) admission.reject(outcome.error)
      else admission.resolve(outcome.output)
    }
    admission.complete()
  }

  #scheduleTurnAdmissions(): void {
    if (
      this.#admissionDrainScheduled
      || this.#turnAdmissions.length === 0
      || this.#blockedAdmissionRevision === this.#admissionRevision
    ) return
    this.#admissionDrainScheduled = true
    const operation = this.#admissionGate.then(() => this.#drainTurnAdmissions())
    this.#admissionGate = operation.then(() => undefined, () => undefined)
    const finished = () => {
      this.#admissionDrainScheduled = false
      this.#scheduleTurnAdmissions()
    }
    void operation.then(finished, finished)
  }

  async #runTurnAdmitted(admission: TurnAdmission, lag: ReturnType<typeof sampleAdmissionLag>): Promise<AsyncIterable<ClaudeTurnStreamEvent>> {
    const { admitted } = lag
    const timing: HandoffTiming = { admissionMs: admitted - admission.queued }
    const { request, waitedForCapacity: abortDuringAdmission } = admission
    const cancellationSignal = admission.cancellation.signal
    if (this.#disposed) throw new Error('dsh-claude: supervisor is disposed')
    if (cancellationSignal.aborted) throw abortFailure()
    if (signalAborted(request.signal)) throw abortFailure()
    const sessionId = request.agent.id as string
    let entry = this.#entries.get(sessionId)
    const issued = request.messageId === undefined ? undefined : this.#issuedFollowups.get(request.messageId)
    if (issued !== undefined) this.#issuedFollowups.delete(request.messageId!)
    if (issued?.kind === 'scheduled') {
      this.#handledFollowups.add(request.messageId!)
      if (this.#handledFollowups.size > MAX_STEERED_MESSAGE_IDS) this.#handledFollowups.delete(this.#handledFollowups.values().next().value!)
    }
    const turnStarted = latestTurnStarted(request.agent.session.snapshotEvents())
    if (turnStarted !== undefined) this.#admittedTurns.set(sessionId, turnStarted)
    let parts: readonly ClaudeTurnInput[] = request.inputs?.parts
      ?? (request.prompt === undefined ? [] : [{ prompt: request.prompt, ...(request.messageId === undefined ? {} : { id: request.messageId }) }])
    if (issued?.kind === 'scheduled' && (entry?.adoption?.followupId !== request.messageId || entry?.state === 'disposed')) {
      return this.#closedTurn(sessionId)
    }
    // A turn sends a new request, also from a process that started long ago.
    // One that only draws what Claude Code already runs sends nothing, and a
    // network that is not up yet must not hide that work.
    const held = (id: string | undefined) => id !== undefined && entry !== undefined && this.#holds(entry, id)
    if (issued?.kind !== 'scheduled' || parts.some(part => part.id !== request.messageId && !held(part.id))) {
      await withAbort(this.#regionGate?.ensure() ?? Promise.resolve(), cancellationSignal)
    }
    // The newest input opened this turn; one before it can be taken back.
    if (parts.length > 1) {
      const ranges = (await this.#sidecar.read(sessionId)).rewind?.ranges ?? []
      const rewound = rewoundMessageIds(ranges, request.agent.session.snapshotEvents())
      parts = parts.filter(part => part.id === undefined || !rewound.has(part.id))
    }
    let createdForRequest: SupervisorEntry | undefined
    const throwIfUnavailable = async (): Promise<void> => {
      const failure = this.#disposed
        ? new Error('dsh-claude: supervisor is disposed')
        : cancellationSignal.aborted || (abortDuringAdmission && signalAborted(request.signal))
          ? abortFailure()
          : entry?.regionStop
      if (failure === undefined) return
      if (createdForRequest !== undefined) {
        if (this.#entries.get(sessionId) === createdForRequest) this.#entries.delete(sessionId)
        // A process started for this turn ends with it, unless it is a kept
        // Claude and the Host is going away: then it waits for the next Host.
        const handOn = this.#disposed
          ? createdForRequest.process instanceof KeeperClaudeProcess
          : this.#abortedByHostStop(request.signal, createdForRequest)
        await this.#disposeEntry(createdForRequest, handOn ? PLUGIN_UNLOADED : 'admission cancelled')
        createdForRequest = undefined
      }
      throw failure
    }
    if (entry?.state === 'disposed' || entry?.state === 'disconnected' || entry?.state === 'outcome-unknown') {
      this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, 'stale process replaced')
      await throwIfUnavailable()
      entry = undefined
    }
    let tookOverMidTurn = false
    let keptPromptUuids: readonly string[] = []
    if (entry === undefined) {
      await this.#makeRoom(true)
      await throwIfUnavailable()
    }
    this.#setProcessWait(admission, undefined)
    if (entry === undefined) {
      // The last Host left this session's Claude running in a keeper and this
      // turn came before the adoption pass: take it over here, so no second
      // CLI resumes the same Claude session. Its old turn's result is then a
      // late answer, shown as progress (sentPrompts).
      const kept = this.#keptFor(sessionId)
      // No process and no kept Claude: the next process resumes the bound
      // Claude session. When that session has every input, start no process
      // only to send nothing.
      if (kept === undefined) {
        const launch = this.#config.keeper?.()
        if (launch !== undefined) this.#restoreEnded(launch.root, sessionId)
        const reading = performance.now()
        const projection = await this.#sidecar.read(sessionId)
        timing.initialReadMs = performance.now() - reading
        const conversation = projection.rewind?.pending === undefined ? projection.binding?.claudeSessionId : undefined
        this.#restoreReceived(sessionId, projection)
        const received = conversation === undefined ? undefined : this.#received.get(conversation)
        if (received !== undefined && parts.every(part => part.id !== undefined && (received.has(part.id) || this.#handledFollowups.has(part.id)))) {
          return this.#closedTurn(sessionId, ALREADY_SENT_TO_CLAUDE)
        }
      }
      if (kept !== undefined) keeperTrace(`${sessionId}: a user turn takes over ${kept.dir}`)
      // A turn the kept Claude is still running must not be ended by a model
      // or effort change; that change waits for the next turn, as it does
      // for a turn the adoption pass reattached.
      try {
        entry = await this.#createEntry(
          request.agent,
          kept?.record.model ?? request.model ?? this.#config.defaultModel,
          kept === undefined ? request.thinkingMode : kept.record.thinkingMode as ClaudeThinkingMode | undefined,
          abortDuringAdmission ? request.signal : undefined,
          cancellationSignal,
          kept?.dir,
          timing,
        )
        if (kept !== undefined) {
          const record = this.#restoreKept(entry, kept.record, kept.writtenAt)
          tookOverMidTurn = record.midTurn
          keptPromptUuids = record.promptUuids
          removeAdoptRecord(kept.dir)
          this.#logger?.warn(`dsh-claude: a turn in ${sessionId} took over Claude Code from keeper ${kept.dir}`)
        }
      } catch (error) {
        await throwIfUnavailable()
        throw error
      }
      createdForRequest = entry
      await throwIfUnavailable()
      this.#entries.set(sessionId, entry)
    }
    if (entry.ownerAgent !== request.agent) {
      throw new Error(`dsh-claude: live agent identity changed for session ${sessionId}`)
    }
    if (entry.active !== undefined || entry.state === 'interrupting') throw new ClaudeTurnBusyError(sessionId)
    this.#nativeTurns.delete(sessionId)
    // What this turn sends, decided here: after admission, and after any
    // keeper takeover or adoption registered the entry and restored what the
    // kept Claude holds. An input counts as received only when the Claude
    // conversation about to run this turn has it (#holds): the same live
    // process, or the same Claude session resumed. A new conversation gets
    // everything again (2026-12-13, S6/S8).
    const conversation = this.#conversationOf(entry)
    const legacy = this.#legacyReceived(sessionId, parts, request.agent.session.snapshotEvents())
    const keptMark = this.#keptMidTurn.get(sessionId)
    // A kept Claude goes on with the turn a restart cut short: the Host's
    // auto-resume notice of that turn is not sent.
    const keptGoesOn = entry.adoption !== undefined || tookOverMidTurn
      || (this.#keptMidTurn.has(sessionId) && (keptMark === undefined || keptMark === conversation))
    const adoptionFollowup = entry.adoption?.followupId
    const fresh: ClaudeTurnInput[] = []
    // Parts only this live process holds, unacknowledged: they die with it.
    const pendingOnly: ClaudeTurnInput[] = []
    let droppedResume = false
    for (const part of parts) {
      const id = part.id
      // A supervisor label is never Claude input.
      if (id !== undefined && (this.#handledFollowups.has(id) || id === adoptionFollowup || legacy.has(id))) continue
      if (id !== undefined && this.#holds(entry, id)) {
        if (conversation === undefined || this.#received.get(conversation)?.has(id) !== true) pendingOnly.push(part)
        continue
      }
      if (part.autoResume === true && keptGoesOn) {
        droppedResume = true
        continue
      }
      fresh.push(part)
    }
    if (droppedResume) this.#keptMidTurn.delete(sessionId)
    this.#receive(sessionId, conversation, legacy)
    // The ids this turn does not send: the conversation has them, or must
    // not get them (a label, the auto-resume of a turn it goes on with). An
    // id this process holds unacknowledged is not one: only the CLI's
    // acknowledgement binds it to the Claude session (#acknowledge, S8).
    const notSent = parts.flatMap(part => (part.id !== undefined && !fresh.includes(part) && !pendingOnly.includes(part) ? [part.id] : []))
    const model = request.model ?? this.#config.defaultModel
    // A model change ends this process, and the parts only it holds with it.
    const endsProcess = entry.adoption === undefined && !tookOverMidTurn && model !== entry.model
    // Nothing to send: draw a turn Claude runs already. A reattached or
    // scheduled turn still waiting for a DSH turn is drawn here; this may be
    // the only DSH turn that can (S5).
    const drawOnly = fresh.length === 0 && (entry.adoption !== undefined || tookOverMidTurn)
    const idle = entry
    const closeAsSent = (): AsyncIterable<ClaudeTurnStreamEvent> => {
      this.#receive(sessionId, conversation, notSent)
      // A taken-over keeper waits for its first turn to read its output:
      // let the pump go on, and let the idle reaper end it later (S11).
      idle.releasePump?.()
      this.#armIdleTimerOnceReady(idle)
      return this.#closedTurn(sessionId, ALREADY_SENT_TO_CLAUDE)
    }
    if (fresh.length === 0 && !drawOnly && !(endsProcess && pendingOnly.length > 0)) return closeAsSent()
    // A model switch can initialize two entries. Sum the waits but retain
    // only the last entry's readiness offset and its own keeper exchange.
    const ready = (started: number) => {
      const end = performance.now()
      timing.initWaitMs = (timing.initWaitMs ?? 0) + (end - started)
      timing.initReadyMs = end - admitted
    }
    try {
      const started = performance.now()
      const initialization = withAbort(entry.sdkInitialization, cancellationSignal)
      await (abortDuringAdmission ? withAbort(initialization, request.signal) : initialization)
      ready(started)
    } catch (error) {
      await throwIfUnavailable()
      throw error
    }
    await throwIfUnavailable()

    if (entry.idleTimer !== undefined) {
      clearTimeout(entry.idleTimer)
      entry.idleTimer = undefined
    }
    const mode = request.thinkingMode
    const effort = liveEffortSettings(mode)
    // Moving between effort levels is one control request, so the process — and
    // the context it holds — survives a change of effort. Everything else is a
    // start-time shape the SDK will not take later, and a live setModel is not
    // enough for the model either: the CLI freezes its system prompt (including
    // the "you are powered by" line) at the first context-usage request, which
    // the context-window probe issues after a process's first turn, so a switched session
    // answers as the old model. Those rebuild the query; the persisted Claude
    // session binding keeps the context.
    // A changed model rebuilds the process regardless, so the control request
    // would be spent on a process that is about to be torn down.
    // A turn Claude Code's scheduler already started runs on this process as
    // it is; a model or effort change requested now waits for the next turn.
    const adopting = entry.adoption !== undefined || tookOverMidTurn
    // The check asked through the proxy of now, so the turn needs a process
    // that uses no other one.
    const rerouted = entry.regionWatch?.rerouted() === true
    const switchedLive = !adopting && !rerouted && mode !== entry.thinkingMode && mode !== undefined && effort !== undefined && model === entry.model
      ? await this.#switchEffort(entry, mode, effort)
      : false
    if (!adopting && (rerouted || model !== entry.model || (mode !== entry.thinkingMode && !switchedLive))) {
      // The CLI can start the turn of a part only this process held while
      // this turn waited (the effort switch, the initialization). Its Claude
      // session then holds that part, and the new process resumes that
      // session: the part is not sent again (L2).
      const switchedFrom = this.#conversationOf(entry)
      const heldBySession = switchedFrom === undefined ? undefined : this.#received.get(switchedFrom)
      const carried = pendingOnly.filter(part => heldBySession?.has(part.id!) !== true)
      if (fresh.length === 0 && carried.length === 0) return closeAsSent()
      this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, rerouted ? 'proxy change' : 'model or effort switch')
      // The new process gets what only the old one held, in turn order.
      if (carried.length > 0) fresh.splice(0, fresh.length, ...parts.filter(part => fresh.includes(part) || carried.includes(part)))
      if (createdForRequest === entry) createdForRequest = undefined
      await throwIfUnavailable()
      try {
        entry = await this.#createEntry(
          request.agent,
          model,
          request.thinkingMode,
          abortDuringAdmission ? request.signal : undefined,
          cancellationSignal,
          undefined,
          timing,
        )
      } catch (error) {
        await throwIfUnavailable()
        throw error
      }
      createdForRequest = entry
      await throwIfUnavailable()
      this.#entries.set(sessionId, entry)
      try {
        const started = performance.now()
        const initialization = withAbort(entry.sdkInitialization, cancellationSignal)
        await (abortDuringAdmission ? withAbort(initialization, request.signal) : initialization)
        ready(started)
      } catch (error) {
        await throwIfUnavailable()
        throw error
      }
    } else {
      await this.#syncPermissionMode(entry, timing)
    }
    await throwIfUnavailable()
    if (entry === createdForRequest && entry.process instanceof KeeperClaudeProcess) {
      const span = entry.process.initializeSpan
      if (span) {
        timing.initSentMs = span.sent - admitted
        timing.initRoundTripMs = span.received - span.sent
      }
    }

    const promptUuid = randomUUID()
    const turnEvents = request.agent.session.snapshotEvents()
    const cursor = currentClaudeActivityCursor(turnEvents)
    // The Host's own turn start, so the working line agrees with the Host's
    // clock and the closing line; the CLI may take seconds to start first.
    const hostTurnStart = turnStartTime(turnEvents, cursor.turn)
    const reading = performance.now()
    const projection = await this.#sidecar.read(sessionId)
    if (hostTurnStart !== undefined) timing.hostLeadMs = admission.queuedAt - hostTurnStart
    timing.prepareMs = reading - admitted
    timing.readMs = performance.now() - reading
    await throwIfUnavailable()
    cursor.nextOrdinal = projection.activities.reduce((next, activity) => (
      activity.turn === cursor.turn && activity.step === cursor.step
        ? Math.max(next, activity.ordinal + 1)
        : next
    ), 0)
    const active: ActiveTurn = {
      agent: request.agent,
      cursor,
      progressOrdinals: new Map(),
      placedRows: new Map(),
      native: (request.renderMode ?? this.#config.renderMode ?? DEFAULT_CLAUDE_RENDER_MODE) === 'native',
      segment: [],
      stepProse: [],
      liveDrawn: new Set(),
      liveText: new Set(),
      request: undefined,
      output: new AsyncQueue<ClaudeTurnStreamEvent>(),
      promptUuid,
      ownedPromptUuids: new Set(),
      unreadSteered: new Set(),
      phase: 'preparing',
      sawActivity: false,
      sawTextDelta: false,
      subagentText: new Map(),
      text: '',
      transcriptText: '',
      transcriptTextOrdinal: undefined,
      thinking: '',
      requestUsage: undefined,
      startedAt: Date.now(),
      firstOutputAt: undefined,
      requestOutputAt: undefined,
      outputStarted: false,
      decodeMs: 0,
      decodeTokens: 0,
      aborted: false,
      deniedToolUseIds: new Set(),
      openCalls: new Map(),
      backgroundTimers: new Map(),
      ...(request.signal === undefined ? {} : { signal: request.signal }),
    }
    if (active.native && this.#config.nativeToolRows?.()?.ok === true) {
      active.rows = new NativeToolRows(
        request.agent.session as never,
        () => active.cursor,
        { provider: CLAUDE_CODE_PROVIDER, model },
        pluginRecordWriter(request.agent.session),
        {
          waits: () => active.steps?.between !== true,
          open: () => active.steps?.between !== true || stepIsOpen(request.agent.session.snapshotEvents(), active.cursor),
        },
        () => {
          const usage = currentPromptUsage(active)
          return usage === undefined ? undefined : tokenUsage(usage)
        },
      )
    }
    if (active.native && request.proxiedTools !== undefined && request.proxiedTools.size > 0) {
      active.steps = new NativeSteps(request.proxiedTools, calls => {
        // The prose before the calls is the step's own message.
        const prose = [...active.stepProse.splice(0), ...active.segment.splice(0)].filter(block => !active.liveDrawn.has(block))
        active.liveText.clear()
        if (prose.length > 0) active.output.push({ type: 'blocks', blocks: prose })
        // The step carries the size of the request that made it, so the DSH
        // meter follows a long turn, also after a compaction inside it. The
        // output of the turn goes out once, with its last step.
        const usage = currentPromptUsage(active)
        if (usage !== undefined) active.output.push({ type: 'usage', usage })
        active.output.push({ type: 'tool-calls', calls })
      })
      this.#nativeTurns.set(sessionId, {
        agent: active.agent, turn: cursor.turn, output: active.output, steps: active.steps,
        ...(request.signal === undefined ? {} : { signal: request.signal }),
      })
    }
    entry.active = active
    entry.state = 'running'
    entry.lastUsedAt = Date.now()
    // The guess was at this prompt; it has been answered.
    const clearing = performance.now()
    await this.#sidecar.writePromptSuggestion(sessionId, undefined, timing).catch(() => undefined)
    const snapshot = performance.now()
    timing.suggestionMs = snapshot - clearing
    if (timing.historyVerifyMs !== undefined) timing.suggestionVerifyMs = timing.historyVerifyMs
    if (timing.headPublishMs !== undefined) timing.suggestionPublishMs = timing.headPublishMs
    await this.#captureWorktree(entry, cursor.turn)
    const status = performance.now()
    timing.snapshotMs = status - snapshot
    try {
      await this.#appendActivity(active, {
        kind: 'status',
        phase: 'started',
        title: 'Claude Code turn started',
        at: hostTurnStart ?? active.startedAt,
      }, timing)
    } catch (error) {
      active.output.fail(error)
      entry.active = undefined
      if (this.#entries.get(sessionId) === entry) this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, 'turn start failed')
      throw error
    }
    const composing = performance.now()
    timing.statusMs = composing - status
    // The Host's to-do projection empties at every turn/start; a list Claude is
    // still working through carries over rather than vanishing until its next
    // update.
    const carried = carriedTodos(request.agent.session.snapshotEvents())
    if (carried !== undefined) await this.#writeTodos(active, carried)
    // Claude has nothing to stop, so its process stays.
    if (signalAborted(request.signal) && !claudeWorks(entry)) {
      active.aborted = true
      active.output.fail(abortFailure())
      await this.#appendActivity(active, {
        kind: 'status',
        phase: 'failed',
        title: 'Claude Code turn cancelled before submission',
      })
      entry.active = undefined
      if (this.#entries.get(sessionId) === entry && (!abortDuringAdmission || createdForRequest === undefined)) {
        entry.state = 'idle'
        entry.lastUsedAt = Date.now()
        this.#armIdleTimer(entry)
      }
      await throwIfUnavailable()
      return active.output
    }
    await throwIfUnavailable()
    // Nothing waits from here until the prompt is written: the turn draws what
    // Claude does now, and a Stop interrupts it.
    active.phase = 'primary'
    entry.orphanScheduledTurn = false
    this.#watchStop(entry, active, request.signal)
    const adoption = entry.adoption
    if (adoption !== undefined) {
      delete entry.adoption
      active.loopTurn = true
      // A turn reattached after a restart closes on the result of the prompt
      // the earlier Host sent. A user prompt that draws it instead must not:
      // that result is then a late answer, and the prompt's own closes the turn.
      if (drawOnly) for (const uuid of adoption.ownedPromptUuids ?? []) active.ownedPromptUuids.add(uuid)
      adoption.attach()
      // The turn now owns what the replay answers; let the pump read it.
      entry.releasePump?.()
      // Another turn draws it: the follow-up asked for meanwhile has nothing
      // left to draw. Take it back, or it opens an empty turn later (S1). Its
      // #issuedFollowups entry stays, so a follow-up the Host drew anyway
      // still closes as handled.
      if (request.messageId !== adoption.followupId) request.agent.inbox?.remove(adoption.followupId as never)
      // A user prompt that reached DSH first draws the scheduled turn too. The
      // CLI queues the prompt behind it, so the scheduled turn's result lands
      // as a progress segment and the prompt's own result ends this turn.
    }
    entry.releasePump?.()
    // Claude already runs what this turn draws, so there is nothing to send. A
    // turn that took the kept Claude over closes on the result of the prompt
    // the earlier Host sent.
    if (drawOnly) for (const uuid of keptPromptUuids) active.ownedPromptUuids.add(uuid)
    if (drawOnly || active.aborted) {
      this.#receive(sessionId, conversation, notSent)
      return active.output
    }
    // Composed only now: review comments and runtime context go with a
    // prompt that is really sent (S9).
    const prompt = request.inputs === undefined ? fresh[0]!.prompt : request.inputs.compose(fresh)
    const text = promptText(prompt).trim()
    if (isLoopCommand(text)) {
      const loop = this.#loop(sessionId)
      loop.command = text
      // This turn takes the place of one that a usage limit refused, and of
      // the restart planned for it. Left there, the restart ran this command
      // again after its loop had ended.
      delete loop.refused
      if (loop.wakeup?.synthetic === true) {
        delete loop.wakeup
        this.#armLoopFallback(sessionId, undefined)
      }
      active.loopTurn = true
      this.#persistLoop(sessionId)
    }
    const goal = goalCommand(text)
    if (goal?.kind === 'set') this.#goals.set(sessionId, { condition: goal.condition, setAt: Date.now(), rounds: 0 })
    else if (goal?.kind === 'clear') this.#goals.delete(sessionId)
    active.promptSent = true
    active.ownedPromptUuids.add(promptUuid)
    entry.sentPrompts.add(promptUuid)
    this.#receive(sessionId, conversation, notSent)
    const sentIds = fresh.flatMap(part => (part.id === undefined ? [] : [part.id]))
    if (sentIds.length > 0) entry.pendingIds.set(promptUuid, sentIds)
    // A draw-only turn has no prompt. Do not attribute replayed output to new input.
    if (!tookOverMidTurn && adoption === undefined) {
      const submitted = performance.now()
      timing.composeMs = submitted - composing
      timing.submitMs = submitted - admission.queued
      lag.record(timing, submitted)
      active.handoff = { timing, submitted }
      if (entry.process instanceof KeeperClaudeProcess) entry.process.measurePrompt(promptUuid, timing, submitted)
    }
    this.#writePrompt(entry, prompt, promptUuid)
    return active.output
  }

  #runMetadata<T>(
    agent: Agent,
    model: string,
    operation: (query: Query, entry: SupervisorEntry) => Promise<T>,
  ): Promise<T> {
    return this.#admitMetadata(agent, async signal => {
      const entry = await this.#metadataEntry(agent, model, signal)
      try {
        // Use the SDK's initialize control request. system/init is emitted only
        // after the first real stdin message and is reserved for session binding.
        await withAbort(entry.sdkInitialization, signal)
        return await withAbort(this.#control(entry, operation(entry.query, entry), 'Claude metadata request'), signal)
      } finally {
        entry.lastUsedAt = Date.now()
        if (entry.active === undefined && entry.state === 'idle') this.#armIdleTimer(entry)
      }
    })
  }

  /** Start Claude for a session whose next message is being written, so that
   *  the start runs while the person types. It takes a free slot only, leaves
   *  a kept Claude to the adoption pass, and gives way to a waiting turn. The
   *  gate is held until the process exists, not until it is ready.
   *  @returns whether a process was started. */
  warm(agent: Agent, model: string, thinkingMode?: ClaudeThinkingMode): Promise<boolean> {
    return this.#admitMetadata(agent, async signal => {
      if (
        this.#hasLiveEntry(agent)
        || this.#entries.size >= this.#config.maxProcesses
        || this.#keptFor(agent.id as string) !== undefined
      ) return false
      this.#armIdleTimerOnceReady(await this.#metadataEntry(agent, model, signal, thinkingMode))
      return true
    })
  }

  /** Ask Claude Code a question beside the conversation (`/btw`). It answers
   *  from the context of the session, without tools, also while a turn runs.
   *  Neither the question nor the answer enters the session.
   *  @returns undefined when Claude Code gave no answer. */
  async sideQuestion(
    agent: Agent,
    model: string,
    thinkingMode: ClaudeThinkingMode | undefined,
    question: string,
    signal: AbortSignal,
  ): Promise<string | undefined> {
    const settled = new AbortController()
    try {
      return await withTimeout(
        this.#askAside(agent, model, thinkingMode, question, AbortSignal.any([signal, settled.signal])),
        CLAUDE_SIDE_QUESTION_TIMEOUT_MS,
        'Claude Code side question',
      )
    } finally {
      settled.abort()
    }
  }

  async #askAside(agent: Agent, model: string, thinkingMode: ClaudeThinkingMode | undefined, question: string, signal: AbortSignal): Promise<string | undefined> {
    while (true) {
      await withAbort(this.#regionGate?.ensure() ?? Promise.resolve(), signal)
      const entry = await withAbort(this.#asideEntry(agent, model, thinkingMode, signal), signal)
      const query = entry.query as Query & SideQuestionQuery
      try {
        entry.asides += 1
        await withAbort(entry.sdkInitialization, signal)
        const answer = await query.askSideQuestion(question, { signal })
        if (answer === null) return undefined
        return (answer.synthetic ? signInHelp(answer.response, terminalCommand(entry.executablePath)) : undefined) ?? answer.response
      } catch (error) {
        if (entry.regionStop !== undefined) throw entry.regionStop
        // The process ended for a reason that has nothing to do with the
        // question. A question changes nothing, so the next process gets it.
        if (signal.aborted || this.#disposed || !ENDS_THAT_SPARE_A_QUESTION.has(entry.disposeReason)) throw error
      } finally {
        entry.asides -= 1
        entry.lastUsedAt = Date.now()
        if (entry.active === undefined && entry.state === 'idle') this.#armIdleTimer(entry)
      }
    }
  }

  /** The process for a side question: the one that lives, or a new one. Only a
   *  start waits for the admission gate, and for a slot when all are in use.
   *  An idle process that uses an earlier proxy is replaced; a turn keeps its
   *  own. */
  async #asideEntry(agent: Agent, model: string, thinkingMode: ClaudeThinkingMode | undefined, signal: AbortSignal): Promise<SupervisorEntry> {
    const sessionId = agent.id as string
    const rerouted = (entry: SupervisorEntry): boolean => entry.active === undefined && entry.regionWatch?.rerouted() === true
    while (true) {
      const live = this.#hasLiveEntry(agent) ? this.#entries.get(sessionId) : undefined
      if (live !== undefined && !rerouted(live)) return live
      try {
        return await this.#admitMetadata(agent, async cancellation => {
          // Closed while it waited for the gate: start nothing for it.
          if (signal.aborted) throw abortFailure()
          const idle = this.#entries.get(sessionId)
          if (idle !== undefined && rerouted(idle)) {
            this.#entries.delete(sessionId)
            await this.#disposeEntry(idle, 'proxy change')
          }
          const entry = await this.#metadataEntry(agent, model, cancellation, thinkingMode)
          this.#armIdleTimerOnceReady(entry)
          return entry
        })
      } catch (error) {
        // A turn went first, or a kept Claude still works on one. The question
        // then goes to the process of that turn.
        if (error instanceof ClaudeMetadataDeferredError || error instanceof ClaudeTurnBusyError) continue
        if (!(error instanceof ClaudeProcessLimitError)) throw error
        // Every slot is in use, or a turn waits for one. A look costs little,
        // and no event tells of each way in which that can change.
        await delay(SIDE_QUESTION_LOOK_AGAIN_MS, undefined, { signal, ref: false })
      }
    }
  }

  /** Run `work` on the admission gate as something a turn goes before. */
  #admitMetadata<T>(agent: Agent, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
    if (this.#turnAdmissions.some(admission => admission.waitedForCapacity)) {
      return Promise.reject(new ClaudeProcessLimitError(this.#config.maxProcesses))
    }
    let complete: (() => void) | undefined
    const admission: MetadataAdmission = {
      sessionId: agent.id as string,
      cancellation: new AbortController(),
      started: false,
      deferred: false,
      completion: new Promise<void>(done => { complete = done }),
      complete: () => { complete?.() },
    }
    this.#metadataAdmissions.add(admission)
    const admitted = this.#admissionGate.then(async () => {
      admission.started = true
      if (this.#disposed) throw new Error('dsh-claude: supervisor is disposed')
      if (admission.cancellation.signal.aborted) throw abortFailure()
      if (this.#turnAdmissions.some(admission => admission.waitedForCapacity)) {
        throw new ClaudeProcessLimitError(this.#config.maxProcesses)
      }
      return work(admission.cancellation.signal)
    }).finally(() => { this.#finishMetadataAdmission(admission) })
    this.#admissionGate = admitted.then(() => undefined, () => undefined)
    return withAbort(admitted, admission.cancellation.signal).catch((error: unknown) => {
      throw admission.deferred ? new ClaudeMetadataDeferredError() : error
    })
  }

  async #metadataEntry(
    agent: Agent,
    model: string,
    cancellationSignal: AbortSignal,
    thinkingMode?: ClaudeThinkingMode,
  ): Promise<SupervisorEntry> {
    if (cancellationSignal.aborted) throw abortFailure()
    const sessionId = agent.id as string
    let entry = this.#entries.get(sessionId)
    if (entry?.state === 'disposed' || entry?.state === 'disconnected' || entry?.state === 'outcome-unknown') {
      this.#entries.delete(sessionId)
      await this.#disposeEntry(entry, 'stale process replaced')
      if (cancellationSignal.aborted) throw abortFailure()
      entry = undefined
    }
    // The last Host left this session's Claude in a keeper: a metadata
    // request (the page asks for commands as it loads, before the adoption
    // pass) adopts it rather than start a second CLI on the same session.
    // Seen live 2026-12-05: the second CLI made the adoption pass skip it.
    const kept = entry === undefined ? this.#keptFor(sessionId) : undefined
    if (kept !== undefined) {
      await this.#adoptKeeper(agent, kept.dir, kept.record, kept.writtenAt)
      entry = this.#entries.get(sessionId)
      if (entry === undefined) throw new Error(`dsh-claude: keeper ${kept.dir} for ${sessionId} could not be adopted`)
    }
    if (entry === undefined) {
      await this.#makeRoom(false)
      if (cancellationSignal.aborted) throw abortFailure()
      entry = await this.#createEntry(agent, model, thinkingMode, undefined, cancellationSignal)
      if (cancellationSignal.aborted) {
        await this.#disposeEntry(entry, 'metadata request cancelled')
        throw abortFailure()
      }
      this.#entries.set(sessionId, entry)
    }
    if (entry.ownerAgent !== agent) {
      throw new Error(`dsh-claude: live agent identity changed for session ${sessionId}`)
    }
    if (entry.active !== undefined || entry.state === 'interrupting') throw new ClaudeTurnBusyError(sessionId)
    if (entry.idleTimer !== undefined) {
      clearTimeout(entry.idleTimer)
      entry.idleTimer = undefined
    }
    await withAbort(this.#syncPermissionMode(entry), cancellationSignal)
    if (cancellationSignal.aborted) throw abortFailure()
    // Never switch a live entry here: `model` is only the seed for a fresh
    // process. The idle metadata refresh runs with the plugin default, and
    // letting it call setModel raced runTurn's own switch -- a session the user
    // set to Fable answered on Opus whenever the refresh landed last.
    return entry
  }

  /** Run one SDK control request against a live entry, and discard the entry if
   *  it does not answer.
   *
   *  Turn admission attempts and metadata reads share one process-wide gate,
   *  so an unbounded control request stalls every session until the Host restarts.
   *  Bounding it is only half the cure: a timeout also proves this query has
   *  stopped answering, and keeping the entry means the next caller reuses the
   *  same dead process — timing out again, forever. Discarding it lets the next
   *  attempt spawn a fresh one. Every control request goes through here so a
   *  new call site cannot quietly reintroduce either half. */
  async #control<T>(
    entry: SupervisorEntry,
    operation: Promise<T>,
    label: string,
    timeoutMs = CLAUDE_METADATA_TIMEOUT_MS,
  ): Promise<T> {
    try {
      return await withTimeout(operation, timeoutMs, label)
    } catch (error) {
      // A turn in flight is the one thing the discard must not take with it:
      // a metadata refresh that lands while the CLI is busy (hooks, MCP
      // start-up) times out without meaning the process is dead. Only an
      // idle process that stopped answering is thrown away; a live turn's
      // wedge still ends through the composer's own Stop.
      if (entry.active === undefined && this.#holdsSchedule(entry)) {
        // A slow answer is not a dead process (the usage read alone has
        // measured 15 s on a busy host), and this one holds a /loop schedule
        // that would die with it. Its own idle timeout still applies once
        // nothing is scheduled.
        this.#logger?.warn(`dsh-claude: ${label} timed out on session ${entry.sessionId}; keeping the process because it holds a schedule`)
      } else if (entry.active === undefined) {
        if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId)
        await this.#disposeEntry(entry, 'control request timed out')
      } else {
        this.#logger?.warn(`dsh-claude: ${label} timed out during a live turn on session ${entry.sessionId}; keeping the process`)
      }
      throw error
    }
  }

  /** The mode a turn runs under: the session's choice, else the configured
   *  default, folded against the DSH sandbox; and `auto` only on a model the
   *  catalog does not rule out, since the CLI refuses it elsewhere. */
  async #permissionModeFor(
    events: readonly { type: string; data: unknown }[],
    chosen: ClaudePermissionMode | undefined,
    model: string,
  ): Promise<ClaudePermissionMode> {
    const native = (await this.#permissionSelector()) === 'native'
    const mode = claudePermissionMode(events, native ? undefined : chosen ?? await this.#defaultPermissionMode())
    return mode === 'auto' && claudeModelRow(model)?.supportsAutoMode === false ? 'default' : mode
  }

  async #syncPermissionMode(entry: SupervisorEntry, timing?: HandoffTiming): Promise<void> {
    const reading = timing ? performance.now() : 0
    const projection = await this.#sidecar.read(entry.sessionId)
    const resolving = timing ? performance.now() : 0
    const mode = await this.#permissionModeFor(entry.ownerAgent.session.snapshotEvents(), projection.permissionMode, entry.model)
    const resolved = timing ? performance.now() : 0
    if (timing) {
      timing.permissionReadMs = resolving - reading
      timing.permissionResolveMs = resolved - resolving
    }
    if (mode === entry.permissionMode) return
    await this.#control(entry, entry.query.setPermissionMode(mode), 'Claude Code permission mode switch')
    if (timing) timing.permissionSwitchMs = performance.now() - resolved
    entry.permissionMode = mode
  }

  /** Move a running process to another effort level.
   *
   *  Returns false when the CLI would not take the change — the caller then
   *  rebuilds the process, which is what every mode change did before this.
   *  A failed control request has already discarded the entry. */
  async #switchEffort(entry: SupervisorEntry, mode: ClaudeThinkingMode, settings: ClaudeFlagSettings): Promise<boolean> {
    try {
      await this.#control(entry, entry.query.applyFlagSettings(settings), 'Claude effort switch')
      entry.thinkingMode = mode
      return true
    } catch {
      return false
    }
  }

  #finishMetadataAdmission(admission: MetadataAdmission): void {
    this.#metadataAdmissions.delete(admission)
    admission.complete()
  }

  #cancelMetadataAdmissions(
    predicate: (admission: MetadataAdmission) => boolean,
  ): Promise<void>[] {
    const cancelled = [...this.#metadataAdmissions].filter(predicate)
    for (const admission of cancelled) {
      admission.cancellation.abort()
      if (!admission.started) this.#finishMetadataAdmission(admission)
    }
    return cancelled.map(admission => admission.completion)
  }

  #deferMetadataAdmissions(): void {
    for (const admission of this.#metadataAdmissions) {
      if (!admission.started) admission.deferred = true
    }
    void this.#cancelMetadataAdmissions(admission => admission.deferred)
  }

  #cancelTurnAdmissions(
    predicate: (admission: TurnAdmission) => boolean,
    error: Error,
  ): Promise<void>[] {
    const cancelled = this.#turnAdmissions.filter(predicate)
    for (const admission of cancelled) {
      admission.cancellation.abort()
      this.#setProcessWait(admission, undefined)
      if (!admission.delivered) {
        admission.delivered = true
        admission.reject(error)
      }
      if (!admission.admitting) this.#finishTurnAdmission(admission, { error })
    }
    if (cancelled.length > 0) {
      this.#admissionRevision += 1
      this.#blockedAdmissionRevision = undefined
      this.#scheduleTurnAdmissions()
    }
    return cancelled.map(admission => admission.completion)
  }

  limitsChanged(): void {
    if (this.#disposed) return
    this.#notifyCapacityChange()
    this.#scheduleLimitReconciliation()
  }

  async disposeSession(sessionId: string, reason = 'session reset'): Promise<void> {
    const pendingAdmissions = this.#cancelTurnAdmissions(
      admission => (admission.request.agent.id as string) === sessionId,
      abortFailure(),
    )
    const pendingMetadata = this.#cancelMetadataAdmissions(
      admission => admission.sessionId === sessionId,
    )
    // A disposed or reset session must not be woken by a loop it no longer has.
    this.#clearLoop(sessionId)
    this.#admittedTurns.delete(sessionId)
    this.#nativeTurns.delete(sessionId)
    this.#keptMidTurn.delete(sessionId)
    this.#legacyKept.delete(sessionId)
    const entry = this.#entries.get(sessionId)
    if (entry !== undefined) this.#entries.delete(sessionId)
    await Promise.allSettled([
      ...pendingAdmissions,
      ...pendingMetadata,
      ...(entry === undefined ? [] : [this.#disposeEntry(entry, reason)]),
    ])
  }

  async dispose(): Promise<void> {
    if (this.#disposed) return
    this.#disposed = true
    const pendingAdmissions = this.#cancelTurnAdmissions(
      () => true,
      new Error('dsh-claude: supervisor is disposed'),
    )
    const pendingMetadata = this.#cancelMetadataAdmissions(() => true)
    const entries = [...this.#entries.values()]
    // Which sessions this unload holds, and whether each can be left in its
    // keeper: a mid-turn session once went missing here with no trace
    // (2026-12-07), so its turn could not be reattached.
    keeperTrace(`unload: ${String(entries.length)} process(es)${entries.map(entry => ` ${entry.sessionId}=${entry.process instanceof KeeperClaudeProcess ? (entry.process.exitCode === null ? 'keeper' : 'keeper-exited') : 'direct'}${entry.active === undefined ? '' : '(mid-turn)'}`).join('')}`)
    this.#entries.clear()
    this.#nativeTurns.clear()
    for (const sessionId of [...this.#loops.keys()]) this.#clearLoop(sessionId)
    this.#notifyCapacityChange()
    const ended = entries.map(entry => this.#disposeEntry(entry, PLUGIN_UNLOADED))
    // Beside the wait for the processes, not after it: a closed query ends its
    // pump at once, and both waits have to fit in what DSH allows.
    const cancelled = [...pendingAdmissions, ...pendingMetadata]
    const written = withTimeout(this.#writeRest(entries, cancelled), SIDECAR_DRAIN_TIMEOUT_MS, 'Claude sidecar drain')
      .catch((error: unknown) => {
        this.#logger?.warn(`dsh-claude: rows can be missing after this unload: ${error instanceof Error ? error.message : String(error)}`)
      })
      .then(() => this.#sidecar.close())
    await Promise.allSettled([...cancelled, ...ended, written])
  }

  /** Put on disk what ended entries still have to write.
   *
   *  Rows are written without waiting for them, a pump still writes for the
   *  message it had, and a changed task board can wait up to a second. A
   *  reload starts the next supervisor in this process at once, and its first
   *  write failed while one of these was under way; a Host that exits would
   *  lose them. The cancelled requests come last: one that takes long must not
   *  keep the rows of the others waiting. */
  async #writeRest(entries: readonly SupervisorEntry[], cancelled: readonly Promise<unknown>[]): Promise<void> {
    await Promise.allSettled(entries.map(entry => entry.pump))
    await Promise.allSettled(entries.map(entry => entry.workflowReading))
    await Promise.all(entries.filter(entry => entry.taskSnapshotTimer !== undefined).map(entry => this.#flushTasksSnapshot(entry)))
    await Promise.allSettled(cancelled)
    await this.#sidecar.drain()
  }

  /** The idle process to end first. One that holds a /loop schedule goes last;
   *  its fallback restarts the loop if it has to go anyway. Before it goes one
   *  that answers a side question, and only a turn may end that. */
  #nextToEnd(spareAnswering: boolean): SupervisorEntry | undefined {
    return [...this.#entries.values()]
      .filter(entry => entry.active === undefined && entry.state === 'idle' && entry.adoption === undefined && !(spareAnswering && entry.asides > 0))
      .sort((left, right) => Number(this.#holdsSchedule(left)) - Number(this.#holdsSchedule(right))
        || Number(left.asides > 0) - Number(right.asides > 0)
        || left.lastUsedAt - right.lastUsedAt)[0]
  }

  async #makeRoom(forTurn: boolean): Promise<void> {
    while (this.#entries.size >= this.#config.maxProcesses) {
      const idle = this.#nextToEnd(!forTurn)
      if (idle === undefined) throw new ClaudeProcessLimitError(this.#config.maxProcesses)
      this.#entries.delete(idle.sessionId)
      await this.#disposeEntry(idle, 'process limit reached')
    }
  }

  async #trimExcessIdle(): Promise<void> {
    while (this.#entries.size > this.#config.maxProcesses) {
      const idle = this.#nextToEnd(false)
      if (idle === undefined) return
      this.#entries.delete(idle.sessionId)
      await this.#disposeEntry(idle, 'process limit lowered')
    }
  }

  #notifyCapacityChange(): void {
    this.#admissionRevision += 1
    this.#blockedAdmissionRevision = undefined
    this.#scheduleTurnAdmissions()
  }

  #scheduleLimitReconciliation(): void {
    const operation = this.#admissionGate.then(() => this.#trimExcessIdle())
    this.#admissionGate = operation.then(() => undefined, () => undefined)
  }

  async #createEntry(
    agent: Agent,
    model: string,
    thinkingMode?: ClaudeThinkingMode,
    signal?: AbortSignal,
    cancellationSignal?: AbortSignal,
    /** The directory of a keeper that already runs this session's Claude. */
    attachKeeper?: string,
    timing?: HandoffTiming,
  ): Promise<SupervisorEntry> {
    const sessionId = agent.id as string
    const locate = attachKeeper === undefined ? this.#config.locateExecutable : this.#config.findExecutable ?? this.#config.locateExecutable
    const executablePath = await locate()
    const cwd = agentCwd(agent)
    const input = new AsyncQueue<SDKUserMessage>()
    const lifetime = new AbortController()
    const importing = timing ? performance.now() : 0
    const projection = await this.#sidecar.importLegacy(sessionId, agent.session.snapshotEvents())
    if (timing) timing.legacyImportMs = (timing.legacyImportMs ?? 0) + (performance.now() - importing)
    if (signalAborted(signal) || signalAborted(cancellationSignal)) throw abortFailure()
    this.#restoreReceived(sessionId, projection)
    const binding = projection.binding
    // A rewound session resumes at the kept turn's chain anchor, or drops its
    // binding entirely when the rewind discarded every turn. The truncating
    // resume may land in a different Claude session id, so the identity guard
    // stands down for exactly this spawn and re-binds from system/init.
    const pendingRewind = projection.rewind?.pending
    const forkAt = pendingRewind !== undefined && 'resumeAt' in pendingRewind ? pendingRewind.resumeAt : undefined
    const startFresh = pendingRewind !== undefined && 'fresh' in pendingRewind
    const selecting = timing ? performance.now() : 0
    const permissionMode = await this.#permissionModeFor(agent.session.snapshotEvents(), projection.permissionMode, model)
    if (timing) timing.initialPermissionMs = (timing.initialPermissionMs ?? 0) + (performance.now() - selecting)
    const entry = {
      sessionId,
      ownerAgent: agent,
      executablePath,
      cwd,
      model,
      processRank: this.#processRank(attachKeeper),
      reportedModel: undefined,
      windowLearnedFor: undefined,
      windowAsked: false,
      windowWantedAgain: false,
      thinkingMode,
      permissionMode,
      state: 'starting' as ClaudeSupervisorState,
      lastUsedAt: Date.now(),
      asides: 0,
      input,
      lifetime,
      claudeSessionId: startFresh ? undefined : binding?.claudeSessionId,
      expectedResume: startFresh || forkAt !== undefined ? undefined : binding?.claudeSessionId,
      lastChainUuid: undefined,
      consumedRewind: pendingRewind !== undefined,
      reportedUnknownTypes: new Set<string>(),
      initialized: false,
      idleTimer: undefined,
      tasks: new Map<string, ClaudeTaskInfo>(),
      scheduleCalls: new Map(),
      scheduledTurnsOpen: 0,
      bashCommands: new Map(),
      namesPrompts: undefined,
      sentPrompts: new Set<string>(),
      pendingIds: new Map(),
      pumpReading: false,
      initUnsure: new Set(),
      taskBoard: new ClaudeTaskBoard(),
      taskSnapshotAt: 0,
      taskSnapshotTimer: undefined,
      costReading: undefined,
    } as SupervisorEntry
    if (attachKeeper !== undefined) {
      let release: () => void = () => undefined
      entry.pumpHold = new Promise<void>(resolve => { release = resolve })
      entry.releasePump = () => { release() }
    }

    const activeInteraction = async () => {
      // A scheduler-fired turn asks before DSH has attached a turn to it; wait
      // for the attach instead of answering for a user who was never asked.
      if (entry.active === undefined && entry.adoption !== undefined) await entry.adoption.attached
      const active = entry.active
      return active === undefined ? undefined : {
        agent: active.agent,
        cursor: active.cursor,
        markActivity: () => { active.sawActivity = true },
        ...(active.rows === undefined ? {} : { recordAnswers: active.rows.recordAnswers.bind(active.rows) }),
        recordDenial: (toolUseId: string) => { active.deniedToolUseIds.add(toolUseId) },
        hasFullAccess: async () => {
          await this.#syncPermissionMode(entry)
          return entry.permissionMode === 'bypassPermissions'
        },
        appendActivity: (activity: ClaudeActivityInput) => this.#appendActivity(active, activity),
      }
    }
    const userQuestion = createUserQuestionBridge(this.#userQuestions, activeInteraction)
    const canUseTool = createPermissionBridge(this.#approval, activeInteraction, userQuestion, this.planFeedback, this.#userQuestions)
    // `model` is the selector alias DSH persists; the CLI is given the id
    // that alias currently stands for.
    const cliModel = claudeModelValue(model)
    // A model change restarts the process (see runTurn), so the environment
    // chosen here holds for every turn this process runs.
    const resolvingEnv = timing ? performance.now() : 0
    const extraEnv = await this.#processEnv(cliModel)
    if (timing) timing.processEnvMs = (timing.processEnvMs ?? 0) + (performance.now() - resolvingEnv)
    const configuredKeeper = this.#config.keeper?.()
    const keeperLaunch = attachKeeper === undefined ? configuredKeeper : { ...configuredKeeper, attach: attachKeeper }
    if (signalAborted(signal) || signalAborted(cancellationSignal)) throw abortFailure()
    const options: ClaudeOptions = {
      pathToClaudeCodeExecutable: executablePath,
      cwd,
      settingSources: ['user', 'project', 'local'],
      systemPrompt: { type: 'preset', preset: 'claude_code', append: systemPromptAppend(timelineProgressMode()) },
      tools: { type: 'preset', preset: 'claude_code' },
      includePartialMessages: true,
      // The Host job list renders a per-task stop control (see host-jobs.ts).
      perTaskStopAffordance: true,
      // Subagent prose reaches the sidecar under its parent call, so a teammate
      // tab can draw the conversation, not just the tool cards.
      forwardSubagentText: true,
      // The composer offers the CLI's guess at the next prompt as ghost text.
      promptSuggestions: true,
      permissionMode,
      allowDangerouslySkipPermissions: true,
      // The name other Claude sessions address this one by (ListAgents,
      // SendMessage). Without it the CLI makes one up from the folder name,
      // which nobody outside could connect to a DSH session; the DSH session
      // id is the name the owner already has.
      // Summarized thinking: a headless CLI omits the thinking text by default
      // (`--thinking-display`; an empty `thinking` block reaches the SDK), so
      // the Host had no reasoning to draw ahead of each step's tools (seen
      // 2026-12-10). Not with thinking off: nothing to summarize.
      extraArgs: { name: entry.sessionId, ...(thinkingMode === 'off' ? {} : { 'thinking-display': 'summarized' }) },
      ...dshToolServers(this.#dshTools(entry.sessionId)),
      canUseTool,
      hooks: {
        ...createAutoModeEscalation(),
        // Claude Code lists the session's scheduled jobs when a turn ends.
        Stop: [{
          hooks: [async input => {
            if (input.hook_event_name === 'Stop') this.#syncSchedule(entry, input.session_crons)
            return {}
          }],
        }],
      },
      abortController: lifetime,
      spawnClaudeCodeProcess: createManagedClaudeSpawner(this.#runtime, executablePath, process => {
        entry.process = process
        if (attachKeeper === undefined) this.#saveRecovery(entry)
      }, undefined, extraEnv, keeperLaunch === undefined ? undefined : { ...keeperLaunch, sessionId: entry.sessionId }),
      ...(binding === undefined || startFresh ? {} : {
        resume: binding.claudeSessionId,
        ...(forkAt === undefined ? {} : { resumeSessionAt: forkAt }),
      }),
      model: cliModel,
      ...(thinkingMode === undefined
        ? {}
        : thinkingMode === 'off'
          ? { thinking: { type: 'disabled' } as const }
          : thinkingMode === 'ultracode'
            // The ultracode flag does not raise effort: alone it ran at the
            // model default (medium, CLI 2.1.346, measured 2026-12-12).
            ? { effort: 'xhigh' as const }
            : { effort: thinkingMode }),
      // Teammates run inside the CLI process: Desktop has no terminal to put
      // them in, and the team UI reads them off the task stream.
      // A chosen mode decides ultracode both ways: a user-level ultracode would
      // otherwise stay on at every effort.
      settings: { teammateMode: 'in-process', ...(thinkingMode === undefined ? {} : { ultracode: thinkingMode === 'ultracode' }) } satisfies ClaudeSettings,
    }
    const creating = timing ? performance.now() : 0
    entry.query = this.#queryFactory({ prompt: input, options })
    if (timing) timing.queryCreateMs = (timing.queryCreateMs ?? 0) + (performance.now() - creating)
    const regionWatch = this.#regionGate?.watch(error => { this.#stopForRegion(entry, error) })
    if (regionWatch !== undefined) {
      entry.regionWatch = regionWatch
      if (entry.process instanceof KeeperClaudeProcess) {
        if (attachKeeper === undefined) entry.process.rememberProxy(regionWatch.proxy ?? null)
        else void entry.process.startProxy().then(proxy => { if (proxy !== undefined) regionWatch.startedWith(proxy ?? undefined) })
      }
    }
    entry.pump = this.#runDetached(() => this.#pump(entry))
    entry.sdkInitialization = withTimeout(
      entry.query.initializationResult(),
      CLAUDE_INITIALIZATION_TIMEOUT_MS,
      'Claude SDK initialization',
    ).then((initialization) => {
      // The CLI's own /model lineup rides along on initialize, so the selector
      // tracks whatever Claude Code ships without a table in this plugin and
      // without a control request of its own.
      // A process pointed at a gateway lists what the gateway serves, not the
      // lineup of Claude Code's own sign-in; the gateway rows are read apart.
      if (extraEnv === undefined) recordClaudeModels(initialization.models)
      if (entry.state === 'starting') entry.state = 'idle'
    })
    void entry.sdkInitialization.catch(error => this.#handleDisconnect(entry, error))
    if (attachKeeper !== undefined && entry.process instanceof KeeperClaudeProcess) {
      try {
        await entry.process.claimed()
      } catch (error) {
        await this.#disposeEntry(entry, 'keeper claim failed')
        throw error
      }
    }
    return entry
  }

  async #pump(entry: SupervisorEntry): Promise<void> {
    try {
      if (entry.pumpHold !== undefined) await entry.pumpHold
      this.#pumpReads(entry)
      for await (const sdkMessage of entry.query) {
        entry.pumpReading = false
        const chainUuid = chainEntryUuid(sdkMessage as SDKMessage)
        if (chainUuid !== undefined) entry.lastChainUuid = chainUuid
        for (const message of normalizeSdkMessage(sdkMessage as SDKMessage)) {
          await this.#handleMessage(entry, message)
          // Native steps: a step's calls are all answered and the Host is
          // moving to the next step; nothing may be written until it opens.
          const gate = entry.active?.steps?.gate()
          if (gate !== undefined) await gate
        }
        // A keeper drops a line only now: a Host that unloads mid-message
        // leaves it for the next Host to replay.
        entry.process?.consumed?.()
        this.#pumpReads(entry)
      }
      if (entry.state !== 'disposed') await this.#handleDisconnect(entry, new Error('Claude Code stream ended'))
    } catch (error) {
      if (entry.state !== 'disposed') await this.#handleDisconnect(entry, error)
    }
  }

  /** The pump waits on the SDK iterator again. The SDK hands a frame it has
   *  queued to a waiting reader without waiting on I/O, so a pump still
   *  waiting one macrotask later has read every frame that came before the
   *  prompts written while it was busy: a later system/init may acknowledge
   *  them (#writePrompt). */
  #pumpReads(entry: SupervisorEntry): void {
    entry.pumpReading = true
    if (entry.initUnsure.size === 0) return
    setImmediate(() => { if (entry.pumpReading) entry.initUnsure.clear() })
  }

  /** Write a prompt into the CLI's input. A prompt written while the pump
   *  was not waiting on the SDK iterator may have a system/init queued ahead
   *  of it, which the CLI sent before it read this prompt (L1). */
  #writePrompt(entry: SupervisorEntry, prompt: SDKUserMessage['message']['content'], uuid: ReturnType<typeof randomUUID>): void {
    if (!entry.pumpReading) entry.initUnsure.add(uuid)
    this.#saveRecovery(entry, true)
    entry.input.push(sdkUserMessage(prompt, uuid))
  }

  async #handleMessage(entry: SupervisorEntry, message: NormalizedSdkMessage): Promise<void> {
    if (message.kind === 'init') {
      // system/init is per-turn metadata in streaming-input mode. After the
      // first init binds this Query, refreshes must retain that session identity,
      // including when a rewind allowed the first init to establish a new id.
      const firstInitialization = !entry.initialized
      const expectedSessionId = firstInitialization ? entry.expectedResume : entry.claudeSessionId
      if (expectedSessionId !== undefined && message.sessionId !== expectedSessionId) {
        throw new ClaudeProtocolError(`Claude Code initialized unexpected session ${message.sessionId}; expected ${expectedSessionId}`)
      }
      // Only the first fresh init validates the launch cwd. Later turns and
      // ordinary resumes report Claude's current shell cwd after Bash `cd`,
      // not the immutable DSH launch directory; their identity is checked above.
      if (firstInitialization && entry.expectedResume === undefined && message.cwd !== entry.cwd) {
        throw new ClaudeProtocolError(`Claude Code initialized in unexpected cwd ${message.cwd}; expected ${entry.cwd}`)
      }
      entry.initialized = true
      entry.namesPrompts = message.namesPrompts
      if (message.model !== undefined) entry.reportedModel = message.model
      entry.claudeSessionId = message.sessionId
      // A CLI without prompt lifecycle frames sends system/init as each turn
      // starts: the prompts the open turn wrote are in the session now. A CLI
      // with them acknowledges each prompt by its own frame (below). Before
      // any await: a turn opened while this init waits on a write is not the
      // one this init started. Nor is a prompt written while this init was
      // already queued behind an earlier frame (initUnsure, L1): it stays
      // pending until an init read after the queue emptied.
      if (!entry.namesPrompts && entry.active !== undefined) {
        for (const uuid of entry.active.ownedPromptUuids) if (!entry.initUnsure.has(uuid)) this.#acknowledge(entry, uuid)
      }
      // A newly created Query cannot retain tasks from the previous process,
      // but repeated init messages from this same long-lived Query are only
      // protocol refreshes and must not erase background work still running.
      if (firstInitialization && entry.tasks.size > 0) {
        entry.tasks.clear()
        await this.#flushTasksSnapshot(entry)
      }
      await this.#sidecar.writeBinding(entry.sessionId, {
        claudeSessionId: message.sessionId,
        cliVersion: message.cliVersion,
        cwd: message.cwd,
      })
      // The fork target is spent the moment Claude resumes at it; leaving it
      // armed would re-truncate the session on the next respawn.
      if (entry.consumedRewind) {
        entry.consumedRewind = false
        await this.#sidecar.clearRewindPending(entry.sessionId)
      }
      // A later init with no DSH turn open, none being adopted and no prompt
      // of ours outstanding is a turn the CLI started by itself. The usual
      // case is its reaction to a background task that ended after the turn:
      // the CLI queues that with no uuid, so no command_lifecycle frame
      // announces it (measured on CLI 2.1.337, 2026-12-05), and its output was
      // dropped as turn-less. Held inline, like any adoption, so nothing the
      // CLI sends meanwhile is lost.
      if (!firstInitialization && !claudeWorks(entry) && entry.sentPrompts.size === 0) {
        entry.scheduledTurnsOpen += 1
        await this.#adoptScheduledTurn(entry, { kind: 'scheduled-turn', commandUuid: '', source: 'task-reaction' })
      }
      return
    }

    // Task lifecycle is session-scoped, not turn-scoped: background tasks and
    // subagents settle while no DSH turn is active, and their notifications
    // must still reach the task board instead of being dropped with turn-less
    // messages below.
    const taskId = message.kind === 'subagent' ? message.taskId : undefined
    if (message.kind === 'tool-result') this.#hostJobs?.noteOutput(entry.sessionId, [message.output, message.content])
    if (message.kind === 'subagent' && taskId !== undefined) {
      await this.#trackTask(entry, message, taskId, entry.active?.cursor.turn)
    } else if (message.kind === 'background-tasks') {
      await this.#trackBackgroundLevel(entry, message.tasks, entry.active?.cursor.turn)
    }

    // Arrives after `result`, once the turn has closed. One that lands after
    // the next turn already started guessed at a prompt the user has sent.
    if (message.kind === 'prompt-suggestion') {
      if (entry.active === undefined) await this.#sidecar.writePromptSuggestion(entry.sessionId, message.text).catch(() => undefined)
      return
    }

    // What the scheduler holds is process state: record it even for a turn
    // no DSH turn is drawing, or its wakeup would get neither hold nor fallback.
    if (message.kind === 'tool-call' && message.parentToolUseId === undefined && SCHEDULE_TOOLS.has(message.toolName)) {
      entry.scheduleCalls.set(message.toolUseId, { toolName: message.toolName, input: message.input })
    } else if (message.kind === 'tool-result') {
      const scheduleCall = entry.scheduleCalls.get(message.toolUseId)
      if (scheduleCall !== undefined) {
        entry.scheduleCalls.delete(message.toolUseId)
        if (!message.isError) this.#recordSchedule(entry, entry.active, scheduleCall, message.output)
      }
    }

    // The safety net for the rule above: if this turn's prompt finished and
    // its answer was never named, the turn ends on the result it was shown.
    if (message.kind === 'stop-refused') {
      const goal = this.#goals.get(entry.sessionId)
      if (goal !== undefined) goal.rounds += 1
      // Without a goal, feedback that asks for a rewrite rejects the reply
      // Claude just gave; left in place, DSH drew the draft and its rewrite
      // one after the other (2026-12-17, 7e3af452). Other feedback keeps it.
      else if (message.rewrite && entry.active !== undefined) await this.#retractRefusedReply(entry.active)
      return
    }
    // Claude Code lets a turn end in success only once the goal's hook lets it
    // stop, so a successful answer to a prompt means the goal is met or given up.
    if (message.kind === 'result' && message.success && message.userMessageUuid !== undefined) this.#goals.delete(entry.sessionId)
    // The CLI started or ended the turn of a prompt, or answered it: its
    // Claude session holds that prompt (#acknowledge).
    if (message.kind === 'command-started' || message.kind === 'command-ended') this.#acknowledge(entry, message.commandUuid)
    if (message.kind === 'result') {
      if (message.userMessageUuid !== undefined) this.#acknowledge(entry, message.userMessageUuid)
      for (const uuid of message.answeredPromptUuids ?? []) this.#acknowledge(entry, uuid)
    }
    if (message.kind === 'command-ended') {
      const open = entry.active
      if (open !== undefined && open.unattributedResult !== undefined && open.ownedPromptUuids.has(message.commandUuid) && open.phase === 'primary') {
        this.#logger?.warn(`dsh-claude: prompt ${message.commandUuid} finished without a named result in ${entry.sessionId}; closing the turn`)
        const { result } = open.unattributedResult
        open.unattributedResult = undefined
        await this.#completeTurn(entry, open, result)
      }
      return
    }

    if (message.kind === 'scheduled-turn') {
      entry.scheduledTurnsOpen += 1
      await this.#adoptScheduledTurn(entry, message)
      return
    }
    if (message.kind === 'command-started') {
      if (entry.active !== undefined && entry.active.phase !== 'preparing') {
        entry.active.sawActivity = true
        return
      }
      // With no DSH turn open and no prompt of ours outstanding, the CLI began
      // a turn nobody here asked for: on this CLI, a message from another
      // Claude session to this idle one. Its output used to be dropped as
      // turn-less, so the owner never saw the message was answered. Draw it
      // in like a scheduled turn. Anything ambiguous keeps the old behaviour.
      if (claudeWorks(entry) || entry.sentPrompts.size > 0) return
      entry.scheduledTurnsOpen += 1
      await this.#adoptScheduledTurn(entry, { kind: 'scheduled-turn', commandUuid: message.commandUuid, source: 'foreign' })
      return
    }

    const active = entry.active
    if (message.kind === 'result') {
      // Read before the deletes below: this result answers a prompt sent
      // into this process (with no DSH turn open, one the kept turn owns).
      const answeredSent = (message.userMessageUuid !== undefined && entry.sentPrompts.has(message.userMessageUuid))
        || (message.answeredPromptUuids ?? []).some(uuid => entry.sentPrompts.has(uuid))
      // Another prompt still runs after this result. The CLI's count misses
      // one that is still in its submit hooks; pendingIds has it. Only a CLI
      // that names prompts empties pendingIds with no DSH turn open.
      const promptsLeft = (message.queuedTurnCount ?? 0) > 0 || (entry.namesPrompts !== false && entry.pendingIds.size > 0)
      // The CLI runs one turn at a time, so a result inside a later DSH turn
      // ends the undrawn turn too.
      if (entry.orphanScheduledTurn === true && !promptsLeft) {
        entry.orphanScheduledTurn = false
        if (active === undefined && entry.state === 'idle') this.#armIdleTimer(entry)
      }
      if (active === undefined) {
        for (const uuid of message.answeredPromptUuids ?? []) entry.sentPrompts.delete(uuid)
        if (message.userMessageUuid !== undefined) entry.sentPrompts.delete(message.userMessageUuid)
        else if (entry.scheduledTurnsOpen > 0) entry.scheduledTurnsOpen -= 1
        // The turn a restart cut short ended unshown: the kept Claude no
        // longer goes on with it, so its auto-resume is sent, and a later
        // death of this process does not decide that (F5). It ended only on
        // a result of the kept Claude session that names a prompt sent into
        // it, with no prompt left behind it (a steered part still to come).
        // A result naming no prompt (a scheduled turn or a task reaction the
        // kept prompt queued behind) or of another Claude session does not
        // end it.
        const keptMark = this.#keptMidTurn.get(entry.sessionId)
        const conversation = this.#conversationOf(entry)
        if (answeredSent && !promptsLeft && message.sessionId === conversation
          && this.#keptMidTurn.has(entry.sessionId) && (keptMark === undefined || keptMark === conversation)) {
          this.#keptMidTurn.delete(entry.sessionId)
        }
        this.#saveRecovery(entry)
      }
    }
    if (active === undefined) return
    if (message.kind === 'result') {
      if (entry.claudeSessionId === undefined) {
        throw new ClaudeProtocolError('Claude Code sent a result before initialization')
      }
      if (message.sessionId !== entry.claudeSessionId) {
        throw new ClaudeProtocolError(`Claude Code result session ${message.sessionId} does not match ${entry.claudeSessionId}`)
      }
      await this.#settleUnattributed(active)
      // The CLI does not pass on a cross-session message's text, so the
      // transcript at least says this answer went to another session.
      if (message.origin === 'peer') {
        await this.#appendSafely(active, {
          kind: 'status',
          phase: 'completed',
          title: 'Answered a message from another Claude session',
        })
      }
      const sentEarlier = message.userMessageUuid !== undefined && entry.sentPrompts.delete(message.userMessageUuid)
      // The CLI folds a prompt that arrives mid-turn into the running turn and
      // answers both with one result named after the first. When that first
      // prompt belonged to an earlier DSH turn, this is still the only answer
      // the open turn's prompt will ever get.
      const foldedAnswer = (message.answeredPromptUuids ?? []).some(uuid => uuid !== message.userMessageUuid && active.ownedPromptUuids.has(uuid))
      for (const uuid of message.answeredPromptUuids ?? []) entry.sentPrompts.delete(uuid)
      // A result naming no user message, while a scheduler-fired turn is open,
      // is that turn's. It answers a DSH turn only when the turn sent nothing
      // of its own; otherwise the turn's own answer is still to come, whatever
      // the CLI's queue count says (a prompt still in its submit hooks is not
      // counted as queued).
      const scheduledResult = message.userMessageUuid === undefined && entry.scheduledTurnsOpen > 0
      if (scheduledResult) entry.scheduledTurnsOpen -= 1
      // No answer yet to a turn that gave Claude nothing yet.
      if (active.phase === 'preparing') {
        await this.#completeProgressSegment(active, message)
        return
      }
      // Unless it also names this turn's prompt: the CLI folded the prompt
      // into the scheduled turn, and this is the only answer it will get.
      if (scheduledResult && active.promptSent === true && active.phase !== 'waiting-tasks' && !foldedAnswer) {
        await this.#completeProgressSegment(active, message)
        return
      }
      // Claude Code runs turns of its own that no prompt asked for: its
      // reaction to a settled background task, or, in a resumed process, to a
      // task the previous process left behind. Seen live, such a result closed
      // the user's turn empty and the real answer was dropped. This CLI names
      // the prompt every answer belongs to, so a result naming none is not
      // the answer to the prompt this turn sent.
      if (message.userMessageUuid === undefined && entry.namesPrompts && active.promptSent === true && active.phase === 'primary' && !foldedAnswer) {
        this.#logger?.warn(`dsh-claude: a result naming no prompt arrived while ${active.promptUuid} is unanswered in ${entry.sessionId}; kept until Claude goes on or the prompt ends`)
        active.unattributedResult = { result: message, settled: false }
        return
      }
      if (active.phase === 'waiting-tasks') {
        // The CLI may automatically react to each completed background task and
        // emit a top-level result, correlated or not. Publish that prose as a
        // completed progress block, but keep the original DSH turn open until
        // every owned task settles and the explicit final report returns.
        await this.#completeProgressSegment(active, message)
        return
      }
      if (message.userMessageUuid !== undefined && !foldedAnswer && !active.ownedPromptUuids.has(message.userMessageUuid)) {
        if (sentEarlier) {
          // The late answer to a prompt an earlier DSH turn sent. That turn is
          // over; show what Claude said here and keep waiting for this turn's.
          this.#logger?.warn(`dsh-claude: absorbed a late result for an earlier prompt (${message.userMessageUuid}) in session ${entry.sessionId}`)
          await this.#completeProgressSegment(active, message)
          return
        }
        if (active.phase === 'follow-up') {
          // The CLI reacts to the last task notification on its own, and a
          // report prompt that lands mid-reaction is folded into that turn
          // (stream-json steering), so this foreign result carries the report.
          // Only a send the CLI still has queued means another result follows.
          // ponytail: a prompt the CLI had not read yet runs an orphan turn
          // whose text is dropped; pull it back if that ever shows up.
          if ((message.queuedTurnCount ?? 0) > 0) {
            await this.#completeProgressSegment(active, message)
            return
          }
          await this.#completeTurn(entry, active, message)
          return
        }
        // If the CLI still has turns queued, this foreign result belongs to an
        // earlier queued turn (e.g. previous turn folded or completed late).
        // Absorb it as a progress segment and wait for the active prompt's result.
        if ((message.queuedTurnCount ?? 0) > 0) {
          this.#logger?.warn?.(
            `dsh-claude: absorbed foreign result for user message ${message.userMessageUuid} while active prompt ${active.promptUuid} is queued (${message.queuedTurnCount} turns remaining)`,
          )
          await this.#completeProgressSegment(active, message)
          return
        }
        // Primary-turn mismatches with no queued turns remain protocol failures.
        throw new ClaudeProtocolError(`Claude Code result for user message ${message.userMessageUuid} does not match active request ${active.promptUuid}`)
      }
      // A steered send the CLI had not reached when it produced this result is
      // still to come. Publish what this result said and keep the turn open:
      // the queued send's own result ends it.
      if ((message.queuedTurnCount ?? 0) > 0) {
        await this.#completeProgressSegment(active, message)
        return
      }
      await this.#completeTurn(entry, active, message)
      return
    }
    if (message.kind === 'protocol-error') {
      throw new ClaudeProtocolError(`${message.title}: ${JSON.stringify(message.detail).slice(0, 1_000)}`)
    }
    active.sawActivity = true
    // From the start of its next request on: the marks to cut that request back
    // to (`request`) are taken there.
    if ((message.kind === 'text-delta' || message.kind === 'assistant-text' || message.kind === 'thinking' || message.kind === 'tool-call'
      || (message.kind === 'request-timing' && message.phase === 'start')) && message.parentToolUseId === undefined) await this.#settleUnattributed(active)

    switch (message.kind) {
      case 'text-delta':
        if (message.parentToolUseId !== undefined) return
        this.#markFirstText(active, message.text)
        if (active.request !== undefined) active.request.streamed = true
        active.sawTextDelta = true
        active.text += message.text
        active.transcriptText += message.text
        await this.#upsertTranscriptText(active)
        active.firstOutputAt ??= Date.now()
        this.#emitProse(active, 'text', message.text)
        return
      case 'assistant-text':
        if (message.parentToolUseId !== undefined) {
          if (active.subagentText.get(message.parentToolUseId) === message.text) return
          active.subagentText.set(message.parentToolUseId, message.text)
          await this.#appendActivity(active, {
            kind: 'text',
            phase: 'completed',
            parentToolUseId: message.parentToolUseId,
            text: message.text,
          })
          return
        }
        if (active.request !== undefined) active.request.kept = true
        if (!active.sawTextDelta) {
          this.#markFirstText(active, message.text)
          // Complete assistant text is the fallback when no partial text delta
          // streamed. Mark text-delta seen so that additional complete
          // assistant records sharing the same message.id (one per completed
          // content block) do not duplicate the text.
          active.sawTextDelta = true
          active.text += message.text
          active.transcriptText += message.text
          await this.#upsertTranscriptText(active)
          active.firstOutputAt ??= Date.now()
        this.#emitProse(active, 'text', message.text)
        }
        return
      case 'thinking':
        if (message.parentToolUseId !== undefined) return
        if (message.phase === 'updated') {
          active.thinking += message.text
          return
        }
        active.thinking = message.text
        if (active.request !== undefined) active.request.kept = true
        await this.#appendActivity(active, {
          kind: 'thinking',
          phase: 'completed',
          title: 'Claude thinking',
          summary: message.text,
        })
        // The plugin transcript reads thinking off the sidecar; the native
        // renderer needs it on the stream to build a reasoning block.
        if (active.native) this.#emitProse(active, 'reasoning', message.text)
        return
      case 'tool-call': {
        if (message.parentToolUseId === undefined && active.request !== undefined) active.request.kept = true
        let anchored = false
        const proxied = message.parentToolUseId === undefined
          && active.steps?.call(message.toolUseId, message.toolName, message.input, message.messageId) === true
        if (proxied) {
          // The DSH loop draws this call in its own step (native-steps.ts).
          // The prose before it is that step's message: kept apart, so a
          // rows call later in the same response does not take it.
          this.#closeTranscriptTextSegment(active)
          active.stepProse.push(...active.segment.splice(0))
          active.segmentBreak = true
        } else if (message.parentToolUseId === undefined) {
          this.#closeTranscriptTextSegment(active)
          // Written before the sidecar record, which reads it to decide
          // who draws the card. The prose before the call goes in the same
          // batch, as marked rows the plugin draws just above the card.
          // PLUGIN_DRAWN_TOOLS (Task, Agent, Workflow) get
          // a call record instead, with their prose before it, so the card
          // draws in call order; without one it stays in the step's group.
          const hostRow = active.rows?.call(message.toolUseId, message.toolName, message.input, active.segment) === true
          if (hostRow) active.steps?.rowWritten(message.toolUseId)
          const placed = hostRow ? 'row' : active.rows?.anchor(message.toolUseId, message.toolName, active.segment) ?? 'none'
          if (placed !== 'none') {
            active.segment.length = 0
            this.#liveReset(active)
            anchored = placed === 'anchored'
          } else if (active.rows !== undefined) {
            // The prose stays in the segment; the next prose is a new block.
            active.output.push({ type: 'live-break' })
          }
          active.segmentBreak = true
        }
        await this.#appendActivity(active, {
          ...(anchored ? { anchored: true as const } : {}),
          kind: message.parentToolUseId === undefined ? 'tool-call' : 'subagent',
          phase: 'started',
          toolUseId: message.toolUseId,
          ...(message.parentToolUseId === undefined ? {} : { parentToolUseId: message.parentToolUseId }),
          toolName: message.toolName,
          title: message.toolName,
          summary: message.parentToolUseId === undefined ? rootCallSummary(message.toolName, message.input) : `Subagent called ${message.toolName}`,
          // A subagent's calls keep their input too: the teammate panel titles
          // each row from it. normalizeActivity caps nested detail small.
          detail: message.input,
        })
        // The lead's own list, or the task board every member shares.
        if (message.toolName === 'TodoWrite' && message.parentToolUseId === undefined) {
          const todos = todosFromTodoWrite(message.input)
          if (todos !== undefined) await this.#writeTodos(active, todos)
        } else if (entry.taskBoard.call(message.toolName, message.toolUseId, message.input)) {
          await this.#writeTodos(active, entry.taskBoard.todos())
        }
        if (message.parentToolUseId === undefined) {
          active.openCalls.set(message.toolUseId, message.toolName)
          rememberBashCommand(entry.bashCommands, message.toolUseId, message.toolName, message.input)
          this.#armAutoBackground(entry, active, message.toolUseId, message.toolName, message.input)
        }
        return
      }
      case 'tool-result': {
        const calledTool = active.openCalls.get(message.toolUseId)
        active.openCalls.delete(message.toolUseId)
        if (message.parentToolUseId === undefined) {
          const replayed = calledTool === 'AskUserQuestion' && !message.isError
            ? replayedQuestionResult(message.output, message.toolUseId) : undefined
          active.rows?.result(message.toolUseId, replayed ?? message.content ?? message.output, message.isError)
          active.steps?.result(message.toolUseId, message.content ?? message.output, message.isError)
        }
        this.#disarmAutoBackground(active, message.toolUseId)
        const boardChanged = entry.taskBoard.result(message.toolUseId, [message.output, message.content], message.isError)
        // Claude Code's own files are the whole list; the board is the fallback.
        const records = (calledTool === 'TaskCreate' || calledTool === 'TaskUpdate') && entry.claudeSessionId !== undefined
          ? await readClaudeTaskRecords(claudeTasksDir(entry.claudeSessionId))
          : undefined
        const onDisk = records === undefined ? undefined : todosOf(records)
        if (records !== undefined && entry.claudeSessionId !== undefined) this.#syncTree(active, records, entry.claudeSessionId)
        if (onDisk !== undefined) await this.#writeTodos(active, onDisk)
        else if (boardChanged) await this.#writeTodos(active, entry.taskBoard.todos())
        await this.#appendActivity(active, {
          kind: message.parentToolUseId === undefined ? 'tool-result' : 'subagent',
          phase: message.isError ? 'failed' : 'completed',
          toolUseId: message.toolUseId,
          ...(message.parentToolUseId === undefined ? {} : { parentToolUseId: message.parentToolUseId }),
          title: message.isError ? 'Tool failed' : 'Tool completed',
          detail: message.output,
          isError: message.isError,
        })
        return
      }
      case 'subagent':
        await this.#appendActivity(active, {
          kind: 'subagent',
          phase: message.phase,
          ...(message.taskId === undefined ? {} : { taskId: message.taskId }),
          title: message.title,
          summary: message.summary,
          detail: message.detail,
          isError: message.phase === 'failed',
        })
        return
      case 'request-timing': {
        // A subagent's requests run while the main conversation waits on it;
        // counting them would double the clock against the main thread's tokens.
        if (message.parentToolUseId !== undefined) return
        if (message.phase === 'start') {
          if (active.handoff) active.handoff.timing.firstFrameMs ??= performance.now() - active.handoff.submitted
          await this.#retractUnkeptProse(active)
          active.request = {
            segmentLength: active.segment.length,
            ...(active.segment.length === 0 ? {} : { lastText: active.segment.at(-1)!.text }),
            textLength: active.text.length,
            transcriptTextLength: active.transcriptText.length,
            sawTextDelta: active.sawTextDelta,
            streamed: false,
            kept: false,
          }
          active.requestOutputAt = undefined
        } else if (message.phase === 'token') {
          if (active.handoff) active.handoff.timing.firstBlockMs ??= performance.now() - active.handoff.submitted
          active.requestOutputAt ??= Date.now()
          if (!active.outputStarted) {
            active.outputStarted = true
            active.output.push({ type: 'output-started', kind: outputKind(message.blockType) })
          }
        } else {
          // The response is complete: its proxied calls go out as one step.
          active.steps?.endMessage()
          const outputTokens = message.outputTokens ?? 0
          if (active.requestOutputAt !== undefined && outputTokens > 0) {
            active.decodeMs += Math.max(0, Date.now() - active.requestOutputAt)
            active.decodeTokens += outputTokens
          }
          active.requestOutputAt = undefined
        }
        return
      }
      case 'request-usage': {
        // A subagent call bills against its own context, so it never stands in
        // for the main conversation's size.
        if (message.parentToolUseId !== undefined) return
        // A sample with no prompt is not a measurement: the CLI forwards
        // placeholder usage on assistant messages, and letting one land here
        // would replace the last real request with a zero. The newest real
        // sample is the prompt the Host divides by the window.
        const prompt = (message.usage.inputTokens ?? 0)
          + (message.usage.cacheReadTokens ?? 0)
          + (message.usage.cacheCreationTokens ?? 0)
        if (prompt > 0) active.requestUsage = message.usage
        return
      }
      case 'compaction':
        // Close the open prose span first: compaction sits *between* what was
        // said before and after it, never inside one text segment.
        this.#closeTranscriptTextSegment(active)
        if (active.requestUsage !== undefined) active.compactedUsage = active.requestUsage
        await this.#appendActivity(active, {
          kind: 'compaction',
          phase: 'completed',
          title: 'Claude compacted the conversation',
          detail: {
            ...(message.trigger === undefined ? {} : { trigger: message.trigger }),
            ...(message.preTokens === undefined ? {} : { preTokens: message.preTokens }),
            ...(message.postTokens === undefined ? {} : { postTokens: message.postTokens }),
            ...(message.durationMs === undefined ? {} : { durationMs: message.durationMs }),
          },
        })
        return
      case 'unknown':
        // The CLI grows message types steadily, and a new one arrives in batches
        // of identical frames. One row per type is the evidence worth keeping;
        // the repetitions are noise the transcript never draws anyway.
        if (entry.reportedUnknownTypes.has(message.type)) return
        entry.reportedUnknownTypes.add(message.type)
        await this.#appendActivity(active, {
          kind: 'warning',
          phase: 'completed',
          title: message.title,
          detail: message.detail,
        })
        return
      case 'status':
      case 'warning':
        // One-shot notices (an API retry, a hook echo) have no later event to
        // close them, so they must land settled: an 'updated' phase reads as
        // still running in the transcript forever.
        await this.#appendActivity(active, {
          kind: message.kind === 'status' ? 'status' : 'warning',
          phase: 'completed',
          title: message.title,
          ...('summary' in message ? { summary: message.summary } : {}),
          ...('detail' in message ? { detail: message.detail } : {}),
        })
        if (message.kind === 'status') {
          const resetAt = rateLimitResetAt(message.detail)
          if (resetAt !== undefined) active.rateLimitResetAt = resetAt
        }
        return
      case 'permission-denied':
        // A denied call gets no tool result from Claude Code; its Host row is
        // answered here, or the step would end over an open call.
        active.rows?.result(message.toolUseId, message.summary ?? 'Permission denied', true)
        active.steps?.result(message.toolUseId, message.summary ?? 'Permission denied', true)
        await this.#appendActivity(active, {
          kind: 'permission',
          phase: 'denied',
          toolUseId: message.toolUseId,
          toolName: message.toolName,
          title: message.toolName,
          summary: message.summary,
        })
        return
    }
  }

  #markFirstText(active: ActiveTurn, text: string): void {
    const sample = active.handoff
    if (sample && sample.timing.firstTextMs === undefined && text.trim()) {
      sample.timing.firstTextMs = performance.now() - sample.submitted
    }
  }

  /** The turn's accounting with its wall clock attached. The transcript draws
   *  this line itself under the plugin renderer: activities carry no
   *  timestamps, so a duration it did not measure is a duration nobody has. */
  #timedUsage(active: ActiveTurn, usage: ClaudeUsage): ClaudeUsage {
    const now = Date.now()
    return {
      ...usage,
      ...(active.handoff ? { handoff: active.handoff.timing } : {}),
      durationMs: Math.max(0, now - active.startedAt),
      ...(active.firstOutputAt === undefined ? {} : { ttftMs: Math.max(0, active.firstOutputAt - active.startedAt) }),
      ...(active.decodeMs > 0 && active.decodeTokens > 0 ? { decodeMs: active.decodeMs, decodeTokens: active.decodeTokens } : {}),
    }
  }

  /** Merge one task lifecycle message into the session's task board. */
  async #trackTask(
    entry: SupervisorEntry,
    message: Extract<NormalizedSdkMessage, { kind: 'subagent' }>,
    taskId: string,
    originTurn: number | undefined,
  ): Promise<void> {
    const previous = entry.tasks.get(taskId)
    const next: ClaudeTaskInfo = {
      taskId,
      description: message.description ?? previous?.description ?? message.title,
      status: message.taskStatus ?? previous?.status ?? 'running',
    }
    const resolvedOriginTurn = previous?.originTurn ?? originTurn
    if (resolvedOriginTurn !== undefined) next.originTurn = resolvedOriginTurn
    const toolUseId = message.toolUseId ?? previous?.toolUseId
    if (toolUseId !== undefined) next.toolUseId = toolUseId
    const subagentType = message.subagentType ?? previous?.subagentType
    if (subagentType !== undefined) next.subagentType = subagentType
    const taskType = message.taskType ?? previous?.taskType
    if (taskType !== undefined) next.taskType = taskType
    const lastToolName = message.lastToolName ?? previous?.lastToolName
    if (lastToolName !== undefined) next.lastToolName = lastToolName
    const summary = message.summary ?? previous?.summary
    if (summary !== undefined) next.summary = summary
    const usage = message.usage ?? previous?.usage
    if (usage !== undefined) next.usage = usage
    // task_started says whether the task runs detached (is_backgrounded). The
    // flag was parsed and then dropped here, so a backgrounded Bash that no
    // background_tasks_changed listed did not hold its turn open, and the
    // turn closed while it ran (2026-12-07).
    if (previous?.backgrounded === true || message.backgrounded === true) next.backgrounded = true
    const workflowName = message.workflowName ?? previous?.workflowName
    if (workflowName !== undefined) next.workflowName = workflowName
    // Each progress message carries the whole list; one without keeps the last.
    const workflow = message.workflow ?? previous?.workflow
    if (workflow !== undefined) next.workflow = workflow
    if (previous?.result !== undefined) next.result = previous.result
    if (next.status !== 'running' && next.result === undefined && next.taskType === 'local_workflow' && message.outputFile !== undefined) {
      const result = await workflowResult(message.outputFile)
      if (result !== undefined) next.result = result
    }
    // The job list has no output file to read while a run works: give it a
    // line per agent that changes state, then the result.
    if (message.workflow !== undefined) this.#hostJobs?.log(entry.sessionId, taskId, workflowLogLines(previous?.workflow, message.workflow))
    if (next.result !== undefined && previous?.result === undefined) this.#hostJobs?.log(entry.sessionId, taskId, ['', next.result])
    entry.tasks.set(taskId, next)
    const settled = next.status !== 'running'
    if (next.taskType === 'local_workflow') {
      this.#watchWorkflowAgents(entry)
      if (settled) await this.#readWorkflowAgents(entry)
    }
    if (next.status !== 'running') {
      // `task_updated` brings the status a moment before the notification
      // that names the output file (seen live 2026-12-05): wait for it.
      if (message.outputFile === undefined) this.#hostJobs?.settleSoon(entry.sessionId, taskId, next.status, message.summary)
      else this.#hostJobs?.settled(entry.sessionId, taskId, next.status, message.summary, message.outputFile)
    } else if (message.phase === 'started') {
      // Detached work and subagents (long-running even in the foreground) go
      // to the Host job list; a blocking Bash call stays a tool card.
      if ((message.backgrounded === true || hostJobKind(next.taskType) === 'subagent') && message.skipTranscript !== true) {
        this.#hostJobs?.started(entry.sessionId, taskId, hostJobKind(next.taskType), hostJobLabel(next, entry.bashCommands), () => entry.query.stopTask(taskId))
      }
    } else {
      const line = message.workflow === undefined ? hostJobProgress(message) : workflowProgressLine(message.workflow)
      if (line !== undefined) this.#hostJobs?.progress(entry.sessionId, taskId, line)
    }
    await this.#scheduleTasksSnapshot(entry, settled)
    if (settled) await this.#continueAfterTasks(entry)
  }

  #watchWorkflowAgents(entry: SupervisorEntry): void {
    if (entry.workflowPoll !== undefined) return
    entry.workflowPoll = setInterval(() => { void this.#readWorkflowAgents(entry) }, WORKFLOW_POLL_MS)
    entry.workflowPoll.unref?.()
  }

  /** Copy what Workflow agents did since the last read into the activity log,
   *  under one parent key per agent, so each opens as a teammate. The CLI
   *  streams none of it (see workflow-transcripts.ts). Reads run one at a time;
   *  the returned promise settles when this one is done. */
  #readWorkflowAgents(entry: SupervisorEntry): Promise<void> {
    const next = (entry.workflowReading ?? Promise.resolve())
      .then(() => this.#readWorkflowAgentsOnce(entry))
      .catch((error: unknown) => { this.#logger?.warn(`dsh-claude: could not read workflow agent transcripts: ${String(error)}`) })
    entry.workflowReading = next
    return next
  }

  async #readWorkflowAgentsOnce(entry: SupervisorEntry): Promise<void> {
    const workflows = [...entry.tasks.values()].filter(task => task.taskType === 'local_workflow')
    const marks = entry.workflowAgents ??= new Map()
    // Once per process, before anything is written: seeds `marks` too.
    if (entry.workflowWritten === undefined && workflows.some(task => (task.workflow?.agents.length ?? 0) > 0)) {
      entry.workflowWritten = await this.#writtenWorkflowRows(entry.sessionId, marks)
    }
    const agents = workflows.flatMap(task => (task.workflow?.agents ?? [])
      .filter((agent): agent is ClaudeWorkflowAgent & { agentId: string } => agent.agentId !== undefined && marks.get(agent.agentId) !== 'ended')
      .map(agent => ({ agent, taskStatus: task.status, call: task.toolUseId, phase: task.workflow?.phases.find(phase => phase.index === agent.phaseIndex)?.title })))
    // Keep reading while an agent has no end row: a run that settled while no
    // turn was open still gets its last rows when the next turn opens.
    if (agents.length === 0 && !workflows.some(task => task.status === 'running') && entry.workflowPoll !== undefined) {
      clearInterval(entry.workflowPoll)
      entry.workflowPoll = undefined
    }
    // Rows belong to a turn; with none open there is nowhere to put them.
    const active = entry.active
    const claudeSessionId = entry.claudeSessionId
    if (agents.length === 0 || active === undefined || claudeSessionId === undefined) return
    const written = entry.workflowWritten ??= new Set()
    const lines = await this.#workflowTranscripts.read(claudeSessionId, agents.map(({ agent }) => agent.agentId))
    for (const { agent, taskStatus, call, phase } of agents) {
      const parentToolUseId = workflowAgentParent(agent.agentId)
      const ended = workflowAgentEnd(agent.state) ?? (taskStatus === 'running' ? undefined : taskStatus === 'completed' ? 'completed' : 'failed')
      let batch = lines.get(agent.agentId)
      // Started once its transcript has a line, which holds the task it was given.
      if (!marks.has(agent.agentId) && (batch !== undefined || ended !== undefined)) {
        marks.set(agent.agentId, 'started')
        const prompt = workflowAgentPrompt(batch)
        await this.#appendActivity(active, {
          kind: 'subagent',
          phase: 'started',
          parentToolUseId,
          taskId: agent.agentId,
          title: agent.label,
          ...(agent.model === undefined ? {} : { summary: agent.model }),
          detail: {
            ...(prompt === undefined ? {} : { prompt }),
            ...(call === undefined ? {} : { workflowCall: call }),
            ...(phase === undefined ? {} : { phase }),
          },
        })
      }
      if (!marks.has(agent.agentId)) continue
      while (batch !== undefined) {
        for (const line of batch) {
          if (line === null || typeof line !== 'object') continue
          const record = line as Record<string, unknown>
          if (record.type !== 'assistant' && record.type !== 'user') continue
          for (const message of normalizeSdkMessage({ ...record, parent_tool_use_id: parentToolUseId } as unknown as SDKMessage)) {
            await this.#appendWorkflowAgentMessage(active, message, written)
          }
        }
        // One read takes at most 512 KB; an agent that ended gets the rest now.
        batch = ended === undefined ? undefined : (await this.#workflowTranscripts.read(claudeSessionId, [agent.agentId])).get(agent.agentId)
      }
      if (ended !== undefined) {
        marks.set(agent.agentId, 'ended')
        this.#workflowTranscripts.forget([agent.agentId])
        await this.#appendActivity(active, {
          kind: 'subagent',
          phase: ended,
          parentToolUseId,
          taskId: agent.agentId,
          title: agent.label,
          ...(ended === 'failed' ? { isError: true } : {}),
        })
      }
    }
  }

  /** What earlier processes wrote for Workflow agents. A DSH restart or a new
   *  Claude process reads each transcript from its start again; these keys
   *  keep it from writing the same rows twice. Seeds `marks` as well. */
  async #writtenWorkflowRows(sessionId: string, marks: Map<string, 'started' | 'ended'>): Promise<Set<string>> {
    const written = new Set<string>()
    const projection = await this.#sidecar.read(sessionId).catch(() => undefined)
    for (const activity of projection?.activities ?? []) {
      if (!isWorkflowAgentParent(activity.parentToolUseId)) continue
      const key = workflowRowKey(activity)
      if (key !== undefined) written.add(key)
      if (activity.kind === 'subagent' && activity.toolUseId === undefined && activity.taskId !== undefined) {
        const ended = activity.phase === 'completed' || activity.phase === 'failed'
        if (ended || !marks.has(activity.taskId)) marks.set(activity.taskId, ended ? 'ended' : 'started')
      }
    }
    return written
  }

  async #appendWorkflowAgentMessage(active: ActiveTurn, message: NormalizedSdkMessage, written: Set<string>): Promise<void> {
    let input: ClaudeActivityInput | undefined
    if (message.kind === 'assistant-text' && message.parentToolUseId !== undefined) {
      input = { kind: 'text', phase: 'completed', parentToolUseId: message.parentToolUseId, text: message.text }
    } else if (message.kind === 'tool-call' && message.parentToolUseId !== undefined) {
      input = {
        kind: 'subagent',
        phase: 'started',
        toolUseId: message.toolUseId,
        parentToolUseId: message.parentToolUseId,
        toolName: message.toolName,
        title: message.toolName,
        summary: `Subagent called ${message.toolName}`,
        detail: message.input,
      }
    } else if (message.kind === 'tool-result' && message.parentToolUseId !== undefined) {
      input = {
        kind: 'subagent',
        phase: message.isError ? 'failed' : 'completed',
        toolUseId: message.toolUseId,
        parentToolUseId: message.parentToolUseId,
        title: message.isError ? 'Tool failed' : 'Tool completed',
        detail: message.output,
        isError: message.isError,
      }
    }
    if (input === undefined) return
    const key = workflowRowKey(input)
    if (key !== undefined) {
      if (written.has(key)) return
      written.add(key)
    }
    await this.#appendActivity(active, input)
  }


  /** Fold the background-task level signal into the board (REPLACE semantics
   *  for the backgrounded flag: only the listed tasks are detached). */
  async #trackBackgroundLevel(
    entry: SupervisorEntry,
    tasks: readonly { taskId: string; taskType?: string; description: string; ambient?: true }[],
    originTurn: number | undefined,
  ): Promise<void> {
    const live = new Set(tasks.map(task => task.taskId))
    let changed = false
    for (const task of tasks) {
      if (task.ambient !== true) {
        this.#hostJobs?.started(entry.sessionId, task.taskId, hostJobKind(task.taskType), hostJobLabel(task, entry.bashCommands), () => entry.query.stopTask(task.taskId))
      }
      const existing = entry.tasks.get(task.taskId)
      if (existing === undefined) {
        entry.tasks.set(task.taskId, {
          taskId: task.taskId,
          description: task.description,
          status: 'running',
          ...(originTurn === undefined ? {} : { originTurn }),
          ...(task.taskType === undefined ? {} : { taskType: task.taskType }),
          backgrounded: true,
        })
        changed = true
      } else if (existing.backgrounded !== true || existing.status !== 'running') {
        entry.tasks.set(task.taskId, { ...existing, status: 'running', backgrounded: true })
        changed = true
      }
    }
    for (const task of entry.tasks.values()) {
      if (task.backgrounded === true && task.status === 'running' && !live.has(task.taskId)) {
        this.#hostJobs?.removed(entry.sessionId, task.taskId)
        entry.tasks.set(task.taskId, { ...task, status: 'completed' })
        changed = true
      }
    }
    if (changed) {
      await this.#scheduleTasksSnapshot(entry, true)
      await this.#continueAfterTasks(entry)
    }
  }

  #hasRunningTasks(entry: SupervisorEntry, active: ActiveTurn): boolean {
    return [...entry.tasks.values()].some(task => {
      if (task.status !== 'running') return false
      if (task.originTurn !== undefined && active?.cursor?.turn !== undefined && task.originTurn !== active.cursor.turn) return false
      return task.backgrounded === true || hostJobKind(task.taskType) === 'subagent' || task.taskType === 'local_agent' || task.taskType === 'in_process_teammate'
    })
  }

  async #continueAfterTasks(entry: SupervisorEntry): Promise<void> {
    const active = entry.active
    if (active === undefined || active.phase !== 'waiting-tasks' || this.#hasRunningTasks(entry, active)) return
    active.phase = 'follow-up'
    active.promptUuid = randomUUID()
    // The report prompt is this turn's own: its result closes the turn, and
    // must never read as the late answer to some earlier turn's prompt.
    active.ownedPromptUuids.add(active.promptUuid)
    active.sawTextDelta = false
    active.text = ''
    this.#closeTranscriptTextSegment(active)
    active.thinking = ''
    await this.#appendSafely(active, {
      kind: 'status',
      phase: 'updated',
      title: 'Claude Code is reporting background task results',
    })
    active.promptSent = true
    entry.sentPrompts.add(active.promptUuid)
    this.#saveRecovery(entry, true)
    entry.input.push(sdkUserMessage(BACKGROUND_TASK_REPORT_PROMPT, active.promptUuid))
  }

  /** Persist the task board. Settled transitions flush immediately; progress
   *  ticks throttle to one snapshot per second to bound log volume. */
  async #scheduleTasksSnapshot(entry: SupervisorEntry, immediate: boolean): Promise<void> {
    const THROTTLE_MS = 1_000
    const elapsed = Date.now() - entry.taskSnapshotAt
    if (!immediate && elapsed < THROTTLE_MS) {
      if (entry.taskSnapshotTimer === undefined) {
        entry.taskSnapshotTimer = setTimeout(() => {
          entry.taskSnapshotTimer = undefined
          void this.#flushTasksSnapshot(entry)
        }, THROTTLE_MS - elapsed)
        entry.taskSnapshotTimer.unref?.()
      }
      return
    }
    await this.#flushTasksSnapshot(entry)
  }

  async #flushTasksSnapshot(entry: SupervisorEntry): Promise<void> {
    if (entry.taskSnapshotTimer !== undefined) {
      clearTimeout(entry.taskSnapshotTimer)
      entry.taskSnapshotTimer = undefined
    }
    entry.taskSnapshotAt = Date.now()
    // Snapshot persistence is best-effort: the in-memory board stays
    // authoritative and the next change re-flushes.
    await this.#sidecar.writeTasks(entry.sessionId, [...entry.tasks.values()]).catch(() => undefined)
  }

  /** What DSH is told about token usage: newest call's prompt, whole turn's output.
   *
   *  `TokenUsage` is documented as "token accounting for ONE model call", and
   *  DSH's token meter divides `uncachedInput + cacheRead + cacheWrite` by the
   *  context window to draw context pressure. One Claude turn makes many calls
   *  and the CLI's result usage sums all of them, so reporting that sum pinned
   *  the meter at 100%: a 35-call turn reads the same prompt from cache 35
   *  times, which sums past the window without the conversation ever growing.
   *  The newest single call answers "how big is this conversation now".
   *
   *  Output is deliberately excluded from that pressure sum, so the same
   *  argument never applied to it — and taking it from the newest call reported
   *  whatever the wrap-up message happened to cost, which is a couple of tokens
   *  after a turn that wrote thousands. The turn total is the honest figure.
   *
   *  The sidecar activity keeps the whole turn total for both — that is the
   *  audit and cost record, and nothing divides it by a window. */
  #reportedUsage(
    active: ActiveTurn,
    result: Extract<NormalizedSdkMessage, { kind: 'result' }>,
  ): ClaudeUsage {
    const prompt = active.requestUsage
    if (prompt === undefined) return result.usage
    return {
      ...prompt,
      ...(result.usage.outputTokens === undefined ? {} : { outputTokens: result.usage.outputTokens }),
    }
  }

  /** Claude goes on after a result that named no prompt: what that result
   *  said was progress. Its text is on the page then, so a turn that still
   *  ends on this result must not say it again. */
  async #settleUnattributed(active: ActiveTurn): Promise<void> {
    const held = active.unattributedResult
    if (held === undefined || held.settled) return
    const { text: _shown, ...rest } = held.result
    active.unattributedResult = { result: rest, settled: true }
    active.request = undefined
    await this.#completeProgressSegment(active, held.result)
  }

  async #completeProgressSegment(
    active: ActiveTurn,
    result: Extract<NormalizedSdkMessage, { kind: 'result' }>,
  ): Promise<void> {
    if (!active.sawTextDelta && active.text.length === 0 && result.text !== undefined) {
      this.#markFirstText(active, result.text)
      active.text = result.text
      active.transcriptText = result.text
      await this.#upsertTranscriptText(active)
      this.#emitProse(active, 'text', result.text)
    }
    await this.#upsertTranscriptText(active)
    // The turn now waits on background tasks, maybe for a long time. Its
    // prose so far goes to the log now, as records and marked rows: the live
    // block is not saved, so a reload or another device showed nothing until
    // the turn ended, and a message sent meanwhile drew above it (2026-12-07).
    if (active.rows !== undefined && active.segment.length > 0 && active.rows.settleProse(active.segment)) {
      active.segment.length = 0
      this.#liveReset(active)
    }
    // Otherwise kept in the segment: the final blocks (or the unmarked row of
    // a turn that ends early) carry it.
    active.segmentBreak = true
    active.output.push({ type: 'segment-complete', text: active.text })
    active.sawTextDelta = false
    active.text = ''
    this.#closeTranscriptTextSegment(active)
    active.thinking = ''
  }

  /** The turn's accounting, recorded once the turn is actually over.
   *
   *  A turn that hands off to background tasks passes through the same result
   *  handling on its way to `waiting-tasks`, and recording there drew a closing
   *  total under a turn that was still running. */
  async #recordTurnUsage(
    entry: SupervisorEntry,
    active: ActiveTurn,
    result: Extract<NormalizedSdkMessage, { kind: 'result' }>,
  ): Promise<void> {
    if (result.usage.inputTokens === undefined && result.usage.outputTokens === undefined && result.usage.cumulativeCostUsd === undefined) return
    // The result carries Claude Code's own counter, not the session's total;
    // see #sessionCost for how one becomes the other.
    const reported = result.usage.cumulativeCostUsd
    const cumulative = await this.#sessionCost(entry, reported)
    const usage = cumulative === undefined || reported === undefined
      ? result.usage
      : { ...result.usage, cumulativeCostUsd: cumulative, processCostUsd: reported }
    await this.#appendSafely(active, {
      kind: 'usage',
      phase: 'completed',
      title: 'Claude usage',
      summary: usageSummary(usage),
      usage: this.#timedUsage(active, usage),
    })
    active.output.push({ type: 'usage', usage: this.#reportedUsage(active, result) })
  }

  /** What each session has spent across every process it has used, and the
   *  last counter value Claude Code reported for it. */
  readonly #sessionCostTotals = new Map<string, { total: number; counter: number | undefined }>()

  /** Turn Claude Code's cost counter into what the session has spent.
   *
   *  Within one process the counter only grows, so the session gains the
   *  difference. A new process is the question. Claude Code restores a resumed
   *  session's counter and keeps counting from it (measured on 2.1.325: three
   *  processes resuming one session reported 0.0030, 0.0040, 0.0041), so its
   *  first reading already contains everything before it; adding it whole
   *  doubled the session's total at every respawn. A counter that continues
   *  from the last one therefore adds only the difference. One that comes in
   *  below it restarted from zero (an older CLI, or a session it could not
   *  restore) and is added whole.
   *
   *  A session recorded before the counter was kept has only an inflated
   *  total to go on; for a resumed process the restored counter is then the
   *  better figure, and replaces it. */
  async #sessionCost(entry: SupervisorEntry, reported: number | undefined): Promise<number | undefined> {
    if (reported === undefined) return undefined
    const sessionId = entry.sessionId
    const state = this.#sessionCostTotals.get(sessionId) ?? await this.#persistedSessionCost(sessionId)
    if (entry.costReading !== undefined) {
      state.total += Math.max(0, reported - entry.costReading)
    } else if (state.counter !== undefined) {
      state.total += reported >= state.counter ? reported - state.counter : reported
    } else if (entry.expectedResume !== undefined && state.total > 0) {
      state.total = reported
    } else {
      state.total += reported
    }
    state.counter = reported
    entry.costReading = reported
    this.#sessionCostTotals.set(sessionId, state)
    return state.total
  }

  async #persistedSessionCost(sessionId: string): Promise<{ total: number; counter: number | undefined }> {
    try {
      const { activities } = await this.#sidecar.read(sessionId)
      for (let index = activities.length - 1; index >= 0; index -= 1) {
        const usage = activities[index]!.usage
        const cost = usage?.cumulativeCostUsd
        if (activities[index]!.kind === 'usage' && typeof cost === 'number' && Number.isFinite(cost)) {
          const counter = usage?.processCostUsd
          return { total: cost, counter: typeof counter === 'number' && Number.isFinite(counter) ? counter : undefined }
        }
      }
    } catch {
      // An unreadable projection starts the count at this process.
    }
    return { total: 0, counter: undefined }
  }

  /** A running CLI keeps its original credentials until the next turn. The
   *  Host stops its driver on error, so wait for idle before waking it. */
  async #resumeAfterLimit(entry: SupervisorEntry, active: ActiveTurn): Promise<void> {
    const { agent, cursor } = active
    if (active.loopTurn || !active.promptSent || !entry.claudeSessionId || isGatewayModel(claudeModelValue(entry.model))) return
    const target = agent.model?.current()
    if (!target || !isClaudeProvider(target.provider) || !isGatewayModel(target.model)) return
    const events = agent.session.snapshotEvents()
    const start = events.findLastIndex(event => event.type === 'turn/start')
    const pick = events.findLastIndex(event => event.type === 'model/selection')
    if (start < 0 || pick <= start || latestTurnStarted(events) !== cursor.turn) return
    const selected = events[pick]!.data as { provider?: string; model?: string }
    if (selected.provider !== target.provider || selected.model !== target.model) return
    await agent.whenIdle()
    if (this.#hostStopping() || active.aborted || active.signal?.aborted || this.#entries.get(entry.sessionId) !== entry || entry.state !== 'idle') return
    const current = agent.model.current()
    if (current?.provider !== target.provider || current.model !== target.model || agent.inbox.nextStep.length) return
    const settled = agent.session.snapshotEvents()
    const end = settled.findLast(event => event.type === 'turn/end')?.data as { turn?: number; reason?: { kind?: string } } | undefined
    if (latestTurnStarted(settled) !== cursor.turn || end?.turn !== cursor.turn || end.reason?.kind !== 'error') return
    // Queued input, kept here or queued by the owner, opens the resumed turn:
    // DSH starts no queued input after a failed turn. Waking an idle driver
    // needs a send. Requeue the tail to preserve order.
    const tail = agent.inbox.nextTurn.at(-1)
    if (tail) {
      if (!agent.inbox.remove(tail.id)) return
      try {
        agent.followup(tail)
      } catch (error) {
        if (!agent.inbox.nextTurn.some(item => item.id === tail.id)) agent.inbox.append('next-turn', tail)
        throw error
      }
      return
    }
    // A withdrawn message must not turn into an automatic continuation.
    if (active.deferredForGateway) return
    this.#followup(entry.sessionId, '前一模型已达限额。请按最后一条用户指令继续，避免重复操作。', 'continuing after a model switch', 'resume')
  }

  async #completeTurn(
    entry: SupervisorEntry,
    active: ActiveTurn,
    result: Extract<NormalizedSdkMessage, { kind: 'result' }>,
  ): Promise<void> {
    if (entry.active !== active) return
    if (active.aborted) {
      await this.#upsertTranscriptText(active)
      await this.#flushTranscript(active)
      await this.#settleOpenCalls(active, 'Cancelled with the turn')
      await this.#appendSafely(active, {
        kind: 'status',
        phase: 'failed',
        title: 'Claude Code turn cancelled',
      })
      entry.active = undefined
      entry.state = 'idle'
      this.#saveRecovery(entry)
      entry.lastUsedAt = Date.now()
      await this.#recordChainAnchor(entry, active)
      this.#checkpointProjection(entry)
      this.#armIdleTimer(entry)
      this.#notifyCapacityChange()
      this.#scheduleLimitReconciliation()
      return
    }
    const unmatchedDenials = (result.permissionDenials ?? [])
      .filter(denial => !active.deniedToolUseIds.has(denial.toolUseId))
    if (unmatchedDenials.length > 0) {
      await this.#appendSafely(active, {
        kind: 'permission',
        phase: 'denied',
        title: 'Claude Code auto-denied tool calls',
        summary: unmatchedDenials.map(denial => denial.toolName).join(', '),
      })
    }
    if (!result.success) {
      await this.#recordTurnUsage(entry, active, result)
      if (!active.sawTextDelta && active.text.length === 0 && result.text !== undefined) {
        active.text = result.text
        active.transcriptText = result.text
        await this.#upsertTranscriptText(active)
        this.#emitProse(active, 'text', result.text)
      }
      // Claude Code says a failure as its answer too. The row of the failure
      // below says it already, and with what to do about it.
      if (!active.native && active.transcriptText.trim() === result.failureDetail?.trim()) active.transcriptText = ''
      await this.#upsertTranscriptText(active)
      await this.#flushTranscript(active)
      const collected = result.errors?.filter(entry => entry.trim().length > 0).join('\n')
      const reported = (collected !== undefined && collected.length > 0 ? collected : undefined)
        ?? result.failureDetail
        ?? (result.terminalReason !== undefined ? `Claude Code failed the turn (${result.terminalReason})` : 'Claude Code failed the turn')
      const message = signInHelp(reported, terminalCommand(entry.executablePath)) ?? reported
      await this.#appendSafely(active, {
        kind: 'error',
        phase: 'failed',
        title: 'Claude Code turn failed',
        summary: message,
        isError: true,
      })
      this.#writeSegment(active)
      active.rows?.settle('Claude Code failed the turn')
      active.steps?.settle('Claude Code failed the turn')
      if (usageLimitReached(result.terminalReason, [message, result.failureDetail])) {
        void this.#resumeAfterLimit(entry, active).catch(error => {
          this.#logger?.warn(`dsh-claude: cannot resume after a model switch: ${String(error)}`)
        })
      }
      active.output.fail(new Error(message))
    } else {
      if (!active.sawTextDelta && active.text.length === 0 && result.text !== undefined) {
        this.#markFirstText(active, result.text)
        active.text = result.text
        active.transcriptText = result.text
        await this.#upsertTranscriptText(active)
        this.#emitProse(active, 'text', result.text)
      }
      await this.#upsertTranscriptText(active)
      if ((active.phase === 'primary' || active.phase === 'follow-up') && this.#hasRunningTasks(entry, active)) {
        active.phase = 'waiting-tasks'
        await this.#appendSafely(active, {
          kind: 'status',
          phase: 'updated',
          title: 'Claude Code is waiting for background tasks',
        })
        await this.#completeProgressSegment(active, result)
        return
      }
      await this.#recordTurnUsage(entry, active, result)
      await this.#appendSafely(active, {
        kind: 'status',
        phase: 'completed',
        title: 'Claude Code turn completed',
      })
      this.#markAnswer(active)
      await this.#flushTranscript(active)
      active.rows?.settle('Claude Code finished the turn before this tool answered')
      active.steps?.settle('Claude Code finished the turn before this tool answered')
      if (active.rows !== undefined && active.segment.length > 0) {
        active.output.push({ type: 'blocks', blocks: active.segment.splice(0).filter(block => !active.liveDrawn.has(block)) })
        active.liveText.clear()
      }
      active.output.push({ type: 'complete', text: active.text })
      active.output.close()
    }
    if (active.loopTurn && !result.success && active.rateLimitResetAt === undefined && this.#limitResetAt !== undefined
      && /\b429\b|rate.?limit|hit your .{0,40}limit/iu.test([...(result.errors ?? []), result.failureDetail ?? ''].join(' '))) {
      void this.#afterRefusedLoopTurn(entry, active, result, this.#limitResetAt).catch((error: unknown) => {
        this.#logger?.warn(`dsh-claude: cannot plan the restart of the /loop in ${entry.sessionId}: ${errorSummary(error)}`)
      })
    } else {
      this.#afterLoopTurn(entry, active, result)
    }
    if (active.signal !== undefined && active.abortListener !== undefined) {
      active.signal.removeEventListener('abort', active.abortListener)
    }
    entry.active = undefined
    entry.state = 'idle'
    this.#saveRecovery(entry)
    entry.lastUsedAt = Date.now()
    await this.#recordChainAnchor(entry, active)
    this.#checkpointProjection(entry)
    this.#armIdleTimer(entry)
    this.#notifyCapacityChange()
    this.#scheduleLimitReconciliation()
    void this.#learnContextWindow(entry)
  }

  /** Tell every reader where this session's delta stream ended.
   *
   *  A reader that lost the turn's last delta has nothing later to reveal the
   *  hole, and a settled turn produces nothing further -- so a finished tool
   *  group would keep pulsing until the session was reopened by hand. Last
   *  line of the turn, best effort: presentation must never unsettle it. */
  #checkpointProjection(entry: SupervisorEntry): void {
    try {
      this.#sidecar.checkpoint(entry.sessionId)
    } catch {
      // A reader that misses the checkpoint is no worse off than before it.
    }
  }

  /** Pin the working tree this turn is about to change, so a rewind of it can
   *  put the checkout back where the turn found it.
   *
   *  Awaited, and deliberately: a snapshot taken after Claude's first edit
   *  would restore to a state that never existed. It costs one `git add -A`
   *  against a throwaway index per turn, and best effort throughout -- a
   *  session with no repository simply never offers a file rewind. */
  async #captureWorktree(entry: SupervisorEntry, turn: number): Promise<void> {
    try {
      const tree = await captureWorktreeTree(this.#runtime, entry.cwd)
      if (tree === undefined) return
      await this.#sidecar.recordRewindSnapshot(entry.sessionId, turn, tree)
    } catch {
      // The snapshot is advisory; a failed capture never fails the turn.
    }
  }

  /** Pin where Claude's chain ended for the DSH turn that just settled, so a
   *  later rewind of the following turn can fork exactly here. Best effort:
   *  a missing anchor only makes a rewind fall back to an earlier turn. */
  async #recordChainAnchor(entry: SupervisorEntry, active: ActiveTurn): Promise<void> {
    const uuid = entry.lastChainUuid
    if (uuid === undefined) return
    try {
      await this.#sidecar.recordRewindAnchor(entry.sessionId, active.cursor.turn, uuid)
    } catch {
      // The sidecar is advisory; a failed anchor never fails the turn.
    }
  }

  async #upsertTranscriptText(active: ActiveTurn): Promise<void> {
    // Empty text still clears a row already written: a retraction can cut
    // the segment's whole prose.
    if (active.transcriptText.length === 0 && active.transcriptTextOrdinal === undefined) return
    const ordinal = active.transcriptTextOrdinal ?? active.cursor.nextOrdinal++
    active.transcriptTextOrdinal = ordinal
    try {
      // Hot path: notify live subscribers synchronously; disk persistence is
      // coalesced inside the repository and flushed at segment/turn edges.
      this.#sidecar.appendTranscriptText(active.agent.id as string, {
        text: active.transcriptText,
        ...(active.native ? { renderer: 'native' as const } : {}),
        turn: active.cursor.turn,
        step: active.cursor.step,
        ordinal,
      })
    } catch {
      // Transcript persistence is presentational and must not change a Claude outcome.
    }
  }

  async #flushTranscript(active: ActiveTurn): Promise<void> {
    await this.#sidecar.flushTranscriptText(active.agent.id as string).catch(() => {
      this.#logger?.warn('dsh-claude: transcript flush failed. Pending text remains in memory.')
    })
  }

  /** Hand the closing prose segment to the Host as the turn's answer.
   *
   *  Host 0.1.7 folds a finished turn behind a disclosure and keeps only the
   *  final assistant answer outside it. Under the plugin renderer the answer
   *  would otherwise be empty, folding Claude's reply away with the rest of
   *  the turn. The segment is re-stamped so the plugin transcript stops
   *  drawing it; a turn that ended on a tool call has no closing prose and
   *  hands nothing over. */
  #markAnswer(active: ActiveTurn): void {
    if (active.native || active.transcriptText.trim().length === 0 || active.transcriptTextOrdinal === undefined) return
    try {
      this.#sidecar.appendTranscriptText(active.agent.id as string, {
        text: active.transcriptText,
        answer: true,
        turn: active.cursor.turn,
        step: active.cursor.step,
        ordinal: active.transcriptTextOrdinal,
      })
    } catch {
      // Transcript persistence is presentational and must not change a Claude outcome.
    }
    active.output.push({ type: 'answer', text: active.transcriptText })
  }

  /** Drop the prose of a response Claude Code retracted: it streamed text
   *  and was then replaced by a retry, with no assistant message of its own
   *  (seen 2026-12-10: "The previous response failed to produce a valid tool
   *  call", the text being the call written as XML). */
  async #retractUnkeptProse(active: ActiveTurn): Promise<void> {
    const request = active.request
    active.request = undefined
    if (request === undefined || !request.streamed || request.kept) return
    await this.#retractRequestProse(active, request)
  }

  /** Drop the prose of the reply a Stop hook refused: Claude answers again
   *  in the next request, so only that answer stays. The refused reply was
   *  the response's whole output (a stop comes only after a response with no
   *  tool call). Without request marks there is nothing to cut back to. */
  async #retractRefusedReply(active: ActiveTurn): Promise<void> {
    const request = active.request
    active.request = undefined
    if (request === undefined) return
    await this.#retractRequestProse(active, request)
  }

  /** Cut the turn's prose back to where `request` started. */
  async #retractRequestProse(active: ActiveTurn, request: RequestProse): Promise<void> {
    active.segment.length = Math.min(active.segment.length, request.segmentLength)
    if (request.lastText !== undefined && active.segment.length > 0) {
      const last = active.segment[active.segment.length - 1]!
      const restored = { type: last.type, text: request.lastText }
      active.segment[active.segment.length - 1] = restored
      if (active.liveDrawn.delete(last)) active.liveDrawn.add(restored)
    }
    const retracted = active.text.length - request.textLength
    active.text = active.text.slice(0, request.textLength)
    active.transcriptText = active.transcriptText.slice(0, request.transcriptTextLength)
    active.sawTextDelta = request.sawTextDelta
    this.#liveReset(active, retracted)
    await this.#upsertTranscriptText(active)
  }

  /** The live block ends empty: its prose is drawn elsewhere now. */
  #liveReset(active: ActiveTurn, retracted?: number): void {
    active.liveText.clear()
    if (retracted === undefined) active.liveDrawn.clear()
    active.output.push(retracted === undefined ? { type: 'live-reset' } : { type: 'live-reset', retracted })
  }

  /** Send Claude's prose or thinking toward the Host. With native tool rows
   *  it is kept in order in the segment, written as a row at the next tool
   *  call or sent as the final blocks; otherwise it streams as before. */
  #emitProse(active: ActiveTurn, type: ProseBlock['type'], text: string): void {
    // After a Stop the output has ended; what Claude still sends goes nowhere.
    if (active.aborted) return
    if (active.rows === undefined) {
      active.output.push(type === 'text' ? { type: 'text-delta', text } : { type: 'thinking', text })
      return
    }
    if (type === 'text') active.output.push({ type: 'live-text', text })
    const last = active.segment.at(-1)
    const joins = type === 'text' && last?.type === 'text' && active.segmentBreak !== true
    active.segmentBreak = false
    if (joins && last !== undefined) {
      const joined = { type, text: last.text + text }
      active.segment[active.segment.length - 1] = joined
      if (active.liveText.delete(last)) active.liveText.add(joined)
    } else {
      const block = { type, text }
      active.segment.push(block)
      if (type === 'text') active.liveText.add(block)
      if (type === 'reasoning') {
        // If the segment becomes the answer, the adapter keeps these blocks.
        for (const held of active.liveText) active.liveDrawn.add(held)
        active.liveText.clear()
        active.liveDrawn.add(block)
        active.output.push({ type: 'live-reasoning', text })
      }
    }
  }

  /** Write the segment as a row, on a turn that ends without its final
   *  blocks (failure, Stop, exit): the row is then the step's last assistant
   *  message, which the Host draws. Kept when the write fails. */
  #writeSegment(active: ActiveTurn): void {
    // Prose held for a step that never went out ends the turn with the rest.
    if (active.stepProse.length > 0) active.segment.unshift(...active.stepProse.splice(0))
    if (active.rows === undefined || active.segment.length === 0) return
    if (active.rows.prose(active.segment)) {
      active.segment.length = 0
      this.#liveReset(active)
    }
  }

  #closeTranscriptTextSegment(active: ActiveTurn): void {
    void this.#flushTranscript(active)
    active.transcriptText = ''
    active.transcriptTextOrdinal = undefined
  }

  async #appendActivity(active: ActiveTurn, input: ClaudeActivityInput, timing?: HandoffTiming): Promise<void> {
    const activity = slimTaskActivity(input)
    // A task's progress line replaces its previous one. Kept as separate
    // records, a long subagent left hundreds of them, and a session's history
    // grew past what a phone could load.
    const progressKey = activity.kind === 'subagent' && activity.phase === 'updated' && activity.taskId !== undefined
      ? `${active.cursor.step}:${activity.taskId}`
      : undefined
    // A subagent's record goes to the step of the card it nests in. With
    // native steps every Claude response is its own DSH step, and a
    // background Agent's subagent works on through later steps and turns;
    // stamped with the current step, its calls drew as loose "Subagent called
    // Bash" rows there, away from the Agent card (2026-12-10).
    const homes = this.#callHomesFor(active.agent.id as string)
    const parentToolUseId = (activity as { parentToolUseId?: string }).parentToolUseId
    const home = parentToolUseId === undefined || progressKey !== undefined ? undefined : homes.calls.get(parentToolUseId)
    const away = home !== undefined && (home.turn !== active.cursor.turn || home.step !== active.cursor.step) ? home : undefined
    const ordinal = away !== undefined
      ? await this.#lateOrdinal(active.agent.id as string, homes, away)
      : (progressKey === undefined ? undefined : active.progressOrdinals.get(progressKey)) ?? active.cursor.nextOrdinal++
    if (progressKey !== undefined) active.progressOrdinals.set(progressKey, ordinal)
    if (activity.kind === 'tool-call' && parentToolUseId === undefined && activity.toolUseId !== undefined) {
      homes.calls.set(activity.toolUseId, { turn: active.cursor.turn, step: active.cursor.step })
      if (homes.calls.size > MAX_CALL_HOMES) homes.calls.delete(homes.calls.keys().next().value as string)
    }
    const nativeStamp = active.native && !pluginDrawnUnderNative(activity, active.rows, active.steps)
    // A row the plugin draws under the native renderer gets a record where it
    // first shows, so it keeps its place in the chat (client claude-call node).
    const identity = active.native && !nativeStamp ? rowIdentity(activity, active.cursor.step, ordinal) : undefined
    const placedRow = placeRow(active.placedRows, identity, ordinal, () => active.rows?.anchorRow(ordinal) === true)
    await this.#sidecar.appendActivity(active.agent.id as string, {
      ...activity,
      ...(placedRow ? { anchored: true as const } : {}),
      // Stamp the renderer this record was produced for. The Client reads it
      // back per record, so what DSH draws natively is never also drawn by the
      // plugin transcript -- and history keeps whichever renderer produced it.
      // Tool records stay unstamped unless this turn wrote the call as a Host
      // tool row (native-tool-rows.ts, with the announcing message the v4
      // format requires, issue #57); otherwise the plugin draws the card.
      ...(nativeStamp ? { renderer: 'native' as const } : {}),
      turn: away?.turn ?? active.cursor.turn,
      step: away?.step ?? active.cursor.step,
      ordinal,
    }, timing)
  }

  #callHomesFor(sessionId: string): CallHomes {
    let homes = this.#callHomes.get(sessionId)
    if (homes === undefined) {
      homes = { calls: new Map(), nextOrdinals: new Map() }
      this.#callHomes.set(sessionId, homes)
    }
    return homes
  }

  /** A free ordinal in a step that is no longer the turn's current one:
   *  after every record the step holds, and past LATE_ORDINAL_BASE so it
   *  never meets the ordinals the step counted while it was current. */
  async #lateOrdinal(sessionId: string, homes: CallHomes, home: CallHome): Promise<number> {
    const key = `${String(home.turn)}:${String(home.step)}`
    let next = homes.nextOrdinals.get(key)
    if (next === undefined) {
      const projection = await this.#sidecar.read(sessionId)
      const stored = projection.activities.reduce((highest, activity) => (
        activity.turn === home.turn && activity.step === home.step ? Math.max(highest, activity.ordinal + 1) : highest
      ), LATE_ORDINAL_BASE)
      // Another record may have taken one while the projection was read.
      next = homes.nextOrdinals.get(key) ?? stored
    }
    homes.nextOrdinals.set(key, next + 1)
    return next
  }

  /** Mirror Claude's task list into the Timeline tree, one sync at a time per
   *  session, off the event pump. The dock is the record; a failed sync only
   *  leaves the tree behind until the next task call. */
  #syncTree(active: ActiveTurn, records: readonly ClaudeTaskRecord[], claudeSessionId: string): void {
    const sessionId = active.agent.id as string
    const call = this.#dshToolCall(sessionId)
    if (call === undefined) return
    const previous = this.#treeSyncs.get(sessionId) ?? Promise.resolve()
    const next = previous
      .then(() => syncClaudeTree(call, active.agent.session.snapshotEvents() as never, records, timelineProgressMode(), claudeSessionId))
      .catch(error => { this.#logger?.warn(`dsh-claude: Timeline task tree sync failed for ${sessionId}: ${errorSummary(error)}`) })
    this.#treeSyncs.set(sessionId, next)
    void next.finally(() => { if (this.#treeSyncs.get(sessionId) === next) this.#treeSyncs.delete(sessionId) })
  }

  /** Persist durable activity without letting a storage failure unsettle the
   * in-memory turn or leak process ownership. Audit failure is best-effort. */
  async #appendSafely(active: ActiveTurn, activity: ClaudeActivityInput): Promise<void> {
    await this.#appendActivity(active, activity).catch(() => undefined)
  }

  /** The Host ends each agent with `{ kind: 'disposed' }` when it stops
   *  (dsh-agent-loop teardown), or `{ kind: 'parent' }` for a subagent whose
   *  parent goes with it. A user's stop is `{ kind: 'user' }`. A Claude that
   *  runs in a keeper then stays up for the next Host, as on unload. */
  #abortedByHostStop(signal: AbortSignal | undefined, entry: SupervisorEntry): boolean {
    if (!(entry.process instanceof KeeperClaudeProcess) || entry.process.exitCode !== null) return false
    const kind = (signal?.reason as { kind?: unknown } | undefined)?.kind
    if (kind !== 'disposed' && kind !== 'parent') return false
    try {
      return this.#hostStopping()
    } catch {
      return false
    }
  }

  /** A Host restart aborted this turn: hand the keeper on now, with the turn
   *  and its prompts recorded, instead of interrupting Claude. Done here
   *  rather than in dispose(): the Host may exit before it gets there. */
  async #leaveRunningForRestart(entry: SupervisorEntry): Promise<void> {
    if (entry.state === 'disposed') return
    this.#logger?.warn(`dsh-claude: the Host is stopping; Claude Code for ${entry.sessionId} keeps working in its keeper`)
    entry.active?.rows?.settle('DSH restarted; Claude Code keeps working and shows the rest after the restart')
    entry.active?.steps?.settle('DSH restarted; Claude Code keeps working and shows the rest after the restart')
    if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId)
    await this.#disposeEntry(entry, PLUGIN_UNLOADED)
  }

  #startInterrupt(entry: SupervisorEntry): Promise<void> {
    const existing = this.#interruptions.get(entry.sessionId)
    if (existing !== undefined) return existing
    const interruption = this.#interrupt(entry).finally(() => {
      this.#interruptions.delete(entry.sessionId)
    })
    this.#interruptions.set(entry.sessionId, interruption)
    return interruption
  }

  /** Put Claude's list in the session log as the `todo/write` snapshot the
   *  Host's to-do dock reads. Presentation only: a failed append never
   *  unsettles the turn. */
  async #writeTodos(active: ActiveTurn, todos: readonly TodoItem[]): Promise<void> {
    const snapshot = JSON.stringify(todos)
    if (snapshot === active.todoSnapshot) return
    active.todoSnapshot = snapshot
    try {
      await active.agent.session.append('todo/write', { todos: todos.map(item => ({ ...item })) })
    } catch {
      // The dock is a view; the transcript still has the tool call.
    }
  }

  /** Move one running root tool call to the background: the terminal's Ctrl+B
   *  for a single call. Claude receives a "running in the background" result
   *  at once and the command joins the Host job list with a stop control. */
  async backgroundToolCall(sessionId: string, toolUseId: string): Promise<'moved' | 'not-running' | 'unavailable'> {
    const entry = this.#entries.get(sessionId)
    const active = entry?.active
    if (entry === undefined || active === undefined || !active.openCalls.has(toolUseId)) return 'not-running'
    return await this.#backgroundCall(entry, active, toolUseId, 'requested by the user') ? 'moved' : 'unavailable'
  }

  /** A blocking Bash call gets one timer; the timer's firing is the auto-move,
   *  which the call's own result disarms. `run_in_background` calls are
   *  already detached and need none. */
  #armAutoBackground(entry: SupervisorEntry, active: ActiveTurn, toolUseId: string, toolName: string, input: unknown): void {
    const afterMs = this.#config.foregroundBashBackgroundMs ?? CLAUDE_FOREGROUND_BASH_BACKGROUND_MS
    if (toolName !== 'Bash' || afterMs <= 0) return
    const arguments_ = input !== null && typeof input === 'object' ? input as { run_in_background?: unknown } : undefined
    if (arguments_?.run_in_background === true) return
    const timer = setTimeout(() => {
      active.backgroundTimers.delete(toolUseId)
      if (entry.active !== active || !active.openCalls.has(toolUseId)) return
      void this.#backgroundCall(entry, active, toolUseId, `ran longer than ${afterMs >= 1_000 ? `${Math.round(afterMs / 1000)}s` : `${afterMs}ms`}`)
    }, afterMs)
    timer.unref?.()
    active.backgroundTimers.set(toolUseId, timer)
  }

  #disarmAutoBackground(active: ActiveTurn, toolUseId: string): void {
    const timer = active.backgroundTimers.get(toolUseId)
    if (timer === undefined) return
    clearTimeout(timer)
    active.backgroundTimers.delete(toolUseId)
  }

  async #backgroundCall(entry: SupervisorEntry, active: ActiveTurn, toolUseId: string, reason: string): Promise<boolean> {
    this.#disarmAutoBackground(active, toolUseId)
    let moved = false
    try {
      // Claude Code does not always answer this request (seen with a command
      // it was not ready to detach); unanswered, the button that asked spun
      // for ever with nothing to say why.
      moved = await Promise.race([
        entry.query.backgroundTasks(toolUseId),
        new Promise<boolean>((resolve) => {
          const timer = setTimeout(() => { resolve(false) }, CLAUDE_BACKGROUND_REQUEST_TIMEOUT_MS)
          timer.unref?.()
        }),
      ])
    } catch (error) {
      this.#logger?.warn(`dsh-claude: moving tool call ${toolUseId} to the background failed: ${error instanceof Error ? error.message : String(error)}`)
    }
    await this.#appendSafely(active, {
      kind: 'status',
      phase: moved ? 'completed' : 'failed',
      toolUseId,
      title: moved ? 'Claude Code moved the command to the background' : 'Claude Code could not move the command to the background',
      summary: reason,
    })
    return moved
  }

  /** Close out the root tool calls a turn is ending without answers for.
   *
   *  A tool result is the only thing that ever settles a call, and a turn that
   *  is cancelled or disconnected produces none: the transcript would keep
   *  drawing those calls as running for as long as the session lives, and no
   *  later event would ever correct it. Written as the failures they are. */
  async #settleOpenCalls(active: ActiveTurn, summary: string): Promise<void> {
    this.#writeSegment(active)
    active.rows?.settle(summary)
    active.steps?.settle(summary)
    const open = [...active.openCalls]
    active.openCalls.clear()
    for (const toolUseId of [...active.backgroundTimers.keys()]) this.#disarmAutoBackground(active, toolUseId)
    for (const [toolUseId, toolName] of open) {
      await this.#appendSafely(active, {
        kind: 'tool-result',
        phase: 'failed',
        toolUseId,
        toolName,
        title: 'Tool cancelled',
        summary,
        isError: true,
      })
    }
  }

  async #interrupt(entry: SupervisorEntry): Promise<void> {
    const active = entry.active
    if (active === undefined || entry.state === 'interrupting') return
    entry.state = 'interrupting'
    active.aborted = true
    // Before the output ends: the Host writes step/end as soon as the stream
    // finishes, and an open tool row under it breaks the next load.
    this.#writeSegment(active)
    active.rows?.settle('Cancelled with the turn')
    active.steps?.settle('Cancelled with the turn')
    active.output.fail(abortFailure())
    // Stop means stop: the interrupt ends this process, and with it Claude
    // Code's schedule; the plugin must not bring the loop back either.
    this.#endLoop(entry.sessionId, 'stopped by the user')
    await this.#upsertTranscriptText(active)
    let interruptError: unknown
    try {
      const receipt = await withTimeout(entry.query.interrupt(), CLAUDE_INTERRUPT_TIMEOUT_MS, 'Claude Code interrupt')
      const queued = receipt?.still_queued ?? []
      if (queued.includes(active.promptUuid)) {
        throw new Error(`Claude Code interrupt left submitted prompt ${active.promptUuid} queued`)
      }
    } catch (error) {
      interruptError = error
    }
    await this.#settleOpenCalls(active, 'Cancelled with the turn').catch(() => undefined)
    try {
      await this.#appendActivity(active, {
        kind: 'status',
        phase: 'failed',
        title: interruptError === undefined ? 'Claude Code turn cancelled' : 'Claude Code cancelled; process entry reset',
        ...(interruptError === undefined ? {} : { summary: errorSummary(interruptError) }),
      })
    } catch {
      // The active output is already aborted; process cleanup cannot wait for audit availability.
    }
    // Claude Code's own Esc stops the main agent only; background subagents
    // and commands run on. When the interrupt went through cleanly and such
    // work still runs, end the DSH turn and keep the process, so stopping the
    // lead does not kill its subagents. Their reports arrive as a turn
    // Claude Code starts on its own, which the plugin adopts.
    const background = [...entry.tasks.values()].some(task => task.status === 'running')
    // Idle: the result of the stopped turn came before the answer to the interrupt.
    const alive = (entry.state === 'interrupting' || entry.state === 'idle') && this.#entries.get(entry.sessionId) === entry
    if (interruptError === undefined && background && alive) {
      for (const toolUseId of [...active.backgroundTimers.keys()]) this.#disarmAutoBackground(active, toolUseId)
      if (active.signal !== undefined && active.abortListener !== undefined) {
        active.signal.removeEventListener('abort', active.abortListener)
      }
      entry.active = undefined
      entry.state = 'idle'
      this.#saveRecovery(entry)
      entry.lastUsedAt = Date.now()
      this.#armIdleTimer(entry)
      this.#logger?.warn(`dsh-claude: stopped the turn in ${entry.sessionId}; its background tasks keep running`)
      return
    }
    if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId)
    await this.#disposeEntry(entry, 'turn interrupt cleanup')
  }

  async #handleDisconnect(entry: SupervisorEntry, error: unknown): Promise<void> {
    const active = entry.active
    // A kept Claude that ends before the turn a restart cut short ended (no
    // DSH turn drew it yet, the one that draws it is still open, or no DSH
    // turn opened and it runs unshown) goes on with nothing: the Host's
    // auto-resume of that turn is sent to the resumed Claude session. Kept,
    // it was dropped (L4, F5). The mark goes once the kept turn ends.
    const keptMark = this.#keptMidTurn.get(entry.sessionId)
    if ((active !== undefined || entry.adoption !== undefined || entry.orphanScheduledTurn === true) && this.#keptMidTurn.has(entry.sessionId)
      && (keptMark === undefined || keptMark === this.#conversationOf(entry))) {
      this.#keptMidTurn.delete(entry.sessionId)
    }
    // The stream can end a moment before the process is reaped, and the exit
    // status is the whole point of this message — a stream that ended because
    // the process died resolves here immediately, and one that ended while the
    // process lives costs a bounded wait rather than a wrong answer.
    const process = entry.process
    if (process !== undefined && process.exitCode === null && process.signalCode === null) {
      await process.waitForExit(AbortSignal.timeout(DISCONNECT_EXIT_WAIT_MS)).catch(() => undefined)
    }
    const status = exitStatus(process, entry.disposeReason)
    // Read after the wait: a crashing CLI often writes its last words on the way out.
    const stderr = process?.stderrTail()
    // The transcript is the record, but a process dying mid-turn is the kind of
    // thing that is looked for in a log rather than in a conversation.
    this.#logger?.warn?.(
      `dsh-claude: Claude Code for ${entry.sessionId} stopped (${status})${active === undefined ? ' with no turn running' : active.sawActivity ? ' mid-turn after activity' : ' before the turn produced anything'}${stderr === undefined || stderr.length === 0 ? '' : `; stderr: ${redactText(stderr.slice(-400))}`}`,
    )
    if (active !== undefined) {
      await this.#upsertTranscriptText(active)
      await this.#flushTranscript(active)
      if (active.signal !== undefined && active.abortListener !== undefined) {
        active.signal.removeEventListener('abort', active.abortListener)
      }
      const unknown = active.sawActivity
      entry.state = unknown ? 'outcome-unknown' : 'disconnected'
      // An ambiguous crash is never replayed automatically, a /loop included.
      if (unknown) this.#endLoop(entry.sessionId, 'Claude Code exited mid-turn; not restarting automatically')
      // What the process was still holding when it went away is part of the
      // same answer: an unanswered tool call is work that may or may not have
      // landed, and it is what makes the difference between "unknown" and
      // "probably finished".
      const open = active.openCalls.size === 0 ? '' : `; ${active.openCalls.size} tool call(s) were still unanswered`
      const failure = unknown
        ? new ClaudeOutcomeUnknownError(`Claude Code exited after activity; side-effect outcome is unknown and the prompt was not replayed (${status}${open})${stderr === undefined || stderr.length === 0 ? '' : `. ${stderr}`}`)
        : new Error(`${stderr === undefined || stderr.length === 0 ? errorSummary(error) : stderr} (${status}${open})`)
      await this.#settleOpenCalls(active, 'Claude Code stopped before the tool answered').catch(() => undefined)
      await this.#appendSafely(active, {
        kind: 'error',
        phase: 'failed',
        title: unknown ? 'Claude Code outcome unknown' : 'Claude Code disconnected',
        summary: failure.message,
        isError: true,
        detail: error,
      })
      active.output.fail(failure)
      entry.active = undefined
    } else {
      entry.state = 'disconnected'
    }
    this.#entries.delete(entry.sessionId)
    await this.#disposeEntry(entry, 'process stream ended')
  }

  /** For a process that no turn runs on yet. Until it is ready it cannot be
   *  ended for another session, whose turn then waits for this. */
  #armIdleTimerOnceReady(entry: SupervisorEntry): void {
    void entry.sdkInitialization.then(() => {
      if (entry.active !== undefined || entry.state !== 'idle' || this.#entries.get(entry.sessionId) !== entry) return
      this.#armIdleTimer(entry)
      this.#notifyCapacityChange()
    }, () => undefined)
  }

  #armIdleTimer(entry: SupervisorEntry): void {
    if (this.#config.idleTimeoutMs <= 0) return
    if (entry.idleTimer !== undefined) clearTimeout(entry.idleTimer)
    const timer = setTimeout(() => {
      if (entry.active !== undefined || entry.state !== 'idle') return
      if (this.#holdsSchedule(entry) || entry.asides > 0) {
        this.#armIdleTimer(entry)
        return
      }
      this.#entries.delete(entry.sessionId)
      void this.#disposeEntry(entry, 'idle timeout')
    }, this.#config.idleTimeoutMs)
    timer.unref?.()
    entry.idleTimer = timer
  }

  /** Requests of this process would leave from an unsupported region: end it,
   *  idle or not, and fail its turn with what to do. */
  #stopForRegion(entry: SupervisorEntry, error: ClaudeRegionBlockedError): void {
    if (entry.state === 'disposed') return
    entry.regionStop = error
    if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId)
    this.#logger?.warn(`dsh-claude: stopping Claude Code for ${entry.sessionId}: ${error.message}`)
    // First, so that the turn fails with this and not as an abort.
    entry.active?.output.fail(error)
    // A Claude that may close down by itself reports to Anthropic once more.
    entry.process?.kill('SIGKILL')
    void this.#disposeEntry(entry, 'unsupported region')
  }

  /** @param reason - why the plugin is ending this process; it travels into the
   *  turn's failure text, so a kill the plugin asked for names its cause. */
  async #disposeEntry(entry: SupervisorEntry, reason: string): Promise<void> {
    if (entry.state === 'disposed') return

    entry.disposeReason = reason
    entry.regionWatch?.release()
    // Every end is traced: the plugin logger reaches no file, and an idle
    // session missing at a restart could not be explained (2026-12-11).
    if (reason !== PLUGIN_UNLOADED) keeperTrace(`${entry.sessionId}: process ended (${reason})${entry.active !== undefined ? ' mid-turn' : ''}`)
    entry.adoption?.attach()
    // Session crons that are not durable live only in this process.
    const loop = this.#loops.get(entry.sessionId)
    if (loop !== undefined) {
      for (const [id, cron] of loop.crons) {
        if (cron.durable) continue
        loop.crons.delete(id)
        // Kept on disk: a restart starts the session again to restore it.
        ;(loop.pausedCrons ??= new Map()).set(id, cron)
        this.#logger?.warn(`dsh-claude: scheduled task ${id} in ${entry.sessionId} is paused: its Claude Code process ended (${reason}); Claude Code restores it when the session next runs`)
      }
    }
    if (entry.idleTimer !== undefined) clearTimeout(entry.idleTimer)
    if (entry.workflowPoll !== undefined) clearInterval(entry.workflowPoll)
    entry.releasePump?.()
    // A Host that unloads leaves a keeper's Claude running, with a record the
    // next Host adopts. Any other end still ends Claude.
    if (reason === PLUGIN_UNLOADED && entry.process instanceof KeeperClaudeProcess && entry.process.exitCode === null) {
      try {
        keeperTrace(`${entry.sessionId}: left in ${entry.process.dir}${entry.active !== undefined ? ' mid-turn' : ''}`)
        writeAdoptRecord(entry.process.dir, this.#keeperRecord(entry))
        entry.process.detach()
        this.#logger?.warn(`dsh-claude: left Claude Code for ${entry.sessionId} running in keeper ${entry.process.dir}`)
      } catch (error) {
        keeperTrace(`${entry.sessionId}: could not be left: ${error instanceof Error ? error.message : String(error)}`)
        this.#logger?.warn(`dsh-claude: could not leave Claude Code for ${entry.sessionId} running: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    entry.state = 'disposed'
    this.#hostJobs?.abandon(entry.sessionId)
    entry.input.discard(abortFailure())
    entry.query.close()
    entry.lifetime.abort()
    if (entry.active !== undefined) {
      for (const toolUseId of [...entry.active.backgroundTimers.keys()]) this.#disarmAutoBackground(entry.active, toolUseId)
      this.#writeSegment(entry.active)
      entry.active.rows?.settle('Claude Code stopped before the tool answered')
      entry.active.steps?.settle('Claude Code stopped before the tool answered')
      entry.active.output.fail(abortFailure())
    }
    entry.process?.kill('SIGTERM')
    if (entry.process !== undefined) {
      try {
        await entry.process.waitForExit(AbortSignal.timeout(5_000))
      } catch {
        // The DSH subprocess owner still holds the tree and will finish escalation.
      }
    }
    this.#notifyCapacityChange()
  }
}

/** The kind of the first output block, for `output-started`. */
function outputKind(blockType: string | undefined): 'thinking' | 'text' | 'tool' {
  if (blockType === 'thinking' || blockType === 'redacted_thinking') return 'thinking'
  if (blockType === 'text' || blockType === undefined) return 'text'
  return 'tool'
}

/** Writes prose records into `session`, or undefined on a Host without them. */
type AppendPluginRecord = (session: never, type: never, data: never) => number

/** DSH 0.2.3-alpha.4 moved appendPluginRecord from dsh-session to
 *  dsh-session-store. Without it no call or prose record was written, and
 *  every Agent, Workflow and question card was left undrawn (2026-12-07).
 *  Loaded by name, so a Host without the package still loads the plugin. */
let storeAppendPluginRecord: AppendPluginRecord | undefined
const SESSION_STORE_PACKAGE = '@deepseek-ai/dsh-session-store'
void import(SESSION_STORE_PACKAGE)
  .then((module: { appendPluginRecord?: unknown }) => {
    if (typeof module.appendPluginRecord === 'function') storeAppendPluginRecord = module.appendPluginRecord as AppendPluginRecord
  })
  // Only a Host older than 0.2.3-alpha.4 lacks the package, and it has the
  // function in dsh-session. Anywhere else this is a fault worth a line.
  .catch((error: unknown) => {
    if (typeof (dshSession as { appendPluginRecord?: unknown }).appendPluginRecord !== 'function') {
      console.warn(`dsh-claude: ${SESSION_STORE_PACKAGE} did not load, so no call or prose record is written: ${String(error)}`)
    }
  })

/** Appends plugin records (prose, call, recap) to `session`, or undefined on a Host without them. */
export function pluginRecordWriter(session: unknown): ((type: string, data: object) => number) | undefined {
  const append = (dshSession as { appendPluginRecord?: AppendPluginRecord }).appendPluginRecord ?? storeAppendPluginRecord
  return typeof append === 'function' ? (type, data) => append(session as never, type as never, data as never) : undefined
}

/** The final result of a settled Workflow run, from the output file the CLI
 *  names in its notification: a JSON document whose `result` is the script's
 *  return value. Undefined when the file is missing or holds no result. */
async function workflowResult(outputFile: string): Promise<string | undefined> {
  try {
    const document = JSON.parse(await readFile(outputFile, 'utf8')) as { result?: unknown }
    const value = document.result
    if (value === undefined || value === null) return undefined
    const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
    return text.length > MAX_WORKFLOW_RESULT_CHARS ? `${text.slice(0, MAX_WORKFLOW_RESULT_CHARS)}\n…` : text
  } catch {
    return undefined
  }
}
