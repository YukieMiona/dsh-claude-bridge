import { existsSync } from 'node:fs'
import { timelineProgressMode } from '../src/live-settings.ts'
import { randomUUID } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { hostname, tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  Options as ClaudeOptions,
  ModelInfo,
  Query,
  SDKMessage,
  SDKUserMessage,
} from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import type { SubprocessHandle } from '@deepseek-ai/dsh-subprocess'
import { ToolCallId, createAssistantMessage, createToolResultMessage, createUserMessage, type Message, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { ClaudeCodeAdapter } from '../src/adapter.ts'
import { STEP_GATE_TIMEOUT_MS, proxyToolDefinitions } from '../src/native-steps.ts'
import { hostLogLoader } from '../src/native-tool-rows.ts'
import { AsyncQueue } from '../src/async-queue.ts'
import { latestClaudeModels, resetClaudeModels } from '../src/model-catalog.ts'
import { EMPTY_REWIND_STATE, planRewind } from '../src/rewind.ts'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'
import { WorkflowTranscripts } from '../src/workflow-transcripts.ts'
import { deriveTeam } from '../src/client/team.ts'
import { teammateTranscript } from '../src/client/conversation-sidecar.ts'
import { openPage, paragraphs, type LogEvent } from './turn-tail-page.tsx'
import type { ClaudeActivityInput } from '../src/events.ts'
import { LATE_ORDINAL_BASE, type ClaudeRenderMode } from '../src/constants.ts'
import {
  CLAUDE_INTERRUPT_TIMEOUT_MS,
  CLAUDE_METADATA_TIMEOUT_MS,
  ClaudeOutcomeUnknownError,
  ClaudeMetadataDeferredError,
  ClaudeProcessLimitError,
  ClaudeSupervisor,
  ClaudeTurnBusyError,
  MAX_UNREAD_STEERED_PROMPTS,
  PLAN_MODE_HANDOFF_PROMPT,
  SYSTEM_PROMPT_APPEND,
  systemPromptAppend,
  claudePermissionMode,
  type ClaudeQueryFactory,
  type ClaudeTurnStreamEvent,
} from '../src/supervisor.ts'
import { ALREADY_SENT_TO_CLAUDE } from '../src/turn-labels.ts'

class FakeQuery extends AsyncQueue<SDKMessage> {
  readonly interrupt = vi.fn(async () => undefined)
  readonly backgroundTasks = vi.fn(async (_toolUseId?: string) => true)
  readonly setModel = vi.fn(async () => undefined)
  readonly askSideQuestion = vi.fn(async (question: string, _options: { signal: AbortSignal }): Promise<{ response: string; synthetic: boolean } | null> => ({ response: `re: ${question}`, synthetic: false }))
  readonly applyFlagSettings = vi.fn(async (_settings: unknown) => undefined)
  readonly setPermissionMode = vi.fn(async () => undefined)
  readonly initializationResult = vi.fn(async () => ({
    commands: [],
    agents: [],
    output_style: 'default',
    available_output_styles: [],
    models: this.models,
    account: {},
  }))
  readonly supportedCommands = vi.fn(async () => [
    { name: 'review', description: 'Review changes', argumentHint: '<path>' },
  ])
  readonly getContextUsage = vi.fn(async () => ({
    categories: [{ name: 'Messages', tokens: 120, color: '#3b82f6' }],
    totalTokens: 120,
    maxTokens: 200_000,
    rawMaxTokens: 200_000,
    percentage: 0,
    gridRows: [],
    model: 'claude-test',
    memoryFiles: [],
    mcpTools: [],
    agents: [],
    isAutoCompactEnabled: true,
    apiUsage: null,
  }))
  readonly options: ClaudeOptions
  readonly input: AsyncIterable<SDKUserMessage>

  constructor(input: AsyncIterable<SDKUserMessage>, options: ClaudeOptions, readonly models: ModelInfo[] = []) {
    super()
    this.input = input
    this.options = options
  }
}

function factory(models: ModelInfo[] = []) {
  const queries: FakeQuery[] = []
  const create: ClaudeQueryFactory = ({ prompt, options }) => {
    const fake = new FakeQuery(prompt, options, models)
    queries.push(fake)
    return fake as unknown as Query
  }
  return { create, queries }
}

const HOST_ENTRY = '/usr/lib/node_modules/@deepseek-ai/dsh/lib/bin.js'

function fakeAgent(id = 'dsh-session-1', cwd = '/workspace', onAppend?: (type: string, data: unknown) => void) {
  const events: Array<{ type: string; data: unknown; seq: number; time: number; surfaceOp?: string; sourceEventSeqs?: number[] }> = [
    { type: 'turn/start', data: { turn: 1 }, seq: 0, time: 1 },
    { type: 'step/start', data: { turn: 1, step: 1 }, seq: 1, time: 2 },
  ]
  let appendError: unknown
  const session = {
    header: { cwd },
    // Host 0.1.2-rc.1: `Session.events` is gone; the snapshot is a method.
    snapshotEvents: () => Object.freeze([...events]),
    // The Host's append also takes a batch, written at once and returned in
    // order (native-tool-rows.ts writes the announcement and the call so).
    append: (type: string | readonly (readonly unknown[])[], data?: unknown) => {
      if (typeof type !== 'string') {
        if (appendError !== undefined) throw appendError
        return type.map(([batchType, batchData, opts]) => {
          onAppend?.(batchType as string, batchData)
          const event = { type: batchType as string, data: batchData, seq: events.length, time: Date.now(), ...(opts as object | undefined ?? {}) }
          events.push(event)
          return event
        })
      }
      onAppend?.(type, data)
      if (appendError !== undefined) return Promise.reject(appendError)
      const event = { type, data, seq: events.length, time: Date.now() }
      events.push(event)
      return Promise.resolve(event)
    },
  }
  const registeredTools: string[] = []
  const agent = {
    id,
    session,
    ctx: {
      tools: {
        register: (definition: { name: string }) => {
          registeredTools.push(definition.name)
          return () => undefined
        },
      },
    },
    failAppend: (error: unknown) => { appendError = error },
  } as unknown as Agent & { failAppend(error: unknown): void }
  return { agent, events, registeredTools }
}

const sidecarRoots: string[] = []
const sidecars = new WeakMap<ClaudeSupervisor, ClaudeSidecarRepository>()
/** The live config object each supervisor reads, so a test can change a
 *  setting mid-turn the way the settings route does. */
const configs = new WeakMap<ClaudeSupervisor, { renderMode: ClaudeRenderMode; maxProcesses: number }>()

afterEach(async () => {
  resetClaudeModels()
  // Sidecar appends can still be landing when a test ends; let rm retry ENOTEMPTY.
  await Promise.all(sidecarRoots.splice(0).map(root => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })))
})

function supervisor(
  create: ClaudeQueryFactory,
  maxProcesses = 4,
  idleTimeoutMs = 60_000,
  suppliedSidecar?: ClaudeSidecarRepository,
  renderMode: ClaudeRenderMode = 'plugin',
  warnings?: string[],
  userQuestions: ConstructorParameters<typeof ClaudeSupervisor>[0]['userQuestions'] = { ask: async () => ({ answers: [] }) },
) {
  const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
  sidecarRoots.push(root)
  const sidecar = suppliedSidecar ?? new ClaudeSidecarRepository({ root })
  const config = {
    locateExecutable: async () => '/local/claude',
    idleTimeoutMs,
    maxProcesses,
    defaultModel: 'default',
    renderMode,
  }
  const runtime = new ClaudeSupervisor({
    runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
    approval: { request: async () => 'rejected' },
    userQuestions,
    config,
    queryFactory: create,
    sidecar,
    workflowTranscripts: new WorkflowTranscripts(join(root, 'claude-config')),
    ...(warnings === undefined ? {} : { logger: { warn: (message: string) => { warnings.push(message) } } }),
  })
  sidecars.set(runtime, sidecar)
  configs.set(runtime, config)
  return runtime
}

function projection(runtime: ClaudeSupervisor, sessionId = 'dsh-session-1') {
  return sidecars.get(runtime)!.read(sessionId)
}

class HookedSidecar extends ClaudeSidecarRepository {
  readonly #beforeAppend: (activity: ClaudeActivityInput) => void

  constructor(root: string, beforeAppend: (activity: ClaudeActivityInput) => void) {
    super({ root })
    this.#beforeAppend = beforeAppend
  }

  override appendActivity(sessionId: string, activity: ClaudeActivityInput & { turn: number; step: number; ordinal: number }) {
    this.#beforeAppend(activity)
    return super.appendActivity(sessionId, activity)
  }
}

class DeferredImportSidecar extends ClaudeSidecarRepository {
  readonly started: Promise<void>
  readonly #release: Promise<void>
  #markStarted: (() => void) | undefined
  release: (() => void) | undefined

  constructor(root: string) {
    super({ root })
    this.started = new Promise(resolve => { this.#markStarted = resolve })
    this.#release = new Promise(resolve => { this.release = resolve })
  }

  override async importLegacy(...args: Parameters<ClaudeSidecarRepository['importLegacy']>) {
    this.#markStarted?.()
    await this.#release
    return super.importLegacy(...args)
  }
}

const init = (sessionId = 'claude-session-1', cwd = '/workspace', model?: string) => ({
  type: 'system',
  subtype: 'init',
  session_id: sessionId,
  claude_code_version: '2.1.233',
  cwd,
  ...(model === undefined ? {} : { model }),
}) as SDKMessage

const delta = (text: string) => ({
  type: 'stream_event',
  event: { type: 'content_block_delta', delta: { type: 'text_delta', text } },
}) as SDKMessage

const result = (text = 'hello', sessionId = 'claude-session-1') => ({
  type: 'result',
  subtype: 'success',
  session_id: sessionId,
  result: text,
  total_cost_usd: 0.01,
  usage: { input_tokens: 4, output_tokens: 2 },
}) as SDKMessage

const toolCallMessage = {
  type: 'assistant',
  message: {
    role: 'assistant',
    content: [{ type: 'tool_use', id: 'tool-1', name: 'Bash', input: { command: 'ls -la' } }],
  },
} as SDKMessage

const toolResultMessage = {
  type: 'user',
  message: {
    role: 'user',
    content: [{ type: 'tool_result', tool_use_id: 'tool-1', content: 'listed' }],
  },
  tool_use_result: 'listed',
} as SDKMessage

async function collect(stream: AsyncIterable<ClaudeTurnStreamEvent>): Promise<ClaudeTurnStreamEvent[]> {
  const events: ClaudeTurnStreamEvent[] = []
  for await (const event of stream) events.push(event)
  return events
}

describe('DSH access mode mapping', () => {
  it.each([
    ['read-only', 'plan'],
    ['workspace-write', 'acceptEdits'],
    ['danger-full-access', 'bypassPermissions'],
  ] as const)('maps %s to Claude %s', (sandboxMode, permissionMode) => {
    expect(claudePermissionMode([
      { type: 'sandbox/mode', data: { mode: sandboxMode } },
    ])).toBe(permissionMode)
  })

  it('uses the newest sandbox event and fails safe to plan for missing or invalid state', () => {
    expect(claudePermissionMode([])).toBe('plan')
    expect(claudePermissionMode([
      { type: 'sandbox/mode', data: { mode: 'workspace-write' } },
      { type: 'sandbox/mode', data: { mode: 'invalid' } },
    ])).toBe('plan')
  })
})

describe('Claude supervisor', () => {
  it('passes Claude Code’s default alias explicitly when creating a Query', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const catalog = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    expect(transport.queries[0]?.options.model).toBe('default')
    transport.queries[0]!.push(init())
    await catalog
    await runtime.dispose()
  })

  it("adds only the difference when a new process's counter continues from the last one", async () => {
    // Claude Code restores a resumed session's cost counter, so a new
    // process's first reading already contains what the old one spent. Adding
    // it whole doubled the session's total at every respawn.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const turn = async (cost: number) => {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work' })
      const query = transport.queries.at(-1)!
      query.push(init())
      query.push({ ...result('done') as object, total_cost_usd: cost } as SDKMessage)
      await collect(output)
    }
    await turn(0.1)
    await runtime.disposeSession(owner.agent.id as string)
    await turn(0.3)
    const rows = (await projection(runtime)).activities.filter(activity => activity.kind === 'usage')
    expect(rows.map(row => row.usage?.cumulativeCostUsd)).toEqual([0.1, 0.3])
    expect(rows.map(row => row.usage?.processCostUsd)).toEqual([0.1, 0.3])
    await runtime.dispose()
  })

  it("continues a session's cost from the sidecar after the supervisor restarts", async () => {
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const owner = fakeAgent()
    const turn = async (runtime: ClaudeSupervisor, transport: ReturnType<typeof factory>, cost: number) => {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work' })
      const query = transport.queries.at(-1)!
      query.push(init())
      query.push({ ...result('done') as object, total_cost_usd: cost } as SDKMessage)
      await collect(output)
    }
    const firstTransport = factory()
    const first = supervisor(firstTransport.create, 4, 60_000, new ClaudeSidecarRepository({ root }))
    await turn(first, firstTransport, 0.25)
    await first.dispose()

    const secondTransport = factory()
    const second = supervisor(secondTransport.create, 4, 60_000, new ClaudeSidecarRepository({ root }))
    await turn(second, secondTransport, 0.1)
    const rows = (await projection(second)).activities.filter(activity => activity.kind === 'usage')
    expect(rows.map(row => row.usage?.cumulativeCostUsd)).toEqual([0.25, 0.35])
    await second.dispose()
  })

  it('does not double a session\'s cost when a resumed process restores its counter after a restart', async () => {
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const owner = fakeAgent()
    const turn = async (runtime: ClaudeSupervisor, transport: ReturnType<typeof factory>, cost: number) => {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work' })
      const query = transport.queries.at(-1)!
      query.push(init())
      query.push({ ...result('done') as object, total_cost_usd: cost } as SDKMessage)
      await collect(output)
    }
    const firstTransport = factory()
    const first = supervisor(firstTransport.create, 4, 60_000, new ClaudeSidecarRepository({ root }))
    await turn(first, firstTransport, 31.22)
    await first.dispose()

    // The new process resumed the session: its counter starts at 31.22.
    const secondTransport = factory()
    const second = supervisor(secondTransport.create, 4, 60_000, new ClaudeSidecarRepository({ root }))
    await turn(second, secondTransport, 31.29)
    const rows = (await projection(second)).activities.filter(activity => activity.kind === 'usage')
    expect(rows.map(row => row.usage?.cumulativeCostUsd)).toEqual([31.22, 31.29])
    await second.dispose()
  })

  it('replaces a total inflated by earlier double counting with the restored counter', async () => {
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const owner = fakeAgent()
    const sidecar = new ClaudeSidecarRepository({ root })
    const firstTransport = factory()
    const first = supervisor(firstTransport.create, 4, 60_000, sidecar)
    const opening = await first.runTurn({ agent: owner.agent, prompt: 'work' })
    firstTransport.queries.at(-1)!.push(init())
    firstTransport.queries.at(-1)!.push(result('done'))
    await collect(opening)
    await first.dispose()
    // A total as an earlier version recorded it: doubled, and with no counter.
    await new ClaudeSidecarRepository({ root }).appendActivity(owner.agent.id as string, {
      turn: 1, step: 1, ordinal: 9_000, kind: 'usage', phase: 'completed', title: 'Claude usage', usage: { cumulativeCostUsd: 62.51 },
    })

    const secondTransport = factory()
    const second = supervisor(secondTransport.create, 4, 60_000, new ClaudeSidecarRepository({ root }))
    const output = await second.runTurn({ agent: owner.agent, prompt: 'work' })
    secondTransport.queries.at(-1)!.push(init())
    secondTransport.queries.at(-1)!.push({ ...result('done') as object, total_cost_usd: 31.4 } as SDKMessage)
    await collect(output)
    const rows = (await projection(second)).activities.filter(activity => activity.kind === 'usage')
    expect(rows.at(-1)?.usage).toMatchObject({ cumulativeCostUsd: 31.4, processCostUsd: 31.4 })
    await second.dispose()
  })

  it('keeps a session\'s cost whole across a respawn', async () => {
    // A counter that comes in below the last one restarted from zero (an
    // older CLI, or a session it could not restore), so it is added whole.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const turn = async (cost: number) => {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work' })
      const query = transport.queries.at(-1)!
      query.push(init())
      query.push({ ...result('done') as object, total_cost_usd: cost } as SDKMessage)
      await collect(output)
    }
    await turn(0.25)
    await turn(0.5)
    // The process was evicted and respawned: this counter is the new epoch's.
    await runtime.disposeSession(owner.agent.id as string)
    await turn(0.1)
    const rows = (await projection(runtime)).activities.filter(activity => activity.kind === 'usage')
    expect(rows.map(row => row.usage?.cumulativeCostUsd)).toEqual([0.25, 0.5, 0.6])
    expect(rows.map(row => row.summary)).toEqual([
      '4 input / 2 output tokens · $0.2500 cumulative',
      '4 input / 2 output tokens · $0.5000 cumulative',
      '4 input / 2 output tokens · $0.6000 cumulative',
    ])
    await runtime.dispose()
  })

  it('starts the Query in the Claude mode mapped from DSH access', async () => {
    const transport = factory()
    const owner = fakeAgent()
    owner.events.push({
      type: 'sandbox/mode',
      data: { mode: 'workspace-write' },
      seq: owner.events.length,
      time: Date.now(),
    })
    const runtime = supervisor(transport.create)
    const catalog = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    expect(transport.queries[0]?.options.permissionMode).toBe('acceptEdits')
    expect(transport.queries[0]?.options.allowDangerouslySkipPermissions).toBe(true)
    transport.queries[0]!.push(init())
    await catalog
    await runtime.dispose()
  })

