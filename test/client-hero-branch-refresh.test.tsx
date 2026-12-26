// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('@deepseek-ai/dsh-client-ui-primitives', async () => {
  const { cloneElement } = await import('react')
  return {
    IconBranchOutlineRegular: () => <svg data-icon="branch" />,
    IconCheckOutlineRegular: () => <svg data-icon="check" />,
    IconChevronDownOutlineRegular: () => <svg data-icon="chevron-down" />,
    IconRefreshOutlineRegular: () => <svg data-icon="refresh" />,
    IconSearchOutlineRegular: () => <svg data-icon="search" />,
    Tooltip: ({ label, children }: { label: string; children: React.ReactElement }) =>
      cloneElement(children, { 'data-tooltip': label } as Record<string, unknown>),
  }
})

import { ClaudeHeroRepositoryCapsule, shouldInterceptKey } from '../src/client/ClaudeHeroRepositoryControls.tsx'

declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true
// jsdom has no layout, so the menu's scroll-into-view of the active row throws.
Element.prototype.scrollIntoView = vi.fn()

let mounted: { root: Root; container: HTMLElement } | undefined

function mount(props: Partial<Parameters<typeof ClaudeHeroRepositoryCapsule>[0]> = {}): HTMLElement {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  mounted = { root, container }
  act(() => {
    root.render(<ClaudeHeroRepositoryCapsule
      branches={['main']}
      selected="main"
      worktree={false}
      busy={false}
      menuOpen
      worktreeLabel="Worktree"
      searchPlaceholder="Search branches"
      emptySearchLabel="No matching branches"
      refreshLabel="Refresh remote branches"
      refreshing={false}
      onMenuOpenChange={vi.fn()}
      onRefresh={vi.fn()}
      onSelect={vi.fn()}
      onWorktreeChange={vi.fn()}
      {...props}
    />)
  })
  return container
}

function refreshControl(container: HTMLElement): HTMLButtonElement {
  const button = container.querySelector<HTMLButtonElement>('button[aria-label="Refresh remote branches"]')
  if (button === null) throw new Error('the refresh control is missing')
  return button
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (mounted === undefined) return
  const { root, container } = mounted
  act(() => { root.unmount() })
  container.remove()
  mounted = undefined
})

describe('branch menu refresh control', () => {
  it('runs the refresh handler on a real click', () => {
    const onRefresh = vi.fn()
    const container = mount({ onRefresh })

    act(() => { refreshControl(container).dispatchEvent(new MouseEvent('click', { bubbles: true })) })

    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('answers the pointer the way every other control in the capsule does', () => {
    const container = mount()
    const button = refreshControl(container)
    const resting = button.getAttribute('style')

    act(() => { button.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })) })

    expect(button.getAttribute('style')).not.toBe(resting)
  })
})

describe('branch list', () => {
  /** A theme can open each `menu` popup of the hero row on hover and close it
   *  when the pointer leaves the button, on its way to the rows. */
  it('is not a menu popup, so a hover rule for menus leaves it to the click', () => {
    const container = mount()

    const trigger = container.querySelector('button[aria-expanded]')
    expect(trigger?.getAttribute('aria-haspopup')).toBe('listbox')
    expect(container.querySelector('[aria-haspopup="menu"]')).toBeNull()
    const list = document.getElementById(trigger?.getAttribute('aria-controls') ?? '')
    expect(list?.getAttribute('role')).toBe('listbox')
    expect([...list?.querySelectorAll('[role="option"]') ?? []].map(row => [row.textContent, row.getAttribute('aria-selected')])).toEqual([['main', 'true']])
  })

  it('names the highlighted row on the search field, which keeps the focus', () => {
    const container = mount({ branches: ['main', 'next'] })
    const search = container.querySelector<HTMLInputElement>('input')!

    act(() => { search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })) })

    expect(document.activeElement).toBe(search)
    expect(document.getElementById(search.getAttribute('aria-activedescendant') ?? '')?.textContent).toBe('next')
  })

  const press = (target: Element, init: KeyboardEventInit): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    act(() => { target.dispatchEvent(event) })
    return event
  }

  it('takes Enter in the search field as the choice, but not the Enter that ends an IME composition', () => {
    const onSelect = vi.fn()
    const search = mount({ onSelect }).querySelector('input')!

    press(search, { key: 'Enter', isComposing: true })
    expect(onSelect).not.toHaveBeenCalled()
    press(search, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('main')
  })

  it('leaves Enter on the refresh button to that button', () => {
    const onSelect = vi.fn()
    const event = press(refreshControl(mount({ onSelect })), { key: 'Enter' })

    expect(event.defaultPrevented).toBe(false)
    expect(onSelect).not.toHaveBeenCalled()
  })

  const placed = (top: number, height = 1000): CSSStyleDeclaration => {
    vi.stubGlobal('innerHeight', height)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 26 } as DOMRect)
    return (mount().querySelector('[role="listbox"]')!.parentElement as HTMLElement).style
  }

  it('opens above a trigger at the bottom of the window', () => {
    const style = placed(853)
    expect(style.bottom).toBe('calc(100% + 6px)')
    expect(style.top).toBe('auto')
  })

  it('opens below where the list fits, or where there is no more room above', () => {
    expect(placed(400).top).toBe('calc(100% + 6px)')
    act(() => { mounted?.root.unmount() })
    mounted?.container.remove()
    expect(placed(100, 300).top).toBe('calc(100% + 6px)')
  })
})

describe('hero submit interception', () => {
  function heroComposer(input: string): Element {
    const hero = document.createElement('div')
    hero.setAttribute('data-phase', 'hero')
    hero.innerHTML = `<div data-composer-card>${input}</div>`
    document.body.append(hero)
    return hero.firstElementChild?.firstElementChild as Element
  }

  it('intercepts Enter from the contenteditable composer the host ships now', () => {
    const target = heroComposer('<div data-composer-input role="textbox" data-phase="idle"></div>')

    expect(shouldInterceptKey({ key: 'Enter', shiftKey: false, repeat: false, isComposing: false, target } as unknown as KeyboardEvent)).toBe(true)
  })

  it('still intercepts the older textarea composer and ignores Shift+Enter', () => {
    const target = heroComposer('<textarea></textarea>')
    expect(shouldInterceptKey({ key: 'Enter', shiftKey: false, repeat: false, isComposing: false, target } as unknown as KeyboardEvent)).toBe(true)
    expect(shouldInterceptKey({ key: 'Enter', shiftKey: true, repeat: false, isComposing: false, target } as unknown as KeyboardEvent)).toBe(false)
  })

  it('leaves Enter alone outside the hero composer', () => {
    const outside = document.createElement('div')
    outside.setAttribute('data-composer-input', '')
    document.body.append(outside)

    expect(shouldInterceptKey({ key: 'Enter', shiftKey: false, repeat: false, isComposing: false, target: outside } as unknown as KeyboardEvent)).toBe(false)
  })
})
