import { Context } from "@deepseek-ai/cordis";
import { EffortLevel, McpSdkServerConfigWithInstance, Options, Query, SDKUserMessage, SlashCommand } from "@anthropic-ai/claude-agent-sdk";
import z from "@deepseek-ai/schemastery";
import { LookupFunction } from "node:net";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import { SubprocessRuntime } from "@deepseek-ai/dsh-subprocess";
import "@deepseek-ai/dsh-llm";
import { SessionEvent } from "@deepseek-ai/dsh-session";
import { Agent } from "@deepseek-ai/dsh-agent";
import { CommandDescriptor } from "@deepseek-ai/dsh-commands";
import { ApprovalService } from "@deepseek-ai/dsh-user-approval";
import { UserQuestionService } from "@deepseek-ai/dsh-user-questions";
import { JobRegistry } from "@deepseek-ai/dsh-jobs";
//#region src/constants.d.ts
/** Cordis service this package publishes so a steered message can reach the
 *  turn a Claude session is running. That turn owns the only process that can
 *  read it into Claude at the next model step. */
declare const CLAUDE_STEERING_SERVICE = "claudeSteering";
/** Live only, while the process limit blocks a turn. */
interface ClaudeProcessWait {
  readonly busy: number;
  readonly limit: number;
}
type ClaudeRenderMode = 'plugin' | 'native';
//#endregion
//#region src/plugin-config.d.ts
interface Config {
  /** DSH tools offered to Claude over MCP (`mcp__dsh__<name>`); an empty list offers none. */
  dshTools?: string[];
  executablePath?: string;
  model?: string;
  /** How long a blocking Bash call runs before it is moved to the background; 0 never moves it. */
  foregroundBashBackgroundMs?: number;
  /** A local Anthropic-compatible gateway URL for models of other upstreams;
   *  empty for none. The Claude models never go through it. */
  gatewayUrl?: string;
  /** The file holding the gateway key this plugin sends. */
  gatewayKeyFile?: string;
  /** Start each Claude process through a keeper outside the Host's service,
   *  so a Host restart leaves a running turn running. On by default; false
   *  starts Claude under the Host. */
  keeper?: boolean;
}
declare const Config: z<Config>;
//#endregion
//#region src/command-bridge.d.ts
/**
 * Agent-scope command-directory contract. The commands service is unreachable
 * from the host plugin's view of `agent.ctx` ("without inject"), but the
 * preset route plugin runs inside the agent's preset composition with
 * `commands` injected. The Host reads only the exact agent's effective names
 * for collision checks; Claude catalog entries are never registered there.
 */
interface ClaudeAgentCommandService {
  list(agent: unknown): readonly Pick<CommandDescriptor, 'name'>[];
}
declare module '@deepseek-ai/cordis' {
  interface Context {
    claudeCommands?: ClaudeAgentCommandService;
  }
}
interface ClaudeCommandView {
  publicName: string;
  claudeName: string;
  description: string;
  hint?: string;
  prefixed: boolean;
}
//#endregion
//#region src/loop-schedule.d.ts
interface PendingWakeup {
  /** Epoch ms the CLI said it will fire at. */
  scheduledFor: number;
  /** The `prompt` the model handed ScheduleWakeup; may be a `<<…>>` sentinel. */
  prompt: string;
  reason?: string;
  /** Armed by the plugin itself (a usage-limit restart), not held by any
   *  Claude Code process — so it never keeps a process alive. */
  synthetic?: true;
}
interface TrackedCron {
  prompt: string;
  recurring: boolean;
  durable: boolean;
  expiresAt: number;
  /** The 5-field cron expression, when known. */
  schedule?: string;
  /** Claude Code's own wording, e.g. "Every 3 minutes". */
  human?: string;
  /** The first fire time CronCreate reported (epoch ms). */
  nextFireAt?: number;
  /** When this job last started a turn (epoch ms). */
  lastFiredAt?: number;
}
/** What the composer's loop indicator shows. */
interface ClaudeLoopView {
  /** A pending dynamic /loop wakeup. */
  wakeup?: {
    at: number;
    reason?: string;
    prompt?: string;
  };
  jobs: {
    id: string;
    prompt: string;
    recurring: boolean;
    schedule?: string;
    human?: string;
    nextAt?: number;
  }[];
  /** A `/goal` condition Claude Code is still holding the session to. */
  goal?: ClaudeGoalView;
  /** Messages the user asked the Host to send later. */
  sends?: {
    id: string;
    text: string;
    at: number;
    repeatMs?: number;
    waiting?: boolean;
  }[];
}
interface ClaudeGoalView {
  condition: string;
  setAt: number;
  /** How many times Claude tried to stop and was sent back to work. */
  rounds: number;
}
//#endregion
//#region src/loop-store.d.ts
interface SavedLoop {
  command?: string;
  wakeup?: PendingWakeup;
  /** Crons by the id CronCreate returned, live or paused with their process. */
  crons: [string, TrackedCron][];
}
//#endregion
//#region src/file-edit.d.ts
/** The file one call edits, and the lines it adds and removes. */
interface FileEdit {
  readonly path: string;
  readonly added: number;
  readonly removed: number;
}
//#endregion
//#region src/events.d.ts
type ClaudeActivityKind = 'text' |
/** A message the reader steered into this turn while it ran. It is drawn
 *  where it arrived, between the work before it and the work after it. */