  it('appends the plan-mode handoff and file-link rules to the Claude Code system prompt', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const catalog = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    expect(transport.queries[0]?.options.systemPrompt).toEqual({
      type: 'preset',
      preset: 'claude_code',
      append: systemPromptAppend(timelineProgressMode()),
    })
    expect(SYSTEM_PROMPT_APPEND).toContain(PLAN_MODE_HANDOFF_PROMPT)
    expect(SYSTEM_PROMPT_APPEND).toContain('[name](<path>)')
    expect(systemPromptAppend('metadata')).toContain('metadata.progress')
    expect(systemPromptAppend('status')).toBe(SYSTEM_PROMPT_APPEND)
    transport.queries[0]!.push(init())
    await catalog
    await runtime.dispose()
  })

  it('lets a user turn start before queued metadata requests of other sessions', async () => {
    const transport = factory()
    const [first, second, third, user] = ['a', 'b', 'c', 'user'].map(id => fakeAgent(id, id === 'user' ? '/workspace' : `/workspace/${id}`)) as [ReturnType<typeof fakeAgent>, ReturnType<typeof fakeAgent>, ReturnType<typeof fakeAgent>, ReturnType<typeof fakeAgent>]
    const runtime = supervisor(transport.create)
    const running = runtime.supportedCommands(first.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    const queued = [runtime.supportedCommands(second.agent), runtime.supportedCommands(third.agent)]
    const output = runtime.runTurn({ agent: user.agent, prompt: 'work' })

    transport.queries[0]!.push(init())
    await running
    for (const request of queued) await expect(request).rejects.toBeInstanceOf(ClaudeMetadataDeferredError)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(2))
    // A headless CLI omits the thinking text unless asked for summaries.
    expect(transport.queries[1]!.options.extraArgs).toMatchObject({ name: user.agent.id, 'thinking-display': 'summarized' })
    const query = transport.queries[1]!
    query.push(init())
    query.push(result('done'))
    await collect(await output)
    expect(transport.queries).toHaveLength(2)
    await runtime.dispose()
  })

  it('gives a session without a process the command catalog of its folder', async () => {
    const transport = factory()
    const [first, second, other] = [fakeAgent('a'), fakeAgent('b'), fakeAgent('c', '/elsewhere')]
    const runtime = supervisor(transport.create)
    const running = runtime.supportedCommands(first.agent)
    const shared = runtime.supportedCommands(second.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    transport.queries[0]!.push(init())
    const catalog = await running
    expect(await shared).toBe(catalog)
    expect(await runtime.supportedCommands(second.agent)).toBe(catalog)
    expect(transport.queries).toHaveLength(1)

    const elsewhere = runtime.supportedCommands(other.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(2))
    transport.queries[1]!.push(init())
    await elsewhere
    await runtime.dispose()
  })

  it('reads plan usage only over a process that already runs', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    await expect(runtime.planUsage(owner.agent)).rejects.toBeInstanceOf(ClaudeMetadataDeferredError)
    expect(transport.queries).toHaveLength(0)
    await runtime.dispose()
  })

  it('syncs a changed native DSH access mode before the next Query operation', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    const query = transport.queries[0]!
    query.push(init())
    await first

    owner.events.push({
      type: 'sandbox/mode',
      data: { mode: 'danger-full-access' },
      seq: owner.events.length,
      time: Date.now(),
    })
    await runtime.supportedCommands(owner.agent)
    expect(query.setPermissionMode).toHaveBeenCalledWith('bypassPermissions')
    expect(query.setPermissionMode.mock.invocationCallOrder[0])
      .toBeLessThan(query.supportedCommands.mock.invocationCallOrder.at(-1)!)
    await runtime.dispose()
  })

  it('does not execute the next Query operation when permission-mode synchronization fails', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    const query = transport.queries[0]!
    query.push(init())
    await first

    owner.events.push({
      type: 'sandbox/mode',
      data: { mode: 'workspace-write' },
      seq: owner.events.length,
      time: Date.now(),
    })
    query.setPermissionMode.mockRejectedValueOnce(new Error('switch failed'))
    await expect(runtime.supportedCommands(owner.agent)).rejects.toThrow('switch failed')
    expect(query.supportedCommands).toHaveBeenCalledTimes(1)
    await runtime.dispose()
  })

  it('discards a process whose metadata request never answers instead of stalling admission', async () => {
    vi.useFakeTimers()
    try {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      await runtime.supportedCommands(owner.agent)
      const query = transport.queries[0]!

      query.supportedCommands.mockReturnValueOnce(new Promise<never>(() => {}))
      const wedged = runtime.supportedCommands(owner.agent)
      const settled = expect(wedged).rejects.toThrow('timed out')
      await vi.advanceTimersByTimeAsync(CLAUDE_METADATA_TIMEOUT_MS)
      await settled

      // Metadata shares turn admission's gate, so the wedged process must be
      // discarded and the gate released: a session of another folder (no
      // cached catalog) starts a fresh process and is answered.
      expect(runtime.snapshots()).toHaveLength(0)
      await expect(runtime.supportedCommands(fakeAgent('fresh', '/fresh').agent)).resolves.toHaveLength(1)
      expect(transport.queries).toHaveLength(2)
      await runtime.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('discards a query that stops answering metadata instead of reusing it on the next request', async () => {
    vi.useFakeTimers()
    try {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      await runtime.supportedCommands(owner.agent)
      const query = transport.queries[0]!

      // Bounding the request is only half the cure: keeping the wedged entry
      // makes every later request on the same model time out on it again.
      query.supportedCommands.mockReturnValueOnce(new Promise<never>(() => {}))
      const wedged = runtime.supportedCommands(owner.agent)
      const settled = expect(wedged).rejects.toThrow('timed out')
      await vi.advanceTimersByTimeAsync(CLAUDE_METADATA_TIMEOUT_MS)
      await settled

      // The session lost its process, so it gets its folder's cached catalog;
      // the dead query is never asked again.
      expect(runtime.snapshots()).toHaveLength(0)
      await expect(runtime.supportedCommands(owner.agent)).resolves.toHaveLength(1)
      expect(transport.queries).toHaveLength(1)
      expect(query.supportedCommands).toHaveBeenCalledTimes(2)
      await runtime.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('reads the Claude command catalog without opening a DSH turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const catalog = runtime.supportedCommands(owner.agent)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    transport.queries[0]!.push(init())
    await expect(catalog).resolves.toEqual([
      { name: 'review', description: 'Review changes', argumentHint: '<path>' },
    ])
    expect(transport.queries).toHaveLength(1)
    expect(owner.events.some(event => event.type === 'claude-code/activity')).toBe(false)
    await runtime.dispose()
  })


  it('rejects metadata reads while the session has an active turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    await expect(runtime.supportedCommands(owner.agent)).rejects.toBeInstanceOf(ClaudeTurnBusyError)
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('forwards structured multimodal content without changing block order', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const content = [
      { type: 'text' as const, text: 'inspect this' },
      {
        type: 'image' as const,
        source: { type: 'base64' as const, media_type: 'image/png' as const, data: 'AQID' },
      },
    ]
    const output = await runtime.runTurn({ agent: owner.agent, prompt: content })
    const query = transport.queries[0]!
    const input = await query.input[Symbol.asyncIterator]().next()
    expect(input.value?.message).toEqual({ role: 'user', content })
    query.push(init())
    query.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('streams one complete turn and persists the Claude session binding', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    const input = await query.input[Symbol.asyncIterator]().next()
    expect(input.value?.message).toEqual({ role: 'user', content: 'hello' })
    query.push(init())
    query.push(delta('hel'))
    query.push(delta('lo'))
    query.push(result())
    await expect(collect(output)).resolves.toEqual([
      { type: 'text-delta', text: 'hel' },
      { type: 'text-delta', text: 'lo' },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cumulativeCostUsd: 0.01 } },
      // The closing prose doubles as the Host's answer under the plugin renderer.
      { type: 'answer', text: 'hello' },
      { type: 'complete', text: 'hello' },
    ])
    const settled = await projection(runtime)
    expect(settled).toMatchObject({
      binding: { claudeSessionId: 'claude-session-1' },
    })
    expect(settled.activities.filter(activity => activity.kind === 'text')).toEqual([
      expect.objectContaining({ text: 'hello', answer: true }),
    ])
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle', claudeSessionId: 'claude-session-1' })
    await runtime.dispose()
  })

  it('learns the context window of whichever model a finished turn ran on', async () => {
    // DSH hides its context meter unless the route publishes a capacity, and
    // only `opus[1m]` carries a static one — every other selector id has to be
    // learned from the CLI, or the meter never appears for it.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    expect(runtime.contextWindow('sonnet')).toBeUndefined()

    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello', model: 'sonnet' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result())
    await collect(output)

    // The probe deliberately runs after the turn's stream closes, so it never
    // delays the reply the user is waiting on.
    await vi.waitFor(() => expect(runtime.contextWindow('sonnet')).toBe(200_000))
    expect(runtime.contextWindow('claude-test')).toBe(200_000)
    expect(query.getContextUsage).toHaveBeenCalledTimes(1)

    // Once known, a later turn on the same model must not probe again.
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'again', model: 'sonnet' })
    query.push(result('again'))
    await collect(second)
    expect(query.getContextUsage).toHaveBeenCalledTimes(1)
    await runtime.dispose()
  })

  describe('when a selector moves to another model or window', () => {
    const usage = (model: string, rawMaxTokens: number) => ({
      categories: [], totalTokens: 0, maxTokens: rawMaxTokens, rawMaxTokens, percentage: 0, gridRows: [], model,
      memoryFiles: [], mcpTools: [], agents: [], isAutoCompactEnabled: true, apiUsage: null,
    })
    const published = async (runtime: ClaudeSupervisor) => {
      const { agent } = fakeAgent()
      const adapter = new ClaudeCodeAdapter(runtime, { currentInitiator: () => agent, get: () => agent }, { open: async () => { throw new Error('unused') } } as never, () => 'claude')
      return (await adapter.resolveModel('claude', 'opus')).context?.contextWindow
    }
    const nextMillisecond = () => new Promise(resolve => setTimeout(resolve, 5))

    it('publishes the new window after a turn on the model the CLI now reports', async () => {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'opus' })
      const query = transport.queries[0]!
      query.getContextUsage.mockResolvedValue(usage('claude-opus-a', 340_000))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-a'))
      query.push(result('one'))
      await collect(first)
      await vi.waitFor(async () => expect(await published(runtime)).toBe(340_000))

      // The refresh fails once: the known window stays, and the next turn asks again.
      const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'opus' })
      query.getContextUsage.mockRejectedValueOnce(new Error('probe unavailable'))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-b'))
      query.push(result('two'))
      await collect(second)
      await vi.waitFor(() => expect(query.getContextUsage).toHaveBeenCalledTimes(2))
      expect(await published(runtime)).toBe(340_000)

      const third = await runtime.runTurn({ agent: owner.agent, prompt: 'three', model: 'opus' })
      query.getContextUsage.mockResolvedValue(usage('claude-opus-b', 680_000))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-b'))
      query.push(result('three'))
      await collect(third)
      await vi.waitFor(async () => expect(await published(runtime)).toBe(680_000))
      expect(runtime.contextWindow('claude-opus-a')).toBe(340_000)
      expect(query.getContextUsage).toHaveBeenCalledTimes(3)
      await runtime.dispose()
    })

    it('takes the window of a newer process, also when an older one reports later', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const older = await runtime.runTurn({ agent: fakeAgent('older').agent, prompt: 'one', model: 'opus' })
      await nextMillisecond()
      const newer = await runtime.runTurn({ agent: fakeAgent('newer').agent, prompt: 'two', model: 'opus' })
      const [olderQuery, newerQuery] = [transport.queries[0]!, transport.queries[1]!]
      olderQuery.getContextUsage.mockResolvedValue(usage('claude-opus-a', 340_000))
      // The same model, another configured window.
      newerQuery.getContextUsage.mockResolvedValue(usage('claude-opus-a', 420_000))

      newerQuery.push(init('newer-session', '/workspace', 'claude-opus-a'))
      newerQuery.push(result('two', 'newer-session'))
      await collect(newer)
      await vi.waitFor(async () => expect(await published(runtime)).toBe(420_000))

      olderQuery.push(init('older-session', '/workspace', 'claude-opus-a'))
      olderQuery.push(result('one', 'older-session'))
      await collect(older)
      await vi.waitFor(() => expect(olderQuery.getContextUsage).toHaveBeenCalledTimes(1))
      await nextMillisecond()
      expect(await published(runtime)).toBe(420_000)
      expect(runtime.contextWindow('claude-opus-a')).toBe(420_000)

      await nextMillisecond()
      const newest = await runtime.runTurn({ agent: fakeAgent('newest').agent, prompt: 'three', model: 'opus' })
      transport.queries[2]!.getContextUsage.mockResolvedValue(usage('claude-opus-b', 680_000))
      transport.queries[2]!.push(init('newest-session', '/workspace', 'claude-opus-b'))
      transport.queries[2]!.push(result('three', 'newest-session'))
      await collect(newest)
      await vi.waitFor(async () => expect(await published(runtime)).toBe(680_000))
      await runtime.dispose()
    })

    it('takes the window of the later process when the clock was set back', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const real = Date.now
      const older = await runtime.runTurn({ agent: fakeAgent('older').agent, prompt: 'one', model: 'opus' })
      const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() - 60_000)
      try {
        const newer = await runtime.runTurn({ agent: fakeAgent('newer').agent, prompt: 'two', model: 'opus' })
        const [olderQuery, newerQuery] = [transport.queries[0]!, transport.queries[1]!]
        olderQuery.getContextUsage.mockResolvedValue(usage('claude-opus-a', 340_000))
        newerQuery.getContextUsage.mockResolvedValue(usage('claude-opus-a', 420_000))
        newerQuery.push(init('newer-session', '/workspace', 'claude-opus-a'))
        newerQuery.push(result('two', 'newer-session'))
        await collect(newer)
        await vi.waitFor(async () => expect(await published(runtime)).toBe(420_000))
        olderQuery.push(init('older-session', '/workspace', 'claude-opus-a'))
        olderQuery.push(result('one', 'older-session'))
        await collect(older)
        await vi.waitFor(() => expect(olderQuery.getContextUsage).toHaveBeenCalledTimes(1))
        await nextMillisecond()
        expect(await published(runtime)).toBe(420_000)
      } finally {
        clock.mockRestore()
        await runtime.dispose()
      }
    })

    it('asks again after an answer that holds no window', async () => {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'opus' })
      const query = transport.queries[0]!
      query.getContextUsage.mockResolvedValueOnce(usage('claude-opus-a', 0)).mockResolvedValue(usage('claude-opus-a', 340_000))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-a'))
      query.push(result('one'))
      await collect(first)
      await vi.waitFor(() => expect(query.getContextUsage).toHaveBeenCalledTimes(1))
      await nextMillisecond()
      expect(await published(runtime)).toBeUndefined()
      const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'opus' })
      query.push(result('two'))
      await collect(second)
      await vi.waitFor(async () => expect(await published(runtime)).toBe(340_000))
      await runtime.dispose()
    })

    it.each([
      ['the same model', 'claude-opus-a', 340_000],
      ['another model', 'claude-opus-b', 680_000],
    ])('asks again when a question fails after another turn has ended on %s', async (_case, model, tokens) => {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'opus' })
      const query = transport.queries[0]!
      let fail = (_: Error): void => undefined
      query.getContextUsage.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject }))
      query.getContextUsage.mockResolvedValue(usage(model, tokens))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-a'))
      query.push(result('one'))
      await collect(first)
      await vi.waitFor(() => expect(query.getContextUsage).toHaveBeenCalledTimes(1))
      const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'opus' })
      query.push(init('claude-session-1', '/workspace', model))
      query.push(result('two'))
      await collect(second)
      await nextMillisecond()
      // One question at a time: one for the new model waits for this answer.
      expect(query.getContextUsage).toHaveBeenCalledTimes(1)
      fail(new Error('no answer'))
      await vi.waitFor(async () => expect(await published(runtime)).toBe(tokens))
      expect(query.getContextUsage).toHaveBeenCalledTimes(2)
      await runtime.dispose()
    })

    it('does not hold the next turn back while it waits for the window', async () => {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'opus' })
      const query = transport.queries[0]!
      let answer = (_: ReturnType<typeof usage>): void => undefined
      query.getContextUsage.mockImplementationOnce(() => new Promise(resolve => { answer = resolve as typeof answer }))
      query.push(init('claude-session-1', '/workspace', 'claude-opus-a'))
      query.push(result('one'))
      await collect(first)
      await vi.waitFor(() => expect(query.getContextUsage).toHaveBeenCalledTimes(1))
      const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'opus' })
      query.push(result('two'))
      await expect(collect(second)).resolves.toContainEqual({ type: 'complete', text: 'two' })
      // The turn that ended meanwhile did not ask a second time.
      expect(query.getContextUsage).toHaveBeenCalledTimes(1)
      answer(usage('claude-opus-a', 340_000))
      await vi.waitFor(async () => expect(await published(runtime)).toBe(340_000))
      await runtime.dispose()
    })
  })

  it('keeps a turn alive when the context window probe fails', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello', model: 'haiku' })
    const query = transport.queries[0]!
    query.getContextUsage.mockRejectedValueOnce(new Error('probe unavailable'))
    query.push(init())
    query.push(result())

    await expect(collect(output)).resolves.toContainEqual({ type: 'complete', text: 'hello' })
    expect(runtime.contextWindow('haiku')).toBeUndefined()
    await runtime.dispose()
  })

  it('keeps the real message_delta sample when a placeholder zero follows it', async () => {
    // Claude Code forwards zero usage on the assistant message and the real
    // per-request numbers on the partial stream's message_delta. Whichever
    // arrives last, a zero must never replace the real prompt sample.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'message_delta', usage: { input_tokens: 4, output_tokens: 12, cache_read_input_tokens: 250_000, cache_creation_input_tokens: 300 } },
    } as unknown as SDKMessage)
    query.push({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [], usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } },
    } as SDKMessage)
    query.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      result: 'hello',
      total_cost_usd: 0.01,
      usage: { input_tokens: 4, output_tokens: 12, cache_read_input_tokens: 250_000, cache_creation_input_tokens: 300 },
    } as SDKMessage)

    const events = await collect(output)
    expect(events).toContainEqual({
      type: 'usage',
      usage: { inputTokens: 4, outputTokens: 12, cacheReadTokens: 250_000, cacheCreationTokens: 300 },
    })
    await runtime.dispose()
  })

  it('reports the newest call prompt-side and the whole turn output', async () => {
    // DSH divides the PROMPT side by the context window. The result usage sums
    // every call in the turn — here two calls that each re-read the same
    // prompt from cache — so reporting it would read as a context twice its
    // real size. Output is not part of that pressure sum, and the last call is
    // usually a short wrap-up, so the turn total is the honest number there.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [], usage: { input_tokens: 1, output_tokens: 10, cache_read_input_tokens: 900 } },
    } as SDKMessage)
    query.push({
      type: 'assistant',
      parent_tool_use_id: 'task-1',
      message: { content: [], usage: { input_tokens: 7, output_tokens: 2, cache_read_input_tokens: 50 } },
    } as SDKMessage)
    query.push({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [], usage: { input_tokens: 2, output_tokens: 20, cache_read_input_tokens: 1_000 } },
    } as SDKMessage)
    query.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      result: 'hello',
      total_cost_usd: 0.01,
      usage: { input_tokens: 3, output_tokens: 30, cache_read_input_tokens: 1_900 },
    } as SDKMessage)

    const events = await collect(output)
    expect(events).toContainEqual({
      type: 'usage',
      usage: { inputTokens: 2, outputTokens: 30, cacheReadTokens: 1_000 },
    })
    // The audit trail still records what the whole turn actually billed, now
    // with the wall clock the transcript footer has no other way to know.
    const snapshot = await projection(runtime)
    const recorded = snapshot.activities.filter(activity => activity.kind === 'usage')
    expect(recorded).toContainEqual(expect.objectContaining({
      usage: expect.objectContaining({
        inputTokens: 3,
        outputTokens: 30,
        cacheReadTokens: 1_900,
        cumulativeCostUsd: 0.01,
        durationMs: expect.any(Number),
      }),
    }))
    await runtime.dispose()
  })

  it('separates cold handoff initialization from a later permission switch and stops sampling on exit', async () => {
    const owner = fakeAgent()
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    const intervals = vi.spyOn(globalThis, 'setInterval')
    const cleared = vi.spyOn(globalThis, 'clearInterval')
    const transport = factory()
    let release = () => {}
    const gate = new Promise<void>(resolve => { release = resolve })
    const runtime = supervisor(args => {
      const query = transport.create(args)
      now += 12
      const fake = transport.queries[0]!
      const init = fake.initializationResult.getMockImplementation()!
      fake.initializationResult.mockImplementationOnce(async () => { await gate; return init() })
      fake.setPermissionMode.mockImplementation(async () => { now += 87; return undefined })
      return query
    })
    try {
      const cold = runtime.runTurn({ agent: owner.agent, prompt: 'cold' })
      await vi.waitFor(() => expect(transport.queries[0]?.initializationResult).toHaveBeenCalledOnce())
      now += 125
      release()
      const output = await cold
      const query = transport.queries[0]!
      query.push(init()); query.push(result('first'))
      await collect(output)
      const first = (await projection(runtime)).activities.find(row => row.kind === 'usage')?.usage?.handoff
      expect(first).toMatchObject({ queryCreateMs: 12, initWaitMs: 125, initReadyMs: 137, prepareMs: 137,
        initialReadMs: 0, legacyImportMs: 0, initialPermissionMs: 0, processEnvMs: 0, permissionReadMs: 0, permissionResolveMs: 0 })
      expect(first).not.toHaveProperty('permissionSwitchMs')
      expect(first).not.toHaveProperty('initRoundTripMs')
      owner.events.push({ type: 'sandbox/mode', data: { mode: 'danger-full-access' }, seq: 2, time: Date.now() },
        { type: 'turn/start', data: { turn: 2 }, seq: 3, time: Date.now() },
        { type: 'step/start', data: { turn: 2, step: 1 }, seq: 4, time: Date.now() })
      const warm = await runtime.runTurn({ agent: owner.agent, prompt: 'warm' })
      query.push(result('second'))
      await collect(warm)
      expect(query.setPermissionMode).toHaveBeenCalledOnce()
      const second = (await projection(runtime)).activities.find(row => row.turn === 2 && row.kind === 'usage')?.usage?.handoff
      expect(second).toMatchObject({ initWaitMs: 0, permissionSwitchMs: 87, prepareMs: 87, loopLagMaxMs: 37 })
      expect(second).not.toHaveProperty('queryCreateMs')
      expect(second).not.toHaveProperty('initSentMs')
      expect(second).not.toHaveProperty('initialPermissionMs')
      await runtime.dispose()
      await expect(runtime.runTurn({ agent: owner.agent, prompt: 'disposed' })).rejects.toThrow()
      const probes = intervals.mock.calls.flatMap((args, i) => args[1] === 50 ? [intervals.mock.results[i]!.value] : [])
      expect(probes.length).toBeGreaterThanOrEqual(2)
      for (const probe of probes) expect(cleared).toHaveBeenCalledWith(probe)
    } finally {
      release()
      cleared.mockRestore(); intervals.mockRestore(); clock.mockRestore()
      await runtime.dispose()
    }
  })

  it('attributes handoff waits once, only to the prompt that was submitted', async () => {
    const transport = factory()
    const owner = fakeAgent()
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const store = new HookedSidecar(root, row => {
      if (row.kind === 'status' && row.phase === 'started') now += 35
    })
    const clear = store.writePromptSuggestion.bind(store)
    vi.spyOn(store, 'writePromptSuggestion').mockImplementation((id, value) => {
      now += 15
      return clear(id, value)
    })
    const runtime = supervisor(transport.create, 4, 60_000, store)
    try {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'sample' })
      const query = transport.queries[0]!
      query.push(init())
      query.push({ ...delta('child'), parent_tool_use_id: 'child' } as SDKMessage)
      query.push(delta('  '))
      query.push(delta('first'))
      query.push(delta('second'))
      query.push(result('firstsecond'))
      await collect(output)
      const history = await new ClaudeSidecarRepository({ root }).read('dsh-session-1')
      const records = history.activities.filter(row => row.kind === 'usage')
      expect(records).toHaveLength(1)
      expect(records[0]?.usage?.handoff).toMatchObject({
        admissionMs: 0, prepareMs: 0, readMs: 0, suggestionMs: 15, snapshotMs: 0, statusMs: 35, composeMs: 0,
        submitMs: 50, firstTextMs: 0,
      })
      expect(records[0]?.usage?.handoff).not.toHaveProperty('keeperWriteMs')
    } finally {
      clock.mockRestore()
      await runtime.dispose()
    }
  })

  it('keeps the first main handoff milestones across later requests and ignores child and blank text', async () => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create)
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    const original = AsyncQueue.prototype.next
    const stamps = new WeakMap<object, number>()
    const reader = vi.spyOn(AsyncQueue.prototype, 'next').mockImplementation(async function (this: AsyncQueue<unknown>) {
      const r = await original.call(this)
      if (!r.done && r.value && typeof r.value === 'object') now = stamps.get(r.value) ?? now
      return r
    })
    try {
      const output = await runtime.runTurn({ agent, prompt: 'sample' })
      const query = transport.queries[0]!
      const frame = (ms: number, event: Record<string, unknown>, parent: string | null = null) => {
        const m = { type: 'stream_event', event, parent_tool_use_id: parent } as SDKMessage
        stamps.set(m, ms)
        query.push(m)
      }
      const start = { type: 'message_start', message: {} }
      const prose = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } })
      query.push(init())
      frame(2, start, 'child')
      frame(3, prose('child prose'), 'child')
      frame(7, start)
      frame(9, { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })
      frame(12, prose('  '))
      frame(26, prose('main'))
      frame(38, start)
      frame(41, prose('more'))
      query.push(result('more'))
      await collect(output)
      const usage = (await projection(runtime)).activities.find(row => row.kind === 'usage')?.usage
      expect(usage?.handoff).toMatchObject({ firstFrameMs: 7, firstBlockMs: 9, firstTextMs: 26 })
    } finally {
      reader.mockRestore()
      clock.mockRestore()
      await runtime.dispose()
    }
  })

  it('records the first text time of a reply that only the result carries', async () => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create)
    try {
      const output = await runtime.runTurn({ agent, prompt: 'sample' })
      const query = transport.queries[0]!
      query.push(init())
      query.push(result('only from the result'))
      await collect(output)
      const usage = (await projection(runtime)).activities.find(row => row.kind === 'usage')?.usage
      expect(usage?.handoff?.firstTextMs).toEqual(expect.any(Number))
    } finally {
      await runtime.dispose()
    }
  })

  it('times the first text at a result that arrives while the turn goes on', async () => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create)
    let now = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now)
    const original = AsyncQueue.prototype.next
    const stamps = new WeakMap<object, number>()
    const reader = vi.spyOn(AsyncQueue.prototype, 'next').mockImplementation(async function (this: AsyncQueue<unknown>) {
      const r = await original.call(this)
      if (!r.done && r.value && typeof r.value === 'object') now = stamps.get(r.value) ?? now
      return r
    })
    try {
      const output = await runtime.runTurn({ agent, prompt: 'sample' })
      const query = transport.queries[0]!
      query.push(init())
      for (const [ms, message] of [
        [50, { ...result('so far'), queued_turn_count: 1 } as unknown as SDKMessage],
        [100, result('the end')],
      ] as const) {
        stamps.set(message, ms)
        query.push(message)
      }
      await collect(output)
      const usage = (await projection(runtime)).activities.find(row => row.kind === 'usage')?.usage
      expect(usage?.handoff?.firstTextMs).toBe(50)
    } finally {
      reader.mockRestore()
      clock.mockRestore()
      await runtime.dispose()
    }
  })

  it("times the main conversation's own output, leaving out tool runs and subagents", async () => {
    // The clock reads the time each frame carries at the moment the supervisor
    // takes it from the stream: deterministic, whatever the host's load.
    let now = 1_000_000
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
    // `for await` reads `next` once, when the supervisor starts reading the
    // stream inside runTurn, so the wrapper goes on the queue type up front.
    const stamped = new WeakMap<object, number>()
    const take = AsyncQueue.prototype.next
    const reader = vi.spyOn(AsyncQueue.prototype, 'next').mockImplementation(async function (this: AsyncQueue<unknown>) {
      const result = await take.call(this)
      const at = result.done === true || result.value === null || typeof result.value !== 'object' ? undefined : stamped.get(result.value)
      if (at !== undefined) now = at
      return result
    })
    try {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create)
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
      const query = transport.queries[0]!
      let clockAt = 1_000_000
      const at = (ms: number) => { clockAt += ms }
      const stream = (event: Record<string, unknown>, parent: string | null = null) => {
        const frame = { type: 'stream_event', parent_tool_use_id: parent, event } as unknown as SDKMessage
        stamped.set(frame as object, clockAt)
        query.push(frame)
      }
      query.push(init())
      // Request 1: 400 ms before its first block, then 2 s of output, 100 tokens.
      stream({ type: 'message_start', message: {} })
      at(400)
      stream({ type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } })
      at(2_000)
      stream({ type: 'message_delta', usage: { output_tokens: 100 } })
      // A tool runs for a minute, and a subagent streams meanwhile: neither counts.
      at(60_000)
      stream({ type: 'message_start', message: {} }, 'task-1')
      stream({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, 'task-1')
      at(5_000)
      stream({ type: 'message_delta', usage: { output_tokens: 900 } }, 'task-1')
      // Request 2: 2 s of output, 100 tokens.
      stream({ type: 'message_start', message: {} })
      stream({ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } })
      at(2_000)
      stream({ type: 'message_delta', usage: { output_tokens: 100 } })
      query.push(result('hello'))
      const events = await collect(output)
      // One output-started per turn, from the main thread's first block only.
      expect(events.filter(event => event.type === 'output-started')).toEqual([{ type: 'output-started', kind: 'thinking' }])
      const snapshot = await projection(runtime)
      const recorded = snapshot.activities.filter(activity => activity.kind === 'usage')
      expect(recorded).toContainEqual(expect.objectContaining({
        usage: expect.objectContaining({ decodeMs: 4_000, decodeTokens: 200 }),
      }))
      await runtime.dispose()
    } finally {
      reader.mockRestore()
      clock.mockRestore()
    }
  })

  it('falls back to the turn total when no call reported its own usage', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result())
    await expect(collect(output)).resolves.toContainEqual({
      type: 'usage',
      usage: { inputTokens: 4, outputTokens: 2, cumulativeCostUsd: 0.01 },
    })
    await runtime.dispose()
  })

  it('gives a gateway model the gateway environment, and a Claude model the Host environment', async () => {
    const transport = factory()
    const asked: string[] = []
    const specs: { env?: Record<string, string | undefined> }[] = []
    // The fake query never spawns; the test calls the spawner it was handed.
    const spawned = (options: { spawnClaudeCodeProcess?: (o: never) => unknown }) => {
      try {
        options.spawnClaudeCodeProcess!({ command: '/local/claude', args: [], cwd: '/workspace', env: { HOME: '/root' }, signal: new AbortController().signal } as never)
      } catch { /* the capturing runtime refuses to start anything */ }
      return specs.at(-1)!.env
    }
    const runtime = new ClaudeSupervisor({
      runtime: { spawn: (spec: { env?: Record<string, string | undefined> }) => { specs.push(spec); throw new Error('captured') } },
      approval: { request: async () => 'allowed-once' },
      userQuestions: { ask: async () => ({ answers: [] }) },
      config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
      queryFactory: transport.create,
      sidecar: new ClaudeSidecarRepository({ root: join(tmpdir(), `dsh-claude-env-${randomUUID()}`) }),
      processEnv: async (model: string) => {
        asked.push(model)
        return model.startsWith('opencode-go/') ? { ANTHROPIC_BASE_URL: 'http://127.0.0.1:3425', ANTHROPIC_AUTH_TOKEN: 'k' } : undefined
      },
    } as never)
    await runtime.runTurn({ agent: fakeAgent('dsh-a').agent, prompt: 'hello', model: 'opencode-go/step-5[1m]' })
    // The key must survive the spawner's scrub of token-shaped names.
    expect(spawned(transport.queries[0]!.options)).toMatchObject({ ANTHROPIC_BASE_URL: 'http://127.0.0.1:3425', ANTHROPIC_AUTH_TOKEN: 'k' })
    // A subscription id saved from magpie's picker runs on Claude Code's own sign-in.
    await runtime.runTurn({ agent: fakeAgent('dsh-b').agent, prompt: 'hello', model: 'claude/claude-opus-5-5[1m]' })
    expect(transport.queries[1]!.options.model).toBe('claude-opus-5-5[1m]')
    expect(spawned(transport.queries[1]!.options)).not.toHaveProperty('ANTHROPIC_BASE_URL')
    expect(asked).toEqual(['opencode-go/step-5[1m]', 'claude-opus-5-5[1m]'])
    await runtime.dispose()
  })

  it('hands Claude the bridged DSH tools as an MCP server, and none when there are none', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const bridge = { type: 'sdk' as const, name: 'dsh', instance: {} as never }
    const seen: string[] = []
    const runtime = new ClaudeSupervisor({
      runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
      approval: { request: async () => 'allowed-once' },
      userQuestions: { ask: async () => ({ answers: [] }) },
      config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
      queryFactory: transport.create,
      sidecar: new ClaudeSidecarRepository({ root: join(tmpdir(), `dsh-claude-bridge-${randomUUID()}`) }),
      dshTools: sessionId => { seen.push(sessionId); return bridge },
    } as never)
    await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    expect(transport.queries[0]!.options.mcpServers).toEqual({ dsh: bridge })
    expect(seen).toEqual(['dsh-session-1'])
    await runtime.dispose()

    const plain = factory()
    const other = supervisor(plain.create)
    await other.runTurn({ agent: fakeAgent().agent, prompt: 'hello' })
    expect(plain.queries[0]!.options.mcpServers).toBeUndefined()
    await other.dispose()
  })

  it('tolerates a repeated system/init across turns', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('hi'))
    query.push(init()) // re-emitted by 2.1.233 in long-lived mode
    query.push(result('hi'))
    await expect(collect(output)).resolves.toContainEqual({ type: 'complete', text: 'hi' })
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle', claudeSessionId: 'claude-session-1' })
    await runtime.dispose()
  })

  it('keeps the launch cwd while later turns and a respawn report Claude’s changed shell cwd', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    expect(query.options).toMatchObject({ cwd: '/workspace' })
    expect(query.options.resume).toBeUndefined()
    query.push(init())
    query.push(result('hello'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'inspect the service' })
    query.push(init())
    query.push({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'cd-1', name: 'Bash', input: { command: 'cd /workspace/service && pwd' } }],
      },
    } as SDKMessage)
    query.push({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'cd-1', content: '/workspace/service' }],
      },
    } as SDKMessage)
    query.push(result('inspected'))
    await collect(second)

    owner.events.push(
      { type: 'turn/start', data: { turn: 3 }, seq: owner.events.length, time: 5 },
      { type: 'step/start', data: { turn: 3, step: 1 }, seq: owner.events.length + 1, time: 6 },
    )
    const third = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
    query.push(init('claude-session-1', '/workspace/service'))
    query.push(result('continued'))
    await expect(collect(third)).resolves.toContainEqual({ type: 'complete', text: 'continued' })
    expect(transport.queries).toHaveLength(1)
    expect(runtime.snapshots()[0]).toMatchObject({ cwd: '/workspace', claudeSessionId: 'claude-session-1', state: 'idle' })
    expect(owner.agent.session.header.cwd).toBe('/workspace')
    const sidecar = sidecars.get(runtime)!
    expect((await sidecar.read(owner.agent.id as string)).binding).toMatchObject({ claudeSessionId: 'claude-session-1', cwd: '/workspace/service' })
    // The working line above the composer counts from this time.
    const turnStarted = (await sidecar.read(owner.agent.id as string)).activities.find(activity => activity.turn === 3 && activity.title === 'Claude Code turn started')
    // The Host's own turn/start time (5 above), not the plugin's admission.
    expect(turnStarted?.at).toBe(5)
    await runtime.dispose()

    const restarted = supervisor(transport.create, 4, 60_000, new ClaudeSidecarRepository({ root: sidecar.root }))
    try {
      const fourth = await restarted.runTurn({ agent: owner.agent, prompt: 'continue after restart' })
      const resumed = transport.queries[1]!
      expect(resumed.options).toMatchObject({ cwd: '/workspace', resume: 'claude-session-1' })
      resumed.push(init('claude-session-1', '/workspace/service'))
      resumed.push(result('resumed'))
      await expect(collect(fourth)).resolves.toContainEqual({ type: 'complete', text: 'resumed' })
      expect(restarted.snapshots()[0]).toMatchObject({ cwd: '/workspace', claudeSessionId: 'claude-session-1', state: 'idle' })
    } finally {
      await restarted.dispose()
    }
  })

  it.each(['fresh', 'resumed', 'rewound'] as const)('rejects a session identity change on repeated init in a %s query', async (mode) => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const sidecar = sidecars.get(runtime)!
    if (mode !== 'fresh') {
      await sidecar.writeBinding(owner.agent.id as string, { claudeSessionId: 'claude-session-1', cwd: '/workspace' })
    }
    if (mode === 'rewound') {
      await sidecar.writeRewind(owner.agent.id as string, {
        ranges: [], anchors: [], snapshots: [], pending: { resumeAt: 'kept-chain-uuid' },
      })
    }
    try {
      const first = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
      const query = transport.queries[0]!
      const acceptedId = mode === 'rewound' ? 'claude-rewound-session' : 'claude-session-1'
      query.push(init(acceptedId))
      query.push(result('hello', acceptedId))
      await collect(first)
      if (mode === 'rewound') expect((await projection(runtime)).rewind?.pending).toBeUndefined()

      const second = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
      query.push(init('unrelated-session'))
      // Even a result matching the unexpected init must not authorize re-binding.
      query.push(result('wrong conversation', 'unrelated-session'))
      await expect(collect(second)).rejects.toThrow(/unexpected session/u)
      expect((await projection(runtime)).binding?.claudeSessionId).toBe(acceptedId)
    } finally {
      await runtime.dispose()
    }
  })

  it('rejects an unexpected session id on the first resumed init even with the launch cwd', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    await sidecars.get(runtime)!.writeBinding(owner.agent.id as string, { claudeSessionId: 'persisted-session', cwd: '/workspace' })
    try {
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
      transport.queries[0]!.push(init('unrelated-session'))
      await expect(collect(output)).rejects.toThrow(/unexpected session/u)
      expect((await projection(runtime)).binding?.claudeSessionId).toBe('persisted-session')
    } finally {
      await runtime.dispose()
    }
  })

  it('keeps one progress record per task and stores task labels short', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'deploy' })
    const query = transport.queries[0]!
    query.push(init())
    const script = `cat > smoke.py <<'EOF'\n${'print(1)\n'.repeat(400)}EOF`
    query.push({ type: 'system', subtype: 'task_started', task_id: 'task-1', description: script, task_type: 'local_bash', session_id: 'claude-session-1' } as SDKMessage)
    for (const step of ['Running Read a', 'Running Read b', 'Running Bash c']) {
      query.push({ type: 'system', subtype: 'task_progress', task_id: 'task-1', description: step, session_id: 'claude-session-1' } as SDKMessage)
    }
    query.push({ type: 'system', subtype: 'task_progress', task_id: 'task-2', description: 'Other task', session_id: 'claude-session-1' } as SDKMessage)
    query.push(result('done'))
    await collect(output)

    const tasks = (await projection(runtime)).activities.filter(activity => activity.kind === 'subagent')
    const progress = tasks.filter(activity => activity.phase === 'updated')
    expect(progress.map(activity => [activity.taskId, activity.title])).toEqual([['task-1', 'Running Bash c'], ['task-2', 'Other task']])
    expect(progress.every(activity => activity.detail === undefined)).toBe(true)
    const started = tasks.find(activity => activity.phase === 'started')
    expect(started?.title?.length).toBeLessThanOrEqual(401)
    expect(started?.detail).toBeUndefined()
  })

  it('preserves running tasks when the long-lived query re-emits system/init', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'deploy' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'task_started',
      task_id: 'task-1',
      description: 'Deploy service',
      task_type: 'local_bash',
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push(result('Deployment continues in the background'))
    await collect(output)

    const revisionBeforeInit = (await projection(runtime)).revision
    query.push(init()) // protocol refresh from the same Query, not a process restart
    await vi.waitFor(async () => {
      const current = await projection(runtime)
      expect(current.revision).toBeGreaterThan(revisionBeforeInit)
      expect(current).toMatchObject({
        tasks: { tasks: [{
          taskId: 'task-1',
          description: 'Deploy service',
          status: 'running',
          originTurn: 1,
          taskType: 'local_bash',
        }] },
      })
    })
    await runtime.dispose()
  })

  const RESUME_PROMPT = '前一模型已达限额。请按最后一条用户指令继续，避免重复操作。'
  const LIMIT_FAILURES: Record<string, readonly [text: string, terminalReason: string]> = {
    'other error': ['API Error: 500', 'api_error'],
    'deferred, then other error': ['API Error: 500', 'api_error'],
    // The CLI's own wordings (2.1.353): the reason alone, and texts other than the 5-hour line.
    'blocking_limit reason': ['Usage limit reached', 'blocking_limit'],
    'usage limit text': ["You've hit your usage limit", 'api_error'],
    'typographic apostrophe': ['You’ve reached your Fable limit for this week', 'api_error'],
  }

  it.each([
    'switch', 'deferred', 'withdrawn', 'unchanged', 'cancelled', 'busy', 'new turn', 'gateway', 'other error',
    'changed again', 'deferred and queued', 'deferred, then other error', 'blocking_limit reason', 'usage limit text',
    'typographic apostrophe',
  ])('handles a subscription limit after a model selection: %s', async scenario => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create)
    const followup = vi.fn()
    const selection = { provider: 'claude:auto', model: 'auto/gpt-6.3-astra' }
    let current = selection
    const pending = { id: 'new-input', content: [{ type: 'text', text: 'report progress' }] }
    const queued = { id: 'queued-1', content: [{ type: 'text', text: 'queued message' }] }
    const nextTurn: Array<{ id: string }> = scenario === 'busy' ? [queued] : []
    let release!: () => void
    const idle = new Promise<void>(resolve => { release = resolve })
    Object.assign(agent, {
      followup, whenIdle: () => idle, model: { current: () => current },
      inbox: {
        nextStep: [], nextTurn,
        remove: (id: string) => {
          const index = nextTurn.findIndex(item => item.id === id)
          if (index >= 0) nextTurn.splice(index, 1)
          return index >= 0
        },
      },
    })
    const output = await runtime.runTurn({ agent, prompt: 'original request', model: scenario === 'gateway' ? 'auto/other' : 'opus' })
    if (scenario !== 'unchanged') agent.session.append('model/selection', selection)
    const query = transport.queries[0]!
    query.push(init())
    if (['deferred', 'withdrawn', 'deferred and queued', 'deferred, then other error'].includes(scenario)) {
      await vi.waitFor(() => expect(runtime.canSteer(agent.id)).toBe(true))
      expect(runtime.deliverSteering(agent.id, 'report progress', [pending.id])).toBe('next-turn')
      if (scenario !== 'withdrawn') nextTurn.push(pending)
      // The owner queued another message behind the kept one.
      if (scenario === 'deferred and queued') nextTurn.push(queued)
    }
    const [error, terminalReason] = LIMIT_FAILURES[scenario] ?? ["You've hit your 5-hour limit · resets 7:10am", 'api_error']
    query.push({ ...result(error), is_error: true, terminal_reason: terminalReason } as SDKMessage)
    await expect(collect(output)).rejects.toThrow(error)
    expect(followup).not.toHaveBeenCalled()
    agent.session.append('turn/end', { turn: 1, reason: { kind: scenario === 'cancelled' ? 'aborted' : 'error' } } as never)
    if (scenario === 'new turn') agent.session.append('turn/start', { turn: 2 })
    if (scenario === 'changed again') current = { provider: 'claude', model: 'opus' }
    release()
    await new Promise(resolve => setImmediate(resolve))
    // Queued input opens the resumed turn; the tail is sent again to wake the driver in order.
    const sent = scenario === 'deferred' ? pending
      : scenario === 'busy' || scenario === 'deferred and queued' ? queued
        : ['switch', 'blocking_limit reason', 'usage limit text', 'typographic apostrophe'].includes(scenario) ? RESUME_PROMPT
          : undefined
    expect(followup).toHaveBeenCalledTimes(sent === undefined ? 0 : 1)
    if (typeof sent === 'string') expect(followup.mock.calls[0]![0].content[0].text).toBe(sent)
    else if (sent !== undefined) expect(followup).toHaveBeenCalledWith(sent)
    // A kept message waits in the queue after another error, as DSH keeps queued input after a failed turn.
    if (scenario === 'deferred and queued' || scenario === 'deferred, then other error') expect(nextTurn).toEqual([pending])
    if (sent !== undefined) {
      expect(JSON.stringify(followup.mock.calls)).not.toContain('original request')
      agent.session.append('turn/start', { turn: 2 })
      agent.session.append('step/start', { turn: 2, step: 1 })
      const next = await runtime.runTurn({ agent, prompt: followup.mock.calls[0]![0].content[0].text, model: selection.model })
      expect(transport.queries).toHaveLength(2)
      expect(transport.queries[1]!.options).toMatchObject({ resume: 'claude-session-1', model: selection.model })
      transport.queries[1]!.push(init())
      transport.queries[1]!.push(result('continued'))
      await collect(next)
    }
    await runtime.dispose()
  })

  it('gives a subagent notice to the running turn while the words of the user wait for the gateway model', async () => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create)
    Object.assign(agent, { model: { current: () => ({ provider: 'claude:auto', model: 'auto/gpt-6.3-astra' }) } })
    const output = await runtime.runTurn({ agent, prompt: 'wait for the reviewer', model: 'opus' })
    const query = transport.queries[0]!
    query.push(init())
    await vi.waitFor(() => expect(runtime.canSteer(agent.id)).toBe(true))
    const input = query.input[Symbol.asyncIterator]()
    await input.next()
    expect(runtime.deliverSteering(agent.id, 'change of plan', ['message-1'], false)).toBe('next-turn')
    expect(runtime.deliverSteering(agent.id, 'the reviewer finished', ['notice-1'], true)).toBe('delivered')
    expect((await input.next()).value?.message.content).toBe('the reviewer finished')
    query.push(result('done'))
    await collect(output)
    await runtime.dispose()
  })

  it('says where to sign in when Claude Code asks for its own /login command', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push({ ...result('Not logged in · Please run /login'), is_error: true, terminal_reason: 'api_error' } as SDKMessage)
    const error = await collect(output).catch((caught: unknown) => caught) as Error
    expect(error.message).toContain('open a terminal, type /local/claude auth login and press Enter')
    expect(error.message).not.toContain('/login')
    await runtime.dispose()
  })

  it.each([
    ['at once', []],
    ['after some text', [delta('Let me look.')]],
    ['after some text and a tool call', [delta('Let me look.'), toolCallMessage, toolResultMessage]],
  ])('says a failure %s one time, although Claude Code says it as its answer too', async (_, before) => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const failure = 'Not logged in · Please run /login'
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const messages = [
      init(),
      ...before,
      { type: 'assistant', error: 'authentication_failed', message: { role: 'assistant', content: [{ type: 'text', text: failure }] } } as unknown as SDKMessage,
      { ...result(failure), is_error: true, terminal_reason: 'api_error' } as SDKMessage,
    ]
    for (const message of messages) transport.queries[0]!.push(message)
    await collect(output).catch(() => undefined)
    const { activities } = await projection(runtime)
    expect(activities.filter(activity => activity.kind === 'text' && activity.text !== '').map(activity => activity.text)).toEqual(before.length === 0 ? [] : ['Let me look.'])
    expect(activities.filter(activity => activity.kind === 'error').map(activity => activity.summary)).toEqual([expect.stringContaining('(Not logged in)')])
    await runtime.dispose()
  })

  it('looks Claude Code up at each process start, so a new install needs no restart', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    let installed: string | undefined
    Object.assign(configs.get(runtime)!, {
      locateExecutable: async () => {
        if (installed === undefined) throw new Error('install Claude Code')
        return installed
      },
    })
    await expect(runtime.runTurn({ agent: owner.agent, prompt: 'hello' })).rejects.toThrow('install Claude Code')
    expect(transport.queries).toHaveLength(0)
    installed = '/home/user/.local/bin/claude'
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello again' })
    expect(transport.queries[0]!.options).toMatchObject({ pathToClaudeCodeExecutable: installed })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('hi'))
    await collect(output)
    await runtime.dispose()
  })

  it('surfaces the terminal reason for an is_error failure result', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push({
      type: 'result',
      subtype: 'success',
      is_error: true,
      terminal_reason: 'api_error',
      session_id: 'claude-session-1',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 0 },
    } as SDKMessage)
    await expect(collect(output)).rejects.toThrow(/api_error/)
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle', claudeSessionId: 'claude-session-1' })
    await runtime.dispose()
  })

  it('labels a background Bash job with its command, which the Host draws after "$"', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const started: Array<{ kind: string; label: string }> = []
    const runtime = new ClaudeSupervisor({
      runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
      approval: { request: async () => 'allowed-once' },
      userQuestions: { ask: async () => ({ answers: [] }) },
      config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
      queryFactory: transport.create,
      sidecar: new ClaudeSidecarRepository({ root: join(tmpdir(), `dsh-claude-jobs-${randomUUID()}`) }),
      hostJobs: {
        started: (_session: string, _task: string, kind: string, label: string) => { started.push({ kind, label }) },
        progress: () => undefined,
        settled: () => undefined,
        noteOutput: () => undefined,
        abandon: () => undefined,
      },
    } as never)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [{ type: 'tool_use', id: 'bash-1', name: 'Bash', input: { command: 'pnpm check > check.log 2>&1', description: 'Run the full check', run_in_background: true } }] },
    } as SDKMessage)
    query.push({
      type: 'system', subtype: 'task_started', task_id: 'task-1', tool_use_id: 'bash-1',
      description: 'Run the full check', task_type: 'local_bash', is_backgrounded: true, session_id: 'claude-session-1',
    } as unknown as SDKMessage)
    query.push({
      type: 'system', subtype: 'task_started', task_id: 'task-2',
      description: 'Explore the repo', task_type: 'local_agent', session_id: 'claude-session-1',
    } as unknown as SDKMessage)
    // The turn stays open while its background work runs; the jobs register now.
    // The unload below ends it.
    void collect(output).catch(() => undefined)
    await vi.waitFor(() => { expect(started).toHaveLength(2) })
    expect(started).toEqual([
      { kind: 'bash', label: 'pnpm check > check.log 2>&1' },
      { kind: 'subagent', label: 'Explore the repo' },
    ])
    await runtime.dispose()
  })

  // Seen live 2026-12-05: task_updated brings the status before the
  // notification that names the output file; the job must wait for it, and a
  // Workflow job gets its agent lines and its result before it closes.
  it('settles a job from the notification, not the bare status before it, with the Workflow log first', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const calls: string[] = []
    const runtime = new ClaudeSupervisor({
      runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
      approval: { request: async () => 'allowed-once' },
      userQuestions: { ask: async () => ({ answers: [] }) },
      config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
      queryFactory: transport.create,
      sidecar: new ClaudeSidecarRepository({ root: join(tmpdir(), `dsh-claude-jobs-${randomUUID()}`) }),
      hostJobs: {
        started: () => undefined,
        progress: (_s: string, _t: string, line: string) => { calls.push(`progress ${line}`) },
        log: (_s: string, _t: string, lines: readonly string[]) => { if (lines.length > 0) calls.push(`log ${lines.join(' | ')}`) },
        settleSoon: (_s: string, _t: string, status: string) => { calls.push(`soon ${status}`) },
        settled: (_s: string, _t: string, status: string, _summary?: string, file?: string) => { calls.push(`settled ${status} ${file === undefined ? '' : 'file'}`) },
        noteOutput: () => undefined,
        abandon: () => undefined,
      },
    } as never)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    const outputFile = join(tmpdir(), `dsh-claude-wf-${randomUUID()}.output`)
    await writeFile(outputFile, JSON.stringify({ result: { total: 3 } }))
    query.push(init())
    query.push({ type: 'system', subtype: 'task_started', task_id: 'w1', tool_use_id: 'call-1', task_type: 'local_workflow', workflow_name: 'test', session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', workflow_progress: [{ type: 'workflow_phase', index: 1, title: 'Count' }, { type: 'workflow_agent', index: 1, label: 'a', phaseIndex: 1, state: 'done' }], session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'system', subtype: 'task_updated', task_id: 'w1', patch: { status: 'completed' }, session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'system', subtype: 'task_notification', task_id: 'w1', tool_use_id: 'call-1', status: 'completed', summary: 'done', output_file: outputFile, session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push(result())
    await collect(output)
    await vi.waitFor(() => { expect(calls.at(-1)).toBe('settled completed file') })
    expect(calls).toEqual([
      'log ✓ Count / a',
      'progress Count · 1/1',
      'soon completed',
      'log  | {\n  "total": 3\n}',
      'settled completed file',
    ])
    await rm(outputFile, { force: true })
    await runtime.dispose()
  })

  it('tracks Claude tasks on the session board, including after the turn ends', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'task_started',
      task_id: 'task-1',
      description: 'Run deploy script',
      task_type: 'local_bash',
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push(result())
    await collect(output)
    await vi.waitFor(async () => {
      await expect(projection(runtime)).resolves.toMatchObject({
        tasks: { tasks: [{ taskId: 'task-1', description: 'Run deploy script', status: 'running', originTurn: 1, taskType: 'local_bash' }] },
      })
    })
    expect((await projection(runtime)).activities.some(activity => activity.taskId === 'task-1')).toBe(true)

    // The turn is over: background notifications must still reach the board.
    query.push({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'task-1',
      status: 'completed',
      summary: 'deploy finished',
      usage: { total_tokens: 120, tool_uses: 2, duration_ms: 3_000 },
      session_id: 'claude-session-1',
    } as SDKMessage)
    await vi.waitFor(async () => {
      await expect(projection(runtime)).resolves.toMatchObject({
        tasks: { tasks: [{
          taskId: 'task-1',
          status: 'completed',
          summary: 'deploy finished',
          usage: { totalTokens: 120, toolUses: 2, durationMs: 3_000 },
        }] },
      })
    })
    await runtime.dispose()
  })

  it('keeps the turn open for a task that task_started marks backgrounded, with no background list', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'run the suite in the background' })
    const collected = collect(output)
    const query = transport.queries[0]!
    const input = query.input[Symbol.asyncIterator]()
    await input.next()
    query.push(init())
    query.push({ type: 'system', subtype: 'task_started', task_id: 'suite', description: 'Run the suite', task_type: 'local_bash', is_backgrounded: true, session_id: 'claude-session-1' } as SDKMessage)
    query.push(result('The suite runs in the background.'))
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.state).toBe('running'))
    let settled = false
    void collected.then(() => { settled = true })
    await new Promise(done => setTimeout(done, 50))
    expect(settled).toBe(false)
    query.push({ type: 'system', subtype: 'task_notification', task_id: 'suite', status: 'completed', summary: 'suite passed', session_id: 'claude-session-1' } as SDKMessage)
    const followUp = await input.next()
    expect(followUp.value?.message.content).toContain('all settled')
    query.push(delta('The suite passed.'))
    query.push({ ...result('The suite passed.') as object, user_message_uuid: (followUp.value as { uuid?: string })?.uuid } as SDKMessage)
    await expect(collected).resolves.toEqual(expect.arrayContaining([{ type: 'complete', text: 'The suite passed.' }]))
    await runtime.dispose()
  })

  it('keeps the turn open and asks Claude for one report after all background tasks settle', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'deploy both services' })
    const collected = collect(output)
    const query = transport.queries[0]!
    const input = query.input[Symbol.asyncIterator]()
    await input.next() // direct user prompt
    query.push(init())
    for (const taskId of ['task-1', 'task-2']) {
      query.push({
        type: 'system',
        subtype: 'task_started',
        task_id: taskId,
        description: `Deploy ${taskId}`,
        task_type: 'local_bash',
        session_id: 'claude-session-1',
      } as SDKMessage)
    }
    query.push({
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [
        { task_id: 'task-1', task_type: 'local_bash', description: 'Deploy task-1' },
        { task_id: 'task-2', task_type: 'local_bash', description: 'Deploy task-2' },
      ],
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push(result('Both deployments are running in the background.'))
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.state).toBe('running'))
    // The turn is still running, so it has no closing total to show yet.
    expect((await projection(runtime)).activities.filter(activity => activity.kind === 'usage')).toEqual([])

    query.push({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'task-1',
      status: 'completed',
      summary: 'first deployed',
      session_id: 'claude-session-1',
    } as SDKMessage)
    let followUpReceived = false
    const followUpPromise = input.next().then(value => {
      followUpReceived = !value.done
      return value
    })
    await Promise.resolve()
    expect(followUpReceived).toBe(false)

    // Claude Code automatically reacts to task notifications and can emit an
    // uncorrelated top-level result while other background work is still
    // running. Publish it as progress without closing the original DSH turn.
    query.push(delta('First task settled; still waiting for the second.'))
    query.push(result('First task settled; still waiting for the second.'))
    await vi.waitFor(() => expect(runtime.snapshots()[0]).toMatchObject({ state: 'running' }))
    expect(followUpReceived).toBe(false)

    query.push({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'task-2',
      status: 'failed',
      summary: 'second failed',
      session_id: 'claude-session-1',
    } as SDKMessage)
    const followUp = await followUpPromise
    expect(followUp.value?.message.content).toContain('all settled')
    expect(followUp.value?.message.content).toContain('completed or failed')
    query.push(result('Service one deployed; service two failed.'))

    await expect(collected).resolves.toEqual(expect.arrayContaining([
      { type: 'segment-complete', text: 'Both deployments are running in the background.' },
      { type: 'segment-complete', text: 'First task settled; still waiting for the second.' },
      { type: 'complete', text: 'Service one deployed; service two failed.' },
    ]))
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle' })
    // ... and one once it is over, not one per settled segment.
    expect((await projection(runtime)).activities.filter(activity => activity.kind === 'usage')).toHaveLength(1)
    await runtime.dispose()
  })

  it('folds the background tasks level signal into the board', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [{ task_id: 'bg-1', task_type: 'local_bash', description: 'watch logs' }],
      session_id: 'claude-session-1',
    } as SDKMessage)
    await vi.waitFor(async () => {
      await expect(projection(runtime)).resolves.toMatchObject({
        tasks: { tasks: [{ taskId: 'bg-1', description: 'watch logs', status: 'running', originTurn: 1, backgrounded: true }] },
      })
    })
    query.push(result())
    const collected = collect(output)

    // Membership leaving the level marks the task settled (REPLACE semantics).
    query.push({
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [],
      session_id: 'claude-session-1',
    } as SDKMessage)
    await vi.waitFor(async () => {
      await expect(projection(runtime)).resolves.toMatchObject({
        tasks: { tasks: [{ taskId: 'bg-1', status: 'completed' }] },
      })
    })
    query.push(result('Background task completed.'))
    await collected
    await runtime.dispose()
  })

  it('reports the latest cumulative cost without summing across turns', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two' })
    query.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      result: 'two',
      total_cost_usd: 0.03,
      usage: { input_tokens: 6, output_tokens: 3 },
    } as SDKMessage)
    const secondEvents = await collect(second)
    // The SDK total_cost_usd is the running total; we must report 0.03, not 0.01 + 0.03.
    expect(secondEvents).toContainEqual({
      type: 'usage',
      usage: { inputTokens: 6, outputTokens: 3, cumulativeCostUsd: 0.03 },
    })
    await runtime.dispose()
  })

  it('settles a completed turn even when durable activity append fails', async () => {
    const transport = factory()
    let failAfterStart = false
    const owner = fakeAgent()
    const root = join(tmpdir(), `dsh-claude-hook-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new HookedSidecar(root, activity => {
      if (failAfterStart && activity.phase === 'completed') throw new Error('storage unavailable')
    })
    const runtime = supervisor(transport.create, 4, 60_000, sidecar)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('hel'))
    failAfterStart = true
    query.push(result('hel'))
    await expect(collect(output)).resolves.toContainEqual({ type: 'complete', text: 'hel' })
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle', claudeSessionId: 'claude-session-1' })
    await runtime.dispose()
  })

  it('learns the model lineup from the CLI, so a model shipped after this release still reaches the selector', async () => {
    // The lineup rides on the initialize response every session already awaits;
    // nothing here enumerates model ids, which is the whole point.
    const transport = factory([
      { value: 'claude-nextthing-9[1m]', resolvedModel: 'claude-nextthing-9[1m]', displayName: 'Nextthing', description: 'Ships between plugin releases' },
    ])
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: fakeAgent().agent, prompt: 'hello' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result())
    await collect(output)

    expect(latestClaudeModels()[0]).toEqual(
      { id: 'nextthing[1m]', value: 'claude-nextthing-9[1m]', name: 'Nextthing', description: 'Ships between plugin releases', contextWindow: 1_000_000 },
    )
    await runtime.dispose()
  })

  it('keeps the live model across metadata refreshes run with the plugin default', async () => {
    // The idle refresh (commands, context usage, plan usage) runs with the
    // plugin default model. It must observe the session, not re-model it:
    // switching here raced the turn's own switch and answered on Opus.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'fable' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result('one'))
    await collect(first)

    await runtime.supportedCommands(owner.agent)
    expect(query.setModel).not.toHaveBeenCalled()
    expect(runtime.snapshots()[0]?.model).toBe('fable')
    await vi.waitFor(() => expect(runtime.contextWindow('fable')).toBe(200_000))
    await runtime.dispose()
  })

  it('rebuilds the query when the model changes and resumes the bound session', async () => {
    // A live setModel would keep the CLI's frozen system prompt, so the turn
    // answers as the old model; only a fresh process picks the new one up.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'fable' })
    const query = transport.queries[0]!
    expect(query.options.model).toBe('fable')
    query.push(init())
    query.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'default' })
    expect(query.setModel).not.toHaveBeenCalled()
    const next = transport.queries[1]!
    expect(next.options).toMatchObject({ model: 'default', resume: 'claude-session-1' })
    next.push(init())
    next.push(result('two'))
    await collect(second)
    expect(runtime.snapshots()[0]).toMatchObject({ model: 'default' })
    await runtime.dispose()
  })

  it('reuses one streaming query for multiple turns', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two' })
    query.push(result('two'))
    await expect(collect(second)).resolves.toContainEqual({ type: 'complete', text: 'two' })
    expect(transport.queries).toHaveLength(1)
    await runtime.dispose()
  })

  it('resumes the newest persisted Claude session binding', async () => {
    const transport = factory()
    const owner = fakeAgent()
    owner.events.push({
      type: 'claude-code/session-bound',
      data: { claudeSessionId: 'persisted-claude-session', sdkVersion: '0.3.233', cwd: '/workspace' },
      seq: owner.events.length,
      time: 5,
    })
    const runtime = supervisor(transport.create)
    await sidecars.get(runtime)!.importLegacy(owner.agent.id as string, owner.agent.session.snapshotEvents())
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
    expect(transport.queries[0]?.options.resume).toBe('persisted-claude-session')
    transport.queries[0]!.push(init('persisted-claude-session'))
    transport.queries[0]!.push(result('continued', 'persisted-claude-session'))
    await collect(output)
    await runtime.dispose()
  })

  it('accepts the restored shell cwd on resume but still rejects a fresh process elsewhere', async () => {
    const transport = factory()
    const owner = fakeAgent()
    owner.events.push({
      type: 'claude-code/session-bound',
      data: { claudeSessionId: 'persisted-claude-session', sdkVersion: '0.3.233', cwd: '/workspace' },
      seq: owner.events.length,
      time: 5,
    })
    const runtime = supervisor(transport.create)
    await sidecars.get(runtime)!.importLegacy(owner.agent.id as string, owner.agent.session.snapshotEvents())
    // The last turn's Bash `cd` is where Claude Code resumes its shell.
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
    transport.queries[0]!.push(init('persisted-claude-session', '/workspace/services/accounting-service'))
    transport.queries[0]!.push(result('continued', 'persisted-claude-session'))
    await expect(collect(output)).resolves.toContainEqual(expect.objectContaining({ type: 'text-delta', text: 'continued' }))

    const fresh = fakeAgent('dsh-session-2')
    const wrong = await runtime.runTurn({ agent: fresh.agent, prompt: 'hello' })
    transport.queries[1]!.push(init('claude-session-2', '/elsewhere'))
    await expect(collect(wrong)).rejects.toThrow(/unexpected cwd/u)
    await runtime.dispose()
  })

  it('creates only one query for concurrent first turns in one session', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const [firstPromise, secondPromise] = [
      runtime.runTurn({ agent: owner.agent, prompt: 'one' }),
      runtime.runTurn({ agent: owner.agent, prompt: 'two' }),
    ]
    const first = await firstPromise
    await expect(secondPromise).rejects.toBeInstanceOf(ClaudeTurnBusyError)
    expect(transport.queries).toHaveLength(1)
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)
    await runtime.dispose()
  })

  it('publishes the process wait for the whole queue until cancellation or admission', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const changes: [string, unknown][] = []
    const unsub = runtime.subscribeProcessWait(id => { changes.push([id, runtime.processWait(id)]) })
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const second = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    const wait = { busy: 1, limit: 1 }
    await vi.waitFor(() => expect(runtime.processWait('two')).toEqual(wait))
    const controller = new AbortController()
    const third = runtime.runTurn({ agent: fakeAgent('three').agent, prompt: 'three', signal: controller.signal })
    expect(runtime.processWait('one')).toBeUndefined()
    expect(runtime.processWait('three')).toEqual(wait)
    controller.abort()
    await expect(third).rejects.toMatchObject({ name: 'AbortError' })
    expect(runtime.processWait('three')).toBeUndefined()
    expect((await projection(runtime, 'three')).activities).toEqual([])
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)
    const output = await second
    expect(runtime.processWait('two')).toBeUndefined()
    expect(changes).toEqual([['two', wait], ['three', wait], ['three', undefined], ['two', undefined]])
    unsub()
    transport.queries[1]!.push(init('claude-session-2'))
    transport.queries[1]!.push(result('two', 'claude-session-2'))
    await collect(output)
    await runtime.dispose()
  })

  it('waits for a busy process cap before admitting the next session', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const one = fakeAgent('one')
    const two = fakeAgent('two')
    const [firstPromise, secondPromise] = [
      runtime.runTurn({ agent: one.agent, prompt: 'one' }),
      runtime.runTurn({ agent: two.agent, prompt: 'two' }),
    ]
    const first = await firstPromise
    let secondState: 'pending' | 'resolved' | 'rejected' = 'pending'
    void secondPromise.then(
      () => { secondState = 'resolved' },
      () => { secondState = 'rejected' },
    )
    await new Promise(resolve => setImmediate(resolve))
    expect(secondState).toBe('pending')
    expect(transport.queries).toHaveLength(1)
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)

    const second = await secondPromise
    expect(transport.queries).toHaveLength(2)
    transport.queries[1]!.push(init('claude-session-2'))
    transport.queries[1]!.push(result('two', 'claude-session-2'))
    await collect(second)
    await runtime.dispose()
  })

  it('cancels a turn while it waits for process capacity without creating a query', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const controller = new AbortController()
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two', signal: controller.signal })
    const outcome = waiting.then(
      () => 'resolved',
      error => error instanceof Error ? error.name : 'rejected',
    )

    try {
      await new Promise(resolve => setImmediate(resolve))
      expect(transport.queries).toHaveLength(1)
      controller.abort()
      await expect(Promise.race([
        outcome,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('AbortError')
      expect(transport.queries).toHaveLength(1)
    } finally {
      transport.queries[0]!.push(init())
      transport.queries[0]!.push(result('one'))
      await collect(first)
      await waiting.catch(() => undefined)
      await runtime.dispose()
    }
  })

  it('admits a waiting session when the occupied session is disposed', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const firstOutcome = collect(first).then(
      () => 'resolved',
      error => error instanceof Error ? error.name : 'rejected',
    )
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    const waitingOutcome = waiting.then(() => 'admitted', () => 'rejected')

    try {
      await new Promise(resolve => setImmediate(resolve))
      expect(transport.queries).toHaveLength(1)
      await runtime.disposeSession('one')
      await expect(firstOutcome).resolves.toBe('AbortError')
      await vi.waitFor(() => {
        expect(transport.queries).toHaveLength(2)
      })
      await expect(waitingOutcome).resolves.toBe('admitted')
    } finally {
      runtime.limitsChanged()
      await waiting.catch(() => undefined)
      await runtime.dispose()
    }
  })

  it('admits capacity waiters in request order', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const secondPromise = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    const thirdPromise = runtime.runTurn({ agent: fakeAgent('three').agent, prompt: 'three' })
    let thirdState: 'pending' | 'resolved' | 'rejected' = 'pending'
    void thirdPromise.then(
      () => { thirdState = 'resolved' },
      () => { thirdState = 'rejected' },
    )

    transport.queries[0]!.push(init('one-claude-session'))
    transport.queries[0]!.push(result('one', 'one-claude-session'))
    await collect(first)
    const second = await secondPromise
    expect(transport.queries).toHaveLength(2)
    expect(thirdState).toBe('pending')

    transport.queries[1]!.push(init('two-claude-session'))
    transport.queries[1]!.push(result('two', 'two-claude-session'))
    await collect(second)
    const third = await thirdPromise
    expect(transport.queries).toHaveLength(3)
    transport.queries[2]!.push(init('three-claude-session'))
    transport.queries[2]!.push(result('three', 'three-claude-session'))
    await collect(third)
    await runtime.dispose()
  })

  it('promptly cancels a later FIFO admission while the head remains capacity-blocked', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const secondPromise = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    const controller = new AbortController()
    const thirdPromise = runtime.runTurn({ agent: fakeAgent('three').agent, prompt: 'three', signal: controller.signal })
    const thirdOutcome = thirdPromise.then(
      () => 'resolved',
      error => error instanceof Error ? error.name : 'rejected',
    )

    try {
      await new Promise(resolve => setImmediate(resolve))
      controller.abort()
      await expect(Promise.race([
        thirdOutcome,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('AbortError')
      expect(transport.queries).toHaveLength(1)

      transport.queries[0]!.push(init('one-claude-session'))
      transport.queries[0]!.push(result('one', 'one-claude-session'))
      await collect(first)
      const second = await secondPromise
      transport.queries[1]!.push(init('two-claude-session'))
      transport.queries[1]!.push(result('two', 'two-claude-session'))
      await collect(second)
      expect(transport.queries).toHaveLength(2)
    } finally {
      controller.abort()
      await runtime.dispose()
      await thirdPromise.catch(() => undefined)
    }
  })

  it('admits a capacity waiter when the process cap is raised', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    await new Promise(resolve => setImmediate(resolve))
    expect(transport.queries).toHaveLength(1)

    configs.get(runtime)!.maxProcesses = 2
    runtime.limitsChanged()
    const second = await waiting
    expect(transport.queries).toHaveLength(2)

    transport.queries[0]!.push(init('one-claude-session'))
    transport.queries[0]!.push(result('one', 'one-claude-session'))
    transport.queries[1]!.push(init('two-claude-session'))
    transport.queries[1]!.push(result('two', 'two-claude-session'))
    await Promise.all([collect(first), collect(second)])
    await runtime.dispose()
  })

  it('rejects capacity waiters when the supervisor is disposed', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const firstOutcome = collect(first).catch(() => [])
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
    await new Promise(resolve => setImmediate(resolve))

    await runtime.dispose()

    await expect(waiting).rejects.toThrow('supervisor is disposed')
    await firstOutcome
    expect(transport.queries).toHaveLength(1)
  })

  it('cancels an admission still importing sidecar state when its session is disposed', async () => {
    const transport = factory()
    const root = join(tmpdir(), `dsh-claude-deferred-import-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new DeferredImportSidecar(root)
    const runtime = supervisor(transport.create, 1, 60_000, sidecar)
    const waiting = runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })

    await sidecar.started
    const disposing = runtime.disposeSession('one')
    const outcome = waiting.then(
      () => 'resolved',
      error => error instanceof Error ? error.name : 'rejected',
    )
    await expect(Promise.race([
      outcome,
      new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
    ])).resolves.toBe('AbortError')
    sidecar.release?.()
    await disposing

    expect(transport.queries).toHaveLength(0)
    expect(runtime.snapshots()).toHaveLength(0)
    await runtime.dispose()
  })

  it('has every row on disk when an unload returns, so the next supervisor can write at once', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    transport.queries[0]!.push(init())
    for (let index = 0; index < MAX_UNREAD_STEERED_PROMPTS; index += 1) {
      expect(runtime.deliverSteering('dsh-session-1', `notice ${index}`)).toBe('delivered')
    }
    await runtime.dispose()
    await collect(output).catch(() => undefined)

    const next = new ClaudeSidecarRepository({ root: sidecarRoots.at(-1)! })
    await next.appendActivity('dsh-session-1', { kind: 'status', phase: 'completed', title: 'first row after the reload', turn: 2, step: 1, ordinal: 0 })
    const { activities } = await next.read('dsh-session-1')
    expect(activities.filter(row => row.kind === 'steering')).toHaveLength(MAX_UNREAD_STEERED_PROMPTS)
    expect(activities.at(-1)?.title).toBe('first row after the reload')
  })

  it('has the task board on disk when an unload returns, also when its write was put off', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'two tasks' })
    transport.queries[0]!.push(init())
    // The second one starts within a second of the first: its board waits.
    for (const id of ['task-1', 'task-2']) {
      transport.queries[0]!.push({
        type: 'system', subtype: 'task_started', task_id: id, tool_use_id: `tool-${id}`,
        description: id, task_type: 'local_agent', session_id: 'claude-session-1',
      } as unknown as SDKMessage)
    }
    await vi.waitFor(async () => {
      expect((await projection(runtime)).activities.some(row => row.taskId === 'task-2')).toBe(true)
    })
    await runtime.dispose()
    await collect(output).catch(() => undefined)

    const { tasks } = await new ClaudeSidecarRepository({ root: sidecarRoots.at(-1)! }).read('dsh-session-1')
    expect(tasks?.tasks.map(task => task.taskId)).toEqual(['task-1', 'task-2'])
  })

  it('writes nothing more once an unload has returned', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'a slow command' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push({
      type: 'assistant', parent_tool_use_id: null, session_id: 'claude-session-1',
      message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: 'Bash', input: { command: 'sleep 600' } }] },
    } as unknown as SDKMessage)
    await vi.waitFor(async () => {
      expect((await projection(runtime)).activities.some(row => row.toolUseId === 'call-1')).toBe(true)
    })
    // A request that Claude answers late, and a row that waits for the answer.
    let answer = (_moved: boolean): void => {}
    transport.queries[0]!.backgroundTasks.mockImplementationOnce(() => new Promise(resolve => { answer = resolve }))
    const moved = runtime.backgroundToolCall('dsh-session-1', 'call-1')
    await vi.waitFor(() => { expect(transport.queries[0]!.backgroundTasks).toHaveBeenCalled() })
    await runtime.dispose()
    await collect(output).catch(() => undefined)
    const root = sidecarRoots.at(-1)!
    const { revision } = await new ClaudeSidecarRepository({ root }).read('dsh-session-1')

    answer(true)
    await moved
    expect((await new ClaudeSidecarRepository({ root }).read('dsh-session-1')).revision).toBe(revision)
  })

  it('stops waiting for a write, and says so, before DSH ends the process', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const warnings: string[] = []
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'plugin', warnings)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    // Another live process holds the session file: a write waits 5 s for it.
    await sidecars.get(runtime)!.flushTranscriptText('dsh-session-1')
    await projection(runtime)
    const file = join(sidecarRoots.at(-1)!, `${Buffer.from('dsh-session-1').toString('base64url')}.json`)
    await writeFile(`${file}.lock`, `${hostname()}\n${process.pid}\n${randomUUID()}\n`)
    transport.queries[0]!.push(init())
    await new Promise(resolve => setTimeout(resolve, 100))

    const started = performance.now()
    await runtime.dispose()
    // DSH gives the whole Host 5 s from the signal.
    expect(performance.now() - started).toBeLessThan(4_500)
    expect(warnings).toContainEqual(expect.stringContaining('rows can be missing after this unload'))
    await collect(output).catch(() => undefined)

    // The write that waited gave up: the next supervisor does not meet it.
    await rm(`${file}.lock`)
    const next = new ClaudeSidecarRepository({ root: sidecarRoots.at(-1)! })
    await next.appendActivity('dsh-session-1', { kind: 'status', phase: 'completed', title: 'first row after the reload', turn: 2, step: 1, ordinal: 0 })
    expect((await next.read('dsh-session-1')).activities.at(-1)?.title).toBe('first row after the reload')
  }, 15_000)

  it('awaits and cancels an admission still importing sidecar state during plugin disposal', async () => {
    const transport = factory()
    const root = join(tmpdir(), `dsh-claude-deferred-import-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new DeferredImportSidecar(root)
    const runtime = supervisor(transport.create, 1, 60_000, sidecar)
    const waiting = runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })

    await sidecar.started
    const disposing = runtime.dispose()
    const outcome = waiting.then(
      () => 'resolved',
      error => error instanceof Error ? error.message : 'rejected',
    )
    await expect(Promise.race([
      outcome,
      new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
    ])).resolves.toContain('supervisor is disposed')
    sidecar.release?.()
    await disposing

    expect(transport.queries).toHaveLength(0)
    expect(runtime.snapshots()).toHaveLength(0)
  })

  it('writes the rows of a turn that the unload cancels before its prompt is sent', async () => {
    const transport = factory()
    const root = join(tmpdir(), `dsh-claude-cancelled-rows-${randomUUID()}`)
    sidecarRoots.push(root)
    let release = (): void => {}
    let reached = (): void => {}
    const held = new Promise<void>(resolve => { release = resolve })
    const started = new Promise<void>(resolve => { reached = resolve })
    class HeldSidecar extends ClaudeSidecarRepository {
      override async writePromptSuggestion(...input: Parameters<ClaudeSidecarRepository['writePromptSuggestion']>) {
        reached()
        await held
        return super.writePromptSuggestion(...input)
      }
    }
    const runtime = supervisor(transport.create, 4, 60_000, new HeldSidecar({ root }))
    const outcome = runtime.runTurn({ agent: fakeAgent().agent, prompt: 'cancelled' }).catch((error: unknown) => String(error))
    await started
    const disposing = runtime.dispose()
    await new Promise(resolve => setTimeout(resolve, 50))
    release()
    await disposing
    expect(await outcome).toContain('supervisor is disposed')
    const { activities } = await new ClaudeSidecarRepository({ root }).read('dsh-session-1')
    expect(activities.map(row => row.title)).toContain('Claude Code turn started')
  })

  it('cancels metadata still importing sidecar state when its session is disposed', async () => {
    const transport = factory()
    const root = join(tmpdir(), `dsh-claude-deferred-metadata-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new DeferredImportSidecar(root)
    const runtime = supervisor(transport.create, 1, 60_000, sidecar)
    const metadata = runtime.supportedCommands(fakeAgent('one').agent)
    let disposing: Promise<void> | undefined

    try {
      await sidecar.started
      disposing = runtime.disposeSession('one')
      const outcome = metadata.then(
        () => 'resolved',
        error => error instanceof Error ? error.name : 'rejected',
      )
      await expect(Promise.race([
        outcome,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('AbortError')
      sidecar.release?.()
      await disposing

      expect(transport.queries).toHaveLength(0)
      expect(runtime.snapshots()).toHaveLength(0)
    } finally {
      sidecar.release?.()
      await disposing
      await metadata.catch(() => undefined)
      await runtime.dispose()
    }
  })

  it('awaits and cancels metadata still importing sidecar state during plugin disposal', async () => {
    const transport = factory()
    const root = join(tmpdir(), `dsh-claude-deferred-metadata-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new DeferredImportSidecar(root)
    const runtime = supervisor(transport.create, 1, 60_000, sidecar)
    const metadata = runtime.supportedCommands(fakeAgent('one').agent)
    let disposing: Promise<void> | undefined

    try {
      await sidecar.started
      disposing = runtime.dispose()
      const outcome = metadata.then(
        () => 'resolved',
        error => error instanceof Error ? error.name : 'rejected',
      )
      await expect(Promise.race([
        outcome,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('AbortError')
      sidecar.release?.()
      await disposing

      expect(transport.queries).toHaveLength(0)
      expect(runtime.snapshots()).toHaveLength(0)
    } finally {
      sidecar.release?.()
      await disposing
      await metadata.catch(() => undefined)
    }
  })

  it('does not queue metadata behind a user turn waiting on a busy process cap', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const controller = new AbortController()
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two', signal: controller.signal })
    const metadata = runtime.supportedCommands(fakeAgent('metadata').agent).then(
      () => 'resolved',
      error => error instanceof ClaudeProcessLimitError ? 'process-limit' : 'rejected',
    )

    try {
      await expect(Promise.race([
        metadata,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('process-limit')
      expect(transport.queries).toHaveLength(1)
    } finally {
      controller.abort()
      await waiting.catch(() => undefined)
      await runtime.dispose()
      await expect(collect(first)).rejects.toMatchObject({ name: 'AbortError' })
    }
  })

  it('promptly cancels a woken capacity waiter while its replacement initializes', async () => {
    let releaseInitialization: (() => void) | undefined
    const delayedInitialization = new Promise<void>(resolve => { releaseInitialization = resolve })
    const transport = factory()
    const create: ClaudeQueryFactory = params => {
      const query = transport.create(params) as unknown as FakeQuery
      if (transport.queries.length === 2) {
        query.initializationResult.mockReturnValueOnce(delayedInitialization.then(() => ({
          commands: [],
          agents: [],
          output_style: 'default',
          available_output_styles: [],
          models: [],
          account: {},
        })))
      }
      return query as unknown as Query
    }
    const runtime = supervisor(create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
    const controller = new AbortController()
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two', signal: controller.signal })
    const outcome = waiting.then(
      () => 'resolved',
      error => error instanceof Error ? error.name : 'rejected',
    )

    try {
      transport.queries[0]!.push(init('one-claude-session'))
      transport.queries[0]!.push(result('one', 'one-claude-session'))
      await collect(first)
      await vi.waitFor(() => {
        expect(transport.queries).toHaveLength(2)
      })
      const metadata = runtime.supportedCommands(fakeAgent('metadata').agent).then(
        () => 'resolved',
        error => error instanceof ClaudeProcessLimitError ? 'process-limit' : 'rejected',
      )
      await expect(Promise.race([
        metadata,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('process-limit')

      controller.abort()
      await expect(Promise.race([
        outcome,
        new Promise<string>(resolve => setImmediate(() => { resolve('pending') })),
      ])).resolves.toBe('AbortError')
      releaseInitialization?.()
      await vi.waitFor(() => {
        expect(runtime.snapshots().some(snapshot => snapshot.sessionId === 'two')).toBe(false)
      })
      const submitted = transport.queries[1]!.input[Symbol.asyncIterator]().next().then(
        result => result.done ? 'closed' : 'submitted',
        error => error instanceof Error ? error.name : 'rejected',
      )
      await expect(submitted).resolves.not.toBe('submitted')
    } finally {
      releaseInitialization?.()
      await waiting.catch(() => undefined)
      await runtime.dispose()
    }
  })

  it('releases process capacity before the completed turn context probe settles', async () => {
    let releaseProbe: (() => void) | undefined
    const probe = new Promise<Awaited<ReturnType<FakeQuery['getContextUsage']>>>(resolve => {
      releaseProbe = () => {
        resolve({
          categories: [],
          totalTokens: 0,
          maxTokens: 200_000,
          rawMaxTokens: 200_000,
          percentage: 0,
          gridRows: [],
          model: 'claude-test',
          memoryFiles: [],
          mcpTools: [],
          agents: [],
          isAutoCompactEnabled: true,
          apiUsage: null,
        })
      }
    })
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const first = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one', model: 'sonnet' })
    transport.queries[0]!.getContextUsage.mockReturnValueOnce(probe)
    const waiting = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })

    try {
      transport.queries[0]!.push(init('one-claude-session'))
      transport.queries[0]!.push(result('one', 'one-claude-session'))
      await collect(first)
      await vi.waitFor(() => {
        expect(transport.queries).toHaveLength(2)
      })

      const second = await waiting
      transport.queries[1]!.push(init('two-claude-session'))
      transport.queries[1]!.push(result('two', 'two-claude-session'))
      await collect(second)
    } finally {
      releaseProbe?.()
      await waiting.catch(() => undefined)
      await runtime.dispose()
    }
  })

  it('evicts enough idle entries when a lower process cap admits the next session', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 3)
    for (const id of ['one', 'two', 'three']) {
      const output = await runtime.runTurn({ agent: fakeAgent(id).agent, prompt: id })
      transport.queries.at(-1)!.push(init(`${id}-claude-session`))
      transport.queries.at(-1)!.push(result(id, `${id}-claude-session`))
      await collect(output)
    }
    expect(runtime.snapshots()).toHaveLength(3)

    configs.get(runtime)!.maxProcesses = 1
    const output = await runtime.runTurn({ agent: fakeAgent('four').agent, prompt: 'four' })

    expect(runtime.snapshots()).toEqual([
      expect.objectContaining({ sessionId: 'four', state: 'running' }),
    ])
    transport.queries.at(-1)!.push(init('four-claude-session'))
    transport.queries.at(-1)!.push(result('four', 'four-claude-session'))
    await collect(output)
    await runtime.dispose()
  })

  describe('sideQuestion: Claude answers beside the conversation', () => {
    const never = () => new AbortController().signal
    const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
    /** The next side question of `query` waits, and fails like the one of the SDK when the query closes. */
    function held(query: FakeQuery): () => void {
      let answer: () => void = () => undefined
      query.askSideQuestion.mockImplementationOnce(question => new Promise((resolve, reject) => {
        const close = query.close.bind(query)
        query.close = () => { reject(new Error('Query closed before response received')); close() }
        answer = () => { resolve({ response: `late: ${question}`, synthetic: false }) }
      }))
      return () => { answer() }
    }

    it('needs no slot and no start for the process of a running turn', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      const { agent } = fakeAgent('one')
      await runtime.runTurn({ agent, prompt: 'work' })
      transport.queries[0]!.push(init('one-claude-session'))
      const waiting = runtime.runTurn({ agent: fakeAgent('two', '/workspace/two').agent, prompt: 'work too' }).catch(() => undefined)
      await pause(20)
      expect(await runtime.sideQuestion(agent, 'opus', undefined, 'which port?', never())).toBe('re: which port?')
      await runtime.dispose()
      await waiting
    })

    it('leaves the process that answers when another session needs a slot', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 2)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      await pause(5)
      await runtime.sideQuestion(fakeAgent('two', '/workspace/two').agent, 'opus', undefined, 'first', never())
      await pause(5)
      const answer = held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      await runtime.runTurn({ agent: fakeAgent('three', '/workspace/three').agent, prompt: 'work' })
      expect(runtime.snapshots().map(item => item.sessionId)).toEqual(['one', 'three'])
      answer()
      expect(await asked).toBe('late: slow')
      await runtime.dispose()
    })

    it('waits for a slot when a turn takes the last one', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      const output = await runtime.runTurn({ agent: fakeAgent('two', '/workspace/two').agent, prompt: 'work' })
      await pause(10)
      expect(runtime.snapshots()).toEqual([expect.objectContaining({ sessionId: 'two', state: 'running' })])
      transport.queries[1]!.push(init('two-claude-session', '/workspace/two'))
      transport.queries[1]!.push(result('two', 'two-claude-session'))
      await collect(output)
      expect(await asked).toBe('re: slow')
      await runtime.dispose()
    })

    it('goes to the turn of its own session as soon as that turn has a slot', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      const { agent } = fakeAgent('one')
      const first = await runtime.runTurn({ agent: fakeAgent('two', '/workspace/two').agent, prompt: 'work' })
      const turn = runtime.runTurn({ agent, prompt: 'wait for a slot' })
      await pause(10)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'which port?', never())
      await pause(10)
      transport.queries[0]!.push(init('two-claude-session', '/workspace/two'))
      transport.queries[0]!.push(result('two', 'two-claude-session'))
      await collect(first)
      await turn
      expect(await asked).toBe('re: which port?')
      expect(runtime.snapshots()).toEqual([expect.objectContaining({ sessionId: 'one', state: 'running' })])
      expect(transport.queries).toHaveLength(2)
      await runtime.dispose()
    })

    it('waits for the answer of another session, and does not end it', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      const answer = held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      const other = runtime.sideQuestion(fakeAgent('two', '/workspace/two').agent, 'opus', undefined, 'which port?', never())
      await pause(20)
      expect(runtime.snapshots()).toEqual([expect.objectContaining({ sessionId: 'one' })])
      answer()
      expect(await asked).toBe('late: slow')
      expect(await other).toBe('re: which port?')
      await runtime.dispose()
    })

    it('ends its wait for a slot with the plugin, and starts nothing when it was closed', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'work' })
      const closed = new AbortController()
      const first = runtime.sideQuestion(fakeAgent('two', '/workspace/two').agent, 'opus', undefined, 'closed', closed.signal)
      const second = runtime.sideQuestion(fakeAgent('three', '/workspace/three').agent, 'opus', undefined, 'waits', never())
      await pause(10)
      closed.abort()
      await expect(first).rejects.toThrow()
      const ended = expect(second).rejects.toThrow('supervisor is disposed')
      await runtime.dispose()
      await ended
      expect(transport.queries).toHaveLength(1)
    })

    it('can be closed at once, while another session starts', async () => {
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      try {
        const transport = factory()
        const runtime = supervisor(transport.create)
        const turn = runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'work' })
        const closed = new AbortController()
        const asked = runtime.sideQuestion(fakeAgent('two', '/workspace/two').agent, 'opus', undefined, 'which port?', closed.signal)
        closed.abort()
        await expect(asked).rejects.toThrow('aborted')
        await turn
        await pause(20)
        expect(transport.queries).toHaveLength(1)
        expect(unhandled).not.toHaveBeenCalled()
        await runtime.dispose()
      } finally {
        process.off('unhandledRejection', unhandled)
      }
    })

    it('asks the next process when a Stop ends the first one', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      const stop = new AbortController()
      const output = await runtime.runTurn({ agent, prompt: 'work', signal: stop.signal })
      transport.queries[0]!.push(init('one-claude-session'))
      await pause(10)
      held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      stop.abort()
      await collect(output).catch(() => undefined)
      expect(await asked).toBe('re: slow')
      expect(transport.queries).toHaveLength(2)
      await runtime.dispose()
    })

    it('asks the process of a turn that takes another model', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      await runtime.runTurn({ agent, prompt: 'work', model: 'sonnet' })
      expect(await asked).toBe('re: slow')
      expect(transport.queries.map(query => query.options.model)).toEqual(['opus', 'sonnet'])
      await runtime.dispose()
    })

    it('starts nothing for a session that ends', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      held(transport.queries[0]!)
      const asked = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(10)
      await runtime.disposeSession('one', 'agent disposed by the Host')
      await expect(asked).rejects.toThrow('Query closed')
      expect(transport.queries).toHaveLength(1)
      await runtime.dispose()
    })

    it('asks the process of the running turn, and the turn goes on', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      const output = await runtime.runTurn({ agent, prompt: 'work' })
      const query = transport.queries[0]!
      query.push(init('one-claude-session'))
      expect(await runtime.sideQuestion(agent, 'opus', 'high', 'which port?', never())).toBe('re: which port?')
      expect(runtime.snapshots()).toEqual([expect.objectContaining({ sessionId: 'one', state: 'running' })])
      expect(query.interrupt).not.toHaveBeenCalled()
      query.push(result('one', 'one-claude-session'))
      const shown = JSON.stringify(await collect(output))
      expect(shown).not.toContain('which port?')
      expect(transport.queries).toHaveLength(1)
      await runtime.dispose()
    })

    it('starts Claude when none runs, and keeps it for the next turn', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      expect(await runtime.sideQuestion(agent, 'opus', 'high', 'which port?', never())).toBe('re: which port?')
      const output = await runtime.runTurn({ agent, prompt: 'work', model: 'opus', thinkingMode: 'high' })
      transport.queries[0]!.push(init('one-claude-session'))
      transport.queries[0]!.push(result('one', 'one-claude-session'))
      await collect(output)
      expect(transport.queries).toHaveLength(1)
      await runtime.dispose()
    })

    it('gives a question that a turn overtook to the process of that turn', async () => {
      const transport = factory()
      let ready: () => void = () => undefined
      const started = new Promise<void>(resolve => { ready = resolve })
      const runtime = supervisor(args => {
        const query = transport.create(args)
        if (transport.queries.length === 1) {
          const initialization = transport.queries[0]!.initializationResult.getMockImplementation()!
          transport.queries[0]!.initializationResult.mockImplementation(async () => { await started; return initialization() })
        }
        return query
      })
      // Another session holds the admission while its Claude starts.
      const holding = runtime.supportedCommands(fakeAgent('other', '/workspace/other').agent)
      await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
      const { agent } = fakeAgent('one')
      const answer = runtime.sideQuestion(agent, 'opus', undefined, 'which port?', never())
      await new Promise(resolve => setTimeout(resolve, 5))
      const turn = runtime.runTurn({ agent, prompt: 'work', model: 'opus' })
      ready()
      await holding
      expect(await answer).toBe('re: which port?')
      expect(transport.queries).toHaveLength(2)
      expect(transport.queries[1]!.askSideQuestion).toHaveBeenCalledOnce()
      transport.queries[1]!.push(init('one-claude-session'))
      transport.queries[1]!.push(result('one', 'one-claude-session'))
      await collect(await turn)
      await runtime.dispose()
    })

    it('says how to sign in, and says when there is no answer', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      const ask = transport.queries[0]!.askSideQuestion
      ask.mockResolvedValueOnce({ response: 'Not logged in · Please run /login', synthetic: true })
      expect(await runtime.sideQuestion(agent, 'opus', undefined, 'again', never())).toContain('auth login')
      ask.mockResolvedValueOnce({ response: 'In a terminal, please run /login.', synthetic: false })
      expect(await runtime.sideQuestion(agent, 'opus', undefined, 'how do I sign in?', never())).toBe('In a terminal, please run /login.')
      ask.mockResolvedValueOnce(null)
      expect(await runtime.sideQuestion(agent, 'opus', undefined, 'again', never())).toBeUndefined()
      await runtime.dispose()
    })

    it('keeps an idle process until it has answered, and then lets it end', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 4, 20)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      transport.queries[0]!.askSideQuestion.mockImplementationOnce(async question => { await pause(100); return { response: `re: ${question}`, synthetic: false } })
      const answer = runtime.sideQuestion(agent, 'opus', undefined, 'slow', never())
      await pause(60)
      expect(runtime.snapshots()).toHaveLength(1)
      expect(await answer).toBe('re: slow')
      await vi.waitFor(() => expect(runtime.snapshots()).toEqual([]))
      expect(transport.queries).toHaveLength(1)
      await runtime.dispose()
    })

    it('stops waiting when the page closes the question', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create)
      const { agent } = fakeAgent('one')
      await runtime.sideQuestion(agent, 'opus', undefined, 'first', never())
      const closed = new AbortController()
      transport.queries[0]!.askSideQuestion.mockImplementationOnce((_question, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => { reject(new Error('cancelled')) }, { once: true })
      }))
      const answer = runtime.sideQuestion(agent, 'opus', undefined, 'slow', closed.signal)
      setTimeout(() => { closed.abort() }, 10)
      await expect(answer).rejects.toThrow('cancelled')
      expect(await runtime.sideQuestion(agent, 'opus', undefined, 'next', never())).toBe('re: next')
      expect(transport.queries).toHaveLength(1)
      await runtime.dispose()
    })
  })

  describe('warm: Claude starts while the message is being written', () => {
    /** Every process of `transport` stays in its start until `ready()`. */
    function slowStart() {
      const transport = factory()
      let ready: () => void = () => undefined
      const gate = new Promise<void>(resolve => { ready = resolve })
      const create: ClaudeQueryFactory = args => {
        const query = transport.create(args)
        const fake = transport.queries.at(-1)!
        const initialization = fake.initializationResult.getMockImplementation()!
        fake.initializationResult.mockImplementation(async () => { await gate; return initialization() })
        return query
      }
      return { create, queries: transport.queries, ready: () => { ready() } }
    }
    const finish = async (query: FakeQuery, output: AsyncIterable<ClaudeTurnStreamEvent>, id: string) => {
      query.push(init(`${id}-claude-session`))
      query.push(result(id, `${id}-claude-session`))
      await collect(output)
    }

    it('gives its process to the turn', async () => {
      const { create, queries, ready } = slowStart()
      const runtime = supervisor(create)
      const { agent } = fakeAgent('one')
      expect(await runtime.warm(agent, 'opus', 'high')).toBe(true)
      expect(await runtime.warm(agent, 'opus', 'high')).toBe(false)
      const turn = runtime.runTurn({ agent, prompt: 'hello', model: 'opus', thinkingMode: 'high' })
      ready()
      await finish(queries[0]!, await turn, 'one')
      expect(queries).toHaveLength(1)
      expect(queries[0]!.options).toMatchObject({ model: 'opus', effort: 'high' })
      await runtime.dispose()
    })

    it('does not hold up another session', async () => {
      const { create, queries } = slowStart()
      const runtime = supervisor(create)
      await runtime.warm(fakeAgent('one').agent, 'opus')
      const catalog = runtime.warm(fakeAgent('two').agent, 'opus')
      expect(await catalog).toBe(true)
      expect(queries).toHaveLength(2)
      await runtime.dispose()
    })

    it('ends no other process to get a slot', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 1)
      const output = await runtime.runTurn({ agent: fakeAgent('one').agent, prompt: 'one' })
      await finish(transport.queries[0]!, output, 'one')
      expect(await runtime.warm(fakeAgent('two').agent, 'opus')).toBe(false)
      expect(runtime.snapshots()).toEqual([expect.objectContaining({ sessionId: 'one', state: 'idle' })])
      await runtime.dispose()
    })

    it('gives its slot to the turn of another session once it is ready', async () => {
      const { create, queries, ready } = slowStart()
      const runtime = supervisor(create, 1)
      await runtime.warm(fakeAgent('one').agent, 'opus')
      const turn = runtime.runTurn({ agent: fakeAgent('two').agent, prompt: 'two' })
      await new Promise(resolve => { setTimeout(resolve, 20) })
      expect(queries).toHaveLength(1)
      ready()
      await finish(queries[1] ?? await vi.waitFor(() => { expect(queries).toHaveLength(2); return queries[1]! }), await turn, 'two')
      expect(runtime.snapshots().map(entry => entry.sessionId)).toEqual(['two'])
      await runtime.dispose()
    })

    it('ends a process whose message never came', async () => {
      const transport = factory()
      const runtime = supervisor(transport.create, 4, 20)
      await runtime.warm(fakeAgent('one').agent, 'opus')
      await vi.waitFor(() => { expect(runtime.snapshots()).toEqual([]) })
      await runtime.dispose()
    })
  })

  it('reclaims excess idle entries when the configured process cap changes', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 3)
    for (const id of ['one', 'two', 'three']) {
      const output = await runtime.runTurn({ agent: fakeAgent(id).agent, prompt: id })
      transport.queries.at(-1)!.push(init(`${id}-claude-session`))
      transport.queries.at(-1)!.push(result(id, `${id}-claude-session`))
      await collect(output)
    }
    expect(runtime.snapshots()).toHaveLength(3)

    configs.get(runtime)!.maxProcesses = 1
    runtime.limitsChanged()
    await vi.waitFor(() => {
      expect(runtime.snapshots()).toHaveLength(1)
    })
    await runtime.dispose()
  })

  it('converges to a lower process cap as active turns finish without interrupting them', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 3)
    const outputs = [] as AsyncIterable<ClaudeTurnStreamEvent>[]
    for (const id of ['one', 'two', 'three']) {
      outputs.push(await runtime.runTurn({ agent: fakeAgent(id).agent, prompt: id }))
    }
    expect(runtime.snapshots().map(snapshot => snapshot.state)).toEqual(['running', 'running', 'running'])

    configs.get(runtime)!.maxProcesses = 1
    runtime.limitsChanged()
    await new Promise(resolve => setImmediate(resolve))
    expect(runtime.snapshots()).toHaveLength(3)

    let completed = 0
    try {
      transport.queries[0]!.push(init('one-claude-session'))
      transport.queries[0]!.push(result('one', 'one-claude-session'))
      await collect(outputs[0]!)
      completed = 1
      await vi.waitFor(() => {
        expect(runtime.snapshots()).toHaveLength(2)
      })

      transport.queries[1]!.push(init('two-claude-session'))
      transport.queries[1]!.push(result('two', 'two-claude-session'))
      await collect(outputs[1]!)
      completed = 2
      await vi.waitFor(() => {
        expect(runtime.snapshots()).toEqual([
          expect.objectContaining({ sessionId: 'three', state: 'running' }),
        ])
      })
    } finally {
      for (let index = completed; index < outputs.length; index += 1) {
        transport.queries[index]!.push(init(`${index}-claude-session`))
        transport.queries[index]!.push(result(String(index), `${index}-claude-session`))
        await collect(outputs[index]!).catch(() => undefined)
      }
      await runtime.dispose()
    }
  })

  it('refuses concurrent top-level turns for one DSH session', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
    transport.queries[0]!.push(init())
    await expect(runtime.runTurn({ agent: owner.agent, prompt: 'two' })).rejects.toBeInstanceOf(ClaudeTurnBusyError)
    transport.queries[0]!.push(result('one'))
    await collect(output)
    await runtime.dispose()
  })

  it('classifies a disconnect before any Claude activity as retry-ineligible disconnect', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    transport.queries[0]!.fail(new Error('startup failed'))
    await expect(collect(output)).rejects.not.toBeInstanceOf(ClaudeOutcomeUnknownError)
    expect(runtime.snapshots()).toHaveLength(0)
    await runtime.dispose()
  })

  it('classifies a disconnect after visible activity as outcome unknown', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'edit something' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('working'))
    query.fail(new Error('process crashed'))
    await expect(collect(output)).rejects.toBeInstanceOf(ClaudeOutcomeUnknownError)
    expect(runtime.snapshots()).toHaveLength(0)
    await runtime.dispose()
  })

  it('says how the process ended, and logs it, when a turn dies with it', async () => {
    // "Outcome unknown" is the truth and tells a reader nothing: whether the
    // CLI exited on its own or something killed it, and whether a tool call was
    // still in flight, is what decides whether the work landed.
    const transport = factory()
    const owner = fakeAgent()
    const warnings: string[] = []
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'plugin', warnings)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'edit something' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('working'))
    query.push(toolCallMessage)
    query.fail(new Error('process crashed'))
    const failure = await collect(output).then(() => undefined, (error: unknown) => error)
    expect(failure).toBeInstanceOf(ClaudeOutcomeUnknownError)
    expect((failure as Error).message).toContain('side-effect outcome is unknown')
    expect((failure as Error).message).toContain('1 tool call(s) were still unanswered')
    // The fake query has no process to watch, and the message says so rather
    // than leaving the reader to guess.
    expect((failure as Error).message).toContain('no process was running')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('mid-turn after activity')
    // The row keeps the same answer for a reader who was not watching the turn.
    const row = (await projection(runtime)).activities.find(activity => activity.title === 'Claude Code outcome unknown')
    expect(row?.summary).toContain('tool call(s) were still unanswered')
    await runtime.dispose()
  })

  it('reads the stderr a dying process wrote on its way out, and redacts it in the log', async () => {
    // The stream can end a moment before the process is reaped, and a crashing
    // CLI often writes its last words while it goes. The log line must carry
    // those words, and nothing credential-shaped from them.
    let stderrText = ''
    let exit!: (outcome: { exitCode: number | null; signal: NodeJS.Signals | null }) => void
    const done = new Promise<{ exitCode: number | null; signal: NodeJS.Signals | null }>(resolve => { exit = resolve })
    const handle = {
      pid: 42,
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: undefined,
      collected: { stderr: { readFrom: () => ({ text: stderrText, nextOffset: stderrText.length, lossy: false }) } },
      done,
      terminate: () => {},
      waitForExit: async () => {
        stderrText = 'fatal: request failed with Authorization: Bearer sk-ant-abcdefghijklmnop'
        exit({ exitCode: null, signal: 'SIGKILL' })
        await done
        return true
      },
    } as unknown as SubprocessHandle
    const transport = factory()
    const warnings: string[] = []
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const runtime = new ClaudeSupervisor({
      runtime: { spawn: () => handle },
      approval: { request: async () => 'rejected' },
      userQuestions: { ask: async () => ({ answers: [] }) },
      config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
      queryFactory: args => {
        args.options.spawnClaudeCodeProcess?.({ command: '/local/claude', args: [], cwd: '/workspace', env: {}, signal: new AbortController().signal })
        return transport.create(args)
      },
      sidecar: new ClaudeSidecarRepository({ root }),
      logger: { warn: message => { warnings.push(message) } },
    })
    const owner = fakeAgent()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'edit something' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('working'))
    query.fail(new Error('process crashed'))
    const failure = await collect(output).then(() => undefined, (error: unknown) => error)
    expect((failure as Error).message).toContain('killed by SIGKILL')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('killed by SIGKILL')
    expect(warnings[0]).toContain('fatal: request failed')
    expect(warnings[0]).not.toContain('sk-ant-abcdefghijklmnop')
    await runtime.dispose()
  })

  it('never submits a prompt cancelled while recording the turn start', async () => {
    const transport = factory()
    const controller = new AbortController()
    const owner = fakeAgent()
    const root = join(tmpdir(), `dsh-claude-hook-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new HookedSidecar(root, activity => {
      if (activity.phase === 'started') controller.abort()
    })
    const runtime = supervisor(transport.create, 4, 60_000, sidecar)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'must not run', signal: controller.signal })
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    const query = transport.queries[0]!
    const iterator = query.input[Symbol.asyncIterator]()
    let receivedPrompt = false
    void iterator.next().then(value => { receivedPrompt = !value.done })
    await Promise.resolve()
    expect(receivedPrompt).toBe(false)
    expect(query.interrupt).not.toHaveBeenCalled()
    expect(runtime.snapshots()[0]?.state).toBe('idle')
    await runtime.dispose()
  })

  it('submits no internal slash command before the direct user prompt', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: '/compact' })
    const query = transport.queries[0]!
    const input = query.input[Symbol.asyncIterator]()
    await expect(input.next()).resolves.toMatchObject({
      value: { message: { content: '/compact' } },
      done: false,
    })
    let receivedAnotherInput = false
    void input.next().then(value => { receivedAnotherInput = !value.done })
    await Promise.resolve()
    expect(receivedAnotherInput).toBe(false)
    query.push(init())
    query.push(result('Compacted'))
    await expect(collect(output)).resolves.toContainEqual({ type: 'complete', text: 'Compacted' })
    await runtime.dispose()
  })
  it('rejects an already-aborted request before allocating a query', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    controller.abort()
    await expect(runtime.runTurn({ agent: owner.agent, prompt: 'must not run', signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(transport.queries).toHaveLength(0)
    await runtime.dispose()
  })

  it('keeps a Workflow run on the task board and reads its result when it settles', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'run the review' })
    const query = transport.queries[0]!
    const outputFile = join(tmpdir(), `dsh-claude-wf-${randomUUID()}.output`)
    await writeFile(outputFile, JSON.stringify({ summary: 'done', result: { confirmed: [], refuted: [1] } }))
    query.push(init())
    query.push({ type: 'system', subtype: 'task_started', task_id: 'w1', tool_use_id: 'call-1', task_type: 'local_workflow', workflow_name: 'keeper-fix-rereview', description: 'review', session_id: 'claude-session-1' } as SDKMessage)
    query.push({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', workflow_progress: [
      { type: 'workflow_phase', index: 1, title: 'Review' },
      { type: 'workflow_phase', index: 2, title: 'Verify' },
      { type: 'workflow_agent', index: 1, label: 'review:fix', phaseIndex: 1, phaseTitle: 'Review', agentId: 'a1', model: 'claude-fable-5-2', state: 'done', startedAt: 1, attempt: 1, lastToolName: 'StructuredOutput', promptPreview: 'long prompt', tokens: 900, toolCalls: 7 },
      { type: 'workflow_agent', index: 2, label: 'verify:135', phaseIndex: 2, phaseTitle: 'Verify', agentId: 'a2', model: 'auto/claude-opus-5-5', state: 'running', startedAt: 2, attempt: 1, lastToolName: 'Read', promptPreview: 'long prompt' },
    ], session_id: 'claude-session-1' } as unknown as SDKMessage)
    // A later progress message without the list keeps the last one.
    query.push({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'system', subtype: 'task_notification', task_id: 'w1', tool_use_id: 'call-1', status: 'completed', summary: 'done', output_file: outputFile, session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push(result('done'))
    await collect(output)
    await vi.waitFor(async () => expect((await projection(runtime)).tasks?.tasks[0]?.result).toBeDefined())
    const task = (await projection(runtime)).tasks!.tasks[0]!
    expect(task).toMatchObject({ toolUseId: 'call-1', workflowName: 'keeper-fix-rereview', status: 'completed' })
    expect(task.workflow?.agents.map(agent => agent.label)).toEqual(['review:fix', 'verify:135'])
    expect(JSON.parse(task.result!)).toEqual({ confirmed: [], refuted: [1] })
    await rm(outputFile, { force: true })
    await runtime.dispose()
  })

  it('files each Workflow agent\'s transcript under its own parent key, so it opens as a teammate', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const runDir = join(sidecarRoots.at(-1)!, 'claude-config', 'projects', '-work', 'claude-session-1', 'subagents', 'workflows', 'wf_1')
    await mkdir(runDir, { recursive: true })
    await writeFile(join(runDir, 'agent-a1.jsonl'), [
      { type: 'user', agentId: 'a1', message: { role: 'user', content: '[Workflow harness] The computed task text follows:\n  Review the fix.\n  Then say done.' } },
      { type: 'assistant', agentId: 'a1', message: { role: 'assistant', content: [{ type: 'text', text: 'Reading the file.' }, { type: 'tool_use', id: 'w-read', name: 'Read', input: { file_path: 'src/a.ts' } }] } },
      { type: 'user', agentId: 'a1', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'w-read', content: 'export const a = 1' }] } },
    ].map(line => JSON.stringify(line)).join('\n') + '\n')
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'run the review' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({ type: 'system', subtype: 'task_started', task_id: 'w1', tool_use_id: 'call-1', task_type: 'local_workflow', workflow_name: 'review', description: 'review', is_backgrounded: true, session_id: 'claude-session-1' } as SDKMessage)
    query.push({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', workflow_progress: [
      { type: 'workflow_agent', index: 1, label: 'review:fix', agentId: 'a1', model: 'sonnet', state: 'done' },
      { type: 'workflow_agent', index: 2, label: 'verify:1', agentId: 'a2', state: 'running' },
    ], session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'system', subtype: 'task_notification', task_id: 'w1', tool_use_id: 'call-1', status: 'completed', summary: 'done', session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push(result('done'))
    await collect(output)
    const { activities } = await projection(runtime)
    const parent = 'workflow-agent:a1'
    expect(activities.filter(activity => activity.parentToolUseId === parent).map(activity => [activity.kind, activity.phase, activity.toolName ?? activity.title ?? activity.text])).toEqual([
      ['subagent', 'started', 'review:fix'],
      ['text', 'completed', 'Reading the file.'],
      ['subagent', 'started', 'Read'],
      ['subagent', 'completed', 'Tool completed'],
      ['subagent', 'completed', 'review:fix'],
    ])
    const team = deriveTeam(activities, [])
    expect(team.members).toEqual([])
    expect(team.workflowAgents.find(member => member.taskId === 'a1')).toMatchObject({ prompt: 'Review the fix.\nThen say done.', workflowCall: 'call-1' })
    expect(team.workflowAgents.map(member => [member.name, member.status, member.toolUseId])).toEqual([
      ['review:fix', 'completed', parent],
      ['verify:1', 'completed', 'workflow-agent:a2'],
    ])
    expect(teammateTranscript(activities, 'a1', parent).map(item => item.kind === 'text' ? item.text : item.tools.map(tool => [tool.toolName, tool.output]))).toEqual([
      'Reading the file.',
      [['Read', 'export const a = 1']],
    ])
    await runtime.dispose()

    // A new process (a DSH restart) reads the same files from the start again.
    const sidecar = new ClaudeSidecarRepository({ root: sidecars.get(runtime)!.root })
    const again = supervisor(transport.create, 4, 60_000, sidecar)
    const againDir = join(sidecarRoots.at(-1)!, 'claude-config', 'projects', '-work', 'claude-session-1', 'subagents', 'workflows', 'wf_1')
    await mkdir(againDir, { recursive: true })
    await writeFile(join(againDir, 'agent-a1.jsonl'), await readFile(join(runDir, 'agent-a1.jsonl')))
    const second = await again.runTurn({ agent: owner.agent, prompt: 'run it again' })
    const replay = transport.queries.at(-1)!
    replay.push(init())
    replay.push({ type: 'system', subtype: 'task_started', task_id: 'w1', tool_use_id: 'call-1', task_type: 'local_workflow', workflow_name: 'review', description: 'review', is_backgrounded: true, session_id: 'claude-session-1' } as SDKMessage)
    replay.push({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', workflow_progress: [
      { type: 'workflow_agent', index: 1, label: 'review:fix', agentId: 'a1', state: 'running' },
    ], session_id: 'claude-session-1' } as unknown as SDKMessage)
    replay.push({ type: 'system', subtype: 'task_notification', task_id: 'w1', tool_use_id: 'call-1', status: 'completed', summary: 'done', session_id: 'claude-session-1' } as unknown as SDKMessage)
    replay.push(result('done'))
    await collect(second)
    expect((await sidecar.read('dsh-session-1')).activities.filter(activity => activity.parentToolUseId === parent)).toHaveLength(5)
    await again.dispose()
  })

  it('classifies a disconnect after a permission callback as outcome unknown', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'read a file' })
    const query = transport.queries[0]!
    await query.options.canUseTool?.('Read', { file_path: 'README.md' }, {
      signal: new AbortController().signal,
      toolUseID: 'tool-1',
      requestId: 'request-1',
    })
    query.fail(new Error('process crashed after permission'))
    await expect(collect(output)).rejects.toBeInstanceOf(ClaudeOutcomeUnknownError)
    await runtime.dispose()
  })

  it('keeps the process when the lead is stopped while a background subagent runs, and does not reap it (2026-12-02)', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 300)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'start the subagent', signal: controller.signal })
    const query = transport.queries[0]!
    query.push(init())
    query.push({ type: 'system', subtype: 'task_started', task_id: 'agent-1', tool_use_id: 'spawn-1', description: 'Render v9', task_type: 'local_agent', session_id: 'claude-session-1' } as SDKMessage)
    await vi.waitFor(async () => expect((await projection(runtime)).tasks?.tasks).toHaveLength(1))
    controller.abort()
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    // The stop settles with the process kept and idle, not torn down.
    await vi.waitFor(() => expect(runtime.snapshots().map(snapshot => snapshot.state)).toEqual(['idle']))
    expect(query.interrupt).toHaveBeenCalledOnce()
    // Past the idle timeout, the running subagent still holds the process.
    await new Promise(resolve => setTimeout(resolve, 800))
    expect(runtime.snapshots()).toHaveLength(1)
    await runtime.dispose()
  })

  it('teardowns when the interrupt leaves the submitted prompt queued', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
    const query = transport.queries[0]!
    const iterator = query.input[Symbol.asyncIterator]()
    const submitted = await iterator.next()
    const promptUuid = submitted.value?.uuid ?? ''
    query.interrupt.mockResolvedValue({ still_queued: [promptUuid] })
    controller.abort()
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(() => expect(runtime.snapshots()).toHaveLength(0))
    await runtime.dispose()
  })

  it('tears down a hung interrupt after the bounded wait', async () => {
    // Fake timers: the bounded wait is a real 5s otherwise, which made this
    // case flaky under full-suite load.
    vi.useFakeTimers()
    try {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create, 4, 60_000)
      const controller = new AbortController()
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
      const query = transport.queries[0]!
      query.interrupt.mockImplementation(() => new Promise(() => {}))
      controller.abort()
      await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
      await vi.advanceTimersByTimeAsync(CLAUDE_INTERRUPT_TIMEOUT_MS)
      await vi.waitFor(() => expect(runtime.snapshots()).toHaveLength(0))
      await runtime.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes the turn on the CLI\'s own reaction to a stopped task once the report prompt was folded into it', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'start a ticker' })
    const collected = collect(output)
    const query = transport.queries[0]!
    const input = query.input[Symbol.asyncIterator]()
    await input.next()
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'task_started',
      task_id: 'tick',
      description: 'Print a tick every 10s',
      task_type: 'local_bash',
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push({
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [{ task_id: 'tick', task_type: 'local_bash', description: 'Print a tick every 10s' }],
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push(result('Ticker started in the background.'))
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.state).toBe('running'))

    // The user stops it from the Host job list: the notification arrives, the
    // plugin sends its report prompt, and the CLI reacts to the notification
    // itself in the same breath, folding the prompt into that reaction turn.
    query.push({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'tick',
      status: 'stopped',
      summary: 'Background command stopped',
      session_id: 'claude-session-1',
    } as SDKMessage)
    const followUp = await input.next()
    expect(followUp.value?.message.content).toContain('all settled')
    query.push(delta('The ticker was stopped before it finished.'))
    query.push({ ...result('The ticker was stopped before it finished.') as object, user_message_uuid: 'cli-task-reaction', queued_turn_count: 0 } as SDKMessage)

    await expect(collected).resolves.toEqual(expect.arrayContaining([
      { type: 'complete', text: 'The ticker was stopped before it finished.' },
    ]))
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle' })
    await runtime.dispose()
  })

  it('closes the turn on the report prompt\'s own result', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'start a ticker' })
    const collected = collect(output)
    const query = transport.queries[0]!
    const input = query.input[Symbol.asyncIterator]()
    await input.next()
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'task_started',
      task_id: 'tick',
      description: 'Print a tick every 10s',
      task_type: 'local_bash',
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push({
      type: 'system',
      subtype: 'background_tasks_changed',
      tasks: [{ task_id: 'tick', task_type: 'local_bash', description: 'Print a tick every 10s' }],
      session_id: 'claude-session-1',
    } as SDKMessage)
    query.push(result('Ticker started in the background.'))
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.state).toBe('running'))

    // The user stops it from the Host job list: the notification arrives, the
    // plugin sends its report prompt, and the CLI reacts to the notification
    // itself in the same breath, folding the prompt into that reaction turn.
    query.push({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'tick',
      status: 'stopped',
      summary: 'Background command stopped',
      session_id: 'claude-session-1',
    } as SDKMessage)
    const followUp = await input.next()
    expect(followUp.value?.message.content).toContain('all settled')
    query.push(delta('The ticker was stopped before it finished.'))
    // Seen live: the result names the report prompt itself. It was read as a
    // late answer to an earlier turn, and the turn never closed.
    query.push({ ...result('The ticker was stopped before it finished.') as object, user_message_uuid: followUp.value?.uuid, queued_turn_count: 0 } as SDKMessage)

    await expect(collected).resolves.toEqual(expect.arrayContaining([
      { type: 'complete', text: 'The ticker was stopped before it finished.' },
    ]))
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle' })
    await runtime.dispose()
  })

  it('rejects a result with the wrong user-message UUID', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      user_message_uuid: 'stale-user-message',
      result: 'wrong request',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
    } as SDKMessage)
    await expect(collect(output)).rejects.toThrow(/user message stale-user-message/)
    expect(runtime.snapshots()).toHaveLength(0)
    await runtime.dispose()
  })

  it('absorbs an earlier queued turn result as a progress segment without rejecting the turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello' })
    const activeUuid = (runtime.snapshots()[0] as any)?.active?.promptUuid
    transport.queries[0]!.push(init())
    // Earlier queued result arrives while the active turn is still queued:
    transport.queries[0]!.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      user_message_uuid: 'earlier-queued-user-message',
      result: 'earlier segment output',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
      queued_turn_count: 1,
    } as SDKMessage)
    // The active turn result arrives next:
    transport.queries[0]!.push(delta('final output'))
    transport.queries[0]!.push({
      type: 'result',
      subtype: 'success',
      session_id: 'claude-session-1',
      user_message_uuid: activeUuid,
      result: 'final output',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
      queued_turn_count: 0,
    } as SDKMessage)
    const collected = await collect(output)
    expect(collected).toEqual(expect.arrayContaining([
      { type: 'text-delta', text: 'final output' },
      { type: 'complete', text: 'final output' },
    ]))
    expect(runtime.snapshots()[0]).toMatchObject({ state: 'idle' })
    await runtime.dispose()
  })

  it('tears down the submitted turn when DSH aborts', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
    const query = transport.queries[0]!
    controller.abort()
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    expect(query.interrupt).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(runtime.snapshots()).toHaveLength(0))
    await runtime.dispose()
  })

  it('delivers a steered message into the turn that is already running', async () => {
    // Claude reads a message pushed into its input stream at the next model step
    // of the running turn, so steering is exactly that push. The turn owns one
    // more prompt uuid, and its result no longer ends the turn while the CLI
    // still reports the steered send as queued.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    const query = transport.queries[0]!
    query.push(init())
    const input = query.input[Symbol.asyncIterator]()
    const opened = await input.next()
    expect(runtime.deliverSteering('dsh-session-1', 'change of plan', ['m-1'])).toBe('delivered')
    expect(runtime.wasSteered('dsh-session-1', 'm-1')).toBe(true)
    expect(runtime.wasSteered('dsh-session-1', 'm-2')).toBe(false)
    const steered = await input.next()
    expect(steered.value?.message.content).toBe('change of plan')
    expect(steered.value?.uuid).not.toBe(opened.value?.uuid)

    const events = output[Symbol.asyncIterator]()
    query.push({ ...result('first') as object, user_message_uuid: opened.value?.uuid, queued_turn_count: 1 } as SDKMessage)
    // The first result publishes its prose and leaves the turn open.
    expect((await events.next()).value).toMatchObject({ type: 'text-delta', text: 'first' })
    expect((await events.next()).value).toMatchObject({ type: 'segment-complete' })
    query.push({ ...result('second') as object, user_message_uuid: steered.value?.uuid, queued_turn_count: 0 } as SDKMessage)
    const tail: ClaudeTurnStreamEvent[] = []
    for (;;) {
      const next = await events.next()
      if (next.done === true) break
      tail.push(next.value)
    }
    expect(tail.some(event => event.type === 'complete')).toBe(true)
    // Drawn where it arrived: the turn's prose settles as one node at the end,
    // so a row is the only place the reader's words land in their own position.
    const rows = (await projection(runtime)).activities.filter(activity => activity.kind === 'steering')
    expect(rows.map(row => row.summary)).toEqual(['change of plan'])
    await runtime.dispose()
  })

  it('reports steering unavailable when there is no running turn to steer', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    expect(runtime.canSteer('dsh-session-1')).toBe(false)
    expect(runtime.isBusy('dsh-session-1')).toBe(false)
    expect(runtime.deliverSteering('dsh-session-1', 'anyone there')).toBe('unavailable')
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    const query = transport.queries[0]!
    query.push(init())
    expect(runtime.canSteer('dsh-session-1')).toBe(true)
    // The bound counts the steered messages that Claude did not read, not the
    // prompts the turn owns: a reattached turn inherits those (2026-12-10).
    for (let index = 0; index < MAX_UNREAD_STEERED_PROMPTS; index += 1) {
      expect(runtime.deliverSteering('dsh-session-1', `steer ${index}`)).toBe('delivered')
    }
    // Past the bound the caller keeps its message.
    expect(runtime.canSteer('dsh-session-1')).toBe(false)
    expect(runtime.deliverSteering('dsh-session-1', 'one too many')).toBe('unavailable')
    // At its bound the turn still holds the session: a new turn is refused
    // (Codex on PR #10, 2026-12-17).
    expect(runtime.isBusy('dsh-session-1')).toBe(true)
    query.push(result('done'))
    await collect(output)
    expect(runtime.deliverSteering('dsh-session-1', 'turn is over')).toBe('unavailable')
    expect(runtime.isBusy('dsh-session-1')).toBe(false)
    await runtime.dispose()
  })

  it('takes more messages in a long turn once Claude has read the earlier ones', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    const query = transport.queries[0]!
    query.push(init())
    const sent = query.input[Symbol.asyncIterator]()
    await sent.next()
    for (let index = 0; index < 3 * MAX_UNREAD_STEERED_PROMPTS; index += 1) {
      expect(runtime.deliverSteering('dsh-session-1', `notice ${index}`, [`message-${index}`])).toBe('delivered')
      const uuid = ((await sent.next()).value as { uuid: string }).uuid
      query.push({ type: 'command_lifecycle', command_uuid: uuid, state: 'started', session_id: 'claude-session-1' } as unknown as SDKMessage)
      await vi.waitFor(() => { expect(runtime.wasSteered('dsh-session-1', `message-${index}`)).toBe(true) })
      await new Promise<void>(resolve => { setImmediate(resolve) })
    }
    expect(runtime.canSteer('dsh-session-1')).toBe(true)
    query.push(result('done'))
    await collect(output)
    await runtime.dispose()
  })

  it('records an unknown message type once per process, not once per frame', async () => {
    // A type this package does not handle arrives in batches of identical frames
    // (command_lifecycle did, five per turn, before it was handled). One row is
    // evidence; the rest are noise the transcript never draws. Tool-progress
    // heartbeats and command lifecycle transitions are telemetry, not unknown
    // types, and leave no row at all.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({ type: 'command_lifecycle', state: 'queued' } as unknown as SDKMessage)
    query.push({ type: 'command_lifecycle', state: 'running' } as unknown as SDKMessage)
    query.push({ type: 'tool_progress', tool_use_id: 'tool-1', elapsed_time_seconds: 3 } as unknown as SDKMessage)
    query.push({ type: 'future_message', value: 1 } as unknown as SDKMessage)
    query.push({ type: 'future_message', value: 2 } as unknown as SDKMessage)
    query.push(result('done'))
    await collect(output)
    const notices = (await projection(runtime)).activities
      .filter(activity => String(activity.title).startsWith('Unknown Claude SDK message:'))
    expect(notices.map(activity => activity.title)).toEqual([
      'Unknown Claude SDK message: future_message',
    ])
    await runtime.dispose()
  })

  it('settles the tool calls a cancelled turn left in flight', async () => {
    // Nothing will ever answer them: the turn is gone. Left open they render
    // as a tool that is still running, for the life of the transcript.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    await vi.waitFor(async () => {
      expect((await projection(runtime)).activities.some(activity => activity.kind === 'tool-call')).toBe(true)
    })
    controller.abort()
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    await vi.waitFor(async () => {
      expect((await projection(runtime)).activities).toContainEqual(expect.objectContaining({
        kind: 'tool-result',
        toolUseId: 'tool-1',
        phase: 'failed',
        isError: true,
      }))
    })
    await runtime.dispose()
  })

  it('leaves an answered tool call alone when the turn is cancelled after it', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    await vi.waitFor(async () => {
      expect((await projection(runtime)).activities.some(activity => activity.kind === 'tool-result')).toBe(true)
    })
    controller.abort()
    await expect(collect(output)).rejects.toMatchObject({ name: 'AbortError' })
    const results = (await projection(runtime)).activities.filter(activity => activity.kind === 'tool-result')
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({ phase: 'completed' })
    await runtime.dispose()
  })

  it('queues the next turn until cancellation cleanup finishes', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const controller = new AbortController()
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'long task', signal: controller.signal })
    const firstQuery = transport.queries[0]!
    firstQuery.push(init())
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.claudeSessionId).toBe('claude-session-1'))

    let finishInterrupt!: () => void
    firstQuery.interrupt.mockImplementation(() => new Promise(resolve => {
      finishInterrupt = () => resolve(undefined)
    }))
    controller.abort()
    await expect(collect(first)).rejects.toMatchObject({ name: 'AbortError' })

    owner.events.push(
      { type: 'turn/end', data: { turn: 1 }, seq: owner.events.length, time: 3 },
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length + 1, time: 4 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 2, time: 5 },
    )
    const secondPromise = runtime.runTurn({ agent: owner.agent, prompt: 'use a different approach' })
    let secondState: 'pending' | 'resolved' | 'rejected' = 'pending'
    void secondPromise.then(
      () => { secondState = 'resolved' },
      () => { secondState = 'rejected' },
    )
    await new Promise(resolve => setImmediate(resolve))
    expect(secondState).toBe('pending')
    // It waits and is not refused, so the step hook must not keep the stopped
    // turn's steps for it (steering.ts `mountLateStepInputs`).
    expect(runtime.isBusy('dsh-session-1')).toBe(false)

    finishInterrupt()
    const second = await secondPromise
    const secondQuery = transport.queries[1]!
    expect(secondQuery.options.resume).toBe('claude-session-1')
    const input = secondQuery.input[Symbol.asyncIterator]()
    await expect(input.next()).resolves.toMatchObject({
      value: { message: { content: 'use a different approach' } },
      done: false,
    })
    secondQuery.push(init())
    secondQuery.push(result('changed direction'))
    await expect(collect(second)).resolves.toContainEqual({ type: 'complete', text: 'changed direction' })
    await runtime.dispose()
  })

  it('evicts an idle query after the configured timeout', async () => {
    vi.useFakeTimers()
    try {
      const transport = factory()
      const owner = fakeAgent()
      const runtime = supervisor(transport.create, 4, 25)
      const output = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
      transport.queries[0]!.push(init())
      transport.queries[0]!.push(result('one'))
      await collect(output)
      expect(runtime.snapshots()).toHaveLength(1)
      await vi.advanceTimersByTimeAsync(25)
      expect(runtime.snapshots()).toHaveLength(0)
      await runtime.dispose()
    } finally {
      vi.useRealTimers()
    }
  })

  it('upserts assistant deltas and orders consecutive tools between model text segments', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'inspect and explain' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('I will '))
    await vi.waitFor(async () => {
      const texts = (await projection(runtime)).activities.filter(activity => activity.kind === 'text')
      expect(texts).toEqual([expect.objectContaining({ text: 'I will ' })])
    })
    query.push(delta('inspect.'))
    await vi.waitFor(async () => {
      const texts = (await projection(runtime)).activities.filter(activity => activity.kind === 'text')
      expect(texts).toEqual([expect.objectContaining({ text: 'I will inspect.' })])
    })
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'tool-2', name: 'Grep', input: { pattern: 'answer' } }],
      },
    } as SDKMessage)
    query.push({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'tool-2', content: 'matched' }],
      },
      tool_use_result: 'matched',
    } as SDKMessage)
    query.push(delta('The cause is clear.'))
    query.push(result('I will inspect.The cause is clear.'))
    await collect(output)

    const visible = (await projection(runtime)).activities.filter(activity => (
      activity.kind === 'text' || activity.kind === 'tool-call' || activity.kind === 'tool-result'
    ))
    expect(visible.map(activity => [activity.kind, activity.ordinal, activity.text ?? activity.toolUseId])).toEqual([
      ['text', 1, 'I will inspect.'],
      ['tool-call', 2, 'tool-1'],
      ['tool-result', 3, 'tool-1'],
      ['tool-call', 4, 'tool-2'],
      ['tool-result', 5, 'tool-2'],
      ['text', 6, 'The cause is clear.'],
    ])
    await runtime.dispose()
  })

  it('checkpoints the projection when a turn settles, so a lost delta cannot outlive the turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const seen: { kind: string; seq: number }[] = []
    const unsubscribe = sidecars.get(runtime)!.subscribe(owner.agent.id as string, delta => {
      seen.push({ kind: delta.kind, seq: delta.seq })
    })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)
    // Last word of the turn, and it repeats the number of the delta before it:
    // a client that applied everything agrees, a client that missed the tool
    // result does not, and only the second one pays for a resync.
    // The turn settles after its output stream closes, so the checkpoint lands
    // just behind the last event `collect` saw.
    await vi.waitFor(() => expect(seen.at(-1)?.kind).toBe('checkpoint'))
    expect(seen.at(-1)?.seq).toBe(seen.at(-2)?.seq)
    unsubscribe()
    await runtime.dispose()
  })

  it('keeps root Claude tools exclusively in the ordered sidecar transcript', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)
    expect(owner.events.some(event => event.type === 'tool/call' || event.type === 'tool/result')).toBe(false)
    await expect(projection(runtime)).resolves.toMatchObject({
      activities: expect.arrayContaining([
        expect.objectContaining({ kind: 'tool-call', toolUseId: 'tool-1', toolName: 'Bash' }),
        expect.objectContaining({ kind: 'tool-result', toolUseId: 'tool-1', detail: 'listed' }),
      ]),
    })
    await runtime.dispose()
  })

  it('records permission denial in the sidecar without creating a native tool card', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'pull latest' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push({
      type: 'system',
      subtype: 'permission_denied',
      tool_use_id: 'tool-1',
      tool_name: 'Bash',
      message: 'The user rejected this action in DeepSeek Harness.',
    } as SDKMessage)
    query.push(result('not pulled'))
    await collect(output)

    expect(owner.events.some(event => event.type === 'tool/call' || event.type === 'tool/result')).toBe(false)
    await expect(projection(runtime)).resolves.toMatchObject({
      activities: expect.arrayContaining([
        expect.objectContaining({ kind: 'permission', toolUseId: 'tool-1', phase: 'denied' }),
      ]),
    })
    await runtime.dispose()
  })

  it('records an API retry notice as a settled warning, not an activity still running', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'pull latest' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'system',
      subtype: 'api_retry',
      attempt: 1,
      max_retries: 10,
      retry_delay_ms: 1000,
      error_status: 529,
      error: 'overloaded_error',
    } as unknown as SDKMessage)
    query.push(result('pulled'))
    await collect(output)

    await expect(projection(runtime)).resolves.toMatchObject({
      activities: expect.arrayContaining([
        expect.objectContaining({ kind: 'warning', title: 'Claude API retry', summary: 'attempt 1 of 10 · HTTP 529', phase: 'completed' }),
      ]),
    })
    await runtime.dispose()
  })

  it('records subagent prose once under its parent call and keeps it off the turn text', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'delegate' })
    const query = transport.queries[0]!
    query.push(init())
    expect(query.options.forwardSubagentText).toBe(true)
    const nested = (text: string) => ({
      type: 'assistant',
      parent_tool_use_id: 'parent-call',
      message: { role: 'assistant', content: [{ type: 'text', text }] },
    } as SDKMessage)
    query.push(nested('Looking at the parser.'))
    // The CLI re-sends a message's blocks as each one completes.
    query.push(nested('Looking at the parser.'))
    query.push(nested('Done reading.'))
    query.push(delta('Lead answer.'))
    query.push(result('Lead answer.'))
    const events = await collect(output)
    expect(events).toContainEqual({ type: 'complete', text: 'Lead answer.' })
    const texts = (await projection(runtime)).activities.filter(activity => activity.kind === 'text')
    expect(texts.filter(activity => activity.parentToolUseId === 'parent-call').map(activity => activity.text)).toEqual(['Looking at the parser.', 'Done reading.'])
    expect(texts.filter(activity => activity.parentToolUseId === undefined).map(activity => activity.text)).toEqual(['Lead answer.'])
    await runtime.dispose()
  })

  it('moves a blocking Bash call to the background after the configured time, unless its result came first', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    // The live config object: a minute in production, a blink here.
    ;(configs.get(runtime) as unknown as { foregroundBashBackgroundMs?: number }).foregroundBashBackgroundMs = 120
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'deploy' })
    const collected = collect(output)
    const query = transport.queries[0]!
    query.push(init())
    const call = (id: string, input: Record<string, unknown>) => ({
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input }] },
    } as SDKMessage)
    const answered = (id: string) => ({
      type: 'user',
      parent_tool_use_id: null,
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] },
    } as SDKMessage)
    query.push(call('quick', { command: 'ls' }))
    query.push(call('detached', { command: 'sleep 999', run_in_background: true }))
    query.push(call('slow', { command: './deploy.sh prod' }))
    query.push(answered('quick'))
    // Only the still-blocking foreground call is moved; the answered one and
    // the already-detached one are left alone.
    await vi.waitFor(() => expect(query.backgroundTasks).toHaveBeenCalled(), { timeout: 2_000 })
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(query.backgroundTasks.mock.calls).toEqual([['slow']])
    await vi.waitFor(async () => {
      const statuses = (await projection(runtime)).activities.filter(activity => activity.kind === 'status' && activity.toolUseId === 'slow')
      expect(statuses).toEqual([expect.objectContaining({ phase: 'completed', title: 'Claude Code moved the command to the background', summary: 'ran longer than 120ms' })])
    })
    query.push(answered('slow'))
    query.push(result('done'))
    await expect(collected).resolves.toContainEqual({ type: 'complete', text: 'done' })
    await runtime.dispose()
  })

  it('moves a running Bash call to the background on request and refuses one that is not running', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'deploy' })
    const collected = collect(output)
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'tool_use', id: 'call-1', name: 'Bash', input: { command: 'sleep 5' } }] },
    } as SDKMessage)
    await vi.waitFor(() => expect(runtime.snapshots()[0]?.state).toBe('running'))
    await vi.waitFor(async () => expect((await projection(runtime)).activities.some(activity => activity.toolUseId === 'call-1')).toBe(true))
    await expect(runtime.backgroundToolCall(owner.agent.id as string, 'nope')).resolves.toBe('not-running')
    await expect(runtime.backgroundToolCall(owner.agent.id as string, 'call-1')).resolves.toBe('moved')
    expect(query.backgroundTasks).toHaveBeenCalledWith('call-1')
    query.backgroundTasks.mockResolvedValueOnce(false)
    await expect(runtime.backgroundToolCall(owner.agent.id as string, 'call-1')).resolves.toBe('unavailable')
    query.push(result('done'))
    await expect(collected).resolves.toContainEqual({ type: 'complete', text: 'done' })
    await runtime.dispose()
  })

  it('writes Claude\'s task list into the session log for the Host to-do dock, and carries it into the next turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const todoWrites = () => owner.events.filter(event => event.type === 'todo/write').map(event => (event.data as { todos: unknown }).todos)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'plan it' })
    const query = transport.queries[0]!
    query.push(init())
    const call = (id: string, name: string, input: unknown, parent?: string) => ({
      type: 'assistant',
      ...(parent === undefined ? {} : { parent_tool_use_id: parent }),
      message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] },
    } as SDKMessage)
    query.push(call('t1', 'TodoWrite', { todos: [{ content: 'Read', status: 'in_progress', activeForm: 'Reading' }, { content: 'Fix', status: 'pending' }] }))
    // The same list again changes nothing in the log.
    query.push(call('t2', 'TodoWrite', { todos: [{ content: 'Read', status: 'in_progress' }, { content: 'Fix', status: 'pending' }] }))
    // A subagent's private TodoWrite is not the lead's list.
    query.push(call('t3', 'TodoWrite', { todos: [{ content: 'Sub', status: 'pending' }] }, 'agent-1'))
    query.push(result('done'))
    await collect(output)
    expect(todoWrites()).toEqual([[{ content: 'Read', status: 'in_progress' }, { content: 'Fix', status: 'pending' }]])

    owner.events.push({ type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: Date.now() })
    const next = await runtime.runTurn({ agent: owner.agent, prompt: 'continue' })
    await vi.waitFor(() => expect(todoWrites()).toHaveLength(2))
    expect(todoWrites()[1]).toEqual(todoWrites()[0])
    query.push(result('ok'))
    await collect(next)
    await runtime.dispose()
  })

  it('does not mirror subagent-nested tool calls into the native tool channel', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'delegate' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      parent_tool_use_id: 'parent-call',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'nested-1', name: 'Read', input: { file_path: 'README.md' } }],
      },
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    expect(owner.events.some(event => event.type === 'tool/call')).toBe(false)
    expect(owner.registeredTools).toEqual([])
    await runtime.dispose()
  })

  it('does not register native presenters for Claude-owned tool names', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'search the vault' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [
          { type: 'tool_use', id: 'mcp-1', name: 'mcp__obsidian__search_simple', input: { query: 'Navi' } },
          { type: 'tool_use', id: 'mcp-2', name: 'mcp__obsidian__search_simple', input: { query: 'Slack' } },
          { type: 'tool_use', id: 'bash-1', name: 'Bash', input: { command: 'ls' } },
        ],
      },
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    expect(owner.registeredTools).toEqual([])
    expect(owner.events.some(event => event.type === 'tool/call')).toBe(false)
    await runtime.dispose()
  })

  it('keeps Task dispatches out of the native channel and summarizes them by description', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'explore' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'task-1', name: 'Task', input: { description: 'Explore Navi module', prompt: 'survey' } }],
      },
    } as SDKMessage)
    query.push({
      type: 'user',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'task-1', content: 'report' }],
      },
      tool_use_result: 'report',
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    expect(owner.events.some(event => event.type === 'tool/call')).toBe(false)
    expect(owner.events.some(event => event.type === 'tool/result')).toBe(false)
    const activities = (await projection(runtime)).activities
    expect(activities.some(event => event.summary === 'Explore Navi module')).toBe(true)
    expect(activities.some(event => event.kind === 'tool-result')).toBe(true)
    await runtime.dispose()
  })

  it('evicts the least-recently-idle entry to respect the process cap', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create, 1)
    const firstOwner = fakeAgent('one')
    const first = await runtime.runTurn({ agent: firstOwner.agent, prompt: 'one' })
    transport.queries[0]!.push(init('one-claude-session'))
    transport.queries[0]!.push(result('one', 'one-claude-session'))
    await collect(first)

    const secondOwner = fakeAgent('two')
    const second = await runtime.runTurn({ agent: secondOwner.agent, prompt: 'two' })
    expect(transport.queries).toHaveLength(2)
    transport.queries[1]!.push(init('two-claude-session'))
    transport.queries[1]!.push(result('two', 'two-claude-session'))
    await collect(second)
    await runtime.dispose()
  })

  it('passes the selected thinking mode into the Claude options', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello', thinkingMode: 'max' })
    expect(transport.queries[0]?.options.effort).toBe('max')
    expect(transport.queries[0]?.options.thinking).toBeUndefined()
    expect(transport.queries[0]?.options.settings).toEqual({ teammateMode: 'in-process', ultracode: false })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    expect(runtime.snapshots()[0]).toMatchObject({ thinkingMode: 'max' })
    await runtime.dispose()
  })

  it('disables extended thinking for the off mode', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello', thinkingMode: 'off' })
    expect(transport.queries[0]?.options.thinking).toEqual({ type: 'disabled' })
    expect(transport.queries[0]?.options.effort).toBeUndefined()
    expect(transport.queries[0]?.options.extraArgs).not.toHaveProperty('thinking-display')
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('turns a user-level ultracode off when the composer picks another mode', async () => {
    // Measured 2026-12-12 on CLI 2.1.346: with ultracode true in ~/.claude/settings.json,
    // a session at any effort reported applied.ultracode true; a flag-layer false made it false.
    const transport = factory()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: fakeAgent().agent, prompt: 'hello', thinkingMode: 'xhigh' })
    expect(transport.queries[0]?.options.settings).toEqual({ teammateMode: 'in-process', ultracode: false })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('leaves ultracode to the settings files when no mode is chosen', async () => {
    const transport = factory()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: fakeAgent().agent, prompt: 'hello' })
    expect(transport.queries[0]?.options.settings).toEqual({ teammateMode: 'in-process' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('enables ultracode through the flag settings layer', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'hello', thinkingMode: 'ultracode' })
    expect(transport.queries[0]?.options.settings).toEqual({ teammateMode: 'in-process', ultracode: true })
    // Measured 2026-12-12 on CLI 2.1.346: the ultracode flag alone ran at medium.
    expect(transport.queries[0]?.options.effort).toBe('xhigh')
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result())
    await collect(output)
    await runtime.dispose()
  })

  it('moves effort on the running process instead of rebuilding it', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
    expect(transport.queries[0]?.options.effort).toBeUndefined()
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', thinkingMode: 'xhigh' })
    // One process, one context: effort moved through a control request rather
    // than a respawn and a resume from disk.
    expect(transport.queries).toHaveLength(1)
    // ultracode false: a user-level ultracode would otherwise stay on.
    expect(transport.queries[0]?.applyFlagSettings).toHaveBeenCalledWith({ effortLevel: 'xhigh', ultracode: false })
    expect(runtime.snapshots()[0]).toMatchObject({ thinkingMode: 'xhigh' })
    transport.queries[0]!.push(result('two'))
    await expect(collect(second)).resolves.toContainEqual({ type: 'complete', text: 'two' })
    await runtime.dispose()
  })

  it('rebuilds when the CLI refuses the live effort switch', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    transport.queries[0]!.applyFlagSettings.mockRejectedValueOnce(new Error('unsupported control request'))
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', thinkingMode: 'low' })
    expect(transport.queries).toHaveLength(2)
    expect(transport.queries[1]?.options.effort).toBe('low')
    expect(transport.queries[1]?.options.resume).toBe('claude-session-1')
    transport.queries[1]!.push(init())
    transport.queries[1]!.push(result('two'))
    await collect(second)
    await runtime.dispose()
  })

  it('spends no control request when the model change will rebuild the process anyway', async () => {
    // Effort and model changed together: the process is torn down for the
    // model, so asking it to move effort first would be spent on a corpse.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', model: 'default', thinkingMode: 'low' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', model: 'other', thinkingMode: 'high' })
    expect(transport.queries[0]?.applyFlagSettings).not.toHaveBeenCalled()
    expect(transport.queries).toHaveLength(2)
    expect(transport.queries[1]?.options.effort).toBe('high')
    transport.queries[1]!.push(init())
    transport.queries[1]!.push(result('two'))
    await collect(second)
    await runtime.dispose()
  })

  it('rebuilds for a thinking mode the CLI only takes at start', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'one', thinkingMode: 'xhigh' })
    transport.queries[0]!.push(init())
    transport.queries[0]!.push(result('one'))
    await collect(first)

    owner.events.push(
      { type: 'turn/start', data: { turn: 2 }, seq: owner.events.length, time: 3 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: owner.events.length + 1, time: 4 },
    )
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'two', thinkingMode: 'off' })
    // `off` is a query option, not a setting: it still costs a respawn.
    expect(transport.queries).toHaveLength(2)
    expect(transport.queries[1]?.options.thinking).toEqual({ type: 'disabled' })
    transport.queries[1]!.push(init())
    transport.queries[1]!.push(result('two'))
    await collect(second)
    await runtime.dispose()
  })
})

