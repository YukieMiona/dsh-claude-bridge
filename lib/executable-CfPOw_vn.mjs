import { d as redactText } from "./events-LveDrPCV.mjs";
import { randomBytes } from "node:crypto";
import { isAbsolute, join, win32 } from "node:path";
import { appendFileSync, closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { access } from "node:fs/promises";
import { constants as constants$1, homedir, tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { connect } from "node:net";
import { createInterface } from "node:readline";
import { DSH_ENV_PREFIX, SENSITIVE_ENV_PATTERN } from "@deepseek-ai/dsh-subprocess";
//#region src/keeper-client.ts
const RETRY_MS = 150;
function parse(raw) {
	try {
		const value = JSON.parse(raw);
		return typeof value === "object" && value !== null && !Array.isArray(value) ? value : void 0;
	} catch {
		return;
	}
}
/**
* Connect to a keeper's socket, retrying until `timeoutMs` (a keeper that was
* just started needs a moment to listen), and say hello. Rejects with the last
* line of `keeper.log` when `dir` is given and the keeper never answers.
*/
function attachKeeper(sockPath, timeoutMs, dir) {
	const deadline = Date.now() + timeoutMs;
	return new Promise((resolve, reject) => {
		const attempt = () => {
			const sock = connect(sockPath);
			let settled = false;
			const fail = () => {
				if (settled) return;
				settled = true;
				sock.destroy();
				if (Date.now() < deadline) {
					setTimeout(attempt, RETRY_MS);
					return;
				}
				const tail = dir === void 0 ? "" : lastLogLine(dir);
				reject(/* @__PURE__ */ new Error(`keeper did not answer on ${sockPath}${tail === "" ? "" : `: ${tail}`}`));
			};
			sock.on("error", fail);
			sock.once("connect", () => {
				sock.write(`${JSON.stringify({ t: "hello" })}\n`);
			});
			const lines = createInterface({
				input: sock,
				crlfDelay: Infinity
			});
			lines.on("error", () => {});
			const early = [];
			let connection;
			lines.on("line", (raw) => {
				const message = parse(raw);
				if (message === void 0) return;
				if (connection !== void 0) {
					connection.deliver(message);
					return;
				}
				if (message.t !== "hello") {
					early.push(message);
					return;
				}
				settled = true;
				sock.off("error", fail);
				sock.on("error", () => {});
				connection = new KeeperBound(sock, {
					pid: Number(message.pid),
					claudePid: typeof message.claudePid === "number" ? message.claudePid : void 0,
					buffered: Number(message.buffered ?? 0),
					dropped: Number(message.dropped ?? 0)
				});
				resolve(connection);
			});
		};
		attempt();
	});
}
/** A connection whose listeners attach after the hello; lines that arrive
*  before any listener wait, so the replay is never lost. */
var KeeperBound = class {
	hello;
	#sock;
	#waiting = [];
	#out;
	#err;
	#exit;
	#exited = false;
	#probe = 0;
	#pending;
	constructor(sock, hello) {
		this.#sock = sock;
		this.hello = hello;
		sock.on("close", () => {
			this.deliver({
				t: "exit",
				code: -1,
				signal: "socket-closed"
			});
		});
	}
	deliver(message) {
		if (message.t === "forwarded") {
			if (this.#pending && message.probe === this.#probe && typeof message.atMs === "number" && Number.isSafeInteger(message.atMs) && message.atMs >= this.#pending.start) {
				const { start, report } = this.#pending;
				this.#pending = void 0;
				report(message.atMs - start);
			}
			return;
		}
		if (message.t === "exit") {
			if (this.#exited) return;
			if (this.#exit === void 0) {
				this.#waiting.push(message);
				return;
			}
			this.#exited = true;
			this.#exit(typeof message.code === "number" ? message.code : null, typeof message.signal === "string" ? message.signal : null);
			return;
		}
		if ((message.t === "out" ? this.#out : message.t === "err" ? this.#err : void 0) === void 0) {
			if (message.t === "out" || message.t === "err") this.#waiting.push(message);
			return;
		}
		if (message.t === "out") this.#out(String(message.line), Number(message.n));
		else this.#err(String(message.line));
	}
	#drain() {
		const waiting = this.#waiting.splice(0);
		for (const message of waiting) this.deliver(message);
	}
	write(line, onForwarded) {
		if (this.#sock.destroyed || this.#exited) return false;
		if (onForwarded) {
			this.#pending = {
				start: Number(process.hrtime.bigint() / 1000000n),
				report: onForwarded
			};
			this.#probe++;
		}
		const frame = onForwarded ? {
			t: "in",
			line,
			probe: this.#probe
		} : {
			t: "in",
			line
		};
		this.#sock.write(`${JSON.stringify(frame)}\n`);
		return true;
	}
	ack(n) {
		if (!this.#sock.destroyed) this.#sock.write(`${JSON.stringify({
			t: "ack",
			n
		})}\n`);
	}
	kill() {
		if (!this.#sock.destroyed) this.#sock.write(`${JSON.stringify({ t: "kill" })}\n`);
	}
	close() {
		this.#sock.end();
	}
	onOut(listener) {
		this.#out = listener;
		this.#drain();
	}
	onErr(listener) {
		this.#err = listener;
		this.#drain();
	}
	onExit(listener) {
		this.#exit = listener;
		this.#drain();
	}
};
function lastLogLine(dir) {
	try {
		return readFileSync(join(dir, "keeper.log"), "utf8").trim().split("\n").at(-1) ?? "";
	} catch {
		return "";
	}
}
/** Write a keeper's spec into a fresh directory (mode 0700, file 0600: the
*  spec carries Claude's environment). Atomic, so a keeper never reads half. */
function writeKeeperSpec(dir, spec) {
	mkdirSync(dir, {
		recursive: true,
		mode: 448
	});
	const path = join(dir, "spec.json");
	const temporary = `${path}.${String(process.pid)}.tmp`;
	writeFileSync(temporary, JSON.stringify(spec), { mode: 384 });
	renameSync(temporary, path);
}
/** The keeper's own record, or undefined while it has written none. */
function readKeeperInfo(dir) {
	try {
		return parse(readFileSync(join(dir, "keeper.json"), "utf8"));
	} catch {
		return;
	}
}
/** The socket path a keeper in `dir` listens on. */
function keeperSocketPath(dir, spec) {
	return spec.sock ?? join(dir, "keeper.sock");
}
//#endregion
//#region src/keeper-spawn.ts
/**
* Claude Code started through a keeper (keeper.ts) instead of as a child of
* the Host. The process lives outside the Host's
* service, but the plugin still ends it on every path that ended it before.
*/
/** How long a new keeper has to listen and answer the hello. */
const KEEPER_ATTACH_TIMEOUT_MS = 1e4;
function defaultKeeperRoot() {
	return join(tmpdir(), "dshc-keepers");
}
/** `lib/keeper.mjs` beside the bundled plugin; `src/keeper.ts` when run from source. */
function defaultKeeperEntry() {
	const built = fileURLToPath(new URL("./keeper.mjs", import.meta.url));
	return existsSync(built) ? built : fileURLToPath(new URL("./keeper.ts", import.meta.url));
}
/** Whether a keeper can run here. It is started as `node keeper.mjs`, which
*  inside an Electron Host (the Windows and macOS desktop apps) starts the app
*  again instead, and it listens on a unix socket path, which Windows does not
*  bind. Undefined `versions.electron` and a non-Windows platform: yes. */
function keeperSupported(platform = process.platform, electron = process.versions.electron) {
	return platform !== "win32" && electron === void 0;
}
/** System-level scopes need root and systemd. Without them the keeper still
*  works, but stays in the Host's cgroup, so a Host restart ends it. */
function canUseSystemdScope() {
	return process.platform === "linux" && process.getuid?.() === 0 && existsSync("/usr/bin/systemd-run");
}
/** The cgroup of a pid, or undefined where there is none to read. */
function processCgroup(pid) {
	try {
		return readFileSync(`/proc/${String(pid)}/cgroup`, "utf8").trim();
	} catch {
		return;
	}
}
/**
* Write the spec, start the keeper detached from the Host, and attach. The
* keeper gets only PATH and HOME: Claude's environment travels in the spec.
*/
function startKeeper(spec, launch = {}) {
	const root = launch.root ?? defaultKeeperRoot();
	mkdirSync(root, {
		recursive: true,
		mode: 448
	});
	assertPrivateDir(root);
	const id = randomBytes(6).toString("hex");
	const dir = join(root, id);
	mkdirSync(dir, { mode: 448 });
	writeKeeperSpec(dir, {
		...spec,
		orphanMs: launch.orphanMs ?? 6e5
	});
	const node = launch.node ?? process.execPath;
	const entry = launch.entry ?? defaultKeeperEntry();
	const scope = launch.scope ?? canUseSystemdScope();
	const argv = scope ? [
		"systemd-run",
		"--scope",
		"--collect",
		"--quiet",
		`--unit=dshc-keeper-${id}`,
		node,
		entry,
		dir
	] : [
		node,
		entry,
		dir
	];
	const launchLog = openSync(join(dir, "launch.log"), "a", 384);
	let child;
	try {
		child = spawn(argv[0], argv.slice(1), {
			cwd: dir,
			detached: true,
			stdio: [
				"ignore",
				launchLog,
				launchLog
			],
			env: {
				PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
				HOME: process.env.HOME ?? "/root"
			}
		});
		child.on("error", (error) => {
			launch.log?.(`dsh-claude: keeper ${id} did not start: ${error.message}`);
		});
		child.unref();
	} finally {
		closeSync(launchLog);
	}
	return {
		dir,
		connection: attachKeeper(keeperSocketPath(dir, {}), launch.attachTimeoutMs ?? 1e4, dir).then((bound) => {
			const cgroup = processCgroup(bound.hello.pid);
			if (cgroup !== void 0) {
				const outside = !cgroup.includes("dsh.service");
				launch.log?.(`dsh-claude: keeper ${id} pid ${String(bound.hello.pid)} ${scope ? "in its own scope" : "without a scope"}; ${outside ? "outside" : "inside"} dsh.service (${cgroup})`);
			}
			return bound;
		}, (error) => {
			stopUnattached(id, scope, child, launch.log);
			const tail = errorLine(join(dir, "launch.log"));
			throw new Error(`${error instanceof Error ? error.message : String(error)}${tail === "" ? "" : `; launch: ${tail}`}`);
		})
	};
}
/** Attach to a keeper that is already running (after a Host restart). */
function attachRunningKeeper(dir, timeoutMs = KEEPER_ATTACH_TIMEOUT_MS) {
	return {
		dir,
		connection: attachKeeper(keeperSocketPath(dir, {}), timeoutMs, dir)
	};
}
const strings = (value) => Array.isArray(value) && value.every((item) => typeof item === "string");
const ADOPT_FILE = "adopt.json";
function writeAdoptRecord(dir, record) {
	const path = join(dir, ADOPT_FILE);
	const temporary = `${path}.${String(process.pid)}.tmp`;
	writeFileSync(temporary, JSON.stringify(record), { mode: 384 });
	renameSync(temporary, path);
}
function hasAdoptRecord(dir) {
	return existsSync(join(dir, ADOPT_FILE));
}
function removeAdoptRecord(dir) {
	rmSync(join(dir, ADOPT_FILE), { force: true });
}
function isAdoptRecord(value) {
	if (typeof value !== "object" || value === null) return false;
	const record = value;
	return typeof record.sessionId === "string" && typeof record.model === "string" && typeof record.midTurn === "boolean" && Array.isArray(record.promptUuids) && record.promptUuids.every((uuid) => typeof uuid === "string") && (record.thinkingMode === void 0 || typeof record.thinkingMode === "string") && (record.claudeSessionId === void 0 || typeof record.claudeSessionId === "string") && (record.messageIds === void 0 || strings(record.messageIds)) && (record.pendingIds === void 0 || Array.isArray(record.pendingIds) && record.pendingIds.every((pending) => typeof pending === "object" && pending !== null && typeof pending.uuid === "string" && strings(pending.ids)));
}
function alive(pid) {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return error.code === "EPERM";
	}
}
/** Keepers an unloaded Host left running for this one, newest first. A keeper
*  whose Claude has exited, or that left no record, is not listed: the first
*  ends on its own, the second at its orphan limit. */
/** One line of the adoption trace, `adoption.log` in the keeper root. The
*  plugin logger reaches no file on this Host, and a failed adoption must
*  be explainable afterwards. Best effort: a write error is ignored. */
function keeperTrace(message, root = defaultKeeperRoot()) {
	if (process.env.VITEST !== void 0) return;
	try {
		appendFileSync(join(root, "adoption.log"), `${(/* @__PURE__ */ new Date()).toISOString()} ${message}\n`);
	} catch {}
}
function detachedKeepers(root = defaultKeeperRoot()) {
	let names;
	try {
		names = readdirSync(root);
	} catch {
		return [];
	}
	const found = [];
	for (const name of names) {
		const dir = join(root, name);
		const info = readKeeperInfo(dir);
		if (info === void 0 || info.exit !== null || !alive(info.pid)) continue;
		let record;
		let writtenAt;
		try {
			record = JSON.parse(readFileSync(join(dir, ADOPT_FILE), "utf8"));
			writtenAt = statSync(join(dir, ADOPT_FILE)).mtimeMs;
		} catch {
			continue;
		}
		if (isAdoptRecord(record)) found.push({
			dir,
			record,
			startedAt: info.startedAt,
			writtenAt
		});
	}
	return found.sort((left, right) => right.startedAt - left.startedAt);
}
/** Adopt records of keepers whose Claude has exited (or whose keeper is
*  gone) before any Host adopted them. Nothing can adopt these; what their
*  Claude acknowledged is still in its Claude session's transcript. */
function endedKeeperRecords(root = defaultKeeperRoot()) {
	let names;
	try {
		names = readdirSync(root);
	} catch {
		return [];
	}
	const found = [];
	for (const name of names) {
		const dir = join(root, name);
		const info = readKeeperInfo(dir);
		if (info === void 0 || info.exit === null && alive(info.pid)) continue;
		let record;
		try {
			record = JSON.parse(readFileSync(join(dir, ADOPT_FILE), "utf8"));
		} catch {
			continue;
		}
		if (isAdoptRecord(record)) found.push({
			dir,
			record
		});
	}
	return found;
}
/** Line types the SDK's Query.readMessages handles itself and never yields
*  (claude-agent-sdk 0.3.247). A line it cannot parse is not yielded either. */
const SDK_INTERNAL_TYPES = /* @__PURE__ */ new Set([
	"control_response",
	"control_request",
	"control_cancel_request",
	"keep_alive",
	"transcript_mirror"
]);
/** What a stdout line means for acknowledging it: whether the SDK yields
*  it as a message, the id of a control request it must answer, or the id
*  of a request Claude cancelled. */
function lineKind(line) {
	let value;
	try {
		value = JSON.parse(line);
	} catch {
		return { yields: false };
	}
	if (typeof value !== "object" || value === null) return { yields: false };
	const record = value;
	const id = typeof record.request_id === "string" ? record.request_id : void 0;
	if (record.type === "control_response" && "response" in value) {
		const response = value.response;
		if (response && typeof response === "object" && "request_id" in response && typeof response.request_id === "string") return {
			yields: false,
			answers: response.request_id
		};
	}
	if (record.type === "control_request" && id !== void 0) return {
		yields: false,
		awaits: id
	};
	if (record.type === "control_cancel_request" && id !== void 0) return {
		yields: false,
		cancels: id
	};
	return { yields: !SDK_INTERNAL_TYPES.has(String(record.type)) };
}
/** The request ids of the control responses in what the SDK wrote to stdin. */
function answeredRequestIds(text) {
	const ids = [];
	for (const line of text.split("\n")) {
		if (!line.includes("control_response")) continue;
		try {
			const value = JSON.parse(line);
			if (value.type === "control_response" && typeof value.response?.request_id === "string") ids.push(value.response.request_id);
		} catch {}
	}
	return ids;
}
/** A directory with no keeper record this long after it was made is a start
*  that failed before the keeper ran. */
const UNSTARTED_KEEPER_MS = 6e5;
/** Delete the directories of keepers that have exited: their record, log and
*  adopt record are of no use once the process is gone. A directory whose
*  keeper still runs is kept, and so is a new one whose keeper may still be
*  starting. Returns how many were deleted. */
function pruneKeeperDirs(root = defaultKeeperRoot(), now = Date.now()) {
	let names;
	try {
		assertPrivateDir(root);
		names = readdirSync(root);
	} catch {
		return 0;
	}
	let removed = 0;
	for (const name of names) {
		const dir = join(root, name);
		try {
			if (!lstatSync(dir).isDirectory()) continue;
			const info = readKeeperInfo(dir);
			if (!(info === void 0 ? now - lstatSync(dir).mtimeMs > UNSTARTED_KEEPER_MS : !alive(info.pid))) continue;
			rmSync(dir, {
				recursive: true,
				force: true
			});
			removed += 1;
		} catch {}
	}
	return removed;
}
/** End a keeper the plugin never reached: its whole scope where it has one
*  (Claude included), else the keeper itself, whose exit closes Claude's stdin. */
function stopUnattached(id, scope, child, log) {
	try {
		if (scope) spawn("systemctl", [
			"stop",
			"--no-block",
			`dshc-keeper-${id}.scope`
		], { stdio: "ignore" }).on("error", (error) => {
			log?.(`dsh-claude: keeper ${id} could not be stopped: ${error.message}`);
		}).unref();
		else child?.kill("SIGKILL");
	} catch {}
}
/** The keeper root holds sockets and Claude's environment: it must be this
*  user's own directory, closed to others, and not a link. */
function assertPrivateDir(path) {
	const stat = lstatSync(path);
	const uid = process.getuid?.();
	if (!stat.isDirectory() || uid !== void 0 && stat.uid !== uid || process.platform !== "win32" && (stat.mode & 63) !== 0) throw new Error(`dsh-claude: keeper root ${path} is not a private directory of this user`);
}
/** The line that names the failure: Node prints a stack and its version
*  after the error, systemd-run prints one line. */
function errorLine(path) {
	try {
		const lines = readFileSync(path, "utf8").trim().split("\n");
		return [...lines].reverse().find((line) => /error|fail/i.test(line)) ?? lines.at(-1) ?? "";
	} catch {
		return "";
	}
}
const SIGNALS = new Set(Object.keys(constants$1.signals));
/** The Claude process behind a keeper, in the shape the SDK and the supervisor read. */
var KeeperClaudeProcess = class extends EventEmitter {
	stdin;
	stdout = new PassThrough();
	dir;
	#connection;
	#killed = false;
	#detached = false;
	#exited = false;
	#exitCode = null;
	#signalCode = null;
	#stderr = "";
	#exitWaiters = /* @__PURE__ */ new Set();
	/** Stdout lines written but not acknowledged, in order. `yields`: the SDK
	*  passes the line to the plugin as a message; other lines (control traffic)
	*  it answers itself, so nothing will report them consumed. */
	#unconsumed = [];
	/** Control requests from Claude the SDK has answered (or Claude cancelled). */
	#answered = /* @__PURE__ */ new Set();
	#ack;
	#initialize;
	get initializeSpan() {
		const span = this.#initialize;
		return span && "received" in span ? span : void 0;
	}
	#initializeId(text) {
		if (this.#initialize || !text.includes("initialize")) return;
		for (const line of text.split("\n")) {
			if (!line.includes("initialize")) continue;
			let value;
			try {
				value = JSON.parse(line);
			} catch {
				continue;
			}
			if (!value || typeof value !== "object" || !("type" in value) || value.type !== "control_request" || !("request_id" in value) || typeof value.request_id !== "string" || !("request" in value)) continue;
			const request = value.request;
			if (request && typeof request === "object" && "subtype" in request && request.subtype === "initialize") return value.request_id;
		}
	}
	#prompt;
	measurePrompt(uuid, timing, submitted) {
		this.#prompt = {
			uuid,
			timing,
			submitted
		};
	}
	#matchPrompt(text) {
		const pending = this.#prompt;
		if (!pending || !text.includes(pending.uuid)) return;
		for (const line of text.split("\n")) {
			if (!line.includes(pending.uuid)) continue;
			let frame;
			try {
				frame = JSON.parse(line);
			} catch {
				continue;
			}
			if (frame?.type !== "user" || frame.uuid !== pending.uuid) continue;
			this.#prompt = void 0;
			return pending;
		}
	}
	constructor(started, signal) {
		super();
		this.dir = started.dir;
		this.#connection = started.connection;
		this.stdin = new Writable({
			write: (chunk, _encoding, done) => {
				this.#connection.then((connection) => {
					const text = chunk.toString();
					const sample = this.#matchPrompt(text);
					const id = this.#initializeId(text);
					const initializing = id === void 0 ? void 0 : {
						id,
						sent: performance.now()
					};
					const elapsed = sample ? performance.now() - sample.submitted : void 0;
					if (!connection.write(text, sample ? (ms) => {
						sample.timing.keeperWriteMs = ms;
					} : void 0)) {
						done(/* @__PURE__ */ new Error("dsh-claude: the keeper connection is closed"));
						return;
					}
					if (initializing) this.#initialize = initializing;
					if (sample && elapsed !== void 0) sample.timing.sdkWriteMs = elapsed;
					for (const id of answeredRequestIds(text)) this.#answered.add(id);
					this.#settle(false);
					done();
				}, (error) => {
					done(error instanceof Error ? error : new Error(String(error)));
				});
			},
			final: (done) => {
				if (!this.#detached) this.kill("SIGTERM");
				done();
			}
		});
		this.stdin.on("error", () => {});
		started.connection.then((connection) => {
			this.#ack = (n) => {
				connection.ack(n);
			};
			connection.onOut((line, n) => {
				const init = this.#initialize;
				const received = init && "id" in init ? performance.now() : void 0;
				this.stdout.write(`${line}\n`);
				const kind = lineKind(line);
				if (received !== void 0 && init && "id" in init && kind.answers === init.id) this.#initialize = {
					sent: init.sent,
					received
				};
				if (kind.cancels !== void 0) this.#answered.add(kind.cancels);
				this.#unconsumed.push({
					n,
					yields: kind.yields,
					...kind.awaits === void 0 ? {} : { awaits: kind.awaits }
				});
				this.#settle(false);
			});
			connection.onErr((line) => {
				this.#stderr = `${this.#stderr}${line}\n`.slice(-32768);
			});
			connection.onExit((code, signalName) => {
				this.#finish(code, signalName);
			});
		}, (error) => {
			this.#stderr = error instanceof Error ? error.message : String(error);
			if (this.listenerCount("error") > 0) this.emit("error", error instanceof Error ? error : new Error(String(error)));
			this.#finish(-1, null);
		});
		if (signal !== void 0) {
			if (signal.aborted) this.kill("SIGTERM");
			else signal.addEventListener("abort", () => {
				this.kill("SIGTERM");
			}, { once: true });
		}
	}
	/** Called by the supervisor after it handled one SDK message. */
	consumed() {
		this.#settle(true);
	}
	#settle(oneMessage) {
		if (this.#detached) return;
		let through;
		let take = oneMessage;
		while (this.#unconsumed.length > 0) {
			const head = this.#unconsumed[0];
			if (head.yields) {
				if (!take) break;
				take = false;
			}
			if (head.awaits !== void 0) {
				if (!this.#answered.has(head.awaits)) break;
				this.#answered.delete(head.awaits);
			}
			this.#unconsumed.shift();
			through = head.n;
		}
		if (through !== void 0) this.#ack?.(through);
	}
	#finish(code, signalName) {
		if (this.#exited) return;
		this.#exited = true;
		this.#signalCode = signalName !== null && SIGNALS.has(signalName) ? signalName : null;
		this.#exitCode = code ?? (this.#signalCode === null ? -1 : null);
		this.stdout.end();
		this.emit("exit", this.#exitCode, this.#signalCode);
		for (const resolve of this.#exitWaiters) resolve();
		this.#exitWaiters.clear();
		this.#connection.then((connection) => {
			connection.close();
		}, () => {});
	}
	get killed() {
		return this.#killed;
	}
	get exitCode() {
		return this.#exitCode;
	}
	get signalCode() {
		return this.#signalCode;
	}
	/** Leave Claude running and close the connection (a Host that unloads).
	*  Every later kill, stdin close or abort is ignored; the socket close then
	*  reports the exit as `socket-closed`. */
	detach() {
		if (this.#exited) return;
		this.#detached = true;
		this.#connection.then((connection) => {
			connection.close();
		}, () => {});
	}
	get detached() {
		return this.#detached;
	}
	kill(_signal) {
		if (this.#exited || this.#detached) return false;
		this.#killed = true;
		this.#connection.then((connection) => {
			connection.kill();
		}, () => {});
		return true;
	}
	waitForExit(signal) {
		if (this.#exited) return Promise.resolve();
		return new Promise((resolve, reject) => {
			const done = () => {
				signal.removeEventListener("abort", aborted);
				resolve();
			};
			const aborted = () => {
				this.#exitWaiters.delete(done);
				reject(signal.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("aborted"));
			};
			if (signal.aborted) {
				aborted();
				return;
			}
			this.#exitWaiters.add(done);
			signal.addEventListener("abort", aborted, { once: true });
		});
	}
	stderrTail() {
		return this.#stderr;
	}
};
//#endregion
//#region src/spawn.ts
const CLAUDE_PROCESS_GRACE_MS = 2e3;
const CLAUDE_STDERR_TAIL_BYTES = 32768;
const ADDITIONAL_SENSITIVE_ENV_PATTERN = /(?:authorization|cookie|credential|database[_-]?url|private[_-]?key|netrc)/iu;
function scrubClaudeSpawnEnv(env) {
	const safe = {};
	for (const [key, value] of Object.entries(env)) {
		if (value === void 0) continue;
		if (key.toUpperCase().startsWith(DSH_ENV_PREFIX)) continue;
		if (SENSITIVE_ENV_PATTERN.test(key)) continue;
		if (ADDITIONAL_SENSITIVE_ENV_PATTERN.test(key)) continue;
		safe[key] = value;
	}
	return safe;
}
/** Where macOS keeps the tools a user's hooks call (`node`, `pnpm`, …). A
*  Desktop app launched from the Dock inherits launchd's PATH, which has none
*  of them, so a hook such as `node some-hook.mjs` dies with "command not
*  found" inside the CLI. Appended, never prepended: the user's own order wins. */
const MACOS_TOOL_PATHS = [
	"/opt/homebrew/bin",
	"/usr/local/bin",
	join(homedir(), ".local", "bin")
];
function appendToolPaths(env, platform = process.platform, exists = existsSync) {
	if (platform !== "darwin" || env.PATH === void 0) return env;
	const current = env.PATH.split(":").filter(Boolean);
	const missing = MACOS_TOOL_PATHS.filter((dir) => !current.includes(dir) && exists(dir));
	return missing.length === 0 ? env : {
		...env,
		PATH: [...current, ...missing].join(":")
	};
}
/** The lookup environment for `gh`, `git`, and Claude itself. The Host's own
*  PATH is launchd's when the app was opened from the Dock, which has none of
*  the tool directories, so `resolveExecutable('gh')` fails there and every
*  pull-request lookup silently goes missing. */
function toolPathEnv(env = process.env) {
	const PATH = appendToolPaths({ PATH: env.PATH ?? "/usr/local/bin:/usr/bin:/bin" }).PATH;
	return PATH === void 0 ? {} : { PATH };
}
/** The git config a DSH host keeps for its forge credentials, from env
*  DSH_CLAUDE_GIT_CONFIG_GLOBAL; undefined when it is unset, empty or
*  relative. A relative path would be checked from the Host's directory but
*  read by the CLI's git from the session repository. */
function hostGitConfigGlobal(env = process.env) {
	const path = env.DSH_CLAUDE_GIT_CONFIG_GLOBAL;
	return path === void 0 || !isAbsolute(path) ? void 0 : path;
}
function defaultHostSpawnProbe() {
	return {
		exists: existsSync,
		uid: process.getuid?.()
	};
}
/** Host-specific variables for the CLI, set only where they apply.
*
*  `GIT_CONFIG_GLOBAL` replaces `~/.gitconfig` outright, so pointing it at a
*  file that does not exist silently drops the user's git identity and
*  settings: set it only when DSH_CLAUDE_GIT_CONFIG_GLOBAL names a forge config
*  that is there and the caller has not chosen its own. `IS_SANDBOX=1` lifts the CLI's refusal to bypass
*  permissions as root; a non-root user never hits that check, so it is set
*  only for root. One `stat` per spawn, and spawns are per session. */
function hostSpawnEnv(probe = defaultHostSpawnProbe(), provided = {}) {
	const env = {};
	const gitConfig = provided.GIT_CONFIG_GLOBAL === void 0 ? hostGitConfigGlobal() : void 0;
	if (gitConfig !== void 0 && probe.exists(gitConfig)) env.GIT_CONFIG_GLOBAL = gitConfig;
	if (probe.uid === 0) env.IS_SANDBOX = "1";
	return env;
}
var ManagedClaudeProcess = class extends EventEmitter {
	stdin;
	stdout;
	handle;
	#killed = false;
	#exitCode = null;
	#signalCode = null;
	constructor(handle) {
		super();
		if (handle.stdin === void 0 || handle.stdout === void 0) throw new Error("dsh-claude: managed Claude process requires piped stdin/stdout");
		this.handle = handle;
		this.stdin = handle.stdin;
		this.stdout = handle.stdout;
		handle.done.then((outcome) => {
			this.#exitCode = outcome.exitCode;
			this.#signalCode = outcome.signal;
			this.emit("exit", outcome.exitCode, outcome.signal);
		}, (error) => {
			this.emit("error", error instanceof Error ? error : new Error(String(error)));
		});
	}
	get killed() {
		return this.#killed;
	}
	get exitCode() {
		return this.#exitCode;
	}
	get signalCode() {
		return this.#signalCode;
	}
	kill(signal) {
		if (this.#exitCode !== null || this.#signalCode !== null) return false;
		this.#killed = true;
		this.handle.terminate();
		return true;
	}
	async waitForExit(signal) {
		await this.handle.waitForExit(signal);
	}
	stderrTail() {
		return this.handle.collected.stderr?.readFrom(0).text ?? "";
	}
};
function createManagedClaudeSpawner(runtime, executablePath, observe, probe = defaultHostSpawnProbe(), trustedEnv = {}, keeper) {
	return (options) => {
		if (options.command !== executablePath) throw new Error(`dsh-claude: SDK requested unexpected executable ${JSON.stringify(options.command)}`);
		const cwd = options.cwd ?? process.cwd();
		const env = claudeEnv(options, probe, trustedEnv);
		if (keeper !== void 0) {
			const spec = {
				command: executablePath,
				args: [...options.args],
				cwd,
				env: definedEnv(env),
				sessionId: keeper.sessionId
			};
			const kept = new KeeperClaudeProcess(keeper.attach === void 0 ? startKeeper(spec, keeper) : attachRunningKeeper(keeper.attach), options.signal);
			observe?.(kept, options);
			return kept;
		}
		const managed = new ManagedClaudeProcess(runtime.spawn({
			argv: [executablePath, ...options.args],
			cwd,
			stdio: {
				stdin: "pipe",
				stdout: "pipe",
				stderr: { maxBytes: CLAUDE_STDERR_TAIL_BYTES }
			},
			graceMs: CLAUDE_PROCESS_GRACE_MS,
			signal: options.signal,
			env
		}));
		observe?.(managed, options);
		return managed;
	};
}
function definedEnv(env) {
	const out = {};
	for (const [key, value] of Object.entries(env)) if (value !== void 0) out[key] = value;
	return out;
}
function claudeEnv(options, probe, trustedEnv) {
	return appendToolPaths({
		...scrubClaudeSpawnEnv({
			CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: "1",
			CLAUDE_CODE_ENABLE_TODO_TOOLS: "1",
			CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: "1",
			CLAUDE_CODE_ARTIFACT: "1",
			HOME: process.env.HOME || "/root",
			USER: process.env.USER || "root",
			...options.env,
			...hostSpawnEnv(probe, options.env)
		}),
		...trustedEnv
	});
}
//#endregion
//#region src/executable.ts
const VERSION_PATTERN = /(?:Claude Code\s+)?v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i;
const MAX_PROBE_STDOUT = 65536;
const MAX_PROBE_STDERR = 8192;
var ClaudeExecutableNotFoundError = class extends Error {
	searched;
	constructor(searched, options) {
		super(`Claude Code executable not found. Searched: ${searched.join(", ")}`, options);
		this.name = "ClaudeExecutableNotFoundError";
		this.searched = [...searched];
	}
};
function fallbackCandidates() {
	if (process.platform !== "darwin") return [];
	return [
		join(homedir(), ".local", "bin", "claude"),
		"/opt/homebrew/bin/claude",
		"/usr/local/bin/claude"
	];
}
function abortError(error) {
	return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}
/**
* Prefer the package's own native binary over a Windows npm shim.
*
* A PATH lookup on Windows answers `claude.CMD`, and since the fix for
* CVE-2024-27980 Node refuses to spawn `.cmd` and `.bat` without
* `shell: true` — every probe and every session then fails with
* `spawn EINVAL`, reported to the user as an executable and authentication
* error with nothing pointing at the file extension. Auto-resolution
* therefore cannot work on Windows at all, and the user has to discover
* `executablePath` to get anywhere.
*
* npm installs the package beside the shim it writes, and
* `@anthropic-ai/claude-code` ships a native executable (its own manifest
* declares `"bin": { "claude": "bin/claude.exe" }`), which carries no such
* restriction. Falling back to the shim keeps a layout that does not match
* this assumption working exactly as before.
*
* @param path - the resolved candidate, possibly a Windows shim.
* @returns the native executable when one sits beside the shim, else `path`.
*/
async function preferNativeWindowsBinary(path) {
	if (process.platform !== "win32") return path;
	if (!/\.(?:cmd|bat)$/iu.test(path)) return path;
	const native = win32.join(win32.dirname(path), "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
	try {
		await access(native, constants.X_OK);
		return native;
	} catch {
		return path;
	}
}
async function resolveClaudeExecutable(runtime, configuredPath, signal) {
	const searched = [];
	const candidates = configuredPath === void 0 ? ["claude", ...fallbackCandidates()] : [configuredPath];
	if (configuredPath !== void 0 && !isAbsolute(configuredPath) && !win32.isAbsolute(configuredPath)) throw new Error(`Claude Code executable path must be absolute: ${configuredPath}`);
	let lastError;
	for (const candidate of candidates) {
		if (searched.includes(candidate)) continue;
		searched.push(candidate);
		try {
			return {
				path: await preferNativeWindowsBinary(await runtime.resolveExecutable(candidate, toolPathEnv(), signal)),
				searched
			};
		} catch (error) {
			if (abortError(error) || signal?.aborted === true) throw error;
			lastError = error;
		}
	}
	throw new ClaudeExecutableNotFoundError(searched, lastError === void 0 ? void 0 : { cause: lastError });
}
async function collect(handle) {
	const outcome = await handle.done;
	const stdout = handle.collected.stdout?.readFrom(0).text ?? "";
	const stderr = handle.collected.stderr?.readFrom(0).text ?? "";
	return {
		...outcome,
		stdout,
		stderr
	};
}
async function runProbe(runtime, executable, args, cwd, signal) {
	return collect(runtime.spawn({
		argv: [executable, ...args],
		cwd,
		stdio: {
			stdin: "ignore",
			stdout: { maxBytes: MAX_PROBE_STDOUT },
			stderr: { maxBytes: MAX_PROBE_STDERR }
		},
		graceMs: 2e3,
		...signal === void 0 ? {} : { signal },
		env: {}
	}));
}
function parseClaudeVersion(output) {
	return VERSION_PATTERN.exec(output)?.[1];
}
async function probeClaudeVersion(runtime, executable, cwd, signal) {
	const result = await runProbe(runtime, executable, ["--version"], cwd, signal);
	const version = parseClaudeVersion(`${result.stdout}\n${result.stderr}`);
	if (result.exitCode !== 0 || version === void 0) throw new Error(`Claude Code version probe failed (${result.exitCode ?? result.signal ?? "unknown exit"})`);
	return version;
}
async function probeClaudeAuthentication(runtime, executable, cwd, signal) {
	const result = await runProbe(runtime, executable, [
		"auth",
		"status",
		"--json"
	], cwd, signal);
	if (result.exitCode !== 0) return {
		status: "unknown",
		message: "Claude authentication status command failed"
	};
	try {
		const value = JSON.parse(result.stdout);
		const report = { status: value.loggedIn === true ? "signed-in" : value.loggedIn === false ? "signed-out" : "unknown" };
		if (typeof value.authMethod === "string") report.method = redactText(value.authMethod, 100);
		if (typeof value.apiProvider === "string") report.provider = redactText(value.apiProvider, 100);
		if (typeof value.subscriptionType === "string") report.subscription = redactText(value.subscriptionType, 100);
		return report;
	} catch {
		return {
			status: "unknown",
			message: "Claude authentication status was not valid JSON"
		};
	}
}
async function runClaudeDoctor(runtime, options) {
	let resolution;
	try {
		resolution = await resolveClaudeExecutable(runtime, options.configuredPath, options.signal);
	} catch (error) {
		if (error instanceof ClaudeExecutableNotFoundError) return {
			executable: {
				status: "missing",
				searched: error.searched
			},
			version: { status: "not-run" },
			authentication: { status: "not-run" },
			handshake: "not-run"
		};
		throw error;
	}
	const report = {
		executable: {
			status: "found",
			path: resolution.path,
			searched: resolution.searched
		},
		version: { status: "not-run" },
		authentication: { status: "not-run" },
		handshake: "not-run"
	};
	const [versionOutcome, authOutcome] = await Promise.allSettled([probeClaudeVersion(runtime, resolution.path, options.cwd, options.signal), probeClaudeAuthentication(runtime, resolution.path, options.cwd, options.signal)]);
	if (versionOutcome.status === "fulfilled") report.version = {
		status: "ok",
		value: versionOutcome.value
	};
	else report.version = {
		status: "error",
		message: versionOutcome.reason instanceof Error ? versionOutcome.reason.message : "Version probe failed"
	};
	if (authOutcome.status === "fulfilled") report.authentication = authOutcome.value;
	else report.authentication = {
		status: "unknown",
		message: authOutcome.reason instanceof Error ? authOutcome.reason.message : "Authentication probe failed"
	};
	return report;
}
//#endregion
export { toolPathEnv as a, endedKeeperRecords as c, keeperTrace as d, pruneKeeperDirs as f, readKeeperInfo as h, createManagedClaudeSpawner as i, hasAdoptRecord as l, writeAdoptRecord as m, resolveClaudeExecutable as n, KeeperClaudeProcess as o, removeAdoptRecord as p, runClaudeDoctor as r, detachedKeepers as s, parseClaudeVersion as t, keeperSupported as u };

//# sourceMappingURL=executable-CfPOw_vn.mjs.map