'steering' | 'status' |
/** Context compaction boundary; the transcript draws it as a divider. */
'compaction' | 'thinking' | 'tool-call' | 'tool-result' | 'permission' | 'question' | 'subagent' | 'usage' | 'warning' | 'error';
type ClaudeActivityPhase = 'started' | 'updated' | 'completed' | 'denied' | 'failed';
declare const HANDOFF_FIELDS: readonly ["hostLeadMs", "admissionMs", "prepareMs", "readMs", "suggestionMs", "snapshotMs", "statusMs", "composeMs", "submitMs", "historyVerifyMs", "sdkWriteMs", "keeperWriteMs", "firstFrameMs", "firstBlockMs", "firstTextMs", "initialReadMs", "legacyImportMs", "initialPermissionMs", "processEnvMs", "queryCreateMs", "initSentMs", "initRoundTripMs", "initWaitMs", "initReadyMs", "permissionReadMs", "permissionResolveMs", "permissionSwitchMs", "stateQueueMs", "stateCheckMs", "historyReadMs", "historyHashMs", "historyRotateMs", "headPublishMs", "suggestionVerifyMs", "suggestionPublishMs", "loopLagMaxMs", "loopLagAtMs"];
type HandoffTiming = Partial<Record<typeof HANDOFF_FIELDS[number], number>>;
interface ClaudeUsage {
  /** One sample on the existing final usage activity of an ordinary turn. */
  handoff?: HandoffTiming;
  inputTokens?: number;
  outputTokens?: number;
  cacheReadTokens?: number;
  cacheCreationTokens?: number;
  cumulativeCostUsd?: number;
  /** Claude Code's own cost counter at this reading. Kept beside the session
   *  total so the next process's first reading can be told apart: a counter
   *  that continues from here was restored on resume, one below it restarted. */
  processCostUsd?: number;
  /** Wall time from the turn being admitted to it settling. Measured here
   *  rather than derived on the client: only the turn-started record has a time. */
  durationMs?: number;
  /** Wall time to the first visible token of the turn. */
  ttftMs?: number;
  /** Time the main conversation's requests spent producing output, from each
   *  request's first content block to its closing usage frame, summed over
   *  the turn; and the output tokens of those same requests. Tool runs and
   *  waits between requests are outside it, so tokens / time is the model's
   *  own output speed. */
  decodeMs?: number;
  decodeTokens?: number;
}
interface ClaudeSessionBoundEvent {
  claudeSessionId: string;
  cliVersion?: string;
  sdkVersion: string;
  cwd: string;
}
interface ClaudeActivityEvent {
  turn: number;
  step: number;
  ordinal: number;
  kind: ClaudeActivityKind;
  phase?: ClaudeActivityPhase;
  /** Claude task-board identity for lifecycle activity; never a transcript path. */
  taskId?: string;
  toolUseId?: string;
  /** Enclosing Claude tool call for subagent-nested activity. */
  parentToolUseId?: string;
  toolName?: string;
  title?: string;
  summary?: string;
  detail?: string;
  /** What a file edit changes, read from the input before `detail` is cut. */
  edit?: FileEdit;
  /** Redacted visible Claude prose used by the plugin-owned interleaved transcript. */
  text?: string;
  isError?: boolean;
  usage?: ClaudeUsage;
  /** Which renderer this record was produced for. Stamped only when the Host
   *  drew the step natively, so a record written before the setting existed —
   *  and every record written under the plugin renderer — reads as 'plugin'.
   *  It travels with the data so a step always renders the way it was
   *  recorded, whatever the setting says now. */
  renderer?: ClaudeRenderMode;
  /** Set on the turn's closing prose under the plugin renderer. Host 0.1.7
   *  folds a completed turn down to its final assistant answer, so that prose
   *  is also handed to the Host as the answer and the plugin transcript skips
   *  it instead of drawing it a second time inside the fold. */
  answer?: true;
  /** Set on a plugin-drawn root call whose call record was written: the
   *  card draws at that record, in call order, not in the step's group. */
  anchored?: true;
  /** Wall-clock start (epoch ms). Set on the turn-started status only: the
   *  working line above the composer counts from it, and a reloaded page
   *  gets the same clock. Every other record still carries no time. */
  at?: number;
}
declare module '@deepseek-ai/dsh-session/types' {
  interface SessionEventMap {
    'claude-code/session-bound': ClaudeSessionBoundEvent;
    'claude-code/activity': ClaudeActivityEvent;
    'claude-code/tasks': ClaudeTasksEvent;
  }
}
type ClaudeTaskStatus = 'running' | 'completed' | 'failed' | 'stopped' | 'killed';
interface ClaudeTaskUsage {
  totalTokens?: number;
  toolUses?: number;
  durationMs?: number;
}
/** One agent of a Claude Code Workflow run, from the CLI's progress list. */
interface ClaudeWorkflowAgent {
  readonly index: number;
  readonly label: string;
  readonly phaseIndex?: number;
  /** As the CLI names it: `running`, `done`, `failed`, ... */
  readonly state: string;
  readonly model?: string;
  readonly lastToolName?: string;
  readonly tokens?: number;
  readonly toolCalls?: number;
  /** The CLI's id for the agent; names its transcript file. */
  readonly agentId?: string;
}
/** A Workflow run's phases and agents. Each CLI progress message carries the
 *  whole list (`workflow_progress`), so a newer one replaces an older one. */
interface ClaudeWorkflowProgress {
  readonly phases: readonly {
    readonly index: number;
    readonly title: string;
  }[];
  readonly agents: readonly ClaudeWorkflowAgent[];
}
interface ClaudeTaskInfo {
  taskId: string;
  /** The tool call that dispatched the task; joins the task to its call's input. */
  toolUseId?: string;
  description: string;
  status: ClaudeTaskStatus;
  /** DSH turn during which this task was first observed, when known. */
  originTurn?: number;
  subagentType?: string;
  taskType?: string;
  lastToolName?: string;
  summary?: string;
  usage?: ClaudeTaskUsage;
  /** True while the task runs detached (background command/subagent). */
  backgrounded?: boolean;
  /** A Workflow run (`task_type` local_workflow): its name, its latest
   *  progress list, and its final result once settled. */
  workflowName?: string;
  workflow?: ClaudeWorkflowProgress;
  result?: string;
}
/** Level snapshot of one session's Claude task board, REPLACE semantics. */
interface ClaudeTasksEvent {
  tasks: readonly ClaudeTaskInfo[];
}
type ClaudeActivityInput = Omit<ClaudeActivityEvent, 'turn' | 'step' | 'ordinal' | 'summary' | 'detail'> & {
  summary?: unknown;
  detail?: unknown;
};
//#endregion
//#region src/workflow-transcripts.d.ts
declare class WorkflowTranscripts {
  #private;
  constructor(configDir?: string);
  /** The lines each agent added since the last call, parsed. An agent whose
   *  file is not there yet is left out. */
  read(claudeSessionId: string, agentIds: readonly string[]): Promise<Map<string, unknown[]>>;
  /** Forget the agents of a run that ended. */
  forget(agentIds: readonly string[]): void;
}
//#endregion
//#region src/plan-feedback.d.ts
/** One note the reviewer left on a plan: what they said, and the passage they
 *  said it about. */
