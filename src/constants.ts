export const CLAUDE_CODE_PROVIDER = 'claude'
/** Heading the selector prints over the provider's own rows. */
export const CLAUDE_CODE_PROVIDER_NAME = 'Claude Code'
/** Every other provider route of this package starts with this. A gateway in
 *  front of Claude Code lists models of several upstreams, and the selector
 *  groups by provider only, so each upstream gets a route of its own
 *  (`claude:opencode-go`). */
export const CLAUDE_CODE_PROVIDER_PREFIX = `${CLAUDE_CODE_PROVIDER}:`

/**
 * Whether a provider route belongs to this package: `claude` itself, or an id
 * that starts with `claude:`. The one test for "this is a Claude Code session,
 * selection or message".
 * @param id - provider id from a selection, a request header or a message source.
 */
export function isClaudeProvider(id: unknown): id is string {
  return typeof id === 'string' && (id === CLAUDE_CODE_PROVIDER || id.startsWith(CLAUDE_CODE_PROVIDER_PREFIX))
}
export const CLAUDE_CODE_PRESET_ID = 'claude'
/** The preset description cordis.patch.yml publishes. The Host renders a
 *  third-party preset's description verbatim, so the client swaps this exact
 *  text for its own translation (see preset-seat-mark.ts). */
export const CLAUDE_PRESET_DESCRIPTION = 'Use the local Claude Code as the complete agent runtime inside DSH.'
export const CLAUDE_SESSION_BOUND_EVENT = 'claude-code/session-bound'
export const CLAUDE_ACTIVITY_EVENT = 'claude-code/activity'
export const CLAUDE_TASKS_EVENT = 'claude-code/tasks'
/** Claude's subagent dispatch tools; rendered as plugin-owned group cards
 *  gathering subagent activity instead of native tool cards. */
export const TASK_TOOL_NAMES: ReadonlySet<string> = new Set(['Task', 'Agent'])
export const SDK_VERSION = '0.3.247'

/** System-message subtypes the CLI streams as progress telemetry rather than
 *  lifecycle evidence.
 *
 *  `thinking_tokens` arrives once per estimated thinking-token chunk — the SDK
 *  documents it as "approximate progress for spinners/pills, not the
 *  authoritative billed output_tokens" — so one extended-thinking step emits
 *  tens of thousands of them. The transcript never draws a plain status row,
 *  and each durable row costs a full sidecar rewrite, so these are consumed as
 *  progress and kept out of the activity log. */
export const CLAUDE_PROGRESS_SUBTYPES: ReadonlySet<string> = new Set(['thinking_tokens'])

/** Durable status title this package writes for a system subtype. Shared by the
 *  writer and by the filter that drops a progress subtype's rows, so the two can
 *  never drift apart. */
export function claudeStatusTitle(subtype: string): string {
  return `Claude Code ${subtype.replaceAll('_', ' ')}`
}

/** Title prefix this package gives a message type it does not handle yet. Shared
 *  by the writer and by the projection prune, so a notice row can be recognized
 *  without re-deriving the template. */
export const CLAUDE_UNKNOWN_MESSAGE_PREFIX = 'Unknown Claude SDK message: '
/** Cordis service this package publishes so a steered message can reach the
 *  turn a Claude session is running. That turn owns the only process that can
 *  read it into Claude at the next model step. */
export const CLAUDE_STEERING_SERVICE = 'claudeSteering'

/** The name of this package on npm and on DSH's page "Plugins". */
export const PLUGIN_PACKAGE_NAME = 'dsh-claude-link'

