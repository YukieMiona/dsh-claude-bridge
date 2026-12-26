// @vitest-environment jsdom
import { act } from 'react-dom/test-utils'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeActivity, type ClaudeActivityEvent } from '../src/events.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import type { ClaudeClientProjection } from '../src/client/projection.ts'
import { ClaudeActivityTail, changesRoot } from '../src/client/ClaudeActivityTail.tsx'
import { transcriptItemsForStep, turnChanges, turnChangesKey } from '../src/client/conversation-sidecar.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

let ordinal = 0
const at = (fields: Partial<ClaudeActivityEvent>, turn = 3): ClaudeActivityEvent =>
  ({ turn, step: 1, ordinal: ordinal++, kind: 'status', ...fields }) as ClaudeActivityEvent
const call = (id: string, toolName: string, input: Record<string, unknown>, extra: Partial<ClaudeActivityEvent> = {}): ClaudeActivityEvent =>
  at({ kind: 'tool-call', phase: 'started', toolUseId: id, toolName, detail: JSON.stringify(input), ...extra })
const result = (id: string, isError = false): ClaudeActivityEvent =>
  at({ kind: 'tool-result', phase: isError ? 'failed' : 'completed', toolUseId: id, isError })

/** Two Edits (one failed) and a Write. The first Edit is a Host-drawn row:
 *  stamped native, input still on the record. */
const edited: readonly ClaudeActivityEvent[] = [
  call('e1', 'Edit', { file_path: '/repo/src/a.ts', old_string: 'one', new_string: 'two\nthree' }, { renderer: 'native' }),
  result('e1'),
  call('e2', 'Edit', { file_path: '/repo/src/b.ts', old_string: 'x', new_string: 'y' }),
  result('e2', true),
  call('w1', 'Write', { file_path: '/repo/c.md', content: '1\n2\n3' }),
  result('w1'),
  call('r1', 'Read', { file_path: '/repo/d.ts' }),
  result('r1'),
]

const finishedTurn = (turn: number) => ({
  data: new Map([['claudeCode', { turn }]]),
  start: { time: 1_000 },
  end: { time: 28_000, data: { reason: { kind: 'completed' } } },
})

function projection(activities: readonly ClaudeActivityEvent[]): ClaudeClientProjection {
  return {
    schemaVersion: 1,
    revision: 1,
    owned: true,
    commands: [],
    activities,
    repository: { status: 'ready', cwd: '/repo', root: '/repo' },
  } as unknown as ClaudeClientProjection
}

let root: Root | undefined
let seat: HTMLElement | undefined
afterEach(() => {
  act(() => { root?.unmount() })
  seat?.remove()
  root = undefined
  seat = undefined
})

function mount(activities: readonly ClaudeActivityEvent[], openDiff: (initialRoot?: string) => void, turn = 3): HTMLElement {
  const value = projection(activities)
  const useClaudeProjection = (<T,>(select: (snapshot: ClaudeClientProjection) => T) => select(value)) as never
  seat = document.createElement('div')
  document.body.appendChild(seat)
  root = createRoot(seat)
  act(() => {
    root!.render(<ClaudeActivityTail turn={finishedTurn(turn) as never} useClaudeProjection={useClaudeProjection} t={t} openDiff={openDiff} />)
  })
  return seat
}

describe('Changes card under a finished turn', () => {
  it('counts the successful edits only and lists their files', () => {
    const seat = mount(edited, () => undefined)
    const card = seat.querySelector('.dsh-claude-turn-changes')
    expect(card?.firstElementChild?.textContent).toBe('2 files · +5 −1')
    const names = [...seat.querySelectorAll('.dsh-claude-turn-changes-file')].map(item => item.textContent)
    expect(names).toEqual(['a.ts', 'c.md'])
    expect(seat.textContent).not.toContain('b.ts')
    // The card sits above the closing line.
    expect(card?.nextElementSibling?.className).toBe('dsh-claude-turn-closing')
  })

  it('opens the diff tab on the checkout that holds the files', () => {
    const openDiff = vi.fn()
    const seat = mount(edited, openDiff)
    act(() => { (seat.querySelector('.dsh-claude-turn-changes') as HTMLButtonElement).click() })
    expect(openDiff).toHaveBeenCalledTimes(1)
    expect(openDiff).toHaveBeenCalledWith('/repo')
  })

  it('draws no card for a turn without edits', () => {
    const seat = mount([call('r1', 'Read', { file_path: '/repo/d.ts' }), result('r1')], () => undefined)
    expect(seat.querySelector('.dsh-claude-turn-changes')).toBeNull()
    expect(seat.querySelector('.dsh-claude-turn-closing')).not.toBeNull()
  })

  it('draws no card for another turn\'s edits', () => {
    const seat = mount(edited, () => undefined, 4)
    expect(seat.querySelector('.dsh-claude-turn-changes')).toBeNull()
  })

  it('folds files past the fifth into a count', () => {
    const many = Array.from({ length: 7 }, (_, index) => [
      call(`m${index}`, 'Write', { file_path: `/repo/f${index}.ts`, content: 'x' }),
      result(`m${index}`),
    ]).flat()
    const seat = mount(many, () => undefined)
    expect(seat.querySelectorAll('.dsh-claude-turn-changes-file')).toHaveLength(5)
    expect(seat.querySelector('.dsh-claude-turn-changes-files')?.textContent).toContain('+2 more')
  })
})