interface PlanNote {
  /** The exact passage the note is anchored to, absent for a whole-plan note. */
  readonly quote?: string;
  readonly text: string;
}
/** The seam between the panel's "send for changes" and the permission bridge
 *  waiting on that plan's approval.
 *
 *  The approval promise lives inside the bridge and cannot be resolved from
 *  outside, so the bridge races it against this gate instead: whichever
 *  answers first decides, and the loser is aborted. One waiter per tool use —
 *  a plan is approved once. */
declare class PlanFeedbackGate {
  #private;
  /** Notes for the plan under `toolUseId`, or undefined when the wait is
   *  abandoned because the approval surface answered first. */
  wait(toolUseId: string, signal: AbortSignal): Promise<readonly PlanNote[] | undefined>;
  /** Hand notes to a waiting plan approval. False when nothing is waiting —
   *  the plan was already decided, or never existed. */
  submit(toolUseId: string, notes: readonly PlanNote[]): boolean;
  /** Whether a plan is currently open for review. */
  pending(toolUseId: string): boolean;
}
//#endregion
//#region src/region-gate.d.ts
type Verdict = {
  readonly kind: 'allowed' | 'unsupported';
  readonly region: string;
} | {
  readonly kind: 'unknown';
};
/** `allowed | unsupported` share one shape, so the blocked ones are named apart. */
type BlockedVerdict = {
  readonly kind: 'unsupported';
  readonly region: string;
} | {
  readonly kind: 'unknown';
};
/** Who is asked for the region. A test puts a local server here. */
interface TraceEndpoint {
  readonly host: string;
  readonly port: number;
  readonly ca?: string;
  readonly lookup?: LookupFunction;
}
declare class ClaudeRegionBlockedError extends Error {
  readonly verdict: BlockedVerdict;
  /** @param stopped - a running Claude was ended; else none was started. */
  constructor(verdict: BlockedVerdict, stopped?: boolean);
}
interface RegionGateOptions {
  /** The switch, read at each use. */
  readonly enabled: () => boolean;
  /** The proxy Claude Code uses, read at each check. */
  readonly proxy: () => string | undefined;
  readonly endpoint?: TraceEndpoint;
  readonly now?: () => number;
  readonly keptMs?: number;
  readonly recheckMs?: number;
  readonly unknownRecheckMs?: number;
  readonly timeoutMs?: number;
  readonly retryMs?: number;
}
/** The SDK's `query`, as a helper takes it. */
type HelperQuery = (params: {
  prompt: string | AsyncIterable<SDKUserMessage>;
  options: Options;
}) => Query;
/** Starts a helper's query. `running` takes what ends its process at once. */
type HelperStart = (params: Parameters<HelperQuery>[0], running: (end: () => void) => void) => Query;
/** One Claude process under the check. */
interface RegionWatch {
  /** The proxy of the settings when the watch began. It can hold a password. */
  readonly proxy: string | undefined;
  /** For a process taken back after a restart: the proxy it started with. */
  startedWith(proxy: string | undefined): void;
  /** Call when the process has ended. */
  release(): void;
  /** Whether the proxy changed since the process started. Claude Code then
   *  sends some requests through the old one and some through the new one. */
  rerouted(): boolean;
}
declare class RegionGate {
  #private;
  constructor(options: RegionGateOptions);
  /** Returns when Claude may start or take a turn.
   *  @throws ClaudeRegionBlockedError when the switch is on and the region is
   *  unsupported, or could not be found out. */
  ensure(): Promise<void>;
  /** The kept "supported" answer, else a new one; callers at one time share it. */
  check(): Promise<Verdict>;
  /** A Claude process runs until its watch is released. While one does, the region is asked again and again, and `stop` ends the process on
   *  an unsupported answer. No answer ends nothing: a short fault of the check
   *  must not end a turn. A process that no start asked about (a kept Claude
   *  taken back after a restart) is asked about at once. */
  watch(stop: (error: ClaudeRegionBlockedError) => void): RegionWatch;
  /** Call when the switch may have changed. Turned on with processes running,
   *  it asks at once. */
  refresh(): void;
  /** Run a helper that starts Claude through the SDK, outside the subprocess
   *  runtime, so that its process ends with the others. */
  helper<T>(run: (query: HelperQuery) => Promise<T>, start: HelperStart): Promise<T>;
}
//#endregion
//#region src/permission-mode.d.ts
/** Every mode the selector offers, in the order it lists them: tightest
 *  first. `auto` hands each ask to Claude Code's own classifier and is a
 *  per-model capability, so the selector greys it out where the catalog says
 *  the session's model lacks it. */
declare const CLAUDE_PERMISSION_MODES: readonly ["plan", "default", "acceptEdits", "dontAsk", "auto", "bypassPermissions"];
type ClaudePermissionMode = typeof CLAUDE_PERMISSION_MODES[number];
/** Which access control a Claude session shows and obeys: the Host's own
 *  three-preset selector with the sandbox mapping alone (`native`), or this
 *  plugin's selector over Claude Code's modes with the default mode and the
 *  creation-time alignment (`plugin`). */
