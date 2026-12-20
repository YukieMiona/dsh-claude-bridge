import { describe, expect, it } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import type { GenerateOptions, Message, StreamChunk } from '@deepseek-ai/dsh-llm'
import { AsyncQueue } from '../src/async-queue.ts'
import { ClaudeCodeAdapter } from '../src/adapter.ts'
import {
  NativeSteps,
  PROXY_TOOL_DESCRIPTION,
  stepContinuation,
  nativeStepsEnabled,
  proxiedClaudeTools,
  proxyToolDefinitions,
  type StepToolCall,
} from '../src/native-steps.ts'
import type { ClaudeSupervisor, ClaudeTurnStreamEvent } from '../src/supervisor.ts'

const user = (text: string) => ({ id: crypto.randomUUID(), role: 'user', content: [{ type: 'text', text }], source: { kind: 'user' } }) as unknown as Message
const assistantCalls = (...ids: string[]) => ({
  id: crypto.randomUUID(),
  role: 'assistant',
  content: ids.map(id => ({ type: 'tool-call', id, name: 'bash', arguments: '{}' })),
  source: { kind: 'model', provider: 'claude', model: 'default' },
}) as unknown as Message
const toolResult = (callId: string) => ({ id: crypto.randomUUID(), role: 'tool', content: [{ type: 'text', text: 'ok' }], source: { kind: 'tool', callId } }) as unknown as Message

const proxySchemas = ['bash', 'read', 'edit'].map(name => ({ name, description: PROXY_TOOL_DESCRIPTION, parameters: { type: 'object' } }))

