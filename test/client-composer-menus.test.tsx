// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClaudeRewind, type ClaudeChatView } from '../src/client/ClaudeRewind.tsx'
import { ClaudeHistorySearch } from '../src/client/ClaudeHistorySearch.tsx'
import { createOverlayChannel } from '../src/client/ClaudePromptList.tsx'
import { EMPTY_CLAUDE_PROJECTION } from '../src/client/projection.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

let root: Root | undefined
let host: HTMLElement | undefined
afterEach(() => {
  act(() => { root?.unmount() })
  host?.remove()
  root = undefined
  document.body.innerHTML = ''
})

function mount(node: React.ReactNode): void {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => { root!.render(node) })
}

const key = (target: Element, name: string): void => {
  act(() => { target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })) })
}

const rows = (): string[] => [...document.querySelectorAll('[data-dsh-claude-prompt-row]')].map(row => row.textContent ?? '')

function chatView(running: boolean): ClaudeChatView {
  const nodes = new Map([
    ['u1', { key: 'u1', anchorSeq: 1, kind: 'user', data: { content: 'first prompt' } }],
    ['a1', { key: 'a1', anchorSeq: 2, kind: 'assistant' }],
    ['u2', { key: 'u2', anchorSeq: 3, kind: 'user', data: { content: 'second prompt' } }],
  ])
  return { chat: { order: ['u1', 'a1', 'u2'], nodes }, running }
}

function mountRewind(running: boolean) {
  const menu = createOverlayChannel()
  const view = chatView(running)
  const projection = { ...EMPTY_CLAUDE_PROJECTION, owned: true }
  mount(<ClaudeRewind
    t={t}
    currentSessionId={() => 's1'}
    subscribeSessions={() => () => {}}
    chatOf={() => ({ subscribe: () => () => {}, getSnapshot: () => view })}
    projectionOf={() => ({ subscribe: () => () => {}, getSnapshot: () => projection })}
    menu={menu}
  />)
  return menu
}

describe('rewind menu', () => {
  it('lists this session\'s prompts newest first and opens the confirm for the pick', () => {
    const menu = mountRewind(false)
    expect(rows()).toEqual([])
    act(() => { menu.open('s1') })
    expect(rows()).toEqual(['second prompt', 'first prompt'])
    const list = document.querySelector('[role="listbox"]')!
    key(list, 'ArrowDown')
    key(list, 'Enter')
    expect(menu.getSnapshot()).toBeUndefined()
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(t('rewindTitle'))
    expect(document.body.textContent).toContain('first prompt')
  })

  it('refuses the pick while the session runs, as the per-message button does', () => {
    const menu = mountRewind(true)
    act(() => { menu.open('s1') })
    key(document.querySelector('[role="listbox"]')!, 'Enter')
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.textContent).toContain(t('rewindBusy'))
  })

  it('closes on Escape', () => {
    const menu = mountRewind(false)
    act(() => { menu.open('s1') })
    key(document.querySelector('[role="listbox"]')!, 'Escape')
    expect(menu.getSnapshot()).toBeUndefined()
  })

  it('does not stay open for another session', () => {
    const menu = mountRewind(false)
    act(() => { menu.open('other') })
    expect(menu.getSnapshot()).toBeUndefined()
  })
})

describe('history search', () => {
  it('filters by substring and puts the pick in the composer without sending', async () => {
    const channel = createOverlayChannel()
    const setDraft = vi.fn()
    const read = async function* () { yield ['fix the tests', 'add docs', 'Fix lint'] }
    mount(<ClaudeHistorySearch t={t} channel={channel} read={read} setDraft={setDraft} />)
    await act(async () => { channel.open('s1') })
    expect(rows()).toEqual(['fix the tests', 'add docs', 'Fix lint'])
    const field = document.querySelector<HTMLInputElement>('input[type="search"]')!
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      setter.call(field, 'fix')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(rows()).toEqual(['fix the tests', 'Fix lint'])
    key(field, 'ArrowDown')
    key(field, 'Enter')
    expect(setDraft).toHaveBeenCalledWith('s1', 'Fix lint')
    expect(channel.getSnapshot()).toBeUndefined()
  })

  it('lists the prompts of more sessions as the Host gives them, and reads no further once closed', async () => {
    const channel = createOverlayChannel()
    let give: (() => void) | undefined
    const steps: string[] = []
    const read = async function* () {
      for (const list of [['new'], ['new', 'older'], ['new', 'older', 'oldest'], ['never']]) {
        steps.push(list.at(-1)!)
        await new Promise<void>(resolve => { give = resolve })
        yield list
      }
    }
    mount(<ClaudeHistorySearch t={t} channel={channel} read={read} setDraft={vi.fn()} />)
    await act(async () => { channel.open('s1') })
    await act(async () => { give!() })
    expect(rows()).toEqual(['new'])
    await act(async () => { give!() })
    expect(rows()).toEqual(['new', 'older'])
    await act(async () => { channel.close() })
    await act(async () => { give!() })
    expect(steps).toEqual(['new', 'older', 'oldest'])
  })
})
