#!/usr/bin/env node
import { c as installedClaudePaths, d as preferNativeWindowsBinary, f as terminalCommand, i as claudeSignInHelp, l as isWindowsShim, n as CLAUDE_MISSING_HELP, p as withoutSecrets, t as CLAUDE_INSTALL_STEPS, u as parseClaudeVersion } from "./setup-help-DOGklxj6.mjs";
import { delimiter, isAbsolute, join } from "node:path";
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { spawnSync } from "node:child_process";
//#region src/bin.ts
function option(name) {
	const index = process.argv.indexOf(name);
	return index < 0 ? void 0 : process.argv[index + 1];
}
async function findClaude(configured) {
	const names = process.platform === "win32" ? ["claude.exe", "claude.cmd"] : ["claude"];
	const candidates = configured !== void 0 ? [configured] : [...(process.env.PATH ?? "").split(delimiter).filter(Boolean).flatMap((directory) => names.map((name) => join(directory, name))), ...installedClaudePaths()];
	let shim;
	for (const candidate of candidates) {
		if (!isAbsolute(candidate)) continue;
		try {
			await access(candidate, constants.X_OK);
			const path = await preferNativeWindowsBinary(candidate);
			if (!isWindowsShim(path)) return path;
			shim ??= path;
		} catch {}
	}
	return shim;
}
/** @param args - fixed words only: a Windows shim gets them through a shell. */
function run(executablePath, args) {
	const options = {
		encoding: "utf8",
		env: withoutSecrets(process.env),
		timeout: 15e3,
		windowsHide: true
	};
	return isWindowsShim(executablePath) ? spawnSync(`"${executablePath}" ${args.join(" ")}`, {
		...options,
		shell: true
	}) : spawnSync(executablePath, args, options);
}
function signedIn(executablePath) {
	const probe = run(executablePath, [
		"auth",
		"status",
		"--json"
	]);
	try {
		const { loggedIn } = JSON.parse(probe.stdout);
		return typeof loggedIn === "boolean" ? loggedIn : void 0;
	} catch {
		return;
	}
}
async function doctor() {
	const say = ({ zh, en }) => {
		process.stdout.write(`${zh}\n${en}\n`);
	};
	const configured = option("--executable") ?? process.env.DSH_CLAUDE_CODE_EXECUTABLE;
	const path = await findClaude(configured);
	if (path === void 0) {
		say(configured === void 0 ? CLAUDE_MISSING_HELP : {
			zh: `这个路径没有 Claude Code：${configured}`,
			en: `No Claude Code at this path: ${configured}`
		});
		return 1;
	}
	const probe = run(path, ["--version"]);
	const version = parseClaudeVersion(`${probe.stdout ?? ""}\n${probe.stderr ?? ""}`);
	if (version === void 0) {
		say({
			zh: `Claude Code 无法启动：${path} 。请重新安装它。${CLAUDE_INSTALL_STEPS.zh}`,
			en: `Claude Code does not start: ${path} . Install it again. ${CLAUDE_INSTALL_STEPS.en}`
		});
		return 1;
	}
	process.stdout.write(`Claude Code ${version}: ${path}\n`);
	const state = signedIn(path);
	if (state === false) {
		say(claudeSignInHelp(terminalCommand(path)));
		return 1;
	}
	say(state === true ? {
		zh: "已登录。可以在 DSH 里使用 Claude 了。",
		en: "Signed in. Claude is ready to use in DSH."
	} : {
		zh: `无法判断是否已登录。请在终端输入 ${terminalCommand(path)} 查看。`,
		en: `Cannot tell whether you are signed in. Run ${terminalCommand(path)} in a terminal to check.`
	});
	return 0;
}
async function main() {
	const command = process.argv[2] ?? "doctor";
	if (command === "doctor") return doctor();
	if (command === "remove-preset") {
		const { removeManagedPreset } = await import("./preset-installer-DLQ_hdl2.mjs");
		process.stdout.write(`${await removeManagedPreset()}\n`);
		return 0;
	}
	process.stderr.write(`Usage: dsh-claude [doctor [--executable PATH] | remove-preset]\n`);
	return 2;
}
try {
	process.exitCode = await main();
} catch (error) {
	process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
	process.exitCode = 1;
}
//#endregion
export {};

//# sourceMappingURL=bin.mjs.map