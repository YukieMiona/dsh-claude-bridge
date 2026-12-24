import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { CLAUDE_WARM_PATH } from './constants.ts'
import { registerPluginRoute } from './http.ts'

const MAX_BODY_BYTES = 4 * 1024
const MAX_SESSION_ID_CHARS = 1_024

/** `POST <path>` with `{ sessionId }`: the person began to write in a session.
 *  A cold Claude Code takes many seconds before it can take a message, so it
 *  starts now. The reply does not wait for it, and a start that fails is not
 *  an error here: the turn starts its own process and reports what is wrong.
 *
 *  @param warm - starts Claude for one session of this plugin; undefined for
 *  any other session. */
export function registerClaudeWarmRoute(ctx: Context, warm: (sessionId: string) => Promise<unknown> | undefined): void {
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_WARM_PATH,
    methods: ['POST'],
    budget: 'fast',
    handler: async io => {
      let sessionId: unknown
      try {
        sessionId = (await io.body<{ sessionId?: unknown } | null>(MAX_BODY_BYTES))?.sessionId
      } catch {
        return { status: 400, value: { error: 'invalid-json' } }
      }
      if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > MAX_SESSION_ID_CHARS) {
        return { status: 400, value: { error: 'invalid-request' } }
      }
      const starting = warm(sessionId)
      if (starting === undefined) return { status: 404, value: { error: 'session-unavailable' } }
      starting.catch(() => undefined)
      return { status: 200, value: {} }
    },
  })
}
