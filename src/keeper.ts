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
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Socket } from 'node:net'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

/** Lines kept per queue while unacknowledged or detached; the oldest go first. */
export const KEEPER_BUFFER_LINES = 20_000
/** `sun_path` is 108 bytes on Linux and 104 elsewhere, terminator included. */
export const KEEPER_SOCKET_PATH_MAX = process.platform === 'linux' ? 107 : 103
/** How long the keeper stays up after Claude exits, so a client can read the exit. */
const EXIT_LINGER_MS = 3_000
/** SIGTERM to SIGKILL, on a kill message and at the orphan end. */
const KILL_ESCALATION_MS = 5_000

export interface KeeperOwner {
  readonly pid: number
  readonly start: string | null
  readonly home: string
}

/** Linux stat field 22, in ticks since boot. The command can contain spaces and parentheses. */
export function processStart(pid: number): string | null {
  try {
    const stat = readFileSync(`/proc/${String(pid)}/stat`, 'utf8')
    return stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19] ?? null
  } catch {
    return null
  }
}

/** Whether `pid` still runs. An ended process that its parent has not collected
 *  keeps its PID and its start time: in a container without an init process
 *  that is each process whose parent ended, and it stays until the container ends. */
export function processRuns(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
  } catch (error) {
    // EPERM: it exists, under another user.
    if ((error as NodeJS.ErrnoException).code !== 'EPERM') return false
  }
  try {
    const stat = readFileSync(`/proc/${String(pid)}/stat`, 'utf8')
    if (!['Z', 'X'].includes(stat.charAt(stat.lastIndexOf(')') + 2))) return true
    // Only its first thread ended when others are left.
    return readdirSync(`/proc/${String(pid)}/task`).length > 1
  } catch {
    return true
  }
}

/** A missing start time cannot prove that a live PID changed hands. */
export function keeperOwnership(owner: KeeperOwner, host: KeeperOwner): 'ours' | 'gone' | 'busy' | 'unknown' | 'foreign' {
  if (owner.home !== host.home) return 'foreign'
  if (!Number.isSafeInteger(owner.pid) || owner.pid <= 0) return 'unknown'
  if (owner.pid === host.pid && owner.start === host.start) return 'ours'
  if (!processRuns(owner.pid)) return 'gone'
  const start = processStart(owner.pid)
  if (!owner.start || !start) return 'unknown'
  return owner.start === start ? 'busy' : 'gone'
}

export interface KeeperSpec {
  readonly command: string
  readonly args: readonly string[]
  readonly cwd: string
  readonly env: Readonly<Record<string, string>>
  readonly sessionId: string
  readonly owner?: KeeperOwner
  /** End after this much silence or three such intervals without a Host. */
  readonly orphanMs?: number
  /** Socket path; absent means `<dir>/keeper.sock`. */
  readonly sock?: string
}

