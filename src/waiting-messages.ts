import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { QUEUE_DELETE_RECORD_TYPE } from './constants.ts'
import { isAutoResumeMessage } from './prompt-sources.ts'
import { SUPERVISOR_TURN_LABELS } from './turn-labels.ts'

/** DSH ends its process this long after the stop signal
 *  (`PROCESS_SHUTDOWN_TIMEOUT_MS`), so the `turn/end` of a stop is never
 *  further than this from the moment the stop emptied the queue. */
const HOST_STOP_LIMIT_MS = 5_000

/** Whether a person sent this message from the page. The page's request id is
 *  the mark: the prompts this plugin writes have the same `user` source, but
 *  no request id. */
function isPageMessage(message: UserMessage): boolean {
  return message.source.kind === 'user' && 'rpcId' in message.source
}

/** The messages of a person that the last stop of DSH took out of the queue.
 *
 *  A stop cancels each agent with `disposed`, which clears its queue and then
 *  aborts the turn (dsh-agent-loop `cancel`). The clear writes one `canceled`
 *  splice of `next-turn`, always the last one of that turn, and the turn then
 *  ends as `aborted` by `disposed`. A delete by a person writes the same
 *  splice. Three things tell it apart:
 *  - a delete that leaves other messages is not the last splice, because the
 *    clear after it writes one more;
 *  - a delete that empties the queue has a delete record (`mountWaitingMessages`);
 *  - without that record, a splice further than `HOST_STOP_LIMIT_MS` from the
 *    end of the turn is not of the stop.
 *
 *  A message that the log queues again later is not lost any more. A turn
 *  after the stop, or a fork of the session, leaves nothing to give back. */
export function messagesLostAtStop(events: readonly SessionEvent[]): UserMessage[] {
  const queue: UserMessage[] = []
  let removal: { readonly seq: number; readonly time: number; readonly messages: UserMessage[] } | undefined
  let lost: UserMessage[] = []
  for (const event of events) {
    // Plugin records are outside the Host's event map.
    if ((event.type as string) === QUEUE_DELETE_RECORD_TYPE) {
      if ((event.data as { splice?: unknown }).splice === removal?.seq) removal = undefined
      continue
    }
    switch (event.type) {
      case 'agent/inbox/spliced': {
        const { target, start, removedCount = 0, inserted, outcome } = event.data
        const queuedAgain = new Set(inserted.map(message => message.id))
        lost = lost.filter(message => !queuedAgain.has(message.id))
        if (removal !== undefined) removal = { ...removal, messages: removal.messages.filter(message => !queuedAgain.has(message.id)) }
        if (target !== 'next-turn') break
        const removed = queue.splice(start, removedCount, ...inserted)
        if (outcome === 'canceled' && inserted.length === 0) removal = { seq: event.seq, time: event.time, messages: removed }
        break
      }
      case 'turn/start':
        removal = undefined
        lost = []
        break
      case 'turn/end': {
        const { reason } = event.data
        const stopped = reason.kind === 'aborted' && reason.reason.kind === 'disposed'
        lost = stopped && removal !== undefined && event.time - removal.time <= HOST_STOP_LIMIT_MS ? removal.messages : []
        removal = undefined
        break
      }
      case 'session/end-seed':
        // The log up to here is a copy of another session's.
        if (event.data.inherited === true) lost = []
        break
      default:
        break
    }
  }
  return lost.filter(isPageMessage)
}

/** Whether this message opens the turn that goes on with the work a restart
 *  cut short: the Host's auto-resume, or this plugin's label of a turn that
 *  Claude runs already. */
function continuesEarlierWork(message: UserMessage): boolean {
  if (isAutoResumeMessage(message)) return true
  const block = message.content[0]
  return block?.type === 'text' && SUPERVISOR_TURN_LABELS.has(block.text)
}

export interface WaitingMessagesHost {
  /** Whether the agent runs Claude Code. */
  ownsSession(agent: Agent): boolean
  hostStopping(): boolean
  /** Writes plugin records into a session, or undefined on a Host without them. */
  recordWriter(session: unknown): ((type: string, data: object) => number) | undefined
  warn(message: string): void
}

/** Give a Claude session the messages back that waited in its queue when DSH
 *  stopped, and record what the next start needs to do the same. */
export function mountWaitingMessages(ctx: Context, host: WaitingMessagesHost): () => void {
  /** By agent, the ids given back. */
  const returned = new WeakMap<Agent, ReadonlySet<string>>()

  const guarded = (agent: Agent, failure: string, step: () => void): void => {
    try {
      step()
    } catch (error) {
      host.warn(`dsh-claude: ${failure} in ${agent.id as string}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const giveBack = (agent: Agent): void => {
    guarded(agent, 'messages that waited when DSH stopped are not back in the queue', () => {
      if (!host.ownsSession(agent)) return
      const lost = messagesLostAtStop(agent.session.snapshotEvents())
      if (lost.length === 0) return
      returned.set(agent, new Set(lost.map(message => message.id as string)))
      agent.inbox.splice('next-turn', agent.inbox.nextTurn.length, 0, lost)
    })
  }

  const stopCreated = ctx.on('agent/created', ({ agent }) => {
    giveBack(agent)
    return undefined
  })

  // DSH takes the first message of the queue for the next turn. The turn that
  // goes on with the earlier work is asked for after the messages are back,
  // so it moves in front of them.
  const stopInserted = ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    const ids = returned.get(agent)
    if (ids === undefined || !continuesEarlierWork(message)) return
    guarded(agent, 'a message that waited goes before the rest of the earlier turn', () => {
      const queue = agent.inbox.nextTurn
      const first = queue.findIndex(waiting => ids.has(waiting.id as string))
      const at = queue.findIndex(waiting => waiting.id === message.id)
      if (first < 0 || at < first) return
      if (agent.inbox.remove(message.id)) agent.inbox.splice('next-turn', first, 0, [message])
    })
  })

  // A delete that empties the queue of a running turn looks like the clear of
  // a stop in the log, so a record says which one it was.
  const stopSpliced = ctx.on('session/event', (session, event) => {
    if (event.type !== 'agent/inbox/spliced') return
    const { target, outcome, inserted } = event.data
    if (target !== 'next-turn' || outcome !== 'canceled' || inserted.length > 0 || host.hostStopping()) return
    // The session refuses an append while it publishes another one.
    queueMicrotask(() => {
      const agent = ctx.agents.get(session.id)
      if (agent === undefined || agent.status !== 'running') return
      guarded(agent, 'a deleted message can come back after a restart', () => {
        if (agent.inbox.nextTurn.length > 0 || !host.ownsSession(agent)) return
        host.recordWriter(session)?.(QUEUE_DELETE_RECORD_TYPE, { splice: event.seq })
      })
    })
  })

  for (const agent of ctx.agents.list()) giveBack(agent)

  return () => {
    stopCreated()
    stopInserted()
    stopSpliced()
  }
}
