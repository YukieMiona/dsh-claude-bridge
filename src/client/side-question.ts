import { askClaude } from './ask-api.ts'

/** The last `/btw` of one session. It lives in this page only. */
export interface SideQuestion {
  readonly question: string
  readonly answer?: string
  readonly error?: string
}

/** The side question of each session, for the card above its composer. A new
 *  question takes the place of the one before. */
export class SideQuestionStore {
  readonly #entries = new Map<string, { readonly value: SideQuestion; readonly controller: AbortController }>()
  readonly #listeners = new Set<() => void>()
  readonly #failed: () => string

  constructor(failed: () => string) {
    this.#failed = failed
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  get(sessionId: string): SideQuestion | undefined {
    return this.#entries.get(sessionId)?.value
  }

  ask(sessionId: string, question: string): void {
    this.#entries.get(sessionId)?.controller.abort()
    const controller = new AbortController()
    const settle = (value: SideQuestion): void => {
      if (!controller.signal.aborted) this.#set(sessionId, value, controller)
    }
    this.#set(sessionId, { question }, controller)
    let answer = ''
    askClaude(sessionId, { question }, progress => { if (progress.type === 'text') answer += progress.text }, controller.signal).then(
      () => { settle({ question, answer }) },
      (error: unknown) => { settle({ question, error: error instanceof Error ? error.message : this.#failed() }) },
    )
  }

  close(sessionId: string): void {
    this.#entries.get(sessionId)?.controller.abort()
    this.#entries.delete(sessionId)
    this.#notify()
  }

  #set(sessionId: string, value: SideQuestion, controller: AbortController): void {
    this.#entries.set(sessionId, { value, controller })
    this.#notify()
  }

  #notify(): void {
    for (const listener of this.#listeners) listener()
  }
}