export const CLAUDE_DOCTOR_PATH = '/plugins/dsh-claude/doctor'
export const CLAUDE_CLIENT_DIAGNOSTICS_PATH = '/plugins/dsh-claude/client-diagnostics'
export const CLAUDE_USAGE_PATH = '/plugins/dsh-claude/usage'
export const CLAUDE_PROJECTION_PATH = '/plugins/dsh-claude/projection'
export const CLAUDE_GLOBAL_SETTINGS_PATH = '/plugins/dsh-claude/settings/global'
export const CLAUDE_REPOSITORY_SETUP_PATH = '/plugins/dsh-claude/repository/setup'
export const CLAUDE_REPOSITORY_ACTION_PATH = '/plugins/dsh-claude/repository/action'
export const CLAUDE_REVIEW_COMMENT_PATH = '/plugins/dsh-claude/review-comments'
export const CLAUDE_REPOSITORY_FEEDBACK_PATH = '/plugins/dsh-claude/repository/feedback'
export const CLAUDE_REPOSITORY_FILE_PATH = '/plugins/dsh-claude/repository/file'
export const CLAUDE_JIRA_PATH = '/plugins/dsh-claude/jira'
export const CLAUDE_ASK_PATH = '/plugins/dsh-claude/ask'
export const CLAUDE_REWIND_PATH = '/plugins/dsh-claude/rewind'
export const CLAUDE_BACKGROUND_TASK_PATH = '/plugins/dsh-claude/background-task'
export const CLAUDE_PERMISSION_MODE_PATH = '/plugins/dsh-claude/permission-mode'
export const CLAUDE_SCHEDULED_SEND_PATH = '/plugins/dsh-claude/scheduled-send'
export const CLAUDE_HISTORY_PATH = '/plugins/dsh-claude/history'
/** Roughly how many rows one history request answers with, at most. */
export const PROJECTION_HISTORY_CHUNK = 800
/** Rows filed late, into a step that is over, start here, clear of its own ordinals. */
export const LATE_ORDINAL_BASE = 1_000_000
/** Ask for a recap of a session the owner comes back to (away-summary-routes.ts). */
export const CLAUDE_RECAP_PATH = '/plugins/dsh-claude/recap'
/** The person began to write in a session: start its Claude (warm-start-routes.ts). */
export const CLAUDE_WARM_PATH = '/plugins/dsh-claude/warm'
/** `/btw`: a question beside the conversation (side-question.ts). */
export const CLAUDE_SIDE_QUESTION_PATH = '/plugins/dsh-claude/side-question'
export const CLAUDE_PHONE_NOTICE_PATH = '/plugins/dsh-claude/phone-notice'
export const CLAUDE_PHONE_NOTICE_TEST_PATH = '/plugins/dsh-claude/phone-notice/test'

/** What a session waits on: a turn end or an ask. */
export type SessionNoticeEvent = 'finished' | 'failed' | 'permission' | 'question'

/** How long a phone notice waits before it is sent. */
export const PHONE_NOTICE_DELAYS = [0, 30_000, 60_000, 300_000] as const
export type PhoneNoticeDelay = typeof PHONE_NOTICE_DELAYS[number]
export const PHONE_NOTICE_DEFAULT_DELAY: PhoneNoticeDelay = 60_000
export const PHONE_NOTICE_URL_MAX = 2_000

/** What the page is told about the saved webhook: never the address itself. */
export interface PhoneNoticeStatus {
  readonly configured: boolean
  readonly host?: string
  readonly delayMs: PhoneNoticeDelay
  readonly withTitle: boolean
}

/** What the receiver answered to a test notice: `HTTP 404`, `timeout`, an error code. */
export interface PhoneNoticeResult {
  readonly ok: boolean
  readonly detail: string
}
/** How long a session must go unattended before a return earns a recap: the
 *  Claude Code CLI's own 5 minutes. Shared by the page and the route. */
export const AWAY_RECAP_MIN_MS = 300_000
/** How many other checkouts a session's projection may list. One number for
 *  both sides: the Host once sent up to 12 while the page accepted 8 and threw
 *  the whole snapshot away over the ninth, leaving the session blank. */
export const MAX_EXTRA_REPOSITORIES = 12
export const CLAUDE_PLAN_FEEDBACK_PATH = '/plugins/dsh-claude/plan/feedback'
/** Title of the transcript row that shows the reviewer's own plan notes; the
 *  renderer keys its label on it. */
export const PLAN_FEEDBACK_TITLE = 'Plan sent back for changes'
export const CLAUDE_PROMPTS_PATH = '/plugins/dsh-claude/prompts'
export const CLAUDE_PROMPT_NAME_PATH = '/plugins/dsh-claude/prompts/name'
export const CLAUDE_PROMPT_REFINE_PATH = '/plugins/dsh-claude/prompts/refine'

/** Live only, while the process limit blocks a turn. */
export interface ClaudeProcessWait {
  readonly busy: number
  readonly limit: number
}

/** Which renderer draws Claude's visible output.
 *
 *  'plugin' keeps the sidecar-backed transcript this package owns (interleaved
 *  prose, grouped tool cards, activity rows). 'native' hands the same turn to
 *  DSH's own conversation renderer: thinking and prose arrive as reasoning and
 *  text blocks, and when the Host passes the load probe, root Claude tools are
 *  written as the Host's own tool rows with their announcing message
 *  (native-tool-rows.ts), so the Host draws them as its tool cards. Task,
 *  Agent and Workflow cards, and rows the Host has no card for, stay
 *  plugin-drawn. */
/** The `source` key that marks a native prose row the plugin draws in place,
 *  between the Host tool cards (native-tool-rows.ts, client claudeProseDefinition). */
export const PROSE_MARK = 'dshClaudeProse'
/** The plugin record that carries one prose block, drawn live: the web
 *  client holds back the marked assistant rows until a reload. */
