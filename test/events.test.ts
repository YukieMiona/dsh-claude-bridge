import { describe, expect, it } from 'vitest'
import {
  boundText,
  latestClaudeSessionBinding,
  latestClaudeTasks,
  normalizeActivity,
  normalizeTasksEvent,
  redactText,
  workflowLogLines,
  workflowProgressLine,
  redactValue,
  safeDetail,
} from '../src/events.ts'
const event = (type: string, data: unknown) => ({
  id: crypto.randomUUID(),
  type,
  data,
  timestamp: Date.now(),
}) as never

describe('event normalization', () => {
  it('admits only finite nonnegative handoff durations and keeps legacy usage intact', () => {
    const base = { turn: 1, step: 1, ordinal: 0, kind: 'usage' } as const
    const handoff = { admissionMs: 9, snapshotMs: -2, statusMs: Infinity, readMs: 'body', path: 'private', sdkWriteMs: 0,
      initRoundTripMs: 14.9, initSentMs: 3, permissionSwitchMs: 'mode', historyHashMs: NaN, loopLagMaxMs: 0, request_id: 'id' }
    const item = normalizeActivity({ ...base, usage: { outputTokens: 4, handoff: handoff as never } })
    expect(item.usage).toEqual({ outputTokens: 4, handoff: {
      admissionMs: 9, sdkWriteMs: 0, initRoundTripMs: 15, initSentMs: 3, loopLagMaxMs: 0,
    } })
    expect(normalizeActivity({ ...base, usage: { outputTokens: 4 } }).usage).toEqual({ outputTokens: 4 })
  })

  it('redacts credential-shaped keys recursively', () => {
    expect(redactValue({
      token: 'abc',
      nested: { api_key: 'def', okay: 'visible' },
      list: [{ password: 'ghi' }],
    })).toEqual({
      token: '[REDACTED]',
      nested: { api_key: '[REDACTED]', okay: 'visible' },
      list: [{ password: '[REDACTED]' }],
    })
  })

  it('redacts whole environment maps keyed as env/environment', () => {
    expect(redactValue({
      env: { PATH: '/usr/bin', GOOGLE_APPLICATION_CREDENTIALS: '/secrets/sa.json', PLAIN: 'kept-string' },
      environment: { DATABASE_URL: 'postgres://u:p@h/db' },
    })).toEqual({
      env: '[REDACTED]',
      environment: '[REDACTED]',
    })
  })

  it('redacts credentials embedded inside command and URL strings', () => {
    const detail = safeDetail({
      command: 'TOKEN=plain curl -H "Authorization: Bearer bearer-value" https://user:pass@example.test/?api_key=query-value',
      provider: 'sk-ant-abcdefghijklmno',
    })
    expect(detail).not.toContain('plain')
    expect(detail).not.toContain('bearer-value')
    expect(detail).not.toContain(':pass@')
    expect(detail).not.toContain('query-value')
    expect(detail).not.toContain('sk-ant-abcdefghijklmno')
    expect(detail?.match(/\[REDACTED\]/g)?.length).toBeGreaterThanOrEqual(5)
  })

  it('redacts a long unbroken non-URL run without scanning it quadratically', () => {
    const started = performance.now()
    redactText('a'.repeat(70_000))
    expect(performance.now() - started).toBeLessThan(1_000)
    expect(redactText('postgres://u:hunter2@h/db')).toBe('postgres://u:[REDACTED]@h/db')
  })

  it('scans long runs of overlapping JWT starts without retrying every suffix', () => {
    const run = '-eyJ'.repeat(50_000)

    for (const text of [run, `${run.slice(8)}.payload`, `eyJa.${run.slice(10)}.----`]) {
      const started = performance.now()
      const result = redactText(text, Infinity)

      expect(performance.now() - started).toBeLessThan(1_000)
      expect(result).toBe(text)
    }
  })

  it('preserves JWT redactions at overlapping boundaries', () => {
    const original = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu
    const segments = ['', 'x', '-', '_', 'eyJ', 'eyJ-', 'a-eyJa', '-eyJx-eyJy', 'z--', '---']

    for (const prefix of ['', 'a', '_', '-', ' ', '☀']) {
      const cases = segments.flatMap(header => segments.flatMap(payload =>
        segments.map(signature => `${prefix}eyJ${header}.${payload}.${signature}.b.c!eyJx.y.z`)))

      const text = cases.join('\n')
      expect(redactText(text, Infinity)).toBe(text.replace(original, '[REDACTED]'))
    }
  })

  it('redacts embedded credentials from summaries and errors', () => {
    const normalized = normalizeActivity({
      turn: 1,
      step: 2,
      ordinal: 0,
      kind: 'error',
      summary: 'access_token=raw-token',
      detail: new Error('Authorization: Bearer raw-bearer'),
    })
    expect(normalized.summary).not.toContain('raw-token')
    expect(normalized.detail).not.toContain('raw-bearer')
  })

  it('bounds persisted summaries and details', () => {
    const normalized = normalizeActivity({
      turn: 1,
      step: 2,
      ordinal: 0,
      kind: 'tool-call',
      summary: 's'.repeat(2_000),
      detail: { output: 'd'.repeat(10_000) },
    })
    expect(normalized.summary?.length).toBeLessThanOrEqual(1_000)
    expect(normalized.detail?.length).toBeLessThanOrEqual(4_000)
    expect(normalized.summary).toContain('[truncated]')
  })

  it('trims the longest field of an oversized detail so it still parses', () => {
    const normalized = normalizeActivity({
      turn: 1,
      step: 1,
      ordinal: 0,
      kind: 'tool-call',
      detail: { description: 'Find WMS delivery triggers', prompt: 'p\n'.repeat(3_000), subagent_type: 'Explore', name: 'scout' },
    })
    expect(normalized.detail?.length).toBeLessThanOrEqual(4_000)
    const parsed = JSON.parse(normalized.detail ?? '') as Record<string, string>
    expect(parsed).toMatchObject({ description: 'Find WMS delivery triggers', subagent_type: 'Explore', name: 'scout' })
    expect(parsed.prompt).toMatch(/\[truncated\]$/u)
  })

  it('keeps a reasoning block whole up to its own, wider bound', () => {
    // The generic summary budget cut most thinking mid-sentence; a row a reader
    // reads as prose keeps more of itself, and still stops somewhere.
    const thinking = normalizeActivity({
      turn: 1, step: 1, ordinal: 0, kind: 'thinking', summary: 'think '.repeat(2_000),
    })
    expect(thinking.summary?.length).toBe(4_000)
    expect(thinking.summary).toContain('[truncated]')
    const shorter = normalizeActivity({
      turn: 1, step: 1, ordinal: 1, kind: 'thinking', summary: 'think '.repeat(300),
    })
    expect(shorter.summary).not.toContain('[truncated]')
    // Every other row keeps the generic summary budget.
    const tool = normalizeActivity({
      turn: 1, step: 1, ordinal: 2, kind: 'tool-call', summary: 'x'.repeat(2_000),
    })
    expect(tool.summary?.length).toBe(1_000)
  })

  it('redacts and bounds visible transcript text', () => {
    const normalized = normalizeActivity({
      turn: 1,
      step: 1,
      ordinal: 0,
      kind: 'text',
      text: `token=raw-secret ${'x'.repeat(70_000)}`,
    })
    expect(normalized.text).not.toContain('raw-secret')
    expect(normalized.text?.length).toBeLessThanOrEqual(64_000)
    expect(normalized.text).toContain('[truncated]')
  })

  it('keeps long nested strings parseable, such as the answers of a question', () => {
    const answers = Array.from({ length: 4 }, (_, index) => ({ id: `q${index}`, selected: ['Other'], custom: 'line\n'.repeat(1_000) }))
    const detail = safeDetail({ answers }, 12_000)!
    expect(detail.length).toBeLessThanOrEqual(12_000)
    const parsed = JSON.parse(detail) as { answers: typeof answers }
    expect(parsed.answers.map(answer => [answer.id, answer.selected])).toEqual(answers.map(answer => [answer.id, answer.selected]))
    expect(parsed.answers.every(answer => answer.custom.startsWith('line\nline'))).toBe(true)
  })

  it('returns JSON detail without functions, circular references, or secrets', () => {
    const input: Record<string, unknown> = { secret: 'nope', value: 1, fn: () => undefined }
    input.self = input
    const detail = safeDetail(input)
    expect(detail).toContain('"secret":"[REDACTED]"')
    expect(detail).toContain('"self":"[circular]"')
    expect(detail).not.toContain('nope')
  })

  it('preserves short text', () => {
    expect(boundText('hello', 10)).toBe('hello')
  })

})

