import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import type { SpawnOptions, SpawnedProcess } from '@anthropic-ai/claude-agent-sdk'
import {
  DSH_ENV_PREFIX,
  SENSITIVE_ENV_PATTERN,
  type SubprocessHandle,
  type SubprocessRuntime,
} from '@deepseek-ai/dsh-subprocess'
import { MORE_SECRET_NAMES } from './claude-setup.ts'
import { attachRunningKeeper, KeeperClaudeProcess, startKeeper, type KeeperLaunch } from './keeper-spawn.ts'
import type { KeeperSpec } from './keeper.ts'

export const CLAUDE_PROCESS_GRACE_MS = 2_000
export const CLAUDE_STDERR_TAIL_BYTES = 32 * 1024

export function scrubClaudeSpawnEnv(env: Readonly<Record<string, string | undefined>>): NodeJS.ProcessEnv {
  const safe: NodeJS.ProcessEnv = {}
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) continue
    if (key.toUpperCase().startsWith(DSH_ENV_PREFIX)) continue
    if (SENSITIVE_ENV_PATTERN.test(key)) continue
    if (MORE_SECRET_NAMES.test(key)) continue
    safe[key] = value
  }
  return safe
}

/** Where macOS keeps the tools a user's hooks call (`node`, `pnpm`, …). A
 *  Desktop app launched from the Dock inherits launchd's PATH, which has none
 *  of them, so a hook such as `node some-hook.mjs` dies with "command not
 *  found" inside the CLI. Appended, never prepended: the user's own order wins. */
export const MACOS_TOOL_PATHS = ['/opt/homebrew/bin', '/usr/local/bin', join(homedir(), '.local', 'bin')]

export function appendToolPaths(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform = process.platform,
  exists: (dir: string) => boolean = existsSync,
): NodeJS.ProcessEnv {
  if (platform !== 'darwin' || env.PATH === undefined) return env
  const current = env.PATH.split(':').filter(Boolean)
  const missing = MACOS_TOOL_PATHS.filter(dir => !current.includes(dir) && exists(dir))
  return missing.length === 0 ? env : { ...env, PATH: [...current, ...missing].join(':') }
}

/** The lookup environment for `gh`, `git`, and Claude itself. The Host's own
 *  PATH is launchd's when the app was opened from the Dock, which has none of
 *  the tool directories, so `resolveExecutable('gh')` fails there and every
 *  pull-request lookup silently goes missing. */
export function toolPathEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const PATH = appendToolPaths({ PATH: env.PATH ?? '/usr/local/bin:/usr/bin:/bin' }).PATH
  return PATH === undefined ? {} : { PATH }
}

/** The git config a DSH host keeps for its forge credentials, from env
 *  DSH_CLAUDE_GIT_CONFIG_GLOBAL; undefined when it is unset, empty or
 *  relative. A relative path would be checked from the Host's directory but
 *  read by the CLI's git from the session repository. */
export function hostGitConfigGlobal(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const path = env.DSH_CLAUDE_GIT_CONFIG_GLOBAL
  return path === undefined || !isAbsolute(path) ? undefined : path
}

/** What `hostSpawnEnv` looks at, injectable so tests do not depend on the
 *  machine they run on. */
export interface HostSpawnProbe {
  /** Synchronous existence check (`existsSync`). */
  readonly exists: (path: string) => boolean
  /** The process's uid; `undefined` where there is none (Windows). */
  readonly uid: number | undefined
}

export function defaultHostSpawnProbe(): HostSpawnProbe {
  return { exists: existsSync, uid: process.getuid?.() }
}

/** Host-specific variables for the CLI, set only where they apply.
 *
 *  `GIT_CONFIG_GLOBAL` replaces `~/.gitconfig` outright, so pointing it at a
 *  file that does not exist silently drops the user's git identity and
 *  settings: set it only when DSH_CLAUDE_GIT_CONFIG_GLOBAL names a forge config
 *  that is there and the caller has not chosen its own. `IS_SANDBOX=1` lifts the CLI's refusal to bypass
 *  permissions as root; a non-root user never hits that check, so it is set
 *  only for root. One `stat` per spawn, and spawns are per session. */
