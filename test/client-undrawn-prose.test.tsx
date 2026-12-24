import { describe, expect, it } from 'vitest'
import { normalizeActivity, type ClaudeActivityEvent } from '../src/events.ts'
import { openPage, paragraphs, type LogEvent } from './turn-tail-page.tsx'

const INTERRUPTED = { kind: 'interrupted' }
const DISPOSED = { kind: 'aborted', reason: { kind: 'disposed' } }
const COMPLETED = { kind: 'completed' }

/** One message DSH logged: its text blocks, with a thinking block for null. */
interface Message {
  readonly blocks: readonly (string | null)[]
  readonly provider?: string
}
const drew = (...blocks: (string | null)[]): Message => ({ blocks })

/** The log of one DSH turn: a step for each message, then the end if it has one. */
function turnLog(turn: number, messages: readonly Message[], reason?: object, firstSeq = 1): LogEvent[] {
  const events: Omit<LogEvent, 'seq' | 'time'>[] = [{ type: 'turn/start', data: { turn } }]
  for (const [index, { blocks, provider = 'claude' }] of messages.entries()) {
    const step = index + 1
    const content = blocks.map(text => text === null ? { type: 'reasoning', text: 'Weighing it.' } : { type: 'text', text })
    events.push(
      { type: 'step/start', data: { turn, step } },
      { type: 'assistant/message', data: { turn, step, stream: [], message: { role: 'assistant', content, source: { provider, model: 'default' } } } },
      { type: 'step/end', data: { turn, step } },
    )
  }
  if (reason !== undefined) events.push({ type: 'turn/end', data: { turn, reason } })
  return events.map((event, index) => ({ ...event, seq: firstSeq + index, time: (firstSeq + index) * 1_000 }))
}

/** One prose row as the plugin stores it: redacted and cut. */
const row = (step: number, text: string, fields: Partial<ClaudeActivityEvent> = {}): ClaudeActivityEvent =>
  normalizeActivity({ turn: 1, step, ordinal: 0, kind: 'text', phase: 'updated', renderer: 'native', text, ...fields })

const prose = async (events: readonly LogEvent[], activities: readonly ClaudeActivityEvent[], turn = 1): Promise<string[]> =>
  paragraphs((await openPage(events)).tail(activities, turn))

describe('Claude prose DSH had not drawn when a restart cut the turn', () => {
  it.each([['interrupted', INTERRUPTED], ['disposed', DISPOSED]])('shows it once, in order and as Markdown, at the end of an %s turn', async (_, reason) => {
    const page = await openPage(turnLog(1, [drew('Looking first.')], reason))
    const html = page.tail([row(3, 'Final **answer**.'), row(1, 'Looking first.'), row(2, 'Then the tests.')])
    expect(paragraphs(html)).toEqual(['Then the tests.', 'Final answer.'])
    expect(html).toContain('<strong')
    // The turn keeps its closing line, below the prose.
    expect(html.indexOf('Final')).toBeLessThan(html.indexOf('dsh-claude-turn-closing'))
  })

  it('shows nothing before the turn ends', async () => {
    const page = await openPage(turnLog(1, [drew('Looking first.')]))
    const rows = [row(1, 'Looking first.'), row(2, 'Final ans')]
    expect(page.tail(rows)).toBe('')
    page.append({ type: 'turn/end', seq: 5, time: 5_000, data: { turn: 1, reason: INTERRUPTED } })
    expect(paragraphs(page.tail(rows))).toEqual(['Final ans'])
  })

  it('shows it for a turn whose log holds no Claude message, and nothing else', async () => {
    const page = await openPage(turnLog(1, [], INTERRUPTED))
    const html = page.tail([
      row(1, 'Final answer.'),
      row(1, '', { ordinal: 1, kind: 'tool-call', phase: 'started', toolUseId: 'e1', toolName: 'Edit', detail: JSON.stringify({ file_path: '/repo/a.ts', old_string: 'a', new_string: 'b' }) }),
      row(1, '', { ordinal: 2, kind: 'tool-result', phase: 'completed', toolUseId: 'e1' }),
      { turn: 1, step: 1, ordinal: 3, kind: 'usage', phase: 'completed', usage: { inputTokens: 1, outputTokens: 1 } },
    ])
    expect(paragraphs(html)).toEqual(['Final answer.'])
    expect(html).not.toContain('dsh-claude-turn-closing')
    expect(html).not.toContain('dsh-claude-turn-changes')
    expect(html).not.toContain('token')
  })

  it('shows a row that starts with a masked value', async () => {
    const key = `sk-${'x'.repeat(12)}`
    expect(await prose(turnLog(1, [drew('Looking first.')], INTERRUPTED), [
      row(1, 'Looking first.'), row(2, `${key} is the key.`),
    ])).toEqual(['[REDACTED] is the key.'])
  })

  it('leaves out subagent prose, prose the plugin draws and blank rows', async () => {
    expect(await prose(turnLog(1, [drew('Looking first.')], INTERRUPTED), [
      row(1, 'Looking first.'),
      row(2, 'A subagent wrote this.', { parentToolUseId: 'agent-1' }),
      row(1, 'The plugin draws this.', { ordinal: 1, renderer: 'plugin' }),
      row(4, ' \n'),
      row(5, 'Final answer.'),
    ])).toEqual(['Final answer.'])
  })
})