describe('Claude native renderer mirroring', () => {
  const native = (create: ClaudeQueryFactory) => supervisor(create, 4, 60_000, undefined, 'native')

  // Native tool rows: the Host draws Claude's root tools as its own cards,
  // from rows written with the announcing message the v4 loader requires.
  const nativeRows = (create: ClaudeQueryFactory) => {
    const runtime = native(create)
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    return runtime
  }
  type Row = { type: string; data: Record<string, unknown>; seq: number; surfaceOp?: string; sourceEventSeqs?: number[] }
  const rowsOf = (events: readonly unknown[]) => (events as Row[]).filter(event =>
    event.type === 'tool/call' || event.type === 'tool/result'
    || (event.type === 'assistant/message' && (event.data.message as { content: { type: string }[] }).content[0]?.type === 'tool-call'))

  it('writes each root tool call as an announced Host tool row with its result', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)

    const rows = rowsOf(owner.events)
    expect(rows.map(row => row.type)).toEqual(['assistant/message', 'tool/call', 'tool/result'])
    expect((rows[0]!.data.message as { content: unknown[] }).content).toEqual([
      { type: 'tool-call', id: 'tool-1', name: 'bash', arguments: '{"command":"ls -la"}' },
    ])
    expect(rows[1]!.data).toMatchObject({ turn: 1, step: 1, callId: 'tool-1', name: 'bash', arguments: '{"command":"ls -la"}' })
    expect(rows[2]).toMatchObject({ surfaceOp: 'append', sourceEventSeqs: [rows[1]!.seq] })
    expect(rows[2]!.data.message).toMatchObject({ toolCallId: 'tool-1', isError: false, content: [{ type: 'text', text: 'listed' }] })
    // The Host draws the card, so the plugin transcript must not.
    const activities = (await projection(runtime)).activities
    expect(activities.filter(activity => activity.toolUseId === 'tool-1').map(activity => [activity.kind, activity.renderer]))
      .toEqual([['tool-call', 'native'], ['tool-result', 'native']])
    await runtime.dispose()
  })

  describe('an answer whose result names no prompt', () => {
    const namesPrompts = { ...init() as object, capabilities: ['msg_lifecycle_v1'] } as SDKMessage
    const ended = (uuid: string | undefined) => ({ type: 'command_lifecycle', command_uuid: uuid, state: 'completed', session_id: 'claude-session-1' }) as unknown as SDKMessage
    const task = (type: 'task_started' | 'task_notification') => ({
      type: 'system', subtype: type, task_id: 'task-1', task_type: 'local_bash', description: 'Build', status: 'completed', summary: 'built', session_id: 'claude-session-1',
    }) as SDKMessage
    /** All text that streams onto the page. */
    const streamed = (events: readonly ClaudeTurnStreamEvent[]) => events.flatMap(event => (event.type === 'live-text' ? [event.text] : []))
    const start = async () => {
      const transport = factory()
      const runtime = nativeRows(transport.create)
      const collected = collect(await runtime.runTurn({ agent: fakeAgent().agent, prompt: 'tidy the root' }))
      const query = transport.queries[0]!
      const input = query.input[Symbol.asyncIterator]()
      const prompt = (await input.next()).value as { uuid?: string }
      query.push(namesPrompts)
      return { runtime, collected, query, input, uuid: prompt.uuid }
    }

    it('is drawn once, and closes the turn', async () => {
      const { runtime, collected, query, uuid } = await start()
      query.push(delta('Here is the plan.'))
      query.push(result('Here is the plan.'))
      query.push(ended(uuid))

      const events = await collected
      expect(streamed(events)).toEqual(['Here is the plan.'])
      expect(events.filter(event => event.type === 'live-reset')).toEqual([])
      expect(events).toContainEqual({ type: 'blocks', blocks: [{ type: 'text', text: 'Here is the plan.' }] })
      expect(events.at(-1)).toEqual({ type: 'complete', text: 'Here is the plan.' })
      await runtime.dispose()
    })

    it('is drawn once when the turn then waits for a background task', async () => {
      const { runtime, collected, query, input, uuid } = await start()
      query.push(task('task_started'))
      query.push({ type: 'system', subtype: 'background_tasks_changed', tasks: [{ task_id: 'task-1', task_type: 'local_bash', description: 'Build' }], session_id: 'claude-session-1' } as SDKMessage)
      query.push(delta('Here is the plan.'))
      query.push(result('Here is the plan.'))
      query.push(ended(uuid))
      query.push(task('task_notification'))
      const report = (await input.next()).value as { uuid?: string }
      query.push(delta('It is built.'))
      query.push({ ...result('It is built.') as object, user_message_uuid: report.uuid } as SDKMessage)

      expect(streamed(await collected)).toEqual(['Here is the plan.', 'It is built.'])
      await runtime.dispose()
    })

    const started = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    const said = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } }) as SDKMessage
    const refused = { type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nRewrite the same reply.\n[dsh-claude replace-reply]' }] } } as SDKMessage

    it.each([
      ['a Stop hook refuses the reply after it', [delta('A longer draft of the plan.'), said('A longer draft of the plan.'), refused]],
      ['Claude Code retries the response after it', [delta('<bro')]],
    ])('leaves the answer whole when %s', async (_case, dropped) => {
      const { runtime, collected, query, uuid } = await start()
      for (const message of [started, delta('A task was stopped.'), said('A task was stopped.'), result('A task was stopped.')]) query.push(message)
      for (const message of [started, ...dropped]) query.push(message)
      for (const message of [started, delta('Here is the plan.'), said('Here is the plan.')]) query.push(message)
      query.push({ ...result('Here is the plan.') as object, user_message_uuid: uuid } as SDKMessage)

      const events = await collected
      expect(events).toContainEqual({ type: 'segment-complete', text: 'A task was stopped.' })
      expect(events.at(-1)).toEqual({ type: 'complete', text: 'Here is the plan.' })
      const retracted = events.flatMap(event => (event.type === 'live-reset' && event.retracted !== undefined ? [event.retracted] : []))
      expect(retracted).toEqual([dropped.length === 1 ? 4 : 27])
      await runtime.dispose()
    })

    it('stays as progress when Claude goes on to the answer', async () => {
      const { runtime, collected, query, uuid } = await start()
      query.push(delta('A task was stopped.'))
      query.push(result('A task was stopped.'))
      query.push(delta('Here is the plan.'))
      query.push({ ...result('Here is the plan.') as object, user_message_uuid: uuid } as SDKMessage)
      query.push(ended(uuid))

      const events = await collected
      expect(streamed(events)).toEqual(['A task was stopped.', 'Here is the plan.'])
      expect(events).toContainEqual({ type: 'segment-complete', text: 'A task was stopped.' })
      expect(events.at(-1)).toEqual({ type: 'complete', text: 'Here is the plan.' })
      await runtime.dispose()
    })
  })

  // The rows a real turn writes, with the step the Host closes around them,
  // must load through the Host installed on this machine (issue #57).
  it.runIf(existsSync(HOST_ENTRY))('writes rows that the installed Host loads', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Listing first.'))
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'ask-2', name: 'AskUserQuestion', input: { questions: [{ question: 'Proceed?' }] } }] } } as SDKMessage)
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ask-2', content: 'Answered' }] }, tool_use_result: { questions: [{ question: 'Proceed?' }], answers: { 'Proceed?': 'Yes' } } } as SDKMessage)
    query.push({ ...toolCallMessage, message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tool-2', name: 'Read', input: { file_path: '/a' } }] } } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    await runtime.dispose()

    const loader = (await hostLogLoader(HOST_ENTRY))!
    const T = 1_700_000_000_000
    const rows: Row[] = JSON.parse(JSON.stringify(owner.events.filter(event => !event.type.startsWith('plugin:'))))
    const tail = (type: string, data: unknown, extra: object = {}) => rows.push({ type, data: data as Record<string, unknown>, seq: rows.length, ...extra })
    tail('user/message', { content: [{ type: 'text', text: 'look around' }], source: { kind: 'user' }, role: 'user', id: 'u1' }, { surfaceOp: 'append' })
    tail('assistant/message', {
      turn: 1,
      step: 1,
      message: { role: 'assistant', source: { kind: 'model', provider: 'claude', model: 'default' }, id: 'answer', content: [{ type: 'text', text: 'done' }] },
      stream: [],
    }, { surfaceOp: 'append' })
    tail('step/end', { turn: 1, step: 1 })
    tail('turn/end', { turn: 1, reason: { kind: 'completed' } })
    const restore = loader.createRestore({
      type: 'session', version: loader.currentVersion, id: 'session-00000000-0000-4000-8000-000000000001',
      createdAt: T, cwd: '/', isSeeded: false, delegationDepth: 0, agentPreset: 'claude',
    }, { recovery: 'strict', validation: 'transformed' })
    for (const row of rows) {
      const line = { ...row, time: T + row.seq }
      loader.admitRow(line)
      restore.decodeRow(line)
    }
    expect(() => loader.assertRelationships(restore.finish())).not.toThrow()
    expect(JSON.stringify(rowsOf(owner.events))).toContain('Yes')
    expect(rowsOf(owner.events).map(row => row.type)).toEqual([
      'assistant/message', 'tool/call', 'tool/result', 'assistant/message', 'tool/call', 'tool/result',
      'assistant/message', 'tool/call', 'tool/result',
    ])
  })

  // The Host keeps one assistant node per step and draws only the last
  // message, so prose before a tool goes in as marked rows the plugin draws
  // in place (claudeProseDefinition); the rest is the step's final blocks.
  it('writes prose before a tool as marked rows, one per block, and the rest as final blocks', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Need a listing.' }] } } as SDKMessage)
    query.push(delta('Listing '))
    query.push(delta('first.'))
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(delta('All done.'))
    query.push(result('done'))
    const events = await collect(output)

    const rows = rowsOf(owner.events)
    const prose = (owner.events as Row[]).filter(event => event.type === 'assistant/message'
      && (event.data.message as { content: { type: string }[] }).content[0]?.type !== 'tool-call')
    // The thinking was drawn live in the step's own message as it settled
    // (live-reasoning), so the row holds only the text.
    expect(prose.map(row => (row.data.message as { content: unknown[] }).content)).toEqual([
      [{ type: 'text', text: 'Listing first.' }],
    ])
    // Written in the call's batch, with its place, right before the
    // announcement and the call (the client anchors on that).
    expect(prose.map(row => (row.data.message as { source: Record<string, unknown> }).source.dshClaudeProse)).toEqual([{ at: 0, of: 1 }])
    expect(prose.map(row => row.seq)).toEqual([rows[0]!.seq - 1])
    expect(events.filter(event => event.type === 'text-delta' || event.type === 'thinking')).toEqual([])
    // The prose also streams live; once the call's rows hold it, it is reset.
    expect(events.filter(event => event.type === 'live-reasoning' || event.type === 'live-text' || event.type === 'live-reset')).toEqual([
      { type: 'live-reasoning', text: 'Need a listing.' },
      { type: 'live-text', text: 'Listing ' },
      { type: 'live-text', text: 'first.' },
      { type: 'live-reset' },
      { type: 'live-text', text: 'All done.' },
    ])
    expect(events).toContainEqual({ type: 'blocks', blocks: [{ type: 'text', text: 'All done.' }] })
    await runtime.dispose()
  })

  it('leaves prose the live message keeps out of rows and final blocks', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Before.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Then this.' }] } } as SDKMessage)
    query.push(delta('After.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Last thought.' }] } } as SDKMessage)
    query.push(delta('Done.'))
    query.push(result('done'))
    const events = await collect(output)
    expect(events.filter(event => event.type === 'live-reasoning')).toEqual([
      { type: 'live-reasoning', text: 'Then this.' },
      { type: 'live-reasoning', text: 'Last thought.' },
    ])
    // 'Before.' and 'After.' were closed into the live message by a thinking
    // block; only the prose after the last thinking is settled at the end.
    expect(events.filter(event => event.type === 'blocks')).toEqual([{ type: 'blocks', blocks: [{ type: 'text', text: 'Done.' }] }])
    await runtime.dispose()
  })

  // Claude Code retracts a response it cannot use (a tool call written as
  // text) and asks again; that response streamed, but no assistant message
  // follows it, so its prose must not reach a row or the answer.
  it('drops the prose of a response Claude Code retracted and retried', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    query.push(init())
    query.push(start)
    query.push(delta('<invoke name="Bash">'))
    query.push(start)
    query.push(delta('Listing first.'))
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(start)
    query.push(delta('All done.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'All done.' }] } } as SDKMessage)
    query.push(result('All done.'))
    const events = await collect(output)

    const prose = (owner.events as Row[]).filter(event => event.type === 'assistant/message'
      && (event.data.message as { content: { type: string }[] }).content[0]?.type !== 'tool-call')
    expect(prose.map(row => (row.data.message as { content: unknown[] }).content)).toEqual([
      [{ type: 'text', text: 'Listing first.' }],
    ])
    // It streamed live, and the live block is reset when the retry starts.
    expect(JSON.stringify(events.filter(event => event.type !== 'live-text'))).not.toContain('invoke')
    expect(events.filter(event => event.type === 'live-text' || event.type === 'live-reset').slice(0, 3)).toEqual([
      { type: 'live-text', text: '<invoke name="Bash">' },
      { type: 'live-reset', retracted: 20 },
      { type: 'live-text', text: 'Listing first.' },
    ])
    await runtime.dispose()
  })

  // A Stop hook (a reply check) refuses Claude's reply and asks for a
  // rewrite. The refused reply streamed and was kept as an assistant
  // message; drawn beside the rewrite, DSH showed the answer twice.
  it('drops a reply a Stop hook refused and keeps the rewrite', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'answer' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    const said = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } } as SDKMessage)
    query.push(init())
    query.push(start)
    query.push(delta('Listing first.'))
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(start)
    query.push(delta('Draft answer.'))
    query.push(said('Draft answer.'))
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nRewrite the same reply.\n[dsh-claude replace-reply]' }] } } as SDKMessage)
    query.push(start)
    query.push(delta('Final answer.'))
    query.push(said('Final answer.'))
    query.push(result('Final answer.'))
    const events = await collect(output)

    expect(JSON.stringify(events.filter(event => event.type !== 'live-text'))).not.toContain('Draft')
    expect(events.filter(event => event.type === 'live-text' || event.type === 'live-reset').slice(-3)).toEqual([
      { type: 'live-text', text: 'Draft answer.' },
      { type: 'live-reset', retracted: 13 },
      { type: 'live-text', text: 'Final answer.' },
    ])
    expect(JSON.stringify(owner.events)).not.toContain('Draft')
    await runtime.dispose()
  })

  // Without tool rows the prose streams as text deltas into the adapter's
  // buffer: the reset says how much of its tail the refused reply was, so
  // the prose of earlier requests stays.
  it('tells the adapter how much prose a refused reply retracts without tool rows', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = native(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'answer' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    const said = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } } as SDKMessage)
    query.push(init())
    query.push(start)
    query.push(delta('Let me check.'))
    query.push(said('Let me check.'))
    query.push(start)
    query.push(delta('Draft answer.'))
    query.push(said('Draft answer.'))
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nRewrite the same reply.\n[dsh-claude replace-reply]' }] } } as SDKMessage)
    query.push(start)
    query.push(delta('Final answer.'))
    query.push(said('Final answer.'))
    query.push(result('Final answer.'))
    const events = await collect(output)

    expect(events.filter(event => event.type === 'text-delta' || event.type === 'live-reset')).toEqual([
      { type: 'text-delta', text: 'Let me check.' },
      { type: 'text-delta', text: 'Draft answer.' },
      { type: 'live-reset', retracted: 13 },
      { type: 'text-delta', text: 'Final answer.' },
    ])
    await runtime.dispose()
  })

  // The rewrite can start with a tool call, which closes the transcript
  // segment: the refused draft must not stay in that segment's text row.
  it('clears the transcript row of a refused reply when the rewrite starts with a tool call', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'answer' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    query.push(init())
    query.push(start)
    query.push(delta('Draft answer.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Draft answer.' }] } } as SDKMessage)
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nRewrite the same reply.\n[dsh-claude replace-reply]' }] } } as SDKMessage)
    query.push(start)
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(start)
    query.push(delta('Final answer.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Final answer.' }] } } as SDKMessage)
    query.push(result('Final answer.'))
    await collect(output)

    const view = JSON.stringify(await projection(runtime))
    expect(view).not.toContain('Draft')
    expect(view).toContain('Final answer.')
    await runtime.dispose()
  })

  // Session 7e3af452, 2026-12-18: the hook asked only to add what English
  // notes said; dropping the refused reply lost a 2406-character answer and
  // kept the 224-character supplement. Only the replace-reply mark replaces it.
  it('keeps a refused reply when the Stop hook asks for something other than a rewrite', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'answer' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    const said = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } } as SDKMessage)
    query.push(init())
    query.push(start)
    query.push(delta('Full answer.'))
    query.push(said('Full answer.'))
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nProgress notes were in English. Write any later notes in Chinese; give in Chinese what the notes said.' }] } } as SDKMessage)
    query.push(start)
    query.push(delta('Supplement.'))
    query.push(said('Supplement.'))
    query.push(result('Supplement.'))
    const events = await collect(output)

    expect(events.filter(event => event.type === 'live-reset')).toEqual([])
    // The turn's final text holds each reply once.
    const complete = events.find(event => event.type === 'complete')
    const text = complete !== undefined && 'text' in complete ? String(complete.text) : ''
    expect(text.split('Full answer.').length - 1).toBe(1)
    expect(text.split('Supplement.').length - 1).toBe(1)
    await runtime.dispose()
  })

  // With a /goal set, a refused stop is one more round: the text before it
  // is progress toward the goal, not a reply to rewrite.
  it('keeps the text before a refused stop while a goal runs', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: '/goal finish it' })
    const query = transport.queries[0]!
    const start = { type: 'stream_event', event: { type: 'message_start', message: {} } } as unknown as SDKMessage
    query.push(init())
    query.push(start)
    query.push(delta('Round one done.'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'Round one done.' }] } } as SDKMessage)
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\nnot yet' }] } } as SDKMessage)
    query.push(start)
    query.push(delta('Round two done.'))
    query.push(result('Round two done.'))
    const events = await collect(output)

    expect(events.filter(event => event.type === 'live-reset')).toEqual([])
    await runtime.dispose()
  })

  it('shows one native question with the selected and custom answers after a command', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native', undefined, {
      ask: async () => ({ answers: [
        { id: 'ask-1:1', selected: [], custom: 'token=sample-value' },
        { id: 'ask-1:0', selected: ['Red', 'Blue'], custom: 'Gray' },
      ] }),
    })
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'choose colors' })
    const query = transport.queries[0]!
    const input = { questions: [
      { question: 'Which colors?', multiSelect: true, options: [{ label: 'Red' }, { label: 'Blue' }] },
      { question: 'Any notes?' },
    ] }
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'ask-1', name: 'AskUserQuestion', input }] } } as SDKMessage)
    await vi.waitFor(async () => expect((await projection(runtime)).activities.some(row => row.toolUseId === 'ask-1')).toBe(true))
    const calls = rowsOf(owner.events).filter(row => row.type === 'tool/call')
    expect(calls.map(row => row.data.name)).toEqual(['bash', 'ask_user_question'])
    await query.options.canUseTool?.('AskUserQuestion', input, {
      signal: new AbortController().signal, toolUseID: 'ask-1', requestId: 'request-1',
    })
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ask-1', content: 'User answered' }] } } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    const answer = rowsOf(owner.events).at(-1)!.data.message as { content: { text: string }[] }
    const text = answer.content[0]!.text
    expect(text).not.toContain('sample-value')
    expect(JSON.parse(text).answers).toEqual([
      { id: 'ask-1:0', selected: ['Red', 'Blue'], custom: 'Gray' },
      { id: 'ask-1:1', selected: [], custom: expect.stringContaining('token=') },
    ])
    const activities = (await projection(runtime)).activities.filter(row => row.toolUseId === 'ask-1')
    expect(activities.every(activity => activity.renderer === 'native' && !activity.anchored)).toBe(true)
    await runtime.dispose()
  })

  it('leaves Task cards to the plugin', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'delegate' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'task-1', name: 'Task', input: { description: 'look', prompt: 'look' } }] } } as SDKMessage)
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'task-1', content: 'seen' }] }, tool_use_result: 'seen' } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    expect(rowsOf(owner.events)).toEqual([])
    const activities = (await projection(runtime)).activities
    expect(activities.find(activity => activity.toolUseId === 'task-1' && activity.kind === 'tool-call')?.renderer).toBeUndefined()
    await runtime.dispose()
  })

  it('writes no Host tool rows when the load probe failed', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = native(transport.create)
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: false, reason: 'refused' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)
    expect(rowsOf(owner.events)).toEqual([])
    const activities = (await projection(runtime)).activities
    expect(activities.find(activity => activity.kind === 'tool-call')?.renderer).toBeUndefined()
    await runtime.dispose()
  })

  it('answers an open Host tool row before the turn output completes', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(result('done'))
    let rowsAtComplete: Row[] = []
    for await (const event of output) {
      if (event.type === 'complete') rowsAtComplete = rowsOf(owner.events)
    }
    expect(rowsAtComplete.map(row => row.type)).toEqual(['assistant/message', 'tool/call', 'tool/result'])
    expect(rowsAtComplete[2]!.data.message).toMatchObject({ toolCallId: 'tool-1', isError: true })
    await runtime.dispose()
  })

  it('answers an open Host tool row before a cancelled turn output ends', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', signal: controller.signal })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    // Wait for the call row itself: a fixed 20 ms was too short under load.
    await vi.waitFor(() => { expect(rowsOf(owner.events).map(row => row.type)).toContain('tool/call') })
    let rowsAtEnd: Row[] | undefined
    const drained = (async () => {
      try {
        for await (const _event of output) { /* drain */ }
      } catch {
        // cancelled
      }
      rowsAtEnd = rowsOf(owner.events)
    })()
    controller.abort()
    await drained
    expect(rowsAtEnd!.map(row => row.type)).toEqual(['assistant/message', 'tool/call', 'tool/result'])
    expect(rowsAtEnd![2]!.data.message).toMatchObject({ toolCallId: 'tool-1', isError: true })
    query.push(result('done'))
    await runtime.dispose()
  })

  // A Stop ends the turn output and the Host closes the step at once; a
  // tool call or prose Claude sends after that must not reach the log.
  it('writes no Host rows after a Stop has ended the turn output', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const controller = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', signal: controller.signal })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    // Wait for the call row itself: a fixed 20 ms was too short under load.
    await vi.waitFor(() => { expect(rowsOf(owner.events).map(row => row.type)).toContain('tool/call') })
    const drained = (async () => {
      try {
        for await (const _event of output) { /* drain */ }
      } catch {
        // cancelled
      }
    })()
    controller.abort()
    await drained
    const settled = rowsOf(owner.events).length
    const late = owner.events.length
    query.push(delta('late prose'))
    query.push({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tool-9', name: 'Bash', input: { command: 'true' } }] } } as SDKMessage)
    query.push(result('done'))
    await new Promise(resolve => setTimeout(resolve, 50))
    await runtime.dispose()
    expect(rowsOf(owner.events)).toHaveLength(settled)
    expect((owner.events as Row[]).slice(late).filter(event => event.type === 'assistant/message' || event.type.startsWith('tool/'))).toEqual([])
  })

  it('answers a denied Host tool row as a failure', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = nativeRows(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push({
      type: 'system',
      subtype: 'permission_denied',
      tool_use_id: 'tool-1',
      tool_name: 'Bash',
      message: 'The user rejected this action in DeepSeek Harness.',
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    const rows = rowsOf(owner.events)
    expect(rows.map(row => row.type)).toEqual(['assistant/message', 'tool/call', 'tool/result'])
    expect(rows[2]!.data.message).toMatchObject({ toolCallId: 'tool-1', isError: true })
    await runtime.dispose()
  })

  it('never appends raw tool events a v4 session log would reject on reload (issue #57)', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = native(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push({
      type: 'system',
      subtype: 'permission_denied',
      tool_use_id: 'tool-1',
      tool_name: 'Bash',
      message: 'The user rejected this action in DeepSeek Harness.',
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)

    // DSH v4 only accepts a `tool/call` that its own assistant message
    // advertised first, which a Claude-owned call never has.
    expect(owner.events.some(event => event.type === 'tool/call' || event.type === 'tool/result')).toBe(false)
    expect(owner.registeredTools).toEqual([])
    await expect(projection(runtime)).resolves.toMatchObject({
      activities: expect.arrayContaining([
        expect.objectContaining({ kind: 'tool-call', toolUseId: 'tool-1', toolName: 'Bash' }),
      ]),
    })
    await runtime.dispose()
  })

  it('stamps what DSH draws and leaves the tool cards to the plugin transcript', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = native(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Checking.'))
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)

    const activities = (await projection(runtime)).activities
    // Prose included: a step whose only record is text must still declare its
    // renderer, or the plugin transcript would redraw the natively streamed answer.
    const text = activities.filter(activity => activity.kind === 'text')
    expect(text.length).toBeGreaterThan(0)
    expect(text.every(activity => activity.renderer === 'native')).toBe(true)
    const tools = activities.filter(activity => activity.kind === 'tool-call' || activity.kind === 'tool-result')
    expect(tools.length).toBe(2)
    expect(tools.some(activity => activity.renderer !== undefined)).toBe(false)
    await runtime.dispose()
  })

  it('keeps a running turn on the renderer it was admitted with when the setting flips', async () => {
    // The reported break: switching the renderer while a turn was streaming
    // left the step half-stamped. The Client reads one native record as "the
    // whole step is DSH's to draw" and folds the plugin transcript away, while
    // the adapter -- which froze its own answer at turn start -- had streamed
    // no native blocks. The turn finished with nothing on screen.
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', renderMode: 'plugin' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Checking.'))
    configs.get(runtime)!.renderMode = 'native'
    query.push(toolCallMessage)
    query.push(toolResultMessage)
    query.push(result('done'))
    await collect(output)

    const activities = (await projection(runtime)).activities
    expect(activities.length).toBeGreaterThan(0)
    expect(activities.some(activity => activity.renderer !== undefined)).toBe(false)
    expect(owner.events.some(event => event.type === 'tool/call')).toBe(false)
    await runtime.dispose()
  })

  it('lands a switch on the next turn without restamping the turn before it', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', renderMode: 'plugin' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Checking.'))
    query.push(toolCallMessage)
    query.push(result('done'))
    await collect(first)

    configs.get(runtime)!.renderMode = 'native'
    // The Host opens the next DSH step; the cursor a turn records under is read
    // back from it.
    await owner.agent.session.append('turn/start', { turn: 2 })
    await owner.agent.session.append('step/start', { turn: 2, step: 1 })
    const second = await runtime.runTurn({ agent: owner.agent, prompt: 'again', renderMode: 'native' })
    query.push(delta('Checked.'))
    query.push(result('done'))
    await collect(second)

    const activities = (await projection(runtime)).activities
    const turnOne = activities.filter(activity => activity.turn === 1)
    const turnTwo = activities.filter(activity => activity.turn === 2)
    expect(turnOne.length).toBeGreaterThan(0)
    expect(turnTwo.length).toBeGreaterThan(0)
    // The turn already on screen keeps the renderer that drew it, or the Client
    // would fold a step it had already painted; only the new turn switches.
    expect(turnOne.some(activity => activity.renderer !== undefined)).toBe(false)
    expect(turnTwo.every(activity => activity.renderer === 'native')).toBe(true)
    await runtime.dispose()
  })

  it('leaves records unstamped under the plugin renderer', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Checking.'))
    query.push(toolCallMessage)
    query.push(result('done'))
    await collect(output)

    const activities = (await projection(runtime)).activities
    expect(activities.length).toBeGreaterThan(0)
    expect(activities.some(activity => activity.renderer !== undefined)).toBe(false)
    await runtime.dispose()
  })

  it('forwards settled thinking on the stream so the native renderer can draw a reasoning block', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = native(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'plan it' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Weighing the options.' }] },
    } as SDKMessage)
    query.push(result('done'))

    await expect(collect(output)).resolves.toContainEqual({ type: 'thinking', text: 'Weighing the options.' })
    await runtime.dispose()
  })

  it('keeps thinking off the stream for the plugin renderer, which reads it from the sidecar', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'plan it' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Weighing the options.' }] },
    } as SDKMessage)
    query.push(result('done'))

    const events = await collect(output)
    expect(events.some(event => event.type === 'thinking')).toBe(false)
    await expect(projection(runtime)).resolves.toMatchObject({
      activities: expect.arrayContaining([
        expect.objectContaining({ kind: 'thinking', summary: 'Weighing the options.' }),
      ]),
    })
    await runtime.dispose()
  })

  it('keeps a subagent call\'s input and output, bounded, so its row can name the call', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'run subagent' })
    const query = transport.queries[0]!
    query.push(init())
    query.push({
      type: 'assistant',
      parent_tool_use_id: 'parent-call',
      message: {
        role: 'assistant',
        content: [{ type: 'tool_use', id: 'nested-1', name: 'Bash', input: { command: 'echo '.repeat(500), description: 'Run the parser tests' } }],
      },
    } as SDKMessage)
    query.push({
      type: 'user',
      parent_tool_use_id: 'parent-call',
      message: {
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: 'nested-1', content: 'r'.repeat(10_000) }],
      },
    } as SDKMessage)
    query.push(result('done'))
    await collect(output)
    const nested = (await projection(runtime)).activities.filter(activity => activity.parentToolUseId === 'parent-call')
    expect(nested).toHaveLength(2)
    expect(nested.map(activity => activity.kind)).toEqual(['subagent', 'subagent'])
    expect(nested[0]).toMatchObject({ toolUseId: 'nested-1', toolName: 'Bash', phase: 'started' })
    expect(nested[1]).toMatchObject({ toolUseId: 'nested-1', phase: 'completed' })
    // The long command gives way; the description the row is titled with survives.
    expect(nested[0]!.detail!.length).toBeLessThanOrEqual(512)
    expect(JSON.parse(nested[0]!.detail!)).toMatchObject({ description: 'Run the parser tests' })
    expect(nested[1]!.detail!.length).toBeLessThanOrEqual(512)
    await runtime.dispose()
  })
})

