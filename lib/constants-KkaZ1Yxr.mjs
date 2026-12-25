//#region src/constants.ts
const CLAUDE_CODE_PROVIDER = "claude";
/** Heading the selector prints over the provider's own rows. */
const CLAUDE_CODE_PROVIDER_NAME = "Claude Code";
/** Every other provider route of this package starts with this. A gateway in
*  front of Claude Code lists models of several upstreams, and the selector
*  groups by provider only, so each upstream gets a route of its own
*  (`claude:opencode-go`). */
const CLAUDE_CODE_PROVIDER_PREFIX = `${CLAUDE_CODE_PROVIDER}:`;
/**
* Whether a provider route belongs to this package: `claude` itself, or an id
* that starts with `claude:`. The one test for "this is a Claude Code session,
* selection or message".
* @param id - provider id from a selection, a request header or a message source.
*/
function isClaudeProvider(id) {
	return typeof id === "string" && (id === "claude" || id.startsWith(CLAUDE_CODE_PROVIDER_PREFIX));
}
const CLAUDE_CODE_PRESET_ID = "claude";
const CLAUDE_SESSION_BOUND_EVENT = "claude-code/session-bound";
const CLAUDE_ACTIVITY_EVENT = "claude-code/activity";
const CLAUDE_TASKS_EVENT = "claude-code/tasks";
/** Claude's subagent dispatch tools; rendered as plugin-owned group cards
*  gathering subagent activity instead of native tool cards. */
const TASK_TOOL_NAMES = /* @__PURE__ */ new Set(["Task", "Agent"]);
const SDK_VERSION = "0.3.247";
/** System-message subtypes the CLI streams as progress telemetry rather than
*  lifecycle evidence.
*
*  `thinking_tokens` arrives once per estimated thinking-token chunk — the SDK
*  documents it as "approximate progress for spinners/pills, not the
*  authoritative billed output_tokens" — so one extended-thinking step emits
*  tens of thousands of them. The transcript never draws a plain status row,
*  and each durable row costs a full sidecar rewrite, so these are consumed as
*  progress and kept out of the activity log. */
const CLAUDE_PROGRESS_SUBTYPES = /* @__PURE__ */ new Set(["thinking_tokens"]);
/** Durable status title this package writes for a system subtype. Shared by the
*  writer and by the filter that drops a progress subtype's rows, so the two can
*  never drift apart. */
function claudeStatusTitle(subtype) {
	return `Claude Code ${subtype.replaceAll("_", " ")}`;
}
/** Title prefix this package gives a message type it does not handle yet. Shared
*  by the writer and by the projection prune, so a notice row can be recognized
*  without re-deriving the template. */
const CLAUDE_UNKNOWN_MESSAGE_PREFIX = "Unknown Claude SDK message: ";
/** Cordis service this package publishes so a steered message can reach the
*  turn a Claude session is running. That turn owns the only process that can
*  read it into Claude at the next model step. */
const CLAUDE_STEERING_SERVICE = "claudeSteering";
const CLAUDE_DOCTOR_PATH = "/plugins/dsh-claude/doctor";
const CLAUDE_CLIENT_DIAGNOSTICS_PATH = "/plugins/dsh-claude/client-diagnostics";
const CLAUDE_UPDATE_CHECK_PATH = "/plugins/dsh-claude/update/check";
const CLAUDE_USAGE_PATH = "/plugins/dsh-claude/usage";
const CLAUDE_UPDATE_PATH = "/plugins/dsh-claude/update";
const CLAUDE_PROJECTION_PATH = "/plugins/dsh-claude/projection";
const CLAUDE_GLOBAL_SETTINGS_PATH = "/plugins/dsh-claude/settings/global";
const CLAUDE_REPOSITORY_SETUP_PATH = "/plugins/dsh-claude/repository/setup";
const CLAUDE_REPOSITORY_ACTION_PATH = "/plugins/dsh-claude/repository/action";
const CLAUDE_REVIEW_COMMENT_PATH = "/plugins/dsh-claude/review-comments";
const CLAUDE_REPOSITORY_FEEDBACK_PATH = "/plugins/dsh-claude/repository/feedback";
const CLAUDE_REPOSITORY_FILE_PATH = "/plugins/dsh-claude/repository/file";
const CLAUDE_JIRA_PATH = "/plugins/dsh-claude/jira";
const CLAUDE_ASK_PATH = "/plugins/dsh-claude/ask";
const CLAUDE_REWIND_PATH = "/plugins/dsh-claude/rewind";
const CLAUDE_BACKGROUND_TASK_PATH = "/plugins/dsh-claude/background-task";
const CLAUDE_PERMISSION_MODE_PATH = "/plugins/dsh-claude/permission-mode";
const CLAUDE_SCHEDULED_SEND_PATH = "/plugins/dsh-claude/scheduled-send";
const CLAUDE_HISTORY_PATH = "/plugins/dsh-claude/history";
/** Ask for a recap of a session the owner comes back to (away-summary-routes.ts). */
const CLAUDE_RECAP_PATH = "/plugins/dsh-claude/recap";
/** The person began to write in a session: start its Claude (warm-start-routes.ts). */
const CLAUDE_WARM_PATH = "/plugins/dsh-claude/warm";
/** `/btw`: a question beside the conversation (side-question.ts). */
const CLAUDE_SIDE_QUESTION_PATH = "/plugins/dsh-claude/side-question";
const CLAUDE_PHONE_NOTICE_PATH = "/plugins/dsh-claude/phone-notice";
const CLAUDE_PHONE_NOTICE_TEST_PATH = "/plugins/dsh-claude/phone-notice/test";
/** How long a phone notice waits before it is sent. */
const PHONE_NOTICE_DELAYS = [
	0,
	3e4,
	6e4,
	3e5
];
const PHONE_NOTICE_DEFAULT_DELAY = 6e4;
const PHONE_NOTICE_URL_MAX = 2e3;
/** How long a session must go unattended before a return earns a recap: the
*  Claude Code CLI's own 5 minutes. Shared by the page and the route. */
const AWAY_RECAP_MIN_MS = 3e5;
const CLAUDE_PLAN_FEEDBACK_PATH = "/plugins/dsh-claude/plan/feedback";
/** Title of the transcript row that shows the reviewer's own plan notes; the
*  renderer keys its label on it. */
const PLAN_FEEDBACK_TITLE = "Plan sent back for changes";
const CLAUDE_PROMPTS_PATH = "/plugins/dsh-claude/prompts";
const CLAUDE_PROMPT_NAME_PATH = "/plugins/dsh-claude/prompts/name";
const CLAUDE_PROMPT_REFINE_PATH = "/plugins/dsh-claude/prompts/refine";
/** Which renderer draws Claude's visible output.
*
*  'plugin' keeps the sidecar-backed transcript this package owns (interleaved
*  prose, grouped tool cards, activity rows). 'native' hands the same turn to
*  DSH's own conversation renderer: thinking and prose arrive as reasoning and
*  text blocks, and when the Host passes the load probe, root Claude tools are
*  written as the Host's own tool rows with their announcing message
*  (native-tool-rows.ts), so the Host draws them as its tool cards. Task,
*  Agent, Workflow and AskUserQuestion cards, and rows the Host has no card for, stay
*  plugin-drawn. */
/** The `source` key that marks a native prose row the plugin draws in place,
*  between the Host tool cards (native-tool-rows.ts, client claudeProseDefinition). */
const PROSE_MARK = "dshClaudeProse";
/** The plugin record that carries one prose block, drawn live: the web
*  client holds back the marked assistant rows until a reload. */
const PROSE_RECORD_TYPE = "plugin:dsh-claude/prose";
/** The plugin record written where a plugin-drawn call (Agent, Workflow, …)
*  happened: its card anchors at this record's seq, in call order. */
const CALL_RECORD_TYPE = "plugin:dsh-claude/call";
/** The plugin record that carries one away recap ({ text, fromSeq, toSeq, at }).
*  Not a model message: DSH derives model history from surface messages only,
*  so neither Claude nor a title or Timeline request reads it. */
const RECAP_RECORD_TYPE = "plugin:dsh-claude/recap";
/** The plugin record that says the last waiting message left a queue while DSH
*  went on ({ splice }: the seq of that inbox event). See waiting-messages.ts. */
const QUEUE_DELETE_RECORD_TYPE = "plugin:dsh-claude/queue-delete";
const CLAUDE_RENDER_MODES = ["plugin", "native"];
const DEFAULT_CLAUDE_RENDER_MODE = "native";
function isClaudeRenderMode(value) {
	return value === "plugin" || value === "native";
}
const CLAUDE_PROSE_MODES = ["plain", "enhanced"];
const DEFAULT_CLAUDE_PROSE_MODE = "plain";
function isClaudeProseMode(value) {
	return value === "plain" || value === "enhanced";
}
/** Title of the activity an SDK `api_retry` notice becomes. Shared because the
*  Client folds a run of them into one row and has only the title to go on. */
const API_RETRY_TITLE = "Claude API retry";
const CLAUDE_LINKED_REPOSITORIES_MODES = [
	"auto",
	"hidden",
	"expanded",
	"off"
];
function isClaudeLinkedRepositoriesMode(value) {
	return typeof value === "string" && CLAUDE_LINKED_REPOSITORIES_MODES.includes(value);
}
/** The route of the recap turn (away-summary.ts). The Claude subscription is the
*  default; `opencode-go` is tried first when it is chosen. */
const RECAP_ROUTE_CHOICES = ["claude", "opencode-go"];
/** DSH tools a Claude session may call (`mcp__dsh__<name>`) unless the plugin
*  config names others; the Settings page offers one switch per tool. */
const DEFAULT_BRIDGED_DSH_TOOLS = [
	"sentinel_watch",
	"sentinel_list",
	"sentinel_cancel",
	"timeline_tree",
	"timeline_tasks",
	"timeline_read",
	"timeline_pull",
	"subagent",
	"wait_agent",
	"list_agents",
	"list_subagent_models",
	"send_message"
];
/** Fields read once at start (the executable handshake, provider routes, the
*  gateway model refresh, the keeper choice). A change to one restarts the
*  plugin; the other fields are read at each use and apply to the next session. */
const RESTART_FIELDS = /* @__PURE__ */ new Set([
	"keeper",
	"gatewayUrl",
	"gatewayKeyFile"
]);
//#endregion
export { PROSE_RECORD_TYPE as $, CLAUDE_REPOSITORY_FEEDBACK_PATH as A, CLAUDE_UNKNOWN_MESSAGE_PREFIX as B, CLAUDE_PROMPTS_PATH as C, CLAUDE_RECAP_PATH as D, CLAUDE_PROSE_MODES as E, CLAUDE_SCHEDULED_SEND_PATH as F, DEFAULT_BRIDGED_DSH_TOOLS as G, CLAUDE_UPDATE_PATH as H, CLAUDE_SESSION_BOUND_EVENT as I, PHONE_NOTICE_DEFAULT_DELAY as J, DEFAULT_CLAUDE_PROSE_MODE as K, CLAUDE_SIDE_QUESTION_PATH as L, CLAUDE_REPOSITORY_SETUP_PATH as M, CLAUDE_REVIEW_COMMENT_PATH as N, CLAUDE_RENDER_MODES as O, CLAUDE_REWIND_PATH as P, PROSE_MARK as Q, CLAUDE_STEERING_SERVICE as R, CLAUDE_PROJECTION_PATH as S, CLAUDE_PROMPT_REFINE_PATH as T, CLAUDE_USAGE_PATH as U, CLAUDE_UPDATE_CHECK_PATH as V, CLAUDE_WARM_PATH as W, PHONE_NOTICE_URL_MAX as X, PHONE_NOTICE_DELAYS as Y, PLAN_FEEDBACK_TITLE as Z, CLAUDE_PERMISSION_MODE_PATH as _, CLAUDE_ASK_PATH as a, TASK_TOOL_NAMES as at, CLAUDE_PLAN_FEEDBACK_PATH as b, CLAUDE_CODE_PRESET_ID as c, isClaudeProseMode as ct, CLAUDE_CODE_PROVIDER_PREFIX as d, QUEUE_DELETE_RECORD_TYPE as et, CLAUDE_DOCTOR_PATH as f, CLAUDE_LINKED_REPOSITORIES_MODES as g, CLAUDE_JIRA_PATH as h, CLAUDE_ACTIVITY_EVENT as i, SDK_VERSION as it, CLAUDE_REPOSITORY_FILE_PATH as j, CLAUDE_REPOSITORY_ACTION_PATH as k, CLAUDE_CODE_PROVIDER as l, isClaudeProvider as lt, CLAUDE_HISTORY_PATH as m, AWAY_RECAP_MIN_MS as n, RECAP_ROUTE_CHOICES as nt, CLAUDE_BACKGROUND_TASK_PATH as o, claudeStatusTitle as ot, CLAUDE_GLOBAL_SETTINGS_PATH as p, DEFAULT_CLAUDE_RENDER_MODE as q, CALL_RECORD_TYPE as r, RESTART_FIELDS as rt, CLAUDE_CLIENT_DIAGNOSTICS_PATH as s, isClaudeLinkedRepositoriesMode as st, API_RETRY_TITLE as t, RECAP_RECORD_TYPE as tt, CLAUDE_CODE_PROVIDER_NAME as u, isClaudeRenderMode as ut, CLAUDE_PHONE_NOTICE_PATH as v, CLAUDE_PROMPT_NAME_PATH as w, CLAUDE_PROGRESS_SUBTYPES as x, CLAUDE_PHONE_NOTICE_TEST_PATH as y, CLAUDE_TASKS_EVENT as z };

//# sourceMappingURL=constants-KkaZ1Yxr.mjs.map