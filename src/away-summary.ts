/** A short recap for an owner who comes back to a Claude session.
 *
 *  Claude Code's terminal shows a recap after the user was away; this is the
 *  same idea for the DSH page. The live Claude process must not answer it,
 *  for the same reasons as the session title (session-title.ts) and the
 *  Timeline report (timeline-report.ts): the question would land in the
 *  user's transcript and context. A separate one-shot turn reads a flattened,
 *  size-capped copy of what the session log holds since the owner left.
 *
 *  Route: the Claude subscription, on the title tier. The Settings page can put
 *  the OpenCode Go route (go-route.ts) first. It is not the default, because it
 *  sends a wider slice of session text than a title to another provider.
 *
 *  The turn loads no settings file, so that no hook, plugin or rule of the
 *  user runs in it. It takes the endpoint, the credentials and the proxy that
 *  a conversation ends up with: the process environment without the
 *  credentials of the Host, with those of the user settings over it. Without
 *  them the session text would go to another provider than the one the user
 *  set up; with a credential of the Host it would go to that account.
 *
 *  Behind a gateway the `haiku` alias can name a routing group that also
 *  serves other upstreams. So the recap then asks for magpie's subscription
 *  model id. A gateway that does not know the id fails the recap, and nothing
 *  is sent elsewhere. */
import { tmpdir } from 'node:os'
import { query as claudeQuery, type Options as ClaudeOptions, type Query } from '@anthropic-ai/claude-agent-sdk'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { userSettingsEnv } from './claude-proxy.ts'
import { RECAP_RECORD_TYPE, type RecapRouteChoice } from './constants.ts'
import { redactText } from './events.ts'
import { attemptController, goRoute } from './go-route.ts'
import { SESSION_TITLE_GO_MODEL, SESSION_TITLE_MODEL } from './session-title.ts'
import { scrubClaudeSpawnEnv } from './spawn.ts'
import { SCHEDULED_TURN_ALREADY_SHOWN } from './supervisor.ts'

/** Lines the plugin writes in place of an answer; they report no work. */
const PLACEHOLDER_ANSWERS: ReadonlySet<string> = new Set([SCHEDULED_TURN_ALREADY_SHOWN])

/** The title tier: cheap, and it writes in the language it reads. */
export const AWAY_RECAP_MODEL = SESSION_TITLE_MODEL
/** Backstop: a cold CLI start plus one Haiku reply routinely passes ten
 *  seconds (session-title.ts). */
export const AWAY_RECAP_TIMEOUT_MS = 60_000
/** Session text sent, counted from the newest message. */
export const AWAY_CONTEXT_MAX_CHARS = 12_000
/** The recap the page draws: at most this many characters and 3 sentences. */
export const RECAP_MAX_CHARS = 400
const RECAP_MAX_SENTENCES = 3

const RECAP_SYSTEM_PROMPT = 'You write a short recap for a user who stepped away from a coding session and has come back. Use only facts in the record. Answer with the recap only.'
const RECAP_QUESTION = 'In 1 to 3 short sentences, in the language the user writes in, say what happened while the user was away: what finished, what failed, and what now waits on the user.'

/** One model route for the recap turn. `env` replaces the process
 *  environment when set. */
export interface RecapRoute {
  readonly model: string
  readonly env?: Record<string, string | undefined>
}

/** magpie's id for Haiku on the signed-in Claude Code subscription. Its
 *  `auto/` group ids may pick another provider. */
export const GATEWAY_RECAP_MODEL = 'claude/claude-haiku-5-5'

/** Variables that pick the endpoint, the credentials or the proxy of a Claude Code turn. */
const ROUTE_VARIABLE = /^(?:ANTHROPIC_|AWS_|AZURE_|GOOGLE_|VERTEX_|CLOUD_ML_REGION$|CLAUDE_CODE_(?:USE_|SKIP_\w+_AUTH$|OAUTH_TOKEN$)|(?:HTTPS?|NO)_PROXY$|(?:https?|no)_proxy$)/u
/** Those of them that put another model behind an alias. */
const MODEL_VARIABLE = /^ANTHROPIC_(?:MODEL$|SMALL_FAST_MODEL|DEFAULT_)/u

/** Whether the turn goes to a gateway: not to the API itself, nor to a cloud
 *  provider, which Claude Code takes first. */
function throughGateway(env: Readonly<Record<string, string | undefined>>): boolean {
  if (['BEDROCK', 'VERTEX', 'FOUNDRY'].some(name => env[`CLAUDE_CODE_USE_${name}`])) return false
  return Boolean(env.ANTHROPIC_BASE_URL) && !/^https:\/\/api\.anthropic\.com(?:[:/]|$)/u.test(env.ANTHROPIC_BASE_URL!)
}