describe('a Claude that goes on after the restart', () => {
  // Its first message in the next turn is stored there too.
  const next = (text: string) => row(1, text, { turn: 2 })

  it('leaves a message to the next turn when that turn gets it whole again', async () => {
    const page = await openPage([
      ...turnLog(1, [drew('Looking first.')], INTERRUPTED),
      ...turnLog(2, [drew('Final answer.')], COMPLETED, 6),
    ])
    const rows = [row(1, 'Looking first.'), row(2, 'Then the tests.'), row(3, 'Final answer.')]
    expect(paragraphs(page.tail(rows))).toEqual(['Then the tests.', 'Final answer.'])
    expect(paragraphs(page.tail([...rows, next('Final answer.')]))).toEqual(['Then the tests.'])
  })

  it('leaves the message to a next turn that the plugin draws', async () => {
    expect(await prose(turnLog(1, [drew('Looking first.')], INTERRUPTED), [
      row(1, 'Looking first.'), row(2, 'Final answer.'), row(1, 'Final answer.', { turn: 2, renderer: 'plugin' }),
    ])).toEqual([])
  })

  it('keeps the start of a message that the next turn only finishes', async () => {
    expect(await prose(turnLog(1, [], INTERRUPTED), [row(1, 'Final'), next('answer.')])).toEqual(['Final'])
  })
})

