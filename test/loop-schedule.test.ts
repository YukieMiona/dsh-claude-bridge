import { randomUUID } from 'node:crypto'
import type { SavedLoop } from '../src/loop-store.ts'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CanUseTool, Options, Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { AsyncQueue } from '../src/async-queue.ts'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'
import { CLAUDE_METADATA_TIMEOUT_MS, ClaudeSupervisor, SCHEDULED_TURN_ALREADY_SHOWN, type ClaudeQueryFactory } from '../src/supervisor.ts'
import {
  LOOP_WAKEUP_GRACE_MS,
  holdsProcess,
  isLoopSentinel,
  rateLimitResetAt,
  resumePrompt,
  scheduledTurnLabel,
  scheduledWakeup,
  syncCrons,
} from '../src/loop-schedule.ts'
import { normalizeSdkMessage } from '../src/sdk-messages.ts'

class FakeQuery extends AsyncQueue<SDKMessage> {
  readonly sent: SDKUserMessage[] = []
  readonly interrupt = vi.fn(async () => ({ still_queued: [] }))
  readonly setPermissionMode = vi.fn(async () => undefined)
  readonly initializationResult = vi.fn(async () => ({
    commands: [], agents: [], output_style: 'default', available_output_styles: [], models: [], account: {},
  }))
  readonly supportedCommands = vi.fn(async () => [])
  readonly getContextUsage = vi.fn(async () => ({ rawMaxTokens: 200_000, maxTokens: 200_000, model: 'claude-test' }))

  constructor(input: AsyncIterable<SDKUserMessage>, readonly options: Options) {
    super()
    void (async () => { for await (const message of input) this.sent.push(message) })()
  }

  get sentText(): string[] {
    return this.sent.map(message => String(message.message.content))
  }
}

interface Followup { id: string; text: string }

const roots: string[] = []

function harness(idleTimeoutMs = 60_000, saves: Array<[string, SavedLoop | undefined]> = [], limitResetAt?: () => Promise<number | undefined>) {
  const queries: FakeQuery[] = []
  const create: ClaudeQueryFactory = ({ prompt, options }) => {
    const fake = new FakeQuery(prompt as AsyncIterable<SDKUserMessage>, options)
    queries.push(fake)
    return fake as unknown as Query
  }
  const events: Array<{ type: string; data: unknown; seq: number; time: number }> = [
    { type: 'turn/start', data: { turn: 1 }, seq: 0, time: 1 },
    { type: 'step/start', data: { turn: 1, step: 1 }, seq: 1, time: 2 },
  ]
  const followups: Followup[] = []
  const sources: unknown[] = []
  const state = { status: 'idle' as 'idle' | 'running' }
  const agent = {
    id: 'loop-session',
    get status() { return state.status },
    inbox: { remove: vi.fn((_id: string) => true) },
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
    followup: vi.fn((message: { id: string; source: unknown; content: Array<{ text: string }> }) => {
      sources.push(message.source)
      followups.push({ id: message.id, text: message.content[0]!.text })
    }),
  } as unknown as Agent
  const root = join(tmpdir(), `dsh-claude-loop-${randomUUID()}`)
  roots.push(root)
  const warnings: string[] = []
  const approvals: unknown[] = []
  const supervisor = new ClaudeSupervisor({
    runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
    approval: { request: async (request: unknown) => { approvals.push(request); return 'allowed-once' } },
    userQuestions: { ask: async () => ({ answers: [] }) },
    config: { locateExecutable: async () => '/local/claude', idleTimeoutMs, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
    queryFactory: create,
    sidecar: new ClaudeSidecarRepository({ root }),
    resolveAgent: id => (id === 'loop-session' ? agent : undefined),
    saveLoop: (sessionId, loop) => { saves.push([sessionId, loop]) },
    ...(limitResetAt === undefined ? {} : { limitResetAt }),
    logger: { warn: message => { warnings.push(message) } },
  })
  /** What DSH does with a follow-up: open a turn for that very message. */
  const answer = (followup: Followup, model = 'default') => supervisor.runTurn({ agent, prompt: followup.text, messageId: followup.id, model })
  return { supervisor, queries, agent, followups, sources, warnings, approvals, answer, events, state }
}

const init = () => ({ type: 'system', subtype: 'init', session_id: 'claude-1', claude_code_version: '2.1.318', cwd: '/workspace' }) as SDKMessage

const result = (text: string, extra: Record<string, unknown> = {}) => ({
  type: 'result', subtype: 'success', session_id: 'claude-1', result: text, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 }, ...extra,
}) as SDKMessage

const assistant = (text: string) => ({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } }) as SDKMessage

function scheduleWakeup(id: string, scheduledFor: number, prompt = '/loop check CI'): SDKMessage[] {
  return [
    {
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'ScheduleWakeup', input: { delaySeconds: 120, prompt, reason: 'waiting on CI' } }] },
    } as SDKMessage,
    {
      type: 'user',
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: 'scheduled' }] },
      tool_use_result: { scheduledFor, clampedDelaySeconds: 120, wasClamped: false },
    } as SDKMessage,
  ]
}

const wakeupStarted = (scheduledFor: number) => ({
  type: 'command_lifecycle', command_uuid: 'cli-command-1', state: 'started', wakeup_source: 'loop_wakeup', scheduled_for: scheduledFor, session_id: 'claude-1',
}) as unknown as SDKMessage

const rejected = (resetsAt: number, extra: Record<string, unknown> = {}) => ({
  type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt, ...extra }, session_id: 'claude-1',
}) as unknown as SDKMessage

async function drain(stream: AsyncIterable<unknown>): Promise<unknown[]> {
  const events: unknown[] = []
  for await (const event of stream) events.push(event)
  return events
}

