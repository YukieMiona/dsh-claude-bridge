import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Options, Query, SDKMessage, SDKUserMessage, SpawnOptions } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { GenerateOptions, StreamChunk } from '@deepseek-ai/dsh-llm'
import { AsyncQueue } from '../src/async-queue.ts'
import { ClaudeCodeAdapter } from '../src/adapter.ts'
import { CLAUDE_CODE_PRESET_ID } from '../src/constants.ts'
import type { ReviewComment } from '../src/review-comments.ts'
import { ALREADY_SENT_TO_CLAUDE, REATTACHED_TURN_LABEL } from '../src/turn-labels.ts'
import { readKeeperInfo } from '../src/keeper-client.ts'
import { ClaudeRegionBlockedError, RegionGate } from '../src/region-gate.ts'
import { detachedKeepers, KeeperClaudeProcess } from '../src/keeper-spawn.ts'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'
import { mountClaudeSteering } from '../src/steering.ts'
import { HeldSidecar } from './fixtures/held-sidecar.ts'
import { HostProcess, pageMessage, textOf } from './fixtures/host-queue.ts'
import { closeTraceServers, proxyServer, traceServer } from './region-trace.ts'
import { ClaudeSupervisor, MAX_STEERED_PROMPTS_PER_TURN, type ClaudeQueryFactory, type ClaudeTurnStreamEvent } from '../src/supervisor.ts'

const KEEPER = join(import.meta.dirname, '..', 'src', 'keeper.ts')

/** Stands in for the CLI behind the keeper; the SDK side is FakeQuery. */
const FAKE_CLAUDE = `
const rl = require('node:readline').createInterface({ input: process.stdin })
rl.on('line', line => {
  if (line.startsWith('answer ')) process.stdout.write(line.slice(7) + '\\n')
})
rl.on('close', () => process.exit(0))
process.on('SIGTERM', () => process.exit(143))
`

class FakeQuery extends AsyncQueue<SDKMessage> {
  readonly sent: SDKUserMessage[] = []
  readonly interrupt = vi.fn(async () => ({ still_queued: [] }))
  readonly setPermissionMode = vi.fn(async () => undefined)
  readonly initializationResult = vi.fn(async () => ({
    commands: [], agents: [], output_style: 'default', available_output_styles: [], models: [], account: {},
  }))
  readonly supportedCommands = vi.fn(async () => [])
  readonly getContextUsage = vi.fn(async () => ({ rawMaxTokens: 200_000, maxTokens: 200_000, model: 'claude-test' }))
  readonly process: KeeperClaudeProcess

  constructor(input: AsyncIterable<SDKUserMessage>, readonly options: Options, script: string) {
    super()
    // What the SDK does first: start the CLI through the plugin's spawner.
    this.process = options.spawnClaudeCodeProcess!({
      command: process.execPath, args: [script], cwd: '/', env: { PATH: process.env.PATH ?? '' }, signal: new AbortController().signal,
    } as SpawnOptions) as KeeperClaudeProcess
    void (async () => { for await (const message of input) this.sent.push(message) })()
  }

  // The SDK closes the CLI's stdin when the query closes.
  override close(): void {
    this.process.stdin.end()
    super.close()
  }
}

const roots: string[] = []
const supervisors: ClaudeSupervisor[] = []

afterEach(async () => {
  for (const supervisor of supervisors.splice(0)) await supervisor.dispose()
  // A detached keeper outlives its supervisor: end it through its scope-less pid.
  for (const root of roots.splice(0)) {
    // A crash can also leave a keeper without an adoption record.
    for (const name of readdirSync(join(root, 'keepers'))) {
      const info = readKeeperInfo(join(root, 'keepers', name))
      if (info?.exit === null) {
        try {
          process.kill(info.claudePid!, 'SIGKILL')
          process.kill(info.pid, 'SIGKILL')
        } catch {
          // Already gone.
        }
      }
    }
    rmSync(root, { recursive: true, force: true })
  }
})

interface HarnessOptions {
  /** The agent's status: a running DSH turn whose request has not come yet. */
  readonly status?: 'idle' | 'running'
  /** The session log both Hosts share (user/message events carry their time). */
  readonly events?: Array<{ type: string; data: unknown; seq: number; time: number }>
  readonly onQuery?: (query: FakeQuery) => void
  readonly idleTimeoutMs?: number
  /** The wait for a reattached turn's DSH turn (120 s in production). */
  readonly scheduledTurnAdoptionTimeoutMs?: number
  readonly regionGate?: RegionGate
}

function harness(root: string, hostStopping = false, harnessOptions: HarnessOptions = {}) {
  const script = join(root, 'fake-claude.cjs')
  writeFileSync(script, FAKE_CLAUDE)
  const queries: FakeQuery[] = []
  const create: ClaudeQueryFactory = ({ prompt, options }) => {
    const fake = new FakeQuery(prompt as AsyncIterable<SDKUserMessage>, options, script)
    queries.push(fake)
    harnessOptions.onQuery?.(fake)
    return fake as unknown as Query
  }
  const followups: Array<{ id: string; text: string }> = []
  const events = harnessOptions.events ?? [{ type: 'turn/start', data: { turn: 1 }, seq: 0, time: 1 }, { type: 'step/start', data: { turn: 1, step: 1 }, seq: 1, time: 2 }]
  const agent = {
    id: 'kept-session',
    status: harnessOptions.status ?? 'idle',
    inbox: { remove: vi.fn((_id: string) => true), append: vi.fn() },
    session: {
      header: { cwd: '/workspace' },
      snapshotEvents: () => Object.freeze([...events]),
      append: async (type: string, data: unknown) => ({ type, data, seq: 2, time: Date.now() }),
    },
    ctx: { tools: { register: () => () => undefined } },
    followup: vi.fn((message: { id: string; content: Array<{ text: string }> }) => {
      followups.push({ id: message.id, text: message.content[0]!.text })
    }),
  } as unknown as Agent
  const warnings: string[] = []
  const sidecar = new HeldSidecar({ root: join(root, 'sidecar') })
  const supervisor = new ClaudeSupervisor({
    runtime: { spawn: () => { throw new Error('the keeper path must not use the Host runtime') } },
    ...(harnessOptions.regionGate === undefined ? {} : { regionGate: harnessOptions.regionGate }),
    approval: { request: async () => 'allowed-once' },
    userQuestions: { ask: async () => ({ answers: [] }) },
    config: {
      // As the plugin wires it (index.ts): the gate, then the lookup.
      locateExecutable: async () => {
        await harnessOptions.regionGate?.ensure()
        return process.execPath
      },
      findExecutable: async () => process.execPath,
      idleTimeoutMs: harnessOptions.idleTimeoutMs ?? 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin',
      keeper: () => ({ root: join(root, 'keepers'), entry: KEEPER, scope: false }),
      ...(harnessOptions.scheduledTurnAdoptionTimeoutMs === undefined ? {} : { scheduledTurnAdoptionTimeoutMs: harnessOptions.scheduledTurnAdoptionTimeoutMs }),
    },
    queryFactory: create,
    sidecar,
    resolveAgent: id => (id === 'kept-session' ? agent : undefined),
    hostStopping: () => hostStopping,
    logger: { warn: message => { warnings.push(message) } },
  })
  supervisors.push(supervisor)
  return { supervisor, queries, agent, followups, warnings, events, sidecar }
}

function fixtureRoot(): string {
  // Short: the keeper's socket path must stay under the unix limit.
  const root = join(tmpdir(), `dshc-a-${randomUUID().slice(0, 8)}`)
  mkdirSync(root, { mode: 0o700 })
  roots.push(root)
  mkdirSync(join(root, 'keepers'), { mode: 0o700 })
  return root
}

const until = async (check: () => boolean, ms = 10_000): Promise<void> => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}

const init = { type: 'system', subtype: 'init', session_id: 'claude-1', claude_code_version: '2.1.337', cwd: '/workspace', capabilities: ['msg_lifecycle_v1'] } as unknown as SDKMessage
const result = (text: string, promptUuid?: string) => ({
  type: 'result', subtype: 'success', session_id: 'claude-1', result: text, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 }, user_message_uuid: promptUuid,
}) as unknown as SDKMessage

async function drain(stream: AsyncIterable<ClaudeTurnStreamEvent>): Promise<ClaudeTurnStreamEvent[]> {
  const events: ClaudeTurnStreamEvent[] = []
  for await (const event of stream) events.push(event)
  return events
}

