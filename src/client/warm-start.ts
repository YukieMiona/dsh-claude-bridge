/** Ask the Host to start Claude when the person begins to write, so that the
 *  start runs while they type (server warm-start-routes.ts). */
import { CLAUDE_WARM_PATH } from '../constants.ts'
import { COMPOSER, sessionOf } from './composer-keys.ts'
import { pluginWrite } from './plugin-transport.ts'

/** How long one request stands for a session. The Host starts nothing for a
 *  session whose Claude runs, so a repeat costs one small request. */
const ASK_AGAIN_MS = 60_000

export interface WarmStartOptions {
  readonly document: Pick<Document, 'addEventListener' | 'removeEventListener'>
  /** Whether this plugin owns the session. */
  owns(sessionId: string): boolean
  readonly now?: () => number
  readonly send?: (sessionId: string) => void
}

function sendWarmRequest(sessionId: string): void {
  void pluginWrite(CLAUDE_WARM_PATH, 'fast', undefined, { json: { sessionId } }).catch(() => undefined)
}

export function watchFirstInput(options: WarmStartOptions): () => void {
  const now = options.now ?? Date.now
  const send = options.send ?? sendWarmRequest
  const asked = new Map<string, number>()
  // Before the editor sees it: a rich editor cancels the event and draws the text itself.
  const onInput = (event: Event): void => {
    const target = event.target as Element | null
    if (typeof target?.closest !== 'function' || target.closest(COMPOSER) === null) return
    const sessionId = sessionOf(target)
    if (sessionId === undefined || now() - (asked.get(sessionId) ?? -Infinity) < ASK_AGAIN_MS || !options.owns(sessionId)) return
    asked.set(sessionId, now())
    send(sessionId)
  }
  options.document.addEventListener('beforeinput', onInput, true)
  return () => { options.document.removeEventListener('beforeinput', onInput, true) }
}
