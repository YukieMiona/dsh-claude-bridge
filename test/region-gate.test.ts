import { getCACertificates, setDefaultCACertificates } from 'node:tls'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Query } from '@anthropic-ai/claude-agent-sdk'
import type { SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'
import { ClaudeRegionBlockedError, RegionGate, withRegionWatch, type HelperStart, type RegionGateOptions } from '../src/region-gate.ts'
import { CERT, closeTraceServers, proxyServer, traceServer } from './region-trace.ts'

const releases: (() => void)[] = []

afterEach(async () => {
  for (const release of releases.splice(0)) release()
  vi.restoreAllMocks()
  await closeTraceServers()
})

async function setup(options: Partial<RegionGateOptions> = {}, listen: { ipv4?: boolean; ipv6?: boolean } = {}) {
  const trace = await traceServer(listen)
  const gate = new RegionGate({ enabled: () => true, proxy: () => undefined, endpoint: trace.endpoint, retryMs: 5, ...options })
  return { trace, gate }
}

/** A watched process, released after the test. */
function running(gate: RegionGate) {
  const stop = vi.fn()
  const watch = gate.watch(stop)
  releases.push(watch.release)
  return { stop, ...watch }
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
    const timers = vi.spyOn(globalThis, 'setTimeout')
    const { trace, gate } = await setup({ enabled: () => false, recheckMs: 5 })
    await gate.ensure()
    const { stop } = running(gate)
    gate.refresh()
    await pause(40)
    expect(trace.asked).toEqual([])
    // Only the pause of this test.
    expect(timers.mock.calls.map(call => call[1])).toEqual([40])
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

  it('asks through a proxy that itself speaks TLS, under the name of the proxy', async () => {
    const trace = await traceServer({ ipv6: false })
    const proxy = await proxyServer(trace.port, 'someone:right', true)
    const trusted = getCACertificates()
    setDefaultCACertificates([...trusted, CERT])
    releases.push(() => { setDefaultCACertificates(trusted) })
    for (const host of ['localhost', '127.0.0.1']) {
      const gate = new RegionGate({ enabled: () => true, proxy: () => `https://someone:right@${proxy.address.replace('127.0.0.1', host)}`, endpoint: trace.endpoint, retryMs: 5 })
      await gate.ensure()
    }
    expect(proxy.targets).toHaveLength(2)
    // An address has no server name to send.
    expect(proxy.serverNames).toEqual(['localhost', undefined])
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

  it('holds for the proxy it came through, and for no other', async () => {
    const trace = await traceServer({ ipv6: false })
    const first = await proxyServer(trace.port)
    const second = await proxyServer(trace.port)
    let proxy: string = first.address
    const gate = new RegionGate({ enabled: () => true, proxy: () => proxy, endpoint: trace.endpoint, retryMs: 5 })
    await gate.ensure()
    trace.answer = () => 'CN'
    await gate.ensure()
    expect(first.targets).toHaveLength(1)
    proxy = second.address
    expect((await blocked(gate)).verdict).toEqual({ kind: 'unsupported', region: 'CN' })
    expect(second.targets).toHaveLength(1)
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

  it('asks through the proxy that a process started with, also after the settings changed', async () => {
    const trace = await traceServer({ ipv6: false })
    const first = await proxyServer(trace.port)
    const second = await proxyServer(trace.port)
    let proxy: string = first.address
    const gate = new RegionGate({ enabled: () => true, proxy: () => proxy, endpoint: trace.endpoint, recheckMs: 10 })
    const { rerouted } = running(gate)
    expect(rerouted()).toBe(false)
    proxy = second.address
    expect(rerouted()).toBe(true)
    await vi.waitFor(() => { expect(second.targets.length).toBeGreaterThanOrEqual(2) })
    expect(first.targets.length).toBeGreaterThanOrEqual(2)
  })

  it('ends only the processes that can use the way out of the unsupported answer', async () => {
    const [oldTrace, newTrace] = [await traceServer({ ipv6: false }), await traceServer({ ipv6: false })]
    const [before, now] = [await proxyServer(oldTrace.port), await proxyServer(newTrace.port)]
    let proxy: string = before.address
    const gate = new RegionGate({ enabled: () => true, proxy: () => proxy, endpoint: oldTrace.endpoint, recheckMs: 10 })
    const first = running(gate)
    proxy = now.address
    const second = running(gate)
    oldTrace.answer = () => 'CN'
    await vi.waitFor(() => { expect(first.stop).toHaveBeenCalledOnce() })
    await pause(40)
    expect(second.stop).not.toHaveBeenCalled()

    // A process that started with another proxy follows the settings too.
    oldTrace.answer = () => 'US'
    const third = running(gate)
    third.startedWith(before.address)
    newTrace.answer = () => 'CN'
    await vi.waitFor(() => { expect(second.stop).toHaveBeenCalledOnce() })
    expect(third.stop).toHaveBeenCalledOnce()
  })

  it('asks at once through the proxy of a process that started before a restart, while the answer for another one stands', async () => {
    const trace = await traceServer({ ipv6: false })
    const before = await proxyServer(trace.port)
    const now = await proxyServer(trace.port)
    const gate = new RegionGate({ enabled: () => true, proxy: () => now.address, endpoint: trace.endpoint, recheckMs: 60_000 })
    await gate.ensure()
    trace.answer = () => 'CN'
    const stop = vi.fn()
    const watch = gate.watch(stop)
    releases.push(watch.release)
    expect(watch.rerouted()).toBe(false)
    watch.startedWith(before.address)
    expect(watch.rerouted()).toBe(true)
    await vi.waitFor(() => { expect(stop).toHaveBeenCalledOnce() })
    expect([before.targets.length, now.targets.length]).toEqual([1, 1])
    // Its keeper can answer after the process has ended.
    watch.startedWith(before.address)
    await pause(30)
    expect(before.targets).toHaveLength(1)
  })

  it('counts the first new question from the kept answer, not from the start of the process', async () => {
    let now = 1_000
    const { trace, gate } = await setup({ now: () => now, keptMs: 60_000, recheckMs: 60_000 })
    await gate.ensure()
    const asked = trace.asked.length
    // Another process starts 59.99 s later on the kept answer.
    now += 59_990
    await gate.ensure()
    expect(trace.asked).toHaveLength(asked)
    trace.answer = () => 'CN'
    const { stop } = running(gate)
    await vi.waitFor(() => { expect(stop).toHaveBeenCalledOnce() })
  })

  it('asks again soon after a question that got no answer', async () => {
    const { trace, gate } = await setup({ recheckMs: 60_000, unknownRecheckMs: 10 })
    trace.answer = () => ({ status: 503, body: '' })
    const { stop } = running(gate)
    await vi.waitFor(() => { expect(trace.asked.length).toBeGreaterThan(6) })
    expect(stop).not.toHaveBeenCalled()
    trace.answer = () => 'US'
    await gate.ensure()
    await pause(40)
    const asked = trace.asked.length
    await pause(60)
    expect(trace.asked).toHaveLength(asked)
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
    const ends: string[] = []
    const start: HelperStart = ({ options }, running) => {
      started.push(options.abortController!)
      options.abortController!.signal.addEventListener('abort', () => { ends.push('aborted') })
      running(() => { ends.push('process ended') })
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
    // The process first: an abort alone lets it go on for a while.
    expect(ends).toEqual(['process ended', 'aborted'])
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
    const watched = withRegionWatch(runtime, gate, executable => executable === '/bin/claude', spec => ({ ...spec, argv: [...spec.argv, 'prepared'] }))
    watched.spawn({ argv: ['/usr/bin/git', 'status'] } as never)
    watched.spawn({ argv: ['/bin/claude', '-p'] } as never)
    expect(handles.map(handle => handle.argv)).toEqual([['/usr/bin/git', 'status'], ['/bin/claude', '-p', 'prepared']])
    trace.answer = () => 'CN'
    await vi.waitFor(() => { expect(handles[1]!.terminate).toHaveBeenCalledOnce() })
    expect(handles[0]!.terminate).not.toHaveBeenCalled()
  })
})
