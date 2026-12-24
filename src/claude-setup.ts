import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'

/**
 * Where Claude Code is, and what to tell a person who cannot use it yet.
 *
 * `dsh-claude doctor` runs outside the Host, where no `@deepseek-ai` package
 * resolves. This module must not import one, not even through another file.
 */

/** The server does not know the language of the page, so each text has both. */
export interface HelpText {
  readonly zh: string
  readonly en: string
}

/** One line, because DSH draws the error of a failed turn without its line breaks. */
export function helpLine({ zh, en }: HelpText): string {
  return `${zh} | ${en}`
}

export const CLAUDE_MISSING_HELP: HelpText = {
  zh: '没有找到 Claude Code。请在运行 DSH 的电脑上安装它，再发一次消息，不用重启 DSH。安装步骤： https://code.claude.com/docs/zh-CN/terminal-guide',
  en: 'Claude Code was not found. Install it on the computer that runs DSH, then send your message again. DSH does not need a restart. Steps: https://code.claude.com/docs/en/terminal-guide',
}

export function claudePathHelp(path: string): HelpText {
  return {
    zh: `设置里填的 Claude Code 路径不能用：${path} 。请在「设置 → Claude Bridge → 可执行文件路径」改正或清空它，再发一次消息。`,
    en: `The Claude Code path in Settings does not work: ${path} . Correct or clear it in Settings → Claude Bridge → Executable path, then send your message again.`,
  }
}

export const CLAUDE_SIGN_IN_HELP: HelpText = {
  zh: '还没有登录 Claude，或者登录已过期。请在运行 DSH 的电脑上打开终端，输入 claude 并按回车，在浏览器里登录。然后回到 DSH 再发一次消息。',
  en: 'Claude is not signed in, or the sign-in expired. On the computer that runs DSH, open a terminal, type claude, press Enter, and sign in with the browser. Then go back to DSH and send your message again.',
}

const LOGIN_ADVICE = /[\s·.]*\bplease run \/login\b\.?/iu

/** What to show for a failure that Claude Code reports, or undefined to show it
 *  as it is. Claude Code answers a missing or expired sign-in with "Please run
 *  /login", a command that exists only in its own terminal. */
export function signInHelp(reported: string): string | undefined {
  if (!LOGIN_ADVICE.test(reported)) return undefined
  return `${helpLine(CLAUDE_SIGN_IN_HELP)} (${reported.replace(LOGIN_ADVICE, '')})`
}

/** Where the installers of Claude Code put it. A program that was running
 *  before the install keeps a PATH without that folder, so a lookup on PATH
 *  alone does not find a new install. */
export function installedClaudePaths(platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] {
  if (platform === 'win32') return [win32.join(home, '.local', 'bin', 'claude.exe')]
  const native = posix.join(home, '.local', 'bin', 'claude')
  return platform === 'darwin' ? [native, '/opt/homebrew/bin/claude', '/usr/local/bin/claude'] : [native]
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
export async function preferNativeWindowsBinary(path: string): Promise<string> {
  if (process.platform !== 'win32') return path
  if (!/\.(?:cmd|bat)$/iu.test(path)) return path
  const native = win32.join(
    win32.dirname(path),
    'node_modules',
    '@anthropic-ai',
    'claude-code',
    'bin',
    'claude.exe',
  )
  try {
    await access(native, constants.X_OK)
    return native
  } catch {
    return path
  }
}

const VERSION_PATTERN = /(?:Claude Code\s+)?v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i

export function parseClaudeVersion(output: string): string | undefined {
  return VERSION_PATTERN.exec(output)?.[1]
}
