import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import { resolveDirectUserPrompt, resolveInputs } from './adapter.ts'
import { isNoticeMessage, isPromptMessage } from './prompt-sources.ts'
import type { ClaudeSupervisor } from './supervisor.ts'

/** What this bridge needs from the supervisor: the entry point that reaches the
 *  process running the turn. */
interface SteeringTarget {
  canSteer: ClaudeSupervisor['canSteer']
  deliverSteering: ClaudeSupervisor['deliverSteering']
}

type SteeringAttachments = Parameters<typeof resolveDirectUserPrompt>[1]

/** Whether input may join a running Claude turn: the owner's words and DSH
 *  notices (a subagent finished). A sentinel wakeup waits for the turn
 *  boundary, so watch work does not merge into unrelated work. */
function joinsRunningTurn(message: { readonly role: string; readonly source?: { readonly kind?: unknown } }): boolean {
  return message.role === 'user' && (message.source?.kind === 'user' || isNoticeMessage(message))
}

/** Carry a steered message into the Claude turn that is already running.
 *
 *  DSH steers by putting the message in the agent's next-step inbox, which its
 *  own driver claims at the next step boundary. This preset has no such
 *  boundary: one DSH step is one whole Claude Code turn, so an unclaimed
 *  steered message waits for the turn to end and arrives as an ordinary
 *  follow-up — the opposite of what the reader asked for by typing during the
 *  turn.
 *
 *  Claude Code's own steering is a message pushed into the CLI's input stream,
 *  which it reads at its next model step without restarting the turn. So the
 *  message is taken out of the inbox here and handed to the process that owns
 *  the running turn. Anything this bridge cannot deliver goes back where it
 *  came from, unchanged, and the turn boundary delivers it as before.
 */
