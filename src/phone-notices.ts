/**
 * Phone notices: when a Claude turn ends, or a session asks for a permission
 * or an answer, one JSON notice goes to the person's webhook (ntfy, Home
 * Assistant) after a wait, so it arrives with no DSH page open. An answer
 * inside the wait drops the notice of an ask, and a new message drops the
 * notice of a turn. Off until an address is saved.
 *
 * The webhook half of dsh-oh-my-claude `src/adapter/notify.ts` and
 * `src/notify-store.ts` (MIT, lcestou), without Web Push.
 *
 * The address is a secret. It stays in its own file and appears in no log, no
 * error text and no route answer. A notice carries one fixed line: no prompt,
 * answer, command, path or tool output. The session title goes with it only
 * when the person asks for it: DSH can use the first message as the title.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-agent'
import type { Session } from '@deepseek-ai/dsh-session'
import type {} from '@deepseek-ai/dsh-user-approval'
import type {} from '@deepseek-ai/dsh-user-questions'
import {
  PHONE_NOTICE_DEFAULT_DELAY, PHONE_NOTICE_DELAYS, PHONE_NOTICE_URL_MAX,
  type PhoneNoticeDelay, type PhoneNoticeResult, type SessionNoticeEvent,
} from './constants.ts'
import { permissionQuestionTools } from './permission.ts'

const TITLE_MAX = 120
export const PHONE_NOTICE_TIMEOUT_MS = 10_000

export type PhoneNoticeLanguage = 'zh' | 'en'

export interface PhoneNoticeConfig {
  /** The webhook address. */
  readonly url: string
  /** The origin of the browser that saved the form. */
  readonly origin: string
  readonly language: PhoneNoticeLanguage
  readonly delayMs: PhoneNoticeDelay
  readonly withTitle: boolean
}

type NoticeEvent = SessionNoticeEvent | 'test'

const MESSAGES: Readonly<Record<PhoneNoticeLanguage, Readonly<Record<NoticeEvent, string>>>> = {
  en: {
    finished: 'Claude finished its turn.',
    failed: 'The Claude turn failed.',
    permission: 'Claude is waiting for your permission.',
    question: 'Claude is waiting for your answer.',
    test: 'This is a test notice.',
  },
  zh: {
    finished: 'Claude 已完成这一轮。',
    failed: 'Claude 这一轮出错了。',
    permission: 'Claude 在等你批准。',
    question: 'Claude 在等你回答。',
    test: '这是一条测试通知。',
  },
}

export function phoneNoticeDelay(value: unknown): PhoneNoticeDelay | undefined {
  return PHONE_NOTICE_DELAYS.find(delay => delay === value)
}

function httpUrl(value: string): URL | undefined {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : undefined
  } catch {
    return undefined
  }
}

/** The address to save, or why it is refused. A user name or password in the
 *  address is refused too: `fetch` cannot send such a request. */
export function webhookUrl(value: unknown): { url: string } | { error: 'bad-url' | 'long-url' } {
  if (typeof value !== 'string') return { error: 'bad-url' }
  if (value.length > PHONE_NOTICE_URL_MAX) return { error: 'long-url' }
  const url = httpUrl(value.trim())
  return url === undefined || url.username !== '' || url.password !== '' ? { error: 'bad-url' } : { url: value.trim() }
}

export function browserOrigin(value: unknown): string | undefined {
  return typeof value === 'string' && value.length <= PHONE_NOTICE_URL_MAX ? httpUrl(value)?.origin : undefined
}

function parseConfig(text: string): PhoneNoticeConfig | undefined {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // The parser's message quotes the file, and the file holds the address.
    return undefined
  }
  if (value === null || typeof value !== 'object') return undefined
  const saved = value as Record<string, unknown>
  const address = webhookUrl(saved.url)
  const origin = browserOrigin(saved.origin)
  if ('error' in address || origin === undefined) return undefined
  return {
    url: address.url,
    origin,
    language: saved.language === 'zh' ? 'zh' : 'en',
    delayMs: phoneNoticeDelay(saved.delayMs) ?? PHONE_NOTICE_DEFAULT_DELAY,
    withTitle: saved.withTitle === true,
  }
}

/** The saved webhook, in a file only its owner can read. Read on each use, so
 *  a deleted address is off at once. */
export class PhoneNoticeStore {
  readonly #file: string
  #changes: Promise<unknown> = Promise.resolve()

  constructor(file: string) {
    this.#file = file
  }

  async read(): Promise<PhoneNoticeConfig | undefined> {
    try {
      return parseConfig(await readFile(this.#file, 'utf8'))
    } catch {
      return undefined
    }
  }

  /** @param edit - the new state for the saved one; undefined leaves the file alone. */
  change(edit: (saved: PhoneNoticeConfig | undefined) => PhoneNoticeConfig | undefined): Promise<PhoneNoticeConfig | undefined> {
    return this.#inTurn(async () => {
      const next = edit(await this.read())
      if (next !== undefined) await this.write(next)
      return next
    })
  }