export function hostSpawnEnv(
  probe: HostSpawnProbe = defaultHostSpawnProbe(),
  provided: Readonly<Record<string, string | undefined>> = {},
): { GIT_CONFIG_GLOBAL?: string; IS_SANDBOX?: string } {
  const env: { GIT_CONFIG_GLOBAL?: string; IS_SANDBOX?: string } = {}
  const gitConfig = provided.GIT_CONFIG_GLOBAL === undefined ? hostGitConfigGlobal() : undefined
  if (gitConfig !== undefined && probe.exists(gitConfig)) env.GIT_CONFIG_GLOBAL = gitConfig
  if (probe.uid === 0) env.IS_SANDBOX = '1'
  return env
}

/** What the supervisor reads of a Claude process, whoever owns it: the Host's
 *  subprocess runtime ({@link ManagedClaudeProcess}) or a keeper (keeper-spawn.ts). */
export interface ClaudeProcess extends SpawnedProcess {
  readonly exitCode: number | null
  readonly signalCode: NodeJS.Signals | null
  /** Resolves once the process has exited; rejects when `signal` aborts first. */
  waitForExit(signal: AbortSignal): Promise<void>
  stderrTail(): string
  /** The SDK yielded one more stdout message and the plugin handled it. */
  consumed?(): void
}

export class ManagedClaudeProcess extends EventEmitter implements ClaudeProcess {
  readonly stdin: Writable
  readonly stdout: Readable
  readonly handle: SubprocessHandle
  #killed = false
  #exitCode: number | null = null
  #signalCode: NodeJS.Signals | null = null

  constructor(handle: SubprocessHandle) {
    super()
    if (handle.stdin === undefined || handle.stdout === undefined) {
      throw new Error('dsh-claude: managed Claude process requires piped stdin/stdout')
    }
    this.handle = handle
    this.stdin = handle.stdin
    this.stdout = handle.stdout
    void handle.done.then(
      outcome => {
        this.#exitCode = outcome.exitCode
        this.#signalCode = outcome.signal
        this.emit('exit', outcome.exitCode, outcome.signal)
      },
      error => {
        this.emit('error', error instanceof Error ? error : new Error(String(error)))
      },
    )
  }

  get killed(): boolean {
    return this.#killed
  }

  get exitCode(): number | null {
    return this.#exitCode
  }

  get signalCode(): NodeJS.Signals | null {
    return this.#signalCode
  }

