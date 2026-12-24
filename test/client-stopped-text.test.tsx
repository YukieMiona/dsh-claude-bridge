import { describe, expect, it } from 'vitest'
import { normalizeActivity, type ClaudeActivityEvent } from '../src/events.ts'
import { openPage, paragraphs, type LogEvent } from './turn-tail-page.tsx'

const STOPPED = { kind: 'aborted', reason: { kind: 'user' } }
const DISPOSED = { kind: 'aborted', reason: { kind: 'disposed' } }
const INTERRUPTED = { kind: 'interrupted' }
const FAILED = { kind: 'error', error: { code: 'UNKNOWN', message: 'the API refused' } }
const COMPLETED = { kind: 'completed' }

interface Step {
  /** The answer DSH got for this step. Without one it logs the attempt only. */
  readonly answer?: string
  readonly provider?: string
}

/** The log of one turn of the plugin renderer, open until `reason` is given. */
function turnLog(turn: number, reason?: object, steps: readonly Step[] = [{}], firstSeq = 1): LogEvent[] {
  const events: Omit<LogEvent, 'seq' | 'time'>[] = [{ type: 'turn/start', data: { turn } }]
  for (const [index, { answer, provider = 'claude' }] of steps.entries()) {
    const step = index + 1
    events.push({ type: 'step/start', data: { turn, step } })
    if (reason === undefined && step === steps.length) break
    events.push(
      answer === undefined
        ? { type: 'assistant/attempt', data: { turn, step, stream: [] } }
        : { type: 'assistant/message', data: { turn, step, stream: [{}], message: { role: 'assistant', content: [{ type: 'text', text: answer }], source: { provider, model: 'default' } } } },
      { type: 'step/end', data: { turn, step } },
    )
  }
  if (reason !== undefined) events.push({ type: 'turn/end', data: { turn, reason } })
  return events.map((event, index) => ({ ...event, seq: firstSeq + index, time: (firstSeq + index) * 1_000 }))
}

/** One row as the plugin stores it; the plugin renderer stamps no renderer. */
const row = (ordinal: number, fields: Partial<ClaudeActivityEvent>): ClaudeActivityEvent =>
  normalizeActivity({ turn: 1, step: 1, ordinal, kind: 'text', phase: 'updated', ...fields })
const said = (ordinal: number, text: string, fields: Partial<ClaudeActivityEvent> = {}) => row(ordinal, { text, ...fields })
const call = (ordinal: number, fields: Partial<ClaudeActivityEvent> = {}) =>
  row(ordinal, { kind: 'tool-call', phase: 'started', toolUseId: 'b1', toolName: 'Bash', detail: JSON.stringify({ command: 'ls' }), ...fields })

/** The closed tool card of a step. */
const TOOLS = 'dsh-claude-tool-group-native'

/** All that the page draws for `turn`, in the step's group and below it. */
function read(page: Awaited<ReturnType<typeof openPage>>, rows: readonly ClaudeActivityEvent[], turn = 1) {
  return { group: paragraphs(page.steps(rows, turn)), foot: paragraphs(page.tail(rows, turn)) }
}