declare const CLAUDE_PERMISSION_SELECTORS: readonly ["plugin", "native"];
type ClaudePermissionSelector = typeof CLAUDE_PERMISSION_SELECTORS[number];
//#endregion
//#region src/rewind.d.ts
/** One inclusive span of hidden surface seqs. */
interface ClaudeRewindRange {
  readonly start: number;
  readonly end: number;
}
/** The last Claude chain entry of one completed DSH turn. */
interface ClaudeRewindAnchor {
  readonly turn: number;
  readonly uuid: string;
}
/** The git tree one DSH turn was admitted against. */
interface ClaudeRewindSnapshot {
  readonly turn: number;
  readonly tree: string;
}
/** Fork target for the next Claude spawn; `fresh` starts an empty session. */
type ClaudeRewindResume = {
  readonly resumeAt: string;
} | {
  readonly fresh: true;
};
interface ClaudeRewindState {
  /** Hidden seq ranges, ascending and non-overlapping. */
  readonly ranges: readonly ClaudeRewindRange[];
  /** Chain anchors of the turns Claude still holds, ascending by turn. */
  readonly anchors: readonly ClaudeRewindAnchor[];
  /** Working trees the surviving turns started from, ascending by turn. */
  readonly snapshots: readonly ClaudeRewindSnapshot[];
  /** Armed once by a rewind, consumed by the next Claude spawn. */
  readonly pending?: ClaudeRewindResume;
}
//#endregion
//#region src/sidecar.d.ts
declare const SIDECAR_SCHEMA_VERSION = 1;
interface ClaudeSidecarProjection {
  readonly schemaVersion: typeof SIDECAR_SCHEMA_VERSION;
  readonly revision: number;
  readonly binding?: ClaudeSessionBoundEvent;
  readonly activities: readonly ClaudeActivityEvent[];
  readonly tasks?: ClaudeTasksEvent;
  readonly rewind?: ClaudeRewindState;
  /** The Claude permission mode the user picked in this plugin's selector;
   *  see permission-mode.ts for how it folds with the Host's sandbox mode. */
  readonly permissionMode?: ClaudePermissionMode;
  /** Claude Code's guess at the user's next prompt, offered as ghost text in
   *  the composer until the next turn starts. */
  readonly promptSuggestion?: string;
  /** The DSH messages that Claude session has, oldest first. A Host that ended
   *  without a keeper record leaves no other trace of them. */
  readonly received?: ClaudeReceivedMessages;
}
interface ClaudeReceivedMessages {
  readonly claudeSessionId: string;
  readonly messageIds: readonly string[];
}
/** Change notification published to live subscribers after each accepted write.
 *
 *  `checkpoint` is the one kind that carries no change: it restates where the
 *  stream stands so a reader can notice it is behind. See {@link ClaudeSidecarRepository.checkpoint}. */
type ClaudeSidecarDelta = {
  kind: 'text';
  turn: number;
  step: number;
  ordinal: number;
  append?: string;
  text?: string;
  renderer?: ClaudeRenderMode;
  answer?: true;
} | {
  kind: 'activity';
  activity: ClaudeActivityEvent;
} | {
  kind: 'tasks';
  value: ClaudeTasksEvent;
} | {
  kind: 'promptSuggestion';
  value?: string;
} | {
  kind: 'sync';
} | {
  kind: 'checkpoint';
};
/** One delta as subscribers see it: numbered, so a reader that applies them in
 *  order can tell a missing one from a slow one.
 *
 *  The projection's own `revision` cannot do this job. Streaming prose notifies
 *  subscribers without touching disk (see {@link ClaudeSidecarRepository.appendTranscriptText}),
 *  so revisions and notifications advance on different clocks; this counter
 *  advances once per notification and nothing else reads it. */
