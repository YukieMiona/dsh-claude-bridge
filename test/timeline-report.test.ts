import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Options as ClaudeOptions, Query } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { Message, StreamChunk } from '@deepseek-ai/dsh-llm'
import type { AttachmentStore } from '@deepseek-ai/dsh-attachment'
import { ClaudeCodeAdapter } from '../src/adapter.ts'
import {
  TIMELINE_BLOCK_MAX_CHARS,
  TIMELINE_HISTORY_MAX_CHARS,
  answerTimelineReport,
  timelineReportPrompt,
  type TimelineReportRequest,
} from '../src/timeline-report.ts'
import type { ClaudeSupervisor } from '../src/supervisor.ts'

type QueryParams = { prompt: string; options: ClaudeOptions }

function fakeQuery(...results: unknown[]): Query {
  return { async *[Symbol.asyncIterator]() { for (const item of results) yield item } } as unknown as Query
}
const success = (result: string) => ({ type: 'result', subtype: 'success', result })

const user = (text: string) => ({ id: crypto.randomUUID(), role: 'user', content: [{ type: 'text', text }] }) as unknown as Message
const call = (name: string, args: string) => ({
  id: crypto.randomUUID(),
  role: 'assistant',
  content: [{ type: 'reasoning', text: 'hidden' }, { type: 'tool-call', id: 'toolu_1', name, arguments: args }],
}) as unknown as Message
const result = (text: string) => ({ id: crypto.randomUUID(), role: 'tool', content: [{ type: 'text', text }] }) as unknown as Message

const QUESTION = 'Write a Timeline report for 2026-12-09T06:28:35Z to 2026-12-09T06:34:23Z.\nReturn only JSON.'
const REPORT = '{"progress":["导入不再丢失笔记"],"uncertainties":[],"userActions":[]}'

describe('timelineReportPrompt', () => {
  it('flattens tool calls and results into the record and keeps the question last', () => {
    const prompt = timelineReportPrompt({
      system: 'You are a coding agent.',
      messages: [user('fix the import'), call('bash', '{"command":"pnpm test"}'), result('12 passed'), user(QUESTION)],
    })
    expect(prompt.startsWith('You are a coding agent.\n\nThe session record:\n<record>\n<user>\nfix the import')).toBe(true)
    expect(prompt).toContain('[tool call bash] {"command":"pnpm test"}')
    expect(prompt).toContain('<tool result>\n12 passed\n</tool result>')
    expect(prompt).not.toContain('hidden')
    expect(prompt.endsWith(QUESTION)).toBe(true)
  })

  it('cuts long tool output and drops the oldest history first, never the question', () => {
    const big = 'x'.repeat(TIMELINE_BLOCK_MAX_CHARS + 50)
    const filler = Array.from({ length: 80 }, (_, at) => user(`step ${String(at)} ${'y'.repeat(2_000)}`))
    const prompt = timelineReportPrompt({ messages: [user('first message'), ...filler, result(big), user(QUESTION)] })
    expect(prompt).toContain('…[50 more characters]')
    expect(prompt).not.toContain('first message')
    expect(prompt).toMatch(/\[\d+ earlier messages left out\]/u)
    expect(prompt).toContain('<user>\nstep 79 ')
    expect(prompt.length).toBeLessThan(TIMELINE_HISTORY_MAX_CHARS + QUESTION.length + 500)
    expect(prompt.endsWith(QUESTION)).toBe(true)
  })

  it('passes a rollup request (text only, no record) through as its question', () => {
    expect(timelineReportPrompt({ system: 'style', messages: [user(QUESTION)] })).toBe(`style\n\n${QUESTION}`)
  })
})