describe('legacy event folds', () => {
  it('chooses the newest Claude binding only', () => {
    const first = { claudeSessionId: 'one', sdkVersion: '0.3.233', cwd: '/a' }
    const second = { claudeSessionId: 'two', sdkVersion: '0.3.233', cwd: '/b' }
    expect(latestClaudeSessionBinding([
      event('claude-code/session-bound', first),
      event('turn/start', {}),
      event('claude-code/session-bound', second),
    ])).toEqual(second)
  })

  it('returns undefined for an unbound session', () => {
    expect(latestClaudeSessionBinding([event('turn/start', {})])).toBeUndefined()
  })


  it('chooses the newest task board snapshot', () => {
    const first = { tasks: [] }
    const second = { tasks: [{ taskId: 't1', description: 'deploy', status: 'running' }] }
    expect(latestClaudeTasks([
      event('claude-code/tasks', first),
      event('turn/start', {}),
      event('claude-code/tasks', second),
    ])).toEqual(second)
  })
})

describe('task board normalization', () => {
  it('bounds text, clamps usage, and falls back to running for unknown statuses', () => {
    expect(normalizeTasksEvent([
      {
        taskId: 't1',
        description: 'x'.repeat(500),
        status: 'bogus' as never,
        summary: 'y'.repeat(500),
        originTurn: 4.9,
        usage: { totalTokens: -5, toolUses: 3.9, durationMs: 10 },
      },
      {
        taskId: 't2',
        description: 'deploy',
        status: 'completed',
        subagentType: 'ci',
        backgrounded: true,
      },
    ])).toEqual({
      tasks: [
        {
          taskId: 't1',
          description: boundText('x'.repeat(500), 300),
          status: 'running',
          originTurn: 4,
          summary: boundText('y'.repeat(500), 300),
          usage: { totalTokens: 0, toolUses: 3, durationMs: 10 },
        },
        {
          taskId: 't2',
          description: 'deploy',
          status: 'completed',
          subagentType: 'ci',
          backgrounded: true,
        },
      ],
    })
  })

  it('redacts task correlation identifiers on activities', () => {
    expect(normalizeActivity({
      turn: 2,
      step: 1,
      ordinal: 3,
      kind: 'subagent',
      taskId: 'task-token=raw-secret',
    }).taskId).toBe('task-token=[REDACTED]')
  })

  it('drops empty usage records and caps the snapshot size', () => {
    expect(normalizeTasksEvent([{ taskId: 't', description: 'd', status: 'running', usage: {} }]).tasks[0])
      .not.toHaveProperty('usage')
    const many = Array.from({ length: 60 }, (_, index) => ({ taskId: String(index), description: 'd', status: 'running' as const }))
    expect(normalizeTasksEvent(many).tasks).toHaveLength(50)
  })
})

