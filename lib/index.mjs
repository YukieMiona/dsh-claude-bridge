import { $ as CLAUDE_UNKNOWN_MESSAGE_PREFIX, A as CLAUDE_DOCTOR_PATH, B as CLAUDE_PROMPT_NAME_PATH, C as CLAUDE_ASK_PATH, D as CLAUDE_CODE_PROVIDER, E as CLAUDE_CODE_PRESET_ID, F as CLAUDE_PERMISSION_MODE_PATH, G as CLAUDE_REPOSITORY_ACTION_PATH, H as CLAUDE_PROSE_MODES, I as CLAUDE_PLAN_FEEDBACK_PATH, J as CLAUDE_REPOSITORY_SETUP_PATH, K as CLAUDE_REPOSITORY_FEEDBACK_PATH, L as CLAUDE_PROGRESS_SUBTYPES, M as CLAUDE_HISTORY_PATH, N as CLAUDE_JIRA_PATH, O as CLAUDE_CODE_PROVIDER_NAME, P as CLAUDE_LINKED_REPOSITORIES_MODES, Q as CLAUDE_STEERING_SERVICE, R as CLAUDE_PROJECTION_PATH, S as CLAUDE_ACTIVITY_EVENT, T as CLAUDE_CLIENT_DIAGNOSTICS_PATH, U as CLAUDE_RECAP_PATH, V as CLAUDE_PROMPT_REFINE_PATH, W as CLAUDE_RENDER_MODES, X as CLAUDE_REWIND_PATH, Y as CLAUDE_REVIEW_COMMENT_PATH, Z as CLAUDE_SCHEDULED_SEND_PATH, _ as workflowProgressLine, _t as isClaudeProvider, a as latestClaudeSessionBinding, at as DEFAULT_CLAUDE_RENDER_MODE, c as mergeTasksEvent, ct as PROSE_RECORD_TYPE, d as redactText, dt as RESTART_FIELDS, et as CLAUDE_UPDATE_CHECK_PATH, f as safeDetail, g as workflowLogLines, gt as isClaudeProseMode, h as workflowAgentParent, ht as isClaudeLinkedRepositoriesMode, i as isWorkflowAgentParent, it as DEFAULT_CLAUDE_PROSE_MODE, j as CLAUDE_GLOBAL_SETTINGS_PATH, k as CLAUDE_CODE_PROVIDER_PREFIX, l as normalizeActivity, lt as RECAP_RECORD_TYPE, m as turnStartTime, mt as claudeStatusTitle, n as boundText, nt as CLAUDE_USAGE_PATH, o as latestClaudeTasks, ot as PLAN_FEEDBACK_TITLE, p as stepIsOpen, pt as TASK_TOOL_NAMES, q as CLAUDE_REPOSITORY_FILE_PATH, r as currentClaudeActivityCursor, rt as DEFAULT_BRIDGED_DSH_TOOLS, s as latestTurnStarted, st as PROSE_MARK, t as MAX_WORKFLOW_RESULT_CHARS, tt as CLAUDE_UPDATE_PATH, u as normalizeTasksEvent, ut as RECAP_ROUTE_CHOICES, v as workflowProgressOf, vt as isClaudeRenderMode, w as CLAUDE_BACKGROUND_TASK_PATH, x as CALL_RECORD_TYPE, y as API_RETRY_TITLE, z as CLAUDE_PROMPTS_PATH } from "./events-ui3rhtgL.mjs";
import { n as CLAUDE_COMMANDS_SERVICE, r as projectClaudeCommands, t as ClaudeOnlyToolRegistry } from "./claude-only-tools-DHCWhkYe.mjs";
import { a as toolPathEnv, c as endedKeeperRecords, d as keeperTrace, f as pruneKeeperDirs, h as readKeeperInfo, i as createManagedClaudeSpawner, l as hasAdoptRecord, m as writeAdoptRecord, n as resolveClaudeExecutable, o as KeeperClaudeProcess, p as removeAdoptRecord, r as runClaudeDoctor, s as detachedKeepers, u as keeperSupported } from "./executable-CnLuY88d.mjs";
import { createHash, randomUUID } from "node:crypto";
import { USAGE_LIMIT_ERROR_PREFIXES, createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, writeFileSync } from "node:fs";
import { dshHomePath, resolveDshHome } from "@deepseek-ai/dsh-home-paths";
import z from "@deepseek-ai/schemastery";
import { chmod, lstat, mkdir, open, opendir, readFile, readdir, realpath, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { homedir, hostname, tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LlmAdapter, ReasoningEffortId, ToolCallId, createAssistantMessage, createToolResultMessage } from "@deepseek-ai/dsh-llm";
import * as dshSession from "@deepseek-ai/dsh-session";
import { StringDecoder } from "node:string_decoder";
import { deadline } from "@deepseek-ai/dsh-timeout";
//#region \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/core.js
var _a$1;
function $constructor(name, initializer, params) {
	function init(inst, def) {
		if (!inst._zod) Object.defineProperty(inst, "_zod", {
			value: {
				def,
				constr: _,
				traits: /* @__PURE__ */ new Set()
			},
			enumerable: false
		});
		if (inst._zod.traits.has(name)) return;
		inst._zod.traits.add(name);
		initializer(inst, def);
		const proto = _.prototype;
		const keys = Object.keys(proto);
		for (let i = 0; i < keys.length; i++) {
			const k = keys[i];
			if (!(k in inst)) inst[k] = proto[k].bind(inst);
		}
	}
	const Parent = params?.Parent ?? Object;
	class Definition extends Parent {}
	Object.defineProperty(Definition, "name", { value: name });
	function _(def) {
		var _a;
		const inst = params?.Parent ? new Definition() : this;
		init(inst, def);
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		for (const fn of inst._zod.deferred) fn();
		return inst;
	}
	Object.defineProperty(_, "init", { value: init });
	Object.defineProperty(_, Symbol.hasInstance, { value: (inst) => {
		if (params?.Parent && inst instanceof params.Parent) return true;
		return inst?._zod?.traits?.has(name);
	} });
	Object.defineProperty(_, "name", { value: name });
	return _;
}
var $ZodAsyncError = class extends Error {
	constructor() {
		super(`Encountered Promise during synchronous parse. Use .parseAsync() instead.`);
	}
};
var $ZodEncodeError = class extends Error {
	constructor(name) {
		super(`Encountered unidirectional transform during encode: ${name}`);
		this.name = "ZodEncodeError";
	}
};
(_a$1 = globalThis).__zod_globalConfig ?? (_a$1.__zod_globalConfig = {});
const globalConfig = globalThis.__zod_globalConfig;
function config(newConfig) {
	if (newConfig) Object.assign(globalConfig, newConfig);
	return globalConfig;
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/util.js
function getEnumValues(entries) {
	const numericValues = Object.values(entries).filter((v) => typeof v === "number");
	return Object.entries(entries).filter(([k, _]) => numericValues.indexOf(+k) === -1).map(([_, v]) => v);
}
function jsonStringifyReplacer(_, value) {
	if (typeof value === "bigint") return value.toString();
	return value;
}
function cached(getter) {
	return { get value() {
		{
			const value = getter();
			Object.defineProperty(this, "value", { value });
			return value;
		}
	} };
}
function nullish$1(input) {
	return input === null || input === void 0;
}
function cleanRegex(source) {
	const start = source.startsWith("^") ? 1 : 0;
	const end = source.endsWith("$") ? source.length - 1 : source.length;
	return source.slice(start, end);
}
function floatSafeRemainder(val, step) {
	const ratio = val / step;
	const roundedRatio = Math.round(ratio);
	const tolerance = Number.EPSILON * Math.max(Math.abs(ratio), 1);
	if (Math.abs(ratio - roundedRatio) < tolerance) return 0;
	return ratio - roundedRatio;
}
const EVALUATING = /* @__PURE__*/ Symbol("evaluating");
function defineLazy(object, key, getter) {
	let value = void 0;
	Object.defineProperty(object, key, {
		get() {
			if (value === EVALUATING) return;
			if (value === void 0) {
				value = EVALUATING;
				value = getter();
			}
			return value;
		},
		set(v) {
			Object.defineProperty(object, key, { value: v });
		},
		configurable: true
	});
}
function assignProp(target, prop, value) {
	Object.defineProperty(target, prop, {
		value,
		writable: true,
		enumerable: true,
		configurable: true
	});
}
function mergeDefs(...defs) {
	const mergedDescriptors = {};
	for (const def of defs) {
		const descriptors = Object.getOwnPropertyDescriptors(def);
		Object.assign(mergedDescriptors, descriptors);
	}
	return Object.defineProperties({}, mergedDescriptors);
}
function esc(str) {
	return JSON.stringify(str);
}
function slugify(input) {
	return input.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-").replace(/^-+|-+$/g, "");
}
const captureStackTrace = "captureStackTrace" in Error ? Error.captureStackTrace : (..._args) => {};
function isObject(data) {
	return typeof data === "object" && data !== null && !Array.isArray(data);
}
const allowsEval = /* @__PURE__*/ cached(() => {
	if (globalConfig.jitless) return false;
	if (typeof navigator !== "undefined" && navigator?.userAgent?.includes("Cloudflare")) return false;
	try {
		new Function("");
		return true;
	} catch (_) {
		return false;
	}
});
function isPlainObject(o) {
	if (isObject(o) === false) return false;
	const ctor = o.constructor;
	if (ctor === void 0) return true;
	if (typeof ctor !== "function") return true;
	const prot = ctor.prototype;
	if (isObject(prot) === false) return false;
	if (Object.prototype.hasOwnProperty.call(prot, "isPrototypeOf") === false) return false;
	return true;
}
function shallowClone(o) {
	if (isPlainObject(o)) return { ...o };
	if (Array.isArray(o)) return [...o];
	if (o instanceof Map) return new Map(o);
	if (o instanceof Set) return new Set(o);
	return o;
}
const propertyKeyTypes = /* @__PURE__*/ new Set([
	"string",
	"number",
	"symbol"
]);
const primitiveTypes = /* @__PURE__*/ new Set([
	"string",
	"number",
	"bigint",
	"boolean",
	"symbol",
	"undefined"
]);
function escapeRegex(str) {
	return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function clone(inst, def, params) {
	const cl = new inst._zod.constr(def ?? inst._zod.def);
	if (!def || params?.parent) cl._zod.parent = inst;
	return cl;
}
function normalizeParams(_params) {
	const params = _params;
	if (!params) return {};
	if (typeof params === "string") return { error: () => params };
	if (params?.message !== void 0) {
		if (params?.error !== void 0) throw new Error("Cannot specify both `message` and `error` params");
		params.error = params.message;
	}
	delete params.message;
	if (typeof params.error === "string") return {
		...params,
		error: () => params.error
	};
	return params;
}
function optionalKeys(shape) {
	return Object.keys(shape).filter((k) => {
		return shape[k]._zod.optin === "optional" && shape[k]._zod.optout === "optional";
	});
}
const NUMBER_FORMAT_RANGES = {
	safeint: [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
	int32: [-2147483648, 2147483647],
	uint32: [0, 4294967295],
	float32: [-34028234663852886e22, 34028234663852886e22],
	float64: [-Number.MAX_VALUE, Number.MAX_VALUE]
};
const BIGINT_FORMAT_RANGES = {
	int64: [/* @__PURE__*/ BigInt("-9223372036854775808"), /* @__PURE__*/ BigInt("9223372036854775807")],
	uint64: [/* @__PURE__*/ BigInt(0), /* @__PURE__*/ BigInt("18446744073709551615")]
};
function pick(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".pick() cannot be used on object schemas containing refinements");
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const newShape = {};
			for (const key in mask) {
				if (!(key in currDef.shape)) throw new Error(`Unrecognized key: "${key}"`);
				if (!mask[key]) continue;
				newShape[key] = currDef.shape[key];
			}
			assignProp(this, "shape", newShape);
			return newShape;
		},
		checks: []
	}));
}
function omit(schema, mask) {
	const currDef = schema._zod.def;
	const checks = currDef.checks;
	if (checks && checks.length > 0) throw new Error(".omit() cannot be used on object schemas containing refinements");
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const newShape = { ...schema._zod.def.shape };
			for (const key in mask) {
				if (!(key in currDef.shape)) throw new Error(`Unrecognized key: "${key}"`);
				if (!mask[key]) continue;
				delete newShape[key];
			}
			assignProp(this, "shape", newShape);
			return newShape;
		},
		checks: []
	}));
}
function extend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to extend: expected a plain object");
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) {
		const existingShape = schema._zod.def.shape;
		for (const key in shape) if (Object.getOwnPropertyDescriptor(existingShape, key) !== void 0) throw new Error("Cannot overwrite keys on object schemas containing refinements. Use `.safeExtend()` instead.");
	}
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const _shape = {
			...schema._zod.def.shape,
			...shape
		};
		assignProp(this, "shape", _shape);
		return _shape;
	} }));
}
function safeExtend(schema, shape) {
	if (!isPlainObject(shape)) throw new Error("Invalid input to safeExtend: expected a plain object");
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const _shape = {
			...schema._zod.def.shape,
			...shape
		};
		assignProp(this, "shape", _shape);
		return _shape;
	} }));
}
function merge(a, b) {
	if (a._zod.def.checks?.length) throw new Error(".merge() cannot be used on object schemas containing refinements. Use .safeExtend() instead.");
	return clone(a, mergeDefs(a._zod.def, {
		get shape() {
			const _shape = {
				...a._zod.def.shape,
				...b._zod.def.shape
			};
			assignProp(this, "shape", _shape);
			return _shape;
		},
		get catchall() {
			return b._zod.def.catchall;
		},
		checks: b._zod.def.checks ?? []
	}));
}
function partial(Class, schema, mask) {
	const checks = schema._zod.def.checks;
	if (checks && checks.length > 0) throw new Error(".partial() cannot be used on object schemas containing refinements");
	return clone(schema, mergeDefs(schema._zod.def, {
		get shape() {
			const oldShape = schema._zod.def.shape;
			const shape = { ...oldShape };
			if (mask) for (const key in mask) {
				if (!(key in oldShape)) throw new Error(`Unrecognized key: "${key}"`);
				if (!mask[key]) continue;
				shape[key] = Class ? new Class({
					type: "optional",
					innerType: oldShape[key]
				}) : oldShape[key];
			}
			else for (const key in oldShape) shape[key] = Class ? new Class({
				type: "optional",
				innerType: oldShape[key]
			}) : oldShape[key];
			assignProp(this, "shape", shape);
			return shape;
		},
		checks: []
	}));
}
function required(Class, schema, mask) {
	return clone(schema, mergeDefs(schema._zod.def, { get shape() {
		const oldShape = schema._zod.def.shape;
		const shape = { ...oldShape };
		if (mask) for (const key in mask) {
			if (!(key in shape)) throw new Error(`Unrecognized key: "${key}"`);
			if (!mask[key]) continue;
			shape[key] = new Class({
				type: "nonoptional",
				innerType: oldShape[key]
			});
		}
		else for (const key in oldShape) shape[key] = new Class({
			type: "nonoptional",
			innerType: oldShape[key]
		});
		assignProp(this, "shape", shape);
		return shape;
	} }));
}
function aborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue !== true) return true;
	return false;
}
function explicitlyAborted(x, startIndex = 0) {
	if (x.aborted === true) return true;
	for (let i = startIndex; i < x.issues.length; i++) if (x.issues[i]?.continue === false) return true;
	return false;
}
function prefixIssues(path, issues) {
	return issues.map((iss) => {
		var _a;
		(_a = iss).path ?? (_a.path = []);
		iss.path.unshift(path);
		return iss;
	});
}
function unwrapMessage(message) {
	return typeof message === "string" ? message : message?.message;
}
function finalizeIssue(iss, ctx, config) {
	const message = iss.message ? iss.message : unwrapMessage(iss.inst?._zod.def?.error?.(iss)) ?? unwrapMessage(ctx?.error?.(iss)) ?? unwrapMessage(config.customError?.(iss)) ?? unwrapMessage(config.localeError?.(iss)) ?? "Invalid input";
	const { inst: _inst, continue: _continue, input: _input, ...rest } = iss;
	rest.path ?? (rest.path = []);
	rest.message = message;
	if (ctx?.reportInput) rest.input = _input;
	return rest;
}
function getSizableOrigin(input) {
	if (input instanceof Set) return "set";
	if (input instanceof Map) return "map";
	if (input instanceof File) return "file";
	return "unknown";
}
function getLengthableOrigin(input) {
	if (Array.isArray(input)) return "array";
	if (typeof input === "string") return "string";
	return "unknown";
}
function issue(...args) {
	const [iss, input, inst] = args;
	if (typeof iss === "string") return {
		message: iss,
		code: "custom",
		input,
		inst
	};
	return { ...iss };
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/errors.js
const initializer$1 = (inst, def) => {
	inst.name = "$ZodError";
	Object.defineProperty(inst, "_zod", {
		value: inst._zod,
		enumerable: false
	});
	Object.defineProperty(inst, "issues", {
		value: def,
		enumerable: false
	});
	inst.message = JSON.stringify(def, jsonStringifyReplacer, 2);
	Object.defineProperty(inst, "toString", {
		value: () => inst.message,
		enumerable: false
	});
};
const $ZodError = $constructor("$ZodError", initializer$1);
const $ZodRealError = $constructor("$ZodError", initializer$1, { Parent: Error });
function flattenError(error, mapper = (issue) => issue.message) {
	const fieldErrors = {};
	const formErrors = [];
	for (const sub of error.issues) if (sub.path.length > 0) {
		fieldErrors[sub.path[0]] = fieldErrors[sub.path[0]] || [];
		fieldErrors[sub.path[0]].push(mapper(sub));
	} else formErrors.push(mapper(sub));
	return {
		formErrors,
		fieldErrors
	};
}
function formatError(error, mapper = (issue) => issue.message) {
	const fieldErrors = { _errors: [] };
	const processError = (error, path = []) => {
		for (const issue of error.issues) if (issue.code === "invalid_union" && issue.errors.length) issue.errors.map((issues) => processError({ issues }, [...path, ...issue.path]));
		else if (issue.code === "invalid_key") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else if (issue.code === "invalid_element") processError({ issues: issue.issues }, [...path, ...issue.path]);
		else {
			const fullpath = [...path, ...issue.path];
			if (fullpath.length === 0) fieldErrors._errors.push(mapper(issue));
			else {
				let curr = fieldErrors;
				let i = 0;
				while (i < fullpath.length) {
					const el = fullpath[i];
					if (!(i === fullpath.length - 1)) curr[el] = curr[el] || { _errors: [] };
					else {
						curr[el] = curr[el] || { _errors: [] };
						curr[el]._errors.push(mapper(issue));
					}
					curr = curr[el];
					i++;
				}
			}
		}
	};
	processError(error);
	return fieldErrors;
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/parse.js
const _parse = (_Err) => (schema, value, _ctx, _params) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	if (result.issues.length) {
		const e = new ((_params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
		captureStackTrace(e, _params?.callee);
		throw e;
	}
	return result.value;
};
const parse$1 = /* @__PURE__*/ _parse($ZodRealError);
const _parseAsync = (_Err) => async (schema, value, _ctx, params) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	if (result.issues.length) {
		const e = new ((params?.Err) ?? _Err)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())));
		captureStackTrace(e, params?.callee);
		throw e;
	}
	return result.value;
};
const parseAsync$1 = /* @__PURE__*/ _parseAsync($ZodRealError);
const _safeParse = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: false
	} : { async: false };
	const result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) throw new $ZodAsyncError();
	return result.issues.length ? {
		success: false,
		error: new (_Err ?? $ZodError)(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	} : {
		success: true,
		data: result.value
	};
};
const safeParse$1 = /* @__PURE__*/ _safeParse($ZodRealError);
const _safeParseAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		async: true
	} : { async: true };
	let result = schema._zod.run({
		value,
		issues: []
	}, ctx);
	if (result instanceof Promise) result = await result;
	return result.issues.length ? {
		success: false,
		error: new _Err(result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	} : {
		success: true,
		data: result.value
	};
};
const safeParseAsync$1 = /* @__PURE__*/ _safeParseAsync($ZodRealError);
const _encode = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _parse(_Err)(schema, value, ctx);
};
const _decode = (_Err) => (schema, value, _ctx) => {
	return _parse(_Err)(schema, value, _ctx);
};
const _encodeAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _parseAsync(_Err)(schema, value, ctx);
};
const _decodeAsync = (_Err) => async (schema, value, _ctx) => {
	return _parseAsync(_Err)(schema, value, _ctx);
};
const _safeEncode = (_Err) => (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParse(_Err)(schema, value, ctx);
};
const _safeDecode = (_Err) => (schema, value, _ctx) => {
	return _safeParse(_Err)(schema, value, _ctx);
};
const _safeEncodeAsync = (_Err) => async (schema, value, _ctx) => {
	const ctx = _ctx ? {
		..._ctx,
		direction: "backward"
	} : { direction: "backward" };
	return _safeParseAsync(_Err)(schema, value, ctx);
};
const _safeDecodeAsync = (_Err) => async (schema, value, _ctx) => {
	return _safeParseAsync(_Err)(schema, value, _ctx);
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/regexes.js
var regexes_exports = /* @__PURE__ */ __exportAll({
	base64: () => base64$1,
	base64url: () => base64url$1,
	bigint: () => bigint$1,
	boolean: () => boolean$1,
	browserEmail: () => browserEmail,
	cidrv4: () => cidrv4$1,
	cidrv6: () => cidrv6$1,
	cuid: () => cuid$1,
	cuid2: () => cuid2$1,
	date: () => date$2,
	datetime: () => datetime$1,
	domain: () => domain,
	duration: () => duration$1,
	e164: () => e164$1,
	email: () => email$1,
	emoji: () => emoji$1,
	extendedDuration: () => extendedDuration,
	guid: () => guid$1,
	hex: () => hex$1,
	hostname: () => hostname$2,
	html5Email: () => html5Email,
	httpProtocol: () => httpProtocol,
	idnEmail: () => idnEmail,
	integer: () => integer,
	ipv4: () => ipv4$1,
	ipv6: () => ipv6$1,
	ksuid: () => ksuid$1,
	lowercase: () => lowercase,
	mac: () => mac$1,
	md5_base64: () => md5_base64,
	md5_base64url: () => md5_base64url,
	md5_hex: () => md5_hex,
	nanoid: () => nanoid$1,
	null: () => _null$2,
	number: () => number$1,
	rfc5322Email: () => rfc5322Email,
	sha1_base64: () => sha1_base64,
	sha1_base64url: () => sha1_base64url,
	sha1_hex: () => sha1_hex,
	sha256_base64: () => sha256_base64,
	sha256_base64url: () => sha256_base64url,
	sha256_hex: () => sha256_hex,
	sha384_base64: () => sha384_base64,
	sha384_base64url: () => sha384_base64url,
	sha384_hex: () => sha384_hex,
	sha512_base64: () => sha512_base64,
	sha512_base64url: () => sha512_base64url,
	sha512_hex: () => sha512_hex,
	string: () => string$6,
	time: () => time$1,
	ulid: () => ulid$1,
	undefined: () => _undefined$2,
	unicodeEmail: () => unicodeEmail,
	uppercase: () => uppercase,
	uuid: () => uuid$1,
	uuid4: () => uuid4,
	uuid6: () => uuid6,
	uuid7: () => uuid7,
	xid: () => xid$1
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const cuid$1 = /^[cC][0-9a-z]{6,}$/;
const cuid2$1 = /^[0-9a-z]+$/;
const ulid$1 = /^[0-9A-HJKMNP-TV-Za-hjkmnp-tv-z]{26}$/;
const xid$1 = /^[0-9a-vA-V]{20}$/;
const ksuid$1 = /^[A-Za-z0-9]{27}$/;
const nanoid$1 = /^[a-zA-Z0-9_-]{21}$/;
/** ISO 8601-1 duration regex. Does not support the 8601-2 extensions like negative durations or fractional/negative components. */
const duration$1 = /^P(?:(\d+W)|(?!.*W)(?=\d|T\d)(\d+Y)?(\d+M)?(\d+D)?(T(?=\d)(\d+H)?(\d+M)?(\d+([.,]\d+)?S)?)?)$/;
/** Implements ISO 8601-2 extensions like explicit +- prefixes, mixing weeks with other units, and fractional/negative components. */
const extendedDuration = /^[-+]?P(?!$)(?:(?:[-+]?\d+Y)|(?:[-+]?\d+[.,]\d+Y$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:(?:[-+]?\d+W)|(?:[-+]?\d+[.,]\d+W$))?(?:(?:[-+]?\d+D)|(?:[-+]?\d+[.,]\d+D$))?(?:T(?=[\d+-])(?:(?:[-+]?\d+H)|(?:[-+]?\d+[.,]\d+H$))?(?:(?:[-+]?\d+M)|(?:[-+]?\d+[.,]\d+M$))?(?:[-+]?\d+(?:[.,]\d+)?S)?)??$/;
/** A regex for any UUID-like identifier: 8-4-4-4-12 hex pattern */
const guid$1 = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;
/** Returns a regex for validating an RFC 9562/4122 UUID.
*
* @param version Optionally specify a version 1-8. If no version is specified, all versions are supported. */
const uuid$1 = (version) => {
	if (!version) return /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;
	return new RegExp(`^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-${version}[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12})$`);
};
const uuid4 = /*@__PURE__*/ uuid$1(4);
const uuid6 = /*@__PURE__*/ uuid$1(6);
const uuid7 = /*@__PURE__*/ uuid$1(7);
/** Practical email validation */
const email$1 = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-\.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
/** Equivalent to the HTML5 input[type=email] validation implemented by browsers. Source: https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/email */
const html5Email = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
/** The classic emailregex.com regex for RFC 5322-compliant emails */
const rfc5322Email = /^(([^<>()\[\]\\.,;:\s@"]+(\.[^<>()\[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
/** A loose regex that allows Unicode characters, enforces length limits, and that's about it. */
const unicodeEmail = /^[^\s@"]{1,64}@[^\s@]{1,255}$/u;
const idnEmail = unicodeEmail;
const browserEmail = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
const _emoji$1 = `^(\\p{Extended_Pictographic}|\\p{Emoji_Component})+$`;
function emoji$1() {
	return new RegExp(_emoji$1, "u");
}
const ipv4$1 = /^(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
const ipv6$1 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:))$/;
const mac$1 = (delimiter) => {
	const escapedDelim = escapeRegex(delimiter ?? ":");
	return new RegExp(`^(?:[0-9A-F]{2}${escapedDelim}){5}[0-9A-F]{2}$|^(?:[0-9a-f]{2}${escapedDelim}){5}[0-9a-f]{2}$`);
};
const cidrv4$1 = /^((25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\.){3}(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])\/([0-9]|[1-2][0-9]|3[0-2])$/;
const cidrv6$1 = /^(([0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|::|([0-9a-fA-F]{1,4})?::([0-9a-fA-F]{1,4}:?){0,6})\/(12[0-8]|1[01][0-9]|[1-9]?[0-9])$/;
const base64$1 = /^$|^(?:[0-9a-zA-Z+/]{4})*(?:(?:[0-9a-zA-Z+/]{2}==)|(?:[0-9a-zA-Z+/]{3}=))?$/;
const base64url$1 = /^[A-Za-z0-9_-]*$/;
const hostname$2 = /^(?=.{1,253}\.?$)[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[-0-9a-zA-Z]{0,61}[0-9a-zA-Z])?)*\.?$/;
const domain = /^([a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
const httpProtocol = /^https?$/;
const e164$1 = /^\+[1-9]\d{6,14}$/;
const dateSource = `(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))`;
const date$2 = /*@__PURE__*/ new RegExp(`^${dateSource}$`);
function timeSource(args) {
	const hhmm = `(?:[01]\\d|2[0-3]):[0-5]\\d`;
	return typeof args.precision === "number" ? args.precision === -1 ? `${hhmm}` : args.precision === 0 ? `${hhmm}:[0-5]\\d` : `${hhmm}:[0-5]\\d\\.\\d{${args.precision}}` : `${hhmm}(?::[0-5]\\d(?:\\.\\d+)?)?`;
}
function time$1(args) {
	return new RegExp(`^${timeSource(args)}$`);
}
function datetime$1(args) {
	const time = timeSource({ precision: args.precision });
	const opts = ["Z"];
	if (args.local) opts.push("");
	if (args.offset) opts.push(`([+-](?:[01]\\d|2[0-3]):[0-5]\\d)`);
	const timeRegex = `${time}(?:${opts.join("|")})`;
	return new RegExp(`^${dateSource}T(?:${timeRegex})$`);
}
const string$6 = (params) => {
	const regex = params ? `[\\s\\S]{${params?.minimum ?? 0},${params?.maximum ?? ""}}` : `[\\s\\S]*`;
	return new RegExp(`^${regex}$`);
};
const bigint$1 = /^-?\d+n?$/;
const integer = /^-?\d+$/;
const number$1 = /^-?\d+(?:\.\d+)?$/;
const boolean$1 = /^(?:true|false)$/i;
const _null$2 = /^null$/i;
const _undefined$2 = /^undefined$/i;
const lowercase = /^[^A-Z]*$/;
const uppercase = /^[^a-z]*$/;
const hex$1 = /^[0-9a-fA-F]*$/;
function fixedBase64(bodyLength, padding) {
	return new RegExp(`^[A-Za-z0-9+/]{${bodyLength}}${padding}$`);
}
function fixedBase64url(length) {
	return new RegExp(`^[A-Za-z0-9_-]{${length}}$`);
}
const md5_hex = /^[0-9a-fA-F]{32}$/;
const md5_base64 = /*@__PURE__*/ fixedBase64(22, "==");
const md5_base64url = /*@__PURE__*/ fixedBase64url(22);
const sha1_hex = /^[0-9a-fA-F]{40}$/;
const sha1_base64 = /*@__PURE__*/ fixedBase64(27, "=");
const sha1_base64url = /*@__PURE__*/ fixedBase64url(27);
const sha256_hex = /^[0-9a-fA-F]{64}$/;
const sha256_base64 = /*@__PURE__*/ fixedBase64(43, "=");
const sha256_base64url = /*@__PURE__*/ fixedBase64url(43);
const sha384_hex = /^[0-9a-fA-F]{96}$/;
const sha384_base64 = /*@__PURE__*/ fixedBase64(64, "");
const sha384_base64url = /*@__PURE__*/ fixedBase64url(64);
const sha512_hex = /^[0-9a-fA-F]{128}$/;
const sha512_base64 = /*@__PURE__*/ fixedBase64(86, "==");
const sha512_base64url = /*@__PURE__*/ fixedBase64url(86);
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/checks.js
const $ZodCheck = /*@__PURE__*/ $constructor("$ZodCheck", (inst, def) => {
	var _a;
	inst._zod ?? (inst._zod = {});
	inst._zod.def = def;
	(_a = inst._zod).onattach ?? (_a.onattach = []);
});
const numericOriginMap = {
	number: "number",
	bigint: "bigint",
	object: "date"
};
const $ZodCheckLessThan = /*@__PURE__*/ $constructor("$ZodCheckLessThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		const curr = (def.inclusive ? bag.maximum : bag.exclusiveMaximum) ?? Number.POSITIVE_INFINITY;
		if (def.value < curr) {
			if (def.inclusive) bag.maximum = def.value;
			else bag.exclusiveMaximum = def.value;
		}
	});
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value <= def.value : payload.value < def.value) return;
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckGreaterThan = /*@__PURE__*/ $constructor("$ZodCheckGreaterThan", (inst, def) => {
	$ZodCheck.init(inst, def);
	const origin = numericOriginMap[typeof def.value];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		const curr = (def.inclusive ? bag.minimum : bag.exclusiveMinimum) ?? Number.NEGATIVE_INFINITY;
		if (def.value > curr) {
			if (def.inclusive) bag.minimum = def.value;
			else bag.exclusiveMinimum = def.value;
		}
	});
	inst._zod.check = (payload) => {
		if (def.inclusive ? payload.value >= def.value : payload.value > def.value) return;
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: typeof def.value === "object" ? def.value.getTime() : def.value,
			input: payload.value,
			inclusive: def.inclusive,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMultipleOf = /*@__PURE__*/ $constructor("$ZodCheckMultipleOf", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.onattach.push((inst) => {
		var _a;
		(_a = inst._zod.bag).multipleOf ?? (_a.multipleOf = def.value);
	});
	inst._zod.check = (payload) => {
		if (typeof payload.value !== typeof def.value) throw new Error("Cannot mix number and bigint in multiple_of check.");
		if (typeof payload.value === "bigint" ? payload.value % def.value === BigInt(0) : floatSafeRemainder(payload.value, def.value) === 0) return;
		payload.issues.push({
			origin: typeof payload.value,
			code: "not_multiple_of",
			divisor: def.value,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckNumberFormat = /*@__PURE__*/ $constructor("$ZodCheckNumberFormat", (inst, def) => {
	$ZodCheck.init(inst, def);
	def.format = def.format || "float64";
	const isInt = def.format?.includes("int");
	const origin = isInt ? "int" : "number";
	const [minimum, maximum] = NUMBER_FORMAT_RANGES[def.format];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.format = def.format;
		bag.minimum = minimum;
		bag.maximum = maximum;
		if (isInt) bag.pattern = integer;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (isInt) {
			if (!Number.isInteger(input)) {
				payload.issues.push({
					expected: origin,
					format: def.format,
					code: "invalid_type",
					continue: false,
					input,
					inst
				});
				return;
			}
			if (!Number.isSafeInteger(input)) {
				if (input > 0) payload.issues.push({
					input,
					code: "too_big",
					maximum: Number.MAX_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				else payload.issues.push({
					input,
					code: "too_small",
					minimum: Number.MIN_SAFE_INTEGER,
					note: "Integers must be within the safe integer range.",
					inst,
					origin,
					inclusive: true,
					continue: !def.abort
				});
				return;
			}
		}
		if (input < minimum) payload.issues.push({
			origin: "number",
			input,
			code: "too_small",
			minimum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
		if (input > maximum) payload.issues.push({
			origin: "number",
			input,
			code: "too_big",
			maximum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckBigIntFormat = /*@__PURE__*/ $constructor("$ZodCheckBigIntFormat", (inst, def) => {
	$ZodCheck.init(inst, def);
	const [minimum, maximum] = BIGINT_FORMAT_RANGES[def.format];
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.format = def.format;
		bag.minimum = minimum;
		bag.maximum = maximum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (input < minimum) payload.issues.push({
			origin: "bigint",
			input,
			code: "too_small",
			minimum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
		if (input > maximum) payload.issues.push({
			origin: "bigint",
			input,
			code: "too_big",
			maximum,
			inclusive: true,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMaxSize = /*@__PURE__*/ $constructor("$ZodCheckMaxSize", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.size !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
		if (def.maximum < curr) inst._zod.bag.maximum = def.maximum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (input.size <= def.maximum) return;
		payload.issues.push({
			origin: getSizableOrigin(input),
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMinSize = /*@__PURE__*/ $constructor("$ZodCheckMinSize", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.size !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
		if (def.minimum > curr) inst._zod.bag.minimum = def.minimum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (input.size >= def.minimum) return;
		payload.issues.push({
			origin: getSizableOrigin(input),
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckSizeEquals = /*@__PURE__*/ $constructor("$ZodCheckSizeEquals", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.size !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.minimum = def.size;
		bag.maximum = def.size;
		bag.size = def.size;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		const size = input.size;
		if (size === def.size) return;
		const tooBig = size > def.size;
		payload.issues.push({
			origin: getSizableOrigin(input),
			...tooBig ? {
				code: "too_big",
				maximum: def.size
			} : {
				code: "too_small",
				minimum: def.size
			},
			inclusive: true,
			exact: true,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMaxLength = /*@__PURE__*/ $constructor("$ZodCheckMaxLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.length !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.maximum ?? Number.POSITIVE_INFINITY;
		if (def.maximum < curr) inst._zod.bag.maximum = def.maximum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (input.length <= def.maximum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_big",
			maximum: def.maximum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckMinLength = /*@__PURE__*/ $constructor("$ZodCheckMinLength", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.length !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const curr = inst._zod.bag.minimum ?? Number.NEGATIVE_INFINITY;
		if (def.minimum > curr) inst._zod.bag.minimum = def.minimum;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		if (input.length >= def.minimum) return;
		const origin = getLengthableOrigin(input);
		payload.issues.push({
			origin,
			code: "too_small",
			minimum: def.minimum,
			inclusive: true,
			input,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLengthEquals = /*@__PURE__*/ $constructor("$ZodCheckLengthEquals", (inst, def) => {
	var _a;
	$ZodCheck.init(inst, def);
	(_a = inst._zod.def).when ?? (_a.when = (payload) => {
		const val = payload.value;
		return !nullish$1(val) && val.length !== void 0;
	});
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.minimum = def.length;
		bag.maximum = def.length;
		bag.length = def.length;
	});
	inst._zod.check = (payload) => {
		const input = payload.value;
		const length = input.length;
		if (length === def.length) return;
		const origin = getLengthableOrigin(input);
		const tooBig = length > def.length;
		payload.issues.push({
			origin,
			...tooBig ? {
				code: "too_big",
				maximum: def.length
			} : {
				code: "too_small",
				minimum: def.length
			},
			inclusive: true,
			exact: true,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStringFormat = /*@__PURE__*/ $constructor("$ZodCheckStringFormat", (inst, def) => {
	var _a, _b;
	$ZodCheck.init(inst, def);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.format = def.format;
		if (def.pattern) {
			bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
			bag.patterns.add(def.pattern);
		}
	});
	if (def.pattern) (_a = inst._zod).check ?? (_a.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			...def.pattern ? { pattern: def.pattern.toString() } : {},
			inst,
			continue: !def.abort
		});
	});
	else (_b = inst._zod).check ?? (_b.check = () => {});
});
const $ZodCheckRegex = /*@__PURE__*/ $constructor("$ZodCheckRegex", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		def.pattern.lastIndex = 0;
		if (def.pattern.test(payload.value)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "regex",
			input: payload.value,
			pattern: def.pattern.toString(),
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckLowerCase = /*@__PURE__*/ $constructor("$ZodCheckLowerCase", (inst, def) => {
	def.pattern ?? (def.pattern = lowercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckUpperCase = /*@__PURE__*/ $constructor("$ZodCheckUpperCase", (inst, def) => {
	def.pattern ?? (def.pattern = uppercase);
	$ZodCheckStringFormat.init(inst, def);
});
const $ZodCheckIncludes = /*@__PURE__*/ $constructor("$ZodCheckIncludes", (inst, def) => {
	$ZodCheck.init(inst, def);
	const escapedRegex = escapeRegex(def.includes);
	const pattern = new RegExp(typeof def.position === "number" ? `^.{${def.position}}${escapedRegex}` : escapedRegex);
	def.pattern = pattern;
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.includes(def.includes, def.position)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "includes",
			includes: def.includes,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckStartsWith = /*@__PURE__*/ $constructor("$ZodCheckStartsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`^${escapeRegex(def.prefix)}.*`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.startsWith(def.prefix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "starts_with",
			prefix: def.prefix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckEndsWith = /*@__PURE__*/ $constructor("$ZodCheckEndsWith", (inst, def) => {
	$ZodCheck.init(inst, def);
	const pattern = new RegExp(`.*${escapeRegex(def.suffix)}$`);
	def.pattern ?? (def.pattern = pattern);
	inst._zod.onattach.push((inst) => {
		const bag = inst._zod.bag;
		bag.patterns ?? (bag.patterns = /* @__PURE__ */ new Set());
		bag.patterns.add(pattern);
	});
	inst._zod.check = (payload) => {
		if (payload.value.endsWith(def.suffix)) return;
		payload.issues.push({
			origin: "string",
			code: "invalid_format",
			format: "ends_with",
			suffix: def.suffix,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function handleCheckPropertyResult(result, payload, property) {
	if (result.issues.length) payload.issues.push(...prefixIssues(property, result.issues));
}
const $ZodCheckProperty = /*@__PURE__*/ $constructor("$ZodCheckProperty", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		const result = def.schema._zod.run({
			value: payload.value[def.property],
			issues: []
		}, {});
		if (result instanceof Promise) return result.then((result) => handleCheckPropertyResult(result, payload, def.property));
		handleCheckPropertyResult(result, payload, def.property);
	};
});
const $ZodCheckMimeType = /*@__PURE__*/ $constructor("$ZodCheckMimeType", (inst, def) => {
	$ZodCheck.init(inst, def);
	const mimeSet = new Set(def.mime);
	inst._zod.onattach.push((inst) => {
		inst._zod.bag.mime = def.mime;
	});
	inst._zod.check = (payload) => {
		if (mimeSet.has(payload.value.type)) return;
		payload.issues.push({
			code: "invalid_value",
			values: def.mime,
			input: payload.value.type,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCheckOverwrite = /*@__PURE__*/ $constructor("$ZodCheckOverwrite", (inst, def) => {
	$ZodCheck.init(inst, def);
	inst._zod.check = (payload) => {
		payload.value = def.tx(payload.value);
	};
});
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/doc.js
var Doc = class {
	constructor(args = []) {
		this.content = [];
		this.indent = 0;
		if (this) this.args = args;
	}
	indented(fn) {
		this.indent += 1;
		fn(this);
		this.indent -= 1;
	}
	write(arg) {
		if (typeof arg === "function") {
			arg(this, { execution: "sync" });
			arg(this, { execution: "async" });
			return;
		}
		const lines = arg.split("\n").filter((x) => x);
		const minIndent = Math.min(...lines.map((x) => x.length - x.trimStart().length));
		const dedented = lines.map((x) => x.slice(minIndent)).map((x) => " ".repeat(this.indent * 2) + x);
		for (const line of dedented) this.content.push(line);
	}
	compile() {
		const F = Function;
		const args = this?.args;
		const lines = [...(this?.content ?? [``]).map((x) => `  ${x}`)];
		return new F(...args, lines.join("\n"));
	}
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/versions.js
const version = {
	major: 4,
	minor: 4,
	patch: 3
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/schemas.js
const $ZodType = /*@__PURE__*/ $constructor("$ZodType", (inst, def) => {
	var _a;
	inst ?? (inst = {});
	inst._zod.def = def;
	inst._zod.bag = inst._zod.bag || {};
	inst._zod.version = version;
	const checks = [...inst._zod.def.checks ?? []];
	if (inst._zod.traits.has("$ZodCheck")) checks.unshift(inst);
	for (const ch of checks) for (const fn of ch._zod.onattach) fn(inst);
	if (checks.length === 0) {
		(_a = inst._zod).deferred ?? (_a.deferred = []);
		inst._zod.deferred?.push(() => {
			inst._zod.run = inst._zod.parse;
		});
	} else {
		const runChecks = (payload, checks, ctx) => {
			let isAborted = aborted(payload);
			let asyncResult;
			for (const ch of checks) {
				if (ch._zod.def.when) {
					if (explicitlyAborted(payload)) continue;
					if (!ch._zod.def.when(payload)) continue;
				} else if (isAborted) continue;
				const currLen = payload.issues.length;
				const _ = ch._zod.check(payload);
				if (_ instanceof Promise && ctx?.async === false) throw new $ZodAsyncError();
				if (asyncResult || _ instanceof Promise) asyncResult = (asyncResult ?? Promise.resolve()).then(async () => {
					await _;
					if (payload.issues.length === currLen) return;
					if (!isAborted) isAborted = aborted(payload, currLen);
				});
				else {
					if (payload.issues.length === currLen) continue;
					if (!isAborted) isAborted = aborted(payload, currLen);
				}
			}
			if (asyncResult) return asyncResult.then(() => {
				return payload;
			});
			return payload;
		};
		const handleCanaryResult = (canary, payload, ctx) => {
			if (aborted(canary)) {
				canary.aborted = true;
				return canary;
			}
			const checkResult = runChecks(payload, checks, ctx);
			if (checkResult instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return checkResult.then((checkResult) => inst._zod.parse(checkResult, ctx));
			}
			return inst._zod.parse(checkResult, ctx);
		};
		inst._zod.run = (payload, ctx) => {
			if (ctx.skipChecks) return inst._zod.parse(payload, ctx);
			if (ctx.direction === "backward") {
				const canary = inst._zod.parse({
					value: payload.value,
					issues: []
				}, {
					...ctx,
					skipChecks: true
				});
				if (canary instanceof Promise) return canary.then((canary) => {
					return handleCanaryResult(canary, payload, ctx);
				});
				return handleCanaryResult(canary, payload, ctx);
			}
			const result = inst._zod.parse(payload, ctx);
			if (result instanceof Promise) {
				if (ctx.async === false) throw new $ZodAsyncError();
				return result.then((result) => runChecks(result, checks, ctx));
			}
			return runChecks(result, checks, ctx);
		};
	}
	defineLazy(inst, "~standard", () => ({
		validate: (value) => {
			try {
				const r = safeParse$1(inst, value);
				return r.success ? { value: r.data } : { issues: r.error?.issues };
			} catch (_) {
				return safeParseAsync$1(inst, value).then((r) => r.success ? { value: r.data } : { issues: r.error?.issues });
			}
		},
		vendor: "zod",
		version: 1
	}));
});
const $ZodString = /*@__PURE__*/ $constructor("$ZodString", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = [...inst?._zod.bag?.patterns ?? []].pop() ?? string$6(inst._zod.bag);
	inst._zod.parse = (payload, _) => {
		if (def.coerce) try {
			payload.value = String(payload.value);
		} catch (_) {}
		if (typeof payload.value === "string") return payload;
		payload.issues.push({
			expected: "string",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodStringFormat = /*@__PURE__*/ $constructor("$ZodStringFormat", (inst, def) => {
	$ZodCheckStringFormat.init(inst, def);
	$ZodString.init(inst, def);
});
const $ZodGUID = /*@__PURE__*/ $constructor("$ZodGUID", (inst, def) => {
	def.pattern ?? (def.pattern = guid$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodUUID = /*@__PURE__*/ $constructor("$ZodUUID", (inst, def) => {
	if (def.version) {
		const v = {
			v1: 1,
			v2: 2,
			v3: 3,
			v4: 4,
			v5: 5,
			v6: 6,
			v7: 7,
			v8: 8
		}[def.version];
		if (v === void 0) throw new Error(`Invalid UUID version: "${def.version}"`);
		def.pattern ?? (def.pattern = uuid$1(v));
	} else def.pattern ?? (def.pattern = uuid$1());
	$ZodStringFormat.init(inst, def);
});
const $ZodEmail = /*@__PURE__*/ $constructor("$ZodEmail", (inst, def) => {
	def.pattern ?? (def.pattern = email$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodURL = /*@__PURE__*/ $constructor("$ZodURL", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		try {
			const trimmed = payload.value.trim();
			if (!def.normalize && def.protocol?.source === httpProtocol.source) {
				if (!/^https?:\/\//i.test(trimmed)) {
					payload.issues.push({
						code: "invalid_format",
						format: "url",
						note: "Invalid URL format",
						input: payload.value,
						inst,
						continue: !def.abort
					});
					return;
				}
			}
			const url = new URL(trimmed);
			if (def.hostname) {
				def.hostname.lastIndex = 0;
				if (!def.hostname.test(url.hostname)) payload.issues.push({
					code: "invalid_format",
					format: "url",
					note: "Invalid hostname",
					pattern: def.hostname.source,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			}
			if (def.protocol) {
				def.protocol.lastIndex = 0;
				if (!def.protocol.test(url.protocol.endsWith(":") ? url.protocol.slice(0, -1) : url.protocol)) payload.issues.push({
					code: "invalid_format",
					format: "url",
					note: "Invalid protocol",
					pattern: def.protocol.source,
					input: payload.value,
					inst,
					continue: !def.abort
				});
			}
			if (def.normalize) payload.value = url.href;
			else payload.value = trimmed;
			return;
		} catch (_) {
			payload.issues.push({
				code: "invalid_format",
				format: "url",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
const $ZodEmoji = /*@__PURE__*/ $constructor("$ZodEmoji", (inst, def) => {
	def.pattern ?? (def.pattern = emoji$1());
	$ZodStringFormat.init(inst, def);
});
const $ZodNanoID = /*@__PURE__*/ $constructor("$ZodNanoID", (inst, def) => {
	def.pattern ?? (def.pattern = nanoid$1);
	$ZodStringFormat.init(inst, def);
});
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link $ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const $ZodCUID = /*@__PURE__*/ $constructor("$ZodCUID", (inst, def) => {
	def.pattern ?? (def.pattern = cuid$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodCUID2 = /*@__PURE__*/ $constructor("$ZodCUID2", (inst, def) => {
	def.pattern ?? (def.pattern = cuid2$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodULID = /*@__PURE__*/ $constructor("$ZodULID", (inst, def) => {
	def.pattern ?? (def.pattern = ulid$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodXID = /*@__PURE__*/ $constructor("$ZodXID", (inst, def) => {
	def.pattern ?? (def.pattern = xid$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodKSUID = /*@__PURE__*/ $constructor("$ZodKSUID", (inst, def) => {
	def.pattern ?? (def.pattern = ksuid$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodISODateTime = /*@__PURE__*/ $constructor("$ZodISODateTime", (inst, def) => {
	def.pattern ?? (def.pattern = datetime$1(def));
	$ZodStringFormat.init(inst, def);
});
const $ZodISODate = /*@__PURE__*/ $constructor("$ZodISODate", (inst, def) => {
	def.pattern ?? (def.pattern = date$2);
	$ZodStringFormat.init(inst, def);
});
const $ZodISOTime = /*@__PURE__*/ $constructor("$ZodISOTime", (inst, def) => {
	def.pattern ?? (def.pattern = time$1(def));
	$ZodStringFormat.init(inst, def);
});
const $ZodISODuration = /*@__PURE__*/ $constructor("$ZodISODuration", (inst, def) => {
	def.pattern ?? (def.pattern = duration$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodIPv4 = /*@__PURE__*/ $constructor("$ZodIPv4", (inst, def) => {
	def.pattern ?? (def.pattern = ipv4$1);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.format = `ipv4`;
});
const $ZodIPv6 = /*@__PURE__*/ $constructor("$ZodIPv6", (inst, def) => {
	def.pattern ?? (def.pattern = ipv6$1);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.format = `ipv6`;
	inst._zod.check = (payload) => {
		try {
			new URL(`http://[${payload.value}]`);
		} catch {
			payload.issues.push({
				code: "invalid_format",
				format: "ipv6",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
const $ZodMAC = /*@__PURE__*/ $constructor("$ZodMAC", (inst, def) => {
	def.pattern ?? (def.pattern = mac$1(def.delimiter));
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.format = `mac`;
});
const $ZodCIDRv4 = /*@__PURE__*/ $constructor("$ZodCIDRv4", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv4$1);
	$ZodStringFormat.init(inst, def);
});
const $ZodCIDRv6 = /*@__PURE__*/ $constructor("$ZodCIDRv6", (inst, def) => {
	def.pattern ?? (def.pattern = cidrv6$1);
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		const parts = payload.value.split("/");
		try {
			if (parts.length !== 2) throw new Error();
			const [address, prefix] = parts;
			if (!prefix) throw new Error();
			const prefixNum = Number(prefix);
			if (`${prefixNum}` !== prefix) throw new Error();
			if (prefixNum < 0 || prefixNum > 128) throw new Error();
			new URL(`http://[${address}]`);
		} catch {
			payload.issues.push({
				code: "invalid_format",
				format: "cidrv6",
				input: payload.value,
				inst,
				continue: !def.abort
			});
		}
	};
});
function isValidBase64(data) {
	if (data === "") return true;
	if (/\s/.test(data)) return false;
	if (data.length % 4 !== 0) return false;
	try {
		atob(data);
		return true;
	} catch {
		return false;
	}
}
const $ZodBase64 = /*@__PURE__*/ $constructor("$ZodBase64", (inst, def) => {
	def.pattern ?? (def.pattern = base64$1);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.contentEncoding = "base64";
	inst._zod.check = (payload) => {
		if (isValidBase64(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
function isValidBase64URL(data) {
	if (!base64url$1.test(data)) return false;
	const base64 = data.replace(/[-_]/g, (c) => c === "-" ? "+" : "/");
	return isValidBase64(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
}
const $ZodBase64URL = /*@__PURE__*/ $constructor("$ZodBase64URL", (inst, def) => {
	def.pattern ?? (def.pattern = base64url$1);
	$ZodStringFormat.init(inst, def);
	inst._zod.bag.contentEncoding = "base64url";
	inst._zod.check = (payload) => {
		if (isValidBase64URL(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "base64url",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodE164 = /*@__PURE__*/ $constructor("$ZodE164", (inst, def) => {
	def.pattern ?? (def.pattern = e164$1);
	$ZodStringFormat.init(inst, def);
});
function isValidJWT(token, algorithm = null) {
	try {
		const tokensParts = token.split(".");
		if (tokensParts.length !== 3) return false;
		const [header] = tokensParts;
		if (!header) return false;
		const parsedHeader = JSON.parse(atob(header));
		if ("typ" in parsedHeader && parsedHeader?.typ !== "JWT") return false;
		if (!parsedHeader.alg) return false;
		if (algorithm && (!("alg" in parsedHeader) || parsedHeader.alg !== algorithm)) return false;
		return true;
	} catch {
		return false;
	}
}
const $ZodJWT = /*@__PURE__*/ $constructor("$ZodJWT", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (isValidJWT(payload.value, def.alg)) return;
		payload.issues.push({
			code: "invalid_format",
			format: "jwt",
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodCustomStringFormat = /*@__PURE__*/ $constructor("$ZodCustomStringFormat", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	inst._zod.check = (payload) => {
		if (def.fn(payload.value)) return;
		payload.issues.push({
			code: "invalid_format",
			format: def.format,
			input: payload.value,
			inst,
			continue: !def.abort
		});
	};
});
const $ZodNumber = /*@__PURE__*/ $constructor("$ZodNumber", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = inst._zod.bag.pattern ?? number$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Number(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "number" && !Number.isNaN(input) && Number.isFinite(input)) return payload;
		const received = typeof input === "number" ? Number.isNaN(input) ? "NaN" : !Number.isFinite(input) ? "Infinity" : void 0 : void 0;
		payload.issues.push({
			expected: "number",
			code: "invalid_type",
			input,
			inst,
			...received ? { received } : {}
		});
		return payload;
	};
});
const $ZodNumberFormat = /*@__PURE__*/ $constructor("$ZodNumberFormat", (inst, def) => {
	$ZodCheckNumberFormat.init(inst, def);
	$ZodNumber.init(inst, def);
});
const $ZodBoolean = /*@__PURE__*/ $constructor("$ZodBoolean", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = boolean$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = Boolean(payload.value);
		} catch (_) {}
		const input = payload.value;
		if (typeof input === "boolean") return payload;
		payload.issues.push({
			expected: "boolean",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodBigInt = /*@__PURE__*/ $constructor("$ZodBigInt", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = bigint$1;
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = BigInt(payload.value);
		} catch (_) {}
		if (typeof payload.value === "bigint") return payload;
		payload.issues.push({
			expected: "bigint",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodBigIntFormat = /*@__PURE__*/ $constructor("$ZodBigIntFormat", (inst, def) => {
	$ZodCheckBigIntFormat.init(inst, def);
	$ZodBigInt.init(inst, def);
});
const $ZodSymbol = /*@__PURE__*/ $constructor("$ZodSymbol", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (typeof input === "symbol") return payload;
		payload.issues.push({
			expected: "symbol",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodUndefined = /*@__PURE__*/ $constructor("$ZodUndefined", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = _undefined$2;
	inst._zod.values = /* @__PURE__ */ new Set([void 0]);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (typeof input === "undefined") return payload;
		payload.issues.push({
			expected: "undefined",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodNull = /*@__PURE__*/ $constructor("$ZodNull", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.pattern = _null$2;
	inst._zod.values = /* @__PURE__ */ new Set([null]);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (input === null) return payload;
		payload.issues.push({
			expected: "null",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodAny = /*@__PURE__*/ $constructor("$ZodAny", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
const $ZodUnknown = /*@__PURE__*/ $constructor("$ZodUnknown", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload) => payload;
});
const $ZodNever = /*@__PURE__*/ $constructor("$ZodNever", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		payload.issues.push({
			expected: "never",
			code: "invalid_type",
			input: payload.value,
			inst
		});
		return payload;
	};
});
const $ZodVoid = /*@__PURE__*/ $constructor("$ZodVoid", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (typeof input === "undefined") return payload;
		payload.issues.push({
			expected: "void",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodDate = /*@__PURE__*/ $constructor("$ZodDate", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		if (def.coerce) try {
			payload.value = new Date(payload.value);
		} catch (_err) {}
		const input = payload.value;
		const isDate = input instanceof Date;
		if (isDate && !Number.isNaN(input.getTime())) return payload;
		payload.issues.push({
			expected: "date",
			code: "invalid_type",
			input,
			...isDate ? { received: "Invalid Date" } : {},
			inst
		});
		return payload;
	};
});
function handleArrayResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
const $ZodArray = /*@__PURE__*/ $constructor("$ZodArray", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				expected: "array",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = Array(input.length);
		const proms = [];
		for (let i = 0; i < input.length; i++) {
			const item = input[i];
			const result = def.element._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleArrayResult(result, payload, i)));
			else handleArrayResult(result, payload, i);
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
function handlePropertyResult(result, final, key, input, isOptionalIn, isOptionalOut) {
	const isPresent = key in input;
	if (result.issues.length) {
		if (isOptionalIn && isOptionalOut && !isPresent) return;
		final.issues.push(...prefixIssues(key, result.issues));
	}
	if (!isPresent && !isOptionalIn) {
		if (!result.issues.length) final.issues.push({
			code: "invalid_type",
			expected: "nonoptional",
			input: void 0,
			path: [key]
		});
		return;
	}
	if (result.value === void 0) {
		if (isPresent) final.value[key] = void 0;
	} else final.value[key] = result.value;
}
function normalizeDef(def) {
	const keys = Object.keys(def.shape);
	for (const k of keys) if (!def.shape?.[k]?._zod?.traits?.has("$ZodType")) throw new Error(`Invalid element at key "${k}": expected a Zod schema`);
	const okeys = optionalKeys(def.shape);
	return {
		...def,
		keys,
		keySet: new Set(keys),
		numKeys: keys.length,
		optionalKeys: new Set(okeys)
	};
}
function handleCatchall(proms, input, payload, ctx, def, inst) {
	const unrecognized = [];
	const keySet = def.keySet;
	const _catchall = def.catchall._zod;
	const t = _catchall.def.type;
	const isOptionalIn = _catchall.optin === "optional";
	const isOptionalOut = _catchall.optout === "optional";
	for (const key in input) {
		if (key === "__proto__") continue;
		if (keySet.has(key)) continue;
		if (t === "never") {
			unrecognized.push(key);
			continue;
		}
		const r = _catchall.run({
			value: input[key],
			issues: []
		}, ctx);
		if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut)));
		else handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
	}
	if (unrecognized.length) payload.issues.push({
		code: "unrecognized_keys",
		keys: unrecognized,
		input,
		inst
	});
	if (!proms.length) return payload;
	return Promise.all(proms).then(() => {
		return payload;
	});
}
const $ZodObject = /*@__PURE__*/ $constructor("$ZodObject", (inst, def) => {
	$ZodType.init(inst, def);
	if (!Object.getOwnPropertyDescriptor(def, "shape")?.get) {
		const sh = def.shape;
		Object.defineProperty(def, "shape", { get: () => {
			const newSh = { ...sh };
			Object.defineProperty(def, "shape", { value: newSh });
			return newSh;
		} });
	}
	const _normalized = cached(() => normalizeDef(def));
	defineLazy(inst._zod, "propValues", () => {
		const shape = def.shape;
		const propValues = {};
		for (const key in shape) {
			const field = shape[key]._zod;
			if (field.values) {
				propValues[key] ?? (propValues[key] = /* @__PURE__ */ new Set());
				for (const v of field.values) propValues[key].add(v);
			}
		}
		return propValues;
	});
	const isObject$1 = isObject;
	const catchall = def.catchall;
	let value;
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$1(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		payload.value = {};
		const proms = [];
		const shape = value.shape;
		for (const key of value.keys) {
			const el = shape[key];
			const isOptionalIn = el._zod.optin === "optional";
			const isOptionalOut = el._zod.optout === "optional";
			const r = el._zod.run({
				value: input[key],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((r) => handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut)));
			else handlePropertyResult(r, payload, key, input, isOptionalIn, isOptionalOut);
		}
		if (!catchall) return proms.length ? Promise.all(proms).then(() => payload) : payload;
		return handleCatchall(proms, input, payload, ctx, _normalized.value, inst);
	};
});
const $ZodObjectJIT = /*@__PURE__*/ $constructor("$ZodObjectJIT", (inst, def) => {
	$ZodObject.init(inst, def);
	const superParse = inst._zod.parse;
	const _normalized = cached(() => normalizeDef(def));
	const generateFastpass = (shape) => {
		const doc = new Doc([
			"shape",
			"payload",
			"ctx"
		]);
		const normalized = _normalized.value;
		const parseStr = (key) => {
			const k = esc(key);
			return `shape[${k}]._zod.run({ value: input[${k}], issues: [] }, ctx)`;
		};
		doc.write(`const input = payload.value;`);
		const ids = Object.create(null);
		let counter = 0;
		for (const key of normalized.keys) ids[key] = `key_${counter++}`;
		doc.write(`const newResult = {};`);
		for (const key of normalized.keys) {
			const id = ids[key];
			const k = esc(key);
			const schema = shape[key];
			const isOptionalIn = schema?._zod?.optin === "optional";
			const isOptionalOut = schema?._zod?.optout === "optional";
			doc.write(`const ${id} = ${parseStr(key)};`);
			if (isOptionalIn && isOptionalOut) doc.write(`
        if (${id}.issues.length) {
          if (${k} in input) {
            payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
              ...iss,
              path: iss.path ? [${k}, ...iss.path] : [${k}]
            })));
          }
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
			else if (!isOptionalIn) doc.write(`
        const ${id}_present = ${k} in input;
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        if (!${id}_present && !${id}.issues.length) {
          payload.issues.push({
            code: "invalid_type",
            expected: "nonoptional",
            input: undefined,
            path: [${k}]
          });
        }

        if (${id}_present) {
          if (${id}.value === undefined) {
            newResult[${k}] = undefined;
          } else {
            newResult[${k}] = ${id}.value;
          }
        }

      `);
			else doc.write(`
        if (${id}.issues.length) {
          payload.issues = payload.issues.concat(${id}.issues.map(iss => ({
            ...iss,
            path: iss.path ? [${k}, ...iss.path] : [${k}]
          })));
        }
        
        if (${id}.value === undefined) {
          if (${k} in input) {
            newResult[${k}] = undefined;
          }
        } else {
          newResult[${k}] = ${id}.value;
        }
        
      `);
		}
		doc.write(`payload.value = newResult;`);
		doc.write(`return payload;`);
		const fn = doc.compile();
		return (payload, ctx) => fn(shape, payload, ctx);
	};
	let fastpass;
	const isObject$2 = isObject;
	const jit = !globalConfig.jitless;
	const fastEnabled = jit && allowsEval.value;
	const catchall = def.catchall;
	let value;
	inst._zod.parse = (payload, ctx) => {
		value ?? (value = _normalized.value);
		const input = payload.value;
		if (!isObject$2(input)) {
			payload.issues.push({
				expected: "object",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		if (jit && fastEnabled && ctx?.async === false && ctx.jitless !== true) {
			if (!fastpass) fastpass = generateFastpass(def.shape);
			payload = fastpass(payload, ctx);
			if (!catchall) return payload;
			return handleCatchall([], input, payload, ctx, value, inst);
		}
		return superParse(payload, ctx);
	};
});
function handleUnionResults(results, final, inst, ctx) {
	for (const result of results) if (result.issues.length === 0) {
		final.value = result.value;
		return final;
	}
	const nonaborted = results.filter((r) => !aborted(r));
	if (nonaborted.length === 1) {
		final.value = nonaborted[0].value;
		return nonaborted[0];
	}
	final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	});
	return final;
}
const $ZodUnion = /*@__PURE__*/ $constructor("$ZodUnion", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "optin", () => def.options.some((o) => o._zod.optin === "optional") ? "optional" : void 0);
	defineLazy(inst._zod, "optout", () => def.options.some((o) => o._zod.optout === "optional") ? "optional" : void 0);
	defineLazy(inst._zod, "values", () => {
		if (def.options.every((o) => o._zod.values)) return new Set(def.options.flatMap((option) => Array.from(option._zod.values)));
	});
	defineLazy(inst._zod, "pattern", () => {
		if (def.options.every((o) => o._zod.pattern)) {
			const patterns = def.options.map((o) => o._zod.pattern);
			return new RegExp(`^(${patterns.map((p) => cleanRegex(p.source)).join("|")})$`);
		}
	});
	const first = def.options.length === 1 ? def.options[0]._zod.run : null;
	inst._zod.parse = (payload, ctx) => {
		if (first) return first(payload, ctx);
		let async = false;
		const results = [];
		for (const option of def.options) {
			const result = option._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) {
				results.push(result);
				async = true;
			} else {
				if (result.issues.length === 0) return result;
				results.push(result);
			}
		}
		if (!async) return handleUnionResults(results, payload, inst, ctx);
		return Promise.all(results).then((results) => {
			return handleUnionResults(results, payload, inst, ctx);
		});
	};
});
function handleExclusiveUnionResults(results, final, inst, ctx) {
	const successes = results.filter((r) => r.issues.length === 0);
	if (successes.length === 1) {
		final.value = successes[0].value;
		return final;
	}
	if (successes.length === 0) final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: results.map((result) => result.issues.map((iss) => finalizeIssue(iss, ctx, config())))
	});
	else final.issues.push({
		code: "invalid_union",
		input: final.value,
		inst,
		errors: [],
		inclusive: false
	});
	return final;
}
const $ZodXor = /*@__PURE__*/ $constructor("$ZodXor", (inst, def) => {
	$ZodUnion.init(inst, def);
	def.inclusive = false;
	const first = def.options.length === 1 ? def.options[0]._zod.run : null;
	inst._zod.parse = (payload, ctx) => {
		if (first) return first(payload, ctx);
		let async = false;
		const results = [];
		for (const option of def.options) {
			const result = option._zod.run({
				value: payload.value,
				issues: []
			}, ctx);
			if (result instanceof Promise) {
				results.push(result);
				async = true;
			} else results.push(result);
		}
		if (!async) return handleExclusiveUnionResults(results, payload, inst, ctx);
		return Promise.all(results).then((results) => {
			return handleExclusiveUnionResults(results, payload, inst, ctx);
		});
	};
});
const $ZodDiscriminatedUnion = /*@__PURE__*/ $constructor("$ZodDiscriminatedUnion", (inst, def) => {
	def.inclusive = false;
	$ZodUnion.init(inst, def);
	const _super = inst._zod.parse;
	defineLazy(inst._zod, "propValues", () => {
		const propValues = {};
		for (const option of def.options) {
			const pv = option._zod.propValues;
			if (!pv || Object.keys(pv).length === 0) throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(option)}"`);
			for (const [k, v] of Object.entries(pv)) {
				if (!propValues[k]) propValues[k] = /* @__PURE__ */ new Set();
				for (const val of v) propValues[k].add(val);
			}
		}
		return propValues;
	});
	const disc = cached(() => {
		const opts = def.options;
		const map = /* @__PURE__ */ new Map();
		for (const o of opts) {
			const values = o._zod.propValues?.[def.discriminator];
			if (!values || values.size === 0) throw new Error(`Invalid discriminated union option at index "${def.options.indexOf(o)}"`);
			for (const v of values) {
				if (map.has(v)) throw new Error(`Duplicate discriminator value "${String(v)}"`);
				map.set(v, o);
			}
		}
		return map;
	});
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!isObject(input)) {
			payload.issues.push({
				code: "invalid_type",
				expected: "object",
				input,
				inst
			});
			return payload;
		}
		const opt = disc.value.get(input?.[def.discriminator]);
		if (opt) return opt._zod.run(payload, ctx);
		if (def.unionFallback || ctx.direction === "backward") return _super(payload, ctx);
		payload.issues.push({
			code: "invalid_union",
			errors: [],
			note: "No matching discriminator",
			discriminator: def.discriminator,
			options: Array.from(disc.value.keys()),
			input,
			path: [def.discriminator],
			inst
		});
		return payload;
	};
});
const $ZodIntersection = /*@__PURE__*/ $constructor("$ZodIntersection", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		const left = def.left._zod.run({
			value: input,
			issues: []
		}, ctx);
		const right = def.right._zod.run({
			value: input,
			issues: []
		}, ctx);
		if (left instanceof Promise || right instanceof Promise) return Promise.all([left, right]).then(([left, right]) => {
			return handleIntersectionResults(payload, left, right);
		});
		return handleIntersectionResults(payload, left, right);
	};
});
function mergeValues(a, b) {
	if (a === b) return {
		valid: true,
		data: a
	};
	if (a instanceof Date && b instanceof Date && +a === +b) return {
		valid: true,
		data: a
	};
	if (isPlainObject(a) && isPlainObject(b)) {
		const bKeys = Object.keys(b);
		const sharedKeys = Object.keys(a).filter((key) => bKeys.indexOf(key) !== -1);
		const newObj = {
			...a,
			...b
		};
		for (const key of sharedKeys) {
			const sharedValue = mergeValues(a[key], b[key]);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [key, ...sharedValue.mergeErrorPath]
			};
			newObj[key] = sharedValue.data;
		}
		return {
			valid: true,
			data: newObj
		};
	}
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return {
			valid: false,
			mergeErrorPath: []
		};
		const newArray = [];
		for (let index = 0; index < a.length; index++) {
			const itemA = a[index];
			const itemB = b[index];
			const sharedValue = mergeValues(itemA, itemB);
			if (!sharedValue.valid) return {
				valid: false,
				mergeErrorPath: [index, ...sharedValue.mergeErrorPath]
			};
			newArray.push(sharedValue.data);
		}
		return {
			valid: true,
			data: newArray
		};
	}
	return {
		valid: false,
		mergeErrorPath: []
	};
}
function handleIntersectionResults(result, left, right) {
	const unrecKeys = /* @__PURE__ */ new Map();
	let unrecIssue;
	for (const iss of left.issues) if (iss.code === "unrecognized_keys") {
		unrecIssue ?? (unrecIssue = iss);
		for (const k of iss.keys) {
			if (!unrecKeys.has(k)) unrecKeys.set(k, {});
			unrecKeys.get(k).l = true;
		}
	} else result.issues.push(iss);
	for (const iss of right.issues) if (iss.code === "unrecognized_keys") for (const k of iss.keys) {
		if (!unrecKeys.has(k)) unrecKeys.set(k, {});
		unrecKeys.get(k).r = true;
	}
	else result.issues.push(iss);
	const bothKeys = [...unrecKeys].filter(([, f]) => f.l && f.r).map(([k]) => k);
	if (bothKeys.length && unrecIssue) result.issues.push({
		...unrecIssue,
		keys: bothKeys
	});
	if (aborted(result)) return result;
	const merged = mergeValues(left.value, right.value);
	if (!merged.valid) throw new Error(`Unmergable intersection. Error path: ${JSON.stringify(merged.mergeErrorPath)}`);
	result.value = merged.data;
	return result;
}
const $ZodTuple = /*@__PURE__*/ $constructor("$ZodTuple", (inst, def) => {
	$ZodType.init(inst, def);
	const items = def.items;
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!Array.isArray(input)) {
			payload.issues.push({
				input,
				inst,
				expected: "tuple",
				code: "invalid_type"
			});
			return payload;
		}
		payload.value = [];
		const proms = [];
		const optinStart = getTupleOptStart(items, "optin");
		const optoutStart = getTupleOptStart(items, "optout");
		if (!def.rest) {
			if (input.length < optinStart) {
				payload.issues.push({
					code: "too_small",
					minimum: optinStart,
					inclusive: true,
					input,
					inst,
					origin: "array"
				});
				return payload;
			}
			if (input.length > items.length) payload.issues.push({
				code: "too_big",
				maximum: items.length,
				inclusive: true,
				input,
				inst,
				origin: "array"
			});
		}
		const itemResults = new Array(items.length);
		for (let i = 0; i < items.length; i++) {
			const r = items[i]._zod.run({
				value: input[i],
				issues: []
			}, ctx);
			if (r instanceof Promise) proms.push(r.then((rr) => {
				itemResults[i] = rr;
			}));
			else itemResults[i] = r;
		}
		if (def.rest) {
			let i = items.length - 1;
			const rest = input.slice(items.length);
			for (const el of rest) {
				i++;
				const result = def.rest._zod.run({
					value: el,
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((r) => handleTupleResult(r, payload, i)));
				else handleTupleResult(result, payload, i);
			}
		}
		if (proms.length) return Promise.all(proms).then(() => handleTupleResults(itemResults, payload, items, input, optoutStart));
		return handleTupleResults(itemResults, payload, items, input, optoutStart);
	};
});
function getTupleOptStart(items, key) {
	for (let i = items.length - 1; i >= 0; i--) if (items[i]._zod[key] !== "optional") return i + 1;
	return 0;
}
function handleTupleResult(result, final, index) {
	if (result.issues.length) final.issues.push(...prefixIssues(index, result.issues));
	final.value[index] = result.value;
}
function handleTupleResults(itemResults, final, items, input, optoutStart) {
	for (let i = 0; i < items.length; i++) {
		const r = itemResults[i];
		const isPresent = i < input.length;
		if (r.issues.length) {
			if (!isPresent && i >= optoutStart) {
				final.value.length = i;
				break;
			}
			final.issues.push(...prefixIssues(i, r.issues));
		}
		final.value[i] = r.value;
	}
	for (let i = final.value.length - 1; i >= input.length; i--) if (items[i]._zod.optout === "optional" && final.value[i] === void 0) final.value.length = i;
	else break;
	return final;
}
const $ZodRecord = /*@__PURE__*/ $constructor("$ZodRecord", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!isPlainObject(input)) {
			payload.issues.push({
				expected: "record",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		const proms = [];
		const values = def.keyType._zod.values;
		if (values) {
			payload.value = {};
			const recordKeys = /* @__PURE__ */ new Set();
			for (const key of values) if (typeof key === "string" || typeof key === "number" || typeof key === "symbol") {
				recordKeys.add(typeof key === "number" ? key.toString() : key);
				const keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (keyResult.issues.length) {
					payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const outKey = keyResult.value;
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[outKey] = result.value;
				}
			}
			let unrecognized;
			for (const key in input) if (!recordKeys.has(key)) {
				unrecognized = unrecognized ?? [];
				unrecognized.push(key);
			}
			if (unrecognized && unrecognized.length > 0) payload.issues.push({
				code: "unrecognized_keys",
				input,
				inst,
				keys: unrecognized
			});
		} else {
			payload.value = {};
			for (const key of Reflect.ownKeys(input)) {
				if (key === "__proto__") continue;
				if (!Object.prototype.propertyIsEnumerable.call(input, key)) continue;
				let keyResult = def.keyType._zod.run({
					value: key,
					issues: []
				}, ctx);
				if (keyResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
				if (typeof key === "string" && number$1.test(key) && keyResult.issues.length) {
					const retryResult = def.keyType._zod.run({
						value: Number(key),
						issues: []
					}, ctx);
					if (retryResult instanceof Promise) throw new Error("Async schemas not supported in object keys currently");
					if (retryResult.issues.length === 0) keyResult = retryResult;
				}
				if (keyResult.issues.length) {
					if (def.mode === "loose") payload.value[key] = input[key];
					else payload.issues.push({
						code: "invalid_key",
						origin: "record",
						issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config())),
						input: key,
						path: [key],
						inst
					});
					continue;
				}
				const result = def.valueType._zod.run({
					value: input[key],
					issues: []
				}, ctx);
				if (result instanceof Promise) proms.push(result.then((result) => {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[keyResult.value] = result.value;
				}));
				else {
					if (result.issues.length) payload.issues.push(...prefixIssues(key, result.issues));
					payload.value[keyResult.value] = result.value;
				}
			}
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
const $ZodMap = /*@__PURE__*/ $constructor("$ZodMap", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!(input instanceof Map)) {
			payload.issues.push({
				expected: "map",
				code: "invalid_type",
				input,
				inst
			});
			return payload;
		}
		const proms = [];
		payload.value = /* @__PURE__ */ new Map();
		for (const [key, value] of input) {
			const keyResult = def.keyType._zod.run({
				value: key,
				issues: []
			}, ctx);
			const valueResult = def.valueType._zod.run({
				value,
				issues: []
			}, ctx);
			if (keyResult instanceof Promise || valueResult instanceof Promise) proms.push(Promise.all([keyResult, valueResult]).then(([keyResult, valueResult]) => {
				handleMapResult(keyResult, valueResult, payload, key, input, inst, ctx);
			}));
			else handleMapResult(keyResult, valueResult, payload, key, input, inst, ctx);
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
function handleMapResult(keyResult, valueResult, final, key, input, inst, ctx) {
	if (keyResult.issues.length) {
		if (propertyKeyTypes.has(typeof key)) final.issues.push(...prefixIssues(key, keyResult.issues));
		else final.issues.push({
			code: "invalid_key",
			origin: "map",
			input,
			inst,
			issues: keyResult.issues.map((iss) => finalizeIssue(iss, ctx, config()))
		});
	}
	if (valueResult.issues.length) {
		if (propertyKeyTypes.has(typeof key)) final.issues.push(...prefixIssues(key, valueResult.issues));
		else final.issues.push({
			origin: "map",
			code: "invalid_element",
			input,
			inst,
			key,
			issues: valueResult.issues.map((iss) => finalizeIssue(iss, ctx, config()))
		});
	}
	final.value.set(keyResult.value, valueResult.value);
}
const $ZodSet = /*@__PURE__*/ $constructor("$ZodSet", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		const input = payload.value;
		if (!(input instanceof Set)) {
			payload.issues.push({
				input,
				inst,
				expected: "set",
				code: "invalid_type"
			});
			return payload;
		}
		const proms = [];
		payload.value = /* @__PURE__ */ new Set();
		for (const item of input) {
			const result = def.valueType._zod.run({
				value: item,
				issues: []
			}, ctx);
			if (result instanceof Promise) proms.push(result.then((result) => handleSetResult(result, payload)));
			else handleSetResult(result, payload);
		}
		if (proms.length) return Promise.all(proms).then(() => payload);
		return payload;
	};
});
function handleSetResult(result, final) {
	if (result.issues.length) final.issues.push(...result.issues);
	final.value.add(result.value);
}
const $ZodEnum = /*@__PURE__*/ $constructor("$ZodEnum", (inst, def) => {
	$ZodType.init(inst, def);
	const values = getEnumValues(def.entries);
	const valuesSet = new Set(values);
	inst._zod.values = valuesSet;
	inst._zod.pattern = new RegExp(`^(${values.filter((k) => propertyKeyTypes.has(typeof k)).map((o) => typeof o === "string" ? escapeRegex(o) : o.toString()).join("|")})$`);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (valuesSet.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodLiteral = /*@__PURE__*/ $constructor("$ZodLiteral", (inst, def) => {
	$ZodType.init(inst, def);
	if (def.values.length === 0) throw new Error("Cannot create literal schema with no valid values");
	const values = new Set(def.values);
	inst._zod.values = values;
	inst._zod.pattern = new RegExp(`^(${def.values.map((o) => typeof o === "string" ? escapeRegex(o) : o ? escapeRegex(o.toString()) : String(o)).join("|")})$`);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (values.has(input)) return payload;
		payload.issues.push({
			code: "invalid_value",
			values: def.values,
			input,
			inst
		});
		return payload;
	};
});
const $ZodFile = /*@__PURE__*/ $constructor("$ZodFile", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		const input = payload.value;
		if (input instanceof File) return payload;
		payload.issues.push({
			expected: "file",
			code: "invalid_type",
			input,
			inst
		});
		return payload;
	};
});
const $ZodTransform = /*@__PURE__*/ $constructor("$ZodTransform", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		const _out = def.transform(payload.value, payload);
		if (ctx.async) return (_out instanceof Promise ? _out : Promise.resolve(_out)).then((output) => {
			payload.value = output;
			payload.fallback = true;
			return payload;
		});
		if (_out instanceof Promise) throw new $ZodAsyncError();
		payload.value = _out;
		payload.fallback = true;
		return payload;
	};
});
function handleOptionalResult(result, input) {
	if (input === void 0 && (result.issues.length || result.fallback)) return {
		issues: [],
		value: void 0
	};
	return result;
}
const $ZodOptional = /*@__PURE__*/ $constructor("$ZodOptional", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	inst._zod.optout = "optional";
	defineLazy(inst._zod, "values", () => {
		return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, void 0]) : void 0;
	});
	defineLazy(inst._zod, "pattern", () => {
		const pattern = def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)})?$`) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (def.innerType._zod.optin === "optional") {
			const input = payload.value;
			const result = def.innerType._zod.run(payload, ctx);
			if (result instanceof Promise) return result.then((r) => handleOptionalResult(r, input));
			return handleOptionalResult(result, input);
		}
		if (payload.value === void 0) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodExactOptional = /*@__PURE__*/ $constructor("$ZodExactOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	defineLazy(inst._zod, "values", () => def.innerType._zod.values);
	defineLazy(inst._zod, "pattern", () => def.innerType._zod.pattern);
	inst._zod.parse = (payload, ctx) => {
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNullable = /*@__PURE__*/ $constructor("$ZodNullable", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "optin", () => def.innerType._zod.optin);
	defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
	defineLazy(inst._zod, "pattern", () => {
		const pattern = def.innerType._zod.pattern;
		return pattern ? new RegExp(`^(${cleanRegex(pattern.source)}|null)$`) : void 0;
	});
	defineLazy(inst._zod, "values", () => {
		return def.innerType._zod.values ? /* @__PURE__ */ new Set([...def.innerType._zod.values, null]) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		if (payload.value === null) return payload;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodDefault = /*@__PURE__*/ $constructor("$ZodDefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	defineLazy(inst._zod, "values", () => def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) {
			payload.value = def.defaultValue;
			/**
			* $ZodDefault returns the default value immediately in forward direction.
			* It doesn't pass the default value into the validator ("prefault"). There's no reason to pass the default value through validation. The validity of the default is enforced by TypeScript statically. Otherwise, it's the responsibility of the user to ensure the default is valid. In the case of pipes with divergent in/out types, you can specify the default on the `in` schema of your ZodPipe to set a "prefault" for the pipe.   */
			return payload;
		}
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleDefaultResult(result, def));
		return handleDefaultResult(result, def);
	};
});
function handleDefaultResult(payload, def) {
	if (payload.value === void 0) payload.value = def.defaultValue;
	return payload;
}
const $ZodPrefault = /*@__PURE__*/ $constructor("$ZodPrefault", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	defineLazy(inst._zod, "values", () => def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		if (payload.value === void 0) payload.value = def.defaultValue;
		return def.innerType._zod.run(payload, ctx);
	};
});
const $ZodNonOptional = /*@__PURE__*/ $constructor("$ZodNonOptional", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "values", () => {
		const v = def.innerType._zod.values;
		return v ? new Set([...v].filter((x) => x !== void 0)) : void 0;
	});
	inst._zod.parse = (payload, ctx) => {
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => handleNonOptionalResult(result, inst));
		return handleNonOptionalResult(result, inst);
	};
});
function handleNonOptionalResult(payload, inst) {
	if (!payload.issues.length && payload.value === void 0) payload.issues.push({
		code: "invalid_type",
		expected: "nonoptional",
		input: payload.value,
		inst
	});
	return payload;
}
const $ZodSuccess = /*@__PURE__*/ $constructor("$ZodSuccess", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") throw new $ZodEncodeError("ZodSuccess");
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => {
			payload.value = result.issues.length === 0;
			return payload;
		});
		payload.value = result.issues.length === 0;
		return payload;
	};
});
const $ZodCatch = /*@__PURE__*/ $constructor("$ZodCatch", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.optin = "optional";
	defineLazy(inst._zod, "optout", () => def.innerType._zod.optout);
	defineLazy(inst._zod, "values", () => def.innerType._zod.values);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then((result) => {
			payload.value = result.value;
			if (result.issues.length) {
				payload.value = def.catchValue({
					...payload,
					error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
					input: payload.value
				});
				payload.issues = [];
				payload.fallback = true;
			}
			return payload;
		});
		payload.value = result.value;
		if (result.issues.length) {
			payload.value = def.catchValue({
				...payload,
				error: { issues: result.issues.map((iss) => finalizeIssue(iss, ctx, config())) },
				input: payload.value
			});
			payload.issues = [];
			payload.fallback = true;
		}
		return payload;
	};
});
const $ZodNaN = /*@__PURE__*/ $constructor("$ZodNaN", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _ctx) => {
		if (typeof payload.value !== "number" || !Number.isNaN(payload.value)) {
			payload.issues.push({
				input: payload.value,
				inst,
				expected: "nan",
				code: "invalid_type"
			});
			return payload;
		}
		return payload;
	};
});
const $ZodPipe = /*@__PURE__*/ $constructor("$ZodPipe", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "values", () => def.in._zod.values);
	defineLazy(inst._zod, "optin", () => def.in._zod.optin);
	defineLazy(inst._zod, "optout", () => def.out._zod.optout);
	defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") {
			const right = def.out._zod.run(payload, ctx);
			if (right instanceof Promise) return right.then((right) => handlePipeResult(right, def.in, ctx));
			return handlePipeResult(right, def.in, ctx);
		}
		const left = def.in._zod.run(payload, ctx);
		if (left instanceof Promise) return left.then((left) => handlePipeResult(left, def.out, ctx));
		return handlePipeResult(left, def.out, ctx);
	};
});
function handlePipeResult(left, next, ctx) {
	if (left.issues.length) {
		left.aborted = true;
		return left;
	}
	return next._zod.run({
		value: left.value,
		issues: left.issues,
		fallback: left.fallback
	}, ctx);
}
const $ZodCodec = /*@__PURE__*/ $constructor("$ZodCodec", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "values", () => def.in._zod.values);
	defineLazy(inst._zod, "optin", () => def.in._zod.optin);
	defineLazy(inst._zod, "optout", () => def.out._zod.optout);
	defineLazy(inst._zod, "propValues", () => def.in._zod.propValues);
	inst._zod.parse = (payload, ctx) => {
		if ((ctx.direction || "forward") === "forward") {
			const left = def.in._zod.run(payload, ctx);
			if (left instanceof Promise) return left.then((left) => handleCodecAResult(left, def, ctx));
			return handleCodecAResult(left, def, ctx);
		} else {
			const right = def.out._zod.run(payload, ctx);
			if (right instanceof Promise) return right.then((right) => handleCodecAResult(right, def, ctx));
			return handleCodecAResult(right, def, ctx);
		}
	};
});
function handleCodecAResult(result, def, ctx) {
	if (result.issues.length) {
		result.aborted = true;
		return result;
	}
	if ((ctx.direction || "forward") === "forward") {
		const transformed = def.transform(result.value, result);
		if (transformed instanceof Promise) return transformed.then((value) => handleCodecTxResult(result, value, def.out, ctx));
		return handleCodecTxResult(result, transformed, def.out, ctx);
	} else {
		const transformed = def.reverseTransform(result.value, result);
		if (transformed instanceof Promise) return transformed.then((value) => handleCodecTxResult(result, value, def.in, ctx));
		return handleCodecTxResult(result, transformed, def.in, ctx);
	}
}
function handleCodecTxResult(left, value, nextSchema, ctx) {
	if (left.issues.length) {
		left.aborted = true;
		return left;
	}
	return nextSchema._zod.run({
		value,
		issues: left.issues
	}, ctx);
}
const $ZodPreprocess = /*@__PURE__*/ $constructor("$ZodPreprocess", (inst, def) => {
	$ZodPipe.init(inst, def);
});
const $ZodReadonly = /*@__PURE__*/ $constructor("$ZodReadonly", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "propValues", () => def.innerType._zod.propValues);
	defineLazy(inst._zod, "values", () => def.innerType._zod.values);
	defineLazy(inst._zod, "optin", () => def.innerType?._zod?.optin);
	defineLazy(inst._zod, "optout", () => def.innerType?._zod?.optout);
	inst._zod.parse = (payload, ctx) => {
		if (ctx.direction === "backward") return def.innerType._zod.run(payload, ctx);
		const result = def.innerType._zod.run(payload, ctx);
		if (result instanceof Promise) return result.then(handleReadonlyResult);
		return handleReadonlyResult(result);
	};
});
function handleReadonlyResult(payload) {
	payload.value = Object.freeze(payload.value);
	return payload;
}
const $ZodTemplateLiteral = /*@__PURE__*/ $constructor("$ZodTemplateLiteral", (inst, def) => {
	$ZodType.init(inst, def);
	const regexParts = [];
	for (const part of def.parts) if (typeof part === "object" && part !== null) {
		if (!part._zod.pattern) throw new Error(`Invalid template literal part, no pattern found: ${[...part._zod.traits].shift()}`);
		const source = part._zod.pattern instanceof RegExp ? part._zod.pattern.source : part._zod.pattern;
		if (!source) throw new Error(`Invalid template literal part: ${part._zod.traits}`);
		const start = source.startsWith("^") ? 1 : 0;
		const end = source.endsWith("$") ? source.length - 1 : source.length;
		regexParts.push(source.slice(start, end));
	} else if (part === null || primitiveTypes.has(typeof part)) regexParts.push(escapeRegex(`${part}`));
	else throw new Error(`Invalid template literal part: ${part}`);
	inst._zod.pattern = new RegExp(`^${regexParts.join("")}$`);
	inst._zod.parse = (payload, _ctx) => {
		if (typeof payload.value !== "string") {
			payload.issues.push({
				input: payload.value,
				inst,
				expected: "string",
				code: "invalid_type"
			});
			return payload;
		}
		inst._zod.pattern.lastIndex = 0;
		if (!inst._zod.pattern.test(payload.value)) {
			payload.issues.push({
				input: payload.value,
				inst,
				code: "invalid_format",
				format: def.format ?? "template_literal",
				pattern: inst._zod.pattern.source
			});
			return payload;
		}
		return payload;
	};
});
const $ZodFunction = /*@__PURE__*/ $constructor("$ZodFunction", (inst, def) => {
	$ZodType.init(inst, def);
	inst._def = def;
	inst._zod.def = def;
	inst.implement = (func) => {
		if (typeof func !== "function") throw new Error("implement() must be called with a function");
		return function(...args) {
			const parsedArgs = inst._def.input ? parse$1(inst._def.input, args) : args;
			const result = Reflect.apply(func, this, parsedArgs);
			if (inst._def.output) return parse$1(inst._def.output, result);
			return result;
		};
	};
	inst.implementAsync = (func) => {
		if (typeof func !== "function") throw new Error("implementAsync() must be called with a function");
		return async function(...args) {
			const parsedArgs = inst._def.input ? await parseAsync$1(inst._def.input, args) : args;
			const result = await Reflect.apply(func, this, parsedArgs);
			if (inst._def.output) return await parseAsync$1(inst._def.output, result);
			return result;
		};
	};
	inst._zod.parse = (payload, _ctx) => {
		if (typeof payload.value !== "function") {
			payload.issues.push({
				code: "invalid_type",
				expected: "function",
				input: payload.value,
				inst
			});
			return payload;
		}
		if (inst._def.output && inst._def.output._zod.def.type === "promise") payload.value = inst.implementAsync(payload.value);
		else payload.value = inst.implement(payload.value);
		return payload;
	};
	inst.input = (...args) => {
		const F = inst.constructor;
		if (Array.isArray(args[0])) return new F({
			type: "function",
			input: new $ZodTuple({
				type: "tuple",
				items: args[0],
				rest: args[1]
			}),
			output: inst._def.output
		});
		return new F({
			type: "function",
			input: args[0],
			output: inst._def.output
		});
	};
	inst.output = (output) => {
		const F = inst.constructor;
		return new F({
			type: "function",
			input: inst._def.input,
			output
		});
	};
	return inst;
});
const $ZodPromise = /*@__PURE__*/ $constructor("$ZodPromise", (inst, def) => {
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, ctx) => {
		return Promise.resolve(payload.value).then((inner) => def.innerType._zod.run({
			value: inner,
			issues: []
		}, ctx));
	};
});
const $ZodLazy = /*@__PURE__*/ $constructor("$ZodLazy", (inst, def) => {
	$ZodType.init(inst, def);
	defineLazy(inst._zod, "innerType", () => {
		const d = def;
		if (!d._cachedInner) d._cachedInner = def.getter();
		return d._cachedInner;
	});
	defineLazy(inst._zod, "pattern", () => inst._zod.innerType?._zod?.pattern);
	defineLazy(inst._zod, "propValues", () => inst._zod.innerType?._zod?.propValues);
	defineLazy(inst._zod, "optin", () => inst._zod.innerType?._zod?.optin ?? void 0);
	defineLazy(inst._zod, "optout", () => inst._zod.innerType?._zod?.optout ?? void 0);
	inst._zod.parse = (payload, ctx) => {
		return inst._zod.innerType._zod.run(payload, ctx);
	};
});
const $ZodCustom = /*@__PURE__*/ $constructor("$ZodCustom", (inst, def) => {
	$ZodCheck.init(inst, def);
	$ZodType.init(inst, def);
	inst._zod.parse = (payload, _) => {
		return payload;
	};
	inst._zod.check = (payload) => {
		const input = payload.value;
		const r = def.fn(input);
		if (r instanceof Promise) return r.then((r) => handleRefineResult(r, payload, input, inst));
		handleRefineResult(r, payload, input, inst);
	};
});
function handleRefineResult(result, payload, input, inst) {
	if (!result) {
		const _iss = {
			code: "custom",
			input,
			inst,
			path: [...inst._zod.def.path ?? []],
			continue: !inst._zod.def.abort
		};
		if (inst._zod.def.params) _iss.params = inst._zod.def.params;
		payload.issues.push(issue(_iss));
	}
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/registries.js
var _a;
var $ZodRegistry = class {
	constructor() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
	}
	add(schema, ..._meta) {
		const meta = _meta[0];
		this._map.set(schema, meta);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.set(meta.id, schema);
		return this;
	}
	clear() {
		this._map = /* @__PURE__ */ new WeakMap();
		this._idmap = /* @__PURE__ */ new Map();
		return this;
	}
	remove(schema) {
		const meta = this._map.get(schema);
		if (meta && typeof meta === "object" && "id" in meta) this._idmap.delete(meta.id);
		this._map.delete(schema);
		return this;
	}
	get(schema) {
		const p = schema._zod.parent;
		if (p) {
			const pm = { ...this.get(p) ?? {} };
			delete pm.id;
			const f = {
				...pm,
				...this._map.get(schema)
			};
			return Object.keys(f).length ? f : void 0;
		}
		return this._map.get(schema);
	}
	has(schema) {
		return this._map.has(schema);
	}
};
function registry() {
	return new $ZodRegistry();
}
(_a = globalThis).__zod_globalRegistry ?? (_a.__zod_globalRegistry = registry());
const globalRegistry = globalThis.__zod_globalRegistry;
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/api.js
// @__NO_SIDE_EFFECTS__
function _string(Class, params) {
	return new Class({
		type: "string",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _email(Class, params) {
	return new Class({
		type: "string",
		format: "email",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _guid(Class, params) {
	return new Class({
		type: "string",
		format: "guid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuid(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv4(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v4",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv6(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v6",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uuidv7(Class, params) {
	return new Class({
		type: "string",
		format: "uuid",
		check: "string_format",
		abort: false,
		version: "v7",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _url(Class, params) {
	return new Class({
		type: "string",
		format: "url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _emoji(Class, params) {
	return new Class({
		type: "string",
		format: "emoji",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _nanoid(Class, params) {
	return new Class({
		type: "string",
		format: "nanoid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link _cuid2} instead.
* See https://github.com/paralleldrive/cuid.
*/
// @__NO_SIDE_EFFECTS__
function _cuid(Class, params) {
	return new Class({
		type: "string",
		format: "cuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cuid2(Class, params) {
	return new Class({
		type: "string",
		format: "cuid2",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ulid(Class, params) {
	return new Class({
		type: "string",
		format: "ulid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _xid(Class, params) {
	return new Class({
		type: "string",
		format: "xid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ksuid(Class, params) {
	return new Class({
		type: "string",
		format: "ksuid",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv4(Class, params) {
	return new Class({
		type: "string",
		format: "ipv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _ipv6(Class, params) {
	return new Class({
		type: "string",
		format: "ipv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _mac(Class, params) {
	return new Class({
		type: "string",
		format: "mac",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv4(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv4",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _cidrv6(Class, params) {
	return new Class({
		type: "string",
		format: "cidrv6",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64(Class, params) {
	return new Class({
		type: "string",
		format: "base64",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _base64url(Class, params) {
	return new Class({
		type: "string",
		format: "base64url",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _e164(Class, params) {
	return new Class({
		type: "string",
		format: "e164",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _jwt(Class, params) {
	return new Class({
		type: "string",
		format: "jwt",
		check: "string_format",
		abort: false,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDateTime(Class, params) {
	return new Class({
		type: "string",
		format: "datetime",
		check: "string_format",
		offset: false,
		local: false,
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDate(Class, params) {
	return new Class({
		type: "string",
		format: "date",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoTime(Class, params) {
	return new Class({
		type: "string",
		format: "time",
		check: "string_format",
		precision: null,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _isoDuration(Class, params) {
	return new Class({
		type: "string",
		format: "duration",
		check: "string_format",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _number(Class, params) {
	return new Class({
		type: "number",
		checks: [],
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _int(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "safeint",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _float32(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "float32",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _float64(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "float64",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _int32(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "int32",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uint32(Class, params) {
	return new Class({
		type: "number",
		check: "number_format",
		abort: false,
		format: "uint32",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _boolean(Class, params) {
	return new Class({
		type: "boolean",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _bigint(Class, params) {
	return new Class({
		type: "bigint",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _int64(Class, params) {
	return new Class({
		type: "bigint",
		check: "bigint_format",
		abort: false,
		format: "int64",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uint64(Class, params) {
	return new Class({
		type: "bigint",
		check: "bigint_format",
		abort: false,
		format: "uint64",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _symbol(Class, params) {
	return new Class({
		type: "symbol",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _undefined$1(Class, params) {
	return new Class({
		type: "undefined",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _null$1(Class, params) {
	return new Class({
		type: "null",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _any(Class) {
	return new Class({ type: "any" });
}
// @__NO_SIDE_EFFECTS__
function _unknown(Class) {
	return new Class({ type: "unknown" });
}
// @__NO_SIDE_EFFECTS__
function _never(Class, params) {
	return new Class({
		type: "never",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _void$1(Class, params) {
	return new Class({
		type: "void",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _date(Class, params) {
	return new Class({
		type: "date",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _nan(Class, params) {
	return new Class({
		type: "nan",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _lt(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _lte(value, params) {
	return new $ZodCheckLessThan({
		check: "less_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _gt(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: false
	});
}
// @__NO_SIDE_EFFECTS__
function _gte(value, params) {
	return new $ZodCheckGreaterThan({
		check: "greater_than",
		...normalizeParams(params),
		value,
		inclusive: true
	});
}
// @__NO_SIDE_EFFECTS__
function _positive(params) {
	return /* @__PURE__ */ _gt(0, params);
}
// @__NO_SIDE_EFFECTS__
function _negative(params) {
	return /* @__PURE__ */ _lt(0, params);
}
// @__NO_SIDE_EFFECTS__
function _nonpositive(params) {
	return /* @__PURE__ */ _lte(0, params);
}
// @__NO_SIDE_EFFECTS__
function _nonnegative(params) {
	return /* @__PURE__ */ _gte(0, params);
}
// @__NO_SIDE_EFFECTS__
function _multipleOf(value, params) {
	return new $ZodCheckMultipleOf({
		check: "multiple_of",
		...normalizeParams(params),
		value
	});
}
// @__NO_SIDE_EFFECTS__
function _maxSize(maximum, params) {
	return new $ZodCheckMaxSize({
		check: "max_size",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minSize(minimum, params) {
	return new $ZodCheckMinSize({
		check: "min_size",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _size(size, params) {
	return new $ZodCheckSizeEquals({
		check: "size_equals",
		...normalizeParams(params),
		size
	});
}
// @__NO_SIDE_EFFECTS__
function _maxLength(maximum, params) {
	return new $ZodCheckMaxLength({
		check: "max_length",
		...normalizeParams(params),
		maximum
	});
}
// @__NO_SIDE_EFFECTS__
function _minLength(minimum, params) {
	return new $ZodCheckMinLength({
		check: "min_length",
		...normalizeParams(params),
		minimum
	});
}
// @__NO_SIDE_EFFECTS__
function _length(length, params) {
	return new $ZodCheckLengthEquals({
		check: "length_equals",
		...normalizeParams(params),
		length
	});
}
// @__NO_SIDE_EFFECTS__
function _regex(pattern, params) {
	return new $ZodCheckRegex({
		check: "string_format",
		format: "regex",
		...normalizeParams(params),
		pattern
	});
}
// @__NO_SIDE_EFFECTS__
function _lowercase(params) {
	return new $ZodCheckLowerCase({
		check: "string_format",
		format: "lowercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _uppercase(params) {
	return new $ZodCheckUpperCase({
		check: "string_format",
		format: "uppercase",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _includes(includes, params) {
	return new $ZodCheckIncludes({
		check: "string_format",
		format: "includes",
		...normalizeParams(params),
		includes
	});
}
// @__NO_SIDE_EFFECTS__
function _startsWith(prefix, params) {
	return new $ZodCheckStartsWith({
		check: "string_format",
		format: "starts_with",
		...normalizeParams(params),
		prefix
	});
}
// @__NO_SIDE_EFFECTS__
function _endsWith(suffix, params) {
	return new $ZodCheckEndsWith({
		check: "string_format",
		format: "ends_with",
		...normalizeParams(params),
		suffix
	});
}
// @__NO_SIDE_EFFECTS__
function _property(property, schema, params) {
	return new $ZodCheckProperty({
		check: "property",
		property,
		schema,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _mime(types, params) {
	return new $ZodCheckMimeType({
		check: "mime_type",
		mime: types,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _overwrite(tx) {
	return new $ZodCheckOverwrite({
		check: "overwrite",
		tx
	});
}
// @__NO_SIDE_EFFECTS__
function _normalize(form) {
	return /* @__PURE__ */ _overwrite((input) => input.normalize(form));
}
// @__NO_SIDE_EFFECTS__
function _trim() {
	return /* @__PURE__ */ _overwrite((input) => input.trim());
}
// @__NO_SIDE_EFFECTS__
function _toLowerCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toLowerCase());
}
// @__NO_SIDE_EFFECTS__
function _toUpperCase() {
	return /* @__PURE__ */ _overwrite((input) => input.toUpperCase());
}
// @__NO_SIDE_EFFECTS__
function _slugify() {
	return /* @__PURE__ */ _overwrite((input) => slugify(input));
}
// @__NO_SIDE_EFFECTS__
function _array(Class, element, params) {
	return new Class({
		type: "array",
		element,
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _file(Class, params) {
	return new Class({
		type: "file",
		...normalizeParams(params)
	});
}
// @__NO_SIDE_EFFECTS__
function _custom(Class, fn, _params) {
	const norm = normalizeParams(_params);
	norm.abort ?? (norm.abort = true);
	return new Class({
		type: "custom",
		check: "custom",
		fn,
		...norm
	});
}
// @__NO_SIDE_EFFECTS__
function _refine(Class, fn, _params) {
	return new Class({
		type: "custom",
		check: "custom",
		fn,
		...normalizeParams(_params)
	});
}
// @__NO_SIDE_EFFECTS__
function _superRefine(fn, params) {
	const ch = /* @__PURE__ */ _check((payload) => {
		payload.addIssue = (issue$2) => {
			if (typeof issue$2 === "string") payload.issues.push(issue(issue$2, payload.value, ch._zod.def));
			else {
				const _issue = issue$2;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				_issue.input ?? (_issue.input = payload.value);
				_issue.inst ?? (_issue.inst = ch);
				_issue.continue ?? (_issue.continue = !ch._zod.def.abort);
				payload.issues.push(issue(_issue));
			}
		};
		return fn(payload.value, payload);
	}, params);
	return ch;
}
// @__NO_SIDE_EFFECTS__
function _check(fn, params) {
	const ch = new $ZodCheck({
		check: "custom",
		...normalizeParams(params)
	});
	ch._zod.check = fn;
	return ch;
}
// @__NO_SIDE_EFFECTS__
function describe$1(description) {
	const ch = new $ZodCheck({ check: "describe" });
	ch._zod.onattach = [(inst) => {
		const existing = globalRegistry.get(inst) ?? {};
		globalRegistry.add(inst, {
			...existing,
			description
		});
	}];
	ch._zod.check = () => {};
	return ch;
}
// @__NO_SIDE_EFFECTS__
function meta$1(metadata) {
	const ch = new $ZodCheck({ check: "meta" });
	ch._zod.onattach = [(inst) => {
		const existing = globalRegistry.get(inst) ?? {};
		globalRegistry.add(inst, {
			...existing,
			...metadata
		});
	}];
	ch._zod.check = () => {};
	return ch;
}
// @__NO_SIDE_EFFECTS__
function _stringbool(Classes, _params) {
	const params = normalizeParams(_params);
	let truthyArray = params.truthy ?? [
		"true",
		"1",
		"yes",
		"on",
		"y",
		"enabled"
	];
	let falsyArray = params.falsy ?? [
		"false",
		"0",
		"no",
		"off",
		"n",
		"disabled"
	];
	if (params.case !== "sensitive") {
		truthyArray = truthyArray.map((v) => typeof v === "string" ? v.toLowerCase() : v);
		falsyArray = falsyArray.map((v) => typeof v === "string" ? v.toLowerCase() : v);
	}
	const truthySet = new Set(truthyArray);
	const falsySet = new Set(falsyArray);
	const _Codec = Classes.Codec ?? $ZodCodec;
	const _Boolean = Classes.Boolean ?? $ZodBoolean;
	const codec = new _Codec({
		type: "pipe",
		in: new (Classes.String ?? $ZodString)({
			type: "string",
			error: params.error
		}),
		out: new _Boolean({
			type: "boolean",
			error: params.error
		}),
		transform: ((input, payload) => {
			let data = input;
			if (params.case !== "sensitive") data = data.toLowerCase();
			if (truthySet.has(data)) return true;
			else if (falsySet.has(data)) return false;
			else {
				payload.issues.push({
					code: "invalid_value",
					expected: "stringbool",
					values: [...truthySet, ...falsySet],
					input: payload.value,
					inst: codec,
					continue: false
				});
				return {};
			}
		}),
		reverseTransform: ((input, _payload) => {
			if (input === true) return truthyArray[0] || "true";
			else return falsyArray[0] || "false";
		}),
		error: params.error
	});
	return codec;
}
// @__NO_SIDE_EFFECTS__
function _stringFormat(Class, format, fnOrRegex, _params = {}) {
	const params = normalizeParams(_params);
	const def = {
		...normalizeParams(_params),
		check: "string_format",
		type: "string",
		format,
		fn: typeof fnOrRegex === "function" ? fnOrRegex : (val) => fnOrRegex.test(val),
		...params
	};
	if (fnOrRegex instanceof RegExp) def.pattern = fnOrRegex;
	return new Class(def);
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/to-json-schema.js
function initializeContext(params) {
	let target = params?.target ?? "draft-2020-12";
	if (target === "draft-4") target = "draft-04";
	if (target === "draft-7") target = "draft-07";
	return {
		processors: params.processors ?? {},
		metadataRegistry: params?.metadata ?? globalRegistry,
		target,
		unrepresentable: params?.unrepresentable ?? "throw",
		override: params?.override ?? (() => {}),
		io: params?.io ?? "output",
		counter: 0,
		seen: /* @__PURE__ */ new Map(),
		cycles: params?.cycles ?? "ref",
		reused: params?.reused ?? "inline",
		external: params?.external ?? void 0
	};
}
function process$1(schema, ctx, _params = {
	path: [],
	schemaPath: []
}) {
	var _a;
	const def = schema._zod.def;
	const seen = ctx.seen.get(schema);
	if (seen) {
		seen.count++;
		if (_params.schemaPath.includes(schema)) seen.cycle = _params.path;
		return seen.schema;
	}
	const result = {
		schema: {},
		count: 1,
		cycle: void 0,
		path: _params.path
	};
	ctx.seen.set(schema, result);
	const overrideSchema = schema._zod.toJSONSchema?.();
	if (overrideSchema) result.schema = overrideSchema;
	else {
		const params = {
			..._params,
			schemaPath: [..._params.schemaPath, schema],
			path: _params.path
		};
		if (schema._zod.processJSONSchema) schema._zod.processJSONSchema(ctx, result.schema, params);
		else {
			const _json = result.schema;
			const processor = ctx.processors[def.type];
			if (!processor) throw new Error(`[toJSONSchema]: Non-representable type encountered: ${def.type}`);
			processor(schema, ctx, _json, params);
		}
		const parent = schema._zod.parent;
		if (parent) {
			if (!result.ref) result.ref = parent;
			process$1(parent, ctx, params);
			ctx.seen.get(parent).isParent = true;
		}
	}
	const meta = ctx.metadataRegistry.get(schema);
	if (meta) Object.assign(result.schema, meta);
	if (ctx.io === "input" && isTransforming(schema)) {
		delete result.schema.examples;
		delete result.schema.default;
	}
	if (ctx.io === "input" && "_prefault" in result.schema) (_a = result.schema).default ?? (_a.default = result.schema._prefault);
	delete result.schema._prefault;
	return ctx.seen.get(schema).schema;
}
function extractDefs(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	const idToSchema = /* @__PURE__ */ new Map();
	for (const entry of ctx.seen.entries()) {
		const id = ctx.metadataRegistry.get(entry[0])?.id;
		if (id) {
			const existing = idToSchema.get(id);
			if (existing && existing !== entry[0]) throw new Error(`Duplicate schema id "${id}" detected during JSON Schema conversion. Two different schemas cannot share the same id when converted together.`);
			idToSchema.set(id, entry[0]);
		}
	}
	const makeURI = (entry) => {
		const defsSegment = ctx.target === "draft-2020-12" ? "$defs" : "definitions";
		if (ctx.external) {
			const externalId = ctx.external.registry.get(entry[0])?.id;
			const uriGenerator = ctx.external.uri ?? ((id) => id);
			if (externalId) return { ref: uriGenerator(externalId) };
			const id = entry[1].defId ?? entry[1].schema.id ?? `schema${ctx.counter++}`;
			entry[1].defId = id;
			return {
				defId: id,
				ref: `${uriGenerator("__shared")}#/${defsSegment}/${id}`
			};
		}
		if (entry[1] === root) return { ref: "#" };
		const defUriPrefix = `#/${defsSegment}/`;
		const defId = entry[1].schema.id ?? `__schema${ctx.counter++}`;
		return {
			defId,
			ref: defUriPrefix + defId
		};
	};
	const extractToDef = (entry) => {
		if (entry[1].schema.$ref) return;
		const seen = entry[1];
		const { ref, defId } = makeURI(entry);
		seen.def = { ...seen.schema };
		if (defId) seen.defId = defId;
		const schema = seen.schema;
		for (const key in schema) delete schema[key];
		schema.$ref = ref;
	};
	if (ctx.cycles === "throw") for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.cycle) throw new Error(`Cycle detected: #/${seen.cycle?.join("/")}/<root>

Set the \`cycles\` parameter to \`"ref"\` to resolve cyclical schemas with defs.`);
	}
	for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (schema === entry[0]) {
			extractToDef(entry);
			continue;
		}
		if (ctx.external) {
			const ext = ctx.external.registry.get(entry[0])?.id;
			if (schema !== entry[0] && ext) {
				extractToDef(entry);
				continue;
			}
		}
		if (ctx.metadataRegistry.get(entry[0])?.id) {
			extractToDef(entry);
			continue;
		}
		if (seen.cycle) {
			extractToDef(entry);
			continue;
		}
		if (seen.count > 1) {
			if (ctx.reused === "ref") {
				extractToDef(entry);
				continue;
			}
		}
	}
}
function finalize(ctx, schema) {
	const root = ctx.seen.get(schema);
	if (!root) throw new Error("Unprocessed schema. This is a bug in Zod.");
	const flattenRef = (zodSchema) => {
		const seen = ctx.seen.get(zodSchema);
		if (seen.ref === null) return;
		const schema = seen.def ?? seen.schema;
		const _cached = { ...schema };
		const ref = seen.ref;
		seen.ref = null;
		if (ref) {
			flattenRef(ref);
			const refSeen = ctx.seen.get(ref);
			const refSchema = refSeen.schema;
			if (refSchema.$ref && (ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0")) {
				schema.allOf = schema.allOf ?? [];
				schema.allOf.push(refSchema);
			} else Object.assign(schema, refSchema);
			Object.assign(schema, _cached);
			if (zodSchema._zod.parent === ref) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (!(key in _cached)) delete schema[key];
			}
			if (refSchema.$ref && refSeen.def) for (const key in schema) {
				if (key === "$ref" || key === "allOf") continue;
				if (key in refSeen.def && JSON.stringify(schema[key]) === JSON.stringify(refSeen.def[key])) delete schema[key];
			}
		}
		const parent = zodSchema._zod.parent;
		if (parent && parent !== ref) {
			flattenRef(parent);
			const parentSeen = ctx.seen.get(parent);
			if (parentSeen?.schema.$ref) {
				schema.$ref = parentSeen.schema.$ref;
				if (parentSeen.def) for (const key in schema) {
					if (key === "$ref" || key === "allOf") continue;
					if (key in parentSeen.def && JSON.stringify(schema[key]) === JSON.stringify(parentSeen.def[key])) delete schema[key];
				}
			}
		}
		ctx.override({
			zodSchema,
			jsonSchema: schema,
			path: seen.path ?? []
		});
	};
	for (const entry of [...ctx.seen.entries()].reverse()) flattenRef(entry[0]);
	const result = {};
	if (ctx.target === "draft-2020-12") result.$schema = "https://json-schema.org/draft/2020-12/schema";
	else if (ctx.target === "draft-07") result.$schema = "http://json-schema.org/draft-07/schema#";
	else if (ctx.target === "draft-04") result.$schema = "http://json-schema.org/draft-04/schema#";
	else if (ctx.target === "openapi-3.0") {}
	if (ctx.external?.uri) {
		const id = ctx.external.registry.get(schema)?.id;
		if (!id) throw new Error("Schema is missing an `id` property");
		result.$id = ctx.external.uri(id);
	}
	Object.assign(result, root.def ?? root.schema);
	const rootMetaId = ctx.metadataRegistry.get(schema)?.id;
	if (rootMetaId !== void 0 && result.id === rootMetaId) delete result.id;
	const defs = ctx.external?.defs ?? {};
	for (const entry of ctx.seen.entries()) {
		const seen = entry[1];
		if (seen.def && seen.defId) {
			if (seen.def.id === seen.defId) delete seen.def.id;
			defs[seen.defId] = seen.def;
		}
	}
	if (ctx.external) {} else if (Object.keys(defs).length > 0) {
		if (ctx.target === "draft-2020-12") result.$defs = defs;
		else result.definitions = defs;
	}
	try {
		const finalized = JSON.parse(JSON.stringify(result));
		Object.defineProperty(finalized, "~standard", {
			value: {
				...schema["~standard"],
				jsonSchema: {
					input: createStandardJSONSchemaMethod(schema, "input", ctx.processors),
					output: createStandardJSONSchemaMethod(schema, "output", ctx.processors)
				}
			},
			enumerable: false,
			writable: false
		});
		return finalized;
	} catch (_err) {
		throw new Error("Error converting schema to JSON.");
	}
}
function isTransforming(_schema, _ctx) {
	const ctx = _ctx ?? { seen: /* @__PURE__ */ new Set() };
	if (ctx.seen.has(_schema)) return false;
	ctx.seen.add(_schema);
	const def = _schema._zod.def;
	if (def.type === "transform") return true;
	if (def.type === "array") return isTransforming(def.element, ctx);
	if (def.type === "set") return isTransforming(def.valueType, ctx);
	if (def.type === "lazy") return isTransforming(def.getter(), ctx);
	if (def.type === "promise" || def.type === "optional" || def.type === "nonoptional" || def.type === "nullable" || def.type === "readonly" || def.type === "default" || def.type === "prefault") return isTransforming(def.innerType, ctx);
	if (def.type === "intersection") return isTransforming(def.left, ctx) || isTransforming(def.right, ctx);
	if (def.type === "record" || def.type === "map") return isTransforming(def.keyType, ctx) || isTransforming(def.valueType, ctx);
	if (def.type === "pipe") {
		if (_schema._zod.traits.has("$ZodCodec")) return true;
		return isTransforming(def.in, ctx) || isTransforming(def.out, ctx);
	}
	if (def.type === "object") {
		for (const key in def.shape) if (isTransforming(def.shape[key], ctx)) return true;
		return false;
	}
	if (def.type === "union") {
		for (const option of def.options) if (isTransforming(option, ctx)) return true;
		return false;
	}
	if (def.type === "tuple") {
		for (const item of def.items) if (isTransforming(item, ctx)) return true;
		if (def.rest && isTransforming(def.rest, ctx)) return true;
		return false;
	}
	return false;
}
/**
* Creates a toJSONSchema method for a schema instance.
* This encapsulates the logic of initializing context, processing, extracting defs, and finalizing.
*/
const createToJSONSchemaMethod = (schema, processors = {}) => (params) => {
	const ctx = initializeContext({
		...params,
		processors
	});
	process$1(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
const createStandardJSONSchemaMethod = (schema, io, processors = {}) => (params) => {
	const { libraryOptions, target } = params ?? {};
	const ctx = initializeContext({
		...libraryOptions ?? {},
		target,
		io,
		processors
	});
	process$1(schema, ctx);
	extractDefs(ctx, schema);
	return finalize(ctx, schema);
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/core/json-schema-processors.js
const formatMap = {
	guid: "uuid",
	url: "uri",
	datetime: "date-time",
	json_string: "json-string",
	regex: ""
};
const stringProcessor = (schema, ctx, _json, _params) => {
	const json = _json;
	json.type = "string";
	const { minimum, maximum, format, patterns, contentEncoding } = schema._zod.bag;
	if (typeof minimum === "number") json.minLength = minimum;
	if (typeof maximum === "number") json.maxLength = maximum;
	if (format) {
		json.format = formatMap[format] ?? format;
		if (json.format === "") delete json.format;
		if (format === "time") delete json.format;
	}
	if (contentEncoding) json.contentEncoding = contentEncoding;
	if (patterns && patterns.size > 0) {
		const regexes = [...patterns];
		if (regexes.length === 1) json.pattern = regexes[0].source;
		else if (regexes.length > 1) json.allOf = [...regexes.map((regex) => ({
			...ctx.target === "draft-07" || ctx.target === "draft-04" || ctx.target === "openapi-3.0" ? { type: "string" } : {},
			pattern: regex.source
		}))];
	}
};
const numberProcessor = (schema, ctx, _json, _params) => {
	const json = _json;
	const { minimum, maximum, format, multipleOf, exclusiveMaximum, exclusiveMinimum } = schema._zod.bag;
	if (typeof format === "string" && format.includes("int")) json.type = "integer";
	else json.type = "number";
	const exMin = typeof exclusiveMinimum === "number" && exclusiveMinimum >= (minimum ?? Number.NEGATIVE_INFINITY);
	const exMax = typeof exclusiveMaximum === "number" && exclusiveMaximum <= (maximum ?? Number.POSITIVE_INFINITY);
	const legacy = ctx.target === "draft-04" || ctx.target === "openapi-3.0";
	if (exMin) {
		if (legacy) {
			json.minimum = exclusiveMinimum;
			json.exclusiveMinimum = true;
		} else json.exclusiveMinimum = exclusiveMinimum;
	} else if (typeof minimum === "number") json.minimum = minimum;
	if (exMax) {
		if (legacy) {
			json.maximum = exclusiveMaximum;
			json.exclusiveMaximum = true;
		} else json.exclusiveMaximum = exclusiveMaximum;
	} else if (typeof maximum === "number") json.maximum = maximum;
	if (typeof multipleOf === "number") json.multipleOf = multipleOf;
};
const booleanProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
const bigintProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("BigInt cannot be represented in JSON Schema");
};
const symbolProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Symbols cannot be represented in JSON Schema");
};
const nullProcessor = (_schema, ctx, json, _params) => {
	if (ctx.target === "openapi-3.0") {
		json.type = "string";
		json.nullable = true;
		json.enum = [null];
	} else json.type = "null";
};
const undefinedProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Undefined cannot be represented in JSON Schema");
};
const voidProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Void cannot be represented in JSON Schema");
};
const neverProcessor = (_schema, _ctx, json, _params) => {
	json.not = {};
};
const dateProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Date cannot be represented in JSON Schema");
};
const enumProcessor = (schema, _ctx, json, _params) => {
	const def = schema._zod.def;
	const values = getEnumValues(def.entries);
	if (values.every((v) => typeof v === "number")) json.type = "number";
	if (values.every((v) => typeof v === "string")) json.type = "string";
	json.enum = values;
};
const literalProcessor = (schema, ctx, json, _params) => {
	const def = schema._zod.def;
	const vals = [];
	for (const val of def.values) if (val === void 0) {
		if (ctx.unrepresentable === "throw") throw new Error("Literal `undefined` cannot be represented in JSON Schema");
	} else if (typeof val === "bigint") {
		if (ctx.unrepresentable === "throw") throw new Error("BigInt literals cannot be represented in JSON Schema");
		else vals.push(Number(val));
	} else vals.push(val);
	if (vals.length === 0) {} else if (vals.length === 1) {
		const val = vals[0];
		json.type = val === null ? "null" : typeof val;
		if (ctx.target === "draft-04" || ctx.target === "openapi-3.0") json.enum = [val];
		else json.const = val;
	} else {
		if (vals.every((v) => typeof v === "number")) json.type = "number";
		if (vals.every((v) => typeof v === "string")) json.type = "string";
		if (vals.every((v) => typeof v === "boolean")) json.type = "boolean";
		if (vals.every((v) => v === null)) json.type = "null";
		json.enum = vals;
	}
};
const nanProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("NaN cannot be represented in JSON Schema");
};
const templateLiteralProcessor = (schema, _ctx, json, _params) => {
	const _json = json;
	const pattern = schema._zod.pattern;
	if (!pattern) throw new Error("Pattern not found in template literal");
	_json.type = "string";
	_json.pattern = pattern.source;
};
const fileProcessor = (schema, _ctx, json, _params) => {
	const _json = json;
	const file = {
		type: "string",
		format: "binary",
		contentEncoding: "binary"
	};
	const { minimum, maximum, mime } = schema._zod.bag;
	if (minimum !== void 0) file.minLength = minimum;
	if (maximum !== void 0) file.maxLength = maximum;
	if (mime) {
		if (mime.length === 1) {
			file.contentMediaType = mime[0];
			Object.assign(_json, file);
		} else {
			Object.assign(_json, file);
			_json.anyOf = mime.map((m) => ({ contentMediaType: m }));
		}
	} else Object.assign(_json, file);
};
const successProcessor = (_schema, _ctx, json, _params) => {
	json.type = "boolean";
};
const customProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Custom types cannot be represented in JSON Schema");
};
const functionProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Function types cannot be represented in JSON Schema");
};
const transformProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Transforms cannot be represented in JSON Schema");
};
const mapProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Map cannot be represented in JSON Schema");
};
const setProcessor = (_schema, ctx, _json, _params) => {
	if (ctx.unrepresentable === "throw") throw new Error("Set cannot be represented in JSON Schema");
};
const arrayProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	const { minimum, maximum } = schema._zod.bag;
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
	json.type = "array";
	json.items = process$1(def.element, ctx, {
		...params,
		path: [...params.path, "items"]
	});
};
const objectProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "object";
	json.properties = {};
	const shape = def.shape;
	for (const key in shape) json.properties[key] = process$1(shape[key], ctx, {
		...params,
		path: [
			...params.path,
			"properties",
			key
		]
	});
	const allKeys = new Set(Object.keys(shape));
	const requiredKeys = new Set([...allKeys].filter((key) => {
		const v = def.shape[key]._zod;
		if (ctx.io === "input") return v.optin === void 0;
		else return v.optout === void 0;
	}));
	if (requiredKeys.size > 0) json.required = Array.from(requiredKeys);
	if (def.catchall?._zod.def.type === "never") json.additionalProperties = false;
	else if (!def.catchall) {
		if (ctx.io === "output") json.additionalProperties = false;
	} else if (def.catchall) json.additionalProperties = process$1(def.catchall, ctx, {
		...params,
		path: [...params.path, "additionalProperties"]
	});
};
const unionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const isExclusive = def.inclusive === false;
	const options = def.options.map((x, i) => process$1(x, ctx, {
		...params,
		path: [
			...params.path,
			isExclusive ? "oneOf" : "anyOf",
			i
		]
	}));
	if (isExclusive) json.oneOf = options;
	else json.anyOf = options;
};
const intersectionProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const a = process$1(def.left, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			0
		]
	});
	const b = process$1(def.right, ctx, {
		...params,
		path: [
			...params.path,
			"allOf",
			1
		]
	});
	const isSimpleIntersection = (val) => "allOf" in val && Object.keys(val).length === 1;
	json.allOf = [...isSimpleIntersection(a) ? a.allOf : [a], ...isSimpleIntersection(b) ? b.allOf : [b]];
};
const tupleProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "array";
	const prefixPath = ctx.target === "draft-2020-12" ? "prefixItems" : "items";
	const restPath = ctx.target === "draft-2020-12" ? "items" : ctx.target === "openapi-3.0" ? "items" : "additionalItems";
	const prefixItems = def.items.map((x, i) => process$1(x, ctx, {
		...params,
		path: [
			...params.path,
			prefixPath,
			i
		]
	}));
	const rest = def.rest ? process$1(def.rest, ctx, {
		...params,
		path: [
			...params.path,
			restPath,
			...ctx.target === "openapi-3.0" ? [def.items.length] : []
		]
	}) : null;
	if (ctx.target === "draft-2020-12") {
		json.prefixItems = prefixItems;
		if (rest) json.items = rest;
	} else if (ctx.target === "openapi-3.0") {
		json.items = { anyOf: prefixItems };
		if (rest) json.items.anyOf.push(rest);
		json.minItems = prefixItems.length;
		if (!rest) json.maxItems = prefixItems.length;
	} else {
		json.items = prefixItems;
		if (rest) json.additionalItems = rest;
	}
	const { minimum, maximum } = schema._zod.bag;
	if (typeof minimum === "number") json.minItems = minimum;
	if (typeof maximum === "number") json.maxItems = maximum;
};
const recordProcessor = (schema, ctx, _json, params) => {
	const json = _json;
	const def = schema._zod.def;
	json.type = "object";
	const keyType = def.keyType;
	const patterns = keyType._zod.bag?.patterns;
	if (def.mode === "loose" && patterns && patterns.size > 0) {
		const valueSchema = process$1(def.valueType, ctx, {
			...params,
			path: [
				...params.path,
				"patternProperties",
				"*"
			]
		});
		json.patternProperties = {};
		for (const pattern of patterns) json.patternProperties[pattern.source] = valueSchema;
	} else {
		if (ctx.target === "draft-07" || ctx.target === "draft-2020-12") json.propertyNames = process$1(def.keyType, ctx, {
			...params,
			path: [...params.path, "propertyNames"]
		});
		json.additionalProperties = process$1(def.valueType, ctx, {
			...params,
			path: [...params.path, "additionalProperties"]
		});
	}
	const keyValues = keyType._zod.values;
	if (keyValues) {
		const validKeyValues = [...keyValues].filter((v) => typeof v === "string" || typeof v === "number");
		if (validKeyValues.length > 0) json.required = validKeyValues;
	}
};
const nullableProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	const inner = process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	if (ctx.target === "openapi-3.0") {
		seen.ref = def.innerType;
		json.nullable = true;
	} else json.anyOf = [inner, { type: "null" }];
};
const nonoptionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
const defaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	json.default = JSON.parse(JSON.stringify(def.defaultValue));
};
const prefaultProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	if (ctx.io === "input") json._prefault = JSON.parse(JSON.stringify(def.defaultValue));
};
const catchProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	let catchValue;
	try {
		catchValue = def.catchValue(void 0);
	} catch {
		throw new Error("Dynamic catch values are not supported in JSON Schema");
	}
	json.default = catchValue;
};
const pipeProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	const inIsTransform = def.in._zod.traits.has("$ZodTransform");
	const innerType = ctx.io === "input" ? inIsTransform ? def.out : def.in : def.out;
	process$1(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
const readonlyProcessor = (schema, ctx, json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
	json.readOnly = true;
};
const promiseProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
const optionalProcessor = (schema, ctx, _json, params) => {
	const def = schema._zod.def;
	process$1(def.innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = def.innerType;
};
const lazyProcessor = (schema, ctx, _json, params) => {
	const innerType = schema._zod.innerType;
	process$1(innerType, ctx, params);
	const seen = ctx.seen.get(schema);
	seen.ref = innerType;
};
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/checks.js
var checks_exports = /* @__PURE__ */ __exportAll({
	endsWith: () => _endsWith,
	gt: () => _gt,
	gte: () => _gte,
	includes: () => _includes,
	length: () => _length,
	lowercase: () => _lowercase,
	lt: () => _lt,
	lte: () => _lte,
	maxLength: () => _maxLength,
	maxSize: () => _maxSize,
	mime: () => _mime,
	minLength: () => _minLength,
	minSize: () => _minSize,
	multipleOf: () => _multipleOf,
	negative: () => _negative,
	nonnegative: () => _nonnegative,
	nonpositive: () => _nonpositive,
	normalize: () => _normalize,
	overwrite: () => _overwrite,
	positive: () => _positive,
	property: () => _property,
	regex: () => _regex,
	size: () => _size,
	slugify: () => _slugify,
	startsWith: () => _startsWith,
	toLowerCase: () => _toLowerCase,
	toUpperCase: () => _toUpperCase,
	trim: () => _trim,
	uppercase: () => _uppercase
});
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/iso.js
var iso_exports = /* @__PURE__ */ __exportAll({
	ZodISODate: () => ZodISODate,
	ZodISODateTime: () => ZodISODateTime,
	ZodISODuration: () => ZodISODuration,
	ZodISOTime: () => ZodISOTime,
	date: () => date$1,
	datetime: () => datetime,
	duration: () => duration,
	time: () => time
});
const ZodISODateTime = /*@__PURE__*/ $constructor("ZodISODateTime", (inst, def) => {
	$ZodISODateTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function datetime(params) {
	return /* @__PURE__ */ _isoDateTime(ZodISODateTime, params);
}
const ZodISODate = /*@__PURE__*/ $constructor("ZodISODate", (inst, def) => {
	$ZodISODate.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function date$1(params) {
	return /* @__PURE__ */ _isoDate(ZodISODate, params);
}
const ZodISOTime = /*@__PURE__*/ $constructor("ZodISOTime", (inst, def) => {
	$ZodISOTime.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function time(params) {
	return /* @__PURE__ */ _isoTime(ZodISOTime, params);
}
const ZodISODuration = /*@__PURE__*/ $constructor("ZodISODuration", (inst, def) => {
	$ZodISODuration.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function duration(params) {
	return /* @__PURE__ */ _isoDuration(ZodISODuration, params);
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/errors.js
const initializer = (inst, issues) => {
	$ZodError.init(inst, issues);
	inst.name = "ZodError";
	Object.defineProperties(inst, {
		format: { value: (mapper) => formatError(inst, mapper) },
		flatten: { value: (mapper) => flattenError(inst, mapper) },
		addIssue: { value: (issue) => {
			inst.issues.push(issue);
			inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
		} },
		addIssues: { value: (issues) => {
			inst.issues.push(...issues);
			inst.message = JSON.stringify(inst.issues, jsonStringifyReplacer, 2);
		} },
		isEmpty: { get() {
			return inst.issues.length === 0;
		} }
	});
};
const ZodRealError = /*@__PURE__*/ $constructor("ZodError", initializer, { Parent: Error });
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/parse.js
const parse = /* @__PURE__ */ _parse(ZodRealError);
const parseAsync = /* @__PURE__ */ _parseAsync(ZodRealError);
const safeParse = /* @__PURE__ */ _safeParse(ZodRealError);
const safeParseAsync = /* @__PURE__ */ _safeParseAsync(ZodRealError);
const encode = /* @__PURE__ */ _encode(ZodRealError);
const decode = /* @__PURE__ */ _decode(ZodRealError);
const encodeAsync = /* @__PURE__ */ _encodeAsync(ZodRealError);
const decodeAsync = /* @__PURE__ */ _decodeAsync(ZodRealError);
const safeEncode = /* @__PURE__ */ _safeEncode(ZodRealError);
const safeDecode = /* @__PURE__ */ _safeDecode(ZodRealError);
const safeEncodeAsync = /* @__PURE__ */ _safeEncodeAsync(ZodRealError);
const safeDecodeAsync = /* @__PURE__ */ _safeDecodeAsync(ZodRealError);
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/schemas.js
var schemas_exports = /* @__PURE__ */ __exportAll({
	ZodAny: () => ZodAny,
	ZodArray: () => ZodArray,
	ZodBase64: () => ZodBase64,
	ZodBase64URL: () => ZodBase64URL,
	ZodBigInt: () => ZodBigInt,
	ZodBigIntFormat: () => ZodBigIntFormat,
	ZodBoolean: () => ZodBoolean,
	ZodCIDRv4: () => ZodCIDRv4,
	ZodCIDRv6: () => ZodCIDRv6,
	ZodCUID: () => ZodCUID,
	ZodCUID2: () => ZodCUID2,
	ZodCatch: () => ZodCatch,
	ZodCodec: () => ZodCodec,
	ZodCustom: () => ZodCustom,
	ZodCustomStringFormat: () => ZodCustomStringFormat,
	ZodDate: () => ZodDate,
	ZodDefault: () => ZodDefault,
	ZodDiscriminatedUnion: () => ZodDiscriminatedUnion,
	ZodE164: () => ZodE164,
	ZodEmail: () => ZodEmail,
	ZodEmoji: () => ZodEmoji,
	ZodEnum: () => ZodEnum,
	ZodExactOptional: () => ZodExactOptional,
	ZodFile: () => ZodFile,
	ZodFunction: () => ZodFunction,
	ZodGUID: () => ZodGUID,
	ZodIPv4: () => ZodIPv4,
	ZodIPv6: () => ZodIPv6,
	ZodIntersection: () => ZodIntersection,
	ZodJWT: () => ZodJWT,
	ZodKSUID: () => ZodKSUID,
	ZodLazy: () => ZodLazy,
	ZodLiteral: () => ZodLiteral,
	ZodMAC: () => ZodMAC,
	ZodMap: () => ZodMap,
	ZodNaN: () => ZodNaN,
	ZodNanoID: () => ZodNanoID,
	ZodNever: () => ZodNever,
	ZodNonOptional: () => ZodNonOptional,
	ZodNull: () => ZodNull,
	ZodNullable: () => ZodNullable,
	ZodNumber: () => ZodNumber,
	ZodNumberFormat: () => ZodNumberFormat,
	ZodObject: () => ZodObject,
	ZodOptional: () => ZodOptional,
	ZodPipe: () => ZodPipe,
	ZodPrefault: () => ZodPrefault,
	ZodPreprocess: () => ZodPreprocess,
	ZodPromise: () => ZodPromise,
	ZodReadonly: () => ZodReadonly,
	ZodRecord: () => ZodRecord,
	ZodSet: () => ZodSet,
	ZodString: () => ZodString,
	ZodStringFormat: () => ZodStringFormat,
	ZodSuccess: () => ZodSuccess,
	ZodSymbol: () => ZodSymbol,
	ZodTemplateLiteral: () => ZodTemplateLiteral,
	ZodTransform: () => ZodTransform,
	ZodTuple: () => ZodTuple,
	ZodType: () => ZodType,
	ZodULID: () => ZodULID,
	ZodURL: () => ZodURL,
	ZodUUID: () => ZodUUID,
	ZodUndefined: () => ZodUndefined,
	ZodUnion: () => ZodUnion,
	ZodUnknown: () => ZodUnknown,
	ZodVoid: () => ZodVoid,
	ZodXID: () => ZodXID,
	ZodXor: () => ZodXor,
	_ZodString: () => _ZodString,
	_default: () => _default,
	_function: () => _function,
	any: () => any,
	array: () => array,
	base64: () => base64,
	base64url: () => base64url,
	bigint: () => bigint,
	boolean: () => boolean,
	catch: () => _catch,
	check: () => check,
	cidrv4: () => cidrv4,
	cidrv6: () => cidrv6,
	codec: () => codec,
	cuid: () => cuid,
	cuid2: () => cuid2,
	custom: () => custom,
	date: () => date,
	describe: () => describe,
	discriminatedUnion: () => discriminatedUnion,
	e164: () => e164,
	email: () => email,
	emoji: () => emoji,
	enum: () => _enum,
	exactOptional: () => exactOptional,
	file: () => file,
	float32: () => float32,
	float64: () => float64,
	function: () => _function,
	guid: () => guid,
	hash: () => hash,
	hex: () => hex,
	hostname: () => hostname$1,
	httpUrl: () => httpUrl,
	instanceof: () => _instanceof,
	int: () => int,
	int32: () => int32,
	int64: () => int64,
	intersection: () => intersection,
	invertCodec: () => invertCodec,
	ipv4: () => ipv4,
	ipv6: () => ipv6,
	json: () => json$1,
	jwt: () => jwt,
	keyof: () => keyof,
	ksuid: () => ksuid,
	lazy: () => lazy,
	literal: () => literal,
	looseObject: () => looseObject,
	looseRecord: () => looseRecord,
	mac: () => mac,
	map: () => map,
	meta: () => meta,
	nan: () => nan,
	nanoid: () => nanoid,
	nativeEnum: () => nativeEnum,
	never: () => never,
	nonoptional: () => nonoptional,
	null: () => _null,
	nullable: () => nullable,
	nullish: () => nullish,
	number: () => number,
	object: () => object$1,
	optional: () => optional,
	partialRecord: () => partialRecord,
	pipe: () => pipe,
	prefault: () => prefault,
	preprocess: () => preprocess,
	promise: () => promise,
	readonly: () => readonly,
	record: () => record$22,
	refine: () => refine,
	set: () => set,
	strictObject: () => strictObject,
	string: () => string$5,
	stringFormat: () => stringFormat,
	stringbool: () => stringbool,
	success: () => success,
	superRefine: () => superRefine,
	symbol: () => symbol,
	templateLiteral: () => templateLiteral,
	transform: () => transform,
	tuple: () => tuple,
	uint32: () => uint32,
	uint64: () => uint64,
	ulid: () => ulid,
	undefined: () => _undefined,
	union: () => union,
	unknown: () => unknown,
	url: () => url,
	uuid: () => uuid,
	uuidv4: () => uuidv4,
	uuidv6: () => uuidv6,
	uuidv7: () => uuidv7,
	void: () => _void,
	xid: () => xid,
	xor: () => xor
});
const _installedGroups = /* @__PURE__ */ new WeakMap();
function _installLazyMethods(inst, group, methods) {
	const proto = Object.getPrototypeOf(inst);
	let installed = _installedGroups.get(proto);
	if (!installed) {
		installed = /* @__PURE__ */ new Set();
		_installedGroups.set(proto, installed);
	}
	if (installed.has(group)) return;
	installed.add(group);
	for (const key in methods) {
		const fn = methods[key];
		Object.defineProperty(proto, key, {
			configurable: true,
			enumerable: false,
			get() {
				const bound = fn.bind(this);
				Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					enumerable: true,
					value: bound
				});
				return bound;
			},
			set(v) {
				Object.defineProperty(this, key, {
					configurable: true,
					writable: true,
					enumerable: true,
					value: v
				});
			}
		});
	}
}
const ZodType = /*@__PURE__*/ $constructor("ZodType", (inst, def) => {
	$ZodType.init(inst, def);
	Object.assign(inst["~standard"], { jsonSchema: {
		input: createStandardJSONSchemaMethod(inst, "input"),
		output: createStandardJSONSchemaMethod(inst, "output")
	} });
	inst.toJSONSchema = createToJSONSchemaMethod(inst, {});
	inst.def = def;
	inst.type = def.type;
	Object.defineProperty(inst, "_def", { value: def });
	inst.parse = (data, params) => parse(inst, data, params, { callee: inst.parse });
	inst.safeParse = (data, params) => safeParse(inst, data, params);
	inst.parseAsync = async (data, params) => parseAsync(inst, data, params, { callee: inst.parseAsync });
	inst.safeParseAsync = async (data, params) => safeParseAsync(inst, data, params);
	inst.spa = inst.safeParseAsync;
	inst.encode = (data, params) => encode(inst, data, params);
	inst.decode = (data, params) => decode(inst, data, params);
	inst.encodeAsync = async (data, params) => encodeAsync(inst, data, params);
	inst.decodeAsync = async (data, params) => decodeAsync(inst, data, params);
	inst.safeEncode = (data, params) => safeEncode(inst, data, params);
	inst.safeDecode = (data, params) => safeDecode(inst, data, params);
	inst.safeEncodeAsync = async (data, params) => safeEncodeAsync(inst, data, params);
	inst.safeDecodeAsync = async (data, params) => safeDecodeAsync(inst, data, params);
	_installLazyMethods(inst, "ZodType", {
		check(...chks) {
			const def = this.def;
			return this.clone(mergeDefs(def, { checks: [...def.checks ?? [], ...chks.map((ch) => typeof ch === "function" ? { _zod: {
				check: ch,
				def: { check: "custom" },
				onattach: []
			} } : ch)] }), { parent: true });
		},
		with(...chks) {
			return this.check(...chks);
		},
		clone(def, params) {
			return clone(this, def, params);
		},
		brand() {
			return this;
		},
		register(reg, meta) {
			reg.add(this, meta);
			return this;
		},
		refine(check, params) {
			return this.check(refine(check, params));
		},
		superRefine(refinement, params) {
			return this.check(superRefine(refinement, params));
		},
		overwrite(fn) {
			return this.check(/* @__PURE__ */ _overwrite(fn));
		},
		optional() {
			return optional(this);
		},
		exactOptional() {
			return exactOptional(this);
		},
		nullable() {
			return nullable(this);
		},
		nullish() {
			return optional(nullable(this));
		},
		nonoptional(params) {
			return nonoptional(this, params);
		},
		array() {
			return array(this);
		},
		or(arg) {
			return union([this, arg]);
		},
		and(arg) {
			return intersection(this, arg);
		},
		transform(tx) {
			return pipe(this, transform(tx));
		},
		default(d) {
			return _default(this, d);
		},
		prefault(d) {
			return prefault(this, d);
		},
		catch(params) {
			return _catch(this, params);
		},
		pipe(target) {
			return pipe(this, target);
		},
		readonly() {
			return readonly(this);
		},
		describe(description) {
			const cl = this.clone();
			globalRegistry.add(cl, { description });
			return cl;
		},
		meta(...args) {
			if (args.length === 0) return globalRegistry.get(this);
			const cl = this.clone();
			globalRegistry.add(cl, args[0]);
			return cl;
		},
		isOptional() {
			return this.safeParse(void 0).success;
		},
		isNullable() {
			return this.safeParse(null).success;
		},
		apply(fn) {
			return fn(this);
		}
	});
	Object.defineProperty(inst, "description", {
		get() {
			return globalRegistry.get(inst)?.description;
		},
		configurable: true
	});
	return inst;
});
/** @internal */
const _ZodString = /*@__PURE__*/ $constructor("_ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => stringProcessor(inst, ctx, json, params);
	const bag = inst._zod.bag;
	inst.format = bag.format ?? null;
	inst.minLength = bag.minimum ?? null;
	inst.maxLength = bag.maximum ?? null;
	_installLazyMethods(inst, "_ZodString", {
		regex(...args) {
			return this.check(/* @__PURE__ */ _regex(...args));
		},
		includes(...args) {
			return this.check(/* @__PURE__ */ _includes(...args));
		},
		startsWith(...args) {
			return this.check(/* @__PURE__ */ _startsWith(...args));
		},
		endsWith(...args) {
			return this.check(/* @__PURE__ */ _endsWith(...args));
		},
		min(...args) {
			return this.check(/* @__PURE__ */ _minLength(...args));
		},
		max(...args) {
			return this.check(/* @__PURE__ */ _maxLength(...args));
		},
		length(...args) {
			return this.check(/* @__PURE__ */ _length(...args));
		},
		nonempty(...args) {
			return this.check(/* @__PURE__ */ _minLength(1, ...args));
		},
		lowercase(params) {
			return this.check(/* @__PURE__ */ _lowercase(params));
		},
		uppercase(params) {
			return this.check(/* @__PURE__ */ _uppercase(params));
		},
		trim() {
			return this.check(/* @__PURE__ */ _trim());
		},
		normalize(...args) {
			return this.check(/* @__PURE__ */ _normalize(...args));
		},
		toLowerCase() {
			return this.check(/* @__PURE__ */ _toLowerCase());
		},
		toUpperCase() {
			return this.check(/* @__PURE__ */ _toUpperCase());
		},
		slugify() {
			return this.check(/* @__PURE__ */ _slugify());
		}
	});
});
const ZodString = /*@__PURE__*/ $constructor("ZodString", (inst, def) => {
	$ZodString.init(inst, def);
	_ZodString.init(inst, def);
	inst.email = (params) => inst.check(/* @__PURE__ */ _email(ZodEmail, params));
	inst.url = (params) => inst.check(/* @__PURE__ */ _url(ZodURL, params));
	inst.jwt = (params) => inst.check(/* @__PURE__ */ _jwt(ZodJWT, params));
	inst.emoji = (params) => inst.check(/* @__PURE__ */ _emoji(ZodEmoji, params));
	inst.guid = (params) => inst.check(/* @__PURE__ */ _guid(ZodGUID, params));
	inst.uuid = (params) => inst.check(/* @__PURE__ */ _uuid(ZodUUID, params));
	inst.uuidv4 = (params) => inst.check(/* @__PURE__ */ _uuidv4(ZodUUID, params));
	inst.uuidv6 = (params) => inst.check(/* @__PURE__ */ _uuidv6(ZodUUID, params));
	inst.uuidv7 = (params) => inst.check(/* @__PURE__ */ _uuidv7(ZodUUID, params));
	inst.nanoid = (params) => inst.check(/* @__PURE__ */ _nanoid(ZodNanoID, params));
	inst.guid = (params) => inst.check(/* @__PURE__ */ _guid(ZodGUID, params));
	inst.cuid = (params) => inst.check(/* @__PURE__ */ _cuid(ZodCUID, params));
	inst.cuid2 = (params) => inst.check(/* @__PURE__ */ _cuid2(ZodCUID2, params));
	inst.ulid = (params) => inst.check(/* @__PURE__ */ _ulid(ZodULID, params));
	inst.base64 = (params) => inst.check(/* @__PURE__ */ _base64(ZodBase64, params));
	inst.base64url = (params) => inst.check(/* @__PURE__ */ _base64url(ZodBase64URL, params));
	inst.xid = (params) => inst.check(/* @__PURE__ */ _xid(ZodXID, params));
	inst.ksuid = (params) => inst.check(/* @__PURE__ */ _ksuid(ZodKSUID, params));
	inst.ipv4 = (params) => inst.check(/* @__PURE__ */ _ipv4(ZodIPv4, params));
	inst.ipv6 = (params) => inst.check(/* @__PURE__ */ _ipv6(ZodIPv6, params));
	inst.cidrv4 = (params) => inst.check(/* @__PURE__ */ _cidrv4(ZodCIDRv4, params));
	inst.cidrv6 = (params) => inst.check(/* @__PURE__ */ _cidrv6(ZodCIDRv6, params));
	inst.e164 = (params) => inst.check(/* @__PURE__ */ _e164(ZodE164, params));
	inst.datetime = (params) => inst.check(datetime(params));
	inst.date = (params) => inst.check(date$1(params));
	inst.time = (params) => inst.check(time(params));
	inst.duration = (params) => inst.check(duration(params));
});
function string$5(params) {
	return /* @__PURE__ */ _string(ZodString, params);
}
const ZodStringFormat = /*@__PURE__*/ $constructor("ZodStringFormat", (inst, def) => {
	$ZodStringFormat.init(inst, def);
	_ZodString.init(inst, def);
});
const ZodEmail = /*@__PURE__*/ $constructor("ZodEmail", (inst, def) => {
	$ZodEmail.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function email(params) {
	return /* @__PURE__ */ _email(ZodEmail, params);
}
const ZodGUID = /*@__PURE__*/ $constructor("ZodGUID", (inst, def) => {
	$ZodGUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function guid(params) {
	return /* @__PURE__ */ _guid(ZodGUID, params);
}
const ZodUUID = /*@__PURE__*/ $constructor("ZodUUID", (inst, def) => {
	$ZodUUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function uuid(params) {
	return /* @__PURE__ */ _uuid(ZodUUID, params);
}
function uuidv4(params) {
	return /* @__PURE__ */ _uuidv4(ZodUUID, params);
}
function uuidv6(params) {
	return /* @__PURE__ */ _uuidv6(ZodUUID, params);
}
function uuidv7(params) {
	return /* @__PURE__ */ _uuidv7(ZodUUID, params);
}
const ZodURL = /*@__PURE__*/ $constructor("ZodURL", (inst, def) => {
	$ZodURL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function url(params) {
	return /* @__PURE__ */ _url(ZodURL, params);
}
function httpUrl(params) {
	return /* @__PURE__ */ _url(ZodURL, {
		protocol: httpProtocol,
		hostname: domain,
		...normalizeParams(params)
	});
}
const ZodEmoji = /*@__PURE__*/ $constructor("ZodEmoji", (inst, def) => {
	$ZodEmoji.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function emoji(params) {
	return /* @__PURE__ */ _emoji(ZodEmoji, params);
}
const ZodNanoID = /*@__PURE__*/ $constructor("ZodNanoID", (inst, def) => {
	$ZodNanoID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function nanoid(params) {
	return /* @__PURE__ */ _nanoid(ZodNanoID, params);
}
/**
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link ZodCUID2} instead.
* See https://github.com/paralleldrive/cuid.
*/
const ZodCUID = /*@__PURE__*/ $constructor("ZodCUID", (inst, def) => {
	$ZodCUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
/**
* Validates a CUID v1 string.
*
* @deprecated CUID v1 is deprecated by its authors due to information leakage
* (timestamps embedded in the id). Use {@link cuid2 | `z.cuid2()`} instead.
* See https://github.com/paralleldrive/cuid.
*/
function cuid(params) {
	return /* @__PURE__ */ _cuid(ZodCUID, params);
}
const ZodCUID2 = /*@__PURE__*/ $constructor("ZodCUID2", (inst, def) => {
	$ZodCUID2.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function cuid2(params) {
	return /* @__PURE__ */ _cuid2(ZodCUID2, params);
}
const ZodULID = /*@__PURE__*/ $constructor("ZodULID", (inst, def) => {
	$ZodULID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function ulid(params) {
	return /* @__PURE__ */ _ulid(ZodULID, params);
}
const ZodXID = /*@__PURE__*/ $constructor("ZodXID", (inst, def) => {
	$ZodXID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function xid(params) {
	return /* @__PURE__ */ _xid(ZodXID, params);
}
const ZodKSUID = /*@__PURE__*/ $constructor("ZodKSUID", (inst, def) => {
	$ZodKSUID.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function ksuid(params) {
	return /* @__PURE__ */ _ksuid(ZodKSUID, params);
}
const ZodIPv4 = /*@__PURE__*/ $constructor("ZodIPv4", (inst, def) => {
	$ZodIPv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function ipv4(params) {
	return /* @__PURE__ */ _ipv4(ZodIPv4, params);
}
const ZodMAC = /*@__PURE__*/ $constructor("ZodMAC", (inst, def) => {
	$ZodMAC.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function mac(params) {
	return /* @__PURE__ */ _mac(ZodMAC, params);
}
const ZodIPv6 = /*@__PURE__*/ $constructor("ZodIPv6", (inst, def) => {
	$ZodIPv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function ipv6(params) {
	return /* @__PURE__ */ _ipv6(ZodIPv6, params);
}
const ZodCIDRv4 = /*@__PURE__*/ $constructor("ZodCIDRv4", (inst, def) => {
	$ZodCIDRv4.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function cidrv4(params) {
	return /* @__PURE__ */ _cidrv4(ZodCIDRv4, params);
}
const ZodCIDRv6 = /*@__PURE__*/ $constructor("ZodCIDRv6", (inst, def) => {
	$ZodCIDRv6.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function cidrv6(params) {
	return /* @__PURE__ */ _cidrv6(ZodCIDRv6, params);
}
const ZodBase64 = /*@__PURE__*/ $constructor("ZodBase64", (inst, def) => {
	$ZodBase64.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function base64(params) {
	return /* @__PURE__ */ _base64(ZodBase64, params);
}
const ZodBase64URL = /*@__PURE__*/ $constructor("ZodBase64URL", (inst, def) => {
	$ZodBase64URL.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function base64url(params) {
	return /* @__PURE__ */ _base64url(ZodBase64URL, params);
}
const ZodE164 = /*@__PURE__*/ $constructor("ZodE164", (inst, def) => {
	$ZodE164.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function e164(params) {
	return /* @__PURE__ */ _e164(ZodE164, params);
}
const ZodJWT = /*@__PURE__*/ $constructor("ZodJWT", (inst, def) => {
	$ZodJWT.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function jwt(params) {
	return /* @__PURE__ */ _jwt(ZodJWT, params);
}
const ZodCustomStringFormat = /*@__PURE__*/ $constructor("ZodCustomStringFormat", (inst, def) => {
	$ZodCustomStringFormat.init(inst, def);
	ZodStringFormat.init(inst, def);
});
function stringFormat(format, fnOrRegex, _params = {}) {
	return /* @__PURE__ */ _stringFormat(ZodCustomStringFormat, format, fnOrRegex, _params);
}
function hostname$1(_params) {
	return /* @__PURE__ */ _stringFormat(ZodCustomStringFormat, "hostname", hostname$2, _params);
}
function hex(_params) {
	return /* @__PURE__ */ _stringFormat(ZodCustomStringFormat, "hex", hex$1, _params);
}
function hash(alg, params) {
	const format = `${alg}_${params?.enc ?? "hex"}`;
	const regex = regexes_exports[format];
	if (!regex) throw new Error(`Unrecognized hash format: ${format}`);
	return /* @__PURE__ */ _stringFormat(ZodCustomStringFormat, format, regex, params);
}
const ZodNumber = /*@__PURE__*/ $constructor("ZodNumber", (inst, def) => {
	$ZodNumber.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => numberProcessor(inst, ctx, json, params);
	_installLazyMethods(inst, "ZodNumber", {
		gt(value, params) {
			return this.check(/* @__PURE__ */ _gt(value, params));
		},
		gte(value, params) {
			return this.check(/* @__PURE__ */ _gte(value, params));
		},
		min(value, params) {
			return this.check(/* @__PURE__ */ _gte(value, params));
		},
		lt(value, params) {
			return this.check(/* @__PURE__ */ _lt(value, params));
		},
		lte(value, params) {
			return this.check(/* @__PURE__ */ _lte(value, params));
		},
		max(value, params) {
			return this.check(/* @__PURE__ */ _lte(value, params));
		},
		int(params) {
			return this.check(int(params));
		},
		safe(params) {
			return this.check(int(params));
		},
		positive(params) {
			return this.check(/* @__PURE__ */ _gt(0, params));
		},
		nonnegative(params) {
			return this.check(/* @__PURE__ */ _gte(0, params));
		},
		negative(params) {
			return this.check(/* @__PURE__ */ _lt(0, params));
		},
		nonpositive(params) {
			return this.check(/* @__PURE__ */ _lte(0, params));
		},
		multipleOf(value, params) {
			return this.check(/* @__PURE__ */ _multipleOf(value, params));
		},
		step(value, params) {
			return this.check(/* @__PURE__ */ _multipleOf(value, params));
		},
		finite() {
			return this;
		}
	});
	const bag = inst._zod.bag;
	inst.minValue = Math.max(bag.minimum ?? Number.NEGATIVE_INFINITY, bag.exclusiveMinimum ?? Number.NEGATIVE_INFINITY) ?? null;
	inst.maxValue = Math.min(bag.maximum ?? Number.POSITIVE_INFINITY, bag.exclusiveMaximum ?? Number.POSITIVE_INFINITY) ?? null;
	inst.isInt = (bag.format ?? "").includes("int") || Number.isSafeInteger(bag.multipleOf ?? .5);
	inst.isFinite = true;
	inst.format = bag.format ?? null;
});
function number(params) {
	return /* @__PURE__ */ _number(ZodNumber, params);
}
const ZodNumberFormat = /*@__PURE__*/ $constructor("ZodNumberFormat", (inst, def) => {
	$ZodNumberFormat.init(inst, def);
	ZodNumber.init(inst, def);
});
function int(params) {
	return /* @__PURE__ */ _int(ZodNumberFormat, params);
}
function float32(params) {
	return /* @__PURE__ */ _float32(ZodNumberFormat, params);
}
function float64(params) {
	return /* @__PURE__ */ _float64(ZodNumberFormat, params);
}
function int32(params) {
	return /* @__PURE__ */ _int32(ZodNumberFormat, params);
}
function uint32(params) {
	return /* @__PURE__ */ _uint32(ZodNumberFormat, params);
}
const ZodBoolean = /*@__PURE__*/ $constructor("ZodBoolean", (inst, def) => {
	$ZodBoolean.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => booleanProcessor(inst, ctx, json, params);
});
function boolean(params) {
	return /* @__PURE__ */ _boolean(ZodBoolean, params);
}
const ZodBigInt = /*@__PURE__*/ $constructor("ZodBigInt", (inst, def) => {
	$ZodBigInt.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => bigintProcessor(inst, ctx, json, params);
	inst.gte = (value, params) => inst.check(/* @__PURE__ */ _gte(value, params));
	inst.min = (value, params) => inst.check(/* @__PURE__ */ _gte(value, params));
	inst.gt = (value, params) => inst.check(/* @__PURE__ */ _gt(value, params));
	inst.gte = (value, params) => inst.check(/* @__PURE__ */ _gte(value, params));
	inst.min = (value, params) => inst.check(/* @__PURE__ */ _gte(value, params));
	inst.lt = (value, params) => inst.check(/* @__PURE__ */ _lt(value, params));
	inst.lte = (value, params) => inst.check(/* @__PURE__ */ _lte(value, params));
	inst.max = (value, params) => inst.check(/* @__PURE__ */ _lte(value, params));
	inst.positive = (params) => inst.check(/* @__PURE__ */ _gt(BigInt(0), params));
	inst.negative = (params) => inst.check(/* @__PURE__ */ _lt(BigInt(0), params));
	inst.nonpositive = (params) => inst.check(/* @__PURE__ */ _lte(BigInt(0), params));
	inst.nonnegative = (params) => inst.check(/* @__PURE__ */ _gte(BigInt(0), params));
	inst.multipleOf = (value, params) => inst.check(/* @__PURE__ */ _multipleOf(value, params));
	const bag = inst._zod.bag;
	inst.minValue = bag.minimum ?? null;
	inst.maxValue = bag.maximum ?? null;
	inst.format = bag.format ?? null;
});
function bigint(params) {
	return /* @__PURE__ */ _bigint(ZodBigInt, params);
}
const ZodBigIntFormat = /*@__PURE__*/ $constructor("ZodBigIntFormat", (inst, def) => {
	$ZodBigIntFormat.init(inst, def);
	ZodBigInt.init(inst, def);
});
function int64(params) {
	return /* @__PURE__ */ _int64(ZodBigIntFormat, params);
}
function uint64(params) {
	return /* @__PURE__ */ _uint64(ZodBigIntFormat, params);
}
const ZodSymbol = /*@__PURE__*/ $constructor("ZodSymbol", (inst, def) => {
	$ZodSymbol.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => symbolProcessor(inst, ctx, json, params);
});
function symbol(params) {
	return /* @__PURE__ */ _symbol(ZodSymbol, params);
}
const ZodUndefined = /*@__PURE__*/ $constructor("ZodUndefined", (inst, def) => {
	$ZodUndefined.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => undefinedProcessor(inst, ctx, json, params);
});
function _undefined(params) {
	return /* @__PURE__ */ _undefined$1(ZodUndefined, params);
}
const ZodNull = /*@__PURE__*/ $constructor("ZodNull", (inst, def) => {
	$ZodNull.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullProcessor(inst, ctx, json, params);
});
function _null(params) {
	return /* @__PURE__ */ _null$1(ZodNull, params);
}
const ZodAny = /*@__PURE__*/ $constructor("ZodAny", (inst, def) => {
	$ZodAny.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function any() {
	return /* @__PURE__ */ _any(ZodAny);
}
const ZodUnknown = /*@__PURE__*/ $constructor("ZodUnknown", (inst, def) => {
	$ZodUnknown.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => void 0;
});
function unknown() {
	return /* @__PURE__ */ _unknown(ZodUnknown);
}
const ZodNever = /*@__PURE__*/ $constructor("ZodNever", (inst, def) => {
	$ZodNever.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => neverProcessor(inst, ctx, json, params);
});
function never(params) {
	return /* @__PURE__ */ _never(ZodNever, params);
}
const ZodVoid = /*@__PURE__*/ $constructor("ZodVoid", (inst, def) => {
	$ZodVoid.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => voidProcessor(inst, ctx, json, params);
});
function _void(params) {
	return /* @__PURE__ */ _void$1(ZodVoid, params);
}
const ZodDate = /*@__PURE__*/ $constructor("ZodDate", (inst, def) => {
	$ZodDate.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => dateProcessor(inst, ctx, json, params);
	inst.min = (value, params) => inst.check(/* @__PURE__ */ _gte(value, params));
	inst.max = (value, params) => inst.check(/* @__PURE__ */ _lte(value, params));
	const c = inst._zod.bag;
	inst.minDate = c.minimum ? new Date(c.minimum) : null;
	inst.maxDate = c.maximum ? new Date(c.maximum) : null;
});
function date(params) {
	return /* @__PURE__ */ _date(ZodDate, params);
}
const ZodArray = /*@__PURE__*/ $constructor("ZodArray", (inst, def) => {
	$ZodArray.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => arrayProcessor(inst, ctx, json, params);
	inst.element = def.element;
	_installLazyMethods(inst, "ZodArray", {
		min(n, params) {
			return this.check(/* @__PURE__ */ _minLength(n, params));
		},
		nonempty(params) {
			return this.check(/* @__PURE__ */ _minLength(1, params));
		},
		max(n, params) {
			return this.check(/* @__PURE__ */ _maxLength(n, params));
		},
		length(n, params) {
			return this.check(/* @__PURE__ */ _length(n, params));
		},
		unwrap() {
			return this.element;
		}
	});
});
function array(element, params) {
	return /* @__PURE__ */ _array(ZodArray, element, params);
}
function keyof(schema) {
	const shape = schema._zod.def.shape;
	return _enum(Object.keys(shape));
}
const ZodObject = /*@__PURE__*/ $constructor("ZodObject", (inst, def) => {
	$ZodObjectJIT.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => objectProcessor(inst, ctx, json, params);
	defineLazy(inst, "shape", () => {
		return def.shape;
	});
	_installLazyMethods(inst, "ZodObject", {
		keyof() {
			return _enum(Object.keys(this._zod.def.shape));
		},
		catchall(catchall) {
			return this.clone({
				...this._zod.def,
				catchall
			});
		},
		passthrough() {
			return this.clone({
				...this._zod.def,
				catchall: unknown()
			});
		},
		loose() {
			return this.clone({
				...this._zod.def,
				catchall: unknown()
			});
		},
		strict() {
			return this.clone({
				...this._zod.def,
				catchall: never()
			});
		},
		strip() {
			return this.clone({
				...this._zod.def,
				catchall: void 0
			});
		},
		extend(incoming) {
			return extend(this, incoming);
		},
		safeExtend(incoming) {
			return safeExtend(this, incoming);
		},
		merge(other) {
			return merge(this, other);
		},
		pick(mask) {
			return pick(this, mask);
		},
		omit(mask) {
			return omit(this, mask);
		},
		partial(...args) {
			return partial(ZodOptional, this, args[0]);
		},
		required(...args) {
			return required(ZodNonOptional, this, args[0]);
		}
	});
});
function object$1(shape, params) {
	const def = {
		type: "object",
		shape: shape ?? {},
		...normalizeParams(params)
	};
	return new ZodObject(def);
}
function strictObject(shape, params) {
	return new ZodObject({
		type: "object",
		shape,
		catchall: never(),
		...normalizeParams(params)
	});
}
function looseObject(shape, params) {
	return new ZodObject({
		type: "object",
		shape,
		catchall: unknown(),
		...normalizeParams(params)
	});
}
const ZodUnion = /*@__PURE__*/ $constructor("ZodUnion", (inst, def) => {
	$ZodUnion.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
	inst.options = def.options;
});
function union(options, params) {
	return new ZodUnion({
		type: "union",
		options,
		...normalizeParams(params)
	});
}
const ZodXor = /*@__PURE__*/ $constructor("ZodXor", (inst, def) => {
	ZodUnion.init(inst, def);
	$ZodXor.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => unionProcessor(inst, ctx, json, params);
	inst.options = def.options;
});
/** Creates an exclusive union (XOR) where exactly one option must match.
* Unlike regular unions that succeed when any option matches, xor fails if
* zero or more than one option matches the input. */
function xor(options, params) {
	return new ZodXor({
		type: "union",
		options,
		inclusive: false,
		...normalizeParams(params)
	});
}
const ZodDiscriminatedUnion = /*@__PURE__*/ $constructor("ZodDiscriminatedUnion", (inst, def) => {
	ZodUnion.init(inst, def);
	$ZodDiscriminatedUnion.init(inst, def);
});
function discriminatedUnion(discriminator, options, params) {
	return new ZodDiscriminatedUnion({
		type: "union",
		options,
		discriminator,
		...normalizeParams(params)
	});
}
const ZodIntersection = /*@__PURE__*/ $constructor("ZodIntersection", (inst, def) => {
	$ZodIntersection.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => intersectionProcessor(inst, ctx, json, params);
});
function intersection(left, right) {
	return new ZodIntersection({
		type: "intersection",
		left,
		right
	});
}
const ZodTuple = /*@__PURE__*/ $constructor("ZodTuple", (inst, def) => {
	$ZodTuple.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => tupleProcessor(inst, ctx, json, params);
	inst.rest = (rest) => inst.clone({
		...inst._zod.def,
		rest
	});
});
function tuple(items, _paramsOrRest, _params) {
	const hasRest = _paramsOrRest instanceof $ZodType;
	return new ZodTuple({
		type: "tuple",
		items,
		rest: hasRest ? _paramsOrRest : null,
		...normalizeParams(hasRest ? _params : _paramsOrRest)
	});
}
const ZodRecord = /*@__PURE__*/ $constructor("ZodRecord", (inst, def) => {
	$ZodRecord.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => recordProcessor(inst, ctx, json, params);
	inst.keyType = def.keyType;
	inst.valueType = def.valueType;
});
function record$22(keyType, valueType, params) {
	if (!valueType || !valueType._zod) return new ZodRecord({
		type: "record",
		keyType: string$5(),
		valueType: keyType,
		...normalizeParams(valueType)
	});
	return new ZodRecord({
		type: "record",
		keyType,
		valueType,
		...normalizeParams(params)
	});
}
function partialRecord(keyType, valueType, params) {
	const k = clone(keyType);
	k._zod.values = void 0;
	return new ZodRecord({
		type: "record",
		keyType: k,
		valueType,
		...normalizeParams(params)
	});
}
function looseRecord(keyType, valueType, params) {
	return new ZodRecord({
		type: "record",
		keyType,
		valueType,
		mode: "loose",
		...normalizeParams(params)
	});
}
const ZodMap = /*@__PURE__*/ $constructor("ZodMap", (inst, def) => {
	$ZodMap.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => mapProcessor(inst, ctx, json, params);
	inst.keyType = def.keyType;
	inst.valueType = def.valueType;
	inst.min = (...args) => inst.check(/* @__PURE__ */ _minSize(...args));
	inst.nonempty = (params) => inst.check(/* @__PURE__ */ _minSize(1, params));
	inst.max = (...args) => inst.check(/* @__PURE__ */ _maxSize(...args));
	inst.size = (...args) => inst.check(/* @__PURE__ */ _size(...args));
});
function map(keyType, valueType, params) {
	return new ZodMap({
		type: "map",
		keyType,
		valueType,
		...normalizeParams(params)
	});
}
const ZodSet = /*@__PURE__*/ $constructor("ZodSet", (inst, def) => {
	$ZodSet.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => setProcessor(inst, ctx, json, params);
	inst.min = (...args) => inst.check(/* @__PURE__ */ _minSize(...args));
	inst.nonempty = (params) => inst.check(/* @__PURE__ */ _minSize(1, params));
	inst.max = (...args) => inst.check(/* @__PURE__ */ _maxSize(...args));
	inst.size = (...args) => inst.check(/* @__PURE__ */ _size(...args));
});
function set(valueType, params) {
	return new ZodSet({
		type: "set",
		valueType,
		...normalizeParams(params)
	});
}
const ZodEnum = /*@__PURE__*/ $constructor("ZodEnum", (inst, def) => {
	$ZodEnum.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => enumProcessor(inst, ctx, json, params);
	inst.enum = def.entries;
	inst.options = Object.values(def.entries);
	const keys = new Set(Object.keys(def.entries));
	inst.extract = (values, params) => {
		const newEntries = {};
		for (const value of values) if (keys.has(value)) newEntries[value] = def.entries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
	inst.exclude = (values, params) => {
		const newEntries = { ...def.entries };
		for (const value of values) if (keys.has(value)) delete newEntries[value];
		else throw new Error(`Key ${value} not found in enum`);
		return new ZodEnum({
			...def,
			checks: [],
			...normalizeParams(params),
			entries: newEntries
		});
	};
});
function _enum(values, params) {
	const entries = Array.isArray(values) ? Object.fromEntries(values.map((v) => [v, v])) : values;
	return new ZodEnum({
		type: "enum",
		entries,
		...normalizeParams(params)
	});
}
/** @deprecated This API has been merged into `z.enum()`. Use `z.enum()` instead.
*
* ```ts
* enum Colors { red, green, blue }
* z.enum(Colors);
* ```
*/
function nativeEnum(entries, params) {
	return new ZodEnum({
		type: "enum",
		entries,
		...normalizeParams(params)
	});
}
const ZodLiteral = /*@__PURE__*/ $constructor("ZodLiteral", (inst, def) => {
	$ZodLiteral.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => literalProcessor(inst, ctx, json, params);
	inst.values = new Set(def.values);
	Object.defineProperty(inst, "value", { get() {
		if (def.values.length > 1) throw new Error("This schema contains multiple valid literal values. Use `.values` instead.");
		return def.values[0];
	} });
});
function literal(value, params) {
	return new ZodLiteral({
		type: "literal",
		values: Array.isArray(value) ? value : [value],
		...normalizeParams(params)
	});
}
const ZodFile = /*@__PURE__*/ $constructor("ZodFile", (inst, def) => {
	$ZodFile.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => fileProcessor(inst, ctx, json, params);
	inst.min = (size, params) => inst.check(/* @__PURE__ */ _minSize(size, params));
	inst.max = (size, params) => inst.check(/* @__PURE__ */ _maxSize(size, params));
	inst.mime = (types, params) => inst.check(/* @__PURE__ */ _mime(Array.isArray(types) ? types : [types], params));
});
function file(params) {
	return /* @__PURE__ */ _file(ZodFile, params);
}
const ZodTransform = /*@__PURE__*/ $constructor("ZodTransform", (inst, def) => {
	$ZodTransform.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => transformProcessor(inst, ctx, json, params);
	inst._zod.parse = (payload, _ctx) => {
		if (_ctx.direction === "backward") throw new $ZodEncodeError(inst.constructor.name);
		payload.addIssue = (issue$1) => {
			if (typeof issue$1 === "string") payload.issues.push(issue(issue$1, payload.value, def));
			else {
				const _issue = issue$1;
				if (_issue.fatal) _issue.continue = false;
				_issue.code ?? (_issue.code = "custom");
				_issue.input ?? (_issue.input = payload.value);
				_issue.inst ?? (_issue.inst = inst);
				payload.issues.push(issue(_issue));
			}
		};
		const output = def.transform(payload.value, payload);
		if (output instanceof Promise) return output.then((output) => {
			payload.value = output;
			payload.fallback = true;
			return payload;
		});
		payload.value = output;
		payload.fallback = true;
		return payload;
	};
});
function transform(fn) {
	return new ZodTransform({
		type: "transform",
		transform: fn
	});
}
const ZodOptional = /*@__PURE__*/ $constructor("ZodOptional", (inst, def) => {
	$ZodOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function optional(innerType) {
	return new ZodOptional({
		type: "optional",
		innerType
	});
}
const ZodExactOptional = /*@__PURE__*/ $constructor("ZodExactOptional", (inst, def) => {
	$ZodExactOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => optionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function exactOptional(innerType) {
	return new ZodExactOptional({
		type: "optional",
		innerType
	});
}
const ZodNullable = /*@__PURE__*/ $constructor("ZodNullable", (inst, def) => {
	$ZodNullable.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nullableProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nullable(innerType) {
	return new ZodNullable({
		type: "nullable",
		innerType
	});
}
function nullish(innerType) {
	return optional(nullable(innerType));
}
const ZodDefault = /*@__PURE__*/ $constructor("ZodDefault", (inst, def) => {
	$ZodDefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => defaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeDefault = inst.unwrap;
});
function _default(innerType, defaultValue) {
	return new ZodDefault({
		type: "default",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodPrefault = /*@__PURE__*/ $constructor("ZodPrefault", (inst, def) => {
	$ZodPrefault.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => prefaultProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function prefault(innerType, defaultValue) {
	return new ZodPrefault({
		type: "prefault",
		innerType,
		get defaultValue() {
			return typeof defaultValue === "function" ? defaultValue() : shallowClone(defaultValue);
		}
	});
}
const ZodNonOptional = /*@__PURE__*/ $constructor("ZodNonOptional", (inst, def) => {
	$ZodNonOptional.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nonoptionalProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function nonoptional(innerType, params) {
	return new ZodNonOptional({
		type: "nonoptional",
		innerType,
		...normalizeParams(params)
	});
}
const ZodSuccess = /*@__PURE__*/ $constructor("ZodSuccess", (inst, def) => {
	$ZodSuccess.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => successProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function success(innerType) {
	return new ZodSuccess({
		type: "success",
		innerType
	});
}
const ZodCatch = /*@__PURE__*/ $constructor("ZodCatch", (inst, def) => {
	$ZodCatch.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => catchProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
	inst.removeCatch = inst.unwrap;
});
function _catch(innerType, catchValue) {
	return new ZodCatch({
		type: "catch",
		innerType,
		catchValue: typeof catchValue === "function" ? catchValue : () => catchValue
	});
}
const ZodNaN = /*@__PURE__*/ $constructor("ZodNaN", (inst, def) => {
	$ZodNaN.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => nanProcessor(inst, ctx, json, params);
});
function nan(params) {
	return /* @__PURE__ */ _nan(ZodNaN, params);
}
const ZodPipe = /*@__PURE__*/ $constructor("ZodPipe", (inst, def) => {
	$ZodPipe.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => pipeProcessor(inst, ctx, json, params);
	inst.in = def.in;
	inst.out = def.out;
});
function pipe(in_, out) {
	return new ZodPipe({
		type: "pipe",
		in: in_,
		out
	});
}
const ZodCodec = /*@__PURE__*/ $constructor("ZodCodec", (inst, def) => {
	ZodPipe.init(inst, def);
	$ZodCodec.init(inst, def);
});
function codec(in_, out, params) {
	return new ZodCodec({
		type: "pipe",
		in: in_,
		out,
		transform: params.decode,
		reverseTransform: params.encode
	});
}
function invertCodec(codec) {
	const def = codec._zod.def;
	return new ZodCodec({
		type: "pipe",
		in: def.out,
		out: def.in,
		transform: def.reverseTransform,
		reverseTransform: def.transform
	});
}
const ZodPreprocess = /*@__PURE__*/ $constructor("ZodPreprocess", (inst, def) => {
	ZodPipe.init(inst, def);
	$ZodPreprocess.init(inst, def);
});
const ZodReadonly = /*@__PURE__*/ $constructor("ZodReadonly", (inst, def) => {
	$ZodReadonly.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => readonlyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function readonly(innerType) {
	return new ZodReadonly({
		type: "readonly",
		innerType
	});
}
const ZodTemplateLiteral = /*@__PURE__*/ $constructor("ZodTemplateLiteral", (inst, def) => {
	$ZodTemplateLiteral.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => templateLiteralProcessor(inst, ctx, json, params);
});
function templateLiteral(parts, params) {
	return new ZodTemplateLiteral({
		type: "template_literal",
		parts,
		...normalizeParams(params)
	});
}
const ZodLazy = /*@__PURE__*/ $constructor("ZodLazy", (inst, def) => {
	$ZodLazy.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => lazyProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.getter();
});
function lazy(getter) {
	return new ZodLazy({
		type: "lazy",
		getter
	});
}
const ZodPromise = /*@__PURE__*/ $constructor("ZodPromise", (inst, def) => {
	$ZodPromise.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => promiseProcessor(inst, ctx, json, params);
	inst.unwrap = () => inst._zod.def.innerType;
});
function promise(innerType) {
	return new ZodPromise({
		type: "promise",
		innerType
	});
}
const ZodFunction = /*@__PURE__*/ $constructor("ZodFunction", (inst, def) => {
	$ZodFunction.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => functionProcessor(inst, ctx, json, params);
});
function _function(params) {
	return new ZodFunction({
		type: "function",
		input: Array.isArray(params?.input) ? tuple(params?.input) : params?.input ?? array(unknown()),
		output: params?.output ?? unknown()
	});
}
const ZodCustom = /*@__PURE__*/ $constructor("ZodCustom", (inst, def) => {
	$ZodCustom.init(inst, def);
	ZodType.init(inst, def);
	inst._zod.processJSONSchema = (ctx, json, params) => customProcessor(inst, ctx, json, params);
});
function check(fn) {
	const ch = new $ZodCheck({ check: "custom" });
	ch._zod.check = fn;
	return ch;
}
function custom(fn, _params) {
	return /* @__PURE__ */ _custom(ZodCustom, fn ?? (() => true), _params);
}
function refine(fn, _params = {}) {
	return /* @__PURE__ */ _refine(ZodCustom, fn, _params);
}
function superRefine(fn, params) {
	return /* @__PURE__ */ _superRefine(fn, params);
}
const describe = describe$1;
const meta = meta$1;
function _instanceof(cls, params = {}) {
	const inst = new ZodCustom({
		type: "custom",
		check: "custom",
		fn: (data) => data instanceof cls,
		abort: true,
		...normalizeParams(params)
	});
	inst._zod.bag.Class = cls;
	inst._zod.check = (payload) => {
		if (!(payload.value instanceof cls)) payload.issues.push({
			code: "invalid_type",
			expected: cls.name,
			input: payload.value,
			inst,
			path: [...inst._zod.def.path ?? []]
		});
	};
	return inst;
}
const stringbool = (...args) => /* @__PURE__ */ _stringbool({
	Codec: ZodCodec,
	Boolean: ZodBoolean,
	String: ZodString
}, ...args);
function json$1(params) {
	const jsonSchema = lazy(() => {
		return union([
			string$5(params),
			number(),
			boolean(),
			_null(),
			array(jsonSchema),
			record$22(string$5(), jsonSchema)
		]);
	});
	return jsonSchema;
}
function preprocess(fn, schema) {
	return new ZodPreprocess({
		type: "pipe",
		in: transform(fn),
		out: schema
	});
}
//#endregion
//#region ../../../node_modules/.pnpm/zod@4.4.3/node_modules/zod/v4/classic/from-json-schema.js
const z$1 = {
	...schemas_exports,
	...checks_exports,
	iso: iso_exports
};
const RECOGNIZED_KEYS = /*@__PURE__*/ new Set([
	"$schema",
	"$ref",
	"$defs",
	"definitions",
	"$id",
	"id",
	"$comment",
	"$anchor",
	"$vocabulary",
	"$dynamicRef",
	"$dynamicAnchor",
	"type",
	"enum",
	"const",
	"anyOf",
	"oneOf",
	"allOf",
	"not",
	"properties",
	"required",
	"additionalProperties",
	"patternProperties",
	"propertyNames",
	"minProperties",
	"maxProperties",
	"items",
	"prefixItems",
	"additionalItems",
	"minItems",
	"maxItems",
	"uniqueItems",
	"contains",
	"minContains",
	"maxContains",
	"minLength",
	"maxLength",
	"pattern",
	"format",
	"minimum",
	"maximum",
	"exclusiveMinimum",
	"exclusiveMaximum",
	"multipleOf",
	"description",
	"default",
	"contentEncoding",
	"contentMediaType",
	"contentSchema",
	"unevaluatedItems",
	"unevaluatedProperties",
	"if",
	"then",
	"else",
	"dependentSchemas",
	"dependentRequired",
	"nullable",
	"readOnly"
]);
function detectVersion(schema, defaultTarget) {
	const $schema = schema.$schema;
	if ($schema === "https://json-schema.org/draft/2020-12/schema") return "draft-2020-12";
	if ($schema === "http://json-schema.org/draft-07/schema#") return "draft-7";
	if ($schema === "http://json-schema.org/draft-04/schema#") return "draft-4";
	return defaultTarget ?? "draft-2020-12";
}
function resolveRef(ref, ctx) {
	if (!ref.startsWith("#")) throw new Error("External $ref is not supported, only local refs (#/...) are allowed");
	const path = ref.slice(1).split("/").filter(Boolean);
	if (path.length === 0) return ctx.rootSchema;
	const defsKey = ctx.version === "draft-2020-12" ? "$defs" : "definitions";
	if (path[0] === defsKey) {
		const key = path[1];
		if (!key || !ctx.defs[key]) throw new Error(`Reference not found: ${ref}`);
		return ctx.defs[key];
	}
	throw new Error(`Reference not found: ${ref}`);
}
function convertBaseSchema(schema, ctx) {
	if (schema.not !== void 0) {
		if (typeof schema.not === "object" && Object.keys(schema.not).length === 0) return z$1.never();
		throw new Error("not is not supported in Zod (except { not: {} } for never)");
	}
	if (schema.unevaluatedItems !== void 0) throw new Error("unevaluatedItems is not supported");
	if (schema.unevaluatedProperties !== void 0) throw new Error("unevaluatedProperties is not supported");
	if (schema.if !== void 0 || schema.then !== void 0 || schema.else !== void 0) throw new Error("Conditional schemas (if/then/else) are not supported");
	if (schema.dependentSchemas !== void 0 || schema.dependentRequired !== void 0) throw new Error("dependentSchemas and dependentRequired are not supported");
	if (schema.$ref) {
		const refPath = schema.$ref;
		if (ctx.refs.has(refPath)) return ctx.refs.get(refPath);
		if (ctx.processing.has(refPath)) return z$1.lazy(() => {
			if (!ctx.refs.has(refPath)) throw new Error(`Circular reference not resolved: ${refPath}`);
			return ctx.refs.get(refPath);
		});
		ctx.processing.add(refPath);
		const zodSchema = convertSchema(resolveRef(refPath, ctx), ctx);
		ctx.refs.set(refPath, zodSchema);
		ctx.processing.delete(refPath);
		return zodSchema;
	}
	if (schema.enum !== void 0) {
		const enumValues = schema.enum;
		if (ctx.version === "openapi-3.0" && schema.nullable === true && enumValues.length === 1 && enumValues[0] === null) return z$1.null();
		if (enumValues.length === 0) return z$1.never();
		if (enumValues.length === 1) return z$1.literal(enumValues[0]);
		if (enumValues.every((v) => typeof v === "string")) return z$1.enum(enumValues);
		const literalSchemas = enumValues.map((v) => z$1.literal(v));
		if (literalSchemas.length < 2) return literalSchemas[0];
		return z$1.union([
			literalSchemas[0],
			literalSchemas[1],
			...literalSchemas.slice(2)
		]);
	}
	if (schema.const !== void 0) return z$1.literal(schema.const);
	const type = schema.type;
	if (Array.isArray(type)) {
		const typeSchemas = type.map((t) => {
			return convertBaseSchema({
				...schema,
				type: t
			}, ctx);
		});
		if (typeSchemas.length === 0) return z$1.never();
		if (typeSchemas.length === 1) return typeSchemas[0];
		return z$1.union(typeSchemas);
	}
	if (!type) return z$1.any();
	let zodSchema;
	switch (type) {
		case "string": {
			let stringSchema = z$1.string();
			if (schema.format) {
				const format = schema.format;
				if (format === "email") stringSchema = stringSchema.check(z$1.email());
				else if (format === "uri" || format === "uri-reference") stringSchema = stringSchema.check(z$1.url());
				else if (format === "uuid" || format === "guid") stringSchema = stringSchema.check(z$1.uuid());
				else if (format === "date-time") stringSchema = stringSchema.check(z$1.iso.datetime());
				else if (format === "date") stringSchema = stringSchema.check(z$1.iso.date());
				else if (format === "time") stringSchema = stringSchema.check(z$1.iso.time());
				else if (format === "duration") stringSchema = stringSchema.check(z$1.iso.duration());
				else if (format === "ipv4") stringSchema = stringSchema.check(z$1.ipv4());
				else if (format === "ipv6") stringSchema = stringSchema.check(z$1.ipv6());
				else if (format === "mac") stringSchema = stringSchema.check(z$1.mac());
				else if (format === "cidr") stringSchema = stringSchema.check(z$1.cidrv4());
				else if (format === "cidr-v6") stringSchema = stringSchema.check(z$1.cidrv6());
				else if (format === "base64") stringSchema = stringSchema.check(z$1.base64());
				else if (format === "base64url") stringSchema = stringSchema.check(z$1.base64url());
				else if (format === "e164") stringSchema = stringSchema.check(z$1.e164());
				else if (format === "jwt") stringSchema = stringSchema.check(z$1.jwt());
				else if (format === "emoji") stringSchema = stringSchema.check(z$1.emoji());
				else if (format === "nanoid") stringSchema = stringSchema.check(z$1.nanoid());
				else if (format === "cuid") stringSchema = stringSchema.check(z$1.cuid());
				else if (format === "cuid2") stringSchema = stringSchema.check(z$1.cuid2());
				else if (format === "ulid") stringSchema = stringSchema.check(z$1.ulid());
				else if (format === "xid") stringSchema = stringSchema.check(z$1.xid());
				else if (format === "ksuid") stringSchema = stringSchema.check(z$1.ksuid());
			}
			if (typeof schema.minLength === "number") stringSchema = stringSchema.min(schema.minLength);
			if (typeof schema.maxLength === "number") stringSchema = stringSchema.max(schema.maxLength);
			if (schema.pattern) stringSchema = stringSchema.regex(new RegExp(schema.pattern));
			zodSchema = stringSchema;
			break;
		}
		case "number":
		case "integer": {
			let numberSchema = type === "integer" ? z$1.number().int() : z$1.number();
			if (typeof schema.minimum === "number") numberSchema = numberSchema.min(schema.minimum);
			if (typeof schema.maximum === "number") numberSchema = numberSchema.max(schema.maximum);
			if (typeof schema.exclusiveMinimum === "number") numberSchema = numberSchema.gt(schema.exclusiveMinimum);
			else if (schema.exclusiveMinimum === true && typeof schema.minimum === "number") numberSchema = numberSchema.gt(schema.minimum);
			if (typeof schema.exclusiveMaximum === "number") numberSchema = numberSchema.lt(schema.exclusiveMaximum);
			else if (schema.exclusiveMaximum === true && typeof schema.maximum === "number") numberSchema = numberSchema.lt(schema.maximum);
			if (typeof schema.multipleOf === "number") numberSchema = numberSchema.multipleOf(schema.multipleOf);
			zodSchema = numberSchema;
			break;
		}
		case "boolean":
			zodSchema = z$1.boolean();
			break;
		case "null":
			zodSchema = z$1.null();
			break;
		case "object": {
			const shape = {};
			const properties = schema.properties || {};
			const requiredSet = new Set(schema.required || []);
			for (const [key, propSchema] of Object.entries(properties)) {
				const propZodSchema = convertSchema(propSchema, ctx);
				shape[key] = requiredSet.has(key) ? propZodSchema : propZodSchema.optional();
			}
			if (schema.propertyNames) {
				const keySchema = convertSchema(schema.propertyNames, ctx);
				const valueSchema = schema.additionalProperties && typeof schema.additionalProperties === "object" ? convertSchema(schema.additionalProperties, ctx) : z$1.any();
				if (Object.keys(shape).length === 0) {
					zodSchema = z$1.record(keySchema, valueSchema);
					break;
				}
				const objectSchema = z$1.object(shape).passthrough();
				const recordSchema = z$1.looseRecord(keySchema, valueSchema);
				zodSchema = z$1.intersection(objectSchema, recordSchema);
				break;
			}
			if (schema.patternProperties) {
				const patternProps = schema.patternProperties;
				const patternKeys = Object.keys(patternProps);
				const looseRecords = [];
				for (const pattern of patternKeys) {
					const patternValue = convertSchema(patternProps[pattern], ctx);
					const keySchema = z$1.string().regex(new RegExp(pattern));
					looseRecords.push(z$1.looseRecord(keySchema, patternValue));
				}
				const schemasToIntersect = [];
				if (Object.keys(shape).length > 0) schemasToIntersect.push(z$1.object(shape).passthrough());
				schemasToIntersect.push(...looseRecords);
				if (schemasToIntersect.length === 0) zodSchema = z$1.object({}).passthrough();
				else if (schemasToIntersect.length === 1) zodSchema = schemasToIntersect[0];
				else {
					let result = z$1.intersection(schemasToIntersect[0], schemasToIntersect[1]);
					for (let i = 2; i < schemasToIntersect.length; i++) result = z$1.intersection(result, schemasToIntersect[i]);
					zodSchema = result;
				}
				break;
			}
			const objectSchema = z$1.object(shape);
			if (schema.additionalProperties === false) zodSchema = objectSchema.strict();
			else if (typeof schema.additionalProperties === "object") zodSchema = objectSchema.catchall(convertSchema(schema.additionalProperties, ctx));
			else zodSchema = objectSchema.passthrough();
			break;
		}
		case "array": {
			const prefixItems = schema.prefixItems;
			const items = schema.items;
			if (prefixItems && Array.isArray(prefixItems)) {
				const tupleItems = prefixItems.map((item) => convertSchema(item, ctx));
				const rest = items && typeof items === "object" && !Array.isArray(items) ? convertSchema(items, ctx) : void 0;
				if (rest) zodSchema = z$1.tuple(tupleItems).rest(rest);
				else zodSchema = z$1.tuple(tupleItems);
				if (typeof schema.minItems === "number") zodSchema = zodSchema.check(z$1.minLength(schema.minItems));
				if (typeof schema.maxItems === "number") zodSchema = zodSchema.check(z$1.maxLength(schema.maxItems));
			} else if (Array.isArray(items)) {
				const tupleItems = items.map((item) => convertSchema(item, ctx));
				const rest = schema.additionalItems && typeof schema.additionalItems === "object" ? convertSchema(schema.additionalItems, ctx) : void 0;
				if (rest) zodSchema = z$1.tuple(tupleItems).rest(rest);
				else zodSchema = z$1.tuple(tupleItems);
				if (typeof schema.minItems === "number") zodSchema = zodSchema.check(z$1.minLength(schema.minItems));
				if (typeof schema.maxItems === "number") zodSchema = zodSchema.check(z$1.maxLength(schema.maxItems));
			} else if (items !== void 0) {
				const element = convertSchema(items, ctx);
				let arraySchema = z$1.array(element);
				if (typeof schema.minItems === "number") arraySchema = arraySchema.min(schema.minItems);
				if (typeof schema.maxItems === "number") arraySchema = arraySchema.max(schema.maxItems);
				zodSchema = arraySchema;
			} else zodSchema = z$1.array(z$1.any());
			break;
		}
		default: throw new Error(`Unsupported type: ${type}`);
	}
	return zodSchema;
}
function convertSchema(schema, ctx) {
	if (typeof schema === "boolean") return schema ? z$1.any() : z$1.never();
	let baseSchema = convertBaseSchema(schema, ctx);
	const hasExplicitType = schema.type || schema.enum !== void 0 || schema.const !== void 0;
	if (schema.anyOf && Array.isArray(schema.anyOf)) {
		const options = schema.anyOf.map((s) => convertSchema(s, ctx));
		const anyOfUnion = z$1.union(options);
		baseSchema = hasExplicitType ? z$1.intersection(baseSchema, anyOfUnion) : anyOfUnion;
	}
	if (schema.oneOf && Array.isArray(schema.oneOf)) {
		const options = schema.oneOf.map((s) => convertSchema(s, ctx));
		const oneOfUnion = z$1.xor(options);
		baseSchema = hasExplicitType ? z$1.intersection(baseSchema, oneOfUnion) : oneOfUnion;
	}
	if (schema.allOf && Array.isArray(schema.allOf)) {
		if (schema.allOf.length === 0) baseSchema = hasExplicitType ? baseSchema : z$1.any();
		else {
			let result = hasExplicitType ? baseSchema : convertSchema(schema.allOf[0], ctx);
			const startIdx = hasExplicitType ? 0 : 1;
			for (let i = startIdx; i < schema.allOf.length; i++) result = z$1.intersection(result, convertSchema(schema.allOf[i], ctx));
			baseSchema = result;
		}
	}
	if (schema.nullable === true && ctx.version === "openapi-3.0") baseSchema = z$1.nullable(baseSchema);
	if (schema.readOnly === true) baseSchema = z$1.readonly(baseSchema);
	if (schema.default !== void 0) baseSchema = baseSchema.default(schema.default);
	const extraMeta = {};
	for (const key of [
		"$id",
		"id",
		"$comment",
		"$anchor",
		"$vocabulary",
		"$dynamicRef",
		"$dynamicAnchor"
	]) if (key in schema) extraMeta[key] = schema[key];
	for (const key of [
		"contentEncoding",
		"contentMediaType",
		"contentSchema"
	]) if (key in schema) extraMeta[key] = schema[key];
	for (const key of Object.keys(schema)) if (!RECOGNIZED_KEYS.has(key)) extraMeta[key] = schema[key];
	if (Object.keys(extraMeta).length > 0) ctx.registry.add(baseSchema, extraMeta);
	if (schema.description) baseSchema = baseSchema.describe(schema.description);
	return baseSchema;
}
/**
* Converts a JSON Schema to a Zod schema. This function should be considered semi-experimental. It's behavior is liable to change. */
function fromJSONSchema(schema, params) {
	if (typeof schema === "boolean") return schema ? z$1.any() : z$1.never();
	let normalized;
	try {
		normalized = JSON.parse(JSON.stringify(schema));
	} catch {
		throw new Error("fromJSONSchema input is not valid JSON (possibly cyclic); use $defs/$ref for recursive schemas");
	}
	const ctx = {
		version: detectVersion(normalized, params?.defaultTarget),
		defs: normalized.$defs || normalized.definitions || {},
		refs: /* @__PURE__ */ new Map(),
		processing: /* @__PURE__ */ new Set(),
		rootSchema: normalized,
		registry: params?.registry ?? globalRegistry
	};
	return convertSchema(normalized, ctx);
}
/** DSH tools a Claude session may call unless the plugin config names others.
*
*  Claude Code runs its own loop and has its own file, shell, web and subagent
*  tools, so only DSH tools with no Claude twin are offered. The sentinel is
*  the first: a watch belongs to the session that registers it, and before
*  this bridge nothing could register one for a Claude session. The Timeline
*  task tree is the second: DSH-native models fill the panel's task tree and
*  progress bar with it, and a Claude session left it empty (2026-12-10).
*  Delegation is the third. */
/** The line every delegated brief ends with. Without it, a delegated child
*  could end on a progress line, and its findings did not reach the lead. */
const SUBAGENT_REPORT_RULE = "Your last message must be the full report itself. Do not end on a progress line.";
/** The arguments sent to the DSH tool. A subagent brief gets the report rule
*  once, so no caller can leave it out. A child on a Claude route gets the
*  claude preset unless the caller names one: the adapter refuses that route in
*  every other preset, and DSH's own default is `standard`.
*
*  `inheritedProvider` gives the provider of a child whose call names none.
*  DSH reads an empty string as no provider. */
function bridgedArguments(name, args, inheritedProvider = () => void 0) {
	if (name !== "subagent") return args;
	const out = { ...args };
	if (typeof out.prompt === "string" && !out.prompt.includes("Your last message must be the full report itself. Do not end on a progress line.")) out.prompt = `${out.prompt.trimEnd()}\n\n${SUBAGENT_REPORT_RULE}`;
	if (out.agent_preset === void 0) {
		const provider = out.provider === void 0 || out.provider === "" ? inheritedProvider() : out.provider;
		if (isClaudeProvider(provider)) out.agent_preset = CLAUDE_CODE_PRESET_ID;
	}
	return out;
}
/** The provider DSH gives a child whose call names none: the default child
*  route of the Host settings, else the parent's current route. */
function inheritedChildProvider(parent) {
	const settings = parent.ctx.get("subagentModelSelection");
	const { model } = parent;
	const current = model === void 0 ? parent.session.requestHeader()?.config ?? parent.options : model.current();
	return (settings?.defaultRoute?.() ?? current)?.provider;
}
/** The parameters Claude sees. The bundle patch allows the claude preset so
*  that {@link bridgedArguments} can choose it. It is not offered as a choice:
*  it has no DSH file tools, so a child on another model could not work in it. */
function bridgedParameters(name, parameters) {
	const schema = parameters;
	const preset = schema?.properties?.agent_preset;
	if (name !== "subagent" || !Array.isArray(preset?.enum)) return parameters;
	return {
		...schema,
		properties: {
			...schema?.properties,
			agent_preset: {
				...preset,
				enum: preset.enum.filter((id) => id !== CLAUDE_CODE_PRESET_ID),
				description: `${preset.description ?? ""} Omit it for a child on provider \`${CLAUDE_CODE_PROVIDER}\` or \`${CLAUDE_CODE_PROVIDER_PREFIX}*\`, named or inherited: that child runs in the ${CLAUDE_CODE_PRESET_ID} preset.`.trimStart()
			}
		}
	};
}
/** The registry's model-facing content as MCP content: text stays text, an
*  image with base64 data stays an image, anything else is shown as JSON. */
function mcpContent(blocks) {
	const out = [];
	for (const block of blocks) {
		const value = block !== null && typeof block === "object" ? block : void 0;
		if (value?.type === "text" && typeof value.text === "string") {
			out.push({
				type: "text",
				text: value.text
			});
			continue;
		}
		const source = value?.source !== null && typeof value?.source === "object" ? value.source : void 0;
		if (value?.type === "image" && typeof source?.data === "string" && typeof source.media_type === "string") {
			out.push({
				type: "image",
				data: source.data,
				mimeType: source.media_type
			});
			continue;
		}
		out.push({
			type: "text",
			text: JSON.stringify(block)
		});
	}
	return out.length === 0 ? [{
		type: "text",
		text: "(no output)"
	}] : out;
}
/** A tool's JSON Schema parameters as the zod shape the SDK's `tool()` takes.
*  Undefined when the schema is not an object schema zod can read. */
function inputShape(parameters) {
	const schema = parameters ?? {
		type: "object",
		properties: {}
	};
	try {
		const parsed = fromJSONSchema(schema);
		return parsed instanceof ZodObject ? parsed.shape : void 0;
	} catch {
		return;
	}
}
/** The tools one session's agent can call, from whichever listing the Host has.
*
*  A Host without a selected root throws `ToolRegistryUnavailableError`, and a
*  name with several definitions throws `ToolCompositionError`. Both leave the
*  bridge with nothing to offer right now, so it reports the reason and serves
*  no tools: a missing list must not fail the Claude session that asked for it. */
function listedSchemas(registry, scope, warn) {
	try {
		if (typeof registry.getAll === "function") return registry.getAll(scope);
		if (typeof registry.schemas === "function") return registry.schemas(scope);
		warn("dsh-claude: the Host tool registry offers neither getAll() nor schemas(), so no DSH tool is bridged");
	} catch (error) {
		warn(`dsh-claude: the Host tool registry cannot list this session's tools: ${error instanceof Error ? error.message : String(error)}`);
	}
	return [];
}
/**
* An in-process MCP server that hands one Claude session the named DSH tools.
*
* The tools are listed as the session's agent sees them when the process
* starts. Each call resolves the session's agent again, then runs through the
* Host registry's own pipeline (its policy, guards and approvals), so a call
* from Claude is the same call a DSH model would make in that session.
*
* Undefined when the registry is missing or offers none of the named tools.
*/
function createDshToolBridge(registry, agent, names = DEFAULT_BRIDGED_DSH_TOOLS, warn = () => {}) {
	const tools = bridgedDshTools(registry, agent, names, warn);
	if (tools.length === 0) return void 0;
	return createSdkMcpServer({
		name: "dsh",
		version: "1.0.0",
		tools
	});
}
/** The tool definitions {@link createDshToolBridge} serves; empty when there are none. */
function bridgedDshTools(registry, agent, names = DEFAULT_BRIDGED_DSH_TOOLS, warn = () => {}) {
	const current = agent();
	if (registry === void 0 || current === void 0 || names.length === 0) return [];
	const wanted = new Set(names);
	const listed = listedSchemas(registry, current, warn);
	const matched = listed.filter((schema) => wanted.has(schema.name));
	if (matched.length === 0 && listed.length > 0) warn(`dsh-claude: none of the requested DSH tools (${names.join(", ")}) are callable in this session; it offers: ${listed.map((schema) => schema.name).join(", ")}`);
	return matched.flatMap((schema) => {
		const shape = inputShape(bridgedParameters(schema.name, schema.parameters));
		if (shape === void 0) return [];
		return [tool(schema.name, schema.description ?? schema.name, shape, async (args, extra) => {
			const owner = agent();
			if (owner === void 0) return {
				isError: true,
				content: [{
					type: "text",
					text: "The DSH session behind this Claude session is not available."
				}]
			};
			const signal = extra?.signal ?? new AbortController().signal;
			const id = randomUUID();
			const result = (await registry.execute({
				calls: [{
					type: "tool-call",
					id,
					name: schema.name,
					arguments: JSON.stringify(bridgedArguments(schema.name, args, () => inheritedChildProvider(owner)))
				}],
				signal,
				agent: owner
			})).results.find((item) => item.callId === id)?.result;
			if (result === void 0) return {
				isError: true,
				content: [{
					type: "text",
					text: `DSH returned no result for ${schema.name}.`
				}]
			};
			return {
				...result.isError ? { isError: true } : {},
				content: mcpContent(result.content)
			};
		})];
	});
}
/** Run one DSH tool for the session's agent outside Claude's turn (the
*  Timeline tree sync), through the same registry pipeline as a bridged call.
*  Undefined when the registry or the agent is missing. */
function dshToolCaller(registry, agent) {
	if (registry === void 0) return void 0;
	return async (name, args) => {
		const owner = agent();
		if (owner === void 0) return {
			isError: true,
			text: "The DSH session behind this Claude session is not available."
		};
		const id = randomUUID();
		const result = (await registry.execute({
			calls: [{
				type: "tool-call",
				id,
				name,
				arguments: JSON.stringify(args)
			}],
			signal: AbortSignal.timeout(3e4),
			agent: owner
		})).results.find((item) => item.callId === id)?.result;
		if (result === void 0) return {
			isError: true,
			text: `DSH returned no result for ${name}.`
		};
		const text = mcpContent(result.content).map((block) => block.type === "text" ? block.text : "").join("\n");
		return {
			isError: result.isError === true,
			text
		};
	};
}
//#endregion
//#region src/plugin-config.ts
/**
* The plugin's profile entry (`llm-claude`) as the Host's Settings page edits
* it. The Host settings service exposes only volatile fields, so every field
* here is volatile: DSH's schemastery wraps each one in a live reference, and
* an edit commits into that reference and emits `loader/volatile-update`
* instead of remounting the plugin.
*/
/** `.volatile()` returns a marked copy. A schemastery build without it (the
*  public package the tests load) keeps the field plain, which the Host's
*  settings service then does not offer; the plugin reads it the same way. */
function live(field) {
	const marked = field;
	return typeof marked.volatile === "function" ? marked.volatile() : field;
}
const Config = z.object({
	executablePath: live(z.string().default("")),
	model: live(z.string().default("default")),
	foregroundBashBackgroundMs: live(z.number().min(0).max(2147483647).default(3e5)),
	dshTools: live(z.array(z.string()).default([...DEFAULT_BRIDGED_DSH_TOOLS])),
	gatewayUrl: live(z.string().default("")),
	gatewayKeyFile: live(z.string().default("")),
	keeper: live(z.boolean().default(true))
});
/** The current value of a config field, whether the Host wrapped it in a
*  volatile reference or passed it plain (tests, an older Host). */
function configValue(config, key) {
	const value = config[key];
	if (typeof value === "object" && value !== null && !Array.isArray(value) && typeof value.get === "function") return value.get();
	return value;
}
/** Whether a volatile update touched a field that is read only at start. */
function needsRestart(paths) {
	return paths.some((path) => path[0] !== void 0 && RESTART_FIELDS.has(path[0]));
}
//#endregion
//#region src/magpie.ts
/**
* Claude Code next to magpie (github.com/yetone/magpie), a local model gateway.
*
* Claude Code keeps its own claude.ai sign-in and runs the Claude models
* directly. magpie serves the other upstreams (OpenCode Go, ChatGPT, DeepSeek,
* routing groups): a session whose model is `<upstream>/<model>` gets the
* gateway as its `ANTHROPIC_BASE_URL`, and no other session does. Pointing every
* Claude Code process at the gateway, as magpie's own setup does, puts the
* Claude models behind a second `claude` process that magpie runs, and leaves
* Claude Code with no sign-in of its own.
*
* The gateway is named in this plugin's config, never read from Claude Code's
* settings: its key stays in a file and reaches only the processes that use it.
*/
const QUOTA_PATH = "/v1/magpie/quotas";
const MODELS_PATH = "/v1/models";
const QUOTA_TIMEOUT_MS = 8e3;
const LOOPBACK = /* @__PURE__ */ new Set([
	"127.0.0.1",
	"localhost",
	"[::1]"
]);
/** The upstream key magpie gives the Claude subscription. Its models run on
*  Claude Code's own sign-in, so the gateway's copies of them are not listed. */
const SUBSCRIPTION_UPSTREAM = "claude";
const ONE_MILLION = 1e6;
function record$21(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
/** The configured gateway, when its address is a local one. A remote address is
*  refused: the key would leave the machine. */
function claudeGateway(url, keyFile) {
	if (url === void 0 || url.length === 0 || keyFile === void 0 || keyFile.length === 0) return void 0;
	try {
		const parsed = new URL(url);
		return LOOPBACK.has(parsed.hostname) ? {
			url: parsed.origin,
			keyFile
		} : void 0;
	} catch {
		return;
	}
}
/** magpie's routing groups (`auto/<model>`). A group of Claude models sends
*  them to the same subscription, by way of a second `claude` process magpie
*  runs, with other upstreams as fallbacks. */
const GROUP_UPSTREAM = "auto";
/** The part after the upstream when the id is the Claude subscription's own
*  model, spelled through the gateway: `claude/<model>`, or a routing group of
*  a Claude model (`auto/claude-opus-5-5`). */
function subscriptionModel(value) {
	const slash = value.indexOf("/");
	if (slash <= 0) return void 0;
	const upstream = value.slice(0, slash);
	const model = value.slice(slash + 1);
	if (upstream === SUBSCRIPTION_UPSTREAM) return model;
	if (upstream === GROUP_UPSTREAM && model.startsWith("claude-")) return model;
}
/** Whether a CLI model id names a gateway upstream: `<upstream>/<model>`, the
*  subscription's own models excepted (see {@link subscriptionModel}). */
function isGatewayModel(value) {
	return value.indexOf("/") > 0 && subscriptionModel(value) === void 0;
}
/** A gateway id for the Claude subscription (`claude/claude-opus-5-5[1m]`,
*  `auto/claude-opus-5-5`), as the model id Claude Code runs on its own
*  sign-in. Other ids unchanged. */
function directClaudeModel(value) {
	return subscriptionModel(value) ?? value;
}
/**
* The gateway's `GET /v1/models` answer as lineup rows. The id gets `[1m]` for
* a 1M-token context, the spelling magpie used in Claude Code's model picker,
* so a selection saved from that picker still names its row.
*/
function normalizeGatewayModels(value) {
	const list = record$21(value)?.data;
	if (!Array.isArray(list)) return [];
	const models = [];
	for (const item of list) {
		const row = record$21(item);
		const id = typeof row?.id === "string" ? row.id : void 0;
		if (row === void 0 || id === void 0 || !isGatewayModel(id)) continue;
		const context = typeof row.context_window === "number" ? row.context_window : void 0;
		const label = typeof row.magpie_label === "string" ? row.magpie_label : typeof row.display_name === "string" ? row.display_name : id;
		const levels = Array.isArray(row.reasoning_levels) ? row.reasoning_levels.filter((level) => typeof level === "string") : [];
		models.push({
			info: {
				value: context !== void 0 && context >= ONE_MILLION ? `${id}[1m]` : id,
				displayName: label,
				description: "via magpie"
			},
			levels
		});
	}
	return models;
}
/** The key in the configured file. A missing or empty file is an error that
*  names the config field, not a bare `ENOENT` in a failed turn. */
async function readGatewayKey(gateway) {
	let key;
	try {
		key = (await readFile(gateway.keyFile, "utf8")).trim();
	} catch (error) {
		throw new Error(`dsh-claude: the gateway key file ${gateway.keyFile} (config gatewayKeyFile) cannot be read: ${error.code ?? String(error)}`);
	}
	if (key.length === 0) throw new Error(`dsh-claude: the gateway key file ${gateway.keyFile} (config gatewayKeyFile) is empty`);
	return key;
}
/** Read the gateway's models with this plugin's key, so the models the key
*  may use are the ones listed (`magpie gateway-key models` narrows both).
*  Undefined when the gateway does not answer or the key cannot be read. */
async function readGatewayModels(gateway, fetcher = fetch) {
	try {
		const key = await readGatewayKey(gateway);
		const response = await fetcher(`${gateway.url}${MODELS_PATH}`, {
			headers: { authorization: `Bearer ${key}` },
			signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS)
		});
		if (!response.ok) return void 0;
		return normalizeGatewayModels(await response.json());
	} catch {
		return;
	}
}
/**
* The environment of a Claude Code process that runs a gateway model. Claude
* Code knows the effort levels of its own models only, so the gateway's levels
* for this model are passed in `CLAUDE_CODE_MODEL_CAPABILITIES`.
* @param levels - the reasoning levels the gateway lists for the model.
*/
async function gatewayProcessEnv(gateway, model, levels) {
	const key = await readGatewayKey(gateway);
	const capabilities = [
		...levels.length > 0 ? ["effort"] : [],
		...levels.includes("xhigh") ? ["xhigh_effort"] : [],
		...levels.includes("max") ? ["max_effort"] : []
	];
	return {
		ANTHROPIC_BASE_URL: gateway.url,
		ANTHROPIC_AUTH_TOKEN: key,
		ANTHROPIC_SMALL_FAST_MODEL: model,
		ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
		ANTHROPIC_DEFAULT_SONNET_MODEL: model,
		ANTHROPIC_DEFAULT_OPUS_MODEL: model,
		ANTHROPIC_DEFAULT_FABLE_MODEL: model,
		...capabilities.length === 0 ? {} : { CLAUDE_CODE_MODEL_CAPABILITIES: `${model.replace(/\[1[mM]\]$/u, "")}=${capabilities.join(",")}` }
	};
}
const FIXED_WINDOW_IDS = {
	"5 hours": "five_hour",
	"7 days": "seven_day"
};
function isoTime(value) {
	if (typeof value !== "string") return void 0;
	const time = Date.parse(value);
	return Number.isFinite(time) ? new Date(time).toISOString() : void 0;
}
/** magpie's quota list as the report the settings card draws. The Claude
*  subscription's windows keep the ids the card translates; every other
*  provider's windows carry the provider's name. */
function normalizeMagpieQuotas(value, fetchedAt) {
	const list = record$21(value)?.data;
	if (!Array.isArray(list)) return void 0;
	const windows = [];
	let subscription;
	for (const item of list) {
		const quota = record$21(item);
		if (quota === void 0 || !Array.isArray(quota.windows)) continue;
		const claude = quota.provider === "claude";
		const provider = typeof quota.name === "string" ? quota.name : String(quota.provider ?? "");
		if (claude && typeof quota.plan === "string") subscription = quota.plan;
		for (const entry of quota.windows) {
			const window = record$21(entry);
			const name = typeof window?.name === "string" ? window.name : void 0;
			if (window === void 0 || name === void 0) continue;
			const used = typeof window.used === "number" && Number.isFinite(window.used) ? Math.min(100, Math.max(0, window.used)) : void 0;
			const resetsAt = isoTime(window.resetsAt);
			if (used === void 0 && resetsAt === void 0) continue;
			const fixed = claude ? FIXED_WINDOW_IDS[name] : void 0;
			const label = claude ? name.replace(/^7 days · /u, "") : `${provider} · ${name}`;
			windows.push({
				id: fixed ?? `magpie:${String(quota.provider)}:${name}`,
				...fixed === void 0 ? { label } : {},
				...used === void 0 ? {} : { utilization: used },
				...resetsAt === void 0 ? {} : { resetsAt }
			});
		}
	}
	return {
		available: windows.length > 0,
		subscription: subscription === void 0 ? "magpie" : `${subscription} · magpie`,
		windows,
		fetchedAt
	};
}
/** Read the quota windows from a local gateway. Undefined when the address
*  is not a magpie gateway (no such route, or another answer shape). */
async function readMagpieQuotas(gatewayUrl, fetchedAt, fetcher = fetch) {
	try {
		const response = await fetcher(`${gatewayUrl}${QUOTA_PATH}`, { signal: AbortSignal.timeout(QUOTA_TIMEOUT_MS) });
		if (!response.ok) return void 0;
		return normalizeMagpieQuotas(await response.json(), fetchedAt);
	} catch {
		return;
	}
}
/** When the Claude subscription's exhausted window starts again (epoch ms):
*  the latest reset among its windows that are fully used. */
function claudeLimitResetAt(report, now) {
	const resets = (report?.windows ?? []).filter((window) => !window.id.startsWith("magpie:") && (window.utilization ?? 0) >= 100 && window.resetsAt !== void 0).map((window) => Date.parse(window.resetsAt)).filter((time) => Number.isFinite(time) && time > now);
	return resets.length === 0 ? void 0 : Math.max(...resets);
}
//#endregion
//#region src/model-catalog.ts
/** The Claude Code model lineup, read from the running CLI instead of pinned
*  here.
*
*  Anthropic ships models between releases of this plugin -- Fable arrived in a
*  CLI update, not in one of ours -- so a table maintained here is stale the day
*  it is written, and a model the user can already pick in `/model` is missing
*  from the DSH selector until someone edits an array. The CLI answers the same
*  question itself: every session's initialize response carries the lineup it
*  would show in `/model`, already narrowed to the logged-in account's plan and
*  to any `availableModels` restriction the settings cascade imposes.
*
*  What DSH persists on a session, though, must NOT be a CLI model id. DSH
*  stores the selector row's id verbatim and matches it back by string
*  equality, so a concrete id (`claude-fable-5-1[1m]`) turns into a dangling
*  reference the moment Anthropic bumps the version -- the session keeps
*  pointing at a row nothing advertises any more, and the composer falls back
*  to printing the raw id. The selector therefore advertises an alias this
*  plugin owns (`fable[1m]`), derived from the row rather than tabulated, and
*  the CLI id it stands for is kept beside it and used only at dispatch.
*/
/** A gateway label ends in its upstream's name: `Step 5 · OpenCode Go`. */
const LABEL_SEPARATOR = " · ";
/** What a gateway may put before the `/` of a model id for it to name a route. */
const UPSTREAM_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;
/**
* The upstream of one CLI row, derived and never tabulated.
*
* A gateway in front of Claude Code spells a model `<upstream>/<model>` and
* labels it `<model> · <upstream name>`. The part before the `/` becomes the
* provider route, the label's last segment its heading. A row without a `/`
* is Claude Code's own. So is a row whose label names Claude Code itself: its
* heading would repeat the provider's.
* @param value - the CLI's own id for the row.
* @param displayName - the CLI's label for the row.
* @returns the upstream, or undefined for a row that stays under `claude`.
*/
function claudeModelUpstream(value, displayName) {
	const slash = value.indexOf("/");
	const key = slash < 0 ? "" : value.slice(0, slash);
	if (!UPSTREAM_KEY.test(key) || key === "claude") return void 0;
	const cut = displayName.lastIndexOf(LABEL_SEPARATOR);
	const suffix = cut < 0 ? "" : displayName.slice(cut + 3).trim();
	if (suffix === "Claude Code") return void 0;
	return {
		provider: `${CLAUDE_CODE_PROVIDER_PREFIX}${key}`,
		name: suffix.length === 0 ? key : suffix
	};
}
/** A 1M-context route spells it in the id (`opus[1m]`, `claude-fable-5-1[1m]`, `claude-3-7-sonnet[1M]`). */
const WIDE_ROUTE = /\[1[mM]\]$/u;
/** What the selector shows before the lineup is known -- the probe below failed
*  or has not answered yet. `default` is the only id that is valid on every
*  release and plan; the rest are the stable `/model` spellings Claude Code has
*  kept across releases, and every one of them is a spelling the CLI accepts,
*  so a session that persists one still dispatches. */
const SEED = [
	{
		id: "default",
		value: "default",
		name: "Default (recommended)",
		description: ""
	},
	{
		id: "opus[1m]",
		value: "opus[1m]",
		name: "Opus (1M context)",
		description: "",
		contextWindow: 1e6
	},
	{
		id: "opus",
		value: "opus",
		name: "Opus",
		description: ""
	},
	{
		id: "fable",
		value: "fable",
		name: "Fable",
		description: ""
	},
	{
		id: "sonnet",
		value: "sonnet",
		name: "Sonnet",
		description: ""
	},
	{
		id: "haiku",
		value: "haiku",
		name: "Haiku",
		description: ""
	}
];
/** A 1M-context route spells it in the id, so this needs no capacity table
*  either. It is only a floor: the supervisor overrides it with the window the
*  CLI reports once a turn has run. */
function declaredContextWindow(row) {
	return WIDE_ROUTE.test(row.resolvedModel ?? row.value) ? 1e6 : void 0;
}
/**
* The selector id for one CLI row: the model's family, plus the `[1m]` marker
* when the route carries one.
*
* Derived, never tabulated -- a family this plugin has never heard of gets its
* id the same way, so a model Anthropic ships tomorrow lands in the selector
* without an edit here, and a version bump (`claude-fable-5-1` ->
* `claude-fable-5-2`) leaves an already-persisted selection pointing at the
* same row. The family is the first non-numeric segment, which covers both
* spellings Anthropic has used (`claude-fable-5-1`, `claude-3-5-sonnet-…`).
*
* Read off `value` alone, never the id it resolves to: `default` names a route
* whose resolution moves with the account and the release, so folding the
* resolved `[1m]` in would flip an already-persisted `default` to `default[1m]`
* the day Anthropic repoints it.
* @param value - the CLI's own id for the row.
* @returns the alias to advertise.
*/
function claudeModelAlias(value) {
	const wide = WIDE_ROUTE.test(value);
	const bare = value.replace(WIDE_ROUTE, "");
	if (!bare.startsWith("claude-")) return wide ? `${bare}[1m]` : bare;
	const stripped = bare.replace(/^claude-/u, "");
	const family = stripped.split("-").find((segment) => !/^\d+$/u.test(segment)) ?? stripped;
	return wide ? `${family}[1m]` : family;
}
function projectModel(row, id) {
	const contextWindow = declaredContextWindow(row);
	const upstream = claudeModelUpstream(row.value, row.displayName);
	return {
		id,
		value: row.value,
		name: row.displayName,
		description: row.description,
		...contextWindow === void 0 ? {} : { contextWindow },
		...row.supportsAutoMode === void 0 ? {} : { supportsAutoMode: row.supportsAutoMode },
		...upstream === void 0 ? {} : { upstream }
	};
}
let latest$1;
/** The CLI's own rows and the gateway's, kept apart so either can be learned
*  again without the other. The lineup is rebuilt from both. */
let cliModels;
let gatewayModels = [];
let inflight;
/** The provider routes the Host holds for this package. A row is listed under
*  its upstream's route only while that route is registered, so a Host that
*  cannot add routes keeps every row under `claude`. */
let routes = [CLAUDE_CODE_PROVIDER];
const lineupListeners = /* @__PURE__ */ new Set();
/**
* Learn the lineup from one session's initialize response.
* @param models - the CLI's own `/model` rows; an empty list is ignored so a
*   CLI that answers without a catalog cannot blank the selector.
*/
/**
* The stable aliases, kept in the selector whatever this CLI release lists.
*
* The `/model` lineup is not stable across releases: 2.1.280 named Opus only
* as `opus[1m]`, 2.1.283 only as `opus`. DSH persists a selection as a row id
* and prints the raw `claude/<id>` for one no row carries, so a lineup that
* drops an alias strands every session and profile default that picked it.
* The seed aliases are spellings every release accepts, so they stay
* selectable -- after the lineup's own rows, under the seed's names.
* ponytail: the seed is the whole memory; an alias a future release adds and
* a later one drops would need remembered history.
*/
function withStableAliases(rows) {
	const listed = new Set(rows.map((row) => row.id));
	return [...rows, ...SEED.filter((row) => !listed.has(row.id))];
}
/** Ids a concrete CLI id must not claim: the lineup's own alias rows and the
*  stable aliases, whose meaning a persisted selection depends on. */
function reservedAliases(models) {
	const reserved = new Set(SEED.map((row) => row.id));
	for (const row of models) if (claudeModelAlias(row.value) === row.value) reserved.add(row.value);
	return reserved;
}
function recordClaudeModels(models) {
	if (models.length === 0) return;
	cliModels = models;
	rebuildLineup();
}
/**
* Learn the models a local gateway serves for other upstreams. They join the
* lineup after the CLI's own rows once the CLI has reported those.
* @param models - the gateway's rows; an empty list removes them.
*/
function recordGatewayModels(models) {
	gatewayModels = models;
	rebuildLineup();
}
function rebuildLineup() {
	if (cliModels === void 0) return;
	const own = new Set(cliModels.map((row) => row.value));
	const models = [...cliModels, ...gatewayModels.filter((row) => !own.has(row.value))];
	const taken = /* @__PURE__ */ new Set();
	const reserved = reservedAliases(models);
	latest$1 = withStableAliases(models.map((row) => {
		const alias = claudeModelAlias(row.value);
		const concrete = alias !== row.value;
		const id = taken.has(alias) || concrete && reserved.has(alias) ? row.value : alias;
		taken.add(id);
		return projectModel(row, id);
	}));
	for (const listener of [...lineupListeners]) listener();
}
/**
* Run `listener` each time a lineup is recorded.
* @returns the disposer.
*/
function onClaudeLineup(listener) {
	lineupListeners.add(listener);
	return () => {
		lineupListeners.delete(listener);
	};
}
/** The routes the current lineup asks for: `claude`, then one per upstream in lineup order. */
function claudeLineupProviders() {
	const providers = /* @__PURE__ */ new Set([CLAUDE_CODE_PROVIDER]);
	for (const row of latestClaudeModels()) if (row.upstream !== void 0) providers.add(row.upstream.provider);
	return [...providers];
}
/** The routes the Host holds for this package. */
function claudeProviderRoutes() {
	return routes;
}
/**
* Record the routes the Host holds. The caller registers them; this module
* only lists each row under the route that owns it.
* @param next - every registered route of this package, `claude` included.
*/
function setClaudeProviderRoutes(next) {
	routes = [.../* @__PURE__ */ new Set([CLAUDE_CODE_PROVIDER, ...next.filter(isClaudeProvider)])];
}
/** The registered route that lists a row. */
function providerOfRow(row) {
	return row.upstream !== void 0 && routes.includes(row.upstream.provider) ? row.upstream.provider : CLAUDE_CODE_PROVIDER;
}
/**
* The heading of one route.
* @param provider - a route of this package.
* @returns `Claude Code`, or `Claude Code · <upstream name>`. A route the
*   lineup no longer covers is named by its id's own key.
*/
function claudeProviderName(provider) {
	if (provider === "claude" || !isClaudeProvider(provider)) return CLAUDE_CODE_PROVIDER_NAME;
	const upstream = latestClaudeModels().find((row) => row.upstream?.provider === provider)?.upstream;
	return `${CLAUDE_CODE_PROVIDER_NAME}${LABEL_SEPARATOR}${upstream?.name ?? provider.slice(CLAUDE_CODE_PROVIDER_PREFIX.length)}`;
}
/**
* The rows one route lists. A row drops the heading its label repeats
* (`Step 5 · OpenCode Go` under that upstream, `Claude Opus 5.5 · Claude Code`
* under `claude`). Rows that then share a name get their id appended: a
* gateway can point the `fable` and `sonnet` aliases at one model, and the CLI
* labels both with that model's name.
* @param provider - a route of this package.
*/
function claudeModelsOf(provider) {
	const rows = latestClaudeModels().filter((row) => providerOfRow(row) === provider).map((row) => {
		const suffix = `${LABEL_SEPARATOR}${provider === "claude" ? CLAUDE_CODE_PROVIDER_NAME : row.upstream?.name ?? ""}`;
		return row.name.endsWith(suffix) && row.name.length > suffix.length ? {
			...row,
			name: row.name.slice(0, -suffix.length)
		} : row;
	});
	const count = (list) => {
		const uses = /* @__PURE__ */ new Map();
		for (const row of list) uses.set(row.name, (uses.get(row.name) ?? 0) + 1);
		return uses;
	};
	const first = count(rows);
	const widened = familyOrder(rows).map((row) => (first.get(row.name) ?? 0) > 1 && WIDE_ROUTE.test(row.id) ? {
		...row,
		name: `${row.name} (1M context)`
	} : row);
	const second = count(widened);
	return widened.map((row) => (second.get(row.name) ?? 0) > 1 ? {
		...row,
		name: `${row.name} (${row.id})`
	} : row);
}
/** Rows of one model family next to each other, in the order they came,
*  families in the order they first appear. The CLI lists
*  its own picker rows and the seed adds the aliases it left out at the end,
*  so `Opus (1M context)` stood apart from `Opus` (2026-12-07). Gateway rows
*  are families of their own and keep their place. */
function familyOrder(rows) {
	const family = (row) => row.upstream !== void 0 ? `gateway:${row.value}` : claudeModelAlias(row.value).replace(WIDE_ROUTE, "");
	const firstSeen = /* @__PURE__ */ new Map();
	rows.forEach((row, index) => {
		if (!firstSeen.has(family(row))) firstSeen.set(family(row), index);
	});
	return rows.map((row, index) => ({
		row,
		index
	})).sort((left, right) => firstSeen.get(family(left.row)) - firstSeen.get(family(right.row)) || left.index - right.index).map((item) => item.row);
}
/** The name a row of Claude Code's own route shows in the model picker:
*  `Claude Opus (1M context)`, not `Opus (1M context)`. dsh-claude-style
*  draws the vendor mark and the family line for names or ids that say
*  "claude"; the CLI's aliases (opus, sonnet, default) say neither. */
function claudeBrandedName(name) {
	return /claude/iu.test(name) ? name : `Claude ${name}`;
}
/** The lineup to advertise: whatever the CLI last reported, else the seed. */
/** Whether the catalog is the CLI's reported lineup rather than the seed. */
function claudeLineupKnown() {
	return latest$1 !== void 0;
}
function latestClaudeModels() {
	return latest$1 ?? SEED;
}
/** A throwaway probe should not outlive a wedged CLI. */
const CLAUDE_MODEL_PROBE_TIMEOUT_MS = 2e4;
/**
* Read the lineup from a throwaway CLI process.
*
* Waiting for a session to start is too late: DSH loads the model catalog once
* per Host generation, at connect, and does not reload it when this plugin
* later learns the real lineup. A selector left on the seed until then hands
* out seed ids, which is exactly how a session ends up persisting an id the
* next launch cannot resolve. This query carries no tools, no permission
* bridge and no session binding: it starts, reports what `/model` would show,
* and is killed -- no prompt is ever sent, so it costs no tokens.
* @param executablePath - the resolved CLI, or '' to let the SDK find it.
* @param factory - test seam for the SDK query.
* @returns the CLI's own `/model` rows.
*/
async function probeClaudeModels(executablePath, factory = query) {
	const lifetime = new AbortController();
	const timer = setTimeout(() => lifetime.abort(), CLAUDE_MODEL_PROBE_TIMEOUT_MS);
	timer.unref?.();
	const query$2 = factory({
		prompt: (async function* () {
			await new Promise(() => {});
		})(),
		options: {
			cwd: process.cwd(),
			abortController: lifetime,
			...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
		}
	});
	try {
		(async () => {
			for await (const _ of query$2);
		})().catch(() => void 0);
		return (await Promise.race([query$2.initializationResult(), new Promise((_resolve, reject) => {
			setTimeout(() => reject(/* @__PURE__ */ new Error("dsh-claude: the model lineup probe did not answer in time")), CLAUDE_MODEL_PROBE_TIMEOUT_MS).unref?.();
		})])).models;
	} finally {
		clearTimeout(timer);
		lifetime.abort();
	}
}
/**
* The lineup, learning it from the CLI the first time DSH asks for the catalog.
* @param probe - reads the CLI's rows; a failure leaves the seed in place and
*   is retried on the next catalog load.
* @returns the rows to advertise, never rejecting.
*/
function ensureClaudeModels(probe) {
	if (latest$1 !== void 0) return Promise.resolve(latest$1);
	inflight ??= probe().then((models) => {
		recordClaudeModels(models);
	}).catch(() => void 0).then(() => {
		inflight = void 0;
		return latestClaudeModels();
	});
	return inflight;
}
/**
* Look one id up in the current lineup.
* @param id - the id DSH persisted on the session, which may be an alias, a
*   concrete CLI id persisted before this plugin aliased anything, or a row the
*   running CLI no longer lists.
* @returns the row, or undefined when the lineup does not cover the id.
*/
function claudeModelRow(id) {
	const rows = latestClaudeModels();
	return rows.find((row) => row.id === id) ?? rows.find((row) => row.value === id) ?? rows.find((row) => row.id === claudeModelAlias(id));
}
/**
* The selection the selector can show for a selection on one of this
* package's routes: the row's id, under the route that lists the row.
*
* A selection saved as `claude` + a gateway model before the routes were
* split still dispatches, because every route of this package resolves every
* row. It names no selector row any more, so a writer that may change a
* selection moves it here. A model the lineup does not cover keeps its route.
*/
function canonicalClaudeSelection(selection) {
	const row = claudeModelRow(selection.model) ?? claudeModelRow(directClaudeModel(selection.model));
	return row === void 0 ? selection : {
		...selection,
		provider: providerOfRow(row),
		model: row.id
	};
}
/**
* The spelling to hand the CLI for one selector id.
* @param id - the id DSH persisted on the session.
* @returns the CLI's own id, or the selector id itself when the lineup does not
*   cover it -- the seed vocabulary is made of spellings the CLI accepts, and a
*   session persisted before this plugin aliased anything already holds one.
*/
function claudeModelValue(id) {
	return directClaudeModel(claudeModelRow(id)?.value ?? id);
}
//#endregion
//#region src/provider-routes.ts
/** Keeps the Host's provider routes for this package in step with the lineup.
*
*  The DSH model selector has one grouping level, the provider. A gateway in
*  front of Claude Code lists models of several upstreams, and they are known
*  only after the CLI reported its lineup, so the routes are registered as
*  `claude` first and grown through the registration handle afterwards.
*
*  Routes are only ever added. A session or the profile default may hold a
*  route for as long as the Host runs, and a lineup that omits an upstream for
*  one probe must not leave that selection without an adapter.
*/
/** The name the Host was last given for each route. The Host stores a route's
*  name when it registers the route and reads it again only in `replace`. */
const announced = /* @__PURE__ */ new Map();
const announce = (routes) => {
	for (const route of routes) announced.set(route, claudeProviderName(route));
};
/**
* The routes to register before the lineup is known: `claude`, plus the
* upstream route the profile default already names, so a session opened on
* the default can send while the lineup probe is still running.
* @param defaultProvider - the profile default's provider, when the Host has one.
*/
function initialClaudeProviderRoutes(defaultProvider) {
	setClaudeProviderRoutes(isClaudeProvider(defaultProvider) && defaultProvider.length > CLAUDE_CODE_PROVIDER_PREFIX.length ? [CLAUDE_CODE_PROVIDER, defaultProvider] : [CLAUDE_CODE_PROVIDER]);
	announced.clear();
	announce(claudeProviderRoutes());
	return [...claudeProviderRoutes()];
}
/**
* Register a route for each upstream the lineup lists and the Host does not
* hold yet. Safe to run on every lineup: it does nothing when no route is missing
* and no route's name changed.
* @param registration - the handle `llm.registerAdapter` returned.
* @param warn - told when the Host refuses the routes; the rows then stay under `claude`.
*/
function syncClaudeProviderRoutes(registration, warn) {
	const held = claudeProviderRoutes();
	const wanted = [.../* @__PURE__ */ new Set([...held, ...claudeLineupProviders()])];
	if (typeof registration.replace !== "function") return;
	const listed = claudeLineupProviders();
	const renamed = held.some((route) => listed.includes(route) && announced.has(route) && announced.get(route) !== claudeProviderName(route));
	if (wanted.length === held.length && !renamed) return;
	setClaudeProviderRoutes(wanted);
	try {
		registration.replace(wanted);
		announce(wanted);
	} catch (error) {
		setClaudeProviderRoutes(held);
		warn(`dsh-claude: could not register the provider routes ${wanted.filter((route) => !held.includes(route)).join(", ")}: ${error instanceof Error ? error.message : String(error)}`);
	}
}
//#endregion
//#region src/permission-mode.ts
/** Every mode the selector offers, in the order it lists them: tightest
*  first. `auto` hands each ask to Claude Code's own classifier and is a
*  per-model capability, so the selector greys it out where the catalog says
*  the session's model lacks it. */
const CLAUDE_PERMISSION_MODES = [
	"plan",
	"default",
	"acceptEdits",
	"dontAsk",
	"auto",
	"bypassPermissions"
];
function isClaudePermissionMode(value) {
	return typeof value === "string" && CLAUDE_PERMISSION_MODES.includes(value);
}
/** The DSH sandbox mode a Claude mode is carried on. The Host's preset table
*  names its presets after these modes, so the same string selects the preset. */
const SANDBOX_BY_CLAUDE_MODE = {
	plan: "read-only",
	default: "workspace-write",
	acceptEdits: "workspace-write",
	dontAsk: "workspace-write",
	auto: "workspace-write",
	bypassPermissions: "danger-full-access"
};
/** The closest Claude mode for a sandbox mode chosen without this plugin's
*  selector: what the session runs under until the selector is used. */
const CLAUDE_MODE_BY_SANDBOX = {
	"read-only": "plan",
	"workspace-write": "acceptEdits",
	"danger-full-access": "bypassPermissions"
};
function isSandboxMode(value) {
	return value === "read-only" || value === "workspace-write" || value === "danger-full-access";
}
/** The session's effective sandbox mode: the newest `sandbox/mode` event,
*  undefined when there is none, and `null` for a newest event this plugin
*  cannot read (which fails safe rather than falling back to an older one). */
function sandboxModeOf(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type !== "sandbox/mode") continue;
		const mode = event.data.mode;
		return isSandboxMode(mode) ? mode : null;
	}
}
/** The Claude mode a session runs its next turn under.
*
*  `chosen` is what the plugin's selector recorded; it stands for as long as
*  the session's sandbox mode is the one it needs. A session that never chose
*  runs the sandbox's closest mode, and one with no sandbox at all, or an
*  unreadable one, runs `plan`: the mode that can do the least. */
function claudePermissionMode(events, chosen) {
	const sandbox = sandboxModeOf(events);
	if (chosen !== void 0 && (sandbox === void 0 || sandbox === SANDBOX_BY_CLAUDE_MODE[chosen])) return chosen;
	return sandbox === void 0 || sandbox === null ? "plan" : CLAUDE_MODE_BY_SANDBOX[sandbox];
}
/** Which access control a Claude session shows and obeys: the Host's own
*  three-preset selector with the sandbox mapping alone (`native`), or this
*  plugin's selector over Claude Code's modes with the default mode and the
*  creation-time alignment (`plugin`). */
const CLAUDE_PERMISSION_SELECTORS = ["plugin", "native"];
const DEFAULT_CLAUDE_PERMISSION_SELECTOR = "plugin";
function isClaudePermissionSelector(value) {
	return value === "plugin" || value === "native";
}
//#endregion
//#region src/rewind.ts
const EMPTY_REWIND_STATE = {
	ranges: [],
	anchors: [],
	snapshots: []
};
/** Absorb one span into an ascending, non-overlapping range list. Adjacent
*  spans merge so a rewind of a rewind reads as one hidden block. */
function mergeRewindRanges(ranges, addition) {
	const merged = [];
	let { start, end } = addition;
	for (const range of [...ranges].sort((left, right) => left.start - right.start)) if (range.end + 1 < start) merged.push(range);
	else if (range.start > end + 1) {
		merged.push({
			start,
			end
		});
		start = range.start;
		end = range.end;
	} else {
		start = Math.min(start, range.start);
		end = Math.max(end, range.end);
	}
	merged.push({
		start,
		end
	});
	return merged.slice(-200);
}
/** Record one completed turn's last chain entry, replacing a re-run turn. */
function recordRewindAnchor(state, anchor) {
	const anchors = [...state.anchors.filter((item) => item.turn !== anchor.turn), anchor].sort((left, right) => left.turn - right.turn).slice(-2e3);
	return {
		...state,
		anchors
	};
}
/** Record the working tree one turn was admitted against, replacing a re-run
*  turn's. */
function recordRewindSnapshot(state, snapshot) {
	const snapshots = [...state.snapshots.filter((item) => item.turn !== snapshot.turn), snapshot].sort((left, right) => left.turn - right.turn).slice(-100);
	return {
		...state,
		snapshots
	};
}
/** The turn a surface seq belongs to, and the seq its rows start at.
*
*  The Host opens a turn before it writes the message that drives it
*  (`turn/start`, `step/start`, then `user/message`), so a message normally
*  sits inside an already-open turn: that turn is the one it belongs to, and
*  its head rows must go with it. A message between turns belongs to the
*  first turn opened after it; one accepted but never run belongs to no
*  logged turn, so nothing Claude holds is discarded. */
function owningTurn(events, seq) {
	let open;
	for (const event of events) if (event.seq > seq) {
		if (open !== void 0) return open;
		if (event.type === "turn/start") return {
			turn: event.data.turn,
			start: event.seq
		};
	} else if (event.type === "turn/start") open = {
		turn: event.data.turn,
		start: event.seq
	};
	else if (event.type === "turn/end") open = void 0;
	return open;
}
function turnAtOrAfter(events, seq) {
	return owningTurn(events, seq)?.turn;
}
/** The working tree a rewind at `seq` restores: the snapshot of the first turn
*  it discards. Undefined when nothing is discarded, or when that turn ran
*  before this session captured trees. */
function rewindRestoreTree(state, events, seq) {
	const turn = turnAtOrAfter(events, seq);
	return turn === void 0 ? void 0 : state.snapshots.find((item) => item.turn === turn)?.tree;
}
/** Plan one rewind at `seq`, or undefined when the seq is not in the log.
*  Anchors and snapshots of the discarded turns go with them: after this
*  rewind Claude no longer holds those entries, so a later rewind must never
*  fork at one — nor restore a tree for a turn that no longer exists. */
function planRewind(state, events, seq) {
	const last = events.at(-1)?.seq;
	if (last === void 0 || seq > last) return void 0;
	const owner = owningTurn(events, seq);
	const turn = owner?.turn ?? Number.MAX_SAFE_INTEGER;
	const anchors = state.anchors.filter((anchor) => anchor.turn < turn);
	const kept = anchors.at(-1);
	return {
		ranges: mergeRewindRanges(state.ranges, {
			start: Math.min(seq, owner?.start ?? seq),
			end: last
		}),
		anchors,
		snapshots: state.snapshots.filter((item) => item.turn < turn),
		pending: kept === void 0 ? { fresh: true } : { resumeAt: kept.uuid }
	};
}
//#endregion
//#region src/sidecar.ts
const SIDECAR_SCHEMA_VERSION = 1;
const MAX_ACTIVITIES = 1e4;
/** A full window is cut down to this many rows at once, so the append hot
*  path does not rebuild the window on every row once the cap is reached. */
const TRIMMED_ACTIVITIES = 9e3;
/** Trailing window that coalesces per-token transcript persistence into one
*  atomic disk write; live subscribers are notified synchronously regardless. */
const TEXT_FLUSH_MS = 150;
/** A suggestion is one short prompt; anything longer is not worth ghosting. */
const MAX_PROMPT_SUGGESTION_CHARS = 1e3;
function emptyProjection() {
	return {
		schemaVersion: SIDECAR_SCHEMA_VERSION,
		revision: 0,
		activities: []
	};
}
function record$20(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function finiteInteger(value) {
	return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function string$4(value, max) {
	return typeof value === "string" && value.length > 0 && value.length <= max;
}
function binding(value) {
	const input = record$20(value);
	if (input === void 0 || !string$4(input.claudeSessionId, 512) || !string$4(input.sdkVersion, 128) || !string$4(input.cwd, 4096) || input.cliVersion !== void 0 && !string$4(input.cliVersion, 128)) return void 0;
	return {
		claudeSessionId: input.claudeSessionId,
		sdkVersion: input.sdkVersion,
		cwd: input.cwd,
		...input.cliVersion === void 0 ? {} : { cliVersion: input.cliVersion }
	};
}
const ACTIVITY_KINDS = new Set(Object.keys({
	"text": true,
	"steering": true,
	"status": true,
	"compaction": true,
	"thinking": true,
	"tool-call": true,
	"tool-result": true,
	"permission": true,
	"question": true,
	"subagent": true,
	"usage": true,
	"warning": true,
	"error": true
}));
const ACTIVITY_PHASES = /* @__PURE__ */ new Set([
	"started",
	"updated",
	"completed",
	"denied",
	"failed"
]);
function activity(value) {
	const input = record$20(value);
	if (input === void 0 || !finiteInteger(input.turn) || !finiteInteger(input.step) || !finiteInteger(input.ordinal) || typeof input.kind !== "string" || !ACTIVITY_KINDS.has(input.kind) || input.phase !== void 0 && (typeof input.phase !== "string" || !ACTIVITY_PHASES.has(input.phase))) return void 0;
	return normalizeActivity(input);
}
function rewind(value) {
	const input = record$20(value);
	if (input === void 0 || !Array.isArray(input.ranges) || input.ranges.length > 200 || !Array.isArray(input.anchors) || input.anchors.length > 2e3) return void 0;
	const ranges = [];
	for (const item of input.ranges) {
		const range = record$20(item);
		if (range === void 0 || !finiteInteger(range.start) || !finiteInteger(range.end) || range.end < range.start) return void 0;
		ranges.push({
			start: range.start,
			end: range.end
		});
	}
	const anchors = [];
	for (const item of input.anchors) {
		const anchor = record$20(item);
		if (anchor === void 0 || !finiteInteger(anchor.turn) || !string$4(anchor.uuid, 128)) return void 0;
		anchors.push({
			turn: anchor.turn,
			uuid: anchor.uuid
		});
	}
	const snapshots = [];
	if (input.snapshots !== void 0) {
		if (!Array.isArray(input.snapshots) || input.snapshots.length > 100) return void 0;
		for (const item of input.snapshots) {
			const snapshot = record$20(item);
			if (snapshot === void 0 || !finiteInteger(snapshot.turn) || !string$4(snapshot.tree, 64)) return void 0;
			snapshots.push({
				turn: snapshot.turn,
				tree: snapshot.tree
			});
		}
	}
	const pending = record$20(input.pending);
	if (input.pending !== void 0 && pending === void 0) return void 0;
	if (pending === void 0) return {
		ranges,
		anchors,
		snapshots
	};
	if (pending.fresh === true) return {
		ranges,
		anchors,
		snapshots,
		pending: { fresh: true }
	};
	if (!string$4(pending.resumeAt, 128)) return void 0;
	return {
		ranges,
		anchors,
		snapshots,
		pending: { resumeAt: pending.resumeAt }
	};
}
function tasks(value) {
	const input = record$20(value);
	if (input === void 0 || !Array.isArray(input.tasks)) return void 0;
	return normalizeTasksEvent(input.tasks);
}
function parseClaudeSidecar(value) {
	return parseProjection(value, false);
}
function parseProjection(value, split) {
	const input = record$20(value);
	if (input === void 0 || !split && ("history" in input || "slot" in input) || input.schemaVersion !== (split ? SPLIT_SCHEMA_VERSION : SIDECAR_SCHEMA_VERSION) || !finiteInteger(input.revision) || !Array.isArray(input.activities) || input.activities.length > MAX_ACTIVITIES) throw new Error("dsh-claude: invalid sidecar document");
	const activities = input.activities.map(activity);
	if (activities.some((item) => item === void 0)) throw new Error("dsh-claude: invalid sidecar activity");
	if (split) activities.sort(compareActivity);
	const retained = [];
	const reportedUnknownTitles = /* @__PURE__ */ new Set();
	for (const item of activities) {
		if (isProgressActivity(item)) continue;
		if (item.kind === "warning" && item.title?.startsWith("Unknown Claude SDK message: ") === true) {
			if (reportedUnknownTitles.has(item.title)) continue;
			reportedUnknownTitles.add(item.title);
		}
		retained.push(item);
	}
	if (!split) retained.sort(compareActivity);
	const parsedBinding = input.binding === void 0 ? void 0 : binding(input.binding);
	const parsedTasks = input.tasks === void 0 ? void 0 : tasks(input.tasks);
	const parsedRewind = input.rewind === void 0 ? void 0 : rewind(input.rewind);
	if (input.permissionMode !== void 0 && !isClaudePermissionMode(input.permissionMode)) throw new Error("dsh-claude: invalid sidecar permission mode");
	if (input.promptSuggestion !== void 0 && typeof input.promptSuggestion !== "string") throw new Error("dsh-claude: invalid sidecar prompt suggestion");
	if (input.binding !== void 0 && parsedBinding === void 0 || input.tasks !== void 0 && parsedTasks === void 0 || input.rewind !== void 0 && parsedRewind === void 0) throw new Error("dsh-claude: invalid sidecar projection");
	return {
		schemaVersion: SIDECAR_SCHEMA_VERSION,
		revision: input.revision,
		activities: retained,
		...parsedBinding === void 0 ? {} : { binding: parsedBinding },
		...parsedTasks === void 0 ? {} : { tasks: parsedTasks },
		...parsedRewind === void 0 ? {} : { rewind: parsedRewind },
		...input.permissionMode === void 0 ? {} : { permissionMode: input.permissionMode },
		...input.promptSuggestion === void 0 ? {} : { promptSuggestion: input.promptSuggestion }
	};
}
function compareActivity(left, right) {
	return left.turn - right.turn || left.step - right.step || left.ordinal - right.ordinal;
}
function activityKey(value) {
	return `${value.turn}:${value.step}:${value.ordinal}`;
}
/** Durable titles of the progress frames {@link CLAUDE_PROGRESS_SUBTYPES} names.
*
*  A projection written before the plugin stopped recording that telemetry still
*  carries up to a full window of those rows. Dropping them on the way in is what
*  makes them stop costing anything: every later write rebuilds only the real
*  activity, so the first write after the upgrade sheds the backlog instead of
*  rebuilding ten thousand rows forever. */
const PROGRESS_STATUS_TITLES = new Set([...CLAUDE_PROGRESS_SUBTYPES].map((subtype) => claudeStatusTitle(subtype)));
/** The same telemetry under the title it carried before it was classified as
*  progress: the unknown-type fallback named those rows after the message type
*  and filed them as warnings. */
const LEGACY_PROGRESS_TITLES = /* @__PURE__ */ new Set([`${CLAUDE_UNKNOWN_MESSAGE_PREFIX}tool_progress`]);
function isProgressActivity(activity) {
	if (activity.title === void 0) return false;
	if (LEGACY_PROGRESS_TITLES.has(activity.title)) return true;
	return activity.kind === "status" && PROGRESS_STATUS_TITLES.has(activity.title);
}
function mergeActivities(existing, additions) {
	const appended = additions.length === 1 ? additions[0] : void 0;
	if (appended !== void 0 && isProgressActivity(appended)) return existing;
	const last = existing[existing.length - 1];
	if (appended !== void 0 && (last === void 0 || compareActivity(last, appended) < 0)) return existing.length < MAX_ACTIVITIES ? [...existing, appended] : trimActivities([...existing, appended]);
	const merged = new Map(existing.map((item) => [activityKey(item), item]));
	for (const item of additions) if (!isProgressActivity(item)) merged.set(activityKey(item), item);
	const sorted = [...merged.values()].sort(compareActivity);
	return sorted.length <= MAX_ACTIVITIES ? sorted : trimActivities(sorted);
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
function trimActivities(sorted) {
	let excess = sorted.length - TRIMMED_ACTIVITIES;
	if (excess <= 0) return [...sorted];
	const currentTurn = sorted.reduce((turn, item) => Math.max(turn, item.turn), 0);
	const drop = /* @__PURE__ */ new Set();
	const tiers = [(item) => item.kind === "status", (item) => item.kind === "subagent" && item.parentToolUseId !== void 0 && !(isWorkflowAgentParent(item.parentToolUseId) && item.toolUseId === void 0)];
	for (const tier of tiers) for (const item of sorted) {
		if (excess === 0) break;
		if (item.turn < currentTurn && !drop.has(item) && tier(item)) {
			drop.add(item);
			excess -= 1;
		}
	}
	const kept = drop.size === 0 ? [...sorted] : sorted.filter((item) => !drop.has(item));
	if (excess <= 0) return kept;
	const start = kept.slice(0, excess).find((item) => item.turn === currentTurn && item.kind === "status" && item.phase === "started" && item.title === "Claude Code turn started");
	const rest = kept.slice(excess);
	return start === void 0 ? rest : [start, ...rest.slice(1)];
}
function normalizeBinding(input) {
	return {
		claudeSessionId: redactText(input.claudeSessionId, 512),
		sdkVersion: redactText(input.sdkVersion ?? "0.3.247", 128),
		cwd: redactText(input.cwd, 4096),
		...input.cliVersion === void 0 ? {} : { cliVersion: redactText(input.cliVersion, 128) }
	};
}
/** Only disk documents can be split. The repository always returns a full v1 projection. */
const SPLIT_SCHEMA_VERSION = 2;
const MAX_TAIL_ROWS = 256;
const MAX_TAIL_BYTES = 262144;
function digestOf(body) {
	return createHash("sha256").update(body).digest("hex");
}
function historyPath(target, slot) {
	return join(dirname(target), `${digestOf(basename(target))}.${slot}.history`);
}
function missing(error) {
	return error.code === "ENOENT";
}
function stampOf(info) {
	return `${info.dev}:${info.ino}:${info.size}:${info.mtimeNs}`;
}
const publishing = /* @__PURE__ */ new Set();
async function stamp(path) {
	try {
		return stampOf(await stat(path, { bigint: true }));
	} catch (error) {
		if (missing(error)) return void 0;
		throw error;
	}
}
/** Read the bytes and the stamp of one file, so a concurrent rename cannot pair new bytes with an old stamp. */
async function readStamped(path) {
	let handle;
	try {
		handle = await open(path, "r");
	} catch (error) {
		if (missing(error)) return void 0;
		throw error;
	}
	try {
		const info = await handle.stat({ bigint: true });
		return {
			data: await handle.readFile("utf8"),
			info
		};
	} finally {
		await handle.close();
	}
}
const LOCK_TIMEOUT_MS = 5e3;
const LOCK_STALE_MS = 6e5;
const UNWRITTEN_LOCK_STALE_MS = 1e4;
const BREAK_LOCK_STALE_MS = 3e4;
function processExists(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}
function staleLock(text, age, maxAge = LOCK_STALE_MS) {
	if (age > maxAge) return true;
	const [host, pid] = text.split("\n");
	const id = Number(pid);
	if (!host || !Number.isSafeInteger(id) || id <= 0) return age > UNWRITTEN_LOCK_STALE_MS;
	return host === hostname() && !processExists(id);
}
/** Returns true when the stale lock is gone. */
async function removeStaleLock(path) {
	const breaker = {
		path: `${path}.break`,
		owner: `${hostname()}\n${process.pid}\n${randomUUID()}\n`
	};
	try {
		await writeFile(breaker.path, breaker.owner, {
			mode: 384,
			flag: "wx"
		});
	} catch (error) {
		if (error.code !== "EEXIST") throw error;
		const holder = await readStamped(breaker.path);
		if (holder !== void 0 && staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs), BREAK_LOCK_STALE_MS)) await rm(breaker.path, { force: true });
		return false;
	}
	try {
		const holder = await readStamped(path);
		if (holder === void 0) return true;
		if (!staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs))) return false;
		await rm(path, { force: true });
		return true;
	} finally {
		await unlockSession(breaker);
	}
}
async function lockSession(target, timeoutMs, closing) {
	const path = `${target}.lock`;
	const owner = `${hostname()}\n${process.pid}\n${randomUUID()}\n`;
	const deadline = Date.now() + timeoutMs;
	for (let attempt = 0;; attempt++) {
		closing.throwIfAborted();
		try {
			await writeFile(path, owner, {
				mode: 384,
				flag: "wx"
			});
			return {
				path,
				owner
			};
		} catch (error) {
			if (error.code !== "EEXIST") throw error;
		}
		const holder = await readStamped(path);
		if (holder === void 0) continue;
		if (staleLock(holder.data, Date.now() - Number(holder.info.mtimeMs)) && await removeStaleLock(path)) continue;
		if (Date.now() >= deadline) {
			const [host, pid] = holder.data.split("\n");
			throw new Error(`dsh-claude: sidecar lock ${path} is held by process ${pid || "?"} on ${host || "?"}`);
		}
		await new Promise((resolve) => setTimeout(resolve, Math.min(5 * 2 ** attempt, 100)));
	}
}
async function assertLocked(lock) {
	if (await readFile(lock.path, "utf8").catch((error) => {
		if (missing(error)) return void 0;
		throw error;
	}) !== lock.owner) throw new Error("dsh-claude: another writer took the sidecar lock");
}
/** Runs after the write settled, so it never turns a committed write into a failure. */
async function unlockSession(lock) {
	try {
		if (await readFile(lock.path, "utf8") === lock.owner) await rm(lock.path, { force: true });
	} catch {}
}
/** Renaming the head is the commit point. Never report a failed write after that rename. */
async function publish(target, body) {
	const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, body, {
			mode: 384,
			flag: "wx"
		});
		await chmod(temporary, 384);
		const version = await stamp(temporary);
		if (!version) throw new Error("dsh-claude: missing temporary sidecar");
		await rename(temporary, target);
		return version;
	} finally {
		await rm(temporary, { force: true }).catch(() => void 0);
	}
}
var ClaudeSidecarRepository = class {
	root;
	legacyRoot;
	#pending = /* @__PURE__ */ new Map();
	#closing = new AbortController();
	/** Latest durable projection per session; disk is read once and written through. */
	#latest = /* @__PURE__ */ new Map();
	#history = /* @__PURE__ */ new Map();
	#generation = /* @__PURE__ */ new Map();
	#lockTimeoutMs;
	#listeners = /* @__PURE__ */ new Map();
	/** Notifications published per session, so a reader can spot a hole. */
	#seq = /* @__PURE__ */ new Map();
	/** Streaming transcript segments not yet persisted, keyed by activity key. */
	#live = /* @__PURE__ */ new Map();
	/** Monotonic revision boost so merged reads advance while text stays in memory. */
	#boost = /* @__PURE__ */ new Map();
	#flushTimers = /* @__PURE__ */ new Map();
	constructor(options = {}) {
		this.root = options.root ?? dshHomePath("plugins", "dsh-claude", "sessions");
		this.legacyRoot = options.legacyRoot ?? (options.root === void 0 ? dshHomePath("plugins", "dsh-claude-code", "sessions") : void 0);
		this.#lockTimeoutMs = options.lockTimeoutMs ?? LOCK_TIMEOUT_MS;
	}
	async read(sessionId) {
		await this.#pending.get(sessionId)?.catch(() => void 0);
		return this.#merged(sessionId, await this.#base(sessionId));
	}
	/** Observe accepted changes for one session; returns the unsubscriber. */
	subscribe(sessionId, listener) {
		let set = this.#listeners.get(sessionId);
		if (set === void 0) {
			set = /* @__PURE__ */ new Set();
			this.#listeners.set(sessionId, set);
		}
		set.add(listener);
		return () => {
			set.delete(listener);
			if (set.size === 0) this.#listeners.delete(sessionId);
		};
	}
	/** Record streaming assistant prose without touching the disk on the hot
	*  path: subscribers are notified synchronously (as an append when the
	*  redacted text grows in place) and persistence is coalesced. */
	appendTranscriptText(sessionId, value) {
		const normalized = normalizeActivity({
			kind: "text",
			phase: "updated",
			...value
		});
		const key = activityKey(normalized);
		let overlay = this.#live.get(sessionId);
		if (overlay === void 0) {
			overlay = /* @__PURE__ */ new Map();
			this.#live.set(sessionId, overlay);
		}
		const previous = overlay.get(key);
		overlay.set(key, normalized);
		this.#boost.set(sessionId, (this.#boost.get(sessionId) ?? 0) + 1);
		const text = normalized.text ?? "";
		const base = {
			turn: normalized.turn,
			step: normalized.step,
			ordinal: normalized.ordinal,
			...normalized.renderer === void 0 ? {} : { renderer: normalized.renderer },
			...normalized.answer === true ? { answer: true } : {}
		};
		this.#notify(sessionId, previous?.text !== void 0 && text.startsWith(previous.text) && normalized.answer === true === (previous.answer === true) ? {
			kind: "text",
			...base,
			append: text.slice(previous.text.length)
		} : {
			kind: "text",
			...base,
			text
		});
		this.#scheduleTextFlush(sessionId);
	}
	/** Persist any pending streaming transcript now (segment close, turn end). */
	flushTranscriptText(sessionId) {
		const timer = this.#flushTimers.get(sessionId);
		if (timer !== void 0) {
			clearTimeout(timer);
			this.#flushTimers.delete(sessionId);
		}
		return this.#flushLive(sessionId);
	}
	/** Settles when every row handed over so far is on disk or was refused. */
	async drain() {
		await Promise.allSettled([...this.#live.keys()].map((sessionId) => this.flushTranscriptText(sessionId)));
		while (this.#pending.size > 0) await Promise.allSettled([...this.#pending.values()]);
	}
	/** Write no more. A write that waits for its turn or for another Host's
	*  lock is refused, like every later one, and the one on its way to disk
	*  ends first. Whoever writes these files next then meets none of them. */
	async close() {
		this.#closing.abort(/* @__PURE__ */ new Error("dsh-claude: the sidecar is closed"));
		while (this.#pending.size > 0) await Promise.allSettled([...this.#pending.values()]);
	}
	/** How many notifications this session has published. */
	sequence(sessionId) {
		return this.#seq.get(sessionId) ?? 0;
	}
	/** Restate where the stream stands without changing anything.
	*
	*  A reader detects a lost delta from the hole the NEXT one leaves, which
	*  never comes when the lost delta was the last of a turn -- exactly the
	*  case that leaves a finished tool group pulsing forever. Called at turn
	*  settlement, this gives that reader the one line it needs to disagree. */
	checkpoint(sessionId) {
		this.#deliver(sessionId, {
			kind: "checkpoint",
			seq: this.sequence(sessionId)
		});
	}
	#notify(sessionId, delta) {
		const seq = this.sequence(sessionId) + 1;
		this.#seq.set(sessionId, seq);
		this.#deliver(sessionId, {
			...delta,
			seq
		});
	}
	#deliver(sessionId, notification) {
		const set = this.#listeners.get(sessionId);
		if (set === void 0) return;
		for (const listener of [...set]) try {
			listener(notification);
		} catch {}
	}
	#merged(sessionId, base) {
		const overlay = this.#live.get(sessionId);
		const boost = this.#boost.get(sessionId) ?? 0;
		if ((overlay === void 0 || overlay.size === 0) && boost === 0) return base;
		return {
			...base,
			revision: base.revision + boost,
			...overlay === void 0 || overlay.size === 0 ? {} : { activities: mergeActivities(base.activities, [...overlay.values()]) }
		};
	}
	#base(sessionId) {
		const cached = this.#latest.get(sessionId);
		if (cached !== void 0) return cached;
		const loading = this.#readNow(sessionId);
		this.#latest.set(sessionId, loading);
		loading.catch(() => {
			if (this.#latest.get(sessionId) === loading) this.#latest.delete(sessionId);
		});
		return loading;
	}
	#scheduleTextFlush(sessionId) {
		if (this.#flushTimers.has(sessionId)) return;
		const timer = setTimeout(() => {
			this.#flushTimers.delete(sessionId);
			this.#flushLive(sessionId).catch(() => void 0);
		}, TEXT_FLUSH_MS);
		timer.unref?.();
		this.#flushTimers.set(sessionId, timer);
	}
	async #flushLive(sessionId) {
		const overlay = this.#live.get(sessionId);
		if (overlay === void 0 || overlay.size === 0) return;
		const entries = [...overlay.entries()];
		await this.#update(sessionId, (current) => ({
			...current,
			activities: mergeActivities(current.activities, entries.map(([, value]) => value))
		}));
		for (const [key, value] of entries) if (overlay.get(key) === value) overlay.delete(key);
		if (overlay.size === 0) this.#live.delete(sessionId);
	}
	writeBinding(sessionId, value) {
		const normalized = normalizeBinding(value);
		return this.#update(sessionId, (current) => ({
			...current,
			binding: normalized
		}));
	}
	appendActivity(sessionId, value, timing) {
		const normalized = normalizeActivity(value);
		return this.#update(sessionId, (current) => ({
			...current,
			activities: mergeActivities(current.activities, [normalized])
		}), false, {
			kind: "activity",
			activity: normalized
		}, timing);
	}
	/** Record the mode the selector picked. No delta: the projection carries
	*  it as metadata, which the carrier refreshes on its own cadence. */
	writePermissionMode(sessionId, mode) {
		return this.#update(sessionId, (current) => ({
			...current,
			permissionMode: mode
		}), true);
	}
	/** Offer (or, with undefined, withdraw) the next-prompt suggestion. A write
	*  that changes nothing is skipped, so clearing at every turn start is free. */
	writePromptSuggestion(sessionId, value, timing) {
		const text = value === void 0 ? void 0 : redactText(value, MAX_PROMPT_SUGGESTION_CHARS);
		return this.#update(sessionId, ({ promptSuggestion: _previous, ...current }) => ({
			...current,
			...text === void 0 ? {} : { promptSuggestion: text }
		}), true, text === void 0 ? { kind: "promptSuggestion" } : {
			kind: "promptSuggestion",
			value: text
		}, timing);
	}
	writeTasks(sessionId, value) {
		const delta = {
			kind: "tasks",
			value: normalizeTasksEvent(value)
		};
		return this.#update(sessionId, (current) => {
			delta.value = mergeTasksEvent(current.tasks, value);
			return {
				...current,
				tasks: delta.value
			};
		}, false, delta);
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
	writeRewind(sessionId, value, droppedFromTurn) {
		return this.#update(sessionId, (current) => ({
			...current,
			rewind: value,
			...droppedFromTurn === void 0 ? {} : { activities: current.activities.filter((activity) => activity.turn < droppedFromTurn) }
		}), false, { kind: "sync" });
	}
	/** Remember where Claude's chain ended for one completed DSH turn. */
	recordRewindAnchor(sessionId, turn, uuid) {
		return this.#update(sessionId, (current) => ({
			...current,
			rewind: recordRewindAnchor(current.rewind ?? EMPTY_REWIND_STATE, {
				turn,
				uuid
			})
		}));
	}
	/** Remember the working tree one DSH turn was admitted against. */
	recordRewindSnapshot(sessionId, turn, tree) {
		return this.#update(sessionId, (current) => ({
			...current,
			rewind: recordRewindSnapshot(current.rewind ?? EMPTY_REWIND_STATE, {
				turn,
				tree
			})
		}));
	}
	/** Disarm the fork target once a Claude process has resumed at it, so a
	*  later respawn continues the rewound session instead of re-truncating it. */
	clearRewindPending(sessionId) {
		return this.#update(sessionId, (current) => current.rewind?.pending === void 0 ? current : {
			...current,
			rewind: {
				ranges: current.rewind.ranges,
				anchors: current.rewind.anchors,
				snapshots: current.rewind.snapshots
			}
		});
	}
	importLegacy(sessionId, events) {
		const importedActivities = events.filter((event) => event.type === CLAUDE_ACTIVITY_EVENT).map((event) => activity(event.data)).filter((item) => item !== void 0);
		const importedBinding = latestClaudeSessionBinding(events);
		const importedTasks = latestClaudeTasks(events);
		return this.#update(sessionId, (current) => ({
			...current,
			activities: mergeActivities(importedActivities, current.activities),
			...current.binding !== void 0 || importedBinding === void 0 ? {} : { binding: normalizeBinding(importedBinding) },
			...current.tasks !== void 0 || importedTasks === void 0 ? {} : { tasks: normalizeTasksEvent(importedTasks.tasks) }
		}), true, { kind: "sync" });
	}
	/** Whether this plugin keeps a record for the session: Claude Code ran it
	*  at least once. Read without loading the record. */
	hasRecord(sessionId) {
		try {
			return existsSync(this.#path(sessionId));
		} catch {
			return false;
		}
	}
	#path(sessionId, root = this.root) {
		if (sessionId.length === 0 || sessionId.length > 1024) throw new Error("dsh-claude: invalid session id");
		return join(root, `${Buffer.from(sessionId).toString("base64url")}.json`);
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
	#update(sessionId, change, skipUnchanged = false, delta, timing) {
		const queued = timing ? performance.now() : 0;
		const operation = (this.#pending.get(sessionId) ?? Promise.resolve()).catch(() => void 0).then(async () => {
			this.#closing.signal.throwIfAborted();
			if (timing) timing.stateQueueMs = (timing.stateQueueMs ?? 0) + (performance.now() - queued);
			const current = await this.#base(sessionId);
			const changed = change(current);
			if (changed.activities.length > MAX_ACTIVITIES) throw new Error("dsh-claude: activity window overflow");
			if (skipUnchanged && isDeepStrictEqual(changed, current)) return current;
			const next = {
				...changed,
				schemaVersion: SIDECAR_SCHEMA_VERSION,
				revision: current.revision + 1
			};
			await this.#writeNow(sessionId, next, timing);
			this.#latest.set(sessionId, Promise.resolve(next));
			if (delta !== void 0) this.#notify(sessionId, delta);
			return next;
		});
		this.#pending.set(sessionId, operation);
		operation.finally(() => {
			if (this.#pending.get(sessionId) === operation) this.#pending.delete(sessionId);
		}).catch(() => void 0);
		return operation;
	}
	async #readNow(sessionId, retry = true) {
		const target = this.#path(sessionId);
		const file = await readStamped(target);
		if (file === void 0) {
			if (!retry) throw new Error("dsh-claude: missing sidecar head");
			this.#generation.delete(sessionId);
			this.#history.delete(sessionId);
			if (this.legacyRoot === void 0) return emptyProjection();
			try {
				return parseClaudeSidecar(JSON.parse(await readFile(this.#path(sessionId, this.legacyRoot), "utf8")));
			} catch (error) {
				if (missing(error)) return emptyProjection();
				throw error;
			}
		}
		const generation = {
			stamp: stampOf(file.info),
			digest: digestOf(file.data)
		};
		const head = record$20(JSON.parse(file.data));
		if (head?.schemaVersion !== SPLIT_SCHEMA_VERSION) {
			const projection = parseClaudeSidecar(head);
			this.#generation.set(sessionId, generation);
			this.#history.delete(sessionId);
			return projection;
		}
		const { history: digest, slot } = head;
		if (typeof digest !== "string" || !/^[a-f0-9]{64}$/.test(digest)) throw new Error("dsh-claude: invalid history digest");
		if (slot !== 0 && slot !== 1 || !Array.isArray(head.activities)) throw new Error("dsh-claude: invalid split sidecar");
		const path = historyPath(target, slot);
		const version = await stamp(path);
		let data;
		try {
			data = await readFile(path, "utf8");
			if (!version || digestOf(data) !== digest) throw new Error("dsh-claude: sidecar history checksum mismatch");
		} catch (error) {
			if (retry && await stamp(target) !== generation.stamp) return this.#readNow(sessionId, false);
			throw error;
		}
		const prefix = JSON.parse(data);
		if (!Array.isArray(prefix) || !prefix.length) throw new Error("dsh-claude: invalid sidecar history");
		const projection = parseProjection({
			...head,
			activities: prefix.concat(head.activities)
		}, true);
		const hotKeys = new Set(head.activities.map(activityKey));
		const rows = projection.activities.filter((row) => !hotKeys.has(activityKey(row)));
		this.#generation.set(sessionId, generation);
		this.#history.set(sessionId, {
			digest,
			slot,
			stamp: version,
			rows: new Set(JSON.stringify(rows) === data ? rows : [])
		});
		return projection;
	}
	async #writeNow(sessionId, projection, timing) {
		const checking = timing ? performance.now() : 0;
		await mkdir(this.root, {
			recursive: true,
			mode: 448
		});
		await chmod(this.root, 448);
		const target = this.#path(sessionId);
		if (publishing.has(target)) throw new Error("dsh-claude: concurrent sidecar writer");
		publishing.add(target);
		try {
			const lock = await lockSession(target, this.#lockTimeoutMs, this.#closing.signal);
			try {
				await this.#checkGeneration(sessionId, target);
				if (timing) timing.stateCheckMs = (timing.stateCheckMs ?? 0) + (performance.now() - checking);
				await this.#publishProjection(sessionId, target, projection, lock, this.#history.get(sessionId), timing);
			} finally {
				await unlockSession(lock);
			}
		} finally {
			publishing.delete(target);
		}
	}
	/** Refuse to write over a head or history that changed since this repository read or wrote it. */
	async #checkGeneration(sessionId, target) {
		const known = this.#generation.get(sessionId);
		const head = await stamp(target);
		let current = head === known?.stamp;
		if (!current && head !== void 0 && known !== void 0) {
			const file = await readStamped(target);
			current = file !== void 0 && digestOf(file.data) === known.digest;
			if (file !== void 0 && current) this.#generation.set(sessionId, {
				stamp: stampOf(file.info),
				digest: known.digest
			});
		}
		const previous = this.#history.get(sessionId);
		if (current && previous) {
			const path = historyPath(target, previous.slot);
			if (await stamp(path) !== previous.stamp) {
				const file = await readStamped(path);
				current = file !== void 0 && digestOf(file.data) === previous.digest;
				if (file !== void 0 && current) this.#history.set(sessionId, {
					...previous,
					stamp: stampOf(file.info)
				});
			}
		}
		if (current) return;
		this.#latest.delete(sessionId);
		this.#generation.delete(sessionId);
		this.#history.delete(sessionId);
		throw new Error("dsh-claude: sidecar changed outside this repository");
	}
	async #publishProjection(sessionId, target, projection, lock, previous, timing) {
		const rows = projection.activities;
		let history = previous;
		let tail = previous ? rows.filter((row) => !previous.rows.has(row)) : rows;
		const overflow = tail.length > MAX_TAIL_ROWS || tail.length >= 8 && Buffer.byteLength(JSON.stringify(tail)) > MAX_TAIL_BYTES;
		const invalidated = previous && (!previous.rows.size || rows.length !== tail.length + previous.rows.size);
		if (overflow || invalidated) {
			if (overflow) tail = tail.slice(-Math.min(16, Math.floor(tail.length / 4)));
			const hot = new Set(tail);
			const stable = rows.filter((row) => !hot.has(row));
			history = void 0;
			if (stable.length) {
				const rotating = timing ? performance.now() : 0;
				const data = JSON.stringify(stable);
				const digest = digestOf(data);
				const slot = previous?.slot === 0 ? 1 : 0;
				await assertLocked(lock);
				history = {
					digest,
					slot,
					stamp: await publish(historyPath(target, slot), data),
					rows: new Set(stable)
				};
				if (timing) timing.historyRotateMs = (timing.historyRotateMs ?? 0) + (performance.now() - rotating);
			}
		}
		if (history && history === previous) {
			const start = timing ? performance.now() : 0;
			const data = await readFile(historyPath(target, history.slot));
			const hashing = timing ? performance.now() : 0;
			if (digestOf(data) !== history.digest) throw new Error("dsh-claude: sidecar history checksum mismatch");
			if (timing) {
				const end = performance.now();
				timing.historyReadMs = (timing.historyReadMs ?? 0) + (hashing - start);
				timing.historyHashMs = (timing.historyHashMs ?? 0) + (end - hashing);
				timing.historyVerifyMs = (timing.historyVerifyMs ?? 0) + (end - start);
			}
		}
		const head = history === void 0 ? projection : {
			...projection,
			schemaVersion: SPLIT_SCHEMA_VERSION,
			history: history.digest,
			slot: history.slot,
			activities: tail
		};
		const headStart = timing ? performance.now() : 0;
		const body = `${JSON.stringify(head)}\n`;
		await assertLocked(lock);
		const version = await publish(target, body);
		if (timing) timing.headPublishMs = (timing.headPublishMs ?? 0) + (performance.now() - headStart);
		this.#generation.set(sessionId, {
			stamp: version,
			digest: digestOf(body)
		});
		if (history) this.#history.set(sessionId, history);
		else this.#history.delete(sessionId);
		if (previous && previous !== history) await rm(historyPath(target, previous.slot), { force: true }).catch(() => void 0);
	}
};
//#endregion
//#region src/timeline-sync.ts
const CLAUDE_TODO_TREE_TITLE = "Claude 待办";
/**
* How much of a Claude task the sync copies: the global setting
* `timelineProgress` (global-settings.ts), default `metadata`.
* - `status`: title and status only. Progress jumps from 0 to 100 %.
* - `fields`: also the description, the active line as the note, and
*   `blocked` while a task waits for an unfinished one.
* - `metadata`: `fields`, plus the progress, weight and result Claude puts
*   in TaskUpdate's metadata (SYSTEM_PROMPT_PROGRESS asks for them).
* - `tool`: `fields`; Claude writes progress itself with timeline_tasks.
*/
const TIMELINE_PROGRESS_MODES = [
	"status",
	"fields",
	"metadata",
	"tool"
];
const DEFAULT_TIMELINE_PROGRESS = "metadata";
function isTimelineProgressMode(value) {
	return typeof value === "string" && TIMELINE_PROGRESS_MODES.includes(value);
}
const TREE_STATUS = {
	pending: "pending",
	in_progress: "active",
	completed: "done"
};
const STATUS_NOTE = {
	pending: "Claude Code: pending",
	active: "Claude Code: in progress",
	done: "Claude Code: completed",
	retired: "Claude Code: task deleted",
	blocked: "Claude Code: waiting for another task",
	paused: "Claude Code: paused"
};
const NOTE_MAX = 400;
/** The Timeline's own limits (dsh-timeline records.ts): a longer value refuses the whole batch. */
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 320;
const clip = (text, max) => text.length > max ? `${text.slice(0, max - 1)}…` : text;
/** The latest snapshot of every tree in the session log, oldest first, with
*  whether the user removed it after it was written. */
function sessionTrees(events) {
	const latest = /* @__PURE__ */ new Map();
	const removed = /* @__PURE__ */ new Set();
	for (const event of events) {
		if (event.type === "plugin:timeline/remove") {
			const treeId = event.data?.treeId;
			if (typeof treeId === "string") removed.add(treeId);
			continue;
		}
		if (event.type !== "plugin:timeline/tree") continue;
		const tree = event.data?.tree;
		if (tree === void 0 || typeof tree.id !== "string" || typeof tree.title !== "string") continue;
		removed.delete(tree.id);
		latest.delete(tree.id);
		latest.set(tree.id, tree);
	}
	return [...latest.values()].map((tree) => ({
		...tree,
		removed: removed.has(tree.id)
	}));
}
/** The short key of a Claude task list, kept in its trees' descriptions. */
function listKey(claudeSessionId) {
	return claudeSessionId.replace(/[^0-9a-f]/giu, "").slice(0, 8).toLowerCase();
}
const LIST_MARK = /Claude Code 任务列表 ([0-9a-f]{1,8})/u;
/** The description of a tree this sync starts for one list. */
function treeDescription(key) {
	return `Claude Code 任务列表 ${key}，随 TaskCreate / TaskUpdate 自动同步。`;
}
/** The list a tree belongs to: its key, null for a tree this sync started
*  before trees carried one (the default tree only), undefined for a tree
*  it does not own. */
function treeOwner(tree) {
	const mark = LIST_MARK.exec(tree.description ?? "");
	if (mark !== null) return mark[1];
	return tree.title === "Claude 待办" ? null : void 0;
}
/** How the ids of a list's tasks start: in its own trees, and in a tree it shares. */
const OWN_PREFIX = "claude-";
const sharedPrefix = (key) => `${OWN_PREFIX}${key}-`;
/** The tree status a task should have: blocked while a task it waits for is unfinished. */
function wantedStatus(record, byId, mode) {
	const status = TREE_STATUS[record.status];
	if (mode === "metadata" && status === "pending" && (record.progress?.[0] ?? 0) > 0) return "active";
	if (mode === "status" || status !== "pending") return status;
	return (record.blockedBy ?? []).some((id) => {
		const other = byId.get(id);
		return other !== void 0 && other.status !== "completed";
	}) ? "blocked" : status;
}
/** Units done for an open task; the Timeline completes all units itself when a task is done. */
function wantedDone(record, status) {
	if (record.progress === void 0 || status === "done" || status === "blocked" || status === "pending") return void 0;
	const [done, total] = record.progress;
	return [done >= total ? total - 1 : done, total];
}
/** The tree parent of each record: its Claude parent when that one is in the
*  same records and no cycle leads back to it, else null. */
function parentsOf(records, prefix) {
	const byId = new Map(records.map((record) => [record.id, record]));
	const result = /* @__PURE__ */ new Map();
	for (const record of records) {
		let parent = record.parent !== void 0 && record.parent !== record.id && byId.has(record.parent) ? record.parent : void 0;
		const seen = /* @__PURE__ */ new Set([record.id]);
		for (let at = parent; at !== void 0; at = byId.get(at)?.parent) {
			if (seen.has(at)) {
				parent = void 0;
				break;
			}
			seen.add(at);
			if (!byId.has(at)) break;
		}
		result.set(record.id, parent === void 0 ? null : `${prefix}${parent}`);
	}
	return result;
}
/** The tree parent of each record after a write. Status mode copies no
*  structure, so there it is the one in the tree: another record, or a live
*  task that someone else wrote. */
function parentsAfter(records, tree, mode, prefix) {
	if (mode !== "status") return parentsOf(records, prefix);
	const known = new Map((tree?.tasks ?? []).map((task) => [task.id, task]));
	const listed = new Set(records.map((record) => `${prefix}${record.id}`));
	const stays = (parent) => listed.has(parent) || !parent.startsWith(prefix) && known.get(parent)?.status !== "retired";
	return new Map(records.map((record) => {
		const parent = known.get(`${prefix}${record.id}`)?.parent ?? null;
		return [record.id, parent !== null && stays(parent) ? parent : null];
	}));
}
/** Records in an order where each parent comes before its children. */
function parentsFirst(records, parents, prefix) {
	const byTreeId = new Map(records.map((record) => [`${prefix}${record.id}`, record]));
	const placed = /* @__PURE__ */ new Set();
	const ordered = [];
	const place = (record) => {
		const id = `${prefix}${record.id}`;
		if (placed.has(id)) return;
		placed.add(id);
		const parent = parents.get(record.id);
		const above = parent === null || parent === void 0 ? void 0 : byTreeId.get(parent);
		if (above !== void 0) place(above);
		ordered.push(record);
	};
	for (const record of records) place(record);
	return ordered;
}
/** The timeline_tasks patches that bring one tree to the records that belong
*  in it. A task that left the list is retired, unless it was done: a
*  finished task stays in the tree as history. Only ids that start with
*  `prefix` are this list's. */
function treePatches(records, tree, mode = "status", prefix = OWN_PREFIX) {
	const known = new Map((tree?.tasks ?? []).map((task) => [task.id, task]));
	const byId = new Map(records.map((record) => [record.id, record]));
	const patches = [];
	const listed = /* @__PURE__ */ new Set();
	const rich = mode !== "status";
	const withMetadata = mode === "metadata";
	const parents = parentsAfter(records, tree, mode, prefix);
	const listedIds = new Set(records.map((record) => `${prefix}${record.id}`));
	const groups = /* @__PURE__ */ new Set([...[...parents.values()].filter((parent) => parent !== null), ...[...known.values()].filter((task) => task.status !== "retired" && !listedIds.has(task.id) && typeof task.parent === "string").map((task) => task.parent)]);
	for (const record of parentsFirst(records, parents, prefix)) {
		const id = `${prefix}${record.id}`;
		listed.add(id);
		const before = known.get(id);
		const group = groups.has(id);
		const parent = parents.get(record.id) ?? null;
		const wanted = wantedStatus(record, byId, mode);
		const started = before?.status === "retired" ? "active" : before?.status;
		const status = wanted === "pending" && started !== void 0 && (before?.done?.[0] ?? 0) > 0 ? started : wanted;
		const title = clip(record.subject, TITLE_MAX);
		const description = rich ? clip(record.description ?? "", DESCRIPTION_MAX) : void 0;
		const activeNote = rich && !group && status === "active" && record.activeForm !== void 0 ? clip(record.activeForm, NOTE_MAX) : void 0;
		const done = withMetadata && !group ? wantedDone(record, status) : void 0;
		const weight = withMetadata ? record.weight : void 0;
		const details = withMetadata && status === "done" && record.result !== void 0 ? clip(record.result, 4e3) : void 0;
		if (before === void 0) {
			patches.push({
				id,
				title,
				...group ? {} : { status },
				...parent === null ? {} : { parent },
				...!group && (status === "blocked" || status === "paused") ? { note: STATUS_NOTE[status] } : {},
				...description ? { description } : {},
				...done === void 0 ? {} : { done },
				...weight === void 0 ? {} : { weight }
			});
			continue;
		}
		const patch = { id };
		const notes = [];
		if (before.title !== title) {
			patch.title = title;
			notes.push("Claude Code: renamed");
		}
		if (description !== void 0 && (before.description ?? "") !== description) patch.description = description;
		if ((before.parent ?? null) !== parent) {
			patch.parent = parent;
			notes.push("Claude Code: moved");
		}
		if (!group && before.status !== status) {
			patch.status = status;
			notes.push(STATUS_NOTE[status]);
		}
		if (done !== void 0 && (before.done?.[0] !== done[0] || before.done?.[1] !== done[1])) {
			patch.done = done;
			notes.push(`Claude Code: ${done[0]} / ${done[1]}`);
		}
		if (weight !== void 0 && before.timeShare !== weight) {
			patch.weight = weight;
			notes.push(`Claude Code: weight ${weight}`);
		}
		if (details !== void 0 && (before.details ?? "") !== details) patch.details = details;
		const noteChanged = activeNote !== void 0 && (before.note ?? "") !== activeNote;
		if (!rich) {
			if (notes.length > 0) patch.note = "status" in patch ? STATUS_NOTE[status] : notes[0];
		} else if (notes.length > 0 || noteChanged) patch.note = clip([activeNote, ...notes].filter((part) => part !== void 0).join(" · "), NOTE_MAX);
		if (Object.keys(patch).length > 1) patches.push(patch);
	}
	const retiring = new Set([...known.values()].filter((task) => task.id.startsWith(prefix) && !listed.has(task.id) && task.status !== "retired" && task.status !== "done").map((task) => task.id));
	for (const id of retiring) {
		const children = [...known.values()].filter((child) => child.parent === id && child.status !== "retired" && !listed.has(child.id) && !retiring.has(child.id));
		for (const child of children.filter((child) => child.id.startsWith(prefix) && child.status === "done")) patches.push({
			id: child.id,
			parent: null,
			note: "Claude Code: moved"
		});
		const others = children.some((child) => !child.id.startsWith(prefix) || child.status !== "done");
		patches.push({
			id,
			status: "retired",
			note: STATUS_NOTE.retired,
			...others ? { subtree: true } : {}
		});
	}
	return patches;
}
/** Retired tasks of the tree that are the parent of a record. The Timeline
*  refuses a live task below a retired one, and a status for a task with live
*  children, so they come back in a write of their own, without children. */
function retiredParents(records, tree, mode, prefix) {
	const parents = new Set(parentsAfter(records, tree, mode, prefix).values());
	return new Set(tree.tasks.filter((task) => task.status === "retired" && parents.has(task.id)).map((task) => task.id));
}
/** Bring the trees of one Claude task list to its records. Each record goes
*  to the tree named in its metadata.tree; a tree is started the first time
*  one of its tasks appears, and a tree the user removed stays removed. */
async function syncClaudeTree(call, events, records, mode = "status", claudeSessionId = "") {
	const key = listKey(claudeSessionId);
	const trees = sessionTrees(events);
	const titleOf = (record) => mode !== "status" && record.tree !== void 0 ? clip(record.tree, TITLE_MAX) : CLAUDE_TODO_TREE_TITLE;
	const byTitle = /* @__PURE__ */ new Map();
	for (const record of records) {
		const title = titleOf(record);
		byTitle.set(title, [...byTitle.get(title) ?? [], record]);
	}
	const subjects = new Map(records.map((record) => [`claude-${record.id}`, clip(record.subject, TITLE_MAX)]));
	const sameList = (tree) => {
		let same = 0;
		let other = 0;
		for (const task of tree.tasks) {
			const subject = task.id.startsWith("claude-") ? subjects.get(task.id) : void 0;
			if (subject === void 0) continue;
			if (subject === task.title) same += 1;
			else other += 1;
		}
		return same >= other;
	};
	const own = /* @__PURE__ */ new Map();
	for (const tree of trees) {
		const owner = treeOwner(tree);
		if (owner === void 0) continue;
		if (owner === key || owner === null && (key === "" || sameList(tree))) own.set(tree.title, tree);
	}
	const shared = key === "" ? [] : trees.filter((tree) => treeOwner(tree) === void 0);
	const holdsTasks = (tree) => tree.tasks.some((task) => task.id.startsWith(sharedPrefix(key)));
	const treeFor = (title) => {
		const named = mode === "tool" ? [] : shared.filter((tree) => tree.title === title);
		const live = named.filter((tree) => !tree.removed);
		return live.findLast(holdsTasks) ?? live.at(-1) ?? own.get(title) ?? named.findLast(holdsTasks);
	};
	const work = [...byTitle].map(([title, group]) => ({
		title,
		group,
		target: treeFor(title)
	}));
	const targeted = new Set(work.map(({ target }) => target?.id));
	for (const tree of [...own.values(), ...shared.filter(holdsTasks)]) if (!targeted.has(tree.id)) work.push({
		title: tree.title,
		group: [],
		target: tree
	});
	const failures = [];
	for (const { title, group, target } of work) {
		if (target?.removed === true) continue;
		if (group.length === 0 && failures.length > 0) continue;
		const prefix = target !== void 0 && treeOwner(target) === void 0 ? sharedPrefix(key) : OWN_PREFIX;
		let tree = target;
		const back = target === void 0 ? /* @__PURE__ */ new Set() : retiredParents(group, target, mode, prefix);
		if (target !== void 0 && back.size > 0) {
			const alone = {
				parent: null,
				status: "active",
				note: STATUS_NOTE.active
			};
			const restored = await call("timeline_tasks", {
				tree: target.id,
				tasks: [...back].map((id) => ({
					id,
					...alone
				}))
			});
			if (restored.isError) {
				failures.push(`timeline_tasks ${title}: ${restored.text}`);
				continue;
			}
			tree = {
				id: target.id,
				tasks: target.tasks.map((task) => back.has(task.id) ? {
					...task,
					...alone
				} : task)
			};
		}
		const patches = treePatches(group, tree, mode, prefix);
		if (patches.length === 0) continue;
		if (tree === void 0) {
			if (group.length === 0) continue;
			const started = await call("timeline_tree", {
				action: "start",
				title,
				description: treeDescription(key)
			});
			if (started.isError) {
				failures.push(`timeline_tree ${title}: ${started.text}`);
				continue;
			}
			const id = JSON.parse(started.text).activeTree;
			if (typeof id !== "string") {
				failures.push(`timeline_tree ${title}: no tree id`);
				continue;
			}
			tree = {
				id,
				tasks: []
			};
		}
		const written = await call("timeline_tasks", {
			tree: tree.id,
			tasks: patches
		});
		if (written.isError) failures.push(`timeline_tasks ${title}: ${written.text}`);
	}
	if (failures.length > 0) throw new Error(failures.join(" · "));
}
//#endregion
//#region src/live-settings.ts
/** Global settings read synchronously where the reader cannot wait: a tool
*  row's card name (native-tool-rows.ts) and the Timeline sync mode. Both
*  live in the plugin's settings.json, written by the Settings page
*  (global-settings.ts); a missing or unreadable file gives the defaults. */
function pluginSettingsFile() {
	return dshHomePath("plugins", "dsh-claude", "settings.json");
}
function readSettings(file) {
	try {
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
	} catch {
		return {};
	}
}
/** Effort levels Claude Code's settings file takes (`max` is session-only). */
const FILE_EFFORT_LEVELS = [
	"low",
	"medium",
	"high",
	"xhigh"
];
/** The user's default effort in ~/.claude/settings.json (`effortLevel`, or `ultracode`), set on the Settings page;
*  undefined when absent or not a level the file takes. */
function claudeEffortLevel(file = join(homedir(), ".claude", "settings.json")) {
	const settings = readSettings(file);
	if (settings.ultracode === true) return "ultracode";
	const value = settings.effortLevel;
	return FILE_EFFORT_LEVELS.includes(value) ? value : void 0;
}
/** Whether Claude's calls of bridged DSH tools are drawn with DSH's own cards. */
function dshToolCardsOn(file = pluginSettingsFile()) {
	return readSettings(file).dshToolCards !== "off";
}
/** Whether a return to a session after 5 minutes away writes a recap (default on). */
function awaySummaryOn(file = pluginSettingsFile()) {
	return readSettings(file).awaySummary !== "off";
}
/** The route that writes the recap (default: the Claude subscription). */
function awaySummaryRoute(file = pluginSettingsFile()) {
	return readSettings(file).awaySummaryRoute === "opencode-go" ? "opencode-go" : "claude";
}
/** How much of Claude's task list goes into the Timeline tree. */
function timelineProgressMode(file = pluginSettingsFile()) {
	const value = readSettings(file).timelineProgress;
	return isTimelineProgressMode(value) ? value : DEFAULT_TIMELINE_PROGRESS;
}
/** The system prompt lines a progress mode needs; empty for the modes that ask nothing of Claude. */
/** Tree and parent of a task, read by the sync in every mode but `status`. */
const TASK_STRUCTURE_PROMPT = ["Task structure: give tasks of one goal the same metadata.tree = a short goal title (a new title starts a new Timeline tree; leave it out for the default tree).", "For a task that is a step of a larger task, set metadata.parent = the larger task's id. The larger task then shows the combined progress of its steps; do not report progress on it yourself."].join("\n");
function timelineProgressPrompt(mode) {
	if (mode === "metadata") return [
		"Task progress: when you create or update a task with TaskCreate or TaskUpdate, put its progress in metadata.",
		"Use metadata.progress = [stepsDone, stepsTotal] (numbers; stepsTotal is your current estimate), metadata.weight = relative effort (1 = a normal task), and on completion metadata.result = one sentence with the outcome.",
		"Update metadata.progress after each step you finish, in the same TaskUpdate call you would make anyway.",
		TASK_STRUCTURE_PROMPT
	].join("\n");
	if (mode === "tool") return [
		"Task progress: your tasks are mirrored into the DSH Timeline tree as ids \"claude-<task id>\".",
		"After each step you finish, call mcp__dsh__timeline_tasks with { tasks: [{ id: \"claude-<task id>\", done: [stepsDone, stepsTotal], note: \"<what changed>\" }] }.",
		"When a task completes, also send details: one to three sentences with the outcome and evidence. Do not change status there; TaskUpdate owns status.",
		"Pass tree: the id of the task's tree, from the Timeline plan in the runtime context (the tree titled with the task's metadata.tree, or \"Claude 待办\").",
		TASK_STRUCTURE_PROMPT
	].join("\n");
	return "";
}
//#endregion
//#region src/native-tool-rows.ts
/**
* Claude Code's own tool calls written into the Host session log as the
* Host's own tool rows, so the Host draws them as its native tool cards.
*
* Claude Code runs every tool itself. The Host has no flag for "already
* executed", and a `tool-call` block in the provider stream would make it run
* the tool again. So the rows go to the log directly, inside the step that is
* open, in the shape the Host loader accepts (dsh-session-format-v3-to-v4
* `assertReleasedV4Relationships`):
*
* 1. an `assistant/message` whose only block announces the call;
* 2. `tool/call` with the same id, name and arguments;
* 3. `tool/result` answering it, before the step ends.
*
* Without the announcement the log does not load again (issue #57, the reason
* the first mirror was removed in 9232a00). `settle` gives every open call a
* result; the caller must run it before the turn's output ends, because the
* Host writes `step/end` as soon as the stream finishes.
*/
/** Claude Code tool names mapped to the names of the Host's tool cards
*  (dsh-client-ui-tool toolviews). The cards read Claude's own argument keys
*  (`command`, `file_path`, `pattern`), so arguments pass through unchanged.
*  A name not listed keeps Claude's name and gets the generic card. */
const HOST_TOOL_NAMES = Object.freeze({
	Bash: "bash",
	Read: "read",
	Edit: "edit",
	MultiEdit: "edit",
	Write: "write",
	Grep: "grep",
	Glob: "glob",
	WebFetch: "web_fetch",
	WebSearch: "web_search",
	TodoWrite: "todo_write"
});
/** Claude tools the plugin keeps drawing: a Task or Agent card nests its
*  subagent's calls, an AskUserQuestion card shows the answers, and the Host
*  has no card for a Workflow (it drew a generic row with the raw script). */
const PLUGIN_DRAWN_TOOLS = /* @__PURE__ */ new Set([
	"Task",
	"Agent",
	"AskUserQuestion",
	"Workflow"
]);
/** Bridged DSH tools (`mcp__dsh__<name>`) whose DSH card reads the same
*  arguments and the same result text the bridge passes through, so the
*  card can take the bare name (global setting `dshToolCards`). */
const DSH_CARD_TOOLS = /* @__PURE__ */ new Set([
	"subagent",
	"wait_agent",
	"list_agents",
	"send_message",
	"list_subagent_models",
	"timeline_tasks",
	"timeline_tree",
	"timeline_read",
	"timeline_pull"
]);
const DSH_BRIDGE_PREFIX = "mcp__dsh__";
/** The Host card name for one Claude tool. */
function hostToolName(name, dshCards = dshToolCardsOn()) {
	if (Object.hasOwn(HOST_TOOL_NAMES, name)) return HOST_TOOL_NAMES[name];
	if (dshCards && name.startsWith(DSH_BRIDGE_PREFIX)) {
		const bare = name.slice(10);
		if (DSH_CARD_TOOLS.has(bare)) return bare;
	}
	return name;
}
/** A tool result kept in the log is capped: the full output stays in Claude's
*  own transcript, and the log is replayed on every session open. */
const NATIVE_RESULT_MAX_CHARS = 2e4;
/** The rows of one Claude turn. One instance per turn; not reused. */
var NativeToolRows = class {
	#session;
	#cursor;
	#source;
	/** Open calls: Claude's id to the seq of its `tool/call` row. */
	#open = /* @__PURE__ */ new Map();
	/** Every call this turn wrote, answered or not. */
	#drawn = /* @__PURE__ */ new Set();
	/** Plugin-drawn calls placed by a call record (`anchor`). */
	#anchored = /* @__PURE__ */ new Set();
	#broken = false;
	/** Set by `settle`: the Host closes the step once the turn output ends, so
	*  nothing may be written after it (a late row breaks the next load). */
	#closed = false;
	/** Cleared after a record write fails: rows then draw themselves again. */
	#record;
	#step;
	constructor(session, cursor, source, record, step = {
		waits: () => true,
		open: () => true
	}) {
		this.#session = session;
		this.#cursor = cursor;
		this.#source = source;
		this.#record = record;
		this.#step = step;
	}
	/** Write one record per block of the next batch, just before it. The
	*  batch follows in the same tick: the blocks' rows, the announcement,
	*  then the call, so each record knows how far after it the call sits.
	*  Returns whether all were written; on a failure the rows draw themselves. */
	#writeRecords(blocks, turn, step, announced = true) {
		const record = this.#record;
		if (record === void 0 || blocks.length === 0) return false;
		try {
			for (const [at, block] of blocks.entries()) {
				const toCall = blocks.length - at + blocks.length + (announced ? 1 : 0);
				record(PROSE_RECORD_TYPE, {
					turn,
					step,
					kind: block.type,
					text: block.text,
					toCall,
					at,
					of: blocks.length
				});
			}
			return true;
		} catch {
			this.#record = void 0;
			return false;
		}
	}
	/** False after a write failed: the turn then writes no more rows, and the
	*  caller keeps drawing the remaining tools itself. */
	get writing() {
		return !this.#broken && !this.#closed;
	}
	/** Whether the step can take a row that needs no result (prose, a record). */
	get #stepOpen() {
		return this.writing && this.#step.open();
	}
	/** Whether the step can take a tool call: a step that has all its results
	*  ends, and the result of a new call then comes too late. */
	get #takesCalls() {
		return this.writing && this.#step.waits();
	}
	/** Whether the Host will draw a call of `toolName` from these rows. Read
	*  by name, so records written before the call row (a permission prompt
	*  can come first) decide the same way as the ones after it. */
	draws(toolName) {
		return this.#takesCalls && toolName !== void 0 && !PLUGIN_DRAWN_TOOLS.has(toolName);
	}
	/** Whether `toolUseId` has an open `tool/call` row in this turn. */
	has(toolUseId) {
		return this.#open.has(toolUseId);
	}
	/** Whether the Host draws `toolUseId`: its `tool/call` row was written. */
	drew(toolUseId) {
		return this.#drawn.has(toolUseId);
	}
	/** Announce and write one root tool call. Returns whether it was written. */
	call(toolUseId, toolName, input, prose = []) {
		if (!this.#takesCalls || PLUGIN_DRAWN_TOOLS.has(toolName) || this.#open.has(toolUseId)) return false;
		const { turn, step } = this.#cursor();
		const callId = ToolCallId(toolUseId);
		const name = hostToolName(toolName);
		const args = callArguments(input);
		const announcement = createAssistantMessage({
			content: [{
				type: "tool-call",
				id: callId,
				name,
				arguments: args
			}],
			source: this.#source
		});
		const blocks = prose.filter((block) => block.text.trim() !== "");
		const recorded = this.#writeRecords(blocks, turn, step);
		const proseRows = blocks.map((block, at) => [
			"assistant/message",
			{
				turn,
				step,
				message: createAssistantMessage({
					content: [{ ...block }],
					source: {
						...this.#source,
						[PROSE_MARK]: {
							at,
							of: blocks.length,
							...recorded ? { record: true } : {}
						}
					}
				}),
				stream: []
			},
			{ surfaceOp: "append" }
		]);
		try {
			const call = this.#session.append([
				...proseRows,
				[
					"assistant/message",
					{
						turn,
						step,
						message: announcement,
						stream: []
					},
					{ surfaceOp: "append" }
				],
				["tool/call", {
					turn,
					step,
					callId,
					name,
					arguments: args
				}]
			]).at(-1);
			if (call === void 0) throw new Error("tool/call row was not written");
			this.#open.set(toolUseId, call.seq);
			this.#drawn.add(toolUseId);
			return true;
		} catch {
			this.#broken = true;
			return false;
		}
	}
	/** Place one plugin-drawn root call (PLUGIN_DRAWN_TOOLS) in call order:
	*  the prose before it as records and marked rows, as `call` writes them,
	*  then a call record its card anchors at. Returns 'anchored' when the call
	*  record was written; 'prose' when only the prose records were, so the
	*  prose is drawn and must not go out again, but the card stays in the
	*  step's group; 'none' when nothing was written. */
	anchor(toolUseId, toolName, prose = []) {
		if (!this.#stepOpen || !PLUGIN_DRAWN_TOOLS.has(toolName) || this.#record === void 0 || this.#anchored.has(toolUseId)) return "none";
		const { turn, step } = this.#cursor();
		const blocks = prose.filter((block) => block.text.trim() !== "");
		const recorded = this.#writeRecords(blocks, turn, step, false);
		if (blocks.length > 0 && !recorded) return "none";
		const drawn = blocks.length > 0 ? "prose" : "none";
		try {
			if (blocks.length > 0) this.#session.append(blocks.map((block, at) => [
				"assistant/message",
				{
					turn,
					step,
					message: createAssistantMessage({
						content: [{ ...block }],
						source: {
							...this.#source,
							[PROSE_MARK]: {
								at,
								of: blocks.length,
								record: true
							}
						}
					}),
					stream: []
				},
				{ surfaceOp: "append" }
			]));
		} catch {
			this.#broken = true;
			return drawn;
		}
		try {
			this.#record(CALL_RECORD_TYPE, {
				turn,
				step,
				toolUseId
			});
		} catch {
			this.#record = void 0;
			return drawn;
		}
		this.#anchored.add(toolUseId);
		return "anchored";
	}
	/** Write prose that no tool call follows yet (the turn waits on background
	*  tasks) as records and marked rows, anchored just after the last row.
	*  Returns whether the records were written; when not, nothing is written
	*  and the prose stays with the caller. */
	settleProse(prose) {
		if (!this.#stepOpen || this.#record === void 0) return false;
		const blocks = prose.filter((block) => block.text.trim() !== "");
		if (blocks.length === 0) return true;
		const { turn, step } = this.#cursor();
		if (!this.#writeRecords(blocks, turn, step, false)) return false;
		try {
			this.#session.append(blocks.map((block, at) => [
				"assistant/message",
				{
					turn,
					step,
					message: createAssistantMessage({
						content: [{ ...block }],
						source: {
							...this.#source,
							[PROSE_MARK]: {
								at,
								of: blocks.length,
								record: true
							}
						}
					}),
					stream: []
				},
				{ surfaceOp: "append" }
			]));
		} catch {
			this.#broken = true;
		}
		return true;
	}
	/** Place a row the plugin draws (a background task, a warning, an error)
	*  where it first appeared, so it neither waits at the step's tail nor
	*  regroups the rows around it at each new call. Returns whether the
	*  record was written; when not, the row stays in the step's group. */
	anchorRow(ordinal) {
		if (!this.#stepOpen || this.#record === void 0) return false;
		const { turn, step } = this.#cursor();
		try {
			this.#record(CALL_RECORD_TYPE, {
				turn,
				step,
				ordinal
			});
			return true;
		} catch {
			this.#record = void 0;
			return false;
		}
	}
	/** Write Claude's thinking and prose that came before a tool call as one
	*  assistant message row, so it stays above the tool card after the turn
	*  settles. Returns whether it was written; empty blocks are left out. */
	prose(blocks) {
		const content = blocks.filter((block) => block.text.trim() !== "");
		if (content.length === 0) return true;
		if (!this.#stepOpen) return false;
		const { turn, step } = this.#cursor();
		const message = createAssistantMessage({
			content: content.map((block) => ({ ...block })),
			source: this.#source
		});
		try {
			this.#session.append([[
				"assistant/message",
				{
					turn,
					step,
					message,
					stream: []
				},
				{ surfaceOp: "append" }
			]]);
			return true;
		} catch {
			this.#broken = true;
			return false;
		}
	}
	/** Write the result of a call this turn announced. Returns whether it was written. */
	result(toolUseId, output, isError) {
		const callSeq = this.#open.get(toolUseId);
		if (callSeq === void 0 || this.#closed) return false;
		this.#open.delete(toolUseId);
		const { turn, step } = this.#cursor();
		try {
			this.#session.append([[
				"tool/result",
				{
					turn,
					step,
					message: createToolResultMessage({
						callId: ToolCallId(toolUseId),
						content: [{
							type: "text",
							text: resultText(output)
						}],
						isError
					})
				},
				{
					surfaceOp: "append",
					sourceEventSeqs: [callSeq]
				}
			]]);
			return true;
		} catch {
			this.#open.set(toolUseId, callSeq);
			this.#broken = true;
			return false;
		}
	}
	/** Stop writing without a word more: DSH closed this turn. Any row now,
	*  settling results included, would name a closed turn, and the next load
	*  of the log fails on it ("does not match an open turn and step",
	*  2026-12-10: the session could not be opened until the rows were cut). */
	detach() {
		this.#closed = true;
		this.#open.clear();
	}
	/** Answer every open call with `summary` as a failed result. Run before the
	*  turn's output ends; a call left open breaks the next load of the log. */
	settle(summary) {
		if (this.#closed) return;
		this.#closed = true;
		for (const [toolUseId, callSeq] of [...this.#open]) {
			this.#open.delete(toolUseId);
			const { turn, step } = this.#cursor();
			try {
				this.#session.append([[
					"tool/result",
					{
						turn,
						step,
						message: createToolResultMessage({
							callId: ToolCallId(toolUseId),
							content: [{
								type: "text",
								text: summary
							}],
							isError: true
						})
					},
					{
						surfaceOp: "append",
						sourceEventSeqs: [callSeq]
					}
				]]);
			} catch {
				this.#broken = true;
			}
		}
	}
};
function callArguments(input) {
	const text = safeDetail(input ?? {}, 200001) ?? "{}";
	if (text.length > 2e5) return JSON.stringify({ note: "input too large to show" });
	try {
		JSON.parse(text);
		return text;
	} catch {
		return JSON.stringify({ input: text });
	}
}
/** The model-facing text of a result: a string, or the text blocks of a
*  tool_result block list. The structured `tool_use_result` (a Read's
*  `{type, file: {...}}`) is not shown to the model and would print as JSON. */
function resultText(output) {
	if (typeof output === "string") return redactText(output, NATIVE_RESULT_MAX_CHARS);
	if (Array.isArray(output) && output.length > 0 && output.every((block) => typeof block === "object" && block !== null && "type" in block)) {
		const texts = output.flatMap((block) => block.type === "text" && typeof block.text === "string" ? [block.text] : []);
		if (texts.length > 0) return redactText(texts.join("\n"), NATIVE_RESULT_MAX_CHARS);
	}
	return safeDetail(output, 2e4) ?? "";
}
const T0 = 17e11;
/** A small session log with one turn and one Claude tool, written by the same
*  `NativeToolRows` code the turns use, so the probe tests what is written. */
function sampleLog(version) {
	const rows = [];
	const push = (type, data, opts) => {
		const seq = rows.length;
		rows.push({
			type,
			seq,
			time: T0 + seq,
			...opts ?? {},
			data
		});
		return { seq };
	};
	push("turn/start", { turn: 1 });
	push("step/start", {
		turn: 1,
		step: 1
	});
	push("user/message", {
		content: [{
			type: "text",
			text: "hi"
		}],
		source: { kind: "user" },
		role: "user",
		id: "probe-user"
	}, { surfaceOp: "append" });
	const writer = new NativeToolRows({ append: (inputs) => inputs.map((input) => {
		const [type, data, opts] = input;
		return push(type, JSON.parse(JSON.stringify(data)), opts);
	}) }, () => ({
		turn: 1,
		step: 1
	}), {
		provider: "claude",
		model: "probe"
	});
	writer.call("toolu_probe_1", "Bash", { command: "true" }, [{
		type: "reasoning",
		text: "Checking."
	}, {
		type: "text",
		text: "Listing first."
	}]);
	writer.result("toolu_probe_1", "ok", false);
	writer.call("toolu_probe_2", "Read", { file_path: "/tmp/x" });
	writer.settle("Cancelled with the turn");
	push("assistant/message", {
		turn: 1,
		step: 1,
		message: JSON.parse(JSON.stringify(createAssistantMessage({
			content: [{
				type: "text",
				text: "done"
			}],
			source: {
				provider: "claude",
				model: "probe"
			}
		}))),
		stream: [{
			type: "chunk",
			time: T0,
			chunk: {
				type: "block-start",
				index: 0,
				blockType: "text"
			}
		}, {
			type: "chunk",
			time: T0,
			chunk: {
				type: "block-end",
				index: 0,
				block: {
					type: "text",
					text: "done"
				}
			}
		}]
	}, { surfaceOp: "append" });
	push("step/end", {
		turn: 1,
		step: 1
	});
	push("turn/end", {
		turn: 1,
		reason: { kind: "completed" }
	});
	return {
		header: {
			type: "session",
			version,
			id: "session-00000000-0000-4000-8000-000000000000",
			createdAt: T0,
			cwd: "/",
			isSeeded: false,
			delegationDepth: 0,
			agentPreset: "probe"
		},
		rows
	};
}
/** Run the sample log through the Host loader. */
function probeWithLoader(loader) {
	try {
		const { header, rows } = sampleLog(loader.currentVersion);
		const restore = loader.createRestore(header, {
			recovery: "strict",
			validation: "transformed"
		});
		for (const row of rows) {
			loader.admitRow(row);
			restore.decodeRow(row);
		}
		loader.assertRelationships(restore.finish());
		return {
			ok: true,
			reason: ""
		};
	} catch (error) {
		return {
			ok: false,
			reason: error instanceof Error ? error.message : String(error)
		};
	}
}
/** The Host's own module of `pkg`, found next to the running Host entry: a
*  copy in this plugin's node_modules would test a different Host. */
function hostModulePath(pkg, entry) {
	let start;
	try {
		start = realpathSync(entry);
	} catch {
		start = resolve(entry);
	}
	const rel = join("node_modules", "@deepseek-ai", pkg, "lib", "index.js");
	for (let dir = dirname(start);; dir = dirname(dir)) {
		const at = join(dir, rel);
		if (existsSync(at)) return at;
		if (dir === dirname(dir)) return void 0;
	}
}
/** Load the Host's loader modules. Undefined when one is missing or changed shape. */
async function hostLogLoader(entry = process.argv[1] ?? "") {
	const paths = [
		"dsh-session-format-catalog",
		"dsh-session-format-v3-to-v4",
		"dsh-session"
	].map((pkg) => hostModulePath(pkg, entry));
	if (paths.some((path) => path === void 0)) return void 0;
	const [catalogModule, v4Module, sessionModule] = await Promise.all(paths.map((path) => import(pathToFileURL(path).href)));
	const catalog = catalogModule?.sessionFormatCatalog;
	const admit = v4Module?.assertV4RowAdmission;
	const relationships = v4Module?.assertReleasedV4Relationships;
	const known = sessionModule?.KNOWN_SESSION_EVENT_TYPES;
	if (typeof catalog?.createRestore !== "function" || typeof admit !== "function" || typeof relationships !== "function" || !(known instanceof Set)) return void 0;
	return {
		currentVersion: catalog.currentVersion ?? 4,
		createRestore: (header, options) => catalog.createRestore.call(catalog, header, options),
		admitRow: (row) => admit(row, known),
		assertRelationships: (artifact) => relationships(artifact, known)
	};
}
/** Whether the running Host loads a log with these rows. Never throws. */
async function probeNativeToolRows(entry) {
	try {
		const loader = await hostLogLoader(entry);
		if (loader === void 0) return {
			ok: false,
			reason: "Host session loader not found"
		};
		return probeWithLoader(loader);
	} catch (error) {
		return {
			ok: false,
			reason: error instanceof Error ? error.message : String(error)
		};
	}
}
//#endregion
//#region src/turn-labels.ts
/** Prompts that the supervisor writes into a session for turns that Claude
*  Code started by itself. DSH stores them as user messages, so the client
*  needs the same texts to keep them out of the prompt history. */
/** A turn Claude Code started by itself. The CLI does not pass on the text
*  that started it, so this says where it came from and nothing more. */
const FOREIGN_TURN_LABEL = "Claude Code started this turn itself, most often to answer a message from another Claude session.";
const TASK_REACTION_LABEL = "A background task finished after the last turn; Claude Code is reacting to it.";
const REATTACHED_TURN_LABEL = "DSH restarted while Claude Code was working; this turn shows the rest of its work.";
/** The answer of a turn whose inputs Claude already has: nothing is sent.
*  An answer, not a label: the Host draws a turn with an empty answer blank. */
const ALREADY_SENT_TO_CLAUDE = "_Claude Code already has this input; its work is shown in an earlier turn._";
/** The labels above: never a prompt the owner typed. */
const SUPERVISOR_TURN_LABELS = /* @__PURE__ */ new Set([
	FOREIGN_TURN_LABEL,
	TASK_REACTION_LABEL,
	REATTACHED_TURN_LABEL
]);
//#endregion
//#region src/async-queue.ts
var AsyncQueueClosedError = class extends Error {
	constructor() {
		super("Async queue is closed");
		this.name = "AsyncQueueClosedError";
	}
};
var AsyncQueue = class {
	#values = [];
	#pending = [];
	#closed = false;
	#failure;
	get closed() {
		return this.#closed;
	}
	/** Whether a value waiting in the queue matches. */
	queued(match) {
		return this.#values.some(match);
	}
	push(value) {
		if (this.#closed) throw new AsyncQueueClosedError();
		const waiter = this.#pending.shift();
		if (waiter !== void 0) waiter.resolve({
			value,
			done: false
		});
		else this.#values.push(value);
	}
	close() {
		if (this.#closed) return;
		this.#closed = true;
		for (const waiter of this.#pending.splice(0)) waiter.resolve({
			value: void 0,
			done: true
		});
	}
	fail(error) {
		if (this.#closed) return;
		this.#closed = true;
		this.#failure = error;
		for (const waiter of this.#pending.splice(0)) waiter.reject(error);
	}
	discard(error) {
		this.#values.splice(0);
		if (this.#closed) return;
		this.#closed = true;
		if (error === void 0) {
			for (const waiter of this.#pending.splice(0)) waiter.resolve({
				value: void 0,
				done: true
			});
			return;
		}
		this.#failure = error;
		for (const waiter of this.#pending.splice(0)) waiter.resolve({
			value: void 0,
			done: true
		});
	}
	next() {
		const value = this.#values.shift();
		if (value !== void 0) return Promise.resolve({
			value,
			done: false
		});
		if (this.#closed) return this.#failure === void 0 ? Promise.resolve({
			value: void 0,
			done: true
		}) : Promise.reject(this.#failure);
		return new Promise((resolve, reject) => {
			this.#pending.push({
				resolve,
				reject
			});
		});
	}
	return() {
		this.close();
		return Promise.resolve({
			value: void 0,
			done: true
		});
	}
	[Symbol.asyncIterator]() {
		return this;
	}
};
//#endregion
//#region src/workflow-transcripts.ts
/**
* Read the transcripts Claude Code writes for the agents of a Workflow run.
*
* The CLI streams a Workflow run only as one task with a progress list; the
* agents' own messages never reach the SDK stream. Each agent's transcript is
* on disk, one JSON line per message:
*
*   <config>/projects/<project>/<session>/subagents/workflows/wf_<run>/agent-<agentId>.jsonl
*
* This reader finds an agent's file by its id and hands back the lines added
* since the last read. The layout is the CLI's and not documented; it was read
* off CLI 2.1.337 (2026-12-07). If it changes, the reader finds no file and
* the Workflow card still shows the run as before.
*/
/** One read takes at most this much of a file; the rest comes next time. */
const MAX_READ_BYTES = 524288;
var WorkflowTranscripts = class {
	#configDir;
	#sessionDirs = /* @__PURE__ */ new Map();
	#files = /* @__PURE__ */ new Map();
	constructor(configDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")) {
		this.#configDir = configDir;
	}
	/** The lines each agent added since the last call, parsed. An agent whose
	*  file is not there yet is left out. */
	async read(claudeSessionId, agentIds) {
		const out = /* @__PURE__ */ new Map();
		const missing = agentIds.filter((id) => !this.#files.has(id));
		if (missing.length > 0) await this.#locate(claudeSessionId, missing);
		for (const agentId of agentIds) {
			const file = this.#files.get(agentId);
			if (file === void 0) continue;
			const lines = await readNewLines(file).catch(() => []);
			if (lines.length > 0) out.set(agentId, lines);
		}
		return out;
	}
	/** Forget the agents of a run that ended. */
	forget(agentIds) {
		for (const agentId of agentIds) this.#files.delete(agentId);
	}
	async #locate(claudeSessionId, agentIds) {
		const workflows = await this.#workflowsDir(claudeSessionId);
		if (workflows === void 0) return;
		const runs = await readdir(workflows).catch(() => []);
		const wanted = new Set(agentIds);
		for (const run of runs) {
			if (!run.startsWith("wf_")) continue;
			const names = await readdir(join(workflows, run)).catch(() => []);
			for (const name of names) {
				const match = /^agent-(.+)\.jsonl$/u.exec(name);
				if (match === null || !wanted.has(match[1])) continue;
				this.#files.set(match[1], {
					path: join(workflows, run, name),
					offset: 0
				});
				wanted.delete(match[1]);
			}
			if (wanted.size === 0) return;
		}
	}
	/** The session's folder is named by the session id under a folder named
	*  after the working directory; the session id alone finds it. */
	async #workflowsDir(claudeSessionId) {
		const known = this.#sessionDirs.get(claudeSessionId);
		if (known !== void 0) return join(known, "subagents", "workflows");
		const projects = join(this.#configDir, "projects");
		for (const project of await readdir(projects).catch(() => [])) {
			const dir = join(projects, project, claudeSessionId);
			if (!await stat(join(dir, "subagents", "workflows")).then((info) => info.isDirectory(), () => false)) continue;
			this.#sessionDirs.set(claudeSessionId, dir);
			return join(dir, "subagents", "workflows");
		}
	}
};
async function readNewLines(file) {
	const handle = await open(file.path, "r");
	try {
		const { size } = await handle.stat();
		if (size <= file.offset) return [];
		const length = Math.min(size - file.offset, MAX_READ_BYTES);
		const buffer = Buffer.alloc(length);
		const { bytesRead } = await handle.read(buffer, 0, length, file.offset);
		const end = buffer.lastIndexOf(10, bytesRead - 1);
		if (end === -1) {
			if (bytesRead < MAX_READ_BYTES) return [];
			file.offset += bytesRead;
			return [];
		}
		file.offset += end + 1;
		const text = buffer.subarray(0, end).toString("utf8");
		const lines = [];
		for (const line of text.split("\n")) {
			if (line.trim().length === 0) continue;
			try {
				lines.push(JSON.parse(line));
			} catch {}
		}
		return lines;
	} finally {
		await handle.close();
	}
}
//#endregion
//#region src/plan-feedback.ts
const MAX_NOTES = 30;
const MAX_NOTE_CHARS = 2e3;
const MAX_QUOTE_CHARS = 1e3;
var PlanFeedbackError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "PlanFeedbackError";
		this.code = code;
	}
};
/** Validate and bound one submission's notes. */
function planNotesOf(value) {
	if (!Array.isArray(value) || value.length === 0 || value.length > MAX_NOTES) throw new PlanFeedbackError("invalid-request", "The review notes are invalid.");
	return value.map((item) => {
		const note = item !== null && typeof item === "object" ? item : void 0;
		const text = typeof note?.text === "string" ? note.text.trim() : "";
		if (text.length === 0 || text.length > MAX_NOTE_CHARS) throw new PlanFeedbackError("invalid-request", "A review note is empty or too long.");
		const quote = typeof note?.quote === "string" ? note.quote.trim().slice(0, MAX_QUOTE_CHARS) : "";
		return quote.length === 0 ? { text } : {
			quote,
			text
		};
	});
}
/** The notes as the reviewer wrote them, for the transcript: the quoted
*  passage then what they said about it, one note after another. */
function planNotesText(notes) {
	return notes.map((note) => note.quote === void 0 ? note.text : `${note.quote.split("\n").map((line) => `> ${line}`).join("\n")}\n${note.text}`).join("\n\n");
}
/** What Claude is told when the reviewer asks for changes.
*
*  Addressed to Claude rather than logged at it: a rejection it cannot act on
*  is the thing this whole path exists to replace. The quotes are fenced as
*  block quotes so a passage containing its own Markdown cannot be mistaken
*  for the reviewer's instruction. */
function planFeedbackMessage(notes) {
	return [
		"The user reviewed the plan in DeepSeek Harness and asked for changes rather than approving or rejecting it.",
		"",
		notes.map((note) => note.quote === void 0 ? note.text : `On this part of the plan:\n${note.quote.split("\n").map((line) => `> ${line}`).join("\n")}\n\n${note.text}`).join("\n\n---\n\n"),
		"",
		"Revise the plan accordingly and propose it again."
	].join("\n");
}
/** The seam between the panel's "send for changes" and the permission bridge
*  waiting on that plan's approval.
*
*  The approval promise lives inside the bridge and cannot be resolved from
*  outside, so the bridge races it against this gate instead: whichever
*  answers first decides, and the loser is aborted. One waiter per tool use —
*  a plan is approved once. */
var PlanFeedbackGate = class {
	#waiting = /* @__PURE__ */ new Map();
	/** Notes for the plan under `toolUseId`, or undefined when the wait is
	*  abandoned because the approval surface answered first. */
	wait(toolUseId, signal) {
		return new Promise((resolve) => {
			const settle = (notes) => {
				if (this.#waiting.get(toolUseId) === deliver) this.#waiting.delete(toolUseId);
				signal.removeEventListener("abort", onAbort);
				resolve(notes);
			};
			const deliver = (notes) => {
				settle(notes);
			};
			const onAbort = () => {
				settle(void 0);
			};
			if (signal.aborted) {
				resolve(void 0);
				return;
			}
			signal.addEventListener("abort", onAbort, { once: true });
			this.#waiting.set(toolUseId, deliver);
		});
	}
	/** Hand notes to a waiting plan approval. False when nothing is waiting —
	*  the plan was already decided, or never existed. */
	submit(toolUseId, notes) {
		const deliver = this.#waiting.get(toolUseId);
		if (deliver === void 0) return false;
		deliver(notes);
		return true;
	}
	/** Whether a plan is currently open for review. */
	pending(toolUseId) {
		return this.#waiting.has(toolUseId);
	}
};
//#endregion
//#region src/permission.ts
/** The answers of a permission question that offers a lasting grant. */
const ALLOW_ONCE = "Allow once";
const REJECT = "Reject";
/** What one "always" answer would allow, in Claude Code's own rule syntax.
*  Undefined when Claude Code suggested nothing a user could read. */
function alwaysRuleText(suggestions) {
	const parts = [];
	for (const update of suggestions ?? []) if (update.type === "addRules" && update.behavior === "allow") for (const rule of update.rules) parts.push(rule.ruleContent === void 0 ? rule.toolName : `${rule.toolName}(${rule.ruleContent})`);
	else if (update.type === "addDirectories") parts.push(...update.directories);
	else if (update.type === "setMode") parts.push(`${update.mode} mode`);
	return parts.length === 0 ? void 0 : parts.join(", ");
}
/** The scope an approval question must state: the rule an "always" answer
*  grants, then the call being decided. */
function scopeDetail(rule, input) {
	const call = safeDetail(input);
	return boundText(call === void 0 ? `Rule: ${rule}` : `Rule: ${rule}\nInput: ${call}`, MAX_REASON_CHARS);
}
/** Where Claude Code writes the grant: the session only, or a settings file. */
function alwaysScope(suggestions) {
	const destinations = new Set(suggestions.map((update) => update.destination));
	return destinations.size === 1 && destinations.has("session") ? "for this session" : "in this project";
}
function rejectAlwaysMessage(suggestions) {
	const rule = alwaysRuleText(suggestions);
	return `The user rejected this action in DeepSeek Harness and chose not to be asked again${rule === void 0 ? "" : ` for ${rule}`}. Do not retry it or ask for it again in this session.`;
}
function denialMessage(outcome) {
	switch (outcome) {
		case "rejected": return "The user rejected this action in DeepSeek Harness.";
		case "cancelled": return "The permission request was cancelled in DeepSeek Harness.";
		case "unavailable": return "No DeepSeek Harness approval surface was available; the action was denied.";
		case "allowed-once": return "";
	}
}
/** Claude leaving plan mode is not an ordinary tool call: its argument is the
*  plan, written for the user, and the approval that follows is the user
*  agreeing to it. Everything else reads better as a prompt plus its input. */
const PLAN_TOOL = "ExitPlanMode";
const MAX_REASON_CHARS = 1200;
/** What the approval dialog says instead of the plan.
*
*  A plan is written to be read at length, and the approval dialog is a
*  cramped modal that renders its reason as plain text: pasting the plan there
*  turned a document into an unreadable wall. The decision stays with the Host
*  — this is still an ordinary tool approval — and the plan itself is drawn by
*  the plugin's own panel, where Markdown and the reader's chosen prose
*  palette both apply. The dialog only has to say what is being decided and
*  where to read it. */
const PLAN_APPROVAL_PROMPT = "Claude proposed a plan. Read it in the Plan panel, then approve or reject here.";
/** The plan an `ExitPlanMode` call carries, if it carries one.
*
*  Travels to the client on the permission activity's `text` field: `summary`
*  is capped at 1k and `detail` at 4k, both of which truncate a real plan,
*  while `text` holds 64k. Only `kind: 'text'` activities are drawn as prose
*  by the transcript, so a plan riding a `kind: 'permission'` record reaches
*  the panel without being painted twice. */
function planText(toolName, input) {
	if (toolName !== PLAN_TOOL) return void 0;
	return typeof input.plan === "string" && input.plan.length > 0 ? input.plan : void 0;
}
/** The session's approval-policy override, or undefined when it never switched.
*
*  The same fold the approval service does — the last `approval/policy` event
*  wins, because replaying the log IS the state. Read here rather than
*  imported so this package keeps its runtime surface to the Host services it
*  is actually handed. */
function approvalPolicyOf(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event?.type !== "approval/policy") continue;
		const policy = event.data.policy;
		return typeof policy === "string" ? policy : void 0;
	}
}
/** The policy that answers every request with `rejected` before reaching an
*  answerer, so no approval surface is ever shown. DSH writes it alongside
*  `sandbox/mode: danger-full-access` — Full access means "stop asking". */
const SILENT_POLICY = "never";
const ASKING_POLICY = "ask";
function permissionReason(toolName, input, options) {
	if (planText(toolName, input) !== void 0) return PLAN_APPROVAL_PROMPT;
	const title = options.title ?? options.description;
	const reason = options.decisionReason?.trim();
	const prompt = title === void 0 ? reason ?? `Claude Code wants to use ${toolName}.` : reason === void 0 || reason === title ? title : `${title}\n${reason}`;
	const detail = safeDetail(input);
	return boundText(detail === void 0 ? prompt : `${prompt}\nInput: ${detail}`, MAX_REASON_CHARS);
}
function mapApprovalOutcome(outcome, input, toolUseID, suggestions) {
	if (outcome === "rejected-always") return {
		behavior: "deny",
		message: rejectAlwaysMessage(suggestions),
		toolUseID,
		decisionClassification: "user_reject"
	};
	if (outcome === "allowed-always") return {
		behavior: "allow",
		updatedInput: input,
		...suggestions === void 0 || suggestions.length === 0 ? {} : { updatedPermissions: suggestions },
		toolUseID,
		decisionClassification: "user_permanent"
	};
	if (outcome === "allowed-once") return {
		behavior: "allow",
		updatedInput: input,
		toolUseID,
		decisionClassification: "user_temporary"
	};
	return {
		behavior: "deny",
		message: denialMessage(outcome),
		toolUseID,
		decisionClassification: "user_reject"
	};
}
/** Hooks that turn an auto-mode block into a question for the user.
*
*  A classifier block is a denial Claude Code resolves on its own:
*  `canUseTool` never runs, so no DSH dialog appears. The CLI lets the user
*  approve it afterwards from `/permissions` (Recently denied → retry); DSH
*  has no such surface. So every block tells Claude it may retry, and the
*  retry of that exact call is forced to `ask`, which reaches `canUseTool`
*  and the ordinary DSH approval. The user still decides; a rejection there
*  reaches Claude as one. */
function createAutoModeEscalation() {
	const blocked = /* @__PURE__ */ new Map();
	const key = (toolName, input) => `${toolName}\n${JSON.stringify(input)}`;
	return {
		PermissionDenied: [{ hooks: [async (input) => {
			if (input.hook_event_name !== "PermissionDenied") return {};
			blocked.set(key(input.tool_name, input.tool_input), input.reason);
			return { hookSpecificOutput: {
				hookEventName: "PermissionDenied",
				retry: true
			} };
		}] }],
		PreToolUse: [{ hooks: [async (input) => {
			if (input.hook_event_name !== "PreToolUse") return {};
			const callKey = key(input.tool_name, input.tool_input);
			const reason = blocked.get(callKey);
			if (reason === void 0) return {};
			blocked.delete(callKey);
			return { hookSpecificOutput: {
				hookEventName: "PreToolUse",
				permissionDecision: "ask",
				permissionDecisionReason: `Auto mode blocked this action${reason.trim() === "" ? "" : ` (${reason.trim()})`}. Approve to run it anyway.`
			} };
		}] }]
	};
}
function createPermissionBridge(approval, activeContext, userQuestion, planFeedback, questions) {
	return async (toolName, input, options) => {
		if (toolName === "AskUserQuestion") return userQuestion === void 0 ? {
			behavior: "deny",
			message: "DeepSeek Harness user questions are unavailable; the question was cancelled.",
			toolUseID: options.toolUseID,
			decisionClassification: "user_reject"
		} : userQuestion(input, options);
		const active = await activeContext();
		if (active === void 0) return {
			behavior: "deny",
			message: "No active DeepSeek Harness turn owns this Claude Code action.",
			toolUseID: options.toolUseID,
			decisionClassification: "user_reject"
		};
		active.markActivity?.();
		const reason = permissionReason(toolName, input, options);
		const plan = planText(toolName, input);
		const session = active.agent.session;
		let silenced = false;
		try {
			await active.appendActivity({
				kind: "permission",
				phase: "started",
				toolUseId: options.toolUseID,
				toolName,
				title: options.displayName ?? toolName,
				summary: options.title ?? options.description ?? reason,
				detail: input,
				...plan === void 0 ? {} : { text: plan }
			});
			const userDecides = plan !== void 0;
			silenced = userDecides && approvalPolicyOf(session.snapshotEvents()) === SILENT_POLICY;
			if (silenced) session.append("approval/policy", { policy: ASKING_POLICY });
			const alreadyFullAccess = !userDecides && await active.hasFullAccess?.() === true;
			const revision = new AbortController();
			const notes = plan === void 0 || planFeedback === void 0 ? void 0 : planFeedback.wait(options.toolUseID, AbortSignal.any([options.signal, revision.signal]));
			const decided = new AbortController();
			const rule = plan === void 0 && questions !== void 0 ? alwaysRuleText(options.suggestions) : void 0;
			const asked = alreadyFullAccess ? Promise.resolve("allowed-once") : rule !== void 0 ? askWithAlways(questions, active.agent, reason, `Always allow ${rule} ${alwaysScope(options.suggestions)}`, `Always reject ${rule}`, scopeDetail(rule, input), options.signal) : approval.request({
				agent: active.agent,
				toolName,
				reason,
				signal: notes === void 0 ? options.signal : AbortSignal.any([options.signal, decided.signal])
			});
			const answer = notes === void 0 ? { outcome: await asked } : await Promise.race([asked.then((outcome) => {
				revision.abort();
				return { outcome };
			}), notes.then((value) => value === void 0 ? void 0 : { revisions: value })]).then(async (first) => {
				if (first !== void 0 && "revisions" in first) decided.abort();
				return first ?? { outcome: await asked };
			});
			if ("revisions" in answer) {
				const message = planFeedbackMessage(answer.revisions);
				active.recordDenial?.(options.toolUseID);
				await active.appendActivity({
					kind: "permission",
					phase: "denied",
					toolUseId: options.toolUseID,
					toolName,
					title: options.displayName ?? toolName,
					summary: "Sent back for changes in DeepSeek Harness",
					text: message
				});
				await active.appendActivity({
					kind: "steering",
					phase: "completed",
					title: PLAN_FEEDBACK_TITLE,
					summary: planNotesText(answer.revisions)
				});
				return {
					behavior: "deny",
					message,
					toolUseID: options.toolUseID,
					decisionClassification: "user_reject"
				};
			}
			const outcome = answer.outcome;
			const fullAccess = alreadyFullAccess || !userDecides && await active.hasFullAccess?.() === true;
			const effectiveOutcome = fullAccess ? "allowed-once" : outcome;
			const result = mapApprovalOutcome(effectiveOutcome, input, options.toolUseID, options.suggestions);
			if (result.behavior === "deny") active.recordDenial?.(options.toolUseID);
			const allowed = effectiveOutcome === "allowed-once" || effectiveOutcome === "allowed-always";
			await active.appendActivity({
				kind: "permission",
				phase: allowed ? "completed" : "denied",
				toolUseId: options.toolUseID,
				toolName,
				title: options.displayName ?? toolName,
				summary: fullAccess ? "Allowed by Full access in DeepSeek Harness" : effectiveOutcome === "allowed-always" ? `Always allowed in DeepSeek Harness · ${alwaysRuleText(options.suggestions) ?? toolName}` : effectiveOutcome === "allowed-once" ? "Allowed once in DeepSeek Harness" : effectiveOutcome === "rejected-always" ? `Always rejected in DeepSeek Harness · ${alwaysRuleText(options.suggestions) ?? toolName}` : denialMessage(effectiveOutcome)
			});
			return result;
		} catch (error) {
			const message = options.signal.aborted ? "The permission request was cancelled in DeepSeek Harness." : "DeepSeek Harness could not record or answer the permission request; the action was denied.";
			try {
				await active.appendActivity({
					kind: "permission",
					phase: "failed",
					toolUseId: options.toolUseID,
					toolName,
					title: options.displayName ?? toolName,
					summary: message,
					isError: true,
					detail: error
				});
			} catch {}
			return {
				behavior: "deny",
				message,
				toolUseID: options.toolUseID,
				decisionClassification: "user_reject"
			};
		} finally {
			try {
				if (silenced) session.append("approval/policy", { policy: SILENT_POLICY });
			} catch {}
		}
	};
}
/** The approval intent shape the host accepts. DSH 0.3.0 pairs the lasting
*  answers behind a remember toggle (`remember: { approve, reject }`, four
*  options); earlier hosts take one lasting grant (`always`, three options).
*  Each host rejects the other shape with BAD_INTENT before it shows a card,
*  so the first refusal settles the shape for this process. Drop `always`
*  once no installed host predates 0.3.0. */
let approvalShape = "remember";
function permissionQuestion(shape, reason, always, rejectAlways, detail) {
	return shape === "remember" ? {
		id: "permission",
		header: "Permission",
		question: reason,
		detail,
		options: [
			{ label: ALLOW_ONCE },
			{ label: REJECT },
			{ label: always },
			{ label: rejectAlways }
		],
		intent: {
			kind: "approval",
			approve: ALLOW_ONCE,
			reject: REJECT,
			remember: {
				approve: always,
				reject: rejectAlways
			}
		}
	} : {
		id: "permission",
		header: "Permission",
		question: reason,
		detail,
		options: [
			{ label: ALLOW_ONCE },
			{ label: always },
			{ label: REJECT }
		],
		intent: {
			kind: "approval",
			approve: ALLOW_ONCE,
			reject: REJECT,
			always
		}
	};
}
function isShapeRefusal(error) {
	return typeof error === "object" && error !== null && error.code === "BAD_INTENT";
}
/** Ask a permission as a DSH question whose answers include a lasting grant.
*  The `approval` intent lets a capable UI draw it as an approval card;
*  others show the answers as options. Any answer other than the grants is a
*  rejection, and a withdrawn question is a cancellation. */
async function askWithAlways(questions, agent, reason, always, rejectAlways, detail, signal) {
	const ask = (shape) => questions.ask({
		agent,
		signal,
		questions: [permissionQuestion(shape, reason, always, rejectAlways, detail)]
	});
	let response;
	try {
		try {
			response = await ask(approvalShape);
		} catch (error) {
			if (signal.aborted || !isShapeRefusal(error)) throw error;
			const other = approvalShape === "remember" ? "always" : "remember";
			response = await ask(other);
			approvalShape = other;
		}
	} catch (error) {
		if (signal.aborted) return "cancelled";
		throw error;
	}
	const selected = response.answers.find((answer) => answer.id === "permission")?.selected ?? [];
	if (selected.includes(always)) return "allowed-always";
	if (selected.includes(ALLOW_ONCE)) return "allowed-once";
	if (selected.includes(rejectAlways)) return "rejected-always";
	return "rejected";
}
//#endregion
//#region src/user-question.ts
const FAILURE_MESSAGE = "DeepSeek Harness could not collect an answer; the question was cancelled.";
const INVALID_MESSAGE = "Claude Code sent an invalid user-question request; the question was cancelled.";
function failureMessage(error) {
	const code = error !== null && typeof error === "object" && "code" in error ? error.code : void 0;
	return typeof code === "string" && /^[A-Z][A-Z0-9_]*$/.test(code) ? `${FAILURE_MESSAGE} (${code})` : FAILURE_MESSAGE;
}
function deny(message, toolUseID) {
	return {
		behavior: "deny",
		message,
		toolUseID,
		decisionClassification: "user_reject"
	};
}
function optionalText(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
function parseQuestions(input, toolUseID) {
	if (!Array.isArray(input.questions) || input.questions.length === 0 || input.questions.length > 20) return void 0;
	const seen = /* @__PURE__ */ new Set();
	const questions = [];
	for (const [index, value] of input.questions.entries()) {
		if (value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
		const item = value;
		if (typeof item.question !== "string" || item.question.length === 0 || seen.has(item.question)) return void 0;
		seen.add(item.question);
		if (item.options !== void 0 && !Array.isArray(item.options)) return void 0;
		const options = (item.options ?? []).map((option) => {
			if (option === null || typeof option !== "object" || Array.isArray(option)) return void 0;
			const record = option;
			if (typeof record.label !== "string" || record.label.length === 0) return void 0;
			const description = optionalText(record.description);
			return {
				label: record.label,
				...description === void 0 ? {} : { description }
			};
		});
		if (options.some((option) => option === void 0)) return void 0;
		const header = optionalText(item.header);
		questions.push({
			id: `${toolUseID}:${index}`,
			question: item.question,
			...header === void 0 ? {} : { header },
			options,
			multiSelect: item.multiSelect === true
		});
	}
	return questions;
}
function answerText(answer, multiSelect) {
	if (answer === void 0) return "";
	const custom = optionalText(answer.custom);
	if (!multiSelect && custom !== void 0) return custom;
	return [...answer.selected, ...custom === void 0 ? [] : [custom]].join(", ");
}
function createUserQuestionBridge(userQuestions, activeContext) {
	return async (input, options) => {
		const active = await activeContext();
		if (active === void 0) return deny("No active DeepSeek Harness turn owns this Claude Code question.", options.toolUseID);
		const questions = parseQuestions(input, options.toolUseID);
		if (questions === void 0) return deny(INVALID_MESSAGE, options.toolUseID);
		active.markActivity?.();
		try {
			await active.appendActivity({
				kind: "question",
				phase: "started",
				toolUseId: options.toolUseID,
				toolName: "AskUserQuestion",
				title: "Claude asked a question",
				summary: questions.length === 1 ? questions[0].question : `Claude asked ${questions.length} questions`
			});
			const response = await userQuestions.ask({
				questions,
				agent: active.agent,
				signal: options.signal
			});
			const answersById = new Map(response.answers.map((answer) => [answer.id, answer]));
			const answers = Object.fromEntries(questions.map((question) => [question.question, answerText(answersById.get(question.id), question.multiSelect === true)]));
			const chosen = questions.map((question) => answerText(answersById.get(question.id), question.multiSelect === true)).filter((text) => text.length > 0);
			await active.appendActivity({
				kind: "question",
				phase: "completed",
				toolUseId: options.toolUseID,
				toolName: "AskUserQuestion",
				title: "Claude asked a question",
				summary: chosen.length === 0 ? "Answered in DeepSeek Harness" : `Answered in DeepSeek Harness · ${chosen.join(" / ")}`,
				detail: { answers }
			});
			return {
				behavior: "allow",
				updatedInput: {
					...input,
					answers
				},
				toolUseID: options.toolUseID,
				decisionClassification: "user_temporary"
			};
		} catch (error) {
			const message = failureMessage(error);
			try {
				await active.appendActivity({
					kind: "question",
					phase: "failed",
					toolUseId: options.toolUseID,
					toolName: "AskUserQuestion",
					title: "Claude asked a question",
					summary: message,
					isError: true
				});
			} catch {}
			return deny(message, options.toolUseID);
		}
	};
}
//#endregion
//#region src/sdk-messages.ts
function record$19(value) {
	return value !== null && typeof value === "object" ? value : void 0;
}
function string$3(value) {
	return typeof value === "string" ? value : void 0;
}
function finiteNumber(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function taskUsageOf(usage) {
	if (usage === void 0) return void 0;
	const normalized = {};
	if (typeof usage.total_tokens === "number") normalized.totalTokens = usage.total_tokens;
	if (typeof usage.tool_uses === "number") normalized.toolUses = usage.tool_uses;
	if (typeof usage.duration_ms === "number") normalized.durationMs = usage.duration_ms;
	return Object.keys(normalized).length === 0 ? void 0 : normalized;
}
/** Read one Anthropic `usage` envelope. Shared by the per-call sample on an
*  assistant message and the turn total on a result message. */
function usageOf(usage) {
	const normalized = {};
	if (usage === void 0) return normalized;
	if (typeof usage.input_tokens === "number") normalized.inputTokens = usage.input_tokens;
	if (typeof usage.output_tokens === "number") normalized.outputTokens = usage.output_tokens;
	if (typeof usage.cache_read_input_tokens === "number") normalized.cacheReadTokens = usage.cache_read_input_tokens;
	if (typeof usage.cache_creation_input_tokens === "number") normalized.cacheCreationTokens = usage.cache_creation_input_tokens;
	return normalized;
}
function hasUsageCounts(usage) {
	return usage.inputTokens !== void 0 || usage.outputTokens !== void 0 || usage.cacheReadTokens !== void 0 || usage.cacheCreationTokens !== void 0;
}
function resultUsage(message) {
	const normalized = usageOf(record$19(message.usage));
	if (typeof message.total_cost_usd === "number") normalized.cumulativeCostUsd = message.total_cost_usd;
	return normalized;
}
function normalizeAssistant(message) {
	const envelope = record$19(message.message);
	const content = envelope?.content;
	if (!Array.isArray(content)) return [{
		kind: "protocol-error",
		title: "Malformed Claude assistant message",
		detail: message
	}];
	const parentToolUseId = string$3(message.parent_tool_use_id);
	const messageId = string$3(envelope?.id);
	const normalized = [];
	for (const item of content) {
		const block = record$19(item);
		if (block === void 0) continue;
		if (block.type === "text") {
			const text = string$3(block.text);
			if (text !== void 0 && text.length > 0) normalized.push({
				kind: "assistant-text",
				text,
				...parentToolUseId === void 0 ? {} : { parentToolUseId }
			});
		} else if (block.type === "thinking") {
			const text = string$3(block.thinking);
			if (text !== void 0 && text.length > 0) normalized.push({
				kind: "thinking",
				text,
				phase: "completed",
				...parentToolUseId === void 0 ? {} : { parentToolUseId }
			});
		} else if (block.type === "tool_use") {
			const toolUseId = string$3(block.id);
			const toolName = string$3(block.name);
			if (toolUseId !== void 0 && toolName !== void 0) normalized.push({
				kind: "tool-call",
				toolUseId,
				toolName,
				input: block.input,
				...parentToolUseId === void 0 ? {} : { parentToolUseId },
				...messageId === void 0 ? {} : { messageId }
			});
		}
	}
	const usage = usageOf(record$19(envelope?.usage));
	if (hasUsageCounts(usage)) normalized.push({
		kind: "request-usage",
		usage,
		...parentToolUseId === void 0 ? {} : { parentToolUseId }
	});
	return normalized;
}
/** The line a Stop hook adds when its next reply replaces the refused one.
*  Only this mark retracts the refused reply: guessing it from the wording
*  failed both ways in review, and a wrong guess deletes the reply. Without
*  the mark the reply stays, and the next reply is drawn after it. The
*  owner's reply_language_guard hook adds it to its three rewrite verdicts. */
const REPLACE_REPLY_MARK = "[dsh-claude replace-reply]";
function asksForRewrite(feedback) {
	return feedback.split(/\r?\n/).some((line) => line.trim() === REPLACE_REPLY_MARK);
}
function normalizeUser(message) {
	if (message.isReplay === true) return [];
	const content = record$19(message.message)?.content;
	if (typeof content === "string") return [];
	if (!Array.isArray(content)) return [{
		kind: "protocol-error",
		title: "Malformed Claude user message",
		detail: message
	}];
	const parentToolUseId = string$3(message.parent_tool_use_id);
	const normalized = [];
	for (const item of content) {
		const block = record$19(item);
		if (block?.type === "text" && parentToolUseId === void 0 && typeof block.text === "string" && block.text.startsWith("Stop hook feedback:")) {
			normalized.push({
				kind: "stop-refused",
				rewrite: asksForRewrite(block.text)
			});
			continue;
		}
		if (block?.type !== "tool_result") continue;
		const toolUseId = string$3(block.tool_use_id);
		if (toolUseId === void 0) continue;
		normalized.push({
			kind: "tool-result",
			toolUseId,
			output: message.tool_use_result ?? block.content,
			...message.tool_use_result === void 0 ? {} : { content: block.content },
			isError: block.is_error === true,
			...parentToolUseId === void 0 ? {} : { parentToolUseId }
		});
	}
	return normalized;
}
function normalizeSystem(message) {
	const subtype = string$3(message.subtype);
	if (subtype === "init") {
		const sessionId = string$3(message.session_id);
		const cliVersion = string$3(message.claude_code_version);
		const cwd = string$3(message.cwd);
		const model = string$3(message.model);
		return sessionId !== void 0 && cliVersion !== void 0 && cwd !== void 0 ? [{
			kind: "init",
			sessionId,
			cliVersion,
			cwd,
			namesPrompts: Array.isArray(message.capabilities) && message.capabilities.includes("msg_lifecycle_v1"),
			...model === void 0 ? {} : { model }
		}] : [{
			kind: "protocol-error",
			title: "Malformed Claude initialization message",
			detail: message
		}];
	}
	if (subtype === "status") {
		const status = message.status;
		if (status === null) return [{
			kind: "status",
			title: "Claude Code is ready"
		}];
		return [{
			kind: "status",
			title: `Claude Code ${String(status)}`,
			detail: message
		}];
	}
	if (subtype === "session_state_changed") return [{
		kind: "status",
		title: `Claude session ${String(message.state)}`
	}];
	if (subtype === "permission_denied") {
		const toolUseId = string$3(message.tool_use_id);
		const toolName = string$3(message.tool_name);
		if (toolUseId !== void 0 && toolName !== void 0) return [{
			kind: "permission-denied",
			toolUseId,
			toolName,
			summary: string$3(message.message) ?? "Claude Code denied the action"
		}];
	}
	if (subtype === "task_started") {
		const taskId = string$3(message.task_id);
		const description = string$3(message.description);
		const subagentType = string$3(message.subagent_type);
		const taskType = string$3(message.task_type);
		const taskToolUseId = string$3(message.tool_use_id);
		const workflowName = string$3(message.workflow_name);
		return [{
			kind: "subagent",
			title: description ?? taskId ?? "Claude subagent started",
			...workflowName === void 0 ? {} : { workflowName },
			phase: "started",
			detail: message,
			...taskId === void 0 ? {} : { taskId },
			...taskToolUseId === void 0 ? {} : { toolUseId: taskToolUseId },
			taskStatus: "running",
			...description === void 0 ? {} : { description },
			...subagentType === void 0 ? {} : { subagentType },
			...taskType === void 0 ? {} : { taskType },
			...message.skip_transcript === true ? { skipTranscript: true } : {},
			...typeof message.is_backgrounded === "boolean" ? { backgrounded: message.is_backgrounded } : {}
		}];
	}
	if (subtype === "task_progress") {
		const taskId = string$3(message.task_id);
		const description = string$3(message.description);
		const summary = string$3(message.summary);
		const taskToolUseId = string$3(message.tool_use_id);
		const subagentType = string$3(message.subagent_type);
		const lastToolName = string$3(message.last_tool_name);
		const usage = taskUsageOf(record$19(message.usage));
		const workflow = workflowProgressOf(message.workflow_progress);
		return [{
			kind: "subagent",
			title: summary ?? description ?? "Claude subagent update",
			phase: "updated",
			...workflow === void 0 ? {} : { workflow },
			detail: message,
			...taskId === void 0 ? {} : { taskId },
			...taskToolUseId === void 0 ? {} : { toolUseId: taskToolUseId },
			taskStatus: "running",
			...subagentType === void 0 ? {} : { subagentType },
			...lastToolName === void 0 ? {} : { lastToolName },
			...summary === void 0 ? {} : { summary },
			...usage === void 0 ? {} : { usage }
		}];
	}
	if (subtype === "task_updated") {
		const patch = record$19(message.patch);
		const status = string$3(patch?.status);
		const taskId = string$3(message.task_id);
		const taskToolUseId = string$3(message.tool_use_id);
		const description = string$3(patch?.description);
		const error = string$3(patch?.error);
		const taskStatus = status === void 0 ? void 0 : status === "killed" ? "killed" : status === "completed" ? "completed" : status === "failed" ? "failed" : "running";
		return [{
			kind: "subagent",
			title: description ?? "Claude subagent update",
			phase: status === "failed" || status === "killed" ? "failed" : status === "completed" ? "completed" : "updated",
			detail: message,
			...taskId === void 0 ? {} : { taskId },
			...taskToolUseId === void 0 ? {} : { toolUseId: taskToolUseId },
			...taskStatus === void 0 ? {} : { taskStatus },
			...description === void 0 ? {} : { description },
			...error === void 0 ? {} : { summary: error }
		}];
	}
	if (subtype === "task_notification") {
		const failed = message.status === "failed";
		const stopped = message.status === "stopped" || message.status === "cancelled";
		const taskId = string$3(message.task_id);
		const summary = string$3(message.summary);
		const taskToolUseId = string$3(message.tool_use_id);
		const taskStatus = failed ? "failed" : stopped ? "stopped" : "completed";
		const usage = taskUsageOf(record$19(message.usage));
		const outputFile = string$3(message.output_file);
		const workflow = workflowProgressOf(message.workflow_progress);
		return [{
			...workflow === void 0 ? {} : { workflow },
			kind: "subagent",
			title: summary ?? taskId ?? "Claude subagent finished",
			phase: failed || stopped ? "failed" : "completed",
			...outputFile === void 0 ? {} : { detail: outputFile },
			...taskId === void 0 ? {} : { taskId },
			...taskToolUseId === void 0 ? {} : { toolUseId: taskToolUseId },
			taskStatus,
			...summary === void 0 ? {} : { summary },
			...usage === void 0 ? {} : { usage },
			...outputFile === void 0 ? {} : { outputFile }
		}];
	}
	if (subtype === "background_tasks_changed") return [{
		kind: "background-tasks",
		tasks: (Array.isArray(message.tasks) ? message.tasks : []).flatMap((item) => {
			const entry = record$19(item);
			const taskId = string$3(entry?.task_id);
			const description = string$3(entry?.description);
			const taskType = string$3(entry?.task_type);
			if (taskId === void 0 || description === void 0) return [];
			return [{
				taskId,
				description,
				...taskType === void 0 ? {} : { taskType },
				...entry?.ambient === true ? { ambient: true } : {}
			}];
		})
	}];
	if (subtype === "api_retry") {
		const attempt = finiteNumber(message.attempt);
		const maxRetries = finiteNumber(message.max_retries);
		const status = finiteNumber(message.error_status);
		const summary = [attempt === void 0 ? void 0 : maxRetries === void 0 ? `attempt ${attempt}` : `attempt ${attempt} of ${maxRetries}`, status === void 0 ? string$3(message.error) : `HTTP ${status}`].filter((part) => part !== void 0).join(" · ");
		return [{
			kind: "warning",
			title: API_RETRY_TITLE,
			...summary === "" ? {} : { summary },
			detail: message
		}];
	}
	if (subtype === "compact_boundary") {
		const metadata = record$19(message.compact_metadata);
		const trigger = metadata?.trigger === "auto" || metadata?.trigger === "manual" ? metadata.trigger : void 0;
		const preTokens = finiteNumber(metadata?.pre_tokens);
		const postTokens = finiteNumber(metadata?.post_tokens);
		const durationMs = finiteNumber(metadata?.duration_ms);
		return [{
			kind: "compaction",
			...trigger === void 0 ? {} : { trigger },
			...preTokens === void 0 ? {} : { preTokens },
			...postTokens === void 0 ? {} : { postTokens },
			...durationMs === void 0 ? {} : { durationMs }
		}];
	}
	if (subtype === "informational" || subtype === "notification" || subtype === "local_command_output") return [{
		kind: message.level === "warning" ? "warning" : "status",
		title: string$3(message.content) ?? string$3(message.text) ?? "Claude Code notice",
		detail: message
	}];
	if (subtype !== void 0 && CLAUDE_PROGRESS_SUBTYPES.has(subtype)) return [{
		kind: "progress",
		subtype
	}];
	if (subtype?.startsWith("hook_") === true || subtype === "plugin_install") return [{
		kind: "status",
		title: claudeStatusTitle(subtype),
		detail: message
	}];
	if (subtype !== void 0) return [{
		kind: "status",
		title: claudeStatusTitle(subtype),
		detail: message
	}];
	return [];
}
const RESULT_ERROR_SUBTYPES = /* @__PURE__ */ new Set([
	"error_during_execution",
	"error_max_turns",
	"error_max_budget_usd",
	"error_max_structured_output_retries"
]);
function normalizeSdkMessage(message) {
	const value = message;
	if (value.type === "stream_event") {
		const event = record$19(value.event);
		const parentToolUseId = string$3(value.parent_tool_use_id);
		if (event?.type === "content_block_delta") {
			const delta = record$19(event.delta);
			if (delta?.type === "text_delta") {
				const text = string$3(delta.text);
				return text === void 0 ? [] : [{
					kind: "text-delta",
					text,
					...parentToolUseId === void 0 ? {} : { parentToolUseId }
				}];
			}
			if (delta?.type === "thinking_delta") {
				const text = string$3(delta.thinking);
				return text === void 0 ? [] : [{
					kind: "thinking",
					text,
					phase: "updated",
					...parentToolUseId === void 0 ? {} : { parentToolUseId }
				}];
			}
		}
		const scope = parentToolUseId === void 0 ? {} : { parentToolUseId };
		if (event?.type === "message_start") return [{
			kind: "request-timing",
			phase: "start",
			...scope
		}];
		if (event?.type === "content_block_start") {
			const blockType = string$3(record$19(event.content_block)?.type);
			return [{
				kind: "request-timing",
				phase: "token",
				...blockType === void 0 ? {} : { blockType },
				...scope
			}];
		}
		if (event?.type === "message_delta") {
			const usage = usageOf(record$19(event.usage));
			const timing = {
				kind: "request-timing",
				phase: "end",
				...usage.outputTokens === void 0 ? {} : { outputTokens: usage.outputTokens },
				...scope
			};
			return hasUsageCounts(usage) ? [{
				kind: "request-usage",
				usage,
				...scope
			}, timing] : [timing];
		}
		return [];
	}
	if (value.type === "assistant") return normalizeAssistant(value);
	if (value.type === "user") return normalizeUser(value);
	if (value.type === "system") return normalizeSystem(value);
	if (value.type === "result") {
		const sessionId = string$3(value.session_id);
		if (sessionId === void 0 || value.subtype !== "success" && !RESULT_ERROR_SUBTYPES.has(String(value.subtype))) return [{
			kind: "protocol-error",
			title: "Malformed Claude result message",
			detail: value
		}];
		const success = value.subtype === "success" && value.is_error !== true;
		const errors = Array.isArray(value.errors) ? value.errors.filter((item) => typeof item === "string") : void 0;
		const terminalReason = string$3(value.terminal_reason);
		const failureDetail = !success && typeof value.result === "string" && value.result.trim().length > 0 ? value.result : void 0;
		const userMessageUuid = string$3(value.user_message_uuid);
		const answeredPromptUuids = Array.isArray(value.user_message_uuids) ? value.user_message_uuids.filter((item) => typeof item === "string" && item.length > 0).slice(0, 64) : void 0;
		const queuedTurnCount = finiteNumber(value.queued_turn_count);
		const origin = string$3(record$19(value.origin)?.kind);
		const permissionDenials = Array.isArray(value.permission_denials) ? value.permission_denials.map((item) => record$19(item)).filter((item) => item !== void 0).map((item) => {
			const toolName = string$3(item.tool_name);
			const toolUseId = string$3(item.tool_use_id);
			return toolName === void 0 || toolUseId === void 0 ? void 0 : {
				toolName,
				toolUseId
			};
		}).filter((item) => item !== void 0).slice(0, 40) : void 0;
		return [{
			kind: "result",
			success,
			...success && typeof value.result === "string" ? { text: value.result } : {},
			...errors === void 0 ? {} : { errors },
			...failureDetail === void 0 ? {} : { failureDetail },
			...terminalReason === void 0 ? {} : { terminalReason },
			...permissionDenials === void 0 || permissionDenials.length === 0 ? {} : { permissionDenials },
			usage: resultUsage(value),
			sessionId,
			...userMessageUuid === void 0 ? {} : { userMessageUuid },
			...answeredPromptUuids === void 0 || answeredPromptUuids.length === 0 ? {} : { answeredPromptUuids },
			...queuedTurnCount === void 0 ? {} : { queuedTurnCount },
			...origin === void 0 ? {} : { origin }
		}];
	}
	if (value.type === "prompt_suggestion") {
		const text = string$3(value.suggestion)?.trim();
		return text === void 0 || text.length === 0 ? [] : [{
			kind: "prompt-suggestion",
			text
		}];
	}
	if (value.type === "auth_status") return [{
		kind: value.error === void 0 ? "status" : "warning",
		title: value.error === void 0 ? "Claude authentication status changed" : "Claude authentication failed",
		detail: value.error ?? value.output
	}];
	if (value.type === "rate_limit_event") {
		const status = string$3(record$19(value.rate_limit_info)?.status);
		return [{
			kind: "status",
			title: status !== void 0 && status !== "allowed" && status !== "allowed_warning" ? "Claude rate limit is blocking requests" : "Claude rate limit status changed",
			detail: value.rate_limit_info
		}];
	}
	if (value.type === "tool_progress") return [{
		kind: "progress",
		subtype: "tool_progress"
	}];
	if (value.type === "command_lifecycle") {
		const source = string$3(value.wakeup_source);
		const commandUuid = string$3(value.command_uuid);
		if (value.state === "started" && commandUuid !== void 0 && (source === "loop_wakeup" || source === "schedule_wakeup")) {
			const scheduledFor = finiteNumber(value.scheduled_for);
			return [{
				kind: "scheduled-turn",
				commandUuid,
				source,
				...scheduledFor === void 0 ? {} : { scheduledFor }
			}];
		}
		if (value.state === "started" && commandUuid !== void 0) return [{
			kind: "command-started",
			commandUuid
		}];
		if (commandUuid !== void 0 && [
			"completed",
			"cancelled",
			"discarded",
			"refused"
		].includes(String(value.state))) return [{
			kind: "command-ended",
			commandUuid
		}];
		return [{
			kind: "progress",
			subtype: "command_lifecycle"
		}];
	}
	const unknownType = String(value.type);
	return [{
		kind: "unknown",
		type: unknownType,
		title: `${CLAUDE_UNKNOWN_MESSAGE_PREFIX}${unknownType}`,
		detail: value
	}];
}
//#endregion
//#region src/native-steps.ts
/**
* Native steps (on by default since 2026-12-10; `DSH_CLAUDE_NATIVE_STEPS=0` turns them off): Claude's Bash, Read and Edit
* calls go through the DSH agent loop, so the Host writes one step per
* Claude model response, with its own reasoning, prose and tool cards.
*
* Claude Code still runs every tool itself. The adapter ends the step's
* stream with the calls as `tool-call` blocks; the loop then executes them
* through per-agent proxy tools (`bash`, `read`, `edit`) that only wait for
* Claude's own result of that call. The next `stream()` call of the same
* turn resumes the Claude output where the step stopped.
*
* Other tools (Agent, Task, Workflow, AskUserQuestion, MCP, ...) keep the
* NativeToolRows path.
*/
/** Set to `0` to turn native steps off. Read when a Claude agent mounts. */
const NATIVE_STEPS_ENV = "DSH_CLAUDE_NATIVE_STEPS";
function nativeStepsEnabled(env = process.env) {
	return env[NATIVE_STEPS_ENV] !== "0";
}
/** Claude tools whose calls become DSH tool calls: every tool the Host has
*  a card of its own for (HOST_TOOL_NAMES), except the to-do list, which the
*  plugin keeps in the Host's dock, plus frequent tools with no card and no
*  presentation mirror (a mirror of the same name would collide). A call of any other tool is written as a
*  Host row inside the step, and the prose before it moves from the live
*  block to a row above its card; with these as steps that prose stays where
*  it streamed (2026-12-10). */
const NATIVE_STEP_TOOLS = /* @__PURE__ */ new Set([
	"Bash",
	"Read",
	"Edit",
	"MultiEdit",
	"Write",
	"Grep",
	"Glob",
	"WebFetch",
	"WebSearch",
	"ToolSearch",
	"Skill",
	"Monitor",
	"TaskCreate",
	"TaskUpdate",
	"TaskList",
	"TaskGet"
]);
/** The description of every proxy tool. The adapter proxies a tool only when
*  the step's request declares it with this text: then the loop's ToolStep
*  holds the proxy, not the Host's own tool, and nothing runs twice. Claude
*  never sees it (Claude Code uses its own tool list). */
const PROXY_TOOL_DESCRIPTION = "dsh-claude proxy: returns the result of a call that Claude Code already ran.";
/** How long the pump waits for the next step after a step's calls were all
*  answered. The loop normally starts the next step within milliseconds; the
*  limit applies when it does not (a tool batch failed or ended the turn). */
const STEP_GATE_TIMEOUT_MS = 3e4;
/** Claude tool names the step request declares proxies for. */
function proxiedClaudeTools(tools) {
	const declared = new Set((tools ?? []).filter((tool) => tool.description === PROXY_TOOL_DESCRIPTION).map((tool) => tool.name));
	return new Set([...NATIVE_STEP_TOOLS].filter((name) => declared.has(hostToolName(name))));
}
/** Whether this request is the next step of a turn whose last step ended on
*  proxied calls: the history holds the assistant message with `callIds` and
*  a result for each. Input DSH claimed for the step may follow the results;
*  it was steered into the turn before the step began (steering.ts
*  `mountLateStepInputs`). */
function continuesStep(messages, callIds) {
	if (callIds.length === 0) return false;
	const wanted = new Set(callIds);
	let callsAt = -1;
	for (let index = messages.length - 1; index >= 0; index -= 1) {
		const message = messages[index];
		if (message.role !== "assistant") continue;
		if (message.content.some((block) => block.type === "tool-call" && wanted.has(block.id))) {
			callsAt = index;
			break;
		}
	}
	if (callsAt < 0) return false;
	const answered = /* @__PURE__ */ new Set();
	for (const message of messages.slice(callsAt + 1)) {
		if (message.role !== "tool") continue;
		const callId = message.source?.callId;
		if (typeof callId === "string") answered.add(callId);
	}
	return callIds.every((id) => answered.has(id));
}
/** The model-facing text of Claude's result, redacted and capped as the
*  Host rows write it (it goes to the session log). */
const proxyResultText = resultText;
function waiter() {
	let resolve = () => void 0;
	return {
		promise: new Promise((done) => {
			resolve = done;
		}),
		resolve
	};
}
/**
* The native-step state of one Claude turn. One instance per turn.
*
* `call` takes each root tool call; a proxied one is held until the model
* response ends (`endMessage`, a result, or a call of the next response),
* then all proxied calls of the response go out through `emit` as one step.
* Claude's results are kept per call; when every root call of the group has
* its answer, the waiting proxies get theirs. The open step then ends, so the
* step gate closes until the next one starts (`release`), and nothing is
* written into a step the Host has already ended.
*/
var NativeSteps = class {
	#proxied;
	#emit;
	/** Groups with calls still unanswered; the last one is the current response. */
	#groups = [];
	/** The flushed groups whose DSH step has not ended. The first is the open
	*  step; the Host runs the others after it, one by one. */
	#steps = [];
	#waiters = /* @__PURE__ */ new Map();
	/** Every call this turn sent through the DSH loop. A committed call leaves
	*  `#waiters` but is still drawn by the Host. */
	#drawn = /* @__PURE__ */ new Set();
	#gate;
	#settled;
	constructor(proxied, emit) {
		this.#proxied = proxied;
		this.#emit = emit;
	}
	/** Whether calls of `toolName` go through the DSH loop. */
	proxies(toolName) {
		return this.#settled === void 0 && this.#proxied.has(toolName);
	}
	/** Whether `toolUseId` is a call the DSH loop draws. */
	owns(toolUseId) {
		return toolUseId !== void 0 && this.#drawn.has(toolUseId);
	}
	/** Take one root tool call. Returns whether it is proxied: the caller then
	*  writes no Host row for it. */
	call(toolUseId, toolName, input, messageId) {
		const proxied = this.proxies(toolName);
		let group = this.#groups.at(-1);
		const nextResponse = group !== void 0 && messageId !== void 0 && group.messageId !== void 0 && group.messageId !== messageId;
		if (group !== void 0 && (nextResponse || proxied && group.flushed)) {
			this.#flush();
			group = void 0;
		}
		if (group === void 0) {
			group = {
				messageId,
				proxied: [],
				all: /* @__PURE__ */ new Set(),
				answered: /* @__PURE__ */ new Map(),
				flushed: false
			};
			this.#groups.push(group);
		}
		group.all.add(toolUseId);
		if (!proxied) return false;
		group.proxied.push({
			id: toolUseId,
			name: hostToolName(toolName),
			arguments: callArguments(input)
		});
		this.#waiters.set(toolUseId, waiter());
		this.#drawn.add(toolUseId);
		return true;
	}
	/** The Host log has a row for this call, written into the open DSH step.
	*  That step must not end before the call's result is in the log, or the
	*  Host cannot load the session again. Claude Code runs tools while a
	*  response still streams: an early result sends the step out, and the
	*  calls after it form a new group, which the open step does not wait for. */
	rowWritten(toolUseId) {
		const step = this.#steps[0];
		const own = this.#groups.at(-1);
		if (step === void 0 || own === void 0 || own === step || !own.all.delete(toolUseId)) return;
		step.all.add(toolUseId);
		if (own.all.size === 0) this.#groups.pop();
	}
	/** Whether the open DSH step has all its results. It ends then, and takes no
	*  new call until the next step starts. This outlasts the gate, which opens
	*  after STEP_GATE_TIMEOUT_MS. */
	get between() {
		return this.#steps[0] !== void 0 && this.#complete(this.#steps[0]);
	}
	/** The model response ended: its calls are all known. */
	endMessage() {
		this.#flush();
	}
	/** Claude's result (or a denial) for one root call. */
	result(toolUseId, output, isError) {
		const at = this.#groups.findIndex((group) => group.all.has(toolUseId));
		if (at < 0) return;
		const group = this.#groups[at];
		this.#flush();
		group.answered.set(toolUseId, {
			text: proxyResultText(output),
			isError
		});
		if (!this.#complete(group)) return;
		this.#groups.splice(at, 1);
		if (group.proxied.length === 0) return;
		for (const call of group.proxied) this.#waiters.get(call.id)?.resolve(group.answered.get(call.id));
		if (this.#steps[0] === group) this.#close();
	}
	/** The result of a proxied call, once Claude has it and every root call of
	*  its response is answered. */
	wait(toolUseId, signal) {
		const entry = this.#waiters.get(toolUseId);
		if (entry === void 0) return Promise.resolve({
			text: this.#settled ?? "dsh-claude: no Claude Code call has this id",
			isError: true
		});
		if (signal === void 0) return entry.promise;
		return new Promise((resolve, reject) => {
			const abort = () => {
				const error = /* @__PURE__ */ new Error("Cancelled with the turn");
				error.name = "AbortError";
				reject(error);
			};
			if (signal.aborted) {
				abort();
				return;
			}
			signal.addEventListener("abort", abort, { once: true });
			entry.promise.then((result) => {
				signal.removeEventListener("abort", abort);
				resolve(result);
			});
		});
	}
	/** DSH committed these results. Keep only the calls still awaiting dispatch. */
	consumed(callIds) {
		for (const id of callIds) this.#waiters.delete(id);
	}
	/** What the pump waits on before it handles the next message: the next
	*  step's start, the turn's end, or STEP_GATE_TIMEOUT_MS. */
	gate() {
		return this.#gate?.promise;
	}
	/** The next step started: open the gate, unless that step has all its
	*  results already and ends as well. */
	release() {
		this.#steps.shift();
		if (this.between) this.#close();
		else this.#openGate();
	}
	#openGate() {
		const gate = this.#gate;
		this.#gate = void 0;
		gate?.open();
	}
	/** The turn is ending: every waiting proxy gets `summary` as a failure,
	*  and the gate opens. */
	settle(summary) {
		if (this.#settled !== void 0) return;
		this.#settled = summary;
		for (const entry of this.#waiters.values()) entry.resolve({
			text: summary,
			isError: true
		});
		this.#groups.length = 0;
		this.#openGate();
	}
	#complete(group) {
		return [...group.all].every((id) => group.answered.has(id));
	}
	#flush() {
		const group = this.#groups.at(-1);
		if (group === void 0 || group.flushed || group.proxied.length === 0) return;
		group.flushed = true;
		this.#steps.push(group);
		this.#emit([...group.proxied]);
	}
	#close() {
		if (this.#gate !== void 0 || this.#settled !== void 0) return;
		let open = () => void 0;
		const promise = new Promise((resolve) => {
			open = resolve;
		});
		const timer = setTimeout(() => {
			this.#openGate();
		}, STEP_GATE_TIMEOUT_MS);
		timer.unref?.();
		this.#gate = {
			promise,
			open: () => {
				clearTimeout(timer);
				open();
			}
		};
	}
};
/** One proxy per Host card name the native steps use. Each only returns
*  Claude's own result; an error result throws, so the Host marks the call
*  failed. They ask for no approval: Claude Code already decided it. */
function proxyToolDefinitions(source) {
	return [...new Set([...NATIVE_STEP_TOOLS].map((name) => hostToolName(name)))].map((name) => ({
		name,
		description: PROXY_TOOL_DESCRIPTION,
		parameters: {
			type: "object",
			additionalProperties: true
		},
		output: {
			schema: { type: "string" },
			render: (_args, value) => [{
				type: "text",
				text: typeof value === "string" ? value : String(value)
			}]
		},
		isConcurrencySafe: () => true,
		async execute(_args, exec) {
			if (exec.agent === void 0) throw new Error("dsh-claude: a proxy call needs its agent");
			const result = await source(exec.agent, exec.callId, exec.signal);
			if (result.isError) throw new Error(result.text);
			return result.text;
		}
	}));
}
/** Register the proxies in one agent's own scope, where they shadow the
*  Host's tools of the same name for that agent only. Returns the disposer. */
function registerProxyTools(agent, source) {
	const tools = agent.ctx.tools;
	if (tools === void 0) return () => void 0;
	const proxies = new ClaudeOnlyToolRegistry();
	for (const tool of proxyToolDefinitions(source)) proxies.register(tool);
	return tools.include(proxies);
}
//#endregion
//#region src/claude-tasks.ts
/** Claude Code's own task list on disk: one JSON file per task in
*  `<config>/tasks/<Claude session id>/`. The task tools write it, so it holds
*  the whole list even when this plugin's in-memory board does not: after a
*  DSH restart the board started empty, and a TaskUpdate of an earlier task
*  showed in the dock as a bare `#2` (2026-12-10). */
function claudeTasksDir(claudeSessionId, configDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")) {
	return join(configDir, "tasks", claudeSessionId);
}
/** Optional fields of one task file; anything malformed is left out. */
function taskExtras(task) {
	const text = (value) => typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
	const extras = {};
	const description = text(task.description);
	if (description !== void 0) extras.description = description;
	const activeForm = text(task.activeForm);
	if (activeForm !== void 0) extras.activeForm = activeForm;
	if (Array.isArray(task.blockedBy)) {
		const ids = task.blockedBy.filter((id) => typeof id === "string" && id !== "");
		if (ids.length > 0) extras.blockedBy = ids;
	}
	const metadata = task.metadata !== null && typeof task.metadata === "object" ? task.metadata : {};
	const progress = metadata.progress;
	if (Array.isArray(progress) && progress.length === 2 && progress.every((n) => typeof n === "number" && Number.isFinite(n))) {
		const [done, total] = progress;
		if (total > 0 && done >= 0 && done <= total) extras.progress = [done, total];
	}
	if (typeof metadata.weight === "number" && Number.isFinite(metadata.weight) && metadata.weight > 0) extras.weight = metadata.weight;
	const result = text(metadata.result);
	if (result !== void 0) extras.result = result;
	const tree = text(metadata.tree);
	if (tree !== void 0) extras.tree = tree;
	const parent = typeof metadata.parent === "number" && Number.isInteger(metadata.parent) ? String(metadata.parent) : text(metadata.parent)?.replace(/^#/u, "");
	if (parent !== void 0 && parent !== "") extras.parent = parent;
	return extras;
}
/** The dock's rows: one per subject, since the dock keys its rows by content. */
function todosOf(records) {
	const seen = /* @__PURE__ */ new Set();
	return records.filter((record) => !seen.has(record.subject) && seen.add(record.subject)).map((record) => ({
		content: record.subject,
		status: record.status
	}));
}
/** Every task with its id, in id order. */
async function readClaudeTaskRecords(dir) {
	let names;
	try {
		names = (await readdir(dir)).filter((name) => /^\d+\.json$/u.test(name));
	} catch {
		return;
	}
	names.sort((left, right) => Number.parseInt(left, 10) - Number.parseInt(right, 10));
	const records = [];
	for (const name of names) try {
		const task = JSON.parse(await readFile(join(dir, name), "utf8"));
		const subject = typeof task.subject === "string" ? task.subject.trim() : "";
		const status = task.status === "in_progress" || task.status === "completed" ? task.status : task.status === "pending" ? "pending" : void 0;
		if (subject === "" || status === void 0) continue;
		records.push({
			id: name.slice(0, -5),
			subject,
			status,
			...taskExtras(task)
		});
	} catch {}
	return records;
}
//#endregion
//#region src/plan-usage.ts
/** Claude.ai plan rate-limit windows behind the CLI's `/usage` panel.
*
*  The Agent SDK exposes them through an experimental query method whose name
*  advertises its own instability, so every read is guarded: a missing method,
*  a shape change, or an API-key session all degrade to `available: false`
*  instead of breaking the settings page. */
/** The SDK's own name for the unstable `/usage` control request; it is
*  documented to change when the API stabilizes, so it lives in one place. */
const PLAN_USAGE_METHOD = "usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET";
/** A throwaway probe should not outlive a wedged control request. */
/** Deadline for one usage read. Sits inside the route's 45 s budget, and well
*  above the probe's measured 6–9 s start on a small host. */
const PLAN_USAGE_TIMEOUT_MS = 4e4;
/** Invoke the experimental usage control request, or say why we cannot. */
function readPlanUsageFrom(query) {
	const read = query[PLAN_USAGE_METHOD];
	if (typeof read !== "function") throw new Error("dsh-claude: this Claude Agent SDK build exposes no plan usage API");
	return read.call(query);
}
/** Fixed windows in display order; the SDK omits the ones a plan does not have. */
const FIXED_WINDOWS = [
	"five_hour",
	"seven_day",
	"seven_day_opus",
	"seven_day_sonnet"
];
function record$18(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
/** Utilization is documented as 0-100; clamp so a server glitch cannot render
*  a bar wider than its track or a negative width. */
function utilization(value) {
	return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : void 0;
}
function resetsAt(value) {
	return typeof value === "string" && value.length > 0 ? value : void 0;
}
function window(id, source, label) {
	const entry = record$18(source);
	if (entry === void 0) return void 0;
	const used = utilization(entry.utilization);
	const reset = resetsAt(entry.resets_at);
	if (used === void 0 && reset === void 0) return void 0;
	return {
		id,
		...label === void 0 ? {} : { label },
		...used === void 0 ? {} : { utilization: used },
		...reset === void 0 ? {} : { resetsAt: reset }
	};
}
/** Project the SDK's `/usage` response onto the windows the settings card shows. */
function normalizePlanUsage(value, fetchedAt) {
	const response = record$18(value);
	const subscription = typeof response?.subscription_type === "string" ? response.subscription_type : void 0;
	const limits = record$18(response?.rate_limits);
	if (response?.rate_limits_available !== true || limits === void 0) return {
		available: false,
		...subscription === void 0 ? {} : { subscription },
		windows: [],
		fetchedAt
	};
	const windows = [...FIXED_WINDOWS.map((id) => window(id, limits[id])), ...(Array.isArray(limits.model_scoped) ? limits.model_scoped : []).map((entry, index) => {
		const name = record$18(entry)?.display_name;
		return window(`model:${typeof name === "string" ? name : index}`, entry, typeof name === "string" ? name : void 0);
	})].filter((entry) => entry !== void 0);
	return {
		available: windows.length > 0,
		...subscription === void 0 ? {} : { subscription },
		windows,
		fetchedAt
	};
}
/** Read plan limits from a throwaway Claude process.
*
*  Deliberately NOT routed through the supervisor. Borrowing a session's
*  process fails outright while that session is mid-turn, and for a session
*  with no process yet it would resume the whole conversation — and possibly
*  evict another idle session to make room — just to read three numbers. This
*  query carries no tools, no permission bridge, and no session binding: it
*  starts, answers one control request, and is killed. */
async function probePlanUsage(executablePath, fetchedAt, factory = query) {
	const lifetime = new AbortController();
	const timer = setTimeout(() => lifetime.abort(), PLAN_USAGE_TIMEOUT_MS);
	timer.unref?.();
	const query$1 = factory({
		prompt: (async function* () {
			await new Promise(() => {});
		})(),
		options: {
			cwd: process.cwd(),
			abortController: lifetime,
			settingSources: [],
			mcpServers: {},
			strictMcpConfig: true,
			...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
		}
	});
	try {
		(async () => {
			for await (const _ of query$1);
		})().catch(() => void 0);
		return normalizePlanUsage(await Promise.race([readPlanUsageFrom(query$1), new Promise((_resolve, reject) => {
			setTimeout(() => reject(/* @__PURE__ */ new Error("dsh-claude: the plan usage request did not answer in time")), PLAN_USAGE_TIMEOUT_MS).unref?.();
		})]), fetchedAt);
	} finally {
		clearTimeout(timer);
		lifetime.abort();
	}
}
let latest;
function recordPlanUsage(report) {
	latest = report;
}
function latestPlanUsage() {
	return latest;
}
//#endregion
//#region src/loop-schedule.ts
/**
* Bookkeeping for Claude Code's own scheduler (`/loop`, ScheduleWakeup,
* CronCreate) as seen from the supervisor.
*
* Claude Code owns the schedule: while its process lives and its input stream
* stays open it fires every wakeup itself, on time, as a turn of its own. The
* supervisor only needs to know *that* something is scheduled, so it can
* (1) keep the process holding the schedule alive, (2) show the turn the
* scheduler starts, and (3) restart the loop when the process that held the
* schedule is gone anyway. Nothing here fires a wakeup on its own while the
* process that owns it is alive.
*/
/** How long past a wakeup's due time the supervisor waits for the CLI to fire
*  it before treating the wakeup as lost. Covers the CLI aligning fire times
*  to a cron minute plus a slow process start. */
const LOOP_WAKEUP_GRACE_MS = 9e4;
/** The CLI clamps ScheduleWakeup delays to this range (sdk-tools.d.ts). */
const MIN_WAKEUP_DELAY_S = 60;
const MAX_WAKEUP_DELAY_S = 3600;
/** The CLI auto-expires session crons after seven days (CronCreateInput). */
const CRON_LIFETIME_MS = 6048e5;
const GOAL_CLEAR_WORDS = /* @__PURE__ */ new Set([
	"clear",
	"stop",
	"off",
	"reset",
	"none",
	"cancel"
]);
/** What a typed `/goal …` does: sets a condition, clears it, or (bare) only asks. */
function goalCommand(prompt) {
	const argument = /^\/goal(?:\s+([\s\S]+))?$/u.exec(prompt.trim())?.[1]?.trim();
	if (argument === void 0 || argument.length === 0) return void 0;
	if (GOAL_CLEAR_WORDS.has(argument.toLowerCase())) return { kind: "clear" };
	return {
		kind: "set",
		condition: argument.slice(0, 400)
	};
}
function record$17(value) {
	return value !== null && typeof value === "object" ? value : void 0;
}
function finite(value) {
	return typeof value === "number" && Number.isFinite(value) ? value : void 0;
}
function text$1(value) {
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
function isLoopSentinel(prompt) {
	return /^<<[a-z-]+>>$/u.test(prompt.trim());
}
function isLoopCommand(prompt) {
	return /^\/loop(?:\s|$)/u.test(prompt.trim());
}
/** Plain text of a user prompt (string or content blocks). */
function promptText(prompt) {
	if (typeof prompt === "string") return prompt;
	if (!Array.isArray(prompt)) return "";
	return prompt.map((block) => record$17(block)?.type === "text" ? text$1(record$17(block)?.text) ?? "" : "").filter((part) => part.length > 0).join("\n");
}
/**
* Read a ScheduleWakeup call and its result into the pending wakeup it armed.
*
* @returns `null` when the call ended the loop, `undefined` when it scheduled
*   nothing readable.
*/
function scheduledWakeup(input, output, now = Date.now()) {
	const call = record$17(input);
	const result = record$17(output);
	if (call?.stop === true || result?.stopped === true) return null;
	const prompt = text$1(call?.prompt);
	if (prompt === void 0) return void 0;
	let scheduledFor = finite(result?.scheduledFor);
	if (scheduledFor === void 0) {
		const delay = finite(call?.delaySeconds);
		if (delay === void 0) return void 0;
		scheduledFor = now + Math.min(Math.max(delay, MIN_WAKEUP_DELAY_S), MAX_WAKEUP_DELAY_S) * 1e3 + 6e4;
	}
	const reason = text$1(call?.reason);
	return {
		scheduledFor,
		prompt,
		...reason === void 0 ? {} : { reason }
	};
}
function createdCron(input, output, now = Date.now()) {
	const id = text$1(record$17(output)?.id);
	const prompt = text$1(record$17(input)?.prompt);
	if (id === void 0 || prompt === void 0) return void 0;
	const recurring = record$17(output)?.recurring ?? record$17(input)?.recurring;
	const durable = record$17(output)?.durable ?? record$17(input)?.durable;
	const schedule = text$1(record$17(input)?.cron);
	const human = text$1(record$17(output)?.humanSchedule);
	const nextFireAt = finite(record$17(output)?.nextFireAt);
	return {
		id,
		prompt,
		recurring: recurring !== false,
		durable: durable === true,
		expiresAt: now + CRON_LIFETIME_MS,
		...schedule === void 0 ? {} : { schedule },
		...human === void 0 ? {} : { human },
		...nextFireAt === void 0 ? {} : { nextFireAt }
	};
}
function deletedCronId(input) {
	return text$1(record$17(input)?.id);
}
/**
* Replace the tracked crons with the list Claude Code reports at the end of a
* turn (the Stop hook's `session_crons`). That list is authoritative: it also
* names jobs this plugin never saw created, which is every job after a process
* is replaced, since Claude Code restores a session's jobs on resume while the
* plugin's own record was dropped with the old process.
*
* A dynamic /loop wakeup appears there too, as a one-shot. The tracked wakeup
* already covers it, so the one-shot carrying its prompt is left out.
*/
function syncCrons(schedule, reported, now = Date.now()) {
	if (!Array.isArray(reported)) return;
	const next = /* @__PURE__ */ new Map();
	let wakeupPrompt = schedule.wakeup?.synthetic === true ? void 0 : schedule.wakeup?.prompt;
	for (const item of reported) {
		const id = text$1(record$17(item)?.id);
		const prompt = text$1(record$17(item)?.prompt);
		if (id === void 0 || prompt === void 0) continue;
		const recurring = record$17(item)?.recurring !== false;
		if (!recurring && prompt === wakeupPrompt) {
			wakeupPrompt = void 0;
			continue;
		}
		const known = schedule.crons.get(id);
		const expression = text$1(record$17(item)?.schedule);
		next.set(id, {
			...known ?? {
				prompt,
				recurring,
				durable: false,
				expiresAt: now + 6048e5
			},
			...expression === void 0 ? {} : { schedule: expression }
		});
	}
	schedule.crons = next;
}
/** Whether the process holding this schedule must outlive its idle timeout. */
function holdsProcess(schedule, now = Date.now()) {
	if (schedule === void 0) return false;
	for (const cron of schedule.crons.values()) if (cron.expiresAt > now) return true;
	const wakeup = schedule.wakeup;
	return wakeup !== void 0 && wakeup.synthetic !== true && wakeup.scheduledFor + 9e4 > now;
}
/** The prompt that restarts the loop in a process that never saw its schedule. */
function resumePrompt(schedule) {
	if (schedule.command !== void 0) return schedule.command;
	const prompt = schedule.wakeup?.prompt;
	return prompt === void 0 || isLoopSentinel(prompt) ? void 0 : prompt;
}
/** What the transcript shows for a turn the scheduler started. A cron fire
*  does not say which cron fired, so its prompt is shown only when there is
*  just one. */
function scheduledTurnLabel(wakeup, onlyCronPrompt) {
	const prompt = wakeup?.prompt ?? onlyCronPrompt;
	if (prompt !== void 0 && !isLoopSentinel(prompt)) return prompt;
	if (wakeup === void 0) return "Scheduled task";
	return wakeup.reason === void 0 ? "Scheduled wakeup" : `Scheduled wakeup: ${wakeup.reason}`;
}
/** When a `rate_limit_event` says requests are rejected — and overage is not
*  carrying them instead — the epoch ms the quota resets. */
function rateLimitResetAt(detail) {
	const info = record$17(detail);
	if (info?.status !== "rejected") return void 0;
	if (info.isUsingOverage === true || info.overageStatus === "allowed" || info.overageStatus === "allowed_warning") return void 0;
	const resetsAt = finite(info.resetsAt);
	return resetsAt === void 0 ? void 0 : resetsAt * 1e3;
}
function cronField(source, min, max) {
	const allowed = /* @__PURE__ */ new Set();
	for (const part of source.split(",")) {
		const match = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/u.exec(part);
		if (match === null) return void 0;
		const step = match[2] === void 0 ? 1 : Number(match[2]);
		if (step < 1) return void 0;
		let from = min;
		let to = max;
		if (match[1] !== "*") {
			const [low, high] = match[1].split("-").map(Number);
			from = low;
			to = high ?? (match[2] === void 0 ? low : max);
		}
		if (from < min || to > max || from > to) return void 0;
		for (let value = from; value <= to; value += step) allowed.add(value);
	}
	return (value) => allowed.has(value);
}
/** A 5-field cron expression as a predicate over local time, or undefined
*  when it uses syntax this reader does not know (names, `L`, `#`). */
function cronPredicate(expression) {
	const parts = expression.trim().split(/\s+/u);
	if (parts.length !== 5) return void 0;
	const minute = cronField(parts[0], 0, 59);
	const hour = cronField(parts[1], 0, 23);
	const dayOfMonth = cronField(parts[2], 1, 31);
	const month = cronField(parts[3], 1, 12);
	const dayOfWeek = cronField(parts[4].replace(/7/gu, "0"), 0, 6);
	if (minute === void 0 || hour === void 0 || dayOfMonth === void 0 || month === void 0 || dayOfWeek === void 0) return void 0;
	const anyDom = parts[2] === "*";
	const anyDow = parts[4] === "*";
	return (date) => {
		if (!minute(date.getMinutes()) || !hour(date.getHours()) || !month(date.getMonth() + 1)) return false;
		const dom = dayOfMonth(date.getDate());
		const dow = dayOfWeek(date.getDay());
		return anyDom || anyDow ? dom && dow : dom || dow;
	};
}
const MINUTE_MS = 6e4;
/** How far a cron search looks: a week ahead, a day back. */
const CRON_SEARCH_AHEAD_MINUTES = 11520;
const CRON_SEARCH_BACK_MINUTES = 1440;
/** The first minute strictly after `after` the expression matches (epoch ms). */
function nextCronMatch(expression, after) {
	const matches = cronPredicate(expression);
	if (matches === void 0) return void 0;
	const start = Math.floor(after / MINUTE_MS) * MINUTE_MS;
	for (let step = 1; step <= CRON_SEARCH_AHEAD_MINUTES; step += 1) {
		const at = start + step * MINUTE_MS;
		if (matches(new Date(at))) return at;
	}
}
function previousCronMatch(expression, atOrBefore) {
	const matches = cronPredicate(expression);
	if (matches === void 0) return void 0;
	const start = Math.floor(atOrBefore / MINUTE_MS) * MINUTE_MS;
	for (let step = 0; step <= CRON_SEARCH_BACK_MINUTES; step += 1) {
		const at = start - step * MINUTE_MS;
		if (matches(new Date(at))) return at;
	}
}
/** When a job should next fire. Claude Code shifts each job by a fixed
*  offset from its cron minute, so the offset seen on the last fire is
*  carried forward; before the first fire, its own stated time is used. */
function nextJobFire(cron, now) {
	if (cron.nextFireAt !== void 0 && cron.nextFireAt > now && cron.lastFiredAt === void 0) return cron.nextFireAt;
	if (cron.schedule === void 0) return void 0;
	const lastMatch = cron.lastFiredAt === void 0 ? void 0 : previousCronMatch(cron.schedule, cron.lastFiredAt);
	const offset = lastMatch === void 0 || cron.lastFiredAt === void 0 ? 0 : cron.lastFiredAt - lastMatch;
	const next = nextCronMatch(cron.schedule, now - offset);
	return next === void 0 ? void 0 : next + offset;
}
/** The schedule as the composer's loop indicator shows it, or undefined when
*  nothing is scheduled. */
function loopView(schedule, now = Date.now()) {
	if (schedule === void 0) return void 0;
	const wakeup = schedule.wakeup;
	const jobs = [];
	for (const [id, cron] of schedule.crons) {
		if (cron.expiresAt <= now) continue;
		const nextAt = nextJobFire(cron, now);
		jobs.push({
			id,
			prompt: cron.prompt.slice(0, 200),
			recurring: cron.recurring,
			...cron.schedule === void 0 ? {} : { schedule: cron.schedule },
			...cron.human === void 0 ? {} : { human: cron.human },
			...nextAt === void 0 ? {} : { nextAt }
		});
	}
	if (wakeup === void 0 && jobs.length === 0) return void 0;
	return {
		...wakeup === void 0 ? {} : { wakeup: {
			at: wakeup.scheduledFor,
			...wakeup.reason === void 0 ? {} : { reason: wakeup.reason.slice(0, 200) },
			...isLoopSentinel(wakeup.prompt) ? {} : { prompt: wakeup.prompt.slice(0, 200) }
		} },
		jobs
	};
}
//#endregion
//#region src/worktree-snapshot.ts
/** Working-tree snapshots taken and restored with git's own plumbing.
*
*  A rewind that only truncates Claude's transcript leaves the files Claude
*  wrote on disk, so the next turn resumes against a checkout the model no
*  longer remembers writing. Git already stores trees: a throwaway index turns
*  the working tree into one tree object without touching HEAD, the real
*  index, or the checkout, and a restore reads that tree back.
*
*  Ignored files stay outside the snapshot in both directions. `git add -A`
*  honours `.gitignore`, so build output and `node_modules` are neither
*  captured nor removed.
*/
const MAX_OUTPUT_BYTES$4 = 65536;
/** `add -A` walks the whole checkout; a large repository needs more than the
*  status probes' five seconds, and this sits in front of every turn. */
const GIT_TIMEOUT_MS$4 = 3e4;
const OBJECT_NAME = /^[0-9a-f]{40}$|^[0-9a-f]{64}$/u;
/** A snapshot holds the bytes on disk, not git's line-ending translation of
*  them. Under `core.autocrlf=true` a plain `add` would store LF and the
*  restore would write CRLF, so a rewind on Windows would flip every LF file. */
const GIT_OPTIONS = ["-c", "core.autocrlf=false"];
async function collect$4(handle) {
	return {
		exitCode: (await handle.done).exitCode,
		stdout: handle.collected.stdout?.readFrom(0).text ?? ""
	};
}
async function run$1(runtime, git, args, cwd, env = {}) {
	return collect$4(runtime.spawn({
		argv: [
			git,
			...GIT_OPTIONS,
			...args
		],
		cwd,
		stdio: {
			stdin: "ignore",
			stdout: { maxBytes: MAX_OUTPUT_BYTES$4 },
			stderr: { maxBytes: MAX_OUTPUT_BYTES$4 }
		},
		graceMs: 1e3,
		signal: AbortSignal.timeout(GIT_TIMEOUT_MS$4),
		env
	}));
}
/** Capture the working tree as a git tree object.
*
*  Undefined whenever git cannot answer -- no git, not a repository, a locked
*  or broken checkout. Snapshots are advisory: a turn without one simply
*  cannot offer a file rewind, and must never fail for it.
*
*  ponytail: the tree is unreachable from any ref, so `git gc --prune` will
*  eventually collect it. Two weeks is git's default grace period and a rewind
*  happens minutes after the turn it undoes; anchor it to a real ref only if
*  snapshots ever need to outlive a gc.
*/
async function captureWorktreeTree(runtime, cwd) {
	let git;
	try {
		git = await runtime.resolveExecutable("git", toolPathEnv());
	} catch {
		return;
	}
	const indexFile = join(tmpdir(), `dsh-claude-index-${process.pid}-${randomUUID()}`);
	const env = { GIT_INDEX_FILE: indexFile };
	try {
		await run$1(runtime, git, ["read-tree", "HEAD"], cwd, env);
		if ((await run$1(runtime, git, ["add", "-A"], cwd, env)).exitCode !== 0) return void 0;
		const written = await run$1(runtime, git, ["write-tree"], cwd, env);
		const tree = written.stdout.trim();
		return written.exitCode === 0 && OBJECT_NAME.test(tree) ? tree : void 0;
	} catch {
		return;
	} finally {
		await rm(indexFile, { force: true }).catch(() => void 0);
	}
}
/** Put a captured tree back over the working tree, reporting whether it landed.
*
*  Files the tree holds are rewritten, and files created after the snapshot are
*  removed. Nothing outside the snapshot's own scope is touched: ignored files
*  survive, because `clean` runs without `-x`.
*/
async function restoreWorktreeTree(runtime, cwd, tree) {
	if (!OBJECT_NAME.test(tree)) return false;
	let git;
	try {
		git = await runtime.resolveExecutable("git", toolPathEnv());
	} catch {
		return false;
	}
	try {
		const kind = await run$1(runtime, git, [
			"cat-file",
			"-t",
			tree
		], cwd);
		if (kind.exitCode !== 0 || kind.stdout.trim() !== "tree") return false;
		if ((await run$1(runtime, git, [
			"read-tree",
			"--reset",
			"-u",
			tree
		], cwd)).exitCode !== 0) return false;
		await run$1(runtime, git, ["clean", "-fd"], cwd);
		await run$1(runtime, git, [
			"reset",
			"--mixed",
			"HEAD"
		], cwd);
		return true;
	} catch {
		return false;
	}
}
//#endregion
//#region src/host-jobs.ts
/**
* Mirror Claude Code's background tasks into the Host job registry
* (`ctx.jobs`), so they show up in the session header's background-job list
* with live output and a working stop button. Claude Code still owns the
* work; this is presentation plus a kill relay.
*
* Output: the CLI writes each task's stream to `<taskId>.output` and names
* that path in the tool result that backgrounded the command, so the path is
* lifted from tool results while the task runs. When no path was seen, the
* `task_notification.output_file` at settlement is used instead: the
* registry drains pull sources once more before it closes the ring, so the
* whole file lands then.
*/
function hostJobKind(taskType) {
	if (taskType === "local_bash") return "bash";
	return taskType === "local_agent" || taskType === "in_process_teammate" ? "subagent" : "claude";
}
/** The live progress line: the CLI's own summary, else what the task is up to. */
function hostJobProgress(update) {
	if (update.summary !== void 0) return update.summary;
	const parts = [];
	if (update.lastToolName !== void 0) parts.push(update.lastToolName);
	if (update.usage?.toolUses !== void 0) parts.push(`${update.usage.toolUses} tools`);
	if (update.usage?.totalTokens !== void 0) parts.push(`${formatTokens(update.usage.totalTokens)} tok`);
	return parts.length === 0 ? void 0 : parts.join(" · ");
}
function formatTokens(tokens) {
	return tokens >= 1e3 ? `${(tokens / 1e3).toFixed(1)}k` : String(tokens);
}
/** How long a task that left the live set may wait for its notification
*  (which carries the real status) before it is settled as completed. */
const HOST_JOB_SETTLE_GRACE_MS = 2e3;
const OUTPUT_PATH = /([^\s"'`]+[\\/]([A-Za-z0-9_-]+)\.output)(?!\w)/g;
function keyOf(sessionId, taskId) {
	return `${sessionId}\n${taskId}`;
}
function readOutput(job, from) {
	if (job.log !== void 0) return {
		text: job.log.slice(from),
		nextOffset: job.log.length,
		lossy: false
	};
	const none = {
		text: "",
		nextOffset: from,
		lossy: false
	};
	if (job.path === void 0) return none;
	let fd;
	try {
		fd = openSync(job.path, "r");
	} catch {
		return none;
	}
	try {
		const buffer = Buffer.allocUnsafe(65536);
		const chunks = [];
		let position = from;
		for (;;) {
			const read = readSync(fd, buffer, 0, buffer.length, position);
			if (read === 0) break;
			chunks.push(job.decoder.write(buffer.subarray(0, read)));
			position += read;
		}
		return {
			text: chunks.join(""),
			nextOffset: position,
			lossy: false,
			spillPath: job.path
		};
	} finally {
		closeSync(fd);
	}
}
/** The terminal reason the row shows: the exit code when the summary names
*  one, otherwise the failure summary itself. */
function hostJobDetail(status, summary) {
	const exitCode = summary === void 0 ? null : /exit code:? (\d+)/i.exec(summary);
	if (exitCode !== null) return `exit code: ${exitCode[1]}`;
	if (status === "failed" && summary !== void 0) return summary.length > 200 ? `${summary.slice(0, 199)}…` : summary;
}
var ClaudeHostJobs = class {
	#registry;
	#warn;
	#jobs = /* @__PURE__ */ new Map();
	/** Output paths seen in tool results before the task itself registered. */
	#paths = /* @__PURE__ */ new Map();
	/** Log lines written before the task itself registered. */
	#logs = /* @__PURE__ */ new Map();
	#warned = false;
	constructor(registry, warn) {
		this.#registry = registry;
		this.#warn = warn;
	}
	/** Register one detached task; `stop` relays the Host's kill to the CLI. */
	started(sessionId, taskId, kind, label, stop) {
		const key = keyOf(sessionId, taskId);
		if (this.#jobs.has(key)) return;
		const registry = this.#registry();
		if (registry === void 0) return;
		const job = {
			decoder: new StringDecoder("utf8"),
			stop
		};
		const path = this.#paths.get(key);
		if (path !== void 0) {
			this.#paths.delete(key);
			job.path = path;
		}
		const log = this.#logs.get(key);
		if (log !== void 0) {
			this.#logs.delete(key);
			job.log = log;
		}
		try {
			registry.start({
				kind,
				label,
				owner: sessionId,
				output: [{
					channel: "stdout",
					read: (from) => readOutput(job, from)
				}],
				run: (handle) => {
					job.handle = handle;
					return {
						cancel: () => {
							job.stop().catch((error) => {
								this.#warn(`dsh-claude: stopping Claude task ${taskId} failed: ${error instanceof Error ? error.message : String(error)}`);
							});
						},
						done: new Promise((resolve) => {
							job.settle = resolve;
						})
					};
				}
			});
			this.#jobs.set(key, job);
		} catch (error) {
			if (this.#warned) return;
			this.#warned = true;
			this.#warn(`dsh-claude: Host background-job list unavailable: ${error instanceof Error ? error.message : String(error)}`);
		}
	}
	progress(sessionId, taskId, line) {
		this.#jobs.get(keyOf(sessionId, taskId))?.handle.updateProgress(line);
	}
	/** Append lines to a job's own log (a Workflow run has no output file
	*  while it runs). Kept until the job registers if it has not yet. */
	log(sessionId, taskId, lines) {
		if (lines.length === 0) return;
		const key = keyOf(sessionId, taskId);
		const text = lines.map((line) => `${line}\n`).join("");
		const job = this.#jobs.get(key);
		if (job !== void 0) job.log = `${job.log ?? ""}${text}`;
		else this.#logs.set(key, `${this.#logs.get(key) ?? ""}${text}`);
	}
	/** Lift `<taskId>.output` paths out of a tool result. */
	noteOutput(sessionId, output) {
		for (const text of strings(output)) {
			if (!text.includes(".output")) continue;
			for (const match of text.matchAll(OUTPUT_PATH)) {
				const key = keyOf(sessionId, match[2]);
				const job = this.#jobs.get(key);
				if (job === void 0) this.#paths.set(key, match[1]);
				else job.path ??= match[1];
			}
		}
	}
	/** The level signal dropped the task; settle it as completed unless the
	*  notification with the real status arrives within the grace period. */
	removed(sessionId, taskId) {
		const job = this.#jobs.get(keyOf(sessionId, taskId));
		if (job === void 0 || job.removal !== void 0) return;
		this.settleSoon(sessionId, taskId, "completed");
	}
	/** A status without the notification that follows it (`task_updated` comes
	*  first): settle after the grace period unless the notification, which
	*  names the output file and the result, arrives first. Settling at once
	*  closed the job before its output was known, and it opened empty. */
	settleSoon(sessionId, taskId, status, summary) {
		const job = this.#jobs.get(keyOf(sessionId, taskId));
		if (job === void 0) return;
		if (job.removal !== void 0) clearTimeout(job.removal);
		job.removal = setTimeout(() => {
			this.settled(sessionId, taskId, status, summary);
		}, HOST_JOB_SETTLE_GRACE_MS);
		job.removal.unref?.();
	}
	settled(sessionId, taskId, status, summary, outputFile) {
		const key = keyOf(sessionId, taskId);
		const job = this.#jobs.get(key);
		this.#paths.delete(key);
		this.#logs.delete(key);
		if (job === void 0) return;
		this.#jobs.delete(key);
		if (job.removal !== void 0) clearTimeout(job.removal);
		if (outputFile !== void 0) job.path ??= outputFile;
		const detail = hostJobDetail(status, summary);
		job.settle({
			status: status === "completed" ? "completed" : status === "failed" ? "failed" : "killed",
			...detail === void 0 ? {} : { detail }
		});
	}
	/** The CLI process behind these tasks is gone; nothing will report them. */
	abandon(sessionId) {
		const prefix = `${sessionId}\n`;
		for (const key of [...this.#jobs.keys()]) if (key.startsWith(prefix)) this.settled(sessionId, key.slice(prefix.length), "failed", "Claude Code exited");
		for (const key of [...this.#paths.keys()]) if (key.startsWith(prefix)) this.#paths.delete(key);
		for (const key of [...this.#logs.keys()]) if (key.startsWith(prefix)) this.#logs.delete(key);
	}
};
/** Every string inside a tool result. Scanned one by one rather than as JSON
*  text, where a Windows path's backslashes come out doubled. */
function strings(value, depth = 0) {
	if (typeof value === "string") return [value];
	if (depth > 8 || typeof value !== "object" || value === null) return [];
	return Object.values(value).flatMap((item) => strings(item, depth + 1));
}
//#endregion
//#region src/todo-bridge.ts
function record$16(value) {
	if (typeof value === "string") try {
		return record$16(JSON.parse(value));
	} catch {
		return;
	}
	return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
}
function text(value) {
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
function todoStatus(value) {
	return value === "pending" || value === "in_progress" || value === "completed" ? value : void 0;
}
/** The id a TaskCreate result names: a structured `id`, else `#N` in its prose. */
function createdTaskId(output) {
	const structured = record$16(output);
	const id = structured?.id ?? record$16(structured?.task)?.id;
	if (typeof id === "string" || typeof id === "number") return String(id);
	const prose = typeof output === "string" ? output : JSON.stringify(output ?? "");
	return (/#(\d+)/u.exec(prose) ?? /\btask\s+(?:id\s*)?[:#]?\s*(\d+)\b/iu.exec(prose))?.[1];
}
/** One distinct row per content, as the Host's dock keys its rows by content. */
function distinct(items) {
	const seen = /* @__PURE__ */ new Set();
	return items.filter((item) => !seen.has(item.content) && seen.add(item.content));
}
/** A `TodoWrite` call's whole list, or undefined for input that is not one. */
function todosFromTodoWrite(input) {
	const todos = record$16(input)?.todos;
	if (!Array.isArray(todos)) return void 0;
	return distinct(todos.flatMap((item) => {
		const entry = record$16(item);
		const content = text(entry?.content);
		const status = todoStatus(entry?.status);
		return content === void 0 || status === void 0 ? [] : [{
			content,
			status
		}];
	}));
}
/** The latest list a session log holds, while any of it is still open: what a
*  new turn carries over, since the Host's projection empties at `turn/start`. */
function carriedTodos(events) {
	for (let index = events.length - 1; index >= 0; index -= 1) {
		const event = events[index];
		if (event.type !== "todo/write") continue;
		const todos = todosFromTodoWrite(event.data);
		return todos !== void 0 && todos.some((item) => item.status !== "completed") ? todos : void 0;
	}
}
/**
* The task tools' board, one per Claude process.
* ponytail: lives with the process, so a restarted CLI starts an empty board;
* a TaskUpdate for an id it never saw created still lands, under `#id`.
*/
var ClaudeTaskBoard = class {
	#tasks = /* @__PURE__ */ new Map();
	#creating = /* @__PURE__ */ new Map();
	/** Fold one tool call; true when the board changed. */
	call(toolName, toolUseId, input) {
		const args = record$16(input);
		if (toolName === "TaskCreate") {
			const subject = text(args?.subject);
			if (subject !== void 0) this.#creating.set(toolUseId, subject);
			return false;
		}
		if (toolName !== "TaskUpdate") return false;
		const raw = args?.taskId;
		const id = typeof raw === "number" ? String(raw) : text(raw);
		if (id === void 0) return false;
		if (args?.status === "deleted") return this.#tasks.delete(id);
		const previous = this.#tasks.get(id);
		const subject = text(args?.subject) ?? previous?.subject ?? `#${id}`;
		const status = todoStatus(args?.status) ?? previous?.status ?? "pending";
		if (previous?.subject === subject && previous.status === status) return false;
		this.#tasks.set(id, {
			subject,
			status
		});
		return true;
	}
	/** Fold one tool result; true when a created task joined the board. */
	result(toolUseId, outputs, isError) {
		const subject = this.#creating.get(toolUseId);
		if (subject === void 0) return false;
		this.#creating.delete(toolUseId);
		if (isError) return false;
		const id = outputs.reduce((found, output) => found ?? createdTaskId(output), void 0);
		this.#tasks.set(id ?? toolUseId, {
			subject,
			status: "pending"
		});
		return true;
	}
	todos() {
		return distinct([...this.#tasks.values()].map((task) => ({
			content: task.subject,
			status: task.status
		})));
	}
};
//#endregion
//#region src/supervisor.ts
/** How long a new Claude Code process may take to answer `initialize`.
*  Start-up loads the user's settings, plugins and SessionStart hooks, and on
*  a small or busy host that alone has measured 11–24 s; a model or effort
*  switch pays it again because it rebuilds the process. A limit close to that
*  fails turns that would have worked a moment later. */
const CLAUDE_INITIALIZATION_TIMEOUT_MS = 9e4;
/** How long an unload waits for the sidecar rows that are still on their way.
*  DSH ends its process 5 s after the signal to stop, whatever still runs. */
const SIDECAR_DRAIN_TIMEOUT_MS = 3e3;
/** Control requests must settle; a wedged one must not clog the metadata chain. */
const CLAUDE_METADATA_TIMEOUT_MS = 15e3;
/** How long a request to move a command to the background may go unanswered. */
const CLAUDE_BACKGROUND_REQUEST_TIMEOUT_MS = 8e3;
/** DSH message ids kept per Claude session (see #received). */
const MAX_STEERED_MESSAGE_IDS = 500;
/** How long a disconnect waits for the dead process to be reaped, so the
*  failure can say how it ended. A process that died for its own reasons
*  resolves immediately; this only bounds the case where it has not died. */
const DISCONNECT_EXIT_WAIT_MS = 1e3;
const PLUGIN_UNLOADED = "plugin unloaded";
const SYSTEM_PROMPT_APPEND = `When you are in plan mode and the plan is written, end the turn by calling ExitPlanMode with the plan. Do not end a plan-mode turn by asking the user for confirmation in prose: the user reads and approves the plan through ExitPlanMode, and a turn that stops short of that call shows them nothing.\n\nOutside commands, configuration expressions, and code blocks, write every mention of an existing file as a Markdown link, including repeats and tables, so the user can open it: [name](<path>), where path is relative to the working directory or absolute, enclosed in angle brackets. Append #L24 or #L24-L30 to the path for known lines. Use the filename as the label, adding only enough parent directories to distinguish files; keep full paths out of labels. Never write a file path as bare inline code.`;
/** The append for a new Claude process; the Timeline progress setting adds its lines (live-settings.ts). */
function systemPromptAppend(mode) {
	const progress = timelineProgressPrompt(mode);
	return progress === "" ? SYSTEM_PROMPT_APPEND : `${SYSTEM_PROMPT_APPEND}\n\n${progress}`;
}
/** The live equivalent of a thinking mode, or undefined when the mode is a
*  start-time shape the CLI will not take later: `off` disables thinking through
*  a query option, `ultracode` is a settings bundle, and "no explicit mode" is
*  the CLI's own default. Those still rebuild the process. */
function liveEffortSettings(mode) {
	switch (mode) {
		case "low":
		case "medium":
		case "high":
		case "xhigh":
		case "max": return {
			effortLevel: mode,
			ultracode: false
		};
		default: return;
	}
}
var ClaudeTurnBusyError = class extends Error {
	constructor(sessionId) {
		super(`Claude Code session ${sessionId} already has an active or interrupting turn`);
		this.name = "ClaudeTurnBusyError";
	}
};
var ClaudeOutcomeUnknownError = class extends Error {
	constructor(message = "Claude Code exited after activity; side-effect outcome is unknown and the prompt was not replayed") {
		super(message);
		this.name = "ClaudeOutcomeUnknownError";
	}
};
var ClaudeProtocolError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "ClaudeProtocolError";
	}
};
/** A metadata request gave way to a user turn before it started. The caller
*  asks again later; the turn must not wait behind metadata processes. */
var ClaudeMetadataDeferredError = class extends Error {
	constructor() {
		super("Claude metadata request deferred for a user turn");
		this.name = "ClaudeMetadataDeferredError";
	}
};
var ClaudeProcessLimitError = class extends Error {
	constructor(maxProcesses) {
		super(`Claude Code process limit reached (${maxProcesses}) and no idle session can be evicted`);
		this.name = "ClaudeProcessLimitError";
	}
};
/** Root calls whose step is remembered per session; the oldest goes first. */
const MAX_CALL_HOMES = 2e3;
/** Late records in a past step start here, clear of its own ordinals. */
const LATE_ORDINAL_BASE = 1e6;
/** The folder a session's CLI runs in. */
function agentCwd(agent) {
	return agent.session.header.cwd ?? process.cwd();
}
function abortFailure() {
	const error = /* @__PURE__ */ new Error("Claude Code turn aborted");
	error.name = "AbortError";
	return error;
}
function signalAborted(signal) {
	return signal?.aborted === true;
}
function sampleAdmissionLag() {
	const admitted = performance.now();
	const interval = 50;
	let last = admitted;
	let peak;
	let at = 0;
	function observe(now) {
		const lag = now - last - interval;
		last = now;
		if (lag >= 0 && (peak === void 0 || lag > peak)) {
			peak = lag;
			at = now - admitted;
		}
	}
	const timer = setInterval(() => observe(performance.now()), interval);
	timer.unref?.();
	return {
		admitted,
		record(timing, submitted) {
			observe(submitted);
			if (peak === void 0) return;
			timing.loopLagMaxMs = peak;
			timing.loopLagAtMs = at;
		},
		dispose() {
			clearInterval(timer);
		}
	};
}
async function withTimeout(operation, timeoutMs, label) {
	let timer;
	try {
		return await Promise.race([operation, new Promise((_resolve, reject) => {
			timer = setTimeout(() => reject(/* @__PURE__ */ new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
			timer.unref?.();
		})]);
	} finally {
		if (timer !== void 0) clearTimeout(timer);
	}
}
async function withAbort(operation, signal) {
	if (signal === void 0) return operation;
	if (signal.aborted) throw abortFailure();
	let abortListener;
	try {
		return await Promise.race([operation, new Promise((_resolve, reject) => {
			abortListener = () => {
				reject(abortFailure());
			};
			signal.addEventListener("abort", abortListener, { once: true });
		})]);
	} finally {
		if (abortListener !== void 0) signal.removeEventListener("abort", abortListener);
	}
}
/** The uuid of one main-chain transcript entry, or undefined for anything a
*  rewind must not fork at: stream partials, results, and sidechain traffic. */
function chainEntryUuid(message) {
	if (message.type !== "assistant" && message.type !== "user") return void 0;
	const envelope = message;
	if (typeof envelope.parent_tool_use_id === "string") return void 0;
	return typeof envelope.uuid === "string" && envelope.uuid.length > 0 ? envelope.uuid : void 0;
}
/** The reader's own words out of a steered prompt, for the row that shows it. */
function steeredText(prompt) {
	if (typeof prompt === "string") return prompt;
	return prompt.filter((block) => block.type === "text").map((block) => block.text).join("\n");
}
function sdkUserMessage(prompt, uuid) {
	return {
		type: "user",
		message: {
			role: "user",
			content: prompt
		},
		parent_tool_use_id: null,
		uuid
	};
}
/** Sent by the Host, not typed by the user. It used to forbid further tools,
*  which stopped work that had only been waiting on a check: the model
*  reported, then sat on unshipped changes until the user wrote again. */
const TASK_ACTIVITY_LABEL_CHARS = 400;
/** How often a running Workflow's agent transcripts are read. */
const WORKFLOW_POLL_MS = 2e3;
/** Names one Workflow agent row, to write it once: a call or a result by its
*  call id, prose by its text. Undefined for the start and end rows. */
function workflowRowKey(activity) {
	if (activity.kind === "text") return `${activity.parentToolUseId ?? ""}|text|${activity.text ?? ""}`;
	if (activity.toolUseId === void 0) return void 0;
	return `${activity.parentToolUseId ?? ""}|${activity.toolName === void 0 ? "result" : "call"}|${activity.toolUseId}`;
}
/** The task a Workflow agent was given: the first user message of its
*  transcript, after the CLI's preface ("... The computed task text
*  follows:"), whose lines the CLI indents by two spaces. */
function workflowAgentPrompt(lines) {
	for (const line of lines ?? []) {
		if (line === null || typeof line !== "object") continue;
		const record = line;
		if (record.type !== "user" || typeof record.message?.content !== "string") continue;
		const text = record.message.content;
		const marker = text.indexOf("follows:\n");
		const task = marker === -1 ? text : text.slice(marker + 9).replace(/^ {2}/gmu, "");
		return redactText(task.trim(), TASK_ACTIVITY_DETAIL_CHARS);
	}
}
/** How a Workflow agent ended, from the CLI's state word; undefined while it runs. */
function workflowAgentEnd(state) {
	if (state === "done" || state === "completed" || state === "succeeded") return "completed";
	if ([
		"failed",
		"error",
		"crashed",
		"refused",
		"killed",
		"stopped",
		"cancelled"
	].includes(state)) return "failed";
}
const TASK_ACTIVITY_DETAIL_CHARS = 2e3;
/** A task record as it is stored: its label kept short, and the raw SDK frame
*  it came from dropped when it is only progress or is large. A whole shell
*  script as a title, repeated in the summary and again inside the frame, made
*  two thirds of a long session's history. */
function slimTaskActivity(activity) {
	if (activity.kind !== "subagent" || activity.toolName !== void 0 || activity.parentToolUseId !== void 0) return activity;
	const cap = (value) => typeof value === "string" && value.length > TASK_ACTIVITY_LABEL_CHARS ? `${value.slice(0, TASK_ACTIVITY_LABEL_CHARS)}…` : value;
	const { detail, ...rest } = activity;
	const size = detail === void 0 ? 0 : typeof detail === "string" ? detail.length : (JSON.stringify(detail) ?? "").length;
	const keepDetail = detail !== void 0 && activity.phase !== "updated" && size <= TASK_ACTIVITY_DETAIL_CHARS;
	return {
		...rest,
		...typeof rest.title === "string" ? { title: cap(rest.title) } : {},
		...rest.summary === void 0 ? {} : { summary: cap(rest.summary) },
		...keepDetail ? { detail } : {}
	};
}
const BACKGROUND_TASK_REPORT_PROMPT = [
	"[Automatic note from the DSH host, not a message from the user.]",
	"The background tasks launched by your preceding response have now all settled.",
	"If their outcomes are not yet reported, say briefly whether each completed or failed, without repeating the earlier progress update.",
	"Then carry on with any work that was waiting on them; if nothing is left to do, the brief report is enough."
].join(" ");
function usageSummary(usage) {
	return `${usage.inputTokens ?? 0} input / ${usage.outputTokens ?? 0} output tokens${usage.cumulativeCostUsd === void 0 ? "" : ` · $${usage.cumulativeCostUsd.toFixed(4)} cumulative`}`;
}
/** Whether a usage limit ended a failed turn: the `blocking_limit` reason, or a
*  line that starts with one of the CLI's limit texts, such as `You've hit your
*  limit` or `You've reached your Fable limit for this week`. */
function usageLimitReached(terminalReason, texts) {
	if (terminalReason === "blocking_limit") return true;
	return texts.some((text) => text?.split("\n").some((line) => {
		const head = line.trim().replaceAll("’", "'");
		return USAGE_LIMIT_ERROR_PREFIXES.some((prefix) => head.startsWith(prefix));
	}));
}
function errorSummary(error) {
	return error instanceof Error ? error.message : String(error);
}
/** How the CLI process ended, in words a reader can act on.
*
*  Without this the transcript can only say that a turn's outcome is unknown,
*  which is true and useless: an exit code is the CLI saying it finished, a
*  signal is something else ending it, and `killedByPlugin` says whether that
*  something was this plugin's own teardown. The status is captured by
*  {@link ClaudeProcess} either way — it was simply never read. */
function exitStatus(process, reason) {
	if (process === void 0) return "no process was running";
	const signal = process.signalCode;
	const code = process.exitCode;
	const parts = [];
	if (signal !== null) parts.push(`killed by ${signal}`);
	if (code !== null) parts.push(`exit code ${code}`);
	const requested = reason === void 0 ? "requested by this plugin" : `requested by this plugin: ${reason}`;
	if (parts.length === 0) parts.push(process.killed ? requested.replace("requested", "terminated") : "no exit status was reported");
	else if (process.killed) parts.push(requested);
	return parts.join(", ");
}
/** Root-call activity summary; subagent dispatches lead with Claude's own task description. */
const MAX_REMEMBERED_BASH_COMMANDS = 64;
/** Keep a root Bash call's command until its task, if any, registers. */
function rememberBashCommand(commands, toolUseId, toolName, input) {
	if (toolName !== "Bash" || input === null || typeof input !== "object") return;
	const command = input.command;
	if (typeof command !== "string" || command.trim().length === 0) return;
	commands.set(toolUseId, command);
	while (commands.size > MAX_REMEMBERED_BASH_COMMANDS) commands.delete(commands.keys().next().value);
}
/** What the Host job list shows for a task. The Host draws a Bash job as
*  `$ <label>`, so a background command is labelled with its command; other
*  tasks, and a command never seen, keep the CLI's description. */
function hostJobLabel(task, commands) {
	if (hostJobKind(task.taskType) !== "bash" || task.toolUseId === void 0) return task.description;
	return commands.get(task.toolUseId) ?? task.description;
}
/** The SDK option that hands Claude the bridged DSH tools, when there are any. */
function dshToolServers(bridge) {
	return bridge === void 0 ? {} : { mcpServers: { ["dsh"]: bridge } };
}
function rootCallSummary(toolName, input) {
	if (TASK_TOOL_NAMES.has(toolName)) {
		const description = input !== null && typeof input === "object" ? input.description : void 0;
		if (typeof description === "string" && description.length > 0) return description;
		return "Claude dispatched a subagent";
	}
	return `Claude called ${toolName}`;
}
/** Keeper adoption: how often a failed agent resume is tried, and the pause
*  between tries, while the Host may still be loading its sessions. */
const KEEPER_AGENT_RETRY = {
	attempts: 4,
	delayMs: 5e3
};
/** Records the plugin draws even under the native renderer: Claude's root tool
*  cards, their results and denials, and the subagent calls nested in them,
*  unless the Host draws that call from its own tool rows. */
function pluginDrawnUnderNative(activity, rows, steps) {
	const drew = activity.toolUseId !== void 0 && (rows?.drew(activity.toolUseId) === true || steps?.owns(activity.toolUseId) === true);
	const permissionDrawn = drew || rows?.draws(activity.toolName) === true;
	return (activity.kind === "tool-call" || activity.kind === "tool-result") && !drew || activity.kind === "permission" && activity.toolUseId !== void 0 && !permissionDrawn || activity.kind === "subagent" && activity.parentToolUseId !== void 0;
}
/** The row a plugin-drawn activity shows as, for row records: the same rows
*  the client folds (conversation-sidecar.ts foldKey), so one record per row.
*  Undefined for records that draw no row of their own: calls and results
*  (cards), a subagent's calls (inside its card), thinking and status. */
function rowIdentity(activity, step, ordinal) {
	if (activity.kind === "subagent") {
		if (activity.parentToolUseId !== void 0) return void 0;
		if (activity.taskId !== void 0) return `${String(step)}:task:${activity.taskId}`;
		if (activity.toolUseId !== void 0) return `${String(step)}:call:${activity.toolUseId}`;
		return;
	}
	if (activity.kind === "warning" && activity.title === "Claude API retry") return `${String(step)}:retry`;
	if (activity.kind === "warning" || activity.kind === "error" || activity.kind === "permission") return `${String(step)}:${String(ordinal)}`;
	if (activity.kind === "steering" && typeof activity.summary === "string" && activity.summary.length > 0) return `${String(step)}:${String(ordinal)}`;
}
/** Whether the record at `ordinal` is drawn at a row record. The first record
*  of a row writes one (`anchor`). A task's progress ping reuses its row's
*  ordinal and replaces the stored record whole, so every record at the
*  placed ordinal carries the flag, not only the first. */
function placeRow(placed, identity, ordinal, anchor) {
	if (identity === void 0) return false;
	if (!placed.has(identity) && anchor()) placed.set(identity, ordinal);
	return placed.get(identity) === ordinal;
}
/** Root tool calls that change what Claude Code's own scheduler holds. */
const SCHEDULE_TOOLS = /* @__PURE__ */ new Set([
	"ScheduleWakeup",
	"CronCreate",
	"CronDelete"
]);
/** How long the message stream waits for DSH to open a turn for a turn the
*  CLI's scheduler started, before letting its output fall through unseen. */
const SCHEDULED_TURN_ADOPTION_TIMEOUT_MS = 12e4;
/** The answer of a follow-up turn whose scheduled run another turn drew. */
const SCHEDULED_TURN_ALREADY_SHOWN = "_This scheduled run is shown in the previous turn._";
var ClaudeSupervisor = class {
	#entries = /* @__PURE__ */ new Map();
	#nativeTurns = /* @__PURE__ */ new Map();
	#interruptions = /* @__PURE__ */ new Map();
	#loops = /* @__PURE__ */ new Map();
	/** The `/goal` each session is being held to, as far as the prompts and
	*  results show: Claude Code reports no goal state of its own over the SDK. */
	#goals = /* @__PURE__ */ new Map();
	/** Follow-up turns the supervisor asked an agent for, by DSH message id. */
	#issuedFollowups = /* @__PURE__ */ new Map();
	/** Scheduled follow-ups whose turn already ran. Their text is a label, never
	*  Claude input: the Host drops the empty answer of a closed one from the
	*  model view, and the label then read as unread input (2026-12-13). Bounded. */
	#handledFollowups = /* @__PURE__ */ new Set();
	/** The newest DSH turn whose request reached admission, per session. A newer
	*  running turn has not asked for its Claude turn yet. */
	#admittedTurns = /* @__PURE__ */ new Map();
	/** DSH message ids each Claude conversation holds, by Claude (SDK) session
	*  id: the CLI started or answered the turn that carried them, a keeper
	*  record said so, or a turn chose not to send them to that conversation.
	*  An id counts as received only by the conversation it is listed under.
	*  The same conversation resumed (--resume) has them; a new one does not.
	*  Bounded, oldest out. */
	#received = /* @__PURE__ */ new Map();
	/** DSH sessions whose Claude this Host took over mid-turn from a keeper,
	*  with that Claude session id. The Host's auto-resume of the same turn
	*  finds the work going on: its notice is not sent. Used once. */
	#keptMidTurn = /* @__PURE__ */ new Map();
	/** DSH sessions adopted mid-turn from a record without ids (a plugin before
	*  2026-12-13), with the record's write time. Once, at the next turn: its
	*  inputs written before the record are taken as received by the kept
	*  Claude (the earlier Host sent them; the kept Claude works on them). */
	#legacyKept = /* @__PURE__ */ new Map();
	#runtime;
	#approval;
	#userQuestions;
	/** Lets the plan panel answer a plan's approval with revisions. */
	planFeedback = new PlanFeedbackGate();
	#config;
	#queryFactory;
	#runDetached;
	#sidecar;
	/** Per session: the step each root call's card was drawn in. */
	#callHomes = /* @__PURE__ */ new Map();
	/** Per session: the Timeline tree sync in flight. */
	#treeSyncs = /* @__PURE__ */ new Map();
	#defaultPermissionMode;
	#permissionSelector;
	/** Where a process death is reported. The transcript keeps the failure; this
	*  is what makes it findable afterwards. */
	#logger;
	#hostJobs;
	#workflowTranscripts;
	#resolveAgent;
	#hostStopping;
	#saveLoop;
	#limitResetAt;
	#processEnv;
	#dshTools;
	#dshToolCall;
	#contextWindows = /* @__PURE__ */ new Map();
	#startedProcesses = 0;
	/** The last slash-command catalog read in each working folder, and the
	*  request in flight for a folder with no catalog yet. */
	#commandCatalogs = /* @__PURE__ */ new Map();
	#catalogRequests = /* @__PURE__ */ new Map();
	#disposed = false;
	#admissionGate = Promise.resolve();
	/** FIFO user turns live outside the gate while capacity-blocked, so
	*  best-effort metadata can still enter the serialized path and fail. */
	#turnAdmissions = [];
	#metadataAdmissions = /* @__PURE__ */ new Set();
	#admissionDrainScheduled = false;
	/** Prevent a capacity change between a failed attempt and parking the head
	*  from becoming a lost wake-up. */
	#admissionRevision = 0;
	#blockedAdmissionRevision;
	constructor(dependencies) {
		this.#runtime = dependencies.runtime;
		this.#approval = dependencies.approval;
		this.#userQuestions = dependencies.userQuestions;
		this.#config = dependencies.config;
		this.#queryFactory = dependencies.queryFactory ?? ((params) => query(params));
		this.#runDetached = dependencies.runDetached ?? ((operation) => operation());
		this.#sidecar = dependencies.sidecar ?? new ClaudeSidecarRepository();
		this.#defaultPermissionMode = dependencies.defaultPermissionMode ?? (async () => void 0);
		this.#permissionSelector = dependencies.permissionSelector ?? (async () => "plugin");
		this.#logger = dependencies.logger;
		this.#hostJobs = dependencies.hostJobs;
		this.#workflowTranscripts = dependencies.workflowTranscripts ?? new WorkflowTranscripts();
		this.#resolveAgent = dependencies.resolveAgent ?? (() => void 0);
		this.#hostStopping = dependencies.hostStopping ?? (() => false);
		this.#saveLoop = dependencies.saveLoop;
		this.#limitResetAt = dependencies.limitResetAt;
		this.#dshTools = dependencies.dshTools ?? (() => void 0);
		this.#dshToolCall = dependencies.dshToolCall ?? (() => void 0);
		this.#processEnv = dependencies.processEnv ?? (async () => void 0);
	}
	snapshots() {
		return [...this.#entries.values()].map((entry) => ({
			sessionId: entry.sessionId,
			...entry.claudeSessionId === void 0 ? {} : { claudeSessionId: entry.claudeSessionId },
			state: entry.state,
			cwd: entry.cwd,
			model: entry.model,
			...entry.thinkingMode === void 0 ? {} : { thinkingMode: entry.thinkingMode },
			lastUsedAt: entry.lastUsedAt,
			...(entry.state === "running" || entry.state === "interrupting") && entry.active !== void 0 && entry.process instanceof KeeperClaudeProcess && entry.process.exitCode === null ? { keptTurn: true } : {}
		}));
	}
	/** The slash commands for a session.
	*
	*  Each request for a session without a process starts and resumes a CLI.
	*  After a plugin reload every loaded Claude session asks at once, so on
	*  2026-11-25 this started 20 processes in 6 minutes. The catalog depends on
	*  the working folder (project commands and skills), not on the session, so
	*  a session without a process takes the catalog of its folder, and only
	*  the first session of a folder starts a process for it. */
	supportedCommands(agent, model = this.#config.defaultModel) {
		const cwd = agentCwd(agent);
		const read = () => this.#runMetadata(agent, model, (query) => query.supportedCommands()).then((commands) => {
			this.#commandCatalogs.set(cwd, commands);
			return commands;
		});
		if (this.#hasLiveEntry(agent)) return read();
		const cached = this.#commandCatalogs.get(cwd);
		if (cached !== void 0) return Promise.resolve(cached);
		const pending = this.#catalogRequests.get(cwd);
		if (pending !== void 0) return pending;
		const request = read().finally(() => {
			this.#catalogRequests.delete(cwd);
		});
		this.#catalogRequests.set(cwd, request);
		return request;
	}
	#hasLiveEntry(agent) {
		const state = this.#entries.get(agent.id)?.state;
		return state !== void 0 && state !== "disposed" && state !== "disconnected" && state !== "outcome-unknown";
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
	#recordContextWindow(entry, usage) {
		const tokens = usage.rawMaxTokens > 0 ? usage.rawMaxTokens : usage.maxTokens;
		if (!(tokens > 0)) return false;
		const { processRank } = entry;
		for (const name of [entry.model, usage.model]) {
			const known = this.#contextWindows.get(name);
			if (known === void 0 || known.processRank <= processRank) this.#contextWindows.set(name, {
				tokens,
				processRank
			});
		}
		return true;
	}
	/** Tells which of two processes started later. One that this Host starts
	*  counts up. A kept one is from an earlier Host, so it ranks below all of
	*  those whatever its clock said; two kept ones compare by their keeper's
	*  start, and one without a readable start is the oldest. */
	#processRank(attachKeeper) {
		if (attachKeeper === void 0) return ++this.#startedProcesses;
		return (readKeeperInfo(attachKeeper)?.startedAt ?? 0) - Number.MAX_SAFE_INTEGER;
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
	async #learnContextWindow(entry) {
		if (entry.windowAsked) {
			entry.windowWantedAgain = true;
			return;
		}
		const model = entry.reportedModel ?? entry.model;
		if (entry.windowLearnedFor === model) return;
		entry.windowAsked = true;
		entry.windowWantedAgain = false;
		try {
			const usage = await withTimeout(entry.query.getContextUsage(), CLAUDE_METADATA_TIMEOUT_MS, "Claude context window probe");
			if (this.#recordContextWindow(entry, usage)) entry.windowLearnedFor = model;
		} catch {}
		entry.windowAsked = false;
		if (entry.windowWantedAgain) await this.#learnContextWindow(entry);
	}
	contextWindow(model) {
		return this.#contextWindows.get(model)?.tokens;
	}
	/** Raw `/usage` payload, read over a session's existing process. Only the
	*  idle-time metadata bridge uses this; a user-triggered refresh runs
	*  probePlanUsage instead so it never waits on, or perturbs, a session. */
	planUsage(agent, model = this.#config.defaultModel) {
		if (!this.#hasLiveEntry(agent)) return Promise.reject(new ClaudeMetadataDeferredError());
		return this.#runMetadata(agent, model, (query) => readPlanUsageFrom(query));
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
	dshTurnEnded(sessionId, turn) {
		if (this.#nativeTurns.get(sessionId)?.turn === turn) this.#nativeTurns.delete(sessionId);
		const active = this.#entries.get(sessionId)?.active;
		if (active === void 0 || active.cursor.turn !== turn || active.rows === void 0 || !active.rows.writing) return;
		active.rows.detach();
		this.#logger?.warn(`dsh-claude: DSH ended turn ${turn} of ${sessionId} while Claude Code still runs it; no more rows go into that turn`);
	}
	/** Whether `runTurn` would refuse a new turn now: a Claude turn runs,
	*  steerable or not. A stop on its way is no such case, because `runTurn`
	*  waits for it. */
	isBusy(sessionId) {
		return this.#entries.get(sessionId)?.active !== void 0 && !this.#interruptions.has(sessionId);
	}
	canSteer(sessionId) {
		const entry = this.#entries.get(sessionId);
		const active = entry?.active;
		if (entry === void 0 || active === void 0 || entry.state !== "running" || active.aborted) return false;
		return active.steeredCount < 64;
	}
	#loop(sessionId) {
		let loop = this.#loops.get(sessionId);
		if (loop === void 0) {
			loop = { crons: /* @__PURE__ */ new Map() };
			this.#loops.set(sessionId, loop);
		}
		return loop;
	}
	/** Write the session's schedule as it stands. Not called while the plugin
	*  only shuts down: the file must keep what a restart has to start again. */
	#persistLoop(sessionId) {
		if (this.#saveLoop === void 0 || this.#disposed) return;
		const loop = this.#loops.get(sessionId);
		if (loop === void 0) {
			this.#saveLoop(sessionId, void 0);
			return;
		}
		const crons = new Map([...loop.pausedCrons ?? [], ...loop.crons]);
		this.#saveLoop(sessionId, {
			...loop.command === void 0 ? {} : { command: loop.command },
			...loop.wakeup === void 0 ? {} : { wakeup: loop.wakeup },
			crons: [...crons]
		});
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
	async adoptKeepers(ensureAgent, root, retry = KEEPER_AGENT_RETRY) {
		this.#restoreEnded(root);
		const found = detachedKeepers(root).sort((left, right) => Number(right.record.midTurn) - Number(left.record.midTurn));
		keeperTrace(`pass start: ${String(found.length)} detached keeper(s)${found.map(({ dir, record }) => ` ${dir}=${record.sessionId}${record.midTurn ? "(mid-turn)" : ""}`).join("")}`, root);
		const resolving = /* @__PURE__ */ new Map();
		const resolve = async (sessionId) => {
			for (let attempt = 1;; attempt += 1) try {
				return await ensureAgent(sessionId);
			} catch (error) {
				const reason = error instanceof Error ? error.message : String(error);
				keeperTrace(`${sessionId}: agent failed (attempt ${String(attempt)}): ${reason}`, root);
				if (attempt >= retry.attempts || this.#disposed) throw error;
				await new Promise((done) => {
					setTimeout(done, retry.delayMs).unref?.();
				});
			}
		};
		for (const { record } of found) {
			if (resolving.has(record.sessionId)) continue;
			keeperTrace(`${record.sessionId}: resolving agent`, root);
			const pending = resolve(record.sessionId);
			pending.catch(() => void 0);
			resolving.set(record.sessionId, pending);
		}
		for (const { dir, record, writtenAt } of found) {
			if (this.#disposed) return;
			const sessionId = record.sessionId;
			let agent;
			try {
				agent = await resolving.get(sessionId);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: keeper ${dir} not adopted: ${error instanceof Error ? error.message : String(error)}`);
			}
			keeperTrace(`${sessionId}: agent ${agent === void 0 ? "missing" : "ready"}; waiting for the admission gate`, root);
			if (agent === void 0) continue;
			const operation = this.#admissionGate.then(() => this.#adoptKeeper(agent, dir, record, writtenAt));
			this.#admissionGate = operation.then(() => void 0, () => void 0);
			try {
				await operation;
			} catch (error) {
				keeperTrace(`${sessionId}: adoption failed: ${error instanceof Error ? error.message : String(error)}`);
				this.#logger?.warn(`dsh-claude: keeper ${dir} for ${sessionId} could not be adopted: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		keeperTrace("pass end");
	}
	/** What the Claude of a keeper that ended while no Host ran had
	*  acknowledged: its Claude session's transcript holds those ids, and a
	*  resume of that session must not get them again. Its pending ids died
	*  with the process (S8). Each record is read once, then removed. */
	#restoreEnded(root, sessionId) {
		for (const { dir, record } of endedKeeperRecords(root)) {
			if (sessionId !== void 0 && record.sessionId !== sessionId) continue;
			if (record.messageIds !== void 0 && record.claudeSessionId !== void 0) this.#receive(record.claudeSessionId, record.messageIds);
			removeAdoptRecord(dir);
		}
	}
	/** This session's keeper that the last Host left, if keepers are on. */
	#keptFor(sessionId) {
		const launch = this.#config.keeper?.();
		if (launch === void 0) return void 0;
		return detachedKeepers(launch.root).find((kept) => kept.record.sessionId === sessionId);
	}
	async #adoptKeeper(agent, dir, record, writtenAt) {
		const sessionId = record.sessionId;
		if (this.#disposed) return;
		if (!hasAdoptRecord(dir)) {
			keeperTrace(`${sessionId}: ${dir} has no adopt record any more`);
			return;
		}
		if (this.#entries.has(sessionId)) {
			keeperTrace(`${sessionId}: not adopted, a process already runs`);
			this.#logger?.warn(`dsh-claude: keeper ${dir} not adopted: ${sessionId} already runs a Claude Code process`);
			return;
		}
		keeperTrace(`${sessionId}: adopting ${dir}`);
		await this.#makeRoom();
		const entry = await this.#createEntry(agent, record.model, record.thinkingMode, void 0, void 0, dir);
		keeperTrace(`${sessionId}: attached; waiting for SDK initialization`);
		for (const uuid of record.promptUuids) entry.sentPrompts.add(uuid);
		this.#restoreKept(entry, record, writtenAt);
		this.#entries.set(sessionId, entry);
		try {
			await entry.sdkInitialization;
		} catch (error) {
			this.#keptMidTurn.delete(sessionId);
			if (this.#entries.get(sessionId) === entry) this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, "keeper adoption failed");
			throw error;
		}
		if (this.#disposed) {
			this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, PLUGIN_UNLOADED);
			return;
		}
		removeAdoptRecord(dir);
		keeperTrace(`${sessionId}: adopted${record.midTurn ? ", mid-turn: asking for a reattached turn" : ""}`);
		this.#logger?.warn(`dsh-claude: adopted Claude Code for ${sessionId} from keeper ${dir}${record.midTurn ? ", mid-turn" : ""}`);
		this.#notifyCapacityChange();
		if (record.midTurn) this.#adoptScheduledTurn(entry, {
			kind: "scheduled-turn",
			commandUuid: "",
			source: "reattached",
			ownedPromptUuids: record.promptUuids
		}).finally(() => {
			entry.releasePump?.();
		});
		else {
			entry.releasePump?.();
			if (entry.state === "idle") this.#armIdleTimer(entry);
		}
	}
	async restoreLoops(saved, ensureAgent) {
		for (const [sessionId, entry] of saved) {
			if (this.#disposed) return;
			const loop = this.#loop(sessionId);
			if (entry.command !== void 0) loop.command ??= entry.command;
			if (entry.wakeup !== void 0) loop.wakeup ??= entry.wakeup;
			for (const [id, cron] of entry.crons) if (!loop.crons.has(id)) loop.crons.set(id, cron);
			let agent;
			try {
				agent = await ensureAgent(sessionId);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: /loop in ${sessionId} could not be restored: ${error instanceof Error ? error.message : String(error)}`);
			}
			if (agent === void 0) {
				this.#logger?.warn(`dsh-claude: /loop in ${sessionId} was lost: the session could not be opened after the restart`);
				this.#clearLoop(sessionId);
				continue;
			}
			if (loop.wakeup !== void 0) this.#armLoopFallback(sessionId, loop.wakeup.scheduledFor);
			if (loop.crons.size > 0 && !this.#entries.has(sessionId)) try {
				await this.#runMetadata(agent, this.#config.defaultModel, (query) => query.supportedCommands());
				this.#logger?.warn(`dsh-claude: restored the scheduled tasks of ${sessionId} after a restart`);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: scheduled tasks of ${sessionId} wait for the session to run again: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
	}
	/** What this session has scheduled, for the composer's loop indicator. */
	loopView(sessionId) {
		const view = loopView(this.#loops.get(sessionId));
		const goal = this.#goals.get(sessionId);
		if (goal === void 0) return view;
		return {
			...view ?? { jobs: [] },
			goal: { ...goal }
		};
	}
	#clearLoop(sessionId) {
		const loop = this.#loops.get(sessionId);
		if (loop?.fallback !== void 0) clearTimeout(loop.fallback);
		this.#loops.delete(sessionId);
		for (const [id, issued] of this.#issuedFollowups) if (issued.sessionId === sessionId) this.#issuedFollowups.delete(id);
	}
	/** Stop the plugin's part in a loop: no fallback, no restart. Claude Code's
	*  own schedule ends with the process, which the callers are ending too. */
	#endLoop(sessionId, reason) {
		const loop = this.#loops.get(sessionId);
		if (loop === void 0) return;
		if (loop.wakeup !== void 0 || loop.crons.size > 0) this.#logger?.warn(`dsh-claude: /loop in ${sessionId} ended: ${reason}`);
		this.#clearLoop(sessionId);
		this.#persistLoop(sessionId);
	}
	/** Whether this process holds a schedule (or a scheduler-fired turn), or
	*  runs a background subagent or command, and so must not be reaped as idle
	*  or evicted first: all of these live in the process, and a killed process
	*  ends them. A subagent the lead left running when its turn ended was
	*  killed by the idle timeout or by another session's eviction. */
	#holdsSchedule(entry) {
		return entry.adoption !== void 0 || entry.orphanScheduledTurn === true || holdsProcess(this.#loops.get(entry.sessionId)) || [...entry.tasks.values()].some((task) => task.status === "running");
	}
	/** Record what a root ScheduleWakeup / CronCreate / CronDelete call left in
	*  Claude Code's scheduler. Read off the tool result, not the call: the CLI
	*  clamps and aligns the delay, and a rejected call schedules nothing. */
	#recordSchedule(entry, active, call, output) {
		if (this.#disposed || entry.state === "disposed") return;
		this.#applySchedule(entry, active, call, output);
		this.#persistLoop(entry.sessionId);
	}
	#applySchedule(entry, active, call, output) {
		const loop = this.#loop(entry.sessionId);
		delete loop.refused;
		if (active !== void 0) active.loopTurn = true;
		if (call.toolName === "ScheduleWakeup") {
			const wakeup = scheduledWakeup(call.input, output);
			if (wakeup === void 0) return;
			if (wakeup === null) {
				delete loop.wakeup;
				this.#armLoopFallback(entry.sessionId, void 0);
				return;
			}
			loop.wakeup = wakeup;
			this.#armLoopFallback(entry.sessionId, wakeup.scheduledFor + LOOP_WAKEUP_GRACE_MS);
			return;
		}
		if (call.toolName === "CronCreate") {
			const cron = createdCron(call.input, output);
			if (cron !== void 0) {
				const { id, ...tracked } = cron;
				loop.crons.set(id, tracked);
			}
			return;
		}
		const id = deletedCronId(call.input);
		if (id !== void 0) loop.crons.delete(id);
	}
	/** Take Claude Code's own end-of-turn list of scheduled jobs as the truth.
	*  It restores a session's jobs when a process resumes, so after a model
	*  switch, an eviction or a Host restart this is the only way the plugin
	*  learns the process it just started holds a schedule. */
	#syncSchedule(entry, reported) {
		if (this.#disposed || entry.state === "disposed" || !Array.isArray(reported)) return;
		if (reported.length === 0 && !this.#loops.has(entry.sessionId)) return;
		const loop = this.#loop(entry.sessionId);
		syncCrons(loop, reported);
		delete loop.pausedCrons;
		this.#persistLoop(entry.sessionId);
	}
	/** Arm the safety net for a wakeup the CLI owes. It does nothing when the
	*  CLI fires on time (the scheduled turn clears the wakeup first); it exists
	*  for a process that died, was evicted, or was replaced in the meantime. */
	#armLoopFallback(sessionId, at) {
		const loop = this.#loops.get(sessionId);
		if (loop === void 0) return;
		if (loop.fallback !== void 0) clearTimeout(loop.fallback);
		delete loop.fallback;
		if (at === void 0) return;
		const timer = setTimeout(() => {
			this.#fireLoopFallback(sessionId);
		}, Math.max(at - Date.now(), 1e3));
		timer.unref?.();
		loop.fallback = timer;
	}
	#fireLoopFallback(sessionId) {
		const loop = this.#loops.get(sessionId);
		if (loop === void 0) return;
		delete loop.fallback;
		if (loop.wakeup === void 0) return;
		const entry = this.#entries.get(sessionId);
		if (entry !== void 0 && (entry.active !== void 0 || entry.adoption !== void 0 || entry.orphanScheduledTurn === true)) {
			this.#armLoopFallback(sessionId, Date.now() + LOOP_WAKEUP_GRACE_MS);
			return;
		}
		const prompt = resumePrompt(loop);
		delete loop.wakeup;
		this.#persistLoop(sessionId);
		if (prompt === void 0) {
			this.#logger?.warn(`dsh-claude: /loop wakeup for ${sessionId} was lost and no /loop command is known to restart it`);
			return;
		}
		this.#followup(sessionId, prompt, "restarting a /loop whose wakeup was lost with its process", "resume");
	}
	/** A turn Claude Code's scheduler started on its own. With a DSH turn open,
	*  its output simply joins that turn. Otherwise DSH needs a turn to draw it
	*  in: ask the agent for one and hold the message stream until it attaches,
	*  so nothing the CLI emits meanwhile is dropped as turn-less. Control
	*  traffic (permission prompts, setPermissionMode) is not held: the SDK
	*  answers it before messages reach this stream. */
	async #adoptScheduledTurn(entry, message) {
		const loop = this.#loops.get(entry.sessionId);
		let wakeup;
		let onlyCronPrompt;
		if (message.source === "loop_wakeup" || message.source === "schedule_wakeup") delete loop?.refused;
		if (loop !== void 0 && message.source === "loop_wakeup") {
			wakeup = loop.wakeup;
			if (wakeup !== void 0) {
				delete loop.wakeup;
				this.#armLoopFallback(entry.sessionId, void 0);
			}
		} else if (loop !== void 0 && message.source === "schedule_wakeup") {
			const crons = [...loop.crons.entries()];
			if (crons.length === 1) {
				onlyCronPrompt = crons[0][1].prompt;
				crons[0][1].lastFiredAt = Date.now();
			}
			if (crons.length === 1 && !crons[0][1].recurring) loop.crons.delete(crons[0][0]);
		}
		if (loop !== void 0) this.#persistLoop(entry.sessionId);
		if (entry.active !== void 0) {
			entry.active.loopTurn = true;
			return;
		}
		if (entry.idleTimer !== void 0) {
			clearTimeout(entry.idleTimer);
			entry.idleTimer = void 0;
		}
		const label = message.source === "foreign" ? FOREIGN_TURN_LABEL : message.source === "reattached" ? REATTACHED_TURN_LABEL : message.source === "task-reaction" ? TASK_REACTION_LABEL : scheduledTurnLabel(wakeup, onlyCronPrompt);
		const followupId = randomUUID();
		let settle = () => void 0;
		const attached = new Promise((resolve) => {
			settle = resolve;
		});
		const timer = setTimeout(() => {
			settle(false);
		}, this.#config.scheduledTurnAdoptionTimeoutMs ?? SCHEDULED_TURN_ADOPTION_TIMEOUT_MS);
		timer.unref?.();
		const adoption = {
			followupId,
			label,
			attached,
			attach: () => {
				clearTimeout(timer);
				settle(true);
			},
			...message.ownedPromptUuids === void 0 ? {} : { ownedPromptUuids: message.ownedPromptUuids }
		};
		entry.adoption = adoption;
		const userTurnPending = this.#turnAdmissions.some((admission) => admission.request.agent.id === entry.sessionId && (admission.request.messageId === void 0 || !this.#issuedFollowups.has(admission.request.messageId))) || this.#turnNotAdmittedYet(entry);
		if (!userTurnPending) {
			if (this.#followup(entry.sessionId, label, `Claude Code ${message.source}`, "scheduled", followupId) === void 0) {
				clearTimeout(timer);
				settle(false);
			}
		}
		if (message.source === "reattached") keeperTrace(`${entry.sessionId}: reattached turn ${userTurnPending ? "left to a pending user turn" : "requested"}`);
		const ok = await attached;
		if (message.source === "reattached") keeperTrace(`${entry.sessionId}: reattached turn ${ok ? "attached" : "not attached"}`);
		if (entry.adoption === adoption) delete entry.adoption;
		if (!ok && entry.state !== "disposed") {
			entry.orphanScheduledTurn = true;
			this.#logger?.warn(`dsh-claude: no DSH turn opened for a scheduled Claude Code turn in ${entry.sessionId}; its output is not shown`);
		}
	}
	/** The session's agent runs a DSH turn whose request has not reached
	*  admission yet: the Host started it, and its runTurn follows and draws
	*  the scheduled turn. A follow-up asked for now became an empty turn
	*  (2026-12-13). A running turn that was admitted already ran its Claude
	*  turn and will not draw a scheduled one. */
	#turnNotAdmittedYet(entry) {
		const agent = entry.ownerAgent;
		if (agent.status !== "running") return false;
		const started = latestTurnStarted(agent.session.snapshotEvents());
		if (started === void 0) return false;
		const admitted = this.#admittedTurns.get(entry.sessionId);
		return admitted === void 0 || started > admitted;
	}
	/** A /loop turn ended. If it left nothing scheduled the loop is over —
	*  unless a usage limit cut it short, which the model could not answer by
	*  rescheduling: then restart it once the quota resets, at the reset time
	*  the CLI reported, never a guess. */
	#afterLoopTurn(entry, active, result) {
		if (!active.loopTurn) return;
		const loop = this.#loops.get(entry.sessionId);
		if (loop === void 0 || loop.wakeup !== void 0) return;
		if (loop.refused !== void 0) return;
		const now = Date.now();
		for (const cron of loop.crons.values()) if (cron.expiresAt > now) return;
		const resetAt = active.rateLimitResetAt;
		const prompt = resetAt !== void 0 && resetAt > now && (!result.success || result.terminalReason === "blocking_limit") ? resumePrompt(loop) : void 0;
		if (resetAt === void 0 || prompt === void 0) {
			delete loop.command;
			this.#persistLoop(entry.sessionId);
			return;
		}
		loop.wakeup = {
			scheduledFor: resetAt,
			prompt,
			reason: "usage limit reset",
			synthetic: true
		};
		this.#persistLoop(entry.sessionId);
		this.#armLoopFallback(entry.sessionId, resetAt + 6e4);
		this.#logger?.warn(`dsh-claude: /loop in ${entry.sessionId} hit a usage limit; restarting it after ${new Date(resetAt).toISOString()}`);
	}
	/** Behind a gateway a used-up subscription arrives as a failed request
	*  (HTTP 429), with no rate-limit event to carry the reset time. Ask the
	*  gateway when the window starts again, so the loop restarts then. The turn
	*  is over by now, and DSH or the owner can open the next one meanwhile. So
	*  the answer counts only while this turn is the last one of its loop. */
	async #afterRefusedLoopTurn(entry, active, result, limitResetAt) {
		const loop = this.#loops.get(entry.sessionId);
		if (loop === void 0) return;
		loop.refused = active;
		const resetAt = await limitResetAt().catch(() => void 0);
		if (this.#loops.get(entry.sessionId) !== loop || loop.refused !== active) return;
		delete loop.refused;
		if (resetAt !== void 0) active.rateLimitResetAt = resetAt;
		this.#afterLoopTurn(entry, active, result);
	}
	/** Ask the session's agent for a follow-up turn. Returns the DSH message id
	*  it was asked with, which `runTurn` later recognises. */
	#followup(sessionId, text, reason, kind, id = randomUUID()) {
		const agent = this.#resolveAgent(sessionId) ?? this.#entries.get(sessionId)?.ownerAgent;
		if (agent === void 0) {
			this.#logger?.warn(`dsh-claude: cannot open a turn for ${sessionId} (${reason}): agent unavailable`);
			return;
		}
		this.#issuedFollowups.set(id, {
			sessionId,
			kind
		});
		try {
			agent.followup({
				id,
				role: "user",
				source: { kind: "user" },
				content: [{
					type: "text",
					text
				}]
			});
			return id;
		} catch (error) {
			this.#issuedFollowups.delete(id);
			this.#logger?.warn(`dsh-claude: cannot open a turn for ${sessionId} (${reason}): ${error instanceof Error ? error.message : String(error)}`);
			return;
		}
	}
	/** The turn for a follow-up whose scheduled turn is already gone (it timed
	*  out, a user prompt took it over, or its process ended). Nothing is sent:
	*  sending the label would run the loop body a second time. */
	#closedTurn(sessionId, text = SCHEDULED_TURN_ALREADY_SHOWN) {
		this.#logger?.warn(`dsh-claude: Claude Code turn in ${sessionId} was already handled; its DSH turn closes without Claude`);
		const output = new AsyncQueue();
		output.push({
			type: "complete",
			text,
			visible: true
		});
		output.close();
		return output;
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
	deliverSteering(sessionId, prompt, messageIds = [], notice = false) {
		const entry = this.#entries.get(sessionId);
		const active = entry?.active;
		if (entry === void 0 || active === void 0 || !this.canSteer(sessionId)) return "unavailable";
		const target = active.agent.model?.current();
		if (!notice && messageIds.length && target && isClaudeProvider(target.provider) && isGatewayModel(target.model) && !isGatewayModel(claudeModelValue(entry.model))) {
			const deferred = active.deferredForGateway ??= /* @__PURE__ */ new Set();
			for (const id of messageIds) deferred.add(id);
			return "next-turn";
		}
		const uuid = randomUUID();
		if (messageIds.length > 0) entry.pendingIds.set(uuid, [...messageIds]);
		const goal = goalCommand(promptText(prompt));
		if (goal?.kind === "set") this.#goals.set(sessionId, {
			condition: goal.condition,
			setAt: Date.now(),
			rounds: 0
		});
		else if (goal?.kind === "clear") this.#goals.delete(sessionId);
		active.ownedPromptUuids.add(uuid);
		active.steeredCount += 1;
		active.promptSent = true;
		entry.sentPrompts.add(uuid);
		this.#writePrompt(entry, prompt, uuid);
		this.#appendSafely(active, {
			kind: "steering",
			phase: "completed",
			title: "Steered into the running turn",
			summary: steeredText(prompt)
		});
		return "delivered";
	}
	/** Whether the Claude this session runs now has the DSH message
	*  `messageId` (steered into a turn, or sent as a turn's prompt), or must
	*  never get it (the label of a scheduled follow-up whose turn ran). */
	wasSteered(sessionId, messageId) {
		const entry = this.#entries.get(sessionId);
		return this.#handledFollowups.has(messageId) || entry !== void 0 && this.#holds(entry, messageId);
	}
	/** The Claude session a process runs, or will resume once it starts. */
	#conversationOf(entry) {
		return entry.claudeSessionId ?? entry.expectedResume;
	}
	/** Whether the Claude conversation of `entry` has DSH message `id`: this
	*  live process holds it in its input queue, or its Claude session
	*  acknowledged it. */
	#holds(entry, id) {
		for (const ids of entry.pendingIds.values()) if (ids.includes(id)) return true;
		const conversation = this.#conversationOf(entry);
		return conversation !== void 0 && this.#received.get(conversation)?.has(id) === true;
	}
	/** Note that the Claude session `conversation` has these DSH messages. */
	#receive(conversation, ids) {
		if (conversation === void 0) return;
		let received = this.#received.get(conversation);
		if (received === void 0) {
			this.#received.set(conversation, received = /* @__PURE__ */ new Set());
			if (this.#received.size > MAX_STEERED_MESSAGE_IDS) this.#received.delete(this.#received.keys().next().value);
		}
		for (const id of ids) {
			received.delete(id);
			received.add(id);
			if (received.size > MAX_STEERED_MESSAGE_IDS) received.delete(received.values().next().value);
		}
	}
	/** The CLI took the prompt `uuid` (it started or answered its turn), so
	*  the Claude session holds it durably: the CLI writes a user message to
	*  the session transcript when its turn starts, and a later --resume of
	*  the same session reads it from there. Before that, the prompt lives
	*  only in this process's input queue and dies with it (S8). */
	#acknowledge(entry, uuid) {
		const ids = entry.pendingIds.get(uuid);
		if (ids === void 0 || entry.claudeSessionId === void 0) return;
		entry.pendingIds.delete(uuid);
		entry.initUnsure.delete(uuid);
		this.#receive(entry.claudeSessionId, ids);
	}
	/** A keeper's record: what its Claude holds, bound to its Claude session. */
	#restoreKept(entry, record, writtenAt) {
		if (record.messageIds !== void 0) this.#receive(record.claudeSessionId ?? this.#conversationOf(entry), record.messageIds);
		else if (record.midTurn) this.#legacyKept.set(entry.sessionId, writtenAt);
		for (const pending of record.pendingIds ?? []) entry.pendingIds.set(pending.uuid, pending.ids);
		if (record.midTurn) this.#keptMidTurn.set(entry.sessionId, record.claudeSessionId ?? this.#conversationOf(entry));
	}
	/** Ids of a turn's parts that the kept Claude got from the earlier Host,
	*  for a record without ids, once: the parts written to the DSH session
	*  before that Host wrote the record. A message typed after the restart
	*  is newer and is sent. */
	#legacyReceived(sessionId, parts, events) {
		const writtenAt = this.#legacyKept.get(sessionId);
		if (writtenAt === void 0) return /* @__PURE__ */ new Set();
		this.#legacyKept.delete(sessionId);
		const times = /* @__PURE__ */ new Map();
		for (const event of events) {
			const id = event.type === "user/message" ? event.data.id : void 0;
			if (typeof id === "string") times.set(id, event.time);
		}
		return new Set(parts.flatMap((part) => {
			const at = part.id === void 0 ? void 0 : times.get(part.id);
			return at !== void 0 && at <= writtenAt && part.autoResume !== true ? [part.id] : [];
		}));
	}
	/** Native steps: the Host started the next step of `agent`'s running
	*  turn. Moves the turn's cursor to that step and lets the pump go on.
	*  Returns false when no native-step turn is running for the agent. */
	continueTurn(agent, signal) {
		const sessionId = agent.id;
		const entry = this.#entries.get(sessionId);
		const active = entry?.active;
		if (entry === void 0 || active === void 0 || active.agent !== agent || active.steps === void 0) return false;
		let turn = this.#nativeTurns.get(sessionId)?.turn ?? active.cursor.turn;
		try {
			const next = currentClaudeActivityCursor(agent.session.snapshotEvents());
			turn = next.turn;
			if (next.turn === active.cursor.turn && next.step !== active.cursor.step) {
				active.cursor.step = next.step;
				active.cursor.nextOrdinal = 0;
			}
		} catch {}
		this.#nativeTurns.set(sessionId, {
			agent,
			turn,
			output: active.output,
			steps: active.steps,
			...signal === void 0 ? {} : { signal }
		});
		this.#watchStop(entry, active, signal);
		active.steps.release();
		return true;
	}
	/** Let a Stop of the DSH turn that draws `active` interrupt the Claude turn.
	*  Each DSH turn has its own signal, so a later turn that goes on with the
	*  same Claude turn moves the listener to its signal. One with no signal
	*  cannot be stopped this way, and the Stop of an older turn is not its own. */
	#watchStop(entry, active, signal) {
		if (active.signal !== void 0 && active.abortListener !== void 0) {
			if (active.signal === signal) return;
			active.signal.removeEventListener("abort", active.abortListener);
			delete active.signal;
			delete active.abortListener;
		}
		if (signal === void 0) return;
		const abortListener = () => {
			if (this.#abortedByHostStop(signal, entry)) {
				this.#leaveRunningForRestart(entry);
				return;
			}
			this.#startInterrupt(entry);
		};
		active.signal = signal;
		active.abortListener = abortListener;
		if (signal.aborted) abortListener();
		else signal.addEventListener("abort", abortListener, { once: true });
	}
	/** Only the adapter stream that received the calls can claim their answers. */
	proxyResult(agent, events, toolUseId, signal) {
		const turn = this.#nativeTurns.get(agent.id);
		if (turn?.agent !== agent || turn.output !== events || turn.signal?.aborted) return Promise.resolve({
			text: "dsh-claude: no Claude Code turn is running for this call",
			isError: true
		});
		return turn.steps.wait(toolUseId, signal);
	}
	consumedStep(agent, events, callIds) {
		const turn = this.#nativeTurns.get(agent.id);
		const active = this.#entries.get(agent.id)?.active;
		(turn?.agent === agent && turn.output === events ? turn.steps : active?.agent === agent && active.output === events ? active.steps : void 0)?.consumed(callIds);
	}
	runTurn(request) {
		const interruption = this.#interruptions.get(request.agent.id);
		if (interruption !== void 0) return interruption.then(() => this.runTurn(request));
		return new Promise((resolve, reject) => {
			let complete;
			const completion = new Promise((done) => {
				complete = done;
			});
			const admission = {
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
				complete: () => {
					complete?.();
				}
			};
			if (request.signal !== void 0) {
				const abortListener = () => {
					if (!admission.admitting) this.#finishTurnAdmission(admission, { error: abortFailure() });
					else if (admission.waitedForCapacity && !admission.delivered) {
						admission.delivered = true;
						admission.reject(abortFailure());
					}
					this.#admissionRevision += 1;
					this.#blockedAdmissionRevision = void 0;
					this.#scheduleTurnAdmissions();
				};
				admission.abortListener = abortListener;
				request.signal.addEventListener("abort", abortListener, { once: true });
			}
			this.#deferMetadataAdmissions();
			this.#turnAdmissions.push(admission);
			this.#scheduleTurnAdmissions();
		});
	}
	async #drainTurnAdmissions() {
		while (this.#turnAdmissions.length > 0) {
			const admission = this.#turnAdmissions[0];
			if (signalAborted(admission.request.signal)) {
				this.#finishTurnAdmission(admission, { error: abortFailure() });
				continue;
			}
			const attemptedRevision = this.#admissionRevision;
			admission.admitting = true;
			const lag = sampleAdmissionLag();
			try {
				const output = await this.#runTurnAdmitted(admission, lag);
				this.#finishTurnAdmission(admission, { output });
			} catch (error) {
				if (error instanceof ClaudeProcessLimitError && !signalAborted(admission.request.signal) && !admission.cancellation.signal.aborted && !this.#disposed) {
					admission.admitting = false;
					admission.waitedForCapacity = true;
					if (attemptedRevision === this.#admissionRevision) {
						this.#blockedAdmissionRevision = attemptedRevision;
						return;
					}
					continue;
				}
				this.#finishTurnAdmission(admission, { error });
			} finally {
				lag.dispose();
			}
		}
	}
	#finishTurnAdmission(admission, outcome) {
		if (this.#turnAdmissions[0] === admission) this.#turnAdmissions.shift();
		else {
			const index = this.#turnAdmissions.indexOf(admission);
			if (index >= 0) this.#turnAdmissions.splice(index, 1);
		}
		admission.admitting = false;
		if (admission.request.signal !== void 0 && admission.abortListener !== void 0) admission.request.signal.removeEventListener("abort", admission.abortListener);
		if (!admission.delivered) {
			admission.delivered = true;
			if ("error" in outcome) admission.reject(outcome.error);
			else admission.resolve(outcome.output);
		}
		admission.complete();
	}
	#scheduleTurnAdmissions() {
		if (this.#admissionDrainScheduled || this.#turnAdmissions.length === 0 || this.#blockedAdmissionRevision === this.#admissionRevision) return;
		this.#admissionDrainScheduled = true;
		const operation = this.#admissionGate.then(() => this.#drainTurnAdmissions());
		this.#admissionGate = operation.then(() => void 0, () => void 0);
		const finished = () => {
			this.#admissionDrainScheduled = false;
			this.#scheduleTurnAdmissions();
		};
		operation.then(finished, finished);
	}
	async #runTurnAdmitted(admission, lag) {
		const { admitted } = lag;
		const timing = { admissionMs: admitted - admission.queued };
		const { request, waitedForCapacity: abortDuringAdmission } = admission;
		const cancellationSignal = admission.cancellation.signal;
		if (this.#disposed) throw new Error("dsh-claude: supervisor is disposed");
		if (cancellationSignal.aborted) throw abortFailure();
		if (signalAborted(request.signal)) throw abortFailure();
		const sessionId = request.agent.id;
		let entry = this.#entries.get(sessionId);
		const issued = request.messageId === void 0 ? void 0 : this.#issuedFollowups.get(request.messageId);
		if (issued !== void 0) this.#issuedFollowups.delete(request.messageId);
		if (issued?.kind === "scheduled") {
			this.#handledFollowups.add(request.messageId);
			if (this.#handledFollowups.size > MAX_STEERED_MESSAGE_IDS) this.#handledFollowups.delete(this.#handledFollowups.values().next().value);
		}
		const turnStarted = latestTurnStarted(request.agent.session.snapshotEvents());
		if (turnStarted !== void 0) this.#admittedTurns.set(sessionId, turnStarted);
		const parts = request.inputs?.parts ?? (request.prompt === void 0 ? [] : [{
			prompt: request.prompt,
			...request.messageId === void 0 ? {} : { id: request.messageId }
		}]);
		if (issued?.kind === "scheduled" && (entry?.adoption?.followupId !== request.messageId || entry?.state === "disposed")) return this.#closedTurn(sessionId);
		let createdForRequest;
		const throwIfUnavailable = async () => {
			const failure = this.#disposed ? /* @__PURE__ */ new Error("dsh-claude: supervisor is disposed") : cancellationSignal.aborted || abortDuringAdmission && signalAborted(request.signal) ? abortFailure() : void 0;
			if (failure === void 0) return;
			if (createdForRequest !== void 0) {
				if (this.#entries.get(sessionId) === createdForRequest) this.#entries.delete(sessionId);
				const handOn = this.#disposed ? createdForRequest.process instanceof KeeperClaudeProcess : this.#abortedByHostStop(request.signal, createdForRequest);
				await this.#disposeEntry(createdForRequest, handOn ? PLUGIN_UNLOADED : "admission cancelled");
				createdForRequest = void 0;
			}
			throw failure;
		};
		if (entry?.state === "disposed" || entry?.state === "disconnected" || entry?.state === "outcome-unknown") {
			this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, "stale process replaced");
			await throwIfUnavailable();
			entry = void 0;
		}
		let tookOverMidTurn = false;
		let keptPromptUuids = [];
		if (entry === void 0) {
			await this.#makeRoom();
			await throwIfUnavailable();
			const kept = this.#keptFor(sessionId);
			if (kept === void 0) {
				const launch = this.#config.keeper?.();
				if (launch !== void 0) this.#restoreEnded(launch.root, sessionId);
				const reading = performance.now();
				const projection = await this.#sidecar.read(sessionId);
				timing.initialReadMs = performance.now() - reading;
				const conversation = projection.rewind?.pending === void 0 ? projection.binding?.claudeSessionId : void 0;
				const received = conversation === void 0 ? void 0 : this.#received.get(conversation);
				if (received !== void 0 && parts.every((part) => part.id !== void 0 && (received.has(part.id) || this.#handledFollowups.has(part.id)))) return this.#closedTurn(sessionId, ALREADY_SENT_TO_CLAUDE);
			}
			if (kept !== void 0) keeperTrace(`${sessionId}: a user turn takes over ${kept.dir}`);
			tookOverMidTurn = kept?.record.midTurn === true;
			try {
				entry = await this.#createEntry(request.agent, kept?.record.model ?? request.model ?? this.#config.defaultModel, kept === void 0 ? request.thinkingMode : kept.record.thinkingMode, abortDuringAdmission ? request.signal : void 0, cancellationSignal, kept?.dir, timing);
				if (kept !== void 0) {
					for (const uuid of kept.record.promptUuids) entry.sentPrompts.add(uuid);
					this.#restoreKept(entry, kept.record, kept.writtenAt);
					keptPromptUuids = kept.record.promptUuids;
					removeAdoptRecord(kept.dir);
					this.#logger?.warn(`dsh-claude: a turn in ${sessionId} took over Claude Code from keeper ${kept.dir}`);
				}
			} catch (error) {
				await throwIfUnavailable();
				throw error;
			}
			createdForRequest = entry;
			await throwIfUnavailable();
			this.#entries.set(sessionId, entry);
		}
		if (entry.ownerAgent !== request.agent) throw new Error(`dsh-claude: live agent identity changed for session ${sessionId}`);
		if (entry.active !== void 0 || entry.state === "interrupting") throw new ClaudeTurnBusyError(sessionId);
		this.#nativeTurns.delete(sessionId);
		const conversation = this.#conversationOf(entry);
		const legacy = this.#legacyReceived(sessionId, parts, request.agent.session.snapshotEvents());
		const keptMark = this.#keptMidTurn.get(sessionId);
		const keptGoesOn = entry.adoption !== void 0 || tookOverMidTurn || this.#keptMidTurn.has(sessionId) && (keptMark === void 0 || keptMark === conversation);
		const adoptionFollowup = entry.adoption?.followupId;
		const fresh = [];
		const pendingOnly = [];
		let droppedResume = false;
		for (const part of parts) {
			const id = part.id;
			if (id !== void 0 && (this.#handledFollowups.has(id) || id === adoptionFollowup || legacy.has(id))) continue;
			if (id !== void 0 && this.#holds(entry, id)) {
				if (conversation === void 0 || this.#received.get(conversation)?.has(id) !== true) pendingOnly.push(part);
				continue;
			}
			if (part.autoResume === true && keptGoesOn) {
				droppedResume = true;
				continue;
			}
			fresh.push(part);
		}
		if (droppedResume) this.#keptMidTurn.delete(sessionId);
		this.#receive(conversation, legacy);
		const notSent = parts.flatMap((part) => part.id !== void 0 && !fresh.includes(part) && !pendingOnly.includes(part) ? [part.id] : []);
		const model = request.model ?? this.#config.defaultModel;
		const endsProcess = entry.adoption === void 0 && !tookOverMidTurn && model !== entry.model;
		const drawOnly = fresh.length === 0 && (entry.adoption !== void 0 || tookOverMidTurn);
		const idle = entry;
		const closeAsSent = () => {
			this.#receive(conversation, notSent);
			idle.releasePump?.();
			idle.sdkInitialization.then(() => {
				if (idle.active === void 0 && idle.state === "idle" && this.#entries.get(sessionId) === idle) this.#armIdleTimer(idle);
			}, () => void 0);
			return this.#closedTurn(sessionId, ALREADY_SENT_TO_CLAUDE);
		};
		if (fresh.length === 0 && !drawOnly && !(endsProcess && pendingOnly.length > 0)) return closeAsSent();
		const ready = (started) => {
			const end = performance.now();
			timing.initWaitMs = (timing.initWaitMs ?? 0) + (end - started);
			timing.initReadyMs = end - admitted;
		};
		try {
			const started = performance.now();
			const initialization = withAbort(entry.sdkInitialization, cancellationSignal);
			await (abortDuringAdmission ? withAbort(initialization, request.signal) : initialization);
			ready(started);
		} catch (error) {
			await throwIfUnavailable();
			throw error;
		}
		await throwIfUnavailable();
		if (entry.idleTimer !== void 0) {
			clearTimeout(entry.idleTimer);
			entry.idleTimer = void 0;
		}
		const mode = request.thinkingMode;
		const effort = liveEffortSettings(mode);
		const adopting = entry.adoption !== void 0 || tookOverMidTurn;
		const switchedLive = !adopting && mode !== entry.thinkingMode && mode !== void 0 && effort !== void 0 && model === entry.model ? await this.#switchEffort(entry, mode, effort) : false;
		if (!adopting && (model !== entry.model || mode !== entry.thinkingMode && !switchedLive)) {
			const switchedFrom = this.#conversationOf(entry);
			const heldBySession = switchedFrom === void 0 ? void 0 : this.#received.get(switchedFrom);
			const carried = pendingOnly.filter((part) => heldBySession?.has(part.id) !== true);
			if (fresh.length === 0 && carried.length === 0) return closeAsSent();
			this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, "model or effort switch");
			if (carried.length > 0) fresh.splice(0, fresh.length, ...parts.filter((part) => fresh.includes(part) || carried.includes(part)));
			if (createdForRequest === entry) createdForRequest = void 0;
			await throwIfUnavailable();
			try {
				entry = await this.#createEntry(request.agent, model, request.thinkingMode, abortDuringAdmission ? request.signal : void 0, cancellationSignal, void 0, timing);
			} catch (error) {
				await throwIfUnavailable();
				throw error;
			}
			createdForRequest = entry;
			await throwIfUnavailable();
			this.#entries.set(sessionId, entry);
			try {
				const started = performance.now();
				const initialization = withAbort(entry.sdkInitialization, cancellationSignal);
				await (abortDuringAdmission ? withAbort(initialization, request.signal) : initialization);
				ready(started);
			} catch (error) {
				await throwIfUnavailable();
				throw error;
			}
		} else await this.#syncPermissionMode(entry, timing);
		await throwIfUnavailable();
		if (entry === createdForRequest && entry.process instanceof KeeperClaudeProcess) {
			const span = entry.process.initializeSpan;
			if (span) {
				timing.initSentMs = span.sent - admitted;
				timing.initRoundTripMs = span.received - span.sent;
			}
		}
		const promptUuid = randomUUID();
		const turnEvents = request.agent.session.snapshotEvents();
		const cursor = currentClaudeActivityCursor(turnEvents);
		const hostTurnStart = turnStartTime(turnEvents, cursor.turn);
		const reading = performance.now();
		const projection = await this.#sidecar.read(sessionId);
		if (hostTurnStart !== void 0) timing.hostLeadMs = admission.queuedAt - hostTurnStart;
		timing.prepareMs = reading - admitted;
		timing.readMs = performance.now() - reading;
		await throwIfUnavailable();
		cursor.nextOrdinal = projection.activities.reduce((next, activity) => activity.turn === cursor.turn && activity.step === cursor.step ? Math.max(next, activity.ordinal + 1) : next, 0);
		const active = {
			agent: request.agent,
			cursor,
			progressOrdinals: /* @__PURE__ */ new Map(),
			placedRows: /* @__PURE__ */ new Map(),
			native: (request.renderMode ?? this.#config.renderMode ?? "plugin") === "native",
			segment: [],
			stepProse: [],
			liveDrawn: /* @__PURE__ */ new Set(),
			liveText: /* @__PURE__ */ new Set(),
			request: void 0,
			output: new AsyncQueue(),
			promptUuid,
			ownedPromptUuids: /* @__PURE__ */ new Set([promptUuid]),
			steeredCount: 0,
			phase: "primary",
			sawActivity: false,
			sawTextDelta: false,
			subagentText: /* @__PURE__ */ new Map(),
			text: "",
			transcriptText: "",
			transcriptTextOrdinal: void 0,
			thinking: "",
			requestUsage: void 0,
			startedAt: Date.now(),
			firstOutputAt: void 0,
			requestOutputAt: void 0,
			outputStarted: false,
			decodeMs: 0,
			decodeTokens: 0,
			aborted: false,
			deniedToolUseIds: /* @__PURE__ */ new Set(),
			openCalls: /* @__PURE__ */ new Map(),
			backgroundTimers: /* @__PURE__ */ new Map(),
			...request.signal === void 0 ? {} : { signal: request.signal }
		};
		if (active.native && this.#config.nativeToolRows?.()?.ok === true) active.rows = new NativeToolRows(request.agent.session, () => active.cursor, {
			provider: CLAUDE_CODE_PROVIDER,
			model
		}, pluginRecordWriter(request.agent.session), {
			waits: () => active.steps?.between !== true,
			open: () => active.steps?.between !== true || stepIsOpen(request.agent.session.snapshotEvents(), active.cursor)
		});
		if (active.native && request.proxiedTools !== void 0 && request.proxiedTools.size > 0) {
			active.steps = new NativeSteps(request.proxiedTools, (calls) => {
				const prose = [...active.stepProse.splice(0), ...active.segment.splice(0)].filter((block) => !active.liveDrawn.has(block));
				active.liveText.clear();
				if (prose.length > 0) active.output.push({
					type: "blocks",
					blocks: prose
				});
				active.output.push({
					type: "tool-calls",
					calls
				});
			});
			this.#nativeTurns.set(sessionId, {
				agent: active.agent,
				turn: cursor.turn,
				output: active.output,
				steps: active.steps,
				...request.signal === void 0 ? {} : { signal: request.signal }
			});
		}
		entry.active = active;
		entry.state = "running";
		entry.lastUsedAt = Date.now();
		const clearing = performance.now();
		await this.#sidecar.writePromptSuggestion(sessionId, void 0, timing).catch(() => void 0);
		const snapshot = performance.now();
		timing.suggestionMs = snapshot - clearing;
		if (timing.historyVerifyMs !== void 0) timing.suggestionVerifyMs = timing.historyVerifyMs;
		if (timing.headPublishMs !== void 0) timing.suggestionPublishMs = timing.headPublishMs;
		await this.#captureWorktree(entry, cursor.turn);
		const status = performance.now();
		timing.snapshotMs = status - snapshot;
		try {
			await this.#appendActivity(active, {
				kind: "status",
				phase: "started",
				title: "Claude Code turn started",
				at: hostTurnStart ?? active.startedAt
			}, timing);
		} catch (error) {
			active.output.fail(error);
			entry.active = void 0;
			if (this.#entries.get(sessionId) === entry) this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, "turn start failed");
			throw error;
		}
		const composing = performance.now();
		timing.statusMs = composing - status;
		const carried = carriedTodos(request.agent.session.snapshotEvents());
		if (carried !== void 0) await this.#writeTodos(active, carried);
		if (signalAborted(request.signal)) {
			active.aborted = true;
			active.output.fail(abortFailure());
			await this.#appendActivity(active, {
				kind: "status",
				phase: "failed",
				title: "Claude Code turn cancelled before submission"
			});
			entry.active = void 0;
			if (!abortDuringAdmission || createdForRequest === void 0) {
				entry.state = "idle";
				entry.lastUsedAt = Date.now();
				this.#armIdleTimer(entry);
			}
			await throwIfUnavailable();
			return active.output;
		}
		this.#watchStop(entry, active, request.signal);
		const adoption = entry.adoption;
		if (adoption !== void 0) {
			delete entry.adoption;
			active.loopTurn = true;
			if (drawOnly) for (const uuid of adoption.ownedPromptUuids ?? []) active.ownedPromptUuids.add(uuid);
			adoption.attach();
			entry.releasePump?.();
			if (request.messageId !== adoption.followupId) request.agent.inbox?.remove(adoption.followupId);
			if (drawOnly) {
				this.#receive(conversation, notSent);
				return active.output;
			}
		}
		entry.releasePump?.();
		if (drawOnly) {
			for (const uuid of keptPromptUuids) active.ownedPromptUuids.add(uuid);
			this.#receive(conversation, notSent);
			return active.output;
		}
		const prompt = request.inputs === void 0 ? fresh[0].prompt : request.inputs.compose(fresh);
		const text = promptText(prompt).trim();
		if (isLoopCommand(text)) {
			const loop = this.#loop(sessionId);
			loop.command = text;
			delete loop.refused;
			if (loop.wakeup?.synthetic === true) {
				delete loop.wakeup;
				this.#armLoopFallback(sessionId, void 0);
			}
			active.loopTurn = true;
			this.#persistLoop(sessionId);
		}
		const goal = goalCommand(text);
		if (goal?.kind === "set") this.#goals.set(sessionId, {
			condition: goal.condition,
			setAt: Date.now(),
			rounds: 0
		});
		else if (goal?.kind === "clear") this.#goals.delete(sessionId);
		active.promptSent = true;
		entry.sentPrompts.add(promptUuid);
		this.#receive(conversation, notSent);
		const sentIds = fresh.flatMap((part) => part.id === void 0 ? [] : [part.id]);
		if (sentIds.length > 0) entry.pendingIds.set(promptUuid, sentIds);
		if (!tookOverMidTurn && adoption === void 0) {
			const submitted = performance.now();
			timing.composeMs = submitted - composing;
			timing.submitMs = submitted - admission.queued;
			lag.record(timing, submitted);
			active.handoff = {
				timing,
				submitted
			};
			if (entry.process instanceof KeeperClaudeProcess) entry.process.measurePrompt(promptUuid, timing, submitted);
		}
		this.#writePrompt(entry, prompt, promptUuid);
		return active.output;
	}
	#runMetadata(agent, model, operation) {
		if (this.#turnAdmissions.some((admission) => admission.waitedForCapacity)) return Promise.reject(new ClaudeProcessLimitError(this.#config.maxProcesses));
		let complete;
		const admission = {
			sessionId: agent.id,
			cancellation: new AbortController(),
			started: false,
			deferred: false,
			completion: new Promise((done) => {
				complete = done;
			}),
			complete: () => {
				complete?.();
			}
		};
		this.#metadataAdmissions.add(admission);
		const admitted = this.#admissionGate.then(async () => {
			admission.started = true;
			if (this.#disposed) throw new Error("dsh-claude: supervisor is disposed");
			if (admission.cancellation.signal.aborted) throw abortFailure();
			if (this.#turnAdmissions.some((admission) => admission.waitedForCapacity)) throw new ClaudeProcessLimitError(this.#config.maxProcesses);
			const entry = await this.#metadataEntry(agent, model, admission.cancellation.signal);
			try {
				await withAbort(entry.sdkInitialization, admission.cancellation.signal);
				return await withAbort(this.#control(entry, operation(entry.query, entry), "Claude metadata request"), admission.cancellation.signal);
			} finally {
				entry.lastUsedAt = Date.now();
				if (entry.active === void 0 && entry.state === "idle") this.#armIdleTimer(entry);
			}
		}).finally(() => {
			this.#finishMetadataAdmission(admission);
		});
		this.#admissionGate = admitted.then(() => void 0, () => void 0);
		return withAbort(admitted, admission.cancellation.signal).catch((error) => {
			throw admission.deferred ? new ClaudeMetadataDeferredError() : error;
		});
	}
	async #metadataEntry(agent, model, cancellationSignal) {
		if (cancellationSignal.aborted) throw abortFailure();
		const sessionId = agent.id;
		let entry = this.#entries.get(sessionId);
		if (entry?.state === "disposed" || entry?.state === "disconnected" || entry?.state === "outcome-unknown") {
			this.#entries.delete(sessionId);
			await this.#disposeEntry(entry, "stale process replaced");
			if (cancellationSignal.aborted) throw abortFailure();
			entry = void 0;
		}
		const kept = entry === void 0 ? this.#keptFor(sessionId) : void 0;
		if (kept !== void 0) {
			await this.#adoptKeeper(agent, kept.dir, kept.record, kept.writtenAt);
			entry = this.#entries.get(sessionId);
			if (entry === void 0) throw new Error(`dsh-claude: keeper ${kept.dir} for ${sessionId} could not be adopted`);
		}
		if (entry === void 0) {
			await this.#makeRoom();
			if (cancellationSignal.aborted) throw abortFailure();
			entry = await this.#createEntry(agent, model, void 0, void 0, cancellationSignal);
			if (cancellationSignal.aborted) {
				await this.#disposeEntry(entry, "metadata request cancelled");
				throw abortFailure();
			}
			this.#entries.set(sessionId, entry);
		}
		if (entry.ownerAgent !== agent) throw new Error(`dsh-claude: live agent identity changed for session ${sessionId}`);
		if (entry.active !== void 0 || entry.state === "interrupting") throw new ClaudeTurnBusyError(sessionId);
		if (entry.idleTimer !== void 0) {
			clearTimeout(entry.idleTimer);
			entry.idleTimer = void 0;
		}
		await withAbort(this.#syncPermissionMode(entry), cancellationSignal);
		if (cancellationSignal.aborted) throw abortFailure();
		return entry;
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
	async #control(entry, operation, label, timeoutMs = CLAUDE_METADATA_TIMEOUT_MS) {
		try {
			return await withTimeout(operation, timeoutMs, label);
		} catch (error) {
			if (entry.active === void 0 && this.#holdsSchedule(entry)) this.#logger?.warn(`dsh-claude: ${label} timed out on session ${entry.sessionId}; keeping the process because it holds a schedule`);
			else if (entry.active === void 0) {
				if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId);
				await this.#disposeEntry(entry, "control request timed out");
			} else this.#logger?.warn(`dsh-claude: ${label} timed out during a live turn on session ${entry.sessionId}; keeping the process`);
			throw error;
		}
	}
	/** The mode a turn runs under: the session's choice, else the configured
	*  default, folded against the DSH sandbox; and `auto` only on a model the
	*  catalog does not rule out, since the CLI refuses it elsewhere. */
	async #permissionModeFor(events, chosen, model) {
		const mode = claudePermissionMode(events, await this.#permissionSelector() === "native" ? void 0 : chosen ?? await this.#defaultPermissionMode());
		return mode === "auto" && claudeModelRow(model)?.supportsAutoMode === false ? "default" : mode;
	}
	async #syncPermissionMode(entry, timing) {
		const reading = timing ? performance.now() : 0;
		const projection = await this.#sidecar.read(entry.sessionId);
		const resolving = timing ? performance.now() : 0;
		const mode = await this.#permissionModeFor(entry.ownerAgent.session.snapshotEvents(), projection.permissionMode, entry.model);
		const resolved = timing ? performance.now() : 0;
		if (timing) {
			timing.permissionReadMs = resolving - reading;
			timing.permissionResolveMs = resolved - resolving;
		}
		if (mode === entry.permissionMode) return;
		await this.#control(entry, entry.query.setPermissionMode(mode), "Claude Code permission mode switch");
		if (timing) timing.permissionSwitchMs = performance.now() - resolved;
		entry.permissionMode = mode;
	}
	/** Move a running process to another effort level.
	*
	*  Returns false when the CLI would not take the change — the caller then
	*  rebuilds the process, which is what every mode change did before this.
	*  A failed control request has already discarded the entry. */
	async #switchEffort(entry, mode, settings) {
		try {
			await this.#control(entry, entry.query.applyFlagSettings(settings), "Claude effort switch");
			entry.thinkingMode = mode;
			return true;
		} catch {
			return false;
		}
	}
	#finishMetadataAdmission(admission) {
		this.#metadataAdmissions.delete(admission);
		admission.complete();
	}
	#cancelMetadataAdmissions(predicate) {
		const cancelled = [...this.#metadataAdmissions].filter(predicate);
		for (const admission of cancelled) {
			admission.cancellation.abort();
			if (!admission.started) this.#finishMetadataAdmission(admission);
		}
		return cancelled.map((admission) => admission.completion);
	}
	#deferMetadataAdmissions() {
		for (const admission of this.#metadataAdmissions) if (!admission.started) admission.deferred = true;
		this.#cancelMetadataAdmissions((admission) => admission.deferred);
	}
	#cancelTurnAdmissions(predicate, error) {
		const cancelled = this.#turnAdmissions.filter(predicate);
		for (const admission of cancelled) {
			admission.cancellation.abort();
			if (!admission.delivered) {
				admission.delivered = true;
				admission.reject(error);
			}
			if (!admission.admitting) this.#finishTurnAdmission(admission, { error });
		}
		if (cancelled.length > 0) {
			this.#admissionRevision += 1;
			this.#blockedAdmissionRevision = void 0;
			this.#scheduleTurnAdmissions();
		}
		return cancelled.map((admission) => admission.completion);
	}
	limitsChanged() {
		if (this.#disposed) return;
		this.#notifyCapacityChange();
		this.#scheduleLimitReconciliation();
	}
	async disposeSession(sessionId, reason = "session reset") {
		const pendingAdmissions = this.#cancelTurnAdmissions((admission) => admission.request.agent.id === sessionId, abortFailure());
		const pendingMetadata = this.#cancelMetadataAdmissions((admission) => admission.sessionId === sessionId);
		this.#clearLoop(sessionId);
		this.#admittedTurns.delete(sessionId);
		this.#nativeTurns.delete(sessionId);
		this.#keptMidTurn.delete(sessionId);
		this.#legacyKept.delete(sessionId);
		const entry = this.#entries.get(sessionId);
		if (entry !== void 0) this.#entries.delete(sessionId);
		await Promise.allSettled([
			...pendingAdmissions,
			...pendingMetadata,
			...entry === void 0 ? [] : [this.#disposeEntry(entry, reason)]
		]);
	}
	async dispose() {
		if (this.#disposed) return;
		this.#disposed = true;
		const pendingAdmissions = this.#cancelTurnAdmissions(() => true, /* @__PURE__ */ new Error("dsh-claude: supervisor is disposed"));
		const pendingMetadata = this.#cancelMetadataAdmissions(() => true);
		const entries = [...this.#entries.values()];
		keeperTrace(`unload: ${String(entries.length)} process(es)${entries.map((entry) => ` ${entry.sessionId}=${entry.process instanceof KeeperClaudeProcess ? entry.process.exitCode === null ? "keeper" : "keeper-exited" : "direct"}${entry.active === void 0 ? "" : "(mid-turn)"}`).join("")}`);
		this.#entries.clear();
		this.#nativeTurns.clear();
		for (const sessionId of [...this.#loops.keys()]) this.#clearLoop(sessionId);
		this.#notifyCapacityChange();
		const ended = entries.map((entry) => this.#disposeEntry(entry, PLUGIN_UNLOADED));
		const cancelled = [...pendingAdmissions, ...pendingMetadata];
		const written = withTimeout(this.#writeRest(entries, cancelled), SIDECAR_DRAIN_TIMEOUT_MS, "Claude sidecar drain").catch((error) => {
			this.#logger?.warn(`dsh-claude: rows can be missing after this unload: ${error instanceof Error ? error.message : String(error)}`);
		}).then(() => this.#sidecar.close());
		await Promise.allSettled([
			...cancelled,
			...ended,
			written
		]);
	}
	/** Put on disk what ended entries still have to write.
	*
	*  Rows are written without waiting for them, a pump still writes for the
	*  message it had, and a changed task board can wait up to a second. A
	*  reload starts the next supervisor in this process at once, and its first
	*  write failed while one of these was under way; a Host that exits would
	*  lose them. The cancelled requests come last: one that takes long must not
	*  keep the rows of the others waiting. */
	async #writeRest(entries, cancelled) {
		await Promise.allSettled(entries.map((entry) => entry.pump));
		await Promise.allSettled(entries.map((entry) => entry.workflowReading));
		await Promise.all(entries.filter((entry) => entry.taskSnapshotTimer !== void 0).map((entry) => this.#flushTasksSnapshot(entry)));
		await Promise.allSettled(cancelled);
		await this.#sidecar.drain();
	}
	async #makeRoom() {
		while (this.#entries.size >= this.#config.maxProcesses) {
			const idle = [...this.#entries.values()].filter((entry) => entry.active === void 0 && entry.state === "idle" && entry.adoption === void 0).sort((left, right) => Number(this.#holdsSchedule(left)) - Number(this.#holdsSchedule(right)) || left.lastUsedAt - right.lastUsedAt)[0];
			if (idle === void 0) throw new ClaudeProcessLimitError(this.#config.maxProcesses);
			this.#entries.delete(idle.sessionId);
			await this.#disposeEntry(idle, "process limit reached");
		}
	}
	async #trimExcessIdle() {
		while (this.#entries.size > this.#config.maxProcesses) {
			const idle = [...this.#entries.values()].filter((entry) => entry.active === void 0 && entry.state === "idle" && entry.adoption === void 0).sort((left, right) => Number(this.#holdsSchedule(left)) - Number(this.#holdsSchedule(right)) || left.lastUsedAt - right.lastUsedAt)[0];
			if (idle === void 0) return;
			this.#entries.delete(idle.sessionId);
			await this.#disposeEntry(idle, "process limit lowered");
		}
	}
	#notifyCapacityChange() {
		this.#admissionRevision += 1;
		this.#blockedAdmissionRevision = void 0;
		this.#scheduleTurnAdmissions();
	}
	#scheduleLimitReconciliation() {
		const operation = this.#admissionGate.then(() => this.#trimExcessIdle());
		this.#admissionGate = operation.then(() => void 0, () => void 0);
	}
	async #createEntry(agent, model, thinkingMode, signal, cancellationSignal, attachKeeper, timing) {
		const sessionId = agent.id;
		const cwd = agentCwd(agent);
		const input = new AsyncQueue();
		const lifetime = new AbortController();
		const importing = timing ? performance.now() : 0;
		const projection = await this.#sidecar.importLegacy(sessionId, agent.session.snapshotEvents());
		if (timing) timing.legacyImportMs = (timing.legacyImportMs ?? 0) + (performance.now() - importing);
		if (signalAborted(signal) || signalAborted(cancellationSignal)) throw abortFailure();
		const binding = projection.binding;
		const pendingRewind = projection.rewind?.pending;
		const forkAt = pendingRewind !== void 0 && "resumeAt" in pendingRewind ? pendingRewind.resumeAt : void 0;
		const startFresh = pendingRewind !== void 0 && "fresh" in pendingRewind;
		const selecting = timing ? performance.now() : 0;
		const permissionMode = await this.#permissionModeFor(agent.session.snapshotEvents(), projection.permissionMode, model);
		if (timing) timing.initialPermissionMs = (timing.initialPermissionMs ?? 0) + (performance.now() - selecting);
		const entry = {
			sessionId,
			ownerAgent: agent,
			cwd,
			model,
			processRank: this.#processRank(attachKeeper),
			reportedModel: void 0,
			windowLearnedFor: void 0,
			windowAsked: false,
			windowWantedAgain: false,
			thinkingMode,
			permissionMode,
			state: "starting",
			lastUsedAt: Date.now(),
			input,
			lifetime,
			claudeSessionId: startFresh ? void 0 : binding?.claudeSessionId,
			expectedResume: startFresh || forkAt !== void 0 ? void 0 : binding?.claudeSessionId,
			lastChainUuid: void 0,
			consumedRewind: pendingRewind !== void 0,
			reportedUnknownTypes: /* @__PURE__ */ new Set(),
			initialized: false,
			idleTimer: void 0,
			tasks: /* @__PURE__ */ new Map(),
			scheduleCalls: /* @__PURE__ */ new Map(),
			scheduledTurnsOpen: 0,
			bashCommands: /* @__PURE__ */ new Map(),
			namesPrompts: false,
			sentPrompts: /* @__PURE__ */ new Set(),
			pendingIds: /* @__PURE__ */ new Map(),
			pumpReading: false,
			initUnsure: /* @__PURE__ */ new Set(),
			taskBoard: new ClaudeTaskBoard(),
			taskSnapshotAt: 0,
			taskSnapshotTimer: void 0,
			costReading: void 0
		};
		if (attachKeeper !== void 0) {
			let release = () => void 0;
			entry.pumpHold = new Promise((resolve) => {
				release = resolve;
			});
			entry.releasePump = () => {
				release();
			};
		}
		const activeInteraction = async () => {
			if (entry.active === void 0 && entry.adoption !== void 0) await entry.adoption.attached;
			const active = entry.active;
			return active === void 0 ? void 0 : {
				agent: active.agent,
				cursor: active.cursor,
				markActivity: () => {
					active.sawActivity = true;
				},
				recordDenial: (toolUseId) => {
					active.deniedToolUseIds.add(toolUseId);
				},
				hasFullAccess: async () => {
					await this.#syncPermissionMode(entry);
					return entry.permissionMode === "bypassPermissions";
				},
				appendActivity: (activity) => this.#appendActivity(active, activity)
			};
		};
		const userQuestion = createUserQuestionBridge(this.#userQuestions, activeInteraction);
		const canUseTool = createPermissionBridge(this.#approval, activeInteraction, userQuestion, this.planFeedback, this.#userQuestions);
		const cliModel = claudeModelValue(model);
		const resolvingEnv = timing ? performance.now() : 0;
		const extraEnv = await this.#processEnv(cliModel);
		if (timing) timing.processEnvMs = (timing.processEnvMs ?? 0) + (performance.now() - resolvingEnv);
		const configuredKeeper = this.#config.keeper?.();
		const keeperLaunch = attachKeeper === void 0 ? configuredKeeper : {
			...configuredKeeper,
			attach: attachKeeper
		};
		if (signalAborted(signal) || signalAborted(cancellationSignal)) throw abortFailure();
		const options = {
			pathToClaudeCodeExecutable: this.#config.executablePath,
			cwd,
			settingSources: [
				"user",
				"project",
				"local"
			],
			systemPrompt: {
				type: "preset",
				preset: "claude_code",
				append: systemPromptAppend(timelineProgressMode())
			},
			tools: {
				type: "preset",
				preset: "claude_code"
			},
			includePartialMessages: true,
			perTaskStopAffordance: true,
			forwardSubagentText: true,
			promptSuggestions: true,
			permissionMode,
			allowDangerouslySkipPermissions: true,
			extraArgs: {
				name: entry.sessionId,
				...thinkingMode === "off" ? {} : { "thinking-display": "summarized" }
			},
			...dshToolServers(this.#dshTools(entry.sessionId)),
			canUseTool,
			hooks: {
				...createAutoModeEscalation(),
				Stop: [{ hooks: [async (input) => {
					if (input.hook_event_name === "Stop") this.#syncSchedule(entry, input.session_crons);
					return {};
				}] }]
			},
			abortController: lifetime,
			spawnClaudeCodeProcess: createManagedClaudeSpawner(this.#runtime, this.#config.executablePath, (process) => {
				entry.process = process;
			}, void 0, extraEnv, keeperLaunch === void 0 ? void 0 : {
				...keeperLaunch,
				sessionId: entry.sessionId
			}),
			...binding === void 0 || startFresh ? {} : {
				resume: binding.claudeSessionId,
				...forkAt === void 0 ? {} : { resumeSessionAt: forkAt }
			},
			model: cliModel,
			...thinkingMode === void 0 ? {} : thinkingMode === "off" ? { thinking: { type: "disabled" } } : thinkingMode === "ultracode" ? { effort: "xhigh" } : { effort: thinkingMode },
			settings: {
				teammateMode: "in-process",
				...thinkingMode === void 0 ? {} : { ultracode: thinkingMode === "ultracode" }
			}
		};
		const creating = timing ? performance.now() : 0;
		entry.query = this.#queryFactory({
			prompt: input,
			options
		});
		if (timing) timing.queryCreateMs = (timing.queryCreateMs ?? 0) + (performance.now() - creating);
		entry.pump = this.#runDetached(() => this.#pump(entry));
		entry.sdkInitialization = withTimeout(entry.query.initializationResult(), CLAUDE_INITIALIZATION_TIMEOUT_MS, "Claude SDK initialization").then((initialization) => {
			if (extraEnv === void 0) recordClaudeModels(initialization.models);
			if (entry.state === "starting") entry.state = "idle";
		});
		entry.sdkInitialization.catch((error) => this.#handleDisconnect(entry, error));
		return entry;
	}
	async #pump(entry) {
		try {
			if (entry.pumpHold !== void 0) await entry.pumpHold;
			this.#pumpReads(entry);
			for await (const sdkMessage of entry.query) {
				entry.pumpReading = false;
				const chainUuid = chainEntryUuid(sdkMessage);
				if (chainUuid !== void 0) entry.lastChainUuid = chainUuid;
				for (const message of normalizeSdkMessage(sdkMessage)) {
					await this.#handleMessage(entry, message);
					const gate = entry.active?.steps?.gate();
					if (gate !== void 0) await gate;
				}
				entry.process?.consumed?.();
				this.#pumpReads(entry);
			}
			if (entry.state !== "disposed") await this.#handleDisconnect(entry, /* @__PURE__ */ new Error("Claude Code stream ended"));
		} catch (error) {
			if (entry.state !== "disposed") await this.#handleDisconnect(entry, error);
		}
	}
	/** The pump waits on the SDK iterator again. The SDK hands a frame it has
	*  queued to a waiting reader without waiting on I/O, so a pump still
	*  waiting one macrotask later has read every frame that came before the
	*  prompts written while it was busy: a later system/init may acknowledge
	*  them (#writePrompt). */
	#pumpReads(entry) {
		entry.pumpReading = true;
		if (entry.initUnsure.size === 0) return;
		setImmediate(() => {
			if (entry.pumpReading) entry.initUnsure.clear();
		});
	}
	/** Write a prompt into the CLI's input. A prompt written while the pump
	*  was not waiting on the SDK iterator may have a system/init queued ahead
	*  of it, which the CLI sent before it read this prompt (L1). */
	#writePrompt(entry, prompt, uuid) {
		if (!entry.pumpReading) entry.initUnsure.add(uuid);
		entry.input.push(sdkUserMessage(prompt, uuid));
	}
	async #handleMessage(entry, message) {
		if (message.kind === "init") {
			const firstInitialization = !entry.initialized;
			const expectedSessionId = firstInitialization ? entry.expectedResume : entry.claudeSessionId;
			if (expectedSessionId !== void 0 && message.sessionId !== expectedSessionId) throw new ClaudeProtocolError(`Claude Code initialized unexpected session ${message.sessionId}; expected ${expectedSessionId}`);
			if (firstInitialization && entry.expectedResume === void 0 && message.cwd !== entry.cwd) throw new ClaudeProtocolError(`Claude Code initialized in unexpected cwd ${message.cwd}; expected ${entry.cwd}`);
			entry.initialized = true;
			entry.namesPrompts = message.namesPrompts;
			if (message.model !== void 0) entry.reportedModel = message.model;
			entry.claudeSessionId = message.sessionId;
			entry.state = entry.active === void 0 ? "idle" : "running";
			if (!entry.namesPrompts && entry.active !== void 0) {
				for (const uuid of entry.active.ownedPromptUuids) if (!entry.initUnsure.has(uuid)) this.#acknowledge(entry, uuid);
			}
			if (firstInitialization && entry.tasks.size > 0) {
				entry.tasks.clear();
				await this.#flushTasksSnapshot(entry);
			}
			await this.#sidecar.writeBinding(entry.sessionId, {
				claudeSessionId: message.sessionId,
				cliVersion: message.cliVersion,
				cwd: message.cwd
			});
			if (entry.consumedRewind) {
				entry.consumedRewind = false;
				await this.#sidecar.clearRewindPending(entry.sessionId);
			}
			if (!firstInitialization && entry.active === void 0 && entry.adoption === void 0 && entry.orphanScheduledTurn !== true && entry.sentPrompts.size === 0) {
				entry.scheduledTurnsOpen += 1;
				await this.#adoptScheduledTurn(entry, {
					kind: "scheduled-turn",
					commandUuid: "",
					source: "task-reaction"
				});
			}
			return;
		}
		const taskId = message.kind === "subagent" ? message.taskId : void 0;
		if (message.kind === "tool-result") this.#hostJobs?.noteOutput(entry.sessionId, [message.output, message.content]);
		if (message.kind === "subagent" && taskId !== void 0) await this.#trackTask(entry, message, taskId, entry.active?.cursor.turn);
		else if (message.kind === "background-tasks") await this.#trackBackgroundLevel(entry, message.tasks, entry.active?.cursor.turn);
		if (message.kind === "prompt-suggestion") {
			if (entry.active === void 0) await this.#sidecar.writePromptSuggestion(entry.sessionId, message.text).catch(() => void 0);
			return;
		}
		if (message.kind === "tool-call" && message.parentToolUseId === void 0 && SCHEDULE_TOOLS.has(message.toolName)) entry.scheduleCalls.set(message.toolUseId, {
			toolName: message.toolName,
			input: message.input
		});
		else if (message.kind === "tool-result") {
			const scheduleCall = entry.scheduleCalls.get(message.toolUseId);
			if (scheduleCall !== void 0) {
				entry.scheduleCalls.delete(message.toolUseId);
				if (!message.isError) this.#recordSchedule(entry, entry.active, scheduleCall, message.output);
			}
		}
		if (message.kind === "stop-refused") {
			const goal = this.#goals.get(entry.sessionId);
			if (goal !== void 0) goal.rounds += 1;
			else if (message.rewrite && entry.active !== void 0) await this.#retractRefusedReply(entry.active);
			return;
		}
		if (message.kind === "result" && message.success && message.userMessageUuid !== void 0) this.#goals.delete(entry.sessionId);
		if (message.kind === "command-started" || message.kind === "command-ended") this.#acknowledge(entry, message.commandUuid);
		if (message.kind === "result") {
			if (message.userMessageUuid !== void 0) this.#acknowledge(entry, message.userMessageUuid);
			for (const uuid of message.answeredPromptUuids ?? []) this.#acknowledge(entry, uuid);
		}
		if (message.kind === "command-ended") {
			const open = entry.active;
			if (open !== void 0 && open.unattributedResult !== void 0 && open.ownedPromptUuids.has(message.commandUuid) && open.phase === "primary") {
				this.#logger?.warn(`dsh-claude: prompt ${message.commandUuid} finished without a named result in ${entry.sessionId}; closing the turn`);
				await this.#completeTurn(entry, open, open.unattributedResult);
			}
			return;
		}
		if (message.kind === "scheduled-turn") {
			entry.scheduledTurnsOpen += 1;
			await this.#adoptScheduledTurn(entry, message);
			return;
		}
		if (message.kind === "command-started") {
			if (entry.active !== void 0) {
				entry.active.sawActivity = true;
				return;
			}
			if (entry.adoption !== void 0 || entry.orphanScheduledTurn === true || entry.sentPrompts.size > 0) return;
			entry.scheduledTurnsOpen += 1;
			await this.#adoptScheduledTurn(entry, {
				kind: "scheduled-turn",
				commandUuid: message.commandUuid,
				source: "foreign"
			});
			return;
		}
		const active = entry.active;
		if (active === void 0) {
			if (message.kind === "result") {
				const answeredSent = message.userMessageUuid !== void 0 && entry.sentPrompts.has(message.userMessageUuid) || (message.answeredPromptUuids ?? []).some((uuid) => entry.sentPrompts.has(uuid));
				for (const uuid of message.answeredPromptUuids ?? []) entry.sentPrompts.delete(uuid);
				if (message.userMessageUuid !== void 0) entry.sentPrompts.delete(message.userMessageUuid);
				else if (entry.scheduledTurnsOpen > 0) entry.scheduledTurnsOpen -= 1;
				if (entry.orphanScheduledTurn === true) {
					entry.orphanScheduledTurn = false;
					if (entry.state === "idle") this.#armIdleTimer(entry);
				}
				const keptMark = this.#keptMidTurn.get(entry.sessionId);
				const conversation = this.#conversationOf(entry);
				if (answeredSent && (message.queuedTurnCount ?? 0) === 0 && message.sessionId === conversation && this.#keptMidTurn.has(entry.sessionId) && (keptMark === void 0 || keptMark === conversation)) this.#keptMidTurn.delete(entry.sessionId);
			}
			return;
		}
		if (message.kind === "result") {
			if (entry.claudeSessionId === void 0) throw new ClaudeProtocolError("Claude Code sent a result before initialization");
			if (message.sessionId !== entry.claudeSessionId) throw new ClaudeProtocolError(`Claude Code result session ${message.sessionId} does not match ${entry.claudeSessionId}`);
			if (message.origin === "peer") await this.#appendSafely(active, {
				kind: "status",
				phase: "completed",
				title: "Answered a message from another Claude session"
			});
			const sentEarlier = message.userMessageUuid !== void 0 && entry.sentPrompts.delete(message.userMessageUuid);
			const foldedAnswer = (message.answeredPromptUuids ?? []).some((uuid) => uuid !== message.userMessageUuid && active.ownedPromptUuids.has(uuid));
			for (const uuid of message.answeredPromptUuids ?? []) entry.sentPrompts.delete(uuid);
			const scheduledResult = message.userMessageUuid === void 0 && entry.scheduledTurnsOpen > 0;
			if (scheduledResult) entry.scheduledTurnsOpen -= 1;
			if (scheduledResult && active.promptSent === true && active.phase !== "waiting-tasks" && !foldedAnswer) {
				await this.#completeProgressSegment(active, message);
				return;
			}
			if (message.userMessageUuid === void 0 && entry.namesPrompts && active.promptSent === true && active.phase === "primary" && !foldedAnswer) {
				this.#logger?.warn(`dsh-claude: a result naming no prompt arrived while ${active.promptUuid} is unanswered in ${entry.sessionId}; shown as progress`);
				active.unattributedResult = message;
				await this.#completeProgressSegment(active, message);
				return;
			}
			if (active.phase === "waiting-tasks") {
				await this.#completeProgressSegment(active, message);
				return;
			}
			if (message.userMessageUuid !== void 0 && !foldedAnswer && !active.ownedPromptUuids.has(message.userMessageUuid)) {
				if (sentEarlier) {
					this.#logger?.warn(`dsh-claude: absorbed a late result for an earlier prompt (${message.userMessageUuid}) in session ${entry.sessionId}`);
					await this.#completeProgressSegment(active, message);
					return;
				}
				if (active.phase === "follow-up") {
					if ((message.queuedTurnCount ?? 0) > 0) {
						await this.#completeProgressSegment(active, message);
						return;
					}
					await this.#completeTurn(entry, active, message);
					return;
				}
				if ((message.queuedTurnCount ?? 0) > 0) {
					this.#logger?.warn?.(`dsh-claude: absorbed foreign result for user message ${message.userMessageUuid} while active prompt ${active.promptUuid} is queued (${message.queuedTurnCount} turns remaining)`);
					await this.#completeProgressSegment(active, message);
					return;
				}
				throw new ClaudeProtocolError(`Claude Code result for user message ${message.userMessageUuid} does not match active request ${active.promptUuid}`);
			}
			if ((message.queuedTurnCount ?? 0) > 0) {
				await this.#completeProgressSegment(active, message);
				return;
			}
			await this.#completeTurn(entry, active, message);
			return;
		}
		if (message.kind === "protocol-error") throw new ClaudeProtocolError(`${message.title}: ${JSON.stringify(message.detail).slice(0, 1e3)}`);
		active.sawActivity = true;
		switch (message.kind) {
			case "text-delta":
				if (message.parentToolUseId !== void 0) return;
				this.#markFirstText(active, message.text);
				if (active.request !== void 0) active.request.streamed = true;
				active.sawTextDelta = true;
				active.text += message.text;
				active.transcriptText += message.text;
				await this.#upsertTranscriptText(active);
				active.firstOutputAt ??= Date.now();
				this.#emitProse(active, "text", message.text);
				return;
			case "assistant-text":
				if (message.parentToolUseId !== void 0) {
					if (active.subagentText.get(message.parentToolUseId) === message.text) return;
					active.subagentText.set(message.parentToolUseId, message.text);
					await this.#appendActivity(active, {
						kind: "text",
						phase: "completed",
						parentToolUseId: message.parentToolUseId,
						text: message.text
					});
					return;
				}
				if (active.request !== void 0) active.request.kept = true;
				if (!active.sawTextDelta) {
					this.#markFirstText(active, message.text);
					active.sawTextDelta = true;
					active.text += message.text;
					active.transcriptText += message.text;
					await this.#upsertTranscriptText(active);
					active.firstOutputAt ??= Date.now();
					this.#emitProse(active, "text", message.text);
				}
				return;
			case "thinking":
				if (message.parentToolUseId !== void 0) return;
				if (message.phase === "updated") {
					active.thinking += message.text;
					return;
				}
				active.thinking = message.text;
				if (active.request !== void 0) active.request.kept = true;
				await this.#appendActivity(active, {
					kind: "thinking",
					phase: "completed",
					title: "Claude thinking",
					summary: message.text
				});
				if (active.native) this.#emitProse(active, "reasoning", message.text);
				return;
			case "tool-call": {
				if (message.parentToolUseId === void 0 && active.request !== void 0) active.request.kept = true;
				let anchored = false;
				if (message.parentToolUseId === void 0 && active.steps?.call(message.toolUseId, message.toolName, message.input, message.messageId) === true) {
					this.#closeTranscriptTextSegment(active);
					active.stepProse.push(...active.segment.splice(0));
					active.segmentBreak = true;
				} else if (message.parentToolUseId === void 0) {
					this.#closeTranscriptTextSegment(active);
					const hostRow = active.rows?.call(message.toolUseId, message.toolName, message.input, rowProse(active)) === true;
					if (hostRow) active.steps?.rowWritten(message.toolUseId);
					const placed = hostRow ? "row" : active.rows?.anchor(message.toolUseId, message.toolName, rowProse(active)) ?? "none";
					if (placed !== "none") {
						active.segment.length = 0;
						this.#liveReset(active);
						anchored = placed === "anchored";
					} else if (active.rows !== void 0) active.output.push({ type: "live-break" });
					active.segmentBreak = true;
				}
				await this.#appendActivity(active, {
					...anchored ? { anchored: true } : {},
					kind: message.parentToolUseId === void 0 ? "tool-call" : "subagent",
					phase: "started",
					toolUseId: message.toolUseId,
					...message.parentToolUseId === void 0 ? {} : { parentToolUseId: message.parentToolUseId },
					toolName: message.toolName,
					title: message.toolName,
					summary: message.parentToolUseId === void 0 ? rootCallSummary(message.toolName, message.input) : `Subagent called ${message.toolName}`,
					detail: message.input
				});
				if (message.toolName === "TodoWrite" && message.parentToolUseId === void 0) {
					const todos = todosFromTodoWrite(message.input);
					if (todos !== void 0) await this.#writeTodos(active, todos);
				} else if (entry.taskBoard.call(message.toolName, message.toolUseId, message.input)) await this.#writeTodos(active, entry.taskBoard.todos());
				if (message.parentToolUseId === void 0) {
					active.openCalls.set(message.toolUseId, message.toolName);
					rememberBashCommand(entry.bashCommands, message.toolUseId, message.toolName, message.input);
					this.#armAutoBackground(entry, active, message.toolUseId, message.toolName, message.input);
				}
				return;
			}
			case "tool-result": {
				const calledTool = active.openCalls.get(message.toolUseId);
				active.openCalls.delete(message.toolUseId);
				if (message.parentToolUseId === void 0) {
					active.rows?.result(message.toolUseId, message.content ?? message.output, message.isError);
					active.steps?.result(message.toolUseId, message.content ?? message.output, message.isError);
				}
				this.#disarmAutoBackground(active, message.toolUseId);
				const boardChanged = entry.taskBoard.result(message.toolUseId, [message.output, message.content], message.isError);
				const records = (calledTool === "TaskCreate" || calledTool === "TaskUpdate") && entry.claudeSessionId !== void 0 ? await readClaudeTaskRecords(claudeTasksDir(entry.claudeSessionId)) : void 0;
				const onDisk = records === void 0 ? void 0 : todosOf(records);
				if (records !== void 0 && entry.claudeSessionId !== void 0) this.#syncTree(active, records, entry.claudeSessionId);
				if (onDisk !== void 0) await this.#writeTodos(active, onDisk);
				else if (boardChanged) await this.#writeTodos(active, entry.taskBoard.todos());
				await this.#appendActivity(active, {
					kind: message.parentToolUseId === void 0 ? "tool-result" : "subagent",
					phase: message.isError ? "failed" : "completed",
					toolUseId: message.toolUseId,
					...message.parentToolUseId === void 0 ? {} : { parentToolUseId: message.parentToolUseId },
					title: message.isError ? "Tool failed" : "Tool completed",
					detail: message.output,
					isError: message.isError
				});
				return;
			}
			case "subagent":
				await this.#appendActivity(active, {
					kind: "subagent",
					phase: message.phase,
					...message.taskId === void 0 ? {} : { taskId: message.taskId },
					title: message.title,
					summary: message.summary,
					detail: message.detail,
					isError: message.phase === "failed"
				});
				return;
			case "request-timing":
				if (message.parentToolUseId !== void 0) return;
				if (message.phase === "start") {
					if (active.handoff) active.handoff.timing.firstFrameMs ??= performance.now() - active.handoff.submitted;
					await this.#retractUnkeptProse(active);
					active.request = {
						segmentLength: active.segment.length,
						...active.segment.length === 0 ? {} : { lastText: active.segment.at(-1).text },
						textLength: active.text.length,
						transcriptTextLength: active.transcriptText.length,
						sawTextDelta: active.sawTextDelta,
						streamed: false,
						kept: false
					};
					active.requestOutputAt = void 0;
				} else if (message.phase === "token") {
					if (active.handoff) active.handoff.timing.firstBlockMs ??= performance.now() - active.handoff.submitted;
					active.requestOutputAt ??= Date.now();
					if (!active.outputStarted) {
						active.outputStarted = true;
						active.output.push({
							type: "output-started",
							kind: outputKind(message.blockType)
						});
					}
				} else {
					active.steps?.endMessage();
					const outputTokens = message.outputTokens ?? 0;
					if (active.requestOutputAt !== void 0 && outputTokens > 0) {
						active.decodeMs += Math.max(0, Date.now() - active.requestOutputAt);
						active.decodeTokens += outputTokens;
					}
					active.requestOutputAt = void 0;
				}
				return;
			case "request-usage":
				if (message.parentToolUseId !== void 0) return;
				if ((message.usage.inputTokens ?? 0) + (message.usage.cacheReadTokens ?? 0) + (message.usage.cacheCreationTokens ?? 0) > 0) active.requestUsage = message.usage;
				return;
			case "compaction":
				this.#closeTranscriptTextSegment(active);
				await this.#appendActivity(active, {
					kind: "compaction",
					phase: "completed",
					title: "Claude compacted the conversation",
					detail: {
						...message.trigger === void 0 ? {} : { trigger: message.trigger },
						...message.preTokens === void 0 ? {} : { preTokens: message.preTokens },
						...message.postTokens === void 0 ? {} : { postTokens: message.postTokens },
						...message.durationMs === void 0 ? {} : { durationMs: message.durationMs }
					}
				});
				return;
			case "unknown":
				if (entry.reportedUnknownTypes.has(message.type)) return;
				entry.reportedUnknownTypes.add(message.type);
				await this.#appendActivity(active, {
					kind: "warning",
					phase: "completed",
					title: message.title,
					detail: message.detail
				});
				return;
			case "status":
			case "warning":
				await this.#appendActivity(active, {
					kind: message.kind === "status" ? "status" : "warning",
					phase: "completed",
					title: message.title,
					..."summary" in message ? { summary: message.summary } : {},
					..."detail" in message ? { detail: message.detail } : {}
				});
				if (message.kind === "status") {
					const resetAt = rateLimitResetAt(message.detail);
					if (resetAt !== void 0) active.rateLimitResetAt = resetAt;
				}
				return;
			case "permission-denied":
				active.rows?.result(message.toolUseId, message.summary ?? "Permission denied", true);
				active.steps?.result(message.toolUseId, message.summary ?? "Permission denied", true);
				await this.#appendActivity(active, {
					kind: "permission",
					phase: "denied",
					toolUseId: message.toolUseId,
					toolName: message.toolName,
					title: message.toolName,
					summary: message.summary
				});
				return;
		}
	}
	#markFirstText(active, text) {
		const sample = active.handoff;
		if (sample && sample.timing.firstTextMs === void 0 && text.trim()) sample.timing.firstTextMs = performance.now() - sample.submitted;
	}
	/** The turn's accounting with its wall clock attached. The transcript draws
	*  this line itself under the plugin renderer: activities carry no
	*  timestamps, so a duration it did not measure is a duration nobody has. */
	#timedUsage(active, usage) {
		const now = Date.now();
		return {
			...usage,
			...active.handoff ? { handoff: active.handoff.timing } : {},
			durationMs: Math.max(0, now - active.startedAt),
			...active.firstOutputAt === void 0 ? {} : { ttftMs: Math.max(0, active.firstOutputAt - active.startedAt) },
			...active.decodeMs > 0 && active.decodeTokens > 0 ? {
				decodeMs: active.decodeMs,
				decodeTokens: active.decodeTokens
			} : {}
		};
	}
	/** Merge one task lifecycle message into the session's task board. */
	async #trackTask(entry, message, taskId, originTurn) {
		const previous = entry.tasks.get(taskId);
		const next = {
			taskId,
			description: message.description ?? previous?.description ?? message.title,
			status: message.taskStatus ?? previous?.status ?? "running"
		};
		const resolvedOriginTurn = previous?.originTurn ?? originTurn;
		if (resolvedOriginTurn !== void 0) next.originTurn = resolvedOriginTurn;
		const toolUseId = message.toolUseId ?? previous?.toolUseId;
		if (toolUseId !== void 0) next.toolUseId = toolUseId;
		const subagentType = message.subagentType ?? previous?.subagentType;
		if (subagentType !== void 0) next.subagentType = subagentType;
		const taskType = message.taskType ?? previous?.taskType;
		if (taskType !== void 0) next.taskType = taskType;
		const lastToolName = message.lastToolName ?? previous?.lastToolName;
		if (lastToolName !== void 0) next.lastToolName = lastToolName;
		const summary = message.summary ?? previous?.summary;
		if (summary !== void 0) next.summary = summary;
		const usage = message.usage ?? previous?.usage;
		if (usage !== void 0) next.usage = usage;
		if (previous?.backgrounded === true || message.backgrounded === true) next.backgrounded = true;
		const workflowName = message.workflowName ?? previous?.workflowName;
		if (workflowName !== void 0) next.workflowName = workflowName;
		const workflow = message.workflow ?? previous?.workflow;
		if (workflow !== void 0) next.workflow = workflow;
		if (previous?.result !== void 0) next.result = previous.result;
		if (next.status !== "running" && next.result === void 0 && next.taskType === "local_workflow" && message.outputFile !== void 0) {
			const result = await workflowResult(message.outputFile);
			if (result !== void 0) next.result = result;
		}
		if (message.workflow !== void 0) this.#hostJobs?.log(entry.sessionId, taskId, workflowLogLines(previous?.workflow, message.workflow));
		if (next.result !== void 0 && previous?.result === void 0) this.#hostJobs?.log(entry.sessionId, taskId, ["", next.result]);
		entry.tasks.set(taskId, next);
		const settled = next.status !== "running";
		if (next.taskType === "local_workflow") {
			this.#watchWorkflowAgents(entry);
			if (settled) await this.#readWorkflowAgents(entry);
		}
		if (next.status !== "running") {
			if (message.outputFile === void 0) this.#hostJobs?.settleSoon(entry.sessionId, taskId, next.status, message.summary);
			else this.#hostJobs?.settled(entry.sessionId, taskId, next.status, message.summary, message.outputFile);
		} else if (message.phase === "started") {
			if ((message.backgrounded === true || hostJobKind(next.taskType) === "subagent") && message.skipTranscript !== true) this.#hostJobs?.started(entry.sessionId, taskId, hostJobKind(next.taskType), hostJobLabel(next, entry.bashCommands), () => entry.query.stopTask(taskId));
		} else {
			const line = message.workflow === void 0 ? hostJobProgress(message) : workflowProgressLine(message.workflow);
			if (line !== void 0) this.#hostJobs?.progress(entry.sessionId, taskId, line);
		}
		await this.#scheduleTasksSnapshot(entry, settled);
		if (settled) await this.#continueAfterTasks(entry);
	}
	#watchWorkflowAgents(entry) {
		if (entry.workflowPoll !== void 0) return;
		entry.workflowPoll = setInterval(() => {
			this.#readWorkflowAgents(entry);
		}, WORKFLOW_POLL_MS);
		entry.workflowPoll.unref?.();
	}
	/** Copy what Workflow agents did since the last read into the activity log,
	*  under one parent key per agent, so each opens as a teammate. The CLI
	*  streams none of it (see workflow-transcripts.ts). Reads run one at a time;
	*  the returned promise settles when this one is done. */
	#readWorkflowAgents(entry) {
		const next = (entry.workflowReading ?? Promise.resolve()).then(() => this.#readWorkflowAgentsOnce(entry)).catch((error) => {
			this.#logger?.warn(`dsh-claude: could not read workflow agent transcripts: ${String(error)}`);
		});
		entry.workflowReading = next;
		return next;
	}
	async #readWorkflowAgentsOnce(entry) {
		const workflows = [...entry.tasks.values()].filter((task) => task.taskType === "local_workflow");
		const marks = entry.workflowAgents ??= /* @__PURE__ */ new Map();
		if (entry.workflowWritten === void 0 && workflows.some((task) => (task.workflow?.agents.length ?? 0) > 0)) entry.workflowWritten = await this.#writtenWorkflowRows(entry.sessionId, marks);
		const agents = workflows.flatMap((task) => (task.workflow?.agents ?? []).filter((agent) => agent.agentId !== void 0 && marks.get(agent.agentId) !== "ended").map((agent) => ({
			agent,
			taskStatus: task.status,
			call: task.toolUseId,
			phase: task.workflow?.phases.find((phase) => phase.index === agent.phaseIndex)?.title
		})));
		if (agents.length === 0 && !workflows.some((task) => task.status === "running") && entry.workflowPoll !== void 0) {
			clearInterval(entry.workflowPoll);
			entry.workflowPoll = void 0;
		}
		const active = entry.active;
		const claudeSessionId = entry.claudeSessionId;
		if (agents.length === 0 || active === void 0 || claudeSessionId === void 0) return;
		const written = entry.workflowWritten ??= /* @__PURE__ */ new Set();
		const lines = await this.#workflowTranscripts.read(claudeSessionId, agents.map(({ agent }) => agent.agentId));
		for (const { agent, taskStatus, call, phase } of agents) {
			const parentToolUseId = workflowAgentParent(agent.agentId);
			const ended = workflowAgentEnd(agent.state) ?? (taskStatus === "running" ? void 0 : taskStatus === "completed" ? "completed" : "failed");
			let batch = lines.get(agent.agentId);
			if (!marks.has(agent.agentId) && (batch !== void 0 || ended !== void 0)) {
				marks.set(agent.agentId, "started");
				const prompt = workflowAgentPrompt(batch);
				await this.#appendActivity(active, {
					kind: "subagent",
					phase: "started",
					parentToolUseId,
					taskId: agent.agentId,
					title: agent.label,
					...agent.model === void 0 ? {} : { summary: agent.model },
					detail: {
						...prompt === void 0 ? {} : { prompt },
						...call === void 0 ? {} : { workflowCall: call },
						...phase === void 0 ? {} : { phase }
					}
				});
			}
			if (!marks.has(agent.agentId)) continue;
			while (batch !== void 0) {
				for (const line of batch) {
					if (line === null || typeof line !== "object") continue;
					const record = line;
					if (record.type !== "assistant" && record.type !== "user") continue;
					for (const message of normalizeSdkMessage({
						...record,
						parent_tool_use_id: parentToolUseId
					})) await this.#appendWorkflowAgentMessage(active, message, written);
				}
				batch = ended === void 0 ? void 0 : (await this.#workflowTranscripts.read(claudeSessionId, [agent.agentId])).get(agent.agentId);
			}
			if (ended !== void 0) {
				marks.set(agent.agentId, "ended");
				this.#workflowTranscripts.forget([agent.agentId]);
				await this.#appendActivity(active, {
					kind: "subagent",
					phase: ended,
					parentToolUseId,
					taskId: agent.agentId,
					title: agent.label,
					...ended === "failed" ? { isError: true } : {}
				});
			}
		}
	}
	/** What earlier processes wrote for Workflow agents. A DSH restart or a new
	*  Claude process reads each transcript from its start again; these keys
	*  keep it from writing the same rows twice. Seeds `marks` as well. */
	async #writtenWorkflowRows(sessionId, marks) {
		const written = /* @__PURE__ */ new Set();
		const projection = await this.#sidecar.read(sessionId).catch(() => void 0);
		for (const activity of projection?.activities ?? []) {
			if (!isWorkflowAgentParent(activity.parentToolUseId)) continue;
			const key = workflowRowKey(activity);
			if (key !== void 0) written.add(key);
			if (activity.kind === "subagent" && activity.toolUseId === void 0 && activity.taskId !== void 0) {
				const ended = activity.phase === "completed" || activity.phase === "failed";
				if (ended || !marks.has(activity.taskId)) marks.set(activity.taskId, ended ? "ended" : "started");
			}
		}
		return written;
	}
	async #appendWorkflowAgentMessage(active, message, written) {
		let input;
		if (message.kind === "assistant-text" && message.parentToolUseId !== void 0) input = {
			kind: "text",
			phase: "completed",
			parentToolUseId: message.parentToolUseId,
			text: message.text
		};
		else if (message.kind === "tool-call" && message.parentToolUseId !== void 0) input = {
			kind: "subagent",
			phase: "started",
			toolUseId: message.toolUseId,
			parentToolUseId: message.parentToolUseId,
			toolName: message.toolName,
			title: message.toolName,
			summary: `Subagent called ${message.toolName}`,
			detail: message.input
		};
		else if (message.kind === "tool-result" && message.parentToolUseId !== void 0) input = {
			kind: "subagent",
			phase: message.isError ? "failed" : "completed",
			toolUseId: message.toolUseId,
			parentToolUseId: message.parentToolUseId,
			title: message.isError ? "Tool failed" : "Tool completed",
			detail: message.output,
			isError: message.isError
		};
		if (input === void 0) return;
		const key = workflowRowKey(input);
		if (key !== void 0) {
			if (written.has(key)) return;
			written.add(key);
		}
		await this.#appendActivity(active, input);
	}
	/** Fold the background-task level signal into the board (REPLACE semantics
	*  for the backgrounded flag: only the listed tasks are detached). */
	async #trackBackgroundLevel(entry, tasks, originTurn) {
		const live = new Set(tasks.map((task) => task.taskId));
		let changed = false;
		for (const task of tasks) {
			if (task.ambient !== true) this.#hostJobs?.started(entry.sessionId, task.taskId, hostJobKind(task.taskType), hostJobLabel(task, entry.bashCommands), () => entry.query.stopTask(task.taskId));
			const existing = entry.tasks.get(task.taskId);
			if (existing === void 0) {
				entry.tasks.set(task.taskId, {
					taskId: task.taskId,
					description: task.description,
					status: "running",
					...originTurn === void 0 ? {} : { originTurn },
					...task.taskType === void 0 ? {} : { taskType: task.taskType },
					backgrounded: true
				});
				changed = true;
			} else if (existing.backgrounded !== true || existing.status !== "running") {
				entry.tasks.set(task.taskId, {
					...existing,
					status: "running",
					backgrounded: true
				});
				changed = true;
			}
		}
		for (const task of entry.tasks.values()) if (task.backgrounded === true && task.status === "running" && !live.has(task.taskId)) {
			this.#hostJobs?.removed(entry.sessionId, task.taskId);
			entry.tasks.set(task.taskId, {
				...task,
				status: "completed"
			});
			changed = true;
		}
		if (changed) {
			await this.#scheduleTasksSnapshot(entry, true);
			await this.#continueAfterTasks(entry);
		}
	}
	#hasRunningTasks(entry, active) {
		return [...entry.tasks.values()].some((task) => {
			if (task.status !== "running") return false;
			if (task.originTurn !== void 0 && active?.cursor?.turn !== void 0 && task.originTurn !== active.cursor.turn) return false;
			return task.backgrounded === true || hostJobKind(task.taskType) === "subagent" || task.taskType === "local_agent" || task.taskType === "in_process_teammate";
		});
	}
	async #continueAfterTasks(entry) {
		const active = entry.active;
		if (active === void 0 || active.phase !== "waiting-tasks" || this.#hasRunningTasks(entry, active)) return;
		active.phase = "follow-up";
		active.promptUuid = randomUUID();
		active.ownedPromptUuids.add(active.promptUuid);
		active.sawTextDelta = false;
		active.text = "";
		this.#closeTranscriptTextSegment(active);
		active.thinking = "";
		await this.#appendSafely(active, {
			kind: "status",
			phase: "updated",
			title: "Claude Code is reporting background task results"
		});
		active.promptSent = true;
		entry.sentPrompts.add(active.promptUuid);
		entry.input.push(sdkUserMessage(BACKGROUND_TASK_REPORT_PROMPT, active.promptUuid));
	}
	/** Persist the task board. Settled transitions flush immediately; progress
	*  ticks throttle to one snapshot per second to bound log volume. */
	async #scheduleTasksSnapshot(entry, immediate) {
		const THROTTLE_MS = 1e3;
		const elapsed = Date.now() - entry.taskSnapshotAt;
		if (!immediate && elapsed < THROTTLE_MS) {
			if (entry.taskSnapshotTimer === void 0) {
				entry.taskSnapshotTimer = setTimeout(() => {
					entry.taskSnapshotTimer = void 0;
					this.#flushTasksSnapshot(entry);
				}, THROTTLE_MS - elapsed);
				entry.taskSnapshotTimer.unref?.();
			}
			return;
		}
		await this.#flushTasksSnapshot(entry);
	}
	async #flushTasksSnapshot(entry) {
		if (entry.taskSnapshotTimer !== void 0) {
			clearTimeout(entry.taskSnapshotTimer);
			entry.taskSnapshotTimer = void 0;
		}
		entry.taskSnapshotAt = Date.now();
		await this.#sidecar.writeTasks(entry.sessionId, [...entry.tasks.values()]).catch(() => void 0);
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
	#reportedUsage(active, result) {
		const prompt = active.requestUsage;
		if (prompt === void 0) return result.usage;
		return {
			...prompt,
			...result.usage.outputTokens === void 0 ? {} : { outputTokens: result.usage.outputTokens }
		};
	}
	async #completeProgressSegment(active, result) {
		if (!active.sawTextDelta && active.text.length === 0 && result.text !== void 0) {
			this.#markFirstText(active, result.text);
			active.text = result.text;
			active.transcriptText = result.text;
			await this.#upsertTranscriptText(active);
			this.#emitProse(active, "text", result.text);
		}
		await this.#upsertTranscriptText(active);
		if (active.rows !== void 0 && active.segment.length > 0 && active.rows.settleProse(rowProse(active))) {
			active.segment.length = 0;
			this.#liveReset(active);
		}
		active.segmentBreak = true;
		active.output.push({
			type: "segment-complete",
			text: active.text
		});
		active.sawTextDelta = false;
		active.text = "";
		this.#closeTranscriptTextSegment(active);
		active.thinking = "";
	}
	/** The turn's accounting, recorded once the turn is actually over.
	*
	*  A turn that hands off to background tasks passes through the same result
	*  handling on its way to `waiting-tasks`, and recording there drew a closing
	*  total under a turn that was still running. */
	async #recordTurnUsage(entry, active, result) {
		if (result.usage.inputTokens === void 0 && result.usage.outputTokens === void 0 && result.usage.cumulativeCostUsd === void 0) return;
		const reported = result.usage.cumulativeCostUsd;
		const cumulative = await this.#sessionCost(entry, reported);
		const usage = cumulative === void 0 || reported === void 0 ? result.usage : {
			...result.usage,
			cumulativeCostUsd: cumulative,
			processCostUsd: reported
		};
		await this.#appendSafely(active, {
			kind: "usage",
			phase: "completed",
			title: "Claude usage",
			summary: usageSummary(usage),
			usage: this.#timedUsage(active, usage)
		});
		active.output.push({
			type: "usage",
			usage: this.#reportedUsage(active, result)
		});
	}
	/** What each session has spent across every process it has used, and the
	*  last counter value Claude Code reported for it. */
	#sessionCostTotals = /* @__PURE__ */ new Map();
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
	async #sessionCost(entry, reported) {
		if (reported === void 0) return void 0;
		const sessionId = entry.sessionId;
		const state = this.#sessionCostTotals.get(sessionId) ?? await this.#persistedSessionCost(sessionId);
		if (entry.costReading !== void 0) state.total += Math.max(0, reported - entry.costReading);
		else if (state.counter !== void 0) state.total += reported >= state.counter ? reported - state.counter : reported;
		else if (entry.expectedResume !== void 0 && state.total > 0) state.total = reported;
		else state.total += reported;
		state.counter = reported;
		entry.costReading = reported;
		this.#sessionCostTotals.set(sessionId, state);
		return state.total;
	}
	async #persistedSessionCost(sessionId) {
		try {
			const { activities } = await this.#sidecar.read(sessionId);
			for (let index = activities.length - 1; index >= 0; index -= 1) {
				const usage = activities[index].usage;
				const cost = usage?.cumulativeCostUsd;
				if (activities[index].kind === "usage" && typeof cost === "number" && Number.isFinite(cost)) {
					const counter = usage?.processCostUsd;
					return {
						total: cost,
						counter: typeof counter === "number" && Number.isFinite(counter) ? counter : void 0
					};
				}
			}
		} catch {}
		return {
			total: 0,
			counter: void 0
		};
	}
	/** A running CLI keeps its original credentials until the next turn. The
	*  Host stops its driver on error, so wait for idle before waking it. */
	async #resumeAfterLimit(entry, active) {
		const { agent, cursor } = active;
		if (active.loopTurn || !active.promptSent || !entry.claudeSessionId || isGatewayModel(claudeModelValue(entry.model))) return;
		const target = agent.model?.current();
		if (!target || !isClaudeProvider(target.provider) || !isGatewayModel(target.model)) return;
		const events = agent.session.snapshotEvents();
		const start = events.findLastIndex((event) => event.type === "turn/start");
		const pick = events.findLastIndex((event) => event.type === "model/selection");
		if (start < 0 || pick <= start || latestTurnStarted(events) !== cursor.turn) return;
		const selected = events[pick].data;
		if (selected.provider !== target.provider || selected.model !== target.model) return;
		await agent.whenIdle();
		if (this.#hostStopping() || active.aborted || active.signal?.aborted || this.#entries.get(entry.sessionId) !== entry || entry.state !== "idle") return;
		const current = agent.model.current();
		if (current?.provider !== target.provider || current.model !== target.model || agent.inbox.nextStep.length) return;
		const settled = agent.session.snapshotEvents();
		const end = settled.findLast((event) => event.type === "turn/end")?.data;
		if (latestTurnStarted(settled) !== cursor.turn || end?.turn !== cursor.turn || end.reason?.kind !== "error") return;
		const tail = agent.inbox.nextTurn.at(-1);
		if (tail) {
			if (!agent.inbox.remove(tail.id)) return;
			try {
				agent.followup(tail);
			} catch (error) {
				if (!agent.inbox.nextTurn.some((item) => item.id === tail.id)) agent.inbox.append("next-turn", tail);
				throw error;
			}
			return;
		}
		if (active.deferredForGateway) return;
		this.#followup(entry.sessionId, "前一模型已达限额。请按最后一条用户指令继续，避免重复操作。", "continuing after a model switch", "resume");
	}
	async #completeTurn(entry, active, result) {
		if (entry.active !== active) return;
		if (active.aborted) {
			await this.#upsertTranscriptText(active);
			await this.#flushTranscript(active);
			await this.#settleOpenCalls(active, "Cancelled with the turn");
			await this.#appendSafely(active, {
				kind: "status",
				phase: "failed",
				title: "Claude Code turn cancelled"
			});
			entry.active = void 0;
			entry.state = "idle";
			entry.lastUsedAt = Date.now();
			await this.#recordChainAnchor(entry, active);
			this.#checkpointProjection(entry);
			this.#armIdleTimer(entry);
			this.#notifyCapacityChange();
			this.#scheduleLimitReconciliation();
			return;
		}
		const unmatchedDenials = (result.permissionDenials ?? []).filter((denial) => !active.deniedToolUseIds.has(denial.toolUseId));
		if (unmatchedDenials.length > 0) await this.#appendSafely(active, {
			kind: "permission",
			phase: "denied",
			title: "Claude Code auto-denied tool calls",
			summary: unmatchedDenials.map((denial) => denial.toolName).join(", ")
		});
		if (!result.success) {
			await this.#recordTurnUsage(entry, active, result);
			if (!active.sawTextDelta && active.text.length === 0 && result.text !== void 0) {
				active.text = result.text;
				active.transcriptText = result.text;
				await this.#upsertTranscriptText(active);
				this.#emitProse(active, "text", result.text);
			}
			await this.#upsertTranscriptText(active);
			await this.#flushTranscript(active);
			const collected = result.errors?.filter((entry) => entry.trim().length > 0).join("\n");
			const message = (collected !== void 0 && collected.length > 0 ? collected : void 0) ?? result.failureDetail ?? (result.terminalReason !== void 0 ? `Claude Code failed the turn (${result.terminalReason})` : "Claude Code failed the turn");
			await this.#appendSafely(active, {
				kind: "error",
				phase: "failed",
				title: "Claude Code turn failed",
				summary: message,
				isError: true
			});
			this.#writeSegment(active);
			active.rows?.settle("Claude Code failed the turn");
			active.steps?.settle("Claude Code failed the turn");
			if (usageLimitReached(result.terminalReason, [message, result.failureDetail])) this.#resumeAfterLimit(entry, active).catch((error) => {
				this.#logger?.warn(`dsh-claude: cannot resume after a model switch: ${String(error)}`);
			});
			active.output.fail(new Error(message));
		} else {
			if (!active.sawTextDelta && active.text.length === 0 && result.text !== void 0) {
				this.#markFirstText(active, result.text);
				active.text = result.text;
				active.transcriptText = result.text;
				await this.#upsertTranscriptText(active);
				this.#emitProse(active, "text", result.text);
			}
			await this.#upsertTranscriptText(active);
			if ((active.phase === "primary" || active.phase === "follow-up") && this.#hasRunningTasks(entry, active)) {
				active.phase = "waiting-tasks";
				await this.#appendSafely(active, {
					kind: "status",
					phase: "updated",
					title: "Claude Code is waiting for background tasks"
				});
				await this.#completeProgressSegment(active, result);
				return;
			}
			await this.#recordTurnUsage(entry, active, result);
			await this.#appendSafely(active, {
				kind: "status",
				phase: "completed",
				title: "Claude Code turn completed"
			});
			this.#markAnswer(active);
			await this.#flushTranscript(active);
			active.rows?.settle("Claude Code finished the turn before this tool answered");
			active.steps?.settle("Claude Code finished the turn before this tool answered");
			if (active.rows !== void 0 && active.segment.length > 0) {
				active.output.push({
					type: "blocks",
					blocks: active.segment.splice(0).filter((block) => !active.liveDrawn.has(block))
				});
				active.liveText.clear();
			}
			active.output.push({
				type: "complete",
				text: active.text
			});
			active.output.close();
		}
		if (active.loopTurn && !result.success && active.rateLimitResetAt === void 0 && this.#limitResetAt !== void 0 && /\b429\b|rate.?limit|hit your .{0,40}limit/iu.test([...result.errors ?? [], result.failureDetail ?? ""].join(" "))) this.#afterRefusedLoopTurn(entry, active, result, this.#limitResetAt).catch((error) => {
			this.#logger?.warn(`dsh-claude: cannot plan the restart of the /loop in ${entry.sessionId}: ${errorSummary(error)}`);
		});
		else this.#afterLoopTurn(entry, active, result);
		if (active.signal !== void 0 && active.abortListener !== void 0) active.signal.removeEventListener("abort", active.abortListener);
		entry.active = void 0;
		entry.state = "idle";
		entry.lastUsedAt = Date.now();
		await this.#recordChainAnchor(entry, active);
		this.#checkpointProjection(entry);
		this.#armIdleTimer(entry);
		this.#notifyCapacityChange();
		this.#scheduleLimitReconciliation();
		this.#learnContextWindow(entry);
	}
	/** Tell every reader where this session's delta stream ended.
	*
	*  A reader that lost the turn's last delta has nothing later to reveal the
	*  hole, and a settled turn produces nothing further -- so a finished tool
	*  group would keep pulsing until the session was reopened by hand. Last
	*  line of the turn, best effort: presentation must never unsettle it. */
	#checkpointProjection(entry) {
		try {
			this.#sidecar.checkpoint(entry.sessionId);
		} catch {}
	}
	/** Pin the working tree this turn is about to change, so a rewind of it can
	*  put the checkout back where the turn found it.
	*
	*  Awaited, and deliberately: a snapshot taken after Claude's first edit
	*  would restore to a state that never existed. It costs one `git add -A`
	*  against a throwaway index per turn, and best effort throughout -- a
	*  session with no repository simply never offers a file rewind. */
	async #captureWorktree(entry, turn) {
		try {
			const tree = await captureWorktreeTree(this.#runtime, entry.cwd);
			if (tree === void 0) return;
			await this.#sidecar.recordRewindSnapshot(entry.sessionId, turn, tree);
		} catch {}
	}
	/** Pin where Claude's chain ended for the DSH turn that just settled, so a
	*  later rewind of the following turn can fork exactly here. Best effort:
	*  a missing anchor only makes a rewind fall back to an earlier turn. */
	async #recordChainAnchor(entry, active) {
		const uuid = entry.lastChainUuid;
		if (uuid === void 0) return;
		try {
			await this.#sidecar.recordRewindAnchor(entry.sessionId, active.cursor.turn, uuid);
		} catch {}
	}
	async #upsertTranscriptText(active) {
		if (active.transcriptText.length === 0 && active.transcriptTextOrdinal === void 0) return;
		const ordinal = active.transcriptTextOrdinal ?? active.cursor.nextOrdinal++;
		active.transcriptTextOrdinal = ordinal;
		try {
			this.#sidecar.appendTranscriptText(active.agent.id, {
				text: active.transcriptText,
				...active.native ? { renderer: "native" } : {},
				turn: active.cursor.turn,
				step: active.cursor.step,
				ordinal
			});
		} catch {}
	}
	async #flushTranscript(active) {
		await this.#sidecar.flushTranscriptText(active.agent.id).catch(() => {
			this.#logger?.warn("dsh-claude: transcript flush failed. Pending text remains in memory.");
		});
	}
	/** Hand the closing prose segment to the Host as the turn's answer.
	*
	*  Host 0.1.7 folds a finished turn behind a disclosure and keeps only the
	*  final assistant answer outside it. Under the plugin renderer the answer
	*  would otherwise be empty, folding Claude's reply away with the rest of
	*  the turn. The segment is re-stamped so the plugin transcript stops
	*  drawing it; a turn that ended on a tool call has no closing prose and
	*  hands nothing over. */
	#markAnswer(active) {
		if (active.native || active.transcriptText.trim().length === 0 || active.transcriptTextOrdinal === void 0) return;
		try {
			this.#sidecar.appendTranscriptText(active.agent.id, {
				text: active.transcriptText,
				answer: true,
				turn: active.cursor.turn,
				step: active.cursor.step,
				ordinal: active.transcriptTextOrdinal
			});
		} catch {}
		active.output.push({
			type: "answer",
			text: active.transcriptText
		});
	}
	/** Drop the prose of a response Claude Code retracted: it streamed text
	*  and was then replaced by a retry, with no assistant message of its own
	*  (seen 2026-12-10: "The previous response failed to produce a valid tool
	*  call", the text being the call written as XML). */
	async #retractUnkeptProse(active) {
		const request = active.request;
		active.request = void 0;
		if (request === void 0 || !request.streamed || request.kept) return;
		await this.#retractRequestProse(active, request);
	}
	/** Drop the prose of the reply a Stop hook refused: Claude answers again
	*  in the next request, so only that answer stays. The refused reply was
	*  the response's whole output (a stop comes only after a response with no
	*  tool call). Without request marks there is nothing to cut back to. */
	async #retractRefusedReply(active) {
		const request = active.request;
		active.request = void 0;
		if (request === void 0) return;
		await this.#retractRequestProse(active, request);
	}
	/** Cut the turn's prose back to where `request` started. */
	async #retractRequestProse(active, request) {
		active.segment.length = Math.min(active.segment.length, request.segmentLength);
		if (request.lastText !== void 0 && active.segment.length > 0) {
			const last = active.segment[active.segment.length - 1];
			const restored = {
				type: last.type,
				text: request.lastText
			};
			active.segment[active.segment.length - 1] = restored;
			if (active.liveDrawn.delete(last)) active.liveDrawn.add(restored);
		}
		const retracted = active.text.length - request.textLength;
		active.text = active.text.slice(0, request.textLength);
		active.transcriptText = active.transcriptText.slice(0, request.transcriptTextLength);
		active.sawTextDelta = request.sawTextDelta;
		this.#liveReset(active, retracted);
		await this.#upsertTranscriptText(active);
	}
	/** The live block ends empty: its prose is drawn elsewhere now. */
	#liveReset(active, retracted) {
		active.liveText.clear();
		active.output.push(retracted === void 0 ? { type: "live-reset" } : {
			type: "live-reset",
			retracted
		});
	}
	/** Send Claude's prose or thinking toward the Host. With native tool rows
	*  it is kept in order in the segment, written as a row at the next tool
	*  call or sent as the final blocks; otherwise it streams as before. */
	#emitProse(active, type, text) {
		if (active.aborted) return;
		if (active.rows === void 0) {
			active.output.push(type === "text" ? {
				type: "text-delta",
				text
			} : {
				type: "thinking",
				text
			});
			return;
		}
		if (type === "text") active.output.push({
			type: "live-text",
			text
		});
		const last = active.segment.at(-1);
		const joins = type === "text" && last?.type === "text" && active.segmentBreak !== true;
		active.segmentBreak = false;
		if (joins && last !== void 0) {
			const joined = {
				type,
				text: last.text + text
			};
			active.segment[active.segment.length - 1] = joined;
			if (active.liveText.delete(last)) active.liveText.add(joined);
		} else {
			const block = {
				type,
				text
			};
			active.segment.push(block);
			if (type === "text") active.liveText.add(block);
			if (type === "reasoning") {
				for (const held of active.liveText) active.liveDrawn.add(held);
				active.liveText.clear();
				active.liveDrawn.add(block);
				active.output.push({
					type: "live-reasoning",
					text
				});
			}
		}
	}
	/** Write the segment as a row, on a turn that ends without its final
	*  blocks (failure, Stop, exit): the row is then the step's last assistant
	*  message, which the Host draws. Kept when the write fails. */
	#writeSegment(active) {
		if (active.stepProse.length > 0) active.segment.unshift(...active.stepProse.splice(0));
		if (active.rows === void 0 || active.segment.length === 0) return;
		if (active.rows.prose(rowProse(active))) {
			active.segment.length = 0;
			this.#liveReset(active);
		}
	}
	#closeTranscriptTextSegment(active) {
		this.#flushTranscript(active);
		active.transcriptText = "";
		active.transcriptTextOrdinal = void 0;
	}
	async #appendActivity(active, input, timing) {
		const activity = slimTaskActivity(input);
		const progressKey = activity.kind === "subagent" && activity.phase === "updated" && activity.taskId !== void 0 ? `${active.cursor.step}:${activity.taskId}` : void 0;
		const homes = this.#callHomesFor(active.agent.id);
		const parentToolUseId = activity.parentToolUseId;
		const home = parentToolUseId === void 0 || progressKey !== void 0 ? void 0 : homes.calls.get(parentToolUseId);
		const away = home !== void 0 && (home.turn !== active.cursor.turn || home.step !== active.cursor.step) ? home : void 0;
		const ordinal = away !== void 0 ? await this.#lateOrdinal(active.agent.id, homes, away) : (progressKey === void 0 ? void 0 : active.progressOrdinals.get(progressKey)) ?? active.cursor.nextOrdinal++;
		if (progressKey !== void 0) active.progressOrdinals.set(progressKey, ordinal);
		if (activity.kind === "tool-call" && parentToolUseId === void 0 && activity.toolUseId !== void 0) {
			homes.calls.set(activity.toolUseId, {
				turn: active.cursor.turn,
				step: active.cursor.step
			});
			if (homes.calls.size > MAX_CALL_HOMES) homes.calls.delete(homes.calls.keys().next().value);
		}
		const nativeStamp = active.native && !pluginDrawnUnderNative(activity, active.rows, active.steps);
		const identity = active.native && !nativeStamp ? rowIdentity(activity, active.cursor.step, ordinal) : void 0;
		const placedRow = placeRow(active.placedRows, identity, ordinal, () => active.rows?.anchorRow(ordinal) === true);
		await this.#sidecar.appendActivity(active.agent.id, {
			...activity,
			...placedRow ? { anchored: true } : {},
			...nativeStamp ? { renderer: "native" } : {},
			turn: away?.turn ?? active.cursor.turn,
			step: away?.step ?? active.cursor.step,
			ordinal
		}, timing);
	}
	#callHomesFor(sessionId) {
		let homes = this.#callHomes.get(sessionId);
		if (homes === void 0) {
			homes = {
				calls: /* @__PURE__ */ new Map(),
				nextOrdinals: /* @__PURE__ */ new Map()
			};
			this.#callHomes.set(sessionId, homes);
		}
		return homes;
	}
	/** A free ordinal in a step that is no longer the turn's current one:
	*  after every record the step holds, and past LATE_ORDINAL_BASE so it
	*  never meets the ordinals the step counted while it was current. */
	async #lateOrdinal(sessionId, homes, home) {
		const key = `${String(home.turn)}:${String(home.step)}`;
		let next = homes.nextOrdinals.get(key);
		if (next === void 0) {
			const stored = (await this.#sidecar.read(sessionId)).activities.reduce((highest, activity) => activity.turn === home.turn && activity.step === home.step ? Math.max(highest, activity.ordinal + 1) : highest, LATE_ORDINAL_BASE);
			next = homes.nextOrdinals.get(key) ?? stored;
		}
		homes.nextOrdinals.set(key, next + 1);
		return next;
	}
	/** Mirror Claude's task list into the Timeline tree, one sync at a time per
	*  session, off the event pump. The dock is the record; a failed sync only
	*  leaves the tree behind until the next task call. */
	#syncTree(active, records, claudeSessionId) {
		const sessionId = active.agent.id;
		const call = this.#dshToolCall(sessionId);
		if (call === void 0) return;
		const next = (this.#treeSyncs.get(sessionId) ?? Promise.resolve()).then(() => syncClaudeTree(call, active.agent.session.snapshotEvents(), records, timelineProgressMode(), claudeSessionId)).catch((error) => {
			this.#logger?.warn(`dsh-claude: Timeline task tree sync failed for ${sessionId}: ${errorSummary(error)}`);
		});
		this.#treeSyncs.set(sessionId, next);
		next.finally(() => {
			if (this.#treeSyncs.get(sessionId) === next) this.#treeSyncs.delete(sessionId);
		});
	}
	/** Persist durable activity without letting a storage failure unsettle the
	* in-memory turn or leak process ownership. Audit failure is best-effort. */
	async #appendSafely(active, activity) {
		await this.#appendActivity(active, activity).catch(() => void 0);
	}
	/** The Host ends each agent with `{ kind: 'disposed' }` when it stops
	*  (dsh-agent-loop teardown), or `{ kind: 'parent' }` for a subagent whose
	*  parent goes with it. A user's stop is `{ kind: 'user' }`. A Claude that
	*  runs in a keeper then stays up for the next Host, as on unload. */
	#abortedByHostStop(signal, entry) {
		if (!(entry.process instanceof KeeperClaudeProcess) || entry.process.exitCode !== null) return false;
		const kind = (signal?.reason)?.kind;
		if (kind !== "disposed" && kind !== "parent") return false;
		try {
			return this.#hostStopping();
		} catch {
			return false;
		}
	}
	/** A Host restart aborted this turn: hand the keeper on now, with the turn
	*  and its prompts recorded, instead of interrupting Claude. Done here
	*  rather than in dispose(): the Host may exit before it gets there. */
	async #leaveRunningForRestart(entry) {
		if (entry.state === "disposed") return;
		this.#logger?.warn(`dsh-claude: the Host is stopping; Claude Code for ${entry.sessionId} keeps working in its keeper`);
		entry.active?.rows?.settle("DSH restarted; Claude Code keeps working and shows the rest after the restart");
		entry.active?.steps?.settle("DSH restarted; Claude Code keeps working and shows the rest after the restart");
		if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId);
		await this.#disposeEntry(entry, PLUGIN_UNLOADED);
	}
	#startInterrupt(entry) {
		const existing = this.#interruptions.get(entry.sessionId);
		if (existing !== void 0) return existing;
		const interruption = this.#interrupt(entry).finally(() => {
			this.#interruptions.delete(entry.sessionId);
		});
		this.#interruptions.set(entry.sessionId, interruption);
		return interruption;
	}
	/** Put Claude's list in the session log as the `todo/write` snapshot the
	*  Host's to-do dock reads. Presentation only: a failed append never
	*  unsettles the turn. */
	async #writeTodos(active, todos) {
		const snapshot = JSON.stringify(todos);
		if (snapshot === active.todoSnapshot) return;
		active.todoSnapshot = snapshot;
		try {
			await active.agent.session.append("todo/write", { todos: todos.map((item) => ({ ...item })) });
		} catch {}
	}
	/** Move one running root tool call to the background: the terminal's Ctrl+B
	*  for a single call. Claude receives a "running in the background" result
	*  at once and the command joins the Host job list with a stop control. */
	async backgroundToolCall(sessionId, toolUseId) {
		const entry = this.#entries.get(sessionId);
		const active = entry?.active;
		if (entry === void 0 || active === void 0 || !active.openCalls.has(toolUseId)) return "not-running";
		return await this.#backgroundCall(entry, active, toolUseId, "requested by the user") ? "moved" : "unavailable";
	}
	/** A blocking Bash call gets one timer; the timer's firing is the auto-move,
	*  which the call's own result disarms. `run_in_background` calls are
	*  already detached and need none. */
	#armAutoBackground(entry, active, toolUseId, toolName, input) {
		const afterMs = this.#config.foregroundBashBackgroundMs ?? 3e5;
		if (toolName !== "Bash" || afterMs <= 0) return;
		if ((input !== null && typeof input === "object" ? input : void 0)?.run_in_background === true) return;
		const timer = setTimeout(() => {
			active.backgroundTimers.delete(toolUseId);
			if (entry.active !== active || !active.openCalls.has(toolUseId)) return;
			this.#backgroundCall(entry, active, toolUseId, `ran longer than ${afterMs >= 1e3 ? `${Math.round(afterMs / 1e3)}s` : `${afterMs}ms`}`);
		}, afterMs);
		timer.unref?.();
		active.backgroundTimers.set(toolUseId, timer);
	}
	#disarmAutoBackground(active, toolUseId) {
		const timer = active.backgroundTimers.get(toolUseId);
		if (timer === void 0) return;
		clearTimeout(timer);
		active.backgroundTimers.delete(toolUseId);
	}
	async #backgroundCall(entry, active, toolUseId, reason) {
		this.#disarmAutoBackground(active, toolUseId);
		let moved = false;
		try {
			moved = await Promise.race([entry.query.backgroundTasks(toolUseId), new Promise((resolve) => {
				setTimeout(() => {
					resolve(false);
				}, CLAUDE_BACKGROUND_REQUEST_TIMEOUT_MS).unref?.();
			})]);
		} catch (error) {
			this.#logger?.warn(`dsh-claude: moving tool call ${toolUseId} to the background failed: ${error instanceof Error ? error.message : String(error)}`);
		}
		await this.#appendSafely(active, {
			kind: "status",
			phase: moved ? "completed" : "failed",
			toolUseId,
			title: moved ? "Claude Code moved the command to the background" : "Claude Code could not move the command to the background",
			summary: reason
		});
		return moved;
	}
	/** Close out the root tool calls a turn is ending without answers for.
	*
	*  A tool result is the only thing that ever settles a call, and a turn that
	*  is cancelled or disconnected produces none: the transcript would keep
	*  drawing those calls as running for as long as the session lives, and no
	*  later event would ever correct it. Written as the failures they are. */
	async #settleOpenCalls(active, summary) {
		this.#writeSegment(active);
		active.rows?.settle(summary);
		active.steps?.settle(summary);
		const open = [...active.openCalls];
		active.openCalls.clear();
		for (const toolUseId of [...active.backgroundTimers.keys()]) this.#disarmAutoBackground(active, toolUseId);
		for (const [toolUseId, toolName] of open) await this.#appendSafely(active, {
			kind: "tool-result",
			phase: "failed",
			toolUseId,
			toolName,
			title: "Tool cancelled",
			summary,
			isError: true
		});
	}
	async #interrupt(entry) {
		const active = entry.active;
		if (active === void 0 || entry.state === "interrupting") return;
		entry.state = "interrupting";
		active.aborted = true;
		this.#writeSegment(active);
		active.rows?.settle("Cancelled with the turn");
		active.steps?.settle("Cancelled with the turn");
		active.output.fail(abortFailure());
		this.#endLoop(entry.sessionId, "stopped by the user");
		await this.#upsertTranscriptText(active);
		let interruptError;
		try {
			if (((await withTimeout(entry.query.interrupt(), 5e3, "Claude Code interrupt"))?.still_queued ?? []).includes(active.promptUuid)) throw new Error(`Claude Code interrupt left submitted prompt ${active.promptUuid} queued`);
		} catch (error) {
			interruptError = error;
		}
		await this.#settleOpenCalls(active, "Cancelled with the turn").catch(() => void 0);
		try {
			await this.#appendActivity(active, {
				kind: "status",
				phase: "failed",
				title: interruptError === void 0 ? "Claude Code turn cancelled" : "Claude Code cancelled; process entry reset",
				...interruptError === void 0 ? {} : { summary: errorSummary(interruptError) }
			});
		} catch {}
		const background = [...entry.tasks.values()].some((task) => task.status === "running");
		if (interruptError === void 0 && background && entry.state === "interrupting" && this.#entries.get(entry.sessionId) === entry) {
			for (const toolUseId of [...active.backgroundTimers.keys()]) this.#disarmAutoBackground(active, toolUseId);
			if (active.signal !== void 0 && active.abortListener !== void 0) active.signal.removeEventListener("abort", active.abortListener);
			entry.active = void 0;
			entry.state = "idle";
			entry.lastUsedAt = Date.now();
			this.#armIdleTimer(entry);
			this.#logger?.warn(`dsh-claude: stopped the turn in ${entry.sessionId}; its background tasks keep running`);
			return;
		}
		if (this.#entries.get(entry.sessionId) === entry) this.#entries.delete(entry.sessionId);
		await this.#disposeEntry(entry, "turn interrupt cleanup");
	}
	async #handleDisconnect(entry, error) {
		const active = entry.active;
		const keptMark = this.#keptMidTurn.get(entry.sessionId);
		if ((active !== void 0 || entry.adoption !== void 0 || entry.orphanScheduledTurn === true) && this.#keptMidTurn.has(entry.sessionId) && (keptMark === void 0 || keptMark === this.#conversationOf(entry))) this.#keptMidTurn.delete(entry.sessionId);
		const process = entry.process;
		if (process !== void 0 && process.exitCode === null && process.signalCode === null) await process.waitForExit(AbortSignal.timeout(DISCONNECT_EXIT_WAIT_MS)).catch(() => void 0);
		const status = exitStatus(process, entry.disposeReason);
		const stderr = process?.stderrTail();
		this.#logger?.warn?.(`dsh-claude: Claude Code for ${entry.sessionId} stopped (${status})${active === void 0 ? " with no turn running" : active.sawActivity ? " mid-turn after activity" : " before the turn produced anything"}${stderr === void 0 || stderr.length === 0 ? "" : `; stderr: ${redactText(stderr.slice(-400))}`}`);
		if (active !== void 0) {
			await this.#upsertTranscriptText(active);
			await this.#flushTranscript(active);
			if (active.signal !== void 0 && active.abortListener !== void 0) active.signal.removeEventListener("abort", active.abortListener);
			const unknown = active.sawActivity;
			entry.state = unknown ? "outcome-unknown" : "disconnected";
			if (unknown) this.#endLoop(entry.sessionId, "Claude Code exited mid-turn; not restarting automatically");
			const open = active.openCalls.size === 0 ? "" : `; ${active.openCalls.size} tool call(s) were still unanswered`;
			const failure = unknown ? new ClaudeOutcomeUnknownError(`Claude Code exited after activity; side-effect outcome is unknown and the prompt was not replayed (${status}${open})${stderr === void 0 || stderr.length === 0 ? "" : `. ${stderr}`}`) : /* @__PURE__ */ new Error(`${stderr === void 0 || stderr.length === 0 ? errorSummary(error) : stderr} (${status}${open})`);
			await this.#settleOpenCalls(active, "Claude Code stopped before the tool answered").catch(() => void 0);
			await this.#appendSafely(active, {
				kind: "error",
				phase: "failed",
				title: unknown ? "Claude Code outcome unknown" : "Claude Code disconnected",
				summary: failure.message,
				isError: true,
				detail: error
			});
			active.output.fail(failure);
			entry.active = void 0;
		} else entry.state = "disconnected";
		this.#entries.delete(entry.sessionId);
		await this.#disposeEntry(entry, "process stream ended");
	}
	#armIdleTimer(entry) {
		if (this.#config.idleTimeoutMs <= 0) return;
		if (entry.idleTimer !== void 0) clearTimeout(entry.idleTimer);
		const timer = setTimeout(() => {
			if (entry.active !== void 0 || entry.state !== "idle") return;
			if (this.#holdsSchedule(entry)) {
				this.#armIdleTimer(entry);
				return;
			}
			this.#entries.delete(entry.sessionId);
			this.#disposeEntry(entry, "idle timeout");
		}, this.#config.idleTimeoutMs);
		timer.unref?.();
		entry.idleTimer = timer;
	}
	/** @param reason - why the plugin is ending this process; it travels into the
	*  turn's failure text, so a kill the plugin asked for names its cause. */
	async #disposeEntry(entry, reason) {
		if (entry.state === "disposed") return;
		entry.disposeReason = reason;
		if (reason !== PLUGIN_UNLOADED) keeperTrace(`${entry.sessionId}: process ended (${reason})${entry.active !== void 0 ? " mid-turn" : ""}`);
		entry.adoption?.attach();
		const loop = this.#loops.get(entry.sessionId);
		if (loop !== void 0) for (const [id, cron] of loop.crons) {
			if (cron.durable) continue;
			loop.crons.delete(id);
			(loop.pausedCrons ??= /* @__PURE__ */ new Map()).set(id, cron);
			this.#logger?.warn(`dsh-claude: scheduled task ${id} in ${entry.sessionId} is paused: its Claude Code process ended (${reason}); Claude Code restores it when the session next runs`);
		}
		if (entry.idleTimer !== void 0) clearTimeout(entry.idleTimer);
		if (entry.workflowPoll !== void 0) clearInterval(entry.workflowPoll);
		entry.releasePump?.();
		if (reason === PLUGIN_UNLOADED && entry.process instanceof KeeperClaudeProcess && entry.process.exitCode === null) {
			const promptUuids = [.../* @__PURE__ */ new Set([...entry.active?.ownedPromptUuids ?? [], ...entry.sentPrompts])];
			try {
				keeperTrace(`${entry.sessionId}: left in ${entry.process.dir}${entry.active !== void 0 ? " mid-turn" : ""}`);
				writeAdoptRecord(entry.process.dir, {
					sessionId: entry.sessionId,
					model: entry.model,
					...entry.thinkingMode === void 0 ? {} : { thinkingMode: entry.thinkingMode },
					midTurn: entry.active !== void 0 || entry.adoption !== void 0,
					promptUuids,
					...entry.claudeSessionId === void 0 ? {} : { claudeSessionId: entry.claudeSessionId },
					messageIds: [...entry.claudeSessionId === void 0 ? [] : this.#received.get(entry.claudeSessionId) ?? []],
					pendingIds: [...entry.pendingIds].map(([uuid, ids]) => ({
						uuid,
						ids
					}))
				});
				entry.process.detach();
				this.#logger?.warn(`dsh-claude: left Claude Code for ${entry.sessionId} running in keeper ${entry.process.dir}`);
			} catch (error) {
				keeperTrace(`${entry.sessionId}: could not be left: ${error instanceof Error ? error.message : String(error)}`);
				this.#logger?.warn(`dsh-claude: could not leave Claude Code for ${entry.sessionId} running: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		entry.state = "disposed";
		this.#hostJobs?.abandon(entry.sessionId);
		entry.input.discard(abortFailure());
		entry.query.close();
		entry.lifetime.abort();
		if (entry.active !== void 0) {
			for (const toolUseId of [...entry.active.backgroundTimers.keys()]) this.#disarmAutoBackground(entry.active, toolUseId);
			this.#writeSegment(entry.active);
			entry.active.rows?.settle("Claude Code stopped before the tool answered");
			entry.active.steps?.settle("Claude Code stopped before the tool answered");
			entry.active.output.fail(abortFailure());
		}
		entry.process?.kill("SIGTERM");
		if (entry.process !== void 0) try {
			await entry.process.waitForExit(AbortSignal.timeout(5e3));
		} catch {}
		this.#notifyCapacityChange();
	}
};
/** The segment as a row or the final blocks carry it: without what the
*  live message already shows, which would otherwise draw twice. */
function rowProse(active) {
	return active.segment.filter((block) => !active.liveDrawn.has(block));
}
/** The kind of the first output block, for `output-started`. */
function outputKind(blockType) {
	if (blockType === "thinking" || blockType === "redacted_thinking") return "thinking";
	if (blockType === "text" || blockType === void 0) return "text";
	return "tool";
}
/** DSH 0.2.3-alpha.4 moved appendPluginRecord from dsh-session to
*  dsh-session-store. Without it no call or prose record was written, and
*  every Agent, Workflow and question card was left undrawn (2026-12-07).
*  Loaded by name, so a Host without the package still loads the plugin. */
let storeAppendPluginRecord;
const SESSION_STORE_PACKAGE = "@deepseek-ai/dsh-session-store";
import(SESSION_STORE_PACKAGE).then((module) => {
	if (typeof module.appendPluginRecord === "function") storeAppendPluginRecord = module.appendPluginRecord;
}).catch((error) => {
	if (typeof dshSession.appendPluginRecord !== "function") console.warn(`dsh-claude: ${SESSION_STORE_PACKAGE} did not load, so no call or prose record is written: ${String(error)}`);
});
/** Appends plugin records (prose, call, recap) to `session`, or undefined on a Host without them. */
function pluginRecordWriter(session) {
	const append = dshSession.appendPluginRecord ?? storeAppendPluginRecord;
	return typeof append === "function" ? (type, data) => append(session, type, data) : void 0;
}
/** The final result of a settled Workflow run, from the output file the CLI
*  names in its notification: a JSON document whose `result` is the script's
*  return value. Undefined when the file is missing or holds no result. */
async function workflowResult(outputFile) {
	try {
		const value = JSON.parse(await readFile(outputFile, "utf8")).result;
		if (value === void 0 || value === null) return void 0;
		const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
		return text.length > 2e4 ? `${text.slice(0, MAX_WORKFLOW_RESULT_CHARS)}\n…` : text;
	} catch {
		return;
	}
}
//#endregion
//#region src/review-comments.ts
const MAX_COMMENTS_PER_SESSION = 50;
const MAX_TEXT_CHARS$1 = 2e3;
const MAX_PATH_CHARS$2 = 1024;
const MAX_LINE = 1e7;
var ReviewCommentError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "ReviewCommentError";
		this.code = code;
	}
};
function validSide(value) {
	return value === "old" || value === "new";
}
/** Pending line comments queued per session until the next user turn drains them. */
var ReviewCommentStore = class {
	#comments = /* @__PURE__ */ new Map();
	add(sessionId, input) {
		const path = typeof input.path === "string" ? input.path.trim() : "";
		const text = typeof input.text === "string" ? input.text.trim() : "";
		if (path.length === 0 || path.length > MAX_PATH_CHARS$2 || /[\0\r\n]/u.test(path)) throw new ReviewCommentError("invalid-request", "The comment path is invalid.");
		if (text.length === 0 || text.length > MAX_TEXT_CHARS$1 || text.includes("\0")) throw new ReviewCommentError("invalid-request", "The comment text is invalid.");
		if (typeof input.line !== "number" || !Number.isSafeInteger(input.line) || input.line < 1 || input.line > MAX_LINE) throw new ReviewCommentError("invalid-request", "The comment line is invalid.");
		if (!validSide(input.side)) throw new ReviewCommentError("invalid-request", "The comment side is invalid.");
		const startLine = input.startLine === void 0 || input.startLine === null ? void 0 : input.startLine;
		if (startLine !== void 0 && (typeof startLine !== "number" || !Number.isSafeInteger(startLine) || startLine < 1 || startLine > input.line)) throw new ReviewCommentError("invalid-request", "The comment start line is invalid.");
		const existing = this.#comments.get(sessionId) ?? [];
		if (existing.length >= MAX_COMMENTS_PER_SESSION) throw new ReviewCommentError("too-many-comments", "Too many pending review comments. Remove one before adding another.");
		const comment = {
			id: randomUUID(),
			path,
			line: input.line,
			...startLine === void 0 || startLine === input.line ? {} : { startLine },
			side: input.side,
			text
		};
		this.#comments.set(sessionId, [...existing, comment]);
		return comment;
	}
	remove(sessionId, id) {
		const existing = this.#comments.get(sessionId);
		if (existing === void 0) return false;
		const next = existing.filter((comment) => comment.id !== id);
		if (next.length === existing.length) return false;
		if (next.length === 0) this.#comments.delete(sessionId);
		else this.#comments.set(sessionId, next);
		return true;
	}
	list(sessionId) {
		return this.#comments.get(sessionId) ?? [];
	}
	/** Remove and return every pending comment; called when a user turn consumes them. */
	drain(sessionId) {
		const existing = this.#comments.get(sessionId) ?? [];
		this.#comments.delete(sessionId);
		return existing;
	}
	disposeSession(sessionId) {
		this.#comments.delete(sessionId);
	}
	dispose() {
		this.#comments.clear();
	}
};
/** Render drained comments as the prompt block preceding the user's message text. */
function formatReviewComments(comments) {
	return [
		"<user-review-comments>",
		"The user attached these code review comments to this message. Each references a file and line (or line range) from the current working tree diff:",
		...comments.map((comment, index) => `${index + 1}. ${comment.path}:${comment.startLine === void 0 ? comment.line : `${comment.startLine}-${comment.line}`}${comment.side === "old" ? " (old side)" : ""} — ${comment.text}`),
		"</user-review-comments>"
	].join("\n");
}
/** What a turn on this route gets from the Host: enough to start, to find its
*  folders and to reach the gateway. A list of what to drop never ends, and a
*  name that is missing there would hand a credential to the gateway. */
const PASSED_ON = new RegExp(`^(?:${[
	"PATH",
	"HOME",
	"USER",
	"LOGNAME",
	"SHELL",
	"TERM",
	"TZ",
	"LANG",
	"LANGUAGE",
	"LC_\\w+",
	"TMPDIR",
	"TMP",
	"TEMP",
	"XDG_\\w+_HOME",
	"XDG_RUNTIME_DIR",
	"LD_LIBRARY_PATH",
	"NIX_LD\\w*",
	"CLAUDE_CONFIG_DIR",
	"CLAUDE_CODE_TMPDIR",
	"(?:HTTPS?|ALL|NO)_PROXY",
	"CLAUDE_CODE_PROXY_RESOLVES_HOSTS",
	"NODE_EXTRA_CA_CERTS",
	"SSL_CERT_(?:FILE|DIR)",
	"CLAUDE_CODE_CERT_STORE",
	"PATHEXT",
	"SYSTEMROOT",
	"SYSTEMDRIVE",
	"WINDIR",
	"COMSPEC",
	"USERNAME",
	"USERPROFILE",
	"HOMEDRIVE",
	"HOMEPATH",
	"APPDATA",
	"LOCALAPPDATA",
	"PROGRAMDATA",
	"PROGRAMFILES(?:\\(X86\\))?",
	"PROGRAMW6432",
	"OS",
	"PROCESSOR_ARCHITECTURE",
	"NUMBER_OF_PROCESSORS",
	"CLAUDE_CODE_GIT_BASH_PATH"
].join("|")})$`, "iu");
function goRoute(model, env = process.env, readKey = (path) => readFileSync(path, "utf8")) {
	const keyFile = env.CLAUDE_GO_KEY_FILE;
	if (keyFile === void 0 || keyFile.length === 0) return void 0;
	let key;
	try {
		key = readKey(keyFile).replace(/\s+/gu, "");
	} catch {
		return;
	}
	if (key.length === 0) return void 0;
	const routed = model.includes("/") ? model : `opencode-go/${model}`;
	return {
		model: routed,
		env: {
			...Object.fromEntries(Object.entries(env).filter(([name]) => PASSED_ON.test(name))),
			CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: "1",
			CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
			ANTHROPIC_BASE_URL: env.CLAUDE_GO_GATEWAY || "http://127.0.0.1:3425",
			ANTHROPIC_AUTH_TOKEN: key,
			ANTHROPIC_MODEL: routed,
			ANTHROPIC_SMALL_FAST_MODEL: routed,
			ANTHROPIC_DEFAULT_HAIKU_MODEL: routed,
			ANTHROPIC_DEFAULT_SONNET_MODEL: routed,
			ANTHROPIC_DEFAULT_OPUS_MODEL: routed,
			OPENVIKING_MEMORY_ENABLED: "0"
		}
	};
}
/** One attempt's abort controller: ends with the whole request, and on the Go
*  route after `budgetMs` too, so a gateway that accepts and then stalls still
*  leaves time for the Claude route. */
function attemptController(lifetime, budgetMs) {
	const controller = new AbortController();
	const stop = () => {
		controller.abort();
	};
	lifetime.addEventListener("abort", stop, { once: true });
	const timer = budgetMs === void 0 ? void 0 : setTimeout(stop, budgetMs);
	timer?.unref?.();
	return {
		controller,
		done: () => {
			if (timer !== void 0) clearTimeout(timer);
			lifetime.removeEventListener("abort", stop);
		}
	};
}
//#endregion
//#region src/session-title.ts
/** Answer DSH's auxiliary session-title request with a throwaway Haiku turn.
*
*  DSH titles a session by asking the model behind the session's own route for
*  a summary of the first human message. That route is this plugin, and the
*  session's Claude process must not answer it: the title call carries a
*  plugin-authored system prompt and would land in the user's transcript. A
*  separate one-shot turn keeps it out, for the same reasons as the branch-name
*  summary and the plan-usage probe. Deployments that never installed a second
*  model provider still get a readable title, since the only model this plugin
*  needs is the one it already runs. */
/** Cheapest model that can summarize a sentence in the language it was written in. */
const SESSION_TITLE_MODEL = "haiku";
/** The same model on the OpenCode Go route (go-route.ts), tried first. */
const SESSION_TITLE_GO_MODEL = "claude-haiku-5-5";
/** Backstop only. The title service wraps its own deadline (60s by default)
*  around the call and passes it as `signal`, so a shorter budget here just
*  kills a turn the caller was still happy to wait for — a cold CLI start plus
*  one Haiku reply routinely passes ten seconds. */
const SESSION_TITLE_TIMEOUT_MS = 6e4;
/** DSH frames the messages as JSON under its own byte cap; this only bounds a
*  caller that does not. */
const MAX_INPUT_CHARS = 8e3;
/** Longer than any title DSH accepts (80 bytes), short enough to bound prose. */
const MAX_TITLE_CHARS = 200;
/** Carry DSH's instruction as the prompt's own preamble: a Claude Code turn has
*  no separate system slot this plugin can borrow without replacing the CLI's. */
function sessionTitlePrompt(request) {
	const input = request.input.trim().slice(0, MAX_INPUT_CHARS);
	return request.system === void 0 || request.system.length === 0 ? input : `${request.system}\n\n${input}`;
}
/** The one line of the reply that is the title. DSH strips control characters
*  and truncates to its own byte cap, so nothing else is cleaned here. */
function sessionTitleLine(reply) {
	const line = reply.split("\n").map((candidate) => candidate.trim()).find((candidate) => candidate.length > 0);
	return line === void 0 ? "" : line.slice(0, MAX_TITLE_CHARS);
}
/**
* Summarize the framed messages into one title line.
*
* Rejects rather than returning a placeholder: the title service logs the
* failure and keeps the deterministic first-words fallback, which is a better
* label than anything this function could invent.
*/
async function summarizeSessionTitle(executablePath, request, factory = query) {
	const prompt = sessionTitlePrompt(request);
	if (prompt.length === 0) throw new Error("dsh-claude: the session-title request carried no text");
	const lifetime = new AbortController();
	const abort = () => {
		lifetime.abort();
	};
	request.signal?.addEventListener("abort", abort, { once: true });
	const timer = setTimeout(abort, SESSION_TITLE_TIMEOUT_MS);
	timer.unref?.();
	try {
		const routes = [goRoute(SESSION_TITLE_GO_MODEL), void 0];
		let failure;
		for (const route of routes.filter((item, at) => item !== void 0 || at === routes.length - 1)) {
			lifetime.signal.throwIfAborted();
			const attempt = attemptController(lifetime.signal, route === void 0 ? void 0 : SESSION_TITLE_TIMEOUT_MS / 2);
			try {
				const query = factory({
					prompt,
					options: {
						cwd: process.cwd(),
						abortController: attempt.controller,
						model: route?.model ?? "haiku",
						tools: [],
						allowedTools: [],
						persistSession: false,
						settingSources: route === void 0 ? [
							"user",
							"project",
							"local"
						] : [],
						maxTurns: 1,
						...route === void 0 ? {} : { env: route.env },
						...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
					}
				});
				for await (const message of query) {
					if (message.type !== "result" || message.subtype !== "success" || message.is_error === true) continue;
					const title = sessionTitleLine(message.result);
					if (title.length > 0) return title;
					break;
				}
				failure = /* @__PURE__ */ new Error("dsh-claude: the session-title turn produced no title");
			} catch (error) {
				if (lifetime.signal.aborted) throw error;
				failure = error;
			} finally {
				attempt.done();
			}
		}
		throw failure;
	} finally {
		clearTimeout(timer);
		request.signal?.removeEventListener("abort", abort);
		lifetime.abort();
	}
}
/** Tried first, on the OpenCode Go route (go-route.ts): long inputs, cheap. */
const TIMELINE_REPORT_GO_MODEL = "deepseek-v4.1-flash";
/** Backstop only: dsh-timeline passes its own signal. A cold CLI start plus a
*  long read routinely passes a minute. */
const TIMELINE_REPORT_TIMEOUT_MS = 18e4;
/** One tool call's arguments or one tool result, in the flattened history. */
const TIMELINE_BLOCK_MAX_CHARS = 2e3;
const TIMELINE_SYSTEM_PROMPT = "You write progress reports from a session record. Use only facts the record supports. Answer with the requested output only.";
function cut(text, max) {
	return text.length <= max ? text : `${text.slice(0, max)} …[${String(text.length - max)} more characters]`;
}
/** One message as plain text, or undefined when it carries nothing readable. */
function messageText(message) {
	const parts = [];
	for (const block of message.content) if (block.type === "text" && typeof block.text === "string") parts.push(message.role === "tool" ? cut(block.text, TIMELINE_BLOCK_MAX_CHARS) : block.text);
	else if (block.type === "tool-call" && typeof block.name === "string") parts.push(`[tool call ${block.name}] ${cut(typeof block.arguments === "string" ? block.arguments : "", TIMELINE_BLOCK_MAX_CHARS)}`);
	if (parts.length === 0) return void 0;
	const label = message.role === "tool" ? "tool result" : message.role;
	return `<${label}>\n${parts.join("\n")}\n</${label}>`;
}
/** The prompt of the one-shot turn: the instruction, the history cut from the
*  start when it is too long, then the question last. */
function timelineReportPrompt(request) {
	const last = request.messages.at(-1);
	const question = last === void 0 ? "" : last.content.flatMap((block) => block.type === "text" && typeof block.text === "string" ? [block.text] : []).join("\n");
	const texts = request.messages.slice(0, -1).map(messageText).filter((text) => text !== void 0);
	const kept = [];
	let size = 0;
	for (let at = texts.length - 1; at >= 0; at -= 1) {
		const text = texts[at];
		if (size + text.length > 12e4) break;
		kept.unshift(text);
		size += text.length + 2;
	}
	const dropped = texts.length - kept.length;
	let history = kept.join("\n\n");
	if (dropped > 0) history = `[${String(dropped)} earlier messages left out]\n\n${history}`;
	return [
		request.system === void 0 || request.system.length === 0 ? void 0 : request.system,
		history.length === 0 ? void 0 : `The session record:\n<record>\n${history}\n</record>`,
		question
	].filter((part) => part !== void 0 && part.length > 0).join("\n\n");
}
/** Run the one-shot turn and return its reply as is: dsh-timeline validates
*  the JSON and records a failure itself when it does not parse. */
async function answerTimelineReport(executablePath, request, factory = query) {
	const prompt = timelineReportPrompt(request);
	if (prompt.length === 0) throw new Error("dsh-claude: the timeline-report request carried no text");
	request.signal?.throwIfAborted();
	const lifetime = new AbortController();
	const abort = () => {
		lifetime.abort();
	};
	request.signal?.addEventListener("abort", abort, { once: true });
	const timer = setTimeout(abort, TIMELINE_REPORT_TIMEOUT_MS);
	timer.unref?.();
	try {
		const routes = [goRoute(TIMELINE_REPORT_GO_MODEL), void 0];
		let failure;
		for (const route of routes.filter((item, at) => item !== void 0 || at === routes.length - 1)) {
			lifetime.signal.throwIfAborted();
			const attempt = attemptController(lifetime.signal, route === void 0 ? void 0 : TIMELINE_REPORT_TIMEOUT_MS / 2);
			try {
				const query = factory({
					prompt,
					options: {
						cwd: tmpdir(),
						abortController: attempt.controller,
						model: route?.model ?? "sonnet",
						systemPrompt: TIMELINE_SYSTEM_PROMPT,
						tools: [],
						allowedTools: [],
						persistSession: false,
						settingSources: route === void 0 ? [
							"user",
							"project",
							"local"
						] : [],
						maxTurns: 1,
						env: route?.env ?? {
							...process.env,
							OPENVIKING_MEMORY_ENABLED: "0"
						},
						...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
					}
				});
				for await (const message of query) {
					if (message.type !== "result" || message.subtype !== "success" || message.is_error === true) continue;
					if (message.result.trim().length > 0) return message.result.trim();
					break;
				}
				failure = /* @__PURE__ */ new Error("dsh-claude: the timeline-report turn produced no reply");
			} catch (error) {
				if (lifetime.signal.aborted) throw error;
				failure = error;
			} finally {
				attempt.done();
			}
		}
		throw failure;
	} finally {
		clearTimeout(timer);
		request.signal?.removeEventListener("abort", abort);
		lifetime.abort();
	}
}
//#endregion
//#region src/prompt-sources.ts
/** Which DSH messages reach Claude as input, and how.
*
*  Claude Code keeps its own history, so a turn sends Claude only the messages
*  it has not read yet. A DSH session also carries messages meant for other
*  readers (runtime context, memory recall, model-change markers); those stay
*  in DSH. */
/** The Host plugin dsh-session-auto-resume: a turn a restart interrupted. */
const AUTO_RESUME_SOURCE = "session-auto-resume";
/** Messages a person or a DSH watch wrote for the agent: `user` is the owner,
*  `sentinel` is a dsh-sentinel wakeup whose report is the prompt. */
const DIRECT_SOURCES = /* @__PURE__ */ new Set(["user", "sentinel"]);
/** Notices DSH writes to a parent agent: a subagent that finished
*  (`subagent-settled`, with its closing message) and a message an agent sent
*  with send_message (`agent-message`). Before 2026-12-10 the filter dropped
*  them, so a Claude lead never read its DSH subagents' results. The Host's
*  `session-auto-resume` asks an agent to go on with a turn a restart cut
*  short; read as no input, it made the turn resend an older prompt
*  (2026-12-13). */
const NOTICE_SOURCES = /* @__PURE__ */ new Set([
	"subagent-settled",
	"agent-message",
	AUTO_RESUME_SOURCE
]);
const kindOf = (message) => String(message.source?.kind);
/** Whether Claude reads this message as input. */
function isPromptMessage(message) {
	return message.role === "user" && (DIRECT_SOURCES.has(kindOf(message)) || NOTICE_SOURCES.has(kindOf(message)));
}
/** Whether this message is the Host's auto-resume of an interrupted turn. */
function isAutoResumeMessage(message) {
	return message.role === "user" && kindOf(message) === "session-auto-resume";
}
/** Whether this message is a DSH notice: Claude must not take it as the owner's words. */
function isNoticeMessage(message) {
	return message.role === "user" && NOTICE_SOURCES.has(kindOf(message));
}
/** A notice's text as Claude reads it: marked with its source, so Claude
*  cannot take it for an instruction or an approval from the owner. */
function noticeText(kind, text) {
	return `<dsh-notice source="${kind}">\nThis notice comes from DSH, not from the owner.\n${text}\n</dsh-notice>`;
}
/** The messages one turn sends to Claude: every input after the last
*  assistant message, in order. With no assistant message in view (a new or
*  compacted context), only the newest input, as before. An answer in view
*  and no input after it: nothing. Falling back to the newest input then
*  sent an input Claude had answered already (2026-12-13). */
function turnInputs(messages) {
	let lastAnswer = -1;
	for (let at = messages.length - 1; at >= 0; at -= 1) if (messages[at].role === "assistant") {
		lastAnswer = at;
		break;
	}
	if (lastAnswer >= 0) return messages.slice(lastAnswer + 1).filter(isPromptMessage);
	for (let at = messages.length - 1; at >= 0; at -= 1) if (isPromptMessage(messages[at])) return [messages[at]];
	return [];
}
//#endregion
//#region src/runtime-context.ts
/** DSH's runtime context, the part of it Claude can use.
*
*  Before each step DSH adds a `runtime-context` message with named sections
*  (working directory, file policy, Timeline plan, subagent identity, …) when
*  they change. The prompt filter kept all of it from Claude (2026-12-10:
*  26 snapshots in one session, none read). Claude Code has its own working
*  directory and permission mode, so those sections would only mislead it;
*  the ones below tell it what only DSH knows. */
/** Sections Claude reads. */
const FORWARDED_SECTIONS = [
	"timeline:state",
	"subagent:identity",
	"harness:source",
	"app:web-surface"
];
/** Longest text kept from one section. */
const MAX_SECTION_CHARS = 4e3;
/** The forwarded sections of the newest runtime-context message, or undefined when there is none. */
function runtimeSections(messages) {
	for (let at = messages.length - 1; at >= 0; at -= 1) {
		const source = messages[at].source;
		if (messages[at].role !== "user" || source?.kind !== "runtime-context") continue;
		if (!Array.isArray(source.sections)) return void 0;
		return source.sections.filter((section) => typeof section?.name === "string" && typeof section?.text === "string").filter((section) => FORWARDED_SECTIONS.includes(section.name)).map((section) => ({
			name: section.name,
			text: section.text.length > MAX_SECTION_CHARS ? `${section.text.slice(0, MAX_SECTION_CHARS)} …` : section.text
		}));
	}
}
/** Remembers, per session, what Claude last read, and gives only a change. */
var RuntimeContextForwarder = class {
	#sent = /* @__PURE__ */ new Map();
	/** The reminder to put ahead of this turn's prompt, or undefined when nothing
	*  changed. A prompt that is a slash command gets none and keeps the change
	*  for the next turn: Claude Code runs a command only when the prompt starts
	*  with "/" (2026-12-10: "/goal clear" arrived as text behind the reminder). */
	next(sessionId, messages, prompt) {
		if (isSlashCommand(prompt)) return void 0;
		const sections = runtimeSections(messages);
		if (sections === void 0) return void 0;
		const key = JSON.stringify(sections);
		const before = this.#sent.get(sessionId);
		if (before === key) return void 0;
		this.#sent.delete(sessionId);
		this.#sent.set(sessionId, key);
		if (this.#sent.size > 500) this.#sent.delete(this.#sent.keys().next().value);
		if (sections.length === 0) return before === void 0 ? void 0 : "<system-reminder>\nDSH runtime context: none. Earlier DSH runtime context no longer applies.\n</system-reminder>";
		const body = sections.map((section) => section.text).join("\n\n").replace(/<\/system-reminder\s*>/gi, (tag) => `<\\${tag.slice(1)}`);
		return `<system-reminder>\n${before === void 0 ? "DSH runtime context for this session (state at turn start, not a request):" : "DSH runtime context for this session (state at turn start, not a request). It replaces the earlier version:"}\n${body}\n</system-reminder>`;
	}
};
/** Whether a Claude prompt is a slash command: text that starts with "/". */
function isSlashCommand(prompt) {
	return (typeof prompt === "string" ? prompt : Array.isArray(prompt) ? prompt.find((block) => block?.type === "text")?.text ?? "" : "").trimStart().startsWith("/");
}
//#endregion
//#region src/adapter.ts
const THINKING_MODES = [
	{
		id: "off",
		name: "Off",
		description: "No extended thinking."
	},
	{
		id: "low",
		name: "Low",
		description: "Minimal thinking, fastest responses."
	},
	{
		id: "medium",
		name: "Medium",
		description: "Moderate thinking."
	},
	{
		id: "high",
		name: "High",
		description: "Deep reasoning (Claude Code default)."
	},
	{
		id: "xhigh",
		name: "Extra High",
		description: "Deeper than high; unsupported models silently downgrade to high."
	},
	{
		id: "max",
		name: "Max",
		description: "Maximum effort; unsupported models silently downgrade."
	},
	{
		id: "ultracode",
		name: "Ultracode",
		description: "Extra-high effort plus standing dynamic-workflow orchestration; requires an xhigh-capable model."
	}
];
function thinkingModeFor(effort) {
	if (effort === void 0) return void 0;
	if (THINKING_MODES.some((mode) => mode.id === effort)) return effort;
	throw new Error(`dsh-claude: unsupported reasoning effort ${JSON.stringify(effort)}`);
}
const NO_RETRY_POLICY = Object.freeze({
	mode: "normal",
	maxRetries: 0,
	retryableCodes: Object.freeze([]),
	initialDelayMs: 500,
	maxDelayMs: 1e4,
	jitterRatio: .1
});
/** One line per attached file, ahead of the text it came with.
*
*  Claude Code reads files through its own tools, and the SDK's prompt content
*  has no file block, so an attachment travels as the path it was stored at —
*  the same thing the CLI user would have typed. */
function fileReferenceBlock(files) {
	return {
		type: "text",
		text: ["The user attached these files to this message:", ...files.map((file) => `- ${file.name} — read it from ${file.path}`)].join("\n")
	};
}
function abortIfRequested(signal) {
	if (signal?.aborted !== true) return;
	if (signal.reason instanceof Error) throw signal.reason;
	const error = /* @__PURE__ */ new Error("Claude Code input resolution aborted");
	error.name = "AbortError";
	throw error;
}
function finiteNonNegative(value) {
	return typeof value === "number" && Number.isFinite(value) && value >= 0;
}
function validateImageRef(ref, attachments, imageIndex) {
	const limits = attachments.imageLimits;
	if (!limits.mediaTypes.includes(ref.mediaType)) throw new Error(`dsh-claude: image ${imageIndex} has an unsupported media type`);
	if (!finiteNonNegative(ref.bytes) || ref.bytes > limits.maxImageBytes) throw new Error(`dsh-claude: image ${imageIndex} exceeds the configured byte limit`);
	const maxDimension = "maxImageDimension" in limits && finiteNonNegative(limits.maxImageDimension) ? limits.maxImageDimension : void 0;
	if (!finiteNonNegative(ref.width) || !finiteNonNegative(ref.height) || ref.width * ref.height > limits.maxImagePixels || maxDimension !== void 0 && (ref.width > maxDimension || ref.height > maxDimension)) throw new Error(`dsh-claude: image ${imageIndex} exceeds the configured dimension limit`);
}
/**
* Prepend the session's pending diff-review comments to the outgoing user
* prompt. The comments are drained once per turn: they are formatted into one
* `<user-review-comments>` block placed ahead of the user's own text (or as a
* leading text block for multi-part prompts) so Claude reads them in the same
* turn that consumed them.
*/
function injectReviewComments(prompt, comments) {
	if (comments.length === 0) return prompt;
	return prependBlock(prompt, formatReviewComments(comments));
}
/** Put `block` ahead of the prompt's own text. */
function prependBlock(prompt, block) {
	if (block === void 0) return prompt;
	if (typeof prompt === "string") return `${block}\n\n${prompt}`;
	return [{
		type: "text",
		text: block
	}, ...prompt];
}
function imageBlock(data, mediaType) {
	return {
		type: "image",
		source: {
			type: "base64",
			media_type: mediaType,
			data: Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("base64")
		}
	};
}
/** Per character while more live prose is already queued: catch up. */
const LIVE_MS_PER_CHAR_BEHIND = .5;
/** At most this many paced pieces per delta: a long delta is cut into
*  word-sized pieces, so one burst of text takes about a second at most. */
const LIVE_MAX_PIECES = 60;
const LIVE_PIECE_CHARS = 24;
/** Cut one delta into pieces on word (or CJK character) borders. */
function livePieces(text) {
	if (text.length <= LIVE_PIECE_CHARS) return [text];
	const size = Math.max(LIVE_PIECE_CHARS, Math.ceil(text.length / LIVE_MAX_PIECES));
	const pieces = [];
	let current = "";
	for (const { segment } of new Intl.Segmenter(void 0, { granularity: "word" }).segment(text)) {
		if (current.length > 0 && current.length + segment.length > size) {
			pieces.push(current);
			current = "";
		}
		current += segment;
	}
	if (current.length > 0) pieces.push(current);
	return pieces;
}
/** A supervisor turn label (turn-labels.ts) that is not the turn's own
*  newest input. The label of a follow-up turn whose answer the Host dropped
*  from the model view then reads as unread input (2026-12-13: it was glued
*  to the owner's next message). */
function staleTurnLabel(inputs, at) {
	const message = inputs[at];
	if (at === inputs.length - 1 || message.role !== "user") return false;
	const text = message.content.map((block) => block.type === "text" ? block.text : "").join("");
	return SUPERVISOR_TURN_LABELS.has(text);
}
/** Id of the message this turn answers (its newest input), so the supervisor
*  can recognise a follow-up turn it asked the agent for itself. Request-only
*  user inputs (Host 0.1.7) carry no source and are not that durable turn. */
function directUserMessageId(messages) {
	const inputs = turnInputs(messages);
	const id = (inputs.findLast((message) => !isNoticeMessage(message)) ?? inputs.at(-1))?.id;
	return typeof id === "string" ? id : void 0;
}
/** Resolve the inputs Claude has not read yet (prompt-sources.ts); Claude's
*  session owns the history before them. Several inputs (a message and a
*  subagent notice that arrived in the same step) become one prompt. */
async function resolveDirectUserPrompt(messages, attachments, signal) {
	return resolveInputs(turnInputs(messages), attachments, signal);
}
/** Several inputs, all of them, in order, as one prompt: the messages steered
*  into a running turn, or the inputs of a new one. */
async function resolveInputs(inputs, attachments, signal) {
	if (inputs.length === 0) throw new Error("dsh-claude: no direct human input was present in this model step");
	const prompts = [];
	for (const message of inputs) prompts.push(await resolveMessagePrompt(message, attachments, signal));
	return joinPrompts(prompts);
}
/** Several prompts as one, in order. */
function joinPrompts(prompts) {
	if (prompts.length === 1) return prompts[0];
	if (prompts.every((prompt) => typeof prompt === "string")) return prompts.join("\n\n");
	return prompts.flatMap((prompt) => typeof prompt === "string" ? [{
		type: "text",
		text: prompt
	}] : prompt);
}
/** One input as Claude reads it. */
async function resolveMessagePrompt(message, attachments, signal) {
	if (isNoticeMessage(message)) {
		const text = message.content.filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
		return noticeText(String(message.source?.kind), text);
	}
	const imageRefs = message.content.filter((block) => block.type === "image").map((block) => block.attachment);
	const fileCount = message.content.filter((block) => block.type === "file").length;
	const limits = attachments.imageLimits;
	if (imageRefs.length > limits.maxImagesPerMessage) throw new Error("dsh-claude: prompt exceeds the configured image-count limit");
	let declaredBytes = 0;
	imageRefs.forEach((ref, index) => {
		validateImageRef(ref, attachments, index + 1);
		declaredBytes += ref.bytes;
		if (!Number.isSafeInteger(declaredBytes) || declaredBytes > limits.maxMessageImageBytes) throw new Error("dsh-claude: prompt exceeds the configured aggregate image-byte limit");
	});
	if (imageRefs.length === 0 && fileCount === 0) {
		const text = message.content.filter((block) => block.type === "text").map((block) => block.text).join("\n").trim();
		if (text.length > 0) return text;
		throw new Error("dsh-claude: the newest direct human message has no supported content");
	}
	const content = [];
	const files = [];
	let imageIndex = 0;
	let fileIndex = 0;
	let verifiedBytes = 0;
	for (const block of message.content) {
		abortIfRequested(signal);
		if (block.type === "text") {
			content.push({
				type: "text",
				text: block.text
			});
			continue;
		}
		if (block.type === "file") {
			fileIndex += 1;
			const path = attachments.fileHostPath(block.attachment);
			if (path === void 0 || path.length === 0) throw new Error(`dsh-claude: file ${fileIndex} is not readable from this Host`);
			files.push({
				name: block.attachment.name,
				path
			});
			continue;
		}
		if (block.type !== "image") continue;
		imageIndex += 1;
		let stored;
		try {
			stored = await attachments.readImage(block.attachment, signal);
		} catch {
			abortIfRequested(signal);
			throw new Error(`dsh-claude: image ${imageIndex} could not be read or verified`);
		}
		abortIfRequested(signal);
		validateImageRef(stored.ref, attachments, imageIndex);
		if (stored.data.byteLength !== stored.ref.bytes || stored.ref.mediaType !== block.attachment.mediaType) throw new Error(`dsh-claude: image ${imageIndex} failed attachment verification`);
		verifiedBytes += stored.data.byteLength;
		if (!Number.isSafeInteger(verifiedBytes) || verifiedBytes > limits.maxMessageImageBytes) throw new Error("dsh-claude: prompt exceeds the configured aggregate image-byte limit");
		content.push(imageBlock(stored.data, stored.ref.mediaType));
	}
	if (files.length > 0) content.unshift(fileReferenceBlock(files));
	if (content.length === 0) throw new Error("dsh-claude: the newest direct human message has no supported content");
	return content;
}
function tokenUsage(usage) {
	const normalized = {
		inputTokens: usage.inputTokens ?? 0,
		outputTokens: usage.outputTokens ?? 0
	};
	if (usage.cacheReadTokens !== void 0) normalized.cacheReadTokens = usage.cacheReadTokens;
	if (usage.cacheCreationTokens !== void 0) normalized.cacheWriteTokens = usage.cacheCreationTokens;
	return normalized;
}
/** Flatten a hand-built auxiliary request to text. Unlike a conversation turn
*  it has no images and no human-sourced message to single out: every message
*  in it was assembled by the plugin that asked the question. */
function auxiliaryText(messages) {
	return messages.flatMap((message) => message.content.filter((block) => block.type === "text").map((block) => block.text)).join("\n");
}
function resolveAgent(agents, options) {
	const initiator = agents.currentInitiator();
	if (initiator !== void 0) return initiator;
	if (options.sessionId !== void 0) {
		const agent = agents.get(options.sessionId);
		if (agent !== void 0) return agent;
	}
	throw new Error("dsh-claude: the model request has no live owning DSH agent");
}
var ClaudeCodeAdapter = class extends LlmAdapter {
	#supervisor;
	#agents;
	#attachments;
	/** DSH runtime context Claude has read, per session (runtime-context.ts). */
	#runtimeContext = new RuntimeContextForwarder();
	#presetIdFor;
	#drainReviewComments;
	/** The renderer setting, read from its file at the start of each turn. A
	*  cached copy would go stale whenever the file is edited outside the
	*  Settings dialog, and the read is dwarfed by the process the turn spawns. */
	#renderMode;
	#summarizeTitle;
	/** Reads the CLI's own `/model` rows, so the selector never has to advertise
	*  the seed vocabulary once the CLI can answer for itself. */
	#probeModels;
	#reportTimeline;
	#pendingSteps = /* @__PURE__ */ new WeakMap();
	/** Read per turn; a test passes its own. */
	#nativeSteps;
	constructor(supervisor, agents, attachments, presetIdFor, drainReviewComments = () => [], renderMode = async () => DEFAULT_CLAUDE_RENDER_MODE, summarizeTitle = (request) => summarizeSessionTitle("", request), probeModels = async () => [], reportTimeline = (request) => answerTimelineReport("", request), nativeSteps = () => nativeStepsEnabled()) {
		super();
		this.#nativeSteps = nativeSteps;
		this.#supervisor = supervisor;
		this.#agents = agents;
		this.#attachments = attachments;
		this.#presetIdFor = presetIdFor;
		this.#drainReviewComments = drainReviewComments;
		this.#renderMode = renderMode;
		this.#summarizeTitle = summarizeTitle;
		this.#probeModels = probeModels;
		this.#reportTimeline = reportTimeline;
	}
	/** Native steps: whether this agent's last step ended on Claude's proxied
	*  calls, so its next step draws more of the same Claude turn. */
	holdsSteps(agent) {
		return this.#pendingSteps.has(agent);
	}
	/** Native steps: forget the steps held for this agent. DSH ended their turn
	*  between two steps, and the next request starts a Claude turn. */
	dropSteps(agent) {
		this.#pendingSteps.delete(agent);
	}
	providerInfo(provider) {
		return {
			id: provider,
			name: claudeProviderName(provider)
		};
	}
	providerRetryPolicy() {
		return NO_RETRY_POLICY;
	}
	async listModels(provider) {
		await ensureClaudeModels(this.#probeModels);
		return claudeModelsOf(provider).map((model) => ({
			provider,
			id: model.id,
			name: provider === "claude" && model.upstream === void 0 ? claudeBrandedName(model.name) : model.name,
			description: model.description,
			inputModalities: ["text", "image"]
		}));
	}
	async resolveModel(provider, model, _signal) {
		const known = claudeModelRow(model);
		const contextWindow = this.#supervisor.contextWindow(model) ?? known?.contextWindow;
		const defaultEffort = claudeEffortLevel();
		return {
			provider,
			id: model,
			name: known?.name ?? `Claude Code ${model}`,
			...known === void 0 ? {} : { description: known.description },
			...contextWindow === void 0 ? {} : { context: { contextWindow } },
			inputModalities: ["text", "image"],
			reasoning: {
				...defaultEffort === void 0 ? {} : { defaultEffort: ReasoningEffortId(defaultEffort) },
				efforts: THINKING_MODES.map((mode) => ({
					id: ReasoningEffortId(mode.id),
					name: mode.name,
					description: mode.description
				}))
			}
		};
	}
	async prepareCall(provider, model, signal) {
		return {
			model: await this.resolveModel(provider, model, signal),
			stream: (options) => this.stream(options)
		};
	}
	/** Title the session from its own provider without touching its process.
	*
	*  DSH routes the title request at the session's model, which is this
	*  adapter; a deployment with no second provider configured would otherwise
	*  never get a title at all and keep the first five words of the first
	*  message. A throwaway Haiku turn answers it, so the session's transcript,
	*  context, and permission bridge stay out of it. */
	async *#titleStream(options) {
		const title = await this.#summarizeTitle({
			...options.system === void 0 ? {} : { system: options.system },
			input: auxiliaryText(options.messages),
			...options.signal === void 0 ? {} : { signal: options.signal }
		});
		yield {
			type: "block-start",
			index: 0,
			blockType: "text"
		};
		yield {
			type: "text-delta",
			index: 0,
			text: title
		};
		yield {
			type: "block-end",
			index: 0,
			block: {
				type: "text",
				text: title
			}
		};
		yield {
			type: "finish",
			reason: { kind: "stop" }
		};
	}
	/** A Timeline report from a throwaway turn (timeline-report.ts). */
	async *#timelineStream(options) {
		const report = await this.#reportTimeline({
			...options.system === void 0 ? {} : { system: options.system },
			messages: options.messages,
			...options.signal === void 0 ? {} : { signal: options.signal }
		});
		yield {
			type: "block-start",
			index: 0,
			blockType: "text"
		};
		yield {
			type: "text-delta",
			index: 0,
			text: report
		};
		yield {
			type: "block-end",
			index: 0,
			block: {
				type: "text",
				text: report
			}
		};
		yield {
			type: "finish",
			reason: { kind: "stop" }
		};
	}
	async proxyResult(agent, callId, signal) {
		const pending = this.#pendingSteps.get(agent);
		if (!pending?.callIds.includes(callId)) return {
			text: "dsh-claude: no Claude Code call has this id",
			isError: true
		};
		return this.#supervisor.proxyResult(agent, pending.events, callId, signal);
	}
	async *stream(options) {
		if (options.purpose === "session-title") {
			yield* this.#titleStream(options);
			return;
		}
		if (options.purpose === "timeline-report") {
			yield* this.#timelineStream(options);
			return;
		}
		if (options.purpose !== void 0) throw new Error(`dsh-claude: auxiliary ${options.purpose} calls are not routed into the Claude session`);
		const agent = resolveAgent(this.#agents, options);
		if (this.#presetIdFor(agent) !== "claude") throw new Error(`dsh-claude: provider ${options.provider} is available only to the ${CLAUDE_CODE_PRESET_ID} preset`);
		const thinkingMode = thinkingModeFor(options.reasoningEffort);
		const agentId = agent.id;
		const pending = this.#pendingSteps.get(agent);
		if (pending !== void 0) {
			this.#pendingSteps.delete(agent);
			this.#supervisor.consumedStep(agent, pending.events, pending.callIds);
			if (continuesStep(options.messages, pending.callIds)) {
				this.#supervisor.continueTurn(agent, options.signal);
				yield* this.#drain(pending.events, true, options.signal, agent);
				return;
			}
		}
		const parts = [];
		try {
			const inputs = turnInputs(options.messages);
			for (const [at, message] of inputs.entries()) {
				if (staleTurnLabel(inputs, at)) continue;
				parts.push({
					...typeof message.id === "string" ? { id: message.id } : {},
					...isAutoResumeMessage(message) ? { autoResume: true } : {},
					prompt: await resolveMessagePrompt(message, this.#attachments, options.signal)
				});
			}
		} catch (error) {
			if (error.name !== "AbortError") throw error;
			yield {
				type: "finish",
				reason: {
					kind: "aborted",
					failure: {
						code: "aborted",
						message: error instanceof Error ? error.message : "Claude Code input resolution aborted"
					}
				}
			};
			return;
		}
		const renderMode = await this.#renderMode();
		const native = renderMode === "native";
		const messageId = directUserMessageId(options.messages);
		const proxiedTools = native && this.#nativeSteps() ? proxiedClaudeTools(options.tools) : void 0;
		const events = await this.#supervisor.runTurn({
			agent,
			...messageId === void 0 ? {} : { messageId },
			...proxiedTools === void 0 || proxiedTools.size === 0 ? {} : { proxiedTools },
			inputs: {
				parts,
				compose: (fresh) => {
					const prompt = joinPrompts(fresh.map((part) => part.prompt));
					return isSlashCommand(prompt) ? prompt : prependBlock(injectReviewComments(prompt, this.#drainReviewComments(agentId)), this.#runtimeContext.next(agentId, options.messages, prompt));
				}
			},
			model: options.model,
			renderMode,
			...thinkingMode === void 0 ? {} : { thinkingMode },
			...options.signal === void 0 ? {} : { signal: options.signal }
		});
		yield* this.#drain(events, native, options.signal, agent);
	}
	/** Turn Claude's events into the stream of one DSH step. Ends at the turn's
	*  end, or (native steps) at a step's proxied calls, leaving the rest of
	*  the events for the next step. */
	async *#drain(events, native, signal, agent) {
		const iterator = events[Symbol.asyncIterator]();
		/** Set when the step ends on tool calls: the events stay open. */
		let paused = false;
		let pendingUsage;
		let completed = false;
		let blockIndex = 0;
		let text = "";
		/** A block opened at Claude's first output and not yet closed. A bare
		*  block-start gives the Host's assistant step a block, so the turn reads
		*  as active (the theme's "No response yet" badge reads exactly that);
		*  it carries no delta, so it changes neither the first-token time nor
		*  the output speed, and an empty block is not drawn. The first block of
		*  the same type closes it; another type first closes it empty. */
		let opened;
		/** The text block Claude's prose streams into as it arrives (native
		*  renderer), with what it holds and whether a segment ended since. */
		let live;
		/** Stream one piece of prose into the live block, opening it first. */
		let nextLive = 0;
		/** Wait until the next live piece may leave (LIVE_MS_PER_CHAR). */
		const queue = events;
		/** A queued live-reset: the prose is drawn elsewhere now, so the rest of
		*  the live pieces would only show it twice for a moment. */
		const dropLive = () => queue.queued?.((event) => event.type === "live-reset") === true;
		/** Stopped: drain at once, so a Stop never waits behind the timers. */
		const hurry = () => signal?.aborted === true;
		/** More prose is already here, or the segment has ended: catch up. A
		*  step boundary holds Claude's events until the next DSH step starts, so
		*  a closing answer often arrives whole with its end; drained at once, it
		*  appeared in one jump of 100 to 600 characters (2026-12-10, 5 turns). */
		const behind = () => queue.closed === true || queue.queued?.((event) => event.type === "live-text" || event.type === "complete" || event.type === "blocks" || event.type === "segment-complete" || event.type === "tool-calls") === true;
		async function pace(piece) {
			if (hurry()) return;
			const wait = nextLive - Date.now();
			if (wait > 0) await new Promise((done) => {
				setTimeout(done, wait);
			});
			nextLive = Date.now() + Math.min(16, piece.length * (behind() ? LIVE_MS_PER_CHAR_BEHIND : 2));
		}
		function* streamLive(piece) {
			if (piece === "") return;
			if (live === void 0) {
				yield* startBlock("text");
				live = {
					index: blockIndex,
					text: "",
					broken: false
				};
				blockIndex += 1;
			}
			const delta = live.broken && live.text !== "" ? `\n\n${piece}` : piece;
			live.broken = false;
			live.text += delta;
			yield {
				type: "text-delta",
				index: live.index,
				text: delta
			};
		}
		/** Settle the live block: with its final text, or empty when the same
		*  prose is drawn elsewhere (a row before a tool card, the final blocks). */
		function* endLive(final) {
			if (live === void 0) return;
			const { index } = live;
			live = void 0;
			yield {
				type: "block-end",
				index,
				block: {
					type: "text",
					text: final
				}
			};
		}
		/** Start a block of `type`, reusing the opened one when it matches. */
		function* startBlock(type) {
			if (opened !== void 0 && opened.type === type) {
				opened = void 0;
				return;
			}
			yield* closeOpened();
			yield {
				type: "block-start",
				index: blockIndex,
				blockType: type
			};
		}
		/** Close the opened block with no text (no block of its type came). */
		function* closeOpened() {
			if (opened === void 0) return;
			const { index, type } = opened;
			opened = void 0;
			yield {
				type: "block-end",
				index,
				block: {
					type,
					text: ""
				}
			};
			blockIndex = index + 1;
		}
		/** Settle the buffered prose as one text block. Each Claude result is one
		*  block so tool activity stays ahead of the prose it explains and a
		*  background-task report can follow in a block of its own. */
		function* flushText() {
			if (text.length === 0) return;
			const settled = text;
			text = "";
			if (live !== void 0) {
				yield* endLive(settled);
				return;
			}
			yield* startBlock("text");
			yield {
				type: "block-end",
				index: blockIndex,
				block: {
					type: "text",
					text: settled
				}
			};
			blockIndex += 1;
		}
		try {
			while (true) {
				const next = await iterator.next();
				if (next.done === true) break;
				const event = next.value;
				if (event.type === "tool-calls") {
					yield* flushText();
					yield* endLive("");
					yield* closeOpened();
					for (const call of event.calls) {
						yield {
							type: "block-start",
							index: blockIndex,
							blockType: "tool-call"
						};
						yield {
							type: "block-end",
							index: blockIndex,
							block: {
								type: "tool-call",
								id: ToolCallId(call.id),
								name: call.name,
								arguments: call.arguments
							}
						};
						blockIndex += 1;
					}
					if (pendingUsage !== void 0) yield {
						type: "usage",
						usage: pendingUsage
					};
					this.#pendingSteps.set(agent, {
						events,
						callIds: event.calls.map((call) => call.id)
					});
					paused = true;
					yield {
						type: "finish",
						reason: { kind: "tool-calls" }
					};
					return;
				}
				if (event.type === "usage") {
					pendingUsage = tokenUsage(event.usage);
					continue;
				}
				if (event.type === "output-started") {
					if (opened !== void 0) continue;
					yield {
						type: "block-start",
						index: blockIndex,
						blockType: "text"
					};
					opened = {
						index: blockIndex,
						type: "text"
					};
					continue;
				}
				if (event.type === "text-delta") {
					if (!native) continue;
					text += event.text;
					for (const piece of livePieces(event.text)) {
						await pace(piece);
						if (dropLive()) break;
						yield* streamLive(piece);
					}
					continue;
				}
				if (event.type === "live-text") {
					if (native) for (const piece of livePieces(event.text)) {
						await pace(piece);
						if (dropLive()) break;
						yield* streamLive(piece);
					}
					continue;
				}
				if (event.type === "live-reasoning") {
					if (!native) continue;
					if (live !== void 0) yield* endLive(live.text);
					yield* startBlock("reasoning");
					yield {
						type: "block-end",
						index: blockIndex,
						block: {
							type: "reasoning",
							text: event.text
						}
					};
					blockIndex += 1;
					continue;
				}
				if (event.type === "live-reset") {
					yield* endLive("");
					if (native && event.retracted !== void 0) {
						text = text.slice(0, Math.max(0, text.length - event.retracted));
						yield* streamLive(text);
					}
					continue;
				}
				if (event.type === "live-break") {
					if (live !== void 0) live.broken = true;
					continue;
				}
				if (event.type === "blocks") {
					yield* flushText();
					const prose = event.blocks.filter((block) => block.text.trim() !== "");
					if (live !== void 0 && prose.length > 0 && prose.every((block) => block.type === "text") && prose.map((block) => block.text).join("\n\n") === live.text) {
						yield* endLive(live.text);
						continue;
					}
					yield* endLive("");
					for (const block of prose) {
						yield* startBlock(block.type);
						yield {
							type: "block-end",
							index: blockIndex,
							block: {
								type: block.type,
								text: block.text
							}
						};
						blockIndex += 1;
					}
					continue;
				}
				if (event.type === "answer") {
					if (!native) text = event.text;
					continue;
				}
				if (event.type === "thinking") {
					if (!native) continue;
					yield* flushText();
					yield* startBlock("reasoning");
					yield {
						type: "block-end",
						index: blockIndex,
						block: {
							type: "reasoning",
							text: event.text
						}
					};
					blockIndex += 1;
					continue;
				}
				if (event.type === "complete" && event.visible === true) text = event.text;
				yield* flushText();
				if (event.type === "segment-complete") {
					if (live !== void 0) live.broken = true;
					continue;
				}
				yield* endLive("");
				yield* closeOpened();
				completed = true;
				if (pendingUsage !== void 0) yield {
					type: "usage",
					usage: pendingUsage
				};
				yield {
					type: "finish",
					reason: { kind: "stop" }
				};
			}
		} catch (error) {
			if (error.name === "AbortError") {
				completed = true;
				yield* flushText();
				yield* endLive("");
				yield* closeOpened();
				yield {
					type: "finish",
					reason: {
						kind: "aborted",
						failure: {
							code: "aborted",
							message: error instanceof Error ? error.message : "Claude Code turn aborted"
						}
					}
				};
				return;
			}
			throw error;
		} finally {
			if (!paused) await iterator.return?.();
		}
		if (!completed) throw new Error("dsh-claude: Claude turn stream ended without a result");
	}
};
function createClaudeCodeAdapter(supervisor, agents, attachments, presetIdFor, drainReviewComments = () => [], renderMode = async () => DEFAULT_CLAUDE_RENDER_MODE, summarizeTitle = (request) => summarizeSessionTitle("", request), probeModels = async () => [], reportTimeline = (request) => answerTimelineReport("", request)) {
	return new ClaudeCodeAdapter(supervisor, agents, attachments, presetIdFor, drainReviewComments, renderMode, summarizeTitle, probeModels, reportTimeline);
}
//#endregion
//#region src/steering.ts
/** Whether input may join a running Claude turn: the owner's words and DSH
*  notices (a subagent finished). A sentinel wakeup waits for the turn
*  boundary, so watch work does not merge into unrelated work. */
function joinsRunningTurn(message) {
	return message.role === "user" && (message.source?.kind === "user" || isNoticeMessage(message));
}
/** Carry a steered message into the Claude turn that is already running.
*
*  DSH steers by putting the message in the agent's next-step inbox, which its
*  own driver claims at the next step boundary. This preset has no such
*  boundary: one DSH step is one whole Claude Code turn, so an unclaimed
*  steered message waits for the turn to end and arrives as an ordinary
*  follow-up — the opposite of what the reader asked for by typing during the
*  turn.
*
*  Claude Code's own steering is a message pushed into the CLI's input stream,
*  which it reads at its next model step without restarting the turn. So the
*  message is taken out of the inbox here and handed to the process that owns
*  the running turn. Anything this bridge cannot deliver goes back where it
*  came from, unchanged, and the turn boundary delivers it as before.
*/
function mountClaudeSteering(ctx, supervisor, attachments, nativeRenderer, onError) {
	/** Put the steered message on DSH's own surface — for the renderer that has
	*  nowhere else to draw it.
	*
	*  The Host logs a message when its driver claims it out of the inbox, and
	*  this bridge claims it instead, so nothing else will. The plugin transcript
	*  draws its own row where the message arrived, which is where the reader
	*  typed it; DSH's surface can only take it as a node ahead of the turn's
	*  prose, which settles as one node at the end — so the whole answer would
	*  read as the reply to the steered message. That is still better than not
	*  showing it at all, so it is what the native renderer gets. */
	const record = async (agent, message) => {
		try {
			if (!await nativeRenderer()) return;
			agent.session.append("user/message", message, { surfaceOp: "append" });
		} catch (error) {
			onError(`dsh-claude: steered message was delivered but not recorded for ${agent.id}: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
	/** Messages this bridge gave back to the inbox. Giving one back inserts it
	*  again, so trying again would loop on a message that cannot be resolved;
	*  the turn boundary takes it instead. Bounded, oldest out. */
	const kept = /* @__PURE__ */ new Set();
	const keep = (id) => {
		kept.add(id);
		if (kept.size > 200) kept.delete(kept.values().next().value);
	};
	const deliver = async (agent, message) => {
		const sessionId = agent.id;
		await Promise.resolve();
		if (!agent.inbox.remove(message.id)) return;
		let restored = false;
		const restore = () => {
			if (restored) return;
			restored = true;
			keep(message.id);
			agent.inbox.append("next-step", message);
		};
		try {
			const prompt = await resolveDirectUserPrompt([message], attachments);
			const outcome = supervisor.deliverSteering(sessionId, prompt, [message.id], isNoticeMessage(message));
			if (outcome === "next-turn") {
				agent.inbox.append("next-turn", message);
				return;
			}
			if (outcome === "delivered") {
				await record(agent, message);
				return;
			}
			restore();
		} catch (error) {
			restore();
			onError(`dsh-claude: steered message kept for the next turn for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`);
		}
	};
	const steerable = (agent, message) => joinsRunningTurn(message) && !kept.has(message.id) && supervisor.canSteer(agent.id) && agent.inbox.nextStep.some((pending) => pending.id === message.id);
	return ctx.on("agent/inbox/inserted", ({ agent, message }) => {
		if (!steerable(agent, message)) return;
		deliver(agent, message);
	});
}
/** Decide, before DSH opens a step, where the input it claimed for the next
*  step of a Claude turn goes.
*
*  With native steps one Claude turn spans several DSH steps, and DSH claims
*  queued input at every step boundary. A running Claude turn takes that
*  input as steering, and DSH draws it where it arrived. A turn that ended,
*  or takes no more steering, cannot: its rest, the closing answer too, is
*  still to be drawn. The input then leaves the step for the next DSH turn,
*  which starts a Claude turn for it. Taken as a new prompt in the step, it
*  dropped the queued answer (2026-12-15); put back after the step opened,
*  DSH showed it twice, the first time above the answer it came after (PR
*  #10 review, 2026-12-17).
*
*  A DSH turn can also end between two steps (a stop, a failure) while the
*  adapter holds the next one. The first step of the next turn then decides
*  whether the held steps go on or are dropped.
*
*  DSH looks at the queue again only after a turn that completes
*  (dsh-agent-loop `kick`). A stopped turn keeps its queue for the owner,
*  and a restart leaves it to the next Host. After a failed turn nothing
*  opens the queue, so the hook opens it once the agent is idle. */
function mountLateStepInputs(ctx, target, attachments, onError) {
	/** Input this hook left for the next turn, by session, until the agent is
	*  idle again. */
	const left = /* @__PURE__ */ new Map();
	/** Sessions with input left whose last turn failed. Only these get a wake:
	*  after a stop the owner keeps the queue (DSH Stop passes `keepInbox`),
	*  and after a restart the next Host picks it up. */
	const failed = /* @__PURE__ */ new Set();
	/** By session, the message whose turn the last wake opened, and whether
	*  that turn sent it back here because the Claude turn still ran. */
	const woken = /* @__PURE__ */ new Map();
	/** Queue `messages` for the next turn in one write, and track them. Input
	*  of a first step goes back to the head, where DSH took it: behind the
	*  messages that were queued after it, it would run out of order.
	*
	*  A write the inbox refuses throws out of the step hook: the step fails
	*  before it starts, and DSH puts the input it claimed back in the queue
	*  (inbox `returnClaims`). Caught here, the input stayed in a step that
	*  the adapter continues without reading it, and no Claude turn got it
	*  (PR #10 review, 2026-12-17). */
	const leave = (agent, messages, firstStep) => {
		agent.inbox.splice("next-turn", firstStep ? 0 : agent.inbox.nextTurn.length, 0, [...messages]);
		const sessionId = agent.id;
		const ids = left.get(sessionId) ?? /* @__PURE__ */ new Set();
		for (const message of messages) ids.add(message.id);
		left.set(sessionId, ids);
		const opened = woken.get(sessionId);
		if (opened !== void 0 && messages.some((message) => message.id === opened.id)) opened.sentBack = true;
	};
	/** An idle agent whose last turn failed, with input left in its queue: open
	*  a turn, which takes the first queued message; DSH's own loop takes the
	*  rest. `followup` queues its message last and opens the turn at once, so
	*  the wake sends the last queued message again: one removal and one
	*  insertion, and the queue keeps its order. Taking the whole queue out
	*  let a message sent meanwhile go ahead of it, and a failed write lose
	*  or reorder it (PR #10 review, 2026-12-17). */
	const wake = (agent) => {
		const sessionId = agent.id;
		if (agent.status !== "idle") return;
		const ids = left.get(sessionId);
		const turnFailed = failed.delete(sessionId);
		const opened = woken.get(sessionId);
		left.delete(sessionId);
		woken.delete(sessionId);
		if (ids === void 0 || !turnFailed) return;
		const queue = agent.inbox.nextTurn;
		const first = queue[0];
		const last = queue.at(-1);
		if (first === void 0 || last === void 0 || !queue.some((message) => ids.has(message.id))) return;
		if (first.id === opened?.id && (!opened.sentBack || target.isBusy(sessionId))) return;
		let removed = false;
		try {
			removed = agent.inbox.remove(last.id);
			if (removed) agent.followup(last);
		} catch (error) {
			onError(`dsh-claude: queued input of ${sessionId} could not open its turn: ${error instanceof Error ? error.message : String(error)}`);
			if (removed && !agent.inbox.nextTurn.some((message) => message.id === last.id)) try {
				agent.inbox.append("next-turn", last);
			} catch (error) {
				onError(`dsh-claude: input for the next turn of ${sessionId} was not queued: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
		woken.set(sessionId, {
			id: first.id,
			sentBack: false
		});
		const still = new Set(agent.inbox.nextTurn.map((message) => message.id).filter((id) => ids.has(id)));
		if (still.size > 0) left.set(sessionId, still);
	};
	/** Hand `messages` to the session's running Claude turn; whether it took
	*  them. `otherwise` says in a warning where input that failed goes. */
	const steer = async (sessionId, messages, signal, otherwise) => {
		if (!target.canSteer(sessionId)) return false;
		try {
			const prompt = await resolveInputs(messages, attachments, signal);
			return target.deliverSteering(sessionId, prompt, messages.map((message) => message.id), messages.every(isNoticeMessage)) === "delivered";
		} catch (error) {
			if (signal.aborted) throw error;
			onError(`dsh-claude: input of ${sessionId} ${otherwise}: ${error instanceof Error ? error.message : String(error)}`);
			return false;
		}
	};
	const stopStep = ctx.on("agent/pre-step", async (event, next) => {
		const decision = await next();
		if (decision.kind !== "enter") return decision;
		const { agent } = event;
		const sessionId = agent.id;
		if (!target.holdsSteps(agent)) return decision;
		const prompts = event.messages.filter((message) => isPromptMessage(message) && !target.wasSteered(sessionId, message.id));
		const joining = prompts.filter(joinsRunningTurn);
		/** The step without the input queued for the next turn. */
		const without = (waiting) => {
			if (waiting.length === 0) return decision;
			leave(agent, waiting, event.step <= 1);
			const moved = new Set(waiting.map((message) => message.id));
			return {
				...decision,
				messages: decision.messages.filter((message) => !moved.has(message.id))
			};
		};
		if (event.step <= 1) {
			if (target.canSteer(sessionId) && (joining.length === 0 || await steer(sessionId, joining, event.signal, "waits for the next turn, or starts one"))) return without(prompts.filter((message) => !joining.includes(message)));
			if (target.isBusy(sessionId)) return without(prompts);
			target.dropSteps(agent);
			return decision;
		}
		if (prompts.length === 0) return decision;
		return without(joining.length > 0 && await steer(sessionId, joining, event.signal, "is kept for the next turn") ? prompts.filter((message) => !joining.includes(message)) : prompts);
	});
	const stopTurn = ctx.on("session/event", (session, event) => {
		if (event.type !== "turn/end") return;
		const sessionId = session.id;
		if (event.data.reason?.kind !== "error") {
			failed.delete(sessionId);
			woken.delete(sessionId);
		} else if (left.has(sessionId)) failed.add(sessionId);
	});
	const stopStatus = ctx.on("agent/status", ({ agent, status }) => {
		if (status !== "idle" || !left.has(agent.id)) return;
		queueMicrotask(() => {
			wake(agent);
		});
	});
	return () => {
		stopStep();
		stopTurn();
		stopStatus();
		left.clear();
		failed.clear();
		woken.clear();
	};
}
//#endregion
//#region src/plugin-budget.ts
/**
* The plugin's connection budget, in one table.
*
* A browser opens a small fixed number of connections to one origin — six for
* HTTP/1.1 in Chromium — and shares them with the Host's own traffic. Every
* response this plugin holds open costs one of them for its lifetime, and a
* request that cannot get one waits in the browser's queue where no server-side
* deadline can reach it. When the pool is exhausted the panels that would
* *diagnose* the problem are the first thing to stop answering, which is how
* this failure has always presented: four settings cards timing out at once
* against a Host that is demonstrably healthy.
*
* So the budget is a fixed constant rather than a function of how much work is
* in flight. Steady state is one connection (the multiplexed projection
* carrier); the peak is `PLUGIN_GLOBAL_PERMITS`, whatever the session count.
*
* Both halves read this file, which is the point: a route declares a budget
* class and the client derives its wait from the same entry, so a server
* deadline can never be quietly longer than the client's patience.
*/
/** Server-side budget classes. A route declares a class, never a number. */
const ROUTE_BUDGET_MS = {
	/** Answers from memory or a single bounded probe. */
	fast: 5e3,
	/** Chains local Git work. */
	git: 45e3,
	/** Reaches the network: remote Git, `gh`, the npm registry. */
	remote: 15e4
};
//#endregion
//#region src/http.ts
/** A literal loopback authority (`host[:port]`). A name that merely resolves
*  to loopback does not count: that is what DNS rebinding forges. */
const LOOPBACK_AUTHORITY = /^(?:127\.0\.0\.1|\[?::1\]?|localhost)(?::\d+)?$/i;
/** Accept a plugin-private route request when either of two paths admits it.
*
*  1. The Host's connection service, when present. With `admit(req)` (Host
*     0.1.7+), a request is trusted when the Host admits it as the owner, and
*     refused, with no fallback, when the Host admits it as anyone else. With
*     only `requestRejection(req)` (older Hosts), `=== undefined` admits it.
*     This path carries remote access: it applies the operator's configured
*     trusted hosts (a reverse proxy, a LAN address) and browser
*     authentication. A rejection or a throw from it is not final.
*  2. Otherwise, the strict loopback check that was the only rule before the
*     connection service was consulted: a loopback socket, not `cross-site`, a
*     Host header that is a literal loopback authority, and an Origin (if any)
*     whose host equals that Host header.
*
*  Path 2 stays because the service's rejection cannot be treated as final:
*  the local DSH Desktop renderer need not carry the `dsh-auth-*` cookie, so
*  the service can answer 401 for a request that is plainly local, and every
*  plugin route would then return 403.
*
*  The loopback-authority test in path 2 is what makes that fallback safe. A
*  page on `rebinding.example` whose DNS record is switched to 127.0.0.1 sends
*  `Host: rebinding.example` and `Origin: http://rebinding.example` from a
*  loopback socket: same-origin by every other measure. Only requiring the
*  authority itself to be `localhost`, `127.0.0.1` or `[::1]` refuses it. */
function trustedRequest(req, ctx) {
	const verdict = connectionVerdict(req, ctx);
	if (verdict === "owner") return true;
	if (verdict === "other") return false;
	return loopbackSameOrigin(req);
}
/** The Host's connection service, when this composition has one.
*
*  Looked up with `ctx.get`, never as `ctx.connection`: the plugin does not
*  declare `connection` in its `inject` (older Hosts have no such service),
*  and cordis throws on property access to an undeclared service. Reading the
*  property first made this path fail silently on every request. */
function connectionService(ctx) {
	for (const read of [() => ctx?.get?.("connection"), () => ctx?.connection]) try {
		const conn = read();
		if (conn === void 0 || conn === null) continue;
		if (typeof conn.admit === "function" || typeof conn.requestRejection === "function") return conn;
	} catch {}
}
/** Whether a Peer speaks for the owner: its `principal` is `{ kind: 'owner' }`.
*
*  From Host 0.2.1-alpha.3 every Peer carries a `principal` fixed when the Host
*  creates it, and the Host's own privileged routes answer 403 unless it is
*  the owner; the plugin does the same. Only Host 0.2.3+ passes a Peer to a
*  route handler, so this strict form is the rule there. */
function ownerPeer(peer) {
	if (peer === void 0 || peer === null || typeof peer !== "object") return false;
	return peer.principal?.kind === "owner";
}
/** What the connection service says about a request: admitted as the owner,
*  admitted as someone else (final), or no verdict (rejected, threw, or no
*  service), which leaves the decision to the loopback check.
*
*  Hosts up to 0.2.1-alpha.2 admit every request as their single operator
*  Peer, which has no `principal` field; on this path such a Peer is the owner. */
function connectionVerdict(req, ctx) {
	try {
		const conn = connectionService(ctx);
		if (conn === void 0) return "none";
		if (typeof conn.admit === "function") {
			const peer = conn.admit(req)?.peer;
			if (peer === void 0 || peer === null || typeof peer !== "object") return "none";
			if (!("principal" in peer)) return "owner";
			return ownerPeer(peer) ? "owner" : "other";
		}
		return conn.requestRejection?.(req) === void 0 ? "owner" : "none";
	} catch {
		return "none";
	}
}
function loopbackSameOrigin(req) {
	const remote = req.socket.remoteAddress;
	if (remote !== "127.0.0.1" && remote !== "::1" && remote !== "::ffff:127.0.0.1") return false;
	if (req.headers["sec-fetch-site"] === "cross-site") return false;
	const host = req.headers.host;
	if (host === void 0 || !LOOPBACK_AUTHORITY.test(host)) return false;
	const origin = req.headers.origin;
	if (origin === void 0) return true;
	try {
		const originUrl = new URL(origin);
		return originUrl.host === host && LOOPBACK_AUTHORITY.test(originUrl.host);
	} catch {
		return false;
	}
}
/** Send a non-cacheable JSON response with MIME sniffing disabled. */
function json(res, status, value) {
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"cache-control": "no-store",
		"x-content-type-options": "nosniff"
	});
	res.end(JSON.stringify(value));
}
const ROUTE_TIMEOUT_CODE = "DSH_CLAUDE_ROUTE";
const DEFAULT_BODY_BYTES = 1048576;
/** Bounds live streaming responses per path, so a teardown bug cannot become a
*  permanent connection leak. Registration is per path, not global, because a
*  wedged projection stream must not evict an in-flight repository setup. */
var StreamRegistry = class {
	#open = /* @__PURE__ */ new Map();
	admit(path, key, max, close) {
		let live = this.#open.get(path);
		if (live === void 0) {
			live = /* @__PURE__ */ new Map();
			this.#open.set(path, live);
		}
		live.get(key)?.();
		live.set(key, close);
		while (live.size > max) {
			const oldest = live.keys().next();
			if (oldest.done === true) break;
			const evict = live.get(oldest.value);
			live.delete(oldest.value);
			evict?.();
		}
		return () => {
			const current = this.#open.get(path);
			if (current?.get(key) === close) current.delete(key);
		};
	}
};
const streams = new StreamRegistry();
function isPluginMethod(value) {
	return value === "GET" || value === "POST" || value === "PATCH" || value === "DELETE";
}
/** Distinguishable so the wrapper can answer 413 rather than folding an
*  oversized body into whatever generic failure the handler reports. */
var PluginBodyTooLargeError = class extends Error {
	constructor() {
		super("Request body is too large");
		this.name = "PluginBodyTooLargeError";
	}
};
async function readBody(req, maxBytes) {
	const declared = Number(req.headers["content-length"] ?? 0);
	if (!Number.isFinite(declared) || declared < 0 || declared > maxBytes) throw new PluginBodyTooLargeError();
	const chunks = [];
	let bytes = 0;
	for await (const chunk of req) {
		const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		bytes += data.byteLength;
		if (bytes > maxBytes) throw new PluginBodyTooLargeError();
		chunks.push(data);
	}
	if (bytes === 0) return {};
	return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function rejectOn(signal) {
	return new Promise((_resolve, reject) => {
		if (signal.aborted) {
			reject(signal.reason);
			return;
		}
		signal.addEventListener("abort", () => reject(signal.reason), { once: true });
	});
}
/**
* Register one plugin route.
*
* This is the only place in the package that calls `ctx.webServer.register`,
* and the ordering inside it is the fix rather than an implementation detail:
* the disconnect listeners are attached before the first `await`, so a client
* that goes away while the handler is still assembling its first response
* still tears the route's work down. The previous per-route code attached
* `res.on('close')` after awaiting an unbounded repository probe, which is how
* the projection stream reached 53 opens against 33 closes.
*/
function registerPluginRoute(ctx, route) {
	const label = `dsh-claude: ${route.path}`;
	ctx.effect(() => ctx.webServer.register({
		kind: route.kind,
		path: route.path,
		handler: async (req, res, peer) => {
			const method = req.method;
			if (!isPluginMethod(method) || !route.methods.includes(method)) return json(res, 405, { error: "method not allowed" });
			if (!(peer === void 0 ? trustedRequest(req, ctx) : ownerPeer(peer))) return json(res, 403, { error: "forbidden" });
			const aborted = new AbortController();
			const abort = () => {
				aborted.abort();
			};
			req.on("close", () => {
				if (!req.complete) abort();
			});
			res.on("close", abort);
			const url = new URL(req.url ?? "/", "http://localhost");
			if (route.mode === "stream") {
				const release = streams.admit(route.path, route.streamKey(url), route.maxConcurrent, abort);
				const io = {
					signal: aborted.signal,
					method,
					url,
					body: async (maxBytes = DEFAULT_BODY_BYTES) => await readBody(req, maxBytes)
				};
				try {
					await route.handler(res, io);
				} catch (error) {
					if (!res.headersSent) json(res, 500, { error: "stream-failed" });
					ctx.logger.warn(`dsh-claude: ${route.path} stream failed: ${error instanceof Error ? error.message : String(error)}`);
				} finally {
					release();
					res.end();
				}
				return;
			}
			const budgetMs = ROUTE_BUDGET_MS[route.budget];
			const bounded = deadline(aborted.signal, budgetMs, ROUTE_TIMEOUT_CODE);
			const io = {
				signal: bounded.signal,
				method,
				url,
				body: async (maxBytes = DEFAULT_BODY_BYTES) => await readBody(req, maxBytes)
			};
			try {
				const result = await Promise.race([route.handler(io), rejectOn(bounded.signal)]);
				if (!res.writableEnded) json(res, result.status, result.value);
			} catch (error) {
				if (res.writableEnded || res.headersSent) return;
				if (bounded.signal.aborted && !aborted.signal.aborted) return json(res, 504, {
					error: "deadline",
					budget: route.budget,
					ms: budgetMs
				});
				if (aborted.signal.aborted) return;
				if (error instanceof PluginBodyTooLargeError) return json(res, 413, {
					error: "body-too-large",
					message: "The request body is too large."
				});
				json(res, 400, { error: error instanceof Error ? error.message : "request failed" });
			} finally {
				bounded[Symbol.dispose]();
			}
		}
	}), label);
}
//#endregion
//#region src/doctor-routes.ts
const CLAUDE_DOCTOR_PROBE_TIMEOUT_MS = 15e3;
const claudeBridgeDiagnostics = /* @__PURE__ */ new WeakMap();
function safeMessage$2(error) {
	return redactText(error instanceof Error ? error.message : String(error), 1e3);
}
/** Model selections the selector cannot name: the profile default and each
*  live Claude session's persisted model (its latest request header), checked
*  against the rows its own provider route lists. A stranded one shows as
*  `<provider>/<id>` in the composer; `repairsTo` is the row that stands for
*  it and `repairsToProvider` the route that lists that row, when they differ. */
function modelDiagnostics(ctx) {
	try {
		const rows = new Set(latestClaudeModels().map((row) => row.id));
		const listed = (provider, model) => claudeModelsOf(provider).some((row) => row.id === model);
		const check = (provider, model) => {
			if (listed(provider, model)) return {
				model,
				listed: true
			};
			const repair = canonicalClaudeSelection({
				provider,
				model
			});
			return {
				model,
				listed: false,
				...rows.has(repair.model) && repair.model !== model ? { repairsTo: repair.model } : {},
				...rows.has(repair.model) && repair.provider !== provider ? { repairsToProvider: repair.provider } : {}
			};
		};
		const defaults = ctx.get("agentDefaultModel")?.currentSelection();
		const stranded = ctx.agents.list().flatMap((agent) => {
			const config = agent.session.requestHeader()?.config;
			if (config === void 0 || !isClaudeProvider(config.provider) || listed(config.provider, config.model)) return [];
			return [{
				sessionId: String(agent.id),
				...check(config.provider, config.model)
			}];
		});
		return {
			source: claudeLineupKnown() ? "cli" : "seed",
			rows: rows.size,
			...defaults === void 0 ? {} : { default: isClaudeProvider(defaults.provider) ? {
				provider: defaults.provider,
				...check(defaults.provider, defaults.model)
			} : {
				provider: defaults.provider,
				model: defaults.model
			} },
			stranded
		};
	} catch (error) {
		return { error: safeMessage$2(error) };
	}
}
/** Live command-bridge diagnostics: which agents exist, their presets, and how
*  many slash commands each agent's registry layer resolves. */
function commandDiagnostics(ctx) {
	try {
		const agents = ctx.agents.list();
		return {
			total: agents.length,
			agents: agents.map((agent) => {
				const info = { id: String(agent.id) };
				try {
					const preset = ctx.agentPresets.composedPreset(agent.ctx);
					if (preset !== void 0) info.preset = preset;
				} catch (error) {
					info.error = safeMessage$2(error);
				}
				try {
					const list = ctx.commands.list(agent);
					info.commandCount = list.length;
					info.sample = list.slice(0, 10).map((command) => command.name);
				} catch (error) {
					info.error = info.error === void 0 ? safeMessage$2(error) : `${info.error}; ${safeMessage$2(error)}`;
				}
				const bridge = claudeBridgeDiagnostics.get(agent);
				if (bridge !== void 0) info.bridge = bridge;
				return info;
			})
		};
	} catch (error) {
		return { error: safeMessage$2(error) };
	}
}
let cachedDoctorReport = null;
let cachedDoctorAt = 0;
let doctorInflight = null;
const DOCTOR_CACHE_TTL_MS = 1e4;
function registerClaudeDoctorRoutes(ctx, runtime, supervisor, config, bootFailure) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_DOCTOR_PATH,
		methods: ["GET"],
		budget: "git",
		handler: async (io) => {
			try {
				if (bootFailure?.step === "executable") return {
					status: 200,
					value: {
						executable: {
							status: "missing",
							searched: config.executablePath.length > 0 ? [config.executablePath] : [
								"claude",
								"~/.local/bin/claude",
								"/opt/homebrew/bin/claude",
								"/usr/local/bin/claude"
							]
						},
						version: { status: "not-run" },
						authentication: { status: "not-run" },
						handshake: "not-run",
						message: safeMessage$2(bootFailure.error),
						limits: {
							idleTimeoutMs: config.idleTimeoutMs,
							maxProcesses: config.maxProcesses
						},
						processes: {
							count: 0,
							active: 0
						}
					}
				};
				const now = Date.now();
				let report;
				if (cachedDoctorReport !== null && now - cachedDoctorAt < DOCTOR_CACHE_TTL_MS) report = { ...cachedDoctorReport };
				else {
					if (!doctorInflight) doctorInflight = runClaudeDoctor(runtime, {
						configuredPath: config.executablePath,
						cwd: process.cwd(),
						signal: AbortSignal.any([io.signal, AbortSignal.timeout(CLAUDE_DOCTOR_PROBE_TIMEOUT_MS)])
					}).then((res) => {
						cachedDoctorReport = res;
						cachedDoctorAt = Date.now();
						return res;
					}).finally(() => {
						doctorInflight = null;
					});
					report = { ...await doctorInflight };
				}
				const processes = supervisor.snapshots();
				if (processes.some((process) => process.claudeSessionId !== void 0)) report.handshake = "ok";
				return {
					status: 200,
					value: {
						...report,
						...bootFailure === void 0 ? {} : { initialization: {
							status: "failed",
							message: safeMessage$2(bootFailure.error)
						} },
						limits: {
							idleTimeoutMs: config.idleTimeoutMs,
							maxProcesses: config.maxProcesses
						},
						processes: {
							count: processes.length,
							active: processes.filter((process) => process.state === "running" || process.state === "starting").length
						},
						commandBridge: commandDiagnostics(ctx),
						models: modelDiagnostics(ctx)
					}
				};
			} catch (error) {
				return {
					status: 500,
					value: { error: safeMessage$2(error) }
				};
			}
		}
	});
}
//#endregion
//#region src/projection-routes.ts
const MAX_SESSION_ID_CHARS$9 = 1024;
/** Slow-moving metadata refresh and stream heartbeat cadence; deliberately off
*  the transcript hot path so git/gh latency never delays visible text. */
const META_REFRESH_MS = 5e3;
/** The multiplexed carrier's path segment. Session ids are `session-<uuid>`,
*  so this cannot collide with one. */
const MULTI_SEGMENT = "multi";
/** Sessions whose last probed metadata is kept for a later carrier. */
const MAX_REMEMBERED_SESSIONS = 64;
let anonymousCarriers = 0;
/** The identity a carrier is admitted under: the page's own, when it gives one. */
function carrierKey(url) {
	const client = url.searchParams.get("client") ?? "";
	if (/^[A-Za-z0-9_-]{8,64}$/u.test(client)) return `${MULTI_SEGMENT}:${client}`;
	anonymousCarriers += 1;
	return `${MULTI_SEGMENT}:anonymous-${anonymousCarriers}`;
}
/** `have=<session>:<revision>:<seq>,...`; malformed or unlisted entries are dropped. */
function heldFromUrl(url, sessionIds) {
	const held = /* @__PURE__ */ new Map();
	const raw = url.searchParams.get("have");
	if (raw === null) return held;
	const listed = new Set(sessionIds);
	for (const entry of raw.split(",")) {
		const match = /^(.+):(\d{1,15}):(\d{1,15})$/u.exec(entry);
		if (match === null || !listed.has(match[1])) continue;
		held.set(match[1], {
			revision: Number(match[2]),
			seq: Number(match[3])
		});
	}
	return held;
}
function validSessionId(value) {
	return value.length > 0 && value.length <= MAX_SESSION_ID_CHARS$9;
}
function targetFromUrl(url) {
	const prefix = `${CLAUDE_PROJECTION_PATH}/`;
	if (!url.pathname.startsWith(prefix)) return void 0;
	const encoded = url.pathname.slice(prefix.length);
	if (encoded.length === 0 || encoded.includes("/")) return void 0;
	if (encoded === MULTI_SEGMENT) {
		const raw = url.searchParams.get("sessions");
		if (raw === null) return void 0;
		const sessionIds = [...new Set(raw.split(",").filter((id) => id.length > 0))];
		if (sessionIds.length === 0 || sessionIds.length > 16) return void 0;
		if (!sessionIds.every(validSessionId)) return void 0;
		return {
			kind: "multi",
			sessionIds,
			held: heldFromUrl(url, sessionIds)
		};
	}
	try {
		const sessionId = decodeURIComponent(encoded);
		return validSessionId(sessionId) ? {
			kind: "snapshot",
			sessionId
		} : void 0;
	} catch {
		return;
	}
}
const WIRE_TASK_LABEL_CHARS = 400;
/** Task records as they travel: one progress line per task, short labels and
*  no raw SDK frame. New records are stored this way already; this gives the
*  same weight to the history written before that. */
function wireActivities(activities) {
	const lastProgress = /* @__PURE__ */ new Map();
	activities.forEach((activity, index) => {
		if (activity.kind === "subagent" && activity.phase === "updated" && activity.taskId !== void 0) lastProgress.set(`${activity.turn}:${activity.step}:${activity.taskId}`, index);
	});
	const cap = (value) => value !== void 0 && value.length > WIRE_TASK_LABEL_CHARS ? `${value.slice(0, WIRE_TASK_LABEL_CHARS)}…` : value;
	const out = [];
	activities.forEach((activity, index) => {
		if (activity.kind !== "subagent" || activity.toolName !== void 0 || activity.parentToolUseId !== void 0) {
			out.push(activity);
			return;
		}
		if (activity.phase === "updated" && activity.taskId !== void 0 && lastProgress.get(`${activity.turn}:${activity.step}:${activity.taskId}`) !== index) return;
		const { detail: _detail, title, summary, ...rest } = activity;
		const shortTitle = cap(title);
		const shortSummary = cap(summary);
		out.push({
			...rest,
			...shortTitle === void 0 ? {} : { title: shortTitle },
			...shortSummary === void 0 ? {} : { summary: shortSummary }
		});
	});
	return out;
}
/** The newest turns of a history, and the turn older activity sits before.
*
*  A long session's whole history measured 5 MB, sent again on every
*  reconnect; a phone never finished loading it and showed neither new
*  messages nor the git bar. The page needs the recent turns to paint, and
*  fetches the rest in pieces afterwards. */
function recentActivities(activities) {
	if (activities.length <= 600) return { activities };
	const turns = [...new Set(activities.map((activity) => activity.turn))].sort((left, right) => left - right);
	if (turns.length <= 4) return { activities };
	const cutoff = turns[turns.length - 4];
	return {
		activities: wireActivities(activities.filter((activity) => activity.turn >= cutoff)),
		historyBefore: cutoff
	};
}
/** One piece of older history: the newest whole turns before `before`. */
function historyChunk(activities, before) {
	const older = activities.filter((activity) => activity.turn < before);
	const turns = [...new Set(older.map((activity) => activity.turn))].sort((left, right) => right - left);
	let from = before;
	let count = 0;
	for (const turn of turns) {
		const size = older.reduce((total, activity) => total + (activity.turn === turn ? 1 : 0), 0);
		if (count > 0 && count + size > 800) break;
		from = turn;
		count += size;
	}
	const chunk = older.filter((activity) => activity.turn >= from);
	return {
		activities: wireActivities(chunk),
		...older.length > chunk.length ? { historyBefore: from } : {}
	};
}
function envelope(projection, meta, scope = "whole") {
	const shown = scope === "recent" ? recentActivities(projection.activities) : { activities: projection.activities };
	return {
		schemaVersion: projection.schemaVersion,
		revision: projection.revision,
		owned: meta.owned,
		commands: meta.commands,
		activities: shown.activities,
		...shown.historyBefore === void 0 ? {} : { historyBefore: shown.historyBefore },
		...projection.tasks === void 0 ? {} : { tasks: projection.tasks },
		...projection.promptSuggestion === void 0 ? {} : { promptSuggestion: projection.promptSuggestion },
		...meta.repository === void 0 ? {} : { repository: meta.repository },
		...meta.repositories === void 0 ? {} : { repositories: meta.repositories },
		reviewComments: meta.reviewComments,
		...meta.permissionMode === void 0 ? {} : { permissionMode: meta.permissionMode },
		...meta.permissionSelector === void 0 ? {} : { permissionSelector: meta.permissionSelector },
		...meta.loop === void 0 ? {} : { loop: meta.loop },
		...projection.rewind === void 0 ? {} : { rewind: { ranges: projection.rewind.ranges } }
	};
}
/** Register the browser-readable, credential-free sidecar projection endpoint.
*
*  `GET <path>/:sessionId` returns one snapshot. `GET <path>/multi?sessions=a,b`
*  returns ONE NDJSON stream carrying every listed session, each line stamped
*  with its `session`.
*
*  There is deliberately no per-session stream URL. The browser shares a small
*  fixed connection budget between this plugin and the Host, and a stream per
*  session spent it in proportion to how many Claude sessions existed — which
*  is what left the settings panel unable to get a connection at all. One
*  carrier is one connection, whatever the session count. */
function registerClaudeProjectionRoute(ctx, sidecar, ownsSession, commandsForSession = () => [], repositoryForSession = async () => void 0, reviewCommentsForSession = () => [], extraRepositoriesForSession = async () => [], permissionModeForSession = async () => void 0, permissionSelector = () => "plugin", presetSettled = () => () => void 0, loopForSession = () => void 0) {
	const info = (message) => {
		ctx.logger?.info?.(message);
	};
	/** Everything the host already knows, without touching the repository. */
	const localMeta = (sessionId) => {
		const owned = ownsSession(sessionId);
		const loop = owned ? loopForSession(sessionId) : void 0;
		return {
			owned,
			commands: commandsForSession(sessionId),
			reviewComments: owned ? reviewCommentsForSession(sessionId) : [],
			...owned ? { permissionSelector: permissionSelector() } : {},
			...loop === void 0 ? {} : { loop }
		};
	};
	/** The last probed metadata per session, kept across carriers.
	*
	*  A carrier's first line for a session is a snapshot written before the
	*  repository probe returns. Sent with only what the host knows locally, it
	*  told the Client "no repository, no permission mode" on every reconnect,
	*  and the composer dropped its git bar and mode until the probe's meta line
	*  landed a moment later. The probe's last answer is the better first guess;
	*  the probe that follows still corrects it. */
	const lastProbed = /* @__PURE__ */ new Map();
	const rememberProbed = (sessionId, meta) => {
		lastProbed.delete(sessionId);
		if (!meta.owned) return;
		lastProbed.set(sessionId, meta);
		if (lastProbed.size > MAX_REMEMBERED_SESSIONS) lastProbed.delete(lastProbed.keys().next().value);
	};
	/** Local metadata, carrying the probed fields from the last answer. */
	const firstMeta = (sessionId) => {
		const meta = localMeta(sessionId);
		const known = lastProbed.get(sessionId);
		if (!meta.owned || known === void 0) return meta;
		return {
			...meta,
			...known.repository === void 0 ? {} : { repository: known.repository },
			...known.repositories === void 0 ? {} : { repositories: known.repositories },
			...known.permissionMode === void 0 ? {} : { permissionMode: known.permissionMode }
		};
	};
	const assembleMeta = async (sessionId, activities, onOwn) => {
		const meta = localMeta(sessionId);
		if (!meta.owned) {
			lastProbed.delete(sessionId);
			return meta;
		}
		const others = extraRepositoriesForSession(sessionId, activities ?? (await sidecar.read(sessionId)).activities);
		others.catch(() => void 0);
		const [repository, permissionMode] = await Promise.all([repositoryForSession(sessionId), permissionModeForSession(sessionId)]);
		if (onOwn !== void 0) {
			const known = lastProbed.get(sessionId)?.repositories;
			onOwn({
				...meta,
				...repository === void 0 ? {} : { repository },
				...known === void 0 ? {} : { repositories: known },
				...permissionMode === void 0 ? {} : { permissionMode }
			});
		}
		const repositories = await others;
		const probed = {
			...meta,
			...repository === void 0 ? {} : { repository },
			...repositories.length === 0 ? {} : { repositories },
			...permissionMode === void 0 ? {} : { permissionMode }
		};
		rememberProbed(sessionId, probed);
		return probed;
	};
	const streamMulti = async (res, io, sessionIds, held = /* @__PURE__ */ new Map()) => {
		info(`dsh-claude: projection stream opened for ${sessionIds.length} session(s)`);
		let textDeltas = 0;
		let textBytes = 0;
		let textSince = Date.now();
		res.writeHead(200, {
			"content-type": "application/x-ndjson; charset=utf-8",
			"cache-control": "no-store, no-transform",
			"x-content-type-options": "nosniff"
		});
		res.flushHeaders?.();
		let closed = false;
		const writeLine = (value) => {
			if (closed) return;
			try {
				res.write(`${JSON.stringify(value)}\n`);
			} catch {
				closed = true;
			}
		};
		const metas = /* @__PURE__ */ new Map();
		const writeMeta = (sessionId, meta) => {
			metas.set(sessionId, meta);
			writeLine({
				type: "meta",
				session: sessionId,
				owned: meta.owned,
				commands: meta.commands,
				...meta.repository === void 0 ? {} : { repository: meta.repository },
				...meta.permissionMode === void 0 ? {} : { permissionMode: meta.permissionMode },
				...meta.permissionSelector === void 0 ? {} : { permissionSelector: meta.permissionSelector },
				...meta.repositories === void 0 ? {} : { repositories: meta.repositories },
				...meta.loop === void 0 ? {} : { loop: meta.loop },
				reviewComments: meta.reviewComments
			});
		};
		/** Sessions whose snapshot could not be read, and whether another attempt
		*  runs. The page judges no hole in the count of a session before its
		*  snapshot, so the interval below tries again until it is out. */
		const unread = /* @__PURE__ */ new Map();
		const writeSnapshot = async (sessionId, offered) => {
			let projection;
			try {
				projection = await sidecar.read(sessionId);
			} catch (error) {
				if (!unread.has(sessionId)) ctx.logger?.warn?.(`dsh-claude: no snapshot of ${sessionId} for the page yet: ${error instanceof Error ? error.message : String(error)}`);
				unread.set(sessionId, false);
				throw error;
			}
			unread.delete(sessionId);
			const seq = sidecar.sequence(sessionId);
			const current = offered !== void 0 && offered.revision === projection.revision && offered.seq === seq;
			const meta = metas.get(sessionId) ?? firstMeta(sessionId);
			metas.set(sessionId, meta);
			if (current) {
				writeLine({
					type: "resume",
					session: sessionId,
					seq
				});
				writeMeta(sessionId, meta);
			} else writeLine({
				type: "snapshot",
				session: sessionId,
				seq,
				...envelope(projection, meta, "recent")
			});
			const writeIfNew = (next) => {
				if (closed || JSON.stringify(next) === JSON.stringify(metas.get(sessionId))) return;
				writeMeta(sessionId, next);
			};
			writeIfNew(await assembleMeta(sessionId, projection.activities, writeIfNew));
		};
		const unsubscribes = sessionIds.map((sessionId) => sidecar.subscribe(sessionId, (delta) => {
			switch (delta.kind) {
				case "text":
					textDeltas += 1;
					textBytes += (delta.append ?? delta.text ?? "").length;
					if (textDeltas % 25 === 0) {
						const elapsed = Date.now() - textSince;
						info(`dsh-claude: stream 25 text deltas ${textBytes}B in ${elapsed}ms`);
						textBytes = 0;
						textSince = Date.now();
					}
					writeLine({
						type: "text",
						session: sessionId,
						turn: delta.turn,
						step: delta.step,
						ordinal: delta.ordinal,
						...delta.append === void 0 ? {} : { append: delta.append },
						...delta.text === void 0 ? {} : { text: delta.text },
						...delta.renderer === void 0 ? {} : { renderer: delta.renderer },
						...delta.answer === true ? { answer: true } : {},
						seq: delta.seq
					});
					return;
				case "activity":
					writeLine({
						type: "activity",
						session: sessionId,
						activity: delta.activity,
						seq: delta.seq
					});
					return;
				case "tasks":
					writeLine({
						type: "tasks",
						session: sessionId,
						value: delta.value,
						seq: delta.seq
					});
					return;
				case "promptSuggestion":
					writeLine({
						type: "promptSuggestion",
						session: sessionId,
						...delta.value === void 0 ? {} : { value: delta.value },
						seq: delta.seq
					});
					return;
				case "checkpoint":
					writeLine({
						type: "checkpoint",
						session: sessionId,
						seq: delta.seq
					});
					return;
				case "sync": writeSnapshot(sessionId).catch(() => void 0);
			}
		}));
		const refreshMeta = async (sessionId) => {
			const next = await assembleMeta(sessionId);
			if (closed || JSON.stringify(next) === JSON.stringify(metas.get(sessionId))) return;
			writeMeta(sessionId, next);
		};
		unsubscribes.push(presetSettled((sessionId) => {
			if (sessionIds.includes(sessionId)) refreshMeta(sessionId).catch(() => void 0);
		}));
		for (const sessionId of sessionIds) writeSnapshot(sessionId, held.get(sessionId)).catch(() => void 0);
		let sweeping = false;
		const timer = setInterval(() => {
			writeLine({ type: "ping" });
			for (const [sessionId, trying] of unread) {
				if (trying) continue;
				unread.set(sessionId, true);
				writeSnapshot(sessionId).catch(() => void 0);
			}
			if (sweeping) return;
			sweeping = true;
			(async () => {
				for (const sessionId of sessionIds) {
					if (closed) return;
					if (!unread.has(sessionId)) await refreshMeta(sessionId);
				}
			})().catch(() => void 0).finally(() => {
				sweeping = false;
			});
		}, META_REFRESH_MS);
		timer.unref?.();
		await new Promise((resolve) => {
			const finish = () => {
				if (closed) return;
				closed = true;
				clearInterval(timer);
				for (const unsubscribe of unsubscribes) unsubscribe();
				info(`dsh-claude: projection stream closed after ${textDeltas} text deltas`);
				resolve();
			};
			if (io.signal.aborted) finish();
			else io.signal.addEventListener("abort", finish, { once: true });
		});
	};
	registerPluginRoute(ctx, {
		mode: "stream",
		kind: "prefix",
		path: CLAUDE_PROJECTION_PATH,
		methods: ["GET"],
		maxConcurrent: 8,
		streamKey: carrierKey,
		handler: async (res, io) => {
			const target = targetFromUrl(io.url);
			if (target === void 0) {
				res.writeHead(400, {
					"content-type": "application/json; charset=utf-8",
					"cache-control": "no-store"
				});
				res.write(JSON.stringify({ error: "invalid session id" }));
				return;
			}
			if (target.kind === "multi") return await streamMulti(res, io, target.sessionIds, target.held);
			info(`dsh-claude: projection poll for ${target.sessionId.slice(0, 64)}`);
			try {
				const projection = await sidecar.read(target.sessionId);
				const body = envelope(projection, await assembleMeta(target.sessionId, projection.activities));
				res.writeHead(200, {
					"content-type": "application/json; charset=utf-8",
					"cache-control": "no-store",
					"x-content-type-options": "nosniff"
				});
				res.write(JSON.stringify(body));
			} catch {
				if (res.headersSent) return;
				res.writeHead(500, {
					"content-type": "application/json; charset=utf-8",
					"cache-control": "no-store"
				});
				res.write(JSON.stringify({ error: "projection unavailable" }));
			}
		}
	});
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_HISTORY_PATH,
		methods: ["GET"],
		budget: "fast",
		handler: async (io) => {
			const sessionId = io.url.searchParams.get("session") ?? "";
			const before = Number(io.url.searchParams.get("before"));
			if (!validSessionId(sessionId) || !Number.isInteger(before) || before < 0) return {
				status: 400,
				value: { error: "invalid-request" }
			};
			return {
				status: 200,
				value: historyChunk((await sidecar.read(sessionId)).activities, before)
			};
		}
	});
}
//#endregion
//#region src/diff-funcname.ts
/** Extensions mapped onto a funcname driver, so `@@` hunk headers name the
*  method a change sits in. Without one git falls back to "the last line that
*  starts in column 0", which in Java or Kotlin is always the class. */
const DIFF_ATTRIBUTES = [
	"*.java diff=java",
	"*.kt diff=kotlin",
	"*.kts diff=kotlin",
	"*.py diff=python",
	"*.pyi diff=python",
	"*.js diff=dshweb",
	"*.jsx diff=dshweb",
	"*.mjs diff=dshweb",
	"*.cjs diff=dshweb",
	"*.ts diff=dshweb",
	"*.tsx diff=dshweb",
	"*.mts diff=dshweb",
	"*.cts diff=dshweb",
	"*.vue diff=dshweb",
	"*.svelte diff=dshweb",
	"*.css diff=css",
	"*.scss diff=css",
	"*.less diff=css",
	""
].join("\n");
/** git ships no JavaScript driver, so this is the one pattern we write ourselves.
*
*  POSIX extended regexes, one per line, matched top-down: a leading `!` marks a
*  line that can never be a header, and the reported text is capture group 1 --
*  hence the outer parentheses around everything worth showing.
*
*  Line 2 keeps git's own fallback (anything unindented), because a driver
*  replaces that fallback rather than extending it, and most of a frontend file's
*  declarations already live in column 0. Lines 3 and 4 add what the fallback
*  cannot see: nested declarations, and indented class or object methods.
*
*  ponytail: a method line must end in `{`. Allowing `)` too would pick up every
*  bare `foo(bar)` statement, which reads as a header and hides the real one.
*/
const DSHWEB_FUNCNAME = [
	"!^[ 	]*(if|else|for|while|do|switch|case|catch|try|finally|return|await|new|throw|typeof)[^A-Za-z0-9_$]",
	"^([A-Za-z_$].*)$",
	"^[ 	]*((export[ 	]+)?(default[ 	]+)?(declare[ 	]+)?(abstract[ 	]+)?(async[ 	]+)?(function|class|interface|enum|namespace|module)[ 	].*)$",
	"^[ 	]*(((public|private|protected|static|readonly|abstract|async|get|set)[ 	]+)*[A-Za-z_$#][A-Za-z0-9_$]*[ 	]*[:=]?[ 	]*(async[ 	]+)?[(<][^;]*\\{)[ 	]*$"
].join("\n");
let attributesFile;
async function writeAttributes() {
	const path = dshHomePath("plugins", "dsh-claude", "diff-attributes");
	try {
		await mkdir(dirname(path), { recursive: true });
		await writeFile(path, DIFF_ATTRIBUTES, "utf8");
		return path;
	} catch {
		return;
	}
}
/** `-c` overrides to place in front of a `git diff`, teaching it which funcname
*  driver each extension uses.
*
*  `core.attributesFile` is the lowest-precedence attribute source, so a
*  repository that already declares its own `.gitattributes` still wins. Better
*  hunk headers are cosmetic: a failed write drops the overrides and the diff
*  runs exactly as before.
*/
async function diffFuncnameArgs() {
	attributesFile ??= writeAttributes();
	const path = await attributesFile;
	if (path === void 0) return [];
	return [
		"-c",
		`core.attributesFile=${path}`,
		"-c",
		`diff.dshweb.xfuncname=${DSHWEB_FUNCNAME}`
	];
}
//#endregion
//#region src/repository-status.ts
const MAX_OUTPUT_BYTES$3 = 65536;
/** What the diff panel receives: whole files packed under this budget. */
const MAX_DIFF_BYTES = 262144;
/** What git may hand back before packing; beyond this the diff is truncated. */
const MAX_RAW_DIFF_BYTES = 8388608;
/** One file's share of the panel; a lockfile or bundle past this is elided by name. */
const MAX_FILE_PATCH_BYTES = 65536;
const MAX_FILE_BYTES = 8388608;
const MAX_UNTRACKED_DIFFS = 50;
/** The checks of every pull request in one query; a cut answer is no answer. */
const MAX_PULL_REQUESTS_BYTES = 8388608;
const GIT_TIMEOUT_MS$3 = 5e3;
const GH_TIMEOUT_MS$1 = 8e3;
const CACHE_TTL_MS = 5e3;
const PULL_REQUEST_TTL_FACTOR = 12;
/** How long a linked checkout whose pull request is merged is believed without asking again. */
const SETTLED_CHECKOUT_TTL_MS = 6e5;
const WORKTREE_LIST_TTL_MS = 3e4;
/** How long a branch nobody asks for any more stays in its repository's query. */
const BRANCH_INTEREST_MS = 6e4;
/** GitHub refuses a query that can touch too many nodes; one this size stays far below. */
const MAX_BRANCHES_PER_QUERY = 50;
/** How long an unchanged checkout keeps its diff. Bounds what the key cannot
*  see: a git setting, or an edit made and undone while the diff was read. */
const DIFF_REUSE_MS = 6e4;
/** The paths out of `git worktree list --porcelain`; bare and prunable entries have no checkout to show. */
function parseWorktreeList(output) {
	const paths = [];
	for (const block of output.split(/\r?\n\r?\n/u)) {
		const lines = block.split(/\r?\n/u);
		const path = lines.find((line) => line.startsWith("worktree "))?.slice(9).trim();
		if (path === void 0 || path.length === 0) continue;
		if (lines.some((line) => line === "bare" || line.startsWith("prunable"))) continue;
		paths.push(resolve(path));
	}
	return paths;
}
const MAX_TEXT_CHARS = 1024;
const MAX_CONFLICT_PATHS = 100;
const PULL_REQUEST_FIELDS = "number,title,url,state,isDraft,reviewDecision,mergeStateStatus,mergedAt,statusCheckRollup,author,createdAt,baseRefName,headRefName,additions,deletions,changedFiles";
function bounded(value) {
	return value.trim().slice(0, MAX_TEXT_CHARS);
}
async function collect$3(handle) {
	const outcome = await handle.done;
	const stdout = handle.collected.stdout?.readFrom(0);
	return {
		exitCode: outcome.exitCode,
		stdout: stdout?.text ?? "",
		lossy: stdout?.lossy === true
	};
}
async function run(runtime, executable, args, cwd, timeoutMs, maxBytes = MAX_OUTPUT_BYTES$3) {
	const signal = AbortSignal.timeout(timeoutMs);
	return collect$3(runtime.spawn({
		argv: [executable, ...args],
		cwd,
		stdio: {
			stdin: "ignore",
			stdout: { maxBytes },
			stderr: { maxBytes: MAX_OUTPUT_BYTES$3 }
		},
		graceMs: 1e3,
		signal,
		env: {}
	}));
}
function normalizedPath(value) {
	return value.replaceAll("\\", "/").replace(/\/+$/u, "").toLocaleLowerCase("en-US");
}
function parseGitStatus(output) {
	let branch;
	let detached = false;
	let dirty = false;
	let upstream = false;
	let ahead;
	let behind;
	const conflicts = [];
	for (const line of output.split(/\r?\n/u)) {
		if (line.startsWith("# branch.head ")) {
			const head = bounded(line.slice(14));
			if (head === "(detached)") detached = true;
			else if (head.length > 0 && head !== "(unknown)") branch = head;
			continue;
		}
		if (line.startsWith("# branch.upstream ")) {
			upstream = true;
			continue;
		}
		if (line.startsWith("# branch.ab ")) {
			const counts = /^# branch\.ab \+(\d+) -(\d+)$/u.exec(line);
			if (counts !== null) {
				ahead = Number(counts[1]);
				behind = Number(counts[2]);
			}
			continue;
		}
		if (line.startsWith("u ")) {
			const path = line.split(" ").slice(10).join(" ");
			if (path.length > 0 && conflicts.length < MAX_CONFLICT_PATHS) conflicts.push(bounded(path));
		}
		if (line.length > 0 && !line.startsWith("# ")) dirty = true;
	}
	return {
		...branch === void 0 ? {} : { branch },
		detached,
		dirty,
		upstream,
		...ahead === void 0 ? {} : { ahead },
		...behind === void 0 ? {} : { behind },
		...conflicts.length === 0 ? {} : { conflicts }
	};
}
/** Ordered so the rebase directories win: a conflicted rebase also writes
*  MERGE_HEAD-like state, and the two are resumed by different commands. */
const OPERATION_MARKERS = [
	["rebase-merge", "rebase"],
	["rebase-apply", "rebase"],
	["MERGE_HEAD", "merge"],
	["CHERRY_PICK_HEAD", "cherry-pick"],
	["REVERT_HEAD", "revert"]
];
/** Reads the in-progress operation out of the worktree's own git dir -- linked
*  worktrees keep their own, so this must not be handed the common dir. */
async function detectRepositoryOperation(gitDir) {
	for (const [marker, operation] of OPERATION_MARKERS) {
		const path = join(gitDir, marker);
		try {
			await stat(path);
		} catch {
			continue;
		}
		const branch = bounded(operation === "rebase" ? await readFile(join(path, "head-name"), "utf8").catch(() => "") : "").replace(/^refs\/heads\//u, "");
		return {
			operation,
			...branch.length === 0 || branch.includes(" ") ? {} : { branch }
		};
	}
}
/**
* Pack a unified diff into a byte budget one whole file at a time.
*
* A single oversized file (a lockfile, a bundle) used to void the entire
* patch, which read as "no changes" in the panel. Files are kept in git's
* order while they fit; a file past its own cap or past what is left of the
* budget is skipped and named, so the panel still shows every other change.
*/
function packPatchByFile(patch, budget = MAX_DIFF_BYTES, perFile = MAX_FILE_PATCH_BYTES) {
	let packed = "";
	const elided = [];
	for (const section of patch.split(/(?=^diff --git )/mu)) {
		if (section.length === 0) continue;
		if (section.length <= perFile && packed.length + section.length <= budget) {
			packed += section;
			continue;
		}
		const header = /^diff --git a\/(?<a>.*?) b\/(?<b>.*)$/mu.exec(section);
		elided.push(header?.groups?.["b"] ?? header?.groups?.["a"] ?? "?");
	}
	return {
		patch: packed,
		elided
	};
}
function parseDiffNumstat(value) {
	let additions = 0;
	let deletions = 0;
	let files = 0;
	for (const line of value.split(/\r?\n/u)) {
		if (line.length === 0) continue;
		const [added, deleted] = line.split("	");
		files += 1;
		if (added !== void 0 && /^\d+$/u.test(added)) additions += Number(added);
		if (deleted !== void 0 && /^\d+$/u.test(deleted)) deletions += Number(deleted);
	}
	return {
		additions,
		deletions,
		files
	};
}
function parseGitHubRemote(value) {
	const remote = bounded(value);
	const match = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/iu.exec(remote);
	if (match?.[1] === void 0 || match[2] === void 0) return void 0;
	return `${match[1]}/${match[2]}`;
}
function record$15(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function aggregateChecks(value) {
	if (!Array.isArray(value) || value.length === 0) return "none";
	let pending = false;
	for (const item of value) {
		const check = record$15(item);
		if (check === void 0) continue;
		const conclusion = typeof check.conclusion === "string" ? check.conclusion.toUpperCase() : void 0;
		const status = typeof check.status === "string" ? check.status.toUpperCase() : void 0;
		const state = typeof check.state === "string" ? check.state.toUpperCase() : void 0;
		if ([
			"FAILURE",
			"ERROR",
			"CANCELLED",
			"TIMED_OUT",
			"ACTION_REQUIRED"
		].includes(conclusion ?? state ?? "")) return "failing";
		if (status !== void 0 && status !== "COMPLETED") pending = true;
		if (["PENDING", "EXPECTED"].includes(state ?? "")) pending = true;
	}
	return pending ? "pending" : "passing";
}
function reviewState(value) {
	if (value === "APPROVED") return "approved";
	if (value === "CHANGES_REQUESTED") return "changes-requested";
	if (value === "REVIEW_REQUIRED") return "review-required";
	return "none";
}
function parsePullRequest(value) {
	const input = record$15(value);
	if (input === void 0 || !Number.isSafeInteger(input.number) || Number(input.number) <= 0 || typeof input.title !== "string" || typeof input.url !== "string") return void 0;
	let url;
	try {
		url = new URL(input.url);
	} catch {
		return;
	}
	if (url.protocol !== "https:" || url.hostname !== "github.com") return void 0;
	const rawState = typeof input.state === "string" ? input.state.toUpperCase() : "";
	const state = input.mergedAt !== void 0 && input.mergedAt !== null ? "merged" : rawState === "OPEN" ? "open" : rawState === "CLOSED" ? "closed" : void 0;
	if (state === void 0) return void 0;
	return {
		number: Number(input.number),
		title: bounded(input.title),
		url: url.href,
		state,
		draft: input.isDraft === true,
		review: reviewState(input.reviewDecision),
		checks: aggregateChecks(input.statusCheckRollup),
		...typeof input.mergeStateStatus === "string" ? { mergeState: bounded(input.mergeStateStatus) } : {},
		...typeof input.headRefName === "string" && input.headRefName.length > 0 ? { headBranch: bounded(input.headRefName) } : {},
		...typeof record$15(input.author)?.login === "string" ? { author: bounded(String(record$15(input.author)?.login)) } : {},
		...typeof input.createdAt === "string" && Number.isFinite(Date.parse(input.createdAt)) ? { createdAt: new Date(input.createdAt).toISOString() } : {},
		...typeof input.mergedAt === "string" && Number.isFinite(Date.parse(input.mergedAt)) ? { mergedAt: new Date(input.mergedAt).toISOString() } : {},
		...typeof input.baseRefName === "string" && bounded(input.baseRefName).length > 0 ? { baseBranch: bounded(input.baseRefName) } : {}
	};
}
/** One query for the pull requests of `count` branches, `$b0`, `$b1`, ... in
*  the aliases of the same names. Thirty per branch is what `gh pr view` reads. */
function pullRequestsQuery(count) {
	const branches = Array.from({ length: count }, (_, index) => `b${index}`);
	return `query($owner:String!,$name:String!,${branches.map((name) => `$${name}:String!`).join(",")}){
  repository(owner:$owner,name:$name){
    defaultBranchRef{name}
    ${branches.map((name) => `${name}:pullRequests(headRefName:$${name},first:30,orderBy:{field:CREATED_AT,direction:DESC}){...found}`).join("\n    ")}
  }
}
fragment found on PullRequestConnection{nodes{
  number title url state isDraft reviewDecision mergeStateStatus mergedAt createdAt baseRefName headRefName isCrossRepository
  author{__typename login}
  statusCheckRollup{state contexts(first:100){pageInfo{hasNextPage} nodes{
    ...on StatusContext{state}
    ...on CheckRun{status conclusion}
  }}}
}}`;
}
/** The pull request `gh pr view <branch>` shows: an open one before a settled
*  one, then the newest. A fork's branch of the same name is another branch,
*  and a settled pull request says nothing about the default branch. Only a
*  branch named like a number differs: gh reads that name as a pull request. */
function branchPullRequest(connection, isDefaultBranch) {
	const nodes = record$15(connection)?.nodes;
	if (!Array.isArray(nodes)) return void 0;
	const own = nodes.map(record$15).filter((node) => node !== void 0 && node.isCrossRepository !== true);
	const node = own.find((item) => item?.state === "OPEN") ?? (isDefaultBranch ? void 0 : own[0]);
	if (node === void 0) return void 0;
	const rollup = record$15(node.statusCheckRollup);
	const contexts = record$15(rollup?.contexts);
	const checks = Array.isArray(contexts?.nodes) ? contexts.nodes : [];
	const author = record$15(node.author);
	return parsePullRequest({
		...node,
		...author?.__typename === "Bot" ? { author: { login: `app/${String(author.login)}` } } : {},
		statusCheckRollup: record$15(contexts?.pageInfo)?.hasNextPage === true ? [...checks, { state: rollup?.state }] : checks
	});
}
/** By the kind of a `git status --porcelain=v2` entry: changed, renamed, unmerged, untracked. */
const FIELDS_BEFORE_PATH = {
	1: 8,
	2: 9,
	u: 10,
	"?": 1
};
/** Everything a checkout's diff against `base` depends on, or undefined when
*  that cannot be told cheaply. The status names HEAD, the index entries and
*  the changed paths, but not what the changed files hold: each one's inode
*  times stand for that. An untracked directory or a submodule hides changes
*  behind one entry, and a quoted path would have to be decoded first. */
async function diffKey(root, base, status) {
	if (status.lossy) return void 0;
	const parts = [base, status.stdout];
	for (const line of status.stdout.split(/\r?\n/u)) {
		if (line.length === 0 || line.startsWith("# ")) continue;
		const fieldsBeforePath = FIELDS_BEFORE_PATH[line.slice(0, 1)];
		if (fieldsBeforePath === void 0) return void 0;
		const fields = line.split(" ");
		if (fieldsBeforePath > 1 && fields[2] !== "N...") return void 0;
		const path = fields.slice(fieldsBeforePath).join(" ").split("	")[0] ?? "";
		if (path.length === 0 || path.startsWith("\"") || path.endsWith("/")) return void 0;
		const file = await lstat(join(root, path), { bigint: true }).catch(() => void 0);
		parts.push(file === void 0 ? "absent" : `${file.ino}:${file.size}:${file.mtimeNs}:${file.ctimeNs}`);
	}
	return parts.join("\n");
}
var RepositoryFileError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "RepositoryFileError";
		this.code = code;
	}
};
var RepositoryStatusService = class {
	#runtime;
	#cacheTtlMs;
	#cache = /* @__PURE__ */ new Map();
	#lastReady = /* @__PURE__ */ new Map();
	#settled = /* @__PURE__ */ new Map();
	#worktrees = /* @__PURE__ */ new Map();
	/** By repository, so that its checkouts share one query. */
	#pullRequests = /* @__PURE__ */ new Map();
	#diffs = /* @__PURE__ */ new Map();
	#gitExecutable;
	#ghExecutable;
	#roots = /* @__PURE__ */ new Map();
	constructor(runtime, cacheTtlMs = CACHE_TTL_MS) {
		this.#runtime = runtime;
		this.#cacheTtlMs = cacheTtlMs;
	}
	/** `signal` bounds the scan itself, not just the caller's patience: the
	*  untracked-file diff below is a serial spawn loop that can outlive any
	*  route budget, and work nobody is waiting for still occupies the process. */
	inspect(cwd, signal) {
		const current = this.#cache.get(cwd);
		if (current !== void 0 && current.expiresAt > Date.now()) return current.value;
		const value = this.#inspect(cwd, signal).then((next) => this.#stabilize(cwd, next));
		this.#cache.set(cwd, {
			expiresAt: Date.now() + this.#cacheTtlMs,
			value
		});
		value.catch(() => this.#cache.delete(cwd));
		return value;
	}
	/** `inspect` for a checkout the session only passed through. Once its pull
	*  request is merged and nothing is left uncommitted, nothing about it is
	*  going to change, yet every sweep paid a git chain and a GitHub call for
	*  it: nine such checkouts took 34 s. A settled answer is kept for a while;
	*  an action on the checkout invalidates it like any other. */
	async inspectLinked(root, signal) {
		const known = this.#settled.get(root);
		if (known !== void 0 && known.expiresAt > Date.now()) return known.value;
		const status = await this.inspect(root, signal);
		if (status.status === "ready" && status.pullRequest?.state === "merged" && status.dirty !== true) this.#settled.set(root, {
			expiresAt: Date.now() + SETTLED_CHECKOUT_TTL_MS,
			value: status
		});
		else this.#settled.delete(root);
		return status;
	}
	/** One pull request by number, as the checkout-shaped status the panels
	*  read: a session that opened a pull request in another repository and
	*  then moved that checkout back to its base branch still has the pull
	*  request. No root, no diff; `cwd` is only where gh runs. Same cache and
	*  stabilisation as `inspect`, keyed off the pull request. */
	inspectPullRequest(cwd, repository, number) {
		const key = `gh:${repository}#${number}`;
		const current = this.#cache.get(key);
		if (current !== void 0 && current.expiresAt > Date.now()) return current.value;
		const value = (async () => {
			const gh = await this.#gh();
			if (gh === void 0) return {
				status: "unavailable",
				cwd
			};
			const result = await run(this.#runtime, gh, [
				"pr",
				"view",
				String(number),
				"--repo",
				repository,
				"--json",
				PULL_REQUEST_FIELDS
			], cwd, GH_TIMEOUT_MS$1);
			const raw = result.exitCode === 0 ? JSON.parse(result.stdout) : void 0;
			const pullRequest = parsePullRequest(raw);
			if (pullRequest === void 0) return {
				status: "unavailable",
				cwd
			};
			const counts = record$15(raw);
			const count = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
			const patch = await run(this.#runtime, gh, [
				"pr",
				"diff",
				String(number),
				"--repo",
				repository
			], cwd, GH_TIMEOUT_MS$1, MAX_RAW_DIFF_BYTES);
			const packed = patch.exitCode === 0 && !patch.lossy ? packPatchByFile(patch.stdout) : void 0;
			return {
				status: "ready",
				cwd,
				remote: repository,
				...pullRequest.headBranch === void 0 ? {} : { branch: pullRequest.headBranch },
				detached: false,
				worktree: false,
				dirty: false,
				pullRequest,
				pullRequestOnly: true,
				diff: {
					additions: count(counts?.additions),
					deletions: count(counts?.deletions),
					files: count(counts?.changedFiles),
					...packed === void 0 ? {} : { patch: packed.patch },
					...packed === void 0 || packed.elided.length === 0 ? {} : { elided: packed.elided },
					truncated: packed === void 0
				}
			};
		})().then((next) => this.#stabilize(key, next), () => ({
			status: "unavailable",
			cwd
		}));
		this.#cache.set(key, {
			expiresAt: Date.now() + this.#cacheTtlMs * PULL_REQUEST_TTL_FACTOR,
			value
		});
		return value;
	}
	invalidate(cwd) {
		this.#cache.delete(cwd);
		this.#lastReady.delete(cwd);
		this.#settled.delete(cwd);
		for (const [key, diff] of this.#diffs) if (key === cwd || diff.root === cwd) this.#diffs.delete(key);
		this.#pullRequests.clear();
		for (const key of this.#cache.keys()) if (key.startsWith("gh:")) this.#cache.delete(key);
	}
	/** Every checkout of the repository at `root`, the one at `root` included:
	*  what `git worktree list` knows. Work a teammate agent does in a sibling
	*  worktree never appears in this session's own tool calls, so the touched
	*  paths cannot find it; git can. Kept briefly, since worktrees come and go. */
	worktreesOf(root) {
		const known = this.#worktrees.get(root);
		if (known !== void 0 && known.expiresAt > Date.now()) return known.value;
		const value = (async () => {
			const listed = await run(this.#runtime, await this.#git(), [
				"worktree",
				"list",
				"--porcelain"
			], root, GIT_TIMEOUT_MS$3);
			if (listed.exitCode !== 0) return [];
			return parseWorktreeList(listed.stdout);
		})().catch(() => []);
		this.#worktrees.set(root, {
			expiresAt: Date.now() + WORKTREE_LIST_TTL_MS,
			value
		});
		return value;
	}
	/** The repository holding `directory`, or undefined outside any. A root
	*  does not move, so a settled answer is kept for the service's lifetime;
	*  a probe that could not run is not an answer and is asked again. */
	rootOf(directory) {
		const known = this.#roots.get(directory);
		if (known !== void 0) return known;
		const value = (async () => {
			const top = await run(this.#runtime, await this.#git(), [
				"rev-parse",
				"--path-format=absolute",
				"--show-toplevel"
			], directory, GIT_TIMEOUT_MS$3);
			return top.exitCode === 0 ? resolve(top.stdout.trim()) : void 0;
		})().catch(() => {
			this.#roots.delete(directory);
		});
		this.#roots.set(directory, value);
		return value;
	}
	dispose() {
		this.#roots.clear();
		this.#cache.clear();
		this.#lastReady.clear();
		this.#settled.clear();
		this.#worktrees.clear();
		this.#pullRequests.clear();
		this.#diffs.clear();
	}
	#stabilize(cwd, next) {
		const previous = this.#lastReady.get(cwd);
		if (next.status !== "ready") return previous ?? next;
		const stable = previous?.status === "ready" && previous.root === next.root && previous.branch === next.branch ? {
			...next,
			...next.pullRequest === void 0 && previous.pullRequest !== void 0 ? { pullRequest: previous.pullRequest } : {},
			...next.pullRequest === void 0 && previous.pullRequest !== void 0 && previous.diff !== void 0 ? { diff: previous.diff } : next.diff === void 0 && previous.diff !== void 0 ? { diff: previous.diff } : {}
		} : next;
		this.#lastReady.set(cwd, stable);
		return stable;
	}
	/** Lines [from, to] of a working-tree file, used to expand unmodified context around diff hunks. */
	async fileLines(cwd, relativePath, from, to) {
		if (relativePath.length === 0 || isAbsolute(relativePath) || relativePath.includes("\0") || relativePath.split(/[\\/]/u).includes("..")) throw new RepositoryFileError("invalid-request", "The file path must be relative to the repository.");
		if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < from || to - from >= 500) throw new RepositoryFileError("invalid-request", "The requested line range is invalid.");
		const git = await this.#git();
		const top = await run(this.#runtime, git, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel"
		], cwd, GIT_TIMEOUT_MS$3);
		if (top.exitCode !== 0) throw new RepositoryFileError("not-repository", "The directory is not inside a git repository.");
		const root = resolve(top.stdout.trim());
		const target = resolve(root, relativePath);
		if (target !== root && !target.startsWith(root + sep)) throw new RepositoryFileError("invalid-request", "The file path escapes the repository.");
		const content = await readFile(target, "utf8");
		if (content.length > MAX_FILE_BYTES) throw new RepositoryFileError("too-large", "The file is too large to expand.");
		const all = content.split(/\r?\n/u);
		if (all.at(-1) === "") all.pop();
		return {
			lines: all.slice(from - 1, to),
			total: all.length
		};
	}
	async #git() {
		this.#gitExecutable ??= this.#runtime.resolveExecutable("git", toolPathEnv());
		return this.#gitExecutable;
	}
	async #gh() {
		this.#ghExecutable ??= this.#runtime.resolveExecutable("gh", toolPathEnv()).catch(() => void 0);
		return this.#ghExecutable;
	}
	async #inspect(cwd, signal) {
		const safeCwd = bounded(cwd);
		const startedAt = Date.now();
		let git;
		try {
			git = await this.#git();
		} catch {
			return {
				status: "unavailable",
				cwd: safeCwd
			};
		}
		try {
			const paths = await run(this.#runtime, git, [
				"rev-parse",
				"--path-format=absolute",
				"--show-toplevel",
				"--absolute-git-dir",
				"--git-common-dir"
			], cwd, GIT_TIMEOUT_MS$3);
			if (paths.exitCode !== 0) return {
				status: "not-repository",
				cwd: safeCwd
			};
			const [rootValue, gitDirValue, commonDirValue] = paths.stdout.split(/\r?\n/u);
			const root = bounded(rootValue ?? "");
			const gitDir = bounded(gitDirValue ?? "");
			const commonDir = bounded(commonDirValue ?? "");
			if (root.length === 0 || gitDir.length === 0 || commonDir.length === 0) return {
				status: "unavailable",
				cwd: safeCwd
			};
			const statusResult = await run(this.#runtime, git, [
				"status",
				"--porcelain=v2",
				"--branch",
				"--untracked-files=normal"
			], root, GIT_TIMEOUT_MS$3);
			if (statusResult.exitCode !== 0) return {
				status: "unavailable",
				cwd: safeCwd
			};
			const status = parseGitStatus(statusResult.stdout);
			if (status.conflicts !== void 0 && normalizedPath(cwd) !== normalizedPath(root)) {
				const fromCwd = await run(this.#runtime, git, [
					"-c",
					"status.relativePaths=true",
					"status",
					"--porcelain=v2",
					"--untracked-files=no"
				], cwd, GIT_TIMEOUT_MS$3, MAX_RAW_DIFF_BYTES);
				if (fromCwd.exitCode !== 0 || fromCwd.lossy) return {
					status: "unavailable",
					cwd: safeCwd
				};
				status.conflicts = parseGitStatus(fromCwd.stdout).conflicts ?? [];
			}
			const operation = await detectRepositoryOperation(gitDir);
			const branch = operation?.branch ?? status.branch;
			const remoteResult = await run(this.#runtime, git, [
				"remote",
				"get-url",
				"origin"
			], cwd, GIT_TIMEOUT_MS$3);
			const remote = remoteResult.exitCode === 0 ? parseGitHubRemote(remoteResult.stdout) : void 0;
			const pullRequest = branch === void 0 || remote === void 0 ? void 0 : await this.#pullRequest(cwd, remote, branch, startedAt);
			const diffBase = await this.#mergeBase(cwd, git, pullRequest?.baseBranch ?? "HEAD") ?? "HEAD";
			const diff = status.dirty || diffBase !== "HEAD" ? await this.#reusedDiff(cwd, git, root, diffBase, statusResult, signal) : {
				additions: 0,
				deletions: 0,
				files: 0,
				truncated: false
			};
			const baseBehind = pullRequest?.state === "open" && pullRequest.baseBranch !== void 0 ? await this.#baseBehind(cwd, git, pullRequest.baseBranch) : void 0;
			return {
				status: "ready",
				cwd: safeCwd,
				root,
				...status,
				...branch === void 0 ? {} : { branch },
				...operation === void 0 ? {} : { operation: operation.operation },
				worktree: normalizedPath(gitDir) !== normalizedPath(commonDir),
				...remote === void 0 ? {} : { remote },
				...pullRequest === void 0 ? {} : { pullRequest },
				...diff === void 0 ? {} : { diff },
				...baseBehind === void 0 ? {} : { baseBehind }
			};
		} catch {
			return {
				status: "unavailable",
				cwd: safeCwd
			};
		}
	}
	async #baseBehind(cwd, git, baseBranch) {
		try {
			const result = await run(this.#runtime, git, [
				"rev-list",
				"--count",
				`HEAD..refs/remotes/origin/${baseBranch}`,
				"--"
			], cwd, GIT_TIMEOUT_MS$3);
			if (result.exitCode !== 0 || result.lossy) return void 0;
			const count = Number(bounded(result.stdout));
			return Number.isSafeInteger(count) && count >= 0 ? count : void 0;
		} catch {
			return;
		}
	}
	async #mergeBase(cwd, git, baseBranch) {
		try {
			const result = await run(this.#runtime, git, [
				"merge-base",
				"HEAD",
				`refs/remotes/origin/${baseBranch}`
			], cwd, GIT_TIMEOUT_MS$3);
			if (result.exitCode !== 0 || result.lossy) return void 0;
			const oid = bounded(result.stdout);
			return /^[0-9a-f]{40}$/iu.test(oid) ? oid : void 0;
		} catch {
			return;
		}
	}
	/** The diff of the last inspection while the checkout has not changed. It
	*  is by far the most expensive read here, and most sweeps find the same. */
	async #reusedDiff(cwd, git, root, base, status, signal) {
		const key = await diffKey(root, base, status);
		const known = this.#diffs.get(cwd);
		if (key !== void 0 && known?.key === key && known.expiresAt > Date.now()) return known.value;
		const startedAt = Date.now();
		const value = await this.#diff(cwd, git, base, signal);
		const cutShort = signal?.aborted === true || Date.now() - startedAt >= GIT_TIMEOUT_MS$3;
		if (key === void 0 || value === void 0 || value.truncated && cutShort) this.#diffs.delete(cwd);
		else this.#diffs.set(cwd, {
			expiresAt: Date.now() + DIFF_REUSE_MS,
			root,
			key,
			value
		});
		return value;
	}
	async #diff(cwd, git, base, signal) {
		try {
			const numstat = await run(this.#runtime, git, [
				"diff",
				"--no-ext-diff",
				"--numstat",
				base,
				"--"
			], cwd, GIT_TIMEOUT_MS$3);
			if (numstat.exitCode !== 0 || numstat.lossy) return void 0;
			const summary = parseDiffNumstat(numstat.stdout);
			const patch = await run(this.#runtime, git, [
				...await diffFuncnameArgs(),
				"diff",
				"--no-ext-diff",
				"--no-color",
				"--unified=3",
				base,
				"--"
			], cwd, GIT_TIMEOUT_MS$3, MAX_RAW_DIFF_BYTES);
			if (patch.exitCode !== 0) return {
				...summary,
				truncated: true
			};
			const untracked = await this.#untrackedDiff(cwd, git, signal);
			const packed = packPatchByFile(`${patch.stdout}${untracked.patch}`);
			return {
				additions: summary.additions + untracked.additions,
				deletions: summary.deletions,
				files: summary.files + untracked.files,
				...patch.lossy ? {} : { patch: packed.patch },
				...packed.elided.length === 0 ? {} : { elided: packed.elided },
				truncated: patch.lossy || untracked.truncated
			};
		} catch {
			return;
		}
	}
	async #untrackedDiff(cwd, git, signal) {
		const listed = await run(this.#runtime, git, [
			"ls-files",
			"--others",
			"--exclude-standard",
			"-z"
		], cwd, GIT_TIMEOUT_MS$3);
		if (listed.exitCode !== 0 || listed.lossy) return {
			additions: 0,
			files: 0,
			patch: "",
			truncated: listed.lossy
		};
		const paths = listed.stdout.split("\0").filter((path) => path.length > 0);
		let additions = 0;
		let patch = "";
		let truncated = paths.length > MAX_UNTRACKED_DIFFS;
		for (const path of paths.slice(0, MAX_UNTRACKED_DIFFS)) {
			if (signal?.aborted === true) return {
				additions,
				files: paths.length,
				patch,
				truncated: true
			};
			const result = await run(this.#runtime, git, [
				"diff",
				"--no-ext-diff",
				"--no-color",
				"--unified=3",
				"--numstat",
				"--patch",
				"--no-index",
				"--",
				"/dev/null",
				path
			], cwd, GIT_TIMEOUT_MS$3, MAX_DIFF_BYTES);
			if (result.exitCode !== 0 && result.exitCode !== 1) {
				truncated = true;
				continue;
			}
			const start = result.stdout.indexOf("diff --git ");
			additions += parseDiffNumstat(start >= 0 ? result.stdout.slice(0, start) : result.stdout).additions;
			if (result.lossy) truncated = true;
			else if (start >= 0) patch += result.stdout.slice(start);
		}
		return {
			additions,
			files: paths.length,
			patch,
			truncated
		};
	}
	/** The pull request of one branch, for an inspection begun at `since`.
	*
	*  A sweep inspects every checkout of a repository at the same time, so
	*  their branches share a query: one that was sent after the inspection
	*  began is current for it. A branch that came too late for the running
	*  query waits for the next one, with every other branch that came late. */
	async #pullRequest(cwd, repository, branch, since) {
		const gh = await this.#gh();
		if (gh === void 0) return void 0;
		let lookup = this.#pullRequests.get(repository);
		if (lookup === void 0) this.#pullRequests.set(repository, lookup = { askedAt: /* @__PURE__ */ new Map() });
		lookup.askedAt.set(branch, Date.now());
		for (;;) {
			const round = lookup.round;
			if (round !== void 0 && round.branches.has(branch) && round.sentAt >= since) return (await round.answers).get(branch);
			if (round?.running === true) await round.answers;
			else lookup.round = this.#pullRequestRound(cwd, gh, repository, branch, lookup.askedAt);
		}
	}
	#pullRequestRound(cwd, gh, repository, branch, askedAt) {
		for (const [name, at] of askedAt) if (Date.now() - at > BRANCH_INTEREST_MS) askedAt.delete(name);
		const branches = [.../* @__PURE__ */ new Set([branch, ...askedAt.keys()])].slice(0, MAX_BRANCHES_PER_QUERY);
		for (const name of branches) {
			const at = askedAt.get(name);
			if (at !== void 0 && askedAt.delete(name)) askedAt.set(name, at);
		}
		const round = {
			sentAt: Date.now(),
			running: true,
			branches: new Set(branches),
			answers: this.#branchPullRequests(cwd, gh, repository, branches).catch(() => /* @__PURE__ */ new Map()).then((answers) => {
				round.running = false;
				return answers;
			})
		};
		return round;
	}
	async #branchPullRequests(cwd, gh, repository, branches) {
		const [owner, name] = repository.split("/");
		const result = await run(this.#runtime, gh, [
			"api",
			"graphql",
			"-f",
			`owner=${owner}`,
			"-f",
			`name=${name}`,
			...branches.flatMap((branch, index) => ["-f", `b${index}=${branch}`]),
			"-f",
			`query=${pullRequestsQuery(branches.length)}`
		], cwd, GH_TIMEOUT_MS$1, MAX_PULL_REQUESTS_BYTES);
		const found = /* @__PURE__ */ new Map();
		if (result.exitCode !== 0) return found;
		const answer = record$15(record$15(record$15(JSON.parse(result.stdout))?.data)?.repository);
		const defaultBranch = record$15(answer?.defaultBranchRef)?.name;
		for (const [index, branch] of branches.entries()) {
			const pullRequest = branchPullRequest(answer?.[`b${index}`], branch === defaultBranch);
			if (pullRequest !== void 0) found.set(branch, pullRequest);
		}
		return found;
	}
};
//#endregion
//#region src/branch-name.ts
/** Name a generated worktree branch after what the user is about to ask for.
*
*  The composer draft is the only description of the work that exists before
*  the session starts, and it is usually not English and never branch-safe, so
*  a throwaway Haiku turn compresses it into a slug. Naming is a nicety: every
*  failure here returns `undefined` and the caller keeps its timestamped name. */
/** Cheapest model that can translate and compress a sentence. */
const BRANCH_SUMMARY_MODEL = "haiku";
/** A branch name is not worth blocking worktree creation on for long. */
const BRANCH_SUMMARY_TIMEOUT_MS = 15e3;
const MAX_INTENT_CHARS = 2e3;
/** A compliant reply is one short fragment; anything longer is prose. */
const MAX_REPLY_CHARS$2 = 80;
/** More words than this is a sentence, not the fragment we asked for. */
const MAX_SLUG_WORDS = 6;
const MAX_SLUG_CHARS = 48;
function branchSummaryPrompt(intent) {
	return [
		"Summarize this software task as a Git branch name fragment.",
		"Reply with 2-5 lowercase English words joined by hyphens and nothing else:",
		"no quotes, no slashes, no prefix, no punctuation, no explanation.",
		"Translate the task to English if it is written in another language.",
		"",
		"Task:",
		`"""\n${intent.replaceAll("\"\"\"", "\" \" \"")}\n"""`
	].join("\n");
}
/** Branch-safe slug for a model reply, or `undefined` when the reply is not
*  the fragment we asked for. Mangling a refusal or a paragraph into a slug
*  would produce a worse name than the timestamped fallback. */
function branchSlug(reply) {
	const line = reply.trim();
	if (line.length === 0 || line.length > MAX_REPLY_CHARS$2 || /[\r\n]/u.test(line)) return void 0;
	const words = line.toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/gu, "-").split("-").filter((word) => word.length > 0);
	if (words.length === 0 || words.length > MAX_SLUG_WORDS) return void 0;
	const slug = words.join("-").slice(0, MAX_SLUG_CHARS).replace(/-+$/u, "");
	return slug.length === 0 ? void 0 : slug;
}
/** First free name in `<candidate>`, `<candidate>-2`, `<candidate>-3`, … */
function uniqueBranchName(candidate, taken) {
	const existing = new Set(taken);
	if (!existing.has(candidate)) return candidate;
	for (let index = 2; index < 100; index += 1) {
		const name = `${candidate}-${index}`;
		if (!existing.has(name)) return name;
	}
	return candidate;
}
/** Compress a composer draft into a branch slug with a throwaway Claude turn.
*
*  Deliberately NOT routed through the supervisor, for the same reasons as the
*  plan-usage probe: there is no session to borrow yet. Settings sources match
*  conversation turns so the CLI can resolve settings-based authentication. */
async function summarizeBranchSlug(executablePath, intent, factory = query) {
	const task = intent.trim().slice(0, MAX_INTENT_CHARS);
	if (task.length === 0) return void 0;
	const lifetime = new AbortController();
	const timer = setTimeout(() => lifetime.abort(), BRANCH_SUMMARY_TIMEOUT_MS);
	timer.unref?.();
	try {
		const query = factory({
			prompt: branchSummaryPrompt(task),
			options: {
				cwd: process.cwd(),
				abortController: lifetime,
				model: BRANCH_SUMMARY_MODEL,
				allowedTools: [],
				settingSources: [
					"user",
					"project",
					"local"
				],
				maxTurns: 1,
				...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
			}
		});
		for await (const message of query) if (message.type === "result" && message.subtype === "success" && message.is_error !== true) return branchSlug(message.result);
		return;
	} catch {
		return;
	} finally {
		clearTimeout(timer);
		lifetime.abort();
	}
}
//#endregion
//#region src/repository-setup.ts
const MAX_OUTPUT_BYTES$2 = 131072;
const GIT_TIMEOUT_MS$2 = 1e4;
const GIT_FETCH_TIMEOUT_MS = 6e4;
const MAX_PATH_CHARS$1 = 4096;
const MAX_BRANCH_CHARS = 512;
const LEASE_SCHEMA_VERSION = 1;
const CLEANUP_GRACE_MS = 12e4;
var RepositorySetupError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "RepositorySetupError";
		this.code = code;
	}
};
async function collect$2(handle) {
	const outcome = await handle.done;
	const stdout = handle.collected.stdout?.readFrom(0);
	const stderr = handle.collected.stderr?.readFrom(0);
	return {
		exitCode: outcome.exitCode,
		stdout: stdout?.text ?? "",
		stderr: stderr?.text ?? "",
		lossy: stdout?.lossy === true || stderr?.lossy === true
	};
}
function safePath(value) {
	if (value.length === 0 || value.length > MAX_PATH_CHARS$1 || !isAbsolute(value) || value.includes("\0")) throw new RepositorySetupError("invalid-path", "The workspace path is invalid.");
	return resolve(value);
}
function safeBranch(value) {
	if (value.length === 0 || value.length > MAX_BRANCH_CHARS || value.trim() !== value || /[\0\r\n]/u.test(value)) throw new RepositorySetupError("invalid-branch", "The branch name is invalid.");
	return value;
}
function parseCurrentBranch(value) {
	const branch = value.trim();
	return branch.length === 0 || branch === "HEAD" ? void 0 : branch;
}
function parseWorktreeBranches(value) {
	const occupied = /* @__PURE__ */ new Map();
	let path;
	for (const line of `${value}\n`.split(/\r?\n/u)) if (line.startsWith("worktree ")) path = line.slice(9);
	else if (line.startsWith("branch refs/heads/") && path !== void 0) occupied.set(line.slice(18), path);
	else if (line.length === 0) path = void 0;
	return occupied;
}
function slug(value, fallback) {
	return value.toLocaleLowerCase("en-US").replace(/[^a-z0-9._-]+/gu, "-").replace(/^-+|-+$/gu, "").slice(0, 48) || fallback;
}
/** A branch name as one path segment: `/` and anything else unsafe folds to
*  `-`, case is kept so a ticket key stays scannable (`PSOS-5683`, not
*  `psos-5683`). Flattened rather than nested on purpose -- see
*  {@link worktreeDirectoryName}. */
function branchSegment(branch) {
	return branch.replace(/[^A-Za-z0-9._-]+/gu, "-").replace(/^[-.]+/u, "").replace(/-+$/u, "").slice(0, 48).replace(/-+$/u, "") || "branch";
}
/** Name a worktree directory after the repository and the branch it holds, so
*  the workspace list reads without opening a session.
*
*  One flat segment, never a `feature/x` subdirectory: the orphan sweep lists
*  this root one level deep, and a prefix directory holds no lease of its own,
*  so it would be removed along with every live worktree inside it. */
function worktreeDirectoryName(root, branch) {
	return `${slug(basename(root), "repository")}-${branchSegment(branch)}`;
}
/** Where new worktrees go, relative to the repository's main checkout.
*
*  Inside the repository, not under `$DSH_HOME`: the Host only groups a
*  Session under a Workspace whose path equals its cwd, so a worktree is always
*  a Workspace of its own, and only its path decides whether the sidebar's
*  Workspace tree can nest it under the repository it came from. It is the
*  directory Claude Code's own `--worktree` uses, so one exclude line keeps
*  both out of `git status`. */
const IN_REPOSITORY_WORKTREE_DIR = join(".claude", "worktrees");
/** The line that keeps {@link IN_REPOSITORY_WORKTREE_DIR} out of the main
*  checkout's status; written to the local `info/exclude`, never to a tracked
*  `.gitignore`. */
const WORKTREE_EXCLUDE_LINE = "/.claude/worktrees/";
/** Comparable form for path identity: resolved, forward slashes, case-folded
*  so Windows drive-letter or case spelling differences cannot hide a match. */
function comparablePath(value) {
	return resolve(value).replaceAll("\\", "/").toLocaleLowerCase("en-US");
}
function pathExists(value) {
	return stat(value).then(() => true, () => false);
}
function lease(value) {
	if (value === null || typeof value !== "object" || Array.isArray(value)) return void 0;
	const input = value;
	if (typeof input.id !== "string" || typeof input.root !== "string" || typeof input.path !== "string" || typeof input.branch !== "string" || typeof input.createdAt !== "string" || input.pluginGeneratedBranch !== void 0 && typeof input.pluginGeneratedBranch !== "boolean" || input.sessionId !== void 0 && typeof input.sessionId !== "string") return void 0;
	return {
		id: input.id,
		root: input.root,
		path: input.path,
		branch: input.branch,
		createdAt: input.createdAt,
		pluginGeneratedBranch: input.pluginGeneratedBranch === true,
		...input.sessionId === void 0 ? {} : { sessionId: input.sessionId }
	};
}
var RepositorySetupService = class {
	#runtime;
	#leasePath;
	#worktreeRoot;
	#legacyWorktreeRoot;
	#branchPrefix;
	#summarizeBranch;
	#cleanupGraceMs;
	#gitPath;
	#pending = Promise.resolve();
	constructor(runtime, options = {}) {
		this.#runtime = runtime;
		this.#leasePath = options.leasePath ?? dshHomePath("plugins", "dsh-claude", "worktrees.json");
		this.#worktreeRoot = options.worktreeRoot;
		this.#legacyWorktreeRoot = options.legacyWorktreeRoot ?? options.worktreeRoot ?? dshHomePath("plugins", "dsh-claude", "worktrees");
		this.#branchPrefix = options.branchPrefix ?? (async () => "claude");
		this.#summarizeBranch = options.summarizeBranch ?? (async () => void 0);
		this.#cleanupGraceMs = options.cleanupGraceMs ?? CLEANUP_GRACE_MS;
	}
	async listBranches(cwd) {
		const git = await this.#git();
		return this.#listBranches(git, await this.#repositoryRoot(git, safePath(cwd)));
	}
	/** Refresh remote-tracking refs before listing: a branch pushed after this
	*  checkout last fetched has no local ref, so the picker cannot offer it. */
	async refreshBranches(cwd) {
		const git = await this.#git();
		const root = await this.#repositoryRoot(git, safePath(cwd));
		await this.#fetchRemotes(git, root);
		return this.#listBranches(git, root);
	}
	async #listBranches(git, root) {
		const [status, refs, remoteRefs] = await Promise.all([
			this.#run(git, [
				"status",
				"--porcelain=v2",
				"--branch",
				"--untracked-files=normal"
			], root),
			this.#run(git, [
				"for-each-ref",
				"--format=%(refname:short)",
				"refs/heads"
			], root),
			this.#run(git, [
				"for-each-ref",
				"--format=%(refname:short) %(symref)",
				"refs/remotes"
			], root)
		]);
		if (status.exitCode !== 0 || status.lossy || refs.exitCode !== 0 || refs.lossy || remoteRefs.exitCode !== 0 || remoteRefs.lossy) throw new RepositorySetupError("repository-unavailable", "The repository state is unavailable.");
		const current = status.stdout.split(/\r?\n/u).find((line) => line.startsWith("# branch.head "))?.slice(14);
		const branches = refs.stdout.split(/\r?\n/u).filter(Boolean).sort((left, right) => left.localeCompare(right));
		const remoteBranches = remoteRefs.stdout.split(/\r?\n/u).map((line) => line.trim().split(/\s+/u)).filter((parts) => parts[0] !== void 0 && parts[0].length > 0 && parts.length === 1).map((parts) => parts[0]).sort((left, right) => left.localeCompare(right));
		const currentBranch = current === void 0 ? void 0 : parseCurrentBranch(current);
		return {
			root,
			...currentBranch === void 0 ? {} : { current: currentBranch },
			dirty: status.stdout.split(/\r?\n/u).some((line) => line.length > 0 && !line.startsWith("# ")),
			branches,
			remoteBranches
		};
	}
	async setup(cwd, branchValue, useWorktree, explicitBranchName, progress = () => {}, intent) {
		progress("inspecting");
		const branch = safeBranch(branchValue);
		const info = await this.listBranches(cwd);
		const local = info.branches.includes(branch);
		const remote = info.remoteBranches.includes(branch);
		if (!local && !remote) throw new RepositorySetupError("branch-not-found", "The selected local or remote-tracking branch does not exist.");
		const requestedBranch = explicitBranchName === void 0 ? void 0 : safeBranch(explicitBranchName);
		if (useWorktree) return this.#createWorktree(info, branch, local ? `refs/heads/${branch}` : `refs/remotes/${branch}`, requestedBranch, requestedBranch !== void 0 && info.branches.includes(requestedBranch), progress, intent);
		progress("switching-branch");
		return !local && remote ? this.#checkoutRemote(info, branch) : this.#checkout(info, branch);
	}
	/** Tear down a merged branch: remove a worktree (a plugin one with its
	*  lease, or one another tool added) and its branch, or switch a plain
	*  checkout back to the base branch and delete the merged branch. Refuses
	*  dirty trees. */
	/** `branch` names the merged branch when the checkout is no longer on it:
	*  a session that opened a pull request in another clone switched that
	*  clone back to base itself, and only the local branch is left to delete.
	*  `requirePushed` is for a branch no pull request vouches for: it is only
	*  removed once every commit on it is reachable from some remote, so a
	*  worktree that never got as far as a pull request cannot take work with it. */
	async cleanupMerged(pathValue, baseBranch, branch, requirePushed = false) {
		const path = safePath(pathValue);
		const base = baseBranch === void 0 ? void 0 : safeBranch(baseBranch);
		const named = branch === void 0 ? void 0 : safeBranch(branch);
		const git = await this.#git();
		const status = await this.#run(git, [
			"status",
			"--porcelain=v1",
			"--untracked-files=normal"
		], path);
		if (status.exitCode !== 0 || status.lossy) throw new RepositorySetupError("repository-unavailable", "The repository state is unavailable.");
		if (status.stdout.trim().length > 0) throw new RepositorySetupError("dirty-workspace", "Commit or stash workspace changes before cleaning up.");
		const lease = (await this.#readLeases()).find((item) => comparablePath(item.path) === comparablePath(path));
		if (lease !== void 0) {
			if (requirePushed) await this.#requirePushed(git, lease.root, lease.branch);
			return this.#serialize(async () => {
				if ((await this.#run(git, [
					"worktree",
					"remove",
					"--",
					lease.path
				], lease.root)).exitCode !== 0) throw new RepositorySetupError("worktree-remove-failed", "Git could not remove the worktree.");
				await this.#run(git, [
					"branch",
					"-D",
					"--",
					lease.branch
				], lease.root).catch(() => void 0);
				const current = await this.#readLeases();
				await this.#writeLeases(current.filter((item) => item.id !== lease.id));
				return {
					mode: "worktree",
					root: lease.root,
					branch: lease.branch
				};
			});
		}
		const dirs = await this.#run(git, [
			"rev-parse",
			"--path-format=absolute",
			"--git-dir",
			"--git-common-dir"
		], path);
		const [gitDir = "", commonDir = ""] = dirs.exitCode === 0 ? dirs.stdout.trim().split(/\r?\n/u) : [];
		if (gitDir.length > 0 && comparablePath(gitDir) !== comparablePath(commonDir)) {
			const mainRoot = resolve(commonDir, "..");
			const head = named === void 0 ? await this.#run(git, [
				"symbolic-ref",
				"--quiet",
				"--short",
				"HEAD"
			], path) : void 0;
			const branch = named ?? (head?.exitCode === 0 ? head.stdout.trim() : "");
			if (branch.length === 0) throw new RepositorySetupError("nothing-to-clean", "The worktree is not on a branch.");
			if (requirePushed) await this.#requirePushed(git, mainRoot, branch);
			if ((await this.#run(git, [
				"worktree",
				"remove",
				"--",
				path
			], mainRoot)).exitCode !== 0) throw new RepositorySetupError("worktree-remove-failed", "Git could not remove the worktree.");
			await this.#run(git, [
				"branch",
				"-D",
				"--",
				branch
			], mainRoot).catch(() => void 0);
			return {
				mode: "worktree",
				root: mainRoot,
				branch
			};
		}
		const root = await this.#repositoryRoot(git, path);
		if (base === void 0) throw new RepositorySetupError("nothing-to-clean", "A plain checkout needs the base branch to return to.");
		const head = await this.#run(git, [
			"symbolic-ref",
			"--quiet",
			"--short",
			"HEAD"
		], root);
		const current = head.exitCode === 0 ? head.stdout.trim() : "";
		if (current.length === 0 || current === base) {
			if (named === void 0 || named === base) throw new RepositorySetupError("nothing-to-clean", "The checkout is already on the base branch.");
			if (requirePushed) await this.#requirePushed(git, root, named);
			await this.#run(git, [
				"branch",
				"-D",
				"--",
				named
			], root).catch(() => void 0);
			await this.#run(git, ["pull", "--ff-only"], root, GIT_FETCH_TIMEOUT_MS).catch(() => void 0);
			return {
				mode: "checkout",
				root,
				branch: named
			};
		}
		if (requirePushed) await this.#requirePushed(git, root, current);
		if ((await this.#run(git, [
			"switch",
			"--",
			base
		], root)).exitCode !== 0) throw new RepositorySetupError("checkout-failed", "Git could not switch to the base branch.");
		await this.#run(git, [
			"branch",
			"-D",
			"--",
			current
		], root).catch(() => void 0);
		await this.#run(git, ["pull", "--ff-only"], root, GIT_FETCH_TIMEOUT_MS).catch(() => void 0);
		return {
			mode: "checkout",
			root,
			branch: current
		};
	}
	bindLease(leaseId, sessionId) {
		if (leaseId.length === 0 || leaseId.length > 128 || sessionId.length === 0 || sessionId.length > 1024) return Promise.reject(new RepositorySetupError("invalid-lease", "The worktree lease is invalid."));
		return this.#serialize(async () => {
			const leases = await this.#readLeases();
			const index = leases.findIndex((item) => item.id === leaseId);
			if (index < 0) throw new RepositorySetupError("lease-not-found", "The worktree lease no longer exists.");
			const existing = leases[index];
			if (existing === void 0) throw new RepositorySetupError("lease-not-found", "The worktree lease no longer exists.");
			leases[index] = {
				...existing,
				sessionId
			};
			await this.#writeLeases(leases);
		});
	}
	/** Reconcile leases against the set of directories still referenced by a
	*  workspace. Deleting a workspace is the user saying they are done with it,
	*  so an unreferenced worktree goes even with uncommitted changes; its
	*  sessions are archived first, through `archiveSessions`, or the Host
	*  rebuilds the deleted workspace from their headers on the next boot.
	*  Fresh leases are retained for a grace period so a worktree created
	*  moments ago cannot be swept before its workspace registration lands.
	*
	*  Every command runs from the repository root, never from the worktree
	*  being removed: spawning in a directory that is already gone throws
	*  ENOENT, which used to strand the lease forever. */
	cleanupOrphans(activePaths, archiveSessions) {
		const active = new Set(activePaths.map(comparablePath));
		return this.#serialize(async () => {
			const leases = await this.#readLeases();
			const retained = [];
			let changed = false;
			const git = await this.#git();
			const now = Date.now();
			for (const item of leases) {
				const age = now - Date.parse(item.createdAt);
				if (active.has(comparablePath(item.path)) || !(age >= this.#cleanupGraceMs)) {
					retained.push(item);
					continue;
				}
				try {
					await archiveSessions?.(item.path).catch(() => void 0);
					if (await pathExists(item.path)) {
						if ((await this.#run(git, [
							"worktree",
							"remove",
							"--force",
							"--",
							item.path
						], item.root)).exitCode !== 0) {
							retained.push(item);
							continue;
						}
					} else await this.#run(git, ["worktree", "prune"], item.root).catch(() => void 0);
					if (item.pluginGeneratedBranch) await this.#run(git, [
						"branch",
						"-D",
						"--",
						item.branch
					], item.root).catch(() => void 0);
					changed = true;
				} catch {
					if (await pathExists(item.root)) retained.push(item);
					else changed = true;
				}
			}
			if (changed) await this.#writeLeases(retained);
			await this.#removeUnleasedDirectories(retained, active, now, archiveSessions);
		});
	}
	/** Remove leftover directories under the plugin's own worktree root that no
	*  lease and no workspace claims and that are no longer checkouts (an IDE
	*  folder outliving its worktree); otherwise nothing would ever sweep them.
	*  The grace period covers the gap between `worktree add` and the lease
	*  write, so a worktree being created right now is never taken. */
	async #removeUnleasedDirectories(retained, active, now, archiveSessions) {
		const leased = new Set(retained.map((item) => comparablePath(item.path)));
		let entries;
		try {
			entries = await readdir(this.#legacyWorktreeRoot);
		} catch {
			return;
		}
		for (const entry of entries) {
			const path = join(this.#legacyWorktreeRoot, entry);
			const key = comparablePath(path);
			if (leased.has(key) || active.has(key)) continue;
			try {
				const info = await stat(path);
				if (!info.isDirectory()) continue;
				const created = info.birthtimeMs > 0 ? info.birthtimeMs : info.mtimeMs;
				if (Math.max(0, now - created) < this.#cleanupGraceMs) continue;
				if (await pathExists(join(path, ".git"))) continue;
				await archiveSessions?.(path).catch(() => void 0);
				await rm(path, {
					recursive: true,
					force: true
				});
			} catch {}
		}
	}
	async #checkoutRemote(info, remoteBranch) {
		const separator = remoteBranch.indexOf("/");
		if (separator <= 0 || separator === remoteBranch.length - 1) throw new RepositorySetupError("invalid-branch", "The remote-tracking branch name is invalid.");
		const localBranch = safeBranch(remoteBranch.slice(separator + 1));
		if (info.branches.includes(localBranch)) {
			const git = await this.#git();
			const upstream = await this.#run(git, [
				"for-each-ref",
				"--format=%(upstream:short)",
				`refs/heads/${localBranch}`
			], info.root);
			if (upstream.exitCode !== 0 || upstream.lossy) throw new RepositorySetupError("repository-unavailable", "The local branch tracking state is unavailable.");
			if (upstream.stdout.trim() !== remoteBranch) throw new RepositorySetupError("branch-tracking-conflict", `The local branch ${localBranch} does not track ${remoteBranch}.`);
			return this.#checkout(info, localBranch);
		}
		if (info.dirty) throw new RepositorySetupError("dirty-workspace", "Commit or stash workspace changes before switching branches.");
		const git = await this.#git();
		if ((await this.#run(git, [
			"switch",
			"--track",
			"-c",
			localBranch,
			`refs/remotes/${remoteBranch}`
		], info.root)).exitCode !== 0) throw new RepositorySetupError("checkout-failed", "Git could not create the local tracking branch.");
		return {
			mode: "checkout",
			root: info.root,
			path: info.root,
			branch: localBranch
		};
	}
	async #fetchRemotes(git, root) {
		const fetched = await this.#run(git, [
			"-c",
			"credential.interactive=never",
			"fetch",
			"--all",
			"--prune"
		], root, GIT_FETCH_TIMEOUT_MS);
		const refClashOnly = !fetched.lossy && /unable to update local ref/u.test(fetched.stderr) && !/^fatal:/mu.test(fetched.stderr);
		if (fetched.exitCode !== 0 && !refClashOnly || fetched.lossy) throw new RepositorySetupError("fetch-failed", "Git could not refresh remote references.");
	}
	/** The remote-tracking ref a local base branch follows, when that ref still
	*  exists. Falls back to the local branch for a branch with no upstream. */
	async #upstreamRef(git, info, branch) {
		const upstream = await this.#run(git, [
			"for-each-ref",
			"--format=%(upstream:short)",
			`refs/heads/${branch}`
		], info.root);
		if (upstream.exitCode !== 0 || upstream.lossy) return void 0;
		const name = upstream.stdout.trim();
		return name.length > 0 && info.remoteBranches.includes(name) ? `refs/remotes/${name}` : void 0;
	}
	async #checkout(info, branch) {
		if (info.current !== branch) {
			if (info.dirty) throw new RepositorySetupError("dirty-workspace", "Commit or stash workspace changes before switching branches.");
			const git = await this.#git();
			const worktrees = await this.#run(git, [
				"worktree",
				"list",
				"--porcelain"
			], info.root);
			if (worktrees.exitCode !== 0 || worktrees.lossy) throw new RepositorySetupError("repository-unavailable", "Worktree state is unavailable.");
			const occupiedPath = parseWorktreeBranches(worktrees.stdout).get(branch);
			if (occupiedPath !== void 0 && resolve(occupiedPath) !== info.root) throw new RepositorySetupError("branch-occupied", "The selected branch is already checked out in another worktree.");
			if ((await this.#run(git, [
				"switch",
				"--",
				branch
			], info.root)).exitCode !== 0) throw new RepositorySetupError("checkout-failed", "Git could not switch to the selected branch.");
		}
		return {
			mode: "checkout",
			root: info.root,
			path: info.root,
			branch
		};
	}
	async #createWorktree(info, baseBranch, baseRef, explicitBranchName, reuseExistingBranch, progress, intent) {
		const { root } = info;
		const git = await this.#git();
		progress("fetching");
		await this.#fetchRemotes(git, root);
		const startRef = reuseExistingBranch ? baseRef : await this.#upstreamRef(git, info, baseBranch) ?? baseRef;
		const suffix = randomUUID().slice(0, 8);
		const stamp = (/* @__PURE__ */ new Date()).toISOString().replace(/[-:]/gu, "").replace(/\.\d{3}Z$/u, "Z");
		const branch = explicitBranchName ?? await this.#generatedBranch(info, baseBranch, intent, stamp, suffix, progress);
		const directory = this.#worktreeRoot ?? await this.#inRepositoryWorktreeRoot(git, root);
		const path = join(directory, await this.#freeDirectoryName(directory, root, branch));
		progress("creating-worktree");
		await mkdir(directory, { recursive: true });
		if (reuseExistingBranch) await this.#run(git, ["worktree", "prune"], root).catch(() => void 0);
		const created = await this.#run(git, reuseExistingBranch ? [
			"worktree",
			"add",
			"--",
			path,
			branch
		] : [
			"worktree",
			"add",
			"--no-track",
			"-b",
			branch,
			path,
			startRef
		], root);
		if (created.exitCode !== 0) {
			const detail = created.stderr.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line.length > 0).at(-1);
			throw new RepositorySetupError("worktree-failed", detail === void 0 ? "Git could not create the worktree." : `Git could not create the worktree: ${detail}`);
		}
		const item = {
			id: randomUUID(),
			root,
			path,
			branch,
			createdAt: (/* @__PURE__ */ new Date()).toISOString(),
			pluginGeneratedBranch: explicitBranchName === void 0
		};
		progress("saving-worktree");
		try {
			await this.#serialize(async () => {
				const leases = await this.#readLeases();
				await this.#writeLeases([...leases, item]);
			});
		} catch (error) {
			await this.#run(git, [
				"worktree",
				"remove",
				"--force",
				"--",
				path
			], root).catch(() => void 0);
			if (!reuseExistingBranch) await this.#run(git, [
				"branch",
				"-D",
				"--",
				branch
			], root).catch(() => void 0);
			throw error;
		}
		return {
			mode: "worktree",
			root,
			path,
			branch,
			leaseId: item.id
		};
	}
	/** `<prefix>/<what the draft is about>`, falling back to
	*  `<prefix>/<base branch>-<stamp>-<random>` whenever the summary is missing
	*  or unusable. The prefix and the fallback shape are unchanged. */
	/** The branch-named directory, or the first `-2`, `-3`, ... spelling free of
	*  anything already on disk. Names no longer carry a timestamp, so a stale
	*  directory a crash left behind -- or two branches that fold to the same
	*  segment -- would otherwise fail `worktree add` outright. Compared
	*  case-folded, since a case-insensitive filesystem would collide anyway. */
	/** `<main checkout>/.claude/worktrees`, excluded from that checkout's status.
	*  Anchored at the main checkout rather than `root`, so a worktree prepared
	*  from inside another worktree does not nest in it. The exclude is
	*  best-effort: failing to write it only leaves the directory visible as
	*  untracked. */
	async #inRepositoryWorktreeRoot(git, root) {
		const dirs = await this.#run(git, [
			"rev-parse",
			"--path-format=absolute",
			"--git-common-dir",
			"--git-path",
			"info/exclude"
		], root);
		const [commonDir = "", excludePath = ""] = dirs.exitCode === 0 ? dirs.stdout.trim().split(/\r?\n/u) : [];
		const mainRoot = commonDir.length > 0 && basename(commonDir) === ".git" ? resolve(commonDir, "..") : root;
		if (excludePath.length > 0) try {
			const current = await readFile(excludePath, "utf8").catch(() => "");
			if (!current.split(/\r?\n/u).some((line) => line.trim() === WORKTREE_EXCLUDE_LINE)) {
				await mkdir(resolve(excludePath, ".."), { recursive: true });
				const separator = current.length === 0 || current.endsWith("\n") ? "" : "\n";
				await writeFile(excludePath, `${current}${separator}${WORKTREE_EXCLUDE_LINE}\n`, "utf8");
			}
		} catch {}
		return join(mainRoot, IN_REPOSITORY_WORKTREE_DIR);
	}
	async #freeDirectoryName(directory, root, branch) {
		const base = worktreeDirectoryName(root, branch);
		const taken = await readdir(directory).then((entries) => new Set(entries.map((entry) => entry.toLocaleLowerCase("en-US"))), () => /* @__PURE__ */ new Set());
		if (!taken.has(base.toLocaleLowerCase("en-US"))) return base;
		for (let index = 2; index < 100; index += 1) {
			const candidate = `${base}-${index}`;
			if (!taken.has(candidate.toLocaleLowerCase("en-US"))) return candidate;
		}
		return base;
	}
	async #generatedBranch(info, baseBranch, intent, stamp, suffix, progress) {
		const prefix = safeBranch(await this.#branchPrefix());
		if (intent !== void 0 && intent.trim().length > 0) {
			progress("summarizing");
			const summary = await this.#summarizeBranch(intent).catch(() => void 0);
			if (summary !== void 0) return uniqueBranchName(`${prefix}/${summary}`, info.branches);
		}
		return `${prefix}/${slug(baseBranch, "branch")}-${stamp}-${suffix}`;
	}
	/** Refuse to delete a branch holding commits no remote has. */
	async #requirePushed(git, root, branch) {
		const count = await this.#run(git, [
			"rev-list",
			"--count",
			branch,
			"--not",
			"--remotes"
		], root);
		if (count.exitCode !== 0 || Number(count.stdout.trim()) > 0) throw new RepositorySetupError("unpushed-commits", "The branch has commits that are not on any remote; push or discard them first.");
	}
	async #repositoryRoot(git, cwd) {
		const result = await this.#run(git, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel"
		], cwd);
		const root = result.stdout.trim();
		if (result.exitCode !== 0 || result.lossy || root.length === 0 || !isAbsolute(root)) throw new RepositorySetupError("not-repository", "The workspace is not a Git repository.");
		return resolve(root);
	}
	#git() {
		this.#gitPath ??= this.#runtime.resolveExecutable("git", toolPathEnv(), AbortSignal.timeout(GIT_TIMEOUT_MS$2)).catch((error) => {
			this.#gitPath = void 0;
			throw error;
		});
		return this.#gitPath;
	}
	async #run(executable, args, cwd, timeoutMs = GIT_TIMEOUT_MS$2) {
		return collect$2(this.#runtime.spawn({
			argv: [executable, ...args],
			cwd,
			stdio: {
				stdin: "ignore",
				stdout: { maxBytes: MAX_OUTPUT_BYTES$2 },
				stderr: { maxBytes: MAX_OUTPUT_BYTES$2 }
			},
			graceMs: 1e3,
			signal: AbortSignal.timeout(timeoutMs),
			env: {}
		}));
	}
	async #readLeases() {
		try {
			const parsed = JSON.parse(await readFile(this.#leasePath, "utf8"));
			if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return [];
			const input = parsed;
			if (input.schemaVersion !== LEASE_SCHEMA_VERSION || !Array.isArray(input.leases)) return [];
			return input.leases.map(lease).filter((item) => item !== void 0);
		} catch (error) {
			if (error.code === "ENOENT") return [];
			throw error;
		}
	}
	async #writeLeases(leases) {
		await mkdir(resolve(this.#leasePath, ".."), { recursive: true });
		const temporary = `${this.#leasePath}.${process.pid}.${randomUUID()}.tmp`;
		const document = {
			schemaVersion: LEASE_SCHEMA_VERSION,
			leases
		};
		try {
			await writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, { mode: 384 });
			await rename(temporary, this.#leasePath);
		} finally {
			await rm(temporary, { force: true }).catch(() => void 0);
		}
	}
	#serialize(operation) {
		const result = this.#pending.then(operation, operation);
		this.#pending = result.then(() => void 0, () => void 0);
		return result;
	}
};
//#endregion
//#region src/repository-actions.ts
const MAX_OUTPUT_BYTES$1 = 262144;
const MAX_PATCH_CHARS = 65536;
const MAX_MESSAGE_CHARS = 2048;
const MAX_PR_TEXT_CHARS = 8192;
const MAX_UNPUSHED_COMMITS = 20;
/** What one generation shows the model: the whole patch when it fits, the
*  head of it otherwise, and the prompt says which. */
const MAX_GENERATE_PATCH_CHARS = 49152;
const MAX_SUBJECT_CHARS = 72;
/** A body is for the reader skimming `git log`, not a change list: past this
*  many bullets it stops being read, so the rest are dropped. */
const MAX_BODY_BULLETS = 4;
/** Past this the first line is not a subject at all; under it, a subject a
*  few characters over what the prompt asked for is the user's to trim. */
const MAX_SUBJECT_KEPT_CHARS = 120;
const MAX_PR_TITLE_CHARS = 100;
const MAX_RECENT_SUBJECTS = 10;
const MAX_PR_COMMITS = 50;
const GIT_TIMEOUT_MS$1 = 15e3;
const REMOTE_TIMEOUT_MS = 6e4;
const GENERATE_TIMEOUT_MS = 6e4;
/** One cold `claude -p` per generation, so everything the subject line cannot
*  use is cost: MCP servers (which `ask` already skips for the same reason,
*  and which stall for as long as an unreachable one takes to give up) and the
*  user's own hooks and settings. Project settings stay: a repository's commit
*  conventions belong in the message. The prompt itself goes in on stdin:
*  a 48 KB diff on argv is past what Windows lets a process be started with
*  (ENAMETOOLONG, and the fallback subject where a message should be).
*
*  Sonnet rather than the session's default: describing a diff needs no
*  frontier model, but telling three unrelated changes apart in one diff is
*  where haiku starts to blur them, and sonnet costs only a second or two
*  more. Extended thinking is off (see {@link GENERATE_ENV}): the naming call
*  in prompts.ts measured it as most of a ten-second run. */
const GENERATE_ARGUMENTS = [
	"-p",
	"--model",
	"sonnet",
	"--strict-mcp-config",
	"--mcp-config",
	"{\"mcpServers\":{}}",
	"--setting-sources",
	"project,local",
	"--tools",
	"",
	"--output-format",
	"text"
];
/** A CLI that stops honouring the variable is slow again, never wrong. */
const GENERATE_ENV = { MAX_THINKING_TOKENS: "0" };
var RepositoryActionError = class extends Error {
	code;
	commit;
	constructor(code, message, commit) {
		super(message);
		this.name = "RepositoryActionError";
		this.code = code;
		if (commit !== void 0) this.commit = commit;
	}
};
async function collect$1(handle) {
	const outcome = await handle.done;
	const stdout = handle.collected.stdout?.readFrom(0);
	const stderr = handle.collected.stderr?.readFrom(0);
	return {
		exitCode: outcome.exitCode,
		stdout: stdout?.text ?? "",
		stderr: stderr?.text ?? "",
		lossy: stdout?.lossy === true || stderr?.lossy === true
	};
}
function safeText(value, maximum, label) {
	const text = value.trim();
	if (text.length === 0 || text.length > maximum || /[\0\r]/u.test(text)) throw new RepositoryActionError("invalid-request", `${label} is invalid.`);
	return text;
}
function isProtectedWarpPath(path) {
	return basename(path.replaceAll("\\", "/")).toLocaleLowerCase("en-US") === "warp.md";
}
function parseRepositoryActionStatus(output) {
	const files = /* @__PURE__ */ new Map();
	const records = output.includes("\0") ? output.split("\0") : output.split(/\r?\n/u);
	for (let position = 0; position < records.length; position += 1) {
		const line = records[position] ?? "";
		if (line.length < 4) continue;
		const index = line[0] ?? " ";
		const worktree = line[1] ?? " ";
		let path = line.slice(3);
		let origPath;
		const rename = path.lastIndexOf(" -> ");
		if (rename >= 0) {
			origPath = path.slice(0, rename);
			path = path.slice(rename + 4);
		}
		if (output.includes("\0") && (index === "R" || index === "C" || worktree === "R" || worktree === "C")) {
			position += 1;
			origPath = records[position];
		}
		if (path.length === 0 || path.includes("\0") || isProtectedWarpPath(path)) continue;
		files.set(path, {
			path,
			...origPath === void 0 || origPath.length === 0 || index === "C" ? {} : { origPath },
			staged: index !== " " && index !== "?",
			unstaged: worktree !== " " && worktree !== "?",
			untracked: index === "?" && worktree === "?"
		});
	}
	return [...files.values()].sort((left, right) => left.path.localeCompare(right.path));
}
/** Lists the unmerged files, each name as it is and from the root. */
const UNMERGED = [
	"diff",
	"--name-only",
	"-z",
	"--diff-filter=U",
	"--"
];
function conflictPaths(result) {
	if (result.exitCode !== 0 || result.lossy) return [];
	return result.stdout.split("\0").filter((path) => path.length > 0).slice(0, 100);
}
/** The same files named from the folder of the session: Claude is asked there to resolve them. */
async function namedFrom(cwd, root, paths) {
	const from = await realpath(cwd).catch(() => cwd);
	return paths.map((path) => relative(from, join(root, path)).split(sep).join("/"));
}
function fallbackCommitMessage(files) {
	if (files.length === 1) return `Update ${files[0]?.path ?? "repository files"}`;
	return `Update ${files.length} repository files`;
}
/** The model's answer as lines: fences and a trailing prose apology dropped,
*  carriage returns and NULs (which git and the request validator refuse)
*  gone, leading blank lines gone. */
function answerLines(value) {
	const kept = value.replace(/\0/gu, "").split(/\r?\n/u).map((line) => line.trimEnd()).filter((line) => !line.trim().startsWith("```"));
	while (kept.length > 0 && kept[0]?.trim() === "") kept.shift();
	while (kept.length > 0 && kept.at(-1)?.trim() === "") kept.pop();
	return kept;
}
function unquoted(line) {
	return line.trim().replace(/^['"`]+|['"`]+$/gu, "").trim();
}
/** Subject line, then a body when the model wrote one: the subject must at
*  least look like one, the body is kept as the bullets the model listed, and the
*  whole thing is cut at a line boundary under the commit-message cap. */
function normalizeCommitMessage(value, fallback) {
	const lines = answerLines(value);
	const subject = unquoted(lines[0] ?? "");
	if (subject.length === 0 || subject.length > MAX_SUBJECT_KEPT_CHARS) return fallback;
	const body = lines.slice(1);
	while (body.length > 0 && body[0]?.trim() === "") body.shift();
	const kept = [subject];
	if (body.length > 0) kept.push("");
	let previousBlank = false;
	let bullets = 0;
	for (const line of body) {
		const blank = line.trim() === "";
		if (blank && previousBlank) continue;
		previousBlank = blank;
		if (/^\s*[-*]\s/u.test(line) && ++bullets > MAX_BODY_BULLETS) continue;
		if ([...kept, line].join("\n").length > MAX_MESSAGE_CHARS) break;
		kept.push(line);
	}
	while (kept.length > 1 && kept.at(-1)?.trim() === "") kept.pop();
	return kept.join("\n");
}
/** `Title:` on its own line, then the `Summary:` / `Changes:` body the
*  create-pr arm insists on. Anything else is the caller's fallback. */
function parsePullRequestText(value) {
	const lines = answerLines(value);
	const titleAt = lines.findIndex((line) => /^title:/iu.test(line.trim()));
	if (titleAt < 0) return void 0;
	const title = unquoted(lines[titleAt].trim().replace(/^title:/iu, ""));
	if (title.length === 0 || title.length > MAX_PR_TITLE_CHARS) return void 0;
	const summaryAt = lines.findIndex((line, index) => index > titleAt && /^summary:/iu.test(line.trim()));
	if (summaryAt < 0) return void 0;
	const body = lines.slice(summaryAt).map((line) => line.trim() === "" ? "" : line).join("\n").trim();
	return validPullRequestBody(body) && body.length <= MAX_PR_TEXT_CHARS ? {
		title,
		body
	} : void 0;
}
function fallbackPullRequestText(commits, files) {
	const title = commits[0]?.subject ?? fallbackCommitMessage(files);
	const changes = commits.length > 0 ? commits.map((commit) => commit.subject) : files.map((file) => `Update ${file.path}`);
	return {
		title,
		body: `Summary: ${title}\n\nChanges:\n${(changes.length > 0 ? changes : [title]).map((item) => `- ${item}`).join("\n")}`
	};
}
function parseBranchCommits(output) {
	return output.split("\0").flatMap((record) => {
		const [subject = "", ...rest] = record.replace(/^\r?\n/u, "").split(/\r?\n/u);
		if (subject.trim().length === 0) return [];
		return [{
			subject: subject.trim().slice(0, 140),
			body: rest.join("\n").trim()
		}];
	}).slice(0, MAX_PR_COMMITS);
}
function boundedPatch(patch) {
	return patch.length > MAX_GENERATE_PATCH_CHARS ? {
		text: patch.slice(0, MAX_GENERATE_PATCH_CHARS),
		truncated: true
	} : {
		text: patch,
		truncated: false
	};
}
function validPrUrl(value) {
	try {
		const url = new URL(value.trim());
		return url.protocol === "https:" && url.hostname === "github.com" ? url.href : void 0;
	} catch {
		return;
	}
}
function validPullRequestBody(value) {
	const body = value.trim();
	const match = /^Summary:\s+([^\r\n]+)\r?\n\r?\nChanges:\s*\r?\n([\s\S]+)$/u.exec(body);
	const summary = match?.[1]?.trim();
	const changes = match?.[2]?.trim();
	if (summary === void 0 || summary.length === 0 || changes === void 0 || changes.length === 0) return false;
	return !/^#{1,6}\s|^[A-Za-z][A-Za-z ]+:\s*$/mu.test(changes);
}
var RepositoryActionService = class {
	#runtime;
	#claudeExecutable;
	#invalidate;
	#gitExecutable;
	#ghExecutable;
	#pending = Promise.resolve();
	constructor(runtime, claudeExecutable, invalidate = () => {}) {
		this.#runtime = runtime;
		this.#claudeExecutable = claudeExecutable;
		this.#invalidate = invalidate;
	}
	preview(cwd) {
		return this.#preview(cwd);
	}
	async generateMessage(cwd, fingerprint) {
		const preview = await this.#preview(cwd);
		if (preview.fingerprint !== fingerprint) throw new RepositoryActionError("repository-changed", "Repository changes have changed. Refresh the commit panel.");
		const fallback = fallbackCommitMessage(preview.files);
		const git = await this.#git();
		const recent = await this.#run(git, [
			"log",
			"--no-merges",
			"--format=%s",
			"-n",
			String(MAX_RECENT_SUBJECTS),
			"HEAD",
			"--"
		], preview.root, GIT_TIMEOUT_MS$1);
		const subjects = recent.exitCode === 0 && !recent.lossy ? recent.stdout.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line.length > 0) : [];
		const patch = boundedPatch(preview.patch);
		const prompt = [
			"Write a git commit message for the changes below, in English, for someone skimming git log.",
			`Line 1 is the subject: imperative mood, at most ${MAX_SUBJECT_CHARS} characters, saying what the change does for the user or the code's behaviour, not which files it touches.`,
			"Most changes get the subject line only. Add a body only when the diff carries more than one change a reader would want to know about separately: leave line 2 blank, then one line per such change starting with \"- \", a short sentence about what now behaves differently.",
			`Never more than ${MAX_BODY_BULLETS} bullets. Do not list tests, documentation, README, translations, type or wiring plumbing, or the propagation of one change through several layers: those are part of the change they serve, not changes of their own. Do not name files or identifiers unless nothing else identifies the change.`,
			"Describe only what the diff shows. Do not invent motivation, do not summarise the file list, and do not mention that the diff is truncated.",
			"Return only the message: no quotes, no markdown fences, no explanation before or after it.",
			...subjects.length > 0 ? [`Recent commit subjects of this repository, as a style reference only:\n${subjects.map((subject) => `- ${subject}`).join("\n")}`] : [],
			`Files: ${preview.files.map((file) => file.path).join(", ")}`,
			...patch.truncated || preview.truncated ? ["The diff below is cut short; the file list above is complete."] : [],
			`Diff:\n${patch.text}`
		].join("\n");
		try {
			const result = await this.#run(this.#claudeExecutable, GENERATE_ARGUMENTS, preview.root, GENERATE_TIMEOUT_MS, MAX_OUTPUT_BYTES$1, GENERATE_ENV, prompt);
			return result.exitCode === 0 && !result.lossy ? normalizeCommitMessage(result.stdout, fallback) : fallback;
		} catch {
			return fallback;
		}
	}
	/** Title and description for the pull request the branch would open: the
	*  commits and diff since the base, plus whatever is still uncommitted,
	*  since create-pr commits that first. Base is the named branch on origin,
	*  else origin's default; with neither, the tree alone. */
	async generatePullRequest(cwd, fingerprint, baseBranch) {
		const preview = await this.#preview(cwd);
		if (preview.fingerprint !== fingerprint) throw new RepositoryActionError("repository-changed", "Repository changes have changed. Refresh the commit panel.");
		const git = await this.#git();
		const base = await this.#baseRef(git, preview.root, baseBranch);
		let commits = [];
		let branchPatch = "";
		let branchTruncated = false;
		if (base !== void 0) {
			const log = await this.#run(git, [
				"log",
				"--no-merges",
				"--format=%s%n%b%x00",
				"-n",
				String(51),
				`${base}..HEAD`,
				"--"
			], preview.root, GIT_TIMEOUT_MS$1);
			if (log.exitCode === 0 && !log.lossy) commits = parseBranchCommits(log.stdout);
			const funcname = await diffFuncnameArgs();
			const diff = await this.#run(git, [
				...funcname,
				"diff",
				"--no-ext-diff",
				"--no-color",
				"--unified=3",
				`${base}...HEAD`,
				"--",
				":(exclude)WARP.md",
				":(exclude)**/WARP.md"
			], preview.root, GIT_TIMEOUT_MS$1, MAX_OUTPUT_BYTES$1);
			if (diff.exitCode === 0) {
				branchPatch = diff.stdout;
				branchTruncated = diff.lossy;
			}
		}
		const fallback = fallbackPullRequestText(commits, preview.files);
		const patch = boundedPatch([branchPatch, preview.patch].filter((part) => part.length > 0).join("\n"));
		const prompt = [
			"Write the title and description of a GitHub pull request for the changes below, in English.",
			"Answer in exactly this shape and nothing else:",
			`Title: <imperative title, at most ${MAX_SUBJECT_CHARS} characters, saying what the pull request does>`,
			"Summary: <one sentence saying what the pull request achieves as a whole>",
			"",
			"Changes:",
			"- <one line per independent change, describing what changed in the code>",
			"",
			`One bullet per change a reviewer would want to know about separately, at most 6; a change with a single purpose gets one bullet. Tests, documentation, translations, and the plumbing that carries a change through several layers belong to the change they serve, not to bullets of their own. Do not describe anything the diff does not show.`,
			"No markdown headings, no quotes, no fences, no text before \"Title:\" or after the last bullet.",
			...commits.length > 0 ? [`Commits on this branch, newest first:\n${commits.map((commit) => commit.body.length > 0 ? `- ${commit.subject}\n${commit.body}` : `- ${commit.subject}`).join("\n")}`] : [],
			...preview.files.length > 0 ? [`Uncommitted files that will go into the same pull request: ${preview.files.map((file) => file.path).join(", ")}`] : [],
			...patch.truncated || branchTruncated || preview.truncated ? ["The diff below is cut short; the commit list is complete."] : [],
			`Diff:\n${patch.text}`
		].join("\n");
		try {
			const result = await this.#run(this.#claudeExecutable, GENERATE_ARGUMENTS, preview.root, GENERATE_TIMEOUT_MS, MAX_OUTPUT_BYTES$1, GENERATE_ENV, prompt);
			return (result.exitCode === 0 && !result.lossy ? parsePullRequestText(result.stdout) : void 0) ?? fallback;
		} catch {
			return fallback;
		}
	}
	/** `origin/<branch>` when the named branch exists on origin, else the branch
	*  origin's HEAD points at. Neither on a checkout that never fetched. */
	async #baseRef(git, root, baseBranch) {
		const named = baseBranch?.trim() ?? "";
		if (named.length > 0) {
			if (/[\0\r\n\s]|\.\.|^-/u.test(named)) return void 0;
			const verified = await this.#run(git, [
				"rev-parse",
				"--verify",
				"--quiet",
				"--symbolic-full-name",
				`refs/remotes/origin/${named}`
			], root, GIT_TIMEOUT_MS$1);
			return verified.exitCode === 0 && !verified.lossy && verified.stdout.trim() === `refs/remotes/origin/${named}` ? `origin/${named}` : void 0;
		}
		const head = await this.#run(git, [
			"symbolic-ref",
			"--quiet",
			"--short",
			"refs/remotes/origin/HEAD"
		], root, GIT_TIMEOUT_MS$1);
		const ref = head.stdout.trim();
		return head.exitCode === 0 && !head.lossy && /^origin\/[^\s]+$/u.test(ref) ? ref : void 0;
	}
	execute(cwd, request) {
		const operation = this.#pending.then(() => this.#execute(cwd, request));
		this.#pending = operation.then(() => void 0, () => void 0);
		return operation;
	}
	async #execute(cwd, request) {
		if (request.action === "resolve-continue" || request.action === "resolve-abort") return this.#resolve(cwd, request.action, request.push === true);
		const before = await this.#preview(cwd);
		if (before.fingerprint !== request.fingerprint) throw new RepositoryActionError("repository-changed", "Repository changes have changed. Refresh the commit panel.");
		if (request.action === "revert") return this.#revert(before, request.paths);
		if (request.action === "push") {
			const git = await this.#git();
			try {
				await this.#push(git, before.root, before.branch);
			} catch (error) {
				throw new RepositoryActionError("push-failed", error instanceof Error ? error.message : "Git push failed.");
			}
			this.#invalidate(before.root);
			return {
				commit: before.head,
				pushed: true
			};
		}
		if (request.action === "merge-pr") {
			const method = request.mergeMethod;
			if (method !== "merge" && method !== "squash" && method !== "rebase") throw new RepositoryActionError("invalid-request", "The merge method is invalid.");
			let gh;
			try {
				gh = await this.#gh();
			} catch (error) {
				throw new RepositoryActionError("gh-unavailable", error instanceof Error ? error.message : "GitHub CLI is unavailable.");
			}
			const merged = await this.#run(gh, [
				"pr",
				"merge",
				...request.pullNumber === void 0 ? [] : [String(request.pullNumber)],
				`--${method}`,
				...request.admin === true ? ["--admin"] : []
			], before.root, REMOTE_TIMEOUT_MS);
			if (merged.exitCode !== 0 || merged.lossy) {
				const reason = merged.stderr.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line.length > 0).at(-1);
				throw new RepositoryActionError("merge-failed", reason === void 0 || reason.length === 0 ? "The pull request could not be merged." : reason);
			}
			this.#invalidate(before.root);
			return {
				commit: before.head,
				pushed: true
			};
		}
		if (request.action === "update-branch") {
			const base = safeText(request.baseBranch ?? "", 512, "Base branch");
			if (before.files.length > 0) throw new RepositoryActionError("dirty-workspace", "Commit or stash workspace changes before updating the branch.");
			const method = request.mergeMethod ?? "rebase";
			if (method !== "merge" && method !== "rebase") throw new RepositoryActionError("invalid-request", "Update branch supports merge or rebase.");
			const git = await this.#git();
			await this.#mustRun(git, [
				"fetch",
				"origin",
				"--",
				base
			], before.root, REMOTE_TIMEOUT_MS, "fetch-failed", "Git could not fetch the base branch.");
			const merged = await this.#run(git, method === "rebase" ? [
				"rebase",
				"--",
				`origin/${base}`
			] : [
				"merge",
				"--no-edit",
				"--",
				`origin/${base}`
			], before.root, REMOTE_TIMEOUT_MS);
			if (merged.exitCode !== 0 || merged.lossy) {
				const conflicts = conflictPaths(await this.#run(git, UNMERGED, before.root, GIT_TIMEOUT_MS$1));
				if (conflicts.length === 0) {
					await this.#run(git, [method, "--abort"], before.root, GIT_TIMEOUT_MS$1).catch(() => void 0);
					throw new RepositoryActionError("merge-failed", `Git could not ${method} the base branch.`);
				}
				this.#invalidate(before.root);
				return {
					commit: before.head,
					pushed: false,
					conflicts: await namedFrom(cwd, before.root, conflicts)
				};
			}
			const mergedHead = (await this.#mustRun(git, ["rev-parse", "HEAD"], before.root, GIT_TIMEOUT_MS$1, "merge-failed", "The updated commit could not be verified.")).stdout.trim();
			try {
				await this.#push(git, before.root, before.branch, method === "rebase");
			} catch (error) {
				throw new RepositoryActionError("push-failed", error instanceof Error ? error.message : "Git push failed.", mergedHead);
			}
			this.#invalidate(before.root);
			return {
				commit: mergedHead,
				pushed: true
			};
		}
		const message = safeText(request.message, MAX_MESSAGE_CHARS, "Commit message");
		if (before.files.length === 0 && request.action !== "create-pr") throw new RepositoryActionError("nothing-to-commit", "There are no changes to commit.");
		const git = await this.#git();
		let oid = before.head;
		if (before.files.length > 0) {
			await this.#rejectStagedWarp(git, before.root);
			if (request.includeUnstaged) {
				const paths = before.files.filter((file) => file.unstaged || file.untracked).map((file) => file.path);
				if (paths.length > 0) await this.#mustRun(git, [
					"add",
					"--",
					...paths
				], before.root, GIT_TIMEOUT_MS$1, "stage-failed", "Changes could not be staged.");
			}
			await this.#rejectStagedWarp(git, before.root);
			const staged = await this.#run(git, [
				"diff",
				"--cached",
				"--quiet",
				"--exit-code",
				"--"
			], before.root, GIT_TIMEOUT_MS$1);
			if (staged.exitCode === 0) throw new RepositoryActionError("nothing-to-commit", "There are no staged changes to commit.");
			if (staged.exitCode !== 1) throw new RepositoryActionError("repository-unavailable", "The staged changes could not be verified.");
			await this.#mustRun(git, [
				"commit",
				"-m",
				message,
				"--"
			], before.root, GIT_TIMEOUT_MS$1, "commit-failed", "Git commit failed.");
			oid = (await this.#mustRun(git, ["rev-parse", "HEAD"], before.root, GIT_TIMEOUT_MS$1, "commit-failed", "The new commit could not be verified.")).stdout.trim();
			this.#invalidate(before.root);
			if (request.action === "commit") return {
				commit: oid,
				pushed: false
			};
		}
		try {
			await this.#push(git, before.root, before.branch);
		} catch (error) {
			throw new RepositoryActionError("push-failed", error instanceof Error ? error.message : "Git push failed.", oid);
		}
		this.#invalidate(before.root);
		if (request.action === "commit-push") return {
			commit: oid,
			pushed: true
		};
		const title = safeText(request.prTitle ?? message, 256, "Pull request title");
		const body = safeText(request.prBody ?? "", MAX_PR_TEXT_CHARS, "Pull request description");
		if (!validPullRequestBody(body)) throw new RepositoryActionError("invalid-pr-description", "Pull request description must contain only Summary and Changes sections.", oid);
		let gh;
		try {
			gh = await this.#gh();
		} catch (error) {
			throw new RepositoryActionError("gh-unavailable", error instanceof Error ? error.message : "GitHub CLI is unavailable.", oid);
		}
		const args = [
			"pr",
			"create",
			"--title",
			title,
			"--body",
			body
		];
		if (request.draft !== false) args.push("--draft");
		if (request.baseBranch !== void 0) args.push("--base", safeText(request.baseBranch, 512, "Base branch"));
		const created = await this.#run(gh, args, before.root, REMOTE_TIMEOUT_MS);
		const url = created.exitCode === 0 && !created.lossy ? validPrUrl(created.stdout) : void 0;
		if (url === void 0) throw new RepositoryActionError("pr-failed", "The pull request could not be created.", oid);
		return {
			commit: oid,
			pushed: true,
			pullRequestUrl: url
		};
	}
	/** Finishes or discards the merge, rebase, cherry-pick or revert git is
	*  waiting on. The operation is read from the git dir rather than taken from
	*  the caller: `--continue` and `--abort` are only safe against the one that
	*  is actually in progress. */
	async #resolve(cwd, action, push) {
		const git = await this.#git();
		const [rootValue, gitDirValue] = (await this.#mustRun(git, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel",
			"--absolute-git-dir"
		], cwd, GIT_TIMEOUT_MS$1, "not-repository", "The session directory is not a Git repository.")).stdout.split(/\r?\n/u);
		const root = (rootValue ?? "").trim();
		const gitDir = (gitDirValue ?? "").trim();
		if (root.length === 0 || gitDir.length === 0) throw new RepositoryActionError("repository-unavailable", "Repository state is unavailable.");
		const state = await detectRepositoryOperation(gitDir);
		if (state === void 0) throw new RepositoryActionError("no-operation", "No merge, rebase, cherry-pick or revert is in progress.");
		const operation = state.operation;
		if (action === "resolve-abort") {
			await this.#mustRun(git, [operation, "--abort"], root, GIT_TIMEOUT_MS$1, "abort-failed", `Git could not abort the ${operation}.`);
			this.#invalidate(root);
			return {
				commit: await this.#head(git, root),
				pushed: false
			};
		}
		if (conflictPaths(await this.#run(git, UNMERGED, root, GIT_TIMEOUT_MS$1)).length > 0) throw new RepositoryActionError("unresolved-conflicts", "Resolve and stage every conflicted file before continuing.");
		const continued = await this.#run(git, [
			"-c",
			"core.editor=true",
			operation,
			"--continue"
		], root, REMOTE_TIMEOUT_MS);
		this.#invalidate(root);
		if (continued.exitCode !== 0 || continued.lossy) {
			const next = conflictPaths(await this.#run(git, UNMERGED, root, GIT_TIMEOUT_MS$1));
			if (next.length > 0) return {
				commit: await this.#head(git, root),
				pushed: false,
				conflicts: await namedFrom(cwd, root, next)
			};
			const reason = continued.stderr.split(/\r?\n/u).map((line) => line.trim()).filter((line) => line.length > 0).at(-1);
			throw new RepositoryActionError("continue-failed", reason === void 0 || reason.length === 0 ? `Git could not continue the ${operation}.` : reason);
		}
		const head = await this.#head(git, root);
		if (!push) return {
			commit: head,
			pushed: false
		};
		const branch = await this.#run(git, [
			"symbolic-ref",
			"--quiet",
			"--short",
			"HEAD"
		], root, GIT_TIMEOUT_MS$1);
		if (branch.exitCode !== 0 || branch.lossy) throw new RepositoryActionError("detached-head", "The finished operation left a detached HEAD, so nothing was pushed.", head);
		try {
			await this.#push(git, root, branch.stdout.trim(), operation === "rebase");
		} catch (error) {
			throw new RepositoryActionError("push-failed", error instanceof Error ? error.message : "Git push failed.", head);
		}
		this.#invalidate(root);
		return {
			commit: head,
			pushed: true
		};
	}
	/** Put uncommitted changes back to HEAD: tracked files (staged and working
	*  tree, a rename's source included) through `git restore`, untracked ones
	*  deleted. Only paths the preview lists are touched, and pathspecs are
	*  literal, so a name with glob characters reverts that one file. */
	async #revert(before, paths) {
		const wanted = paths === void 0 ? before.files : before.files.filter((file) => paths.includes(file.path));
		if (wanted.length === 0) throw new RepositoryActionError("nothing-to-revert", "Only uncommitted changes can be reverted; these are already committed.");
		const git = await this.#git();
		const tracked = wanted.filter((file) => !file.untracked).flatMap((file) => [file.path, ...file.origPath === void 0 ? [] : [file.origPath]]);
		const untracked = wanted.filter((file) => file.untracked).map((file) => file.path);
		if (tracked.length > 0) await this.#mustRun(git, [
			"--literal-pathspecs",
			"restore",
			"--source=HEAD",
			"--staged",
			"--worktree",
			"--",
			...tracked
		], before.root, GIT_TIMEOUT_MS$1, "revert-failed", "Git could not restore the files.");
		if (untracked.length > 0) await this.#mustRun(git, [
			"--literal-pathspecs",
			"clean",
			"-f",
			"--",
			...untracked
		], before.root, GIT_TIMEOUT_MS$1, "revert-failed", "Git could not remove the untracked files.");
		this.#invalidate(before.root);
		return {
			commit: before.head,
			pushed: false,
			reverted: wanted.length
		};
	}
	async #head(git, root) {
		const head = await this.#run(git, ["rev-parse", "HEAD"], root, GIT_TIMEOUT_MS$1);
		return head.exitCode === 0 && !head.lossy ? head.stdout.trim() : "";
	}
	async #preview(cwd) {
		const git = await this.#git();
		const root = (await this.#mustRun(git, [
			"rev-parse",
			"--path-format=absolute",
			"--show-toplevel"
		], cwd, GIT_TIMEOUT_MS$1, "not-repository", "The session directory is not a Git repository.")).stdout.trim();
		const funcname = await diffFuncnameArgs();
		const [branchResult, headResult, statusResult, stagedPatch, unstagedPatch] = await Promise.all([
			this.#run(git, [
				"symbolic-ref",
				"--quiet",
				"--short",
				"HEAD"
			], root, GIT_TIMEOUT_MS$1),
			this.#run(git, ["rev-parse", "HEAD"], root, GIT_TIMEOUT_MS$1),
			this.#run(git, [
				"status",
				"--porcelain=v1",
				"-z",
				"--untracked-files=all"
			], root, GIT_TIMEOUT_MS$1),
			this.#run(git, [
				...funcname,
				"diff",
				"--cached",
				"--no-ext-diff",
				"--no-color",
				"--unified=3",
				"--",
				":(exclude)WARP.md",
				":(exclude)**/WARP.md"
			], root, GIT_TIMEOUT_MS$1, MAX_OUTPUT_BYTES$1),
			this.#run(git, [
				...funcname,
				"diff",
				"--no-ext-diff",
				"--no-color",
				"--unified=3",
				"--",
				":(exclude)WARP.md",
				":(exclude)**/WARP.md"
			], root, GIT_TIMEOUT_MS$1, MAX_OUTPUT_BYTES$1)
		]);
		if (branchResult.exitCode !== 0) throw new RepositoryActionError("detached-head", "A detached HEAD cannot be committed from this panel.");
		if (headResult.exitCode !== 0 || statusResult.exitCode !== 0 || statusResult.lossy) throw new RepositoryActionError("repository-unavailable", "Repository state is unavailable.");
		const files = parseRepositoryActionStatus(statusResult.stdout);
		const patch = `${stagedPatch.stdout}${stagedPatch.stdout.length > 0 && unstagedPatch.stdout.length > 0 ? "\n" : ""}${unstagedPatch.stdout}`.slice(0, MAX_PATCH_CHARS);
		const branch = branchResult.stdout.trim();
		const head = headResult.stdout.trim();
		const fingerprint = createHash("sha256").update([
			head,
			branch,
			statusResult.stdout,
			stagedPatch.stdout,
			unstagedPatch.stdout
		].join("\0")).digest("hex");
		const upstreamResult = await this.#run(git, [
			"rev-parse",
			"--abbrev-ref",
			"--symbolic-full-name",
			"@{upstream}"
		], root, GIT_TIMEOUT_MS$1);
		const upstream = upstreamResult.exitCode === 0 && !upstreamResult.lossy ? upstreamResult.stdout.trim() : void 0;
		const logResult = await this.#run(git, [
			"log",
			"--format=%H%x09%s",
			`-n`,
			String(21),
			upstream === void 0 ? "HEAD" : "@{upstream}..HEAD",
			"--"
		], root, GIT_TIMEOUT_MS$1);
		const commitLines = logResult.exitCode === 0 && !logResult.lossy ? logResult.stdout.split(/\r?\n/u).filter((line) => line.includes("	")) : [];
		const unpushedCommits = commitLines.slice(0, MAX_UNPUSHED_COMMITS).flatMap((line) => {
			const tab = line.indexOf("	");
			const hash = line.slice(0, tab);
			return /^[0-9a-f]{40}$/iu.test(hash) ? [{
				hash,
				subject: line.slice(tab + 1).slice(0, 140)
			}] : [];
		});
		return {
			root,
			branch,
			head,
			fingerprint,
			files,
			patch,
			truncated: stagedPatch.lossy || unstagedPatch.lossy || stagedPatch.stdout.length + unstagedPatch.stdout.length > MAX_PATCH_CHARS,
			hasStaged: files.some((file) => file.staged),
			hasUnstaged: files.some((file) => file.unstaged),
			hasUntracked: files.some((file) => file.untracked),
			...upstream === void 0 ? {} : { upstream },
			unpushedCommits,
			unpushedTruncated: commitLines.length > MAX_UNPUSHED_COMMITS
		};
	}
	async #rejectStagedWarp(git, cwd) {
		const staged = await this.#run(git, [
			"diff",
			"--cached",
			"--name-only",
			"--"
		], cwd, GIT_TIMEOUT_MS$1);
		if (staged.exitCode !== 0 || staged.lossy) throw new RepositoryActionError("repository-unavailable", "Staged files could not be verified.");
		if (staged.stdout.split(/\r?\n/u).some((path) => path.length > 0 && isProtectedWarpPath(path))) throw new RepositoryActionError("protected-warp-file", "WARP.md files cannot be committed. Unstage them before continuing.");
	}
	async #push(git, cwd, branch, forceWithLease = false) {
		const args = (await this.#run(git, [
			"rev-parse",
			"--abbrev-ref",
			"--symbolic-full-name",
			"@{upstream}"
		], cwd, GIT_TIMEOUT_MS$1)).exitCode === 0 ? ["push", ...forceWithLease ? ["--force-with-lease"] : []] : [
			"push",
			"--set-upstream",
			"origin",
			branch
		];
		await this.#mustRun(git, args, cwd, REMOTE_TIMEOUT_MS, "push-failed", "Git push failed.");
	}
	#git() {
		this.#gitExecutable ??= this.#runtime.resolveExecutable("git", toolPathEnv());
		return this.#gitExecutable;
	}
	#gh() {
		this.#ghExecutable ??= this.#runtime.resolveExecutable("gh", toolPathEnv()).catch(() => {
			throw new RepositoryActionError("gh-unavailable", "GitHub CLI is unavailable.");
		});
		return this.#ghExecutable;
	}
	async #mustRun(executable, args, cwd, timeoutMs, code, message) {
		const result = await this.#run(executable, args, cwd, timeoutMs);
		if (result.exitCode !== 0 || result.lossy) throw new RepositoryActionError(code, message);
		return result;
	}
	#run(executable, args, cwd, timeoutMs, maxBytes = MAX_OUTPUT_BYTES$1, env = {}, stdin) {
		return collect$1(this.#runtime.spawn({
			argv: [executable, ...args],
			cwd,
			stdio: {
				stdin: stdin === void 0 ? "ignore" : { data: stdin },
				stdout: { maxBytes },
				stderr: { maxBytes: MAX_OUTPUT_BYTES$1 }
			},
			graceMs: 1e3,
			signal: AbortSignal.timeout(timeoutMs),
			env
		}));
	}
};
//#endregion
//#region src/repository-setup-routes.ts
const MAX_BODY_BYTES$11 = 16384;
function record$14(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$10(io) {
	let parsed;
	try {
		parsed = await io.body(MAX_BODY_BYTES$11);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new RepositorySetupError("body-too-large", "The request body is too large.");
	}
	const value = record$14(parsed);
	if (value === void 0) throw new RepositorySetupError("invalid-request", "The request body is invalid.");
	return value;
}
function string$2(input, key) {
	const value = input[key];
	if (typeof value !== "string") throw new RepositorySetupError("invalid-request", `The ${key} field is required.`);
	return value;
}
function optionalString$1(input, key) {
	const value = input[key];
	if (value === void 0) return void 0;
	if (typeof value !== "string") throw new RepositorySetupError("invalid-request", `The ${key} field must be a string.`);
	return value;
}
function ndjsonHeaders(res) {
	res.writeHead(200, {
		"content-type": "application/x-ndjson; charset=utf-8",
		"cache-control": "no-store",
		"x-content-type-options": "nosniff"
	});
	res.flushHeaders?.();
}
function ndjson$1(res, value) {
	res.write(`${JSON.stringify(value)}\n`);
}
async function streamSetup(res, service, input) {
	ndjsonHeaders(res);
	let ended = false;
	try {
		ndjson$1(res, {
			type: "complete",
			result: await service.setup(string$2(input, "cwd"), string$2(input, "branch"), input.worktree, optionalString$1(input, "branchName"), (stage) => {
				if (!ended) ndjson$1(res, {
					type: "progress",
					stage
				});
			}, optionalString$1(input, "intent"))
		});
	} catch (error) {
		const setupError = error instanceof RepositorySetupError ? error : void 0;
		ndjson$1(res, {
			type: "error",
			code: setupError?.code ?? "repository-setup-unavailable",
			message: setupError?.message ?? "Repository setup is unavailable."
		});
	} finally {
		ended = true;
		res.end();
	}
}
/** Register trusted browser routes for safe pre-session Git setup.
*
*  The prefix is registered as a stream because the setup POST holds its
*  connection open for the whole worktree build; the short sibling paths ride
*  the same registration and answer with `json` before releasing it. */
function registerRepositorySetupRoute(ctx, service, sweep, cleaned) {
	registerPluginRoute(ctx, {
		mode: "stream",
		kind: "prefix",
		path: CLAUDE_REPOSITORY_SETUP_PATH,
		methods: ["GET", "POST"],
		maxConcurrent: 2,
		streamKey: (url) => `${url.pathname}?${url.searchParams.get("cwd") ?? url.searchParams.get("branch") ?? ""}`,
		handler: async (res, io) => {
			const pathname = io.url.pathname;
			try {
				if (pathname === `/plugins/dsh-claude/repository/setup/branches/refresh`) {
					if (io.method !== "POST") return json(res, 405, { error: "method not allowed" });
					const input = await readJson$10(io);
					return json(res, 200, await service.refreshBranches(string$2(input, "cwd")));
				}
				if (pathname === `/plugins/dsh-claude/repository/setup/branches`) {
					if (io.method !== "GET") return json(res, 405, { error: "method not allowed" });
					const cwd = io.url.searchParams.get("cwd");
					if (cwd === null) throw new RepositorySetupError("invalid-request", "The cwd query parameter is required.");
					return json(res, 200, await service.listBranches(cwd));
				}
				if (pathname === "/plugins/dsh-claude/repository/setup") {
					if (io.method !== "POST") return json(res, 405, { error: "method not allowed" });
					const input = await readJson$10(io);
					if (typeof input.worktree !== "boolean") throw new RepositorySetupError("invalid-request", "The worktree field is required.");
					await streamSetup(res, service, input);
					return;
				}
				if (pathname === `/plugins/dsh-claude/repository/setup/cleanup`) {
					if (io.method !== "POST") return json(res, 405, { error: "method not allowed" });
					const input = await readJson$10(io);
					const path = string$2(input, "path");
					const branch = typeof input.branch === "string" && input.branch.length > 0 ? input.branch : void 0;
					const baseBranch = typeof input.baseBranch === "string" && input.baseBranch.length > 0 ? input.baseBranch : void 0;
					const result = await service.cleanupMerged(path, baseBranch, branch, input.requirePushed === true);
					cleaned?.(path, branch);
					return json(res, 200, result);
				}
				if (pathname === `/plugins/dsh-claude/repository/setup/sweep`) {
					if (io.method !== "POST") return json(res, 405, { error: "method not allowed" });
					sweep?.();
					return json(res, 200, { ok: true });
				}
				if (pathname === `/plugins/dsh-claude/repository/setup/bind`) {
					if (io.method !== "POST") return json(res, 405, { error: "method not allowed" });
					const input = await readJson$10(io);
					await service.bindLease(string$2(input, "leaseId"), string$2(input, "sessionId"));
					return json(res, 200, { ok: true });
				}
				return json(res, 404, { error: "not found" });
			} catch (error) {
				if (error instanceof RepositorySetupError) return json(res, 409, {
					error: error.code,
					message: error.message
				});
				if (error instanceof SyntaxError) return json(res, 400, { error: "invalid json" });
				return json(res, 500, { error: "repository setup unavailable" });
			}
		}
	});
}
//#endregion
//#region src/repository-action-routes.ts
const MAX_BODY_BYTES$10 = 16384;
const MAX_SESSION_ID_CHARS$8 = 1024;
const MAX_ROOT_CHARS = 4096;
const ACTIONS = /* @__PURE__ */ new Set([
	"commit",
	"commit-push",
	"push",
	"create-pr",
	"merge-pr",
	"update-branch",
	"resolve-continue",
	"resolve-abort",
	"revert"
]);
/** Actions that commit nothing of their own, so the panel sends no message. */
const MESSAGELESS = /* @__PURE__ */ new Set([
	"push",
	"merge-pr",
	"update-branch",
	"resolve-continue",
	"resolve-abort",
	"revert"
]);
const MAX_REVERT_PATHS = 2e3;
function record$13(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$9(io) {
	let parsed;
	try {
		parsed = await io.body(MAX_BODY_BYTES$10);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new RepositoryActionError("body-too-large", "The request body is too large.");
	}
	const value = record$13(parsed);
	if (value === void 0) throw new RepositoryActionError("invalid-request", "The request body is invalid.");
	return value;
}
function sessionId$1(url) {
	const value = url.searchParams.get("sessionId");
	if (value === null || value.length === 0 || value.length > MAX_SESSION_ID_CHARS$8) throw new RepositoryActionError("invalid-session", "The session is invalid.");
	return value;
}
function requestedRoot(url) {
	const value = url.searchParams.get("root");
	return value === null || value.length === 0 || value.length > MAX_ROOT_CHARS ? void 0 : value;
}
function string$1(input, key) {
	const value = input[key];
	if (typeof value !== "string") throw new RepositoryActionError("invalid-request", `The ${key} field is required.`);
	return value;
}
function optionalString(input, key) {
	const value = input[key];
	if (value === void 0) return void 0;
	if (typeof value !== "string") throw new RepositoryActionError("invalid-request", `The ${key} field must be a string.`);
	return value;
}
function actionRequest(input) {
	const action = input.action;
	if (typeof action !== "string" || !ACTIONS.has(action) || typeof input.includeUnstaged !== "boolean") throw new RepositoryActionError("invalid-request", "The repository action is invalid.");
	return {
		action,
		fingerprint: string$1(input, "fingerprint"),
		message: MESSAGELESS.has(action) ? optionalString(input, "message") ?? "" : string$1(input, "message"),
		includeUnstaged: input.includeUnstaged,
		...optionalString(input, "prTitle") === void 0 ? {} : { prTitle: optionalString(input, "prTitle") },
		...optionalString(input, "prBody") === void 0 ? {} : { prBody: optionalString(input, "prBody") },
		...optionalString(input, "baseBranch") === void 0 ? {} : { baseBranch: optionalString(input, "baseBranch") },
		...input.draft === void 0 ? {} : typeof input.draft === "boolean" ? { draft: input.draft } : (() => {
			throw new RepositoryActionError("invalid-request", "The draft field must be a boolean.");
		})(),
		...input.paths === void 0 ? {} : Array.isArray(input.paths) && input.paths.length > 0 && input.paths.length <= MAX_REVERT_PATHS && input.paths.every((path) => typeof path === "string" && path.length > 0 && path.length <= 4096 && !path.includes("\0")) ? { paths: input.paths } : (() => {
			throw new RepositoryActionError("invalid-request", "The paths field must list repository paths.");
		})(),
		...input.push === void 0 ? {} : typeof input.push === "boolean" ? { push: input.push } : (() => {
			throw new RepositoryActionError("invalid-request", "The push field must be a boolean.");
		})(),
		...input.admin === void 0 ? {} : typeof input.admin === "boolean" ? { admin: input.admin } : (() => {
			throw new RepositoryActionError("invalid-request", "The admin field must be a boolean.");
		})(),
		...input.pullNumber === void 0 ? {} : Number.isSafeInteger(input.pullNumber) && input.pullNumber > 0 ? { pullNumber: input.pullNumber } : (() => {
			throw new RepositoryActionError("invalid-request", "The pullNumber field must be a positive integer.");
		})(),
		...input.mergeMethod === void 0 ? {} : input.mergeMethod === "merge" || input.mergeMethod === "squash" || input.mergeMethod === "rebase" ? { mergeMethod: input.mergeMethod } : (() => {
			throw new RepositoryActionError("invalid-request", "The mergeMethod field is invalid.");
		})()
	};
}
/** One prefix serves the local-Git preview and the POST arms that push, open
*  and merge pull requests, so the registration takes the wider of the two
*  budgets: a `remote` arm cut short at the `git` deadline would abandon work
*  that had already reached GitHub. */
function registerRepositoryActionRoute(ctx, service, cwdForSession) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "prefix",
		path: CLAUDE_REPOSITORY_ACTION_PATH,
		methods: ["GET", "POST"],
		budget: "remote",
		handler: async (io) => {
			const url = io.url;
			try {
				const cwd = cwdForSession(sessionId$1(url), requestedRoot(url));
				if (cwd === void 0) throw new RepositoryActionError("session-unavailable", "The Claude session is unavailable.");
				if (url.pathname === `/plugins/dsh-claude/repository/action/preview`) {
					if (io.method !== "GET") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: await service.preview(cwd)
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/action/message`) {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$9(io);
					return {
						status: 200,
						value: { message: await service.generateMessage(cwd, string$1(input, "fingerprint")) }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/action/pull-request`) {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$9(io);
					return {
						status: 200,
						value: await service.generatePullRequest(cwd, string$1(input, "fingerprint"), optionalString(input, "baseBranch"))
					};
				}
				if (url.pathname === "/plugins/dsh-claude/repository/action") {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: await service.execute(cwd, actionRequest(await readJson$9(io)))
					};
				}
				return {
					status: 404,
					value: { error: "not found" }
				};
			} catch (error) {
				if (error instanceof RepositoryActionError) return {
					status: 409,
					value: {
						error: error.code,
						message: error.message,
						...error.commit === void 0 ? {} : { commit: error.commit }
					}
				};
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: {
						error: "repository-action-unavailable",
						message: "Repository action is unavailable."
					}
				};
			}
		}
	});
}
//#endregion
//#region src/prompts.ts
const MAX_PROMPT_FILES = 256;
const MAX_PROMPT_BYTES = 16384;
const MAX_DESCRIPTION_CHARS = 120;
const MAX_REQUEST_BYTES$1 = 32768;
/**
* The same shape as the output-style name in `global-settings.ts`, plus
* `\p{M}` so a macOS-decomposed name survives. Two properties matter and both
* are load-bearing: no member of the class is a path separator, and the first
* character can be neither a dot nor a separator — so `join(dir, name + '.md')`
* cannot address anything outside `dir`. Nothing else validates the path.
*/
const PROMPT_NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._()\[\]-]{0,127}$/u;
/** Prompt snippets live beside the rest of the user's Claude Code state. */
function claudePromptsDir() {
	return join(homedir(), ".claude", "prompts");
}
/** `~/.claude/prompts/x.md` rather than the absolute path it expands to.
*  Windows joins with backslashes; the display form is the same on every OS. */
function displayPath(file) {
	const home = homedir();
	const separator = file.charAt(home.length);
	if (!file.startsWith(home) || separator !== "/" && separator !== "\\") return file;
	return `~${file.slice(home.length).replaceAll("\\", "/")}`;
}
/** The menu's second row: the first non-empty line, collapsed and bounded. */
function summarize(body) {
	const line = body.split("\n").map((text) => text.trim()).find((text) => text.length > 0) ?? "";
	return redactText(line.replace(/\s+/gu, " "), MAX_DESCRIPTION_CHARS);
}
/**
* Every `.md` file in the prompts directory, sorted by name.
*
* A missing directory is the ordinary state before the user saves anything,
* and one unreadable file must not empty the whole menu — both answer with
* what is there rather than throwing.
*/
async function readClaudePrompts(directory) {
	const prompts = [];
	let entries;
	try {
		entries = await opendir(directory);
	} catch (error) {
		if (error.code === "ENOENT") return prompts;
		throw error;
	}
	for await (const entry of entries) {
		if (prompts.length >= MAX_PROMPT_FILES) break;
		if (!entry.isFile() || extname(entry.name).toLowerCase() !== ".md") continue;
		const name = entry.name.slice(0, -3);
		if (!PROMPT_NAME.test(name)) continue;
		try {
			const file = join(directory, entry.name);
			const body = await readFile(file, "utf8");
			if (body.trim().length === 0 || Buffer.byteLength(body) > MAX_PROMPT_BYTES) continue;
			prompts.push({
				name,
				description: summarize(body),
				body,
				location: displayPath(file)
			});
		} catch {}
	}
	return prompts.sort((left, right) => left.name.localeCompare(right.name));
}
var ClaudePromptWriteError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "ClaudePromptWriteError";
		this.code = code;
	}
};
/**
* Save one prompt, refusing to clobber an existing file.
*
* `wx` is the whole collision policy: a name the user already uses is theirs
* to resolve, and overwriting a prompt they keep is not something they can
* undo from inside DSH.
*/
async function writeClaudePrompt(directory, name, body) {
	if (typeof name !== "string" || !PROMPT_NAME.test(name)) throw new ClaudePromptWriteError("invalid-name", "The prompt name is invalid.");
	if (typeof body !== "string" || body.trim().length === 0 || Buffer.byteLength(body) > MAX_PROMPT_BYTES) throw new ClaudePromptWriteError("invalid-body", "The prompt text is empty or too large.");
	const text = body.endsWith("\n") ? body : `${body}\n`;
	const file = join(directory, `${name}.md`);
	await mkdir(directory, {
		recursive: true,
		mode: 448
	});
	try {
		await writeFile(file, text, {
			encoding: "utf8",
			mode: 384,
			flag: "wx"
		});
	} catch (error) {
		if (error.code === "EEXIST") throw new ClaudePromptWriteError("name-taken", "A prompt with that name already exists.");
		throw error;
	}
	return {
		name,
		description: summarize(text),
		body: text,
		location: displayPath(file)
	};
}
/** Delete one prompt by the name the menu shows. The same `PROMPT_NAME` guard
*  as saving is what keeps the unlink inside `directory`. */
async function deleteClaudePrompt(directory, name) {
	if (typeof name !== "string" || !PROMPT_NAME.test(name)) throw new ClaudePromptWriteError("invalid-name", "The prompt name is invalid.");
	try {
		await unlink(join(directory, `${name}.md`));
	} catch (error) {
		if (error.code === "ENOENT") throw new ClaudePromptWriteError("not-found", "No prompt with that name exists.");
		throw error;
	}
}
const MAX_NAME_DRAFT_CHARS = 4e3;
const MAX_NAME_OUTPUT_BYTES = 4096;
const MAX_SUGGESTED_NAME_CHARS = 48;
const MAX_REFINE_DRAFT_CHARS = 16e3;
const MAX_REFINED_BYTES = 32768;
const ASSIST_TIMEOUT_MS = 4e4;
/**
* Ask for a file name and nothing else, with the draft fenced as data.
*
* Two things here were measured rather than guessed. The instruction travels
* in the user turn, not in `--system-prompt`: a saved prompt is itself an
* instruction and a system prompt does not outrank it, so the model reads the
* draft as its task and answers it instead of naming it. And the default
* system prompt is left in place even though it is large, because the CLI
* sends it as a cache read (~6.5k cached tokens); replacing it with a short
* one costs a fresh 3.5k-token prefill and measured slower end to end.
*
* The naming spec is this specific because a vaguer one ("describe what the
* template does, at most 40 characters") produced names that were both
* inconsistent in style and stripped of the detail that tells two similar
* templates apart.
*/
function promptNamePrompt(draft) {
	return [
		"Below is a reusable prompt template a user is saving to a file. Name it.",
		"",
		`"""\n${draft.trim().slice(0, MAX_NAME_DRAFT_CHARS).replaceAll("\"\"\"", "\" \" \"")}\n"""`,
		"",
		"Answer with the file name alone: no quotes, no explanation, no extension, no leading dot, no slashes.",
		"Write it in English however the template is written, as lower-case words joined by hyphens.",
		"Name the task the template performs, keeping whatever detail distinguishes it from a",
		"similar template. At most 6 words."
	].join("\n");
}
/**
* Rewrite the draft into something an agent can act on, with the draft fenced
* as data for the same reason the naming prompt fences it.
*
* The rule about people and places is not politeness. Asked to rewrite
* "后端 assign 给我", the model reached into Claude Code's ambient system
* prompt and substituted the operator's actual email address — inventing a
* detail the original never carried, and putting a personal address into a
* message the user had not written it into. Naming the failure explicitly is
* what stopped it; stripping the ambient context with `--system-prompt` also
* stopped it but cost a fresh prefill and produced looser rewrites.
*/
function promptRefinePrompt(draft) {
	return [
		"Below is a prompt a user is about to send to a coding agent. Rewrite it so the agent can act on it without coming back with questions.",
		"",
		`"""\n${draft.trim().slice(0, MAX_REFINE_DRAFT_CHARS).replaceAll("\"\"\"", "\" \" \"")}\n"""`,
		"",
		"Keep the intent and every concrete detail exactly as given — names, paths, branches, identifiers, numbers.",
		"Leave every reference to a person or place as the original wrote it (\"me\", \"我\", \"the usual branch\");",
		"you do not know who or what they resolve to, and guessing puts a wrong name in the user's message.",
		"Do not invent requirements the original does not imply, do not answer the prompt, do not add a preamble or sign-off.",
		"Write the rewrite in the same language the original is written in.",
		"Reply with the rewritten prompt alone."
	].join("\n");
}
/** One turn, no tools, no MCP: neither of these tasks needs them, and both
*  cost seconds of cold start. Variadic `--tools` stays last. */
function promptAssistArguments() {
	return [
		"-p",
		"--output-format",
		"text",
		"--model",
		"haiku",
		"--strict-mcp-config",
		"--mcp-config",
		"{\"mcpServers\":{}}",
		"--tools",
		""
	];
}
/** The rewrite in a model reply, or undefined when the reply is unusable.
*
*  A model told to answer with the text alone still sometimes wraps it in a
*  markdown fence, so one is peeled off; anything else is the user's to read
*  and edit, and is passed through untouched. */
function refinedPrompt(output) {
	const trimmed = output.trim();
	const text = (/^```[^\n]*\n([\s\S]*?)\n?```$/u.exec(trimmed)?.[1] ?? trimmed).trim();
	return text.length === 0 || Buffer.byteLength(text) > MAX_REFINED_BYTES ? void 0 : text;
}
/**
* The usable name in a model reply, or undefined when there is none.
*
* A one-line answer is what the prompt asks for and usually what comes back,
* but "usually" is not a contract: the reply is scrubbed to what a file name
* may hold and then held to the same {@link PROMPT_NAME} guard the write path
* uses, so a chatty or malformed answer is dropped rather than offered.
*/
function suggestedName(output) {
	const scrubbed = wordBounded((output.split("\n").map((text) => text.trim()).find((text) => text.length > 0) ?? "").replace(/^["'`]+|["'`]+$/gu, "").replace(/\.md$/iu, "").replace(/[^\p{L}\p{M}\p{N} ._()\[\]-]/gu, " ").replace(/\s+/gu, " ").trim());
	return PROMPT_NAME.test(scrubbed) ? scrubbed : void 0;
}
/** Cut a long name at its last word boundary. A name the user has to repair
*  ("analyze-frontend-backend-create-jira-tic") is worse than a shorter one. */
function wordBounded(name) {
	if (name.length <= MAX_SUGGESTED_NAME_CHARS) return name;
	const cut = name.slice(0, MAX_SUGGESTED_NAME_CHARS);
	const boundary = cut.search(/[\s\-_][^\s\-_]*$/u);
	return (boundary > 0 ? cut.slice(0, boundary) : cut).trim();
}
/** Runs Claude Code's cheapest model over the draft: names it, or rewrites it. */
var PromptAssistService = class {
	#runtime;
	#executablePath;
	constructor(runtime, executablePath) {
		this.#runtime = runtime;
		this.#executablePath = executablePath;
	}
	/** One bounded, tool-less turn; undefined whenever it cannot be had. */
	async #ask(prompt, maxOutputBytes, signal) {
		const executablePath = this.#executablePath();
		if (executablePath.length === 0) return void 0;
		const timeout = AbortSignal.timeout(ASSIST_TIMEOUT_MS);
		try {
			const handle = this.#runtime.spawn({
				argv: [executablePath, ...promptAssistArguments()],
				cwd: homedir(),
				stdio: {
					stdin: { data: prompt },
					stdout: { maxBytes: maxOutputBytes },
					stderr: { maxBytes: MAX_NAME_OUTPUT_BYTES }
				},
				graceMs: 1e3,
				signal: signal === void 0 ? timeout : AbortSignal.any([signal, timeout]),
				env: { MAX_THINKING_TOKENS: "0" }
			});
			if ((await handle.done).exitCode !== 0) return void 0;
			return handle.collected.stdout?.readFrom(0).text ?? "";
		} catch {
			return;
		}
	}
	/** The suggested file name, or undefined whenever one cannot be had. The
	*  caller already has a name derived locally, so every failure here is a
	*  non-event: nothing is reported, and nothing is retried. */
	async suggest(draft, signal) {
		if (draft.trim().length === 0) return void 0;
		const output = await this.#ask(promptNamePrompt(draft), MAX_NAME_OUTPUT_BYTES, signal);
		return output === void 0 ? void 0 : suggestedName(output);
	}
	/** The rewritten draft, or undefined when the rewrite could not be had.
	*  Unlike naming, this failure is worth reporting: the user asked for it and
	*  is waiting on it. */
	async refine(draft, signal) {
		if (draft.trim().length === 0) return void 0;
		const output = await this.#ask(promptRefinePrompt(draft), MAX_REFINED_BYTES, signal);
		return output === void 0 ? void 0 : refinedPrompt(output);
	}
};
/** List the user's prompt snippets, save the composer draft as a new one, or
*  delete one by `?name=`. */
function registerClaudePromptsRoute(ctx, directory = claudePromptsDir()) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_PROMPTS_PATH,
		methods: [
			"GET",
			"POST",
			"DELETE"
		],
		budget: "fast",
		handler: async (io) => {
			if (io.method === "GET") return {
				status: 200,
				value: { prompts: await readClaudePrompts(directory) }
			};
			if (io.method === "DELETE") try {
				await deleteClaudePrompt(directory, io.url.searchParams.get("name") ?? void 0);
				return {
					status: 200,
					value: { deleted: true }
				};
			} catch (error) {
				if (error instanceof ClaudePromptWriteError) return {
					status: error.code === "not-found" ? 404 : 400,
					value: {
						error: error.code,
						message: error.message
					}
				};
				return {
					status: 500,
					value: {
						error: "prompt-delete-failed",
						message: "The prompt could not be deleted."
					}
				};
			}
			const payload = await io.body(MAX_REQUEST_BYTES$1);
			try {
				return {
					status: 200,
					value: {
						saved: true,
						prompt: await writeClaudePrompt(directory, payload.name, payload.body)
					}
				};
			} catch (error) {
				if (error instanceof ClaudePromptWriteError) return {
					status: error.code === "name-taken" ? 409 : 400,
					value: {
						error: error.code,
						message: error.message
					}
				};
				return {
					status: 500,
					value: {
						error: "prompt-write-failed",
						message: "The prompt could not be saved."
					}
				};
			}
		}
	});
}
/** Suggest a file name for a draft. Answers `{}` when no name could be had:
*  the caller keeps the name it derived locally, so this is never an error. */
function registerClaudePromptNameRoute(ctx, service) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_PROMPT_NAME_PATH,
		methods: ["POST"],
		budget: "git",
		handler: async (io) => {
			const payload = await io.body(MAX_REQUEST_BYTES$1);
			const draft = typeof payload.draft === "string" ? payload.draft : "";
			const name = await service.suggest(draft, io.signal);
			return {
				status: 200,
				value: name === void 0 ? {} : { name }
			};
		}
	});
}
/** Rewrite a draft into something an agent can act on. */
function registerClaudePromptRefineRoute(ctx, service) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_PROMPT_REFINE_PATH,
		methods: ["POST"],
		budget: "git",
		handler: async (io) => {
			const payload = await io.body(MAX_REQUEST_BYTES$1);
			const draft = typeof payload.draft === "string" ? payload.draft : "";
			if (draft.trim().length === 0) return {
				status: 400,
				value: {
					error: "empty-draft",
					message: "There is nothing to rewrite."
				}
			};
			const text = await service.refine(draft, io.signal);
			return text === void 0 ? {
				status: 503,
				value: {
					error: "refine-unavailable",
					message: "Claude could not rewrite the prompt."
				}
			} : {
				status: 200,
				value: { text }
			};
		}
	});
}
//#endregion
//#region src/github-url.ts
/** Only GitHub's own image hosts; the browser loads these directly, so a URL
*  the API did not vouch for must never become an outbound request. */
function githubAvatarUrl(value) {
	if (typeof value !== "string" || value.length === 0 || value.length > 1024) return void 0;
	try {
		const url = new URL(value);
		const allowed = url.hostname === "github.com" || url.hostname === "githubusercontent.com" || url.hostname.endsWith(".githubusercontent.com");
		return url.protocol === "https:" && allowed ? url.href : void 0;
	} catch {
		return;
	}
}
//#endregion
//#region src/pr-feedback.ts
const MAX_OUTPUT_BYTES = 524288;
const GIT_TIMEOUT_MS = 1e4;
const GH_TIMEOUT_MS = 6e4;
const MAX_COMMENTS = 100;
const MAX_THREADS = 100;
const MAX_MENTIONABLE_USERS = 20;
const MAX_REPLY_CHARS$1 = 2e3;
const MAX_COMMENT_CHARS = 4096;
const MAX_FAILING_CHECKS = 3;
const MAX_LOG_CHARS = 8192;
var PullRequestFeedbackError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "PullRequestFeedbackError";
		this.code = code;
	}
};
/** Threads carry the anchor; comments carry the prose. `isOutdated` marks a
*  thread whose lines the branch has since moved past. */
const REVIEW_THREADS_QUERY = `query($owner:String!,$name:String!,$number:Int!){
  repository(owner:$owner,name:$name){
    pullRequest(number:$number){
      reviewThreads(first:100){
        nodes{
          id isResolved isOutdated path line originalLine diffSide
          comments(first:50){ nodes{ databaseId body url createdAt author{ __typename login avatarUrl } } }
        }
      }
    }
  }
}`;
const RESOLVE_MUTATION = `mutation($threadId:ID!){
  resolveReviewThread(input:{threadId:$threadId}){ thread{ isResolved } }
}`;
const UNRESOLVE_MUTATION = `mutation($threadId:ID!){
  unresolveReviewThread(input:{threadId:$threadId}){ thread{ isResolved } }
}`;
const MENTIONABLE_USERS_QUERY = `query($owner:String!,$name:String!,$q:String!){
  repository(owner:$owner,name:$name){
    mentionableUsers(first:20,query:$q){ nodes{ login avatarUrl } }
  }
}`;
async function collect(handle) {
	const outcome = await handle.done;
	const stdout = handle.collected.stdout?.readFrom(0);
	return {
		exitCode: outcome.exitCode,
		stdout: stdout?.text ?? "",
		lossy: stdout?.lossy === true
	};
}
function record$12(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** Read `repository.pullRequest.reviewThreads.nodes` out of a GraphQL response.
*  A payload carrying `errors` instead of data yields nothing rather than
*  throwing: the caller distinguishes "no threads" from "call failed" by the
*  process exit code. */
function parseReviewThreads(value) {
	const nodes = record$12(record$12(record$12(record$12(record$12(value)?.data)?.repository)?.pullRequest)?.reviewThreads)?.nodes;
	if (!Array.isArray(nodes)) return [];
	const threads = [];
	let total = 0;
	for (const item of nodes) {
		const input = record$12(item);
		if (input === void 0 || typeof input.id !== "string" || input.id.length === 0) continue;
		const path = typeof input.path === "string" ? input.path : "";
		if (path.length === 0) continue;
		const line = Number.isSafeInteger(input.line) ? Number(input.line) : Number.isSafeInteger(input.originalLine) ? Number(input.originalLine) : void 0;
		const side = input.diffSide === "LEFT" ? "old" : "new";
		const anchor = {
			path,
			...line === void 0 ? {} : { line },
			side
		};
		const comments = [];
		const commentNodes = record$12(input.comments)?.nodes;
		for (const node of Array.isArray(commentNodes) ? commentNodes : []) {
			if (total >= MAX_COMMENTS) break;
			const comment = record$12(node);
			if (comment === void 0 || !Number.isSafeInteger(comment.databaseId)) continue;
			const body = typeof comment.body === "string" ? comment.body.trim() : "";
			if (body.length === 0) continue;
			const author = record$12(comment.author);
			const avatarUrl = githubAvatarUrl(author?.avatarUrl);
			const login = typeof author?.login === "string" ? author.login : "unknown";
			comments.push({
				id: Number(comment.databaseId),
				...anchor,
				author: login,
				...author?.__typename === "Bot" || login.endsWith("[bot]") ? { bot: true } : {},
				...avatarUrl === void 0 ? {} : { avatarUrl },
				body: body.slice(0, MAX_COMMENT_CHARS),
				url: typeof comment.url === "string" ? comment.url : "",
				...typeof comment.createdAt === "string" ? { createdAt: comment.createdAt } : {}
			});
			total += 1;
		}
		if (comments.length === 0) continue;
		threads.push({
			id: input.id,
			...anchor,
			resolved: input.isResolved === true,
			outdated: input.isOutdated === true,
			comments
		});
		if (threads.length >= MAX_THREADS || total >= MAX_COMMENTS) break;
	}
	return threads;
}
/** One posted reply, shaped like the thread comments it joins. */
function parseReplyComment(value, anchor) {
	const input = record$12(value);
	if (input === void 0 || !Number.isSafeInteger(input.id)) return void 0;
	const body = typeof input.body === "string" ? input.body.trim() : "";
	if (body.length === 0) return void 0;
	const user = record$12(input.user);
	const avatarUrl = githubAvatarUrl(user?.avatar_url);
	const login = typeof user?.login === "string" ? user.login : "unknown";
	return {
		id: Number(input.id),
		...anchor,
		author: login,
		...user?.type === "Bot" || login.endsWith("[bot]") ? { bot: true } : {},
		...avatarUrl === void 0 ? {} : { avatarUrl },
		body: body.slice(0, MAX_COMMENT_CHARS),
		url: typeof input.html_url === "string" ? input.html_url : "",
		...typeof input.created_at === "string" ? { createdAt: input.created_at } : {}
	};
}
function parseMentionableUsers(value) {
	const nodes = record$12(record$12(record$12(record$12(value)?.data)?.repository)?.mentionableUsers)?.nodes;
	if (!Array.isArray(nodes)) return [];
	const users = [];
	for (const item of nodes) {
		const input = record$12(item);
		if (input === void 0 || typeof input.login !== "string" || input.login.length === 0) continue;
		const avatarUrl = githubAvatarUrl(input.avatarUrl);
		users.push({
			login: input.login,
			...avatarUrl === void 0 ? {} : { avatarUrl }
		});
		if (users.length >= MAX_MENTIONABLE_USERS) break;
	}
	return users;
}
/** Extract the Actions job id from a check run link, when it is one. */
function actionsJobId(link) {
	if (link === void 0) return void 0;
	return /\/actions\/runs\/\d+\/jobs?\/(\d+)/u.exec(link)?.[1];
}
function parseFailingChecks(value) {
	if (!Array.isArray(value)) return [];
	const failing = [];
	for (const item of value) {
		const input = record$12(item);
		if (input === void 0 || input.bucket !== "fail" || typeof input.name !== "string") continue;
		failing.push({
			name: input.name,
			...typeof input.link === "string" && input.link.length > 0 ? { link: input.link } : {},
			...typeof input.description === "string" && input.description.length > 0 ? { description: input.description } : {}
		});
	}
	return failing;
}
/** Keep the informative end of a failed-job log within the size budget. */
function boundedLogTail(value) {
	const text = value.replaceAll("\0", "").trimEnd();
	return text.length <= MAX_LOG_CHARS ? text : text.slice(text.length - MAX_LOG_CHARS);
}
var PullRequestFeedbackService = class {
	#runtime;
	#gitExecutable;
	#ghExecutable;
	constructor(runtime) {
		this.#runtime = runtime;
	}
	async threads(cwd, pullNumber) {
		const { owner, name } = await this.#repositoryParts(cwd);
		const gh = await this.#gh();
		const result = await this.#run(gh, [
			"api",
			"graphql",
			"-f",
			`owner=${owner}`,
			"-f",
			`name=${name}`,
			"-F",
			`number=${pullNumber}`,
			"-f",
			`query=${REVIEW_THREADS_QUERY}`
		], cwd, GH_TIMEOUT_MS);
		if (result.exitCode !== 0) throw new PullRequestFeedbackError("comments-unavailable", "Pull request comments could not be loaded.");
		try {
			return parseReviewThreads(JSON.parse(result.stdout));
		} catch {
			throw new PullRequestFeedbackError("comments-unavailable", "Pull request comments could not be parsed.");
		}
	}
	/** Post a reply into the thread the given comment belongs to. GitHub parses
	*  `@login` in the body server-side, so mentions need nothing from us. */
	async reply(cwd, pullNumber, commentId, body) {
		const text = body.trim();
		if (text.length === 0 || text.length > MAX_REPLY_CHARS$1) throw new PullRequestFeedbackError("invalid-request", "The reply body is invalid.");
		const repository = await this.#repository(cwd);
		const gh = await this.#gh();
		const result = await this.#run(gh, [
			"api",
			"-X",
			"POST",
			`repos/${repository}/pulls/${pullNumber}/comments/${commentId}/replies`,
			"--input",
			"-"
		], cwd, GH_TIMEOUT_MS, JSON.stringify({ body: text }));
		if (result.exitCode !== 0) throw new PullRequestFeedbackError("reply-failed", "The reply could not be posted.");
		let posted;
		try {
			const parsed = JSON.parse(result.stdout);
			const path = typeof record$12(parsed)?.path === "string" ? String(record$12(parsed)?.path) : "";
			const line = Number.isSafeInteger(record$12(parsed)?.line) ? Number(record$12(parsed)?.line) : void 0;
			posted = parseReplyComment(parsed, {
				path,
				...line === void 0 ? {} : { line },
				side: record$12(parsed)?.side === "LEFT" ? "old" : "new"
			});
		} catch {
			posted = void 0;
		}
		if (posted === void 0) throw new PullRequestFeedbackError("reply-failed", "The posted reply could not be read back.");
		return posted;
	}
	/** Resolve or reopen a thread. Returns the state GitHub reports afterwards. */
	async setResolved(cwd, threadId, resolved) {
		const gh = await this.#gh();
		const result = await this.#run(gh, [
			"api",
			"graphql",
			"-f",
			`threadId=${threadId}`,
			"-f",
			`query=${resolved ? RESOLVE_MUTATION : UNRESOLVE_MUTATION}`
		], cwd, GH_TIMEOUT_MS);
		if (result.exitCode !== 0) throw new PullRequestFeedbackError("resolve-failed", "The thread could not be updated.");
		try {
			const thread = record$12(record$12(record$12(record$12(JSON.parse(result.stdout))?.data)?.[resolved ? "resolveReviewThread" : "unresolveReviewThread"])?.thread);
			if (typeof thread?.isResolved !== "boolean") throw new Error("missing state");
			return thread.isResolved;
		} catch {
			throw new PullRequestFeedbackError("resolve-failed", "The thread state could not be read back.");
		}
	}
	/** Logins GitHub would notify from this repository, for the reply composer. */
	async mentionables(cwd, query) {
		const { owner, name } = await this.#repositoryParts(cwd);
		const gh = await this.#gh();
		const result = await this.#run(gh, [
			"api",
			"graphql",
			"-f",
			`owner=${owner}`,
			"-f",
			`name=${name}`,
			"-f",
			`q=${query}`,
			"-f",
			`query=${MENTIONABLE_USERS_QUERY}`
		], cwd, GH_TIMEOUT_MS);
		if (result.exitCode !== 0) return [];
		try {
			return parseMentionableUsers(JSON.parse(result.stdout));
		} catch {
			return [];
		}
	}
	/** `signal` bounds the log fetches below: each is capped on its own, but they
	*  run one after another, so the honest worst case is their sum rather than
	*  any single ceiling — more than a route is allowed to hold a connection. */
	async failingChecks(cwd, pullNumber, signal) {
		const gh = await this.#gh();
		const result = await this.#run(gh, [
			"pr",
			"checks",
			String(pullNumber),
			"--json",
			"name,state,link,description,bucket"
		], cwd, GH_TIMEOUT_MS);
		let checks;
		try {
			checks = parseFailingChecks(JSON.parse(result.stdout));
		} catch {
			throw new PullRequestFeedbackError("checks-unavailable", "Pull request checks could not be loaded.");
		}
		const detailed = [];
		for (const check of checks) {
			const jobId = detailed.length < MAX_FAILING_CHECKS ? actionsJobId(check.link) : void 0;
			if (jobId === void 0) {
				detailed.push(check);
				continue;
			}
			if (signal?.aborted === true) {
				detailed.push(check);
				continue;
			}
			const log = await this.#run(gh, [
				"run",
				"view",
				"--job",
				jobId,
				"--log-failed"
			], cwd, GH_TIMEOUT_MS);
			detailed.push(log.exitCode === 0 && log.stdout.trim().length > 0 ? {
				...check,
				log: boundedLogTail(log.stdout)
			} : check);
		}
		return detailed;
	}
	async #repository(cwd) {
		const git = await this.#git();
		const remote = await this.#run(git, [
			"remote",
			"get-url",
			"origin"
		], cwd, GIT_TIMEOUT_MS);
		const repository = remote.exitCode === 0 ? parseGitHubRemote(remote.stdout) : void 0;
		if (repository === void 0) throw new PullRequestFeedbackError("no-github-remote", "The repository has no GitHub origin remote.");
		return repository;
	}
	/** GraphQL takes the owner and the name as separate variables, so they never
	*  reach the query text itself. */
	async #repositoryParts(cwd) {
		const [owner, name] = (await this.#repository(cwd)).split("/");
		if (owner === void 0 || name === void 0 || owner.length === 0 || name.length === 0) throw new PullRequestFeedbackError("no-github-remote", "The repository has no GitHub origin remote.");
		return {
			owner,
			name
		};
	}
	#git() {
		this.#gitExecutable ??= this.#runtime.resolveExecutable("git", toolPathEnv());
		return this.#gitExecutable;
	}
	#gh() {
		this.#ghExecutable ??= this.#runtime.resolveExecutable("gh", toolPathEnv()).catch(() => {
			throw new PullRequestFeedbackError("gh-unavailable", "GitHub CLI is unavailable.");
		});
		return this.#ghExecutable;
	}
	#run(executable, args, cwd, timeoutMs, input) {
		const handle = this.#runtime.spawn({
			argv: [executable, ...args],
			cwd,
			stdio: {
				stdin: input === void 0 ? "ignore" : "pipe",
				stdout: { maxBytes: MAX_OUTPUT_BYTES },
				stderr: { maxBytes: 65536 }
			},
			graceMs: 1e3,
			signal: AbortSignal.timeout(timeoutMs),
			env: {}
		});
		if (input !== void 0) handle.stdin?.end(input);
		return collect(handle);
	}
};
//#endregion
//#region src/pr-feedback-routes.ts
const MAX_SESSION_ID_CHARS$7 = 1024;
const MAX_BODY_BYTES$9 = 16384;
const MAX_REPLY_CHARS = 2e3;
const MAX_THREAD_ID_CHARS = 512;
const MAX_MENTION_QUERY_CHARS = 64;
function record$11(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$8(io) {
	let parsed;
	try {
		parsed = await io.body(MAX_BODY_BYTES$9);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new PullRequestFeedbackError("body-too-large", "The request body is too large.");
	}
	const value = record$11(parsed);
	if (value === void 0) throw new PullRequestFeedbackError("invalid-request", "The request body is invalid.");
	return value;
}
function replyBody(input) {
	const body = typeof input.body === "string" ? input.body.trim() : "";
	if (body.length === 0 || body.length > MAX_REPLY_CHARS || body.includes("\0")) throw new PullRequestFeedbackError("invalid-request", "The reply body is invalid.");
	return body;
}
function commentId(input) {
	const value = input.commentId;
	if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) throw new PullRequestFeedbackError("invalid-request", "The comment id is invalid.");
	return value;
}
function threadId(input) {
	const value = input.threadId;
	if (typeof value !== "string" || value.length === 0 || value.length > MAX_THREAD_ID_CHARS) throw new PullRequestFeedbackError("invalid-request", "The thread id is invalid.");
	return value;
}
function sessionId(url) {
	const value = url.searchParams.get("sessionId");
	if (value === null || value.length === 0 || value.length > MAX_SESSION_ID_CHARS$7) throw new PullRequestFeedbackError("invalid-session", "The session is invalid.");
	return value;
}
function pullNumber(url) {
	const value = Number(url.searchParams.get("number"));
	if (!Number.isSafeInteger(value) || value <= 0 || value > 1e9) throw new PullRequestFeedbackError("invalid-request", "The pull request number is invalid.");
	return value;
}
/** Every arm shells out to `gh`, so the whole prefix carries the network budget. */
function registerPullRequestFeedbackRoute(ctx, service, cwdForSession) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "prefix",
		path: CLAUDE_REPOSITORY_FEEDBACK_PATH,
		methods: ["GET", "POST"],
		budget: "remote",
		handler: async (io) => {
			const url = io.url;
			const reads = io.method === "GET";
			const writes = io.method === "POST";
			try {
				const cwd = cwdForSession(sessionId(url), url.searchParams.get("root") ?? void 0);
				if (cwd === void 0) throw new PullRequestFeedbackError("session-unavailable", "The Claude session is unavailable.");
				if (url.pathname === `/plugins/dsh-claude/repository/feedback/comments`) {
					if (!reads) return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: { threads: await service.threads(cwd, pullNumber(url)) }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/feedback/checks`) {
					if (!reads) return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: { checks: await service.failingChecks(cwd, pullNumber(url), io.signal) }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/feedback/mentionables`) {
					if (!reads) return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const query = (url.searchParams.get("q") ?? "").slice(0, MAX_MENTION_QUERY_CHARS);
					return {
						status: 200,
						value: { users: await service.mentionables(cwd, query) }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/feedback/reply`) {
					if (!writes) return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$8(io);
					return {
						status: 200,
						value: { comment: await service.reply(cwd, pullNumber(url), commentId(input), replyBody(input)) }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/repository/feedback/resolve`) {
					if (!writes) return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$8(io);
					if (typeof input.resolved !== "boolean") throw new PullRequestFeedbackError("invalid-request", "The resolved field is required.");
					return {
						status: 200,
						value: { resolved: await service.setResolved(cwd, threadId(input), input.resolved) }
					};
				}
				return {
					status: 404,
					value: { error: "not found" }
				};
			} catch (error) {
				if (error instanceof PullRequestFeedbackError) return {
					status: 409,
					value: {
						error: error.code,
						message: error.message
					}
				};
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: {
						error: "pr-feedback-unavailable",
						message: "Pull request feedback is unavailable."
					}
				};
			}
		}
	});
}
//#endregion
//#region src/repository-file-routes.ts
const MAX_PATH_CHARS = 4096;
/** Read-only slice of a working-tree file so the diff panel can expand unmodified lines around hunks. */
function registerRepositoryFileRoute(ctx, service) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_REPOSITORY_FILE_PATH,
		methods: ["GET"],
		budget: "git",
		handler: async (io) => {
			const params = io.url.searchParams;
			const cwd = params.get("cwd");
			const path = params.get("path");
			const from = Number(params.get("from"));
			const to = Number(params.get("to"));
			if (cwd === null || cwd.length === 0 || cwd.length > MAX_PATH_CHARS || !isAbsolute(cwd) || cwd.includes("\0")) return {
				status: 400,
				value: {
					error: "invalid-request",
					message: "The cwd query parameter is invalid."
				}
			};
			if (path === null || path.length === 0 || path.length > MAX_PATH_CHARS) return {
				status: 400,
				value: {
					error: "invalid-request",
					message: "The path query parameter is invalid."
				}
			};
			try {
				return {
					status: 200,
					value: await service.fileLines(cwd, path, from, to)
				};
			} catch (error) {
				if (error instanceof RepositoryFileError) return {
					status: error.code === "invalid-request" ? 400 : 409,
					value: {
						error: error.code,
						message: error.message
					}
				};
				return {
					status: 500,
					value: {
						error: "repository-file-unavailable",
						message: "The file could not be read."
					}
				};
			}
		}
	});
}
//#endregion
//#region src/jira.ts
const REQUEST_TIMEOUT_MS = 15e3;
const MAX_RESULTS = 20;
const MAX_QUERY_CHARS = 200;
const MAX_STORE_BYTES = 65536;
var JiraError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "JiraError";
		this.code = code;
	}
};
function record$10(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** Jira Cloud sites are origins; Data Center may carry a context path. */
function normalizeSiteUrl(value) {
	let url;
	try {
		url = new URL(value.trim());
	} catch {
		throw new JiraError("invalid-site", "The Jira site URL is invalid.");
	}
	if (url.protocol !== "https:") throw new JiraError("invalid-site", "The Jira site URL must use https.");
	return `${url.origin}${url.pathname.replace(/\/+$/u, "")}`;
}
function ticketKeyOf(query) {
	const match = /^([A-Za-z][A-Za-z0-9_]*)-(\d+)$/u.exec(query.trim());
	return match === null ? void 0 : `${match[1].toUpperCase()}-${match[2]}`;
}
/** Jira's text index carries summary, description and comments -- never the
*  issue key -- so a bare ticket number ("5697") can never reach PSOS-5697
*  through `text ~`. The issue picker is the endpoint behind Jira's own quick
*  search and does match keys; its hits become the key filter the normal
*  search then reads the display fields from. */
function pickerKeys(value, number) {
	const sections = record$10(value)?.sections;
	if (!Array.isArray(sections)) return [];
	const keys = [];
	for (const section of sections) {
		const issues = record$10(section)?.issues;
		if (!Array.isArray(issues)) continue;
		for (const issue of issues) {
			const raw = record$10(issue)?.key;
			const key = ticketKeyOf(typeof raw === "string" ? raw : "");
			if (key !== void 0 && key.endsWith(`-${number}`) && !keys.includes(key)) keys.push(key);
		}
	}
	return keys;
}
/** Keys arrive validated by `ticketKeyOf`, so they cannot break out of the quotes. */
function keyJql(keys) {
	return `key in (${keys.map((key) => `"${key}"`).join(", ")}) ORDER BY updated DESC`;
}
function buildJql(query) {
	const trimmed = query.trim().slice(0, MAX_QUERY_CHARS);
	if (trimmed.length === 0) return "statusCategory != Done ORDER BY updated DESC";
	const key = ticketKeyOf(trimmed);
	if (key !== void 0) return `key = "${key}"`;
	return `text ~ "${trimmed.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"")}*" ORDER BY updated DESC`;
}
function parseTickets(value, siteUrl) {
	const issues = record$10(value)?.issues;
	if (!Array.isArray(issues)) return [];
	const tickets = [];
	for (const item of issues) {
		const issue = record$10(item);
		const fields = record$10(issue?.fields);
		if (issue === void 0 || typeof issue.key !== "string" || fields === void 0) continue;
		const status = record$10(fields.status)?.name;
		const type = record$10(fields.issuetype)?.name;
		tickets.push({
			key: issue.key,
			summary: typeof fields.summary === "string" ? fields.summary.slice(0, 256) : "",
			url: `${siteUrl}/browse/${issue.key}`,
			...typeof status === "string" ? { status } : {},
			...typeof type === "string" ? { type } : {}
		});
		if (tickets.length >= MAX_RESULTS) break;
	}
	return tickets;
}
function statusOf(store) {
	if (store === void 0) return { connected: false };
	return {
		connected: true,
		siteUrl: store.siteUrl,
		email: store.email,
		...store.displayName === void 0 ? {} : { displayName: store.displayName }
	};
}
/** Jira Cloud access through the user's API token (Basic auth). */
var JiraService = class {
	#storePath;
	#fetch;
	constructor(options = {}) {
		this.#storePath = options.storePath ?? dshHomePath("plugins", "dsh-claude", "jira.json");
		this.#fetch = options.fetch ?? globalThis.fetch;
	}
	async status() {
		return statusOf(await this.#read());
	}
	async connect(input) {
		const siteUrl = normalizeSiteUrl(input.siteUrl);
		const email = input.email.trim();
		const apiToken = input.apiToken.trim();
		if (email.length === 0 || email.length > 320 || apiToken.length === 0 || apiToken.length > 4096) throw new JiraError("invalid-credentials", "An account email and API token are required.");
		const connection = {
			siteUrl,
			email,
			apiToken
		};
		const myself = record$10(await this.#json(connection, "/rest/api/3/myself"));
		const displayName = typeof myself?.displayName === "string" ? myself.displayName : void 0;
		const accountId = typeof myself?.accountId === "string" ? myself.accountId : void 0;
		const store = {
			...connection,
			...displayName === void 0 ? {} : { displayName },
			...accountId === void 0 ? {} : { accountId }
		};
		await this.#write(store);
		return statusOf(store);
	}
	/** Assign a ticket to the connected account (used once a ticket's worktree exists). */
	async assignToMe(key) {
		const store = await this.#read();
		if (store === void 0) throw new JiraError("not-connected", "Connect Jira in Settings first.");
		const ticket = ticketKeyOf(key);
		if (ticket === void 0) throw new JiraError("invalid-request", "The ticket key is invalid.");
		let accountId = store.accountId;
		if (accountId === void 0) {
			const myself = record$10(await this.#json(store, "/rest/api/3/myself"));
			if (typeof myself?.accountId !== "string") throw new JiraError("jira-failed", "The Jira account id is unavailable.");
			accountId = myself.accountId;
			await this.#write({
				...store,
				accountId
			});
		}
		await this.#json(store, `/rest/api/3/issue/${ticket}/assignee`, {
			method: "PUT",
			body: { accountId }
		});
	}
	async disconnect() {
		await rm(this.#storePath, { force: true });
	}
	async search(query) {
		const store = await this.#read();
		if (store === void 0) throw new JiraError("not-connected", "Connect Jira in Settings first.");
		const params = new URLSearchParams({
			jql: await this.#searchJql(store, query.trim().slice(0, MAX_QUERY_CHARS)),
			maxResults: String(MAX_RESULTS),
			fields: "summary,status,issuetype"
		});
		let body;
		try {
			body = await this.#json(store, `/rest/api/3/search/jql?${params.toString()}`);
		} catch (error) {
			if (!(error instanceof JiraError && error.code === "not-found")) throw error;
			body = await this.#json(store, `/rest/api/3/search?${params.toString()}`);
		}
		return parseTickets(body, store.siteUrl);
	}
	/** A bare ticket number resolves through the picker; everything else is JQL.
	*  A site that cannot serve the picker falls back to the text search rather
	*  than failing the whole lookup. */
	async #searchJql(store, query) {
		if (!/^\d+$/u.test(query)) return buildJql(query);
		const keys = await this.#json(store, `/rest/api/3/issue/picker?query=${encodeURIComponent(query)}`).then((body) => pickerKeys(body, query), () => []);
		return keys.length === 0 ? buildJql(query) : keyJql(keys);
	}
	async #json(connection, path, init = {}) {
		let response;
		try {
			response = await this.#fetch(`${connection.siteUrl}${path}`, {
				method: init.method ?? "GET",
				headers: {
					accept: "application/json",
					authorization: `Basic ${Buffer.from(`${connection.email}:${connection.apiToken}`).toString("base64")}`,
					...init.body === void 0 ? {} : { "content-type": "application/json" }
				},
				...init.body === void 0 ? {} : { body: JSON.stringify(init.body) },
				signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
			});
		} catch {
			throw new JiraError("unreachable", "The Jira site could not be reached.");
		}
		if (response.status === 401 || response.status === 403) throw new JiraError("unauthorized", "Jira rejected the credentials.");
		if (response.status === 404) throw new JiraError("not-found", "The Jira endpoint was not found.");
		if (!response.ok) throw new JiraError("jira-failed", `Jira responded with HTTP ${response.status}.`);
		if (response.status === 204) return void 0;
		try {
			return await response.json();
		} catch {
			throw new JiraError("jira-failed", "Jira returned an invalid response.");
		}
	}
	async #read() {
		let text;
		try {
			text = await readFile(this.#storePath, "utf8");
		} catch (error) {
			if (error.code === "ENOENT") return void 0;
			throw error;
		}
		if (Buffer.byteLength(text) > MAX_STORE_BYTES) return void 0;
		const input = record$10(JSON.parse(text));
		if (input === void 0 || typeof input.siteUrl !== "string" || typeof input.email !== "string" || typeof input.apiToken !== "string") return void 0;
		return {
			siteUrl: input.siteUrl,
			email: input.email,
			apiToken: input.apiToken,
			...typeof input.displayName === "string" ? { displayName: input.displayName } : {},
			...typeof input.accountId === "string" ? { accountId: input.accountId } : {}
		};
	}
	async #write(store) {
		await mkdir(dirname(this.#storePath), {
			recursive: true,
			mode: 448
		});
		const temporary = `${this.#storePath}.${process.pid}.${randomUUID()}.tmp`;
		try {
			await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, {
				encoding: "utf8",
				mode: 384,
				flag: "wx"
			});
			await chmod(temporary, 384);
			await rename(temporary, this.#storePath);
		} finally {
			await rm(temporary, { force: true }).catch(() => void 0);
		}
	}
};
//#endregion
//#region src/jira-routes.ts
const MAX_BODY_BYTES$8 = 8192;
function record$9(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** The wrapper enforces the byte cap; its plain rejection is translated back
*  into the JiraError shape the panel already knows how to render. */
async function readJson$7(io) {
	let body;
	try {
		body = await io.body(MAX_BODY_BYTES$8);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new JiraError("body-too-large", "The request body is too large.");
	}
	const value = record$9(body);
	if (value === void 0) throw new JiraError("invalid-request", "The request body is invalid.");
	return value;
}
function string(input, key) {
	const value = input[key];
	if (typeof value !== "string") throw new JiraError("invalid-request", `The ${key} field is required.`);
	return value;
}
function registerJiraRoute(ctx, service) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "prefix",
		path: CLAUDE_JIRA_PATH,
		methods: ["GET", "POST"],
		budget: "git",
		handler: async (io) => {
			const url = io.url;
			try {
				if (url.pathname === `/plugins/dsh-claude/jira/status`) {
					if (io.method !== "GET") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: await service.status()
					};
				}
				if (url.pathname === `/plugins/dsh-claude/jira/connect`) {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$7(io);
					return {
						status: 200,
						value: await service.connect({
							siteUrl: string(input, "siteUrl"),
							email: string(input, "email"),
							apiToken: string(input, "apiToken")
						})
					};
				}
				if (url.pathname === `/plugins/dsh-claude/jira/disconnect`) {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					await service.disconnect();
					return {
						status: 200,
						value: { connected: false }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/jira/assign`) {
					if (io.method !== "POST") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					const input = await readJson$7(io);
					await service.assignToMe(string(input, "key"));
					return {
						status: 200,
						value: { assigned: true }
					};
				}
				if (url.pathname === `/plugins/dsh-claude/jira/search`) {
					if (io.method !== "GET") return {
						status: 405,
						value: { error: "method not allowed" }
					};
					return {
						status: 200,
						value: { tickets: await service.search(url.searchParams.get("query") ?? "") }
					};
				}
				return {
					status: 404,
					value: { error: "not found" }
				};
			} catch (error) {
				if (error instanceof JiraError) return {
					status: 409,
					value: {
						error: error.code,
						message: error.message
					}
				};
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: {
						error: "jira-unavailable",
						message: "Jira is unavailable."
					}
				};
			}
		}
	});
}
//#endregion
//#region src/ask.ts
const MAX_SELECTION_CHARS = 8e3;
const MAX_CONTEXT_CHARS = 16e3;
const MAX_QUESTION_CHARS = 2e3;
const ASK_TIMEOUT_MS = 18e4;
const MAX_STDERR_BYTES = 65536;
const MAX_TOOL_SUMMARY_CHARS = 160;
const READ_ONLY_TOOLS = [
	"Read",
	"Grep",
	"Glob"
];
var AskError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "AskError";
		this.code = code;
	}
};
function fence(value) {
	return `"""\n${value.replaceAll("\"\"\"", "\" \" \"")}\n"""`;
}
function askPrompt(request) {
	const selection = request.selection.trim().slice(0, MAX_SELECTION_CHARS);
	const context = (request.context ?? "").trim().slice(0, MAX_CONTEXT_CHARS);
	const question = request.question.trim().slice(0, MAX_QUESTION_CHARS);
	return [
		"You are answering a follow-up question about part of an earlier assistant reply in this project.",
		"",
		"Selected passage:",
		fence(selection),
		...context.length === 0 || context === selection ? [] : [
			"",
			"Surrounding reply, for context only:",
			fence(context)
		],
		"",
		`Question: ${question}`,
		"",
		"Answer the question directly and concisely, in the same language as the question. Use Markdown.",
		"Only the read-only tools Read, Grep, and Glob are available; use them when the answer depends on project code, otherwise answer from the passage."
	].join("\n");
}
/** CLI effort for a session thinking mode; `off` and unknown modes send nothing. */
function effortFor(thinkingMode) {
	if (thinkingMode === void 0 || thinkingMode === "off") return void 0;
	if (thinkingMode === "ultracode") return "max";
	return [
		"low",
		"medium",
		"high",
		"max"
	].includes(thinkingMode) ? thinkingMode : void 0;
}
function askArguments(preferences) {
	const effort = effortFor(preferences.thinkingMode);
	return [
		"-p",
		"--output-format",
		"stream-json",
		"--verbose",
		"--include-partial-messages",
		"--strict-mcp-config",
		"--mcp-config",
		"{\"mcpServers\":{}}",
		...preferences.model === void 0 || preferences.model === "default" ? [] : ["--model", preferences.model],
		...effort === void 0 ? [] : ["--effort", effort],
		"--tools",
		...READ_ONLY_TOOLS,
		"--allowedTools",
		...READ_ONLY_TOOLS
	];
}
function record$8(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** One-line description of a tool call, mirroring the main window's step titles. */
function toolSummary(input) {
	const fields = record$8(input);
	if (fields === void 0) return void 0;
	const candidate = [
		fields.command,
		fields.pattern,
		fields.file_path,
		fields.path,
		fields.query
	].find((value) => typeof value === "string" && value.length > 0);
	return (typeof candidate === "string" ? candidate : JSON.stringify(fields)).replaceAll(/\s+/gu, " ").trim().slice(0, MAX_TOOL_SUMMARY_CHARS);
}
function eventsOfStreamLine(line) {
	let parsed;
	try {
		parsed = record$8(JSON.parse(line));
	} catch {
		return [];
	}
	if (parsed === void 0) return [];
	if (parsed.type === "system" && parsed.subtype === "init") return [{
		type: "status",
		text: "ready"
	}];
	if (parsed.type === "stream_event") {
		const event = record$8(parsed.event);
		if (event?.type === "content_block_start") {
			const block = record$8(event.content_block);
			if (block?.type === "tool_use" && typeof block.id === "string" && typeof block.name === "string") return [{
				type: "tool",
				id: block.id,
				phase: "start",
				name: block.name
			}];
			return [];
		}
		const delta = record$8(event?.delta);
		if (event?.type !== "content_block_delta" || delta === void 0) return [];
		if (delta.type === "text_delta" && typeof delta.text === "string") return [{
			type: "text",
			text: delta.text
		}];
		if (delta.type === "thinking_delta" && typeof delta.thinking === "string") return [{
			type: "thinking",
			text: delta.thinking
		}];
		return [];
	}
	if (parsed.type === "assistant" || parsed.type === "user") {
		const content = record$8(parsed.message)?.content;
		if (!Array.isArray(content)) return [];
		const events = [];
		for (const item of content) {
			const block = record$8(item);
			if (block?.type === "tool_use" && typeof block.id === "string" && typeof block.name === "string") {
				const summary = toolSummary(block.input);
				events.push({
					type: "tool",
					id: block.id,
					phase: "input",
					name: block.name,
					...summary === void 0 ? {} : { summary }
				});
			} else if (block?.type === "tool_result" && typeof block.tool_use_id === "string") events.push({
				type: "tool",
				id: block.tool_use_id,
				phase: "done",
				...block.is_error === true ? { error: true } : {}
			});
		}
		return events;
	}
	if (parsed.type === "result" && typeof parsed.result === "string") return [{
		type: "result",
		text: parsed.result
	}];
	return [];
}
/** One-shot Claude Code query answering a question about selected reply text. */
var AskService = class {
	#runtime;
	#executablePath;
	#processEnv;
	/** @param processEnv - what a CLI for this model needs beyond the Host's
	*  environment; a gateway model gets the gateway's address and key. */
	constructor(runtime, executablePath, processEnv = async () => void 0) {
		this.#runtime = runtime;
		this.#executablePath = executablePath;
		this.#processEnv = processEnv;
	}
	async ask(cwd, request, preferences, onEvent, signal) {
		if (request.question.trim().length === 0 || request.selection.trim().length === 0) throw new AskError("invalid-request", "A selection and a question are required.");
		if (this.#executablePath.length === 0) throw new AskError("claude-unavailable", "Claude Code is unavailable.");
		const env = preferences.model === void 0 ? void 0 : await this.#processEnv(preferences.model);
		const timeout = AbortSignal.timeout(ASK_TIMEOUT_MS);
		const handle = this.#runtime.spawn({
			argv: [this.#executablePath, ...askArguments(preferences)],
			cwd,
			stdio: {
				stdin: { data: askPrompt(request) },
				stdout: "pipe",
				stderr: { maxBytes: MAX_STDERR_BYTES }
			},
			graceMs: 1e3,
			signal: signal === void 0 ? timeout : AbortSignal.any([signal, timeout]),
			env: env ?? {}
		});
		const stdout = handle.stdout;
		if (stdout === void 0) throw new AskError("ask-failed", "Claude output is unavailable.");
		const decoder = new StringDecoder("utf8");
		let buffer = "";
		let emitted = false;
		let result;
		const consume = (line) => {
			for (const event of eventsOfStreamLine(line)) {
				if (event.type === "result") {
					result = event.text;
					continue;
				}
				if (event.type !== "tool" && event.text.length === 0) continue;
				if (event.type === "text") emitted = true;
				onEvent(event);
			}
		};
		for await (const chunk of stdout) {
			buffer += typeof chunk === "string" ? chunk : decoder.write(chunk);
			const lines = buffer.split("\n");
			buffer = lines.pop() ?? "";
			for (const line of lines) if (line.trim().length > 0) consume(line);
		}
		buffer += decoder.end();
		if (buffer.trim().length > 0) consume(buffer);
		const outcome = await handle.done;
		if (!emitted && result !== void 0 && result.length > 0) {
			emitted = true;
			onEvent({
				type: "text",
				text: result
			});
		}
		if (!emitted) {
			if (signal?.aborted === true) throw new AskError("aborted", "The question was cancelled.");
			if (timeout.aborted) throw new AskError("timeout", "Claude took too long to answer.");
			const stderr = handle.collected.stderr?.readFrom(0).text.trim().split(/\r?\n/u).filter((line) => line.length > 0).at(-1);
			throw new AskError("ask-failed", stderr !== void 0 && stderr.length > 0 ? stderr : `Claude exited with code ${String(outcome.exitCode)}.`);
		}
	}
};
//#endregion
//#region src/ask-routes.ts
const MAX_BODY_BYTES$7 = 131072;
const MAX_SESSION_ID_CHARS$6 = 1024;
/** Two sessions may await an answer at once; a third evicts the oldest. */
const MAX_CONCURRENT_ASKS = 2;
function record$7(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function askRequest(input) {
	if (typeof input.selection !== "string" || typeof input.question !== "string" || input.context !== void 0 && typeof input.context !== "string") throw new AskError("invalid-request", "The selection and question fields are required.");
	return {
		selection: input.selection,
		question: input.question,
		...typeof input.context === "string" ? { context: input.context } : {}
	};
}
function ndjson(res, value) {
	res.write(`${JSON.stringify(value)}\n`);
}
/** A stream route rather than a unary one: the answer is written as it arrives,
*  so the deadline stays where the work is — `ASK_TIMEOUT_MS` inside the
*  service, fused there with the disconnect signal — instead of a route budget
*  that would cut a legitimate long answer off mid-sentence. */
function registerAskRoute(ctx, service, cwdForSession, preferencesFor) {
	registerPluginRoute(ctx, {
		mode: "stream",
		kind: "exact",
		path: CLAUDE_ASK_PATH,
		methods: ["POST"],
		maxConcurrent: MAX_CONCURRENT_ASKS,
		streamKey: (url) => url.searchParams.get("sessionId") ?? "",
		handler: async (res, io) => {
			let cwd;
			let request;
			let sessionId;
			try {
				const value = io.url.searchParams.get("sessionId");
				if (value === null || value.length === 0 || value.length > MAX_SESSION_ID_CHARS$6) throw new AskError("invalid-session", "The session is invalid.");
				sessionId = value;
				const resolved = cwdForSession(sessionId);
				if (resolved === void 0) throw new AskError("session-unavailable", "The Claude session is unavailable.");
				cwd = resolved;
				const body = record$7(await io.body(MAX_BODY_BYTES$7));
				if (body === void 0) throw new AskError("invalid-request", "The request body is invalid.");
				request = askRequest(body);
			} catch (error) {
				if (error instanceof AskError) return json(res, 409, {
					error: error.code,
					message: error.message
				});
				if (error instanceof SyntaxError) return json(res, 400, { error: "invalid-json" });
				return json(res, 500, {
					error: "ask-unavailable",
					message: "The question could not be sent."
				});
			}
			res.writeHead(200, {
				"content-type": "application/x-ndjson; charset=utf-8",
				"cache-control": "no-store",
				"x-content-type-options": "nosniff"
			});
			res.flushHeaders?.();
			try {
				await service.ask(cwd, request, preferencesFor(sessionId) ?? {}, (event) => {
					ndjson(res, event.type === "text" ? {
						type: "delta",
						text: event.text
					} : event);
				}, io.signal);
				ndjson(res, { type: "done" });
			} catch (error) {
				ndjson(res, {
					type: "error",
					code: error instanceof AskError ? error.code : "ask-unavailable",
					message: error instanceof AskError ? error.message : "The question could not be answered."
				});
			}
		}
	});
}
//#endregion
//#region src/review-comment-routes.ts
const MAX_BODY_BYTES$6 = 16384;
const MAX_SESSION_ID_CHARS$5 = 1024;
function record$6(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$6(io) {
	let parsed;
	try {
		parsed = await io.body(MAX_BODY_BYTES$6);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new ReviewCommentError("body-too-large", "The request body is too large.");
	}
	const value = record$6(parsed);
	if (value === void 0) throw new ReviewCommentError("invalid-request", "The request body is invalid.");
	return value;
}
function sessionIdFromUrl(url) {
	const value = url.searchParams.get("sessionId");
	if (value === null || value.length === 0 || value.length > MAX_SESSION_ID_CHARS$5) throw new ReviewCommentError("invalid-session", "The session is invalid.");
	return value;
}
function registerReviewCommentRoute(ctx, store, ownsSession) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "prefix",
		path: CLAUDE_REVIEW_COMMENT_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const sessionId = sessionIdFromUrl(io.url);
				if (!ownsSession(sessionId)) throw new ReviewCommentError("session-unavailable", "The Claude session is unavailable.");
				const pathname = io.url.pathname;
				if (pathname === "/plugins/dsh-claude/review-comments") {
					const input = await readJson$6(io);
					return {
						status: 200,
						value: { comment: store.add(sessionId, {
							path: input.path,
							line: input.line,
							startLine: input.startLine,
							side: input.side,
							text: input.text
						}) }
					};
				}
				if (pathname === `/plugins/dsh-claude/review-comments/clear`) return {
					status: 200,
					value: { removed: store.drain(sessionId).length }
				};
				if (pathname === `/plugins/dsh-claude/review-comments/remove`) {
					const input = await readJson$6(io);
					if (typeof input.id !== "string" || input.id.length === 0 || input.id.length > 128) throw new ReviewCommentError("invalid-request", "The comment id is invalid.");
					return {
						status: 200,
						value: { removed: store.remove(sessionId, input.id) }
					};
				}
				return {
					status: 404,
					value: { error: "not found" }
				};
			} catch (error) {
				if (error instanceof ReviewCommentError) return {
					status: 409,
					value: {
						error: error.code,
						message: error.message
					}
				};
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: {
						error: "review-comment-unavailable",
						message: "Review comments are unavailable."
					}
				};
			}
		}
	});
}
//#endregion
//#region src/plan-feedback-routes.ts
const MAX_BODY_BYTES$5 = 65536;
const MAX_SESSION_ID_CHARS$4 = 1024;
const MAX_TOOL_USE_ID_CHARS = 256;
function record$5(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$5(io) {
	let parsed;
	try {
		parsed = await io.body(MAX_BODY_BYTES$5);
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		throw new PlanFeedbackError("body-too-large", "The request body is too large.");
	}
	const value = record$5(parsed);
	if (value === void 0) throw new PlanFeedbackError("invalid-request", "The request body is invalid.");
	return value;
}
/** Send one plan back for changes.
*
*  Unary rather than a stream: the panel hands over what the reviewer wrote
*  and the turn carries on in the transcript it was already watching. Answers
*  409 when nothing is waiting, which is what the panel shows if the approval
*  dialog was answered while the reviewer was still typing. */
function registerPlanFeedbackRoute(ctx, gate, ownsSession) {
	registerPluginRoute(ctx, {
		mode: "unary",
		budget: "fast",
		kind: "exact",
		path: CLAUDE_PLAN_FEEDBACK_PATH,
		methods: ["POST"],
		handler: async (io) => {
			try {
				const sessionId = io.url.searchParams.get("sessionId");
				if (sessionId === null || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS$4) return {
					status: 400,
					value: { error: "invalid-session" }
				};
				if (!ownsSession(sessionId)) return {
					status: 409,
					value: { error: "session-unavailable" }
				};
				const body = await readJson$5(io);
				const toolUseId = body.toolUseId;
				if (typeof toolUseId !== "string" || toolUseId.length === 0 || toolUseId.length > MAX_TOOL_USE_ID_CHARS) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				const notes = planNotesOf(body.notes);
				if (!gate.submit(toolUseId, notes)) return {
					status: 409,
					value: { error: "plan-settled" }
				};
				return {
					status: 200,
					value: { ok: true }
				};
			} catch (error) {
				if (error instanceof PlanFeedbackError) return {
					status: 400,
					value: {
						error: error.code,
						message: error.message
					}
				};
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: { error: "plan-feedback-unavailable" }
				};
			}
		}
	});
}
//#endregion
//#region src/client-diagnostics-routes.ts
/** Enough for a message plus a trimmed stack; the client caps its own volume. */
const MAX_DIAGNOSTIC_BYTES = 8192;
const MAX_DETAIL_CHARS = 2e3;
const MAX_KIND_CHARS = 60;
/** `POST <path>` with `{ kind, detail }`: write one renderer finding to the Host log.
*
*  The renderer has no other way to speak. A Slot entry that throws is caught
*  by the Host's Slot system and dropped, the shipped Desktop opens no
*  DevTools, and startup still reports `rendererStatus: "healthy"` — so a
*  plugin whose UI died silently is indistinguishable from a working one.
*  Every finding here is data written by this package's own client half, but
*  it is still bounded and redacted like any other untrusted input. */
function registerClaudeClientDiagnosticsRoute(ctx) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_CLIENT_DIAGNOSTICS_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const body = await io.body(MAX_DIAGNOSTIC_BYTES);
				const kind = typeof body?.kind === "string" ? body.kind.slice(0, MAX_KIND_CHARS) : "unknown";
				const detail = typeof body?.detail === "string" ? body.detail : "";
				if (detail === "") return {
					status: 400,
					value: { error: "invalid-request" }
				};
				const line = `dsh-claude client [${kind}]: ${redactText(detail, MAX_DETAIL_CHARS)}`;
				ctx.logger.warn(line);
				console.warn(line);
				return {
					status: 200,
					value: { ok: true }
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 400,
					value: { error: "invalid-request" }
				};
			}
		}
	});
}
//#endregion
//#region src/rewind-routes.ts
const MAX_BODY_BYTES$4 = 4096;
const MAX_SESSION_ID_CHARS$3 = 1024;
function record$4(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
/** An oversized body fails the same field checks as a missing one; only
*  malformed JSON is worth reporting separately. */
async function readJson$4(io) {
	try {
		return record$4(await io.body(MAX_BODY_BYTES$4));
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		return;
	}
}
/** `POST <path>` with `{ sessionId, seq, restoreFiles? }`: hide that surface
*  event and every later one, and arm Claude to resume before the turn it
*  opened. With `restoreFiles`, the checkout is also put back to the tree that
*  turn was admitted against.
*
*  The conversation rewind is what the user confirmed, so it lands first and
*  stands on its own; a checkout that cannot be restored — no snapshot, a
*  collected tree, no git — reports `filesRestored: false` rather than
*  failing the rewind. */
function registerClaudeRewindRoute(ctx, sidecar, access) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_REWIND_PATH,
		methods: ["POST"],
		budget: "git",
		handler: async (io) => {
			try {
				const input = await readJson$4(io);
				const sessionId = input?.sessionId;
				const seq = input?.seq;
				if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS$3 || typeof seq !== "number" || !Number.isSafeInteger(seq) || seq < 0) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				const events = access.eventsFor(sessionId);
				if (events === void 0) return {
					status: 409,
					value: { error: "session-unavailable" }
				};
				if (access.busy(sessionId)) return {
					status: 409,
					value: { error: "session-busy" }
				};
				const current = (await sidecar.read(sessionId)).rewind ?? EMPTY_REWIND_STATE;
				const planned = planRewind(current, events, seq);
				if (planned === void 0) return {
					status: 409,
					value: { error: "seq-unavailable" }
				};
				const tree = input?.restoreFiles === true ? rewindRestoreTree(current, events, seq) : void 0;
				await sidecar.writeRewind(sessionId, planned, turnAtOrAfter(events, seq));
				await access.reset(sessionId);
				const filesRestored = tree === void 0 || access.restoreFiles === void 0 ? false : await access.restoreFiles(sessionId, tree).catch(() => false);
				return {
					status: 200,
					value: {
						ranges: planned.ranges,
						filesRestored
					}
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: { error: "rewind-unavailable" }
				};
			}
		}
	});
}
//#endregion
//#region src/away-summary.ts
/** A short recap for an owner who comes back to a Claude session.
*
*  Claude Code's terminal shows a recap after the user was away; this is the
*  same idea for the DSH page. The live Claude process must not answer it,
*  for the same reasons as the session title (session-title.ts) and the
*  Timeline report (timeline-report.ts): the question would land in the
*  user's transcript and context. A separate one-shot turn reads a flattened,
*  size-capped copy of what the session log holds since the owner left.
*
*  Route: the Claude subscription, on the title tier. The Settings page can put
*  the OpenCode Go route (go-route.ts) first. It is not the default, because it
*  sends a wider slice of session text than a title to another provider.
*
*  The turn loads no settings file. A user settings `env` block overrides the
*  endpoint and the `haiku` alias of the process environment, and on a host
*  whose Claude Code goes through a magpie gateway the alias named a routing
*  group that also serves other upstreams and the Anthropic API. So
*  the route reads only the gateway address and its token from that file and
*  asks for magpie's subscription model id; with no gateway, the CLI uses its
*  own Claude sign-in. A gateway that does not know the id fails the recap,
*  and nothing is sent elsewhere. */
/** Lines the plugin writes in place of an answer; they report no work. */
const PLACEHOLDER_ANSWERS = /* @__PURE__ */ new Set([SCHEDULED_TURN_ALREADY_SHOWN]);
/** The title tier: cheap, and it writes in the language it reads. */
const AWAY_RECAP_MODEL = SESSION_TITLE_MODEL;
/** Backstop: a cold CLI start plus one Haiku reply routinely passes ten
*  seconds (session-title.ts). */
const AWAY_RECAP_TIMEOUT_MS = 6e4;
/** Session text sent, counted from the newest message. */
const AWAY_CONTEXT_MAX_CHARS = 12e3;
const RECAP_MAX_SENTENCES = 3;
const RECAP_SYSTEM_PROMPT = "You write a short recap for a user who stepped away from a coding session and has come back. Use only facts in the record. Answer with the recap only.";
const RECAP_QUESTION = "In 1 to 3 short sentences, in the language the user writes in, say what happened while the user was away: what finished, what failed, and what now waits on the user.";
/** magpie's id for Haiku on the signed-in Claude Code subscription. Its
*  `auto/` group ids may pick another provider. */
const GATEWAY_RECAP_MODEL = "claude/claude-haiku-5-5";
/** Variables that pick the endpoint, credentials or model of a Claude Code
*  turn. The recap sets its own and drops the rest. */
const ROUTE_VARIABLE = /^(?:ANTHROPIC_|CLAUDE_CODE_USE_|AWS_BEARER_TOKEN_BEDROCK$)/u;
function userSettingsEnv(file) {
	try {
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		const env = parsed !== null && typeof parsed === "object" ? parsed.env : void 0;
		return env !== null && typeof env === "object" && !Array.isArray(env) ? env : {};
	} catch {
		return {};
	}
}
/** The routes tried in order: the Claude subscription, after the OpenCode Go
*  route when that is the choice and its key is set up here. */
function recapRoutes(choice, settingsFile = join(homedir(), ".claude", "settings.json"), base = process.env) {
	const env = { OPENVIKING_MEMORY_ENABLED: "0" };
	for (const [name, value] of Object.entries(base)) if (!ROUTE_VARIABLE.test(name)) env[name] = value;
	const go = choice === "opencode-go" ? goRoute(SESSION_TITLE_GO_MODEL, env) : void 0;
	if (choice === "opencode-go" && go === void 0) console.warn("dsh-claude: recaps are set to OpenCode Go, but CLAUDE_GO_KEY_FILE gives no key; Claude writes this one");
	const first = go === void 0 ? [] : [go];
	const settings = userSettingsEnv(settingsFile);
	const gateway = settings.ANTHROPIC_BASE_URL;
	if (typeof gateway !== "string" || gateway.length === 0) return [...first, {
		model: AWAY_RECAP_MODEL,
		env
	}];
	env.ANTHROPIC_BASE_URL = gateway;
	for (const name of ["ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_API_KEY"]) {
		const value = settings[name];
		if (typeof value === "string") env[name] = value;
	}
	return [...first, {
		model: GATEWAY_RECAP_MODEL,
		env
	}];
}
function loose(events) {
	return events;
}
function blocks(value) {
	return Array.isArray(value) ? value : [];
}
/** A human prompt as text; injected context (file notices, skills) is not the owner's words. */
function humanText(event) {
	if (event.type !== "user/message") return void 0;
	const data = event.data;
	if (data.source?.kind !== "user") return void 0;
	const text = blocks(data.content).flatMap((block) => block.type === "text" && typeof block.text === "string" ? [block.text] : []).join("\n");
	return text.trim().length === 0 ? void 0 : `<user>\n${text}\n</user>`;
}
/** Claude's prose and the names of the tools it called. Thinking and tool
*  arguments stay out: they add size, not what happened. */
function assistantText(event) {
	if (event.type !== "assistant/message") return void 0;
	const message = event.data.message;
	const parts = blocks(message?.content).flatMap((block) => {
		if (block.type === "text" && typeof block.text === "string" && block.text.trim().length > 0 && !PLACEHOLDER_ANSWERS.has(block.text.trim())) return [block.text];
		if (block.type === "tool-call" && typeof block.name === "string") return [`[tool call ${block.name}]`];
		return [];
	});
	return parts.length === 0 ? void 0 : `<assistant>\n${parts.join("\n")}\n</assistant>`;
}
/** The record the recap turn reads: every human and assistant message after
*  `sinceSeq`, after the last human message at or before it (what the owner
*  asked for), cut from the oldest end to the budget. Plugin records,
*  earlier recaps included, and tool results never enter it. */
function awaySummaryContext(events, sinceSeq) {
	const log = loose(events);
	let orientation;
	const texts = [];
	for (const event of log) {
		if (event.seq <= sinceSeq) {
			orientation = humanText(event) ?? orientation;
			continue;
		}
		const text = humanText(event) ?? assistantText(event);
		if (text !== void 0) texts.push(text);
	}
	if (orientation !== void 0) texts.unshift(orientation);
	const kept = [];
	let size = 0;
	for (let at = texts.length - 1; at >= 0; at -= 1) {
		const text = texts[at];
		if (size + text.length > 12e3) {
			if (kept.length === 0) kept.unshift(`[start cut]\n${text.slice(text.length - AWAY_CONTEXT_MAX_CHARS)}`);
			break;
		}
		kept.unshift(text);
		size += text.length + 2;
	}
	const dropped = texts.length - kept.length;
	const history = kept.join("\n\n");
	return dropped > 0 ? `[${String(dropped)} earlier messages left out]\n\n${history}` : history;
}
function awaySummaryPrompt(context) {
	return `<record>\n${context}\n</record>\n\n${RECAP_QUESTION}`;
}
/** The reply as one line of at most 3 sentences and 400 characters. A full
*  stop in ASCII ends a sentence only before a space, so "v0.3.0" stays whole. */
function recapText(reply) {
	const flat = reply.replace(/\s+/gu, " ").trim();
	if (flat.length === 0) return "";
	const end = (flat.match(/.+?(?:[。！？]+|[.!?]+(?=\s|$)|$)/gu) ?? [flat]).slice(0, RECAP_MAX_SENTENCES).reduce((total, sentence) => total + sentence.length, 0);
	return flat.slice(0, end).trim().slice(0, 400);
}
/** The seq of the newest Claude output the recap can read: an assistant
*  message with text or a tool call. A bare turn end or an empty message
*  gives the recap turn nothing to report, so it does not count. */
function newestOutputSeq(events) {
	let newest;
	for (const event of loose(events)) if (assistantText(event) !== void 0) newest = event.seq;
	return newest;
}
/** The last seq an earlier recap covered. */
function lastRecapToSeq(events) {
	let covered;
	for (const event of loose(events)) {
		if (event.type !== "plugin:dsh-claude/recap") continue;
		const toSeq = event.data?.toSeq;
		if (typeof toSeq === "number") covered = toSeq;
	}
	return covered;
}
/** The highest seq written before `time` (epoch ms), or 0 when none was. */
function seqBefore(events, time) {
	let seq = 0;
	for (const event of loose(events)) if (event.time < time) seq = event.seq;
	return seq;
}
/** Run the one-shot turn and return the cleaned recap. Rejects on an empty
*  reply, so the caller writes nothing. */
async function summarizeAway(executablePath, request, factory = query, routes = recapRoutes(request.route)) {
	if (request.context.trim().length === 0) throw new Error("dsh-claude: the recap request carried no text");
	request.signal?.throwIfAborted();
	const prompt = awaySummaryPrompt(request.context);
	const lifetime = new AbortController();
	const abort = () => {
		lifetime.abort();
	};
	request.signal?.addEventListener("abort", abort, { once: true });
	const timer = setTimeout(abort, AWAY_RECAP_TIMEOUT_MS);
	timer.unref?.();
	try {
		let failure = /* @__PURE__ */ new Error("dsh-claude: no recap route");
		for (const [at, route] of routes.entries()) {
			lifetime.signal.throwIfAborted();
			const attempt = attemptController(lifetime.signal, at < routes.length - 1 ? AWAY_RECAP_TIMEOUT_MS / 2 : void 0);
			try {
				const query = factory({
					prompt,
					options: {
						cwd: tmpdir(),
						abortController: attempt.controller,
						model: route.model,
						systemPrompt: RECAP_SYSTEM_PROMPT,
						tools: [],
						allowedTools: [],
						persistSession: false,
						settingSources: [],
						maxTurns: 1,
						env: route.env ?? {
							...process.env,
							OPENVIKING_MEMORY_ENABLED: "0"
						},
						...executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }
					}
				});
				for await (const message of query) {
					if (message.type !== "result" || message.subtype !== "success" || message.is_error === true) continue;
					const text = recapText(message.result);
					if (text.length > 0) return text;
					break;
				}
				failure = /* @__PURE__ */ new Error("dsh-claude: the recap turn produced no recap");
			} catch (error) {
				if (lifetime.signal.aborted) throw error;
				failure = error;
			} finally {
				attempt.done();
			}
			const next = routes[at + 1];
			if (next !== void 0) console.warn(`dsh-claude: away recap on ${route.model} failed, ${next.model} is next: ${redactText(failure instanceof Error ? failure.message : String(failure), 200)}`);
		}
		throw failure;
	} finally {
		clearTimeout(timer);
		request.signal?.removeEventListener("abort", abort);
		lifetime.abort();
	}
}
//#endregion
//#region src/away-summary-routes.ts
const MAX_BODY_BYTES$3 = 4096;
const MAX_SESSION_ID_CHARS$2 = 1024;
function record$3(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$3(io) {
	try {
		return record$3(await io.body(MAX_BODY_BYTES$3));
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		return;
	}
}
/** `POST <path>` with `{ sessionId, awayMs }`: the page says the owner is back
*  on a session after `awayMs` without looking at it. When Claude wrote
*  output in that time and no recap covers it yet, a one-shot turn writes a
*  recap record into the session log, which every open page draws.
*
*  The page cannot see log seqs, so it sends how long it was away and the
*  server finds the seq from event times, on its own clock.
*
*  The route answers at once and the recap runs on: the turn can take up to
*  a minute, and the record reaches the page through the log anyway. One
*  recap runs per session at a time; a failure writes nothing and is not
*  retried. */
function registerClaudeRecapRoute(ctx, access) {
	const now = access.now ?? Date.now;
	const running = /* @__PURE__ */ new Map();
	const skipped = (reason) => ({
		status: 200,
		value: {
			recap: "skipped",
			reason
		}
	});
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_RECAP_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const input = await readJson$3(io);
				const sessionId = input?.sessionId;
				const awayMs = input?.awayMs;
				if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS$2 || typeof awayMs !== "number" || !Number.isSafeInteger(awayMs) || awayMs < 0) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				const events = access.eventsFor(sessionId);
				if (events === void 0) return {
					status: 404,
					value: { error: "session-unavailable" }
				};
				if (!access.enabled()) return skipped("off");
				if (awayMs < 3e5) return skipped("short");
				if (running.has(sessionId)) return {
					status: 200,
					value: { recap: "running" }
				};
				const sinceSeq = seqBefore(events, now() - awayMs);
				const toSeq = newestOutputSeq(events);
				if (toSeq === void 0 || toSeq <= sinceSeq) return skipped("no-output");
				const covered = lastRecapToSeq(events);
				if (covered !== void 0 && covered >= toSeq) return skipped("covered");
				const write = access.writerFor(sessionId);
				if (write === void 0) return skipped("no-writer");
				const context = awaySummaryContext(events, sinceSeq);
				const job = access.summarize(context).then((reply) => {
					const text = recapText(reply);
					if (text.length > 0) write(RECAP_RECORD_TYPE, {
						text,
						fromSeq: sinceSeq + 1,
						toSeq,
						at: now()
					});
				}).catch((error) => {
					console.warn(`dsh-claude: away recap failed: ${redactText(error instanceof Error ? error.message : String(error), 500)}`);
				}).finally(() => {
					running.delete(sessionId);
				});
				running.set(sessionId, job);
				return {
					status: 200,
					value: { recap: "started" }
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: { error: "recap-unavailable" }
				};
			}
		}
	});
	return { settled: (sessionId) => running.get(sessionId) };
}
//#endregion
//#region src/background-task-routes.ts
const MAX_BODY_BYTES$2 = 4096;
const MAX_ID_CHARS = 1024;
function record$2(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
function id(value) {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_ID_CHARS ? value : void 0;
}
async function readJson$2(io) {
	try {
		return record$2(await io.body(MAX_BODY_BYTES$2));
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		return;
	}
}
/** `POST <path>` with `{ sessionId, toolUseId }`: the Ctrl+B of the terminal
*  for one blocking Bash call. Claude gets a "running in the background" result
*  at once and the command joins the Host job list. */
function registerClaudeBackgroundTaskRoute(ctx, access) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_BACKGROUND_TASK_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const input = await readJson$2(io);
				const sessionId = id(input?.sessionId);
				const toolUseId = id(input?.toolUseId);
				if (sessionId === void 0 || toolUseId === void 0) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				const outcome = await access.background(sessionId, toolUseId);
				return outcome === "moved" ? {
					status: 200,
					value: { outcome }
				} : {
					status: 409,
					value: { error: outcome }
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				return {
					status: 500,
					value: { error: "background-unavailable" }
				};
			}
		}
	});
}
//#endregion
//#region src/permission-mode-routes.ts
const MAX_BODY_BYTES$1 = 4096;
const MAX_SESSION_ID_CHARS$1 = 1024;
function record$1(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson$1(io) {
	try {
		return record$1(await io.body(MAX_BODY_BYTES$1));
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		return;
	}
}
/** `POST <path>` with `{ sessionId, mode }`: make `mode` the session's Claude
*  permission mode from its next turn, and move the Host's access preset
*  with it. The plugin's record lands first: it is what the next turn reads,
*  and a Host that declines the preset changes nothing about that. */
function registerClaudePermissionModeRoute(ctx, sidecar, access) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_PERMISSION_MODE_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const input = await readJson$1(io);
				const sessionId = input?.sessionId;
				const mode = input?.mode;
				if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS$1 || !isClaudePermissionMode(mode)) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				if (!access.ownsSession(sessionId)) return {
					status: 409,
					value: { error: "session-unavailable" }
				};
				if (access.busy(sessionId)) return {
					status: 409,
					value: { error: "session-busy" }
				};
				await sidecar.writePermissionMode(sessionId, mode);
				const sandbox = SANDBOX_BY_CLAUDE_MODE[mode];
				return {
					status: 200,
					value: {
						mode,
						sandbox,
						hostSynced: await access.applyHostPreset(sessionId, sandbox).catch((error) => {
							ctx.logger?.warn?.(`dsh-claude: Host preset ${sandbox} not applied for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`);
							return false;
						})
					}
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				throw error;
			}
		}
	});
}
//#endregion
//#region src/permission-mode-host.ts
/** Put the Host on the preset named after `sandbox`. Answers whether it took:
*  a Host with no preset service, or whose table lacks that entry, leaves
*  Claude to enforce the mode on its own. */
function applyHostPreset(access, agent, sandbox) {
	const presets = access.presets();
	if (presets === void 0 || !presets.names.includes(sandbox)) return false;
	presets.apply(agent.session, sandbox, (policy) => {
		access.setPolicy(agent, policy);
	});
	return true;
}
/** Put a session that has not chosen a mode on the sandbox its default needs.
*
*  The fold in permission-mode.ts lets the sandbox win over a mode it cannot
*  carry, which is right for a sandbox the user switched deliberately -- and
*  wrong for the one a fresh session merely inherited from the Host's default
*  preset, where it would quietly turn a configured `auto` into whatever that
*  preset means. So a new Claude session is moved onto its default's sandbox
*  once, at creation; a session that already chose its own mode is left alone.
*  @returns the sandbox the Host was put on, or undefined when nothing moved. */
function alignSessionWithDefault(access, agent, chosen, defaultMode) {
	if (chosen !== void 0) return void 0;
	const wanted = SANDBOX_BY_CLAUDE_MODE[defaultMode];
	if (sandboxModeOf(agent.session.snapshotEvents()) === wanted) return void 0;
	return applyHostPreset(access, agent, wanted) ? wanted : void 0;
}
//#endregion
//#region src/touched-repositories.ts
/** Which other repositories a session has written into.
*
*  A session is pinned to one checkout, but Claude writes wherever it is
*  pointed: a monorepo sibling, a dependency checked out next door. Those
*  edits never showed up anywhere -- no diff, no pull request -- because every
*  repository read keyed off the session's own cwd. The file tools' arguments
*  are already on the activity log, so the extra roots are derived from there
*  rather than tracked as new state. */
const FILE_TOOLS = /* @__PURE__ */ new Set([
	"Edit",
	"MultiEdit",
	"Write",
	"NotebookEdit"
]);
/** The activity detail is a redacted JSON string that may be cut short, so
*  these match one key each rather than parsing the document. */
const PATH_KEY = /"(?:file_path|notebook_path)"\s*:\s*"((?:[^"\\]|\\.)*)"/u;
const COMMAND_KEY = /"command"\s*:\s*"((?:[^"\\]|\\.)*)"/u;
/** An absolute path token in shell text: not the tail of a URL, a relative
*  path, a `$VAR` or a `NAME=` assignment, and not reaching into quotes or
*  shell punctuation. */
const PATH_TOKEN = String.raw`\/[\w.@+~-]+(?:\/[\w.@+~-]+)*`;
/** Going there: every relative path that follows is inside. Counted only when
*  something is changed while there (MUTATES, up to the next one of these) --
*  `cd repo && git grep` is reading, and `cd repo && git worktree add /tmp/w;
*  cd /tmp/w && git commit` changed the worktree, not the checkout. */
const GO_CONTEXTS = [new RegExp(String.raw`(?:^|[;&|(]\s*)(?:cd|pushd)\s+(${PATH_TOKEN})`, "gmu"), new RegExp(String.raw`\bgit\s+-C\s+(${PATH_TOKEN})`, "gu")];
/** Anything in a command that writes where it stands: a redirect to a
*  relative file, an in-place edit, a file operation,
*  a git command that moves the checkout or its history. */
const MUTATES = /(?<![\d&=-])>{1,2}[ \t]*(?=[\w.])|\btee\s|\bsed\s+-i|\bperl\s+-\S*i|\b(?:mkdir|touch|rm|cp|mv|install|patch)\s|\bopen\([^)]*['"][wa]['"]|\bgit\s+(?:-C\s+\S+\s+)?(?:add|am|apply|checkout|cherry-pick|commit|merge|mv|pull|push|rebase|reset|restore|revert|rm|stash|switch|tag)\b|\bgh\s+pr\s+create\b/u;
/** Where a stretch of the command ends: any change of directory, relative too. */
const LEAVES = /(?:^|[;&|(]\s*)(?:cd|pushd|popd)\b/gmu;
/** Double-quoted text and heredoc bodies are arguments (a PR body, a note,
*  a grep pattern), not shell. */
const QUOTED = /"(?:[^"\\]|\\.)*"|<<-?\s*['"]?(\w+)['"]?[^\n]*\n[\s\S]*?\n\1(?=\n|$)/gu;
/** Where a command goes to work or writes: the shell forms Claude actually
*  uses under full access. Reading a path (grep, cat, ls) is not touching it. */
const WRITE_CONTEXTS = [
	new RegExp(String.raw`\bgit\s+worktree\s+add\s+(?:-\S+\s+)*(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`>{1,2}\s*(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`\btee\s+(?:-\S+\s+)*(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`\bmkdir\s+(?:-\S+\s+)*(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`\bsed[ \t]+-i[^\s;&|]*[ \t]+(?:(?:'[^'\n]*'|"[^"\n]*"|[^\s;&|]+)[ \t]+)+?(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`\b(?:cp|mv|install)[ \t]+(?:[^\s;&|]+[ \t]+)+?(${PATH_TOKEN})`, "gu"),
	new RegExp(String.raw`\bopen\(\s*['"](${PATH_TOKEN})['"]\s*,\s*['"][wa]`, "gu")
];
/** A pathological command (a generated file list) must not turn into a
*  hundred git probes. */
const MAX_PATHS_PER_COMMAND = 50;
const PULL_REQUEST_URL = /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/pull\/(\d{1,9})(?![\d])/gu;
const MAX_PULL_REQUESTS = 12;
/** How long a merged pull request with no checkout left stays in the linked list. */
const SETTLED_PULL_REQUEST_SHOWN_MS = 18e5;
function unescaped(escaped) {
	try {
		return JSON.parse(`"${escaped}"`);
	} catch {
		return;
	}
}
/** Absolute paths Claude worked in or wrote to, first-seen order: the file
*  tools' own argument, plus the paths a Bash command changes into, sets a
*  worktree up at, or writes -- under full access Claude edits through
*  heredocs and sed. Paths outside any repository are dropped downstream. */
function touchedFilePaths(activities) {
	const paths = /* @__PURE__ */ new Set();
	for (const activity of activities) {
		if (activity.kind !== "tool-call" && activity.kind !== "subagent" || activity.toolName === void 0 || activity.detail === void 0) continue;
		if (FILE_TOOLS.has(activity.toolName)) {
			const escaped = PATH_KEY.exec(activity.detail)?.[1];
			const path = escaped === void 0 ? void 0 : unescaped(escaped);
			if (path !== void 0 && isAbsolute(path)) paths.add(path);
		} else if (activity.toolName === "Bash") {
			const escaped = COMMAND_KEY.exec(activity.detail)?.[1];
			const command = escaped === void 0 ? void 0 : unescaped(escaped);
			if (command === void 0) continue;
			const shell = command.replace(QUOTED, (text) => " ".repeat(text.length));
			const found = [];
			const pathOf = (match) => ({
				index: (match.index ?? 0) + match[0].length - (match[1]?.length ?? 0),
				path: match[1] ?? ""
			});
			const gone = GO_CONTEXTS.flatMap((context) => [...command.matchAll(context)].map(pathOf)).sort((left, right) => left.index - right.index);
			const leaves = [...shell.matchAll(LEAVES)].map((match) => match.index + match[0].length);
			for (const go of gone) {
				const from = go.index + go.path.length;
				const stretch = shell.slice(from, leaves.find((index) => index > from));
				if (MUTATES.test(stretch)) found.push(go);
			}
			for (const context of WRITE_CONTEXTS) for (const match of command.matchAll(context)) {
				const written = pathOf(match);
				if (written.path !== "" && !written.path.startsWith("/dev/")) found.push(written);
			}
			found.sort((left, right) => left.index - right.index);
			for (const { path } of found.slice(0, MAX_PATHS_PER_COMMAND)) paths.add(path);
		}
	}
	return [...paths];
}
/** Every absolute path a Bash command changed into, written there or not.
*  Not a linked checkout on its own, but where the user's clones live: a
*  pull request whose worktree is gone is still mergeable through one. */
function visitedPaths(activities) {
	const paths = /* @__PURE__ */ new Set();
	for (const activity of activities) {
		if (activity.kind !== "tool-call" && activity.kind !== "subagent" || activity.toolName !== "Bash" || activity.detail === void 0) continue;
		const escaped = COMMAND_KEY.exec(activity.detail)?.[1];
		const command = escaped === void 0 ? void 0 : unescaped(escaped);
		if (command === void 0) continue;
		for (const context of GO_CONTEXTS) for (const match of command.matchAll(context)) if (match[1] !== void 0) paths.add(match[1]);
	}
	return [...paths];
}
const PR_CREATE = /\bgh\s+pr\s+create\b/u;
/** A file a command writes (redirect, tee): where a script lands. */
const WRITTEN_FILE = new RegExp(String.raw`(?:>{1,2}\s*|\btee\s+(?:-\S+\s+)*)(${PATH_TOKEN}|[\w.@+~-]+(?:\/[\w.@+~-]+)*)`, "gu");
function escapeRegExp(value) {
	return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
/** The pull requests the session opened: the URL `gh pr create` printed,
*  read off that call's own result. Other than the session repository's,
*  once each in first-seen order. A URL merely read, quoted or mentioned
*  (a fixture, a summary, a `gh pr view`) is not one the session made.
*  A script the session wrote with `gh pr create` inside and then ran by
*  name -- once per repository, the way a fan-out gets done -- counts the
*  same: the URLs come out of the runs, not of the write.
*  A checkout that has since moved back to its base branch no longer knows
*  about its pull request; the log still does. */
function touchedPullRequests(activities, ownRepository) {
	const found = /* @__PURE__ */ new Map();
	const own = ownRepository?.toLowerCase();
	const creating = /* @__PURE__ */ new Set();
	/** Basenames of scripts written with `gh pr create` inside, as patterns. */
	const scripts = [];
	for (const activity of activities) {
		if (activity.toolUseId === void 0) continue;
		if (activity.kind === "tool-call" || activity.kind === "subagent" && activity.toolName !== void 0) {
			if (activity.toolName !== "Bash" || activity.detail === void 0) continue;
			const escaped = COMMAND_KEY.exec(activity.detail)?.[1];
			const command = escaped === void 0 ? void 0 : unescaped(escaped);
			if (command === void 0) continue;
			if (PR_CREATE.test(command)) {
				creating.add(activity.toolUseId);
				for (const match of command.matchAll(WRITTEN_FILE)) {
					const name = match[1]?.split("/").at(-1);
					if (name !== void 0 && name.length > 0) scripts.push(new RegExp(String.raw`(?:^|[\s/])${escapeRegExp(name)}(?=$|\s)`, "mu"));
				}
			} else if (scripts.some((script) => script.test(command))) creating.add(activity.toolUseId);
			continue;
		}
		if (activity.detail === void 0 || !creating.has(activity.toolUseId)) continue;
		for (const match of activity.detail.matchAll(PULL_REQUEST_URL)) {
			const repository = match[1]?.toLowerCase();
			const number = Number(match[2]);
			if (repository === void 0 || repository === own || !Number.isSafeInteger(number) || number <= 0) continue;
			const key = `${repository}#${number}`;
			if (found.has(key)) continue;
			found.set(key, {
				repository,
				number
			});
			if (found.size >= MAX_PULL_REQUESTS) return [...found.values()];
		}
	}
	return [...found.values()];
}
async function isDirectory(path) {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
}
/** Repository roots behind the touched paths, minus the session's own, in
*  first-seen order. `rootOf` answers undefined outside any repository. */
/** Whether `child` lies strictly under `parent`. Compared with one separator:
*  on Windows git prints forward slashes where Node resolves to backslashes,
*  and a root can arrive in either form. */
function isInside(child, parent) {
	const slashed = (value) => value.replaceAll("\\", "/").replace(/\/+$/u, "");
	return slashed(child).startsWith(`${slashed(parent)}/`);
}
async function touchedRepositoryRoots(paths, sessionRoot, rootOf, max, directory = isDirectory) {
	const roots = [];
	const directories = /* @__PURE__ */ new Set();
	for (const path of paths) directories.add(await directory(path) ? path : dirname(path));
	for (const directory of directories) {
		const root = await rootOf(directory);
		if (root === void 0 || root === sessionRoot || roots.includes(root)) continue;
		if (isInside(sessionRoot, root)) continue;
		roots.push(root);
		if (roots.length >= max) break;
	}
	return roots;
}
/** Whether a linked checkout still has anything to show. A cleaned-up
*  worktree is gone, and a checkout cleaned up in place is back on base with
*  nothing pending -- either way its bar comes down. A checkout with an open
*  or merged pull request, or unpushed commits, stays. A clean branch with no
*  upstream is what a tool checkout looks like and is no evidence on its own. */
function linkedRepositoryShown(status, now = Date.now()) {
	if (status.status !== "ready") return false;
	if (status.dirty === true || (status.ahead ?? 0) > 0) return true;
	const pullRequest = status.pullRequest;
	if (pullRequest === void 0) return false;
	if (status.pullRequestOnly !== true || pullRequest.state === "open") return true;
	if (pullRequest.state !== "merged" || pullRequest.mergedAt === void 0) return false;
	return now - Date.parse(pullRequest.mergedAt) < SETTLED_PULL_REQUEST_SHOWN_MS;
}
//#endregion
//#region src/session-root-ledger.ts
/** Which extra checkout roots a session's routes may act on.
*
*  A session's linked repositories are re-derived on every projection sweep,
*  and any one sweep's git/gh probes can transiently fail -- dropping a
*  checkout the client is still showing a bar for. Replacing the authorised
*  set each sweep would then 409 that bar's controls until the next good
*  sweep, which reads as a control that silently does nothing. A session only
*  ever gains checkouts it has genuinely written into, so the ledger only
*  grows within a session's lifetime and never un-vouches a root a later
*  probe happened to miss. Bounded so a long session cannot grow it forever. */
var SessionRootLedger = class {
	#roots = /* @__PURE__ */ new Map();
	#max;
	constructor(max) {
		this.#max = max;
	}
	/** Add the roots this sweep vouched for; existing ones stay. */
	vouch(sessionId, roots) {
		let set = this.#roots.get(sessionId);
		if (set === void 0) {
			set = /* @__PURE__ */ new Set();
			this.#roots.set(sessionId, set);
		}
		for (const root of roots) {
			set.delete(root);
			set.add(root);
			if (set.size > this.#max) set.delete(set.values().next().value);
		}
	}
	allows(sessionId, root) {
		return this.#roots.get(sessionId)?.has(root) === true;
	}
	forget(sessionId) {
		this.#roots.delete(sessionId);
	}
};
//#endregion
//#region src/update-routes.ts
const PLUGIN_PACKAGE_NAME = "@norman-else/dsh-claude";
const MAX_MANIFEST_BYTES = 262144;
const MAX_UPDATE_OUTPUT_BYTES = 32768;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;
const PROFILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
/** The route owns the deadline now. A direct caller with nothing to cancel
*  against gets a signal that never fires, rather than a second timeout
*  competing with the budget the route already declared. */
const NEVER_ABORTS = new AbortController().signal;
function safeMessage$1(error) {
	return redactText(error instanceof Error ? error.message : String(error), 500);
}
async function readManifest(path) {
	const text = await readFile(path, "utf8");
	if (Buffer.byteLength(text) > MAX_MANIFEST_BYTES) throw new Error("package manifest is too large");
	const value = JSON.parse(text);
	if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("package manifest is invalid");
	return value;
}
function dependencySpec(manifest) {
	if (typeof manifest.dependencies !== "object" || manifest.dependencies === null || Array.isArray(manifest.dependencies)) return void 0;
	const value = manifest.dependencies[PLUGIN_PACKAGE_NAME];
	return typeof value === "string" && value.length <= 2e3 ? value : void 0;
}
function classifyInstallSpec(spec) {
	if (/^(?:link|file|workspace):/i.test(spec)) return "link";
	if (/^(?:git(?:\+[^:]+)?:|github:|https?:|npm:)/i.test(spec) || /\.git(?:#|$)/i.test(spec)) return "unsupported";
	return /^(?:\^|~|>=?|<=?|=)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\s*\|\|\s*(?:\^|~|>=?|<=?|=)?\s*v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)*$/.test(spec.trim()) ? "registry" : "unsupported";
}
async function samePath(left, right) {
	try {
		const [a, b] = await Promise.all([realpath(left), realpath(right)]);
		return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
	} catch {
		return false;
	}
}
function linkedTarget(profileDir, spec) {
	const match = /^(?:link|file):(.*)$/i.exec(spec);
	return match?.[1] === void 0 ? void 0 : resolve(profileDir, match[1]);
}
async function discoverInstallation(dshHome, packageDir) {
	const profilesDir = join(dshHome, "profiles");
	const matches = [];
	let profiles;
	try {
		profiles = await opendir(profilesDir);
	} catch (error) {
		if (error.code === "ENOENT") return void 0;
		throw error;
	}
	for await (const entry of profiles) {
		if (!entry.isDirectory() || !PROFILE_NAME.test(entry.name)) continue;
		const profileDir = join(profilesDir, entry.name);
		let manifest;
		try {
			manifest = await readManifest(join(profileDir, "package.json"));
		} catch {
			continue;
		}
		const spec = dependencySpec(manifest);
		if (spec === void 0) continue;
		const source = classifyInstallSpec(spec);
		if (source === "link" ? linkedTarget(profileDir, spec) !== void 0 && await samePath(linkedTarget(profileDir, spec), packageDir) : await samePath(join(profileDir, "node_modules", ..."@norman-else/dsh-claude".split("/")), packageDir)) matches.push({
			profile: entry.name,
			profileDir,
			source,
			spec
		});
	}
	return matches.length === 1 ? matches[0] : void 0;
}
function parseVersion(version) {
	const match = SEMVER.exec(version);
	if (match === null) throw new Error("package version is not valid semver");
	return match;
}
function compareVersions(left, right) {
	const a = parseVersion(left);
	const b = parseVersion(right);
	for (const index of [
		1,
		2,
		3
	]) {
		const difference = Number(a[index]) - Number(b[index]);
		if (difference !== 0) return Math.sign(difference);
	}
	const aPre = a[4];
	const bPre = b[4];
	if (aPre === void 0) return bPre === void 0 ? 0 : 1;
	if (bPre === void 0) return -1;
	return aPre.localeCompare(bPre, "en", { numeric: true });
}
async function registryLatest(signal) {
	const response = await fetch("https://registry.npmjs.org/%40norman-else%2Fdsh-claude", {
		headers: { accept: "application/vnd.npm.install-v1+json" },
		signal
	});
	if (!response.ok) throw new Error(`npm registry returned HTTP ${response.status}`);
	const latest = (await response.json())["dist-tags"]?.latest;
	if (typeof latest !== "string") throw new Error("npm registry response has no latest version");
	parseVersion(latest);
	return latest;
}
async function resolvePackageContextDir(configured) {
	const moduleDir = dirname(fileURLToPath(import.meta.url));
	const candidates = configured === void 0 ? [moduleDir, dirname(moduleDir)] : [configured];
	for (const packageDir of candidates) try {
		const manifest = await readManifest(join(packageDir, "package.json"));
		if (manifest.name === "@norman-else/dsh-claude") return {
			packageDir,
			manifest
		};
	} catch {}
	throw new Error("plugin package manifest is invalid");
}
async function packageContext(deps) {
	const { packageDir, manifest } = await resolvePackageContextDir(deps.packageDir);
	if (typeof manifest.version !== "string") throw new Error("plugin package manifest is invalid");
	parseVersion(manifest.version);
	const installation = await discoverInstallation(deps.dshHome ?? resolveDshHome(), packageDir);
	return {
		version: manifest.version,
		...installation === void 0 ? {} : { installation }
	};
}
async function checkPluginUpdate(deps = {}, signal = NEVER_ABORTS) {
	try {
		const { version, installation } = await packageContext(deps);
		if (installation === void 0) return {
			currentVersion: version,
			source: "unknown",
			state: "unavailable",
			canUpdate: false,
			restartRequired: false,
			message: "Active DSH profile could not be identified uniquely"
		};
		if (installation.source === "link") return {
			currentVersion: version,
			source: "link",
			state: "linked",
			canUpdate: false,
			restartRequired: false,
			message: "Local development link; updates come from the linked checkout"
		};
		if (installation.source !== "registry") return {
			currentVersion: version,
			source: installation.source,
			state: "unsupported",
			canUpdate: false,
			restartRequired: false,
			message: "This installation source cannot be updated from the npm registry"
		};
		const latest = await (deps.fetchLatest ?? registryLatest)(signal);
		const comparison = compareVersions(version, latest);
		return {
			currentVersion: version,
			latestVersion: latest,
			source: "registry",
			state: comparison < 0 ? "available" : "current",
			canUpdate: comparison < 0,
			restartRequired: comparison < 0
		};
	} catch (error) {
		return {
			currentVersion: "unknown",
			source: "unknown",
			state: "error",
			canUpdate: false,
			restartRequired: false,
			message: safeMessage$1(error)
		};
	}
}
async function verifyInstalledVersion(installation, expectedVersion) {
	if (dependencySpec(await readManifest(join(installation.profileDir, "package.json"))) !== expectedVersion) throw new Error("DSH plugin update completed without updating the profile dependency");
	const installedManifest = await readManifest(join(installation.profileDir, "node_modules", ...PLUGIN_PACKAGE_NAME.split("/"), "package.json"));
	if (installedManifest.name !== "@norman-else/dsh-claude" || installedManifest.version !== expectedVersion) throw new Error("DSH plugin update completed without installing the requested version");
}
async function updatePlugin(deps = {}, signal = NEVER_ABORTS) {
	const { version, installation } = await packageContext(deps);
	if (installation === void 0 || installation.source !== "registry") throw new Error("Plugin update is unavailable for this installation");
	const latest = await (deps.fetchLatest ?? registryLatest)(signal);
	if (compareVersions(version, latest) >= 0) return {
		currentVersion: version,
		latestVersion: latest,
		source: "registry",
		state: "current",
		canUpdate: false,
		restartRequired: false
	};
	const resolveExecutable = deps.resolveExecutable;
	const spawn = deps.spawn;
	if (resolveExecutable === void 0 || spawn === void 0) throw new Error("DSH update runtime is unavailable");
	const handle = spawn({
		argv: [
			await resolveExecutable("dsh", {}, signal),
			"plugin",
			"--profile",
			installation.profile,
			"add",
			`${PLUGIN_PACKAGE_NAME}@${latest}`
		],
		cwd: installation.profileDir,
		env: {},
		stdio: {
			stdin: "ignore",
			stdout: { maxBytes: MAX_UPDATE_OUTPUT_BYTES },
			stderr: { maxBytes: MAX_UPDATE_OUTPUT_BYTES }
		},
		graceMs: 2e3,
		signal
	});
	const outcome = await handle.done;
	if (outcome.exitCode !== 0) {
		const detail = handle.collected.stderr?.readFrom(0).text ?? "";
		throw new Error(`DSH plugin update failed (${outcome.exitCode ?? outcome.signal ?? "unknown exit"}): ${safeMessage$1(detail)}`);
	}
	await verifyInstalledVersion(installation, latest);
	if (deps.requestRestart !== void 0) setTimeout(() => deps.requestRestart?.(), 100).unref?.();
	return {
		currentVersion: latest,
		latestVersion: latest,
		source: "registry",
		state: "current",
		canUpdate: false,
		restartRequired: deps.requestRestart === void 0,
		message: deps.requestRestart === void 0 ? "Update installed; restart DeepSeek Harness to load it" : "Update installed; DeepSeek Harness is restarting to load it"
	};
}
function registerClaudeUpdateRoutes(ctx, runtime, deps = {}) {
	const shared = {
		...deps,
		resolveExecutable: runtime.resolveExecutable.bind(runtime),
		spawn: runtime.spawn.bind(runtime)
	};
	const routes = [{
		path: CLAUDE_UPDATE_CHECK_PATH,
		method: "GET",
		run: (signal) => checkPluginUpdate(shared, signal)
	}, {
		path: CLAUDE_UPDATE_PATH,
		method: "POST",
		run: (signal) => updatePlugin(shared, signal)
	}];
	for (const route of routes) registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: route.path,
		methods: [route.method],
		budget: "remote",
		handler: async (io) => {
			try {
				return {
					status: 200,
					value: await route.run(io.signal)
				};
			} catch (error) {
				return {
					status: 500,
					value: { error: safeMessage$1(error) }
				};
			}
		}
	});
}
//#endregion
//#region src/windows-job-runner.ts
const RUN_AS_NODE = "ELECTRON_RUN_AS_NODE";
/**
* Make the Host's Windows Job runner start as Node when the Host itself is an
* Electron utility process.
*
* Since DSH Desktop 2.0.7 the Host runs in `utilityProcess.fork` and, on
* Windows, `subprocess-local` launches every ordinary target through a helper
* it spawns as `[process.execPath, runner.js]`. Inside Electron that path is
* `DSH Desktop.exe`, and the fork carries no `ELECTRON_RUN_AS_NODE`, so the
* helper starts as a second GUI instance, yields to the running one, and exits
* 0 without ever reporting -- the Host then fails the spawn with "Windows Job
* runner exited with exit code 0 before proving its managed range empty".
*
* The runner's environment is read from `process.env` synchronously inside
* `spawn()`, so the flag is set for exactly that call and removed after. The
* target's own environment is built the same way, so the spec tells the Host
* to drop the flag there: a target must not inherit a variable that turns any
* Electron app it launches into a bare Node process.
*/
function withElectronNodeRunner(runtime, options = {}) {
	const platform = options.platform ?? process.platform;
	const electron = options.electron ?? process.versions.electron !== void 0;
	if (platform !== "win32" || !electron) return runtime;
	return new Proxy(runtime, { get(target, property, receiver) {
		if (property !== "spawn") {
			const value = Reflect.get(target, property, receiver);
			return typeof value === "function" ? value.bind(target) : value;
		}
		return (spec) => {
			const withoutFlag = {
				...spec,
				env: {
					...spec.env,
					[RUN_AS_NODE]: void 0
				}
			};
			if (process.env[RUN_AS_NODE] !== void 0) return target.spawn(withoutFlag);
			process.env[RUN_AS_NODE] = "1";
			try {
				return target.spawn(withoutFlag);
			} finally {
				delete process.env[RUN_AS_NODE];
			}
		};
	} });
}
//#endregion
//#region src/system-proxy.ts
const PROXY_NAMES = /* @__PURE__ */ new Set([
	"HTTPS_PROXY",
	"HTTP_PROXY",
	"ALL_PROXY"
]);
const INTERNET_SETTINGS_KEY = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const ALWAYS_DIRECT = [
	"localhost",
	"127.0.0.1",
	"::1"
];
const REG_QUERY_TIMEOUT_MS = 3e3;
/** Whether an environment already routes traffic through a proxy of its own. */
function hasProxyEnv(env) {
	return Object.entries(env).some(([name, value]) => PROXY_NAMES.has(name.toUpperCase()) && value !== void 0 && value.trim() !== "");
}
function proxyUrl(server) {
	return /^[a-z][a-z0-9+.-]*:\/\//iu.test(server) ? server : `http://${server}`;
}
/** `10.*` → `10.0.0.0/8`; `*.corp.example` → `.corp.example`; `<local>` and
*  other wildcards have no NO_PROXY spelling and are dropped. */
function noProxyEntry(pattern) {
	const entry = pattern.trim();
	if (entry === "" || entry === "<local>") return void 0;
	const ip = /^(\d{1,3}(?:\.\d{1,3}){0,3})\.\*$/u.exec(entry);
	if (ip !== null) {
		const octets = ip[1].split(".");
		return `${[
			...octets,
			"0",
			"0",
			"0"
		].slice(0, 4).join(".")}/${octets.length * 8}`;
	}
	if (entry.startsWith("*.") && !entry.slice(2).includes("*")) return entry.slice(1);
	return entry.includes("*") ? void 0 : entry;
}
/** Read the WinINet proxy from `reg query` output.
*
*  `ProxyServer` is either one `host:port` for every scheme or a
*  `scheme=host:port;…` list; the HTTPS entry wins, then HTTP. A SOCKS-only
*  setting is not expressible as HTTP(S)_PROXY and yields nothing. */
function parseWindowsInternetSettings(output) {
	const values = /* @__PURE__ */ new Map();
	for (const line of output.split(/\r?\n/u)) {
		const match = /^\s+(\S+)\s+REG_\w+\s+(.*?)\s*$/u.exec(line);
		if (match !== null) values.set(match[1], match[2]);
	}
	if (Number(values.get("ProxyEnable")) !== 1) return void 0;
	const server = values.get("ProxyServer")?.trim();
	if (server === void 0 || server === "") return void 0;
	let target = server;
	if (server.includes("=")) {
		const byScheme = new Map(server.split(";").map((part) => {
			const [scheme, address] = part.split("=", 2);
			return [scheme?.trim().toLowerCase() ?? "", address?.trim() ?? ""];
		}));
		const chosen = byScheme.get("https") || byScheme.get("http");
		if (chosen === void 0 || chosen === "") return void 0;
		target = chosen;
	}
	const url = proxyUrl(target);
	const bypass = (values.get("ProxyOverride") ?? "").split(";").map(noProxyEntry).filter((entry) => entry !== void 0);
	return {
		HTTPS_PROXY: url,
		HTTP_PROXY: url,
		NO_PROXY: [.../* @__PURE__ */ new Set([...ALWAYS_DIRECT, ...bypass])].join(",")
	};
}
/** The Windows system proxy, or undefined off Windows, when disabled, or when
*  the registry cannot be read. Never throws: a missing proxy only means the
*  children connect directly, as they did before. */
async function detectWindowsSystemProxy(runtime, platform = process.platform) {
	if (platform !== "win32") return void 0;
	try {
		const handle = runtime.spawn({
			argv: [
				`${process.env.SystemRoot ?? "C:\\Windows"}\\System32\\reg.exe`,
				"query",
				INTERNET_SETTINGS_KEY
			],
			cwd: process.cwd(),
			stdio: {
				stdin: "ignore",
				stdout: { maxBytes: 65536 },
				stderr: { maxBytes: 4096 }
			},
			graceMs: 500,
			signal: AbortSignal.timeout(REG_QUERY_TIMEOUT_MS),
			env: {}
		});
		if ((await handle.done).exitCode !== 0) return void 0;
		return parseWindowsInternetSettings(handle.collected.stdout?.readFrom(0).text ?? "");
	} catch {
		return;
	}
}
/**
* Give child processes the system proxy when nothing else configured one.
*
* DSH Desktop copies the Windows system proxy into its Host's environment; the
* official DeepSeek Harness app does not (it reads only `~/.dsh/.env`), so
* Claude Code, git, and gh connected directly and Anthropic refused the
* request ("403 Request not allowed"). A proxy already present in the Host or
* in the spawn spec always wins.
*/
function withSystemProxy(runtime, proxy) {
	return new Proxy(runtime, { get(target, property, receiver) {
		if (property !== "spawn") {
			const value = Reflect.get(target, property, receiver);
			return typeof value === "function" ? value.bind(target) : value;
		}
		return (spec) => {
			const env = proxy();
			if (env === void 0 || hasProxyEnv(process.env) || hasProxyEnv(spec.env ?? {})) return target.spawn(spec);
			return target.spawn({
				...spec,
				env: {
					...env,
					...spec.env
				}
			});
		};
	} });
}
//#endregion
//#region src/plan-usage-routes.ts
const EMPTY = {
	available: false,
	windows: [],
	fetchedAt: 0
};
function safeMessage(error) {
	return redactText(error instanceof Error ? error.message : String(error), 1e3);
}
/** Plan usage: GET serves the value the metadata bridge last cached (free —
*  it rides an already-running session), POST reads fresh numbers from a
*  throwaway probe process so a refresh never depends on, or disturbs, a live
*  Claude session. */
function registerPlanUsageRoute(ctx, probe, now = Date.now) {
	let inflight;
	const refresh = () => {
		inflight ??= probe(now()).then((report) => {
			recordPlanUsage(report);
			return report;
		}).finally(() => {
			inflight = void 0;
		});
		return inflight;
	};
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_USAGE_PATH,
		methods: ["GET", "POST"],
		budget: "git",
		handler: async (io) => {
			if (io.method === "GET") return {
				status: 200,
				value: latestPlanUsage() ?? EMPTY
			};
			try {
				return {
					status: 200,
					value: await refresh()
				};
			} catch (error) {
				return {
					status: 500,
					value: { error: safeMessage(error) }
				};
			}
		}
	});
}
const TICK_MS = 5e3;
const MAX_BODY_BYTES = 65536;
const MAX_SESSION_ID_CHARS = 1024;
function validSend(value) {
	if (value === null || typeof value !== "object") return false;
	const item = value;
	return typeof item.id === "string" && typeof item.sessionId === "string" && typeof item.text === "string" && typeof item.at === "number" && Number.isFinite(item.at) && typeof item.createdAt === "number" && (item.repeatMs === void 0 || typeof item.repeatMs === "number" && item.repeatMs >= 6e4);
}
var ScheduledSendStore = class {
	#file;
	#deliver;
	#now;
	#logger;
	#sends = [];
	#waiting = /* @__PURE__ */ new Set();
	#timer;
	#writes = Promise.resolve();
	constructor(options) {
		this.#file = options.file;
		this.#deliver = options.deliver;
		this.#now = options.now ?? Date.now;
		this.#logger = options.logger;
	}
	/** Read what an earlier run left on disk. A missing or damaged file is an empty list. */
	async load() {
		try {
			const list = JSON.parse(await readFile(this.#file, "utf8"))?.sends;
			this.#sends = Array.isArray(list) ? list.filter(validSend) : [];
		} catch (error) {
			if (error.code !== "ENOENT") this.#logger?.warn(`dsh-claude: scheduled sends could not be read: ${error instanceof Error ? error.message : String(error)}`);
			this.#sends = [];
		}
	}
	start() {
		if (this.#timer !== void 0) return;
		this.#timer = setInterval(() => {
			this.tick();
		}, TICK_MS);
		this.#timer.unref?.();
	}
	async dispose() {
		if (this.#timer !== void 0) clearInterval(this.#timer);
		this.#timer = void 0;
		await this.#writes;
	}
	list(sessionId) {
		return this.#sends.filter((item) => item.sessionId === sessionId).sort((left, right) => left.at - right.at).map((item) => ({
			id: item.id,
			text: item.text,
			at: item.at,
			...item.repeatMs === void 0 ? {} : { repeatMs: item.repeatMs },
			...this.#waiting.has(item.id) ? { waiting: true } : {}
		}));
	}
	/** Whether anything is pending for the session. */
	has(sessionId) {
		return this.#sends.some((item) => item.sessionId === sessionId);
	}
	add(sessionId, text, at, repeatMs) {
		const now = this.#now();
		const trimmed = text.trim();
		if (trimmed.length === 0 || trimmed.length > 8e3) return "invalid";
		if (!Number.isFinite(at) || at > now + 5184e6) return "invalid";
		if (repeatMs !== void 0 && (!Number.isFinite(repeatMs) || repeatMs < 6e4 || repeatMs > 6048e5)) return "invalid";
		if (this.#sends.filter((item) => item.sessionId === sessionId).length >= 20) return "full";
		const send = {
			id: randomUUID(),
			sessionId,
			text: trimmed,
			at: Math.max(at, now),
			...repeatMs === void 0 ? {} : { repeatMs: Math.round(repeatMs) },
			createdAt: now
		};
		this.#sends.push(send);
		this.#persist();
		return send;
	}
	cancel(sessionId, id) {
		const before = this.#sends.length;
		this.#sends = this.#sends.filter((item) => !(item.sessionId === sessionId && item.id === id));
		this.#waiting.delete(id);
		if (this.#sends.length === before) return false;
		this.#persist();
		return true;
	}
	/** Send everything that is due. Returns how many messages went out. */
	tick() {
		const now = this.#now();
		let sent = 0;
		let changed = false;
		for (const send of [...this.#sends]) {
			if (send.at > now) continue;
			let outcome;
			try {
				outcome = this.#deliver(send.sessionId, send.text);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: scheduled send ${send.id} failed: ${error instanceof Error ? error.message : String(error)}`);
				outcome = "unavailable";
			}
			if (outcome === "unavailable") {
				if (send.repeatMs === void 0 && now - send.at > 6048e5) {
					this.#sends = this.#sends.filter((item) => item !== send);
					this.#waiting.delete(send.id);
					changed = true;
				} else this.#waiting.add(send.id);
				continue;
			}
			sent += 1;
			changed = true;
			this.#waiting.delete(send.id);
			if (send.repeatMs === void 0) this.#sends = this.#sends.filter((item) => item !== send);
			else {
				const missed = Math.floor((now - send.at) / send.repeatMs) + 1;
				send.at += missed * send.repeatMs;
			}
		}
		if (changed) this.#persist();
		return sent;
	}
	#persist() {
		const body = JSON.stringify({
			version: 1,
			sends: this.#sends
		}, null, 2);
		this.#writes = this.#writes.then(async () => {
			try {
				await mkdir(dirname(this.#file), { recursive: true });
				const temporary = `${this.#file}.${process.pid}.tmp`;
				await writeFile(temporary, body, { mode: 384 });
				await rename(temporary, this.#file);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: scheduled sends could not be saved: ${error instanceof Error ? error.message : String(error)}`);
			}
		});
	}
	/** Test seam: resolves once every pending write has landed. */
	flushed() {
		return this.#writes;
	}
};
function record(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readJson(io) {
	try {
		return record(await io.body(MAX_BODY_BYTES));
	} catch (error) {
		if (error instanceof SyntaxError) throw error;
		return;
	}
}
/** Wake a session the Host has not loaded so its due send can go out on a
*  later tick. One resume per session per SCHEDULED_SEND_WAKE_RETRY_MS: a send
*  waits up to a week, and a tick runs every 5 s. After
*  SCHEDULED_SEND_WAKE_ATTEMPTS failures the session is taken as gone (its
*  record outlives a deleted session) and its sends are cancelled. */
function scheduledSendWaker(options) {
	const now = options.now ?? Date.now;
	const wakes = /* @__PURE__ */ new Map();
	return (sessionId) => {
		const last = wakes.get(sessionId);
		if (last !== void 0 && now() - last.at < 3e5) return;
		const wake = {
			at: now(),
			failures: last?.failures ?? 0
		};
		wakes.set(sessionId, wake);
		options.resume(sessionId).then(() => {
			wakes.delete(sessionId);
		}, (error) => {
			wake.failures += 1;
			const reason = error instanceof Error ? error.message : String(error);
			if (wake.failures < 3) {
				options.warn(`dsh-claude: cannot resume ${sessionId} for a scheduled send (try ${String(wake.failures)}): ${reason}`);
				return;
			}
			wakes.delete(sessionId);
			options.cancelAll(sessionId);
			options.warn(`dsh-claude: cancelled the scheduled sends of ${sessionId}: it could not be resumed ${String(wake.failures)} times: ${reason}`);
		});
	};
}
/** `POST <path>` with `{ sessionId, action: 'add', text, at, repeatMs? }` or
*  `{ sessionId, action: 'cancel', id }`. Either answers the session's list. */
function registerScheduledSendRoute(ctx, store, ownsSession) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_SCHEDULED_SEND_PATH,
		methods: ["POST"],
		budget: "fast",
		handler: async (io) => {
			try {
				const input = await readJson(io);
				const sessionId = input?.sessionId;
				if (typeof sessionId !== "string" || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS) return {
					status: 400,
					value: { error: "invalid-request" }
				};
				if (!ownsSession(sessionId)) return {
					status: 409,
					value: { error: "session-unavailable" }
				};
				if (input?.action === "cancel") {
					if (typeof input.id !== "string") return {
						status: 400,
						value: { error: "invalid-request" }
					};
					store.cancel(sessionId, input.id);
					return {
						status: 200,
						value: { sends: store.list(sessionId) }
					};
				}
				if (input?.action === "add") {
					if (typeof input.text !== "string" || typeof input.at !== "number" || input.repeatMs !== void 0 && typeof input.repeatMs !== "number") return {
						status: 400,
						value: { error: "invalid-request" }
					};
					const added = store.add(sessionId, input.text, input.at, input.repeatMs);
					if (added === "invalid") return {
						status: 400,
						value: { error: "invalid-request" }
					};
					if (added === "full") return {
						status: 409,
						value: { error: "too-many" }
					};
					return {
						status: 200,
						value: { sends: store.list(sessionId) }
					};
				}
				return {
					status: 400,
					value: { error: "invalid-request" }
				};
			} catch (error) {
				if (error instanceof SyntaxError) return {
					status: 400,
					value: { error: "invalid-json" }
				};
				throw error;
			}
		}
	});
}
//#endregion
//#region src/loop-store.ts
/**
* The /loop schedules and session crons of each session, on disk.
*
* Claude Code keeps a session's scheduler in its process, and the plugin kept
* its picture of it in memory. A DSH restart or a plugin reload lost both, so
* a `/loop` monitor or a cron ended without a word. The file lets the plugin
* start the session again when it loads: Claude Code restores the crons of a
* session it resumes, and a lost wakeup restarts through the `/loop` command.
*/
var LoopStore = class {
	#file;
	#logger;
	#loops = /* @__PURE__ */ new Map();
	#writes = Promise.resolve();
	constructor(options) {
		this.#file = options.file;
		this.#logger = options.logger;
	}
	/** What an earlier run left, without schedules that can no longer fire.
	*  A missing or damaged file is an empty map. */
	async load(now = Date.now()) {
		try {
			const parsed = JSON.parse(await readFile(this.#file, "utf8"));
			const loops = parsed?.loops !== null && typeof parsed?.loops === "object" ? parsed.loops : {};
			this.#loops = /* @__PURE__ */ new Map();
			for (const [sessionId, value] of Object.entries(loops)) {
				const saved = savedLoop(value, now);
				if (saved !== void 0) this.#loops.set(sessionId, saved);
			}
		} catch (error) {
			if (error.code !== "ENOENT") this.#logger?.warn(`dsh-claude: saved /loop schedules could not be read: ${error instanceof Error ? error.message : String(error)}`);
			this.#loops = /* @__PURE__ */ new Map();
		}
		return this.#loops;
	}
	/** Replace one session's schedule; undefined removes it. */
	save(sessionId, loop) {
		if (loop === void 0 || loop.wakeup === void 0 && loop.crons.length === 0) {
			if (!this.#loops.delete(sessionId)) return;
		} else this.#loops.set(sessionId, loop);
		const body = JSON.stringify({
			version: 1,
			loops: Object.fromEntries(this.#loops)
		}, null, 2);
		this.#writes = this.#writes.then(async () => {
			try {
				await mkdir(dirname(this.#file), { recursive: true });
				const temporary = `${this.#file}.${process.pid}.tmp`;
				await writeFile(temporary, body, { mode: 384 });
				await rename(temporary, this.#file);
			} catch (error) {
				this.#logger?.warn(`dsh-claude: /loop schedules could not be saved: ${error instanceof Error ? error.message : String(error)}`);
			}
		});
	}
	/** Test seam: resolves once every pending write has landed. */
	flushed() {
		return this.#writes;
	}
};
function savedLoop(value, now) {
	if (value === null || typeof value !== "object") return void 0;
	const input = value;
	const crons = Array.isArray(input.crons) ? input.crons.filter((item) => Array.isArray(item) && typeof item[0] === "string" && item[1] !== null && typeof item[1] === "object" && typeof item[1].prompt === "string" && typeof item[1].expiresAt === "number" && item[1].expiresAt > now) : [];
	const wakeup = input.wakeup !== null && typeof input.wakeup === "object" && typeof input.wakeup.scheduledFor === "number" && typeof input.wakeup.prompt === "string" ? input.wakeup : void 0;
	if (wakeup === void 0 && crons.length === 0) return void 0;
	return {
		...typeof input.command === "string" ? { command: input.command } : {},
		...wakeup === void 0 ? {} : { wakeup },
		crons
	};
}
//#endregion
//#region src/preset-model-sync.ts
function isClaudeSelection(selection) {
	return isClaudeProvider(selection.provider);
}
function createPresetModelSync(deps) {
	let lastClaude;
	let lastOther;
	const remember = (selection) => {
		if (selection === void 0) return;
		if (isClaudeSelection(selection)) lastClaude = selection;
		else lastOther = selection;
	};
	return {
		remember,
		/** Move the session to its preset's side when it sits on the other one. */
		async sync(sessionId, preset) {
			if (!deps.isBlank(sessionId)) return;
			const current = deps.currentSelection(sessionId);
			remember(current);
			const wantsClaude = preset === CLAUDE_CODE_PRESET_ID;
			const moved = current !== void 0 && wantsClaude && isClaudeSelection(current) ? canonicalClaudeSelection(current) : void 0;
			if (current !== void 0 && isClaudeSelection(current) === wantsClaude && (moved === void 0 || moved.provider === current.provider)) return;
			const target = moved ?? (wantsClaude ? canonicalClaudeSelection(lastClaude ?? {
				provider: "claude",
				model: deps.defaultClaudeModel()
			}) : lastOther ?? await deps.fallbackOtherModel());
			if (target === void 0) return;
			try {
				await deps.selectModel({
					sessionId,
					...target
				});
			} catch (error) {
				deps.warn(`dsh-claude: could not move session ${sessionId} to ${target.provider}/${target.model} for preset ${preset}: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
	};
}
//#endregion
//#region src/global-settings.ts
const MAX_SETTINGS_BYTES = 262144;
const MAX_REQUEST_BYTES = 8192;
const MAX_STYLE_BYTES = 65536;
const MAX_STYLE_FILES = 256;
const BUILTIN_OUTPUT_STYLES = [
	"Default",
	"Proactive",
	"Concise",
	"Explanatory",
	"Learning"
];
const STYLE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._()\[\]-]{0,127}$/u;
const DEFAULT_WORKTREE_BRANCH_PREFIX = "claude";
const MAX_BRANCH_PREFIX_CHARS = 128;
const MAX_PROCESSES_LIMIT = 16;
const MAX_IDLE_TIMEOUT_MINUTES = 1440;
const DEFAULT_LIMITS = {
	maxProcesses: 4,
	idleTimeoutMs: 18e5
};
function pathsFor(deps) {
	const root = join(homedir(), ".claude");
	return {
		settingsFile: deps.paths?.settingsFile ?? join(root, "settings.json"),
		outputStylesDir: deps.paths?.outputStylesDir ?? join(root, "output-styles"),
		pluginSettingsFile: deps.paths?.pluginSettingsFile ?? dshHomePath("plugins", "dsh-claude", "settings.json")
	};
}
function object(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value) ? value : void 0;
}
async function readDocument(path) {
	try {
		const text = await readFile(path, "utf8");
		if (Buffer.byteLength(text) > MAX_SETTINGS_BYTES) throw new Error("Claude Code settings file is too large");
		const parsed = object(JSON.parse(text));
		if (parsed === void 0) throw new Error("Claude Code settings file must contain a JSON object");
		return parsed;
	} catch (error) {
		if (error.code === "ENOENT") return {};
		throw error;
	}
}
function frontmatterName(text) {
	if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return void 0;
	const normalized = text.replaceAll("\r\n", "\n");
	const end = normalized.indexOf("\n---\n", 4);
	if (end < 0) return void 0;
	for (const line of normalized.slice(4, end).split("\n")) {
		const match = /^name:\s*(.+?)\s*$/.exec(line);
		if (match?.[1] === void 0) continue;
		const raw = match[1];
		const value = raw.startsWith("\"") && raw.endsWith("\"") || raw.startsWith("'") && raw.endsWith("'") ? raw.slice(1, -1) : raw;
		return STYLE_NAME.test(value) ? value : void 0;
	}
}
async function userOutputStyleOptions(directory) {
	const options = [];
	let entries;
	try {
		entries = await opendir(directory);
	} catch (error) {
		if (error.code === "ENOENT") return options;
		throw error;
	}
	for await (const entry of entries) {
		if (options.length >= MAX_STYLE_FILES) break;
		if (!entry.isFile() || extname(entry.name).toLowerCase() !== ".md") continue;
		try {
			const text = await readFile(join(directory, entry.name), "utf8");
			if (Buffer.byteLength(text) > MAX_STYLE_BYTES) continue;
			const name = frontmatterName(text) ?? entry.name.slice(0, -3);
			if (STYLE_NAME.test(name)) options.push({
				value: name,
				label: name,
				source: "user"
			});
		} catch {}
	}
	return options;
}
const OUTPUT_STYLE = {
	key: "outputStyle",
	kind: "select",
	document: "claude",
	effect: "new-session",
	async options(paths) {
		const builtIn = BUILTIN_OUTPUT_STYLES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
		const user = await userOutputStyleOptions(paths.outputStylesDir);
		const seen = new Set(builtIn.map((option) => option.value));
		return [...builtIn, ...user.filter((option) => !seen.has(option.value)).sort((a, b) => a.label.localeCompare(b.label))];
	},
	read(document, options) {
		const value = document.outputStyle;
		return typeof value === "string" && STYLE_NAME.test(value) ? value : "Default";
	},
	apply(document, value, options) {
		if (typeof value !== "string" || !options.some((option) => option.value === value)) throw new Error("Invalid value for global setting outputStyle");
		if (value === "Default") delete document.outputStyle;
		else document.outputStyle = value;
	}
};
function isValidWorktreeBranchPrefix(value) {
	return value.length > 0 && value.length <= MAX_BRANCH_PREFIX_CHARS && value.trim() === value && !value.startsWith("/") && !value.endsWith("/") && !value.includes("//") && !value.includes("..") && !value.includes("@{") && !/[\0-\x20\x7f~^:?*[\\]/u.test(value) && value.split("/").every((segment) => segment.length > 0 && !segment.startsWith(".") && !segment.endsWith(".lock"));
}
const WORKTREE_BRANCH_PREFIX = {
	key: "worktreeBranchPrefix",
	kind: "text",
	document: "plugin",
	effect: "next-worktree",
	maxLength: MAX_BRANCH_PREFIX_CHARS,
	read(document) {
		const value = document.worktreeBranchPrefix;
		return typeof value === "string" && isValidWorktreeBranchPrefix(value) ? value : DEFAULT_WORKTREE_BRANCH_PREFIX;
	},
	apply(document, value) {
		if (typeof value !== "string" || !isValidWorktreeBranchPrefix(value)) throw new Error("Invalid value for global setting worktreeBranchPrefix");
		if (value === DEFAULT_WORKTREE_BRANCH_PREFIX) delete document.worktreeBranchPrefix;
		else document.worktreeBranchPrefix = value;
	}
};
/** Which access control Claude sessions get. `native` is the Host's own
*  selector and nothing else: the sandbox alone decides the mode, as it did
*  before this plugin grew a selector; the default-mode setting and the
*  creation-time alignment stand down. The Client reads this to decide which
*  selector to draw, so the switch shows at once; a turn already running
*  keeps the mode it started under. */
const PERMISSION_SELECTOR = {
	key: "permissionSelector",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return CLAUDE_PERMISSION_SELECTORS.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.permissionSelector;
		return isClaudePermissionSelector(value) ? value : DEFAULT_CLAUDE_PERMISSION_SELECTOR;
	},
	apply(document, value) {
		if (!isClaudePermissionSelector(value)) throw new Error("Invalid value for global setting permissionSelector");
		if (value === "plugin") delete document.permissionSelector;
		else document.permissionSelector = value;
	}
};
/** `auto` unless the user says otherwise: Claude Code's classifier approves the
*  routine and asks about the rest, which is the mode a fresh session should
*  start in when nobody has thought about it yet. */
const DEFAULT_CLAUDE_PERMISSION_MODE = "auto";
/** The Claude permission mode a session runs under until its own selector
*  is used. Plugin settings: a new Claude session is moved onto the DSH
*  sandbox this mode needs as it is created (permission-mode-host.ts); a
*  session whose sandbox was switched since yields to that sandbox's own
*  mode (permission-mode.ts). */
const PERMISSION_MODE = {
	key: "permissionMode",
	kind: "select",
	document: "plugin",
	effect: "new-session",
	async options() {
		return CLAUDE_PERMISSION_MODES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.permissionMode;
		return isClaudePermissionMode(value) ? value : DEFAULT_CLAUDE_PERMISSION_MODE;
	},
	apply(document, value) {
		if (!isClaudePermissionMode(value)) throw new Error("Invalid value for global setting permissionMode");
		if (value === "auto") delete document.permissionMode;
		else document.permissionMode = value;
	}
};
/** Which renderer draws Claude's visible output. Plugin settings, not Claude's:
*  the CLI has no opinion about how DSH paints a turn. The option labels stay
*  machine-readable ids; the Client translates the two known values. */
const RENDERER = {
	key: "renderer",
	kind: "select",
	document: "plugin",
	effect: "next-turn",
	async options() {
		return CLAUDE_RENDER_MODES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.renderer;
		return isClaudeRenderMode(value) ? value : DEFAULT_CLAUDE_RENDER_MODE;
	},
	apply(document, value) {
		if (!isClaudeRenderMode(value)) throw new Error("Invalid value for global setting renderer");
		if (value === "plugin") delete document.renderer;
		else document.renderer = value;
	}
};
/** Whether Claude's prose gets the highlight palette. Presentation only: no
*  record carries it and nothing on the server reads it back, so unlike
*  {@link RENDERER} the switch lands the moment the Client rewrites its own
*  stylesheet — hence 'immediate' rather than 'next-turn'. */
const PROSE = {
	key: "prose",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return CLAUDE_PROSE_MODES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.prose;
		return isClaudeProseMode(value) ? value : DEFAULT_CLAUDE_PROSE_MODE;
	},
	apply(document, value) {
		if (!isClaudeProseMode(value)) throw new Error("Invalid value for global setting prose");
		if (value === "plain") delete document.prose;
		else document.prose = value;
	}
};
/** How linked repositories (other checkouts touched by the session) are shown
*  above the composer dock. Plugin settings: immediate effect in client UI. */
const LINKED_REPOSITORIES = {
	key: "linkedRepositories",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return CLAUDE_LINKED_REPOSITORIES_MODES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.linkedRepositories;
		return isClaudeLinkedRepositoriesMode(value) ? value : "off";
	},
	apply(document, value) {
		if (!isClaudeLinkedRepositoriesMode(value)) throw new Error("Invalid value for global setting linkedRepositories");
		if (value === "off") delete document.linkedRepositories;
		else document.linkedRepositories = value;
	}
};
/** A shown/hidden switch for one piece of the plugin's own chat chrome,
*  applied by the Client at once. Hidden is the default and is not stored. */
const ON_OFF = ["on", "off"];
const DISPLAY_SWITCH_VALUES = ["shown", "hidden"];
function displaySwitch(key) {
	return {
		key,
		kind: "select",
		document: "plugin",
		effect: "immediate",
		async options() {
			return DISPLAY_SWITCH_VALUES.map((value) => ({
				value,
				label: value,
				source: "built-in"
			}));
		},
		read(document) {
			return document[key] === "shown" ? "shown" : "hidden";
		},
		apply(document, value) {
			if (value !== "shown" && value !== "hidden") throw new Error(`Invalid value for global setting ${key}`);
			if (value === "hidden") delete document[key];
			else document[key] = value;
		}
	};
}
/** "✻ Took 7m 58s" under each finished turn. */
const TURN_DURATION = displaySwitch("turnDuration");
/** The running turn's step and clock above the composer while scrolled up. */
const WORKING_DOCK = displaySwitch("workingDock");
/** A recap line when the owner comes back to a session after 5 minutes away
*  (away-summary-routes.ts). On by default; only 'off' is stored. A plugin key,
*  so Claude Code's own awaySummaryEnabled in ~/.claude/settings.json (the
*  terminal recap) stays independent. */
const AWAY_SUMMARY = {
	key: "awaySummary",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return ON_OFF.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		return document.awaySummary === "off" ? "off" : "on";
	},
	apply(document, value) {
		if (value !== "on" && value !== "off") throw new Error("Invalid value for global setting awaySummary");
		if (value === "on") delete document.awaySummary;
		else document.awaySummary = "off";
	}
};
/** The model route that writes the recap (away-summary.ts). Read for each recap;
*  the default is not stored. */
const AWAY_SUMMARY_ROUTE = {
	key: "awaySummaryRoute",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return RECAP_ROUTE_CHOICES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		return document.awaySummaryRoute === "opencode-go" ? "opencode-go" : "claude";
	},
	apply(document, value) {
		if (value !== "claude" && value !== "opencode-go") throw new Error("Invalid value for global setting awaySummaryRoute");
		if (value === "claude") delete document.awaySummaryRoute;
		else document.awaySummaryRoute = value;
	}
};
/** How much of Claude's task list reaches the Timeline tree (timeline-sync.ts).
*  "metadata" is the default. Read on each sync; the system prompt line it
*  adds is fixed when a Claude process starts. */
const TIMELINE_PROGRESS = {
	key: "timelineProgress",
	kind: "select",
	document: "plugin",
	effect: "new-session",
	async options() {
		return TIMELINE_PROGRESS_MODES.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		return isTimelineProgressMode(document.timelineProgress) ? document.timelineProgress : DEFAULT_TIMELINE_PROGRESS;
	},
	apply(document, value) {
		if (!isTimelineProgressMode(value)) throw new Error("Invalid value for global setting timelineProgress");
		if (value === "metadata") delete document.timelineProgress;
		else document.timelineProgress = value;
	}
};
/** Whether Claude's calls of bridged DSH tools use DSH's own tool cards
*  (native-tool-rows.ts). On by default since the 2026-12-10 experiment;
*  only the native renderer draws these rows. */
const DSH_TOOL_CARDS = {
	key: "dshToolCards",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return ON_OFF.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		return document.dshToolCards === "off" ? "off" : "on";
	},
	apply(document, value) {
		if (value !== "on" && value !== "off") throw new Error("Invalid value for global setting dshToolCards");
		if (value === "on") delete document.dshToolCards;
		else document.dshToolCards = value;
	}
};
function isBoundedInteger(value, min, max) {
	return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
function integerSetting(key, min, max, defaultFor, effect = "new-session") {
	return {
		key,
		kind: "text",
		document: "plugin",
		effect,
		maxLength: String(max).length,
		read(document, defaults = DEFAULT_LIMITS) {
			const value = document[key];
			return String(isBoundedInteger(value, min, max) ? value : defaultFor(defaults));
		},
		apply(document, value) {
			const parsed = typeof value === "string" && /^\d{1,6}$/u.test(value.trim()) ? Number(value.trim()) : value;
			if (!isBoundedInteger(parsed, min, max)) throw new Error(`Invalid value for global setting ${key}`);
			document[key] = parsed;
		}
	};
}
const MAX_PROCESSES = integerSetting("maxProcesses", 1, MAX_PROCESSES_LIMIT, (limits) => limits.maxProcesses, "immediate");
const IDLE_TIMEOUT_MINUTES = integerSetting("idleTimeoutMinutes", 1, MAX_IDLE_TIMEOUT_MINUTES, (limits) => Math.max(1, Math.round(limits.idleTimeoutMs / 6e4)));
/** When the composer warns about Claude's plan quota (client quota-alert.ts):
*  never, at 20% or 10% remaining in every window, or at the two custom
*  thresholds below. Default 20%, as in the Codex plugin's preset. */
const QUOTA_ALERT_LEVELS = [
	"off",
	"20",
	"10",
	"custom"
];
const DEFAULT_QUOTA_ALERT = "20";
const QUOTA_ALERT = {
	key: "quotaAlert",
	kind: "select",
	document: "plugin",
	effect: "immediate",
	async options() {
		return QUOTA_ALERT_LEVELS.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		const value = document.quotaAlert;
		return typeof value === "string" && QUOTA_ALERT_LEVELS.includes(value) ? value : DEFAULT_QUOTA_ALERT;
	},
	apply(document, value) {
		if (typeof value !== "string" || !QUOTA_ALERT_LEVELS.includes(value)) throw new Error("Invalid value for global setting quotaAlert");
		if (value === DEFAULT_QUOTA_ALERT) delete document.quotaAlert;
		else document.quotaAlert = value;
	}
};
/** Custom thresholds, in percent remaining: the 5-hour window, and the weekly ones. */
const QUOTA_ALERT_SHORT = integerSetting("quotaAlertShort", 1, 100, () => 20, "immediate");
const QUOTA_ALERT_LONG = integerSetting("quotaAlertLong", 1, 100, () => 20, "immediate");
/** Effort levels a settings file takes; `max` is session-only (supervisor.ts). */
const EFFORT_LEVELS = [
	"low",
	"medium",
	"high",
	"xhigh"
];
/** The effort a session starts with when DSH sends none; the adapter also
*  offers it as the composer's default (adapter.ts). Read at session start.
*  `ultracode` is its own key in the file and does not set the effort, so this
*  row owns both keys: Ultracode writes `ultracode: true` with `effortLevel: xhigh`. */
const EFFORT_LEVEL = {
	key: "effortLevel",
	kind: "select",
	document: "claude",
	effect: "new-session",
	async options() {
		return [
			"default",
			...EFFORT_LEVELS,
			"ultracode"
		].map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		if (document.ultracode === true) return "ultracode";
		return EFFORT_LEVELS.includes(document.effortLevel) ? document.effortLevel : "default";
	},
	apply(document, value) {
		if (value !== "default" && value !== "ultracode" && !EFFORT_LEVELS.includes(value)) throw new Error("Invalid value for global setting effortLevel");
		delete document.ultracode;
		delete document.effortLevel;
		if (value === "ultracode") {
			document.ultracode = true;
			document.effortLevel = "xhigh";
		} else if (value !== "default") document.effortLevel = value;
	}
};
/** Claude Code compacts a long conversation on its own unless this is false. */
const AUTO_COMPACT = {
	key: "autoCompactEnabled",
	kind: "select",
	document: "claude",
	effect: "new-session",
	async options() {
		return ON_OFF.map((value) => ({
			value,
			label: value,
			source: "built-in"
		}));
	},
	read(document) {
		return document.autoCompactEnabled === false ? "off" : "on";
	},
	apply(document, value) {
		if (value !== "on" && value !== "off") throw new Error("Invalid value for global setting autoCompactEnabled");
		if (value === "on") delete document.autoCompactEnabled;
		else document.autoCompactEnabled = false;
	}
};
function pickerObject(document) {
	return object(document.modelPicker);
}
function pickerEntries(document) {
	const options = pickerObject(document)?.options;
	return Array.isArray(options) ? options.map(object).filter((entry) => typeof entry?.model === "string" && entry.model !== "") : [];
}
/** The models a picker or fallback row can name: the picker's own entries
*  first (the user's labels), then what the CLI lists that they do not. */
function modelChoices(context) {
	const seen = /* @__PURE__ */ new Set();
	const choices = [];
	const add = (entry, source) => {
		if (seen.has(entry.model)) return;
		seen.add(entry.model);
		choices.push({
			value: entry.model,
			label: entry.label ?? entry.model,
			source
		});
	};
	for (const entry of pickerEntries(context.claude)) add({
		model: entry.model,
		...typeof entry.label === "string" ? { label: entry.label } : {}
	}, "user");
	for (const model of context.cliModels) add({
		model: model.value,
		label: model.label
	}, "built-in");
	return choices;
}
/** The model the CLI falls back to when the main one is overloaded. The file
*  holds an ordered list; this row writes one and leaves a longer list as it is. */
const FALLBACK_MODEL = {
	key: "fallbackModel",
	kind: "select",
	document: "claude",
	effect: "new-session",
	async options(_paths, context) {
		return [{
			value: "none",
			label: "none",
			source: "built-in"
		}, ...modelChoices(context)];
	},
	read(document) {
		const list = document.fallbackModel;
		if (!Array.isArray(list) || list.length === 0) return "none";
		return list.map(String).join(", ");
	},
	apply(document, value, options) {
		if (typeof value !== "string") throw new Error("Invalid value for global setting fallbackModel");
		if (value === FALLBACK_MODEL.read(document, options) && value !== "none") return;
		if (!options.some((option) => option.value === value)) throw new Error("Invalid value for global setting fallbackModel");
		if (value === "none") delete document.fallbackModel;
		else document.fallbackModel = [value];
	}
};
const DESCRIPTORS = [
	OUTPUT_STYLE,
	EFFORT_LEVEL,
	{
		key: "modelPicker",
		kind: "list",
		document: "claude",
		effect: "new-session",
		async options(_paths, context) {
			return modelChoices(context);
		},
		read(document) {
			return [...new Set(pickerEntries(document).map((entry) => entry.model))];
		},
		apply(document, value, options) {
			if (!Array.isArray(value) || value.some((model) => typeof model !== "string" || !options.some((option) => option.value === model)) || new Set(value).size !== value.length) throw new Error("Invalid value for global setting modelPicker");
			if (value.length === 0) {
				delete document.modelPicker;
				return;
			}
			const kept = /* @__PURE__ */ new Map();
			for (const entry of pickerEntries(document)) if (!kept.has(entry.model)) kept.set(entry.model, entry);
			const entries = value.map((model) => kept.get(model) ?? {
				model,
				label: options.find((option) => option.value === model).label
			});
			const current = pickerObject(document);
			document.modelPicker = current === void 0 ? {
				replaceBuiltInOptions: true,
				options: entries
			} : {
				...current,
				options: entries
			};
		}
	},
	FALLBACK_MODEL,
	AUTO_COMPACT,
	PERMISSION_SELECTOR,
	PERMISSION_MODE,
	RENDERER,
	PROSE,
	LINKED_REPOSITORIES,
	TURN_DURATION,
	WORKING_DOCK,
	AWAY_SUMMARY,
	AWAY_SUMMARY_ROUTE,
	DSH_TOOL_CARDS,
	TIMELINE_PROGRESS,
	WORKTREE_BRANCH_PREFIX,
	MAX_PROCESSES,
	IDLE_TIMEOUT_MINUTES,
	QUOTA_ALERT,
	QUOTA_ALERT_SHORT,
	QUOTA_ALERT_LONG
];
const DESCRIPTOR_BY_KEY = new Map(DESCRIPTORS.map((descriptor) => [descriptor.key, descriptor]));
let pendingWrite = Promise.resolve();
function documentFor(descriptor, documents) {
	return documents[descriptor.document];
}
async function views(documents, paths, defaults, cliModels) {
	const context = {
		claude: documents.claude,
		cliModels
	};
	return { settings: await Promise.all(DESCRIPTORS.map(async (descriptor) => {
		const document = documentFor(descriptor, documents);
		if (descriptor.kind === "text") return {
			key: descriptor.key,
			kind: descriptor.kind,
			value: descriptor.read(document, defaults),
			defaultValue: descriptor.read({}, defaults),
			maxLength: descriptor.maxLength,
			effect: descriptor.effect
		};
		if (descriptor.kind === "list") {
			const discovered = await descriptor.options(paths, context);
			const value = descriptor.read(document);
			return {
				key: descriptor.key,
				kind: descriptor.kind,
				value,
				defaultValue: descriptor.read({}),
				options: discovered,
				effect: descriptor.effect
			};
		}
		const discovered = await descriptor.options(paths, context);
		const value = descriptor.read(document, discovered);
		const options = discovered.some((option) => option.value === value) ? discovered : [...discovered, {
			value,
			label: value,
			source: "configured"
		}];
		return {
			key: descriptor.key,
			kind: descriptor.kind,
			value,
			defaultValue: descriptor.read({}, discovered),
			options,
			effect: descriptor.effect
		};
	})) };
}
async function readDocuments(paths) {
	const [claude, plugin] = await Promise.all([readDocument(paths.settingsFile), readDocument(paths.pluginSettingsFile)]);
	return {
		claude,
		plugin
	};
}
async function readGlobalSettings(deps = {}) {
	const paths = pathsFor(deps);
	return views(await readDocuments(paths), paths, deps.defaultLimits ?? DEFAULT_LIMITS, deps.cliModels?.() ?? []);
}
/** Supervisor limits the user overrode in Settings; absent keys fall back to the plugin config. */
async function readSupervisorLimitOverrides(deps = {}) {
	let document;
	try {
		document = await readDocument(pathsFor(deps).pluginSettingsFile);
	} catch {
		return {};
	}
	const maxProcesses = document.maxProcesses;
	const idleTimeoutMinutes = document.idleTimeoutMinutes;
	return {
		...isBoundedInteger(maxProcesses, 1, MAX_PROCESSES_LIMIT) ? { maxProcesses } : {},
		...isBoundedInteger(idleTimeoutMinutes, 1, MAX_IDLE_TIMEOUT_MINUTES) ? { idleTimeoutMs: idleTimeoutMinutes * 6e4 } : {}
	};
}
/** The renderer the Host should produce output for. A missing, unreadable, or
*  malformed plugin settings file keeps today's plugin-owned transcript. */
async function readRenderMode(deps = {}) {
	let document;
	try {
		document = await readDocument(pathsFor(deps).pluginSettingsFile);
	} catch {
		return DEFAULT_CLAUDE_RENDER_MODE;
	}
	return isClaudeRenderMode(document.renderer) ? document.renderer : DEFAULT_CLAUDE_RENDER_MODE;
}
/** Which selector Claude sessions use; unreadable settings mean this plugin's. */
async function readPermissionSelector(deps = {}) {
	let document;
	try {
		document = await readDocument(pathsFor(deps).pluginSettingsFile);
	} catch {
		return DEFAULT_CLAUDE_PERMISSION_SELECTOR;
	}
	return isClaudePermissionSelector(document.permissionSelector) ? document.permissionSelector : DEFAULT_CLAUDE_PERMISSION_SELECTOR;
}
/** The mode a session runs under until it chooses one. A missing, unreadable,
*  or malformed plugin settings file means Claude Code's classifier decides. */
async function readDefaultPermissionMode(deps = {}) {
	let document;
	try {
		document = await readDocument(pathsFor(deps).pluginSettingsFile);
	} catch {
		return DEFAULT_CLAUDE_PERMISSION_MODE;
	}
	return isClaudePermissionMode(document.permissionMode) ? document.permissionMode : DEFAULT_CLAUDE_PERMISSION_MODE;
}
async function readWorktreeBranchPrefix(deps = {}) {
	const paths = pathsFor(deps);
	return WORKTREE_BRANCH_PREFIX.read(await readDocument(paths.pluginSettingsFile));
}
async function atomicWrite(path, document) {
	await mkdir(dirname(path), {
		recursive: true,
		mode: 448
	});
	const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
	try {
		await writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, {
			encoding: "utf8",
			mode: 384,
			flag: "wx"
		});
		await chmod(temporary, 384);
		await rename(temporary, path);
		await chmod(path, 384);
	} finally {
		await rm(temporary, { force: true }).catch(() => void 0);
	}
}
function updateGlobalSettings(changes, deps = {}) {
	const changeObject = object(changes);
	if (changeObject === void 0 || Object.keys(changeObject).length === 0) return Promise.reject(/* @__PURE__ */ new Error("Global settings changes must be a non-empty object"));
	for (const key of Object.keys(changeObject)) if (!DESCRIPTOR_BY_KEY.has(key)) return Promise.reject(/* @__PURE__ */ new Error(`Unsupported global setting: ${key}`));
	const paths = pathsFor(deps);
	const operation = pendingWrite.catch(() => void 0).then(async () => {
		const documents = await readDocuments(paths);
		const changedDocuments = /* @__PURE__ */ new Set();
		for (const [key, value] of Object.entries(changeObject)) {
			const descriptor = DESCRIPTOR_BY_KEY.get(key);
			const document = documentFor(descriptor, documents);
			const context = {
				claude: documents.claude,
				cliModels: deps.cliModels?.() ?? []
			};
			if (descriptor.kind === "text") descriptor.apply(document, value);
			else descriptor.apply(document, value, await descriptor.options(paths, context));
			changedDocuments.add(descriptor.document);
		}
		if (changedDocuments.has("claude")) await atomicWrite(paths.settingsFile, documents.claude);
		if (changedDocuments.has("plugin")) await atomicWrite(paths.pluginSettingsFile, documents.plugin);
		return views(documents, paths, deps.defaultLimits ?? DEFAULT_LIMITS, deps.cliModels?.() ?? []);
	});
	pendingWrite = operation;
	return operation;
}
async function requestJson(io) {
	const body = object(await io.body(MAX_REQUEST_BYTES));
	if (body === void 0 || Object.keys(body).some((key) => key !== "changes")) throw new Error("Invalid global settings request");
	return body.changes;
}
function registerClaudeGlobalSettingsRoute(ctx, deps = {}) {
	registerPluginRoute(ctx, {
		mode: "unary",
		kind: "exact",
		path: CLAUDE_GLOBAL_SETTINGS_PATH,
		methods: ["GET", "PATCH"],
		budget: "fast",
		handler: async (io) => {
			try {
				const result = io.method === "GET" ? await readGlobalSettings(deps) : await updateGlobalSettings(await requestJson(io), deps);
				if (io.method === "PATCH") await deps.onUpdated?.();
				return {
					status: 200,
					value: deps.models === void 0 ? result : {
						...result,
						models: deps.models()
					}
				};
			} catch (error) {
				return {
					status: 400,
					value: { error: error instanceof Error ? error.message : "Invalid global settings request" }
				};
			}
		}
	});
}
//#endregion
//#region src/index.ts
const name = "llm-claude";
const inject = [
	"llm",
	"agents",
	"agentPresets",
	"commands",
	"subprocess",
	"approval",
	"userQuestions",
	"attachments"
];
const CLAUDE_SCOPE_UNAVAILABLE_MESSAGE = "agent command scope unavailable (preset route not mounted?)";
const CATALOG_RETRY_MS = 5e3;
/** How long after the plugin loads it restarts the schedules of the last run. */
const LOOP_RESTORE_DELAY_MS = 2e4;
/** Keepers start sooner than the loops: a mid-turn session shows its turn
*  stopped until it is adopted. A resume the Host refuses this early is
*  tried again (supervisor KEEPER_AGENT_RETRY). */
const KEEPER_ADOPT_DELAY_MS = 3e3;
const KEEPER_PRUNE_INTERVAL_MS = 36e5;
const GATEWAY_MODELS_REFRESH_MS = 6e5;
const GATEWAY_MODELS_RETRY_MS = 3e4;
const SCOPE_RETRY_MS = 500;
const MAX_CATALOG_RETRIES = 3;
const MAX_SCOPE_RETRIES = 24;
function mountClaudeMetadata(ctx, supervisor, agent, model, publishCommands = () => {}, resolveCommands = () => ctx.agentPresets.serviceFor(agent, CLAUDE_COMMANDS_SERVICE), readQuotas = async () => void 0) {
	if (ctx.agentPresets.composedPreset(agent.ctx) !== "claude") return void 0;
	let stopped = false;
	let pending = Promise.resolve();
	let commandScope;
	const scopedCommands = () => {
		const scoped = commandScope ?? resolveCommands();
		if (scoped === void 0) throw new Error(CLAUDE_SCOPE_UNAVAILABLE_MESSAGE);
		commandScope = scoped;
		return scoped;
	};
	const commandTarget = { list: () => scopedCommands().list(agent) };
	const warn = (area, error) => {
		ctx.logger.warn(`dsh-claude: ${area} refresh failed for ${String(agent.id)}: ${error instanceof Error ? error.message : String(error)}`);
	};
	/** A session that is mid-turn, or a process pool with no free slot, is not a
	*  failed refresh: it is one that has to wait. The metadata lane refuses to
	*  disturb a running turn by design, so warning about it filled the log for
	*  the whole length of every long turn. A busy session refreshes again on its
	*  own idle transition; a full pool is another session's turn, so the catalog
	*  keeps its bounded retry, just without the warning. */
	const deferrable = (error) => error instanceof ClaudeTurnBusyError || error instanceof ClaudeProcessLimitError || error instanceof ClaudeMetadataDeferredError;
	const isScopeUnavailable = (error) => {
		if (error instanceof Error) return error.message === CLAUDE_SCOPE_UNAVAILABLE_MESSAGE;
		return String(error) === CLAUDE_SCOPE_UNAVAILABLE_MESSAGE;
	};
	const diagnostic = claudeBridgeDiagnostics.get(agent) ?? { attempts: 0 };
	claudeBridgeDiagnostics.set(agent, diagnostic);
	let catalogRetries = 0;
	let scopeRetries = 0;
	let retryTimer;
	const scheduleRetry = (area, attempt) => {
		if (retryTimer !== void 0) clearTimeout(retryTimer);
		const delay = area === "command catalog" ? CATALOG_RETRY_MS * attempt : Math.min(SCOPE_RETRY_MS * 2 ** attempt, 5e3);
		retryTimer = setTimeout(() => {
			if (!stopped) refresh();
		}, delay);
		retryTimer.unref?.();
	};
	const refresh = () => {
		pending = pending.then(async () => {
			if (stopped) return;
			diagnostic.attempts += 1;
			let catalog;
			try {
				catalog = await supervisor.supportedCommands(agent, model);
				catalogRetries = 0;
				scopeRetries = 0;
				diagnostic.lastCatalog = catalog.length;
				delete diagnostic.lastError;
			} catch (error) {
				diagnostic.lastError = error instanceof Error ? error.message : String(error);
				if (!deferrable(error)) warn("command catalog", error);
				if (!stopped && !(error instanceof ClaudeTurnBusyError) && catalogRetries < MAX_CATALOG_RETRIES) {
					catalogRetries += 1;
					scheduleRetry("command catalog", catalogRetries);
				}
			}
			if (stopped || catalog === void 0) return;
			try {
				const commands = projectClaudeCommands(catalog, commandTarget);
				publishCommands(commands);
				diagnostic.registered = commands.map((view) => view.publicName);
				if (!stopped) scopeRetries = 0;
			} catch (error) {
				diagnostic.lastError = error instanceof Error ? error.message : String(error);
				warn("command catalog", error);
				if (!stopped && isScopeUnavailable(error) && scopeRetries < MAX_SCOPE_RETRIES) {
					scopeRetries += 1;
					scheduleRetry("command scope", scopeRetries);
				}
			}
			if (stopped) return;
			try {
				const quotas = await readQuotas(Date.now());
				if (quotas !== void 0) {
					if (!stopped) recordPlanUsage(quotas);
				} else {
					const plan = await supervisor.planUsage(agent, model);
					if (!stopped) recordPlanUsage(normalizePlanUsage(plan, Date.now()));
				}
			} catch (error) {
				if (!deferrable(error)) warn("plan usage", error);
			}
		});
	};
	return agent.ctx.effect(() => {
		const stopStatus = agent.ctx.on("agent/status", ({ status }) => {
			if (status === "idle") refresh();
		});
		refresh();
		return async () => {
			stopped = true;
			publishCommands([]);
			if (retryTimer !== void 0) clearTimeout(retryTimer);
			stopStatus();
			await pending;
		};
	}, "dsh-claude: agent metadata bridge");
}
async function apply(ctx, config) {
	if (process.getuid?.() === 0) process.env.IS_SANDBOX = "1";
	const runner = withElectronNodeRunner(ctx.subprocess);
	let systemProxy;
	const subprocess = withSystemProxy(runner, () => systemProxy);
	detectWindowsSystemProxy(runner).then((proxy) => {
		systemProxy = proxy;
		if (proxy !== void 0) ctx.logger.info("dsh-claude: child processes use the Windows system proxy");
	});
	const defaultLimits = {
		idleTimeoutMs: 18e5,
		maxProcesses: 4
	};
	ctx.on("loader/volatile-update", ((paths) => {
		if (needsRestart(paths)) Promise.resolve().then(() => ctx.fiber.restart());
	}));
	const gateway = claudeGateway(configValue(config, "gatewayUrl"), configValue(config, "gatewayKeyFile"));
	const readGatewayQuotas = async (fetchedAt) => gateway === void 0 ? void 0 : readMagpieQuotas(gateway.url, fetchedAt);
	/** The reasoning levels of each gateway model, from its last model list. */
	const gatewayLevels = /* @__PURE__ */ new Map();
	const gatewayEnv = async (model) => gateway === void 0 || !isGatewayModel(model) ? void 0 : gatewayProcessEnv(gateway, model, gatewayLevels.get(model) ?? []);
	let nativeToolRowsSupport;
	probeNativeToolRows().then((support) => {
		nativeToolRowsSupport = support;
		if (!support.ok) ctx.logger.warn(`dsh-claude: Claude tools stay plugin-drawn under the native renderer: ${support.reason}`);
	});
	const keeperSetting = configValue(config, "keeper");
	const keeperOn = keeperSetting !== false && keeperSupported();
	if (keeperSetting === true && !keeperSupported()) ctx.logger.warn("dsh-claude: keeper is not supported in this Host (Windows or Electron); Claude runs under the Host");
	const supervisorConfig = {
		nativeToolRows: () => nativeToolRowsSupport,
		...keeperOn ? { keeper: () => ({ log: (message) => {
			ctx.logger.info(message);
		} }) } : {},
		executablePath: "",
		get defaultModel() {
			return configValue(config, "model") || "default";
		},
		get foregroundBashBackgroundMs() {
			return configValue(config, "foregroundBashBackgroundMs") ?? 3e5;
		},
		...defaultLimits
	};
	const applySettingsOverrides = async () => {
		const overrides = await readSupervisorLimitOverrides();
		supervisorConfig.idleTimeoutMs = overrides.idleTimeoutMs ?? defaultLimits.idleTimeoutMs;
		supervisorConfig.maxProcesses = overrides.maxProcesses ?? defaultLimits.maxProcesses;
	};
	await applySettingsOverrides();
	let permissionSelector = await readPermissionSelector();
	const sidecar = new ClaudeSidecarRepository();
	const repositoryStatus = new RepositoryStatusService(subprocess);
	const repositorySetup = new RepositorySetupService(subprocess, {
		branchPrefix: () => readWorktreeBranchPrefix(),
		summarizeBranch: (intent) => summarizeBranchSlug(supervisorConfig.executablePath, intent)
	});
	const reviewComments = new ReviewCommentStore();
	const commandCatalogs = /* @__PURE__ */ new Map();
	/** The Host's access knobs, driven from a Claude mode; see permission-mode-host.ts. */
	const hostPresets = {
		presets: () => ctx.get("permissionPresets"),
		setPolicy: (agent, policy) => {
			ctx.approval.setPolicy(agent, policy);
		}
	};
	const loops = new LoopStore({
		file: dshHomePath("plugins", "dsh-claude", "loops.json"),
		logger: { warn: (message) => {
			ctx.logger.warn(message);
		} }
	});
	const supervisor = new ClaudeSupervisor({
		runtime: subprocess,
		approval: ctx.approval,
		userQuestions: ctx.userQuestions,
		config: supervisorConfig,
		resolveAgent: (sessionId) => ctx.agents.get(sessionId),
		hostStopping: () => hostStopping(ctx),
		saveLoop: (sessionId, loop) => {
			loops.save(sessionId, loop);
		},
		limitResetAt: async () => gateway === void 0 ? void 0 : claudeLimitResetAt(await readMagpieQuotas(gateway.url, Date.now()), Date.now()),
		processEnv: gatewayEnv,
		dshTools: (sessionId) => createDshToolBridge(ctx.get("tools"), () => ctx.agents.get(sessionId), configValue(config, "dshTools") ?? DEFAULT_BRIDGED_DSH_TOOLS, (message) => {
			ctx.logger.warn(message);
		}),
		dshToolCall: (sessionId) => dshToolCaller(ctx.get("tools"), () => ctx.agents.get(sessionId)),
		runDetached: (operation) => ctx.agents.withoutInitiator(operation),
		sidecar,
		defaultPermissionMode: () => readDefaultPermissionMode(),
		permissionSelector: async () => permissionSelector,
		logger: { warn: (message) => {
			ctx.logger.warn(message);
		} },
		hostJobs: new ClaudeHostJobs(() => ctx.get("jobs"), (message) => {
			ctx.logger.warn(message);
		})
	});
	let bootFailure;
	let executableResolved = false;
	try {
		supervisorConfig.executablePath = (await resolveClaudeExecutable(subprocess, configValue(config, "executablePath") || void 0)).path;
		executableResolved = true;
		const defaultProvider = ctx.get("agentDefaultModel")?.currentSelection().provider;
		const adapter = createClaudeCodeAdapter(supervisor, ctx.agents, ctx.attachments, (agent) => ctx.agentPresets.composedPreset(agent.ctx), (sessionId) => reviewComments.drain(sessionId), () => readRenderMode(), (request) => summarizeSessionTitle(supervisorConfig.executablePath, request), () => probeClaudeModels(supervisorConfig.executablePath), (request) => answerTimelineReport(supervisorConfig.executablePath, request));
		const routes = ctx.llm.registerAdapter(initialClaudeProviderRoutes(defaultProvider), adapter);
		const syncRoutes = () => {
			syncClaudeProviderRoutes(routes, (message) => {
				ctx.logger.warn(message);
			});
		};
		ctx.effect(() => onClaudeLineup(syncRoutes), "dsh-claude: provider routes");
		syncRoutes();
		recordGatewayModels([]);
		if (gateway !== void 0) {
			let stopped = false;
			let timer;
			const refreshGatewayModels = async () => {
				const models = await readGatewayModels(gateway);
				if (stopped) return;
				if (models !== void 0) {
					gatewayLevels.clear();
					for (const model of models) gatewayLevels.set(model.info.value, model.levels);
					recordGatewayModels(models.map((model) => model.info));
				}
				timer = setTimeout(() => {
					refreshGatewayModels();
				}, models === void 0 ? GATEWAY_MODELS_RETRY_MS : GATEWAY_MODELS_REFRESH_MS);
				timer.unref?.();
			};
			refreshGatewayModels();
			ctx.effect(() => () => {
				stopped = true;
				if (timer !== void 0) clearTimeout(timer);
				recordGatewayModels([]);
			}, "dsh-claude: gateway models");
		}
		ensureClaudeModels(() => probeClaudeModels(supervisorConfig.executablePath)).then(() => {
			const defaults = ctx.get("agentDefaultModel");
			const current = defaults?.currentSelection();
			if (defaults === void 0 || current === void 0 || !isClaudeProvider(current.provider)) return;
			const next = canonicalClaudeSelection(current);
			if (next.provider === current.provider && next.model === current.model) return;
			return defaults.saveSelection(next);
		}).catch((error) => {
			ctx.logger.warn(`dsh-claude: could not normalize the default model: ${error instanceof Error ? error.message : String(error)}`);
		});
		ctx.provide(CLAUDE_STEERING_SERVICE, { deliver: (sessionId, prompt) => supervisor.deliverSteering(sessionId, prompt) });
		ctx.effect(() => ctx.on("session/event", (session, event) => {
			if (event.type !== "turn/end") return;
			const turn = event.data?.turn;
			if (typeof turn === "number") supervisor.dshTurnEnded(session.id, turn);
		}), "dsh-claude: stop rows when DSH ends their turn");
		ctx.effect(() => mountClaudeSteering(ctx, supervisor, ctx.attachments, async () => await readRenderMode() === "native", (message) => {
			ctx.logger.warn(message);
		}), "dsh-claude: steering bridge");
		ctx.effect(() => mountLateStepInputs(ctx, {
			isBusy: (sessionId) => supervisor.isBusy(sessionId),
			canSteer: (sessionId) => supervisor.canSteer(sessionId),
			deliverSteering: (sessionId, prompt, messageIds, notice) => supervisor.deliverSteering(sessionId, prompt, messageIds, notice),
			wasSteered: (sessionId, messageId) => supervisor.wasSteered(sessionId, messageId),
			holdsSteps: (agent) => adapter.holdsSteps(agent),
			dropSteps: (agent) => {
				adapter.dropSteps(agent);
			}
		}, ctx.attachments, (message) => {
			ctx.logger.warn(message);
		}), "dsh-claude: input between Claude steps");
		ctx.effect(() => {
			const mounted = /* @__PURE__ */ new Map();
			const pending = /* @__PURE__ */ new Set();
			const MOUNT_RETRY_MS = 200;
			const MOUNT_RETRY_LIMIT = 50;
			/** A session this plugin just met (created, or switched to the Claude
			*  preset) is put on the sandbox its default mode needs, so a Host whose
			*  default preset is full access does not turn a configured `auto` into
			*  bypass. Sessions found on boot keep whatever they were on. */
			const align = async (agent) => {
				if (permissionSelector === "native") return;
				const sessionId = agent.id;
				try {
					const [projection, defaultMode] = await Promise.all([sidecar.read(sessionId), readDefaultPermissionMode()]);
					alignSessionWithDefault(hostPresets, agent, projection.permissionMode, defaultMode);
				} catch (error) {
					ctx.logger.warn(`dsh-claude: default permission mode not applied for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`);
				}
			};
			const mount = (agent, fresh) => {
				if (mounted.has(agent)) return;
				const sessionId = agent.id;
				if (fresh) align(agent);
				const dispose = mountClaudeMetadata(ctx, supervisor, agent, supervisorConfig.defaultModel, (commands) => {
					if (commands.length === 0) commandCatalogs.delete(sessionId);
					else commandCatalogs.set(sessionId, commands);
				}, void 0, readGatewayQuotas);
				const unproxy = dispose !== void 0 && nativeStepsEnabled() ? registerProxyTools(agent, (caller, toolUseId, signal) => adapter.proxyResult(caller, toolUseId, signal)) : void 0;
				if (dispose !== void 0) mounted.set(agent, unproxy === void 0 ? dispose : async () => {
					unproxy();
					await dispose();
				});
				pending.delete(agent);
			};
			const mountWhenPresetSettles = (agent, fresh) => {
				if (mounted.has(agent) || pending.has(agent)) return;
				if (ctx.agentPresets.composedPreset(agent.ctx) !== void 0) {
					mount(agent, fresh);
					return;
				}
				pending.add(agent);
				let attempts = 0;
				const retry = () => {
					if (mounted.has(agent) || !pending.has(agent)) return;
					if (ctx.agentPresets.composedPreset(agent.ctx) !== void 0) {
						mount(agent, fresh);
						return;
					}
					attempts += 1;
					if (attempts >= MOUNT_RETRY_LIMIT) {
						pending.delete(agent);
						return;
					}
					setTimeout(retry, MOUNT_RETRY_MS).unref?.();
				};
				setTimeout(retry, MOUNT_RETRY_MS).unref?.();
			};
			const stopCreated = ctx.on("agent/created", ({ agent }) => {
				mountWhenPresetSettles(agent, true);
			});
			const onPresetSelected = ctx.on;
			const stopSelected = onPresetSelected("agent-preset/selected", (sessionId, preset) => {
				if (preset !== "claude") return;
				const agent = ctx.agents.get(sessionId);
				if (agent !== void 0) mountWhenPresetSettles(agent, true);
			});
			for (const agent of ctx.agents.list()) mountWhenPresetSettles(agent, false);
			return async () => {
				stopCreated();
				stopSelected();
				pending.clear();
				await Promise.allSettled([...mounted.values()].map((dispose) => dispose()));
				mounted.clear();
			};
		}, "dsh-claude: metadata bridges");
		ctx.effect(() => {
			const agentOf = (sessionId) => ctx.agents.get(sessionId);
			const defaults = () => ctx.get("agentDefaultModel");
			const sync = createPresetModelSync({
				currentSelection: (sessionId) => {
					const agent = agentOf(sessionId);
					const projections = ctx.get("sessionProjections");
					return (agent === void 0 ? void 0 : projections?.stateOf(agent.session, "modelSelection")?.pending) ?? defaults()?.currentSelection();
				},
				isBlank: (sessionId) => {
					const session = agentOf(sessionId)?.session;
					if (session === void 0 || session.header.origin === "subagent" || session.header.parentSession !== void 0) return false;
					return session.requestHeader?.() === void 0;
				},
				selectModel: async (request) => {
					const controller = ctx.get("sessionController");
					if (controller === void 0) throw new Error("the Host mounts no session controller");
					return controller.selectModel(request);
				},
				fallbackOtherModel: async () => {
					for (const provider of ctx.llm.listProviders()) {
						if (isClaudeProvider(provider.id)) continue;
						const models = await ctx.llm.listModels(provider.id).catch(() => []);
						if (models[0] !== void 0) return {
							provider: provider.id,
							model: models[0].id
						};
					}
				},
				defaultClaudeModel: () => supervisorConfig.defaultModel,
				warn: (message) => {
					ctx.logger.warn(message);
				}
			});
			sync.remember(defaults()?.currentSelection());
			const onPresetSelected = ctx.on;
			const stopSelected = onPresetSelected("agent-preset/selected", (sessionId, preset) => {
				sync.sync(sessionId, preset);
			});
			const stopCreated = ctx.on("agent/created", ({ agent }) => {
				let attempts = 0;
				const check = () => {
					const preset = ctx.agentPresets.composedPreset(agent.ctx);
					if (preset !== void 0) {
						sync.sync(agent.id, preset);
						return;
					}
					if (++attempts < 25) setTimeout(check, 200).unref?.();
				};
				check();
			});
			return () => {
				stopSelected();
				stopCreated();
			};
		}, "dsh-claude: preset model sync");
	} catch (error) {
		bootFailure = {
			step: executableResolved ? "initialization" : "executable",
			error
		};
	}
	ctx.on("agent/disposed", async ({ agent }) => {
		reviewComments.disposeSession(agent.id);
		await supervisor.disposeSession(agent.id, "agent disposed by the Host");
	});
	let sweepWorktrees;
	const injectWorkspaceRegistry = ctx.inject;
	injectWorkspaceRegistry(["workspaceRegistry"], (sweepCtx) => {
		const archiveSessions = async (worktreePath) => {
			const persistence = sweepCtx.get("sessionPersistence");
			if (persistence === void 0) return;
			const target = comparablePath(worktreePath);
			for (const header of await persistence.list()) {
				if (typeof header.id !== "string" || typeof header.cwd !== "string") continue;
				if (comparablePath(header.cwd) !== target) continue;
				await sweepCtx.workspaceRegistry.archiveSession(header.id).catch(() => void 0);
			}
		};
		const sweep = () => {
			try {
				const paths = sweepCtx.workspaceRegistry.list().map((workspace) => workspace.path);
				repositorySetup.cleanupOrphans(paths, archiveSessions).catch(() => void 0);
			} catch {}
		};
		sweepCtx.effect(() => {
			sweep();
			sweepWorktrees = sweep;
			const timer = setInterval(sweep, 6e4);
			timer.unref?.();
			return () => {
				sweepWorktrees = void 0;
				clearInterval(timer);
			};
		}, "dsh-claude: worktree reconciliation");
	});
	const wakeForScheduledSend = scheduledSendWaker({
		resume: async (sessionId) => {
			await ensureAgent(ctx, sessionId);
		},
		cancelAll: (sessionId) => {
			for (const send of scheduledSends.list(sessionId)) scheduledSends.cancel(sessionId, send.id);
		},
		warn: (message) => {
			ctx.logger.warn(message);
		}
	});
	const scheduledSends = new ScheduledSendStore({
		file: dshHomePath("plugins", "dsh-claude", "scheduled-sends.json"),
		logger: { warn: (message) => {
			ctx.logger.warn(message);
		} },
		deliver: (sessionId, text) => {
			const agent = ctx.agents.get(sessionId);
			if (agent === void 0) {
				wakeForScheduledSend(sessionId);
				return "unavailable";
			}
			agent.followup({
				id: randomUUID(),
				role: "user",
				source: { kind: "user" },
				content: [{
					type: "text",
					text
				}]
			});
			return "sent";
		}
	});
	ctx.effect(() => {
		const timer = setTimeout(() => {
			loops.load().then((saved) => supervisor.restoreLoops(saved, (sessionId) => ensureAgent(ctx, sessionId)));
		}, LOOP_RESTORE_DELAY_MS);
		timer.unref?.();
		return () => {
			clearTimeout(timer);
		};
	}, "dsh-claude: restore /loop schedules");
	if (keeperOn) {
		const pruneKeepers = () => {
			try {
				const removed = pruneKeeperDirs();
				if (removed > 0) ctx.logger.info(`dsh-claude: removed ${String(removed)} directories of keepers that exited`);
			} catch (error) {
				ctx.logger.warn(`dsh-claude: keeper clean-up failed: ${error instanceof Error ? error.message : String(error)}`);
			}
		};
		ctx.effect(() => {
			const timer = setTimeout(() => {
				keeperTrace("adoption timer fired");
				supervisor.adoptKeepers((sessionId) => ensureAgent(ctx, sessionId)).finally(() => {
					pruneKeepers();
				});
			}, KEEPER_ADOPT_DELAY_MS);
			timer.unref?.();
			const sweep = setInterval(pruneKeepers, KEEPER_PRUNE_INTERVAL_MS);
			sweep.unref?.();
			return () => {
				clearTimeout(timer);
				clearInterval(sweep);
			};
		}, "dsh-claude: adopt Claude processes left in keepers");
	}
	ctx.effect(() => {
		scheduledSends.load().then(() => {
			scheduledSends.start();
		});
		return () => {
			scheduledSends.dispose();
		};
	}, "dsh-claude: scheduled sends");
	ctx.effect(() => {
		const file = dshHomePath("plugins", "dsh-claude", "activity.json");
		let last = "";
		let lastWrite = 0;
		const write = (running, stopped = false, kept = []) => {
			const key = `${running}:${stopped}:${kept.join(",")}`;
			const now = Date.now();
			if (key === last && now - lastWrite < 2e4) return;
			last = key;
			lastWrite = now;
			try {
				mkdirSync(dirname(file), { recursive: true });
				writeFileSync(file, JSON.stringify({
					pid: process.pid,
					running,
					stopped,
					updatedAt: now,
					kept
				}));
			} catch {}
		};
		const sample = () => {
			const snapshots = supervisor.snapshots();
			write(snapshots.filter((item) => item.state === "running" || item.state === "interrupting").length, false, snapshots.filter((item) => item.keptTurn === true).map((item) => item.sessionId));
		};
		sample();
		const timer = setInterval(sample, 2e3);
		timer.unref?.();
		return () => {
			clearInterval(timer);
			write(0, true);
		};
	}, "dsh-claude: activity file");
	ctx.effect(() => () => reviewComments.dispose(), "dsh-claude: review comments store");
	ctx.effect(() => () => supervisor.dispose(), "dsh-claude: process supervisor");
	ctx.effect(() => () => repositoryStatus.dispose(), "dsh-claude: repository status cache");
	ctx.inject(["webServer"], (webCtx) => {
		registerClaudeClientDiagnosticsRoute(webCtx);
		registerClaudeDoctorRoutes(webCtx, subprocess, supervisor, supervisorConfig, bootFailure);
		const desktopActions = webCtx.get("desktopActions");
		registerClaudeUpdateRoutes(webCtx, subprocess, { ...typeof desktopActions?.requestRestart === "function" ? { requestRestart: desktopActions.requestRestart.bind(desktopActions) } : {} });
		registerClaudeGlobalSettingsRoute(webCtx, {
			defaultLimits,
			models: () => claudeModelsOf(CLAUDE_CODE_PROVIDER).map((row) => ({
				value: row.id,
				label: row.name
			})),
			cliModels: () => latestClaudeModels().map((row) => ({
				value: row.value,
				label: row.name
			})),
			onUpdated: async () => {
				await applySettingsOverrides();
				permissionSelector = await readPermissionSelector();
				supervisor.limitsChanged();
			}
		});
		/** Linked pull requests cleaned up, as `clone root + branch`: the log
		*  still names them, so the sweep has to be told to stop listing them. */
		const cleanedLinked = /* @__PURE__ */ new Set();
		registerRepositorySetupRoute(webCtx, repositorySetup, () => sweepWorktrees?.(), (path, branch) => {
			repositoryStatus.invalidate(path);
			if (branch !== void 0) cleanedLinked.add(`${path}\0${branch}`);
		});
		registerRepositoryFileRoute(webCtx, repositoryStatus);
		registerJiraRoute(webCtx, new JiraService());
		const repositoryActions = new RepositoryActionService(subprocess, supervisorConfig.executablePath, (cwd) => repositoryStatus.invalidate(cwd));
		/** Checkouts besides its own a session's routes may act on: every root a
		*  projection sweep has ever vouched for, so a transient probe failure in
		*  one sweep does not un-authorise a linked bar the client still shows. */
		const extraRoots = new SessionRootLedger(48);
		const cwdForClaudeSession = (sessionId, root) => {
			const agent = webCtx.agents.get(sessionId);
			if (agent === void 0 || webCtx.agentPresets.composedPreset(agent.ctx) !== "claude") return void 0;
			if (root === void 0) return agent.session.header.cwd;
			return extraRoots.allows(sessionId, root) ? root : void 0;
		};
		const extraRepositoriesForClaudeSession = async (sessionId, activities) => {
			const cwd = cwdForClaudeSession(sessionId);
			if (cwd === void 0) return [];
			const inspected = repositoryStatus.inspect(cwd);
			const own = await repositoryStatus.rootOf(cwd);
			const touched = await touchedRepositoryRoots(touchedFilePaths(activities), own ?? cwd, (directory) => repositoryStatus.rootOf(directory), 12);
			const siblings = own === void 0 ? [] : (await repositoryStatus.worktreesOf(own)).filter((root) => root !== own && root !== cwd);
			const roots = [.../* @__PURE__ */ new Set([...touched, ...siblings])].slice(0, 12);
			const probed = await Promise.all(roots.map((root) => repositoryStatus.inspectLinked(root)));
			const checkouts = probed.filter((status) => linkedRepositoryShown(status));
			const covered = new Set(checkouts.map((status) => `${status.remote?.toLowerCase()}#${status.pullRequest?.number}`));
			const pullRequests = touchedPullRequests(activities, (await inspected).remote).filter((item) => !covered.has(`${item.repository}#${item.number}`)).slice(0, Math.max(0, 12 - checkouts.length));
			const parents = [...new Set([own ?? cwd, ...probed.flatMap((status) => status.root === void 0 ? [] : [status.root])].map((root) => dirname(root)))];
			const visited = pullRequests.length === 0 ? [] : visitedPaths(activities);
			const cloneFor = async (item) => {
				const named = probed.find((status) => status.status === "ready" && status.remote?.toLowerCase() === item.repository && status.root !== void 0);
				if (named?.root !== void 0) return named.root;
				const name = item.repository.split("/").at(-1) ?? "";
				const went = visited.filter((path) => path.toLowerCase().includes(name.toLowerCase()));
				for (const candidate of [...went, ...parents.map((parent) => join(parent, name))]) {
					const root = await repositoryStatus.rootOf(candidate);
					if (root === void 0) continue;
					const status = await repositoryStatus.inspect(root);
					if (status.status === "ready" && status.remote?.toLowerCase() === item.repository) return root;
				}
			};
			const detached = (await Promise.all(pullRequests.map(async (item) => {
				const cloneRoot = await cloneFor(item);
				const status = await repositoryStatus.inspectPullRequest(cloneRoot ?? cwd, item.repository, item.number);
				if (cloneRoot === void 0 || status.status !== "ready") return status;
				if (status.branch !== void 0 && cleanedLinked.has(`${cloneRoot}\0${status.branch}`)) return {
					status: "unavailable",
					cwd
				};
				return {
					...status,
					root: cloneRoot
				};
			}))).filter((status) => linkedRepositoryShown(status));
			const linked = [...checkouts, ...detached];
			extraRoots.vouch(sessionId, linked.flatMap((status) => status.root === void 0 ? [] : [status.root]));
			return linked;
		};
		registerRepositoryActionRoute(webCtx, repositoryActions, cwdForClaudeSession);
		registerClaudePromptsRoute(webCtx);
		const promptAssist = new PromptAssistService(subprocess, () => supervisorConfig.executablePath);
		registerClaudePromptNameRoute(webCtx, promptAssist);
		registerClaudePromptRefineRoute(webCtx, promptAssist);
		registerPullRequestFeedbackRoute(webCtx, new PullRequestFeedbackService(subprocess), cwdForClaudeSession);
		registerAskRoute(webCtx, new AskService(subprocess, supervisorConfig.executablePath, gatewayEnv), cwdForClaudeSession, (sessionId) => {
			const snapshot = supervisor.snapshots().find((item) => item.sessionId === sessionId);
			return snapshot === void 0 ? void 0 : {
				model: claudeModelValue(snapshot.model),
				...snapshot.thinkingMode === void 0 ? {} : { thinkingMode: snapshot.thinkingMode }
			};
		});
		const ownsClaudeSession = (sessionId) => {
			const agent = webCtx.agents.get(sessionId);
			return agent !== void 0 && webCtx.agentPresets.composedPreset(agent.ctx) === "claude";
		};
		registerReviewCommentRoute(webCtx, reviewComments, ownsClaudeSession);
		registerPlanFeedbackRoute(webCtx, supervisor.planFeedback, ownsClaudeSession);
		registerClaudeBackgroundTaskRoute(webCtx, { background: (sessionId, toolUseId) => supervisor.backgroundToolCall(sessionId, toolUseId) });
		registerClaudeRewindRoute(webCtx, sidecar, {
			eventsFor: (sessionId) => {
				const agent = webCtx.agents.get(sessionId);
				return agent === void 0 || webCtx.agentPresets.composedPreset(agent.ctx) !== "claude" ? void 0 : agent.session.snapshotEvents();
			},
			busy: (sessionId) => supervisor.snapshots().some((item) => item.sessionId === sessionId && (item.state === "running" || item.state === "interrupting")),
			reset: (sessionId) => supervisor.disposeSession(sessionId, "rewind reset"),
			restoreFiles: async (sessionId, tree) => {
				const cwd = webCtx.agents.get(sessionId)?.session.header.cwd;
				return cwd === void 0 ? false : restoreWorktreeTree(subprocess, cwd, tree);
			}
		});
		const claudeAgent = (sessionId) => {
			const agent = webCtx.agents.get(sessionId);
			return agent === void 0 || webCtx.agentPresets.composedPreset(agent.ctx) !== "claude" ? void 0 : agent;
		};
		registerClaudeRecapRoute(webCtx, {
			eventsFor: (sessionId) => claudeAgent(sessionId)?.session.snapshotEvents(),
			enabled: () => awaySummaryOn(),
			writerFor: (sessionId) => {
				const agent = claudeAgent(sessionId);
				return agent === void 0 ? void 0 : pluginRecordWriter(agent.session);
			},
			summarize: (context) => summarizeAway(supervisorConfig.executablePath, {
				context,
				route: awaySummaryRoute()
			})
		});
		registerPlanUsageRoute(webCtx, async (fetchedAt) => {
			return await readGatewayQuotas(fetchedAt) ?? probePlanUsage(supervisorConfig.executablePath, fetchedAt);
		});
		const claudeSessionBusy = (sessionId) => supervisor.snapshots().some((item) => item.sessionId === sessionId && (item.state === "running" || item.state === "interrupting"));
		registerClaudePermissionModeRoute(webCtx, sidecar, {
			ownsSession: ownsClaudeSession,
			busy: claudeSessionBusy,
			applyHostPreset: async (sessionId, sandbox) => {
				const agent = webCtx.agents.get(sessionId);
				return agent !== void 0 && applyHostPreset(hostPresets, agent, sandbox);
			}
		});
		const permissionModeForClaudeSession = async (sessionId) => {
			const agent = webCtx.agents.get(sessionId);
			if (agent === void 0 || webCtx.agentPresets.composedPreset(agent.ctx) !== "claude") return void 0;
			const projection = await sidecar.read(sessionId);
			const folded = claudePermissionMode(agent.session.snapshotEvents(), permissionSelector === "native" ? void 0 : projection.permissionMode ?? await readDefaultPermissionMode());
			const live = supervisor.snapshots().find((item) => item.sessionId === sessionId);
			const autoSupported = live === void 0 ? void 0 : claudeModelRow(live.model)?.supportsAutoMode;
			return {
				mode: folded === "auto" && autoSupported === false ? "default" : folded,
				locked: claudeSessionBusy(sessionId),
				...autoSupported === void 0 ? {} : { autoSupported }
			};
		};
		registerClaudeProjectionRoute(webCtx, sidecar, ownsClaudeSession, (sessionId) => commandCatalogs.get(sessionId) ?? [], async (sessionId) => {
			const agent = webCtx.agents.get(sessionId);
			if (agent === void 0 || webCtx.agentPresets.composedPreset(agent.ctx) !== "claude") return void 0;
			const cwd = agent.session.header.cwd;
			return cwd === void 0 ? void 0 : repositoryStatus.inspect(cwd);
		}, (sessionId) => reviewComments.list(sessionId), extraRepositoriesForClaudeSession, permissionModeForClaudeSession, () => permissionSelector, (listener) => {
			const onPresetSelected = webCtx.on;
			return onPresetSelected("agent-preset/selected", (sessionId, preset) => {
				let attempts = 0;
				const check = () => {
					attempts += 1;
					if (ownsClaudeSession(sessionId) === (preset === "claude") || attempts >= 25) {
						listener(sessionId);
						return;
					}
					setTimeout(check, 200).unref?.();
				};
				check();
			});
		}, (sessionId) => {
			const view = supervisor.loopView(sessionId);
			const sends = scheduledSends.list(sessionId);
			return sends.length === 0 ? view : {
				...view ?? { jobs: [] },
				sends
			};
		});
		registerScheduledSendRoute(webCtx, scheduledSends, (sessionId) => webCtx.agents.get(sessionId) === void 0 ? sidecar.hasRecord(sessionId) : ownsClaudeSession(sessionId));
	});
}
const ensureAgentResumes = /* @__PURE__ */ new WeakMap();
/** A session's live agent, resumed when dormant: the way dsh-sentinel wakes a
*  dormant session (the default model selection, then the session's saved
*  agent preset, which routes a Claude session to this plugin). Callers for
*  one session share one resume. */
async function ensureAgent(ctx, sessionId) {
	const live = ctx.agents.get(sessionId);
	if (live !== void 0) return live;
	let pending = ensureAgentResumes.get(ctx);
	if (pending === void 0) ensureAgentResumes.set(ctx, pending = /* @__PURE__ */ new Map());
	const running = pending.get(sessionId);
	if (running !== void 0) return running;
	const resume = (async () => {
		const defaults = ctx.get("agentDefaultModel");
		return (await ctx.agents.resume({
			resumeSessionId: sessionId,
			agentOptions: { ...defaults?.currentSelection() ?? {} },
			setup: async (agentCtx, agent) => {
				const presetId = ctx.get("sessionProjections")?.stateOf(agent.session, "agentPreset") ?? void 0;
				await ctx.agentPresets.mount(agentCtx, presetId);
			}
		})).agent;
	})().finally(() => {
		pending.delete(sessionId);
	});
	pending.set(sessionId, resume);
	return resume;
}
/** Set on the first SIGTERM or SIGINT, the Host's own stop signals. */
let stopSignalled = false;
for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => {
	stopSignalled = true;
});
/** Whether the Host is stopping or unloading this plugin: a stop signal came,
*  or this plugin's fiber or an ancestor (the root, at shutdown) is being
*  disposed (cordis: `uid` null, or state 5, unloading). An agent that is
*  disposed while all of them stay up is not a stop. */
function hostStopping(ctx) {
	if (stopSignalled) return true;
	let fiber = ctx.fiber;
	for (let depth = 0; fiber !== void 0 && depth < 64; depth++) {
		if (fiber.uid === null || fiber.state === 5) return true;
		const parent = fiber.parent?.fiber;
		if (parent === void 0 || parent === fiber) return false;
		fiber = parent;
	}
	return false;
}
//#endregion
export { CLAUDE_STEERING_SERVICE, Config, apply, hostStopping, inject, mountClaudeMetadata, name };

//# sourceMappingURL=index.mjs.map