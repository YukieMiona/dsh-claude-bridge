import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ConversationTimelineSnapshot, ConversationViewDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { normalizeActivity, type ClaudeActivityEvent } from '../src/events.ts'
import { ClaudeActivityTail } from '../src/client/ClaudeActivityTail.tsx'
import { claudeTurnDefinition } from '../src/client/conversation-sidecar.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import type { ClaudeClientProjection } from '../src/client/projection.ts'
import { loadConversationNodeAssembler } from './conversation-assembler.ts'

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

const INTERRUPTED = { kind: 'interrupted' }
const DISPOSED = { kind: 'aborted', reason: { kind: 'disposed' } }
const COMPLETED = { kind: 'completed' }

/** One message DSH logged: its text blocks, with a thinking block for null. */
interface Message {
  readonly blocks: readonly (string | null)[]
  readonly provider?: string
}
const drew = (...blocks: (string | null)[]): Message => ({ blocks })

interface LogEvent { readonly type: string; readonly seq: number; readonly time: number; readonly data: object }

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

async function openPage(events: readonly LogEvent[]) {
  const Assembler = await loadConversationNodeAssembler()
  const view: ConversationViewDefinition = {
    target: 'timeline',
    create: () => ({
      empty: { turnOrder: [], turns: new Map() } satisfies ConversationTimelineSnapshot,
      replace: input => input.timeline,
      apply: input => input.timeline,
    }),
  }
  const assembler = new Assembler(
    { entries: () => [claudeTurnDefinition], fallbackEntry: () => undefined },
    { entries: () => [view] },
  )
  assembler.activateTarget('timeline')
  const entry = (event: LogEvent) => ({ event, view: undefined }) as never
  assembler.replaceWindow(events.map(entry), false)
  return {
    append: (event: LogEvent) => { assembler.append(entry(event)) },
    /** What the page shows at the end of `turn`. */
    tail(activities: readonly ClaudeActivityEvent[], turn = 1): string {
      assembler.flush()
      const location = (assembler.snapshot('timeline') as ConversationTimelineSnapshot).turns.get(turn)
      const projection = { schemaVersion: 1, revision: 1, owned: true, commands: [], activities } as ClaudeClientProjection
      return renderToStaticMarkup(
        <ClaudeActivityTail
          turn={location as never}
          useClaudeProjection={(<T,>(select: (value: ClaudeClientProjection) => T) => select(projection)) as never}
          t={t}
          openDiff={() => undefined}
        />,
      )
    },
  }
}

/** The paragraphs above the closing line. */
const paragraphs = (html: string): string[] =>
  [...html.split('class="dsh-claude-turn-closing"')[0]!.matchAll(/<p\b[^>]*>(.*?)<\/p>/gsu)].map(match => match[1]!.replace(/<[^>]+>/gu, ''))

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

  it('leaves out subagent prose, prose the plugin draws and blank rows', async () => {
    expect(await prose(turnLog(1, [drew('Looking first.')], INTERRUPTED), [
      row(1, 'Looking first.'),
      row(2, 'A subagent wrote this.', { parentToolUseId: 'agent-1' }),
      row(3, 'The plugin draws this.', { renderer: 'plugin' }),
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