describe('Claude native steps', () => {
  const assistantCall = (messageId: string, id: string, name: string, input: unknown) => ({
    type: 'assistant',
    message: { id: messageId, role: 'assistant', content: [{ type: 'tool_use', id, name, input }] },
  }) as SDKMessage
  const toolResultFor = (id: string, text: string, isError = false) => ({
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text, is_error: isError }] },
    tool_use_result: text,
  }) as SDKMessage

  async function lateDispatch() {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create, 4, 86_400_000, undefined, 'native')
    const stop = new AbortController()
    const adapter = new ClaudeCodeAdapter(runtime, { currentInitiator: () => agent, get: () => agent }, {
      imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 100, mediaTypes: ['image/png'] },
      readImage: async () => { throw new Error('unexpected image') },
      fileHostPath: () => undefined,
    }, () => 'claude', undefined, async () => 'native', undefined, undefined, undefined, () => true)
    const proxy = proxyToolDefinitions((caller, callId, signal) => adapter.proxyResult(caller, callId, signal)).find(tool => tool.name === 'bash')!
    const execute = (callId: string, caller: Agent = agent, signal = new AbortController().signal) =>
      proxy.execute({}, { agent: caller, callId, signal })
    const messages: Message[] = [createUserMessage({ content: [{ type: 'text', text: 'inspect' }], source: { kind: 'user' } })]
    async function step() {
      const chunks: StreamChunk[] = []
      for await (const chunk of adapter.stream({ provider: 'claude', model: 'default', messages, tools: [proxy], signal: stop.signal })) chunks.push(chunk)
      return chunks
    }
    function answer(...ids: string[]) {
      messages.push(createAssistantMessage({ source: { provider: 'claude', model: 'default' },
        content: ids.map(id => ({ type: 'tool-call', id: ToolCallId(id), name: 'bash', arguments: '{}' })) }))
      for (const id of ids) messages.push(createToolResultMessage({ callId: ToolCallId(id), content: [], isError: id === 'b' }))
    }
    const first = step()
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    const query = transport.queries[0]!
    query.push(init())
    await query.input[Symbol.asyncIterator]().next()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      query.push(assistantCall('one', 'a', 'Bash', {}))
      query.push(assistantCall('one', 'b', 'Bash', {}))
      query.push(toolResultFor('b', 'error on line 2\n', true))
      query.push(toolResultFor('a', '  first\nsecond\n'))
      query.push(assistantCall('two', 'c', 'Bash', {}))
      query.push(toolResultFor('c', 'last'))
      query.push(result('done'))
      expect((await first).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
      await vi.waitFor(async () => {
        await vi.advanceTimersByTimeAsync(STEP_GATE_TIMEOUT_MS)
        expect(runtime.snapshots()[0]?.state).toBe('idle')
      }, { interval: 5 })
    } finally {
      vi.useRealTimers()
    }
    return { runtime, agent, stop, execute, answer, step, query, transport }
  }

  it('returns the original answers on late dispatch across expired native step gates', async () => {
    const { runtime, execute, answer, step, query, transport } = await lateDispatch()
    try {
      await expect(execute('a')).resolves.toBe('  first\nsecond\n')
      await expect(execute('b')).rejects.toMatchObject({ message: 'error on line 2\n' })
      await expect(execute('c')).rejects.toThrow(/no Claude Code/)
      answer('a', 'b')
      const second = await step()
      expect(second).toContainEqual({ type: 'block-end', index: 0, block: { type: 'tool-call', id: 'c', name: 'bash', arguments: '{}' } })
      await expect(execute('a')).rejects.toThrow(/no Claude Code/)
      await expect(execute('c')).resolves.toBe('last')
      answer('c')
      expect((await step()).at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
      await expect(execute('c')).rejects.toThrow(/no Claude Code/)
      expect(transport.queries).toHaveLength(1)
      expect(query.input).toBeInstanceOf(AsyncQueue)
      if (query.input instanceof AsyncQueue) expect(query.input.queued(() => true)).toBe(false)
    } finally {
      await runtime.dispose()
    }
  })

  it('isolates late dispatch by agent, session and cancellation signal', async () => {
    const { runtime, agent, stop, execute } = await lateDispatch()
    try {
      await expect(execute('a', fakeAgent().agent)).rejects.toThrow(/no Claude Code/)
      await expect(execute('a', fakeAgent('other-session').agent)).rejects.toThrow(/no Claude Code/)
      await expect(execute('a', agent, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' })
      await expect(execute('a')).resolves.toBe('  first\nsecond\n')
      stop.abort()
      await expect(execute('a')).rejects.toThrow(/no Claude Code/)
    } finally {
      await runtime.dispose()
    }
  })

  it.each(['turn end', 'session disposal', 'supervisor disposal', 'next turn'])('rejects late dispatch after %s', async boundary => {
    const { runtime, agent, execute, query } = await lateDispatch()
    try {
      runtime.dshTurnEnded(agent.id, 0)
      await expect(execute('a')).resolves.toBe('  first\nsecond\n')
      if (boundary === 'turn end') runtime.dshTurnEnded(agent.id, 1)
      if (boundary === 'session disposal') await runtime.disposeSession(agent.id)
      if (boundary === 'supervisor disposal') await runtime.dispose()
      if (boundary === 'next turn') {
        const next = await runtime.runTurn({ agent, prompt: 'new request', proxiedTools: new Set(['Bash']) })
        query.push(init())
        query.push(assistantCall('next', 'a', 'Bash', {}))
        query.push(toolResultFor('a', 'different answer'))
        const iterator = next[Symbol.asyncIterator]()
        for (;;) {
          const event = await iterator.next()
          expect(event.done).toBe(false)
          if (event.value.type === 'tool-calls') break
        }
        await expect(runtime.proxyResult(agent, next, 'a', new AbortController().signal)).resolves.toMatchObject({ text: 'different answer' })
      }
      await expect(execute('a')).rejects.toThrow(/no Claude Code/)
    } finally {
      await runtime.dispose()
    }
  })

  /** A Claude turn whose first DSH turn ended while it ran, now drawn by DSH turn 2 and waiting on call `c`. */
  async function continuedTurn() {
    const transport = factory()
    const { agent, events: dshEvents } = fakeAgent()
    const runtime = supervisor(transport.create, 4, 86_400_000, undefined, 'native')
    const stop = new AbortController()
    const later = new AbortController()
    const adapter = new ClaudeCodeAdapter(runtime, { currentInitiator: () => agent, get: () => agent }, {
      imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 100, mediaTypes: ['image/png'] },
      readImage: async () => { throw new Error('unexpected image') },
      fileHostPath: () => undefined,
    }, () => 'claude', undefined, async () => 'native', undefined, undefined, undefined, () => true)
    const proxy = proxyToolDefinitions((caller, callId, signal) => adapter.proxyResult(caller, callId, signal)).find(tool => tool.name === 'bash')!
    const execute = (callId: string, caller: Agent = agent, signal = new AbortController().signal) =>
      proxy.execute({}, { agent: caller, callId, signal })
    const messages: Message[] = [createUserMessage({ content: [{ type: 'text', text: 'inspect' }], source: { kind: 'user' } })]
    const step = async (signal: AbortSignal) => {
      const chunks: StreamChunk[] = []
      for await (const chunk of adapter.stream({ provider: 'claude', model: 'default', messages, tools: [proxy], signal })) chunks.push(chunk)
      return chunks
    }
    const first = step(stop.signal)
    await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
    const query = transport.queries[0]!
    query.push(init())
    await query.input[Symbol.asyncIterator]().next()
    query.push(assistantCall('one', 'a', 'Bash', {}))
    query.push(toolResultFor('a', 'first answer'))
    expect((await first).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
    // DSH closes turn 1 on an error while the Claude turn keeps running.
    runtime.dshTurnEnded(agent.id, 1)
    dshEvents.push(
      { type: 'turn/start', data: { turn: 2 }, seq: dshEvents.length, time: Date.now() },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: dshEvents.length + 1, time: Date.now() },
    )
    // DSH opens turn 2 with the old results and a new prompt: the adapter continues the running turn.
    messages.push(createAssistantMessage({ source: { provider: 'claude', model: 'default' },
      content: [{ type: 'tool-call', id: ToolCallId('a'), name: 'bash', arguments: '{}' }] }))
    messages.push(createToolResultMessage({ callId: ToolCallId('a'), content: [], isError: false }))
    messages.push(createUserMessage({ content: [{ type: 'text', text: 'next' }], source: { kind: 'user' } }))
    const second = step(later.signal)
    query.push(assistantCall('two', 'c', 'Bash', {}))
    query.push(toolResultFor('c', 'second answer'))
    return { agent, runtime, query, execute, stop, later, second }
  }

  it('answers a proxied call of a Claude turn that DSH continues after it ended the previous DSH turn', async () => {
    const { agent, runtime, query, execute, stop, later, second } = await continuedTurn()
    try {
      query.push(result('done'))
      expect((await second).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
      const observed = await execute('c').then(
        value => `resolved:${String(value)}`,
        (error: unknown) => `rejected:${error instanceof Error ? error.message : String(error)}`,
      )
      expect(observed, `observed ${observed} (isBusy=${String(runtime.isBusy(agent.id))})`)
        .toBe('resolved:second answer')
      // The call of the closed DSH turn stays refused.
      await expect(execute('a')).rejects.toThrow('no Claude Code call has this id')
      // The continued step's signal decides: an abort of the closed turn's signal does not refuse the call.
      stop.abort()
      await expect(execute('c')).resolves.toBe('second answer')
      later.abort()
      await expect(execute('c')).rejects.toThrow('no Claude Code turn is running for this call')
    } finally {
      await runtime.dispose()
    }
  })

  it('keeps a Claude turn that a DSH turn with no signal draws when an older DSH turn is stopped', async () => {
    const { agent, runtime, query, later, second } = await continuedTurn()
    try {
      expect((await second).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
      expect(runtime.continueTurn(agent)).toBe(true)
      later.abort()
      expect(runtime.canSteer(agent.id)).toBe(true)
      expect(query.interrupt).not.toHaveBeenCalled()
    } finally {
      await runtime.dispose()
    }
  })

  it('interrupts a Claude turn when the DSH turn that continues it is stopped', async () => {
    const { agent, runtime, query, execute, stop, later, second } = await continuedTurn()
    try {
      expect((await second).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
      // The closed DSH turn no longer owns the Claude turn.
      stop.abort()
      expect(query.interrupt).not.toHaveBeenCalled()
      expect(runtime.canSteer(agent.id)).toBe(true)
      later.abort()
      expect(runtime.canSteer(agent.id)).toBe(false)
      await vi.waitFor(() => expect(query.interrupt).toHaveBeenCalledOnce())
      await expect(execute('c')).rejects.toThrow('no Claude Code turn is running for this call')
    } finally {
      await runtime.dispose()
    }
  })

  it('keeps the native renderer stamp on a proxied TaskCreate result after the next step consumes it', async () => {
    const transport = factory()
    const { agent } = fakeAgent()
    const runtime = supervisor(transport.create, 4, 86_400_000, undefined, 'native')
    const stop = new AbortController()
    const adapter = new ClaudeCodeAdapter(runtime, { currentInitiator: () => agent, get: () => agent }, {
      imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 100, mediaTypes: ['image/png'] },
      readImage: async () => { throw new Error('unexpected image') },
      fileHostPath: () => undefined,
    }, () => 'claude', undefined, async () => 'native', undefined, undefined, undefined, () => true)
    const proxy = proxyToolDefinitions((caller, callId, signal) => adapter.proxyResult(caller, callId, signal)).find(tool => tool.name === 'TaskCreate')!
    const execute = (callId: string, caller: Agent = agent, signal = new AbortController().signal) =>
      proxy.execute({}, { agent: caller, callId, signal })
    const messages: Message[] = [createUserMessage({ content: [{ type: 'text', text: 'plan' }], source: { kind: 'user' } })]
    const step = async () => {
      const chunks: StreamChunk[] = []
      for await (const chunk of adapter.stream({ provider: 'claude', model: 'default', messages, tools: [proxy], signal: stop.signal })) chunks.push(chunk)
      return chunks
    }
    try {
      const first = step()
      await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
      const query = transport.queries[0]!
      query.push(init())
      await query.input[Symbol.asyncIterator]().next()
      query.push(assistantCall('one', 'task-1', 'TaskCreate', { subject: 's', description: 'd' }))
      query.push(toolResultFor('task-1', 'created'))
      expect((await first).at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
      await expect(execute('task-1')).resolves.toBe('created')
      // DSH starts step 2 while the pump is still appending the tool-result row.
      messages.push(createAssistantMessage({ source: { provider: 'claude', model: 'default' },
        content: [{ type: 'tool-call', id: ToolCallId('task-1'), name: 'TaskCreate', arguments: '{}' }] }))
      messages.push(createToolResultMessage({ callId: ToolCallId('task-1'), content: [], isError: false }))
      const second = step()
      query.push(result('done'))
      let secondOutcome: string
      try {
        const chunks = await second
        secondOutcome = `ok:${JSON.stringify(chunks.at(-1))}`
      } catch (error) {
        secondOutcome = `threw:${error instanceof Error ? `${error.name}:${error.message}` : String(error)}`
      }
      expect(secondOutcome, `second=${secondOutcome}`).toMatch(/^ok:/)
      await new Promise(resolve => { setTimeout(resolve, 200) })
      const activities = (await projection(runtime)).activities
      const resultActivity = activities.find(activity => activity.toolUseId === 'task-1' && activity.kind === 'tool-result') as { renderer?: string } | undefined
      const seen = JSON.stringify(activities.map(activity => [activity.kind, activity.toolUseId, activity.renderer, activity.step]))
      expect(resultActivity?.renderer, `renderer=${String(resultActivity?.renderer)} activities=${seen}`).toBe('native')
    } finally {
      await runtime.dispose()
    }
  })

  it('sends proxied calls as one step, answers the proxy, and holds the pump until the next step', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', proxiedTools: new Set(['Bash', 'Read']) })
    const query = transport.queries[0]!
    query.push(init())
    query.push(delta('Listing first.'))
    query.push(assistantCall('msg-1', 'tool-1', 'Bash', { command: 'ls -la' }))
    query.push(assistantCall('msg-1', 'tool-2', 'Grep', { pattern: 'x' }))
    query.push(toolResultFor('tool-1', 'listed'))
    query.push(toolResultFor('tool-2', 'found'))

    const iterator = output[Symbol.asyncIterator]()
    const seen: ClaudeTurnStreamEvent[] = []
    for (;;) {
      const next = await iterator.next()
      expect(next.done).toBe(false)
      seen.push(next.value)
      if (next.value.type === 'tool-calls') break
    }
    expect(seen.filter(event => event.type === 'blocks')).toEqual([{ type: 'blocks', blocks: [{ type: 'text', text: 'Listing first.' }] }])
    expect(seen.at(-1)).toEqual({ type: 'tool-calls', calls: [{ id: 'tool-1', name: 'bash', arguments: '{"command":"ls -la"}' }] })
    await expect(runtime.proxyResult(owner.agent, output, 'tool-1', new AbortController().signal)).resolves.toEqual({ text: 'listed', isError: false })
    // The Host writes the proxied call itself; only the Grep call has plugin rows.
    expect(owner.events.filter(event => event.type === 'tool/call').map(event => (event.data as { callId: string }).callId)).toEqual(['tool-2'])

    // The step's calls are answered: nothing more is handled until the next step starts.
    query.push(result('done'))
    await new Promise(resolve => { setTimeout(resolve, 30) })
    expect((output as unknown as { queued(match: (event: ClaudeTurnStreamEvent) => boolean): boolean }).queued(event => event.type === 'complete')).toBe(false)
    owner.events.push(
      { type: 'step/end', data: { turn: 1, step: 1 }, seq: owner.events.length, time: Date.now() },
      { type: 'step/start', data: { turn: 1, step: 2 }, seq: owner.events.length + 1, time: Date.now() },
    )
    expect(runtime.continueTurn(owner.agent)).toBe(true)
    const rest: ClaudeTurnStreamEvent[] = []
    for (;;) {
      const next = await iterator.next()
      if (next.done === true) break
      rest.push(next.value)
    }
    expect(rest.at(-1)?.type).toBe('complete')
    const activities = (await projection(runtime)).activities
    expect(activities.filter(activity => activity.toolUseId === 'tool-1').map(activity => [activity.kind, activity.renderer, activity.step]))
      .toEqual([['tool-call', 'native', 1], ['tool-result', 'native', 1]])
    expect(activities.some(activity => activity.step === 2)).toBe(true)
    await runtime.dispose()
  })

  it('gives each step the size of its own request, also after a compaction inside the turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work for long', proxiedTools: new Set(['Bash']) })
    const query = transport.queries[0]!
    const request = (cached: number) => ({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'message_delta', usage: { input_tokens: 2, output_tokens: 40, cache_read_input_tokens: cached, cache_creation_input_tokens: 100 } },
    }) as unknown as SDKMessage
    const iterator = output[Symbol.asyncIterator]()
    const step = async (): Promise<ClaudeTurnStreamEvent[]> => {
      const seen: ClaudeTurnStreamEvent[] = []
      for (;;) {
        const next = await iterator.next()
        expect(next.done).toBe(false)
        seen.push(next.value)
        if (next.value.type === 'tool-calls') return seen
      }
    }
    const usageOf = (events: readonly ClaudeTurnStreamEvent[]) => events.filter(event => event.type === 'usage')
    query.push(init())
    query.push(assistantCall('msg-1', 'tool-1', 'Bash', { command: 'make' }))
    query.push(request(650_000))
    query.push(toolResultFor('tool-1', 'built'))
    expect(usageOf(await step())).toEqual([
      { type: 'usage', usage: { inputTokens: 2, outputTokens: 0, cacheReadTokens: 650_000, cacheCreationTokens: 100 } },
    ])
    await runtime.proxyResult(owner.agent, output, 'tool-1', new AbortController().signal)
    owner.events.push(
      { type: 'step/end', data: { turn: 1, step: 1 }, seq: owner.events.length, time: Date.now() },
      { type: 'step/start', data: { turn: 1, step: 2 }, seq: owner.events.length + 1, time: Date.now() },
    )
    expect(runtime.continueTurn(owner.agent)).toBe(true)
    query.push({ type: 'system', subtype: 'compact_boundary', compact_metadata: { trigger: 'auto', pre_tokens: 650_000 } } as unknown as SDKMessage)
    query.push(assistantCall('msg-2', 'tool-2', 'Bash', { command: 'make test' }))
    query.push(request(58_000))
    query.push(toolResultFor('tool-2', 'passed'))
    expect(usageOf(await step())).toEqual([
      { type: 'usage', usage: { inputTokens: 2, outputTokens: 0, cacheReadTokens: 58_000, cacheCreationTokens: 100 } },
    ])
    await runtime.dispose()
  })

  it('puts the size of its own request on each Host row, and no size from before a compaction', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'work for long' })
    const query = transport.queries[0]!
    const usage = (cached: number) => ({ input_tokens: 2, output_tokens: 1, cache_read_input_tokens: cached })
    const start = (cached?: number) => ({
      type: 'stream_event', parent_tool_use_id: null,
      event: { type: 'message_start', message: cached === undefined ? {} : { usage: usage(cached) } },
    }) as unknown as SDKMessage
    const end = (cached: number) => ({
      type: 'stream_event', parent_tool_use_id: null, event: { type: 'message_delta', usage: usage(cached) },
    }) as unknown as SDKMessage
    // The order of the CLI: start, call, end, result.
    const call = (id: string, cached: number, startsWith: number | undefined = cached) => {
      query.push(start(startsWith))
      query.push(assistantCall(`msg-${id}`, id, 'Bash', { command: 'make' }))
      query.push(end(cached))
      query.push(toolResultFor(id, 'done'))
    }
    query.push(init())
    call('tool-1', 600_000)
    call('tool-2', 650_000)
    query.push({ type: 'system', subtype: 'compact_boundary', compact_metadata: { trigger: 'auto', pre_tokens: 650_000 } } as unknown as SDKMessage)
    // A gateway that names no size at the start: the row carries none.
    query.push(start())
    query.push(assistantCall('msg-tool-3', 'tool-3', 'Bash', { command: 'make' }))
    query.push(end(58_000))
    query.push(toolResultFor('tool-3', 'done'))
    call('tool-4', 60_000)
    query.push(result('done'))
    for await (const _event of output) { /* drain */ }
    const sizes = owner.events
      .filter(event => event.type === 'assistant/message' && (event.data as { message?: { content?: { type: string }[] } }).message?.content?.some(block => block.type === 'tool-call'))
      .map(event => (event.data as { usage?: { cacheReadTokens?: number } }).usage?.cacheReadTokens)
    expect(sizes).toEqual([600_000, 650_000, undefined, 60_000])
    await runtime.dispose()
  })

  it('files a background subagent\'s later calls under the step of its Agent card', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'review it', proxiedTools: new Set(['Bash']) })
    const query = transport.queries[0]!
    query.push(init())
    query.push(assistantCall('msg-1', 'agent-1', 'Agent', { description: 'Review seat A', prompt: 'review', run_in_background: true }))
    query.push(toolResultFor('agent-1', 'launched'))
    query.push(assistantCall('msg-1', 'tool-1', 'Bash', { command: 'ls' }))
    query.push(toolResultFor('tool-1', 'listed'))
    const iterator = output[Symbol.asyncIterator]()
    for (;;) {
      const next = await iterator.next()
      expect(next.done).toBe(false)
      if (next.value.type === 'tool-calls') break
    }
    await runtime.proxyResult(owner.agent, output, 'tool-1', new AbortController().signal)
    owner.events.push(
      { type: 'step/end', data: { turn: 1, step: 1 }, seq: owner.events.length, time: Date.now() },
      { type: 'step/start', data: { turn: 1, step: 2 }, seq: owner.events.length + 1, time: Date.now() },
    )
    expect(runtime.continueTurn(owner.agent)).toBe(true)
    // The subagent works on while the lead is in step 2.
    query.push({ ...assistantCall('msg-sub', 'sub-1', 'Bash', { command: 'pnpm test' }), parent_tool_use_id: 'agent-1' } as SDKMessage)
    query.push({ ...toolResultFor('sub-1', 'passed'), parent_tool_use_id: 'agent-1' } as SDKMessage)
    query.push(result('done'))
    for (;;) {
      const next = await iterator.next()
      if (next.done === true) break
    }
    const activities = (await projection(runtime)).activities
    const agentCall = activities.find(activity => activity.toolUseId === 'agent-1' && activity.kind === 'tool-call')
    expect(agentCall?.step).toBe(1)
    const nested = activities.filter(activity => activity.parentToolUseId === 'agent-1')
    expect(nested.map(activity => [activity.phase, activity.step])).toEqual([['started', 1], ['completed', 1]])
    expect(nested.every(activity => activity.ordinal >= LATE_ORDINAL_BASE)).toBe(true)
    expect(new Set(nested.map(activity => activity.ordinal)).size).toBe(2)
    await runtime.dispose()
  })

  it('writes Host rows for every call when no tool is proxied', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around' })
    const query = transport.queries[0]!
    query.push(init())
    query.push(assistantCall('msg-1', 'tool-1', 'Bash', { command: 'ls -la' }))
    query.push(toolResultFor('tool-1', 'listed'))
    query.push(result('done'))
    const events = await collect(output)
    expect(events.some(event => event.type === 'tool-calls')).toBe(false)
    expect(owner.events.filter(event => event.type === 'tool/call').map(event => (event.data as { callId: string }).callId)).toEqual(['tool-1'])
    expect(runtime.continueTurn(owner.agent)).toBe(false)
    await runtime.dispose()
  })

  // Prose before a call that does not go through the DSH loop is logged at the
  // call; the rest of the step's prose is logged when the step ends.
  it.each([
    ['thinking stands between two texts', [
      delta('I will read the config.'),
      { type: 'assistant', message: { role: 'assistant', content: [{ type: 'thinking', thinking: 'Hmm.' }] } } as SDKMessage,
      delta('The flag is off.'),
      assistantCall('one', 'lookup', 'mcp__docs__lookup', {}),
      toolResultFor('lookup', 'ok'),
      assistantCall('two', 'list', 'Bash', { command: 'ls' }),
      toolResultFor('list', 'ok'),
    ], ['The flag is off.', 'I will read the config.']],
    ['a text stands between two calls of one response', [
      delta('Listing the files.'),
      assistantCall('one', 'list', 'Bash', { command: 'ls' }),
      delta('Also asking the docs.'),
      assistantCall('one', 'lookup', 'mcp__docs__lookup', {}),
      toolResultFor('list', 'ok'),
      toolResultFor('lookup', 'ok'),
    ], ['Also asking the docs.', 'Listing the files.']],
  ])('repeats no drawn prose after a restart when %s', async (_, stepOne, logged) => {
    const transport = factory()
    const { agent, events: log } = fakeAgent()
    const runtime = supervisor(transport.create, 4, 86_400_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const adapter = new ClaudeCodeAdapter(runtime, { currentInitiator: () => agent, get: () => agent }, {
      imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 100, mediaTypes: ['image/png'] },
      readImage: async () => { throw new Error('unexpected image') },
      fileHostPath: () => undefined,
    }, () => 'claude', undefined, async () => 'native', undefined, undefined, undefined, () => true)
    const proxy = proxyToolDefinitions((caller, callId, signal) => adapter.proxyResult(caller, callId, signal)).find(tool => tool.name === 'bash')!
    try {
      const messages: Message[] = [createUserMessage({ content: [{ type: 'text', text: 'inspect' }], source: { kind: 'user' } })]
      const step = (async () => {
        const chunks: StreamChunk[] = []
        for await (const chunk of adapter.stream({ provider: 'claude', model: 'default', messages, tools: [proxy] })) chunks.push(chunk)
        return chunks
      })()
      await vi.waitFor(() => expect(transport.queries).toHaveLength(1))
      const query = transport.queries[0]!
      query.push(init())
      await query.input[Symbol.asyncIterator]().next()
      for (const message of stepOne) query.push(message)
      // DSH logs the step's own message from the finished blocks, then starts
      // the next step. The Host stops before it draws the answer in it.
      const content = (await step).flatMap(chunk => chunk.type === 'block-end' ? [chunk.block] : [])
      const push = (type: string, data: object) => { log.push({ type, data: { turn: 1, ...data }, seq: log.length, time: log.length }) }
      push('assistant/message', { step: 1, stream: [{ type: 'chunk' }], message: { role: 'assistant', content, source: { provider: 'claude', model: 'default' } } })
      push('step/end', { step: 1 })
      push('step/start', { step: 2 })
      runtime.continueTurn(agent)
      query.push(delta('Final answer.'))
      const activities = await vi.waitFor(async () => {
        const rows = (await projection(runtime)).activities
        expect(rows.at(-1)?.text).toBe('Final answer.')
        return rows
      })
      push('turn/end', { reason: { kind: 'interrupted' } })

      const texts = (log as unknown as { type: string; data: { message: Message } }[])
        .flatMap(event => event.type === 'assistant/message' ? event.data.message.content : [])
        .flatMap(block => block.type === 'text' && block.text !== '' ? [block.text] : [])
      expect(texts).toEqual(logged)
      expect(paragraphs((await openPage(log as unknown as LogEvent[])).tail(activities))).toEqual(['Final answer.'])
    } finally {
      await runtime.dispose()
    }
  })
})

