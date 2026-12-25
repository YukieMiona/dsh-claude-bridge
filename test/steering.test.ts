import { describe, expect, it, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import { mountClaudeSteering, mountLateStepInputs } from '../src/steering.ts'
import type { ClaudeSteeringOutcome } from '../src/supervisor.ts'

type InboxListener = (payload: { agent: Agent; message: UserMessage }) => void

function userMessage(text: string, id = 'message-1'): UserMessage {
  return {
    id,
    role: 'user',
    source: { kind: 'user' },
    content: [{ type: 'text', text }],
  } as unknown as UserMessage
}

/** An agent whose inbox behaves like the Host's: a message is pending until it
 *  is removed, and an appended one is pending again. */
function fakeAgent(pending: UserMessage[]) {
  const append = vi.fn((_target: string, message: UserMessage) => { pending.push(message) })
  const remove = vi.fn((messageId: string) => {
    const index = pending.findIndex(item => item.id === messageId)
    if (index === -1) return false
    pending.splice(index, 1)
    return true
  })
  const logged: unknown[] = []
  const sessionAppend = vi.fn((type: string, message: UserMessage) => { logged.push([type, message]) })
  return {
    id: 'dsh-session-1',
    inbox: { get nextStep() { return pending }, append, remove },
    session: { append: sessionAppend },
  } as unknown as Agent & {
    inbox: { append: typeof append; remove: typeof remove }
    session: { append: typeof sessionAppend }
  }
}

function mount(
  supervisor: { canSteer: () => boolean; deliverSteering: () => 'delivered' | 'unavailable' | 'next-turn' },
  native = false,
) {
  let listener: InboxListener | undefined
  const warnings: string[] = []
  const stop = vi.fn()
  const ctx = {
    on: (event: string, handler: InboxListener) => {
      expect(event).toBe('agent/inbox/inserted')
      listener = handler
      return stop
    },
  }
  const attachments = {
    imageLimits: { maxImagesPerMessage: 4, maxImageBytes: 1_000, maxTotalImageBytes: 4_000 },
    readImage: vi.fn(),
    fileHostPath: vi.fn(() => '/var/attachments/file'),
  }
  const dispose = mountClaudeSteering(
    ctx as never,
    { turnPrepared: () => undefined, ...supervisor } as never,
    attachments as never,
    () => native,
    message => { warnings.push(message) },
  )
  return { insert: (payload: { agent: Agent; message: UserMessage }) => listener?.(payload), warnings, dispose, stop }
}

/** Let the bridge's own async delivery settle. */
const settle = () => new Promise(resolve => { setTimeout(resolve, 0) })

describe('steering bridge', () => {
  it('keeps the original message for the selected gateway process', async () => {
    const message = userMessage('report progress')
    const agent = fakeAgent([message])
    const { insert } = mount({ canSteer: () => true, deliverSteering: () => 'next-turn' }, true)
    insert({ agent, message })
    await settle()
    expect(agent.inbox.append).toHaveBeenCalledExactlyOnceWith('next-turn', message)
    expect(agent.session.append).not.toHaveBeenCalled()
  })

  it('takes a steered message out of the inbox and hands it to the running turn', async () => {
    // Nothing else would: one DSH step is one whole Claude turn, so a message
    // left in the inbox waits for the turn it was meant to change.
    const deliverSteering = vi.fn(() => 'delivered' as const)
    const pending = [userMessage('change of plan')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering })
    insert({ agent, message: pending[0]! })
    await settle()
    // Text-only resolves to a plain prompt string, exactly as an ordinary send does.
    // The id goes along, so the next native step does not steer it again.
    expect(deliverSteering).toHaveBeenCalledWith('dsh-session-1', 'change of plan', ['message-1'], false)
    expect(pending).toHaveLength(0)
    expect(agent.inbox.append).not.toHaveBeenCalled()
    // The plugin transcript draws its own row where the message arrived, so
    // nothing is put on DSH’s surface ahead of the turn's prose.
    expect(agent.session.append).not.toHaveBeenCalled()
  })

  it('records the message on DSH’s surface when DSH draws the session itself', async () => {
    // The native renderer has no plugin transcript to draw the row in.
    const pending = [userMessage('change of plan')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering: () => 'delivered' }, true)
    insert({ agent, message: pending[0]! })
    await settle()
    expect(agent.session.append).toHaveBeenCalledWith(
      'user/message',
      expect.objectContaining({ id: 'message-1' }),
      { surfaceOp: 'append' },
    )
  })

  it('does not record a message it could not deliver', async () => {
    const pending = [userMessage('too late')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering: () => 'unavailable' }, true)
    insert({ agent, message: pending[0]! })
    await settle()
    // The Host still owns it, and will log it when its own boundary claims it.
    expect(agent.session.append).not.toHaveBeenCalled()
  })

  it('leaves the message in the inbox when no turn can take it', async () => {
    // The Host's own boundary delivers it at the end of the turn, as before.
    const deliverSteering = vi.fn(() => 'unavailable' as const)
    const pending = [userMessage('wait for me')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => false, deliverSteering })
    insert({ agent, message: pending[0]! })
    await settle()
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(agent.inbox.remove).not.toHaveBeenCalled()
    expect(pending).toHaveLength(1)
  })

  it('puts the message back when the turn stops being steerable mid-delivery', async () => {
    // canSteer answered yes, the turn ended before the push landed: the message
    // must still be pending, or the reader's words are gone.
    const deliverSteering = vi.fn(() => 'unavailable' as const)
    const pending = [userMessage('too late')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering })
    insert({ agent, message: pending[0]! })
    await settle()
    expect(deliverSteering).toHaveBeenCalled()
    expect(agent.inbox.append).toHaveBeenCalledWith('next-step', expect.objectContaining({ id: 'message-1' }))
    expect(pending.map(item => item.id)).toEqual(['message-1'])
  })

  it('hands a subagent notice to the running turn, marked as DSH', async () => {
    // A lead that waits for its DSH subagent reads the result in the same turn.
    const deliverSteering = vi.fn(() => 'delivered' as const)
    const notice = { ...userMessage('Background subagent code-review finished.'), source: { kind: 'subagent-settled', form: 'notice', summary: 's' } } as unknown as UserMessage
    const pending = [notice]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering })
    insert({ agent, message: notice })
    await settle()
    expect(deliverSteering).toHaveBeenCalledWith('dsh-session-1', expect.stringContaining('<dsh-notice source="subagent-settled">'), ['message-1'], true)
    expect(pending).toHaveLength(0)
  })

  it('lets the other listeners of the insert see the message pending first', async () => {
    // DSH's wait_agent wakes when it finds new input in next-step.
    const pending = [userMessage('subagent finished')]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering: () => 'delivered' })
    insert({ agent, message: pending[0]! })
    // A listener registered after the bridge runs synchronously now.
    expect(agent.inbox.nextStep.map(message => message.id)).toEqual(['message-1'])
    await settle()
    expect(pending).toHaveLength(0)
  })

  it('gives a message that cannot be resolved back once, without a loop', async () => {
    // Giving it back inserts it again, and the
    // bridge tried again for as long as the turn was steerable.
    const deliverSteering = vi.fn(() => 'delivered' as const)
    let listener: ((payload: { agent: Agent; message: UserMessage }) => void) | undefined
    const pending: UserMessage[] = []
    const agent = fakeAgent(pending)
    const empty = { ...userMessage(''), content: [] } as unknown as UserMessage
    const warnings: string[] = []
    mountClaudeSteering(
      { on: (_event: string, handler: typeof listener) => { listener = handler; return () => {} } } as never,
      { canSteer: () => true, turnPrepared: () => undefined, deliverSteering } as never,
      { imageLimits: { maxImagesPerMessage: 4 }, readImage: vi.fn(), fileHostPath: vi.fn() } as never,
      () => false,
      message => { warnings.push(message) },
    )
    // The fake inbox emits an insert for each append, as the Host's does.
    agent.inbox.append.mockImplementation((_target: string, message: UserMessage) => { pending.push(message); listener?.({ agent, message }) })
    pending.push(empty)
    listener?.({ agent, message: empty })
    await settle(); await settle()
    expect(warnings).toHaveLength(1)
    expect(pending).toEqual([empty])
    expect(deliverSteering).not.toHaveBeenCalled()
  })

  it('ignores a message that is not the reader steering a turn', async () => {
    const deliverSteering = vi.fn(() => 'delivered' as const)
    const plugin = { ...userMessage('from a plugin'), source: { kind: 'plugin', plugin: 'other' } } as unknown as UserMessage
    const pending = [plugin]
    const agent = fakeAgent(pending)
    const { insert } = mount({ canSteer: () => true, deliverSteering })
    insert({ agent, message: plugin })
    // A next-turn message is not steering either: it is not in next-step.
    insert({ agent, message: userMessage('next turn', 'message-2') })
    await settle()
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(pending).toHaveLength(1)
  })

  it('keeps the message and reports when its content cannot be resolved', async () => {
    const deliverSteering = vi.fn(() => 'delivered' as const)
    const empty = { ...userMessage(''), content: [] } as unknown as UserMessage
    const pending = [empty]
    const agent = fakeAgent(pending)
    const { insert, warnings } = mount({ canSteer: () => true, deliverSteering })
    insert({ agent, message: empty })
    await settle()
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(pending.map(item => item.id)).toEqual(['message-1'])
    expect(warnings[0]).toContain('kept for the next turn')
  })

  it('stops listening when the plugin disposes it', () => {
    const { dispose, stop } = mount({ canSteer: () => true, deliverSteering: () => 'delivered' })
    dispose()
    expect(stop).toHaveBeenCalledOnce()
  })
})