/** Run a turn that schedules one wakeup, the way the CLI reports it. */
async function startLoop(h: ReturnType<typeof harness>, scheduledFor: number, opening = '/loop check CI', wakeupPrompt = '/loop check CI') {
  const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: opening, model: 'default' })
  const query = h.queries[0]!
  query.push(init())
  for (const message of scheduleWakeup('tool-wake-1', scheduledFor, wakeupPrompt)) query.push(message)
  query.push(result('Waiting for CI.', { user_message_uuid: query.sent[0]?.uuid }))
  await drain(stream)
  return query
}

/** The CLI's scheduler starts the wakeup; returns the follow-up the supervisor asked for. */
async function fireWakeup(h: ReturnType<typeof harness>, query: FakeQuery, scheduledFor: number, count = 1): Promise<Followup> {
  query.push(wakeupStarted(scheduledFor))
  await vi.waitFor(() => { expect(h.followups).toHaveLength(count) })
  return h.followups[count - 1]!
}

afterEach(async () => {
  vi.useRealTimers()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })))
})

describe('loop schedule helpers', () => {
  it('reads the CLI-reported fire time and recognises stop', () => {
    expect(scheduledWakeup({ delaySeconds: 30, prompt: '/loop x' }, { scheduledFor: 5_000 })).toEqual({ scheduledFor: 5_000, prompt: '/loop x' })
    expect(scheduledWakeup({ stop: true }, { stopped: true })).toBeNull()
    // Plain-text result: estimate from the clamped request delay.
    expect(scheduledWakeup({ delaySeconds: 10, prompt: 'p' }, 'scheduled', 0)).toMatchObject({ scheduledFor: 120_000 })
  })

  it('never resumes with a sentinel the fresh process would not understand', () => {
    expect(isLoopSentinel('<<autonomous-loop-dynamic>>')).toBe(true)
    expect(resumePrompt({ crons: new Map(), wakeup: { scheduledFor: 0, prompt: '<<autonomous-loop-dynamic>>' } })).toBeUndefined()
    expect(resumePrompt({ crons: new Map(), command: '/loop babysit', wakeup: { scheduledFor: 0, prompt: '<<autonomous-loop-dynamic>>' } })).toBe('/loop babysit')
  })

  it('labels scheduled turns without exposing sentinels or guessing which cron fired', () => {
    expect(scheduledTurnLabel({ scheduledFor: 0, prompt: '<<autonomous-loop-dynamic>>', reason: 'CI' }, undefined)).toBe('Scheduled wakeup: CI')
    expect(scheduledTurnLabel(undefined, 'check the deploy')).toBe('check the deploy')
    expect(scheduledTurnLabel(undefined, undefined)).toBe('Scheduled task')
  })

  it('holds the process only while its own wakeup is due or a cron is live', () => {
    const cron = (expiresAt: number) => ({ prompt: 'p', recurring: true, durable: false, expiresAt })
    expect(holdsProcess({ crons: new Map(), wakeup: { scheduledFor: 1_000, prompt: 'p' } }, 1_000 + LOOP_WAKEUP_GRACE_MS - 1)).toBe(true)
    expect(holdsProcess({ crons: new Map(), wakeup: { scheduledFor: 1_000, prompt: 'p' } }, 1_000 + LOOP_WAKEUP_GRACE_MS)).toBe(false)
    // A usage-limit restart is the plugin's, not any process's.
    expect(holdsProcess({ crons: new Map(), wakeup: { scheduledFor: 1_000, prompt: 'p', synthetic: true } }, 0)).toBe(false)
    expect(holdsProcess({ crons: new Map([['c1', cron(10)]]) }, 9)).toBe(true)
    expect(holdsProcess({ crons: new Map([['c1', cron(10)]]) }, 10)).toBe(false)
  })

  it('takes the quota reset only from a rejected rate_limit_event with no overage carrying requests', () => {
    expect(rateLimitResetAt({ status: 'rejected', resetsAt: 1_800 })).toBe(1_800_000)
    expect(rateLimitResetAt({ status: 'allowed_warning', resetsAt: 1_800 })).toBeUndefined()
    expect(rateLimitResetAt({ status: 'rejected', resetsAt: 1_800, isUsingOverage: true })).toBeUndefined()
    expect(rateLimitResetAt({ status: 'rejected', resetsAt: 1_800, overageStatus: 'allowed' })).toBeUndefined()
  })

  it('takes the reported job list as the truth, leaving the tracked wakeup to its own path', () => {
    const schedule = {
      crons: new Map([['gone', { prompt: 'old', recurring: true, durable: false, expiresAt: 5 }]]),
      wakeup: { scheduledFor: 1_000, prompt: '/loop check CI' },
    }
    syncCrons(schedule, [
      { id: 'c1', schedule: '*/3 * * * *', recurring: true, prompt: 'A test loop.' },
      { id: 'w1', schedule: '5 2 * * *', recurring: false, prompt: '/loop check CI' },
    ], 100)
    expect([...schedule.crons.keys()]).toEqual(['c1'])
    expect(schedule.crons.get('c1')).toMatchObject({ prompt: 'A test loop.', recurring: true })
    // Not a list: nothing is known, so nothing changes.
    syncCrons(schedule, undefined)
    expect(schedule.crons.size).toBe(1)
    syncCrons(schedule, [])
    expect(schedule.crons.size).toBe(0)
  })

  it('normalizes a scheduler-fired turn start apart from any other start', () => {
    expect(normalizeSdkMessage(wakeupStarted(42))).toEqual([{ kind: 'scheduled-turn', commandUuid: 'cli-command-1', source: 'loop_wakeup', scheduledFor: 42 }])
    // Which one this is (a sent prompt, or a turn the CLI began) is the supervisor's call.
    expect(normalizeSdkMessage({ type: 'command_lifecycle', command_uuid: 'u', state: 'started' } as unknown as SDKMessage))
      .toEqual([{ kind: 'command-started', commandUuid: 'u' }])
  })
})