describe('Claude across a Host restart', { timeout: 20_000 }, () => {
  it.each(['takeover', 'adoption', 'steering'])('sends only the prompt that never reached the keeper after a crash: %s', async path => {
    const root = fixtureRoot()
    const first = harness(root)
    const original = await first.supervisor.runTurn({ agent: first.agent, prompt: 'one', messageId: 'first' })
    const query = first.queries[0]!
    await until(() => query.sent.length === 1)
    await query.process.claimed()
    const parts = [{ id: 'first', prompt: 'one' }]
    if (path === 'steering') {
      // A split SDK write reaches the keeper. The steered message does not.
      const frame = JSON.stringify(query.sent[0])
      query.process.stdin.write(frame.slice(0, -1))
      query.process.stdin.write('}\n')
      expect(first.supervisor.deliverSteering(first.agent.id as string, 'two', ['second'])).toBe('delivered')
      await until(() => query.sent.length === 2)
      parts.push({ id: 'second', prompt: 'two' })
    }
    query.process.detach()
    await query.process.waitForExit(AbortSignal.timeout(5_000))
    await first.supervisor.dispose()
    await drain(original).catch(() => undefined)
    const second = harness(root)
    if (path === 'adoption') {
      await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      expect(second.followups).toEqual([])
    }
    const stream = await second.supervisor.runTurn({ agent: second.agent, inputs: {
      parts, compose: fresh => fresh.map(item => item.prompt).join(' '),
    } })
    const adopted = second.queries[0]!
    expect(adopted.process.dir).toBe(query.process.dir)
    await vi.waitFor(() => { expect(adopted.sent.map(item => item.message.content)).toEqual([path === 'steering' ? 'two' : 'one']) })
    adopted.push(init)
    adopted.push(result('done', adopted.sent[0]!.uuid))
    expect((await drain(stream)).at(-1)).toMatchObject({ type: 'complete', text: 'done' })
  })

  it('takes the same Claude and its buffered result on a turn after a Host crash', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const original = await first.supervisor.runTurn({ agent: first.agent, prompt: 'first', messageId: 'alpha', model: 'opus' })
    const query = first.queries[0]!
    await until(() => query.sent.length === 1)
    const prompt = query.sent[0]!
    // The SDK sent the prompt but never consumed its result. Drop only the
    // socket, as in a crash: no supervisor unload and no adopt record from it.
    query.process.stdin.write(`${JSON.stringify(prompt)}\n`)
    const buffered = new Promise<void>(resolve => { query.process.stdout.once('data', () => { resolve() }) })
    query.process.stdin.write(`answer ${JSON.stringify(result('kept answer', prompt.uuid))}\n`)
    await buffered
    const dir = query.process.dir
    const pid = readKeeperInfo(dir)!.claudePid
    query.process.detach()
    await query.process.waitForExit(AbortSignal.timeout(5_000))
    await first.supervisor.dispose()
    await drain(original).catch(() => undefined)

    const second = harness(root)
    const stream = await second.supervisor.runTurn({ agent: second.agent, model: 'opus', inputs: {
      parts: [{ id: 'alpha', prompt: 'first' }, { id: 'resume', prompt: 'resume', autoResume: true }],
      compose: () => 'unexpected duplicate',
    } })
    const adopted = second.queries[0]!
    expect(adopted.process.dir).toBe(dir)
    expect(readKeeperInfo(dir)!.claudePid).toBe(pid)
    const replay = await new Promise<Buffer>(resolve => { adopted.process.stdout.once('data', resolve) })
    adopted.push(init)
    adopted.push(JSON.parse(replay.toString()) as SDKMessage)
    expect((await drain(stream)).at(-1)).toMatchObject({ type: 'complete', text: 'kept answer' })
    expect(adopted.sent).toEqual([])
    const next = await second.supervisor.runTurn({ agent: second.agent, prompt: 'second', model: 'opus' })
    await until(() => adopted.sent.length === 1)
    adopted.push(result('second answer', adopted.sent[0]!.uuid))
    expect((await drain(next)).at(-1)).toMatchObject({ type: 'complete', text: 'second answer' })
    expect(readdirSync(join(root, 'keepers'))).toHaveLength(1)
  })

  it('adopts an idle Claude after a Host crash without asking for a turn', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const original = await first.supervisor.runTurn({ agent: first.agent, prompt: 'first', messageId: 'alpha' })
    const query = first.queries[0]!
    await until(() => query.sent.length === 1)
    query.process.stdin.write(`${JSON.stringify(query.sent[0])}\n`)
    query.push(init)
    query.push(result('done', query.sent[0]!.uuid))
    await drain(original)
    query.process.detach()
    await query.process.waitForExit(AbortSignal.timeout(5_000))
    await first.supervisor.dispose()
    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries[0]?.process.dir).toBe(query.process.dir)
    expect(second.followups).toEqual([])
    await second.supervisor.disposeSession('kept-session')
  })

  it('does not start a second Claude or take a live Host’s keeper for the same session', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const original = await first.supervisor.runTurn({ agent: first.agent, prompt: 'first' })
    const query = first.queries[0]!
    await until(() => query.sent.length === 1)
    await query.process.startProxy()
    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    await expect(second.supervisor.supportedCommands(second.agent)).rejects.toThrow(/keeper/)
    expect(readdirSync(join(root, 'keepers'))).toHaveLength(1)
    query.push(init)
    query.push(result('still here', query.sent[0]!.uuid))
    expect((await drain(original)).at(-1)).toMatchObject({ type: 'complete', text: 'still here' })
    await first.supervisor.disposeSession('kept-session')
  })

  it('leaves a mid-turn Claude running on unload and records the turn for the next Host', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    const kept = first.queries[0]!.process
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    expect(kept.detached).toBe(true)
    await new Promise(resolve => setTimeout(resolve, 300))
    const left = detachedKeepers(join(root, 'keepers'))
    expect(left).toHaveLength(1)
    expect(left[0]!.record).toMatchObject({ sessionId: 'kept-session', model: 'default', midTurn: true })
    expect(left[0]!.record.promptUuids).toContain(promptUuid)
    expect(readKeeperInfo(left[0]!.dir)).toMatchObject({ exit: null })
  })

  it('marks only a running turn in a live keeper as kept, for the idle restart', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    expect(first.supervisor.snapshots()[0]).toMatchObject({ state: 'running', keptTurn: true })
    first.queries[0]!.push(result('done', first.queries[0]!.sent[0]!.uuid!))
    await drain(await turn)
    // The keeper stays up while idle; a later turn of another agent in this
    // session must not count as held by it.
    expect(first.supervisor.snapshots()[0]!.keptTurn).toBeUndefined()
    await first.supervisor.disposeSession('kept-session')
  })

  it('ends Claude on any other end, such as a session reset', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const kept = first.queries[0]!.process
    await first.supervisor.disposeSession('kept-session')
    await drain(await turn).catch(() => undefined)
    await kept.waitForExit(AbortSignal.timeout(8_000))
    expect(kept.detached).toBe(false)
    // Ended by SIGTERM: exit 143 once the stand-in set its handler, the signal before.
    expect(kept.exitCode === 143 || kept.signalCode === 'SIGTERM').toBe(true)
    expect(detachedKeepers(join(root, 'keepers'))).toEqual([])
  })

  it('adopts the kept Claude after a restart and closes the reattached turn on the old prompt', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    await until(() => readKeeperInfo(first.queries[0]!.process.dir) !== undefined)
    const claudePid = readKeeperInfo(first.queries[0]!.process.dir)!.claudePid
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    await second.supervisor.adoptKeepers(async id => (id === 'kept-session' ? second.agent : undefined), join(root, 'keepers'))
    expect(second.queries).toHaveLength(1)
    const adopted = second.queries[0]!.process
    expect(adopted.dir).toBe(first.queries[0]!.process.dir)
    // The same Claude, reached through the same keeper.
    expect(readKeeperInfo(adopted.dir)!.claudePid).toBe(claudePid)
    expect(detachedKeepers(join(root, 'keepers'))).toEqual([])

    await until(() => second.followups.length === 1)
    expect(second.followups[0]!.text).toMatch(/DSH restarted while Claude Code was working/)
    const shown = second.supervisor.runTurn({ agent: second.agent, prompt: second.followups[0]!.text, messageId: second.followups[0]!.id, model: 'default' })
    const events = drain(await shown)
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('done after the restart', promptUuid))
    const output = await events
    expect(output.at(-1)).toMatchObject({ type: 'complete', text: 'done after the restart' })
    // Nothing was sent: the CLI was already working on the earlier prompt.
    expect(second.queries[0]!.sent).toEqual([])
  })

  it('draws the kept turn first and then sends the message that waited to the same Claude', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const firstHost = new HostProcess([], { agent: first.agent }).open()
    firstHost.agent.followup(pageMessage('work on it'))
    const alpha = firstHost.startTurn()!
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', messageId: alpha.id as string, model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    firstHost.agent.followup(pageMessage('beta please'))
    firstHost.stop()
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    const secondHost = new HostProcess(firstHost.log, { agent: second.agent }).open()
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => secondHost.waiting.length === 2)
    const run = async (answer: () => SDKMessage) => {
      const message = secondHost.startTurn()!
      const events = drain(await second.supervisor.runTurn({ agent: second.agent, prompt: textOf(message)!, messageId: message.id as string, model: 'default' }))
      second.queries[0]!.push(init)
      if (textOf(message) !== REATTACHED_TURN_LABEL) await until(() => second.queries[0]!.sent.length === 1)
      second.queries[0]!.push(answer())
      const last = (await events).at(-1)
      secondHost.endTurn()
      return { asked: textOf(message), last }
    }
    expect(await run(() => result('the rest of alpha', promptUuid))).toMatchObject({
      asked: REATTACHED_TURN_LABEL, last: { type: 'complete', text: 'the rest of alpha' },
    })
    expect(second.queries[0]!.sent).toEqual([])
    expect(await run(() => result('beta done', second.queries[0]!.sent[0]!.uuid!))).toMatchObject({
      asked: 'beta please', last: { type: 'complete', text: 'beta done' },
    })
    expect(second.queries).toHaveLength(1)
    expect(JSON.stringify(second.queries[0]!.sent.map(item => item.message.content))).toContain('beta please')
    expect(second.queries[0]!.sent).toHaveLength(1)
    expect(secondHost.waiting).toEqual([])
  })

  it('gives a message back that was steered before the prompt of the turn reached Claude', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const firstHost = new HostProcess([], { agent: first.agent }).open()
    const noFiles = { imageLimits: { maxImagesPerMessage: 4 }, readImage: vi.fn(), fileHostPath: vi.fn() } as never
    mountClaudeSteering(firstHost.ctx, first.supervisor, noFiles, () => false, message => { throw new Error(message) })
    firstHost.agent.followup(pageMessage('work on it'))
    const alpha = firstHost.startTurn()!
    const held = first.sidecar.hold()
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', messageId: alpha.id as string, model: 'default' }).then(drain).catch(() => undefined)
    await held.reached
    firstHost.agent.inbox.append('next-step', pageMessage('beta please'))
    await new Promise(resolve => setTimeout(resolve, 50))
    firstHost.stop()
    const unloading = first.supervisor.dispose()
    held.release()
    await unloading
    await turn
    expect(first.queries[0]!.sent).toEqual([])

    const second = harness(root)
    const secondHost = new HostProcess(firstHost.log, { agent: second.agent }).open()
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    // Claude is idle, so no turn is asked for in front of the message.
    expect(secondHost.waiting).toEqual(['beta please'])
  })

  it('attaches to a kept Claude and draws its turn while the region is unknown', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    await until(() => readKeeperInfo(first.queries[0]!.process.dir) !== undefined)
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    // A SOCKS proxy cannot be asked through: every check answers "unknown".
    const regionGate = new RegionGate({ enabled: () => true, proxy: () => 'socks5://127.0.0.1:9', retryMs: 5 })
    const second = harness(root, false, { regionGate })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    const shown = second.supervisor.runTurn({ agent: second.agent, prompt: second.followups[0]!.text, messageId: second.followups[0]!.id, model: 'default' })
    const events = drain(await shown)
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('done after the restart', promptUuid))
    expect((await events).at(-1)).toMatchObject({ type: 'complete', text: 'done after the restart' })
    // A new prompt is a new request, and that one is refused.
    await expect(second.supervisor.runTurn({ agent: second.agent, prompt: 'and now this', model: 'default' })).rejects.toThrow('region')
  })

  it('keeps the proxy a kept Claude started with: checks it after the restart, and takes the next turn on a new process', async () => {
    const trace = await traceServer({ ipv6: false })
    const proxies = [await proxyServer(trace.port, 'user:proxy-password'), await proxyServer(trace.port)]
    const gate = (proxy: string) => new RegionGate({ enabled: () => true, proxy: () => proxy, endpoint: trace.endpoint, retryMs: 5, recheckMs: 60_000 })
    const root = fixtureRoot()
    try {
      const first = harness(root, false, { regionGate: gate(`http://user:proxy-password@${proxies[0]!.address}`) })
      const read = drain(await first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' }))
      await until(() => first.queries[0]!.sent.length === 1)
      first.queries[0]!.push(init)
      first.queries[0]!.push(result('done', first.queries[0]!.sent[0]!.uuid!))
      await read
      const { process: kept } = first.queries[0]!
      await until(() => readKeeperInfo(kept.dir) !== undefined)
      await first.supervisor.dispose()
      const asked = proxies[0]!.targets.length
      const files = readdirSync(kept.dir).filter(name => name !== 'keeper.sock')
      expect(files).toContain('adopt.json')
      expect(files.filter(name => readFileSync(join(kept.dir, name), 'utf8').includes('proxy-password'))).toEqual([])

      const second = harness(root, false, { regionGate: gate(proxies[1]!.address) })
      await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      expect(second.queries[0]!.process.dir).toBe(kept.dir)
      await until(() => proxies[0]!.targets.length === asked + 1)

      const next = drain(await second.supervisor.runTurn({ agent: second.agent, prompt: 'and now this', model: 'default' }))
      await until(() => second.queries[1]?.sent.length === 1)
      expect(second.queries[0]!.sent).toEqual([])
      expect(second.queries[1]!.process.dir).not.toBe(kept.dir)
      second.queries[1]!.push(init)
      second.queries[1]!.push(result('done too', second.queries[1]!.sent[0]!.uuid!))
      await next
    } finally {
      await closeTraceServers()
    }
  })

  it('ends Claude with no time for a last report when the region is not supported', async () => {
    const trace = await traceServer({ ipv6: false })
    const regionGate = new RegionGate({ enabled: () => true, proxy: () => undefined, endpoint: trace.endpoint, recheckMs: 20 })
    const { supervisor, agent, queries } = harness(fixtureRoot(), false, { regionGate })
    try {
      const read = drain(await supervisor.runTurn({ agent, prompt: 'work on it', model: 'default' })).then(() => undefined, (error: unknown) => error)
      await until(() => queries.length === 1)
      queries[0]!.push(init)
      await until(() => readKeeperInfo(queries[0]!.process.dir) !== undefined)
      trace.answer = () => 'CN'
      expect(await read).toBeInstanceOf(ClaudeRegionBlockedError)
      await until(() => queries[0]!.process.signalCode !== null || queries[0]!.process.exitCode !== null)
      expect(queries[0]!.process.signalCode).toBe('SIGKILL')
    } finally {
      await closeTraceServers()
    }
  })

  it('lets the reattached turn take steered messages, whatever the earlier turn owned', async () => {
    // 2026-12-10: the reattached turn inherited every prompt the process had
    // open, the bound counted those, and a subagent's notice was refused.
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    for (let index = 0; index < MAX_STEERED_PROMPTS_PER_TURN; index += 1) first.supervisor.deliverSteering(first.agent.id as string, `notice ${index}`)
    expect(first.supervisor.canSteer(first.agent.id as string)).toBe(false)
    await until(() => readKeeperInfo(first.queries[0]!.process.dir) !== undefined)
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    await second.supervisor.adoptKeepers(async id => (id === 'kept-session' ? second.agent : undefined), join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    const shown = second.supervisor.runTurn({ agent: second.agent, prompt: second.followups[0]!.text, messageId: second.followups[0]!.id, model: 'default' })
    const events = drain(await shown)
    second.queries[0]!.push(init)
    await until(() => second.supervisor.canSteer(second.agent.id as string))
    expect(second.supervisor.deliverSteering(second.agent.id as string, 'subagent finished')).toBe('delivered')
    second.queries[0]!.push(result('done', first.queries[0]!.sent[0]!.uuid!))
    await events
  })

  it('shows the result Claude wrote while no Host was attached in the reattached turn', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    // The replay arrives before DSH opens the turn to draw it in.
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('finished while DSH was down', promptUuid))
    await new Promise(resolve => setTimeout(resolve, 200))
    await until(() => second.followups.length === 1)
    const shown = await drain(await second.supervisor.runTurn({ agent: second.agent, prompt: second.followups[0]!.text, messageId: second.followups[0]!.id, model: 'default' }))
    expect(shown.at(-1)).toMatchObject({ type: 'complete', text: 'finished while DSH was down' })
  })

  it('lets a user turn that comes before the adoption pass take the kept Claude over', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const oldUuid = first.queries[0]!.sent[0]!.uuid!
    const dir = first.queries[0]!.process.dir
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    const userTurn = second.supervisor.runTurn({ agent: second.agent, prompt: 'and now this', model: 'default' })
    await until(() => second.queries.length === 1)
    expect(second.queries[0]!.process.dir).toBe(dir)
    expect(detachedKeepers(join(root, 'keepers'))).toEqual([])
    await until(() => second.queries[0]!.sent.length === 1)
    const newUuid = second.queries[0]!.sent[0]!.uuid!
    const events = drain(await userTurn)
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('the old answer', oldUuid))
    second.queries[0]!.push(result('the new answer', newUuid))
    const output = await events
    expect(output.at(-1)).toMatchObject({ type: 'complete', text: 'the new answer' })
    // The adoption pass that runs later finds nothing left to take.
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toHaveLength(1)
  })

  it('does not end a kept mid-turn Claude when the taking-over turn asks for another model', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const dir = first.queries[0]!.process.dir
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    void second.supervisor.runTurn({ agent: second.agent, prompt: 'now on opus', model: 'opus' }).catch(() => undefined)
    await until(() => second.queries.length >= 1)
    await until(() => second.queries[0]!.sent.length === 1)
    expect(second.queries).toHaveLength(1)
    expect(second.queries[0]!.process.dir).toBe(dir)
    expect(second.queries[0]!.process.killed).toBe(false)
    expect(readKeeperInfo(dir)).toMatchObject({ exit: null })
  })

  // The Host's real order at a restart: it aborts the running turn first
  // (dsh-agent-loop teardown, reason { kind: 'disposed' }), then unloads the
  // plugin. Seen live 2026-12-05: the abort was read as a user stop and the
  // kept Claude was killed before dispose() could detach it.
  it.each([
    ['a Host stop', { kind: 'disposed' }, true, true],
    ['a subagent whose parent goes with the Host', { kind: 'parent' }, true, true],
    ['a user stop', { kind: 'user' }, true, false],
    ['an agent disposed while the Host stays up', { kind: 'disposed' }, false, false],
  ] as const)('on the turn abort of %s, keeps Claude only when the Host stops', async (_name, reason, stopping, keeps) => {
    const root = fixtureRoot()
    const first = harness(root, stopping)
    const abort = new AbortController()
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default', signal: abort.signal })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    const kept = first.queries[0]!.process
    const ready = until(() => readKeeperInfo(kept.dir)?.claudePid !== undefined)
    await ready
    abort.abort(reason)
    await drain(await turn).catch(() => undefined)
    // Ended means an exit code, or a signal when SIGTERM came before the
    // stand-in set its handler.
    await until(() => kept.detached || kept.exitCode !== null || kept.signalCode !== null)
    if (keeps) {
      expect(kept.detached).toBe(true)
      await first.supervisor.dispose()
      await new Promise(resolve => setTimeout(resolve, 300))
      const left = detachedKeepers(join(root, 'keepers'))
      expect(left).toHaveLength(1)
      expect(left[0]!.record).toMatchObject({ midTurn: true })
      expect(left[0]!.record.promptUuids).toContain(promptUuid)
      expect(readKeeperInfo(kept.dir)).toMatchObject({ exit: null })
      expect(first.queries[0]!.interrupt).not.toHaveBeenCalled()
    } else {
      await kept.waitForExit(AbortSignal.timeout(8_000))
      expect(kept.detached).toBe(false)
      expect(detachedKeepers(join(root, 'keepers'))).toEqual([])
    }
  })

  it('adopts the kept Claude when a metadata request comes before the adoption pass', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    const dir = first.queries[0]!.process.dir
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    // The page asks for the session's commands as it loads.
    await second.supervisor.supportedCommands(second.agent)
    expect(second.queries).toHaveLength(1)
    expect(second.queries[0]!.process.dir).toBe(dir)
    expect(detachedKeepers(join(root, 'keepers'))).toEqual([])
    await until(() => second.followups.length === 1)
    expect(second.followups[0]!.text).toMatch(/DSH restarted while Claude Code was working/)
    // The adoption pass that runs later finds nothing left to take.
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toHaveLength(1)
  })

  it('adopts an idle Claude without opening a turn', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'hi', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    first.queries[0]!.push(result('hello', first.queries[0]!.sent[0]!.uuid!))
    await drain(await turn)
    await first.supervisor.dispose()

    const left = detachedKeepers(join(root, 'keepers'))
    expect(left[0]!.record.midTurn).toBe(false)
    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toHaveLength(1)
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(second.followups).toEqual([])
  })

  it.each([
    ['a known start time', 0],
    ['a start time ahead of the clock', 3_600_000],
    ['no readable start time', undefined],
  ])('keeps the window of a newer process when an adopted, older Claude with %s reports its own', async (_case, ahead) => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'hi', model: 'opus' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    first.queries[0]!.push(result('hello', first.queries[0]!.sent[0]!.uuid!))
    await drain(await turn)
    await first.supervisor.dispose()

    const second = harness(root)
    const other = { ...second.agent, id: 'new-session' } as unknown as Agent
    const fresh = second.supervisor.runTurn({ agent: other, prompt: 'new', model: 'opus' })
    await until(() => second.queries.length === 1 && second.queries[0]!.sent.length === 1)
    second.queries[0]!.getContextUsage.mockResolvedValue({ rawMaxTokens: 680_000, maxTokens: 680_000, model: 'claude-opus-b' })
    second.queries[0]!.push({ ...init, session_id: 'claude-2' } as unknown as SDKMessage)
    second.queries[0]!.push({ ...result('new', second.queries[0]!.sent[0]!.uuid!), session_id: 'claude-2' } as unknown as SDKMessage)
    await drain(await fresh)
    await until(() => second.supervisor.contextWindow('opus') === 680_000)

    // The kept Claude started before the new one, although this Host attached to it later.
    const { dir } = detachedKeepers(join(root, 'keepers'))[0]!
    const info = join(dir, 'keeper.json')
    if (ahead !== undefined) {
      const known = readKeeperInfo(dir)!
      writeFileSync(info, JSON.stringify({ ...known, startedAt: known.startedAt + ahead }))
    }
    await second.supervisor.adoptKeepers(async () => {
      if (ahead === undefined) renameSync(info, `${info}.away`)
      return second.agent
    }, join(root, 'keepers'))
    if (ahead === undefined) renameSync(`${info}.away`, info)
    const kept = second.supervisor.runTurn({ agent: second.agent, prompt: 'again', model: 'opus' })
    await until(() => second.queries.length === 2 && second.queries[1]!.sent.length === 1)
    second.queries[1]!.getContextUsage.mockResolvedValue({ rawMaxTokens: 340_000, maxTokens: 340_000, model: 'claude-opus-a' })
    second.queries[1]!.push(init)
    second.queries[1]!.push(result('again', second.queries[1]!.sent[0]!.uuid!))
    await drain(await kept)
    await until(() => second.supervisor.contextWindow('claude-opus-a') === 340_000)
    expect(second.supervisor.contextWindow('opus')).toBe(680_000)
  })

  it('adopts an idle Claude as idle although a steered prompt was folded into the last turn', async () => {
    // 2026-12-10: the steered prompt stayed in sentPrompts, the record said
    // mid-turn, and an idle Claude came back with a turn that never ended.
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'hi', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    expect(first.supervisor.deliverSteering(first.agent.id as string, 'also this')).toBe('delivered')
    await until(() => first.queries[0]!.sent.length === 2)
    first.queries[0]!.push(result('hello', first.queries[0]!.sent[0]!.uuid!))
    await drain(await turn)
    await first.supervisor.dispose()

    expect(detachedKeepers(join(root, 'keepers'))[0]!.record.midTurn).toBe(false)
    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(second.followups).toEqual([])
  })

  it('leaves a keeper of a session it cannot open to its orphan limit', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'hi', model: 'default' })
    await until(() => first.queries.length === 1)
    first.queries[0]!.push(init)
    await until(() => first.queries[0]!.sent.length === 1)
    await first.supervisor.dispose()
    await drain(await turn).catch(() => undefined)

    const second = harness(root)
    await second.supervisor.adoptKeepers(async () => undefined, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    expect(detachedKeepers(join(root, 'keepers'))).toHaveLength(1)
  })
})

