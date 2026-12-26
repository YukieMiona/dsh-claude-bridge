import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { connect, type Socket } from 'node:net'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { processStart, type KeeperInfo, type KeeperOwner, type KeeperSpec } from './keeper.ts'

const hostStart = processStart(process.pid)

export function keeperHost(): KeeperOwner {
  return { pid: process.pid, start: hostStart, home: dshHomePath() }
}

/**
 * The plugin's side of a keeper (keeper.ts): write its spec, start it, and
 * attach over its socket. Starting the keeper process is the caller's
 * `launch`, so the way it leaves the Host's service (a systemd scope) is
 * decided where the spawner is built.
 */

export interface KeeperHello {
  readonly pid: number
  readonly claudePid: number | undefined
  /** Lines the keeper sends again on this attach. */
  readonly buffered: number
  readonly dropped: number
  /** User frames written to stdin. Absent on older keepers. */
  readonly forwarded?: readonly string[]
  /** The proxy Claude started with, null for none ({@link KeeperConnection.rememberProxy}).
   *  Undefined from a keeper that was told none. It can hold a password. */
  readonly proxy?: string | null
}

export interface KeeperConnection {
  readonly hello: KeeperHello
  /** Write one line (with its newline) to Claude's stdin. False once closed. */
  write(line: string, onForwarded?: (elapsedMs: number) => void): boolean
  /** Every stdout line up to `n` is used; the keeper may drop them. */
  ack(n: number): void
  /** The idle snapshot supersedes the last turn's receipts. */
  idle?(): void
  /** End Claude (SIGTERM, then SIGKILL after 5 s), or with SIGKILL at once. */
  kill(atOnce?: boolean): void
  /** Have the keeper tell each later client which proxy Claude started with. */
  rememberProxy(proxy: string | null): void
  /** Detach; Claude keeps running. */
  close(): void
  onOut(listener: (line: string, n: number) => void): void
  onErr(listener: (line: string) => void): void
  /** Claude's exit, or `{ code: -1, signal: 'socket-closed' }` when the socket
   *  closes without one (the keeper died, or `close()` was called). */
  onExit(listener: (code: number | null, signal: string | null) => void): void
}

const RETRY_MS = 150

function parse(raw: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(raw)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : undefined
  } catch {
    return undefined
  }
}

/**
 * Connect to a keeper's socket, retrying until `timeoutMs` (a keeper that was
 * just started needs a moment to listen), and say hello. Rejects with the last
 * line of `keeper.log` when `dir` is given and the keeper never answers.
 */
export function attachKeeper(sockPath: string, timeoutMs: number, dir?: string): Promise<KeeperConnection> {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve, reject) => {
    const attempt = (): void => {
      const sock = connect(sockPath)
      let settled = false
      const fail = (): void => {
        if (settled) return
        settled = true
        sock.destroy()
        if (Date.now() < deadline) {
          setTimeout(attempt, RETRY_MS)
          return
        }
        const tail = dir === undefined ? '' : lastLogLine(dir)
        reject(new Error(`keeper did not answer on ${sockPath}${tail === '' ? '' : `: ${tail}`}`))
      }
      // 'error' can fire more than once on a failed connect; fail is idempotent.
      sock.on('error', fail)
      sock.once('close', fail)
      sock.setTimeout(Math.max(1, deadline - Date.now()), fail)
      sock.once('connect', () => {
        sock.write(`${JSON.stringify({ t: 'hello', owner: keeperHost() })}\n`)
      })
      const lines = createInterface({ input: sock, crlfDelay: Infinity })
      // readline passes the socket's errors on; the socket handlers own them.
      lines.on('error', () => {})
      const early: Record<string, unknown>[] = []
      let connection: KeeperBound | undefined
      lines.on('line', raw => {
        const message = parse(raw)
        if (message === undefined) return
        if (connection !== undefined) {
          connection.deliver(message)
          return
        }
        if (settled) return
        if (message.t === 'busy') {
          settled = true
          sock.destroy()
          reject(new Error('dsh-claude: keeper busy or attached to another Host'))
          return
        }
        if (message.t !== 'hello') {
          early.push(message)
          return
        }
        settled = true
        sock.setTimeout(0)
        sock.off('error', fail)
        sock.on('error', () => {})
        connection = new KeeperBound(sock, {
          pid: Number(message.pid),
          claudePid: typeof message.claudePid === 'number' ? message.claudePid : undefined,
          buffered: Number(message.buffered ?? 0),
          dropped: Number(message.dropped ?? 0),
          ...(Array.isArray(message.forwarded) && message.forwarded.every(id => typeof id === 'string') ? { forwarded: message.forwarded } : {}),
          ...(typeof message.proxy === 'string' || message.proxy === null ? { proxy: message.proxy } : {}),
        })
        resolve(connection)
      })
    }
    attempt()
  })
}

/** A connection whose listeners attach after the hello; lines that arrive
 *  before any listener wait, so the replay is never lost. */