export const PROSE_RECORD_TYPE = 'plugin:dsh-claude/prose'
/** The plugin record written where a plugin-drawn call (Agent, Workflow, …)
 *  happened: its card anchors at this record's seq, in call order. */
export const CALL_RECORD_TYPE = 'plugin:dsh-claude/call'
/** The plugin record that carries one away recap ({ text, fromSeq, toSeq, at }).
 *  Not a model message: DSH derives model history from surface messages only,
 *  so neither Claude nor a title or Timeline request reads it. */
export const RECAP_RECORD_TYPE = 'plugin:dsh-claude/recap'
/** The plugin record that says the last waiting message left a queue while DSH
 *  went on ({ splice }: the seq of that inbox event). See waiting-messages.ts. */
export const QUEUE_DELETE_RECORD_TYPE = 'plugin:dsh-claude/queue-delete'

export type ClaudeRenderMode = 'plugin' | 'native'
export const CLAUDE_RENDER_MODES = ['plugin', 'native'] as const
export const DEFAULT_CLAUDE_RENDER_MODE: ClaudeRenderMode = 'native'

export function isClaudeRenderMode(value: unknown): value is ClaudeRenderMode {
  return value === 'plugin' || value === 'native'
}

/** How this package paints the PROSE of a Claude answer.
 *
 *  'plain' is Claude's own presentation: body text in the Host's text colour,
 *  colour reserved for code. 'enhanced' gives headings, emphasis, list markers,
 *  quotes and links their own hues and darkens the code surface — the way a
 *  Markdown-highlighting editor shows a document rather than the way Claude
 *  desktop shows an answer. It is opt-in because it deliberately breaks the
 *  parity the rest of `markdown-theme.ts` exists to hold.
 *
 *  Both renderers use the prose palette. Only the plugin wrapper changes
 *  the code block surface. */
export type ClaudeProseMode = 'plain' | 'enhanced'
export const CLAUDE_PROSE_MODES = ['plain', 'enhanced'] as const
export const DEFAULT_CLAUDE_PROSE_MODE: ClaudeProseMode = 'plain'

export function isClaudeProseMode(value: unknown): value is ClaudeProseMode {
  return value === 'plain' || value === 'enhanced'
}

/** Title of the activity an SDK `api_retry` notice becomes. Shared because the
 *  Client folds a run of them into one row and has only the title to go on. */
export const API_RETRY_TITLE = 'Claude API retry'

/** How the git dock above the composer starts out. It is always one line
 *  (the session's checkout, a chip per other checkout it changed, the loop
 *  countdown) that opens a panel with every row in full.
 *
 *  'auto' starts closed; 'hidden' leaves the other checkouts out;
 *  'expanded' starts with the panel open; 'off' shows no line and no panel. */
export type ClaudeLinkedRepositoriesMode = 'auto' | 'hidden' | 'expanded' | 'off'
export const CLAUDE_LINKED_REPOSITORIES_MODES = ['auto', 'hidden', 'expanded', 'off'] as const
/** Off by default. */
export const DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE: ClaudeLinkedRepositoriesMode = 'off'

export function isClaudeLinkedRepositoriesMode(value: unknown): value is ClaudeLinkedRepositoriesMode {
  return typeof value === 'string' && (CLAUDE_LINKED_REPOSITORIES_MODES as readonly string[]).includes(value)
}

/** The route of the recap turn (away-summary.ts). The Claude subscription is the
 *  default; `opencode-go` is tried first when it is chosen. */
export const RECAP_ROUTE_CHOICES = ['claude', 'opencode-go'] as const
export type RecapRouteChoice = (typeof RECAP_ROUTE_CHOICES)[number]

/** DSH tools a Claude session may call (`mcp__dsh__<name>`) unless the plugin
 *  config names others; the Settings page offers one switch per tool. */
export const DEFAULT_BRIDGED_DSH_TOOLS: readonly string[] = [
  'sentinel_watch', 'sentinel_list', 'sentinel_cancel', 'timeline_tree', 'timeline_tasks',
  // Read the plan back: the turn-start runtime context is a snapshot only.
  'timeline_read', 'timeline_pull',
  // DSH delegation (the preset loads it, cordis.patch.yml): children on DSH
  // models, shown in the agent team panel.
  'subagent', 'wait_agent', 'list_agents', 'list_subagent_models', 'send_message',
]

/** Fields read once at start (the executable handshake, provider routes, the
 *  gateway model refresh, the keeper choice). A change to one restarts the
 *  plugin; the other fields are read at each use and apply to the next session. */
export const RESTART_FIELDS: ReadonlySet<string> = new Set(['keeper', 'gatewayUrl', 'gatewayKeyFile'])
