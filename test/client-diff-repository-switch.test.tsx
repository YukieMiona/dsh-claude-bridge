// @vitest-environment jsdom
import type { ReactElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act, Simulate } from 'react-dom/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClaudeDiffPanel } from '../src/client/ClaudeDiffPanel.tsx'
import { clearRepositoryDockOpen } from '../src/client/repository-dock-open.ts'
import { applyLinkedRepositoriesMode } from '../src/client/linked-repositories-mode.ts'
import { EMPTY_CLAUDE_PROJECTION, type ClaudeClientProjection } from '../src/client/projection.ts'
import { en, zh, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import { PluginRequestError } from '../src/client/plugin-transport.ts'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replaceAll(/\{(\w+)\}/gu, (_match, name: string) => String(params?.[name] ?? ''))

const patch = (file: string): string => `diff --git a/${file} b/${file}\n@@ -1,1 +1,2 @@\n const a = 1\n+const b = 2\n`

const own = { status: 'ready' as const, cwd: '/a', root: '/a', branch: 'feature', remote: 'org/a', diff: { additions: 1, deletions: 0, files: 1, truncated: false, patch: patch('own.ts') } }
const other = { status: 'ready' as const, cwd: '/b', root: '/b', branch: 'fix', remote: 'org/b', diff: { additions: 1, deletions: 0, files: 1, truncated: false, patch: patch('other.ts') } }

let mounted: { root: Root; container: HTMLElement } | undefined

/** `projection` as a function: the next render can see another one. */
function mount(projection: ClaudeClientProjection | (() => ClaudeClientProjection), initialRoot?: string): HTMLElement {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  mounted = { root, container }
  act(() => {
    root.render(<ClaudeDiffPanel
      t={t}
      sessionId="session-1"
      closeDetails={vi.fn()}
      {...(initialRoot === undefined ? {} : { initialRoot })}
      useClaudeProjection={(<S,>(selector: (value: ClaudeClientProjection) => S): S => selector(typeof projection === 'function' ? projection() : projection)) as never}
    />)
  })
  return container
}

afterEach(() => {
  clearRepositoryDockOpen()
  if (mounted === undefined) return
  act(() => { mounted?.root.unmount() })
  mounted.container.remove()
  mounted = undefined
})


// These tests cover the linked checkouts; the setting is off by default since 2026-12-10.
beforeEach(() => { applyLinkedRepositoriesMode('auto') })
afterEach(() => { applyLinkedRepositoriesMode('off') })

describe('Claude diff panel repository switch', () => {
  /** The DSH menu trigger, never a native form control. */
  function trigger(container: HTMLElement): HTMLButtonElement | undefined {
    expect(container.querySelector('select')).toBeNull()
    return [...container.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === en.diffRepository)
  }

  it('offers no switch while the session only touched its own checkout', () => {
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own })
    expect(trigger(container)).toBeUndefined()
    expect(container.textContent).toContain('own.ts')
  })

  it('lists every checkout the session wrote into and shows the chosen one', () => {
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [other] })
    const button = trigger(container)
    if (button === undefined) throw new Error('no repository switch')
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(button.textContent).toContain('a')
    expect(container.textContent).toContain('own.ts')
    expect(container.textContent).not.toContain('other.ts')
    act(() => { button.click() })
    // Each row carries its own counts, so both changes are visible at once.
    const rows = [...document.querySelectorAll('[role="menuitem"]')]
    expect(rows.map(row => row.textContent)).toEqual(['a +1 −0', 'b +1 −0'])
    act(() => { (rows[1] as HTMLElement).click() })
    expect(container.textContent).toContain('other.ts')
    expect(container.textContent).toContain('fix')
    expect(container.textContent).not.toContain('own.ts')
    expect(trigger(container)?.textContent).toContain('b')
  })

  it('opens on the checkout that changed when the session checkout is clean', () => {
    const clean = { ...own, diff: { ...own.diff, additions: 0, deletions: 0, files: 0, patch: '' } }
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: clean, repositories: [other] })
    expect(trigger(container)?.textContent).toContain('b')
    expect(container.textContent).toContain('other.ts')
  })

  it('shows a linked pull request through its own diff, without offering to expand context it has no tree for', async () => {
    const { panelRepositories } = await import('../src/client/ClaudeDiffPanel.tsx')
    const pullRequest = { number: 7, title: 'T', url: 'https://github.com/org/b/pull/7', state: 'open' as const, draft: false, review: 'none' as const, checks: 'none' as const }
    const bare = { status: 'ready' as const, cwd: '/a', remote: 'org/b', branch: 'fix', pullRequestOnly: true, pullRequest }
    expect(panelRepositories({ repository: own, repositories: [bare, other] }).map(item => item.root)).toEqual(['/a', '/b'])
    const gapped = 'diff --git a/pr.ts b/pr.ts\n@@ -10,1 +10,2 @@\n const a = 1\n+const b = 2\n'
    const withDiff = { ...bare, root: '/clone-b', diff: { additions: 1, deletions: 0, files: 1, truncated: false, patch: gapped } }
    expect(panelRepositories({ repository: own, repositories: [withDiff] }).map(item => item.root)).toEqual(['/a', '/clone-b'])
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [withDiff] }, '/clone-b')
    expect(container.textContent).toContain('pr.ts')
    // The clone attached to the pull request sits on another branch: its files
    // are not the ones this patch applies to, so the gap stays unexpandable.
    const expanders = [...container.querySelectorAll('button')].filter(item => [en.diffExpandUp, en.diffExpandDown].includes(item.getAttribute('aria-label') ?? ''))
    expect(expanders.length).toBeGreaterThan(0)
    expect(expanders.every(item => item.disabled)).toBe(true)
  })

  it('opens on the requested checkout', () => {
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [other] }, '/b')
    expect(trigger(container)?.textContent).toContain('b')
    expect(container.textContent).toContain('other.ts')
  })
})