describe('keeper adoption pass order', () => {
  /** A detached keeper on disk whose pid is a sleeping child: alive, but
   *  never attached, since every agent here resolves to undefined. */
  const sleepers: ChildProcess[] = []
  afterEach(() => { for (const child of sleepers.splice(0)) child.kill() })
  function fakeKeeper(keepers: string, name: string, sessionId: string, midTurn: boolean, startedAt: number): void {
    const dir = join(keepers, name)
    mkdirSync(dir, { mode: 0o700 })
    const sleeper = spawn('sleep', ['60'], { stdio: 'ignore' })
    sleepers.push(sleeper)
    writeFileSync(join(dir, 'keeper.json'), JSON.stringify({ pid: sleeper.pid, claudePid: sleeper.pid, sessionId, startedAt, exit: null }))
    writeFileSync(join(dir, 'adopt.json'), JSON.stringify({ sessionId, model: 'default', midTurn, promptUuids: [] }))
  }

  it('resolves every agent at once, mid-turn keepers first, and retries a refused resume', async () => {
    const root = fixtureRoot()
    const keepers = join(root, 'keepers')
    fakeKeeper(keepers, 'a', 'idle-session', false, 3)
    fakeKeeper(keepers, 'b', 'busy-session', true, 1)
    const { supervisor } = harness(root)
    const calls: string[] = []
    let refusals = 0
    let release: () => void = () => undefined
    const gate = new Promise<void>(done => { release = done })
    const pass = supervisor.adoptKeepers(async sessionId => {
      calls.push(sessionId)
      if (sessionId === 'busy-session' && refusals === 0) {
        refusals += 1
        throw new Error('session not loaded yet')
      }
      await gate
      return undefined
    }, keepers, { attempts: 3, delayMs: 1 })
    // Both resumes start before either finishes; the mid-turn one goes first.
    await until(() => calls.length >= 2)
    expect(calls.slice(0, 2)).toEqual(['busy-session', 'idle-session'])
    release()
    await pass
    expect(calls.filter(id => id === 'busy-session')).toHaveLength(2)
    await supervisor.dispose()
  })
})

