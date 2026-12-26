// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  caretEdge, doublePress, IDLE_WALK, PromptHistory, promptsOfRecords, recallStep, searchHistory,
  HISTORY_PROMPT_LIMIT, HISTORY_SESSION_LIMIT, type HistorySessionRow,
} from '../src/client/prompt-history.ts'
import { REATTACHED_TURN_LABEL, SUPERVISOR_TURN_LABELS } from '../src/turn-labels.ts'
import { installComposerKeys, registerFixedRows, watchEscapeSequence, type FixedInput } from '../src/client/composer-keys.ts'

const userEvent = (text: string, time: number, kind = 'user') => ({
  type: 'event',
  event: { type: 'user/message', seq: time, time, data: { role: 'user', source: { kind }, content: [{ type: 'text', text }] } },
})

describe('prompt history rules', () => {
  it('reads only typed prompts from the Host log', () => {
    const records = [
      userEvent('fix the bug', 1),
      userEvent('agent note', 2, 'agent'),
      { type: 'event', event: { type: 'assistant/message', seq: 3, time: 3, data: {} } },
      userEvent('   ', 4),
    ]
    expect(promptsOfRecords('s', records)).toEqual([{ text: 'fix the bug', time: 1, sessionId: 's' }])
  })

  it('leaves out the prompts the supervisor writes for turns Claude Code started', () => {
    const records = [userEvent('fix the bug', 1), ...[...SUPERVISOR_TURN_LABELS].map((label, index) => userEvent(label, index + 2))]
    expect(promptsOfRecords('s', records).map(prompt => prompt.text)).toEqual(['fix the bug'])
    expect(SUPERVISOR_TURN_LABELS.has(REATTACHED_TURN_LABEL)).toBe(true)
  })

  it('walks like the CLI: the unsent draft comes back past the newest entry', () => {
    const entries = ['newest', 'older']
    let move = recallStep(IDLE_WALK, 'up', 'my draft', entries)
    expect(move.set).toBe('newest')
    move = recallStep(move.walk, 'up', 'newest', entries)
    expect(move.set).toBe('older')
    expect(recallStep(move.walk, 'up', 'older', entries).set).toBeUndefined()
    move = recallStep(move.walk, 'down', 'older', entries)
    expect(move.set).toBe('newest')
    move = recallStep(move.walk, 'down', 'newest', entries)
    expect(move.set).toBe('my draft')
    expect(recallStep(move.walk, 'down', 'my draft', entries).set).toBeUndefined()
  })

  it('restarts the walk from an edited recall', () => {
    const first = recallStep(IDLE_WALK, 'up', '', ['a', 'b'])
    const edited = recallStep(first.walk, 'up', 'a!', ['a', 'b'])
    expect(edited.set).toBe('a')
    expect(edited.walk.draft).toBe('a!')
  })

  it('searches by substring, case-insensitive, order kept', () => {
    expect(searchHistory(['Fix tests', 'add docs', 'fix lint'], 'FIX')).toEqual(['Fix tests', 'fix lint'])
    expect(searchHistory(['a', 'b'], '  ')).toEqual(['a', 'b'])
  })

  it('counts a double press only inside the interval and on the same target', () => {
    expect(doublePress(undefined, 100, 's', 500)).toBe(false)
    expect(doublePress({ at: 100, target: 's' }, 600, 's', 500)).toBe(true)
    expect(doublePress({ at: 100, target: 's' }, 601, 's', 500)).toBe(false)
    expect(doublePress({ at: 100, target: 's' }, 200, 't', 500)).toBe(false)
  })
})

function caretIn(root: Element, node: Node, offset: number): Selection {
  const selection = document.getSelection()!
  const range = document.createRange()
  range.setStart(node, offset)
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
  void root
  return selection
}

describe('caret edge', () => {
  it('finds the first and last line across <br> and blocks', () => {
    const root = document.createElement('div')
    root.innerHTML = '<p><span>ab</span><br><span>cd</span></p><p><span>ef</span></p>'
    document.body.appendChild(root)
    const [ab, cd, ef] = [...root.querySelectorAll('span')].map(span => span.firstChild!)
    expect(caretEdge(root, caretIn(root, ab!, 1))).toEqual({ first: true, last: false })
    expect(caretEdge(root, caretIn(root, cd!, 1))).toEqual({ first: false, last: false })
    expect(caretEdge(root, caretIn(root, ef!, 2))).toEqual({ first: false, last: true })
    root.innerHTML = '<p><span>one line</span></p>'
    expect(caretEdge(root, caretIn(root, root.querySelector('span')!.firstChild!, 3))).toEqual({ first: true, last: true })
    root.remove()
  })
})