/** The routes tried in order: the user's own Claude setup, after the OpenCode Go
 *  route when that is the choice and its key is set up here. */
export function recapRoutes(
  choice: RecapRouteChoice,
  settingsFile?: string,
  base: NodeJS.ProcessEnv = process.env,
): RecapRoute[] {
  const settings = Object.entries(userSettingsEnv(settingsFile)).filter(([name]) => ROUTE_VARIABLE.test(name))
  const env: Record<string, string | undefined> = { ...scrubClaudeSpawnEnv(base), ...Object.fromEntries(settings), OPENVIKING_MEMORY_ENABLED: '0' }
  const go = choice === 'opencode-go' ? goRoute(SESSION_TITLE_GO_MODEL, base) : undefined
  if (choice === 'opencode-go' && go === undefined) {
    console.warn('dsh-claude: recaps are set to OpenCode Go, but CLAUDE_GO_KEY_FILE gives no key; Claude writes this one')
  }
  const first = go === undefined ? [] : [go]
  if (!throughGateway(env)) return [...first, { model: AWAY_RECAP_MODEL, env }]
  const pinned = Object.fromEntries(Object.entries(env).filter(([name]) => !MODEL_VARIABLE.test(name)))
  return [...first, { model: GATEWAY_RECAP_MODEL, env: pinned }]
}

interface LooseEvent {
  readonly type: string
  readonly seq: number
  readonly time: number
  readonly data: unknown
}

type Block = { readonly type: string; readonly text?: unknown; readonly name?: unknown }

function loose(events: readonly SessionEvent[]): readonly LooseEvent[] {
  return events as unknown as readonly LooseEvent[]
}

function blocks(value: unknown): readonly Block[] {
  return Array.isArray(value) ? value as Block[] : []
}

/** A human prompt as text; injected context (file notices, skills) is not the owner's words. */
function humanText(event: LooseEvent): string | undefined {
  if (event.type !== 'user/message') return undefined
  const data = event.data as { content?: unknown; source?: { kind?: unknown } }
  if (data.source?.kind !== 'user') return undefined
  const text = blocks(data.content).flatMap(block => block.type === 'text' && typeof block.text === 'string' ? [block.text] : []).join('\n')
  return text.trim().length === 0 ? undefined : `<user>\n${text}\n</user>`
}

/** Claude's prose and the names of the tools it called. Thinking and tool
 *  arguments stay out: they add size, not what happened. */
function assistantText(event: LooseEvent): string | undefined {
  if (event.type !== 'assistant/message') return undefined
  const message = (event.data as { message?: { content?: unknown } }).message
  const parts = blocks(message?.content).flatMap(block => {
    if (block.type === 'text' && typeof block.text === 'string' && block.text.trim().length > 0 && !PLACEHOLDER_ANSWERS.has(block.text.trim())) return [block.text]
    if (block.type === 'tool-call' && typeof block.name === 'string') return [`[tool call ${block.name}]`]
    return []
  })
  return parts.length === 0 ? undefined : `<assistant>\n${parts.join('\n')}\n</assistant>`
}

/** The record the recap turn reads: every human and assistant message after
 *  `sinceSeq`, after the last human message at or before it (what the owner
 *  asked for), cut from the oldest end to the budget. Plugin records,
 *  earlier recaps included, and tool results never enter it. */
export function awaySummaryContext(events: readonly SessionEvent[], sinceSeq: number): string {
  const log = loose(events)
  let orientation: string | undefined
  const texts: string[] = []
  for (const event of log) {
    if (event.seq <= sinceSeq) {
      orientation = humanText(event) ?? orientation
      continue
    }
    const text = humanText(event) ?? assistantText(event)
    if (text !== undefined) texts.push(text)
  }
  if (orientation !== undefined) texts.unshift(orientation)
  // Newest first until the budget is spent; whole messages only.
  const kept: string[] = []
  let size = 0
  for (let at = texts.length - 1; at >= 0; at -= 1) {
    const text = texts[at]!
    if (size + text.length > AWAY_CONTEXT_MAX_CHARS) {
      // The newest message alone is over the budget: keep its end, where a
      // report states its result, rather than an empty record.
      if (kept.length === 0) kept.unshift(`[start cut]\n${text.slice(text.length - AWAY_CONTEXT_MAX_CHARS)}`)
      break
    }
    kept.unshift(text)
    size += text.length + 2
  }
  const dropped = texts.length - kept.length
  const history = kept.join('\n\n')
  return dropped > 0 ? `[${String(dropped)} earlier messages left out]\n\n${history}` : history
}

export function awaySummaryPrompt(context: string): string {
  return `<record>\n${context}\n</record>\n\n${RECAP_QUESTION}`
}