// What the kept or new Claude RECEIVES (the fake SDK query's sent list) and
// what DSH shows, when the turns come through the real adapter after a
// restart. Every DSH message id counts as received only by the Claude
// conversation that got it (resume redesign, S5-S11).
describe('inputs Claude receives through the adapter after a restart', { timeout: 30_000 }, () => {
  type Events = NonNullable<HarnessOptions['events']>
  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  const reply = (id: string, text: string) => ({ id, role: 'assistant', content: [{ type: 'text', text }] })
  const AUTO_TEXT = 'Continue from where you left off.'

  /** A session log with turn markers; `say` adds a user/message event now. */
  function sessionLog() {
    const events: Events = [{ type: 'turn/start', data: { turn: 1 }, seq: 0, time: 1 }, { type: 'step/start', data: { turn: 1, step: 1 }, seq: 1, time: 2 }]
    const say = (id: string, text: string, kind = 'user') => {
      const message = { id, role: 'user', content: [{ type: 'text', text }], source: { kind } }
      events.push({ type: 'user/message', data: message, seq: events.length, time: Date.now() })
      return message
    }
    return { events, say }
  }

  function adapterFor(h: ReturnType<typeof harness>, comments: ReviewComment[] = []): ClaudeCodeAdapter {
    return new ClaudeCodeAdapter(
      h.supervisor,
      { currentInitiator: () => h.agent, get: () => h.agent } as never,
      { imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 1_000_000, mediaTypes: ['image/png'] }, readImage: async () => { throw new Error('no images') }, fileHostPath: () => '/dev/null' } as never,
      () => CLAUDE_CODE_PRESET_ID,
      () => comments.splice(0),
      async () => 'plugin',
      undefined,
      undefined,
      undefined,
      () => false,
    )
  }

  function request(messages: unknown[], signal?: AbortSignal): GenerateOptions {
    return { provider: 'claude', model: 'default', messages: messages as GenerateOptions['messages'], sessionId: 'kept-session' as never, ...(signal === undefined ? {} : { signal }) }
  }

  async function collect(stream: AsyncIterable<StreamChunk>): Promise<StreamChunk[]> {
    const chunks: StreamChunk[] = []
    for await (const chunk of stream) chunks.push(chunk)
    return chunks
  }

  const textOf = (message: SDKUserMessage): string => {
    const content = message.message.content
    return typeof content === 'string' ? content : content.map(block => (block.type === 'text' ? block.text : '')).join('\n')
  }
  const everythingSent = (h: ReturnType<typeof harness>) => h.queries.flatMap(query => query.sent.map(textOf))

  /** The first Host sends 'deploy X' through the adapter; the CLI starts its
   *  turn (system/init after the prompt) and the Host leaves it running in a
   *  keeper. `legacy` rewrites the record as the installed plugin writes it:
   *  no ids. `steer`: the person also steers 'and also Z' into the turn, which
   *  the CLI has not started at the unload. Returns the prompts' CLI uuids and
   *  the shared log. */
  async function keptDeployX(root: string, legacy: boolean, steer = false) {
    const log = sessionLog()
    const Q = log.say('q-1', 'q')
    const A = reply('a-1', 'a')
    log.events.push({ type: 'assistant/message', data: A, seq: log.events.length, time: Date.now() })
    const DEPLOY = log.say('deploy-x', 'deploy X')
    const first = harness(root, false, { events: log.events })
    const turn = collect(adapterFor(first).stream(request([Q, A, DEPLOY])))
    await until(() => first.queries.length === 1)
    await until(() => first.queries[0]!.sent.length === 1)
    expect(textOf(first.queries[0]!.sent[0]!)).toContain('deploy X')
    const promptUuid = first.queries[0]!.sent[0]!.uuid!
    first.queries[0]!.push(init)
    // This CLI reports prompt lifecycles: it started the turn of 'deploy X'.
    first.queries[0]!.push({ type: 'command_lifecycle', command_uuid: promptUuid, state: 'started', session_id: 'claude-1' } as unknown as SDKMessage)
    // The pump has handled both frames once a frame pushed after them is
    // taken from the queue (it reads one at a time).
    first.queries[0]!.push({ type: 'prompt_suggestion', suggestion: 'marker' } as unknown as SDKMessage)
    await until(() => !first.queries[0]!.queued(() => true))
    await sleep(100)
    if (steer) {
      expect(first.supervisor.deliverSteering('kept-session', 'and also Z', ['steer-z'])).toBe('delivered')
      await until(() => first.queries[0]!.sent.length === 2)
    }
    const steeredUuid = first.queries[0]!.sent[1]?.uuid
    const STEER = steer ? [log.say('steer-z', 'and also Z')] : []
    await first.supervisor.dispose()
    await turn.catch(() => undefined)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    expect(kept!.record.midTurn).toBe(true)
    // The CLI started the turn: the id is bound to its Claude session.
    expect(kept!.record).toMatchObject({ claudeSessionId: 'claude-1', messageIds: ['deploy-x'] })
    if (legacy) {
      const { sessionId, model, midTurn, promptUuids } = kept!.record
      writeFileSync(join(kept!.dir, 'adopt.json'), JSON.stringify({ sessionId, model, midTurn, promptUuids }))
      // Nor did that plugin keep the ids in its sidecar.
      const sidecar = join(root, 'sidecar', `${Buffer.from('kept-session').toString('base64url')}.json`)
      const { received, ...older } = JSON.parse(readFileSync(sidecar, 'utf8')) as { received?: { messageIds: string[] } }
      expect(received?.messageIds).toEqual(['deploy-x'])
      writeFileSync(sidecar, JSON.stringify(older))
    }
    // The restart takes a moment: messages typed after it are newer than the record.
    await sleep(30)
    return { promptUuid, steeredUuid, log, Q, A, DEPLOY, STEER }
  }

  const ORDERS = [
    ['the auto-resume request reaches the supervisor before the adoption pass', 'before'],
    ['the adoption pass has started but has not registered its entry', 'during'],
    ['the adoption pass is done first', 'after'],
  ] as const
  const RECORDS = [['a record with session-bound ids', false], ['a record without ids (installed plugin)', true]] as const

  describe.each(RECORDS)('%s', (_record, legacy) => {
    it.each(ORDERS)('S5/S6/S7: draws the kept turn in the auto-resume turn and sends nothing: %s', async (_name, order) => {
      const root = fixtureRoot()
      const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
      const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
      let chunks: Promise<StreamChunk[]> | undefined
      let adapter: ClaudeCodeAdapter | undefined
      const second = harness(root, false, {
        status: 'running',
        events: log.events,
        onQuery: () => {
          // Inside the adoption's process start: its entry is not registered yet.
          if (order === 'during' && chunks === undefined) chunks = collect(adapter!.stream(request([Q, A, DEPLOY, AUTO])))
        },
      })
      adapter = adapterFor(second)
      if (order === 'before') chunks = collect(adapter.stream(request([Q, A, DEPLOY, AUTO])))
      if (order !== 'before') await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      if (order === 'after') chunks = collect(adapter.stream(request([Q, A, DEPLOY, AUTO])))
      await until(() => second.queries.length === 1)
      second.queries[0]!.push(init)
      await sleep(300)
      expect(everythingSent(second)).toEqual([])
      second.queries[0]!.push(result('done after the restart', promptUuid))
      const output = JSON.stringify(await chunks!)
      expect(output).toContain('done after the restart')
      expect(output).not.toContain(ALREADY_SENT_TO_CLAUDE)
      expect(everythingSent(second)).toEqual([])
      expect(second.followups).toEqual([])

      // A message typed after the restart still goes, alone.
      const NEW = log.say('n-1', 'and also Y')
      const next = collect(adapter.stream(request([Q, A, DEPLOY, AUTO, reply('a-2', 'done after the restart'), NEW])))
      await until(() => second.queries[0]!.sent.length === 1)
      await sleep(150)
      expect(everythingSent(second)).toEqual(['and also Y'])
      second.queries[0]!.push(result('Y done', second.queries[0]!.sent[0]!.uuid!))
      expect(JSON.stringify(await next)).toContain('Y done')
    })

    it('S3/S5/S6/S7: a reattached follow-up drawn first; the later auto-resume shows one line and sends nothing', async () => {
      const root = fixtureRoot()
      const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
      const second = harness(root, false, { events: log.events })
      const adapter = adapterFor(second)
      await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      await until(() => second.followups.length === 1)
      const LABEL = log.say(second.followups[0]!.id, second.followups[0]!.text)
      const drawn = collect(adapter.stream(request([Q, A, DEPLOY, LABEL])))
      second.queries[0]!.push(init)
      await sleep(200)
      second.queries[0]!.push(result('done after the restart', promptUuid))
      expect(JSON.stringify(await drawn)).toContain('done after the restart')

      const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
      const resumed = JSON.stringify(await collect(adapter.stream(request([Q, A, DEPLOY, LABEL, reply('a-2', 'done after the restart'), AUTO]))))
      expect(resumed.split(ALREADY_SENT_TO_CLAUDE)).toHaveLength(2)
      expect(everythingSent(second)).toEqual([])
    })

    it('S6/S7: the owner types a new message before the auto-resume; only that message goes', async () => {
      const root = fixtureRoot()
      const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
      const second = harness(root, false, { status: 'running', events: log.events })
      const adapter = adapterFor(second)
      await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      const NEW = log.say('n-1', 'and also Y')
      const typed = collect(adapter.stream(request([Q, A, DEPLOY, NEW])))
      second.queries[0]!.push(init)
      await until(() => second.queries[0]!.sent.length === 1)
      await sleep(150)
      expect(everythingSent(second)).toEqual(['and also Y'])
      second.queries[0]!.push(result('done after the restart', promptUuid))
      second.queries[0]!.push(result('Y done', second.queries[0]!.sent[0]!.uuid!))
      expect(JSON.stringify(await typed)).toContain('Y done')

      const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
      const resumed = JSON.stringify(await collect(adapter.stream(request([Q, A, DEPLOY, NEW, reply('a-2', 'Y done'), AUTO]))))
      expect(resumed).toContain(ALREADY_SENT_TO_CLAUDE)
      expect(everythingSent(second)).toEqual(['and also Y'])
    })

    it.each([
      ['a background task keeps the process', true],
      ['the interrupt ends the process', false],
    ] as const)('S10: after Stop in a draw-only turn, neither the auto-resume nor deploy X goes again: %s', async (_name, background) => {
      const root = fixtureRoot()
      const { log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
      const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
      const second = harness(root, false, { status: 'running', events: log.events })
      const adapter = adapterFor(second)
      await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      const stop = new AbortController()
      const drawn = collect(adapter.stream(request([Q, A, DEPLOY, AUTO], stop.signal)))
      second.queries[0]!.push(init)
      if (background) second.queries[0]!.push({ type: 'system', subtype: 'task_started', task_id: 'task-1', description: 'sleep 600', task_type: 'local_bash', session_id: 'claude-1' } as unknown as SDKMessage)
      await sleep(300)
      expect(everythingSent(second)).toEqual([])
      stop.abort()
      await drawn.catch(() => undefined)
      await sleep(300)

      const NEW = log.say('n-1', 'and Y')
      const next = collect(adapter.stream(request([Q, A, DEPLOY, AUTO, NEW])))
      const expected = background ? 1 : 2
      await until(() => second.queries.length === expected)
      const query = second.queries[expected - 1]!
      if (!background) query.push(init)
      await until(() => query.sent.length === 1)
      await sleep(200)
      expect(everythingSent(second)).toEqual(['and Y'])
      query.push(result('Y done', query.sent[0]!.uuid!))
      await next.catch(() => undefined)
    })
  })

  it.each([
    ['DSH stops', 'a later prompt', true, true],
    ['DSH stops', 'the first prompt', true, false],
    ['the plugin unloads', 'a later prompt', false, true],
    ['the plugin unloads', 'the first prompt', false, false],
  ] as const)('when %s before %s of a session reached Claude, sends it once after the restart', async (_end, _prompt, stopping, answeredBefore) => {
    const root = fixtureRoot()
    const log = sessionLog()
    const first = harness(root, stopping, { events: log.events })
    const history: unknown[] = []
    if (answeredBefore) {
      history.push(log.say('q-1', 'q'))
      const answered = collect(adapterFor(first).stream(request(history)))
      await until(() => first.queries[0]?.sent.length === 1)
      first.queries[0]!.push(init)
      first.queries[0]!.push(result('a', first.queries[0]!.sent[0]!.uuid!))
      await answered
      history.push(reply('a-1', 'a'))
    }
    history.push(log.say('deploy-x', 'deploy X'))
    const held = first.sidecar.hold()
    const abort = new AbortController()
    const turn = collect(adapterFor(first).stream(request(history, abort.signal))).catch(() => undefined)
    await held.reached
    if (stopping) abort.abort({ kind: 'disposed' })
    const unloading = first.supervisor.dispose()
    held.release()
    await unloading
    await turn

    const second = harness(root, false, { events: log.events })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await sleep(300)
    // Claude is idle: a turn that waits for its work would never end.
    expect(second.followups).toEqual([])
    history.push(log.say('resume-1', AUTO_TEXT, 'session-auto-resume'))
    const resumed = collect(adapterFor(second).stream(request(history)))
    await until(() => second.queries[0]!.sent.length === 1)
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('deployed', second.queries[0]!.sent[0]!.uuid!))
    expect(JSON.stringify(await resumed)).toContain('deployed')
    // The same Claude, which gets the prompt for the first time now.
    expect(second.queries).toHaveLength(1)
    expect([first, second].flatMap(everythingSent).filter(text => text.includes('deploy X'))).toHaveLength(1)
  })

  it('does not count a turn as kept before its prompt reached Claude, so the idle restart waits for it', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const held = first.sidecar.hold()
    const turn = first.supervisor.runTurn({ agent: first.agent, prompt: 'work on it', model: 'default' })
    await held.reached
    const [snapshot] = first.supervisor.snapshots()
    held.release()
    await turn
    expect(snapshot).toMatchObject({ state: 'running' })
    expect(snapshot!.keptTurn).toBeUndefined()
    expect(first.supervisor.snapshots()[0]!.keptTurn).toBe(true)
    await first.supervisor.disposeSession('kept-session')
  })

  it('draws the kept turn of a first prompt while the region is unknown', async () => {
    const root = fixtureRoot()
    const { promptUuid, log, DEPLOY } = await keptDeployX(root, false)
    // A SOCKS proxy cannot be asked through: every check answers "unknown".
    const regionGate = new RegionGate({ enabled: () => true, proxy: () => 'socks5://127.0.0.1:9', retryMs: 5 })
    const second = harness(root, false, { events: log.events, regionGate })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    const LABEL = log.say(second.followups[0]!.id, second.followups[0]!.text)
    const drawn = collect(adapterFor(second).stream(request([DEPLOY, LABEL])))
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('done after the restart', promptUuid))
    expect(JSON.stringify(await drawn)).toContain('done after the restart')
    expect(everythingSent(second)).toEqual([])
  })

  it.each([
    ['the adoption pass waits for the kept Claude', 'adoption'],
    ['a user turn that takes it over waits for the kept Claude', 'takeover'],
    ['a user turn that takes it over is prepared', 'prepared'],
  ] as const)('leaves a kept Claude as working when the plugin unloads while %s', async (_moment, moment) => {
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, false)
    let ready = (): void => {}
    const second = harness(root, false, {
      events: log.events,
      onQuery: query => {
        if (moment === 'prepared') return
        const answer = query.initializationResult.getMockImplementation()!
        query.initializationResult.mockImplementation(async () => {
          await new Promise<void>(resolve => { ready = resolve })
          return answer()
        })
      },
    })
    const held = second.sidecar.hold()
    const NEW = log.say('n-1', 'and also Y')
    const working = moment === 'adoption'
      ? second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
      : collect(adapterFor(second).stream(request([Q, A, DEPLOY, NEW]))).catch(() => undefined)
    if (moment === 'prepared') await held.reached
    else await until(() => second.queries[0]?.initializationResult.mock.calls.length === 1 && second.supervisor.snapshots().length === 1)
    const unloading = second.supervisor.dispose()
    ready()
    held.release()
    await unloading
    await working
    expect(everythingSent(second)).toEqual([])
    const [left] = detachedKeepers(join(root, 'keepers'))
    expect(left!.record).toMatchObject({ midTurn: true, messageIds: ['deploy-x'], promptUuids: [promptUuid] })
  })

  it('S9: keeps a queued review comment through a draw-only turn, for the next real prompt', async () => {
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, false)
    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const second = harness(root, false, { status: 'running', events: log.events })
    const comments: ReviewComment[] = [{ id: 'c-1', path: 'src/x.ts', line: 3, side: 'new', text: 'rename this variable' }]
    const adapter = adapterFor(second, comments)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    const drawn = collect(adapter.stream(request([Q, A, DEPLOY, AUTO])))
    second.queries[0]!.push(init)
    await sleep(200)
    second.queries[0]!.push(result('done after the restart', promptUuid))
    expect(JSON.stringify(await drawn)).toContain('done after the restart')
    expect(everythingSent(second)).toEqual([])
    expect(comments).toHaveLength(1)
    // A closed turn keeps it too.
    const closed = JSON.stringify(await collect(adapter.stream(request([Q, A, DEPLOY, AUTO]))))
    expect(closed).toContain(ALREADY_SENT_TO_CLAUDE)
    expect(comments).toHaveLength(1)

    const NEW = log.say('n-1', 'next')
    const next = collect(adapter.stream(request([Q, A, DEPLOY, AUTO, reply('a-2', 'done after the restart'), NEW])))
    await until(() => second.queries[0]!.sent.length === 1)
    const sent = textOf(second.queries[0]!.sent[0]!)
    expect(sent).toContain('next')
    expect(sent).toContain('rename this variable')
    expect(sent).not.toContain('deploy X')
    second.queries[0]!.push(result('ok', second.queries[0]!.sent[0]!.uuid!))
    await next
  })

  it('S8: the kept CLI dies before it answers; a new session gets deploy X again with the next message', async () => {
    const root = fixtureRoot()
    const log = sessionLog()
    const Q = log.say('q-1', 'q')
    const A = reply('a-1', 'a')
    const DEPLOY = log.say('deploy-x', 'deploy X')
    const first = harness(root, false, { events: log.events })
    const turn = collect(adapterFor(first).stream(request([Q, A, DEPLOY])))
    await until(() => first.queries.length === 1)
    await until(() => first.queries[0]!.sent.length === 1)
    // No system/init: the CLI never started a session for it.
    await first.supervisor.dispose()
    await turn.catch(() => undefined)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    // The kept CLI dies before the next Host comes.
    const info = readKeeperInfo(kept!.dir)!
    process.kill(info.claudePid!, 'SIGKILL')
    await until(() => detachedKeepers(join(root, 'keepers')).length === 0)

    const second = harness(root, false, { events: log.events })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    const TRY = log.say('try-1', 'try again')
    const next = collect(adapterFor(second).stream(request([Q, A, DEPLOY, TRY])))
    await until(() => second.queries.length === 1)
    expect(second.queries[0]!.options.resume).toBeUndefined()
    await until(() => second.queries[0]!.sent.length === 1)
    expect(textOf(second.queries[0]!.sent[0]!)).toBe('deploy X\n\ntry again')
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('deployed', second.queries[0]!.sent[0]!.uuid!))
    await next
  })

  it('S11: a user turn that takes over an idle keeper with nothing to send releases the pump and arms the idle timer', async () => {
    const root = fixtureRoot()
    const first = harness(root)
    const hello = first.supervisor.runTurn({ agent: first.agent, inputs: { parts: [{ id: 'q-1', prompt: 'hi' }], compose: parts => parts[0]!.prompt }, model: 'default' })
    await until(() => first.queries.length === 1)
    await until(() => first.queries[0]!.sent.length === 1)
    first.queries[0]!.push(init)
    first.queries[0]!.push(result('hello', first.queries[0]!.sent[0]!.uuid!))
    await drain(await hello)
    await first.supervisor.dispose()
    expect(detachedKeepers(join(root, 'keepers'))[0]!.record.midTurn).toBe(false)

    const second = harness(root, false, { idleTimeoutMs: 400 })
    const closed = await drain(await second.supervisor.runTurn({ agent: second.agent, inputs: { parts: [{ id: 'q-1', prompt: 'hi' }], compose: parts => parts[0]!.prompt }, model: 'default' }))
    expect(closed).toEqual([{ type: 'complete', text: ALREADY_SENT_TO_CLAUDE, visible: true }])
    expect(second.queries).toHaveLength(1)
    expect(second.queries[0]!.sent).toEqual([])
    // Background output is still read.
    second.queries[0]!.push({ type: 'prompt_suggestion', suggestion: 'run the tests' } as unknown as SDKMessage)
    await until(() => second.supervisor.snapshots().length === 0, 5_000)
    expect((await new ClaudeSidecarRepository({ root: join(root, 'sidecar') }).read('kept-session')).promptSuggestion).toBe('run the tests')
  })

  it('M4: the kept Claude dies while no Host runs; the auto-resume does not send deploy X again into the same Claude session', async () => {
    const root = fixtureRoot()
    const { log, Q, A, DEPLOY } = await keptDeployX(root, false)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    process.kill(readKeeperInfo(kept!.dir)!.claudePid!, 'SIGKILL')
    await until(() => detachedKeepers(join(root, 'keepers')).length === 0)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const second = harness(root, false, { status: 'running', events: log.events })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    const resumed = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await until(() => second.queries.length === 1)
    // The same Claude session, whose transcript holds 'deploy X' (its turn started).
    expect(second.queries[0]!.options.resume).toBe('claude-1')
    second.queries[0]!.push(init)
    await until(() => second.queries[0]!.sent.length === 1)
    await sleep(150)
    const sent = everythingSent(second)
    second.queries[0]!.push(result('ok', second.queries[0]!.sent[0]!.uuid!))
    await resumed.catch(() => undefined)
    expect(sent.join('\n')).not.toContain('deploy X')
  })

  it('L3: a keeper of a record without ids dies while no Host runs; the resumed Claude session gets deploy X again with the auto-resume', async () => {
    const root = fixtureRoot()
    const { log, Q, A, DEPLOY } = await keptDeployX(root, true)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    process.kill(readKeeperInfo(kept!.dir)!.claudePid!, 'SIGKILL')
    await until(() => detachedKeepers(join(root, 'keepers')).length === 0)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const second = harness(root, false, { status: 'running', events: log.events })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    const resumed = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await until(() => second.queries.length === 1)
    expect(second.queries[0]!.options.resume).toBe('claude-1')
    second.queries[0]!.push(init)
    await until(() => second.queries[0]!.sent.length === 1)
    await sleep(150)
    const sent = everythingSent(second)
    second.queries[0]!.push(result('ok', second.queries[0]!.sent[0]!.uuid!))
    await resumed.catch(() => undefined)
    // The record cannot tell that this Claude started deploy X (F4 is the
    // case where it did not): deploy X goes a second time with the auto-resume.
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).toContain('deploy X')
  })

  it('F4: a keeper of a record without ids whose Claude never started deploy X dies while no Host runs; the resumed Claude session still gets deploy X', async () => {
    const root = fixtureRoot()
    const log = sessionLog()
    const Q = log.say('q-1', 'q')
    const A = reply('a-1', 'a')
    log.events.push({ type: 'assistant/message', data: A, seq: log.events.length, time: Date.now() })
    const DEPLOY = log.say('deploy-x', 'deploy X')
    const first = harness(root, false, { events: log.events })
    const turn = collect(adapterFor(first).stream(request([Q, A, DEPLOY])))
    await until(() => first.queries.length === 1)
    await until(() => first.queries[0]!.sent.length === 1)
    // No init and no command_lifecycle: the kept CLI never started this turn.
    await first.supervisor.dispose()
    await turn.catch(() => undefined)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    expect(kept!.record.midTurn).toBe(true)
    const { sessionId, model, midTurn, promptUuids } = kept!.record
    writeFileSync(join(kept!.dir, 'adopt.json'), JSON.stringify({ sessionId, model, midTurn, promptUuids }))
    await sleep(30)
    process.kill(readKeeperInfo(kept!.dir)!.claudePid!, 'SIGKILL')
    await until(() => detachedKeepers(join(root, 'keepers')).length === 0)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const second = harness(root, false, { status: 'running', events: log.events })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    expect(second.queries).toEqual([])
    const resumed = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await until(() => second.queries.length === 1)
    second.queries[0]!.push(init)
    await Promise.race([until(() => second.queries[0]!.sent.length === 1, 3_000).catch(() => undefined), resumed])
    await sleep(150)
    const sent = everythingSent(second)
    if (second.queries[0]!.sent[0] !== undefined) second.queries[0].push(result('ok', second.queries[0]!.sent[0].uuid!))
    await resumed.catch(() => undefined)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('deploy X')
    expect(sent[0]).toContain(AUTO_TEXT)
  })

  it.each(RECORDS)('L4: the adopted kept Claude dies before the turn that draws it; the later auto-resume still asks the resumed Claude to go on: %s', async (_record, legacy) => {
    const root = fixtureRoot()
    const { log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    const claudePid = readKeeperInfo(kept!.dir)!.claudePid!
    const second = harness(root, false, { events: log.events })
    const adapter = adapterFor(second)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    // The kept Claude dies; the SDK stream ends behind the held pump.
    process.kill(claudePid, 'SIGKILL')
    second.queries[0]!.fail(new Error('Claude Code exited'))
    const LABEL = log.say(second.followups[0]!.id, second.followups[0]!.text)
    await collect(adapter.stream(request([Q, A, DEPLOY, LABEL]))).catch(() => undefined)
    await until(() => second.supervisor.snapshots().length === 0)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const turn = collect(adapter.stream(request([Q, A, DEPLOY, LABEL, AUTO])))
    await Promise.race([until(() => second.queries.length === 2 && second.queries[1]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    if (second.queries.length === 2) second.queries[1]!.push(init)
    await sleep(150)
    const sent = second.queries.slice(1).flatMap(query => query.sent.map(textOf))
    if (second.queries[1]?.sent[0] !== undefined) second.queries[1].push(result('ok', second.queries[1].sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    expect(output).not.toContain(ALREADY_SENT_TO_CLAUDE)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toContain('deploy X')
  })

  /** After the adoption pass, no DSH turn opens for the reattached follow-up.
   *  `dies`: when the kept Claude dies, if it does. */
  async function unshownReattachedTurn(dies: 'after-the-wait' | 'during-the-wait') {
    const root = fixtureRoot()
    const { log, Q, A, DEPLOY } = await keptDeployX(root, false)
    const claudePid = readKeeperInfo(detachedKeepers(join(root, 'keepers'))[0]!.dir)!.claudePid!
    const second = harness(root, false, { events: log.events, scheduledTurnAdoptionTimeoutMs: 500 })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    const waitEnded = () => second.warnings.some(warning => warning.includes('no DSH turn opened'))
    if (dies === 'after-the-wait') await until(waitEnded, 5_000)
    // The SDK stream ends behind the held pump (as in L4).
    process.kill(claudePid, 'SIGKILL')
    second.queries[0]!.fail(new Error('Claude Code exited'))
    await until(waitEnded, 5_000)
    await until(() => second.supervisor.snapshots().length === 0)
    return { log, Q, A, DEPLOY, second }
  }

  it.each(['after-the-wait', 'during-the-wait'] as const)('F5: no DSH turn opens for the reattached turn and the kept Claude dies (%s); the auto-resume still asks the resumed Claude to go on', async dies => {
    const { log, Q, A, DEPLOY, second } = await unshownReattachedTurn(dies)
    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const turn = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await Promise.race([until(() => second.queries.length === 2 && second.queries[1]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    if (second.queries.length === 2) second.queries[1]!.push(init)
    await sleep(150)
    const sent = second.queries.slice(1).flatMap(query => query.sent.map(textOf))
    if (second.queries[1]?.sent[0] !== undefined) second.queries[1].push(result('ok', second.queries[1].sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    expect(output).not.toContain(ALREADY_SENT_TO_CLAUDE)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toContain('deploy X')
  })

  /** No DSH turn opens for the reattached turn; the kept Claude then sends
   *  `frame` (built from the kept prompt's uuid) unshown, and the Host's
   *  auto-resume turn follows while the kept Claude lives. */
  async function unshownFrameThenAutoResume(frame: (promptUuid: string) => SDKMessage) {
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, false)
    const second = harness(root, false, { events: log.events, scheduledTurnAdoptionTimeoutMs: 500 })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.followups.length === 1)
    await until(() => second.warnings.some(warning => warning.includes('no DSH turn opened')), 5_000)
    second.queries[0]!.push(init)
    second.queries[0]!.push(frame(promptUuid))
    // The pump has handled the frame once a frame pushed after it is taken.
    second.queries[0]!.push({ type: 'prompt_suggestion', suggestion: 'marker' } as unknown as SDKMessage)
    await until(() => !second.queries[0]!.queued(() => true))
    await sleep(100)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const turn = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await Promise.race([until(() => second.queries[0]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    await sleep(150)
    const sent = everythingSent(second)
    if (second.queries[0]!.sent[0] !== undefined) second.queries[0].push(result('nothing left to do', second.queries[0]!.sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    return { sent, output, queries: second.queries.length }
  }

  it('F5: no DSH turn opens for the reattached turn and the kept turn ends unshown; the later auto-resume goes to the kept Claude', async () => {
    const { sent, output, queries } = await unshownFrameThenAutoResume(uuid => result('done unshown', uuid))
    // Its work was never shown: the Claude that did it gets the auto-resume.
    expect(output).not.toContain(ALREADY_SENT_TO_CLAUDE)
    expect(queries).toBe(1)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toContain('deploy X')
  })

  // The kept turn has not ended: the kept Claude still goes on with it, and
  // the auto-resume is not sent into it.
  it.each([
    ['a result that names no prompt (a task reaction the kept prompt queued behind)', (_uuid: string) => ({ type: 'result', subtype: 'success', session_id: 'claude-1', result: 'reaction', total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 } }) as unknown as SDKMessage],
    ['the kept prompt\'s result with a steered send still queued', (uuid: string) => ({ ...(result('first part', uuid) as object), queued_turn_count: 1 }) as unknown as SDKMessage],
    ['a result of another Claude session', (uuid: string) => ({ ...(result('foreign', uuid) as object), session_id: 'claude-OTHER' }) as unknown as SDKMessage],
  ] as const)('F5: no DSH turn opens for the reattached turn and the kept Claude sends %s; the auto-resume stays dropped', async (_frame, frame) => {
    const { sent, output } = await unshownFrameThenAutoResume(frame)
    expect(output).toContain(ALREADY_SENT_TO_CLAUDE)
    expect(sent).toEqual([])
  })

  // A person steered a second prompt into the turn before the restart, and the
  // CLI answers the two apart. The queue count of the first result misses a
  // prompt that is still in its submit hooks.
  const started = (uuid: string) => ({ type: 'command_lifecycle', command_uuid: uuid, state: 'started', session_id: 'claude-1' }) as unknown as SDKMessage
  const noneQueued = (text: string, uuid?: string) => ({ ...(result(text, uuid) as object), queued_turn_count: 0 }) as unknown as SDKMessage

  /** No DSH turn opens for the reattached turn of two kept prompts; the kept
   *  Claude then sends `frames` unshown. */
  async function unshownSteeredFrames(frames: (promptUuid: string, steeredUuid: string) => readonly SDKMessage[]) {
    const root = fixtureRoot()
    const { promptUuid, steeredUuid, log, Q, A, DEPLOY, STEER } = await keptDeployX(root, false, true)
    const claudePid = readKeeperInfo(detachedKeepers(join(root, 'keepers'))[0]!.dir)!.claudePid!
    const second = harness(root, false, { events: log.events, scheduledTurnAdoptionTimeoutMs: 500 })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.warnings.some(warning => warning.includes('no DSH turn opened')), 5_000)
    for (const frame of [init, ...frames(promptUuid, steeredUuid!)]) second.queries[0]!.push(frame)
    second.queries[0]!.push({ type: 'prompt_suggestion', suggestion: 'marker' } as unknown as SDKMessage)
    await until(() => !second.queries[0]!.queued(() => true))
    await sleep(100)
    const autoResume = () => {
      const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
      return collect(adapterFor(second).stream(request([Q, A, DEPLOY, ...STEER, AUTO])))
    }
    return { root, second, claudePid, autoResume }
  }

  it.each([
    ['has not started', (first: string, _steered: string) => [noneQueued('X done', first)]],
    ['runs', (first: string, steered: string) => [noneQueued('X done', first), started(steered)]],
  ] as const)('the kept Claude ends its first prompt unshown while the steered one %s; the auto-resume is not sent into it', async (_state, frames) => {
    const { second, autoResume } = await unshownSteeredFrames(frames)
    const turn = autoResume()
    await Promise.race([until(() => second.queries[0]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    await sleep(150)
    const sent = everythingSent(second)
    if (second.queries[0]!.sent[0] !== undefined) second.queries[0].push(result('nothing left to do', second.queries[0]!.sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    expect(sent).toEqual([])
    expect(output).toContain(ALREADY_SENT_TO_CLAUDE)
  })

  it.each([
    ['one after the other', (first: string, steered: string) => [noneQueued('X done', first), started(steered), noneQueued('Z done', steered)]],
    ['in one result', (first: string, steered: string) => [{ ...(noneQueued('X and Z done', first) as object), user_message_uuids: [first, steered] } as unknown as SDKMessage]],
  ] as const)('the kept Claude ends both prompts unshown, %s; the auto-resume goes to it alone', async (_order, frames) => {
    const { second, autoResume } = await unshownSteeredFrames(frames)
    const turn = autoResume()
    await Promise.race([until(() => second.queries[0]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    await sleep(150)
    const sent = everythingSent(second)
    if (second.queries[0]!.sent[0] !== undefined) second.queries[0].push(result('nothing left to do', second.queries[0]!.sent[0].uuid!))
    await turn.catch(() => [])
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toMatch(/deploy X|and also Z/)
  })

  it('stays idle across a crash after the last result arrived without a DSH turn', async () => {
    const { root, second } = await unshownSteeredFrames((first, steered) => [noneQueued('first', first), noneQueued('second', steered)])
    const kept = second.queries[0]!.process
    kept.detach()
    await kept.waitForExit(AbortSignal.timeout(5_000))
    await second.supervisor.dispose()
    const third = harness(root)
    await third.supervisor.adoptKeepers(async () => third.agent, join(root, 'keepers'))
    expect(third.queries[0]!.process.dir).toBe(kept.dir)
    expect(third.followups).toEqual([])
    expect(third.supervisor.wasSteered(third.agent.id as string, 'deploy-x')).toBe(true)
    await third.supervisor.disposeSession('kept-session')
  })

  it('a result that names no prompt comes while the steered one waits; a later restart finds a working Claude', async () => {
    // Claude reacts to a background task between the two prompts.
    const { root, second } = await unshownSteeredFrames(first => [noneQueued('X done', first), noneQueued('the task ended')])
    await second.supervisor.dispose()
    expect(detachedKeepers(join(root, 'keepers'))[0]!.record.midTurn).toBe(true)
  })

  it('the kept Claude dies in the steered prompt after it ended the first one unshown; the auto-resume asks the resumed Claude to go on', async () => {
    const { second, claudePid, autoResume } = await unshownSteeredFrames((first, steered) => [noneQueued('X done', first), started(steered)])
    process.kill(claudePid, 'SIGKILL')
    second.queries[0]!.fail(new Error('Claude Code exited'))
    await until(() => second.supervisor.snapshots().length === 0)
    const turn = autoResume()
    await Promise.race([until(() => second.queries.length === 2 && second.queries[1]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    if (second.queries.length === 2) second.queries[1]!.push(init)
    await sleep(150)
    const sent = second.queries.slice(1).flatMap(query => query.sent.map(textOf))
    if (second.queries[1]?.sent[0] !== undefined) second.queries[1].push(result('ok', second.queries[1].sent[0].uuid!))
    await turn.catch(() => [])
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toMatch(/deploy X|and also Z/)
  })

  /** The second Host opened its auto-resume turn, whose request does not reach
   *  the supervisor before the wait for it ends (the Host compacts first). */
  async function secondHostWithoutRequest(root: string) {
    const kept = await keptDeployX(root, false)
    kept.log.events.push({ type: 'turn/start', data: { turn: 2 }, seq: kept.log.events.length, time: Date.now() })
    const second = harness(root, false, { status: 'running', events: kept.log.events, scheduledTurnAdoptionTimeoutMs: 500 })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => second.warnings.some(warning => warning.includes('no DSH turn opened')), 5_000)
    return { ...kept, second }
  }

  it('a second restart before the auto-resume turn asked for its work; the third Host draws the kept turn and sends nothing', async () => {
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY, second } = await secondHostWithoutRequest(root)
    await second.supervisor.dispose()
    // The Host ends that turn as disposed, so it resumes the session again.
    log.events.push({ type: 'turn/end', data: { turn: 2, reason: { kind: 'aborted', reason: { kind: 'disposed' } } }, seq: log.events.length, time: Date.now() })
    log.events.push({ type: 'turn/start', data: { turn: 3 }, seq: log.events.length, time: Date.now() })
    const AUTO = log.say('resume-2', AUTO_TEXT, 'session-auto-resume')

    const third = harness(root, false, { status: 'running', events: log.events })
    await third.supervisor.adoptKeepers(async () => third.agent, join(root, 'keepers'))
    const turn = collect(adapterFor(third).stream(request([Q, A, DEPLOY, AUTO])))
    third.queries[0]!.push(init)
    await sleep(300)
    const sent = everythingSent(third)
    third.queries[0]!.push(result('done after the second restart', promptUuid))
    if (third.queries[0]!.sent[0] !== undefined) third.queries[0].push(result('nothing left to do', third.queries[0]!.sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    expect(third.queries).toHaveLength(1)
    expect(sent).toEqual([])
    expect(output).toContain('done after the second restart')
  })

  it('a kept turn that no DSH turn drew ends inside the next turn; a later restart finds an idle Claude', async () => {
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY, second } = await secondHostWithoutRequest(root)
    const NEW = log.say('n-1', 'and also Y')
    const turn = collect(adapterFor(second).stream(request([Q, A, DEPLOY, NEW])))
    await until(() => second.queries[0]!.sent.length === 1)
    second.queries[0]!.push(init)
    second.queries[0]!.push(result('X done', promptUuid))
    second.queries[0]!.push(result('Y done', second.queries[0]!.sent[0]!.uuid!))
    expect(JSON.stringify(await turn)).toContain('Y done')
    await second.supervisor.dispose()
    expect(detachedKeepers(join(root, 'keepers'))[0]!.record.midTurn).toBe(false)
  })

  it('L6: the Host starts its auto-resume turn before the adoption pass; no follow-up is queued, no turn closes empty, and the label never reaches Claude', async () => {
    // 2026-12-13 10:45Z: the auto-resume turn opened 2 s before the adoption
    // pass asked for its reattached turn. The installed plugin then opened a
    // second turn with the label, closed it with an empty answer, and the
    // label was later glued to the owner's next prompt.
    const root = fixtureRoot()
    const { promptUuid, log, Q, A, DEPLOY } = await keptDeployX(root, false)
    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    log.events.push({ type: 'turn/start', data: { turn: 2 }, seq: log.events.length, time: Date.now() })
    // The auto-resume turn runs; its request has not reached the supervisor.
    const second = harness(root, false, { status: 'running', events: log.events })
    const adapter = adapterFor(second)
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await sleep(200)
    const removed = (second.agent.inbox!.remove as unknown as ReturnType<typeof vi.fn>).mock.calls.map(([id]) => id)
    expect(second.followups.filter(followup => !removed.includes(followup.id))).toEqual([])

    const resumed = collect(adapter.stream(request([Q, A, DEPLOY, AUTO])))
    second.queries[0]!.push(init)
    await sleep(200)
    expect(everythingSent(second)).toEqual([])
    second.queries[0]!.push(result('done after the restart', promptUuid))
    const output = await resumed
    // The answer DSH keeps: streamed text, or the text blocks the turn ends with.
    const answer = output.map(chunk => {
      const shaped = chunk as { type: string; text?: string; block?: { type: string; text?: string } }
      if (shaped.type === 'text-delta') return shaped.text ?? ''
      return shaped.type === 'block-end' && shaped.block?.type === 'text' ? shaped.block.text ?? '' : ''
    }).join('')
    expect(answer.trim()).not.toBe('')
    expect(JSON.stringify(output)).toContain('done after the restart')
    expect(JSON.stringify(output)).not.toContain(ALREADY_SENT_TO_CLAUDE)
    expect(second.followups.filter(followup => !removed.includes(followup.id))).toEqual([])

    // The owner's next prompt goes alone, without the label.
    const NEW = log.say('n-1', 'and also Y')
    const labels = second.followups.map(followup => log.say(followup.id, followup.text))
    const next = collect(adapter.stream(request([Q, A, DEPLOY, AUTO, reply('a-2', 'done after the restart'), ...labels, NEW])))
    await until(() => second.queries[0]!.sent.length === 1)
    await sleep(150)
    expect(everythingSent(second)).toEqual(['and also Y'])
    expect(everythingSent(second).join('\n')).not.toContain(REATTACHED_TURN_LABEL)
    second.queries[0]!.push(result('Y done', second.queries[0]!.sent[0]!.uuid!))
    expect(JSON.stringify(await next)).toContain('Y done')
  })

  it.each(RECORDS)('M5: the adoption init fails (the keeper died after the scan); the auto-resume still asks the resumed Claude to go on: %s', async (_record, legacy) => {
    const root = fixtureRoot()
    const { log, Q, A, DEPLOY } = await keptDeployX(root, legacy)
    const [kept] = detachedKeepers(join(root, 'keepers'))
    const claudePid = readKeeperInfo(kept!.dir)!.claudePid!
    const second = harness(root, false, {
      status: 'running',
      events: log.events,
      onQuery: query => {
        if (query.process.dir !== kept!.dir) return
        // The kept Claude dies between the scan and the adoption's init.
        query.initializationResult.mockRejectedValue(new Error('keeper gone'))
        try { process.kill(claudePid, 'SIGKILL') } catch { /* gone */ }
      },
    })
    await second.supervisor.adoptKeepers(async () => second.agent, join(root, 'keepers'))
    await until(() => detachedKeepers(join(root, 'keepers')).length === 0)
    expect(second.warnings.join('\n')).toMatch(/could not be adopted/)

    const AUTO = log.say('resume-1', AUTO_TEXT, 'session-auto-resume')
    const turn = collect(adapterFor(second).stream(request([Q, A, DEPLOY, AUTO])))
    await Promise.race([until(() => second.queries.length === 2 && second.queries[1]!.sent.length === 1, 3_000).catch(() => undefined), turn])
    if (second.queries.length === 2) second.queries[1]!.push(init)
    await sleep(150)
    const sent = second.queries.slice(1).flatMap(query => query.sent.map(textOf))
    if (second.queries[1]?.sent[0] !== undefined) second.queries[1].push(result('ok', second.queries[1].sent[0].uuid!))
    const output = JSON.stringify(await turn.catch(() => []))
    // Nothing runs the cut-short turn any more: the auto-resume must reach the resumed Claude.
    expect(output).not.toContain(ALREADY_SENT_TO_CLAUDE)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain(AUTO_TEXT)
    expect(sent[0]).not.toContain('deploy X')
  })
})
