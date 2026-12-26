// @vitest-environment jsdom
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClaudeDiffTab, ClaudePlanTab } from '../src/client/sidebar-tabs.tsx'
import { EMPTY_CLAUDE_PROJECTION, type ClaudeClientProjection } from '../src/client/projection.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replaceAll(/\{(\w+)\}/gu, (_match, name: string) => String(params?.[name] ?? ''))

const checkout = (root: string, file: string | undefined) => ({
  status: 'ready' as const, cwd: root, root, branch: 'feature',
  diff: file === undefined
    ? { additions: 0, deletions: 0, files: 0, truncated: false, patch: '' }
    : { additions: 1, deletions: 0, files: 1, truncated: false, patch: `diff --git a/${file} b/${file}\n@@ -1,1 +1,2 @@\n const a = 1\n+const b = 2\n` },
})

let mounted: { root: Root; container: HTMLElement } | undefined

/** A tab that the Host drew again after a reload: no navigation parameters,
 *  and each `show` is what the page knows about the session at that moment. */
function restored(Tab: typeof ClaudeDiffTab | typeof ClaudePlanTab) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  mounted = { root, container }
  const close = vi.fn()
  const tab = { id: 'tab-1', actions: { close }, navigation: {} }
  const noteTab = vi.fn()
  const show = (projection: ClaudeClientProjection): void => act(() => {
    root.render(<Tab
      t={t}
      sessionId="session-1"
      noteTab={noteTab}
      useTabInfo={(() => ({ tab })) as never}
      useClaudeProjection={(<S,>(selector: (value: ClaudeClientProjection) => S): S => selector(projection)) as never}
    />)
  })
  return { container, close, show }
}

afterEach(() => {
  act(() => { mounted?.root.unmount() })
  mounted?.container.remove()
  mounted = undefined
})

describe('a restored Diff tab', () => {
  it('waits for the first snapshot and then shows the diff', () => {
    const { container, close, show } = restored(ClaudeDiffTab)
    show(EMPTY_CLAUDE_PROJECTION)
    expect(close).not.toHaveBeenCalled()
    // The repository is read after the transcript, so the first snapshot can come without it.
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 1, owned: true })
    expect(close).not.toHaveBeenCalled()
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 2, owned: true, repository: checkout('/a', 'own.ts') })
    expect(close).not.toHaveBeenCalled()
    expect(container.textContent).toContain('own.ts')
  })

  it('opens on the checkout that has changes, as a tab that a person opens does', () => {
    const { container, show } = restored(ClaudeDiffTab)
    show(EMPTY_CLAUDE_PROJECTION)
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 1, owned: true, repository: checkout('/a', undefined), repositories: [checkout('/b', 'other.ts')] })
    expect(container.textContent).toContain('other.ts')
  })

  it('closes when there is nothing to show', () => {
    const { close, show } = restored(ClaudeDiffTab)
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 1 })
    expect(close).toHaveBeenCalled()
  })
})

describe('a restored Plan tab', () => {
  it('waits for the first snapshot and then shows the plan', () => {
    const { container, close, show } = restored(ClaudePlanTab)
    show(EMPTY_CLAUDE_PROJECTION)
    expect(close).not.toHaveBeenCalled()
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 1, owned: true, activities: [{ turn: 1, step: 0, ordinal: 1, kind: 'permission', toolName: 'ExitPlanMode', phase: 'started', toolUseId: 'plan-1', text: '# Plan' }] })
    expect(close).not.toHaveBeenCalled()
    expect(container.textContent).toContain(en.planPanelTitle)
  })

  it('closes when there is no plan', () => {
    const { close, show } = restored(ClaudePlanTab)
    show({ ...EMPTY_CLAUDE_PROJECTION, revision: 1, owned: true })
    expect(close).toHaveBeenCalled()
  })
})
