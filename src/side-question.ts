import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { CLAUDE_SIDE_QUESTION_PATH } from './constants.ts'
import { redactText } from './events.ts'
import { registerPluginRoute } from './http.ts'

const MAX_BODY_BYTES = 64 * 1024
const MAX_SESSION_ID_CHARS = 1_024
export const SIDE_QUESTION_MAX_CHARS = 8_000

/** `/btw` as the page draws it. It waits while it has no answer and no error. */
export interface SideQuestionView {
  readonly question: string
  readonly answer?: string
  readonly error?: string
}

/** Asks Claude Code. The answer is undefined when Claude Code gave none. */
export type AskSideQuestion = (sessionId: string, question: string, signal: AbortSignal) => Promise<string | undefined>

/** The last `/btw` of each session. It is no part of the conversation, so it
 *  lives in memory only, until the person closes it or the session goes. The
 *  answer travels on the projection stream: a wait of minutes holds no
 *  connection of the page, and a page that comes back still finds it. */
export class SideQuestionStore {
  readonly #entries = new Map<string, { readonly view: SideQuestionView; readonly controller: AbortController }>()
  readonly #listeners = new Set<(sessionId: string) => void>()
  readonly #ask: AskSideQuestion

  constructor(ask: AskSideQuestion) {
    this.#ask = ask
  }

  get(sessionId: string): SideQuestionView | undefined {
    return this.#entries.get(sessionId)?.view
  }

  subscribe(listener: (sessionId: string) => void): () => void {
    this.#listeners.add(listener)
    return () => { this.#listeners.delete(listener) }
  }

  /** A new question takes the place of the one before. */
  ask(sessionId: string, question: string): void {
    this.#entries.get(sessionId)?.controller.abort()
    const controller = new AbortController()
    const show = (view: SideQuestionView): void => {
      if (controller.signal.aborted) return
      this.#entries.set(sessionId, { view, controller })
      this.#changed(sessionId)
    }
    show({ question })
    this.#ask(sessionId, question, controller.signal).then(
      answer => { show(answer === undefined ? { question, error: 'Claude Code gave no answer.' } : { question, answer }) },
      (error: unknown) => { show({ question, error: redactText(error instanceof Error ? error.message : String(error)) }) },
    )
  }

  close(sessionId: string): void {
    const entry = this.#entries.get(sessionId)
    if (entry === undefined) return
    entry.controller.abort()
    this.#entries.delete(sessionId)
    this.#changed(sessionId)
  }

  #changed(sessionId: string): void {
    for (const listener of this.#listeners) listener(sessionId)
  }
}

/** `POST <path>` with `{ sessionId, question }` asks, and with `{ sessionId }`
 *  closes. The reply does not wait for the answer. */
export function registerSideQuestionRoute(ctx: Context, store: Pick<SideQuestionStore, 'ask' | 'close'>, ownsSession: (sessionId: string) => boolean): void {
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_SIDE_QUESTION_PATH,
    methods: ['POST'],
    budget: 'fast',
    handler: async io => {
      let body: { sessionId?: unknown; question?: unknown } | null
      try {
        body = await io.body<{ sessionId?: unknown; question?: unknown } | null>(MAX_BODY_BYTES)
      } catch {
        return { status: 400, value: { error: 'invalid-json' } }
      }
      const sessionId = body?.sessionId
      if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS) return { status: 400, value: { error: 'invalid-request' } }
      if (!ownsSession(sessionId)) return { status: 409, value: { error: 'session-unavailable' } }
      if (body?.question === undefined) {
        store.close(sessionId)
        return { status: 200, value: {} }
      }
      const question = typeof body.question === 'string' ? body.question.trim() : ''
      if (question.length === 0) return { status: 400, value: { error: 'invalid-request' } }
      if (question.length > SIDE_QUESTION_MAX_CHARS) return { status: 413, value: { error: 'too-long' } }
      store.ask(sessionId, question)
      return { status: 200, value: {} }
    },
  })
}