describe('Claude Code /loop under the supervisor', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  })

  it('draws the turn the CLI scheduler fires into the DSH turn it asked for, sending nothing', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)
    expect(followup.text).toBe('/loop check CI')

    const stream = await h.answer(followup)
    query.push(init())
    query.push(assistant('CI is green.'))
    // A scheduler-fired turn's result names no user message.
    query.push(result('CI is green.'))
    const events = await drain(stream)

    expect(events).toContainEqual({ type: 'complete', text: 'CI is green.' })
    expect(query.sentText).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('draws a turn the CLI starts for another session into DSH, under the DSH session name', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    // Other Claude sessions find this one under the DSH session id.
    expect(query.options.extraArgs).toEqual({ name: 'loop-session', 'thinking-display': 'summarized' })
    query.push(init())
    query.push(result('hi', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(first)

    // Idle. Another session's message makes the CLI start a turn by itself.
    query.push({ type: 'command_lifecycle', command_uuid: 'peer-1', state: 'started', session_id: 'claude-1' } as unknown as SDKMessage)
    await vi.waitFor(() => { expect(h.followups).toHaveLength(1) })
    expect(h.followups[0]!.text).toMatch(/another Claude session/u)
    // Not `user`: DSH drew the label as a message of the owner.
    expect(h.sources).toEqual([{ kind: 'claude-turn' }])

    const stream = await h.answer(h.followups[0]!)
    query.push(init())
    query.push(assistant('received'))
    query.push(result('received', { origin: { kind: 'peer', from: 'uds:/tmp/cc-socks/1.sock' } }))
    const events = await drain(stream)
    expect(events).toContainEqual({ type: 'complete', text: 'received' })
    // Nothing was sent for it: the CLI was already running that turn.
    expect(query.sentText).toEqual(['hello'])
    await h.supervisor.dispose()
  })

  // Measured on CLI 2.1.337: a background task that ends after the turn
  // makes the CLI start a reaction turn with no command_lifecycle frame, only
  // a fresh init, and a result naming no prompt.
  it('draws the reaction to a background task that ended after the turn', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'start it in the background', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('started', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(first)

    query.push({ type: 'system', subtype: 'task_notification', task_id: 'b1', status: 'completed', summary: 'done', session_id: 'claude-1' } as unknown as SDKMessage)
    query.push(init())
    query.push(assistant('The background task finished.'))
    query.push(result('The background task finished.'))
    await vi.waitFor(() => { expect(h.followups).toHaveLength(1) })
    expect(h.followups[0]!.text).toMatch(/background task finished after the last turn/u)
    const events = await drain(await h.answer(h.followups[0]!))
    expect(events).toContainEqual({ type: 'complete', text: 'The background task finished.' })
    expect(query.sentText).toEqual(['start it in the background'])
    await h.supervisor.dispose()
  })

  it('ends the owner\'s turn when Claude folds its prompt into the task reaction', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'start it in the background', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('started', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(first)

    query.push(init())
    query.push(assistant('The background task finished.'))
    await vi.waitFor(() => { expect(h.followups).toHaveLength(1) })
    // The owner types while Claude reacts; the prompt takes the reaction over.
    const owner = await h.supervisor.runTurn({ agent: h.agent, prompt: 'and now this', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    // One result answers both and names no prompt, as the reaction has none.
    // Before: shown as progress, and the owner's turn never ended.
    query.push(result('The background task finished.', { user_message_uuids: [query.sent[1]!.uuid] }))
    expect((await drain(owner)).at(-1)).toEqual({ type: 'complete', text: 'The background task finished.' })
    expect(h.supervisor.snapshots()[0]!.state).toBe('idle')
    await h.supervisor.dispose()
  })

  it('opens no turn for the init of its own next prompt', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'one', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('1', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(first)
    const second = await h.supervisor.runTurn({ agent: h.agent, prompt: 'two', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    query.push(init())
    query.push(result('2', { user_message_uuid: query.sent[1]?.uuid }))
    expect(await drain(second)).toContainEqual({ type: 'complete', text: '2' })
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it('leaves the start of its own prompt alone', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push({ type: 'command_lifecycle', command_uuid: query.sent[0]?.uuid, state: 'started', session_id: 'claude-1' } as unknown as SDKMessage)
    query.push(result('hi', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)
    expect(h.followups).toHaveLength(0)
    await h.supervisor.dispose()
  })

  it('shows a sentinel wakeup by its reason and never sends the sentinel', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor, '/loop', '<<autonomous-loop-dynamic>>')
    const followup = await fireWakeup(h, query, scheduledFor)
    expect(followup.text).toBe('Scheduled wakeup: waiting on CI')
    const stream = await h.answer(followup)
    query.push(result('done'))
    await drain(stream)
    expect(query.sentText).toEqual(['/loop'])
    await h.supervisor.dispose()
  })

  it('closes a follow-up empty once its scheduled turn is gone, instead of re-running the loop', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)
    // DSH takes longer than the attach window to open the turn.
    await vi.advanceTimersByTimeAsync(121_000)
    query.push(result('ran unseen'))

    const events = await drain(await h.answer(followup))
    expect(events).toEqual([{ type: 'complete', text: SCHEDULED_TURN_ALREADY_SHOWN, visible: true }])
    expect(query.sentText).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('lets a user prompt that arrives first draw the scheduled turn, and closes the follow-up empty', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)

    const user = await h.supervisor.runTurn({ agent: h.agent, prompt: 'what is the weather', messageId: 'user-message', model: 'default' })
    await vi.waitFor(() => { expect(query.sentText).toEqual(['/loop check CI', 'what is the weather']) })
    query.push(result('CI is green.', { queued_turn_count: 1 }))
    query.push(result('Sunny.', { user_message_uuid: query.sent[1]!.uuid }))
    expect(await drain(user)).toContainEqual({ type: 'complete', text: 'Sunny.' })

    expect(await drain(await h.answer(followup))).toEqual([{ type: 'complete', text: SCHEDULED_TURN_ALREADY_SHOWN, visible: true }])
    expect(query.sentText).toEqual(['/loop check CI', 'what is the weather'])
    await h.supervisor.dispose()
  })

  it('S2: remembers the DSH messages a turn sent and the follow-ups it handled, so neither goes to Claude again', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', messageId: 'm-1', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    for (const message of scheduleWakeup('tool-wake-1', scheduledFor)) query.push(message)
    query.push(result('Waiting for CI.', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)
    expect(h.supervisor.wasSteered('loop-session', 'm-1')).toBe(true)

    const followup = await fireWakeup(h, query, scheduledFor)
    await vi.advanceTimersByTimeAsync(121_000)
    query.push(result('ran unseen'))
    expect(h.supervisor.wasSteered('loop-session', followup.id)).toBe(false)
    await drain(await h.answer(followup))
    expect(h.supervisor.wasSteered('loop-session', followup.id)).toBe(true)
    // The follow-up's label never reached Claude as input.
    expect(query.sentText).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('S1: takes back the queued follow-up when a user prompt draws the scheduled turn', async () => {
    // 2026-12-13: a reattach follow-up stayed queued after a user turn drew
    // the adoption, and later opened a turn with an empty answer.
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)

    const user = await h.supervisor.runTurn({ agent: h.agent, prompt: 'what is the weather', messageId: 'user-message', model: 'default' })
    await vi.waitFor(() => { expect(query.sentText).toEqual(['/loop check CI', 'what is the weather']) })
    expect(h.agent.inbox.remove).toHaveBeenCalledWith(followup.id)
    query.push(result('CI is green.', { queued_turn_count: 1 }))
    query.push(result('Sunny.', { user_message_uuid: query.sent[1]!.uuid }))
    await drain(user)
    await h.supervisor.dispose()
  })

  it('S1: asks for no follow-up while a DSH turn has started but not reached the supervisor yet', async () => {
    // 2026-12-13: the Host had started the sentinel's turn 175 ms before its
    // runTurn was admitted; the follow-up queued then became an empty turn.
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    h.events.push({ type: 'turn/end', data: { turn: 1 }, seq: h.events.length, time: Date.now() })
    h.events.push({ type: 'turn/start', data: { turn: 2 }, seq: h.events.length, time: Date.now() })
    h.state.status = 'running'
    query.push(wakeupStarted(scheduledFor))
    await vi.advanceTimersByTimeAsync(50)
    expect(h.followups).toHaveLength(0)

    h.events.push({ type: 'step/start', data: { turn: 2, step: 1 }, seq: h.events.length, time: Date.now() })
    const user = await h.supervisor.runTurn({ agent: h.agent, prompt: 'what is the weather', messageId: 'user-message', model: 'default' })
    await vi.waitFor(() => { expect(query.sentText).toEqual(['/loop check CI', 'what is the weather']) })
    query.push(result('CI is green.', { queued_turn_count: 1 }))
    query.push(result('Sunny.', { user_message_uuid: query.sent[1]!.uuid }))
    expect(await drain(user)).toContainEqual({ type: 'complete', text: 'Sunny.' })
    expect(h.followups).toHaveLength(0)
    await h.supervisor.dispose()
  })

  it('still asks for a follow-up while the DSH turn that already ran its Claude turn closes', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    // The Host has not ended turn 1 yet; its Claude turn is over.
    h.state.status = 'running'
    const followup = await fireWakeup(h, query, scheduledFor)
    expect(followup.text).toBe('/loop check CI')
    await h.supervisor.dispose()
  })

  it('never lets a scheduled run\'s result answer a turn that sent its own prompt', async () => {
    // Seen live: Stop was clicked as a cron fired. The CLI ran the cron first
    // and reported no queue behind it (the prompt was still in its submit
    // hooks), so the Stop turn closed on the cron's answer, the real answer
    // was dropped, and the next turn died on a result it did not recognise.
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)

    const stop = await h.supervisor.runTurn({ agent: h.agent, prompt: 'Stop the loop now.', messageId: 'user-stop', model: 'default' })
    await vi.waitFor(() => { expect(query.sentText).toEqual(['/loop check CI', 'Stop the loop now.']) })
    query.push(result('The loop ran again.'))
    await vi.advanceTimersByTimeAsync(50)
    query.push(result('The loop is stopped.', { user_message_uuid: query.sent[1]!.uuid }))
    expect(await drain(stop)).toContainEqual({ type: 'complete', text: 'The loop is stopped.' })
    await drain(await h.answer(followup))
    expect(h.supervisor.snapshots()).toHaveLength(1)
    await h.supervisor.dispose()
  })

  it('does not let a result that names no prompt answer a turn that sent one', async () => {
    // Seen live: a resumed process reported a background task the previous
    // process had left behind. That result closed the user's turn empty, and
    // the real answer arrived with no turn left to show it.
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'what happened?', model: 'default' })
    const query = h.queries[0]!
    query.push({ ...init() as object, capabilities: ['msg_lifecycle_v1'] } as SDKMessage)
    query.push(result('A background task was stopped.'))
    await vi.advanceTimersByTimeAsync(50)
    expect(h.supervisor.snapshots()[0]).toMatchObject({ state: 'running' })
    query.push(result('Here is what happened.', { user_message_uuid: query.sent[0]!.uuid }))
    expect(await drain(stream)).toContainEqual({ type: 'complete', text: 'Here is what happened.' })
    await h.supervisor.dispose()
  })

  it('still ends the turn when its prompt finishes without ever being named', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    query.push({ ...init() as object, capabilities: ['msg_lifecycle_v1'] } as SDKMessage)
    query.push(result('hi'))
    await vi.advanceTimersByTimeAsync(50)
    expect(h.supervisor.snapshots()[0]).toMatchObject({ state: 'running' })
    query.push({ type: 'command_lifecycle', command_uuid: query.sent[0]!.uuid, state: 'completed', session_id: 'claude-1' } as unknown as SDKMessage)
    const events = await drain(stream)
    expect(events.at(-1)).toMatchObject({ type: 'complete' })
    expect(h.supervisor.snapshots()[0]).toMatchObject({ state: 'idle' })
    await h.supervisor.dispose()
  })

  it('keeps the old rule for a CLI that does not name prompts', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('hi'))
    expect(await drain(stream)).toContainEqual({ type: 'complete', text: 'hi' })
    await h.supervisor.dispose()
  })

  it('absorbs the late answer to an earlier turn\'s prompt instead of ending the process', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'first', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    // The first turn is cut short by a result that names no prompt.
    query.push(result('unrelated'))
    await drain(first)

    const second = await h.supervisor.runTurn({ agent: h.agent, prompt: 'second', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    query.push(result('answer to first', { user_message_uuid: query.sent[0]!.uuid }))
    await vi.advanceTimersByTimeAsync(50)
    expect(h.supervisor.snapshots()).toHaveLength(1)
    query.push(result('answer to second', { user_message_uuid: query.sent[1]!.uuid }))
    expect(await drain(second)).toContainEqual({ type: 'complete', text: 'answer to second' })
    expect(h.warnings.some(warning => warning.includes('late result'))).toBe(true)
    await h.supervisor.dispose()
  })

  it('ends a turn whose prompt was folded into the answer to an earlier turn\'s prompt', async () => {
    const h = harness()
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: 'first', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    // The first turn is cut short while Claude Code is still working on it.
    query.push(result('unrelated'))
    await drain(first)

    const second = await h.supervisor.runTurn({ agent: h.agent, prompt: 'second', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    // One result answers both prompts and is named after the first.
    query.push(result('answer to both', {
      user_message_uuid: query.sent[0]!.uuid,
      user_message_uuids: [query.sent[0]!.uuid, query.sent[1]!.uuid],
    }))
    expect(await drain(second)).toContainEqual({ type: 'complete', text: 'answer to both' })
    await h.supervisor.dispose()
  })

  it('shows a /goal while Claude Code holds the session to it, and drops it when the turn is allowed to end', async () => {
    const h = harness()
    const turn = await h.supervisor.runTurn({ agent: h.agent, prompt: '/goal all tests pass', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    await vi.waitFor(() => { expect(query.sent).toHaveLength(1) })
    expect(h.supervisor.loopView('loop-session')).toMatchObject({ jobs: [], goal: { condition: 'all tests pass', rounds: 0 } })
    query.push({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Stop hook feedback:\n[all tests pass]: two still fail' }] } } as SDKMessage)
    await vi.waitFor(() => { expect(h.supervisor.loopView('loop-session')?.goal?.rounds).toBe(1) })
    query.push(result('done', { user_message_uuid: query.sent[0]!.uuid }))
    await drain(turn)
    expect(h.supervisor.loopView('loop-session')).toBeUndefined()
    await h.supervisor.dispose()
  })

  it('drops the goal when the user clears it, and ignores a bare /goal', async () => {
    const h = harness()
    const turn = await h.supervisor.runTurn({ agent: h.agent, prompt: '/goal ship it', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    await vi.waitFor(() => { expect(query.sent).toHaveLength(1) })
    query.push(result('interrupted', { subtype: 'error_during_execution', is_error: true, user_message_uuid: query.sent[0]!.uuid }))
    await drain(turn).catch(() => undefined)
    expect(h.supervisor.loopView('loop-session')?.goal?.condition).toBe('ship it')
    const status = await h.supervisor.runTurn({ agent: h.agent, prompt: '/goal', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    expect(h.supervisor.loopView('loop-session')?.goal?.condition).toBe('ship it')
    query.push(result('interrupted', { subtype: 'error_during_execution', is_error: true, user_message_uuid: query.sent[1]!.uuid }))
    await drain(status).catch(() => undefined)
    const clear = await h.supervisor.runTurn({ agent: h.agent, prompt: '/goal clear', model: 'default' })
    await vi.waitFor(() => { expect(query.sent).toHaveLength(3) })
    expect(h.supervisor.loopView('loop-session')).toBeUndefined()
    query.push(result('Goal cleared', { user_message_uuid: query.sent[2]!.uuid }))
    await drain(clear)
    await h.supervisor.dispose()
  })

  it('defers a model switch requested while a scheduled turn is being attached', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)
    const stream = await h.answer(followup, 'other-model')
    query.push(result('done'))
    await drain(stream)
    expect(h.queries).toHaveLength(1)
    expect(query.sentText).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('makes a permission request during the attach window wait for the turn instead of denying it', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const followup = await fireWakeup(h, query, scheduledFor)

    const canUseTool = query.options.canUseTool as CanUseTool
    let decision: unknown
    void canUseTool('Bash', { command: 'gh run list' }, { signal: new AbortController().signal, toolUseID: 'tool-bash' } as never)
      .then(value => { decision = value })
    await vi.advanceTimersByTimeAsync(10)
    expect(decision).toBeUndefined()

    const stream = await h.answer(followup)
    await vi.waitFor(() => { expect(decision).toMatchObject({ behavior: 'allow' }) })
    query.push(result('done'))
    await drain(stream)
    await h.supervisor.dispose()
  })

  it('saves a loop when it is scheduled, and keeps it on disk when the plugin unloads', async () => {
    const saves: Array<[string, SavedLoop | undefined]> = []
    const h = harness(60_000, saves)
    const scheduledFor = Date.now() + 120_000
    await startLoop(h, scheduledFor)
    expect(saves.at(-1)).toEqual(['loop-session', expect.objectContaining({ command: '/loop check CI', wakeup: expect.objectContaining({ scheduledFor }) })])
    const count = saves.length
    await h.supervisor.dispose()
    expect(saves).toHaveLength(count)
  })

  it('restarts a saved /loop after a Host restart once its wakeup is due', async () => {
    const h = harness()
    const scheduledFor = Date.now() - 1_000
    await h.supervisor.restoreLoops(new Map([['loop-session', { command: '/loop check CI', wakeup: { scheduledFor, prompt: '<<autonomous-loop-dynamic>>' }, crons: [] }]]), async () => h.agent)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(h.followups.map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('starts the process of a session whose crons were saved, and holds it', async () => {
    const h = harness(1_000)
    const cron = { prompt: 'A test loop.', recurring: true, durable: false, expiresAt: Date.now() + 3_600_000 }
    const restored = h.supervisor.restoreLoops(new Map([['loop-session', { crons: [['c1', cron]] }]]), async () => h.agent)
    await vi.waitFor(() => { expect(h.queries).toHaveLength(1) })
    h.queries[0]!.push(init())
    await restored
    await vi.advanceTimersByTimeAsync(60_000)
    expect(h.supervisor.snapshots()).toHaveLength(1)
    await h.supervisor.dispose()
  })

  it('says a saved loop was lost when its session cannot be opened', async () => {
    const h = harness()
    await h.supervisor.restoreLoops(new Map([['gone', { command: '/loop x', wakeup: { scheduledFor: Date.now(), prompt: '/loop x' }, crons: [] }]]), async () => undefined)
    expect(h.queries).toHaveLength(0)
    expect(h.warnings.some(warning => warning.includes('/loop in gone was lost'))).toBe(true)
    await h.supervisor.dispose()
  })

  it('keeps the process holding a pending wakeup past its idle timeout', async () => {
    const h = harness(1_000)
    const scheduledFor = Date.now() + 120_000
    await startLoop(h, scheduledFor)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(h.supervisor.snapshots()).toHaveLength(1)

    // Long overdue: the hold lapses and the process is ordinary idle again.
    await vi.advanceTimersByTimeAsync(120_000 + LOOP_WAKEUP_GRACE_MS)
    expect(h.supervisor.snapshots()).toHaveLength(0)
    await h.supervisor.dispose()
  })

  it('keeps a process that holds a schedule when an idle metadata request times out', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 600_000
    const query = await startLoop(h, scheduledFor)
    query.supportedCommands.mockImplementation(() => new Promise<never>(() => {}))

    const refresh = h.supervisor.supportedCommands(h.agent).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(CLAUDE_METADATA_TIMEOUT_MS + 1_000)
    expect(await refresh).toBeInstanceOf(Error)
    expect(h.supervisor.snapshots()).toHaveLength(1)
    expect(h.warnings.some(warning => warning.includes('holds a schedule'))).toBe(true)
    await h.supervisor.dispose()
  })

  it('still discards an idle process with nothing scheduled when a metadata request times out', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('hi', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)
    query.supportedCommands.mockImplementation(() => new Promise<never>(() => {}))

    const refresh = h.supervisor.supportedCommands(h.agent).catch((error: unknown) => error)
    await vi.advanceTimersByTimeAsync(CLAUDE_METADATA_TIMEOUT_MS + 1_000)
    await refresh
    expect(h.supervisor.snapshots()).toHaveLength(0)
    await h.supervisor.dispose()
  })

  it('learns from the Stop hook that a resumed process holds a job it never saw created', async () => {
    const h = harness(1_000)
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'hello', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    const stop = query.options.hooks!.Stop![0]!.hooks[0]!
    await stop({ hook_event_name: 'Stop', session_crons: [{ id: 'c1', schedule: '*/3 * * * *', recurring: true, prompt: 'A test loop.' }] } as never, undefined, { signal: new AbortController().signal })
    query.push(result('hi', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)

    // Held past the idle timeout, and the fire is labelled with the job's prompt.
    await vi.advanceTimersByTimeAsync(60_000)
    expect(h.supervisor.snapshots()).toHaveLength(1)
    query.push({ type: 'command_lifecycle', command_uuid: 'cli-cron', state: 'started', wakeup_source: 'schedule_wakeup', session_id: 'claude-1' } as unknown as SDKMessage)
    await vi.waitFor(() => { expect(h.followups.map(followup => followup.text)).toEqual(['A test loop.']) })
    await h.supervisor.dispose()
  })

  it('does not fire anything itself when the CLI wakes up on time', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    await vi.advanceTimersByTimeAsync(120_000)
    const followup = await fireWakeup(h, query, scheduledFor)
    const stream = await h.answer(followup)
    query.push(result('CI is green.'))
    await drain(stream)
    await vi.advanceTimersByTimeAsync(10 * LOOP_WAKEUP_GRACE_MS)
    expect(h.followups).toHaveLength(1)
    await h.supervisor.dispose()
  })

  it('restarts the loop with the typed /loop command when the process holding the wakeup died', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor, '/loop check CI', 'keep checking CI')
    query.close()
    await vi.advanceTimersByTimeAsync(100)
    expect(h.supervisor.snapshots()).toHaveLength(0)

    await vi.advanceTimersByTimeAsync(120_000 + LOOP_WAKEUP_GRACE_MS)
    expect(h.followups.map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('does not bring a loop back after the user stops it', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    const controller = new AbortController()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'look at this', model: 'default', signal: controller.signal })
    controller.abort()
    await drain(stream).catch(() => undefined)
    await vi.waitFor(() => { expect(query.interrupt).toHaveBeenCalled() })

    await vi.advanceTimersByTimeAsync(120_000 + 2 * LOOP_WAKEUP_GRACE_MS)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it('does not restart a finished loop when a later, unrelated wakeup is lost', async () => {
    const h = harness()
    // A /loop that ends without scheduling anything.
    const first = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('Nothing to watch.', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(first)

    // Later the model arms a sentinel wakeup, and its process dies.
    const scheduledFor = Date.now() + 120_000
    const later = await h.supervisor.runTurn({ agent: h.agent, prompt: 'keep an eye on it', model: 'default' })
    for (const message of scheduleWakeup('tool-wake-2', scheduledFor, '<<autonomous-loop-dynamic>>')) query.push(message)
    query.push(result('Watching.', { user_message_uuid: query.sent[1]?.uuid }))
    await drain(later)
    query.close()
    await vi.advanceTimersByTimeAsync(120_000 + 2 * LOOP_WAKEUP_GRACE_MS)

    expect(h.followups).toEqual([])
    expect(h.warnings.some(warning => warning.includes('no /loop command is known'))).toBe(true)
    await h.supervisor.dispose()
  })

  it('forgets the schedule when the session is disposed', async () => {
    const h = harness()
    const scheduledFor = Date.now() + 120_000
    await startLoop(h, scheduledFor)
    await h.supervisor.disposeSession('loop-session')
    await vi.advanceTimersByTimeAsync(120_000 + 2 * LOOP_WAKEUP_GRACE_MS)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it.each([
    ['an error', { is_error: true }],
    ['the reason blocking_limit', { terminal_reason: 'blocking_limit' }],
  ])('restarts a loop cut short by a usage limit with %s once the reported quota resets', async (_case, ending) => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    const query = h.queries[0]!
    const resetsAt = Math.floor(Date.now() / 1_000) + 3_600
    query.push(init())
    query.push(rejected(resetsAt))
    query.push(result("You've hit your limit", { ...ending, user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream).catch(() => undefined)

    await vi.advanceTimersByTimeAsync(3_600_000)
    expect(h.followups).toEqual([])
    await vi.advanceTimersByTimeAsync(61_000)
    expect(h.followups.map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('does not restart a loop that finished on its own even though a limit was reported', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(rejected(Math.floor(Date.now() / 1_000) + 3_600))
    query.push(result('All done; ending the loop.', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)
    await vi.advanceTimersByTimeAsync(2 * 3_600_000)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  /** A /loop turn that the gateway refused, up to the question for the time
   *  at which its usage window starts again. Each refused turn asks once, and
   *  `answer` ends the oldest open question. `before` is what Claude Code
   *  sends ahead of the refusal. */
  async function refusedLoop(before: readonly SDKMessage[] = []) {
    const questions: Array<(resetAt: number | undefined) => void> = []
    const limitResetAt = vi.fn(() => new Promise<number | undefined>(resolve => { questions.push(resolve) }))
    const saves: Array<[string, SavedLoop | undefined]> = []
    const h = harness(60_000, saves, limitResetAt)
    const refuse = async (stream: AsyncIterable<unknown>): Promise<boolean | undefined> => {
      const asked = limitResetAt.mock.calls.length
      let open: boolean | undefined
      h.queries[0]!.push(result('HTTP 429 rate limit exceeded', { subtype: 'error_during_execution', is_error: true, user_message_uuid: h.queries[0]!.sent.at(-1)?.uuid }))
      await drain(stream).catch(() => { open = h.supervisor.isBusy('loop-session') || h.supervisor.canSteer('loop-session') })
      await vi.waitFor(() => { expect(limitResetAt).toHaveBeenCalledTimes(asked + 1) })
      return open
    }
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    await vi.waitFor(() => { expect(query.sent).toHaveLength(1) })
    for (const message of before) query.push(message)
    const openAtTheEnd = await refuse(stream)
    return { ...h, query, saves, openAtTheEnd, refuse, answer: (resetAt: number | undefined) => { questions.shift()!(resetAt) } }
  }

  it('ends a turn that the gateway refused at once, and restarts its loop at the reset time', async () => {
    // The turn stayed open until the gateway had answered. DSH could not open
    // the next one, and a message sent then went to a Claude turn that had
    // ended already.
    const h = await refusedLoop()
    expect(h.openAtTheEnd).toBe(false)
    h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(3_500_000)
    expect(h.followups).toEqual([])
    await vi.advanceTimersByTimeAsync(400_000)
    expect(h.followups.map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it.each([
    ['the same loop', '/loop check CI'],
    ['another loop', '/loop check the deploy'],
  ])('leaves %s that was started meanwhile to its own turn', async (_case, prompt) => {
    const h = await refusedLoop()
    const next = await h.supervisor.runTurn({ agent: h.agent, prompt, model: 'default' })
    await vi.waitFor(() => { expect(h.query.sent).toHaveLength(2) })
    // No reset time: the refused loop is over, and the new one is not.
    h.answer(undefined)
    await vi.advanceTimersByTimeAsync(1_000)
    const resetsAt = Math.floor(Date.now() / 1_000) + 3_600
    h.query.push(rejected(resetsAt))
    h.query.push(result("You've hit your limit", { subtype: 'error_during_execution', is_error: true, user_message_uuid: h.query.sent[1]?.uuid }))
    await drain(next).catch(() => undefined)
    await vi.advanceTimersByTimeAsync(3_700_000)
    expect(h.followups.map(followup => followup.text)).toEqual([prompt])
    await h.supervisor.dispose()
  })

  it('goes by the last of two refused turns, whichever answer comes first', async () => {
    const h = await refusedLoop()
    const next = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    await vi.waitFor(() => { expect(h.query.sent).toHaveLength(2) })
    await h.refuse(next)
    h.answer(undefined)
    await vi.advanceTimersByTimeAsync(1_000)
    h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(3_700_000)
    expect(h.followups.map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it.each(['while the new one starts', 'before the new one starts'])('plans no restart for a loop that a finished new one replaced, with the answer %s', async when => {
    const h = await refusedLoop()
    const answer = () => { h.answer(Date.now() + 3_600_000) }
    if (when === 'before the new one starts') {
      answer()
      await vi.advanceTimersByTimeAsync(1_000)
    }
    const starting = h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check the deploy', model: 'default' })
    if (when === 'while the new one starts') answer()
    const next = await starting
    await vi.waitFor(() => { expect(h.query.sent).toHaveLength(2) })
    h.query.push(result('The deploy is done; ending the loop.', { user_message_uuid: h.query.sent[1]?.uuid }))
    await drain(next)
    await vi.advanceTimersByTimeAsync(2 * 3_600_000)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it('leaves the loop to a wakeup that fired before the gateway answered', async () => {
    const scheduledFor = Date.now() + 1_000
    const h = await refusedLoop(scheduleWakeup('tool-wake-1', scheduledFor))
    await vi.advanceTimersByTimeAsync(1_000)
    h.query.push(wakeupStarted(scheduledFor))
    await vi.waitFor(() => { expect(h.followups).toHaveLength(1) })
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: h.followups[0]!.text, messageId: h.followups[0]!.id, model: 'default' })
    h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(1_000)
    h.query.push(result('CI is green; ending the loop.'))
    await drain(stream)
    await vi.advanceTimersByTimeAsync(2 * 3_600_000)
    expect(h.followups).toHaveLength(1)
    await h.supervisor.dispose()
  })

  it('keeps a loop stopped that Claude stopped before the gateway answered', async () => {
    const h = await refusedLoop()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: 'stop the loop', model: 'default' })
    await vi.waitFor(() => { expect(h.query.sent).toHaveLength(2) })
    const saved = h.saves.length
    h.query.push({
      type: 'assistant',
      message: { role: 'assistant', content: [{ type: 'tool_use', id: 'tool-stop', name: 'ScheduleWakeup', input: { stop: true } }] },
    } as SDKMessage)
    h.query.push({
      type: 'user',
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tool-stop', content: 'stopped' }] },
      tool_use_result: { stopped: true },
    } as SDKMessage)
    await vi.waitFor(() => { expect(h.saves.length).toBeGreaterThan(saved) })
    h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(1_000)
    h.query.push(result('Stopped.', { user_message_uuid: h.query.sent[1]?.uuid }))
    await drain(stream)
    await vi.advanceTimersByTimeAsync(2 * 3_600_000)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it.each(['during', 'after'])('restarts a refused loop when the answer comes %s the reaction to a background task', async when => {
    // The reaction is a turn of its own. With the answer behind it, it ended
    // the loop, and the restart was lost.
    const h = await refusedLoop()
    h.query.push({ type: 'system', subtype: 'task_notification', task_id: 'b1', status: 'completed', summary: 'done', session_id: 'claude-1' } as unknown as SDKMessage)
    h.query.push(init())
    await vi.waitFor(() => { expect(h.followups).toHaveLength(1) })
    const reaction = await h.supervisor.runTurn({ agent: h.agent, prompt: h.followups[0]!.text, messageId: h.followups[0]!.id, model: 'default' })
    if (when === 'during') {
      h.answer(Date.now() + 3_600_000)
      await vi.advanceTimersByTimeAsync(1_000)
    }
    h.query.push(assistant('The background task finished.'))
    h.query.push(result('The background task finished.'))
    await drain(reaction)
    await vi.waitFor(() => { expect(h.supervisor.isBusy('loop-session')).toBe(false) })
    if (when === 'after') h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(3_700_000)
    expect(h.followups.slice(1).map(followup => followup.text)).toEqual(['/loop check CI'])
    await h.supervisor.dispose()
  })

  it('starts nothing when the session was reset before the gateway answered', async () => {
    const h = await refusedLoop()
    await h.supervisor.disposeSession('loop-session')
    h.answer(Date.now() + 3_600_000)
    await vi.advanceTimersByTimeAsync(2 * 3_600_000)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it('does not treat assistant prose about rate limits as a usage limit', async () => {
    const h = harness()
    const stream = await h.supervisor.runTurn({ agent: h.agent, prompt: '/loop check CI', model: 'default' })
    const query = h.queries[0]!
    query.push(init())
    query.push(result('The API returned 429 Too Many Requests; rate limit exceeded, retry in 5 minutes.', { user_message_uuid: query.sent[0]?.uuid }))
    await drain(stream)
    await vi.advanceTimersByTimeAsync(24 * 3_600_000)
    expect(h.followups).toEqual([])
    await h.supervisor.dispose()
  })

  it('records a wakeup scheduled by a turn no DSH turn draws, and protects that process', async () => {
    const h = harness(1_000)
    const scheduledFor = Date.now() + 120_000
    const query = await startLoop(h, scheduledFor)
    await fireWakeup(h, query, scheduledFor)
    // Nobody answers the follow-up; the CLI runs the turn anyway and reschedules.
    await vi.advanceTimersByTimeAsync(121_000)
    const next = Date.now() + 600_000
    for (const message of scheduleWakeup('tool-wake-3', next)) query.push(message)
    query.push(result('Checked; again in 10 minutes.'))
    await vi.advanceTimersByTimeAsync(300_000)
    expect(h.supervisor.snapshots()).toHaveLength(1)
    await h.supervisor.dispose()
  })
})