describe('input between Claude steps', () => {
  type Decision = { kind: 'enter'; messages: UserMessage[] } | { kind: 'reject' }
  type PreStep = (event: { agent: Agent; messages: UserMessage[]; step: number; signal: AbortSignal }, next: () => Promise<Decision>) => Promise<Decision>

  const context = { ...userMessage('runtime context', 'ctx-1'), source: { kind: 'runtime-context' } } as unknown as UserMessage

  /** An agent with the inbox calls the hook uses, and a status it reports.
   *  `followup` works as DSH's does on an idle agent: it queues the message
   *  last, and the turn it opens takes the first queued message at once. */
  function stepAgent() {
    const nextTurn: UserMessage[] = []
    const followups: UserMessage[] = []
    const opened: UserMessage[] = []
    const agent = {
      id: 'dsh-session-1',
      status: 'running' as 'running' | 'idle',
      inbox: {
        get nextTurn() { return nextTurn },
        append: vi.fn((target: string, message: UserMessage) => {
          expect(target).toBe('next-turn')
          nextTurn.push(message)
        }),
        remove: vi.fn((messageId: string) => {
          const index = nextTurn.findIndex(item => item.id === messageId)
          if (index === -1) return false
          nextTurn.splice(index, 1)
          return true
        }),
        splice: vi.fn((target: string, start: number, deleteCount: number, inserted: UserMessage[]) => {
          expect(target).toBe('next-turn')
          return nextTurn.splice(start, deleteCount, ...inserted)
        }),
      },
      followup: vi.fn((message: UserMessage) => {
        followups.push(message)
        nextTurn.push(message)
        const first = nextTurn.shift()
        if (first !== undefined) opened.push(first)
      }),
    }
    return { agent: agent as unknown as Agent, raw: agent, nextTurn, followups, opened }
  }

  function mountStep(target: { holds?: boolean; canSteer?: boolean; busy?: boolean; delivery?: ClaudeSteeringOutcome; steered?: readonly string[] } = {}) {
    const handlers: Record<string, (...args: never[]) => unknown> = {}
    const stops: string[] = []
    const ctx = {
      on: (event: string, handler: (...args: never[]) => unknown) => {
        handlers[event] = handler
        return () => { stops.push(event) }
      },
    }
    const deliverSteering = vi.fn((_sessionId: string, _prompt: unknown, _ids: readonly string[]) => target.delivery ?? 'delivered')
    const warnings: string[] = []
    const attachments = {
      imageLimits: { maxImagesPerMessage: 4, maxImageBytes: 1_000, maxTotalImageBytes: 4_000 },
      readImage: vi.fn(),
      fileHostPath: vi.fn(() => '/var/attachments/file'),
    }
    const dropSteps = vi.fn((_agent: Agent) => {})
    const dispose = mountLateStepInputs(ctx as never, {
      holdsSteps: () => target.holds ?? true,
      dropSteps,
      canSteer: () => target.canSteer ?? false,
      isBusy: () => target.busy ?? false,
      deliverSteering: deliverSteering as never,
      wasSteered: (_sessionId: string, messageId: string) => (target.steered ?? []).includes(messageId),
    }, attachments as never, message => { warnings.push(message) })
    const preStep = (agent: Agent, messages: UserMessage[], step = 2, decision?: Decision) => (handlers['agent/pre-step'] as unknown as PreStep)(
      { agent, messages, step, signal: new AbortController().signal },
      async () => decision ?? { kind: 'enter', messages: [...messages, context] },
    )
    const turnEnded = (reason: unknown) => (handlers['session/event'] as unknown as (session: unknown, event: unknown) => void)(
      { id: 'dsh-session-1' }, { type: 'turn/end', data: { turn: 1, reason } },
    )
    const idle = (agent: Agent) => (handlers['agent/status'] as unknown as (payload: unknown) => void)({ agent, status: 'idle' })
    return { preStep, turnEnded, idle, deliverSteering, dropSteps, warnings, dispose, stops }
  }

  const ids = (decision: Decision) => decision.kind === 'enter' ? decision.messages.map(message => message.id) : decision.kind

  it('leaves the first step of a turn alone when the adapter holds no Claude steps', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering, dropSteps } = mountStep({ holds: false })
    const prompt = userMessage('new question', 'm-1')
    expect(ids(await preStep(agent, [prompt], 1))).toEqual(['m-1', 'ctx-1'])
    expect(nextTurn).toEqual([])
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(dropSteps).not.toHaveBeenCalled()
  })

  it('drops the steps of a turn DSH stopped between two steps, so the next prompt starts a Claude turn', async () => {
    // PR #10 review (2026-12-17): the next turn's first request still showed
    // the held calls and results, and the adapter drew the stopped turn's
    // events in place of the new prompt.
    for (const target of [{ canSteer: false }, { canSteer: true, delivery: 'unavailable' as const }]) {
      const { agent, nextTurn } = stepAgent()
      const { preStep, dropSteps } = mountStep(target)
      const prompt = userMessage('new question', 'm-1')
      expect(ids(await preStep(agent, [prompt], 1))).toEqual(['m-1', 'ctx-1'])
      expect(dropSteps).toHaveBeenCalledWith(agent)
      expect(nextTurn).toEqual([])
    }
  })

  it('keeps the held steps when the Claude turn still runs and takes the next prompt', async () => {
    // DSH ended its turn on a failure between two steps while Claude worked
    // on: the next turn's prompt goes into that Claude turn, and the step
    // draws the rest of it.
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering, dropSteps } = mountStep({ canSteer: true })
    const prompt = userMessage('new question', 'm-1')
    expect(ids(await preStep(agent, [prompt], 1))).toEqual(['m-1', 'ctx-1'])
    expect(deliverSteering.mock.calls[0]?.[2]).toEqual(['m-1'])
    expect(dropSteps).not.toHaveBeenCalled()
    expect(nextTurn).toEqual([])
  })

  it('keeps the held steps and leaves the prompt when the running Claude turn takes no prompt', async () => {
    // Codex on PR #10 (2026-12-17), seen live on 2026-12-10: at its steering
    // bound the Claude turn still runs, the held steps were dropped, and the
    // new Claude turn failed with ClaudeTurnBusyError. The prompt and the
    // held answer were lost.
    for (const target of [{ canSteer: false, busy: true }, { canSteer: true, busy: true, delivery: 'unavailable' as const }, { canSteer: true, busy: true, delivery: 'next-turn' as const }]) {
      const { agent, nextTurn } = stepAgent()
      const { preStep, dropSteps } = mountStep(target)
      const prompt = userMessage('new question', 'm-1')
      const later = userMessage('queued after it', 'm-2')
      nextTurn.push(later)
      expect(ids(await preStep(agent, [prompt], 1))).toEqual(['ctx-1'])
      expect(dropSteps).not.toHaveBeenCalled()
      // Back where DSH took it: ahead of what was queued behind it.
      expect(nextTurn).toEqual([prompt, later])
      // A first step with no prompt draws the held steps too.
      const alone = stepAgent()
      const mounted = mountStep(target)
      expect(ids(await mounted.preStep(alone.agent, [], 1))).toEqual(['ctx-1'])
      expect(mounted.dropSteps).not.toHaveBeenCalled()
      expect(alone.nextTurn).toEqual([])
    }
  })

  it('keeps the held steps of a running Claude turn for a first step with no prompt', async () => {
    const { agent } = stepAgent()
    const { preStep, deliverSteering, dropSteps } = mountStep({ canSteer: true })
    expect(ids(await preStep(agent, [], 1))).toEqual(['ctx-1'])
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(dropSteps).not.toHaveBeenCalled()
  })

  it('leaves a sentinel wakeup of a first step for the next turn while the Claude turn runs', async () => {
    // Codex on PR #10 (2026-12-17): the first step steered the wakeup into the
    // Claude turn that DSH ended between two steps. It waits for the turn
    // boundary, as on a later step, and the held steps go on.
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering, dropSteps } = mountStep({ canSteer: true })
    const wakeup = { ...userMessage('CI finished', 's-1'), source: { kind: 'sentinel' } } as unknown as UserMessage
    expect(ids(await preStep(agent, [wakeup], 1))).toEqual(['ctx-1'])
    expect(deliverSteering).not.toHaveBeenCalled()
    expect(dropSteps).not.toHaveBeenCalled()
    expect(nextTurn).toEqual([wakeup])
    // The owner's words join the turn, and the wakeup still waits.
    const second = stepAgent()
    const mounted = mountStep({ canSteer: true })
    const words = userMessage('new question', 'm-1')
    expect(ids(await mounted.preStep(second.agent, [wakeup, words], 1))).toEqual(['m-1', 'ctx-1'])
    expect(mounted.deliverSteering.mock.calls[0]?.[2]).toEqual(['m-1'])
    expect(mounted.dropSteps).not.toHaveBeenCalled()
    expect(second.nextTurn).toEqual([wakeup])
    // Once the Claude turn ended, the wakeup starts a Claude turn of its own.
    const third = stepAgent()
    const ended = mountStep({ canSteer: false })
    expect(ids(await ended.preStep(third.agent, [wakeup], 1))).toEqual(['s-1', 'ctx-1'])
    expect(ended.dropSteps).toHaveBeenCalledWith(third.agent)
    expect(third.nextTurn).toEqual([])
  })

  it('leaves a step alone when the adapter holds no Claude steps', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep } = mountStep({ holds: false })
    expect(ids(await preStep(agent, [userMessage('late', 'm-1')]))).toEqual(['m-1', 'ctx-1'])
    expect(nextTurn).toEqual([])
  })

  it('steers late input into the running Claude turn, and the step draws it', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering } = mountStep({ canSteer: true })
    expect(ids(await preStep(agent, [userMessage('also check X', 'm-1')]))).toEqual(['m-1', 'ctx-1'])
    expect(deliverSteering).toHaveBeenCalledWith('dsh-session-1', 'also check X', ['m-1'], false)
    expect(nextTurn).toEqual([])
  })

  it('leaves late input for the next DSH turn when the Claude turn ended', async () => {
    // PR #10 review (2026-12-17): put back after the step opened, the input
    // showed twice, the first time above the answer it came after.
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering } = mountStep({ canSteer: false })
    const notice = { ...userMessage('subagent finished', 'n-1'), source: { kind: 'subagent-settled' } } as unknown as UserMessage
    expect(ids(await preStep(agent, [notice]))).toEqual(['ctx-1'])
    expect(nextTurn).toEqual([notice])
    expect(deliverSteering).not.toHaveBeenCalled()
  })

  it('leaves a sentinel wakeup for the next turn while it steers the owner\'s words', async () => {
    // Codex on PR #10 (2026-12-17): the step steered a sentinel wakeup into
    // unrelated running work; the steering bridge keeps it for the turn boundary.
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering } = mountStep({ canSteer: true })
    const wakeup = { ...userMessage('CI finished', 's-1'), source: { kind: 'sentinel' } } as unknown as UserMessage
    const words = userMessage('also check X', 'm-1')
    expect(ids(await preStep(agent, [wakeup, words]))).toEqual(['m-1', 'ctx-1'])
    expect(deliverSteering).toHaveBeenCalledWith('dsh-session-1', 'also check X', ['m-1'], false)
    expect(nextTurn).toEqual([wakeup])
    // Alone, it waits as well and steers nothing.
    const alone = stepAgent()
    const second = mountStep({ canSteer: true })
    expect(ids(await second.preStep(alone.agent, [wakeup]))).toEqual(['ctx-1'])
    expect(second.deliverSteering).not.toHaveBeenCalled()
    expect(alone.nextTurn).toEqual([wakeup])
  })

  it('leaves late input for the next DSH turn when the running turn refuses it', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep } = mountStep({ canSteer: true, delivery: 'unavailable' })
    const late = userMessage('one more', 'm-1')
    expect(ids(await preStep(agent, [late]))).toEqual(['ctx-1'])
    expect(nextTurn).toEqual([late])
  })

  it('fails the step when the inbox refuses to queue late input', async () => {
    // Codex on PR #10 (2026-12-17): the step lost input that the inbox did
    // not take. Kept in the step, it was lost all the same: the adapter
    // continues a held step without reading its input (PR #10 review,
    // 2026-12-17). Failed before it starts, the step's input goes back to
    // DSH's queue (inbox `returnClaims`).
    const { agent, raw, nextTurn, followups } = stepAgent()
    const { preStep, turnEnded, idle, warnings } = mountStep({ canSteer: false })
    const first = userMessage('one more', 'm-1')
    const second = userMessage('and another', 'm-2')
    raw.inbox.splice.mockImplementationOnce(() => { throw new Error('session write failed') })
    await expect(preStep(agent, [first, second])).rejects.toThrow('session write failed')
    expect(nextTurn).toEqual([])
    // DSH puts the claimed input back; the hook left nothing, so it opens no
    // turn after the failure.
    nextTurn.push(first, second)
    turnEnded({ kind: 'error', error: { message: 'session write failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(followups).toEqual([])
    expect(warnings).toEqual([])
  })

  it('does not steer again input Claude already has, and keeps it in the step', async () => {
    // 2026-12-10: the bridge put two notices on DSH's surface after handing
    // them to Claude, and the next step steered them a second time.
    const { agent, nextTurn } = stepAgent()
    const { preStep, deliverSteering } = mountStep({ canSteer: true, steered: ['m-early'] })
    const early = userMessage('notice already delivered', 'm-early')
    const late = userMessage('new one', 'm-2')
    expect(ids(await preStep(agent, [early, late]))).toEqual(['m-early', 'm-2', 'ctx-1'])
    expect(deliverSteering).toHaveBeenCalledWith('dsh-session-1', 'new one', ['m-2'], false)
    expect(nextTurn).toEqual([])
  })

  it('keeps input Claude does not read in the step', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep } = mountStep({ canSteer: false })
    const recall = { ...userMessage('memory recall', 'r-1'), source: { kind: 'memory-recall' } } as unknown as UserMessage
    expect(ids(await preStep(agent, [recall]))).toEqual(['r-1', 'ctx-1'])
    expect(nextTurn).toEqual([])
  })

  it('queues nothing for a step another hook rejected', async () => {
    const { agent, nextTurn } = stepAgent()
    const { preStep } = mountStep({ canSteer: false })
    expect(ids(await preStep(agent, [userMessage('late', 'm-1')], 2, { kind: 'reject' }))).toBe('reject')
    expect(nextTurn).toEqual([])
  })

  it('opens the turn for input it left once a failed turn leaves the agent idle', async () => {
    // PR #10 review (2026-12-17): after an error DSH does not look at the
    // queue again, and the input waited for the owner's next message.
    const { agent, raw, nextTurn, followups } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    const late = userMessage('follow up', 'm-1')
    await preStep(agent, [late])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(raw.inbox.remove).toHaveBeenCalledWith('m-1')
    expect(followups).toEqual([late])
    expect(nextTurn).toEqual([])
  })

  it('sends nothing again when DSH took the input itself', async () => {
    const { agent, raw, nextTurn, followups } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('follow up', 'm-1')])
    turnEnded({ kind: 'completed' })
    nextTurn.splice(0)
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(followups).toEqual([])
  })

  it('keeps the queue in order when it opens the turn after a failure', async () => {
    // PR #10 review (2026-12-17): `followup` queues its message last, so
    // sending the first left message again put the second one ahead of it.
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    const earlier = userMessage('queued before', 'q-1')
    nextTurn.push(earlier)
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    nextTurn.push(userMessage('queued after', 'q-2'))
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([earlier])
    expect(nextTurn.map(message => message.id)).toEqual(['m-1', 'm-2', 'q-2'])
  })

  it('opens a turn for the rest of the left input when the opened turn fails too', async () => {
    // PR #10 review (2026-12-17): the wake forgot the input it put back, so
    // a second failure left the next message queued with no turn to take it.
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    const first = userMessage('first', 'm-1')
    const second = userMessage('second', 'm-2')
    await preStep(agent, [first, second])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first])
    raw.status = 'running'
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed again', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first, second])
    expect(nextTurn).toEqual([])
  })

  it('opens no second turn when the opened turn fails before it takes its first message', async () => {
    // PR #10 review (2026-12-17): a turn that fails before its first step
    // starts (no model, a failed system prompt, a failed step hook) gives its
    // message back to the head of the queue. The wake sent the next message
    // again and again, and each turn took the same head and failed.
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    const first = userMessage('first', 'm-1')
    const second = userMessage('second', 'm-2')
    await preStep(agent, [first, second])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first])
    raw.status = 'running'
    nextTurn.unshift(first)
    turnEnded({ kind: 'error', error: { message: 'no model selected', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first])
    expect(raw.followup).toHaveBeenCalledTimes(1)
    expect(nextTurn.map(message => message.id)).toEqual(['m-1', 'm-2'])
  })

  it('opens the turn for its message again when the Claude turn that sent it back has ended', async () => {
    // The opened turn went on with the held steps of a Claude turn that takes
    // no prompt, and put its message back at the head. Then that Claude turn
    // failed. The wake took the message for one that DSH had given back.
    const target = { canSteer: false, busy: true }
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep(target)
    const first = userMessage('first', 'm-1')
    const second = userMessage('second', 'm-2')
    await preStep(agent, [first, second], 1)
    turnEnded({ kind: 'error', error: { message: 'the step failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first])
    raw.status = 'running'
    await preStep(agent, [first], 1)
    expect(nextTurn).toEqual([first, second])
    target.busy = false
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([first, first])
    expect(nextTurn).toEqual([second])
  })

  it('opens no turn after turn while the Claude turn sends the message back', async () => {
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false, busy: true })
    const only = userMessage('only', 'm-1')
    await preStep(agent, [only], 1)
    for (let failure = 0; failure < 3; failure += 1) {
      turnEnded({ kind: 'error', error: { message: 'the step failed', code: 'UNKNOWN' } })
      raw.status = 'idle'
      idle(agent)
      await settle()
      if (nextTurn.length > 0) break
      raw.status = 'running'
      await preStep(agent, [only], 1)
    }
    expect(opened).toEqual([only])
    expect(nextTurn).toEqual([only])
  })

  it('opens no second turn when the opened turn completes', async () => {
    const { agent, raw, nextTurn, followups } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(followups).toHaveLength(1)
    // DSH's own loop takes the next message after a turn that completes.
    raw.status = 'running'
    turnEnded({ kind: 'completed' })
    raw.status = 'idle'
    idle(agent)
    await settle()
    turnEnded({ kind: 'error', error: { message: 'a later turn failed', code: 'UNKNOWN' } })
    idle(agent)
    await settle()
    expect(followups).toHaveLength(1)
    expect(nextTurn.map(message => message.id)).toEqual(['m-2'])
  })

  it('keeps the queue order when a message comes in while the turn opens', async () => {
    // PR #10 review (2026-12-17): the wake took the whole queue out, so a
    // message sent from a listener of the turn's start went ahead of it.
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    const meanwhile = userMessage('sent meanwhile', 'live')
    raw.followup.mockImplementation((message: UserMessage) => {
      nextTurn.push(message)
      nextTurn.push(meanwhile)
      const first = nextTurn.shift()
      if (first !== undefined) opened.push(first)
    })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened.map(message => message.id)).toEqual(['m-1'])
    expect(nextTurn.map(message => message.id)).toEqual(['m-2', 'live'])
  })

  it('keeps the left input tracked when another listener opened a turn first', async () => {
    // PR #10 review (2026-12-17): the wake dropped what it tracked before it
    // saw the running turn, so that turn's failure stranded the rest.
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    raw.followup(userMessage('other', 'other'))
    raw.status = 'running'
    await settle()
    expect(opened.map(message => message.id)).toEqual(['m-1'])
    turnEnded({ kind: 'error', error: { message: 'that turn failed too', code: 'UNKNOWN' } })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened.map(message => message.id)).toEqual(['m-1', 'm-2'])
    expect(nextTurn.map(message => message.id)).toEqual(['other'])
  })

  it('keeps the queue when the inbox refuses to take a message out', async () => {
    const { agent, raw, nextTurn, followups } = stepAgent()
    const { preStep, turnEnded, idle, warnings } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.inbox.remove.mockImplementation(() => { throw new Error('session write failed') })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(followups).toEqual([])
    expect(nextTurn.map(message => message.id)).toEqual(['m-1', 'm-2'])
    expect(warnings).toEqual([expect.stringContaining('could not open its turn')])
  })

  it('puts the message back when the inbox refuses to queue it for the turn', async () => {
    const { agent, raw, nextTurn, opened } = stepAgent()
    const { preStep, turnEnded, idle, warnings } = mountStep({ canSteer: false })
    await preStep(agent, [userMessage('first', 'm-1'), userMessage('second', 'm-2')])
    turnEnded({ kind: 'error', error: { message: 'Claude Code turn failed', code: 'UNKNOWN' } })
    raw.followup.mockImplementation(() => { throw new Error('session write failed') })
    raw.status = 'idle'
    idle(agent)
    await settle()
    expect(opened).toEqual([])
    expect(nextTurn.map(message => message.id)).toEqual(['m-1', 'm-2'])
    expect(warnings).toEqual([expect.stringContaining('could not open its turn')])
  })

  it('opens no turn after a stop, a block, a restart or a disposal', async () => {
    // PR #10 review (2026-12-17): DSH's Stop ends the turn as aborted by the
    // user and keeps the queue; the hook opened a turn for it all the same.
    const reasons = [
      { kind: 'aborted', reason: { kind: 'user' } },
      { kind: 'aborted', reason: { kind: 'parent' } },
      { kind: 'aborted', reason: { kind: 'hook' } },
      { kind: 'blocked' },
      { kind: 'interrupted' },
      { kind: 'aborted', reason: { kind: 'disposed' } },
    ]
    for (const reason of reasons) {
      const { agent, raw, nextTurn, followups } = stepAgent()
      const { preStep, turnEnded, idle } = mountStep({ canSteer: false })
      const late = userMessage('follow up', 'm-1')
      await preStep(agent, [late])
      turnEnded(reason)
      raw.status = 'idle'
      idle(agent)
      await settle()
      expect(followups).toEqual([])
      expect(nextTurn).toEqual([late])
    }
  })

  it('stops every listener on dispose', () => {
    const { dispose, stops } = mountStep()
    dispose()
    expect(stops.sort()).toEqual(['agent/pre-step', 'agent/status', 'session/event'])
  })
})
