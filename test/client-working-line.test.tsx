// @vitest-environment jsdom
import { act } from 'react-dom/test-utils'
import { createRoot, type Root } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ClaudeActivityEvent } from '../src/events.ts'
import { en, zh, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import type { ClaudeClientProjection } from '../src/client/projection.ts'
import { ClaudeActivityTail } from '../src/client/ClaudeActivityTail.tsx'
import { ClaudeWorkingDock } from '../src/client/ClaudeWorkingDock.tsx'
import { closingDuration, closingLine, closingReason, elapsedClock, workingState } from '../src/client/working-line.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const fill = (table: Record<string, string>) => (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  table[key]!.replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))
const t = fill(en)
const zhT = fill(zh)

let ordinal = 0
const at = (turn: number, fields: Partial<ClaudeActivityEvent>): ClaudeActivityEvent =>
  ({ turn, step: 1, ordinal: ordinal++, kind: 'status', ...fields }) as ClaudeActivityEvent
const started = (turn: number, time = 1_000): ClaudeActivityEvent =>
  at(turn, { kind: 'status', phase: 'started', title: 'Claude Code turn started', at: time })

describe('working state of the latest turn', () => {
  it('names the tool the main conversation runs, and goes back to working when it ends', () => {
    const call = at(2, { kind: 'tool-call', phase: 'started', toolName: 'Bash', toolUseId: 'u1' })
    expect(workingState([started(1, 5), at(1, { kind: 'status', phase: 'completed', title: 'Claude Code turn completed' }), started(2, 9_000), call]))
      .toEqual({ startedAt: 9_000, phase: { kind: 'tool', name: 'Bash' } })
    expect(workingState([started(2), call, at(2, { kind: 'tool-call', phase: 'completed', toolName: 'Bash', toolUseId: 'u1' })])?.phase)
      .toEqual({ kind: 'working' })
  })

  it('reads writing, a question, the wait for background tasks and the report after it', () => {
    // The supervisor writes a thinking record only when the block is done.
    expect(workingState([started(3), at(3, { kind: 'text', phase: 'updated' }), at(3, { kind: 'thinking', phase: 'completed' })])?.phase).toEqual({ kind: 'working' })
    expect(workingState([started(3), at(3, { kind: 'text', phase: 'updated' })])?.phase).toEqual({ kind: 'writing' })
    expect(workingState([started(3), at(3, { kind: 'question', phase: 'started' })])?.phase).toEqual({ kind: 'waiting-you' })
    const waiting = at(3, { kind: 'status', phase: 'updated', title: 'Claude Code is waiting for background tasks' })
    expect(workingState([started(3), waiting])?.phase).toEqual({ kind: 'waiting-tasks' })
    expect(workingState([started(3), waiting, at(3, { kind: 'status', phase: 'updated', title: 'Claude Code is reporting background task results' })])?.phase)
      .toEqual({ kind: 'working' })
  })

  it('keeps naming a long foreground Bash when the CLI adds a task record for it', () => {
    const call = at(7, { kind: 'tool-call', phase: 'started', toolName: 'Bash', toolUseId: 'u7' })
    const task = at(7, { kind: 'subagent', phase: 'started', taskId: 'bwo2dn2qo', title: 'Run a 75-second command' })
    expect(workingState([started(7), call, task])?.phase).toEqual({ kind: 'tool', name: 'Bash' })
    expect(workingState([started(7), call, task, at(7, { kind: 'subagent', phase: 'completed', taskId: 'bwo2dn2qo' })])?.phase).toEqual({ kind: 'tool', name: 'Bash' })
  })

  it('ignores what a subagent does inside its call', () => {
    const state = workingState([started(4), at(4, { kind: 'text', phase: 'updated' }), at(4, { kind: 'tool-call', phase: 'started', toolName: 'Read', parentToolUseId: 'agent-1' })])
    expect(state?.phase).toEqual({ kind: 'writing' })
  })

  it('has nothing for a closed turn or one recorded without a start time', () => {
    expect(workingState([started(5), at(5, { kind: 'status', phase: 'failed', title: 'Claude Code turn cancelled' })])).toBeUndefined()
    expect(workingState([started(5), at(5, { kind: 'error', phase: 'failed', title: 'Claude Code turn failed' })])).toBeUndefined()
    expect(workingState([started(5), at(5, { kind: 'status', phase: 'failed', title: 'Claude Code cancelled; process entry reset' })])).toBeUndefined()
    expect(workingState([at(6, { kind: 'status', phase: 'started', title: 'Claude Code turn started' })])).toBeUndefined()
    expect(workingState([])).toBeUndefined()
  })
})

describe('clock and closing text', () => {
  it('formats the running clock and the finished length', () => {
    expect(elapsedClock(7_400)).toBe('0:07')
    expect(elapsedClock(754_000)).toBe('12:34')
    expect(elapsedClock(3_723_000)).toBe('1:02:03')
    expect(closingDuration(200, t)).toBe('1s')
    expect(closingDuration(27_000, t)).toBe('27s')
    expect(closingDuration(201_000, t)).toBe('3m 21s')
    expect(closingDuration(3_720_000, t)).toBe('1h 2m')
    expect(closingDuration(201_000, zhT)).toBe('3 分 21 秒')
  })

  it('reads the end reason as the Host header does', () => {
    expect(closingReason('aborted')).toBe('stopped')
    expect(closingReason('interrupted')).toBe('stopped')
    expect(closingReason('error')).toBe('failed')
    expect(closingReason('completed')).toBe('completed')
    expect(closingReason(undefined)).toBe('completed')
  })

  it('writes how the turn ended and how long it took, with no end time', () => {
    expect(closingLine('completed', 27_000, t)).toBe('Took 27s')
    expect(closingLine('stopped', 10_000, t)).toBe('Stopped after 10s')
    expect(closingLine('failed', 5_000, t)).toBe('Failed after 5s')
    expect(closingLine('completed', 201_000, zhT)).toBe('用时 3 分 21 秒')
  })
})

type Sessions = { byId: Record<string, { running?: boolean } | undefined> }

function stores(projection: ClaudeClientProjection, sessions: Sessions) {
  return {
    useClaudeProjection: (<T,>(select: (value: ClaudeClientProjection) => T) => select(projection)) as never,
    useSessions: (<T,>(select: (value: Sessions) => T) => select(sessions)) as never,
  }
}

describe('working line above the composer', () => {
  let root: Root | undefined
  let host: HTMLElement | undefined
  afterEach(() => {
    act(() => { root?.unmount() })
    host?.remove()
    vi.useRealTimers()
  })

  function mount(projection: ClaudeClientProjection, running: boolean, following: boolean) {
    host = document.createElement('div')
    host.setAttribute('data-conversation-content', '')
    const chat = document.createElement('div')
    chat.setAttribute('data-conversation-overscroll', 'none')
    if (following) chat.setAttribute('data-chat-following-tail', '')
    const seat = document.createElement('div')
    host.append(chat, seat)
    document.body.append(host)
    root = createRoot(seat)
    act(() => {
      root!.render(<ClaudeWorkingDock sessionId="s1" t={t} {...stores(projection, { byId: { s1: { running } } })} />)
    })
    return { chat, seat }
  }

  const projection = (activities: ClaudeActivityEvent[]): ClaudeClientProjection =>
    ({ schemaVersion: 1, revision: 1, owned: true, commands: [], activities })

  it('shows the process wait before the first activity, even at the end of the chat', () => {
    const waiting = { ...projection([]), processWait: { busy: 8, limit: 8 } }
    const { seat } = mount(waiting, true, true)
    expect(seat.textContent).toContain('Waiting for a free Claude process (8/8)')
    const render = (value: ClaudeClientProjection) => act(() => {
      root!.render(<ClaudeWorkingDock sessionId="s1" t={zhT} {...stores(value, { byId: { s1: { running: true } } })} />)
    })
    render(waiting)
    expect(seat.textContent).toBe('正在等待空闲的 Claude 进程（8/8）')
    render(projection([]))
    expect(seat.textContent).toBe('')
  })

  it('shows only while the owner has scrolled away, and ticks once a second', async () => {
    vi.useFakeTimers({ now: 61_000, toFake: ['Date', 'setInterval', 'clearInterval'] })
    const { chat, seat } = mount(projection([started(1, 1_000), at(1, { kind: 'tool-call', phase: 'started', toolName: 'Bash' })]), true, true)
    const line = seat.querySelector<HTMLElement>('[data-claude-working-dock]')!
    expect(line.style.display).toBe('none')
    await act(async () => { chat.removeAttribute('data-chat-following-tail'); await Promise.resolve() })
    expect(line.style.display).toBe('flex')
    expect(line.textContent).toBe('✻Running Bash·1:00')
    // Centred in the dock like the repository bar, not at the stack's left edge.
    expect(line.style.margin).toBe('0px auto')
    // Floats: showing it never moves the chat or the composer.
    expect(line.style.position).toBe('absolute')
    expect(line.parentElement!.style.height).toBe('0px')
    expect(line.style.maxWidth).toContain('--dsh-composer-card-max-width')
    act(() => { vi.advanceTimersByTime(2_000) })
    expect(line.textContent).toBe('✻Running Bash·1:02')
    await act(async () => { chat.setAttribute('data-chat-following-tail', ''); await Promise.resolve() })
    expect(line.style.display).toBe('none')
  })

  it('ignores the chat of another pane and finds its own once it mounts', async () => {
    vi.useFakeTimers({ now: 61_000, toFake: ['Date', 'setInterval', 'clearInterval'] })
    // Another conversation beside this one, scrolled away.
    const other = document.createElement('div')
    other.setAttribute('data-conversation-content', '')
    const otherChat = document.createElement('div')
    otherChat.setAttribute('data-conversation-overscroll', 'none')
    other.append(otherChat)
    document.body.append(other)
    const { chat, seat } = mount(projection([started(1, 1_000)]), true, false)
    chat.remove()
    host!.removeChild(seat)
    act(() => { root!.unmount() })
    host!.append(seat)
    root = createRoot(seat)
    act(() => { root!.render(<ClaudeWorkingDock sessionId="s1" t={t} {...stores(projection([started(1, 1_000)]), { byId: { s1: { running: true } } })} />) })
    const line = seat.querySelector<HTMLElement>('[data-claude-working-dock]')!
    expect(line.style.display).toBe('none')
    // Its own chat mounts later, scrolled away.
    host!.prepend(chat)
    await act(async () => { vi.advanceTimersByTime(1_000); await Promise.resolve() })
    expect(line.style.display).toBe('flex')
    other.remove()
  })

  it('follows a new chat root after a view tab switch, and hides while no chat is shown', async () => {
    vi.useFakeTimers({ now: 61_000, toFake: ['Date', 'setInterval', 'clearInterval'] })
    const { chat, seat } = mount(projection([started(1, 1_000)]), true, false)
    const line = seat.querySelector<HTMLElement>('[data-claude-working-dock]')!
    expect(line.style.display).toBe('flex')
    // Another view tab: the chat root leaves the page.
    chat.remove()
    await act(async () => { vi.advanceTimersByTime(1_000); await Promise.resolve() })
    expect(line.style.display).toBe('none')
    // Back to the chat: a new root, at the tail.
    const next = document.createElement('div')
    next.setAttribute('data-conversation-overscroll', 'none')
    next.setAttribute('data-chat-following-tail', '')
    host!.prepend(next)
    await act(async () => { vi.advanceTimersByTime(1_000); await Promise.resolve() })
    expect(line.style.display).toBe('none')
    await act(async () => { next.removeAttribute('data-chat-following-tail'); await Promise.resolve() })
    expect(line.style.display).toBe('flex')
  })

  it('draws nothing when the session is not running', () => {
    const { seat } = mount(projection([started(1)]), false, false)
    expect(seat.innerHTML).toBe('')
  })

  it('draws nothing for a session this plugin does not own', () => {
    const { seat } = mount({ ...projection([started(1)]), owned: false }, true, false)
    expect(seat.innerHTML).toBe('')
  })
})

describe('closing line under a finished turn', () => {
  const turn = (data: Map<string, unknown>, reason: string) => ({
    data,
    start: { time: new Date(2026, 11, 5, 21, 1, 33).getTime() },
    end: { time: new Date(2026, 11, 5, 21, 2, 0).getTime(), data: { reason: { kind: reason } } },
  })
  const empty = { schemaVersion: 1, revision: 1, owned: true, commands: [], activities: [] } as ClaudeClientProjection
  const useClaudeProjection = (<T,>(select: (value: ClaudeClientProjection) => T) => select(empty)) as never

  it('draws the length of every Claude turn, without usage', () => {
    const html = renderToStaticMarkup(<ClaudeActivityTail turn={turn(new Map([['claudeCode', { turn: 3 }]]), 'completed') as never} useClaudeProjection={useClaudeProjection} t={t} />)
    expect(html).toContain('dsh-claude-turn-closing')
    expect(html).toContain('Took 27s')
    expect(html).not.toContain('21:02')
  })

  it('says a stopped turn stopped', () => {
    const html = renderToStaticMarkup(<ClaudeActivityTail turn={turn(new Map([['claudeCode', { turn: 3 }]]), 'aborted') as never} useClaudeProjection={useClaudeProjection} t={t} />)
    expect(html).toMatch(/Stopped after 27s/u)
  })

  it('draws nothing under a turn of another agent', () => {
    expect(renderToStaticMarkup(<ClaudeActivityTail turn={turn(new Map(), 'completed') as never} useClaudeProjection={useClaudeProjection} t={t} />)).toBe('')
  })
})
