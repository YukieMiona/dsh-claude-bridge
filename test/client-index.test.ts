import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { apply } from '../src/client/index.tsx'
import { __resetPluginTransport, __setPluginFetch } from '../src/client/plugin-transport.ts'
import { awayRecapOn, setAwayRecapSetting } from '../src/client/away-recap.ts'
import { CLAUDE_GLOBAL_SETTINGS_PATH, PROSE_RECORD_TYPE } from '../src/constants.ts'
import { assistantDefinition } from '@deepseek-ai/dsh-client-ui-chat/src/client/conversation-nodes/assistant.ts'
import { toolDefinition } from '@deepseek-ai/dsh-client-ui-chat/src/client/conversation-nodes/tool.ts'
import { MutableSessionEventSource } from '@deepseek-ai/dsh-api-session-controller/src/client/contract/events.ts'
import { loadConversationNodeAssembler } from './conversation-assembler.ts'


function conversationCapture() {
  const definitions: Array<{ kind?: string }> = []
  const registrations: Array<{ readonly name: string; readonly key?: string }> = []
  const dispose = (): void => {}
  const uiConversation = {
    events: {
      register(definition: { kind?: string }) {
        definitions.push(definition)
        return dispose
      },
    },
  }
  const ctx = {
    effect(register: () => unknown) { register() },
    get(name: string) { return name === 'uiConversation' ? uiConversation : undefined },
    inject() { throw new Error('legacy conversationEvents injection must not be used') },
    locale: { register: () => dispose, bind: () => (key: string) => key },
    inputTriggers: { registerSource: () => dispose },
    sidebarRightTabs: { register: () => dispose },
    sidebarRight: { openTabIn: () => {}, closeIn: () => {}, toggleExpanded: () => {} },
    slots: {
      onEntryError: () => dispose,
      inject(_name: string, register: () => unknown) { register() },
      register(options: { readonly name: string; readonly key?: string }) {
        registrations.push(options)
        return dispose
      },
    },
  }
  return { ctx, definitions, registrations }
}

