import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { askClaude, type AskProgress } from '../src/client/ask-api.ts'
import { ClaudeSideQuestion } from '../src/client/ClaudeSideQuestion.tsx'
import { SideQuestionStore, type SideQuestion } from '../src/client/side-question.ts'

vi.mock('../src/client/ask-api.ts', () => ({ askClaude: vi.fn() }))

const t = ((key: string) => key) as never
const card = (value: SideQuestion | undefined) => renderToStaticMarkup(
  <ClaudeSideQuestion sessionId="one" t={t} sideQuestions={{ subscribe: () => () => undefined, get: () => value, close: () => undefined }} />,
)

/** Every question waits until the test answers it. */
function answers() {
  const open: { question: string; signal: AbortSignal; say: (text: string) => void; end: () => void; fail: (error: Error) => void }[] = []
  vi.mocked(askClaude).mockImplementation((_sessionId, request, onProgress: (progress: AskProgress) => void, signal) => new Promise<void>((resolve, reject) => {
    open.push({ question: request.question, signal: signal!, say: text => { onProgress({ type: 'text', text }) }, end: resolve, fail: reject })
  }))
  return open
}
const settled = () => new Promise(resolve => setTimeout(resolve, 0))

afterEach(() => { vi.mocked(askClaude).mockReset() })

describe('the side question of a session', () => {
  it('shows the question at once and the answer when it is there', async () => {
    const open = answers()
    const store = new SideQuestionStore(() => 'failed')
    const changed = vi.fn()
    store.subscribe(changed)
    store.ask('one', 'which port?')
    expect(store.get('one')).toEqual({ question: 'which port?' })
    expect(store.get('two')).toBeUndefined()
    open[0]!.say('3080')
    open[0]!.end()
    await settled()
    expect(store.get('one')).toEqual({ question: 'which port?', answer: '3080' })
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('drops the old question for a new one, and for a close', async () => {
    const open = answers()
    const store = new SideQuestionStore(() => 'failed')
    store.ask('one', 'first')
    store.ask('one', 'second')
    expect(open[0]!.signal.aborted).toBe(true)
    open[0]!.fail(new Error('late'))
    await settled()
    expect(store.get('one')).toEqual({ question: 'second' })
    store.close('one')
    expect(open[1]!.signal.aborted).toBe(true)
    open[1]!.end()
    await settled()
    expect(store.get('one')).toBeUndefined()
  })

  it('says why there is no answer', async () => {
    const open = answers()
    const store = new SideQuestionStore(() => 'failed')
    store.ask('one', 'why?')
    open[0]!.fail(new Error('Region not supported'))
    await settled()
    expect(store.get('one')).toEqual({ question: 'why?', error: 'Region not supported' })
  })
})

describe('the card above the composer', () => {
  it('is there only with a question', () => {
    expect(card(undefined)).toBe('')
    const waiting = card({ question: 'which port?' })
    expect(waiting).toContain('which port?')
    expect(waiting).toContain('askThinking')
    expect(waiting).not.toContain('askCopyAnswer')
  })

  it('has a copy button for an answer and an alert for an error', () => {
    expect(card({ question: 'q', answer: 'Port **3080**' })).toContain('askCopyAnswer')
    const failed = card({ question: 'q', error: 'Region not supported' })
    expect(failed).toContain('role="alert"')
    expect(failed).not.toContain('askCopyAnswer')
  })
})
