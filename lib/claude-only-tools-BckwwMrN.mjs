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
const CLAUDE_ACTIVITY_EVENT = "claude-code/activity";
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
const CLAUDE_USAGE_PATH = "/plugins/dsh-claude/usage";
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
/** Rows filed late, into a step that is over, start here, clear of its own ordinals. */
const LATE_ORDINAL_BASE = 1e6;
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
*  Agent and Workflow cards, and rows the Host has no card for, stay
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
//#region src/file-edit.ts
/** A field of a tool's input that holds text. */
function inputString(input, key) {
	const value = input?.[key];
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
/** Text that a call puts in a file. Empty text counts: it only removes. */
function writtenText(value) {
	return typeof value === "string" ? value : void 0;
}
function lineCount(text) {
	return text.length === 0 ? 0 : text.split(/\r?\n/u).length;
}
/** What an Edit, MultiEdit or Write call replaces, read from its input. */
function editDiffs(toolName, input) {
	const path = inputString(input, "file_path");
	if (path === void 0) return void 0;
	if (toolName === "MultiEdit" && Array.isArray(input?.edits)) {
		const diffs = input.edits.flatMap((edit) => {
			if (edit === null || typeof edit !== "object" || Array.isArray(edit)) return [];
			const item = edit;
			const newText = writtenText(item.new_string);
			if (newText === void 0) return [];
			return [{
				path,
				oldText: inputString(item, "old_string") ?? null,
				newText
			}];
		});
		return diffs.length === 0 ? void 0 : diffs;
	}
	if (toolName === "Edit") {
		const newText = writtenText(input?.new_string);
		return newText === void 0 ? void 0 : [{
			path,
			oldText: inputString(input, "old_string") ?? null,
			newText
		}];
	}
	if (toolName === "Write") {
		const content = writtenText(input?.content);
		return content === void 0 ? void 0 : [{
			path,
			oldText: null,
			newText: content
		}];
	}
}
/** What a call changes on disk, read from its whole input. A NotebookEdit input
*  has only the new cell source, so it adds lines and removes none. Undefined
*  for a call that edits no file. */
function fileEdit(toolName, value) {
	if (toolName === void 0 || value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
	const input = value;
	if (toolName === "NotebookEdit") {
		const path = inputString(input, "notebook_path");
		if (path === void 0) return void 0;
		return {
			path,
			added: input.edit_mode === "delete" ? 0 : lineCount(inputString(input, "new_source") ?? ""),
			removed: 0
		};
	}
	const diffs = editDiffs(toolName, input);
	const path = diffs?.[0]?.path;
	if (diffs === void 0 || path === void 0) return void 0;
	return {
		path,
		added: diffs.reduce((total, diff) => total + lineCount(diff.newText), 0),
		removed: diffs.reduce((total, diff) => total + lineCount(diff.oldText ?? ""), 0)
	};
}
//#endregion
//#region src/events.ts
const HANDOFF_FIELDS = [
	"hostLeadMs",
	"admissionMs",
	"prepareMs",
	"readMs",
	"suggestionMs",
	"snapshotMs",
	"statusMs",
	"composeMs",
	"submitMs",
	"historyVerifyMs",
	"sdkWriteMs",
	"keeperWriteMs",
	"firstFrameMs",
	"firstBlockMs",
	"firstTextMs",
	"initialReadMs",
	"legacyImportMs",
	"initialPermissionMs",
	"processEnvMs",
	"queryCreateMs",
	"initSentMs",
	"initRoundTripMs",
	"initWaitMs",
	"initReadyMs",
	"permissionReadMs",
	"permissionResolveMs",
	"permissionSwitchMs",
	"stateQueueMs",
	"stateCheckMs",
	"historyReadMs",
	"historyHashMs",
	"historyRotateMs",
	"headPublishMs",
	"suggestionVerifyMs",
	"suggestionPublishMs",
	"loopLagMaxMs",
	"loopLagAtMs"
];
const SECRET_KEY = /(?:^|[_-])(password|passwd|secret|token|api[_-]?key|authorization|credential|private[_-]?key|session[_-]?key|env|environ|environment)(?:$|[_-])/i;
const MAX_SUMMARY_CHARS = 1e3;
/** A reasoning block gets its own, larger bound.
*
*  The generic budget is a row's summary: a line describing a tool. Thinking is
*  the one summary a reader reads as prose, and at 1,000 characters the median
*  row was exactly at the cap, so more than half of what Claude reasoned was a
*  fragment that stopped mid-sentence. The bound still exists (a step can think
*  for tens of thousands of characters, and this is a durable document), just
*  wide enough to hold a thought. */
const MAX_THINKING_CHARS = 4e3;
const MAX_DETAIL_CHARS = 4e3;
/** The bound for a row nothing draws.
*  A subagent's own tool calls and results are mirrored into the parent
*  projection only to keep the agent-group card's step count honest; the card
*  draws the call's name and the result's status, never the payload. */
const MAX_TELEMETRY_DETAIL_CHARS = 512;
const MAX_TRANSCRIPT_TEXT_CHARS = 64e3;
const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 40;
const MAX_OBJECT_KEYS = 60;
const REDACTED = "[REDACTED]";
const TRUNCATED = "…[truncated]";
const SECRET_ASSIGNMENT = /((?:password|passwd|secret|token|api[_-]?key|authorization|credential|private[_-]?key|session[_-]?key)\s*(?:=|:)\s*)(?:"[^"]*"|'[^']*'|[^\s,;&]+)/giu;
const BEARER_TOKEN = /(\bbearer\s+)[A-Za-z0-9._~+/=-]+/giu;
const PREFIXED_TOKEN = /\b(?:sk-(?:ant-|proj-)?|xox[baprs]-|ghp_|github_pat_)[A-Za-z0-9_-]{8,}/giu;
const JWT_CANDIDATE = /\beyJ[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b)?/gu;
/**
* The scheme is bounded on purpose. Unbounded, this pattern is quadratic on any
* long unbroken run that is not a URL: at every offset the greedy scheme run
* scans to the end of the string before failing to find `://`, so redacting a
* 70 kB token took 8 seconds and stalled whatever was normalizing it. No real
* scheme comes close to 32 characters, and the bounded run matches every
* userinfo URL the unbounded one did.
*/
const URL_USERINFO = /([a-z][a-z0-9+.-]{0,31}:\/\/[^:\s/@]+:)[^@\s/]+@/giu;
const URL_SECRET_PARAM = /([?&](?:password|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token)=)[^&#\s]+/giu;
function boundText(value, maxChars) {
	if (value.length <= maxChars) return value;
	return `${value.slice(0, Math.max(0, maxChars - 12))}${TRUNCATED}`;
}
function redactText(value, maxChars = MAX_DETAIL_CHARS) {
	return boundText(value.replace(JWT_CANDIDATE, (match, suffix) => suffix ? REDACTED : match).replace(PREFIXED_TOKEN, REDACTED).replace(BEARER_TOKEN, `$1${REDACTED}`).replace(URL_USERINFO, `$1${REDACTED}@`).replace(URL_SECRET_PARAM, `$1${REDACTED}`).replace(SECRET_ASSIGNMENT, `$1${REDACTED}`), maxChars);
}
const DETAIL_LIMITS = {
	chars: MAX_DETAIL_CHARS,
	items: MAX_ARRAY_ITEMS,
	keys: MAX_OBJECT_KEYS
};
const NO_LIMITS = {
	chars: Infinity,
	items: Infinity,
	keys: Infinity
};
function redactValue(value, limits = DETAIL_LIMITS, depth = 0, seen = /* @__PURE__ */ new WeakSet()) {
	if (depth > MAX_DEPTH) return "[max-depth]";
	if (value === null || typeof value === "boolean" || typeof value === "number") return value;
	if (typeof value === "string") return redactText(value, limits.chars);
	if (typeof value === "bigint") return value.toString();
	if (typeof value === "undefined") return null;
	if (typeof value === "function" || typeof value === "symbol") return `[${typeof value}]`;
	if (value instanceof Error) return {
		name: value.name,
		message: redactText(value.message, MAX_SUMMARY_CHARS)
	};
	if (typeof value !== "object") return String(value);
	if (seen.has(value)) return "[circular]";
	seen.add(value);
	try {
		if (Array.isArray(value)) {
			const items = value.slice(0, limits.items).map((item) => redactValue(item, limits, depth + 1, seen));
			if (value.length > limits.items) items.push(`[${value.length - limits.items} more items]`);
			return items;
		}
		const result = {};
		const entries = Object.entries(value);
		for (const [key, item] of entries.slice(0, limits.keys)) result[key] = SECRET_KEY.test(key) ? REDACTED : redactValue(item, limits, depth + 1, seen);
		if (entries.length > limits.keys) result.__truncatedKeys = entries.length - limits.keys;
		return result;
	} finally {
		seen.delete(value);
	}
}
function safeDetail(value, maxChars = MAX_DETAIL_CHARS) {
	if (value === void 0) return void 0;
	const redacted = redactValue(value);
	if (typeof redacted === "string") return boundText(redacted, maxChars);
	return boundJson(redacted, maxChars);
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
function boundJson(value, maxChars) {
	let text = JSON.stringify(value);
	if (text.length <= maxChars || typeof value !== "object" || value === null || Array.isArray(value)) return boundText(text, maxChars);
	const fields = { ...value };
	while (text.length > maxChars) {
		let longest;
		for (const [key, item] of Object.entries(fields)) if (typeof item === "string" && item.length > 12 && (longest === void 0 || item.length > fields[longest].length)) longest = key;
		if (longest === void 0) {
			for (let limit = Math.floor(maxChars / 2); limit >= 12; limit = Math.floor(limit / 2)) {
				const shorter = JSON.stringify(fields, (_key, item) => typeof item === "string" ? boundText(item, limit) : item);
				if (shorter.length <= maxChars) return shorter;
			}
			return boundText(text, maxChars);
		}
		const item = fields[longest];
		fields[longest] = boundText(item, Math.max(12, item.length - (text.length - maxChars)));
		text = JSON.stringify(fields);
	}
	return text;
}
function detailBudgetFor(activity) {
	return activity.parentToolUseId !== void 0 ? MAX_TELEMETRY_DETAIL_CHARS : MAX_DETAIL_CHARS;
}
function normalizeActivity(activity) {
	const normalized = {
		turn: activity.turn,
		step: activity.step,
		ordinal: activity.ordinal,
		kind: activity.kind
	};
	if (activity.phase !== void 0) normalized.phase = activity.phase;
	if (activity.taskId !== void 0) normalized.taskId = redactText(activity.taskId, 128);
	if (activity.toolUseId !== void 0) normalized.toolUseId = redactText(activity.toolUseId, 256);
	if (activity.parentToolUseId !== void 0) normalized.parentToolUseId = redactText(activity.parentToolUseId, 256);
	if (activity.toolName !== void 0) normalized.toolName = redactText(activity.toolName, 256);
	if (activity.title !== void 0) normalized.title = redactText(activity.title, MAX_SUMMARY_CHARS);
	if (activity.summary !== void 0) normalized.summary = redactText(typeof activity.summary === "string" ? activity.summary : safeDetail(activity.summary) ?? "", activity.kind === "thinking" || activity.kind === "steering" ? MAX_THINKING_CHARS : MAX_SUMMARY_CHARS);
	const detail = safeDetail(activity.detail, detailBudgetFor(activity));
	if (detail !== void 0) normalized.detail = detail;
	const edit = activity.edit ?? (activity.kind === "tool-call" ? fileEdit(activity.toolName, activity.detail) : void 0);
	if (edit !== void 0) normalized.edit = {
		path: redactText(String(edit.path), MAX_SUMMARY_CHARS),
		added: nonNegativeInteger(edit.added),
		removed: nonNegativeInteger(edit.removed)
	};
	if (activity.text !== void 0) normalized.text = redactText(activity.text, MAX_TRANSCRIPT_TEXT_CHARS);
	if (activity.isError !== void 0) normalized.isError = activity.isError;
	if (activity.usage !== void 0) {
		const { handoff, ...usage } = activity.usage ?? {};
		normalized.usage = usage;
		if (handoff && typeof handoff === "object" && !Array.isArray(handoff)) {
			const durations = {};
			for (const name of HANDOFF_FIELDS) {
				const ms = handoff[name];
				if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0 && ms <= Number.MAX_SAFE_INTEGER) durations[name] = Math.round(ms);
			}
			if (Object.keys(durations).length) normalized.usage.handoff = durations;
		}
	}
	if (isClaudeRenderMode(activity.renderer)) normalized.renderer = activity.renderer;
	if (activity.answer === true) normalized.answer = true;
	if (activity.anchored === true) normalized.anchored = true;
	if (typeof activity.at === "number" && Number.isFinite(activity.at) && activity.at > 0) normalized.at = Math.floor(activity.at);
	return normalized;
}
function nonNegativeInteger(value) {
	return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}
/** The parent call id the plugin gives a Workflow agent's rows. The CLI
*  streams nothing of a workflow agent's own work; the plugin reads it from
*  the agent's transcript and files it under this key, which no real call
*  has, so the teammate tab reads it the way it reads an Agent call's rows. */
const WORKFLOW_AGENT_PARENT_PREFIX = "workflow-agent:";
function workflowAgentParent(agentId) {
	return `${WORKFLOW_AGENT_PARENT_PREFIX}${agentId}`;
}
function isWorkflowAgentParent(parentToolUseId) {
	return parentToolUseId?.startsWith(WORKFLOW_AGENT_PARENT_PREFIX) === true;
}
/** The mark for an agent's state, as the card and the job log show it. */
function workflowGlyph(state) {
	if (state === "done" || state === "completed") return "✓";
	if (state === "failed" || state === "error" || state === "killed" || state === "cancelled") return "×";
	return "●";
}
/** One log line per agent that is new or whose mark changed since
*  `previous`. By mark, not raw state: `start` to `running` would repeat
*  the same line. */
function workflowLogLines(previous, next) {
	const before = new Map((previous?.agents ?? []).map((agent) => [agent.index, workflowGlyph(agent.state)]));
	const titles = new Map(next.phases.map((phase) => [phase.index, phase.title]));
	return next.agents.filter((agent) => before.get(agent.index) !== workflowGlyph(agent.state)).map((agent) => {
		const phase = agent.phaseIndex === void 0 ? void 0 : titles.get(agent.phaseIndex);
		const model = agent.model?.replace(/^auto\//u, "");
		return `${workflowGlyph(agent.state)} ${phase === void 0 ? "" : `${phase} / `}${agent.label}${model === void 0 ? "" : ` · ${model}`}`;
	});
}
/** The job list's progress line: the newest phase with agents, and how many are done. */
function workflowProgressLine(progress) {
	if (progress.agents.length === 0) return void 0;
	const done = progress.agents.filter((agent) => workflowGlyph(agent.state) !== "●").length;
	const newest = Math.max(...progress.agents.map((agent) => agent.phaseIndex ?? -1));
	const phase = progress.phases.find((item) => item.index === newest)?.title;
	return `${phase === void 0 ? "" : `${phase} · `}${String(done)}/${String(progress.agents.length)}`;
}
const MAX_WORKFLOW_PHASES = 50;
const MAX_WORKFLOW_AGENTS = 300;
const MAX_WORKFLOW_LABEL_CHARS = 160;
/** The final result a settled Workflow card shows, cut to this length. */
const MAX_WORKFLOW_RESULT_CHARS = 2e4;
function finiteCount(value) {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : void 0;
}
function shortText(value, max) {
	return typeof value === "string" && value.length > 0 ? redactText(value, max) : void 0;
}
/** A progress list as this plugin stores it (`{ phases, agents }`), back in
*  the CLI's list form, so a stored board is checked by the same reader. */
function storedWorkflowList(value) {
	if (value === null || typeof value !== "object") return void 0;
	const { phases, agents } = value;
	if (!Array.isArray(phases) || !Array.isArray(agents)) return void 0;
	return [...phases.map((phase) => ({
		type: "workflow_phase",
		...phase
	})), ...agents.map((agent) => ({
		type: "workflow_agent",
		...agent
	}))];
}
/** Read the CLI's `workflow_progress` list (not in the SDK's types, so read
*  defensively). Undefined when it is absent or has nothing usable. */
function workflowProgressOf(value) {
	const list = Array.isArray(value) ? value : storedWorkflowList(value);
	if (list === void 0) return void 0;
	const phases = [];
	const agents = [];
	for (const item of list) {
		if (item === null || typeof item !== "object") continue;
		const entry = item;
		const index = finiteCount(entry.index);
		if (index === void 0) continue;
		if (entry.type === "workflow_phase" && phases.length < MAX_WORKFLOW_PHASES) {
			const title = shortText(entry.title, MAX_WORKFLOW_LABEL_CHARS);
			if (title !== void 0) phases.push({
				index,
				title
			});
		} else if (entry.type === "workflow_agent" && agents.length < MAX_WORKFLOW_AGENTS) {
			const phaseIndex = finiteCount(entry.phaseIndex);
			const model = shortText(entry.model, 64);
			const lastToolName = shortText(entry.lastToolName, 64);
			const tokens = finiteCount(entry.tokens);
			const toolCalls = finiteCount(entry.toolCalls);
			const agentId = shortText(entry.agentId, 64);
			agents.push({
				index,
				label: shortText(entry.label, MAX_WORKFLOW_LABEL_CHARS) ?? `agent ${String(index)}`,
				state: shortText(entry.state, 32) ?? "running",
				...phaseIndex === void 0 ? {} : { phaseIndex },
				...model === void 0 ? {} : { model },
				...lastToolName === void 0 ? {} : { lastToolName },
				...tokens === void 0 ? {} : { tokens },
				...toolCalls === void 0 ? {} : { toolCalls },
				...agentId === void 0 ? {} : { agentId }
			});
		}
	}
	if (phases.length === 0 && agents.length === 0) return void 0;
	return {
		phases,
		agents
	};
}
const MAX_TASKS_PER_SNAPSHOT = 50;
const MAX_TASK_TEXT_CHARS = 300;
const TASK_STATUSES = /* @__PURE__ */ new Set([
	"running",
	"completed",
	"failed",
	"stopped",
	"killed"
]);
function normalizeTaskUsage(input) {
	if (input === void 0) return void 0;
	const usage = {};
	if (input.totalTokens !== void 0) usage.totalTokens = nonNegativeInteger(input.totalTokens);
	if (input.toolUses !== void 0) usage.toolUses = nonNegativeInteger(input.toolUses);
	if (input.durationMs !== void 0) usage.durationMs = nonNegativeInteger(input.durationMs);
	return Object.keys(usage).length === 0 ? void 0 : usage;
}
/** The tasks a snapshot keeps, in their order: the newest Workflow runs, then
*  the newest other tasks up to the cap. */
function keptTasks(tasks) {
	if (tasks.length <= MAX_TASKS_PER_SNAPSHOT) return tasks;
	const indexed = tasks.map((task, index) => ({
		task,
		index
	}));
	const workflows = indexed.filter((item) => item.task.taskType === "local_workflow").slice(-20);
	const others = indexed.filter((item) => item.task.taskType !== "local_workflow").slice(-(MAX_TASKS_PER_SNAPSHOT - workflows.length));
	return [...workflows, ...others].sort((left, right) => left.index - right.index).map((item) => item.task);
}
/** The board a new snapshot writes over `previous`. A Claude process starts
*  with an empty board, so the settled Workflow runs of an earlier process
*  are carried over: their cards read the run from here. */
function mergeTasksEvent(previous, tasks) {
	const current = new Set(tasks.map((task) => task.taskId));
	return normalizeTasksEvent([...(previous?.tasks ?? []).filter((task) => task.taskType === "local_workflow" && task.status !== "running" && !current.has(task.taskId)), ...tasks]);
}
function normalizeTasksEvent(tasks) {
	return { tasks: keptTasks(tasks).map((task) => {
		const usage = normalizeTaskUsage(task.usage);
		const workflow = task.workflow === void 0 ? void 0 : workflowProgressOf(task.workflow);
		return {
			taskId: redactText(String(task.taskId), 128),
			...task.toolUseId === void 0 ? {} : { toolUseId: redactText(String(task.toolUseId), 128) },
			description: redactText(String(task.description), MAX_TASK_TEXT_CHARS),
			status: TASK_STATUSES.has(task.status) ? task.status : "running",
			...task.originTurn === void 0 ? {} : { originTurn: nonNegativeInteger(task.originTurn) },
			...task.subagentType === void 0 ? {} : { subagentType: redactText(task.subagentType, 64) },
			...task.taskType === void 0 ? {} : { taskType: redactText(task.taskType, 64) },
			...task.lastToolName === void 0 ? {} : { lastToolName: redactText(task.lastToolName, 64) },
			...task.summary === void 0 ? {} : { summary: redactText(task.summary, MAX_TASK_TEXT_CHARS) },
			...usage === void 0 ? {} : { usage },
			...task.backgrounded === true ? { backgrounded: true } : {},
			...task.workflowName === void 0 ? {} : { workflowName: redactText(task.workflowName, MAX_WORKFLOW_LABEL_CHARS) },
			...workflow === void 0 ? {} : { workflow },
			...task.result === void 0 ? {} : { result: redactText(task.result, MAX_WORKFLOW_RESULT_CHARS) }
		};
	}) };
}
function latestClaudeTasks(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "claude-code/tasks") return event.data;
	}
}
/** Derive the current DSH turn/step; activity ordinals are completed from the sidecar. */
function currentClaudeActivityCursor(events) {
	let turn = 0;
	let step = 0;
	for (const event of events) {
		if (event.type !== "step/start") continue;
		const data = event.data;
		turn = data.turn;
		step = data.step;
	}
	if (turn < 1 || step < 1) throw new Error("dsh-claude: Claude activity requires an open DSH step");
	return {
		turn,
		step,
		nextOrdinal: 0
	};
}
/** Whether the log can take a row for this step: it is the newest step that
*  started, and it has not ended. */
function stepIsOpen(events, cursor) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "step/end") return false;
		if (event?.type !== "step/start") continue;
		const data = event.data;
		return data.turn === cursor.turn && data.step === cursor.step;
	}
	return false;
}
/** The newest turn the Host started (its `turn/start` event), or undefined.
*  It leads the turn's first `step/start` by the time the step takes to begin. */
function latestTurnStarted(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "turn/start") {
			const turn = event.data.turn;
			return typeof turn === "number" ? turn : void 0;
		}
	}
}
/** When the Host opened a turn (its `turn/start` event), the same time the
*  Host's running row and turn header count from. */
function turnStartTime(events, turn) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "turn/start" && event.data.turn === turn) return event.time;
	}
}
function latestClaudeSessionBinding(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type === "claude-code/session-bound") return event.data;
	}
}
//#endregion
//#region src/command-bridge.ts
const COMMAND_NAME = /^[a-z][a-z0-9_-]*$/u;
const MAX_DESCRIPTION_CHARS = 300;
const MAX_HINT_CHARS = 120;
/** DSH registry names reject `:`, but plugin-qualified Claude skills carry it
*  (e.g. `awesome-skills:ci-deploy`). Derive a registry-safe public name while
*  forwarding keeps the exact Claude-side name. */
function registryName(claudeName) {
	if (COMMAND_NAME.test(claudeName)) return claudeName;
	const short = claudeName.includes(":") ? claudeName.slice(claudeName.lastIndexOf(":") + 1) : void 0;
	if (short !== void 0 && COMMAND_NAME.test(short)) return short;
	const sanitized = claudeName.replaceAll(":", "-").toLowerCase();
	return COMMAND_NAME.test(sanitized) ? sanitized : void 0;
}
/**
* Names registered as CLIENT-side commandUi contributions (not host
* commands). The DSH web command palette fails its whole command group when
* a host command name equals a contribution name
* ("contribution /model collides with a host command"), so these can never
* be registered by this bridge. Keep in sync with the client bundles:
* dsh-client-ui-model-selection registers "model". The page of this plugin
* takes "btw" itself (claude-command-source.ts), so a skill with that name
* gets the prefix.
*/
const CLIENT_CONTRIBUTION_NAMES = /* @__PURE__ */ new Set([
	"model",
	"settings",
	"compact",
	"plan",
	"clear",
	"export",
	"btw"
]);
/**
* Cordis service name the preset route provides (behind an entry-local
* isolate realm, so each session gets its own instance) and the host reads
* back with the agent-preset registry's `serviceFor(agent, name)`
* — the supported cross-scope read for callers that already hold the agent.
*/
const CLAUDE_COMMANDS_SERVICE = "claudeCommands";
function bounded(value, maxChars) {
	return redactText(value, maxChars);
}
function projectClaudeCommands(catalog, target) {
	const reservedNames = new Set(target.list().map((command) => command.name));
	for (const name of CLIENT_CONTRIBUTION_NAMES) reservedNames.add(name);
	const assigned = /* @__PURE__ */ new Set();
	const views = [];
	for (const command of catalog) {
		const names = [command.name, ...command.aliases ?? []];
		const commandBases = /* @__PURE__ */ new Set();
		for (const claudeName of names) {
			const base = registryName(claudeName);
			if (base === void 0 || commandBases.has(base)) continue;
			commandBases.add(base);
			let publicName = base;
			let prefixed = false;
			if (reservedNames.has(publicName) || assigned.has(publicName)) {
				publicName = `claude-${base}`;
				prefixed = true;
			}
			if (!COMMAND_NAME.test(publicName) || reservedNames.has(publicName) || assigned.has(publicName)) continue;
			const description = bounded(command.description || `Claude Code /${command.name}`, MAX_DESCRIPTION_CHARS);
			const hint = bounded(command.argumentHint ?? "", MAX_HINT_CHARS);
			views.push({
				publicName,
				claudeName,
				description,
				...hint.length === 0 ? {} : { hint },
				prefixed
			});
			assigned.add(publicName);
		}
	}
	return views;
}
//#endregion
//#region src/claude-only-tools.ts
/** Whether the viewing scope may see Claude-only tools. The unscoped view (a
*  catalog) and an agent with no selection yet keep them. */
function seesClaudeTools(scope) {
	if (scope === void 0 || scope === null) return true;
	const model = scope.model;
	if (model === void 0 || typeof model.current !== "function") return true;
	const selection = model.current();
	return selection === void 0 || isClaudeProvider(selection.provider);
}
var ClaudeOnlyToolRegistry = class {
	#tools = /* @__PURE__ */ new Map();
	register(tool) {
		if (this.#tools.has(tool.name)) throw new Error(`dsh-claude: tool "${tool.name}" is already registered`);
		this.#tools.set(tool.name, tool);
		return () => {
			if (this.#tools.get(tool.name) === tool) this.#tools.delete(tool.name);
		};
	}
	get(name, scope) {
		return seesClaudeTools(scope) ? this.#tools.get(name) : void 0;
	}
	getAll(scope) {
		return seesClaudeTools(scope) ? [...this.#tools.values()] : [];
	}
};
//#endregion
export { CLAUDE_REPOSITORY_FEEDBACK_PATH as $, CLAUDE_CLIENT_DIAGNOSTICS_PATH as A, isClaudeRenderMode as At, CLAUDE_PERMISSION_MODE_PATH as B, workflowProgressOf as C, RESTART_FIELDS as Ct, CLAUDE_ACTIVITY_EVENT as D, isClaudeLinkedRepositoriesMode as Dt, CALL_RECORD_TYPE as E, claudeStatusTitle as Et, CLAUDE_DOCTOR_PATH as F, CLAUDE_PROJECTION_PATH as G, CLAUDE_PHONE_NOTICE_TEST_PATH as H, CLAUDE_GLOBAL_SETTINGS_PATH as I, CLAUDE_PROMPT_REFINE_PATH as J, CLAUDE_PROMPTS_PATH as K, CLAUDE_HISTORY_PATH as L, CLAUDE_CODE_PROVIDER as M, CLAUDE_CODE_PROVIDER_NAME as N, CLAUDE_ASK_PATH as O, isClaudeProseMode as Ot, CLAUDE_CODE_PROVIDER_PREFIX as P, CLAUDE_REPOSITORY_ACTION_PATH as Q, CLAUDE_JIRA_PATH as R, workflowProgressLine as S, RECAP_ROUTE_CHOICES as St, AWAY_RECAP_MIN_MS as T, TASK_TOOL_NAMES as Tt, CLAUDE_PLAN_FEEDBACK_PATH as U, CLAUDE_PHONE_NOTICE_PATH as V, CLAUDE_PROGRESS_SUBTYPES as W, CLAUDE_RECAP_PATH as X, CLAUDE_PROSE_MODES as Y, CLAUDE_RENDER_MODES as Z, safeDetail as _, PLAN_FEEDBACK_TITLE as _t, NO_LIMITS as a, CLAUDE_SIDE_QUESTION_PATH as at, workflowAgentParent as b, QUEUE_DELETE_RECORD_TYPE as bt, isWorkflowAgentParent as c, CLAUDE_USAGE_PATH as ct, latestTurnStarted as d, DEFAULT_CLAUDE_PROSE_MODE as dt, CLAUDE_REPOSITORY_FILE_PATH as et, mergeTasksEvent as f, DEFAULT_CLAUDE_RENDER_MODE as ft, redactValue as g, PHONE_NOTICE_URL_MAX as gt, redactText as h, PHONE_NOTICE_DELAYS as ht, MAX_WORKFLOW_RESULT_CHARS as i, CLAUDE_SCHEDULED_SEND_PATH as it, CLAUDE_CODE_PRESET_ID as j, CLAUDE_BACKGROUND_TASK_PATH as k, isClaudeProvider as kt, latestClaudeSessionBinding as l, CLAUDE_WARM_PATH as lt, normalizeTasksEvent as m, PHONE_NOTICE_DEFAULT_DELAY as mt, CLAUDE_COMMANDS_SERVICE as n, CLAUDE_REVIEW_COMMENT_PATH as nt, boundText as o, CLAUDE_STEERING_SERVICE as ot, normalizeActivity as p, LATE_ORDINAL_BASE as pt, CLAUDE_PROMPT_NAME_PATH as q, projectClaudeCommands as r, CLAUDE_REWIND_PATH as rt, currentClaudeActivityCursor as s, CLAUDE_UNKNOWN_MESSAGE_PREFIX as st, ClaudeOnlyToolRegistry as t, CLAUDE_REPOSITORY_SETUP_PATH as tt, latestClaudeTasks as u, DEFAULT_BRIDGED_DSH_TOOLS as ut, stepIsOpen as v, PROSE_MARK as vt, API_RETRY_TITLE as w, SDK_VERSION as wt, workflowLogLines as x, RECAP_RECORD_TYPE as xt, turnStartTime as y, PROSE_RECORD_TYPE as yt, CLAUDE_LINKED_REPOSITORIES_MODES as z };

//# sourceMappingURL=claude-only-tools-BckwwMrN.mjs.map