  clear(): Promise<void> {
    return this.#inTurn(() => rm(this.#file, { force: true }))
  }

  /** Changes run one after another: each starts from what the one before left. */
  #inTurn<T>(work: () => Promise<T>): Promise<T> {
    const done = this.#changes.then(work)
    this.#changes = done.catch(() => undefined)
    return done
  }

  async write(config: PhoneNoticeConfig): Promise<void> {
    await mkdir(dirname(this.#file), { recursive: true })
    const temporary = `${this.#file}.${randomUUID()}.tmp`
    try {
      await writeFile(temporary, `${JSON.stringify(config)}\n`, { mode: 0o600, flag: 'wx' })
      await rename(temporary, this.#file)
    } finally {
      await rm(temporary, { force: true })
    }
  }
}

/** One notice before its words are chosen. */
export interface PhoneNotice {
  readonly sessionId: string
  readonly event: NoticeEvent
  /** The tool a permission is for. */
  readonly tool?: string | undefined
  /** Read at send time: a title is often written after the first turn. */
  readonly title: () => string | undefined
}

function errorCode(error: unknown): string {
  if (error instanceof Error && error.name === 'TimeoutError') return 'timeout'
  const code = (error as { cause?: { code?: unknown } } | null)?.cause?.code
  // Only a code: an error message can quote the address.
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]*$/.test(code) ? code : 'unreachable'
}

/** POST one notice, once, without following a redirect. Never throws. */
export async function sendPhoneNotice(
  config: PhoneNoticeConfig,
  notice: PhoneNotice,
  at: number,
  timeoutMs = PHONE_NOTICE_TIMEOUT_MS,
): Promise<PhoneNoticeResult> {
  try {
    const title = Array.from((config.withTitle ? notice.title()?.trim() : undefined) || 'Claude').slice(0, TITLE_MAX).join('')
    const response = await fetch(config.url, {
      method: 'POST',
      // ntfy opens `Click` on a tap; other receivers ignore it.
      headers: { 'content-type': 'application/json', click: config.origin },
      body: JSON.stringify({
        source: 'dsh-claude-link',
        event: notice.event,
        session: notice.sessionId,
        title,
        message: MESSAGES[config.language][notice.event],
        ...(notice.event === 'permission' && notice.tool !== undefined ? { tool: notice.tool } : {}),
        url: config.origin,
        at,
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    })
    await response.body?.cancel().catch(() => undefined)
    return { ok: response.ok, detail: `HTTP ${response.status}` }
  } catch (error) {
    return { ok: false, detail: errorCode(error) }
  }
}

interface Waiting {
  readonly notice: PhoneNotice
  readonly at: number
}

/** The notices of one session that nobody saw yet, oldest first. Only the
 *  newest has a timer; when it is dropped, the one before it is next. */
interface SessionNotices {
  readonly waiting: Waiting[]
  timer?: ReturnType<typeof setTimeout>
}

/** Sends at most one notice for each session at a time. Waiting notices live
 *  in memory only, so a Host restart drops them. */
export class PhoneNotifier {
  readonly #store: Pick<PhoneNoticeStore, 'read'>
  readonly #warn: (message: string) => void
  readonly #sessions = new Map<string, SessionNotices>()

  constructor(options: { store: Pick<PhoneNoticeStore, 'read'>; warn: (message: string) => void }) {
    this.#store = options.store
    this.#warn = options.warn
  }

  /** The result drops this notice and leaves the others of the session. */
  schedule(notice: PhoneNotice): () => void {
    const { sessionId } = notice
    const mine: Waiting = { notice, at: Date.now() }
    const session = this.#sessions.get(sessionId) ?? { waiting: [] }
    this.#sessions.set(sessionId, session)
    session.waiting.push(mine)
    this.#arm(sessionId, session)
    return () => { this.#drop(sessionId, waiting => waiting === mine) }
  }

  /** The person wrote in the session: they know that its turn ended. A
   *  permission or a question stays open until it is answered. */
  dropEnded(sessionId: string): void {
    this.#drop(sessionId, ({ notice }) => notice.event === 'finished' || notice.event === 'failed')
  }

  cancel(sessionId: string): void {
    clearTimeout(this.#sessions.get(sessionId)?.timer)
    this.#sessions.delete(sessionId)
  }

  dispose(): void {
    for (const sessionId of [...this.#sessions.keys()]) this.cancel(sessionId)
  }

  #drop(sessionId: string, which: (waiting: Waiting) => boolean): void {
    const session = this.#sessions.get(sessionId)
    if (session === undefined) return
    const newest = session.waiting.at(-1)
    session.waiting.splice(0, session.waiting.length, ...session.waiting.filter(waiting => !which(waiting)))
    if (session.waiting.length === 0) this.cancel(sessionId)
    else if (session.waiting.at(-1) !== newest) this.#arm(sessionId, session)
  }

  #isNext(sessionId: string, waiting: Waiting): boolean {
    return this.#sessions.get(sessionId)?.waiting.at(-1) === waiting
  }

  #arm(sessionId: string, session: SessionNotices): void {
    clearTimeout(session.timer)
    const next = session.waiting.at(-1)
    if (next === undefined) return
    void this.#store.read().then(config => {
      if (!this.#isNext(sessionId, next)) return
      if (config === undefined) {
        this.cancel(sessionId)
        return
      }
      clearTimeout(session.timer)
      session.timer = setTimeout(() => { void this.#send(next) }, Math.max(0, next.at + config.delayMs - Date.now()))
      session.timer.unref?.()
    })
  }

  async #send(next: Waiting): Promise<void> {
    const { sessionId } = next.notice
    // Read again: the address can be deleted or changed during the wait.
    const config = await this.#store.read()
    if (!this.#isNext(sessionId, next)) return
    // One notice brings the person back: the older ones of the session go with it.
    this.cancel(sessionId)
    if (config === undefined) return
    const result = await sendPhoneNotice(config, next.notice, next.at)
    if (!result.ok) this.#warn(`dsh-claude: phone notice not sent: ${result.detail}`)
  }
}

/** The newest `session/title` of the log. */
function titleOf(session: Session): string | undefined {
  const events = session.snapshotEvents()
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if ((event?.type as string | undefined) !== 'session/title') continue
    const title = (event?.data as { title?: unknown }).title
    return typeof title === 'string' ? title : undefined
  }
  return undefined
}

/** Turn the Host's events of this plugin's sessions into notices. */
export function mountPhoneNotices(
  ctx: Context,
  options: { notifier: PhoneNotifier; ownsSession: (sessionId: string) => boolean },
): () => void {
  const { notifier, ownsSession } = options
  /** Open approvals, by id: how to drop the notice of each. */
  const approvals = new Map<string, () => void>()
  const notify = (session: Session, event: SessionNoticeEvent, tool?: string): (() => void) =>
    notifier.schedule({ sessionId: session.id as string, event, tool, title: () => titleOf(session) })

  const stopEvents = ctx.on('session/event', (session, event) => {
    const sessionId = session.id as string
    switch (event.type) {
      case 'turn/start':
        notifier.cancel(sessionId)
        return
      case 'approval/asked': {
        if (!ownsSession(sessionId)) return
        // A plan review is a question to the person, not a tool to allow.
        const plan = event.data.toolName === 'ExitPlanMode'
        approvals.set(event.data.id, notify(session, plan ? 'question' : 'permission', event.data.toolName))
        return
      }
      case 'approval/decided':
        approvals.get(event.data.id)?.()
        approvals.delete(event.data.id)
        return
      case 'turn/end': {
        notifier.cancel(sessionId)
        // A subagent's turn ends inside its parent's work.
        if (!ownsSession(sessionId) || session.header.origin === 'subagent') return
        const reason = event.data.reason.kind
        // `aborted` is a stop; `interrupted` and `forked` close old logs.
        if (reason === 'completed' || reason === 'max-tokens') notify(session, 'finished')
        else if (reason === 'error' || reason === 'blocked') notify(session, 'failed')
      }
    }
  })

  // Every message of the person passes the inbox, a steered one too; the
  // latter leaves no `user/message` event under the plugin renderer.
  const stopMessages = ctx.on('agent/inbox/inserted', ({ agent, message }) => {
    if (message.source?.kind === 'user') notifier.dropEnded(agent.id as string)
  })

  // Questions leave no session event, so watch the request on its way to the
  // page. First in line: the answerer that takes it calls no later listener.
  const stopQuestions = ctx.on('user-questions/request', async (request, next) => {
    const { agent, signal } = request
    if (agent === undefined || !ownsSession(agent.id as string)) return next()
    const question = request.questions[0]
    const permission = question?.intent?.kind === 'approval'
    const drop = notify(
      agent.session,
      permission ? 'permission' : 'question',
      question === undefined ? undefined : permissionQuestionTools.get(question),
    )
    signal?.addEventListener('abort', drop, { once: true })
    try {
      return await next()
    } finally {
      signal?.removeEventListener('abort', drop)
      drop()
    }
  }, { prepend: true })

  return () => {
    stopEvents()
    stopMessages()
    stopQuestions()
    notifier.dispose()
  }
}
