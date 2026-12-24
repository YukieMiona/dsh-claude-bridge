import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import {
  CLAUDE_PHONE_NOTICE_PATH, CLAUDE_PHONE_NOTICE_TEST_PATH, PHONE_NOTICE_DEFAULT_DELAY,
  type PhoneNoticeStatus,
} from './constants.ts'
import { registerPluginRoute, type PluginRouteIo } from './http.ts'
import {
  browserOrigin, phoneNoticeDelay, sendPhoneNotice, webhookUrl,
  type PhoneNoticeConfig, type PhoneNoticeStore,
} from './phone-notices.ts'

/** Room for the longest address the route names as too long. */
const MAX_BODY_BYTES = 16 * 1024

type Reply = { status: number; value: unknown }

/** What the page may know: the host of the address, never the address. */
function statusOf(config: PhoneNoticeConfig | undefined): PhoneNoticeStatus {
  return config === undefined
    ? { configured: false, delayMs: PHONE_NOTICE_DEFAULT_DELAY, withTitle: false }
    : { configured: true, host: new URL(config.url).hostname, delayMs: config.delayMs, withTitle: config.withTitle }
}

const refused = (error: string): Reply => ({ status: 400, value: { error } })

async function readInput(io: PluginRouteIo): Promise<Record<string, unknown> | undefined> {
  try {
    const value = await io.body<unknown>(MAX_BODY_BYTES)
    return value !== null && typeof value === 'object' ? value as Record<string, unknown> : undefined
  } catch {
    // A parse error quotes the body, and the body can hold the address.
    return undefined
  }
}

/** Errors answer a fixed code: their text can hold the address. */
function guarded(handler: (io: PluginRouteIo) => Promise<Reply>): (io: PluginRouteIo) => Promise<Reply> {
  return async io => {
    try {
      return await handler(io)
    } catch {
      return { status: 500, value: { error: 'phone-notice-unavailable' } }
    }
  }
}

/** `GET` reads the state, `POST {url, origin, language}` saves the webhook,
 *  `PATCH {delayMs}` or `PATCH {withTitle}` changes one choice, `DELETE`
 *  turns notices off. `POST <path>/test` sends one notice at once and answers
 *  what the receiver said. */
export function registerClaudePhoneNoticeRoutes(ctx: Context, store: PhoneNoticeStore): void {
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_PHONE_NOTICE_PATH,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    budget: 'fast',
    handler: guarded(async io => {
      if (io.method === 'GET') return { status: 200, value: statusOf(await store.read()) }
      if (io.method === 'DELETE') {
        await store.clear()
        return { status: 200, value: statusOf(undefined) }
      }
      const input = await readInput(io)
      if (input === undefined) return refused('invalid-request')
      let edit: (saved: PhoneNoticeConfig | undefined) => PhoneNoticeConfig | undefined
      if (io.method === 'PATCH') {
        const delayMs = phoneNoticeDelay(input.delayMs)
        const { withTitle } = input
        const choice = typeof withTitle === 'boolean' ? { withTitle } : delayMs !== undefined ? { delayMs } : undefined
        if (choice === undefined) return refused('invalid-request')
        edit = saved => saved && { ...saved, ...choice }
      } else {
        const address = webhookUrl(input.url)
        if ('error' in address) return refused(address.error)
        const origin = browserOrigin(input.origin)
        if (origin === undefined) return refused('invalid-request')
        edit = saved => ({
          url: address.url,
          origin,
          language: input.language === 'zh' ? 'zh' : 'en',
          delayMs: saved?.delayMs ?? PHONE_NOTICE_DEFAULT_DELAY,
          withTitle: saved?.withTitle ?? false,
        })
      }
      const next = await store.change(edit)
      if (next === undefined) return refused('invalid-request')
      return { status: 200, value: statusOf(next) }
    }),
  })
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_PHONE_NOTICE_TEST_PATH,
    methods: ['POST'],
    // The send has its own 10 s limit, longer than a `fast` budget.
    budget: 'git',
    handler: guarded(async () => {
      const config = await store.read()
      if (config === undefined) return refused('off')
      const result = await sendPhoneNotice(config, { sessionId: '', event: 'test', title: () => undefined }, Date.now())
      return { status: 200, value: result }
    }),
  })
}
