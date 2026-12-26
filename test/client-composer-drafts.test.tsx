// @vitest-environment jsdom
import type { ComponentType, ReactElement, ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAUDE_REPOSITORY_FEEDBACK_PATH, CLAUDE_REPOSITORY_SETUP_PATH, CLAUDE_REWIND_PATH } from '../src/constants.ts'
import type { RepositorySetupResult } from '../src/repository-setup.ts'
import { ClaudeGoalBar, ClaudeLoopBar, CLEAR_GOAL_PROMPT, STOP_LOOP_PROMPT } from '../src/client/ClaudeLoopBar.tsx'
import { AutoFixControl } from '../src/client/ClaudeRepositoryStatus.tsx'
import type { ClaudeRewindInjected } from '../src/client/ClaudeRewind.tsx'
import { apply } from '../src/client/index.tsx'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import { __resetPluginTransport, __setPluginFetch } from '../src/client/plugin-transport.ts'
import { EMPTY_CLAUDE_PROJECTION } from '../src/client/projection.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
// jsdom has no layout, so the menu's scroll-into-view of the active row throws.
Element.prototype.scrollIntoView = vi.fn()

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

interface Entry {
  readonly id?: string
  readonly inject?: (sessionId: string) => Record<string, unknown>
  readonly component: ComponentType<Record<string, unknown>>
}

/** The plugin in a Host that has one message box for each session. As in the
 *  Host, a blocked box takes no Enter and no Send, and a sent draft leaves it. */
function page(session?: object) {
  const drafts = new Map<string, string>()
  const blocked = new Set<string>()
  const sent: { readonly sessionId: string; readonly text: string }[] = []
  const entries: Entry[] = []
  /** What the Host answers to a message that does not come from a box. */
  const answer = { send: async (): Promise<void> => {} }
  const box = (sessionId: string) => ({
    state: { getSnapshot: () => ({ draft: drafts.get(sessionId) ?? '', attachmentIds: [], occurrences: [], phase: 'plain' }) },
    setDraft: (text: string) => { drafts.set(sessionId, text) },
    submit: () => {
      const text = drafts.get(sessionId) ?? ''
      if (text.trim() === '') return
      sent.push({ sessionId, text })
      drafts.set(sessionId, '')
    },
    notify: () => {},
  })
  const nothing = (): void => {}
  const services: Record<string, unknown> = {
    sessions: {
      scope: (sessionId: string) => ({ sessionId }),
      binding: () => undefined,
      list: { getSnapshot: () => ({ byId: { s1: { id: 's1', cwd: '/repo', updatedAt: 1 } } }), subscribe: () => nothing },
      retain: () => ({
        ready: Promise.resolve(),
        release: nothing,
        binding: { session: { subscribe: () => nothing, getSnapshot: () => ({ running: true }) } },
      }),
    },
    conversation: {
      input: { for: (scope: { sessionId: string }) => box(scope.sessionId) },
      blocks: {
        set: (sessionId: string, block: unknown) => {
          if (block === undefined) blocked.delete(sessionId)
          else blocked.add(sessionId)
        },
      },
    },
    workspaces: {
      list: { getSnapshot: () => ({ items: [] }), subscribe: () => nothing },
      create: async () => ({ workspaceId: 'workspace-2' }),
    },
    uiWorkspace: { connectWorkspace: async () => 'worktree-session', openSession: nothing },
    connection: {},
    remote: { session, agentPresets: { select: async () => ({ ok: true, value: 'claude' }) } },
  }
  apply({
    effect: () => nothing,
    get: (name: string) => services[name],
    inject: () => nothing,
    extend: (scope: { sessionId: string }) => ({
      conversation: {
        send: async (text: string) => {
          await answer.send()
          sent.push({ sessionId: scope.sessionId, text })
        },
      },
    }),
    locale: { register: () => nothing, bind: () => t },
    sidebarRightTabs: { register: () => nothing },
    sidebarRight: { openTabIn: nothing, closeIn: nothing, toggleExpanded: nothing },
    slots: {
      onEntryError: () => nothing,
      inject: (_name: string, register: () => unknown) => { register() },
      register: (options: Omit<Entry, 'component'>, component: Entry['component']) => {
        entries.push({ ...options, component })
        return nothing
      },
    },
  } as never)
  const entry = (id: string): Entry => entries.find(item => item.id === id)!
  return {
    drafts,
    blocked,
    sent,
    answer,
    entry,
    face: (id: string, sessionId: string) => entry(id).inject!(sessionId),
    box,
  }
}