describe('a turn that ended with no answer keeps its text outside the step group', () => {
  it('stopped by the person: as it streams, at the Stop, and after a reload', async () => {
    const rows = [said(0, 'Part 0, **part 1**.')]
    const page = await openPage(turnLog(1))
    expect(read(page, rows)).toEqual({ group: ['Part 0, part 1.'], foot: [] })
    const live = page.stepNodes(1)[0]
    for (const event of turnLog(1, STOPPED).slice(2)) page.append(event)
    expect(read(page, rows)).toEqual({ group: [], foot: ['Part 0, part 1.'] })
    expect(page.tail(rows)).toContain('<strong')
    // A new node object is what makes the page draw the step again.
    expect(page.stepNodes(1)[0]).not.toBe(live)
    expect(read(await openPage(turnLog(1, STOPPED)), rows)).toEqual({ group: [], foot: ['Part 0, part 1.'] })
  })

  it.each([['disposed', DISPOSED], ['interrupted', INTERRUPTED]])('cut by a restart (%s), with a Claude that goes on: each text once', async (_, reason) => {
    const page = await openPage([...turnLog(1, reason), ...turnLog(2, COMPLETED, [{ answer: 'The rest.' }], 11)])
    const rows = [said(0, 'Part 0 to 21.'), said(0, 'The rest.', { turn: 2, answer: true })]
    expect(read(page, rows, 1)).toEqual({ group: [], foot: ['Part 0 to 21.'] })
    expect(read(page, rows, 2)).toEqual({ group: [], foot: [] })
  })

  it('leaves the last message to the next turn when that turn gets it whole again', async () => {
    const page = await openPage([...turnLog(1, DISPOSED), ...turnLog(2, undefined, [{}], 11)])
    const rows = [said(0, 'Looking first.'), call(1), said(2, 'Final answer.'), said(0, 'Final answer.', { turn: 2 })]
    expect(read(page, rows, 1).foot).toEqual(['Looking first.'])
    expect(read(page, rows, 2)).toEqual({ group: ['Final answer.'], foot: [] })
  })

  it('keeps the same words of a stopped turn and of the turn after it', async () => {
    const page = await openPage([...turnLog(1, STOPPED), ...turnLog(2, undefined, [{}], 11)])
    const rows = [said(0, 'Let me look.'), said(0, 'Let me look.', { turn: 2 })]
    expect(read(page, rows, 1).foot).toEqual(['Let me look.'])
    expect(read(page, rows, 2).group).toEqual(['Let me look.'])
  })

  it('failed with an error after some text', async () => {
    const page = await openPage(turnLog(1, FAILED))
    const rows = [said(0, 'Looking first.'), row(1, { kind: 'error', phase: 'failed', title: 'Claude Code turn failed', summary: 'the API refused', isError: true })]
    expect(read(page, rows).foot).toEqual(['Looking first.'])
    expect(page.steps(rows)).toContain('Claude Code turn failed')
    expect(page.steps(rows)).not.toContain('Looking first.')
  })

  it('stopped before any text: nothing is added', async () => {
    const page = await openPage(turnLog(1, STOPPED))
    expect(page.steps([])).toBe('')
    expect(page.tail([])).toBe('')
    // A retracted reply leaves a blank row.
    expect(page.tail([said(0, ' \n')])).toBe('')
  })

  it('stopped after text, a tool call and more text: the text in order, the tool call where it was', async () => {
    const page = await openPage(turnLog(1, STOPPED))
    const rows = [said(2, 'Then the tests.'), said(0, 'Looking first.'), call(1)]
    expect(read(page, rows)).toEqual({ group: [], foot: ['Looking first.', 'Then the tests.'] })
    expect(page.steps(rows)).toContain(TOOLS)
    expect(page.tail(rows)).not.toContain(TOOLS)
  })

  it('shows the step DSH got no message for, and not again the one it answered', async () => {
    const page = await openPage(turnLog(1, STOPPED, [{ answer: 'First answer.' }, {}]))
    const rows = [said(0, 'First answer.', { answer: true }), said(0, 'Half a second', { step: 2 })]
    expect(read(page, rows)).toEqual({ group: [], foot: ['Half a second'] })
  })

  it('shows it on a page that starts inside the turn', async () => {
    const [, , ...events] = turnLog(1, STOPPED)
    const page = await openPage(events)
    expect(page.tail([said(0, 'Looking first.')])).toContain('Looking first.')
  })
})

describe('turns that keep their text where it was', () => {
  const answered = [said(0, 'Looking first.'), call(1), said(2, 'Final answer.', { answer: true })]

  it.each([['completed', COMPLETED], ['stopped later', STOPPED], ['failed later', FAILED]])('a turn with an answer that %s', async (_, reason) => {
    const page = await openPage(turnLog(1, reason, [{ answer: 'Final answer.' }]))
    expect(read(page, answered)).toEqual({ group: ['Looking first.'], foot: [] })
  })

  it('a completed turn that ended on a tool call', async () => {
    const page = await openPage(turnLog(1, COMPLETED))
    expect(read(page, [said(0, 'Looking first.'), call(1)])).toEqual({ group: ['Looking first.'], foot: [] })
  })

  it('a live turn', async () => {
    const page = await openPage(turnLog(1))
    expect(read(page, [said(0, 'Looking first.')])).toEqual({ group: ['Looking first.'], foot: [] })
  })

  it('a turn of the native renderer: DSH draws its text', async () => {
    const page = await openPage(turnLog(1, STOPPED))
    const rows = [said(0, 'Looking first.', { renderer: 'native' }), call(1), said(2, 'Then the tests.', { renderer: 'native' })]
    expect(page.tail(rows)).toBe('')
    expect(page.steps(rows)).toContain(TOOLS)
  })

  it('the prose of a teammate', async () => {
    const page = await openPage(turnLog(1, STOPPED))
    const rows = [said(0, 'I will ask a helper.'), said(1, 'The helper wrote this.', { parentToolUseId: 'agent-1' })]
    expect(read(page, rows).foot).toEqual(['I will ask a helper.'])
  })

  it('a turn of another agent', async () => {
    const page = await openPage([
      ...turnLog(1, COMPLETED, [{ answer: 'Hello.' }]),
      ...turnLog(2, STOPPED, [{ answer: 'Partial.', provider: 'deepseek' }], 11),
    ])
    const rows = [said(0, 'Hello.', { answer: true })]
    expect(page.steps(rows, 2)).toBe('')
    expect(page.tail(rows, 2)).toBe('')
  })
})
