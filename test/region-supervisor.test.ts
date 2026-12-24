// The region check in front of the supervisor: what starts, what takes a turn,
// and what ends.
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { AsyncQueue } from '../src/async-queue.ts'
import { ClaudeRegionBlockedError, RegionGate, type RegionGateOptions } from '../src/region-gate.ts'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'
import { ClaudeSupervisor, type ClaudeQueryFactory, type ClaudeTurnStreamEvent } from '../src/supervisor.ts'
import { WorkflowTranscripts } from '../src/workflow-transcripts.ts'
import { closeTraceServers, proxyServer, traceServer } from './region-trace.ts'

class FakeQuery extends AsyncQueue<SDKMessage> {
  readonly sent: SDKUserMessage[] = []
  ended = false
  readonly interrupt = vi.fn(async () => undefined)
  readonly setPermissionMode = vi.fn(async () => undefined)
  readonly askSideQuestion = vi.fn(async (question: string) => ({ response: `re: ${question}`, synthetic: false }))
  readonly initializationResult = vi.fn(async () => ({
    commands: [], agents: [], output_style: 'default', available_output_styles: [], models: [], account: {},
  }))
  readonly supportedCommands = vi.fn(async () => [])
  readonly getContextUsage = vi.fn(async () => ({ rawMaxTokens: 200_000, maxTokens: 200_000, model: 'claude-test' }))

  constructor(input: AsyncIterable<SDKUserMessage>) {
    super()
    void (async () => { for await (const message of input) this.sent.push(message) })()
  }

  override close(): void {
    this.ended = true
    super.close()
  }
}

const roots: string[] = []
const supervisors: ClaudeSupervisor[] = []

afterEach(async () => {
  for (const supervisor of supervisors.splice(0)) await supervisor.dispose()
  vi.restoreAllMocks()
  await closeTraceServers()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })))
})

async function harness(options: Partial<RegionGateOptions> = {}) {
  const trace = await traceServer({ ipv6: false })
  const gate = new RegionGate({ enabled: () => true, proxy: () => undefined, endpoint: trace.endpoint, retryMs: 5, ...options })
  const queries: FakeQuery[] = []
  const create: ClaudeQueryFactory = ({ prompt }) => {
    const fake = new FakeQuery(prompt as AsyncIterable<SDKUserMessage>)
    queries.push(fake)
    return fake as unknown as Query
  }
  const root = join(tmpdir(), `dsh-claude-region-${randomUUID()}`)
  roots.push(root)
  const supervisor = new ClaudeSupervisor({
    runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
    regionGate: gate,
    approval: { request: async () => 'rejected' },
    userQuestions: { ask: async () => ({ answers: [] }) },
    config: {
      // As the plugin wires it (index.ts): the gate, then the lookup.
      locateExecutable: async () => {
        await gate.ensure()
        return '/local/claude'
      },
      findExecutable: async () => '/local/claude',
      idleTimeoutMs: 60_000,
      maxProcesses: 4,
      defaultModel: 'default',
      renderMode: 'plugin',
    },
    queryFactory: create,
    sidecar: new ClaudeSidecarRepository({ root }),
    workflowTranscripts: new WorkflowTranscripts(join(root, 'claude-config')),
  })
  supervisors.push(supervisor)
  return { supervisor, queries, trace, gate }
}

function fakeAgent(id: string): Agent {
  const events: { type: string; data: unknown; seq: number; time: number }[] = [
    { type: 'turn/start', data: { turn: 1 }, seq: 0, time: 1 },
    { type: 'step/start', data: { turn: 1, step: 1 }, seq: 1, time: 2 },
  ]
  return {
    id,
    session: {
      header: { cwd: '/workspace' },
      snapshotEvents: () => Object.freeze([...events]),
      append: async (type: string, data: unknown) => {
        const event = { type, data, seq: events.length, time: Date.now() }
        events.push(event)
        return event
      },
    },
    ctx: { tools: { register: () => () => undefined } },
  } as unknown as Agent
}

const init = { type: 'system', subtype: 'init', session_id: 'claude-1', claude_code_version: '2.1.337', cwd: '/workspace' } as unknown as SDKMessage
const result = { type: 'result', subtype: 'success', session_id: 'claude-1', result: 'done', total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 } } as unknown as SDKMessage

async function drain(stream: AsyncIterable<ClaudeTurnStreamEvent>): Promise<ClaudeTurnStreamEvent[]> {
  const events: ClaudeTurnStreamEvent[] = []
  for await (const event of stream) events.push(event)
  return events
}

type Harness = Awaited<ReturnType<typeof harness>>

const turn = (made: Harness, agent: Agent) => made.supervisor.runTurn({ agent, prompt: 'work', model: 'default' })

/** A turn that ran to its end, leaving an idle process. */
async function finishedTurn(made: Harness, agent: Agent): Promise<FakeQuery> {
  const before = made.queries.length
  const stream = await turn(made, agent)
  const query = made.queries[before] ?? made.queries.at(-1)!
  const read = drain(stream)
  query.push(init)
  query.push(result)
  await read
  return query
}

