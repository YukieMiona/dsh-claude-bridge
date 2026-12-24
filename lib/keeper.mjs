import { join } from "node:path";
import { appendFileSync, existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
//#region src/keeper.ts
/**
* Keeper: owns one Claude Code process outside the DSH Host, so a Host
* restart does not end it. Started as `node keeper.mjs <dir>`, where
* `<dir>/spec.json` holds a {@link KeeperSpec}. The plugin attaches over a
* unix socket (keeper-client.ts); while nobody is attached the keeper keeps
* Claude's output and sends it again on the next attach.
*
* Ported from dsh-oh-my-claude 1.7.2 `src/keeper.ts` (MIT, lcestou), with
* only the acknowledging protocol. One JSON message per line:
*   client to keeper: { t: 'hello' } | { t: 'in', line, probe? } | { t: 'ack', n } | { t: 'kill', atOnce? }
*                   | { t: 'proxy', proxy }
*   optional timing reply: { t: 'forwarded', probe, atMs } on the requesting socket only
*   keeper to client: { t: 'hello', pid, claudePid, buffered, dropped, proxy? }
*                   | { t: 'out', line, n } | { t: 'err', line } | { t: 'exit', code, signal }
* Each stdout line is numbered and kept until the client acknowledges its
* number: a Host that is shutting down still reads output that no turn used,
* and without the acknowledgement that output was lost (oh-my-claude #62).
*
* Only Node built-ins are imported: the file runs on its own, outside the
* Host, and must not resolve anything next to it.
*/
/** Lines kept per queue while unacknowledged or detached; the oldest go first. */
const KEEPER_BUFFER_LINES = 2e4;
/** `sun_path` is 108 bytes on Linux and 104 elsewhere, terminator included. */
const KEEPER_SOCKET_PATH_MAX = process.platform === "linux" ? 107 : 103;
/** How long the keeper stays up after Claude exits, so a client can read the exit. */
const EXIT_LINGER_MS = 3e3;
/** SIGTERM to SIGKILL, on a kill message and at the orphan end. */
const KILL_ESCALATION_MS = 5e3;
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isKeeperSpec(value) {
	return isRecord(value) && typeof value.command === "string" && Array.isArray(value.args) && typeof value.cwd === "string" && isRecord(value.env) && typeof value.sessionId === "string";
}
/** The keeper body, run in the directory the plugin prepared. Exits 78 when
*  the socket path is too long or cannot be bound. */
function runKeeper(dir) {
	const specPath = join(dir, "spec.json");
	const parsed = JSON.parse(readFileSync(specPath, "utf8"));
	unlinkSync(specPath);
	if (!isKeeperSpec(parsed)) throw new TypeError("spec.json is not a keeper spec");
	const spec = parsed;
	const sockPath = spec.sock ?? join(dir, "keeper.sock");
	const infoPath = join(dir, "keeper.json");
	const logPath = join(dir, "keeper.log");
	const log = (line) => {
		try {
			appendFileSync(logPath, `${(/* @__PURE__ */ new Date()).toISOString()} ${line}\n`);
		} catch {}
	};
	if (Buffer.byteLength(sockPath) > KEEPER_SOCKET_PATH_MAX) {
		log(`socket path is ${String(Buffer.byteLength(sockPath))} bytes, over ${String(KEEPER_SOCKET_PATH_MAX)}: ${sockPath}`);
		process.exit(78);
	}
	if (existsSync(sockPath)) unlinkSync(sockPath);
	process.on("SIGHUP", () => {});
	process.on("SIGTERM", () => {});
	let endedBy = null;
	let exit;
	const startedAt = Date.now();
	process.on("uncaughtException", (error) => {
		log(`uncaughtException: ${error.stack ?? String(error)}`);
		if (exit !== void 0) {
			endedBy = "keeper-crash";
			try {
				writeInfo();
			} catch {}
			process.exit(70);
		}
	});
	process.on("unhandledRejection", (reason) => {
		log(`unhandledRejection: ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`);
	});
	const child = spawn(spec.command, [...spec.args], {
		cwd: spec.cwd,
		env: { ...spec.env },
		stdio: [
			"pipe",
			"pipe",
			"pipe"
		]
	});
	let client;
	/** Stdout lines sent or waiting, not acknowledged yet, by number, in order. */
	const unacked = /* @__PURE__ */ new Map();
	/** stderr and exit messages waiting while nobody is attached. */
	const buffer = [];
	let lastOut = 0;
	/** The proxy Claude started with, null for none, as the Host that started it
	*  says, for the region check of a later Host (region-gate.ts). It can hold a
	*  password, so it stays in memory and goes out in the hello only. */
	let proxy;
	let dropped = 0;
	let orphanTimer;
	const attached = () => client !== void 0 && !client.destroyed;
	function writeInfo() {
		const info = {
			pid: process.pid,
			claudePid: child.pid,
			sessionId: spec.sessionId,
			startedAt,
			exit: exit ?? null,
			endedBy
		};
		writeFileSync(infoPath, JSON.stringify(info));
	}
	const escalate = () => {
		child.kill("SIGTERM");
		setTimeout(() => {
			if (exit === void 0) {
				log("no exit after SIGTERM, SIGKILL");
				child.kill("SIGKILL");
			}
		}, KILL_ESCALATION_MS).unref();
	};
	const endOrphan = () => {
		if (attached() || exit !== void 0) return;
		log(`orphan: nobody attached and no output for ${String(spec.orphanMs)} ms, ending claude`);
		endedBy = "orphan";
		child.stdin.end();
		setTimeout(() => {
			if (exit === void 0) escalate();
		}, KILL_ESCALATION_MS).unref();
	};
	const armOrphan = () => {
		clearTimeout(orphanTimer);
		if (spec.orphanMs !== void 0 && spec.orphanMs > 0 && !attached() && exit === void 0) orphanTimer = setTimeout(endOrphan, spec.orphanMs);
	};
	const send = (message) => {
		const line = `${JSON.stringify(message)}\n`;
		if (attached()) {
			client.write(line);
			return;
		}
		if (buffer.length >= 2e4) {
			buffer.shift();
			dropped += 1;
		}
		buffer.push(line);
	};
	const sendOut = (text) => {
		lastOut += 1;
		const line = `${JSON.stringify({
			t: "out",
			line: text,
			n: lastOut
		})}\n`;
		if (attached()) client.write(line);
		else armOrphan();
		if (unacked.size >= 2e4) {
			const oldest = unacked.keys().next().value;
			if (oldest !== void 0) unacked.delete(oldest);
			dropped += 1;
		}
		unacked.set(lastOut, line);
	};
	const reportExit = (code, signal, why) => {
		if (exit !== void 0) return;
		exit = {
			code,
			signal
		};
		endedBy ??= "child";
		clearTimeout(orphanTimer);
		log(why);
		writeInfo();
		send({
			t: "exit",
			code,
			signal
		});
		setTimeout(() => process.exit(0), EXIT_LINGER_MS).unref();
	};
	child.on("error", (error) => {
		reportExit(-1, null, `childSpawnError: ${error.message}`);
	});
	child.stdin.on("error", () => {});
	child.stdout.on("error", (error) => {
		log(`stdout error: ${error.message}`);
	});
	child.stderr.on("error", (error) => {
		log(`stderr error: ${error.message}`);
	});
	createInterface({
		input: child.stdout,
		crlfDelay: Infinity
	}).on("line", sendOut);
	createInterface({
		input: child.stderr,
		crlfDelay: Infinity
	}).on("line", (line) => {
		send({
			t: "err",
			line
		});
	});
	child.on("close", (code, signal) => {
		reportExit(code, signal, `childExit code=${String(code)} signal=${String(signal)}`);
	});
	log(`start pid=${String(process.pid)} claudePid=${String(child.pid)}`);
	writeInfo();
	armOrphan();
	const server = createServer((sock) => {
		if (client !== void 0 && !client.destroyed) client.destroy();
		client = sock;
		clearTimeout(orphanTimer);
		sock.on("error", () => {});
		log(`attach unacked=${String(unacked.size)} buffered=${String(buffer.length)} dropped=${String(dropped)}`);
		sock.on("close", () => {
			if (client !== sock) return;
			client = void 0;
			log(`detach unacked=${String(unacked.size)} buffered=${String(buffer.length)}`);
			armOrphan();
		});
		const reader = createInterface({
			input: sock,
			crlfDelay: Infinity
		});
		reader.on("error", () => {});
		reader.on("line", (raw) => {
			let message;
			try {
				message = JSON.parse(raw);
			} catch {
				return;
			}
			if (!isRecord(message)) return;
			if (message.t === "hello") {
				sock.write(`${JSON.stringify({
					t: "hello",
					pid: process.pid,
					claudePid: child.pid,
					buffered: unacked.size + buffer.length,
					dropped,
					...proxy === void 0 ? {} : { proxy }
				})}\n`);
				if (dropped > 0) sock.write(`${JSON.stringify({
					t: "err",
					line: `keeper: ${String(dropped)} output lines dropped while detached`
				})}\n`);
				for (const line of unacked.values()) sock.write(line);
				for (const line of buffer) sock.write(line);
				buffer.length = 0;
				dropped = 0;
				if (exit !== void 0) sock.write(`${JSON.stringify({
					t: "exit",
					...exit
				})}\n`);
			} else if (message.t === "ack" && typeof message.n === "number") {
				if (client === sock) {
					for (const n of [...unacked.keys()]) if (n <= message.n) unacked.delete(n);
				}
			} else if (message.t === "in" && typeof message.line === "string") {
				if (exit === void 0) {
					child.stdin.write(message.line);
					if (typeof message.probe === "number" && Number.isSafeInteger(message.probe) && !sock.destroyed) {
						const atMs = Number(process.hrtime.bigint() / 1000000n);
						sock.write(`${JSON.stringify({
							t: "forwarded",
							probe: message.probe,
							atMs
						})}\n`);
					}
				}
			} else if (message.t === "proxy" && (typeof message.proxy === "string" || message.proxy === null)) proxy = message.proxy;
			else if (message.t === "kill") {
				log("kill");
				if (exit === void 0) {
					endedBy = "client";
					if (message.atOnce === true) child.kill("SIGKILL");
					else escalate();
				}
			}
		});
	});
	server.on("error", (error) => {
		log(`server error: ${error.message}`);
		if (!server.listening) {
			log(`cannot listen on ${sockPath}; ending claude`);
			child.kill("SIGTERM");
			process.exit(78);
		}
	});
	server.listen(sockPath);
	process.on("exit", (code) => {
		log(`exit code=${String(code)} claudeExit=${JSON.stringify(exit ?? null)} endedBy=${String(endedBy)}`);
		try {
			unlinkSync(sockPath);
		} catch {}
	});
}
const entry = process.argv[1] ?? "";
if (/keeper\.(?:mjs|ts|js)$/.test(entry) && import.meta.url.endsWith(entry.split("/").pop() ?? "")) {
	const dir = process.argv[2];
	if (dir === void 0 || dir === "") {
		process.stderr.write("usage: keeper.mjs <dir>\n");
		process.exit(2);
	}
	runKeeper(dir);
}
//#endregion
export { KEEPER_BUFFER_LINES, KEEPER_SOCKET_PATH_MAX, runKeeper };

//# sourceMappingURL=keeper.mjs.map