describe('native steps: grouping', () => {
  it('sends the proxied calls of one model response as one step', () => {
    const steps: StepToolCall[][] = []
    const native = new NativeSteps(new Set(['Bash', 'Read']), calls => { steps.push([...calls]) })
    expect(native.call('t1', 'Bash', { command: 'ls' }, 'msg-1')).toBe(true)
    expect(native.call('t2', 'Read', { file_path: '/a' }, 'msg-1')).toBe(true)
    expect(steps).toEqual([])
    native.endMessage()
    expect(steps).toEqual([[
      { id: 't1', name: 'bash', arguments: '{"command":"ls"}' },
      { id: 't2', name: 'read', arguments: '{"file_path":"/a"}' },
    ]])
    // A second end of the same response sends nothing again.
    native.endMessage()
    expect(steps).toHaveLength(1)
  })

  it('keeps a tool that is not proxied on the rows path', () => {
    const steps: StepToolCall[][] = []
    const native = new NativeSteps(new Set(['Bash']), calls => { steps.push([...calls]) })
    expect(native.call('t1', 'Agent', {}, 'msg-1')).toBe(false)
    expect(native.call('t2', 'Grep', {}, 'msg-1')).toBe(false)
    native.endMessage()
    expect(steps).toEqual([])
    expect(native.owns('t1')).toBe(false)
  })

  it('starts a new step when a call of the next response arrives', () => {
    const steps: string[][] = []
    const native = new NativeSteps(new Set(['Bash']), calls => { steps.push(calls.map(call => call.id)) })
    native.call('t1', 'Bash', {}, 'msg-1')
    native.result('t1', 'one', false)
    native.call('t2', 'Bash', {}, 'msg-2')
    native.endMessage()
    expect(steps).toEqual([['t1'], ['t2']])
  })

  it('sends the step at the first result when the response end never came', () => {
    const steps: string[][] = []
    const native = new NativeSteps(new Set(['Bash']), calls => { steps.push(calls.map(call => call.id)) })
    native.call('t1', 'Bash', {}, 'msg-1')
    native.result('t1', 'out', false)
    expect(steps).toEqual([['t1']])
  })

  it('answers the proxies only when every root call of the response has its result', async () => {
    const native = new NativeSteps(new Set(['Bash']), () => undefined)
    native.call('t1', 'Bash', {}, 'msg-1')
    native.call('t2', 'Agent', {}, 'msg-1')
    native.endMessage()
    let answered = false
    const waiting = native.wait('t1').then(result => {
      answered = true
      return result
    })
    native.result('t1', [{ type: 'text', text: 'listed' }], false)
    await Promise.resolve()
    expect(answered).toBe(false)
    expect(native.gate()).toBeUndefined()
    native.result('t2', 'agent done', false)
    await expect(waiting).resolves.toEqual({ text: 'listed', isError: false })
    // The pump now waits for the next step.
    expect(native.gate()).toBeInstanceOf(Promise)
    native.release()
    expect(native.gate()).toBeUndefined()
  })

  it('fails the waiting proxies and opens the gate when the turn ends', async () => {
    const native = new NativeSteps(new Set(['Bash']), () => undefined)
    native.call('t1', 'Bash', {}, 'msg-1')
    native.endMessage()
    const waiting = native.wait('t1')
    native.settle('Cancelled with the turn')
    await expect(waiting).resolves.toEqual({ text: 'Cancelled with the turn', isError: true })
    expect(native.proxies('Bash')).toBe(false)
    expect(native.gate()).toBeUndefined()
  })

  it('rejects a wait whose signal aborts', async () => {
    const native = new NativeSteps(new Set(['Bash']), () => undefined)
    native.call('t1', 'Bash', {}, 'msg-1')
    const abort = new AbortController()
    const waiting = native.wait('t1', abort.signal)
    abort.abort()
    await expect(waiting).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('native steps: continuation', () => {
  const isContinuation = (messages: Message[], callIds: string[]) => stepContinuation(messages as never, callIds) !== undefined

  it('reads tool results for every pending call as a continuation', () => {
    expect(stepContinuation([user('go'), assistantCalls('t1', 't2'), toolResult('t1'), toolResult('t2')] as never, ['t1', 't2'])).toEqual({ steered: [] })
  })

  it('needs a result for each call', () => {
    expect(isContinuation([user('go'), assistantCalls('t1', 't2'), toolResult('t1')], ['t1', 't2'])).toBe(false)
  })

  // 2026-12-10: DSH claims a message sent during the turn at the step
  // boundary; sent as a new prompt it failed with "already has an active or
  // interrupting turn".
  it('reads a message sent after the results as steering for the same turn', () => {
    const late = user('something else')
    expect(stepContinuation([user('go'), assistantCalls('t1'), toolResult('t1'), late] as never, ['t1'])).toEqual({ steered: [late] })
  })

  it('reads history without the calls as a new turn', () => {
    expect(isContinuation([user('go')], ['t1'])).toBe(false)
    expect(isContinuation([user('go'), assistantCalls('t1'), toolResult('t1')], [])).toBe(false)
  })
})

describe('native steps: proxied tools', () => {
  it('proxies every Claude tool the Host has its own card for, but not the to-do list', () => {
    const names = proxyToolDefinitions(async () => ({ text: '', isError: false })).map(tool => tool.name).sort()
    expect(names).toEqual(['Monitor', 'Skill', 'TaskCreate', 'TaskGet', 'TaskList', 'TaskUpdate', 'ToolSearch', 'bash', 'edit', 'glob', 'grep', 'read', 'web_fetch', 'web_search', 'write'])
    expect([...proxiedClaudeTools(names.map(name => ({ name, description: PROXY_TOOL_DESCRIPTION, parameters: {} })) as never)])
      .toEqual(['Bash', 'Read', 'Edit', 'MultiEdit', 'Write', 'Grep', 'Glob', 'WebFetch', 'WebSearch', 'ToolSearch', 'Skill', 'Monitor', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet'])
    // None of them is also a presentation mirror or a plugin-drawn card.
    for (const name of names) expect(['Task', 'Agent', 'AskUserQuestion', 'Workflow', 'NotebookEdit', 'TodoWrite', 'ExitPlanMode', 'PowerShell']).not.toContain(name)
  })
})

describe('native steps: adapter', () => {
  const agent = { id: 'session-1' } as unknown as Agent
  const attachments = {
    imageLimits: { maxImageBytes: 10, maxImagesPerMessage: 2, maxMessageImageBytes: 16, maxImagePixels: 1_000_000, mediaTypes: ['image/png'] as const },
    readImage: async () => { throw new Error('no images') },
    fileHostPath: () => undefined,
  } as unknown as Pick<AttachmentStore, 'imageLimits' | 'readImage' | 'fileHostPath'>
  const request = (messages: Message[]): GenerateOptions => ({ provider: 'claude', model: 'default', messages, sessionId: 'session-1' as never, tools: proxySchemas })

  function harness(enabled: boolean, steering: 'delivered' | 'unavailable' = 'delivered', bridged: readonly string[] = [], running = false) {
    const queue = new AsyncQueue<ClaudeTurnStreamEvent>()
    const turns: { proxiedTools?: ReadonlySet<string> }[] = []
    const steered: unknown[] = []
    let continued = 0
    const supervisor = {
      deliverSteering: (_id: string, prompt: unknown) => {
        steered.push(prompt)
        return steering
      },
      wasSteered: (_id: string, messageId: string) => bridged.includes(messageId),
      hasRunningTurn: () => running,
      contextWindow: () => undefined,
      runTurn: async (turn: { proxiedTools?: ReadonlySet<string> }) => {
        turns.push(turn)
        return queue
      },
      consumedStep: () => undefined,
      continueTurn: () => {
        continued += 1
        return true
      },
    } as unknown as ClaudeSupervisor
    const adapter = new ClaudeCodeAdapter(
      supervisor,
      { currentInitiator: () => agent, get: () => agent },
      attachments,
      () => 'claude',
      () => [],
      async () => 'native',
      async () => 'title',
      async () => [],
      async () => 'unused',
      () => enabled,
    )
    return { adapter, queue, turns, continued: () => continued, steered }
  }

  async function collect(stream: AsyncIterable<StreamChunk>): Promise<StreamChunk[]> {
    const chunks: StreamChunk[] = []
    for await (const chunk of stream) chunks.push(chunk)
    return chunks
  }

  it('ends a step on Claude\'s calls and resumes the same turn in the next step', async () => {
    const { adapter, queue, turns, continued } = harness(true)
    queue.push({ type: 'blocks', blocks: [{ type: 'text', text: 'Listing first.' }] })
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{"command":"ls"}' }, { id: 't2', name: 'read', arguments: '{}' }] })
    const first = await collect(adapter.stream(request([user('look')])))
    expect([...turns[0]!.proxiedTools!]).toEqual(['Bash', 'Read', 'Edit', 'MultiEdit'])
    expect(first.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: unknown }).block)).toEqual([
      { type: 'text', text: 'Listing first.' },
      { type: 'tool-call', id: 't1', name: 'bash', arguments: '{"command":"ls"}' },
      { type: 'tool-call', id: 't2', name: 'read', arguments: '{}' },
    ])
    expect(first.at(-1)).toEqual({ type: 'finish', reason: { kind: 'tool-calls' } })
    // The events stay open for the next step.
    expect(queue.closed).toBe(false)

    queue.push({ type: 'blocks', blocks: [{ type: 'text', text: 'Done.' }] })
    queue.push({ type: 'complete', text: 'Done.' })
    queue.close()
    const second = await collect(adapter.stream(request([user('look'), assistantCalls('t1', 't2'), toolResult('t1'), toolResult('t2')])))
    expect(turns).toHaveLength(1)
    expect(continued()).toBe(1)
    expect(second.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: unknown }).block)).toEqual([{ type: 'text', text: 'Done.' }])
    expect(second.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
  })

  it('steers a message sent during the turn into it and goes on', async () => {
    const { adapter, queue, turns, continued, steered } = harness(true)
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{}' }] })
    await collect(adapter.stream(request([user('look')])))
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    await collect(adapter.stream(request([user('look'), assistantCalls('t1'), toolResult('t1'), user('also check X')])))
    expect(turns).toHaveLength(1)
    expect(continued()).toBe(1)
    expect(JSON.stringify(steered)).toContain('also check X')
  })

  it('does not steer again a message the steering bridge already delivered', async () => {
    // 2026-12-10: the bridge put two notices on DSH's surface after handing
    // them to Claude, and the next step steered them a second time.
    const early = { ...user('notice already delivered'), id: 'm-early' }
    const { adapter, queue, continued, steered } = harness(true, 'delivered', ['m-early'])
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{}' }] })
    await collect(adapter.stream(request([user('look')])))
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    await collect(adapter.stream(request([user('look'), assistantCalls('t1'), toolResult('t1'), early, user('new one')] as never)))
    expect(continued()).toBe(1)
    expect(steered).toEqual(['new one'])
  })

  it('hands a steered message to the next turn with its id, so the supervisor does not send it again', async () => {
    // The turn ended just after the steer: the message sits after its last answer.
    const { adapter, queue, turns } = harness(true, 'unavailable', ['m-read'])
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    const read = { ...user('read already'), id: 'm-read' }
    await collect(adapter.stream(request([user('look'), assistantCalls('t9'), toolResult('t9'), read, user('fresh question')] as never)))
    // The supervisor drops the read one after admission (it holds the id).
    const { inputs } = turns[0] as { inputs: { parts: Array<{ id?: string; prompt: unknown }> } }
    expect(inputs.parts.map(part => part.prompt)).toEqual(['read already', 'fresh question'])
    expect(inputs.parts[0]!.id).toBe('m-read')
  })

  it('goes on with a running turn that refuses a steer, and keeps the message for the next turn', async () => {
    // 2026-12-10: the refusal was read as "the turn ended", the step asked for
    // a new turn, and the whole DSH turn failed with "already has an active turn".
    const appended: unknown[] = []
    ;(agent as unknown as { inbox: unknown }).inbox = { append: (target: string, message: unknown) => { appended.push([target, message]) } }
    const { adapter, queue, turns, continued } = harness(true, 'unavailable', [], true)
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{}' }] })
    await collect(adapter.stream(request([user('look')])))
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    const notice = { ...user('subagent finished'), id: 'n-9' }
    const chunks = await collect(adapter.stream(request([user('look'), assistantCalls('t1'), toolResult('t1'), notice] as never)))
    expect(turns).toHaveLength(1)
    expect(continued()).toBe(1)
    expect(appended).toEqual([['next-turn', notice]])
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
    delete (agent as unknown as { inbox?: unknown }).inbox
  })

  it('starts a new turn when the Claude turn ended before the message', async () => {
    const { adapter, queue, turns, continued } = harness(true, 'unavailable')
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{}' }] })
    await collect(adapter.stream(request([user('look')])))
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    await collect(adapter.stream(request([user('look'), assistantCalls('t1'), toolResult('t1'), user('new prompt')])))
    expect(turns).toHaveLength(2)
    expect(continued()).toBe(0)
  })

  it('starts a new turn when the next request is not a continuation', async () => {
    const { adapter, queue, turns, continued } = harness(true)
    queue.push({ type: 'tool-calls', calls: [{ id: 't1', name: 'bash', arguments: '{}' }] })
    await collect(adapter.stream(request([user('look')])))
    queue.push({ type: 'complete', text: 'ok' })
    queue.close()
    await collect(adapter.stream(request([user('new prompt')])))
    expect(turns).toHaveLength(2)
    expect(continued()).toBe(0)
  })

  it('keeps the old path when the flag is off', async () => {
    const { adapter, queue, turns } = harness(false)
    queue.push({ type: 'blocks', blocks: [{ type: 'text', text: 'answer' }] })
    queue.push({ type: 'complete', text: 'answer' })
    queue.close()
    const chunks = await collect(adapter.stream(request([user('look')])))
    expect(turns[0]!.proxiedTools).toBeUndefined()
    expect(chunks.some(chunk => chunk.type === 'block-start' && chunk.blockType === 'tool-call')).toBe(false)
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
  })
})