let mounted: { readonly root: Root; readonly host: HTMLElement } | undefined

function mount(node: ReactNode): HTMLElement {
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  mounted = { root, host }
  act(() => { root.render(node) })
  return host
}

const settle = (): Promise<void> => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })

async function click(name: string): Promise<void> {
  const button = [...document.querySelectorAll('button')].find(item => (item.getAttribute('aria-label') ?? item.textContent) === name)
  if (button === undefined) throw new Error(`no button "${name}"`)
  act(() => { button.click() })
  await settle()
}

beforeEach(() => {
  __setPluginFetch(async () => new Response('{}', { status: 404 }))
})

afterEach(() => {
  if (mounted !== undefined) {
    const { root } = mounted
    act(() => { root.unmount() })
  }
  mounted = undefined
  document.body.replaceChildren()
  localStorage.clear()
  __resetPluginTransport()
  vi.useRealTimers()
})

describe('a button beside the message box', () => {
  const goal = { condition: 'all tests pass', setAt: 1_000, rounds: 1 }
  const loop = { jobs: [{ id: 'c1', prompt: 'check the build', recurring: true, human: 'Every 3 minutes' }] }

  it.each([
    [en.goalClear, CLEAR_GOAL_PROMPT],
    [en.loopStop, STOP_LOOP_PROMPT],
    [en.loopRunNow, 'check the build'],
  ])('%s sends its own message and keeps the typed one', async (name, text) => {
    const host = page()
    host.drafts.set('s1', 'half typed')
    const face = host.face('claude-repository-status', 's1')
    mount(<><ClaudeGoalBar goal={goal} t={t} {...face} /><ClaudeLoopBar loop={loop} running={false} t={t} {...face} /></>)

    await click(name)

    expect(host.sent).toEqual([{ sessionId: 's1', text }])
    expect(host.drafts.get('s1')).toBe('half typed')
  })

  it('sends once for a double click', async () => {
    const host = page()
    let accept = (): void => {}
    host.answer.send = () => new Promise<void>(resolve => { accept = resolve })
    mount(<ClaudeLoopBar loop={loop} running={false} t={t} {...host.face('claude-repository-status', 's1')} />)

    await click(en.loopRunNow)
    await click(en.loopRunNow)
    accept()
    await settle()

    expect(host.sent).toEqual([{ sessionId: 's1', text: 'check the build' }])
  })

  it('sends the review comments and keeps the typed message', async () => {
    const host = page()
    host.drafts.set('s1', 'half typed')
    const { component: Comments, inject } = host.entry('claude-review-comments')
    const projection = { ...EMPTY_CLAUDE_PROJECTION, owned: true, reviewComments: [{ id: 'c1', path: 'a.ts', line: 1, side: 'new', text: 'rename' }] }
    mount(<Comments {...inject!('s1')} useClaudeProjection={(select: (value: unknown) => unknown) => select(projection)} />)

    await click(en.reviewCommentsSend)

    expect(host.sent).toEqual([{ sessionId: 's1', text: en.reviewCommentsSendDraft }])
    expect(host.drafts.get('s1')).toBe('half typed')
  })

  it('offers a review comment to Claude again only when the Host refused it', async () => {
    vi.useFakeTimers()
    __setPluginFetch(async url => String(url).startsWith(`${CLAUDE_REPOSITORY_FEEDBACK_PATH}/comments`)
      ? Response.json({ threads: [{ id: 't1', path: 'a.ts', side: 'new', comments: [{ id: 1, path: 'a.ts', side: 'new', author: 'reviewer', body: 'rename this', url: 'https://github.com/org/a/pull/7#1' }] }] })
      : new Response('{}', { status: 404 }))
    const host = page()
    host.drafts.set('s1', 'half typed')
    let refusals = 1
    host.answer.send = async () => { if (refusals-- > 0) throw new Error('refused') }
    const repository = {
      status: 'ready' as const, cwd: '/a', root: '/a', branch: 'fix',
      pullRequest: { number: 7, title: 'T', url: 'https://github.com/org/a/pull/7', state: 'open' as const, draft: false, review: 'none' as const, checks: 'none' as const },
    }
    mount(<AutoFixControl sessionId="s1" repository={repository} running={false} t={t} {...host.face('claude-repository-status', 's1')} />)

    act(() => { document.querySelector<HTMLElement>('[role="switch"]')!.click() })
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
    expect(host.sent).toEqual([])
    await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000) })

    expect(host.sent).toHaveLength(1)
    expect(host.sent[0]!.text).toContain('rename this')
    expect(host.drafts.get('s1')).toBe('half typed')
  })
})