describe('Claude repository bar with linked checkouts', () => {
  it('lists each other checkout in the opened dock, under the session\'s own row, with its own diff and pull request', async () => {
    const { ClaudeRepositoryLine, ClaudeRepositoryStatus } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const openDiff = vi.fn()
    const linked = {
      ...other,
      worktree: true,
      diff: { ...other.diff, additions: 3, deletions: 2 },
      pullRequest: { number: 7, title: 'Types', url: 'https://github.com/org/b/pull/7', state: 'open' as const, draft: false, review: 'approved' as const, checks: 'passing' as const },
    }
    const projection: ClaudeClientProjection = { ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [linked] }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    const hooks = {
      useSessions: (<S,>(selector: (value: { byId: Record<string, { blank: boolean; running?: boolean }> }) => S): S => selector({ byId: { 'session-1': { blank: false } } })) as never,
      useClaudeProjection: (<S,>(selector: (value: ClaudeClientProjection) => S): S => selector(projection)) as never,
    }
    // The Host mounts both: the panel in the dock above the composer, the
    // line in the statistics row under it.
    act(() => {
      root.render(<>
        <ClaudeRepositoryStatus sessionId="session-1" t={t} openDiff={openDiff} {...hooks} />
        <ClaudeRepositoryLine sessionId="session-1" t={t} {...hooks} />
      </>)
    })
    // Closed, the dock is one line: a chip for the other checkout, no rows.
    expect(container.querySelector('[data-dsh-claude-dock]')?.getAttribute('data-dsh-claude-dock')).toBe('closed')
    expect(container.querySelectorAll('[data-dsh-claude-linked-repository]')).toHaveLength(0)
    expect(container.textContent).toContain('#7')
    const line = container.querySelector<HTMLButtonElement>('.dshClaudeDockLine')
    if (line === null) throw new Error('no dock line')
    act(() => { line.click() })
    expect(container.querySelector('[data-dsh-claude-dock]')?.getAttribute('data-dsh-claude-dock')).toBe('open')
    const bars = [...container.querySelectorAll('[data-dsh-claude-linked-repository]')]
    expect(bars.map(bar => bar.getAttribute('data-dsh-claude-linked-repository'))).toEqual(['/b'])
    const bar = bars[0] as HTMLElement
    // The panel lists the session's own row first, then the other checkouts.
    const panel = container.querySelector('.dshClaudeDockPanel')?.textContent ?? ''
    expect(panel.indexOf('feature')).toBeGreaterThanOrEqual(0)
    expect(panel.indexOf('feature')).toBeLessThan(panel.indexOf('fix'))
    expect(bar.textContent).toContain('b')
    expect(bar.textContent).toContain('fix')
    expect(bar.textContent).toContain(en.repositoryWorktree)
    expect(bar.textContent).toContain('#7')
    expect(bar.querySelector(`[aria-label="${en.repositoryChecks_passing}"]`)).not.toBeNull()
    expect(bar.querySelector(`[aria-label="${en.repositoryReview_approved}"]`)).not.toBeNull()
    expect(bar.querySelector('[role="img"][aria-label="' + en.repositoryLinked + '"]')).not.toBeNull()
    const diff = [...bar.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === en.diffOpen)
    if (diff === undefined) throw new Error('no diff button on the linked bar')
    expect(diff.textContent).toContain('+3')
    expect(diff.textContent).toContain('−2')
    act(() => { diff.click() })
    expect(openDiff).toHaveBeenCalledWith('/b')
  })

  it('carries the session bar controls, scoped to the linked checkout', async () => {
    const api = await import('../src/client/repository-action-api.ts')
    vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue({
      root: '/b', branch: 'fix', head: 'h', fingerprint: 'f', files: [], patch: '', truncated: false,
      hasStaged: false, hasUnstaged: false, hasUntracked: false, unpushedCommits: [], unpushedTruncated: false,
    })
    const execute = vi.spyOn(api, 'executeRepositoryAction').mockResolvedValue({ commit: 'h', pushed: true })
    const { LinkedRepositoryBar } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const linked = {
      ...other,
      pullRequest: { number: 7, title: 'T', url: 'https://github.com/org/b/pull/7', state: 'open' as const, draft: false, review: 'none' as const, checks: 'failing' as const, baseBranch: 'main' },
    }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(<LinkedRepositoryBar sessionId="session-1" repository={linked} running={false} t={t} openDiff={vi.fn()} report={vi.fn()} submitPrompt={vi.fn()} />) })
    const labels = [...container.querySelectorAll('button')].map(item => item.getAttribute('aria-label'))
    expect(labels).toEqual(expect.arrayContaining([en.repositoryChecksOpen, en.autoFixLabel, en.repositoryMergeMenu]))
    const menu = [...container.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === en.repositoryMergeMenu)
    act(() => { menu?.click() })
    const squash = [...document.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === en.diffMerge_squash)
    await act(async () => { (squash as HTMLElement).click() })
    const confirm = [...document.querySelectorAll('button')].find(item => item.textContent === en.diffConfirm)
    await act(async () => { confirm?.click() })
    expect(execute).toHaveBeenCalledWith('session-1', expect.objectContaining({ action: 'merge-pr', mergeMethod: 'squash', pullNumber: 7 }), '/b')
    vi.restoreAllMocks()
  })

  it('acts on a pull request without a checkout of its own only through a local clone of that repository', async () => {
    const { LinkedRepositoryBar } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const pullRequest = { number: 7, title: 'T', url: 'https://github.com/org/b/pull/7', state: 'merged' as const, draft: false, review: 'none' as const, checks: 'none' as const, baseBranch: 'main', headCommit: 'a'.repeat(40) }
    const render = (repository: ClaudeClientProjection['repository']): string[] => {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      mounted = { root, container }
      act(() => { root.render(<LinkedRepositoryBar sessionId="session-1" repository={repository!} running={false} t={t} openDiff={vi.fn()} report={vi.fn()} />) })
      const labels = [...container.querySelectorAll('button')].map(item => item.getAttribute('aria-label') ?? item.textContent ?? '')
      act(() => { root.unmount() })
      container.remove()
      mounted = undefined
      return labels
    }
    // Merged with no clone to go through: nothing to clean up here, no diff to open.
    const detached = render({ status: 'ready', cwd: '/a', remote: 'org/b', branch: 'fix', pullRequestOnly: true, pullRequest })
    expect(detached).not.toContain(en.cleanupButton)
    expect(detached).not.toContain(en.diffOpen)
    // Merged with a clone: the merged branch is still there to delete, and the
    // bar to take down, so clean-up is offered and names that branch.
    const setup = await import('../src/client/repository-setup-api.ts')
    const cleanup = vi.spyOn(setup, 'cleanupMergedRepository').mockResolvedValue({ mode: 'checkout', root: '/clone-b', branch: 'fix' })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(<LinkedRepositoryBar sessionId="session-1" repository={{ status: 'ready', cwd: '/clone-b', root: '/clone-b', remote: 'org/b', branch: 'fix', pullRequestOnly: true, pullRequest }} running={false} t={t} openDiff={vi.fn()} report={vi.fn()} />) })
    const button = [...container.querySelectorAll('button')].find(item => item.textContent === en.cleanupButton)
    if (button === undefined) throw new Error('no clean-up on the merged linked pull request')
    act(() => { button.click() })
    const confirm = [...document.querySelectorAll('button')].find(item => item.textContent === en.diffConfirm)
    await act(async () => { confirm?.click() })
    expect(cleanup).toHaveBeenCalledWith('/clone-b', 'main', 'fix', 'a'.repeat(40), 'session-1')
    vi.restoreAllMocks()
    act(() => { root.unmount() })
    container.remove()
    mounted = undefined
    // Open and reachable through a clone: the merge menu is there.
    const open = render({ status: 'ready', cwd: '/b', root: '/b', remote: 'org/b', branch: 'fix', pullRequestOnly: true, pullRequest: { ...pullRequest, state: 'open' } })
    expect(open).toContain(en.repositoryMergeMenu)
    const unreachable = render({ status: 'ready', cwd: '/a', remote: 'org/b', branch: 'fix', pullRequestOnly: true, pullRequest: { ...pullRequest, state: 'open' } })
    expect(unreachable).not.toContain(en.repositoryMergeMenu)
  })

  it('draws the auto-fix switch as a filled toggle when on, and shows a ring only for keyboard focus', async () => {
    const { AutoFixControl } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const styles = await import('../src/client/styles.ts')
    const repository = { ...other, pullRequest: { number: 7, title: 'T', url: 'https://github.com/org/b/pull/7', state: 'open' as const, draft: false, review: 'none' as const, checks: 'none' as const } }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(<><style>{styles.repositoryAutoFixCss}</style><AutoFixControl sessionId="session-1" repository={repository} root="/b" running={false} t={t} submitPrompt={vi.fn(async () => true)} /></>) })
    const button = [...container.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === en.autoFixLabel)
    if (button === undefined) throw new Error('no auto-fix switch')
    expect(button.className).toBe(styles.repositoryAutoFixClass)
    // The on state is a stylesheet rule keyed off aria-checked, not an inline
    // ring that a mouse click could leave behind; a mouse click also drops focus.
    expect(button.getAttribute('aria-checked')).toBe('false')
    act(() => { button.focus(); button.click() })
    expect(button.getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).not.toBe(button)
    expect(button.getAttribute('style') ?? '').not.toContain('box-shadow')
    // Nothing the on-state rule sets may also be set inline, or the inline
    // value wins and the switch never visibly turns on.
    for (const property of ['background', 'border', 'color']) expect(button.getAttribute('style') ?? '').not.toContain(property)
    expect(styles.repositoryAutoFixCss).toContain(`.${styles.repositoryAutoFixClass} {`)
    expect(styles.repositoryAutoFixCss).toContain(`.${styles.repositoryAutoFixClass}[aria-checked="true"]`)
    expect(styles.repositoryAutoFixCss).toContain(`.${styles.repositoryAutoFixClass}:focus-visible`)
  })

  it('offers clean-up on a clean worktree that never got a pull request, refusing dirty ones and open ones', async () => {
    const { CleanupControl } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const setup = await import('../src/client/repository-setup-api.ts')
    const cleanup = vi.spyOn(setup, 'cleanupMergedRepository').mockResolvedValue({ mode: 'worktree', root: '/repo', branch: 'PSOS-5569' })
    const render = (repository: ClaudeClientProjection['repository']): { container: HTMLElement; unmount: () => void } => {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      act(() => { root.render(<CleanupControl repository={repository!} t={t} report={vi.fn()} sessionId="source" />) })
      return { container, unmount: () => { act(() => { root.unmount() }); container.remove() } }
    }
    const worktree = { status: 'ready' as const, cwd: '/wt', root: '/wt', branch: 'PSOS-5569', worktree: true, dirty: false, remote: 'org/a' }
    const has = (container: HTMLElement): boolean => [...container.querySelectorAll('button')].some(item => item.textContent === en.cleanupButton)
    const clean = render(worktree)
    expect(has(clean.container)).toBe(true)
    const button = [...clean.container.querySelectorAll('button')].find(item => item.textContent === en.cleanupButton)
    act(() => { button?.click() })
    expect(document.body.textContent).toContain(en.cleanupDescriptionUnmerged)
    const confirm = [...document.querySelectorAll('button')].find(item => item.textContent === en.diffConfirm)
    await act(async () => { confirm?.click() })
    expect(cleanup).toHaveBeenCalledWith('/wt', undefined, 'PSOS-5569', undefined, 'source')
    clean.unmount()
    const dirty = render({ ...worktree, dirty: true })
    expect(has(dirty.container)).toBe(false)
    dirty.unmount()
    const open = render({ ...worktree, pullRequest: { number: 1, title: 'T', url: 'https://github.com/org/a/pull/1', state: 'open', draft: false, review: 'none', checks: 'none', baseBranch: 'main' } })
    expect(has(open.container)).toBe(false)
    open.unmount()
    // A plain checkout with no pull request is the user's own clone: left alone.
    const plain = render({ ...worktree, worktree: false })
    expect(has(plain.container)).toBe(false)
    plain.unmount()
    vi.restoreAllMocks()
  })

  it('offers clean-up on a linked checkout whose pull request merged', async () => {
    const { LinkedRepositoryBar } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const merged = {
      ...other,
      worktree: true,
      pullRequest: { number: 7, title: 'Types', url: 'https://github.com/org/b/pull/7', state: 'merged' as const, draft: false, review: 'none' as const, checks: 'none' as const, baseBranch: 'main' },
    }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(<LinkedRepositoryBar sessionId="session-1" repository={merged} running={false} t={t} openDiff={vi.fn()} report={vi.fn()} />) })
    expect([...container.querySelectorAll('button')].some(item => item.textContent === en.cleanupButton)).toBe(true)
  })
})

