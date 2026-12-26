import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { mountWaitingMessages } from '../../src/waiting-messages.ts'

type Target = 'next-turn' | 'next-step'
type Listener = (...args: never[]) => unknown

let ids = 0

/** A message as the page sends it: the Host puts the request id in its source. */
export function pageMessage(text: string, content: readonly object[] = []): UserMessage {
  const id = `m-${String(ids += 1)}`
  return { id, role: 'user', source: { kind: 'user', rpcId: `rpc-${id}` }, content: [{ type: 'text', text }, ...content] } as unknown as UserMessage
}

export const textOf = (message: UserMessage | undefined): string | undefined => {
  const block = message?.content[0]
  return block?.type === 'text' ? block.text : undefined
}

/** One DSH process with one session, as far as the queue goes. It writes the
 *  log and emits the events in the order of dsh-agent-loop: `mutate`, `clear`,
 *  `cancel`, `send` and `turn`. `log` outlives it, as the session file does. */
export class HostProcess {
  readonly warnings: string[] = []
  readonly agent: Agent
  /** What the Host gives a plugin: its events and its agents. */
  readonly ctx: Context
  readonly unmount: () => void
  now: number
  stopping = false
  /** The Host has no plugin records (or the plugin did not run). */
  records = true
  readonly #queues: Record<Target, UserMessage[]> = { 'next-turn': [], 'next-step': [] }
  readonly #listeners = new Map<string, Set<Listener>>()
  #appending = false
  #turn = 0
  #live = false

  constructor(readonly log: SessionEvent[], options: { readonly preset?: string; readonly agent?: Agent; readonly records?: boolean } = {}) {
    this.records = options.records ?? true
    this.now = (log.at(-1)?.time ?? 1_000) + 1_000
    for (const event of log) {
      if (event.type === 'agent/inbox/spliced') this.#queues[event.data.target].splice(event.data.start, event.data.removedCount ?? 0, ...event.data.inserted)
      if (event.type === 'turn/start') this.#turn = event.data.turn
    }
    const agent = options.agent ?? { id: 'session-1' }
    const queues = this.#queues
    const splice = (target: Target, start: number, count: number, inserted: readonly UserMessage[]): UserMessage[] => this.#mutate(target, start, count, inserted, true)
    this.agent = Object.assign(agent, {
      status: 'idle',
      session: {
        id: 'session-1',
        header: { cwd: '/workspace' },
        snapshotEvents: () => Object.freeze([...log]),
        append: (type: string, data: unknown) => this.append(type, data),
      },
      inbox: {
        get nextTurn() { return Object.freeze([...queues['next-turn']]) },
        get nextStep() { return Object.freeze([...queues['next-step']]) },
        splice,
        append: (target: Target, message: UserMessage) => { splice(target, queues[target].length, 0, [message]) },
        remove: (id: string) => this.#remove(id),
      },
      followup: (message: UserMessage) => { splice('next-turn', queues['next-turn'].length, 0, [message]) },
    }) as unknown as Agent
    this.ctx = {
      on: (name: string, listener: Listener) => {
        const set = this.#listeners.get(name) ?? new Set()
        this.#listeners.set(name, set.add(listener))
        return () => set.delete(listener)
      },
      agents: {
        get: () => (this.#live ? this.agent : undefined),
        list: () => (this.#live ? [this.agent] : []),
      },
    } as unknown as Context
    this.unmount = mountWaitingMessages(this.ctx, {
      ownsSession: () => (options.preset ?? 'claude') === 'claude',
      hostStopping: () => this.stopping,
      recordWriter: () => (this.records ? (type, data) => this.append(type, data).seq : undefined),
      warn: message => { this.warnings.push(message) },
    })
  }

  append(type: string, data: unknown): SessionEvent {
    if (this.#appending) throw new Error('session append cannot reenter while another append is being published')
    const event = { type, data, seq: this.log.length, time: this.now } as unknown as SessionEvent
    this.#appending = true
    this.log.push(event)
    this.#emit('session/event', this.agent.session, event)
    this.#appending = false
    return event
  }

  /** The session is loaded and its agent announced. */
  open(): this {
    if (this.log.length > 0) this.append('session/end-seed', {})
    this.#live = true
    this.#emit('agent/created', { agent: this.agent, source: 'resume' })
    return this
  }

  /** The turn that the driver opens: it takes the first message of the queue. */
  startTurn(): UserMessage | undefined {
    this.#turn += 1
    this.append('turn/start', { turn: this.#turn })
    const taken = this.#mutate('next-turn', 0, 1, [], false)
    this.append('step/start', { turn: this.#turn, step: 1 })
    this.#setStatus('running')
    return taken[0]
  }

  endTurn(reason: object = { kind: 'completed' }): void {
    this.append('step/end', { turn: this.#turn, step: 1 })
    this.append('turn/end', { turn: this.#turn, reason })
    this.#setStatus('idle')
  }

  /** The page deletes one waiting message. */
  delete(message: UserMessage): void {
    if (!this.#remove(message.id)) throw new Error('not in the queue')
  }

  /** A normal stop: the queue is cleared, then the turn is aborted and ends. */
  stop(turnEndsAfterMs = 100): void {
    this.stopping = true
    this.#mutate('next-step', 0, this.#queues['next-step'].length, [], true)
    this.#mutate('next-turn', 0, this.#queues['next-turn'].length, [], true)
    this.now += turnEndsAfterMs
    if (this.agent.status === 'running') this.endTurn({ kind: 'aborted', reason: { kind: 'disposed' } })
    this.unmount()
  }

  get waiting(): Array<string | undefined> {
    return this.#queues['next-turn'].map(textOf)
  }

  #setStatus(status: 'idle' | 'running'): void {
    Object.assign(this.agent, { status })
  }

  #remove(id: string): boolean {
    for (const target of ['next-turn', 'next-step'] as const) {
      const at = this.#queues[target].findIndex(message => message.id === id)
      if (at < 0) continue
      this.#mutate(target, at, 1, [], true)
      return true
    }
    return false
  }

  #mutate(target: Target, start: number, count: number, inserted: readonly UserMessage[], discard: boolean): UserMessage[] {
    if (count === 0 && inserted.length === 0) return []
    const pending = new Set([...this.#queues['next-turn'], ...this.#queues['next-step']].map(message => message.id))
    for (const message of inserted) if (pending.has(message.id)) throw new Error(`message "${message.id}" is already pending`)
    const removed = this.#queues[target].splice(start, count, ...inserted)
    this.append('agent/inbox/spliced', {
      target,
      start,
      ...(removed.length === 0 ? {} : { removedCount: removed.length }),
      inserted: [...inserted],
      ...(discard && removed.length > 0 ? { outcome: 'canceled' } : {}),
    })
    for (const message of inserted) this.#emit('agent/inbox/inserted', { agent: this.agent, message })
    return removed
  }

  #emit(name: string, ...args: unknown[]): void {
    for (const listener of [...this.#listeners.get(name) ?? []]) (listener as (...args: unknown[]) => unknown)(...args)
  }
}
