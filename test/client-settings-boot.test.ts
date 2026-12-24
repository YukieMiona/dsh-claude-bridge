// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyClientSettings, startClientSettings, type GlobalSettingView } from '../src/client/ClaudeCodeSettings.tsx'
import { __resetPluginTransport, __setPluginFetch, PluginRequestError } from '../src/client/plugin-transport.ts'
import { CLAUDE_SESSION_ATTRIBUTE } from '../src/client/markdown-theme.ts'
import { clientBudgetMs } from '../src/plugin-budget.ts'

function palette(value: string): GlobalSettingView[] {
  return [{ key: 'prose', value, kind: 'select', options: [], effect: 'immediate' }]
}
function enhanced() {
  return Response.json({ settings: palette('enhanced') })
}
function sessionList() {
  let phase = 'pending'
  const listeners = new Set<() => void>()
  return {
    listeners,
    getSnapshot: () => ({ phase }),
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
    ready() { phase = 'ready'; for (const fn of listeners) fn() },
  }
}

const bold = document.createElement('strong')
const colour = () => getComputedStyle(bold).color
const orange = 'rgb(255, 180, 84)'
let dispose: () => void
beforeEach(() => {
  vi.useFakeTimers()
  document.body.setAttribute(CLAUDE_SESSION_ATTRIBUTE, '')
  const row = document.createElement('div')
  row.dataset.chatFlowKind = 'assistant-step'
  row.append(bold)
  document.body.append(row)
  applyClientSettings([])
})
afterEach(() => {
  dispose?.()
  applyClientSettings([])
  bold.parentElement?.remove()
  document.body.removeAttribute(CLAUDE_SESSION_ATTRIBUTE)
  __resetPluginTransport()
  vi.useRealTimers()
})

describe('boot settings recovery', () => {
  it('makes a single request on success', async () => {
    const fetch = vi.fn(async () => enhanced())
    __setPluginFetch(fetch)
    dispose = startClientSettings(sessionList())
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(colour()).toBe(orange)
  })

  it('waits for the initial session list after a timeout, then colours already mounted text', async () => {
    const list = sessionList()
    const fetch = vi.fn(async () => enhanced()).mockRejectedValueOnce(new PluginRequestError('timeout', 'timeout'))
    __setPluginFetch(fetch)
    dispose = startClientSettings(list)
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(list.listeners.size).toBe(1)
    // A slow cold start can outlast both request deadlines.
    await vi.advanceTimersByTimeAsync(2 * clientBudgetMs('fast') + 1)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(colour()).not.toBe(orange)
    list.ready()
    list.ready()
    await vi.advanceTimersByTimeAsync(0)
    expect(colour()).toBe(orange)
    expect(list.listeners.size).toBe(0)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('limits a persistent gateway timeout to one retry after session readiness', async () => {
    const list = sessionList()
    const fetch = vi.fn(async () => Response.json({}, { status: 504 }))
    __setPluginFetch(fetch)
    dispose = startClientSettings(list)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetch).toHaveBeenCalledTimes(1)
    list.ready()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(list.listeners.size).toBe(0)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(colour()).not.toBe(orange)
  })

  it('does not lose readiness during subscription', async () => {
    const list = sessionList()
    const fetch = vi.fn(async () => enhanced()).mockRejectedValueOnce(new PluginRequestError('timeout', 'timeout'))
    __setPluginFetch(fetch)
    dispose = startClientSettings({ ...list, subscribe(fn) { list.ready(); return list.subscribe(fn) } })
    await vi.advanceTimersByTimeAsync(0)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(list.listeners.size).toBe(0)
    expect(colour()).toBe(orange)
  })

  it.each([401, 403, 404, 400, 200])('does not retry an invalid or refused reply (%i)', async status => {
    const fetch = vi.fn(async () => Response.json({}, { status }))
    __setPluginFetch(fetch)
    dispose = startClientSettings(undefined)
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('drops the pending session listener and timer on unload', async () => {
    const list = sessionList()
    const fetch = vi.fn(async () => { throw new PluginRequestError('starved', 'busy') })
    __setPluginFetch(fetch)
    dispose = startClientSettings(list)
    await vi.advanceTimersByTimeAsync(0)
    expect(list.listeners.size).toBe(1)
    dispose()
    expect(list.listeners.size).toBe(0)
    list.ready()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each(['panel', 'unload'])('ignores a late retry after %s', async action => {
    const list = sessionList()
    list.ready()
    let finish!: (value: Response) => void
    const late = new Promise<Response>(resolve => { finish = resolve })
    const fetch = vi.fn(() => late).mockRejectedValueOnce(new PluginRequestError('timeout', 'timeout'))
    __setPluginFetch(fetch)
    dispose = startClientSettings(list)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(fetch).toHaveBeenCalledTimes(2)
    if (action === 'panel') applyClientSettings(palette('plain'))
    else dispose()
    finish(enhanced())
    await vi.advanceTimersByTimeAsync(0)
    expect(colour()).not.toBe(orange)
  })
})