describe('the region check in front of the supervisor', () => {
  it.each(['CN', 'HK', 'XX'])('starts no process from %s', async region => {
    const made = await harness()
    made.trace.answer = () => region
    await expect(turn(made, fakeAgent('one'))).rejects.toBeInstanceOf(ClaudeRegionBlockedError)
    expect(made.queries).toHaveLength(0)
  })

  it('starts one from US', async () => {
    const made = await harness()
    await finishedTurn(made, fakeAgent('one'))
    expect(made.queries).toHaveLength(1)
  })

  it('asks nothing and starts no timer when switched off', async () => {
    const timers = vi.spyOn(globalThis, 'setTimeout')
    const made = await harness({ enabled: () => false, recheckMs: 7 })
    made.trace.answer = () => 'CN'
    const agent = fakeAgent('one')
    await finishedTurn(made, agent)
    await finishedTurn(made, agent)
    expect(made.trace.asked).toEqual([])
    expect(timers.mock.calls.filter(call => call[1] === 7)).toEqual([])
  })

  it('refuses a turn on a process that already runs, and sends it nothing', async () => {
    const made = await harness({ keptMs: 0, recheckMs: 60_000 })
    const agent = fakeAgent('one')
    const query = await finishedTurn(made, agent)
    made.trace.answer = () => ({ status: 503, body: '' })
    await expect(turn(made, agent)).rejects.toBeInstanceOf(ClaudeRegionBlockedError)
    expect(query.sent).toHaveLength(1)
    expect(query.ended).toBe(false)
  })

  it('takes the next turn on a new process after the proxy changed', async () => {
    let proxy: string | undefined
    const made = await harness({ proxy: () => proxy })
    const agent = fakeAgent('one')
    const first = await finishedTurn(made, agent)
    await finishedTurn(made, agent)
    expect(made.queries).toHaveLength(1)
    proxy = (await proxyServer(made.trace.port)).address
    const second = await finishedTurn(made, agent)
    expect(made.queries).toHaveLength(2)
    expect(first.ended).toBe(true)
    expect([first.sent.length, second.sent.length]).toEqual([2, 1])
  })

  it('sends a side question only from a supported region, and through the proxy of now', async () => {
    let proxy: string | undefined
    const made = await harness({ proxy: () => proxy, keptMs: 0, recheckMs: 60_000 })
    const agent = fakeAgent('one')
    const first = await finishedTurn(made, agent)
    const ask = (question: string) => made.supervisor.sideQuestion(agent, 'default', undefined, question, new AbortController().signal)
    expect(await ask('one')).toBe('re: one')
    proxy = (await proxyServer(made.trace.port)).address
    expect(await ask('two')).toBe('re: two')
    expect(made.queries).toHaveLength(2)
    expect(first.ended).toBe(true)
    made.trace.answer = () => 'CN'
    await expect(ask('three')).rejects.toThrow(ClaudeRegionBlockedError)
    expect(made.queries.flatMap(query => query.askSideQuestion.mock.calls.map(call => call[0]))).toEqual(['one', 'two'])
  })

  it('stays on its process when the proxy changes with the check switched off', async () => {
    let proxy: string | undefined
    const made = await harness({ enabled: () => false, proxy: () => proxy })
    const agent = fakeAgent('one')
    await finishedTurn(made, agent)
    proxy = '127.0.0.1:9'
    await finishedTurn(made, agent)
    expect(made.queries).toHaveLength(1)
  })

  it('leaves idle and running processes while the answer is unknown, and ends both on an unsupported one', async () => {
    const made = await harness({ recheckMs: 10 })
    const idle = await finishedTurn(made, fakeAgent('one'))
    const stream = await turn(made, fakeAgent('two'))
    const active = made.queries[1]!
    const read = drain(stream).then(() => undefined, (error: unknown) => error)
    active.push(init)

    made.trace.answer = () => ({ status: 503, body: '' })
    const unknownFrom = made.trace.asked.length
    await vi.waitFor(() => { expect(made.trace.asked.length).toBeGreaterThan(unknownFrom + 3) })
    expect([idle.ended, active.ended]).toEqual([false, false])

    made.trace.answer = () => 'CN'
    const error = await read
    expect(error).toBeInstanceOf(ClaudeRegionBlockedError)
    expect((error as Error).message).toContain('stopped')
    await vi.waitFor(() => { expect([idle.ended, active.ended]).toEqual([true, true]) })
    expect(made.supervisor.snapshots()).toEqual([])

    // The last process ended, and the questions with it.
    await new Promise(done => { setTimeout(done, 30) })
    const asked = made.trace.asked.length
    await new Promise(done => { setTimeout(done, 50) })
    expect(made.trace.asked).toHaveLength(asked)
  })
})