interface Harness {
  input: HTMLElement
  drafts: Map<string, string>
  hostKeys: string[]
  setDraft: ReturnType<typeof vi.fn>
  openSearch: ReturnType<typeof vi.fn>
  page: ReturnType<typeof vi.fn>
  dispose: () => void
}

function harness(options: { owned?: boolean; searchBound?: boolean; draft?: string; editable?: boolean; pages?: Record<string, readonly unknown[]> } = {}): Harness {
  document.body.innerHTML = '<div data-conversation-session="s1"><div data-composer-card><div data-composer-input contenteditable="true"><p><span>x</span></p></div></div></div>'
  const input = document.querySelector<HTMLElement>('[data-composer-input]')!
  const drafts = new Map([['s1', options.draft ?? '']])
  const span = input.querySelector('span')!
  span.textContent = options.draft === undefined || options.draft === '' ? '' : options.draft
  if (span.firstChild === null) span.appendChild(document.createTextNode(''))
  caretIn(input, span.firstChild!, 0)
  const hostKeys: string[] = []
  // The Host's own recall listens on the editor root (Lexical), below the capture.
  input.addEventListener('keydown', event => { hostKeys.push(event.key) })
  const setDraft = vi.fn((sessionId: string, text: string) => { drafts.set(sessionId, text) })
  const openSearch = vi.fn()
  const pages = options.pages ?? { s1: [userEvent('first', 1), userEvent('second', 2)] }
  const page = vi.fn(async (sessionId: string) => pages[sessionId] ?? [])
  const history = new PromptHistory({ rows: () => Object.keys(pages).map((sessionId, index) => ({ sessionId, updatedAt: 9 - index, cwd: '/repo' })), page })
  const dispose = installComposerKeys({
    document,
    owns: () => options.owned ?? true,
    draft: sessionId => ({ text: drafts.get(sessionId) ?? '', editable: options.editable ?? true }),
    setDraft,
    cwd: () => '/repo',
    history,
    openSearch,
    searchBound: () => options.searchBound ?? true,
  })
  return { input, drafts, hostKeys, setDraft, openSearch, page, dispose }
}

