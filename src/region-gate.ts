/**
 * The region check: with the switch on, Claude starts, and a turn begins, only
 * after a request from this computer was seen to leave from a region that
 * Anthropic supports. A proxy or VPN that dropped would otherwise send Claude
 * Code's requests from wherever the computer is.
 *
 * The question goes to Cloudflare, never to Anthropic: a request to Anthropic
 * is the one to avoid. It takes the route Claude Code takes, through the same
 * proxy (claude-proxy.ts). The address of that proxy can hold a password, so
 * nothing here logs it or puts it in an error.
 */
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { Duplex } from 'node:stream'
import { isIP, type LookupFunction } from 'node:net'
import { connect as tlsConnect } from 'node:tls'
import type { Options as ClaudeOptions, Query, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { SubprocessRuntime, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'
import { helpLine, regionUnknownHelp, regionUnsupportedHelp } from './setup-help.ts'
import { SUPPORTED_REGIONS } from './supported-regions.ts'

export type Verdict =
  | { readonly kind: 'allowed' | 'unsupported'; readonly region: string }
  | { readonly kind: 'unknown' }

/** `allowed | unsupported` share one shape, so the blocked ones are named apart. */
export type BlockedVerdict = { readonly kind: 'unsupported'; readonly region: string } | { readonly kind: 'unknown' }

/** An answer of "supported" stands this long; no other answer is kept. */
export const REGION_KEPT_MS = 60_000
/** How often the region is asked again while a Claude process runs. */
export const REGION_RECHECK_MS = 60_000
/** The same after a question that got no answer: the network just changed, or
 *  the check had a short fault, and the region is not known until the next one. */
export const REGION_UNKNOWN_RECHECK_MS = 10_000
export const REGION_TIMEOUT_MS = 5_000
/** A start that got no answer asks once more after this. */
export const REGION_RETRY_MS = 1_000

const TRACE_PATH = '/cdn-cgi/trace'
const MAX_TRACE_CHARS = 4 * 1024

/** Who is asked for the region. A test puts a local server here. */
export interface TraceEndpoint {
  readonly host: string
  readonly port: number
  readonly ca?: string
  readonly lookup?: LookupFunction
}

const CLOUDFLARE: TraceEndpoint = { host: 'www.cloudflare.com', port: 443 }

export class ClaudeRegionBlockedError extends Error {
  readonly verdict: BlockedVerdict

  /** @param stopped - a running Claude was ended; else none was started. */
  constructor(verdict: BlockedVerdict, stopped = false) {
    super(helpLine(verdict.kind === 'unsupported' ? regionUnsupportedHelp(verdict.region, stopped) : regionUnknownHelp()))
    this.name = 'ClaudeRegionBlockedError'
    this.verdict = verdict
  }
}

// --- the question ---

/** The region a trace answer names, or undefined when it names none. */
function readRegion(response: IncomingMessage): Promise<string | undefined> {
  return new Promise(resolve => {
    if (response.statusCode !== 200) {
      response.destroy()
      resolve(undefined)
      return
    }
    let body = ''
    response.setEncoding('utf8')
    response.on('data', (chunk: string) => {
      body += chunk
      if (body.length > MAX_TRACE_CHARS) response.destroy()
    })
    response.on('end', () => { resolve(/^loc=([A-Za-z0-9]{2})\r?$/mu.exec(body)?.[1]?.toUpperCase()) })
    response.on('error', () => { resolve(undefined) })
    response.on('close', () => { resolve(undefined) })
  })
}

const serverName = (host: string): { servername?: string } => isIP(host) === 0 ? { servername: host } : {}

function askDirect(endpoint: TraceEndpoint, family: 4 | 6, signal: AbortSignal): Promise<string | undefined> {
  return new Promise(resolve => {
    const request = httpsRequest({
      host: endpoint.host,
      port: endpoint.port,
      path: TRACE_PATH,
      family,
      // A kept connection would still go the way the network went before.
      agent: false,
      signal,
      ...serverName(endpoint.host),
      ...(endpoint.ca === undefined ? {} : { ca: endpoint.ca }),
      ...(endpoint.lookup === undefined ? {} : { lookup: endpoint.lookup }),
    }, response => { void readRegion(response).then(resolve) })
    request.on('error', () => { resolve(undefined) })
    request.end()
  })
}

/** An open tunnel to the endpoint through an HTTP proxy. */
function openTunnel(endpoint: TraceEndpoint, proxy: URL, signal: AbortSignal): Promise<Duplex | undefined> {
  const target = `${endpoint.host}:${String(endpoint.port)}`
  const credentials = proxy.username === '' && proxy.password === ''
    ? undefined
    : Buffer.from(`${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`).toString('base64')
  return new Promise(resolve => {
    const secure = proxy.protocol === 'https:'
    const host = proxy.hostname.replace(/^\[|\]$/gu, '')
    const connect = {
      host,
      port: proxy.port === '' ? (secure ? 443 : 80) : Number(proxy.port),
      method: 'CONNECT',
      path: target,
      headers: { host: target, ...(credentials === undefined ? {} : { 'proxy-authorization': `Basic ${credentials}` }) },
      agent: false,
      signal,
    } as const
    // Without a name here, `https` takes the one of the `host` header: the target.
    const request = secure ? httpsRequest({ ...connect, servername: isIP(host) === 0 ? host : '' }) : httpRequest(connect)
    request.on('connect', (response, socket) => {
      socket.on('error', () => {})
      if (response.statusCode === 200) {
        resolve(socket)
        return
      }
      socket.destroy()
      resolve(undefined)
    })
    request.on('error', () => { resolve(undefined) })
    request.end()
  })
}

async function askThroughProxy(endpoint: TraceEndpoint, proxy: URL, signal: AbortSignal): Promise<string | undefined> {
  const socket = await openTunnel(endpoint, proxy, signal)
  if (socket === undefined) return undefined
  try {
    return await new Promise<string | undefined>(resolve => {
      const secured = tlsConnect({ socket, ...serverName(endpoint.host), host: endpoint.host, ...(endpoint.ca === undefined ? {} : { ca: endpoint.ca }) })
      secured.on('error', () => { resolve(undefined) })
      const request = httpRequest({
        createConnection: () => secured,
        path: TRACE_PATH,
        headers: { host: endpoint.host },
        signal,
      }, response => { void readRegion(response).then(resolve) })
      request.on('error', () => { resolve(undefined) })
      request.end()
    })
  } finally {
    socket.destroy()
  }
}

/** The proxy as an HTTP proxy, or undefined for one that cannot be asked through (SOCKS). */
function httpProxy(value: string): URL | undefined {
  try {
    const url = new URL(value.includes('://') ? value : `http://${value}`)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

// --- the gate ---

export interface RegionGateOptions {
  /** The switch, read at each use. */
  readonly enabled: () => boolean
  /** The proxy Claude Code uses, read at each check. */
  readonly proxy: () => string | undefined
  readonly endpoint?: TraceEndpoint
  readonly now?: () => number
  readonly keptMs?: number
  readonly recheckMs?: number
  readonly unknownRecheckMs?: number
  readonly timeoutMs?: number
  readonly retryMs?: number
}

/** The SDK's `query`, as a helper takes it. */
export type HelperQuery = (params: { prompt: string | AsyncIterable<SDKUserMessage>; options: ClaudeOptions }) => Query

/** Starts a helper's query. `running` takes what ends its process at once. */
export type HelperStart = (params: Parameters<HelperQuery>[0], running: (end: () => void) => void) => Query

/** One Claude process under the check. */
export interface RegionWatch {
  /** The proxy of the settings when the watch began. It can hold a password. */
  readonly proxy: string | undefined
  /** For a process taken back after a restart: the proxy it started with. */
  startedWith(proxy: string | undefined): void
  /** Call when the process has ended. */
  release(): void
  /** Whether the proxy changed since the process started. Claude Code then
   *  sends some requests through the old one and some through the new one. */
  rerouted(): boolean
}

export class RegionGate {
  readonly #options: RegionGateOptions
  /** The last "supported" answer, and the proxy it came through. */
  #kept: { readonly proxy: string | undefined; readonly region: string; readonly at: number } | undefined
  /** The question under way for each proxy. */
  readonly #pending = new Map<string | undefined, Promise<Verdict>>()
  /** For each Claude process that runs: its stop, and the proxy it started with. */
  readonly #running = new Map<(error: ClaudeRegionBlockedError) => void, string | undefined>()
  #timer: ReturnType<typeof setTimeout> | undefined

  constructor(options: RegionGateOptions) {
    this.#options = options
  }

  /** Returns when Claude may start or take a turn.
   *  @throws ClaudeRegionBlockedError when the switch is on and the region is
   *  unsupported, or could not be found out. */
  async ensure(): Promise<void> {
    if (!this.#options.enabled()) return
    this.#schedule()
    let verdict = await this.check()
    if (verdict.kind === 'unknown') {
      await new Promise(done => { setTimeout(done, this.#options.retryMs ?? REGION_RETRY_MS) })
      verdict = await this.check()
    }
    if (verdict.kind === 'unknown') throw new ClaudeRegionBlockedError(verdict)
    if (verdict.kind === 'unsupported') throw new ClaudeRegionBlockedError({ kind: 'unsupported', region: verdict.region })
  }

  /** The kept "supported" answer, else a new one; callers at one time share it. */
  check(): Promise<Verdict> {
    const proxy = this.#options.proxy()
    const kept = this.#kept
    if (kept !== undefined && kept.proxy === proxy && this.#now() < kept.at + (this.#options.keptMs ?? REGION_KEPT_MS)) return Promise.resolve({ kind: 'allowed', region: kept.region })
    return this.#ask(proxy)
  }

  /** A Claude process runs until its watch is released. While one does, the region is asked again and again, and `stop` ends the process on
   *  an unsupported answer. No answer ends nothing: a short fault of the check
   *  must not end a turn. A process that no start asked about (a kept Claude
   *  taken back after a restart) is asked about at once. */
  watch(stop: (error: ClaudeRegionBlockedError) => void): RegionWatch {
    const own = (error: ClaudeRegionBlockedError): void => { stop(error) }
    const begin = this.#options.proxy()
    let proxy = begin
    const through = (value: string | undefined): void => {
      proxy = value
      this.#running.set(own, proxy)
      this.#schedule()
      if (this.#options.enabled() && (this.#kept === undefined || this.#kept.proxy !== proxy)) this.#askForRunning(proxy)
    }
    through(begin)
    return {
      proxy: begin,
      startedWith: value => { if (this.#running.has(own)) through(value) },
      release: () => {
        this.#running.delete(own)
        this.#schedule()
      },
      rerouted: () => this.#options.enabled() && this.#options.proxy() !== proxy,
    }
  }

  /** Call when the switch may have changed. Turned on with processes running,
   *  it asks at once. */
  refresh(): void {
    if (!this.#options.enabled()) this.#kept = undefined
    if (this.#schedule()) this.#askAll()
  }

  /** Run a helper that starts Claude through the SDK, outside the subprocess
   *  runtime, so that its process ends with the others. */
  async helper<T>(run: (query: HelperQuery) => Promise<T>, start: HelperStart): Promise<T> {
    const watches: RegionWatch[] = []
    let stopped: ClaudeRegionBlockedError | undefined
    const query: HelperQuery = params => {
      // A helper tries a second route when the first one fails: not after a stop.
      if (stopped !== undefined) throw stopped
      let end = (): void => {}
      watches.push(this.watch(error => {
        stopped = error
        // An abort alone leaves the process 2 s, and it goes on with its requests.
        end()
        params.options.abortController?.abort()
      }))
      return start(params, next => { end = next })
    }
    try {
      return await run(query)
    } catch (error) {
      throw stopped ?? error
    } finally {
      for (const { release } of watches) release()
    }
  }

  #now(): number {
    return (this.#options.now ?? Date.now)()
  }

  #ask(proxy: string | undefined): Promise<Verdict> {
    const pending = this.#pending.get(proxy)
    if (pending !== undefined) return pending
    const asked = this.#request(proxy).then(verdict => {
      this.#pending.delete(proxy)
      if (verdict.kind === 'allowed') this.#kept = { proxy, region: verdict.region, at: this.#now() }
      else if (this.#kept?.proxy === proxy) this.#kept = undefined
      if (verdict.kind === 'unsupported' && this.#options.enabled()) this.#stopUsing(proxy, new ClaudeRegionBlockedError({ kind: 'unsupported', region: verdict.region }, true))
      return verdict
    })
    this.#pending.set(proxy, asked)
    return asked
  }

  /** A process can keep the proxy it started with after the settings changed. */
  #askAll(): void {
    for (const proxy of new Set([...this.#running.values(), this.#options.proxy()])) this.#askForRunning(proxy)
  }

  /** Without an answer, the next question comes soon. */
  #askForRunning(proxy: string | undefined): void {
    void this.#ask(proxy).then(({ kind }) => {
      if (kind !== 'unknown' || this.#timer === undefined) return
      clearTimeout(this.#timer)
      this.#askAgainIn(Math.min(this.#options.unknownRecheckMs ?? REGION_UNKNOWN_RECHECK_MS, this.#options.recheckMs ?? REGION_RECHECK_MS))
    })
  }

  async #request(proxy: string | undefined): Promise<Verdict> {
    try {
      const endpoint = this.#options.endpoint ?? CLOUDFLARE
      const limit = (): AbortSignal => AbortSignal.timeout(this.#options.timeoutMs ?? REGION_TIMEOUT_MS)
      let answers: (string | undefined)[]
      if (proxy === undefined) {
        // Which address family Claude Code takes is not known, so both count.
        answers = await Promise.all([askDirect(endpoint, 4, limit()), askDirect(endpoint, 6, limit())])
      } else {
        const url = httpProxy(proxy)
        answers = url === undefined ? [] : [await askThroughProxy(endpoint, url, limit())]
      }
      const regions = answers.filter(region => region !== undefined)
      const unsupported = regions.find(region => !SUPPORTED_REGIONS.has(region))
      if (unsupported !== undefined) return { kind: 'unsupported', region: unsupported }
      return regions[0] === undefined ? { kind: 'unknown' } : { kind: 'allowed', region: regions[0] }
    } catch {
      // The cause can name the proxy address, so it goes no further.
      return { kind: 'unknown' }
    }
  }

  /** Start or stop the repeated question to match the switch and the processes.
   *  @returns whether it was started now. */
  #schedule(): boolean {
    if (this.#running.size === 0 || !this.#options.enabled()) {
      if (this.#timer !== undefined) clearTimeout(this.#timer)
      this.#timer = undefined
      return false
    }
    if (this.#timer !== undefined) return false
    // The first one counts from the last answer: a process can start on a kept
    // one that is almost as old as the interval.
    const wait = this.#options.recheckMs ?? REGION_RECHECK_MS
    this.#askAgainIn(this.#kept === undefined ? wait : Math.max(0, this.#kept.at + wait - this.#now()))
    return true
  }

  #askAgainIn(delayMs: number): void {
    this.#timer = setTimeout(() => {
      this.#timer = undefined
      if (this.#running.size === 0 || !this.#options.enabled()) return
      this.#askAll()
      this.#askAgainIn(this.#options.recheckMs ?? REGION_RECHECK_MS)
    }, delayMs)
    this.#timer.unref?.()
  }

  /** End the processes that can go out through `proxy`: the ones that started
   *  with it, and every one when the settings name it now, because a running
   *  Claude Code follows the settings. */
  #stopUsing(proxy: string | undefined, error: ClaudeRegionBlockedError): void {
    const all = proxy === this.#options.proxy()
    for (const [stop, started] of [...this.#running]) {
      if (!all && started !== proxy) continue
      this.#running.delete(stop)
      try {
        stop(error)
      } catch {
        // One process that fails to end must not keep the others running.
      }
    }
    this.#schedule()
  }
}

/** A runtime whose Claude processes end with the others, each started as
 *  `prepare` returns it. For the services that start Claude themselves;
 *  `isClaude` tells their other commands apart. */
export function withRegionWatch(
  runtime: SubprocessRuntime,
  gate: Pick<RegionGate, 'watch'>,
  isClaude: (executable: string) => boolean,
  prepare: (spec: SubprocessSpawnSpec) => SubprocessSpawnSpec = spec => spec,
): SubprocessRuntime {
  return new Proxy(runtime, {
    get(target, property, receiver) {
      if (property !== 'spawn') {
        const value = Reflect.get(target, property, receiver) as unknown
        return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value
      }
      return (spec: SubprocessSpawnSpec) => {
        if (!isClaude(spec.argv[0] ?? '')) return target.spawn(spec)
        const handle = target.spawn(prepare(spec))
        const { release } = gate.watch(() => { handle.terminate() })
        void handle.done.then(release, release)
        return handle
      }
    },
  })
}