describe('native text order within a single step', () => {
  it.each(['progress then Bash', 'progress then answer', 'MCP between texts'])('%s, live and after reload', async scenario => {
    const source = new MutableSessionEventSource()
    const captured = conversationCapture()
    const providers: Array<{ resolve(binding: unknown): unknown }> = []
    const uiSession = { provide(provider: typeof providers[number]) { providers.push(provider); return () => {} } }
    const ctx = { ...captured.ctx, get: (name: string) => name === 'uiSession' ? uiSession : captured.ctx.get(name) }
    apply(ctx as never)
    const previousWindow = globalThis.window
    const Assembler = await loadConversationNodeAssembler().finally(() => {
      if (previousWindow === undefined) Reflect.deleteProperty(globalThis, 'window')
      else globalThis.window = previousWindow
    })
    const nodes = new Map()
    const assembler = new Assembler({
      entries: () => [assistantDefinition, toolDefinition, ...captured.definitions] as never,
      fallbackEntry: () => undefined,
    }, { entries: () => [{ target: 'chat', create: () => ({
      empty: [],
      replace(input) { nodes.clear(); for (const node of input.nodes) nodes.set(node.key, node); return [...nodes.values()] },
      apply(input) { for (const node of input.upserts) nodes.set(node.key, node); return [...nodes.values()] },
    }) }] })
    assembler.activateTarget('chat')
    source.subscribe(() => {
      const { change } = source.getSnapshot()
      if (change.kind === 'replace') assembler.replaceWindow(change.entries, false)
      if (change.kind === 'append') for (const entry of change.entries) assembler.append(entry)
      if (change.kind === 'settle-assistant') assembler.settleAssistant(change.attemptId, change.entry)
      assembler.flush()
    })
    for (const provider of providers) provider.resolve({ sessionId: 'session-1', eventSource: source, ctx })
    const step = { turn: 1, step: 1 }
    const history: object[] = []
    const append = (seq: number, type: string, data: object) => {
      const entry = { type: 'event', event: { type, seq, time: seq, data, surfaceOp: 'append' } }
      history.push(entry)
      // The Web client holds intermediate assistant messages until reload.
      if (type !== 'assistant/message' || seq === 12) source.append(entry as never)
    }
    const live = (seq: number, chunk: object) => source.append({ type: 'transient', event: {
      type: 'assistant/live-chunk', seq, time: seq, data: { ...step, attemptId: 'attempt', chunk },
    } } as never)
    const visible = () => [...nodes.values()].filter(node => node.visibility !== 'hidden').sort((a, b) => a.anchorSeq - b.anchorSeq)
    const order = () => visible().flatMap(node => {
      if (node.kind === 'claude-prose') return [node.data.text]
      if (node.kind === 'tool-call') return [node.id]
      if (node.kind === 'assistant-step') return node.data.blocks.flatMap((block: { text?: string }) => block.text ? [block.text] : [])
      return []
    })
    const text = (text: string) => ({ type: 'text', text })
    const message = (id: string, content: object[], mark = false) => ({ ...step, stream: id === 'final' ? [{ type: 'chunk' }] : [], message: {
      role: 'assistant', id, content, source: { kind: 'model', provider: 'claude', model: 'default', ...(mark ? { dshClaudeProse: { at: 0, of: 1, record: true } } : {}) },
    } })
    const mcp = scenario === 'MCP between texts'
    const bash = scenario === 'progress then Bash'
    append(1, 'turn/start', { turn: 1 })
    append(2, 'step/start', step)
    append(3, 'tool/call', { ...step, callId: 'first', name: 'read', arguments: '{}' })
    live(3.5, { type: 'block-start', index: 0, blockType: 'text' })
    live(3.7, { type: 'text-delta', index: 0, text: 'Waiting.' })
    expect(order()).toEqual(['first', 'Waiting.'])
    append(4, PROSE_RECORD_TYPE, { ...step, kind: 'text', text: 'Waiting.', at: 0, of: 1, toCall: mcp ? 3 : 1 })
    expect.soft(order(), 'the first record replaces the live text immediately').toEqual(['first', 'Waiting.'])
    append(5, 'assistant/message', message('row', [text('Waiting.')], true))
    if (mcp) {
      append(6, 'assistant/message', message('announce', [{ type: 'tool-call', id: 'mcp', name: 'lookup', arguments: '{}' }]))
      append(7, 'tool/call', { ...step, callId: 'mcp', name: 'lookup', arguments: '{}' })
    }
    live(7.5, { type: 'block-end', index: 0, block: text('') })
    const prefix = ['first', 'Waiting.', ...(mcp ? ['mcp'] : [])]
    expect(order()).toEqual(prefix)
    const reasoning = { type: 'reasoning', text: 'Checking.' }
    live(8.1, { type: 'block-start', index: 1, blockType: 'reasoning' })
    live(8.2, { type: 'block-end', index: 1, block: reasoning })
    live(8.3, { type: 'block-start', index: 2, blockType: 'text' })
    live(8.4, { type: 'text-delta', index: 2, text: 'Ready.' })
    const key = visible().find(node => node.kind === 'assistant-step')?.key
    const expected = [...prefix, 'Checking.', 'Ready.']
    expect.soft(order(), `streamed order: ${order().join(' / ')}`).toEqual(expected)
    live(8.5, { type: 'block-end', index: 2, block: text('Ready.') })
    const call = { type: 'tool-call', id: 'bash', name: 'bash', arguments: '{}' }
    if (bash) live(8.6, { type: 'block-end', index: 3, block: call })
    append(12, 'assistant/message', message('final', [text(''), reasoning, text('Ready.'), ...(bash ? [call] : [])]))
    if (bash) append(13, 'tool/call', { ...step, callId: 'bash', name: 'bash', arguments: '{}' })
    if (bash) expected.push('bash')
    expect.soft(order(), `settled order: ${order().join(' / ')}`).toEqual(expected)
    expect(visible().find(node => node.kind === 'assistant-step')).toMatchObject({ key, data: { finalNode: { messageId: 'final' } } })
    append(14, 'step/end', step)
    source.settleAssistant('attempt' as never)
    expect(order()).toEqual(expected)
    source.replace(history as never, false)
    expect(order()).toEqual(expected)
  })
})