describe('task board cap', () => {
  it('keeps the newest tasks and the newest Workflow runs past the cap', () => {
    const tasks = [
      { taskId: 'wf-old', description: 'w', status: 'completed' as const, taskType: 'local_workflow' },
      ...Array.from({ length: 60 }, (_, index) => ({ taskId: `t${String(index)}`, description: 't', status: 'completed' as const, taskType: 'local_bash' })),
      { taskId: 'wf-new', description: 'w', status: 'running' as const, taskType: 'local_workflow' },
    ]
    const kept = normalizeTasksEvent(tasks).tasks.map(task => task.taskId)
    expect(kept).toHaveLength(50)
    expect(kept[0]).toBe('wf-old')
    expect(kept.at(-1)).toBe('wf-new')
    expect(kept).toContain('t59')
    expect(kept).not.toContain('t0')
  })
})

describe('Workflow job lines', () => {
  const progress = (states: string[]) => ({
    phases: [{ index: 1, title: 'Count' }, { index: 2, title: 'Sum' }],
    agents: states.map((state, index) => ({ index, label: `a${String(index)}`, phaseIndex: index < 2 ? 1 : 2, state, model: 'auto/claude-haiku-5-5' })),
  })
  it('logs only agents that are new or changed, and counts the done ones', () => {
    expect(workflowLogLines(undefined, progress(['running']))).toEqual(['● Count / a0 · claude-haiku-5-5'])
    expect(workflowLogLines(progress(['running']), progress(['done', 'running']))).toEqual(['✓ Count / a0 · claude-haiku-5-5', '● Count / a1 · claude-haiku-5-5'])
    expect(workflowLogLines(progress(['done']), progress(['done']))).toEqual([])
    // start -> running keeps the same mark: no repeated line.
    expect(workflowLogLines(progress(['start']), progress(['running']))).toEqual([])
    expect(workflowProgressLine(progress(['done', 'done', 'start']))).toBe('Sum · 2/3')
  })
})

describe('turn start time on the activity record', () => {
  it('keeps a positive start time and drops anything else', async () => {
    const { normalizeActivity } = await import('../src/events.ts')
    const base = { turn: 1, step: 1, ordinal: 0, kind: 'status' as const }
    expect(normalizeActivity({ ...base, at: 1796522427123.9 }).at).toBe(1796522427123)
    expect(normalizeActivity({ ...base, at: Number.NaN }).at).toBeUndefined()
    expect(normalizeActivity({ ...base, at: -5 }).at).toBeUndefined()
    expect('at' in normalizeActivity(base)).toBe(false)
  })
})

describe('the Host turn start time', () => {
  it('reads the time of the turn/start event of that turn', async () => {
    const { turnStartTime } = await import('../src/events.ts')
    const events = [
      { type: 'turn/start', data: { turn: 1 }, seq: 0, time: 100 },
      { type: 'turn/start', data: { turn: 2 }, seq: 1, time: 200 },
      { type: 'step/start', data: { turn: 2, step: 1 }, seq: 2, time: 250 },
    ] as never
    expect(turnStartTime(events, 2)).toBe(200)
    expect(turnStartTime(events, 3)).toBeUndefined()
  })
})