/** What `keeper.json` records, for the boot that finds this keeper. */
export interface KeeperInfo {
  readonly owner?: KeeperOwner
  readonly attached?: boolean
  readonly keeperStart?: string | null
  readonly pid: number
  readonly claudePid: number | undefined
  readonly sessionId: string
  /** Fixed at start; a record rewritten at exit must not look newer than a live keeper. */
  readonly startedAt: number
  readonly exit: { readonly code: number | null; readonly signal: string | null } | null
  readonly endedBy: 'client' | 'child' | 'keeper-crash' | 'orphan' | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isKeeperSpec(value: unknown): value is KeeperSpec {
  return isRecord(value) && typeof value.command === 'string' && Array.isArray(value.args)
    && typeof value.cwd === 'string' && isRecord(value.env) && typeof value.sessionId === 'string'
}

/** The keeper body, run in the directory the plugin prepared. Exits 78 when
 *  the socket path is too long or cannot be bound. */
export function runKeeper(dir: string): void {
  const specPath = join(dir, 'spec.json')
  const parsed: unknown = JSON.parse(readFileSync(specPath, 'utf8'))
  // The spec carries Claude's environment (gateway keys); it is read once.
  unlinkSync(specPath)
  if (!isKeeperSpec(parsed)) throw new TypeError('spec.json is not a keeper spec')
  const spec = parsed
  const sockPath = spec.sock ?? join(dir, 'keeper.sock')
  const infoPath = join(dir, 'keeper.json')
  const logPath = join(dir, 'keeper.log')
  const log = (line: string): void => {
    try {
      appendFileSync(logPath, `${new Date().toISOString()} ${line}\n`)
    } catch {
      // Diagnostics only: a failed append must not end the keeper.
    }
  }
  // A path past sun_path fails as EADDRINUSE or EINVAL, which reads as "the
  // keeper did not answer". Refuse before Claude starts, with the reason logged.
  if (Buffer.byteLength(sockPath) > KEEPER_SOCKET_PATH_MAX) {
    log(`socket path is ${String(Buffer.byteLength(sockPath))} bytes, over ${String(KEEPER_SOCKET_PATH_MAX)}: ${sockPath}`)
    process.exit(78)
  }
  if (existsSync(sockPath)) unlinkSync(sockPath)
  // The service that started it may hang up or send SIGTERM in its own stop;
  // only a kill message from the plugin ends Claude.
  process.on('SIGHUP', () => {})
  process.on('SIGTERM', () => {})

  let endedBy: KeeperInfo['endedBy'] = null
  let exit: { code: number | null; signal: string | null } | undefined
  const startedAt = Date.now()
  const keeperStart = processStart(process.pid)

  // A keeper that dies leaves Claude with pipes nobody can reach, so it stays
  // up while Claude runs (oh-my-claude: an ECONNRESET from a socket the Host
  // dropped mid-restart once killed the keeper and then a healthy Claude).
  process.on('uncaughtException', error => {
    log(`uncaughtException: ${error.stack ?? String(error)}`)
    if (exit !== undefined) {
      endedBy = 'keeper-crash'
      writeInfo()
      process.exit(70)
    }
  })
  process.on('unhandledRejection', reason => {
    log(`unhandledRejection: ${reason instanceof Error ? reason.stack ?? reason.message : String(reason)}`)
  })

  const child = spawn(spec.command, [...spec.args], { cwd: spec.cwd, env: { ...spec.env }, stdio: ['pipe', 'pipe', 'pipe'] })
  let client: Socket | undefined
  /** Stdout lines sent or waiting, not acknowledged yet, by number, in order. */
  const unacked = new Map<number, string>()
  // A Host can die between recording a prompt and sending its SDK frame.
  // Keep only the IDs that reached this child's stdin since the last idle record.
  const forwarded = new Set<string>()
  /** stderr and exit messages waiting while nobody is attached. */
  const buffer: string[] = []
  let lastOut = 0
  /** The proxy Claude started with, null for none, as the Host that started it
   *  says, for the region check of a later Host (region-gate.ts). It can hold a
   *  password, so it stays in memory and goes out in the hello only. */
  let proxy: string | null | undefined
  let dropped = 0
  let orphanTimer: ReturnType<typeof setTimeout> | undefined
  let orphanDeadline: ReturnType<typeof setTimeout> | undefined
  const clearOrphan = (): void => {
    clearTimeout(orphanTimer)
    clearTimeout(orphanDeadline)
    orphanTimer = orphanDeadline = undefined
  }
  const attached = (): boolean => client !== undefined && !client.destroyed

  let owner = spec.owner
  function writeInfo(): void {
    const info: KeeperInfo = {
      pid: process.pid, keeperStart, claudePid: child.pid, sessionId: spec.sessionId, startedAt, exit: exit ?? null, endedBy,
      ...(owner === undefined ? {} : { owner }), attached: attached(),
    }
    try {
      writeFileSync(`${infoPath}.tmp`, JSON.stringify(info), { mode: 0o600 })
      renameSync(`${infoPath}.tmp`, infoPath)
    } catch (error) {
      // A full disk cannot prevent hello, exit delivery or signal escalation.
      log(`cannot write keeper info: ${String((error as NodeJS.ErrnoException).code)}`)
    }
  }

  const escalate = (): void => {
    child.kill('SIGTERM')
    setTimeout(() => {
      if (exit === undefined) {
        log('no exit after SIGTERM, SIGKILL')
        child.kill('SIGKILL')
      }
    }, KILL_ESCALATION_MS).unref()
  }

  const endOrphan = (reason: string): void => {
    if (attached() || exit !== undefined || endedBy !== null) return
    clearOrphan()
    log(`orphan: ${reason}, ending claude`)
    endedBy = 'orphan'
    child.stdin.end()
    setTimeout(() => {
      if (exit === undefined) escalate()
    }, KILL_ESCALATION_MS).unref()
    writeInfo()
  }
  const armOrphan = (): void => {
    clearOrphan()
    if (spec.orphanMs !== undefined && spec.orphanMs > 0 && !attached() && exit === undefined && endedBy === null) {
      // Ten minutes of silence or thirty minutes without a Host, whichever comes first.
      orphanTimer = setTimeout(endOrphan, spec.orphanMs, 'no output')
      orphanDeadline = setTimeout(endOrphan, 3 * spec.orphanMs, 'reconnect deadline')
    }
  }

  const send = (message: object): void => {
    const line = `${JSON.stringify(message)}\n`
    if (attached()) {
      client!.write(line)
      return
    }
    if (buffer.length >= KEEPER_BUFFER_LINES) {
      buffer.shift()
      dropped += 1
    }
    buffer.push(line)
  }
  const sendOut = (text: string): void => {
    if (endedBy === 'client' || endedBy === 'orphan' || exit !== undefined) return
    lastOut += 1
    const line = `${JSON.stringify({ t: 'out', line: text, n: lastOut })}\n`
    if (attached()) client!.write(line)
    else orphanTimer?.refresh()
    if (unacked.size >= KEEPER_BUFFER_LINES) {
      const oldest = unacked.keys().next().value
      if (oldest !== undefined) unacked.delete(oldest)
      dropped += 1
    }
    unacked.set(lastOut, line)
  }
  const reportExit = (code: number | null, signal: string | null, why: string): void => {
    if (exit !== undefined) return
    exit = { code, signal }
    endedBy ??= 'child'
    clearOrphan()
    log(why)
    writeInfo()
    send({ t: 'exit', code, signal })
    setTimeout(() => process.exit(0), EXIT_LINGER_MS).unref()
  }

  // A binary that is not found emits 'error' and never 'close'.
  child.on('error', error => { reportExit(-1, null, `childSpawnError: ${error.message}`) })
  child.stdin.on('error', () => {})
  child.stdout.on('error', error => { log(`stdout error: ${error.message}`) })
  child.stderr.on('error', error => { log(`stderr error: ${error.message}`) })
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', sendOut)
  createInterface({ input: child.stderr, crlfDelay: Infinity }).on('line', line => { send({ t: 'err', line }) })
  // Release the session at exit. Drain the last result until close, but a
  // descendant that inherited a pipe cannot hold the keeper open forever.
  child.once('exit', (code, signal) => {
    endedBy ??= 'child'
    writeInfo()
    setTimeout(() => {
      if (exit === undefined) reportExit(code, signal, 'child exited with a pipe still open')
    }, EXIT_LINGER_MS).unref()
  })
  child.on('close', (code, signal) => { reportExit(code, signal, `childExit code=${String(code)} signal=${String(signal)}`) })

  log(`start pid=${String(process.pid)} claudePid=${String(child.pid)}`)
  writeInfo()
  armOrphan()

  const server = createServer(sock => {
    // Never join a partial frame from a lost connection to a new Host's input.
    let pendingInput = ''
    sock.on('error', () => {})
    const release = (): void => {
      if (client !== sock) return
      client = undefined
      log(`detach unacked=${String(unacked.size)} buffered=${String(buffer.length)}`)
      armOrphan()
      writeInfo()
    }
    sock.on('end', release)
    sock.on('close', release)
    const reader = createInterface({ input: sock, crlfDelay: Infinity })
    // readline passes socket errors on (ECONNRESET from a Host that died).
    reader.on('error', () => {})
    reader.on('line', raw => {
      let message: unknown
      try {
        message = JSON.parse(raw)
      } catch {
        return
      }
      if (!isRecord(message)) return
      if (client !== sock) {
        if (message.t !== 'hello' || sock.writableEnded) return
        const next = message.owner
        if (!isRecord(next) || typeof next.home !== 'string' || typeof next.pid !== 'number'
          || !(typeof next.start === 'string' || next.start === null)) {
          sock.end('{"t":"busy"}\n')
          return
        }
        // The keeper serializes claims. Recheck here: a scan can predate a
        // different Host's claim, even if that Host disconnected since then.
        const host = { pid: next.pid, home: next.home, start: next.start }
        const status = owner === undefined ? 'ours' : keeperOwnership(owner, host)
        // After exit, a late reader can collect the status before the first socket closes.
        // A Claude that exited by itself ('child') may still drain a pipe that a
        // descendant holds: its last lines and its status wait for this Host.
        const inUse = exit === undefined && (attached() || endedBy === 'client' || endedBy === 'orphan')
        if (inUse || (status !== 'ours' && status !== 'gone')) {
          sock.end('{"t":"busy"}\n')
          return
        }
        client = sock
        owner = host
        clearOrphan()
        writeInfo()
        log(`attach unacked=${String(unacked.size)} buffered=${String(buffer.length)} dropped=${String(dropped)}`)
      }
      if (message.t === 'hello') {
        sock.write(`${JSON.stringify({ t: 'hello', pid: process.pid, claudePid: child.pid, forwarded: [...forwarded], buffered: unacked.size + buffer.length, dropped, ...(proxy === undefined ? {} : { proxy }) })}\n`)
        if (dropped > 0) sock.write(`${JSON.stringify({ t: 'err', line: `keeper: ${String(dropped)} output lines dropped while detached` })}\n`)
        for (const line of unacked.values()) sock.write(line)
        for (const line of buffer) sock.write(line)
        buffer.length = 0
        dropped = 0
        if (exit !== undefined) sock.write(`${JSON.stringify({ t: 'exit', ...exit })}\n`)
      } else if (message.t === 'ack' && typeof message.n === 'number') {
        // Everything up to n is used: the client reads in order.
        if (client === sock) for (const n of [...unacked.keys()]) if (n <= message.n) unacked.delete(n)
      } else if (message.t === 'idle') {
        forwarded.clear()
      } else if (message.t === 'in' && typeof message.line === 'string') {
        if (exit === undefined && endedBy === null) {
          const frames = (pendingInput + message.line).split('\n')
          pendingInput = frames.pop()!
          for (const line of frames) {
            child.stdin.write(`${line}\n`)
            if (!line.includes('"uuid"')) continue
            try {
              const frame: unknown = JSON.parse(line)
              if (isRecord(frame) && frame.type === 'user' && typeof frame.uuid === 'string') forwarded.add(frame.uuid)
            } catch {
              // A non-JSON line has no SDK prompt ID.
            }
          }
          // A submission timestamp, not a receipt from the CLI. Never enqueue for replay.
          if (typeof message.probe === 'number' && Number.isSafeInteger(message.probe) && !sock.destroyed) {
            const atMs = Number(process.hrtime.bigint() / 1_000_000n)
            sock.write(`${JSON.stringify({ t: 'forwarded', probe: message.probe, atMs })}\n`)
          }
        }
      } else if (message.t === 'proxy' && (typeof message.proxy === 'string' || message.proxy === null)) {
        proxy = message.proxy
      } else if (message.t === 'kill') {
        log('kill')
        if (exit === undefined) {
          endedBy = 'client'
          if (message.atOnce === true) child.kill('SIGKILL')
          else escalate()
          writeInfo()
        }
      }
    })
  })
  server.on('error', error => {
    log(`server error: ${error.message}`)
    // With no socket nothing can ever reach Claude.
    if (!server.listening) {
      log(`cannot listen on ${sockPath}; ending claude`)
      child.kill('SIGTERM')
      process.exit(78)
    }
  })
  server.listen(sockPath)
  process.on('exit', code => {
    log(`exit code=${String(code)} claudeExit=${JSON.stringify(exit ?? null)} endedBy=${String(endedBy)}`)
    try {
      unlinkSync(sockPath)
    } catch {
      // Already gone.
    }
  })
}

// Run when started as a program (`node keeper.mjs <dir>`), not when imported.
const entry = process.argv[1] ?? ''
if (/keeper\.(?:mjs|ts|js)$/.test(entry) && import.meta.url.endsWith(entry.split('/').pop() ?? '')) {
  const dir = process.argv[2]
  if (dir === undefined || dir === '') {
    process.stderr.write('usage: keeper.mjs <dir>\n')
    process.exit(2)
  }
  runKeeper(dir)
}
