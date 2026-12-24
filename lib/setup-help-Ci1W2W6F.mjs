import { posix, win32 } from "node:path";
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { homedir } from "node:os";
//#region src/claude-setup.ts
/**
* Where Claude Code is.
*
* `dsh-claude doctor` runs outside the Host, where no `@deepseek-ai` package
* resolves. This module must not import one, not even through another file.
*/
/** Where the installers of Claude Code put it. A program that was running
*  before the install keeps a PATH without that folder, so a lookup on PATH
*  alone does not find a new install. */
function installedClaudePaths(platform = process.platform, home = homedir()) {
	if (platform === "win32") return [win32.join(home, ".local", "bin", "claude.exe")];
	const native = posix.join(home, ".local", "bin", "claude");
	return platform === "darwin" ? [
		native,
		"/opt/homebrew/bin/claude",
		"/usr/local/bin/claude"
	] : [native];
}
/** What a person types in a terminal to start this Claude Code. The installer
*  can leave its folder out of PATH, and then `claude` alone is not found. */
function terminalCommand(path, platform = process.platform, searchPath = process.env.PATH ?? "") {
	const { delimiter, dirname } = platform === "win32" ? win32 : posix;
	if (searchPath.split(delimiter).includes(dirname(path))) return "claude";
	if (platform === "win32") return `& "${path}"`;
	return /^[\w@%+=:,./-]+$/u.test(path) ? path : `'${path.replaceAll("'", `'\\''`)}'`;
}
/** A `.cmd` or `.bat` file. Windows runs it through `cmd.exe`, which can change
*  the arguments, and Node refuses it without a shell. So a search goes on past
*  it, and takes it only when there is no native program. */
function isWindowsShim(path) {
	return process.platform === "win32" && /\.(?:cmd|bat)$/iu.test(path);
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
* restriction. A shim without that executable is the last choice of a search
* ({@link isWindowsShim}).
*
* @param path - the resolved candidate, possibly a Windows shim.
* @returns the native executable when one sits beside the shim, else `path`.
*/
async function preferNativeWindowsBinary(path) {
	if (!isWindowsShim(path)) return path;
	const native = win32.join(win32.dirname(path), "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
	try {
		await access(native, constants.X_OK);
		return native;
	} catch {
		return path;
	}
}
/** Names that can hold a secret, besides those that the Host filters itself. */
const MORE_SECRET_NAMES = /(?:authorization|cookie|credential|database[_-]?url|private[_-]?key|netrc)/iu;
/** The environment of Claude Code in a terminal, filtered as the Host filters
*  it: a key that only the terminal has must not look like a sign-in. The names
*  of the Host stand here again, because this file cannot import them. */
function withoutSecrets(env) {
	return Object.fromEntries(Object.entries(env).filter(([name]) => !/KEY|PASSWORD|SECRET|TOKEN|^DSH_/iu.test(name) && !MORE_SECRET_NAMES.test(name)));
}
const VERSION_PATTERN = /(?:Claude Code\s+)?v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i;
function parseClaudeVersion(output) {
	return VERSION_PATTERN.exec(output)?.[1];
}
//#endregion
//#region src/setup-help.ts
/** One line, because DSH draws the error of a failed turn without its line breaks. */
function helpLine({ zh, en }) {
	return `${zh} | ${en}`;
}
const CLAUDE_INSTALL_STEPS = {
	zh: "安装步骤： https://code.claude.com/docs/zh-CN/terminal-guide",
	en: "Steps: https://code.claude.com/docs/en/terminal-guide"
};
const CLAUDE_MISSING_HELP = {
	zh: `没有找到 Claude Code。请在运行 DSH 的电脑上安装它，再发一次消息，不用重启 DSH。${CLAUDE_INSTALL_STEPS.zh}`,
	en: `Claude Code was not found. Install it on the computer that runs DSH, then send your message again. DSH does not need a restart. ${CLAUDE_INSTALL_STEPS.en}`
};
function claudePathHelp(path) {
	return {
		zh: `设置里填的 Claude Code 路径不能用：${path} 。请在「设置 → Claude Link → 可执行文件路径」改正或清空它，再发一次消息。`,
		en: `The Claude Code path in Settings does not work: ${path} . Correct or clear it in Settings → Claude Link → Executable path, then send your message again.`
	};
}
/** A region by its name and code; a code that is no region (`T1`) stands alone. */
function regionName(language, code) {
	const name = /^[A-Z]{2}$/u.test(code) ? new Intl.DisplayNames([language], { type: "region" }).of(code) : void 0;
	return name === void 0 || name === code ? code : `${name} (${code})`;
}
/** @param stopped - a running Claude was ended; else none was started. */
function regionUnsupportedHelp(region, stopped) {
	return {
		zh: `${stopped ? "已停止 Claude" : "没有启动 Claude"}：网络请求从 ${regionName("zh-CN", region)} 发出，Anthropic 不支持这个地区。请检查代理或 VPN，然后再发一次消息。`,
		en: `Claude was ${stopped ? "stopped" : "not started"}: network requests leave from ${regionName("en", region)}, a region that Anthropic does not support. Check the proxy or VPN, then send your message again.`
	};
}
function regionUnknownHelp() {
	return {
		zh: "没有启动 Claude：查不到网络请求从哪个地区发出。请检查网络或代理，然后再发一次消息。开关在「设置 → Claude Link → 地区检查」。",
		en: "Claude was not started: the region that network requests leave from could not be found out. Check the network or the proxy, then send your message again. The switch is in Settings → Claude Link → Region check."
	};
}
/** `auth login` signs in at once. A plain start asks for a sign-in only the first
*  time: after the sign-in expired, it shows its normal prompt.
*  @param command - what starts Claude Code in a terminal of this computer. */
function claudeSignInHelp(command) {
	return {
		zh: `还没有登录 Claude，或者登录已过期。请在运行 DSH 的电脑上打开终端，输入 ${command} auth login 并按回车，在浏览器里登录。然后回到 DSH 再发一次消息。`,
		en: `Claude is not signed in, or the sign-in expired. On the computer that runs DSH, open a terminal, type ${command} auth login and press Enter, then sign in with the browser. Then go back to DSH and send your message again.`
	};
}
const LOGIN_ADVICE = /[\s·.]*\bplease run \/login\b\.?/iu;
/** What to show for a failure that Claude Code reports, or undefined to show it
*  as it is. Claude Code answers a missing or expired sign-in with "Please run
*  /login", a command that exists only in its own terminal. */
function signInHelp(reported, command) {
	if (!LOGIN_ADVICE.test(reported)) return void 0;
	const reason = reported.replace(LOGIN_ADVICE, "").trim().replace(/^\((.*)\)$/su, "$1");
	return `${helpLine(claudeSignInHelp(command))} (${reason})`;
}
//#endregion
export { helpLine as a, signInHelp as c, isWindowsShim as d, parseClaudeVersion as f, withoutSecrets as h, claudeSignInHelp as i, MORE_SECRET_NAMES as l, terminalCommand as m, CLAUDE_MISSING_HELP as n, regionUnknownHelp as o, preferNativeWindowsBinary as p, claudePathHelp as r, regionUnsupportedHelp as s, CLAUDE_INSTALL_STEPS as t, installedClaudePaths as u };

//# sourceMappingURL=setup-help-Ci1W2W6F.mjs.map