const press = (target: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

describe('composer keys', () => {
  let current: Harness | undefined
  afterEach(() => { current?.dispose(); current = undefined; document.body.innerHTML = '' })

  it('recalls the newest prompt on Up and keeps the Host recall out', async () => {
    current = harness()
    const event = press(current.input, 'ArrowUp')
    expect(event.defaultPrevented).toBe(true)
    expect(current.hostKeys).toEqual([])
    await vi.waitFor(() => { expect(current!.setDraft).toHaveBeenCalledWith('s1', 'second') })
    // The walk goes on from the shown entry, then Down gives back the draft.
    press(current.input, 'ArrowUp')
    expect(current.setDraft).toHaveBeenLastCalledWith('s1', 'first')
    press(current.input, 'ArrowDown')
    press(current.input, 'ArrowDown')
    expect(current.setDraft).toHaveBeenLastCalledWith('s1', '')
  })

  it('reads nothing from the Host until a key asks for a prompt', async () => {
    current = harness()
    current.input.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await Promise.resolve()
    expect(current.page).not.toHaveBeenCalled()
  })

  it('goes on to the other sessions of the directory when Up passes the oldest prompt of this one', async () => {
    current = harness({ pages: { s1: [userEvent('mine', 5)], s2: [userEvent('theirs', 9)] } })
    press(current.input, 'ArrowUp')
    await vi.waitFor(() => { expect(current!.drafts.get('s1')).toBe('mine') })
    expect(current.page).toHaveBeenCalledTimes(1)
    press(current.input, 'ArrowUp')
    await vi.waitFor(() => { expect(current!.drafts.get('s1')).toBe('theirs') })
    press(current.input, 'ArrowDown')
    expect(current.drafts.get('s1')).toBe('mine')
    press(current.input, 'ArrowDown')
    expect(current.drafts.get('s1')).toBe('')
  })

  it('still reaches the prompts that arrived while the person had moved on', async () => {
    current = harness({ pages: { s1: [userEvent('mine', 5), userEvent('newest', 6)], s2: [userEvent('theirs', 9)] } })
    const shown = async (key: string, text: string): Promise<void> => {
      press(current!.input, key)
      await vi.waitFor(() => { expect(current!.drafts.get('s1')).toBe(text) })
    }
    await shown('ArrowUp', 'newest')
    await shown('ArrowUp', 'mine')
    press(current.input, 'ArrowUp')
    press(current.input, 'ArrowDown')
    expect(current.drafts.get('s1')).toBe('newest')
    await vi.waitFor(() => { expect(current!.page).toHaveBeenCalledTimes(2) })
    await new Promise(resolve => { setTimeout(resolve, 0) })
    await shown('ArrowUp', 'mine')
    await shown('ArrowUp', 'theirs')
  })

  it('asks the Host once while Up is held', async () => {
    current = harness()
    for (let repeat = 0; repeat < 5; repeat += 1) press(current.input, 'ArrowUp')
    await vi.waitFor(() => { expect(current!.drafts.get('s1')).toBe('second') })
    expect(current.page).toHaveBeenCalledTimes(1)
  })

  it('keeps a draft that was typed while the Host answered', async () => {
    current = harness()
    press(current.input, 'ArrowUp')
    current.drafts.set('s1', 'typed')
    await vi.waitFor(() => { expect(current!.page).toHaveBeenCalledTimes(1) })
    await new Promise(resolve => { setTimeout(resolve, 0) })
    expect(current.setDraft).not.toHaveBeenCalled()
  })

  it('leaves a session it does not own to the Host', () => {
    current = harness({ owned: false })
    const event = press(current.input, 'ArrowUp')
    expect(event.defaultPrevented).toBe(false)
    expect(current.hostKeys).toEqual(['ArrowUp'])
    expect(current.page).not.toHaveBeenCalled()
  })

  it('leaves the arrows to an open composer menu', () => {
    current = harness()
    document.querySelector('[data-composer-card]')!.insertAdjacentHTML('beforeend', '<div data-trigger-menu></div>')
    press(current.input, 'ArrowUp')
    expect(current.hostKeys).toEqual(['ArrowUp'])
  })

  it('moves the caret instead of recalling when it is not on the first line', () => {
    current = harness()
    current.input.innerHTML = '<p><span>ab</span><br><span>cd</span></p>'
    caretIn(current.input, current.input.querySelectorAll('span')[1]!.firstChild!, 1)
    const event = press(current.input, 'ArrowUp')
    expect(event.defaultPrevented).toBe(false)
    expect(current.page).not.toHaveBeenCalled()
  })

  it('opens the search on Ctrl+R and stops the browser reload, except where the app owns it', () => {
    current = harness()
    const event = press(current.input, 'r', { code: 'KeyR', ctrlKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(current.openSearch).toHaveBeenCalledWith('s1')
    current.dispose()
    current = harness({ searchBound: false })
    const desktop = press(current.input, 'r', { code: 'KeyR', ctrlKey: true })
    expect(desktop.defaultPrevented).toBe(false)
    expect(current.openSearch).not.toHaveBeenCalled()
    current.dispose()
    // A draft being sent, or one with chips: no search, no recall.
    current = harness({ editable: false })
    press(current.input, 'r', { code: 'KeyR', ctrlKey: true })
    expect(current.openSearch).not.toHaveBeenCalled()
  })
})

describe('prompt history reads', () => {
  const rows: HistorySessionRow[] = [
    ...Array.from({ length: 40 }, (_, index) => ({ sessionId: `s${index}`, updatedAt: index, cwd: '/repo' })),
    { sessionId: 'elsewhere', updatedAt: 99, cwd: '/other' },
    { sessionId: 'child', updatedAt: 99, cwd: '/repo', parentSessionId: 's1' },
  ]
  const all = async (history: PromptHistory, sessionId: string): Promise<readonly string[]> => {
    let last: readonly string[] = []
    for await (const entries of history.read('/repo', sessionId)) last = entries
    return last
  }

  it('gives this session first, then the sessions used last, and reads no further than asked', async () => {
    const page = vi.fn(async (sessionId: string) => [userEvent(sessionId, Number(sessionId.slice(1)))])
    const read = new PromptHistory({ rows: () => rows, page }).read('/repo', 's0')
    expect((await read.next()).value).toEqual(['s0'])
    expect(page.mock.calls.map(call => call[0])).toEqual(['s0'])
    expect((await read.next()).value).toEqual(['s0', 's39', 's38', 's37'])
    expect(page).toHaveBeenCalledTimes(4)
  })

  it('reads at most the bounded sessions of one directory, and an unchanged one only once', async () => {
    const page = vi.fn(async (sessionId: string) => [userEvent(sessionId, Number(sessionId.slice(1)))])
    let list = rows
    const history = new PromptHistory({ rows: () => list, page })
    const entries = await all(history, 's0')
    expect(entries).toHaveLength(HISTORY_SESSION_LIMIT)
    expect(entries).not.toContain('elsewhere')
    expect(entries).not.toContain('child')
    expect(page).toHaveBeenCalledTimes(HISTORY_SESSION_LIMIT)
    page.mockClear()
    list = rows.map(row => row.sessionId === 's20' ? { ...row, updatedAt: 100 } : row)
    expect((await all(history, 's0')).slice(0, 4)).toEqual(['s0', 's39', 's38', 's20'])
    // This session, whose newest prompt the list may not show yet, and the one that changed.
    expect(page.mock.calls.map(call => call[0])).toEqual(['s0', 's20'])
  })

  it('asks once for a session whose page is still on the way to another reader', async () => {
    const page = vi.fn(async (sessionId: string) => [userEvent(sessionId, Number(sessionId.slice(1)))])
    const history = new PromptHistory({ rows: () => rows.slice(0, 2), page })
    const [first, second] = await Promise.all([all(history, 's0'), all(history, 's0')])
    expect(second).toEqual(first)
    expect(page.mock.calls.filter(call => call[0] === 's1')).toHaveLength(1)
  })

  it('goes on past a session that the Host does not give, and asks for it again next time', async () => {
    let down = true
    const page = vi.fn(async (sessionId: string) => {
      if (sessionId === 's39' && down) throw new Error('timeout')
      return [userEvent(sessionId, Number(sessionId.slice(1)))]
    })
    const history = new PromptHistory({ rows: () => rows, page })
    expect((await all(history, 's0')).slice(0, 3)).toEqual(['s0', 's38', 's37'])
    down = false
    expect((await all(history, 's0')).slice(0, 3)).toEqual(['s0', 's39', 's38'])
  })

  it('keeps what a session said before while the Host does not give it again', async () => {
    let down = false
    const page = vi.fn(async (sessionId: string) => {
      if (sessionId === 's39' && down) throw new Error('timeout')
      return [userEvent(sessionId, Number(sessionId.slice(1)))]
    })
    let list = rows
    const history = new PromptHistory({ rows: () => list, page })
    await all(history, 's0')
    down = true
    list = rows.map(row => row.sessionId === 's39' ? { ...row, updatedAt: 100 } : row)
    for (const _round of ['first', 'second']) expect((await all(history, 's0')).slice(0, 3)).toEqual(['s0', 's39', 's38'])
    expect(page.mock.calls.filter(call => call[0] === 's39')).toHaveLength(3)
  })

  it('lists newest first in a step, folds a repeat, and stops at the prompt limit', async () => {
    const page = async (sessionId: string) => sessionId === 's1'
      ? [userEvent('older', 1), userEvent('again', 6), userEvent('again', 7)]
      : Array.from({ length: 300 }, (_, index) => userEvent(`p${index}`, index))
    const entries = await all(new PromptHistory({ rows: () => rows.slice(0, 2), page }), 's1')
    expect(entries.slice(0, 3)).toEqual(['again', 'older', 'p299'])
    expect(entries).toHaveLength(HISTORY_PROMPT_LIMIT)
  })
})

describe('Esc Esc rewind menu', () => {
  const setup = (state: { idle?: boolean; draft?: string; owned?: boolean } = {}) => {
    document.body.innerHTML = '<div data-conversation-session="s1"><div data-composer-input contenteditable="true"></div></div>'
    const target = document.querySelector('[data-composer-input]')!
    let listener: ((input: FixedInput) => void) | undefined
    let clock = 0
    const open = vi.fn()
    const dispose = watchEscapeSequence({
      document,
      owns: () => state.owned ?? true,
      draft: () => ({ text: state.draft ?? '', editable: true }),
      idle: () => state.idle ?? true,
      openRewindMenu: open,
      stopSequenceMs: () => 500,
      observeFixedInput: next => { listener = next; return () => { listener = undefined } },
      now: () => clock,
    })
    const consume = vi.fn()
    const escape = (at: number): void => {
      clock = at
      press(target, 'Escape')
      listener?.({
        type: 'keydown',
        gesture: { code: 'Escape', control: false, alt: false, shift: false, meta: false, repeat: false, composing: false, defaultPrevented: false },
        context: { modal: null, target },
        consume,
      } as FixedInput)
    }
    return { escape, open, consume, dispose, reset: () => listener?.({ type: 'reset' }) }
  }

  it('opens on two presses inside the interval and never consumes Esc', () => {
    const run = setup()
    run.escape(0)
    run.escape(400)
    expect(run.open).toHaveBeenCalledWith('s1')
    expect(run.consume).not.toHaveBeenCalled()
    run.dispose()
  })

  it('does nothing while running, with a draft, too slow, or after a reset', () => {
    for (const state of [{ idle: false }, { draft: 'typed' }, { owned: false }]) {
      const run = setup(state)
      run.escape(0)
      run.escape(100)
      expect(run.open).not.toHaveBeenCalled()
      run.dispose()
    }
    const slow = setup()
    slow.escape(0)
    slow.escape(501)
    expect(slow.open).not.toHaveBeenCalled()
    slow.reset()
    slow.escape(600)
    expect(slow.open).not.toHaveBeenCalled()
    slow.dispose()
  })

  it('does not count the Esc that closes an open menu', () => {
    const run = setup()
    document.body.insertAdjacentHTML('beforeend', '<div data-trigger-menu></div>')
    run.escape(0)
    document.querySelector('[data-trigger-menu]')!.remove()
    run.escape(100)
    expect(run.open).not.toHaveBeenCalled()
    run.dispose()
  })
})

describe('shortcut rows', () => {
  it('lists each gesture as a fixed input row and reports a refused one', () => {
    const registered: string[] = []
    const report = vi.fn()
    const dispose = registerFixedRows({
      registerFixed: command => {
        if (command.id === 'bad') throw new Error('duplicate')
        registered.push(`${command.id}:${command.keys.join('+')}:${command.group}`)
        return () => { registered.splice(registered.indexOf(command.id), 1) }
      },
      describeBinding: binding => ({ keys: [binding.code] }),
    }, [
      { id: 'recall', label: () => 'Recall', presses: [{ code: 'ArrowUp', modifiers: [] }, { code: 'ArrowDown', modifiers: [] }] },
      { id: 'bad', label: () => 'Bad', presses: [{ code: 'KeyR', modifiers: ['control'] }] },
    ], report)
    expect(registered).toEqual(['recall:ArrowUp+ArrowDown:input'])
    expect(report).toHaveBeenCalledWith('shortcut row bad: duplicate')
    dispose()
  })
})

describe('session directory for prompt history', () => {
  it('reads the projected working directory before the list row cwd, as the Host does', async () => {
    const { listedDirectory } = await import('../src/client/prompt-history.ts')
    const state = {
      byId: {
        a: { sessionId: 'a', updatedAt: 1, cwd: '/old' },
        b: { sessionId: 'b', updatedAt: 1, projectionValues: { workingDirectory: '/repo' } },
        c: { sessionId: 'c', updatedAt: 1 },
      },
      projectionsBySession: { a: { values: { workingDirectory: '/live' } } },
    }
    expect(listedDirectory(state, 'a')).toBe('/live')
    expect(listedDirectory(state, 'b')).toBe('/repo')
    expect(listedDirectory(state, 'c')).toBeUndefined()
    expect(listedDirectory(state, 'missing')).toBeUndefined()
  })
  it('names each row by the list key the client uses, not a sessionId field', async () => {
    const { historyRows } = await import('../src/client/prompt-history.ts')
    const rows = historyRows({ byId: { 'session-a': { id: 'session-a', updatedAt: 5, cwd: '/repo' }, 'session-b': { updatedAt: 6, parentSessionId: 'session-a', cwd: '/repo' } } })
    expect(rows).toEqual([
      { sessionId: 'session-a', updatedAt: 5, cwd: '/repo' },
      { sessionId: 'session-b', updatedAt: 6, parentSessionId: 'session-a', cwd: '/repo' },
    ])
  })
})
