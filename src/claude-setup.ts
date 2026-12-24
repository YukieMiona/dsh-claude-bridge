import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'

/**
 * Where Claude Code is.
 *
 * `dsh-claude doctor` runs outside the Host, where no `@deepseek-ai` package
 * resolves. This module must not import one, not even through another file.
 */

/** Where the installers of Claude Code put it. A program that was running
 *  before the install keeps a PATH without that folder, so a lookup on PATH
 *  alone does not find a new install. */
export function installedClaudePaths(platform: NodeJS.Platform = process.platform, home: string = homedir()): string[] {
  if (platform === 'win32') return [win32.join(home, '.local', 'bin', 'claude.exe')]
  const native = posix.join(home, '.local', 'bin', 'claude')
  return platform === 'darwin' ? [native, '/opt/homebrew/bin/claude', '/usr/local/bin/claude'] : [native]
}

/** What a person types in a terminal to start this Claude Code. The installer
 *  can leave its folder out of PATH, and then `claude` alone is not found. */
export function terminalCommand(path: string, platform: NodeJS.Platform = process.platform, searchPath: string = process.env.PATH ?? ''): string {
  const { delimiter, dirname } = platform === 'win32' ? win32 : posix
  if (searchPath.split(delimiter).includes(dirname(path))) return 'claude'
  // PowerShell, the default terminal of Windows, starts a quoted path only after `&`.
  if (platform === 'win32') return `& "${path}"`
  return /^[\w@%+=:,./-]+$/u.test(path) ? path : `'${path.replaceAll("'", `'\\''`)}'`
}

/** A `.cmd` or `.bat` file. Windows runs it through `cmd.exe`, which can change
 *  the arguments, and Node refuses it without a shell. So a search goes on past
 *  it, and takes it only when there is no native program. */
export function isWindowsShim(path: string): boolean {
  return process.platform === 'win32' && /\.(?:cmd|bat)$/iu.test(path)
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
export async function preferNativeWindowsBinary(path: string): Promise<string> {
  if (!isWindowsShim(path)) return path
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

/** Names that can hold a secret, besides those that the Host filters itself. */
export const MORE_SECRET_NAMES = /(?:authorization|cookie|credential|database[_-]?url|private[_-]?key|netrc)/iu

/** The environment of Claude Code in a terminal, filtered as the Host filters
 *  it: a key that only the terminal has must not look like a sign-in. The names
 *  of the Host stand here again, because this file cannot import them. */
export function withoutSecrets(env: Readonly<Record<string, string | undefined>>): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !/KEY|PASSWORD|SECRET|TOKEN|^DSH_/iu.test(name) && !MORE_SECRET_NAMES.test(name)))
}

const VERSION_PATTERN = /(?:Claude Code\s+)?v?(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)/i

export function parseClaudeVersion(output: string): string | undefined {
  return VERSION_PATTERN.exec(output)?.[1]
}