export function mountClaudeSteering(
  ctx: Context,
  supervisor: SteeringTarget & Pick<ClaudeSupervisor, 'turnPrepared'>,
  attachments: AttachmentStore,
  /** Whether DSH draws this session itself; the plugin transcript is not drawn
   *  then, so the steered message needs a node on DSH’s own surface. */
  nativeRenderer: () => Promise<boolean> | boolean,
  onError: (message: string) => void,
): () => void {
  /** Put the steered message on DSH's own surface — for the renderer that has
   *  nowhere else to draw it.
   *
   *  The Host logs a message when its driver claims it out of the inbox, and
   *  this bridge claims it instead, so nothing else will. The plugin transcript
   *  draws its own row where the message arrived, which is where the reader
   *  typed it; DSH's surface can only take it as a node ahead of the turn's
   *  prose, which settles as one node at the end — so the whole answer would
   *  read as the reply to the steered message. That is still better than not
   *  showing it at all, so it is what the native renderer gets. */
  const record = async (agent: Agent, message: UserMessage): Promise<void> => {
    try {
      if (!await nativeRenderer()) return
      agent.session.append('user/message', message, { surfaceOp: 'append' })
    } catch (error) {
      onError(`dsh-claude: steered message was delivered but not recorded for ${agent.id as string}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  /** Messages this bridge gave back to the inbox. Giving one back inserts it
   *  again, so trying again would loop on a message that cannot be resolved;
   *  the turn boundary takes it instead. Bounded, oldest out. */
  const kept = new Set<string>()
  const keep = (id: string): void => {
    kept.add(id)
    if (kept.size > 200) kept.delete(kept.values().next().value!)
  }

  const deliver = async (agent: Agent, message: UserMessage): Promise<void> => {
    const sessionId = agent.id as string
    // One microtask first: the other listeners of this insert see the message
    // pending before it leaves. DSH's wait_agent wakes on exactly that, and a
    // Claude lead waiting on its subagent otherwise slept to the timeout while
    // the notice was already in its turn (2026-12-10, 300 s).
    await Promise.resolve()
    // Taken out first: a message that is still pending when the turn's next
    // step boundary arrives would be delivered twice, once by each path. The
    // inbox is restored below for every message this bridge does not deliver.
    if (!agent.inbox.remove(message.id)) return
    let restored = false
    const restore = (): void => {
      if (restored) return
      restored = true
      keep(message.id as string)
      agent.inbox.append('next-step', message)
    }
    try {
      // The same builder an ordinary send uses, so image limits and the wording
      // a file arrives with cannot drift between a steered message and a turn.
      const prompt = await resolveDirectUserPrompt([message], attachments as SteeringAttachments)
      const outcome = supervisor.deliverSteering(sessionId, prompt, [message.id as string], isNoticeMessage(message))
      if (outcome === 'next-turn') {
        agent.inbox.append('next-turn', message)
        return
      }
      if (outcome === 'delivered') {
        await record(agent, message)
        return
      }
      restore()
    } catch (error) {
      restore()
      onError(`dsh-claude: steered message kept for the next turn for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const steerable = (agent: Agent, message: UserMessage): boolean =>
    joinsRunningTurn(message)
    && !kept.has(message.id as string)
    && supervisor.canSteer(agent.id as string)
    && agent.inbox.nextStep.some(pending => pending.id === message.id)

  const steer = (agent: Agent, message: UserMessage): void => {
    // A session with no running Claude turn is left alone: `deliverSteering`
    // would refuse it anyway, and taking it out of the inbox would strand it.
    if (!steerable(agent, message)) return
    void deliver(agent, message)
  }

  return ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    // The prompt of a turn that is being prepared goes to Claude first. Until
    // then the message stays in the inbox, where a Stop or a restart leaves it.
    const prepared = supervisor.turnPrepared(agent.id as string)
    if (prepared === undefined) steer(agent, message)
    else void prepared.then(() => { steer(agent, message) })
  })
}

/** What the step hook needs: the supervisor's steering, and the steps the
 *  adapter holds of a Claude turn (adapter `holdsSteps`, `dropSteps`). */
interface LateInputTarget extends SteeringTarget {
  isBusy: ClaudeSupervisor['isBusy']
  wasSteered: ClaudeSupervisor['wasSteered']
  holdsSteps(agent: Agent): boolean
  dropSteps(agent: Agent): void
}

/** Decide, before DSH opens a step, where the input it claimed for the next
 *  step of a Claude turn goes.
 *
 *  With native steps one Claude turn spans several DSH steps, and DSH claims
 *  queued input at every step boundary. A running Claude turn takes that
 *  input as steering, and DSH draws it where it arrived. A turn that ended,
 *  or takes no more steering, cannot: its rest, the closing answer too, is
 *  still to be drawn. The input then leaves the step for the next DSH turn,
 *  which starts a Claude turn for it. Taken as a new prompt in the step, it
 *  dropped the queued answer (2026-12-15); put back after the step opened,
 *  DSH showed it twice, the first time above the answer it came after (PR
 *  #10 review, 2026-12-17).
 *
 *  A DSH turn can also end between two steps (a stop, a failure) while the
 *  adapter holds the next one. The first step of the next turn then decides
 *  whether the held steps go on or are dropped.
 *
 *  DSH looks at the queue again only after a turn that completes
 *  (dsh-agent-loop `kick`). A stopped turn keeps its queue for the owner,
 *  and a restart leaves it to the next Host. After a failed turn nothing
 *  opens the queue, so the hook opens it once the agent is idle. */
export function mountLateStepInputs(
  ctx: Context,
  target: LateInputTarget,
  attachments: AttachmentStore,
  onError: (message: string) => void,
): () => void {
  /** Input this hook left for the next turn, by session, until the agent is
   *  idle again. */
  const left = new Map<string, Set<string>>()
  /** Sessions with input left whose last turn failed. Only these get a wake:
   *  after a stop the owner keeps the queue (DSH Stop passes `keepInbox`),
   *  and after a restart the next Host picks it up. */
  const failed = new Set<string>()
  /** By session, the message whose turn the last wake opened, and whether
   *  that turn sent it back here because the Claude turn still ran. */
  const woken = new Map<string, { readonly id: string; sentBack: boolean }>()

  /** Queue `messages` for the next turn in one write, and track them. Input
   *  of a first step goes back to the head, where DSH took it: behind the
   *  messages that were queued after it, it would run out of order.
   *
   *  A write the inbox refuses throws out of the step hook: the step fails
   *  before it starts, and DSH puts the input it claimed back in the queue
   *  (inbox `returnClaims`). Caught here, the input stayed in a step that
   *  the adapter continues without reading it, and no Claude turn got it
   *  (PR #10 review, 2026-12-17). */
  const leave = (agent: Agent, messages: readonly UserMessage[], firstStep: boolean): void => {
    agent.inbox.splice('next-turn', firstStep ? 0 : agent.inbox.nextTurn.length, 0, [...messages])
    const sessionId = agent.id as string
    const ids = left.get(sessionId) ?? new Set<string>()
    for (const message of messages) ids.add(message.id as string)
    left.set(sessionId, ids)
    const opened = woken.get(sessionId)
    if (opened !== undefined && messages.some(message => message.id === opened.id)) opened.sentBack = true
  }

  /** An idle agent whose last turn failed, with input left in its queue: open
   *  a turn, which takes the first queued message; DSH's own loop takes the
   *  rest. `followup` queues its message last and opens the turn at once, so
   *  the wake sends the last queued message again: one removal and one
   *  insertion, and the queue keeps its order. Taking the whole queue out
   *  let a message sent meanwhile go ahead of it, and a failed write lose
   *  or reorder it (PR #10 review, 2026-12-17). */
  const wake = (agent: Agent): void => {
    const sessionId = agent.id as string
    // A turn runs already: another listener of the same idle event opened
    // it. Its own end decides, and the left input stays tracked.
    if (agent.status !== 'idle') return
    const ids = left.get(sessionId)
    const turnFailed = failed.delete(sessionId)
    const opened = woken.get(sessionId)
    left.delete(sessionId)
    woken.delete(sessionId)
    if (ids === undefined || !turnFailed) return
    const queue = agent.inbox.nextTurn
    const first = queue[0]
    const last = queue.at(-1)
    if (first === undefined || last === undefined || !queue.some(message => ids.has(message.id as string))) return
    // The turn the last wake opened failed, and its message is first again.
    // Either DSH gave it back, because the turn failed before it took it (no
    // model, a failed system prompt, a failed step hook), or this hook sent
    // it back while the Claude turn ran. Another wake would go the same way
    // without end, so the queue waits for the owner, as after a stop. Only
    // the end of that Claude turn makes the next one different (PR #10
    // review, 2026-12-17 and 2026-12-24).
    if (first.id === opened?.id && (!opened.sentBack || target.isBusy(sessionId))) return
    let removed = false
    try {
      removed = agent.inbox.remove(last.id)
      if (removed) agent.followup(last)
    } catch (error) {
      onError(`dsh-claude: queued input of ${sessionId} could not open its turn: ${error instanceof Error ? error.message : String(error)}`)
      // `followup` throws only from its insertion or from the events before
      // its turn starts; the turn's own errors do not reach this call. So the
      // message is queued, or it went nowhere and goes back.
      if (removed && !agent.inbox.nextTurn.some(message => message.id === last.id)) {
        try {
          agent.inbox.append('next-turn', last)
        } catch (error) {
          onError(`dsh-claude: input for the next turn of ${sessionId} was not queued: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }
    // Left input still queued keeps its wake: the turn just opened can fail
    // too, and then nothing opens a turn for it (PR #10 review, 2026-12-17).
    // A run of failures ends with the queue or with the check above.
    woken.set(sessionId, { id: first.id as string, sentBack: false })
    const still = new Set(agent.inbox.nextTurn.map(message => message.id as string).filter(id => ids.has(id)))
    if (still.size > 0) left.set(sessionId, still)
  }

  /** Hand `messages` to the session's running Claude turn; whether it took
   *  them. `otherwise` says in a warning where input that failed goes. */
  const steer = async (sessionId: string, messages: UserMessage[], signal: AbortSignal, otherwise: string): Promise<boolean> => {
    if (!target.canSteer(sessionId)) return false
    try {
      const prompt = await resolveInputs(messages, attachments as SteeringAttachments, signal)
      return target.deliverSteering(sessionId, prompt, messages.map(message => message.id as string), messages.every(isNoticeMessage)) === 'delivered'
    } catch (error) {
      if (signal.aborted) throw error
      onError(`dsh-claude: input of ${sessionId} ${otherwise}: ${error instanceof Error ? error.message : String(error)}`)
      return false
    }
  }

  const stopStep = ctx.on('agent/pre-step', async (event, next) => {
    const decision = await next()
    if (decision.kind !== 'enter') return decision
    const { agent } = event
    const sessionId = agent.id as string
    if (!target.holdsSteps(agent)) return decision
    const prompts = event.messages.filter(message => isPromptMessage(message) && !target.wasSteered(sessionId, message.id as string))
    // The same split as the steering bridge: a sentinel wakeup waits for the
    // next turn even while Claude can take input.
    const joining = prompts.filter(joinsRunningTurn)
    /** The step without the input queued for the next turn. */
    const without = (waiting: readonly UserMessage[]) => {
      if (waiting.length === 0) return decision
      leave(agent, waiting, event.step <= 1)
      const moved = new Set(waiting.map(message => message.id))
      return { ...decision, messages: decision.messages.filter(message => !moved.has(message.id)) }
    }
    if (event.step <= 1) {
      // Step 1 opens a turn, and its input is that turn's prompt. Steps still
      // held belong to a turn that DSH ended between two steps (a stop, a
      // failure). They go on while that Claude turn runs and takes this
      // prompt as steering. A sentinel wakeup waits for that turn's end here
      // too (Codex on PR #10, 2026-12-17).
      const joined = target.canSteer(sessionId)
        && (joining.length === 0 || await steer(sessionId, joining, event.signal, 'waits for the next turn, or starts one'))
      if (joined) return without(prompts.filter(message => !joining.includes(message)))
      // The Claude turn runs but takes no prompt (its steering bound), and a
      // new turn would fail with ClaudeTurnBusyError: the held steps go on,
      // and the input waits for the next turn (2026-12-10; Codex on PR #10,
      // 2026-12-17).
      if (target.isBusy(sessionId)) return without(prompts)
      // The Claude turn ended, or its stop is on its way: the held steps are
      // dropped and the prompt starts a Claude turn, which waits for that
      // stop. Drawn as a continuation, they swallowed the prompt sent after a
      // stop (PR #10 review, 2026-12-17).
      target.dropSteps(agent)
      return decision
    }
    // A later step follows a step of the same turn, so the held steps are
    // this turn's, and input claimed for the step comes late.
    if (prompts.length === 0) return decision
    return without(joining.length > 0 && await steer(sessionId, joining, event.signal, 'is kept for the next turn')
      ? prompts.filter(message => !joining.includes(message))
      : prompts)
  })

  const stopTurn = ctx.on('session/event', (session, event) => {
    if (event.type !== 'turn/end') return
    const sessionId = session.id as string
    const reason = (event.data as { reason?: { kind?: string } }).reason
    if (reason?.kind !== 'error') {
      failed.delete(sessionId)
      woken.delete(sessionId)
    } else if (left.has(sessionId)) {
      failed.add(sessionId)
    }
  })

  const stopStatus = ctx.on('agent/status', ({ agent, status }) => {
    if (status !== 'idle' || !left.has(agent.id as string)) return
    // After the driver's own exit: it may still start the next turn itself.
    queueMicrotask(() => { wake(agent) })
  })

  return () => {
    stopStep()
    stopTurn()
    stopStatus()
    left.clear()
    failed.clear()
    woken.clear()
  }
}