describe('a refusal that keeps commits', () => {
  afterEach(() => { vi.restoreAllMocks() })

  /** Presses `trigger`, confirms its dialog and returns the error shown there. */
  async function refusal(control: ReactElement, trigger: string, confirm: string): Promise<string | null | undefined> {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(control) })
    const press = async (label: string): Promise<void> => {
      await act(async () => { [...document.querySelectorAll('button')].find(item => (item.getAttribute('aria-label') ?? item.textContent) === label)?.click() })
    }
    await press(trigger)
    await press(confirm)
    return document.querySelector('[role="alert"]')?.textContent
  }

  it.each([['English', en], ['Chinese', zh]] as const)('is told in %s', async (_language, words) => {
    const { CleanupControl, UpdateBranchControl } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const setup = await import('../src/client/repository-setup-api.ts')
    const actions = await import('../src/client/repository-action-api.ts')
    const say = (key: ClaudeCodeSettingsKey): string => words[key]
    const pullRequest = { number: 7, title: 'T', url: 'https://github.com/org/b/pull/7', state: 'merged' as const, draft: false, review: 'none' as const, checks: 'none' as const, baseBranch: 'main' }

    vi.spyOn(setup, 'cleanupMergedRepository').mockRejectedValue(new PluginRequestError('http', 'from the Host', 409, 'unpushed-commits'))
    await expect(refusal(<CleanupControl repository={{ ...other, pullRequest }} t={say} report={vi.fn()} />, words.cleanupButton, words.diffConfirm))
      .resolves.toBe(words.cleanupUnpushed)
    act(() => { mounted?.root.unmount() })

    vi.spyOn(actions, 'loadRepositoryActionPreview').mockResolvedValue({ fingerprint: 'f' } as never)
    vi.spyOn(actions, 'executeRepositoryAction').mockRejectedValue(new actions.RepositoryActionClientError('from the Host', 'remote-ahead'))
    const open = { ...other, dirty: false, baseBehind: 1, pullRequest: { ...pullRequest, state: 'open' as const } }
    await expect(refusal(<UpdateBranchControl sessionId="session-1" repository={open} t={say} report={vi.fn()} />, words.repositoryUpdateBranch, words.diffConfirm))
      .resolves.toBe(words.repositoryRemoteAhead)
  })
})

