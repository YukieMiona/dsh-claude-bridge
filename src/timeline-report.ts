/** Answer DSH's Timeline report requests with a throwaway Claude turn.
 *
 *  dsh-timeline asks the session's own model route for a short JSON report on
 *  a period of the session: the session's last model request (the history the
 *  plugin wrote into the Host log, tool calls and results included) plus one
 *  question. That route is this plugin, and the session's Claude process must
 *  not answer it, for the same reasons as the session title (session-title.ts):
 *  the question would land in the user's transcript and context. A separate
 *  one-shot turn reads a flattened, size-capped copy of the history instead.
 *  Rollup requests (child reports combined) carry only text and take the same
 *  path. */
import { tmpdir } from 'node:os'
import { query as claudeQuery, type Options as ClaudeOptions, type Query } from '@anthropic-ai/claude-agent-sdk'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import { attemptController, goRoute, type GoRoute } from './go-route.ts'

/** The report weighs evidence across a long history; Haiku drops findings. */
export const TIMELINE_REPORT_MODEL = 'sonnet'
/** Tried first, on the OpenCode Go route (go-route.ts): long inputs, cheap. */
export const TIMELINE_REPORT_GO_MODEL = 'deepseek-v4.1-flash'
/** Backstop only: dsh-timeline passes its own signal. A cold CLI start plus a
 *  long read routinely passes a minute. */
export const TIMELINE_REPORT_TIMEOUT_MS = 180_000
/** History kept, counted from the end. The question is always kept whole. */
export const TIMELINE_HISTORY_MAX_CHARS = 120_000
/** One tool call's arguments or one tool result, in the flattened history. */
export const TIMELINE_BLOCK_MAX_CHARS = 2_000

const TIMELINE_SYSTEM_PROMPT = 'You write progress reports from a session record. Use only facts the record supports. Answer with the requested output only.'

export interface TimelineReportRequest {
  readonly system?: string
  readonly messages: GenerateOptions['messages']
  readonly signal?: AbortSignal
}

function cut(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)} …[${String(text.length - max)} more characters]`
}

/** One message as plain text, or undefined when it carries nothing readable. */
function messageText(message: GenerateOptions['messages'][number]): string | undefined {
  const parts: string[] = []
  for (const block of message.content as unknown as readonly { type: string; [key: string]: unknown }[]) {
    if (block.type === 'text' && typeof block.text === 'string') {
      parts.push(message.role === 'tool' ? cut(block.text, TIMELINE_BLOCK_MAX_CHARS) : block.text)
    } else if (block.type === 'tool-call' && typeof block.name === 'string') {
      parts.push(`[tool call ${block.name}] ${cut(typeof block.arguments === 'string' ? block.arguments : '', TIMELINE_BLOCK_MAX_CHARS)}`)
    }
  }
  if (parts.length === 0) return undefined
  const label = message.role === 'tool' ? 'tool result' : message.role
  return `<${label}>\n${parts.join('\n')}\n</${label}>`
}

/** The prompt of the one-shot turn: the instruction, the history cut from the
 *  start when it is too long, then the question last. */
export function timelineReportPrompt(request: Pick<TimelineReportRequest, 'system' | 'messages'>): string {
  // The last message is dsh-timeline's question; it goes last, unwrapped.
  const last = request.messages.at(-1)
  const question = last === undefined ? '' : (last.content as unknown as readonly { type: string; text?: unknown }[])
    .flatMap(block => block.type === 'text' && typeof block.text === 'string' ? [block.text] : [])
    .join('\n')
  // Newest first until the budget is spent; whole messages only.
  const texts = request.messages.slice(0, -1).map(messageText).filter((text): text is string => text !== undefined)
  const kept: string[] = []
  let size = 0
  for (let at = texts.length - 1; at >= 0; at -= 1) {
    const text = texts[at]!
    if (size + text.length > TIMELINE_HISTORY_MAX_CHARS) break
    kept.unshift(text)
    size += text.length + 2
  }
  const dropped = texts.length - kept.length
  let history = kept.join('\n\n')
  if (dropped > 0) history = `[${String(dropped)} earlier messages left out]\n\n${history}`
  return [
    request.system === undefined || request.system.length === 0 ? undefined : request.system,
    history.length === 0 ? undefined : `The session record:\n<record>\n${history}\n</record>`,
    question,
  ].filter((part): part is string => part !== undefined && part.length > 0).join('\n\n')
}

/** Run the one-shot turn and return its reply as is: dsh-timeline validates
 *  the JSON and records a failure itself when it does not parse. */
export async function answerTimelineReport(
  executablePath: string,
  request: TimelineReportRequest,
  factory: (params: { prompt: string; options: ClaudeOptions }) => Query = claudeQuery,
): Promise<string> {
  const prompt = timelineReportPrompt(request)
  if (prompt.length === 0) throw new Error('dsh-claude: the timeline-report request carried no text')
  request.signal?.throwIfAborted()
  const lifetime = new AbortController()
  const abort = (): void => { lifetime.abort() }
  request.signal?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(abort, TIMELINE_REPORT_TIMEOUT_MS)
  timer.unref?.()
  try {
    // The Go route first; the Claude route when Go is not set up here or fails.
    const routes: (GoRoute | undefined)[] = [goRoute(TIMELINE_REPORT_GO_MODEL), undefined]
    let failure: unknown
    for (const route of routes.filter((item, at) => item !== undefined || at === routes.length - 1)) {
      lifetime.signal.throwIfAborted()
      // Half the backstop for the Go route, so its fallback still has time.
      const attempt = attemptController(lifetime.signal, route === undefined ? undefined : TIMELINE_REPORT_TIMEOUT_MS / 2)
      try {
        const query = factory({
          prompt,
          options: {
            // Outside any project, with its own system prompt and no tools: project
            // hooks, CLAUDE.md rules and the coding-agent prompt would add findings
            // to a report that must use only the record. On the Claude route user
            // settings still load, for the same authentication sources as conversation
            // turns. The Go route has its own, which settings would override.
            cwd: tmpdir(),
            abortController: attempt.controller,
            model: route?.model ?? TIMELINE_REPORT_MODEL,
            systemPrompt: TIMELINE_SYSTEM_PROMPT,
            tools: [],
            allowedTools: [],
            // A throwaway turn: no transcript of the 120 KB record on disk.
            persistSession: false,
            settingSources: route === undefined ? ['user', 'project', 'local'] : [],
            maxTurns: 1,
            // The record is already in memory: a capture of this turn would store it twice.
            env: route?.env ?? { ...process.env, OPENVIKING_MEMORY_ENABLED: '0' },
            ...(executablePath.length === 0 ? {} : { pathToClaudeCodeExecutable: executablePath }),
          },
        })
        for await (const message of query) {
          if (message.type !== 'result' || message.subtype !== 'success' || message.is_error === true) continue
          if (message.result.trim().length > 0) return message.result.trim()
          break
        }
        failure = new Error('dsh-claude: the timeline-report turn produced no reply')
      } catch (error) {
        if (lifetime.signal.aborted) throw error
        failure = error
      } finally {
        attempt.done()
      }
    }
    throw failure
  } finally {
    clearTimeout(timer)
    request.signal?.removeEventListener('abort', abort)
    lifetime.abort()
  }
}
