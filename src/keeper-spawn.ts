import { spawn as spawnChild, type ChildProcess } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { appendFileSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { constants, tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough, Writable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { attachKeeper, dropKeeperSpec, keeperHost, keeperSocketPath, readKeeperInfo, writeKeeperSpec, type KeeperConnection } from './keeper-client.ts'
import { keeperOwnership, processStart, type KeeperInfo, type KeeperSpec } from './keeper.ts'
import type { ClaudeProcess } from './spawn.ts'

interface PromptWriteTiming {
  sdkWriteMs?: number
  keeperWriteMs?: number
}

/**
 * Claude Code started through a keeper (keeper.ts) instead of as a child of
 * the Host. The process lives outside the Host's
 * service, but the plugin still ends it on every path that ended it before.
 */

/** How long a new keeper has to listen and answer the hello. */
export const KEEPER_ATTACH_TIMEOUT_MS = 10_000
/** Nobody attached this long: the keeper ends Claude. Longer
 *  than a Host restart, so the next Host can attach again; short enough that a
 *  Host that never comes back does not leave Claude running for long. */
export const KEEPER_ORPHAN_MS = 10 * 60_000
/** The stderr kept for the failure message, as for a Host-owned process. */
const STDERR_TAIL_CHARS = 32 * 1024

export interface KeeperLaunch {
  /** Where keeper directories go; one per Claude process. */
  readonly root?: string
  /** `node` and the keeper entry; defaults to this Node and the keeper next to this file. */
  readonly node?: string
  readonly entry?: string
  /** Start the keeper in its own systemd scope. Undefined: when this host can (Linux, root, systemd-run). */
  readonly scope?: boolean
  readonly log?: (message: string) => void
  /** Overrides {@link KEEPER_ATTACH_TIMEOUT_MS} and {@link KEEPER_ORPHAN_MS}; for tests. */
  readonly attachTimeoutMs?: number
  readonly orphanMs?: number
}

export function defaultKeeperRoot(): string {
  return join(tmpdir(), 'dshc-keepers')
}

/** `lib/keeper.mjs` beside the bundled plugin; `src/keeper.ts` when run from source. */
export function defaultKeeperEntry(): string {
  const built = fileURLToPath(new URL('./keeper.mjs', import.meta.url))
  return existsSync(built) ? built : fileURLToPath(new URL('./keeper.ts', import.meta.url))
}

/** Whether a keeper can run here. It is started as `node keeper.mjs`, which
 *  inside an Electron Host (the Windows and macOS desktop apps) starts the app
 *  again instead, and it listens on a unix socket path, which Windows does not
 *  bind. Undefined `versions.electron` and a non-Windows platform: yes. */
export function keeperSupported(platform: NodeJS.Platform = process.platform, electron: string | undefined = process.versions.electron): boolean {
  return platform !== 'win32' && electron === undefined
}

/** System-level scopes need root and systemd. Without them the keeper still
 *  works, but stays in the Host's cgroup, so a Host restart ends it. */
export function canUseSystemdScope(): boolean {
  return process.platform === 'linux' && process.getuid?.() === 0 && existsSync('/usr/bin/systemd-run')
}

/** The cgroup of a pid, or undefined where there is none to read. */
export function processCgroup(pid: number): string | undefined {
  try {
    return readFileSync(`/proc/${String(pid)}/cgroup`, 'utf8').trim()
  } catch {
    return undefined
  }
}

/**
 * Write the spec, start the keeper detached from the Host, and attach. The
 * keeper gets only PATH and HOME: Claude's environment travels in the spec.
 */
export function startKeeper(
  spec: Omit<KeeperSpec, 'sock' | 'orphanMs'>,
  launch: KeeperLaunch = {},
): { readonly dir: string; readonly connection: Promise<KeeperConnection> } {
  const root = launch.root ?? defaultKeeperRoot()
  mkdirSync(root, { recursive: true, mode: 0o700 })
  assertPrivateDir(root)
  const id = randomBytes(6).toString('hex')
  const dir = join(root, id)
  // Not recursive: the random id must be a new directory.
  mkdirSync(dir, { mode: 0o700 })
  const node = launch.node ?? process.execPath
  const entry = launch.entry ?? defaultKeeperEntry()
  const scope = launch.scope ?? canUseSystemdScope()
  const argv = scope
    ? ['systemd-run', '--scope', '--collect', '--quiet', `--unit=dshc-keeper-${id}`, node, entry, dir]
    : [node, entry, dir]
  // systemd-run's own errors (no bus, a unit name in use) land here, where the
  // attach failure can quote them.
  const owner = keeperHost()
  // Publish before scanning: two concurrent starts cannot both miss the other.
  // A Host that dies before launch leaves only a short reservation.
  const marker = `starting-${createHash('sha256').update(JSON.stringify([owner.home, spec.sessionId])).digest('hex')}`
  const reservation = join(dir, marker)
  writeFileSync(reservation, '', { mode: 0o600 })
  try {
    for (const item of readdirSync(root, { withFileTypes: true })) {
      if (!item.isDirectory()) continue
      const name = item.name
      const other = join(root, name)
      if (other === dir) continue
      const stamp = statSync(join(other, marker), { throwIfNoEntry: false })
      const info = readKeeperInfo(other)
      if (info === undefined) {
        if (stamp && Date.now() - stamp.mtimeMs < KEEPER_ATTACH_TIMEOUT_MS) throw new Error('dsh-claude: keeper already starting for this session')
        continue
      }
      if (info.exit !== null || info.sessionId !== spec.sessionId || !keeperAlive(info)) continue
      const status = info.owner === undefined ? 'unknown' : keeperOwnership(info.owner, owner)
      if (status === 'foreign') continue
      if (info.claudePid !== undefined && !alive(info.claudePid)) continue
      if (status !== 'busy' && (info.endedBy != null || ending.has(other))) continue
      const owned = status === 'busy' || (status === 'ours' && info.attached === true)
      if (!owned && (status === 'unknown' || !hasAdoptRecord(other))) {
        const warning = `dsh-claude: keeper ${name} has no verified owner or recovery record. Starting a new Claude without disturbing it.`
        launch.log?.(warning)
        keeperTrace(warning, root)
        continue
      }
      throw new Error('dsh-claude: a keeper already runs Claude for this session')
    }
  } catch (error) {
    rmSync(reservation, { force: true })
    rmdirSync(dir)
    throw error
  }
  const launchLog = openSync(join(dir, 'launch.log'), 'a', 0o600)
  let child: ChildProcess | undefined
  try {
    writeKeeperSpec(dir, { ...spec, owner, orphanMs: launch.orphanMs ?? KEEPER_ORPHAN_MS })
    child = spawnChild(argv[0]!, argv.slice(1), {
      cwd: dir,
      detached: true,
      stdio: ['ignore', launchLog, launchLog],
      env: { PATH: process.env.PATH ?? '/usr/local/bin:/usr/bin:/bin', HOME: process.env.HOME ?? '/root' },
    })
    child.on('error', error => { launch.log?.(`dsh-claude: keeper ${id} did not start: ${error.message}`) })
    child.unref()
  } catch (error) {
    rmSync(reservation, { force: true })
    dropKeeperSpec(dir)
    throw error
  } finally {
    closeSync(launchLog)
  }
  const connection = attachKeeper(keeperSocketPath(dir, {}), launch.attachTimeoutMs ?? KEEPER_ATTACH_TIMEOUT_MS, dir).then(
    bound => {
      const cgroup = processCgroup(bound.hello.pid)
      if (cgroup !== undefined) {
        const outside = !cgroup.includes('dsh.service')
        launch.log?.(`dsh-claude: keeper ${id} pid ${String(bound.hello.pid)} ${scope ? 'in its own scope' : 'without a scope'}; ${outside ? 'outside' : 'inside'} dsh.service (${cgroup})`)
      }
      return bound
    },
    (error: unknown) => {
      // A keeper that starts late already runs Claude; nothing could reach it.
      stopUnattached(id, scope, child, launch.log)
      dropKeeperSpec(dir)
      const tail = errorLine(join(dir, 'launch.log'))
      throw new Error(`${error instanceof Error ? error.message : String(error)}${tail === '' ? '' : `; launch: ${tail}`}`)
    },
  ).finally(() => { rmSync(reservation, { force: true }) })
  return { dir, connection }
}

/** Attach to a keeper that is already running (after a Host restart). */
export function attachRunningKeeper(dir: string, timeoutMs = KEEPER_ATTACH_TIMEOUT_MS): { readonly dir: string; readonly connection: Promise<KeeperConnection> } {
  return { dir, connection: attachKeeper(keeperSocketPath(dir, {}), timeoutMs, dir) }
}

/** What an unloading Host leaves for the next one, in the keeper's directory. */
export interface KeeperAdoptRecord {
  /** The DSH session. */
  readonly sessionId: string
  readonly model: string
  readonly thinkingMode?: string
  /** A turn was running or a prompt was unanswered at the unload. */
  readonly midTurn: boolean
  /** Prompt ids whose result the reattached turn may close on. */
  readonly promptUuids: readonly string[]
  /** The current turn's queued frames, before a crash. Verify these against the keeper's receipts. */
  readonly verifyPrompts?: readonly string[]
  /** The Claude session (SDK session id) this kept process runs, once its
   *  CLI reported one. The ids below are bound to it. */
  readonly claudeSessionId?: string
  /** DSH messages the Claude session `claudeSessionId` holds: the CLI started
   *  the turn of each, or answered it (see supervisor #acknowledge). Absent
   *  in a record of a plugin before 2026-12-13. */
  readonly messageIds?: readonly string[]
  /** DSH messages written into this process whose turn the CLI had not
   *  started yet, by CLI prompt uuid. The kept process still holds them. */
  readonly pendingIds?: ReadonlyArray<{ readonly uuid: string; readonly ids: readonly string[] }>
}

const strings = (value: unknown): boolean => Array.isArray(value) && value.every(item => typeof item === 'string')

const ADOPT_FILE = 'adopt.json'
const RECOVERY_FILE = 'recovery.json'

export function writeAdoptRecord(dir: string, record: KeeperAdoptRecord, recovery = false): void {
  const path = join(dir, recovery ? RECOVERY_FILE : ADOPT_FILE)
  const temporary = `${path}.${String(process.pid)}.tmp`
  writeFileSync(temporary, JSON.stringify(record), { mode: 0o600 })
  renameSync(temporary, path)
}

/** A normal handoff takes precedence. Never treat a legacy socket as a crash record. */
function handoffFile(dir: string, info: KeeperInfo): string | undefined {
  if (info.endedBy != null || ending.has(dir)) return
  if (info.owner !== undefined) {
    const status = keeperOwnership(info.owner, keeperHost())
    // An unsuccessful write at detach can leave the attached flag set.
    if (status !== 'gone' && (status !== 'ours' || info.attached)) return
  }
  const handoff = join(dir, ADOPT_FILE)
  if (existsSync(handoff)) return handoff
  if (info.owner !== undefined) return join(dir, RECOVERY_FILE)
}

export function hasAdoptRecord(dir: string): boolean {
  const info = readKeeperInfo(dir)
  if (!info) return existsSync(join(dir, ADOPT_FILE))
  const file = handoffFile(dir, info)
  return file !== undefined && existsSync(file)
}

export function removeAdoptRecord(dir: string): void {
  rmSync(join(dir, ADOPT_FILE), { force: true })
}

function isAdoptRecord(value: unknown): value is KeeperAdoptRecord {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return typeof record.sessionId === 'string' && typeof record.model === 'string' && typeof record.midTurn === 'boolean'
    && Array.isArray(record.promptUuids) && record.promptUuids.every(uuid => typeof uuid === 'string')
    && (record.thinkingMode === undefined || typeof record.thinkingMode === 'string')
    && (record.claudeSessionId === undefined || typeof record.claudeSessionId === 'string')
    && (record.messageIds === undefined || strings(record.messageIds))
    && (record.verifyPrompts === undefined || strings(record.verifyPrompts))
    && (record.pendingIds === undefined || (Array.isArray(record.pendingIds) && record.pendingIds.every(pending => (
      typeof pending === 'object' && pending !== null && typeof (pending as { uuid?: unknown }).uuid === 'string' && strings((pending as { ids?: unknown }).ids)
    ))))
}

// A local eviction can start the next admission before the keeper processes the kill.
const ending = new Set<string>()

function keeperAlive(info: KeeperInfo): boolean {
  if (!alive(info.pid)) return false
  if (!info.keeperStart) return true
  const start = processStart(info.pid)
  return start === null || start === info.keeperStart
}

function alive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM: it exists, under another user.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Keepers an unloaded Host left running for this one, newest first. A keeper
 *  whose Claude has exited, or that left no record, is not listed: the first
 *  ends on its own, the second at its orphan limit. */
/** One line of the adoption trace, `adoption.log` in the keeper root. The
 *  plugin logger reaches no file on this Host, and a failed adoption must
 *  be explainable afterwards. Best effort: a write error is ignored. */
export function keeperTrace(message: string, root = defaultKeeperRoot()): void {
  // Test runs use temporary keeper roots; keep them out of the real trace.
  if (process.env.VITEST !== undefined) return
  try {
    appendFileSync(join(root, 'adoption.log'), `${new Date().toISOString()} ${message}\n`)
  } catch {
    // The trace never breaks adoption.
  }
}

export function detachedKeepers(root = defaultKeeperRoot()): Array<{
  readonly dir: string
  readonly record: KeeperAdoptRecord
  readonly startedAt: number
  /** When the unloading Host wrote the record (its mtime): what the DSH
   *  session held before it was there before the restart. */
  readonly writtenAt: number
}> {
  let names: string[]
  try {
    names = readdirSync(root)
  } catch {
    return []
  }
  const found: Array<{ dir: string; record: KeeperAdoptRecord; startedAt: number; writtenAt: number }> = []
  for (const name of names) {
    const dir = join(root, name)
    const info = readKeeperInfo(dir)
    if (info === undefined || info.exit !== null || !keeperAlive(info)) continue
    if (info.claudePid !== undefined && !alive(info.claudePid)) continue
    const file = handoffFile(dir, info)
    if (file === undefined) continue
    let record: unknown
    let writtenAt: number
    try {
      record = JSON.parse(readFileSync(file, 'utf8'))
      writtenAt = statSync(file).mtimeMs
    } catch {
      continue
    }
    if (isAdoptRecord(record) && info.sessionId === record.sessionId) found.push({ dir, record, startedAt: info.startedAt, writtenAt })
  }
  // Newest first: when one session left two keepers (a second CLI started
  // before adoption), the newer holds its latest state; the older ends at
  // its orphan limit.
  return found.sort((left, right) => right.startedAt - left.startedAt)
}

/** Adopt records of keepers whose Claude has exited (or whose keeper is
 *  gone) before any Host adopted them. Nothing can adopt these; what their
 *  Claude acknowledged is still in its Claude session's transcript. */
export function endedKeeperRecords(root = defaultKeeperRoot()): Array<{ readonly dir: string; readonly record: KeeperAdoptRecord }> {
  let names: string[]
  try {
    names = readdirSync(root)
  } catch {
    return []
  }
  const found: Array<{ dir: string; record: KeeperAdoptRecord }> = []
  for (const name of names) {
    const dir = join(root, name)
    const info = readKeeperInfo(dir)
    if (info === undefined || (info.exit === null && keeperAlive(info) && (info.claudePid === undefined || alive(info.claudePid)))) continue
    if (info.owner !== undefined && info.owner.home !== keeperHost().home) continue
    let record: unknown
    try {
      record = JSON.parse(readFileSync(join(dir, ADOPT_FILE), 'utf8'))
    } catch {
      continue
    }
    if (isAdoptRecord(record)) found.push({ dir, record })
  }
  return found
}

/** What the instances of the plugin in one Host process share. A reload runs
 *  the next instance from new modules, so it is not module state. */
interface KeptClaudes {
  /** Loaded instances that take back a Claude left in a keeper. */
  instances: number
  /** The directories of the keepers that instances of this process left, or
   *  that an earlier run of this Host left for them. */
  readonly left: Set<string>
}

const KEPT_CLAUDES = Symbol.for('dsh-claude.kept-claudes')

function keptClaudes(): KeptClaudes {
  const holder = globalThis as { [KEPT_CLAUDES]?: KeptClaudes }
  return holder[KEPT_CLAUDES] ??= { instances: 0, left: new Set() }
}

/** Counts a keeper that an earlier run of this Host left as one of this
 *  process: if the plugin is gone before it takes the keeper back, its Claude
 *  ends as one that this process left. */
export function claimKeeper(dir: string): void {
  keptClaudes().left.add(dir)
}

/** A reload or a changed setting stops the plugin and starts it again within
 *  this time. The longest measured gap, restarts of the Host included, was 38 s. */
const RELOAD_GRACE_MS = 60_000
/** An operation of DSH's plugin manager settles after the plugins that it
 *  starts have started, and an update starts its next operation at once. */
const OPERATION_GRACE_MS = 10_000

/** The part of the Host's root context that {@link holdKeptClaudes} needs. */
export interface PluginOperations {
  on(event: 'plugin-manager/operation', listener: (operation: { readonly id: string; readonly phase: 'started' | 'settled' | 'unknown' }) => void): () => void
}

/**
 * Counts this instance as one that takes back kept Claudes, until its unload
 * calls the returned function.
 *
 * An unload leaves Claude running for the next instance. When the plugin was
 * removed or switched off, the Host process goes on and no instance comes:
 * Claude Code would stay with no page to stop it. So the unload looks again
 * later, and ends what is left when no instance is loaded then.
 *
 * An update removes the plugin before it downloads the new version, which has
 * no time limit. So nothing ends while the plugin manager runs an operation.
 * DSH before 0.2.2 announces no operations, and has no such update.
 * @param host - the root context, which outlives the plugin's own.
 */
export function holdKeptClaudes(host: PluginOperations): () => void {
  const kept = keptClaudes()
  const running = new Set<string>()
  let graceMs: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  const wait = (): void => {
    clearTimeout(timer)
    if (graceMs === undefined || running.size > 0) return
    timer = setTimeout(() => {
      stopListening()
      if (kept.instances === 0) endLeftClaudes(kept.left)
    }, graceMs)
    // A Host that exits leaves Claude to the next one.
    timer.unref()
  }
  const stopListening = host.on('plugin-manager/operation', ({ id, phase }) => {
    if (phase === 'started') running.add(id)
    else running.delete(id)
    wait()
  })
  kept.instances += 1
  return () => {
    kept.instances -= 1
    graceMs = running.size > 0 ? OPERATION_GRACE_MS : RELOAD_GRACE_MS
    wait()
  }
}

/** Ends the Claude of each of these keepers, except where a Host took it over
 *  since (its adopt record is gone). The records stay: an instance that is
 *  installed later reads what these Claudes had received. */
function endLeftClaudes(left: Set<string>): void {
  for (const { dir } of detachedKeepers()) {
    if (!left.has(dir)) continue
    keeperTrace(`${dir}: ended, the plugin was removed or switched off`)
    attachRunningKeeper(dir).connection.then(connection => {
      connection.kill()
      connection.close()
    }, (error: unknown) => { keeperTrace(`${dir}: could not be ended: ${error instanceof Error ? error.message : String(error)}`) })
  }
  left.clear()
}

/** Line types the SDK's Query.readMessages handles itself and never yields
 *  (claude-agent-sdk 0.3.247). A line it cannot parse is not yielded either. */
const SDK_INTERNAL_TYPES = new Set(['control_response', 'control_request', 'control_cancel_request', 'keep_alive', 'transcript_mirror'])

/** What a stdout line means for acknowledging it: whether the SDK yields
 *  it as a message, the id of a control request it must answer, or the id
 *  of a request Claude cancelled. */
function lineKind(line: string): { yields: boolean; awaits?: string; cancels?: string; answers?: string } {
  let value: unknown
  try {
    value = JSON.parse(line)
  } catch {
    return { yields: false }
  }
  if (typeof value !== 'object' || value === null) return { yields: false }
  const record = value as { type?: unknown; request_id?: unknown }
  const id = typeof record.request_id === 'string' ? record.request_id : undefined
  if (record.type === 'control_response' && 'response' in value) {
    const response = value.response
    if (response && typeof response === 'object' && 'request_id' in response && typeof response.request_id === 'string') {
      return { yields: false, answers: response.request_id }
    }
  }
  if (record.type === 'control_request' && id !== undefined) return { yields: false, awaits: id }
  if (record.type === 'control_cancel_request' && id !== undefined) return { yields: false, cancels: id }
  return { yields: !SDK_INTERNAL_TYPES.has(String(record.type)) }
}

/** The request ids of the control responses in what the SDK wrote to stdin. */
function answeredRequestIds(text: string): string[] {
  const ids: string[] = []
  for (const line of text.split('\n')) {
    if (!line.includes('control_response')) continue
    try {
      const value = JSON.parse(line) as { type?: unknown; response?: { request_id?: unknown } }
      if (value.type === 'control_response' && typeof value.response?.request_id === 'string') ids.push(value.response.request_id)
    } catch {
      // Not a whole JSON line: nothing to learn from it.
    }
  }
  return ids
}

/** A directory with no keeper record this long after it was made is a start
 *  that failed before the keeper ran. */
const UNSTARTED_KEEPER_MS = 10 * 60_000

/** Delete the directories of keepers that have exited: their record, log and
 *  adopt record are of no use once the process is gone. A directory whose
 *  keeper still runs is kept, and so is a new one whose keeper may still be
 *  starting. Returns how many were deleted. */
export function pruneKeeperDirs(root = defaultKeeperRoot(), now = Date.now()): number {
  let names: string[]
  try {
    // The same check as a start: never delete under a root another user
    // made or can write to, or one that is a link.
    assertPrivateDir(root)
    names = readdirSync(root)
  } catch {
    return 0
  }
  let removed = 0
  for (const name of names) {
    const dir = join(root, name)
    try {
      if (!lstatSync(dir).isDirectory()) continue
      const info = readKeeperInfo(dir)
      const gone = info === undefined
        ? now - lstatSync(dir).mtimeMs > UNSTARTED_KEEPER_MS
        : !keeperAlive(info)
      if (!gone) continue
      rmSync(dir, { recursive: true, force: true })
      removed += 1
    } catch {
      // Another Host pruned it first, or it is not ours to read: leave it.
    }
  }
  return removed
}

/** End a keeper the plugin never reached: its whole scope where it has one
 *  (Claude included), else the keeper itself, whose exit closes Claude's stdin. */
function stopUnattached(id: string, scope: boolean, child: ChildProcess | undefined, log: KeeperLaunch['log']): void {
  try {
    if (scope) {
      spawnChild('systemctl', ['stop', '--no-block', `dshc-keeper-${id}.scope`], { stdio: 'ignore' })
        .on('error', error => { log?.(`dsh-claude: keeper ${id} could not be stopped: ${error.message}`) })
        .unref()
    } else {
      // Through the ChildProcess, not its pid: it sends nothing once the
      // keeper has exited and its pid may belong to another process.
      child?.kill('SIGKILL')
    }
  } catch {
    // Already gone.
  }
}

/** The keeper root holds sockets and Claude's environment: it must be this
 *  user's own directory, closed to others, and not a link. */
function assertPrivateDir(path: string): void {
  const stat = lstatSync(path)
  const uid = process.getuid?.()
  if (!stat.isDirectory() || (uid !== undefined && stat.uid !== uid) || (process.platform !== 'win32' && (stat.mode & 0o077) !== 0)) {
    throw new Error(`dsh-claude: keeper root ${path} is not a private directory of this user`)
  }
}

/** The line that names the failure: Node prints a stack and its version
 *  after the error, systemd-run prints one line. */
function errorLine(path: string): string {
  try {
    const lines = readFileSync(path, 'utf8').trim().split('\n')
    return [...lines].reverse().find(line => /error|fail/i.test(line)) ?? lines.at(-1) ?? ''
  } catch {
    return ''
  }
}

const SIGNALS = new Set(Object.keys(constants.signals))

/** The Claude process behind a keeper, in the shape the SDK and the supervisor read. */
export class KeeperClaudeProcess extends EventEmitter implements ClaudeProcess {
  readonly stdin: Writable
  readonly stdout = new PassThrough()
  readonly dir: string
  readonly #connection: Promise<KeeperConnection>
  #killed = false
  #detached = false
  #exited = false
  #exitCode: number | null = null
  #signalCode: NodeJS.Signals | null = null
  #stderr = ''
  readonly #exitWaiters = new Set<() => void>()
  /** Stdout lines written but not acknowledged, in order. `yields`: the SDK
   *  passes the line to the plugin as a message; other lines (control traffic)
   *  it answers itself, so nothing will report them consumed. */
  readonly #unconsumed: Array<{ readonly n: number; readonly yields: boolean; readonly awaits?: string }> = []
  /** Control requests from Claude the SDK has answered (or Claude cancelled). */
  readonly #answered = new Set<string>()
  #ack: ((n: number) => void) | undefined

  // Keep the correlation key until the reply. Never expose it to the supervisor.
  #initialize: { id: string; sent: number } | { sent: number; received: number } | undefined

  get initializeSpan(): { readonly sent: number; readonly received: number } | undefined {
    const span = this.#initialize
    return span && 'received' in span ? span : undefined
  }

  #initializeId(text: string): string | undefined {
    if (this.#initialize || !text.includes('initialize')) return
    for (const line of text.split('\n')) {
      if (!line.includes('initialize')) continue
      let value: unknown
      try {
        value = JSON.parse(line)
      } catch {
        // Forward incomplete frames without timing them.
        continue
      }
      if (!value || typeof value !== 'object' || !('type' in value) || value.type !== 'control_request'
        || !('request_id' in value) || typeof value.request_id !== 'string' || !('request' in value)) continue
      const request = value.request
      if (request && typeof request === 'object' && 'subtype' in request && request.subtype === 'initialize') return value.request_id
    }
  }

  #prompt: { uuid: string; timing: PromptWriteTiming; submitted: number } | undefined

  measurePrompt(uuid: string, timing: PromptWriteTiming, submitted: number): void {
    this.#prompt = { uuid, timing, submitted }
  }

  #matchPrompt(text: string): { timing: PromptWriteTiming; submitted: number } | undefined {
    const pending = this.#prompt
    if (!pending || !text.includes(pending.uuid)) return
    for (const line of text.split('\n')) {
      if (!line.includes(pending.uuid)) continue
      let frame: { type?: unknown; uuid?: unknown } | null
      try {
        frame = JSON.parse(line)
      } catch {
        // A partial SDK frame still goes through unchanged, without a timing sample.
        continue
      }
      if (frame?.type !== 'user' || frame.uuid !== pending.uuid) continue
      this.#prompt = undefined
      return pending
    }
  }

  constructor(started: { readonly dir: string; readonly connection: Promise<KeeperConnection> }, signal?: AbortSignal) {
    super()
    this.dir = started.dir
    this.#connection = started.connection
    // The SDK writes before the keeper answers; each write waits for the attach.
    this.stdin = new Writable({
      write: (chunk: Buffer | string, _encoding, done) => {
        this.#connection.then(connection => {
          const text = chunk.toString()
          const sample = this.#matchPrompt(text)
          const id = this.#initializeId(text)
          const initializing = id === undefined ? undefined : { id, sent: performance.now() }
          const elapsed = sample ? performance.now() - sample.submitted : undefined
          if (!connection.write(text, sample ? ms => { sample.timing.keeperWriteMs = ms } : undefined)) {
            done(new Error('dsh-claude: the keeper connection is closed'))
            return
          }
          if (initializing) this.#initialize = initializing
          if (sample && elapsed !== undefined) sample.timing.sdkWriteMs = elapsed
          for (const id of answeredRequestIds(text)) this.#answered.add(id)
          this.#settle(false)
          done()
        }, (error: unknown) => { done(error instanceof Error ? error : new Error(String(error))) })
      },
      // The SDK closes stdin to end the CLI; the keeper has no half-close, so
      // this ends Claude the way a Host-owned process ended.
      final: done => {
        if (!this.#detached) this.kill('SIGTERM')
        done()
      },
    })
    // A write that fails after the exit is already reported through 'exit'.
    this.stdin.on('error', () => {})
    started.connection.then(connection => {
      this.#ack = n => { connection.ack(n) }
      // A line is acknowledged only once the plugin has handled its message:
      // a Host that unloads before that leaves it for the next one to replay.
      connection.onOut((line, n) => {
        const init = this.#initialize
        const received = init && 'id' in init ? performance.now() : undefined
        this.stdout.write(`${line}\n`)
        const kind = lineKind(line)
        if (received !== undefined && init && 'id' in init && kind.answers === init.id) {
          this.#initialize = { sent: init.sent, received }
        }
        if (kind.cancels !== undefined) this.#answered.add(kind.cancels)
        this.#unconsumed.push({ n, yields: kind.yields, ...(kind.awaits === undefined ? {} : { awaits: kind.awaits }) })
        this.#settle(false)
      })
      connection.onErr(line => {
        this.#stderr = `${this.#stderr}${line}\n`.slice(-STDERR_TAIL_CHARS)
      })
      connection.onExit((code, signalName) => { this.#finish(code, signalName) })
    }, (error: unknown) => {
      this.#stderr = error instanceof Error ? error.message : String(error)
      // An unheard 'error' throws; the exit below carries the failure anyway.
      if (this.listenerCount('error') > 0) this.emit('error', error instanceof Error ? error : new Error(String(error)))
      this.#finish(-1, null)
    })
    if (signal !== undefined) {
      if (signal.aborted) this.kill('SIGTERM')
      else signal.addEventListener('abort', () => { this.kill('SIGTERM') }, { once: true })
    }
  }

  #forwarded: ReadonlySet<string> | undefined

  /** Only the winner of the keeper's hello can consume a handoff. */
  async claimed(): Promise<void> {
    const { forwarded } = (await this.#connection).hello
    if (forwarded !== undefined) this.#forwarded = new Set(forwarded)
  }

  confirmed(record: KeeperAdoptRecord): KeeperAdoptRecord {
    const forwarded = this.#forwarded
    if (forwarded === undefined || !record.verifyPrompts?.length) return record
    const missing = new Set(record.verifyPrompts.filter(uuid => !forwarded.has(uuid)))
    if (missing.size === 0) return record
    return {
      ...record,
      midTurn: record.midTurn && record.verifyPrompts.some(uuid => forwarded.has(uuid)),
      promptUuids: record.promptUuids.filter(uuid => !missing.has(uuid)),
      pendingIds: (record.pendingIds ?? []).filter(item => !missing.has(item.uuid)),
    }
  }

  forgetReceipts(): void {
    void this.#connection.then(connection => { connection.idle?.() }, () => {})
  }

  /** Leave the proxy Claude started with, null for none, for a later Host. */
  rememberProxy(proxy: string | null): void {
    void this.#connection.then(connection => { connection.rememberProxy(proxy) }, () => {})
  }

  /** What an earlier Host left with {@link rememberProxy}, or undefined. */
  startProxy(): Promise<string | null | undefined> {
    return this.#connection.then(connection => connection.hello.proxy, () => undefined)
  }

  /** Called by the supervisor after it handled one SDK message. */
  consumed(): void {
    this.#settle(true)
  }

  #settle(oneMessage: boolean): void {
    if (this.#detached) return
    let through: number | undefined
    let take = oneMessage
    while (this.#unconsumed.length > 0) {
      const head = this.#unconsumed[0]!
      if (head.yields) {
        if (!take) break
        take = false
      }
      // A permission prompt or tool call from Claude still waiting for its
      // answer: kept, so the next Host gets it again if this one unloads.
      if (head.awaits !== undefined) {
        if (!this.#answered.has(head.awaits)) break
        this.#answered.delete(head.awaits)
      }
      this.#unconsumed.shift()
      through = head.n
    }
    if (through !== undefined) this.#ack?.(through)
  }

  #finish(code: number | null, signalName: string | null): void {
    if (this.#exited) return
    this.#exited = true
    ending.delete(this.dir)
    this.#signalCode = signalName !== null && SIGNALS.has(signalName) ? signalName as NodeJS.Signals : null
    // `socket-closed`: the keeper went away without an exit, so Claude's fate is unknown.
    this.#exitCode = code ?? (this.#signalCode === null ? -1 : null)
    this.stdout.end()
    this.emit('exit', this.#exitCode, this.#signalCode)
    for (const resolve of this.#exitWaiters) resolve()
    this.#exitWaiters.clear()
    void this.#connection.then(connection => { connection.close() }, () => {})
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

  /** Leave Claude running and close the connection (a Host that unloads).
   *  Every later kill, stdin close or abort is ignored; the socket close then
   *  reports the exit as `socket-closed`. */
  detach(): void {
    if (this.#exited) return
    this.#detached = true
    keptClaudes().left.add(this.dir)
    void this.#connection.then(connection => { connection.close() }, () => {})
  }

  get detached(): boolean {
    return this.#detached
  }

  kill(signal: NodeJS.Signals): boolean {
    if (this.#exited || this.#detached) return false
    this.#killed = true
    void this.#connection.then(connection => {
      if (this.#exited) return
      ending.add(this.dir)
      connection.kill(signal === 'SIGKILL')
    }, () => {})
    return true
  }

  waitForExit(signal: AbortSignal): Promise<void> {
    if (this.#exited) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const done = (): void => {
        signal.removeEventListener('abort', aborted)
        resolve()
      }
      const aborted = (): void => {
        this.#exitWaiters.delete(done)
        reject(signal.reason instanceof Error ? signal.reason : new Error('aborted'))
      }
      if (signal.aborted) {
        aborted()
        return
      }
      this.#exitWaiters.add(done)
      signal.addEventListener('abort', aborted, { once: true })
    })
  }

  stderrTail(): string {
    return this.#stderr
  }
}