describe('Claude prose DSH had drawn', () => {
  const answer = row(9, 'Final answer.')

  it('is not shown again when the stored copy has a masked value', async () => {
    const drawn = 'Add the field `token: string` to the options.'
    expect(row(1, drawn).text).not.toBe(drawn)
    expect(await prose(turnLog(1, [drew(drawn)], INTERRUPTED), [row(1, drawn), answer])).toEqual(['Final answer.'])
  })

  it('is not shown again when a masked value would reach over the end of a row', async () => {
    // One block holds both rows, and redaction of that block takes the first
    // word of the second row for the value of `token:`.
    expect(await prose(turnLog(1, [drew('Checking the token:\n\nNext, the tests.')], INTERRUPTED), [
      row(1, 'Checking the token:'), row(2, 'Next, the tests.'), answer,
    ])).toEqual(['Final answer.'])
  })

  it.each([
    ['First part.Second part.'],
    ['First part.\n\nSecond part.'],
  ])('is not shown again when thinking split one stored row into two blocks: %j', async stored => {
    expect(await prose(turnLog(1, [drew('First part.', null, 'Second part.')], INTERRUPTED), [
      row(1, stored), answer,
    ])).toEqual(['Final answer.'])
  })

  it('is not shown again when thinking splits the row behind a masked value', async () => {
    const drawn = ['Put `token: abc` in ', 'the env file.'] as const
    expect(await prose(turnLog(1, [drew(drawn[0], null, drawn[1])], INTERRUPTED), [
      row(1, drawn.join('')), answer,
    ])).toEqual(['Final answer.'])
  })

  it('is not shown again when the stored copy was cut at its limit', async () => {
    const drawn = 'one more word '.repeat(5_000)
    const stored = row(1, drawn)
    expect(stored.text!.length).toBeLessThan(drawn.length)
    expect(await prose(turnLog(1, [drew(drawn)], INTERRUPTED), [stored, answer])).toEqual(['Final answer.'])
  })

  it('is not shown again when a row in the middle matches nothing', async () => {
    expect(await prose(turnLog(1, [drew('One.'), drew('Two, as drawn.'), drew('Three.')], INTERRUPTED), [
      row(1, 'One.'), row(2, 'Two, as stored.'), row(3, 'Three.'), answer,
    ])).toEqual(['Final answer.'])
  })

  it('is not shown again when the next row ends with the words of a row that the log lacks', async () => {
    expect(await prose(turnLog(1, [drew('Yes.'), drew('Now Done.')], INTERRUPTED), [row(1, 'Yes.'), row(2, 'Done.'), row(3, 'Now Done.')])).toEqual([])
  })

  it('is not shown again when a step was logged in another order', async () => {
    expect(await prose(turnLog(1, [drew('Done.'), drew('Done. Now the docs.')], INTERRUPTED), [
      row(1, 'Done. Now the docs.'), row(2, 'Done.'), answer,
    ])).toEqual(['Final answer.'])
    // A last answer with the words of one of them is still a row of its own.
    expect(await prose(turnLog(1, [drew('Done.'), drew('Done. Now the docs.')], INTERRUPTED), [
      row(1, 'Done. Now the docs.'), row(2, 'Done.'), row(3, 'Now the docs.'),
    ])).toEqual(['Now the docs.'])
  })

  it('does not stand in for a short last answer with the same words', async () => {
    expect(await prose(turnLog(1, [drew('Done. Now the docs.')], INTERRUPTED), [
      row(1, 'Done. Now the docs.'), row(2, 'Done.'),
    ])).toEqual(['Done.'])
  })

  it('does not stand in for a short last answer when DSH stopped inside the row before it', async () => {
    expect(await prose(turnLog(1, [drew('Looking first.\n\nDone. Now the d')], DISPOSED), [
      row(1, 'Looking first.'), row(2, 'Done. Now the docs.'), row(3, 'Done.'),
    ])).toEqual(['Done. Now the docs.', 'Done.'])
  })
})

describe('a short last answer that the drawn text holds somewhere', () => {
  const done = row(9, 'Done.')

  it('shows when DSH stopped after a masked value, inside the row before it', async () => {
    const whole = 'Put `token: abc` in the env file. Done. Then run the tests.'
    expect(await prose(turnLog(1, [drew('Looking first.'), drew(whole.slice(0, whole.indexOf(' run')))], DISPOSED), [
      row(1, 'Looking first.'), row(2, whole), done,
    ])).toEqual(['Put `token: [REDACTED] in the env file. Done. Then run the tests.', 'Done.'])
  })

  it('shows when the row before it ends with a masked value', async () => {
    const drawn = 'The last state is token: Done.'
    expect(row(1, drawn).text).toBe('The last state is token: [REDACTED]')
    expect(await prose(turnLog(1, [drew(drawn)], INTERRUPTED), [row(1, drawn), done])).toEqual(['Done.'])
  })

  it('shows when the row before it was cut at its limit', async () => {
    const kept = row(1, 'x'.repeat(70_000)).text!.replace(/[^x]+$/u, '')
    const drawn = `${kept}Done. Then the tests.`
    expect(row(1, drawn).text!.startsWith(kept)).toBe(true)
    expect(row(1, drawn).text).not.toContain('Done.')
    expect(await prose(turnLog(1, [drew(drawn)], INTERRUPTED), [row(1, drawn), done])).toEqual(['Done.'])
  })

  it('shows when Claude said the same two things before and thinking split the first', async () => {
    const messages = [drew('Let', null, 'me check.\n\nDone.'), drew('Let me check.')]
    expect(await prose(turnLog(1, messages, INTERRUPTED), [row(1, 'Let me check.'), row(1, 'Done.', { ordinal: 1 }), row(2, 'Let me check.'), done])).toEqual(['Done.'])
  })
})