/** The reply as one line of at most 3 sentences and 400 characters. A full
 *  stop in ASCII ends a sentence only before a space, so "v0.3.0" stays whole. */
export function recapText(reply: string): string {
  const flat = reply.replace(/\s+/gu, ' ').trim()
  if (flat.length === 0) return ''
  const sentences = flat.match(/.+?(?:[。！？]+|[.!?]+(?=\s|$)|$)/gu) ?? [flat]
  const end = sentences.slice(0, RECAP_MAX_SENTENCES).reduce((total, sentence) => total + sentence.length, 0)
  return flat.slice(0, end).trim().slice(0, RECAP_MAX_CHARS)
}

/** The seq of the newest Claude output the recap can read: an assistant
 *  message with text or a tool call. A bare turn end or an empty message
 *  gives the recap turn nothing to report, so it does not count. */
export function newestOutputSeq(events: readonly SessionEvent[]): number | undefined {
  let newest: number | undefined
  for (const event of loose(events)) {
    if (assistantText(event) !== undefined) newest = event.seq
  }
  return newest
}

/** The last seq an earlier recap covered. */
export function lastRecapToSeq(events: readonly SessionEvent[]): number | undefined {
  let covered: number | undefined
  for (const event of loose(events)) {
    if (event.type !== RECAP_RECORD_TYPE) continue
    const toSeq = (event.data as { toSeq?: unknown } | undefined)?.toSeq
    if (typeof toSeq === 'number') covered = toSeq
  }
  return covered
}

/** The highest seq written before `time` (epoch ms), or 0 when none was. */
export function seqBefore(events: readonly SessionEvent[], time: number): number {
  let seq = 0
  for (const event of loose(events)) {
    if (event.time < time) seq = event.seq
  }
  return seq
}

export interface AwaySummaryRequest {
  readonly context: string
  /** The route chosen on the Settings page. */
  readonly route: RecapRouteChoice
  readonly signal?: AbortSignal
}

/** Run the one-shot turn and return the cleaned recap. Rejects on an empty
 *  reply, so the caller writes nothing. */
export async function summarizeAway(
  executablePath: string,
  request: AwaySummaryRequest,
  factory: (params: { prompt: string; options: ClaudeOptions }) => Query = claudeQuery,
  routes: readonly RecapRoute[] = recapRoutes(request.route),
): Promise<string> {
  if (request.context.trim().length === 0) throw new Error('dsh-claude: the recap request carried no text')
  request.signal?.throwIfAborted()
  const prompt = awaySummaryPrompt(request.context)
  const lifetime = new AbortController()
  const abort = (): void => { lifetime.abort() }
  request.signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, AWAY_RECAP_TIMEOUT_MS)
  timer.unref?.()
  try {
    let failure: unknown = new Error('dsh-claude: no recap route')
    for (const [at, route] of routes.entries()) {
      lifetime.signal.throwIfAborted()
      // An earlier route gets half the backstop, so the next one still has time.
      const attempt = attemptController(lifetime.signal, at < routes.length - 1 ? AWAY_RECAP_TIMEOUT_MS / 2 : undefined)
      try {
        const query = factory({
          prompt,
          options: {
            // Outside any project, with its own system prompt and no tools:
            // hooks, plugins and CLAUDE.md rules, user or project, have no
            // place in a recap.
            cwd: tmpdir(),
            abortController: attempt.controller,
            model: route.model,
            systemPrompt: RECAP_SYSTEM_PROMPT,
            tools: [],
            allowedTools: [],
            persistSession: false,
            // No settings file: its env block would pick the route (see the top).
            settingSources: [],
            maxTurns: 1,
            // The session text is already in the session log: a memory capture would store it twice.
            env: route.env ?? { ...process.env, OPENVIKING_MEMORY_ENABLED: '0' },
            ...(executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }),
          },
        })
        for await (const message of query) {
          if (message.type !== 'result' || message.subtype !== 'success' || message.is_error === true) continue
          const text = recapText(message.result)
          if (text.length > 0) return text
          break
        }
        failure = new Error('dsh-claude: the recap turn produced no recap')
      } catch (error) {
        if (lifetime.signal.aborted) throw error
        failure = error
      } finally {
        attempt.done()
      }
      const next = routes[at + 1]
      if (next !== undefined) {
        console.warn(`dsh-claude: away recap on ${route.model} failed, ${next.model} is next: ${redactText(failure instanceof Error ? failure.message : String(failure), 200)}`)
      }
    }
    throw failure
  } finally {
    clearTimeout(timer)
    request.signal?.removeEventListener('abort', abort)
    lifetime.abort()
  }
}