describe('line comments of two checkouts that hold the same file', () => {
  const same = (repository: typeof own) => ({ ...repository, diff: { ...repository.diff, patch: patch('package.json') } })
  const both = { ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: same(own), repositories: [same(other)] }
  const comment = { id: 'c1', path: 'package.json', line: 2, side: 'new' as const, text: 'Pin this version.' }
  const count = (container: HTMLElement): string | undefined =>
    container.querySelector(`[aria-label="${t('diffFileComments', { count: 1 })}"]`)?.textContent ?? undefined
  const show = (container: HTMLElement, name: string): void => {
    act(() => { container.querySelector<HTMLButtonElement>(`[aria-label="${en.diffRepository}"]`)!.click() })
    act(() => { [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.startsWith(name))!.click() })
  }
  afterEach(() => { vi.restoreAllMocks() })

  it('shows a comment only on the checkout it was written for', () => {
    const container = mount({ ...both, reviewComments: [{ ...comment, root: '/b' }] })
    expect(container.textContent).not.toContain('Pin this version.')
    expect(count(container)).toBeUndefined()
    expect(container.querySelector(`[aria-label="${en.diffCommentNext}"]`)).toBeNull()
    show(container, 'b')
    expect(container.textContent).toContain('Pin this version.')
    expect(count(container)).toBe('1')
  })

  it('shows a comment on the session\'s own checkout only there', () => {
    const container = mount({ ...both, reviewComments: [comment] }, '/b')
    expect(container.textContent).not.toContain('Pin this version.')
    show(container, 'a')
    expect(container.textContent).toContain('Pin this version.')
  })

  it('sends the checkout with a comment, also after a switch back and forth', async () => {
    const api = await import('../src/client/review-comment-api.ts')
    const add = vi.spyOn(api, 'addReviewComment').mockImplementation(async (_session, input) => ({ id: 'new', ...input }))
    const container = mount(both, '/b')
    // The header of the hunk takes no comment; the two lines below it do.
    const lines = [...container.querySelectorAll<HTMLButtonElement>(`[aria-label="${en.reviewCommentAdd}"]`)].filter(button => !button.disabled)
    act(() => { lines[1]!.click() })
    const editor = container.querySelector('textarea')!
    act(() => { editor.value = 'Pin this version.'; Simulate.change(editor) })
    // The draft belongs to the checkout it was started on.
    show(container, 'a')
    expect(container.querySelector('textarea')).toBeNull()
    show(container, 'b')
    expect(container.querySelector('textarea')?.value).toBe('Pin this version.')
    await act(async () => { [...container.querySelectorAll('button')].find(button => button.textContent === en.reviewCommentSubmit)!.click() })
    expect(add).toHaveBeenCalledWith('session-1', { path: 'package.json', line: 2, side: 'new', text: 'Pin this version.', root: '/b' })
    expect(container.textContent).toContain('Pin this version.')
    show(container, 'a')
    expect(container.textContent).not.toContain('Pin this version.')
  })
})