describe('Claude native steps: Host log', () => {
  type Row = { type: string; data: Record<string, unknown>; seq: number; surfaceOp?: string; sourceEventSeqs?: number[] }
  const T = 1_700_000_000_000
  const call = (messageId: string, id: string, name: string, input: unknown = {}) => ({
    type: 'assistant',
    message: { id: messageId, role: 'assistant', content: [{ type: 'tool_use', id, name, input }] },
  }) as SDKMessage
  const answer = (id: string, text: string) => ({
    type: 'user',
    message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: text }] },
    tool_use_result: text,
  }) as SDKMessage

  /** One Claude turn whose Bash calls run through the steps of a DSH loop. */
  const start = async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, undefined, 'native')
    Object.assign(configs.get(runtime)!, { nativeToolRows: () => ({ ok: true, reason: '' }) })
    const stop = new AbortController()
    const output = await runtime.runTurn({ agent: owner.agent, prompt: 'look around', proxiedTools: new Set(['Bash']), signal: stop.signal })
    const query = transport.queries[0]!
    const iterator = output[Symbol.asyncIterator]()
    const tail = (type: string, data: unknown, extra: object = {}) => {
      owner.events.push({ type, data, seq: owner.events.length, time: T, ...extra })
      return owner.events.length - 1
    }
    tail('user/message', { content: [{ type: 'text', text: 'look around' }], source: { kind: 'user' }, role: 'user', id: 'u1' }, { surfaceOp: 'append' })
    query.push(init())
    return {
      owner,
      runtime,
      query,
      stop: () => { stop.abort() },
      rows: (): Row[] => JSON.parse(JSON.stringify(owner.events.filter(event => !event.type.startsWith('plugin:')))),
      /** Read Claude's events up to the calls of one step, and write the rows
       *  of the loop for it: its message, the calls, the results, its end. */
      runStep: async (step: number, beforeEnd: () => void = () => undefined) => {
        for (;;) {
          const next = await iterator.next()
          if (next.done === true) throw new Error('the turn ended before the step')
          if (next.value.type !== 'tool-calls') continue
          const calls = next.value.calls
          tail('assistant/message', {
            turn: 1,
            step,
            message: JSON.parse(JSON.stringify(createAssistantMessage({
              content: calls.map(({ id, name, arguments: args }) => ({ type: 'tool-call', id: ToolCallId(id), name, arguments: args })),
              source: { provider: 'claude', model: 'default' },
            } as never))),
            stream: [],
          }, { surfaceOp: 'append' })
          const seqs = calls.map(({ id, name, arguments: args }) => tail('tool/call', { turn: 1, step, callId: id, name, arguments: args }))
          for (const [at, { id }] of calls.entries()) {
            const { text, isError } = await runtime.proxyResult(owner.agent, output, id, new AbortController().signal)
            tail('tool/result', {
              turn: 1,
              step,
              message: JSON.parse(JSON.stringify(createToolResultMessage({ callId: ToolCallId(id), content: [{ type: 'text', text }], isError }))),
            }, { surfaceOp: 'append', sourceEventSeqs: [seqs[at]!] })
          }
          beforeEnd()
          tail('step/end', { turn: 1, step })
          return
        }
      },
      startStep: (step: number) => {
        tail('step/start', { turn: 1, step })
        runtime.continueTurn(owner.agent)
      },
      /** Claude answers in the open step, and the turn ends. */
      finish: async (step: number) => {
        query.push(result('done'))
        while ((await iterator.next()).done !== true) { /* the rest of the turn */ }
        tail('assistant/message', {
          turn: 1,
          step,
          message: { role: 'assistant', source: { kind: 'model', provider: 'claude', model: 'default' }, id: 'answer', content: [{ type: 'text', text: 'done' }] },
          stream: [],
        }, { surfaceOp: 'append' })
        tail('step/end', { turn: 1, step })
        tail('turn/end', { turn: 1, reason: { kind: 'completed' } })
        await runtime.dispose()
      },
      /** The loop ends the turn after a Stop. */
      finishStopped: async () => {
        tail('turn/end', { turn: 1, reason: { kind: 'interrupted' } })
        await runtime.dispose()
      },
    }
  }

  /** Load the rows as the installed Host loads a session log. */
  const load = async (rows: readonly Row[]) => {
    const loader = (await hostLogLoader(HOST_ENTRY))!
    const restore = loader.createRestore({
      type: 'session', version: loader.currentVersion, id: 'session-00000000-0000-4000-8000-000000000002',
      createdAt: T, cwd: '/', isSeeded: false, delegationDepth: 0, agentPreset: 'claude',
    }, { recovery: 'strict', validation: 'transformed' })
    for (const row of rows) {
      const line = { ...row, time: T + row.seq }
      loader.admitRow(line)
      restore.decodeRow(line)
    }
    loader.assertRelationships(restore.finish())
  }
  const placed = (rows: readonly Row[], type: string) => rows
    .filter(row => row.type === type)
    .map(row => [row.data.step, row.data.callId ?? (row.data.message as { source: { callId: string } }).source.callId])

  // A step that holds both a proxied call (rows the loop writes) and a call
  // the plugin writes as rows must load through the installed Host.
  it.runIf(existsSync(HOST_ENTRY))('writes a mixed step that the installed Host loads', async () => {
    const turn = await start()
    turn.query.push(call('msg-1', 'tool-1', 'Bash', { command: 'ls' }))
    turn.query.push(call('msg-1', 'tool-2', 'Grep', { pattern: 'x' }))
    turn.query.push(answer('tool-1', 'listed'))
    turn.query.push(answer('tool-2', 'found'))
    await turn.runStep(1)
    turn.startStep(2)
    await turn.finish(2)
    const rows = turn.rows()
    await expect(load(rows)).resolves.toBeUndefined()
    expect(placed(rows, 'tool/call')).toEqual([[1, 'tool-2'], [1, 'tool-1']])
  })

  // Claude Code runs a tool while the response still streams: the result of
  // tool-1 comes before two more calls of the same response.
  it.runIf(existsSync(HOST_ENTRY))('writes a log that the installed Host loads when a result comes between the calls of a response', async () => {
    const turn = await start()
    turn.query.push(call('msg-1', 'tool-1', 'Bash'))
    turn.query.push(call('msg-1', 'tool-2', 'Bash'))
    turn.query.push(answer('tool-1', 'one'))
    turn.query.push(call('msg-1', 'tool-3', 'Bash'))
    turn.query.push(call('msg-1', 'tool-4', 'mcp__memory__read'))
    turn.query.push(answer('tool-2', 'two'))
    turn.query.push(answer('tool-4', 'four'))
    turn.query.push(answer('tool-3', 'three'))
    await turn.runStep(1)
    turn.startStep(2)
    await turn.runStep(2)
    turn.startStep(3)
    await turn.finish(3)
    const rows = turn.rows()
    await expect(load(rows)).resolves.toBeUndefined()
    expect(placed(rows, 'tool/result').sort()).toEqual([[1, 'tool-1'], [1, 'tool-2'], [1, 'tool-4'], [2, 'tool-3']])
  })

  it.runIf(existsSync(HOST_ENTRY))('writes no row after a step has ended, also when the next one starts late', async () => {
    const turn = await start()
    turn.query.push(call('msg-1', 'tool-1', 'Bash'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      turn.query.push(answer('tool-1', 'one'))
      await turn.runStep(1)
      await vi.advanceTimersByTimeAsync(STEP_GATE_TIMEOUT_MS)
    } finally {
      vi.useRealTimers()
    }
    turn.query.push(call('msg-2', 'tool-2', 'Grep', { pattern: 'x' }))
    turn.query.push(answer('tool-2', 'found'))
    await vi.waitFor(() => { expect(turn.query.queued(() => true)).toBe(false) })
    turn.startStep(2)
    await turn.finish(2)
    await expect(load(turn.rows())).resolves.toBeUndefined()
  })

  // Claude wrote prose after the step's calls went out. A Stop writes it as a
  // row, as long as the log still has the step open.
  it.runIf(existsSync(HOST_ENTRY)).each([
    ['before', [[1, 'Half of the answer.']]],
    ['after', []],
  ] as const)('keeps a log that the installed Host loads when a Stop comes just %s the end of the step', async (moment, prose) => {
    const turn = await start()
    turn.query.push(call('msg-1', 'tool-1', 'Bash'))
    turn.query.push(call('msg-1', 'tool-2', 'Bash'))
    turn.query.push(answer('tool-1', 'one'))
    turn.query.push({ type: 'assistant', message: { id: 'msg-1', role: 'assistant', content: [{ type: 'text', text: 'Half of the answer.' }] } } as SDKMessage)
    turn.query.push(answer('tool-2', 'two'))
    await turn.runStep(1, moment === 'before' ? turn.stop : undefined)
    if (moment === 'after') turn.stop()
    await turn.finishStopped()
    const rows = turn.rows()
    await expect(load(rows)).resolves.toBeUndefined()
    const written = rows.filter(row => row.type === 'assistant/message').flatMap(row => (row.data.message as Message).content
      .flatMap(block => block.type === 'text' ? [[row.data.step, block.text]] : []))
    expect(written).toEqual(prose)
  })
})