describe('an edit that leaves nothing in place of the old text', () => {
  const emptied: readonly ClaudeActivityEvent[] = [
    call('d1', 'Edit', { file_path: '/repo/a.ts', old_string: 'one\ntwo\nthree', new_string: '' }),
    result('d1'),
    call('d2', 'Write', { file_path: '/repo/empty.txt', content: '' }),
    result('d2'),
  ]

  it('is on the Changes card with the lines that it removed', () => {
    const seat = mount(emptied, () => undefined)
    expect(seat.querySelector('.dsh-claude-turn-changes')?.firstElementChild?.textContent).toBe('2 files · +0 −3')
  })

  it('shows the removed text on its own card', () => {
    const [group] = transcriptItemsForStep(emptied, 3, 1)
    if (group?.kind !== 'tools') throw new Error('expected a tool group')
    expect(group.tools[0]).toMatchObject({ additions: 0, deletions: 3, diffs: [{ path: '/repo/a.ts', oldText: 'one\ntwo\nthree', newText: '' }] })
  })
})

describe('an edit too long to keep whole', () => {
  const lines = (count: number, word: string) => Array.from({ length: count }, (_, index) => `const ${word}${index} = ${index}`).join('\n')
  /** The call as the sidecar stores it and reads it back. */
  const stored = (id: string, toolName: string, input: Record<string, unknown>): ClaudeActivityEvent =>
    normalizeActivity(JSON.parse(JSON.stringify(normalizeActivity({ turn: 3, step: 1, ordinal: ordinal++, kind: 'tool-call', phase: 'started', toolUseId: id, toolName, detail: input }))) as ClaudeActivityEvent)
  const long: readonly ClaudeActivityEvent[] = [
    stored('l1', 'Write', { file_path: '/repo/a.ts', content: lines(300, 'added') }),
    result('l1'),
    stored('l2', 'Edit', { file_path: '/repo/b.ts', old_string: lines(400, 'before'), new_string: lines(250, 'after') }),
    result('l2'),
    // Its input does not parse any more once it is cut.
    stored('l3', 'MultiEdit', { file_path: '/repo/c.ts', edits: Array.from({ length: 50 }, () => ({ old_string: 'a', new_string: `b\n${'c'.repeat(200)}` })) }),
    result('l3'),
    stored('l4', 'NotebookEdit', { notebook_path: '/repo/n.ipynb', new_source: lines(200, 'cell') }),
    result('l4'),
  ]

  it('counts each line that it changed', () => {
    const seat = mount(long, () => undefined)
    expect(seat.querySelector('.dsh-claude-turn-changes')?.firstElementChild?.textContent).toBe('4 files · +850 −450')
  })

  it('counts the same lines on the group of its cards', () => {
    const [group] = transcriptItemsForStep(long, 3, 1)
    if (group?.kind !== 'tools') throw new Error('expected a tool group')
    expect(group).toMatchObject({ additions: 850, deletions: 450 })
    expect(group.tools.map(tool => [tool.additions, tool.deletions])).toEqual([[300, 0], [250, 400], [100, 50], [200, 0]])
  })

  it('shows no count for a call stored without one', () => {
    const { edit: _edit, ...before } = long[0] as ClaudeActivityEvent & { edit?: unknown }
    const activities = [before as ClaudeActivityEvent, long[1]!, ...edited]
    const seat = mount(activities, () => undefined)
    expect(seat.querySelector('.dsh-claude-turn-changes')?.firstElementChild?.textContent).toBe('3 files')
    const [group] = transcriptItemsForStep(activities, 3, 1)
    if (group?.kind !== 'tools') throw new Error('expected a tool group')
    expect(group).not.toHaveProperty('additions')
    // The other cards keep theirs: here the Write of three lines.
    expect(group.tools.map(tool => tool.additions)).toEqual([undefined, 3, undefined, undefined])
  })
})