  kill(signal: NodeJS.Signals): boolean {
    if (this.#exitCode !== null || this.#signalCode !== null) return false
    this.#killed = true
    this.handle.terminate()
    return true
  }

  async waitForExit(signal: AbortSignal): Promise<void> {
    await this.handle.waitForExit(signal)
  }

  stderrTail(): string {
    return this.handle.collected.stderr?.readFrom(0).text ?? ''
  }
}

const QUERY_STDERR_CHARS = 2_000
/** The end of stderr can come after the exit. */
const QUERY_STDERR_WAIT_MS = 250

export interface QueryProcess {
  readonly process: SpawnedProcess
  /** Ends it at once. An abort of the query leaves it 2 s. */
  end(): void
  /** What it wrote to stderr last. */
  stderr(): Promise<string>
}

/** Starts the process of an SDK query as the SDK does, for an owner that must
 *  be able to end it at once. */
export function spawnQueryProcess(options: SpawnOptions): QueryProcess {
  const child = spawn(options.command, options.args, {
    cwd: options.cwd,
    env: options.env,
    signal: options.signal,
    stdio: ['pipe', 'pipe', 'pipe'],
    windowsHide: true,
  })
  let tail = ''
  child.stderr.setEncoding('utf8')
  child.stderr.on('data', (text: string) => { tail = `${tail}${text}`.slice(-QUERY_STDERR_CHARS) })
  child.stderr.on('error', () => {})
  const closed = new Promise<void>(done => {
    child.once('close', () => { done() })
    child.once('error', () => { done() })
  })
  return {
    process: child,
    end: () => { child.kill('SIGKILL') },
    stderr: async () => {
      await Promise.race([closed, new Promise(done => { setTimeout(done, QUERY_STDERR_WAIT_MS) })])
      return tail.trim()
    },
  }
}

export type SpawnObserver = (process: ClaudeProcess, options: SpawnOptions) => void

export function createManagedClaudeSpawner(
  runtime: Pick<SubprocessRuntime, 'spawn'>,
  executablePath: string,
  observe?: SpawnObserver,
  probe: HostSpawnProbe = defaultHostSpawnProbe(),
  /** Variables this plugin sets on purpose, such as a gateway's address and
   *  key. They are added after the scrub that keeps the Host's own secrets
   *  out of Claude Code, so a `*_TOKEN` name here still arrives. */
  trustedEnv: Readonly<Record<string, string>> = {},
  /** Start Claude through a keeper, outside the Host's service.
   *  Undefined: the Host's subprocess runtime owns it, as before. */
  /** `attach`: the directory of a keeper that already runs this session's
   *  Claude (after a Host restart); the SDK's arguments are then not used. */
  keeper?: KeeperLaunch & Pick<KeeperSpec, 'sessionId' | 'proxy'> & { readonly attach?: string },
): (options: SpawnOptions) => SpawnedProcess {
  return options => {
    if (options.command !== executablePath) {
      throw new Error(`dsh-claude: SDK requested unexpected executable ${JSON.stringify(options.command)}`)
    }
    const cwd = options.cwd ?? process.cwd()
    const env = claudeEnv(options, probe, trustedEnv)
    if (keeper !== undefined) {
      const spec = { command: executablePath, args: [...options.args], cwd, env: definedEnv(env), sessionId: keeper.sessionId, ...(keeper.proxy === undefined ? {} : { proxy: keeper.proxy }) }
      const kept = new KeeperClaudeProcess(keeper.attach === undefined ? startKeeper(spec, keeper) : attachRunningKeeper(keeper.attach), options.signal)
      observe?.(kept, options)
      return kept
    }
    const handle = runtime.spawn({
      argv: [executablePath, ...options.args],
      cwd,
      stdio: {
        stdin: 'pipe',
        stdout: 'pipe',
        stderr: { maxBytes: CLAUDE_STDERR_TAIL_BYTES },
      },
      graceMs: CLAUDE_PROCESS_GRACE_MS,
      signal: options.signal,
      env,
    })
    const managed = new ManagedClaudeProcess(handle)
    observe?.(managed, options)
    return managed
  }
}

function definedEnv(env: NodeJS.ProcessEnv): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) if (value !== undefined) out[key] = value
  return out
}

function claudeEnv(options: SpawnOptions, probe: HostSpawnProbe, trustedEnv: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
  // Claude Code's native Agent Teams (named in-process teammates, shared
  // task list) are still behind this flag; the plugin renders them.
  // The task tools (TaskCreate / TaskUpdate / TaskList / TaskGet) are off
  // by default for every model newer than the CLI's legacy list (Opus 4.8+,
  // Opus 5.x, Fable, Sonnet 5); they feed the Host to-do dock and the team
  // board, so the plugin opts in. A user's own setting still wins.
  // Next-prompt suggestions: without the flag the CLI offers one only on
  // every tenth turn once earlier ones went unused, and none after eight
  // turns with no person seen; an SDK host sends no such signal (read in the
  // CLI 2.1.337 code, not measured).
  // Artifacts (claude.ai/artifact pages the account owns): the CLI leaves
  // them off under an SDK host unless this is set ("Artifacts MCP server not
  // added: artifact_tool_off (sdk_default_off)" in its debug log, 2026-12-08).
  // `hostSpawnEnv` goes last: it never overrides a caller's
  // GIT_CONFIG_GLOBAL, and IS_SANDBOX must hold for root regardless.
  return appendToolPaths({
    ...scrubClaudeSpawnEnv({
      CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: '1',
      CLAUDE_CODE_ENABLE_TODO_TOOLS: '1',
      CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: '1',
      CLAUDE_CODE_ARTIFACT: '1',
      HOME: process.env.HOME || '/root',
      USER: process.env.USER || 'root',
      ...options.env,
      ...hostSpawnEnv(probe, options.env),
    }),
    ...trustedEnv,
  })
}