class KeeperBound implements KeeperConnection {
  readonly hello: KeeperHello
  readonly #sock: Socket
  readonly #waiting: Record<string, unknown>[] = []
  #out: ((line: string, n: number) => void) | undefined
  #err: ((line: string) => void) | undefined
  #exit: ((code: number | null, signal: string | null) => void) | undefined
  #exited = false
  #probe = 0
  // At most one pending main prompt per connection. Old keepers ignore the optional field.
  #pending: { start: number; report: (elapsedMs: number) => void } | undefined

  constructor(sock: Socket, hello: KeeperHello) {
    this.#sock = sock
    this.hello = hello
    sock.on('close', () => { this.deliver({ t: 'exit', code: -1, signal: 'socket-closed' }) })
  }

  deliver(message: Record<string, unknown>): void {
    if (message.t === 'forwarded') {
      if (this.#pending && message.probe === this.#probe && typeof message.atMs === 'number'
        && Number.isSafeInteger(message.atMs) && message.atMs >= this.#pending.start) {
        const { start, report } = this.#pending
        this.#pending = undefined
        report(message.atMs - start)
      }
      return
    }
    if (message.t === 'exit') {
      if (this.#exited) return
      if (this.#exit === undefined) {
        this.#waiting.push(message)
        return
      }
      this.#exited = true
      this.#exit(typeof message.code === 'number' ? message.code : null, typeof message.signal === 'string' ? message.signal : null)
      return
    }
    const listener = message.t === 'out' ? this.#out : message.t === 'err' ? this.#err : undefined
    if (listener === undefined) {
      if (message.t === 'out' || message.t === 'err') this.#waiting.push(message)
      return
    }
    if (message.t === 'out') this.#out!(String(message.line), Number(message.n))
    else this.#err!(String(message.line))
  }

  #drain(): void {
    const waiting = this.#waiting.splice(0)
    for (const message of waiting) this.deliver(message)
  }

  write(line: string, onForwarded?: (elapsedMs: number) => void): boolean {
    if (this.#sock.destroyed || this.#exited) return false
    if (onForwarded) {
      // Both ends use the same machine's monotonic clock, not the time the reply arrives.
      this.#pending = { start: Number(process.hrtime.bigint() / 1_000_000n), report: onForwarded }
      this.#probe++
    }
    const frame = onForwarded ? { t: 'in', line, probe: this.#probe } : { t: 'in', line }
    this.#sock.write(`${JSON.stringify(frame)}\n`)
    return true
  }

  ack(n: number): void {
    if (!this.#sock.destroyed) this.#sock.write(`${JSON.stringify({ t: 'ack', n })}\n`)
  }

  idle(): void {
    if (!this.#sock.destroyed && !this.#sock.writableEnded) this.#sock.write('{"t":"idle"}\n')
  }

  kill(atOnce = false): void {
    if (!this.#sock.destroyed) this.#sock.write(`${JSON.stringify({ t: 'kill', ...(atOnce ? { atOnce } : {}) })}\n`)
  }

  rememberProxy(proxy: string | null): void {
    if (!this.#sock.destroyed) this.#sock.write(`${JSON.stringify({ t: 'proxy', proxy })}\n`)
  }

  close(): void {
    this.#sock.end()
  }

  onOut(listener: (line: string, n: number) => void): void {
    this.#out = listener
    this.#drain()
  }

  onErr(listener: (line: string) => void): void {
    this.#err = listener
    this.#drain()
  }

  onExit(listener: (code: number | null, signal: string | null) => void): void {
    this.#exit = listener
    this.#drain()
  }
}

function lastLogLine(dir: string): string {
  try {
    return readFileSync(join(dir, 'keeper.log'), 'utf8').trim().split('\n').at(-1) ?? ''
  } catch {
    return ''
  }
}

/** Write a keeper's spec into a fresh directory (mode 0700, file 0600: the
 *  spec carries Claude's environment). Atomic, so a keeper never reads half. */
export function writeKeeperSpec(dir: string, spec: KeeperSpec): void {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const { path, temporary } = specFiles(dir)
  writeFileSync(temporary, JSON.stringify(spec), { mode: 0o600 })
  renameSync(temporary, path)
}

function specFiles(dir: string): { readonly path: string; readonly temporary: string } {
  const path = join(dir, 'spec.json')
  return { path, temporary: `${path}.${String(process.pid)}.tmp` }
}

/** Delete the spec of a keeper that did not start: a keeper that starts does
 *  this itself, before Claude runs. */
export function dropKeeperSpec(dir: string): void {
  for (const file of Object.values(specFiles(dir))) {
    try {
      rmSync(file, { force: true })
    } catch {
      // The caller reports why the keeper did not start; that matters more.
    }
  }
}

/** The keeper's own record, or undefined while it has written none. */
export function readKeeperInfo(dir: string): KeeperInfo | undefined {
  try {
    const value = parse(readFileSync(join(dir, 'keeper.json'), 'utf8'))
    return value as KeeperInfo | undefined
  } catch {
    return undefined
  }
}

/** The socket path a keeper in `dir` listens on. */
export function keeperSocketPath(dir: string, spec: Pick<KeeperSpec, 'sock'>): string {
  return spec.sock ?? join(dir, 'keeper.sock')
}
