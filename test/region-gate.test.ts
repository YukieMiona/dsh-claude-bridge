import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Query } from '@anthropic-ai/claude-agent-sdk'
import type { SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'
import { claudeProxy, ClaudeRegionBlockedError, RegionGate, withRegionWatch, type HelperQuery, type RegionGateOptions } from '../src/region-gate.ts'
import { closeTraceServers, proxyServer, traceServer } from './region-trace.ts'

const releases: (() => void)[] = []
const roots: string[] = []

afterEach(async () => {
  for (const release of releases.splice(0)) release()
  vi.restoreAllMocks()
  await closeTraceServers()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

async function setup(options: Partial<RegionGateOptions> = {}, listen: { ipv4?: boolean; ipv6?: boolean } = {}) {
  const trace = await traceServer(listen)
  const gate = new RegionGate({ enabled: () => true, proxy: () => undefined, endpoint: trace.endpoint, retryMs: 5, ...options })
  return { trace, gate }
}

/** A watched process, released after the test. */
function running(gate: RegionGate) {
  const stop = vi.fn()
  const release = gate.watch(stop)
  releases.push(release)
  return { stop, release }
}

const pause = (ms: number): Promise<void> => new Promise(done => { setTimeout(done, ms) })
const blocked = (gate: RegionGate): Promise<ClaudeRegionBlockedError> => gate.ensure().then(
  () => { throw new Error('the gate let Claude start') },
  (error: unknown) => {
    expect(error).toBeInstanceOf(ClaudeRegionBlockedError)
    return error as ClaudeRegionBlockedError
  },
)

describe('the region check, switched off', () => {
  it('asks nothing and starts no timer, for a start and for a running process', async () => {
    const timers = vi.spyOn(globalThis, 'setInterval')
    const { trace, gate } = await setup({ enabled: () => false, recheckMs: 5 })
    await gate.ensure()
    const { stop } = running(gate)
    gate.refresh()
    await pause(40)
    expect(trace.asked).toEqual([])
    expect(timers).not.toHaveBeenCalled()
    expect(stop).not.toHaveBeenCalled()
  })

  it('asks at once when it is turned on while a process runs, and stops asking when turned off', async () => {
    let on = false
    const { trace, gate } = await setup({ enabled: () => on, recheckMs: 10 })
    trace.answer = () => 'CN'
    const { stop } = running(gate)
    on = true
    gate.refresh()
    await vi.waitFor(() => { expect(stop).toHaveBeenCalledOnce() })
    trace.answer = () => 'US'
    const again = running(gate)
    on = false
    gate.refresh()
    // A question that was already on its way arrives first.
    await pause(30)
    const asked = trace.asked.length
    trace.answer = () => 'CN'
    await pause(50)
    expect(trace.asked).toHaveLength(asked)
    expect(again.stop).not.toHaveBeenCalled()
  })
})

describe('the answer that lets Claude start', () => {
  it.each(['US', 'us', 'TW', 'PR', 'UA'])('takes %s', async region => {
    const { trace, gate } = await setup()
    trace.answer = () => region
    await gate.ensure()
  })

  it.each(['CN', 'HK', 'MO', 'RU', 'XX', 'T1', 'cn'])('refuses %s and names it', async region => {
    const { trace, gate } = await setup()
    trace.answer = () => region
    const error = await blocked(gate)
    expect(error.verdict).toEqual({ kind: 'unsupported', region: region.toUpperCase() })
    expect(error.message).toContain(region.toUpperCase())
    expect(error.message).toContain('not started')
  })

  it.each([
    ['an answer with no loc=', { status: 200, body: 'fl=1\nh=trace.test\n' }],
    ['HTTP 503', { status: 503, body: 'loc=US\n' }],
    ['no answer in time', 'hang'],
  ] as const)('is unknown for %s, asks once more, then refuses', async (_name, answer) => {
    const { trace, gate } = await setup({ timeoutMs: 150 })
    trace.answer = () => answer
    const error = await blocked(gate)
    expect(error.verdict).toEqual({ kind: 'unknown' })
    expect(error.message).toContain('Settings → Claude Link')
    // Both address families, twice.
    expect(trace.asked).toHaveLength(4)
  })

  it('is unknown when nothing listens', async () => {
    const { trace, gate } = await setup()
    await closeTraceServers()
    expect((await blocked(gate)).verdict).toEqual({ kind: 'unknown' })
    expect(trace.asked).toEqual([])
  })

  it('takes the second try after a first one without an answer', async () => {
    const { trace, gate } = await setup()
    trace.answer = () => trace.asked.length <= 2 ? { status: 503, body: '' } : 'US'
    await gate.ensure()
  })
})

describe('without a proxy', () => {
  it('refuses when one address family leaves from an unsupported region', async () => {
    const { trace, gate } = await setup()
    trace.answer = family => family === 4 ? 'US' : 'CN'
    expect((await blocked(gate)).verdict).toEqual({ kind: 'unsupported', region: 'CN' })
  })

  it('leaves out a family that cannot connect', async () => {
    const { trace, gate } = await setup({}, { ipv6: false })
    await gate.ensure()
    expect(trace.asked).toEqual([4])
  })
})

describe('through a proxy', () => {
  it('asks once, with the user name and password of its address', async () => {
    const trace = await traceServer({ ipv6: false })
    const proxy = await proxyServer(trace.port, 'someone:p@ss word')
    const gate = new RegionGate({ enabled: () => true, proxy: () => `http://someone:p%40ss%20word@${proxy.address}`, endpoint: trace.endpoint })
    await gate.ensure()
    expect(proxy.targets).toEqual([`trace.test:${String(trace.port)}`])
    expect(trace.asked).toEqual([4])
  })

  it('takes an address without a scheme', async () => {
    const trace = await traceServer({ ipv6: false })
    const proxy = await proxyServer(trace.port)
    await new RegionGate({ enabled: () => true, proxy: () => proxy.address, endpoint: trace.endpoint }).ensure()
    expect(proxy.targets).toHaveLength(1)
  })

  it('puts the address of the proxy in no error and no log', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map(level => vi.spyOn(console, level))
    const trace = await traceServer({ ipv6: false })
    const proxy = await proxyServer(trace.port, 'someone:right')
    const refused = new RegionGate({ enabled: () => true, proxy: () => `http://someone:secret-word@${proxy.address}`, endpoint: trace.endpoint, retryMs: 5 })
    const broken = new RegionGate({ enabled: () => true, proxy: () => 'http://someone:secret-word@[broken', endpoint: trace.endpoint, retryMs: 5 })
    for (const gate of [refused, broken]) {
      const error = await blocked(gate)
      expect(error.verdict).toEqual({ kind: 'unknown' })
      const shown = `${error.message} ${error.stack ?? ''} ${JSON.stringify(error)} ${String(error.cause)}`
      expect(shown).not.toContain('secret-word')
      expect(shown).not.toContain(proxy.address)
    }
    expect(trace.asked).toEqual([])
    for (const log of logs) expect(log).not.toHaveBeenCalled()
  })

  it('cannot ask through SOCKS, so the answer is unknown', async () => {
    const { trace, gate } = await setup({ proxy: () => 'socks5://127.0.0.1:1080' })
    expect((await blocked(gate)).verdict).toEqual({ kind: 'unknown' })
    expect(trace.asked).toEqual([])
  })
})

describe('the proxy Claude Code uses', () => {
  async function settings(env: Record<string, unknown> | undefined): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-region-'))
    roots.push(root)
    const file = join(root, 'settings.json')
    if (env !== undefined) await writeFile(file, JSON.stringify({ env }))
    return file
  }

  it('takes https_proxy, HTTPS_PROXY, http_proxy, HTTP_PROXY in that order, and skips an empty one', async () => {
    const settingsFile = await settings(undefined)
    const env = { https_proxy: 'http://a', HTTPS_PROXY: 'http://b', http_proxy: 'http://c', HTTP_PROXY: 'http://d' }
    expect(claudeProxy({ settingsFile, env })).toBe('http://a')
    expect(claudeProxy({ settingsFile, env: { ...env, https_proxy: '' } })).toBe('http://b')
    expect(claudeProxy({ settingsFile, env: { http_proxy: 'http://c', HTTP_PROXY: 'http://d' } })).toBe('http://c')
    expect(claudeProxy({ settingsFile, env: { HTTP_PROXY: 'http://d' } })).toBe('http://d')
    expect(claudeProxy({ settingsFile, env: {} })).toBeUndefined()
  })

  it('takes the settings file before the environment, and the environment before the system proxy', async () => {
    const settingsFile = await settings({ HTTPS_PROXY: 'http://settings', NOT_A_STRING: 1 })
    const systemProxy = { HTTPS_PROXY: 'http://system', HTTP_PROXY: 'http://system' }
    expect(claudeProxy({ settingsFile, env: { HTTPS_PROXY: 'http://host' }, systemProxy })).toBe('http://settings')
    expect(claudeProxy({ settingsFile, env: {}, systemProxy })).toBe('http://settings')
    const none = await settings({})
    expect(claudeProxy({ settingsFile: none, env: { https_proxy: 'http://host' }, systemProxy })).toBe('http://host')
    expect(claudeProxy({ settingsFile: none, env: {}, systemProxy })).toBe('http://system')
    // A Host with a proxy of its own keeps children off the system proxy.
    expect(claudeProxy({ settingsFile: none, env: { ALL_PROXY: 'socks5://x' }, systemProxy })).toBeUndefined()
  })

  // What Claude Code 2.1.357 did with both places set.
  it('replaces the environment by the settings file name by name, not as a whole', async () => {
    expect(claudeProxy({ settingsFile: await settings({ HTTPS_PROXY: 'http://settings' }), env: { https_proxy: 'http://host' } })).toBe('http://host')
    expect(claudeProxy({ settingsFile: await settings({ HTTP_PROXY: 'http://settings' }), env: { HTTPS_PROXY: 'http://host' } })).toBe('http://host')
    expect(claudeProxy({ settingsFile: await settings({ HTTPS_PROXY: '' }), env: { HTTPS_PROXY: 'http://host' } })).toBeUndefined()
    expect(claudeProxy({ settingsFile: await settings({ NO_PROXY: 'a.test' }), env: { HTTPS_PROXY: 'http://host', NO_PROXY: 'api.anthropic.com' } })).toBe('http://host')
  })

  it('goes out directly when one of the two spellings of NO_PROXY says so', async () => {
    const settingsFile = await settings(undefined)
    expect(claudeProxy({ settingsFile, env: { HTTPS_PROXY: 'http://p', no_proxy: 'a.test', NO_PROXY: 'api.anthropic.com' } })).toBeUndefined()
    expect(claudeProxy({ settingsFile, env: { HTTPS_PROXY: 'http://p', no_proxy: 'api.anthropic.com', NO_PROXY: 'a.test' } })).toBeUndefined()
  })

  it.each(['*', 'api.anthropic.com', 'localhost,.anthropic.com', 'api.anthropic.com:443', 'a.test API.ANTHROPIC.COM'])('goes out directly when NO_PROXY is %s', async noProxy => {
    const settingsFile = await settings(undefined)
    expect(claudeProxy({ settingsFile, env: { HTTPS_PROXY: 'http://p', NO_PROXY: noProxy } })).toBeUndefined()
  })

  it.each(['', 'localhost,127.0.0.1', 'anthropic.com', '*.anthropic.com', 'a.test,*', 'anthropic.com.example', '.example.com', 'console.anthropic.com'])('keeps the proxy when NO_PROXY is "%s"', async noProxy => {
    const settingsFile = await settings(undefined)
    expect(claudeProxy({ settingsFile, env: { HTTPS_PROXY: 'http://p', NO_PROXY: noProxy } })).toBe('http://p')
  })
})

describe('the kept answer', () => {
  it('lets two starts at once make one check, and holds "supported" for its time', async () => {
    let now = 1_000
    const { trace, gate } = await setup({ now: () => now, keptMs: 60_000 })
    await Promise.all([gate.ensure(), gate.ensure()])
    expect(trace.asked).toHaveLength(2)
    now += 59_999
    await gate.ensure()
    expect(trace.asked).toHaveLength(2)
    now += 1
    await gate.ensure()
    expect(trace.asked).toHaveLength(4)
  })

  it('keeps no other answer', async () => {
    const { trace, gate } = await setup()
    trace.answer = () => 'CN'
    await blocked(gate)
    trace.answer = () => 'US'
    await gate.ensure()
  })
})

describe('while a Claude process runs', () => {
  it('asks again, and ends every process on an unsupported answer', async () => {
    const { trace, gate } = await setup({ recheckMs: 10 })
    await gate.ensure()
    const first = running(gate)
    const second = running(gate)
    trace.answer = () => 'CN'
    await vi.waitFor(() => { expect(first.stop).toHaveBeenCalledOnce() })
    expect(second.stop).toHaveBeenCalledOnce()
    expect((first.stop.mock.calls[0]![0] as Error).message).toContain('stopped')
    // Nothing runs any more: no more questions.
    const asked = trace.asked.length
    await pause(50)
    expect(trace.asked).toHaveLength(asked)
  })

  it('asks at once about a process that no start asked about', async () => {
    const { trace, gate } = await setup({ recheckMs: 60_000 })
    trace.answer = () => 'CN'
    const { stop } = running(gate)
    await vi.waitFor(() => { expect(stop).toHaveBeenCalledOnce() })
  })

  it('ends nothing while the answer is unknown', async () => {
    const { trace, gate } = await setup({ recheckMs: 10 })
    trace.answer = () => ({ status: 503, body: '' })
    const { stop } = running(gate)
    await vi.waitFor(() => { expect(trace.asked.length).toBeGreaterThanOrEqual(6) })
    expect(stop).not.toHaveBeenCalled()
  })

  it('stops asking with the last process', async () => {
    const { trace, gate } = await setup({ recheckMs: 10 })
    const first = running(gate)
    const second = running(gate)
    first.release()
    await vi.waitFor(() => { expect(trace.asked.length).toBeGreaterThanOrEqual(4) })
    second.release()
    await pause(30)
    const asked = trace.asked.length
    await pause(50)
    expect(trace.asked).toHaveLength(asked)
  })

  it('ends an SDK helper and lets it take no second route', async () => {
    const { trace, gate } = await setup({ recheckMs: 10 })
    const started: AbortController[] = []
    const start: HelperQuery = ({ options }) => {
      started.push(options.abortController!)
      return {} as Query
    }
    const helper = gate.helper(async query => {
      for (let route = 0; route < 2; route++) {
        const controller = new AbortController()
        query({ prompt: 'x', options: { abortController: controller } })
        await new Promise<void>(done => { controller.signal.addEventListener('abort', () => done()) })
      }
    }, start)
    trace.answer = () => 'CN'
    await expect(helper).rejects.toBeInstanceOf(ClaudeRegionBlockedError)
    expect(started).toHaveLength(1)
    expect(started[0]!.signal.aborted).toBe(true)
  })

  it('ends a Claude that a service started with the runtime, and no other command', async () => {
    const { trace, gate } = await setup({ recheckMs: 10 })
    const handles: { argv: readonly string[]; terminate: ReturnType<typeof vi.fn> }[] = []
    const runtime = {
      spawn: (spec: { argv: readonly string[] }) => {
        const handle = { argv: spec.argv, terminate: vi.fn(), done: new Promise<never>(() => {}) }
        handles.push(handle)
        return handle
      },
    } as unknown as SubprocessRuntime
    const watched = withRegionWatch(runtime, gate, executable => executable === '/bin/claude')
    watched.spawn({ argv: ['/usr/bin/git', 'status'] } as never)
    watched.spawn({ argv: ['/bin/claude', '-p'] } as never)
    trace.answer = () => 'CN'
    await vi.waitFor(() => { expect(handles[1]!.terminate).toHaveBeenCalledOnce() })
    expect(handles[0]!.terminate).not.toHaveBeenCalled()
  })
})