type ClaudeSidecarNotification = ClaudeSidecarDelta & {
  readonly seq: number;
};
interface ClaudeSidecarRepositoryOptions {
  readonly root?: string;
  readonly legacyRoot?: string;
  /** How long a write waits while another Host holds the session lock. */
  readonly lockTimeoutMs?: number;
}
declare class ClaudeSidecarRepository {
  #private;
  readonly root: string;
  readonly legacyRoot: string | undefined;
  constructor(options?: ClaudeSidecarRepositoryOptions);
  read(sessionId: string): Promise<ClaudeSidecarProjection>;
  /** Hand `take` the projection and the count it stands at, in one step. After
   *  `read` settles, a change can come first: the count then includes a change
   *  that the projection does not have. */
  readAt<T>(sessionId: string, take: (projection: ClaudeSidecarProjection, seq: number) => T): Promise<T>;
  /** Names the counts of one session. A count is valid only with its origin. */
  origin(sessionId: string): string;
  /** The turns whose rows changed after the count `seq`, dropped ones included. */
  changedTurns(sessionId: string, seq: number): number[];
  /** Observe accepted changes for one session; returns the unsubscriber. */
  subscribe(sessionId: string, listener: (delta: ClaudeSidecarNotification) => void): () => void;
  /** Record streaming assistant prose without touching the disk on the hot
   *  path: subscribers are notified synchronously (as an append when the
   *  redacted text grows in place) and persistence is coalesced. */
  appendTranscriptText(sessionId: string, value: {
    turn: number;
    step: number;
    ordinal: number;
    text: string;
    renderer?: ClaudeRenderMode;
    answer?: true;
  }): void;
  /** Persist any pending streaming transcript now (segment close, turn end). */
  flushTranscriptText(sessionId: string): Promise<void>;
  /** Settles when every row handed over so far is on disk or was refused. */
  drain(): Promise<void>;
  /** Write no more. A write that waits for its turn or for another Host's
   *  lock is refused, like every later one, and the one on its way to disk
   *  ends first. Whoever writes these files next then meets none of them. */
  close(): Promise<void>;
  /** How many notifications this session has published. */
  sequence(sessionId: string): number;
  /** Restate where the stream stands without changing anything.
   *
   *  A reader detects a lost delta from the hole the NEXT one leaves, which
   *  never comes when the lost delta was the last of a turn -- exactly the
   *  case that leaves a finished tool group pulsing forever. Called at turn
   *  settlement, this gives that reader the one line it needs to disagree. */
  checkpoint(sessionId: string): void;
  writeBinding(sessionId: string, value: Omit<ClaudeSessionBoundEvent, 'sdkVersion'> & {
    sdkVersion?: string;
  }): Promise<ClaudeSidecarProjection>;
  appendActivity(sessionId: string, value: ClaudeActivityInput & {
    turn: number;
    step: number;
    ordinal: number;
  }, timing?: HandoffTiming): Promise<ClaudeSidecarProjection>;
  /** Keep which DSH messages a Claude session has. */
  writeReceived(sessionId: string, claudeSessionId: string, messageIds: readonly string[]): Promise<ClaudeSidecarProjection>;
  /** Record the mode the selector picked. No delta: the projection carries
   *  it as metadata, which the carrier refreshes on its own cadence. */
  writePermissionMode(sessionId: string, mode: ClaudePermissionMode): Promise<ClaudeSidecarProjection>;
  /** Offer (or, with undefined, withdraw) the next-prompt suggestion. A write
   *  that changes nothing is skipped, so clearing at every turn start is free. */
  writePromptSuggestion(sessionId: string, value: string | undefined, timing?: HandoffTiming): Promise<ClaudeSidecarProjection>;
  writeTasks(sessionId: string, value: readonly ClaudeTaskInfo[]): Promise<ClaudeSidecarProjection>;
  /** Land one planned rewind: hidden ranges, surviving anchors, and the fork
   *  target the next Claude spawn consumes.
   *
   *  `droppedFromTurn` also drops the discarded turns' activity. The hidden
   *  ranges are surface seqs and activity records carry none, so a reader that
   *  works in turns — the plan panel, the task board — has nothing to filter
   *  on and would go on showing a plan the session no longer contains. This
   *  projection is rebuildable from the session log, so trimming it is not
   *  losing anything the log still holds. */
  writeRewind(sessionId: string, value: ClaudeRewindState, droppedFromTurn?: number): Promise<ClaudeSidecarProjection>;
  /** Remember where Claude's chain ended for one completed DSH turn. */
  recordRewindAnchor(sessionId: string, turn: number, uuid: string): Promise<ClaudeSidecarProjection>;
  /** Remember the working tree one DSH turn was admitted against. */
  recordRewindSnapshot(sessionId: string, turn: number, tree: string): Promise<ClaudeSidecarProjection>;
  /** Disarm the fork target once a Claude process has resumed at it, so a
   *  later respawn continues the rewound session instead of re-truncating it. */
  clearRewindPending(sessionId: string): Promise<ClaudeSidecarProjection>;
  importLegacy(sessionId: string, events: readonly SessionEvent[]): Promise<ClaudeSidecarProjection>;
  /** Whether this plugin keeps a record for the session: Claude Code ran it
   *  at least once. Read without loading the record. */
  hasRecord(sessionId: string): boolean;
}
//#endregion
//#region src/native-tool-rows.d.ts
/** One block of Claude's prose or thinking, in the order Claude wrote it. */
interface ProseBlock {
  readonly type: 'text' | 'reasoning';
  readonly text: string;
}
/** What the probe found. `ok: false` keeps the plugin drawing the tools. */
interface NativeRowsSupport {
  readonly ok: boolean;
  readonly reason: string;
}
//#endregion
//#region src/native-steps.d.ts
interface StepToolCall {
  /** Claude's tool_use id. */
  readonly id: string;
  /** The Host card name (`bash`, `read`, `edit`). */
  readonly name: string;
  /** JSON text of Claude's input. */
  readonly arguments: string;
}
interface ProxyResult {
  readonly text: string;
  readonly isError: boolean;
}
//#endregion
//#region src/timeline-sync.d.ts
/** Runs one DSH tool for the session; the text is its result. */
type DshToolCall = (name: string, args: Record<string, unknown>) => Promise<{
  readonly isError: boolean;
  readonly text: string;
}>;
//#endregion
//#region src/keeper-spawn.d.ts
interface KeeperLaunch {
  /** Where keeper directories go; one per Claude process. */
  readonly root?: string;
  /** `node` and the keeper entry; defaults to this Node and the keeper next to this file. */
  readonly node?: string;
  readonly entry?: string;
  /** Start the keeper in its own systemd scope. Undefined: when this host can (Linux, root, systemd-run). */
  readonly scope?: boolean;
  readonly log?: (message: string) => void;
  /** Overrides {@link KEEPER_ATTACH_TIMEOUT_MS} and {@link KEEPER_ORPHAN_MS}; for tests. */
  readonly attachTimeoutMs?: number;
  readonly orphanMs?: number;
}
//#endregion
//#region src/host-jobs.d.ts
declare module '@deepseek-ai/dsh-jobs' {
  interface JobKindMap {
    subagent: 'subagent';
    claude: 'claude';
  }
}
type ClaudeHostJobStatus = 'completed' | 'failed' | 'stopped' | 'killed';
/** `bash` is the Host's own kind; `subagent` and `claude` (the rest, such as workflows) are this plugin's. */
type ClaudeHostJobKind = 'bash' | 'subagent' | 'claude';
declare class ClaudeHostJobs {
  #private;
  constructor(registry: () => Pick<JobRegistry, 'start'> | undefined, warn: (message: string) => void);
  /** Register one detached task; `stop` relays the Host's kill to the CLI. */
  started(sessionId: string, taskId: string, kind: ClaudeHostJobKind, label: string, stop: () => Promise<void>): void;
  progress(sessionId: string, taskId: string, line: string): void;
  /** Append lines to a job's own log (a Workflow run has no output file
   *  while it runs). Kept until the job registers if it has not yet. */
  log(sessionId: string, taskId: string, lines: readonly string[]): void;
  /** Lift `<taskId>.output` paths out of a tool result. */
  noteOutput(sessionId: string, output: unknown): void;
  /** The level signal dropped the task; settle it as completed unless the
   *  notification with the real status arrives within the grace period. */
  removed(sessionId: string, taskId: string): void;
  /** A status without the notification that follows it (`task_updated` comes
   *  first): settle after the grace period unless the notification, which
   *  names the output file and the result, arrives first. Settling at once
   *  closed the job before its output was known, and it opened empty. */
  settleSoon(sessionId: string, taskId: string, status: ClaudeHostJobStatus, summary?: string): void;
  settled(sessionId: string, taskId: string, status: ClaudeHostJobStatus, summary?: string, outputFile?: string): void;
  /** The CLI process behind these tasks is gone; nothing will report them. */
  abandon(sessionId: string): void;
}
//#endregion
//#region src/supervisor.d.ts
/** What {@link ClaudeSupervisor.deliverSteering} did with one steered message. */
type ClaudeSteeringOutcome = 'delivered' | 'unavailable' | 'next-turn';
/** The steering entry point this package publishes on the Cordis service named
 *  by `CLAUDE_STEERING_SERVICE`. */