// What a turn sends is decided after admission, and an input counts as
// received only by the Claude conversation that got it (resume redesign).
describe('inputs a turn sends, bound to the Claude session that received them', () => {
  const inputs = (parts: Array<{ id: string; prompt: string }>) => ({
    parts,
    compose: (fresh: readonly { prompt: unknown }[]) => fresh.map(part => String(part.prompt)).join('\n\n'),
  })
  const reader = (query: FakeQuery) => query.input[Symbol.asyncIterator]()
  const DEPLOY = { id: 'd-1', prompt: 'deploy X' }
  const TRY = { id: 't-1', prompt: 'try again' }

  it('S12: sends only the inputs Claude does not have yet, and closes a turn whose inputs it has', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'm-1', prompt: 'old' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    expect((await input.next()).value?.message.content).toBe('old')
    query.push(init())
    query.push(result('done'))
    await collect(first)
    const second = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'm-1', prompt: 'old' }, { id: 'm-2', prompt: 'new' }]) })
    expect((await input.next()).value?.message.content).toBe('new')
    query.push(init())
    query.push(result('ok'))
    await collect(second)
    const third = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'm-2', prompt: 'new' }]) })
    expect(await collect(third)).toEqual([{ type: 'complete', text: ALREADY_SENT_TO_CLAUDE, visible: true }])
    expect(transport.queries).toHaveLength(1)
    await runtime.dispose()
  })

  it.each([
    ['the first prompt of a session', false],
    ['a later prompt', true],
  ] as const)('does not send %s again that was stopped before Claude had it and then rewound', async (_prompt, answeredBefore) => {
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    let stop: AbortController | undefined
    const sidecar = new HookedSidecar(root, activity => { if (activity.phase === 'started') stop?.abort() })
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, sidecar)
    if (answeredBefore) {
      const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'h-1', prompt: 'hi' }]) })
      transport.queries[0]!.push(init())
      transport.queries[0]!.push(result('hello'))
      await collect(first)
    }
    const events = owner.events as unknown as SessionEvent[]
    const log = (type: string, data: unknown) => { owner.events.push({ type, data, seq: owner.events.length, time: Date.now() }) }
    log('turn/end', { turn: 1, reason: { kind: 'completed' } })
    log('turn/start', { turn: 2 })
    log('step/start', { turn: 2, step: 1 })
    log('user/message', { id: DEPLOY.id })
    const deployed = events.at(-1)!.seq
    stop = new AbortController()
    await collect(await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]), signal: stop.signal })).catch(() => undefined)
    stop = undefined
    // What the rewind route does.
    await sidecar.writeRewind('dsh-session-1', planRewind((await sidecar.read('dsh-session-1')).rewind ?? EMPTY_REWIND_STATE, events, deployed)!, 2)
    await runtime.disposeSession('dsh-session-1', 'rewind reset')
    log('user/message', { id: 'd-2' })
    const again = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY, { id: 'd-2', prompt: 'deploy Y' }]) })
    const query = transport.queries.at(-1)!
    expect((await reader(query).next()).value?.message.content).toBe('deploy Y')
    query.push(init())
    query.push(result('ok'))
    await collect(again)
    await runtime.dispose()
  })

  it('S4: does not send a message steered into the running turn again as a new prompt', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'w-1', prompt: 'work' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    expect((await input.next()).value?.message.content).toBe('work')
    query.push(init())
    await vi.waitFor(() => { expect(runtime.canSteer('dsh-session-1')).toBe(true) })
    expect(runtime.deliverSteering('dsh-session-1', '[sentinel] watch-9 fired', ['s-1'])).toBe('delivered')
    expect((await input.next()).value?.message.content).toBe('[sentinel] watch-9 fired')
    query.push(result('done'))
    await collect(first)
    // The steered sentinel sits after the last answer: the next turn sees it again.
    const only = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 's-1', prompt: '[sentinel] watch-9 fired' }]) })
    expect(await collect(only)).toEqual([{ type: 'complete', text: ALREADY_SENT_TO_CLAUDE, visible: true }])
    const next = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 's-1', prompt: '[sentinel] watch-9 fired' }, { id: 'n-1', prompt: 'next' }]) })
    expect((await input.next()).value?.message.content).toBe('next')
    query.push(init())
    query.push(result('ok'))
    await collect(next)
    await runtime.dispose()
  })

  it('S8: sends a prompt again when the CLI died before it answered and before a session existed', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]) })
    const dead = transport.queries[0]!
    expect((await reader(dead).next()).value?.message.content).toBe('deploy X')
    dead.fail(new Error('process crashed'))
    await collect(first).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })

    const second = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY, TRY]) })
    expect(transport.queries).toHaveLength(2)
    const fresh = transport.queries[1]!
    expect(fresh.options.resume).toBeUndefined()
    expect((await reader(fresh).next()).value?.message.content).toBe('deploy X\n\ntry again')
    fresh.push(init())
    fresh.push(result('deployed'))
    await collect(second)
    await runtime.dispose()
  })

  it('S8: a retry of the same step after the CLI died sends the prompt again, not "already has this input"', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]) })
    const dead = transport.queries[0]!
    expect((await reader(dead).next()).value?.message.content).toBe('deploy X')
    dead.fail(new Error('process crashed'))
    await collect(first).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })

    const retry = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]) })
    const fresh = transport.queries[1]!
    expect((await reader(fresh).next()).value?.message.content).toBe('deploy X')
    fresh.push(init())
    fresh.push(result('deployed'))
    const events = await collect(retry)
    expect(events).not.toContainEqual(expect.objectContaining({ text: ALREADY_SENT_TO_CLAUDE }))
    await runtime.dispose()
  })

  it('S8: sends a prompt again into a resumed session when the CLI died before that turn started', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const hello = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'h-1', prompt: 'hi' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    await input.next()
    query.push(init())
    query.push(result('hello'))
    await collect(hello)
    // The binding exists now. The next prompt goes in, and the CLI dies
    // before it starts the turn (no init, no answer for it).
    const deploy = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]) })
    expect((await input.next()).value?.message.content).toBe('deploy X')
    query.fail(new Error('process crashed'))
    await collect(deploy).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })

    const again = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('deploy X\n\ntry again')
    resumed.push(init())
    resumed.push(result('deployed'))
    await collect(again)
    await runtime.dispose()
  })

  it('does not send a prompt again into the same resumed session once that session started its turn', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const deploy = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY]) })
    const query = transport.queries[0]!
    expect((await reader(query).next()).value?.message.content).toBe('deploy X')
    // The CLI started the turn for it (system/init of the turn), then died.
    query.push(init())
    query.push(delta('working'))
    query.fail(new Error('process crashed'))
    await collect(deploy).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })

    const next = await runtime.runTurn({ agent: owner.agent, inputs: inputs([DEPLOY, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('try again')
    resumed.push(init())
    resumed.push(result('ok'))
    await collect(next)
    await runtime.dispose()
  })
})

