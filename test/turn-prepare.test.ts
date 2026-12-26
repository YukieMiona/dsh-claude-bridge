import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Options, Query, SDKMessage, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import { AsyncQueue } from '../src/async-queue.ts'
import { turnInputs } from '../src/prompt-sources.ts'
import { mountClaudeSteering } from '../src/steering.ts'
import { ClaudeSupervisor, type ClaudeQueryFactory, type ClaudeTurnStreamEvent } from '../src/supervisor.ts'
import { WorkflowTranscripts } from '../src/workflow-transcripts.ts'
import { HeldSidecar } from './fixtures/held-sidecar.ts'
import { HostProcess, pageMessage, textOf } from './fixtures/host-queue.ts'

const STOP = { kind: 'user' }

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

  /** What Claude reads, in its order. */
  get read(): string[] {
    return this.sent.map(message => String(message.message.content))
  }
}

const init = () => ({
  type: 'system', subtype: 'init', session_id: 'claude-1', claude_code_version: '2.1.337', cwd: '/workspace', capabilities: ['msg_lifecycle_v1'],
}) as unknown as SDKMessage
const result = (text: string, promptUuid?: string) => ({
  type: 'result', subtype: 'success', session_id: 'claude-1', result: text, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 },
  ...(promptUuid === undefined ? {} : { user_message_uuid: promptUuid }),
}) as unknown as SDKMessage
const wakeupStarted = () => ({
  type: 'command_lifecycle', command_uuid: randomUUID(), state: 'started', wakeup_source: 'loop_wakeup', scheduled_for: Date.now(), session_id: 'claude-1',
}) as unknown as SDKMessage
const taskStarted = () => ({
  type: 'system', subtype: 'task_started', session_id: 'claude-1', task_id: 'task-1', tool_use_id: 'tool-1', task_type: 'local_bash', description: 'long build',
}) as unknown as SDKMessage
const taskEnded = () => ({
  type: 'system', subtype: 'task_notification', session_id: 'claude-1', task_id: 'task-1', tool_use_id: 'tool-1', status: 'completed', summary: 'built', output_file: '',
}) as unknown as SDKMessage

const roots: string[] = []
const supervisors: ClaudeSupervisor[] = []

afterEach(async () => {
  await Promise.all(supervisors.splice(0).map(supervisor => supervisor.dispose()))
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })))
})

/** One DSH session on the plugin, with the steering bridge mounted. The same
 *  `root` again is the next Host process. */
function open(root = join(tmpdir(), `dsh-claude-prepare-${randomUUID()}`)) {
  if (!roots.includes(root)) roots.push(root)
  const queries: FakeQuery[] = []
  const create: ClaudeQueryFactory = ({ prompt, options }) => {
    const query = new FakeQuery(prompt as AsyncIterable<SDKUserMessage>, options)
    queries.push(query)
    return query as unknown as Query
  }
  const sidecar = new HeldSidecar({ root })
  const host = new HostProcess([], {
    agent: { id: 'session-1', ctx: { tools: { register: () => () => undefined } } } as unknown as Agent,
  }).open()
  const supervisor = new ClaudeSupervisor({
    runtime: { spawn: () => { throw new Error('fake query must not spawn') } },
    approval: { request: async () => 'rejected' },
    userQuestions: { ask: async () => ({ answers: [] }) },
    config: { locateExecutable: async () => '/local/claude', idleTimeoutMs: 60_000, maxProcesses: 4, defaultModel: 'default', renderMode: 'plugin' },
    queryFactory: create,
    sidecar,
    workflowTranscripts: new WorkflowTranscripts(join(root, 'claude-config')),
    resolveAgent: () => host.agent,
  })
  supervisors.push(supervisor)
  mountClaudeSteering(
    host.ctx,
    supervisor,
    { imageLimits: { maxImagesPerMessage: 4, maxImageBytes: 1_000, maxTotalImageBytes: 4_000 }, readImage: vi.fn(), fileHostPath: vi.fn() } as never,
    () => false,
    message => { throw new Error(message) },
  )

  /** DSH takes the first queued message for a turn, as its driver does. */
  const startTurn = () => {
    const message = host.startTurn()!
    const stop = new AbortController()
    const output = supervisor.runTurn({ agent: host.agent, prompt: textOf(message)!, messageId: message.id as string, model: 'default', signal: stop.signal })
    return { message, stop, events: drain(output) }
  }
  const send = (text: string) => {
    host.agent.followup(pageMessage(text))
    return startTurn()
  }
  const steer = (text: string): UserMessage => {
    const message = pageMessage(text)
    host.agent.inbox.append('next-step', message)
    return message
  }
  /** A first turn that ends, so that Claude is up and idle. `background`: it
   *  leaves a command running in the background. */
  const idleClaude = async (background = false): Promise<FakeQuery> => {
    const turn = send('first')
    await vi.waitFor(() => { expect(queries[0]?.sent).toHaveLength(1) })
    const query = queries[0]!
    query.push(init())
    if (background) query.push(taskStarted())
    query.push(result('done', query.sent[0]!.uuid))
    expect(await turn.events).toBe('completed: done')
    host.endTurn()
    return query
  }
  return { root, host, supervisor, sidecar, queries, startTurn, send, steer, idleClaude }
}

