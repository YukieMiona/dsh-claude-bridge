#!/usr/bin/env node

import { access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { installedClaudePaths, isWindowsShim, parseClaudeVersion, preferNativeWindowsBinary, terminalCommand, withoutSecrets } from './claude-setup.ts'
import { CLAUDE_INSTALL_STEPS, CLAUDE_MISSING_HELP, claudeSignInHelp, type HelpText } from './setup-help.ts'

// A person runs this command in a terminal, outside the Host. No
// `@deepseek-ai` package resolves there: import one only inside the command
// that needs it.

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index < 0 ? undefined : process.argv[index + 1]
}

async function findClaude(configured?: string): Promise<string | undefined> {
  const names = process.platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude']
  const candidates = configured !== undefined
    ? [configured]
    : [
        ...(process.env.PATH ?? '').split(delimiter).filter(Boolean).flatMap(directory => names.map(name => join(directory, name))),
        ...installedClaudePaths(),
      ]
  let shim: string | undefined
  for (const candidate of candidates) {
    if (!isAbsolute(candidate)) continue
    try {
      await access(candidate, constants.X_OK)
      const path = await preferNativeWindowsBinary(candidate)
      if (!isWindowsShim(path)) return path
      shim ??= path
    } catch {
      // Continue to the next documented candidate.
    }
  }
  return shim
}

/** @param args - fixed words only: a Windows shim gets them through a shell. */
function run(executablePath: string, args: readonly string[]) {
  const options = { encoding: 'utf8', env: withoutSecrets(process.env), timeout: 15_000, windowsHide: true } as const
  return isWindowsShim(executablePath)
    ? spawnSync(`"${executablePath}" ${args.join(' ')}`, { ...options, shell: true })
    : spawnSync(executablePath, args, options)
}

function signedIn(executablePath: string): boolean | undefined {
  const probe = run(executablePath, ['auth', 'status', '--json'])
  try {
    const { loggedIn } = JSON.parse(probe.stdout) as { loggedIn?: unknown }
    return typeof loggedIn === 'boolean' ? loggedIn : undefined
  } catch {
    return undefined
  }
}

async function doctor(): Promise<number> {
  const say = ({ zh, en }: HelpText): void => { process.stdout.write(`${zh}\n${en}\n`) }
  const configured = option('--executable') ?? process.env.DSH_CLAUDE_CODE_EXECUTABLE
  const path = await findClaude(configured)
  if (path === undefined) {
    say(configured === undefined ? CLAUDE_MISSING_HELP : { zh: `这个路径没有 Claude Code：${configured}`, en: `No Claude Code at this path: ${configured}` })
    return 1
  }
  const probe = run(path, ['--version'])
  const version = parseClaudeVersion(`${probe.stdout ?? ''}\n${probe.stderr ?? ''}`)
  if (version === undefined) {
    say({ zh: `Claude Code 无法启动：${path} 。请重新安装它。${CLAUDE_INSTALL_STEPS.zh}`, en: `Claude Code does not start: ${path} . Install it again. ${CLAUDE_INSTALL_STEPS.en}` })
    return 1
  }
  process.stdout.write(`Claude Code ${version}: ${path}\n`)
  const state = signedIn(path)
  if (state === false) {
    say(claudeSignInHelp(terminalCommand(path)))
    return 1
  }
  say(state === true
    ? { zh: '已登录。可以在 DSH 里使用 Claude 了。', en: 'Signed in. Claude is ready to use in DSH.' }
    : { zh: `无法判断是否已登录。请在终端输入 ${terminalCommand(path)} 查看。`, en: `Cannot tell whether you are signed in. Run ${terminalCommand(path)} in a terminal to check.` })
  return 0
}

async function main(): Promise<number> {
  const command = process.argv[2] ?? 'doctor'
  if (command === 'doctor') return doctor()
  if (command === 'remove-preset') {
    const { removeManagedPreset } = await import('./preset-installer.ts')
    process.stdout.write(`${await removeManagedPreset()}\n`)
    return 0
  }
  process.stderr.write(`Usage: dsh-claude [doctor [--executable PATH] | remove-preset]\n`)
  return 2
}

try {
  process.exitCode = await main()
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
}