describe('pending ids are not promoted before the CLI acknowledges them', () => {
  const inputs = (parts: Array<{ id: string; prompt: string }>) => ({
    parts,
    compose: (fresh: readonly { prompt: unknown }[]) => fresh.map(part => String(part.prompt)).join('\n\n'),
  })
  const reader = (query: FakeQuery) => query.input[Symbol.asyncIterator]()
  const STEER = { id: 's-1', prompt: 'watch fired' }
  const NEXT = { id: 'n-1', prompt: 'next' }
  const TRY = { id: 't-1', prompt: 'try again' }

  /** One turn with a steered message the CLI never started (s-1 pending), then idle. */
  async function idleWithPendingSteer(runtime: ClaudeSupervisor, transport: ReturnType<typeof factory>, owner: ReturnType<typeof fakeAgent>) {
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'w-1', prompt: 'work' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    expect((await input.next()).value?.message.content).toBe('work')
    query.push(init())
    await vi.waitFor(() => { expect(runtime.canSteer('dsh-session-1')).toBe(true) })
    expect(runtime.deliverSteering('dsh-session-1', STEER.prompt, [STEER.id])).toBe('delivered')
    const steered = (await input.next()).value!
    expect(steered.message.content).toBe(STEER.prompt)
    query.push(result('done'))
    await collect(first)
    return { query, input, steerUuid: steered.uuid! }
  }

  it('M1 (line 2221): a pending id promoted by a later turn is sent again after the process dies', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const { query, input } = await idleWithPendingSteer(runtime, transport, owner)
    const second = await runtime.runTurn({ agent: owner.agent, inputs: inputs([STEER, NEXT]) })
    expect((await input.next()).value?.message.content).toBe('next')
    // The CLI dies before it starts either queued prompt (no init, no answer).
    query.fail(new Error('process crashed'))
    await collect(second).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })
    const third = await runtime.runTurn({ agent: owner.agent, inputs: inputs([STEER, NEXT, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('watch fired\n\nnext\n\ntry again')
    resumed.push(init())
    resumed.push(result('ok'))
    await collect(third)
    await runtime.dispose()
  })

  it('M1 (line 1979): a pending id promoted by a turn with nothing to send is sent again after the process dies', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const { query } = await idleWithPendingSteer(runtime, transport, owner)
    const only = await runtime.runTurn({ agent: owner.agent, inputs: inputs([STEER]) })
    expect(await collect(only)).toEqual([{ type: 'complete', text: ALREADY_SENT_TO_CLAUDE, visible: true }])
    query.fail(new Error('process crashed'))
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })
    const next = await runtime.runTurn({ agent: owner.agent, inputs: inputs([STEER, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('watch fired\n\ntry again')
    resumed.push(init())
    resumed.push(result('ok'))
    await collect(next)
    await runtime.dispose()
  })

  it('M2: a model switch that ends the process holding a pending id sends that id in the new process', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    await idleWithPendingSteer(runtime, transport, owner)
    const switched = await runtime.runTurn({ agent: owner.agent, model: 'other-model', inputs: inputs([STEER, NEXT]) })
    expect(transport.queries).toHaveLength(2)
    const rebuilt = transport.queries[1]!
    expect(rebuilt.options.resume).toBe('claude-session-1')
    expect((await reader(rebuilt).next()).value?.message.content).toBe('watch fired\n\nnext')
    rebuilt.push(init())
    rebuilt.push(result('ok'))
    await collect(switched)
    await runtime.dispose()
  })

  it('M3: a late system/init does not acknowledge the prompt of a turn opened while its binding write waited', async () => {
    class GatedBindingSidecar extends ClaudeSidecarRepository {
      gate: Promise<void> | undefined
      entered: (() => void) | undefined
      override async writeBinding(...args: Parameters<ClaudeSidecarRepository['writeBinding']>) {
        if (this.gate !== undefined) { this.entered?.(); await this.gate }
        return super.writeBinding(...args)
      }
    }
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new GatedBindingSidecar({ root })
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, sidecar)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'h-1', prompt: 'hi' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    await input.next()
    query.push(init())
    query.push(result('hello'))
    await collect(first)
    // The CLI starts a turn by itself; the pump waits on the binding write.
    let release!: () => void
    sidecar.gate = new Promise(resolve => { release = resolve })
    const entered = new Promise<void>(resolve => { sidecar.entered = resolve })
    query.push(init())
    await entered
    const second = await runtime.runTurn({ agent: owner.agent, inputs: inputs([NEXT]) })
    expect((await input.next()).value?.message.content).toBe('next')
    sidecar.gate = undefined
    release()
    await new Promise(resolve => setTimeout(resolve, 50))
    // The CLI dies before it starts the turn for "next".
    query.fail(new Error('process crashed'))
    await collect(second).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })
    const third = await runtime.runTurn({ agent: owner.agent, inputs: inputs([NEXT, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('next\n\ntry again')
    resumed.push(init())
    resumed.push(result('ok'))
    await collect(third)
    await runtime.dispose()
  })

  it('L1: a system/init queued behind a slow earlier frame does not acknowledge the prompt of a turn opened meanwhile', async () => {
    class GatedSuggestionSidecar extends ClaudeSidecarRepository {
      gate: Promise<void> | undefined
      entered: (() => void) | undefined
      override async writePromptSuggestion(...args: Parameters<ClaudeSidecarRepository['writePromptSuggestion']>) {
        // Only the pump's write of a guess waits; a turn's clear does not.
        if (this.gate !== undefined && args[1] !== undefined) { this.entered?.(); await this.gate }
        return super.writePromptSuggestion(...args)
      }
    }
    const root = join(tmpdir(), `dsh-claude-supervisor-${randomUUID()}`)
    sidecarRoots.push(root)
    const sidecar = new GatedSuggestionSidecar({ root })
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create, 4, 60_000, sidecar)
    const first = await runtime.runTurn({ agent: owner.agent, inputs: inputs([{ id: 'h-1', prompt: 'hi' }]) })
    const query = transport.queries[0]!
    const input = reader(query)
    await input.next()
    query.push(init())
    query.push(result('hello'))
    await collect(first)
    // The pump waits on the write of a prompt guess. The CLI has already
    // started a turn by itself: its system/init waits in the SDK iterator.
    let release!: () => void
    sidecar.gate = new Promise(resolve => { release = resolve })
    const entered = new Promise<void>(resolve => { sidecar.entered = resolve })
    query.push({ type: 'prompt_suggestion', suggestion: 'run the tests' } as unknown as SDKMessage)
    await entered
    query.push(init())
    const second = await runtime.runTurn({ agent: owner.agent, inputs: inputs([NEXT]) })
    expect((await input.next()).value?.message.content).toBe('next')
    sidecar.gate = undefined
    release()
    await vi.waitFor(() => { expect(query.queued(() => true)).toBe(false) })
    await new Promise(resolve => setTimeout(resolve, 50))
    // The CLI dies before it starts the turn for "next".
    query.fail(new Error('process crashed'))
    await collect(second).catch(() => undefined)
    await vi.waitFor(() => { expect(runtime.snapshots()).toHaveLength(0) })
    const third = await runtime.runTurn({ agent: owner.agent, inputs: inputs([NEXT, TRY]) })
    const resumed = transport.queries[1]!
    expect(resumed.options.resume).toBe('claude-session-1')
    expect((await reader(resumed).next()).value?.message.content).toBe('next\n\ntry again')
    resumed.push(init())
    resumed.push(result('ok'))
    await collect(third)
    await runtime.dispose()
  })

  it('L2: a pending id the CLI starts during a refused effort switch is not sent again into the same Claude session', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    const { query, steerUuid } = await idleWithPendingSteer(runtime, transport, owner)
    let refuse!: (error: Error) => void
    query.applyFlagSettings.mockImplementationOnce(() => new Promise((_resolve, reject) => { refuse = reject }))
    const switched = runtime.runTurn({ agent: owner.agent, thinkingMode: 'high', inputs: inputs([STEER, NEXT]) })
    await vi.waitFor(() => { expect(query.applyFlagSettings).toHaveBeenCalled() })
    // While the switch waits, the CLI starts the turn of the steered message:
    // its Claude session now holds it.
    query.push({ type: 'command_lifecycle', command_uuid: steerUuid, state: 'started', session_id: 'claude-session-1' } as unknown as SDKMessage)
    query.push({ type: 'prompt_suggestion', suggestion: 'marker' } as unknown as SDKMessage)
    await vi.waitFor(() => { expect(query.queued(() => true)).toBe(false) })
    await new Promise(resolve => setTimeout(resolve, 20))
    refuse(new Error('flag settings refused'))
    const turn = await switched
    expect(transport.queries).toHaveLength(2)
    const rebuilt = transport.queries[1]!
    expect(rebuilt.options.resume).toBe('claude-session-1')
    expect((await reader(rebuilt).next()).value?.message.content).toBe('next')
    rebuilt.push(init())
    rebuilt.push(result('ok'))
    await collect(turn)
    await runtime.dispose()
  })

  it('M2: a model switch with only a pending id to send sends it in the new process', async () => {
    const transport = factory()
    const owner = fakeAgent()
    const runtime = supervisor(transport.create)
    await idleWithPendingSteer(runtime, transport, owner)
    const switched = await runtime.runTurn({ agent: owner.agent, model: 'other-model', inputs: inputs([STEER]) })
    expect(transport.queries).toHaveLength(2)
    const rebuilt = transport.queries[1]!
    expect(rebuilt.options.resume).toBe('claude-session-1')
    expect((await reader(rebuilt).next()).value?.message.content).toBe('watch fired')
    rebuilt.push(init())
    rebuilt.push(result('ok'))
    await collect(switched)
    await runtime.dispose()
  })
})