describe('commit action dialogs', () => {
  afterEach(() => { vi.restoreAllMocks() })
  const files = (path: string, fingerprint: string) => ({
    root: '/a', branch: 'feature', head: 'h', fingerprint, files: [{ path, staged: false, unstaged: true, untracked: false }], patch: '', truncated: false,
    hasStaged: false, hasUnstaged: true, hasUntracked: false, unpushedCommits: [], unpushedTruncated: false,
  })
  const openCommit = async (): Promise<{ dialog: HTMLElement; input: HTMLTextAreaElement; submit: HTMLButtonElement }> => {
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: { ...own, dirty: true } })
    await act(async () => { [...container.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!.click() })
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    return { dialog, input: dialog.querySelector('textarea')!, submit: [...dialog.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)! }
  }

  it('keeps the files and the typed message when the suggestion fails', async () => {
    const api = await import('../src/client/repository-action-api.ts')
    vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue(files('src/own.ts', 'f'))
    let fail!: (error: Error) => void
    vi.spyOn(api, 'generateCommitMessage').mockReturnValue(new Promise((_resolve, reject) => { fail = reject }))
    const execute = vi.spyOn(api, 'executeRepositoryAction').mockResolvedValue({ commit: '1234567890', pushed: false })
    const { dialog, input, submit } = await openCommit()
    act(() => { input.value = 'My own summary'; Simulate.change(input) })
    await act(async () => { fail(new api.RepositoryActionClientError('No answer in time', 'deadline')) })
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('No answer in time')
    expect(dialog.querySelector('[role="status"]')).toBeNull()
    expect(dialog.textContent).toContain('src/own.ts')
    expect(dialog.querySelector('textarea')?.value).toBe('My own summary')
    expect(submit.disabled).toBe(false)
    await act(async () => { submit.click() })
    expect(execute).toHaveBeenCalledWith('session-1', expect.objectContaining({ action: 'commit', fingerprint: 'f', message: 'My own summary' }), undefined)
  })

  it.each(['suggestion', 'commit'] as const)('lists the files again when they moved before the %s, and keeps the typed message', async refused => {
    const api = await import('../src/client/repository-action-api.ts')
    vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValueOnce(files('src/own.ts', 'f')).mockResolvedValue(files('src/later.ts', 'g'))
    const moved = new api.RepositoryActionClientError('The repository moved', 'repository-changed')
    let settle!: () => void
    vi.spyOn(api, 'generateCommitMessage').mockReturnValue(new Promise((resolve, reject) => {
      settle = () => { if (refused === 'suggestion') reject(moved); else resolve('Generated summary') }
    }))
    const execute = vi.spyOn(api, 'executeRepositoryAction')
    if (refused === 'commit') execute.mockRejectedValueOnce(moved)
    execute.mockResolvedValue({ commit: '1234567890', pushed: false })
    const { dialog, input, submit } = await openCommit()
    act(() => { input.value = 'My own summary'; Simulate.change(input) })
    await act(async () => { settle() })
    if (refused === 'commit') await act(async () => { submit.click() })
    expect(dialog.querySelector('[role="alert"]')?.textContent).toBe(en.diffFilesChanged)
    expect(dialog.textContent).toContain('src/later.ts')
    expect(dialog.textContent).not.toContain('src/own.ts')
    expect(dialog.querySelector('textarea')?.value).toBe('My own summary')
    await act(async () => { submit.click() })
    expect(execute).toHaveBeenLastCalledWith('session-1', expect.objectContaining({ fingerprint: 'g', message: 'My own summary' }), undefined)
  })

  it('stays with its own checkout when that one leaves the list', async () => {
    const api = await import('../src/client/repository-action-api.ts')
    const preview = vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue(files('src/b.ts', 'f'))
    vi.spyOn(api, 'generateCommitMessage').mockResolvedValue('Generated summary')
    const execute = vi.spyOn(api, 'executeRepositoryAction').mockRejectedValue(new api.RepositoryActionClientError('The repository moved', 'repository-changed'))
    let projection: ClaudeClientProjection = { ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [{ ...own, cwd: '/b', root: '/b', dirty: true }] }
    const container = mount(() => projection, '/b')
    await act(async () => { [...container.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!.click() })
    projection = { ...projection, repositories: [] }
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    const input = dialog.querySelector('textarea')!
    act(() => { input.value = 'My own summary'; Simulate.change(input) })
    const submit = [...dialog.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!
    for (let press = 0; press < 2; press += 1) await act(async () => { submit.click() })
    expect(execute.mock.calls.map(call => call[2])).toEqual(['/b', '/b'])
    expect(preview.mock.calls.map(call => call[2])).toEqual(['/b', '/b', '/b'])
  })

  it('keeps a manually written message when the suggestion arrives later', async () => {
    const api = await import('../src/client/repository-action-api.ts')
    vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue({
      root: '/a', branch: 'feature', head: 'h', fingerprint: 'f', files: [], patch: '', truncated: false,
      hasStaged: true, hasUnstaged: false, hasUntracked: false, unpushedCommits: [], unpushedTruncated: false,
    })
    let finish!: (message: string) => void
    vi.spyOn(api, 'generateCommitMessage').mockReturnValue(new Promise(resolve => { finish = resolve }))
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: { ...own, dirty: true } })
    await act(async () => { [...container.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!.click() })
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    const input = dialog.querySelector('textarea')!
    const submit = [...dialog.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!
    expect(submit.disabled).toBe(true)
    act(() => { input.value = 'My own summary'; Simulate.change(input) })
    expect(submit.disabled).toBe(false)
    await act(async () => { finish('Generated summary') })
    expect(input.value).toBe('My own summary')
    expect(dialog.querySelector('[role="status"]')).toBeNull()
  })
  it.each(['commit', 'commit-push', 'push', 'create-pr'] as const)('previews and submits %s with an explicit action label', async action => {
    const api = await import('../src/client/repository-action-api.ts')
    const { actionLabel } = await import('../src/client/ClaudeDiffPanel.tsx')
    vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue({
      root: '/a', branch: 'feature', upstream: 'origin/feature', head: 'h', fingerprint: 'f',
      files: [{ path: 'src/own.ts', staged: true, unstaged: false, untracked: false }], patch: '', truncated: false,
      hasStaged: true, hasUnstaged: false, hasUntracked: false,
      unpushedCommits: [{ hash: '1234567890', subject: 'Improve commit dialogs' }], unpushedTruncated: false,
    })
    const generate = vi.spyOn(api, 'generateCommitMessage').mockResolvedValue('Improve commit dialogs')
    vi.spyOn(api, 'generatePullRequestText').mockResolvedValue({ title: 'Improve dialogs', body: '## Summary\nClearer Git actions' })
    const execute = vi.spyOn(api, 'executeRepositoryAction').mockRejectedValue(new api.RepositoryActionClientError('Push failed', undefined, '1234567890'))
    const container = mount({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: { ...own, dirty: true, ahead: 1 } })
    if (action === 'commit') {
      await act(async () => { [...container.querySelectorAll('button')].find(button => button.textContent === en.diffCommit)!.click() })
    } else {
      act(() => { container.querySelector<HTMLButtonElement>(`[aria-label="${en.diffCommitMenu}"]`)!.click() })
      await act(async () => { [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(item => item.textContent?.replace(/[….]+$/u, '') === actionLabel(action, t))!.click() })
    }
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!
    expect(dialog.textContent).toContain('feature')
    const submit = [...dialog.querySelectorAll('button')].find(button => button.textContent === actionLabel(action, t))!
    expect(submit.disabled).toBe(false)
    if (action === 'push') {
      expect(dialog.querySelector('textarea')).toBeNull()
      expect(dialog.textContent).toContain('12345678')
      expect(dialog.textContent).toContain('origin/feature')
      expect(generate).not.toHaveBeenCalled()
    } else {
      expect(dialog.textContent).toContain('src/own.ts')
      expect(dialog.querySelector('input[type="checkbox"]')).toHaveProperty('disabled', true)
    }
    await act(async () => { submit.click() })
    expect(execute).toHaveBeenCalledWith('session-1', expect.objectContaining({ action, fingerprint: 'f', message: action === 'push' ? '' : 'Improve commit dialogs', includeUnstaged: false }), undefined)
    if (action === 'create-pr') expect(execute.mock.calls[0]?.[1]).toMatchObject({ prTitle: 'Improve dialogs', prBody: '## Summary\nClearer Git actions', draft: true })
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('Push failed')
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('12345678')
    vi.restoreAllMocks()
  })
})

describe('merge pull request dialog', () => {
  it('offers an administrator merge that bypasses branch protection', async () => {
    const api = await import('../src/client/repository-action-api.ts')
    const preview = vi.spyOn(api, 'loadRepositoryActionPreview').mockResolvedValue({
      root: '/a', branch: 'feature', head: 'h', fingerprint: 'f', files: [], patch: '', truncated: false,
      hasStaged: false, hasUnstaged: false, hasUntracked: false, unpushedCommits: [], unpushedTruncated: false,
    })
    const execute = vi.spyOn(api, 'executeRepositoryAction').mockResolvedValue({ commit: 'h', pushed: true })
    const { MergePullRequestControl } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const repository = {
      ...own,
      pullRequest: { number: 3, title: 'T', url: 'https://github.com/org/a/pull/3', state: 'open' as const, draft: false, review: 'none' as const, checks: 'none' as const, baseBranch: 'main' },
    }
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    act(() => { root.render(<MergePullRequestControl sessionId="session-1" repository={repository} t={t} report={vi.fn()} />) })
    const menu = [...container.querySelectorAll('button')].find(item => item.getAttribute('aria-label') === en.repositoryMergeMenu)
    if (menu === undefined) throw new Error('no merge menu')
    act(() => { menu.click() })
    const squash = [...document.querySelectorAll('[role="menuitem"]')].find(item => item.textContent === en.diffMerge_squash)
    if (squash === undefined) throw new Error('no squash row')
    await act(async () => { (squash as HTMLElement).click() })
    expect(preview).toHaveBeenCalled()
    const admin = document.querySelector<HTMLInputElement>('input[type="checkbox"][name="dsh-claude-merge-admin"]')
    if (admin === null) throw new Error('no admin checkbox')
    expect(admin.checked).toBe(false)
    expect(document.body.textContent).toContain(en.diffMergeAdmin)
    act(() => { admin.click() })
    const confirm = [...document.querySelectorAll('button')].find(item => item.textContent === en.diffConfirm)
    if (confirm === undefined) throw new Error('no confirm button')
    await act(async () => { confirm.click() })
    // The session's own checkout: no root, and the merge follows the branch rather than naming a number.
    expect(execute).toHaveBeenCalledWith('session-1', expect.objectContaining({ action: 'merge-pr', mergeMethod: 'squash', admin: true }), undefined)
    expect(execute.mock.calls[0]?.[1]).not.toHaveProperty('pullNumber')
    vi.restoreAllMocks()
  })
})

describe('repository bar hook order', () => {
  it('survives a projection that turns owned after first rendering unowned', async () => {
    const { ClaudeRepositoryLine, ClaudeRepositoryStatus } = await import('../src/client/ClaudeRepositoryStatus.tsx')
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    mounted = { root, container }
    const errors: unknown[] = []
    const consoleError = vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { errors.push(args) })
    const render = (projection: ClaudeClientProjection): void => act(() => {
      const hooks = {
        useSessions: (<S,>(selector: (value: { byId: Record<string, { blank: boolean; running?: boolean }> }) => S): S => selector({ byId: { 'session-1': { blank: false } } })) as never,
        useClaudeProjection: (<S,>(selector: (value: ClaudeClientProjection) => S): S => selector(projection)) as never,
      }
      root.render(<>
        <ClaudeRepositoryStatus sessionId="session-1" t={t} openDiff={vi.fn()} {...hooks} />
        <ClaudeRepositoryLine sessionId="session-1" t={t} {...hooks} />
      </>)
    })
    // The first paint of a session arrives before the plugin owns it; the bar
    // returns nothing. When ownership lands, every hook must already have run.
    render({ ...EMPTY_CLAUDE_PROJECTION, owned: false })
    expect(container.textContent).toBe('')
    render({ ...EMPTY_CLAUDE_PROJECTION, owned: true, repository: own, repositories: [other] })
    expect(container.textContent).toContain('feature')
    // Opening the dock mounts the rows and their hooks in the same component.
    act(() => { container.querySelector<HTMLButtonElement>('.dshClaudeDockLine')?.click() })
    expect(container.querySelectorAll('[data-dsh-claude-linked-repository]')).toHaveLength(1)
    expect(errors.flat().some(item => /hooks|#310/iu.test(String(item)))).toBe(false)
    consoleError.mockRestore()
  })
})