interface ClaudeSteeringService {
  /**
   * Hand one user message to the turn `sessionId` is running.
   * @param sessionId - DSH session id whose Claude preset is running.
   * @param prompt - the message content, already the user's own.
   * @returns `delivered` once the running turn owns it, `unavailable` when there
   *   is no running turn to steer — keep the message for a later turn.
   */
  deliver(sessionId: string, prompt: SDKUserMessage['message']['content']): ClaudeSteeringOutcome;
}
type ClaudeSupervisorState = 'starting' | 'idle' | 'running' | 'interrupting' | 'disconnected' | 'outcome-unknown' | 'disposed';
interface ClaudeSupervisorConfig {
  /** Finds Claude Code. Called for each process start, so a new install or a
   *  changed path needs no Host restart. Rejects with the text that tells the
   *  user what to do. */
  locateExecutable: () => Promise<string>;
  /** The same lookup without the region check, for a Claude that already runs
   *  in a keeper: attaching to it starts nothing. */
  findExecutable?: () => Promise<string>;
  idleTimeoutMs: number;
  maxProcesses: number;
  defaultModel: string;
  /** Which renderer the visible turn is produced for; read per message so a
   *  Settings change lands on the next turn without a Host restart. */
  renderMode?: ClaudeRenderMode;
  /** After this long a blocking Bash call is moved to the background; 0 disables it. */
  foregroundBashBackgroundMs?: number;
  /** How long a scheduled or reattached Claude turn waits for its DSH turn
   *  to open before it runs unshown. Undefined: 120 s. */
  scheduledTurnAdoptionTimeoutMs?: number;
  /** Whether the running Host loads the native tool rows (`probeNativeToolRows`).
   *  Undefined or not ok: the plugin keeps drawing Claude's tools. */
  nativeToolRows?: () => NativeRowsSupport | undefined;
  /** Start Claude through a keeper process outside the Host's service
   *  Read per process start. Undefined: the Host owns it. */
  keeper?: () => KeeperLaunch | undefined;
}
type ClaudeTurnStreamEvent = {
  type: 'text-delta';
  text: string;
} |
/** One settled Claude thinking block, forwarded only for the native
 *  renderer, which draws it as a DSH reasoning block. */
{
  type: 'thinking';
  text: string;
} |
/** Native tool rows: the thinking and prose after the turn's last tool
 *  call, in Claude's order. Earlier segments went to the log as marked
 *  rows the plugin draws between the tool cards. */
{
  type: 'blocks';
  blocks: readonly ProseBlock[];
} |
/** Native tool rows: Claude's prose as it arrives, drawn live in the
 *  step's own block. The segment still settles it (rows or final blocks);
 *  `live-reset` clears the live block once the segment went to the log. */
{
  type: 'live-text';
  text: string;
} |
/** Native tool rows: one settled thinking block, drawn at once in the
 *  step's own message, ahead of the prose that follows it. Claude settles
 *  its thinking before the text starts; held for the final blocks, it
 *  pushed the streamed text out and drew it again below (2026-12-10). */
{
  type: 'live-reasoning';
  text: string;
} |
/** `retracted`: a cut dropped this many characters from the end of the
 *  turn's streamed prose (a retried or refused response). */
{
  type: 'live-reset';
  retracted?: number;
} |
/** The segment broke (a tool call) but kept its prose: a paragraph break. */
{
  type: 'live-break';
} |
/** Claude started its first output of the turn (a thinking, text or tool
 *  block of the main thread), sent once per turn so the Host can see
 *  activity before any block settles. */
{
  type: 'output-started';
  kind: 'thinking' | 'text' | 'tool';
} | {
  type: 'usage';
  usage: ClaudeUsage;
} | {
  type: 'segment-complete';
  text: string;
} |
/** The turn's closing prose, sent under the plugin renderer just before
 *  `complete` so the Host has a final answer to keep outside its fold. */
{
  type: 'answer';
  text: string;
} |
/** `visible`: the turn has no Claude output, so the adapter shows `text`
 *  as its answer. A Host turn with an empty answer is drawn blank. */
{
  type: 'complete';
  text: string;
  visible?: true;
} |
/** Native steps: the proxied calls of one Claude model response. The
 *  adapter ends the DSH step with them as `tool-call` blocks. */
{
  type: 'tool-calls';
  calls: readonly StepToolCall[];
};
type ClaudeThinkingMode = 'off' | 'ultracode' | EffortLevel;
/** One DSH message of a turn, as Claude would read it. */
interface ClaudeTurnInput {
  /** The DSH message id. Without one the input is always sent. */
  readonly id?: string;
  /** The Host's session-auto-resume of a turn a restart cut short. */
  readonly autoResume?: true;
  readonly prompt: SDKUserMessage['message']['content'];
}
interface ClaudeTurnRequest {
  agent: Agent;
  /** A ready prompt, sent as it is (its id is `messageId`). Give this or `inputs`. */
  prompt?: SDKUserMessage['message']['content'];
  /** The turn's DSH messages. After admission, and after a keeper takeover
   *  or adoption restored what the kept Claude holds, the supervisor drops
   *  the ones the Claude session about to run the turn already has, and
   *  then sends the rest, draws a kept turn, or closes. Deciding before
   *  admission missed the restored ids (2026-12-13). */
  inputs?: {
    readonly parts: readonly ClaudeTurnInput[];
    /** Builds the prompt from the parts left to send. Called once, and only
     *  when the turn sends: what it takes along (review comments, runtime
     *  context) then reaches Claude. A turn that sends nothing leaves them. */
    readonly compose: (parts: readonly ClaudeTurnInput[]) => SDKUserMessage['message']['content'];
  };
  model?: string;
  thinkingMode?: ClaudeThinkingMode;
  /** The renderer this turn is produced for, frozen by the caller before the
   *  turn starts. The setting is live, so reading it per record would let a
   *  mid-turn switch stamp one step's records with both renderers -- which the
   *  Client reads as "natively drawn" for the whole step, while the adapter,
   *  which froze its own answer at turn start, streamed nothing natively.
   *  Omitted falls back to the shared config. */
  renderMode?: ClaudeRenderMode;
  signal?: AbortSignal;
  /** The DSH message this turn answers. Lets the supervisor recognise the
   *  follow-up turns it asked the agent for itself. */
  messageId?: string;
  /** Native steps: Claude tool names whose root calls go through the DSH
   *  loop (native-steps.ts). Empty or omitted: every call keeps the rows path. */
  proxiedTools?: ReadonlySet<string>;
}
interface ClaudeSupervisorSnapshot {
  sessionId: string;
  claudeSessionId?: string;
  state: ClaudeSupervisorState;
  cwd: string;
  model: string;
  thinkingMode?: ClaudeThinkingMode;
  lastUsedAt: number;
  /** A turn is running and its Claude lives in a live keeper, so a Host
   *  restart leaves it running and the next Host adopts it. */
  keptTurn?: true;
}
type ClaudeQueryFactory = (params: {
  prompt: AsyncIterable<SDKUserMessage>;
  options: Options;
}) => Query;
declare class ClaudeSupervisor {
  #private;
  /** Lets the plan panel answer a plan's approval with revisions. */
  readonly planFeedback: PlanFeedbackGate;
  constructor(dependencies: {
    runtime: Pick<SubprocessRuntime, 'spawn' | 'resolveExecutable'>;
    /** Asked before a turn sends anything; ends the processes on an
     *  unsupported region (region-gate.ts). */
    regionGate?: Pick<RegionGate, 'ensure' | 'watch'>;
    approval: Pick<ApprovalService, 'request'>;
    userQuestions: Pick<UserQuestionService, 'ask'>;
    config: ClaudeSupervisorConfig;
    queryFactory?: ClaudeQueryFactory;
    runDetached?: <T>(operation: () => T) => T;
    sidecar?: ClaudeSidecarRepository;
    /** The mode a session runs under until it chooses one; absent, the DSH
     *  sandbox alone decides (see permission-mode.ts). */
    defaultPermissionMode?: () => Promise<ClaudePermissionMode | undefined>;
    /** Which access control the session obeys; `native` ignores both the
     *  session's recorded choice and the default and reads the sandbox alone. */
    permissionSelector?: () => Promise<ClaudePermissionSelector>;
    /** Where a process death is reported. The transcript keeps the failure;
     *  this is what makes it findable afterwards. */
    logger?: {
      warn(message: string): void;
    };
    /** Mirror of detached tasks into the Host's background-job list. */
    hostJobs?: ClaudeHostJobs;
    workflowTranscripts?: WorkflowTranscripts;
    /** Resolve an agent across sessions, decoupled from single-process lifecycles. */
    resolveAgent?: (sessionId: string) => Agent | undefined;
    /** Whether the Host itself is shutting down or unloading this plugin.
     *  The Host aborts running turns before it unloads plugins, so this is
     *  what tells that abort from a user's stop. */
    hostStopping?: () => boolean;
    /** Write a session's schedule to disk so a restart can start it again. */
    saveLoop?: (sessionId: string, loop: SavedLoop | undefined) => void;
    /** When an exhausted subscription window starts again (epoch ms), from a
     *  gateway that knows it; undefined when none does. */
    limitResetAt?: () => Promise<number | undefined>;
    /** The DSH tools a session's Claude may call, as an in-process MCP server
     *  (see dsh-tool-bridge.ts); undefined offers none. Built per process. */
    dshTools?: (sessionId: string) => McpSdkServerConfigWithInstance | undefined;
    /** Runs one DSH tool for a session (the Timeline task tree sync). */
    dshToolCall?: (sessionId: string) => DshToolCall | undefined;
    /** Environment a Claude Code process for this CLI model id needs on top of
     *  the Host's own: a gateway model gets the gateway's address and key.
     *  Undefined leaves the process on the Host's environment. */
    processEnv?: (model: string) => Promise<Record<string, string> | undefined>;
  });
  snapshots(): ClaudeSupervisorSnapshot[];
  /** The slash commands for a session.
   *
   *  Each request for a session without a process starts and resumes a CLI.
   *  After a plugin reload every loaded Claude session asks at once, so on
   *  2026-11-25 this started 20 processes in 6 minutes. The catalog depends on
   *  the working folder (project commands and skills), not on the session, so
   *  a session without a process takes the catalog of its folder, and only
   *  the first session of a folder starts a process for it. */
  supportedCommands(agent: Agent, model?: string): Promise<readonly SlashCommand[]>;
  contextWindow(model: string): number | undefined;
  /** Raw `/usage` payload, read over a session's existing process. Only the
   *  idle-time metadata bridge uses this; a user-triggered refresh runs
   *  probePlanUsage instead so it never waits on, or perturbs, a session. */
  planUsage(agent: Agent, model?: string): Promise<unknown>;
  /** Whether a steered message can reach this session's turn right now.
   *
   *  Asked before the caller takes the message out of the agent inbox: a
   *  message removed for a turn that cannot take it would have to be put back,
   *  and a restored message has already lost the insertion that would wake an
   *  idle driver. */
  /** DSH closed `turn` of the session. A Claude turn that still writes into
   *  it (DSH ended it on an error while Claude worked on) stops writing rows
   *  there; Claude itself goes on. */
  dshTurnEnded(sessionId: string, turn: number): void;
  /** Whether `runTurn` would refuse a new turn now: a Claude turn runs,
   *  steerable or not. A stop on its way is no such case, because `runTurn`
   *  waits for it. */
  isBusy(sessionId: string): boolean;
  /** Settles once the turn that is being prepared for this session has given
   *  Claude its prompt, or ended without it. Undefined when there is none. */
  turnPrepared(sessionId: string): Promise<void> | undefined;
  canSteer(sessionId: string): boolean;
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
  adoptKeepers(ensureAgent: (sessionId: string) => Promise<Agent | undefined>, root?: string, retry?: {
    readonly attempts: number;
    readonly delayMs: number;
  }): Promise<void>;
  restoreLoops(saved: ReadonlyMap<string, SavedLoop>, ensureAgent: (sessionId: string) => Promise<Agent | undefined>): Promise<void>;
  /** What this session has scheduled, for the composer's loop indicator. */
  loopView(sessionId: string): ClaudeLoopView | undefined;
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
  deliverSteering(sessionId: string, prompt: SDKUserMessage['message']['content'],
  /** The DSH messages this prompt carries, so a later step does not send them again. */
  messageIds?: readonly string[],
  /** Whether the prompt holds only DSH notices (a subagent finished). */
  notice?: boolean): ClaudeSteeringOutcome;
  /** Whether the Claude this session runs now has the DSH message
   *  `messageId` (steered into a turn, or sent as a turn's prompt), or must
   *  never get it (the label of a scheduled follow-up whose turn ran). */
  wasSteered(sessionId: string, messageId: string): boolean;
  /** Native steps: the Host started the next step of `agent`'s running
   *  turn. Moves the turn's cursor to that step and lets the pump go on.
   *  Returns false when no native-step turn is running for the agent. */
  continueTurn(agent: Agent, signal?: AbortSignal): boolean;
  /** Only the adapter stream that received the calls can claim their answers. */
  proxyResult(agent: Agent, events: AsyncIterable<ClaudeTurnStreamEvent>, toolUseId: string, signal: AbortSignal): Promise<ProxyResult>;
  consumedStep(agent: Agent, events: AsyncIterable<ClaudeTurnStreamEvent>, callIds: readonly string[]): void;
  runTurn(request: ClaudeTurnRequest): Promise<AsyncIterable<ClaudeTurnStreamEvent>>;
  processWait(sessionId: string): ClaudeProcessWait | undefined;
  subscribeProcessWait(listener: (sessionId: string) => void): () => void;
  /** Start Claude for a session whose next message is being written, so that
   *  the start runs while the person types. It takes a free slot only, leaves
   *  a kept Claude to the adoption pass, and gives way to a waiting turn. The
   *  gate is held until the process exists, not until it is ready.
   *  @returns whether a process was started. */
  warm(agent: Agent, model: string, thinkingMode?: ClaudeThinkingMode): Promise<boolean>;
  /** Ask Claude Code a question beside the conversation (`/btw`). It answers
   *  from the context of the session, without tools, also while a turn runs.
   *  Neither the question nor the answer enters the session.
   *  @returns undefined when Claude Code gave no answer. */
  sideQuestion(agent: Agent, model: string, thinkingMode: ClaudeThinkingMode | undefined, question: string, signal: AbortSignal): Promise<string | undefined>;
  limitsChanged(): void;
  disposeSession(sessionId: string, reason?: string): Promise<void>;
  dispose(): Promise<void>;
  /** Move one running root tool call to the background: the terminal's Ctrl+B
   *  for a single call. Claude receives a "running in the background" result
   *  at once and the command joins the Host job list with a stop control. */
  backgroundToolCall(sessionId: string, toolUseId: string): Promise<'moved' | 'not-running' | 'unavailable'>;
}
//#endregion
//#region src/plan-usage.d.ts
/** One utilization window. `label` is only set for server-named model buckets
 *  (e.g. 'Fable'); the fixed windows are translated client-side from `id`. */