/** How a turn ended, with its closing text. */
async function drain(output: Promise<AsyncIterable<ClaudeTurnStreamEvent>>): Promise<string> {
  let text = ''
  try {
    for await (const event of await output) if (event.type === 'complete') text = event.text
    return `completed: ${text}`
  } catch (error) {
    return (error as Error).name === 'AbortError' ? 'stopped' : `failed: ${(error as Error).message}`
  }
}

/** Every message Claude wrote so far has been read by the plugin. */
const allRead = (query: FakeQuery) => vi.waitFor(() => { expect(query.queued(() => true)).toBe(false) })
const settle = (ms = 100) => new Promise(resolve => { setTimeout(resolve, ms) })

describe('a turn whose prompt has not reached Claude yet', () => {
  it('gives Claude a message steered meanwhile after the prompt of the turn', async () => {
    const session = open()
    const query = await session.idleClaude()
    const held = session.sidecar.hold()
    const turn = session.send('rename the folder')
    await held.reached
    session.steer('and then delete the old one')
    await settle()
    expect(query.read).toEqual(['first'])
    held.release()
    await vi.waitFor(() => { expect(query.read).toEqual(['first', 'rename the folder', 'and then delete the old one']) })
    expect(session.host.agent.inbox.nextStep).toEqual([])
    query.push(init())
    query.push({ ...result('both done', query.sent[1]!.uuid) as object, user_message_uuids: [query.sent[1]!.uuid, query.sent[2]!.uuid] } as unknown as SDKMessage)
    expect(await turn.events).toBe('completed: both done')
  })

  it('gives Claude a message steered while its process starts after the prompt of the turn', async () => {
    const session = open()
    const held = session.sidecar.hold()
    const turn = session.send('rename the folder')
    session.steer('and then delete the old one')
    await held.reached
    held.release()
    await vi.waitFor(() => { expect(session.queries[0]?.read).toEqual(['rename the folder', 'and then delete the old one']) })
    turn.stop.abort(STOP)
    expect(await turn.events).toBe('stopped')
  })

  it('sends neither message after a Stop, and leaves the steered one in the queue', async () => {
    const session = open()
    const query = await session.idleClaude()
    const held = session.sidecar.hold()
    const turn = session.send('rename the folder')
    await held.reached
    session.steer('and then delete the old one')
    turn.stop.abort(STOP)
    held.release()
    expect(await turn.events).toBe('stopped')
    await settle()
    expect(query.read).toEqual(['first'])
    expect(session.host.agent.inbox.nextStep.map(textOf)).toEqual(['and then delete the old one'])
    // Claude had nothing to do, so its process stays for the next message.
    expect(query.interrupt).not.toHaveBeenCalled()
    expect(session.supervisor.snapshots().map(item => item.state)).toEqual(['idle'])
  })

  it('stops the scheduled turn that Claude runs', async () => {
    const session = open()
    const query = await session.idleClaude()
    query.push(wakeupStarted())
    await vi.waitFor(() => { expect(session.host.waiting).toHaveLength(1) })
    const held = session.sidecar.hold()
    const turn = session.startTurn()
    await held.reached
    turn.stop.abort(STOP)
    held.release()
    expect(await turn.events).toBe('stopped')
    await vi.waitFor(() => { expect(query.interrupt).toHaveBeenCalledOnce() })
    // The process ends with the work, as after a Stop of any other turn.
    await vi.waitFor(() => { expect(session.supervisor.snapshots()).toEqual([]) })
  })

  it('stops the scheduled turn and sends no prompt when a prompt was about to draw it', async () => {
    const session = open()
    const query = await session.idleClaude()
    query.push(wakeupStarted())
    await vi.waitFor(() => { expect(session.host.waiting).toHaveLength(1) })
    session.host.agent.inbox.splice('next-turn', 0, 0, [pageMessage('rename the folder')])
    const held = session.sidecar.hold()
    const turn = session.startTurn()
    await held.reached
    turn.stop.abort(STOP)
    held.release()
    expect(await turn.events).toBe('stopped')
    await vi.waitFor(() => { expect(query.interrupt).toHaveBeenCalledOnce() })
    expect(query.read).toEqual(['first'])
  })

  it.each([
    ['a scheduled turn', false, (query: FakeQuery) => { query.push(wakeupStarted()) }],
    ['a reaction to a background task', true, (query: FakeQuery) => { query.push(taskEnded()); query.push(init()) }],
  ] as const)('stops %s that Claude starts meanwhile', async (_name, background, start) => {
    const session = open()
    const query = await session.idleClaude(background)
    const held = session.sidecar.hold()
    const turn = session.send('rename the folder')
    await held.reached
    start(query)
    await allRead(query)
    await settle()
    turn.stop.abort(STOP)
    held.release()
    expect(await turn.events).toBe('stopped')
    await vi.waitFor(() => { expect(query.interrupt).toHaveBeenCalledOnce() })
    expect(query.read).toEqual(['first'])
  })

  it('does not end on the result of a turn that Claude ran by itself meanwhile', async () => {
    const session = open()
    const query = await session.idleClaude()
    const held = session.sidecar.hold()
    const turn = session.send('rename the folder')
    await held.reached
    query.push(wakeupStarted())
    query.push(result('nothing new on the build'))
    await allRead(query)
    await settle()
    held.release()
    await vi.waitFor(() => { expect(query.read).toEqual(['first', 'rename the folder']) })
    query.push(init())
    query.push(result('renamed', query.sent[1]!.uuid))
    expect(await turn.events).toBe('completed: renamed')
  })
})