describe('rewind to an earlier message', () => {
  async function rewind(draft: string): Promise<string | undefined> {
    __setPluginFetch(async url => url === CLAUDE_REWIND_PATH
      ? Response.json({ filesRestored: true })
      : new Response('{}', { status: 404 }))
    const host = page()
    host.drafts.set('s1', draft)
    const Rewind = host.entry('claude-rewind').component as unknown as () => ReactElement<ClaudeRewindInjected>
    const { type: Control, props } = Rewind() as ReactElement<ClaudeRewindInjected, ComponentType<ClaudeRewindInjected>>
    const view = { chat: { order: ['u1'], nodes: new Map([['u1', { key: 'u1', anchorSeq: 1, kind: 'user', data: { content: 'old message' } }]]) }, running: false }
    const projection = { ...EMPTY_CLAUDE_PROJECTION, owned: true }
    document.body.innerHTML = '<div data-chat-flow-kind="user" data-chat-flow-key="u1"><div class="actions"><button>copy</button></div></div>'
    mount(<Control
      {...props}
      currentSessionId={() => 's1'}
      chatOf={() => ({ subscribe: () => () => {}, getSnapshot: () => view })}
      projectionOf={() => ({ subscribe: () => () => {}, getSnapshot: () => projection })}
    />)
    await click(en.rewindTooltip)
    await click(en.rewindConfirm)
    return host.drafts.get('s1')
  }

  it('puts the old message in an empty message box', async () => {
    expect(await rewind('')).toBe('old message')
  })

  it('keeps a typed message and puts the old one below it', async () => {
    expect(await rewind('a long new message')).toBe('a long new message\n\nold message')
  })
})

describe('prompt history', () => {
  it.each([false, true])('reads session events when the page alias exists: %s', async alias => {
    const records = [{ type: 'event', event: { type: 'user/message', seq: 1, time: 1,
      data: { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: 'fix the bug' }] } } }]
    const events = vi.fn(async () => ({ ok: true, value: { records, hasMore: false } }))
    // A mock made from a mock shares its calls.
    const legacy = vi.fn(() => events())
    const host = page({ events, ...(alias ? { page: legacy } : {}) })
    const Search = host.entry('claude-history-search').component as () => ReactElement<{ read(id: string): AsyncIterable<readonly string[]> }>
    const prompts = []
    for await (const batch of Search().props.read('s1')) prompts.push(...batch)
    expect(prompts).toEqual(['fix the bug'])
    expect(legacy).not.toHaveBeenCalled()
    expect(events).toHaveBeenCalledWith({ address: { kind: 'session', sessionId: 's1' }, maxMessages: expect.any(Number) }, expect.any(AbortSignal))
  })
})