describe('turnChanges', () => {
  it('skips denied and unsettled calls, and reads MultiEdit and NotebookEdit', () => {
    const changes = turnChanges([
      call('d1', 'Edit', { file_path: '/repo/denied.ts', old_string: 'a', new_string: 'b' }),
      at({ kind: 'permission', toolUseId: 'd1', toolName: 'Edit' }),
      call('u1', 'Write', { file_path: '/repo/open.ts', content: 'a' }),
      call('m1', 'MultiEdit', { file_path: '/repo/multi.ts', edits: [{ old_string: 'a', new_string: 'b\nc' }, { old_string: 'd\ne', new_string: 'f' }] }),
      result('m1'),
      call('n1', 'NotebookEdit', { notebook_path: '/repo/n.ipynb', new_source: 'x\ny', edit_mode: 'replace' }),
      result('n1'),
    ], 3)
    expect(changes).toEqual({ paths: ['/repo/multi.ts', '/repo/n.ipynb'], additions: 5, deletions: 3 })
  })
})

describe('changesRoot', () => {
  it('picks the deepest checkout that holds most files', () => {
    const repositories = [
      { status: 'ready', cwd: '/w', root: '/w' },
      { status: 'ready', cwd: '/w/linked', root: '/w/linked' },
    ] as const
    expect(changesRoot(['/w/linked/a.ts', '/w/linked/b.ts', '/w/c.ts'], repositories)).toBe('/w/linked')
    expect(changesRoot(['/elsewhere/a.ts'], repositories)).toBeUndefined()
    expect(changesRoot(['/w/linkedx/a.ts'], repositories)).toBe('/w')
  })

  it('counts an edit that was asked about and approved, and leaves out a subagent\'s edits', () => {
    const at = (ordinal: number, fields: Record<string, unknown>) => ({ turn: 7, step: 1, ordinal, ...fields }) as never
    const changes = turnChanges([
      at(1, { kind: 'tool-call', toolUseId: 'e1', toolName: 'Edit', detail: JSON.stringify({ file_path: '/repo/a.ts', old_string: 'x', new_string: 'y' }) }),
      at(2, { kind: 'permission', phase: 'started', toolUseId: 'e1' }),
      at(3, { kind: 'permission', phase: 'completed', toolUseId: 'e1' }),
      at(4, { kind: 'tool-result', phase: 'completed', toolUseId: 'e1' }),
      at(5, { kind: 'subagent', toolUseId: 's1', parentToolUseId: 'agent', toolName: 'Edit', detail: JSON.stringify({ file_path: '/repo/sub.ts', old_string: 'x', new_string: 'y' }) }),
      at(6, { kind: 'tool-call', toolUseId: 'e2', toolName: 'Edit', parentToolUseId: 'agent', detail: JSON.stringify({ file_path: '/repo/sub2.ts', old_string: 'x', new_string: 'y' }) }),
      at(7, { kind: 'tool-result', phase: 'completed', toolUseId: 'e2', parentToolUseId: 'agent' }),
      at(8, { kind: 'tool-call', toolUseId: 'e3', toolName: 'Edit', detail: JSON.stringify({ file_path: '/repo/denied.ts', old_string: 'x', new_string: 'y' }) }),
      at(9, { kind: 'permission', phase: 'denied', toolUseId: 'e3' }),
      at(10, { kind: 'tool-result', phase: 'failed', isError: true, toolUseId: 'e3' }),
    ], 7)
    expect(changes?.paths).toEqual(['/repo/a.ts'])
  })

  it('keeps one summary string per activities array, so tails re-render only on change', () => {
    const list = [] as never[]
    expect(turnChangesKey(list, 1)).toBe('')
    expect(turnChangesKey(list, 1)).toBe(turnChangesKey(list, 1))
  })
})