describe('answerTimelineReport', () => {
  // The Claude route unless a test sets up the Go key (go-route.ts).
  beforeEach(() => { process.env.CLAUDE_GO_KEY_FILE = '/nonexistent/go.key' })
  afterEach(() => { delete process.env.CLAUDE_GO_KEY_FILE })

  it('tries the OpenCode Go route first and falls back to Claude when it fails', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'go-key-'))
    writeFileSync(join(dir, 'key'), 'gateway-key\n')
    process.env.CLAUDE_GO_KEY_FILE = join(dir, 'key')
    const seen: { model?: string; base?: string; token?: string; settings?: readonly string[] }[] = []
    const reply = await answerTimelineReport('', { messages: [user(QUESTION)] }, value => {
      seen.push({ model: value.options.model, base: value.options.env?.ANTHROPIC_BASE_URL, token: value.options.env?.ANTHROPIC_AUTH_TOKEN, settings: value.options.settingSources })
      if (seen.length === 1) throw new Error('gateway down')
      return fakeQuery(success(REPORT))
    })
    expect(reply).toBe(REPORT)
    expect(seen[0]).toEqual({ model: 'opencode-go/deepseek-v4.1-flash', base: 'http://127.0.0.1:3425', token: 'gateway-key', settings: [] })
    expect(seen[1]?.model).toBe('sonnet')
    expect(seen[1]?.settings).toEqual(['user', 'project', 'local'])
    expect(seen[1]?.token).toBeUndefined()
  })

  it('runs one tool-free Sonnet turn with memory capture off and returns the reply as is', async () => {
    let params: QueryParams | undefined
    const reply = await answerTimelineReport('/opt/claude', { messages: [user(QUESTION)] }, value => {
      params = value
      return fakeQuery(success(`  ${REPORT}\n`))
    })
    expect(reply).toBe(REPORT)
    expect(params?.options).toMatchObject({
      model: 'sonnet',
      tools: [],
      allowedTools: [],
      persistSession: false,
      maxTurns: 1,
      pathToClaudeCodeExecutable: '/opt/claude',
    })
    expect(params?.options.env?.OPENVIKING_MEMORY_ENABLED).toBe('0')
  })

  it('starts nothing for a request that is already cancelled', async () => {
    const controller = new AbortController()
    controller.abort()
    let started = false
    await expect(answerTimelineReport('', { messages: [user(QUESTION)], signal: controller.signal }, () => {
      started = true
      return fakeQuery(success(REPORT))
    })).rejects.toThrow()
    expect(started).toBe(false)
  })

  it('rejects a turn that ended on its turn limit', async () => {
    await expect(answerTimelineReport('', { messages: [user(QUESTION)] }, () => fakeQuery({ type: 'result', subtype: 'error_max_turns' })))
      .rejects.toThrow(/produced no reply/)
  })

  it('rejects an empty or failed turn so dsh-timeline records the failure', async () => {
    await expect(answerTimelineReport('', { messages: [user(QUESTION)] }, () => fakeQuery(success('  '))))
      .rejects.toThrow(/produced no reply/)
    await expect(answerTimelineReport('', { messages: [user(QUESTION)] }, () => fakeQuery({ ...success('Not logged in'), is_error: true })))
      .rejects.toThrow(/produced no reply/)
    await expect(answerTimelineReport('', { messages: [] }, () => fakeQuery(success('unused'))))
      .rejects.toThrow(/carried no text/)
  })
})

describe('Claude Code adapter timeline reports', () => {
  const agent = { id: 'session-1' } as unknown as Agent
  const attachments = { imageLimits: {}, readImage: async () => { throw new Error('unused') } } as unknown as Pick<AttachmentStore, 'imageLimits' | 'readImage'>
  const adapter = (report: (request: TimelineReportRequest) => Promise<string>) => new ClaudeCodeAdapter(
    {} as unknown as ClaudeSupervisor,
    { currentInitiator: () => agent, get: () => agent },
    attachments,
    () => 'claude',
    () => [],
    () => 'plugin',
    async () => 'unused',
    async () => [],
    report,
  )

  it('answers the request as one text block without touching the session', async () => {
    let request: TimelineReportRequest | undefined
    const chunks: StreamChunk[] = []
    const messages = [user(QUESTION)]
    for await (const chunk of adapter(async value => {
      request = value
      return REPORT
    }).stream({ provider: 'claude', model: 'opus', system: 'sys', messages, purpose: 'timeline-report' })) chunks.push(chunk)
    expect(request).toEqual({ system: 'sys', messages })
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: REPORT },
      { type: 'block-end', index: 0, block: { type: 'text', text: REPORT } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })
})