describe('a new session that waits for its checkout', () => {
  /** The new-session screen, with a checkout that ends when the test says so. */
  async function hero(result: RepositorySetupResult, session: { cwd?: string } = { cwd: '/repo' }) {
    const branchReads: string[] = []
    const encoder = new TextEncoder()
    let stream: ReadableStreamDefaultController<Uint8Array> | undefined
    let preparations = 0
    __setPluginFetch(async (url) => {
      if (String(url).startsWith(`${CLAUDE_REPOSITORY_SETUP_PATH}/branches`)) {
        const root = new URL(String(url), 'https://example.org').searchParams.get('cwd')!
        branchReads.push(root)
        return Response.json({ root, current: 'main', dirty: false, branches: ['main', 'feature/a'], remoteBranches: [] })
      }
      if (url !== CLAUDE_REPOSITORY_SETUP_PATH) return new Response('{}', { status: 404 })
      preparations += 1
      return new Response(new ReadableStream<Uint8Array>({ start: (controller) => { stream = controller } }))
    })
    const host = page()
    host.drafts.set('hero', 'fix the login')
    document.body.innerHTML = `<div data-phase="hero">
      <div>
        <button aria-haspopup="menu" aria-label="Workspace">repo</button>
        <span><button aria-haspopup="menu">Claude</button></span>
      </div>
      <div data-composer-card><div data-composer-input></div><button>Send</button></div>
    </div>`
    const input = document.querySelector<HTMLElement>('[data-composer-input]')!
    const submit = (): void => { if (!host.blocked.has('hero')) host.box('hero').submit() }
    input.addEventListener('keydown', submit)
    document.querySelector('[data-composer-card] button')!.addEventListener('click', submit)
    const { component: Controls, inject } = host.entry('claude-hero-repository-controls')
    mount(<Controls
      {...inject!('hero')}
      sessionId="hero"
      useSessions={(select: (value: unknown) => unknown) => select({ byId: { hero: session } })}
      useWorkspaces={(select: (value: unknown) => unknown) => select({ items: [{ workspaceId: 'ws', sessionIds: ['hero'], path: '/other' }] })}
      input={{ draft: 'fix the login' }}
    />)
    await settle()
    return {
      ...host,
      branchReads,
      preparations: () => preparations,
      enter: async () => {
        act(() => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })) })
        await settle()
      },
      finish: async (event: object = { type: 'complete', result }) => {
        stream!.enqueue(encoder.encode(`${JSON.stringify(event)}\n`))
        stream!.close()
        await settle()
        await settle()
      },
    }
  }
  const checkout: RepositorySetupResult = { mode: 'checkout', root: '/repo', path: '/repo', branch: 'feature/a' }

  it('loads the session checkout after the workspace changes its main directory', async () => {
    expect((await hero(checkout)).branchReads).toEqual(['/repo'])
  })

  it('does not borrow the workspace directory while the session directory is unknown', async () => {
    const screen = await hero(checkout, {})
    expect(screen.branchReads).toEqual([])
    expect(document.querySelector('[role="checkbox"]')).toBeNull()
  })

  it('sends the message once, after the branch switch', async () => {
    const screen = await hero(checkout)
    await click('main')
    await click('feature/a')

    await screen.enter()
    await screen.enter()
    await click('Send')
    expect(screen.sent).toEqual([])
    expect(screen.preparations()).toBe(1)

    await screen.finish()
    expect(screen.sent).toEqual([{ sessionId: 'hero', text: 'fix the login' }])
  })

  it('sends the message as it was at Enter when a rewrite lands during the branch switch', async () => {
    const screen = await hero(checkout)
    await click('main')
    await click('feature/a')

    await screen.enter()
    screen.box('hero').setDraft('a rewrite that nobody has read')
    await screen.finish()

    expect(screen.sent).toEqual([{ sessionId: 'hero', text: 'fix the login' }])
  })

  it('shows that the branch switch runs', async () => {
    const screen = await hero(checkout)
    await click('main')
    await click('feature/a')
    const status = (): string | null | undefined => document.querySelector('[role="status"]')?.textContent

    await screen.enter()
    expect(status()).toBe(en['repositoryProgress_switching-branch'])
    await screen.finish()
    expect(status()).toBeUndefined()
  })

  it('sends the message once, to the worktree', async () => {
    const screen = await hero({ mode: 'worktree', root: '/repo', path: '/repo-worktree', branch: 'login' })
    await click(en.repositoryWorktree)

    await screen.enter()
    await screen.enter()
    await click('Send')
    expect(screen.sent).toEqual([])

    await screen.finish()
    expect(screen.sent).toEqual([{ sessionId: 'worktree-session', text: 'fix the login' }])
    expect(screen.drafts.get('hero')).toBe('')
  })

  it('gives the message back when the checkout fails', async () => {
    const screen = await hero(checkout)
    await click('main')
    await click('feature/a')

    await screen.enter()
    await screen.finish({ type: 'error', message: 'The checkout has local changes.' })
    expect(document.querySelector('[role="alert"]')?.textContent).toBe('The checkout has local changes.')
    expect(screen.drafts.get('hero')).toBe('fix the login')

    await screen.enter()
    expect(screen.preparations()).toBe(2)
    await screen.finish()
    expect(screen.sent).toEqual([{ sessionId: 'hero', text: 'fix the login' }])
  })
})
