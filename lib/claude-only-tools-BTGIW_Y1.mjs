import { lt as isClaudeProvider, ut as isClaudeRenderMode } from "./constants-BpRz43fQ.mjs";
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
const JWT_TOKEN = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu;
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
	return boundText(value.replace(JWT_TOKEN, REDACTED).replace(PREFIXED_TOKEN, REDACTED).replace(BEARER_TOKEN, `$1${REDACTED}`).replace(URL_USERINFO, `$1${REDACTED}@`).replace(URL_SECRET_PARAM, `$1${REDACTED}`).replace(SECRET_ASSIGNMENT, `$1${REDACTED}`), maxChars);
}
function redactValue(value, depth = 0, seen = /* @__PURE__ */ new WeakSet()) {
	if (depth > MAX_DEPTH) return "[max-depth]";
	if (value === null || typeof value === "boolean" || typeof value === "number") return value;
	if (typeof value === "string") return redactText(value);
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
			const items = value.slice(0, MAX_ARRAY_ITEMS).map((item) => redactValue(item, depth + 1, seen));
			if (value.length > MAX_ARRAY_ITEMS) items.push(`[${value.length - MAX_ARRAY_ITEMS} more items]`);
			return items;
		}
		const result = {};
		const entries = Object.entries(value);
		for (const [key, item] of entries.slice(0, MAX_OBJECT_KEYS)) result[key] = SECRET_KEY.test(key) ? REDACTED : redactValue(item, depth + 1, seen);
		if (entries.length > MAX_OBJECT_KEYS) result.__truncatedKeys = entries.length - MAX_OBJECT_KEYS;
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
* survives whole. Only a value with no such string to trim falls back to a cut.
*/
function boundJson(value, maxChars) {
	let text = JSON.stringify(value);
	if (text.length <= maxChars || typeof value !== "object" || value === null || Array.isArray(value)) return boundText(text, maxChars);
	const fields = { ...value };
	while (text.length > maxChars) {
		let longest;
		for (const [key, item] of Object.entries(fields)) if (typeof item === "string" && item.length > 12 && (longest === void 0 || item.length > fields[longest].length)) longest = key;
		if (longest === void 0) return boundText(text, maxChars);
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
export { turnStartTime as _, boundText as a, workflowProgressLine as b, latestClaudeSessionBinding as c, mergeTasksEvent as d, normalizeActivity as f, stepIsOpen as g, safeDetail as h, MAX_WORKFLOW_RESULT_CHARS as i, latestClaudeTasks as l, redactText as m, CLAUDE_COMMANDS_SERVICE as n, currentClaudeActivityCursor as o, normalizeTasksEvent as p, projectClaudeCommands as r, isWorkflowAgentParent as s, ClaudeOnlyToolRegistry as t, latestTurnStarted as u, workflowAgentParent as v, workflowProgressOf as x, workflowLogLines as y };

//# sourceMappingURL=claude-only-tools-BTGIW_Y1.mjs.map