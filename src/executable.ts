import { isAbsolute, win32 } from 'node:path'
import type { SubprocessHandle, SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'
import { installedClaudePaths, isWindowsShim, parseClaudeVersion, preferNativeWindowsBinary } from './claude-setup.ts'
import { redactText } from './events.ts'
import { CLAUDE_MISSING_HELP, claudePathHelp, helpLine } from './setup-help.ts'
import { toolPathEnv } from './spawn.ts'

const MAX_PROBE_STDOUT = 64 * 1024
const MAX_PROBE_STDERR = 8 * 1024

export type ExecutableRuntime = Pick<SubprocessRuntime, 'resolveExecutable' | 'spawn'>

export class ClaudeExecutableNotFoundError extends Error {
  readonly searched: readonly string[]

  /** @param message - what the person reads: DSH shows it as the turn's error. */
  constructor(searched: readonly string[], message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ClaudeExecutableNotFoundError'
    this.searched = [...searched]
  }
}

export interface ClaudeExecutableResolution {
  path: string
  searched: readonly string[]
}

export interface ClaudeDoctorReport {
  executable: {
    status: 'found' | 'missing'
    path?: string
    searched: readonly string[]
  }
  version: {
    status: 'ok' | 'error' | 'not-run'
    value?: string
    message?: string
  }
  authentication: {
    status: 'signed-in' | 'signed-out' | 'unknown' | 'not-run'
    method?: string
    provider?: string
    subscription?: string
    message?: string
  }
  handshake: 'not-run' | 'ok' | 'error'
}

function abortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
}

export async function resolveClaudeExecutable(
  runtime: ExecutableRuntime,
  configuredPath?: string,
  signal?: AbortSignal,
): Promise<ClaudeExecutableResolution> {
  const searched: string[] = []
  const candidates = configuredPath === undefined
    ? ['claude', ...installedClaudePaths()]
    : [configuredPath]
  if (configuredPath !== undefined && !isAbsolute(configuredPath) && !win32.isAbsolute(configuredPath)) {
    throw new ClaudeExecutableNotFoundError([configuredPath], helpLine(claudePathHelp(configuredPath)))
  }

  let lastError: unknown
  let shim: string | undefined
  for (const candidate of candidates) {
    if (searched.includes(candidate)) continue
    searched.push(candidate)
    try {
      const path = await preferNativeWindowsBinary(await runtime.resolveExecutable(candidate, toolPathEnv(), signal))
      if (!isWindowsShim(path)) return { path, searched }
      shim ??= path
    } catch (error) {
      if (abortError(error) || signal?.aborted === true) throw error
      lastError = error
    }
  }
  if (shim !== undefined) return { path: shim, searched }
  throw new ClaudeExecutableNotFoundError(
    searched,
    helpLine(configuredPath === undefined ? CLAUDE_MISSING_HELP : claudePathHelp(configuredPath)),
    lastError === undefined ? undefined : { cause: lastError },
  )
}

interface CollectedCommand {
  exitCode: number | null
  signal: NodeJS.Signals | null
  stdout: string
  stderr: string
}

async function collect(handle: SubprocessHandle): Promise<CollectedCommand> {
  const outcome = await handle.done
  const stdout = handle.collected.stdout?.readFrom(0).text ?? ''
  const stderr = handle.collected.stderr?.readFrom(0).text ?? ''
  return { ...outcome, stdout, stderr }
}

async function runProbe(
  runtime: ExecutableRuntime,
  executable: string,
  args: readonly string[],
  cwd: string,
  signal?: AbortSignal,
): Promise<CollectedCommand> {
  return collect(runtime.spawn({
    argv: [executable, ...args],
    cwd,
    stdio: {
      stdin: 'ignore',
      stdout: { maxBytes: MAX_PROBE_STDOUT },
      stderr: { maxBytes: MAX_PROBE_STDERR },
    },
    graceMs: 2_000,
    ...(signal === undefined ? {} : { signal }),
    env: {},
  }))
}

export async function probeClaudeVersion(
  runtime: ExecutableRuntime,
  executable: string,
  cwd: string,
  signal?: AbortSignal,
): Promise<string> {
  const result = await runProbe(runtime, executable, ['--version'], cwd, signal)
  const version = parseClaudeVersion(`${result.stdout}\n${result.stderr}`)
  if (result.exitCode !== 0 || version === undefined) {
    throw new Error(`Claude Code version probe failed (${result.exitCode ?? result.signal ?? 'unknown exit'})`)
  }
  return version
}

export async function probeClaudeAuthentication(
  runtime: ExecutableRuntime,
  executable: string,
  cwd: string,
  signal?: AbortSignal,
): Promise<ClaudeDoctorReport['authentication']> {
  const result = await runProbe(runtime, executable, ['auth', 'status', '--json'], cwd, signal)
  // Signed out, the command prints its answer and exits with 1.
  try {
    const value = JSON.parse(result.stdout) as Record<string, unknown>
    const report: ClaudeDoctorReport['authentication'] = {
      status: value.loggedIn === true ? 'signed-in' : value.loggedIn === false ? 'signed-out' : 'unknown',
    }
    if (typeof value.authMethod === 'string') report.method = redactText(value.authMethod, 100)
    if (typeof value.apiProvider === 'string') report.provider = redactText(value.apiProvider, 100)
    if (typeof value.subscriptionType === 'string') report.subscription = redactText(value.subscriptionType, 100)
    return report
  } catch {
    return {
      status: 'unknown',
      message: result.exitCode === 0 ? 'Claude authentication status was not valid JSON' : 'Claude authentication status command failed',
    }
  }
}

export async function runClaudeDoctor(
  runtime: ExecutableRuntime,
  options: {
    configuredPath?: string | undefined
    cwd: string
    signal?: AbortSignal
    /** Rejects while Claude must not be started: the probes are starts too. */
    allowStart?: () => Promise<void>
  },
): Promise<ClaudeDoctorReport> {
  let resolution: ClaudeExecutableResolution
  try {
    resolution = await resolveClaudeExecutable(runtime, options.configuredPath, options.signal)
  } catch (error) {
    if (error instanceof ClaudeExecutableNotFoundError) {
      return {
        executable: { status: 'missing', searched: error.searched },
        version: { status: 'not-run' },
        authentication: { status: 'not-run' },
        handshake: 'not-run',
      }
    }
    throw error
  }

  const report: ClaudeDoctorReport = {
    executable: { status: 'found', path: resolution.path, searched: resolution.searched },
    version: { status: 'not-run' },
    authentication: { status: 'not-run' },
    handshake: 'not-run',
  }
  try {
    await options.allowStart?.()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    report.version = { status: 'not-run', message }
    report.authentication = { status: 'not-run', message }
    return report
  }
  const [versionOutcome, authOutcome] = await Promise.allSettled([
    probeClaudeVersion(runtime, resolution.path, options.cwd, options.signal),
    probeClaudeAuthentication(runtime, resolution.path, options.cwd, options.signal),
  ])
  if (versionOutcome.status === 'fulfilled') {
    report.version = {
      status: 'ok',
      value: versionOutcome.value,
    }
  } else {
    report.version = {
      status: 'error',
      message: versionOutcome.reason instanceof Error ? versionOutcome.reason.message : 'Version probe failed',
    }
  }
  if (authOutcome.status === 'fulfilled') {
    report.authentication = authOutcome.value
  } else {
    report.authentication = {
      status: 'unknown',
      message: authOutcome.reason instanceof Error ? authOutcome.reason.message : 'Authentication probe failed',
    }
  }
  return report
}