interface PlanUsageWindow {
  readonly id: string;
  readonly label?: string;
  readonly utilization?: number;
  readonly resetsAt?: string;
}
interface PlanUsageReport {
  readonly available: boolean;
  readonly subscription?: string;
  readonly windows: readonly PlanUsageWindow[];
  readonly fetchedAt: number;
  readonly message?: string;
}
//#endregion
//#region src/index.d.ts
declare const name = "llm-claude";
declare const inject: string[];
declare function mountClaudeMetadata(ctx: Context, supervisor: ClaudeSupervisor, agent: Agent, model: string, publishCommands?: (commands: readonly ClaudeCommandView[]) => void, resolveCommands?: () => ClaudeAgentCommandService | undefined,
/** The plan windows from a configured gateway; undefined asks the session's CLI. */
readQuotas?: (fetchedAt: number) => Promise<PlanUsageReport | undefined>): (() => Promise<void>) | undefined;
declare function apply(ctx: Context, config: Config): Promise<void>;
/** Whether the Host is stopping or unloading this plugin: a stop signal came,
 *  or this plugin's fiber or an ancestor (the root, at shutdown) is being
 *  disposed (cordis: `uid` null, or state 5, unloading). An agent that is
 *  disposed while all of them stay up is not a stop. */
declare function hostStopping(ctx: Context): boolean;
//#endregion
export { CLAUDE_STEERING_SERVICE, type ClaudeSteeringOutcome, type ClaudeSteeringService, Config, apply, hostStopping, inject, mountClaudeMetadata, name };
//# sourceMappingURL=index.d.mts.map