describe('client settings at boot', () => {
  it('recovers settings after the first GET times out without opening the settings panel', async () => {
    vi.useFakeTimers()
    let reads = 0
    __setPluginFetch(async url => {
      if (url !== CLAUDE_GLOBAL_SETTINGS_PATH) return new Response(null, { status: 404 })
      reads += 1
      if (reads === 1) throw new DOMException('Deadline reached', 'TimeoutError')
      return Response.json({ settings: [
        { key: 'awaySummary', value: 'off', kind: 'select', options: [], effect: 'immediate' },
      ] })
    })
    try {
      apply(conversationCapture().ctx as never)
      await vi.advanceTimersByTimeAsync(30_000)
      expect(reads).toBe(2)
      expect(awayRecapOn()).toBe(false)
    } finally {
      setAwayRecapSetting([])
      __resetPluginTransport()
      vi.useRealTimers()
    }
  })
})

describe('Claude client slot registration', () => {
  it('registers the transcript node unconditionally so the renderer choice is read per step', () => {
    // Registration must not depend on a Client-side copy of the setting: the
    // Host switches on the next turn, and a boot-time decision that disagreed
    // would draw every step twice. A natively drawn step folds to no items.
    const captured = conversationCapture()
    apply(captured.ctx as never)

    expect(captured.definitions.map(definition => definition.kind)).toEqual(['claudeCode', 'claude-activity-step', 'claude-prose', 'claude-call', 'claude-recap'])
    expect(captured.registrations.some(entry => entry.key === 'claude-activity-step')).toBe(true)
    expect(captured.registrations.some(entry => entry.key === 'claude-prose')).toBe(true)
    expect(captured.registrations.some(entry => entry.key === 'claude-call')).toBe(true)
    expect(captured.registrations.some(entry => entry.key === 'claude-recap')).toBe(true)
    expect(captured.registrations.some(entry => entry.name === 'conversation.chat.turnTail')).toBe(true)
  })

  it('mounts the custom Claude definitions through the Desktop conversation service', () => {
    const definitions: unknown[] = []
    const dispose = (): void => {}
    const uiConversation = {
      events: {
        register(definition: unknown) {
          definitions.push(definition)
          return dispose
        },
      },
    }
    const ctx = {
      effect(register: () => unknown) {
        register()
      },
      get(name: string) {
        return name === 'uiConversation' ? uiConversation : undefined
      },
      inject() {
        throw new Error('legacy conversationEvents injection must not be used')
      },
      locale: {
        register: () => dispose,
        bind: () => (key: string) => key,
      },
      inputTriggers: {
        registerSource: () => dispose,
      },
      sidebarRightTabs: { register: () => dispose },
      sidebarRight: { openTabIn: () => {}, closeIn: () => {}, toggleExpanded: () => {} },
      slots: {
        onEntryError: () => dispose,
        inject(_name: string, register: () => unknown) {
          register()
        },
        register: () => dispose,
      },
    }

    apply(ctx as never)

    expect(definitions).toHaveLength(5)
  })

  it('stacks the dock as comments, queue dock, then repository status', () => {
    const registrations: Array<{ readonly name: string; readonly id?: string; readonly order?: number }> = []
    const dispose = (): void => {}
    const ctx = {
      effect(register: () => unknown) {
        register()
      },
      get() {
        return undefined
      },
      locale: {
        register: () => dispose,
        bind: () => (key: string) => key,
      },
      inputTriggers: {
        registerSource: () => dispose,
      },
      conversationEvents: {
        register: () => dispose,
      },
      inject(_dependencies: readonly string[], callback: (value: unknown) => void) {
        callback(ctx)
      },
      sidebarRightTabs: { register: () => dispose },
      sidebarRight: { openTabIn: () => {}, closeIn: () => {}, toggleExpanded: () => {} },
      slots: {
        onEntryError: () => dispose,
        inject(_name: string, register: () => unknown) {
          register()
        },
        register(options: { readonly name: string; readonly id?: string; readonly order?: number }) {
          registrations.push(options)
          return dispose
        },
      },
    }

    apply(ctx as never)

    const reviewComments = registrations.find(entry => entry.id === 'claude-review-comments')
    const repositoryStatus = registrations.find(entry => entry.id === 'claude-repository-status')
    expect(reviewComments).toBeDefined()
    expect(repositoryStatus).toBeDefined()
    // DSH's QueueDock owns order 20: comments sit above it, the status below.
    expect(reviewComments?.order).toBeLessThan(20)
    expect(repositoryStatus?.order).toBeGreaterThan(20)
    expect(repositoryStatus?.order).toBeLessThan(21)
    expect(repositoryStatus?.name).toBe('conversation.input.dock')
    // The collapsed line sits under the composer, first in the Host's
    // statistics row (its usage pills hold orders 0 and 1).
    const repositoryLine = registrations.find(entry => entry.id === 'claude-repository-line')
    expect(repositoryLine?.name).toBe('conversation.composer.dock')
    expect(repositoryLine?.order).toBeLessThan(0)
  })

  it('opens each panel as a right-sidebar tab and closes it through that tab', () => {
    interface Registration {
      readonly name: string
      readonly id?: string
      readonly key?: string
      readonly inject?: (...args: unknown[]) => unknown
      active: boolean
    }
    const registrations: Registration[] = []
    const definitions: { id: string; kind: string; title: () => string }[] = []
    const opened: unknown[][] = []
    const closed: unknown[][] = []
    const dispose = (): void => {}
    const ctx = {
      effect(register: () => unknown) {
        register()
      },
      get() {
        return undefined
      },
      locale: {
        register: () => dispose,
        bind: () => (key: string) => key,
      },
      inputTriggers: {
        registerSource: () => dispose,
      },
      conversationEvents: {
        register: () => dispose,
      },
      sidebarRightTabs: {
        register(definition: { id: string; kind: string; title: () => string }) {
          definitions.push(definition)
          return dispose
        },
      },
      sidebarRight: {
        openTabIn: (...args: unknown[]) => { opened.push(args) },
        closeIn: (...args: unknown[]) => { closed.push(args) },
        toggleExpanded: vi.fn(),
      },
      inject(_dependencies: readonly string[], callback: (value: unknown) => void) {
        callback(ctx)
      },
      slots: {
        onEntryError: () => dispose,
        inject(_name: string, register: () => unknown) {
          register()
        },
        register(options: Omit<Registration, 'active'>) {
          const registration = { ...options, active: true }
          registrations.push(registration)
          return (): void => {
            registration.active = false
          }
        },
      },
    }

    apply(ctx as never)

    // Host 0.1.5 has no details column: every panel is a tab type declared
    // once at apply time, with its body keyed the same way.
    expect(definitions.map(definition => definition.kind).sort()).toEqual(['claude-diff', 'claude-plan', 'claude-team', 'claude-teammate', 'claude-workflows'])
    for (const definition of definitions) expect(definition.id).toBe(definition.kind)
    expect(registrations.filter(entry => entry.name === 'sidebar.right.pane.tab').map(entry => entry.key).sort())
      .toEqual(['claude-diff', 'claude-plan', 'claude-team', 'claude-teammate', 'claude-workflows'])
    expect(registrations.some(entry => entry.name === 'details')).toBe(false)

    const repositoryStatus = registrations.find(entry => entry.id === 'claude-repository-status')
    const repositoryActions = repositoryStatus?.inject?.('session-1') as { openDiff(root?: string): void }
    repositoryActions.openDiff('K:/repo')
    expect(opened.at(-1)).toEqual(['session-1', 'claude-diff', { params: { initialRoot: 'K:/repo' } }])

    // The header toggle closes the tab it opened, which it learns from the body.
    const diffBody = registrations.find(entry => entry.name === 'sidebar.right.pane.tab' && entry.key === 'claude-diff')
    const diffFace = diffBody?.inject?.('session-1') as { noteTab(tabId: string | undefined): void }
    diffFace.noteTab('tab-7')
    const diffHeader = registrations.find(entry => entry.id === 'claude-diff')
    const diffActions = diffHeader?.inject?.('session-1') as { toggleDiff(): void }
    diffActions.toggleDiff()
    expect(closed.at(-1)).toEqual(['session-1', 'tab-7'])
    diffFace.noteTab(undefined)
    diffActions.toggleDiff()
    expect(opened.at(-1)).toEqual(['session-1', 'claude-diff', { params: {} }])

    const planHeader = registrations.find(entry => entry.id === 'claude-plan')
    const planActions = planHeader?.inject?.('session-1') as { togglePlan(): void }
    planActions.togglePlan()
    expect(opened.at(-1)).toEqual(['session-1', 'claude-plan', { params: {} }])

  })
})