describe('a Stop while a background command runs', () => {
  it.each([
    ['the start of the turn', () => init()],
    ['the result of the stopped turn', (promptUuid: string) => result('stopped', promptUuid)],
  ] as const)('keeps the process when %s arrives during the interrupt', async (_name, message) => {
    const session = open()
    const query = await session.idleClaude(true)
    const turn = session.send('rename the folder')
    await vi.waitFor(() => { expect(query.sent).toHaveLength(2) })
    query.interrupt.mockImplementation(async () => {
      query.push(message(query.sent[1]!.uuid!))
      await allRead(query)
      await settle()
      return { still_queued: [] }
    })
    turn.stop.abort(STOP)
    expect(await turn.events).toBe('stopped')
    session.host.endTurn({ kind: 'aborted', reason: STOP })
    const next = session.send('go on')
    await vi.waitFor(() => { expect(session.queries.flatMap(item => item.read)).toContain('go on') })
    // The same process: a new one would have lost the background command.
    expect(session.queries).toHaveLength(1)
    query.push(result('went on', query.sent[2]!.uuid))
    expect(await next.events).toBe('completed: went on')
  })
})

describe('a restart that leaves no keeper record, with no answer in view', () => {
  const started = (promptUuid: string) => ({
    type: 'command_lifecycle', command_uuid: promptUuid, state: 'started', session_id: 'claude-1',
  }) as unknown as SDKMessage
  const failed = (promptUuid: string) => ({
    type: 'result', subtype: 'error_during_execution', is_error: true, session_id: 'claude-1', errors: ['API Error 429 rate limit'],
    total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 }, user_message_uuid: promptUuid,
  }) as unknown as SDKMessage
  const resumeNotice = () => ({
    id: randomUUID(), role: 'user', content: [{ type: 'text', text: 'the Host restarted' }], source: { kind: 'session-auto-resume' },
  }) as unknown as UserMessage

  /** One turn as the adapter asks for it: every message after the last answer. */
  const run = (session: ReturnType<typeof open>, view: UserMessage[]) => {
    session.host.agent.followup(view.at(-1)!)
    session.host.startTurn()
    const parts = turnInputs(view).map(message => ({
      id: message.id as string,
      prompt: textOf(message as UserMessage)!,
      ...((message.source as { kind?: string }).kind === 'session-auto-resume' ? { autoResume: true as const } : {}),
    }))
    return drain(session.supervisor.runTurn({
      agent: session.host.agent, messageId: parts.at(-1)!.id, model: 'default',
      inputs: { parts, compose: fresh => fresh.map(part => part.prompt).join(' | ') },
    }))
  }

  it('sends only the notice of the restart when Claude had the prompt', async () => {
    const first = open()
    const prompt = pageMessage('publish the release')
    void run(first, [prompt])
    await vi.waitFor(() => { expect(first.queries[0]?.read).toEqual(['publish the release']) })
    first.queries[0]!.push(init())
    first.queries[0]!.push(started(first.queries[0]!.sent[0]!.uuid!))
    await allRead(first.queries[0]!)
    await settle()

    const second = open(first.root)
    void run(second, [prompt, resumeNotice()])
    await vi.waitFor(() => { expect(second.queries[0]?.read).toEqual(['the Host restarted']) })
    expect(second.queries[0]!.options.resume).toBe('claude-1')
  })

  it.each([
    ['the turn starts Claude', false],
    ['Claude started before the turn', true],
  ] as const)('sends only the new prompt after turns that failed, when %s', async (_name, early) => {
    const first = open()
    const view: UserMessage[] = []
    for (const [at, text] of ['one', 'two'].entries()) {
      view.push(pageMessage(text))
      const turn = run(first, view)
      await vi.waitFor(() => { expect(first.queries[0]?.sent).toHaveLength(at + 1) })
      const query = first.queries[0]!
      if (at === 0) query.push(init())
      query.push(started(query.sent[at]!.uuid!))
      query.push(failed(query.sent[at]!.uuid!))
      await turn
      first.host.endTurn({ kind: 'error' })
    }
    await first.supervisor.dispose()

    const second = open(first.root)
    if (early) expect(await second.supervisor.warm(second.host.agent, 'default')).toBe(true)
    view.push(pageMessage('three'))
    void run(second, view)
    await vi.waitFor(() => { expect(second.queries[0]?.read).toEqual(['three']) })
  })
})