describe('prose that a plugin record draws', () => {
  const said = (text: string) => ({ turn: 1, step: 1, kind: 'text', text })
  /** One prose block before a tool call: its record, then its marked row. */
  const log = (text: string): LogEvent[] => [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'step/start', data: { turn: 1, step: 1 } },
    { type: 'plugin:dsh-claude/prose', data: { ...said(text), toCall: 3, at: 0, of: 1 } },
    { type: 'assistant/message', data: { turn: 1, step: 1, stream: [], message: { role: 'assistant', content: [{ type: 'text', text }], source: { provider: 'claude', model: 'default', dshClaudeProse: { at: 0, of: 1, record: true } } } } },
    { type: 'turn/end', data: { turn: 1, reason: DISPOSED } },
  ].map((event, index) => ({ ...event, seq: index + 1, time: (index + 1) * 1_000 }))
  // The web client holds the marked rows of a step back until a reload.
  const live = (events: LogEvent[]): LogEvent[] => events.filter(event => event.type !== 'assistant/message')

  it.each([['live', live], ['reloaded', (events: LogEvent[]) => events]])('counts once as drawn on a %s page', async (_, seen) => {
    expect(await prose(seen(log('Done.')), [row(1, 'Done.')])).toEqual([])
    expect(await prose(seen(log('Done.')), [row(1, 'Done.'), row(2, 'Done.')])).toEqual(['Done.'])
  })
})

describe('a page that starts inside the cut turn', () => {
  it('shows the prose DSH had not drawn, and nothing else', async () => {
    const [, ...events] = turnLog(1, [drew('Looking first.')], INTERRUPTED)
    const html = (await openPage(events)).tail([row(1, 'Looking first.'), row(2, 'Final answer.')])
    expect(paragraphs(html)).toEqual(['Final answer.'])
    expect(html).not.toContain('dsh-claude-turn-closing')
  })

  it.each([['no message', -1], ['only a blank one', -4]])('shows nothing while %s is loaded', async (_, from) => {
    const events = turnLog(1, [drew('Looking first.'), drew('')], INTERRUPTED).slice(from)
    expect((await openPage(events)).tail([row(1, 'Looking first.'), row(2, 'Final answer.')])).toBe('')
  })
})

describe('turns that show no extra prose', () => {
  const rows = [row(1, 'Looking first.'), row(2, 'Final answer.')]

  it.each([
    ['completed', COMPLETED],
    ['failed', { kind: 'error', error: { code: 'UNKNOWN', message: 'failed' } }],
    ['stopped', { kind: 'aborted', reason: { kind: 'user' } }],
  ])('a turn that %s', async (_, reason) => {
    const html = (await openPage(turnLog(1, [drew('Looking first.')], reason))).tail(rows)
    expect(paragraphs(html)).toEqual([])
    expect(html).toContain('dsh-claude-turn-closing')
  })

  it('a cut turn that DSH had drawn to its end', async () => {
    expect(await prose(turnLog(1, [drew('Looking first.'), drew('Final answer.')], INTERRUPTED), rows)).toEqual([])
  })

  it('a cut turn of another provider', async () => {
    const page = await openPage([
      ...turnLog(1, [drew('Looking first.')], COMPLETED),
      ...turnLog(2, [{ blocks: ['Hello.'], provider: 'deepseek' }], INTERRUPTED, 6),
      ...turnLog(3, [], INTERRUPTED, 11),
    ])
    expect(page.tail(rows, 2)).toBe('')
    expect(page.tail(rows, 3)).toBe('')
  })
})
