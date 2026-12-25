// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { en } from '../src/client/locales.ts'
import { SETTING_ROWS } from '../src/client/settings-manifest.ts'

// A settings view built from the manifest: the real reader needs node:fs,
// which this jsdom suite cannot load.
// Effects as the server reports them.
const EFFECTS: Record<string, string> = {
  outputStyle: 'new-session', permissionMode: 'new-session', renderer: 'next-turn',
  timelineProgress: 'new-session', worktreeBranchPrefix: 'next-worktree', idleTimeoutMinutes: 'new-session',
}
const view = {
  settings: SETTING_ROWS.map(row => {
    const values = row.key === 'permissionMode' ? ['default', 'acceptEdits', 'bypassPermissions']
      : row.switchValues !== undefined ? [row.switchValues.on, row.switchValues.off] : Object.keys(row.optionLabels ?? { a: '', b: '' })
    const effect = EFFECTS[row.key] ?? 'immediate'
    if (row.control === 'list') {
      const models = ['gw/model-x', 'claude-opus-5-5', 'claude-sonnet-5-5']
      return { key: row.key, kind: 'list', value: models.slice(0, 2), defaultValue: [], options: models.map(value => ({ value, label: value.toUpperCase(), source: 'user' })), effect: 'new-session' }
    }
    return row.control === 'input'
      ? { key: row.key, kind: 'text', value: 'x', defaultValue: 'x', maxLength: 40, effect }
      // One select differs from its default, so its row is marked.
      : { key: row.key, kind: 'select', value: values[0], defaultValue: row.key === 'outputStyle' ? values[1] : values[0], options: values.map(value => ({ value, label: value, source: 'built-in' })), effect }
  }),
}
// The default-model choices the route lists (the composer picker's rows).
;(view as { models?: unknown }).models = [{ value: 'default', label: 'Default (recommended)' }, { value: 'opus[1m]', label: 'Opus (1M context)' }, { value: 'sonnet', label: 'Sonnet' }]
const usage = {
  available: true,
  fetchedAt: 1,
  windows: [
    { id: 'five_hour', utilization: 4 },
    { id: 'seven_day', utilization: 45 },
    { id: 'model:fable', label: 'Fable', utilization: 0 },
    { id: 'magpie:deepseek:daily', label: 'DeepSeek daily', utilization: 10 },
  ],
}
const doctor = {
  executable: { status: 'found', path: '/usr/bin/claude', searched: [] },
  version: { status: 'ok', value: '1' },
  authentication: { status: 'signed-in', method: 'oauth_token' },
  handshake: 'ok',
  limits: { idleTimeoutMs: 1, maxProcesses: 1 },
  processes: { count: 0, active: 0 },
}
vi.mock('../src/client/plugin-transport.ts', () => ({
  PluginRequestError: class extends Error {
    constructor(readonly reason: string, message: string, readonly status?: number) { super(message) }
  },
  pluginRead: vi.fn(async (path: string) => {
    if (path.endsWith('/settings/global')) return view
    if (path.endsWith('/usage')) return usage
    if (path.endsWith('/doctor')) return doctor
    throw new Error('not in this test')
  }),
  pluginWrite: vi.fn(async () => view),
}))
vi.mock('../src/client/jira-api.ts', () => ({
  loadJiraStatus: vi.fn(async () => ({ connected: false })),
  connectJira: vi.fn(),
  disconnectJira: vi.fn(),
}))

vi.mock('../src/client/phone-notice-api.ts', () => ({
  loadPhoneNotice: vi.fn(async () => ({ configured: false, delayMs: 60_000, withTitle: false })),
  savePhoneNotice: vi.fn(async () => ({ configured: true, host: 'ntfy.example', delayMs: 60_000, withTitle: false })),
  setPhoneNotice: vi.fn(),
  deletePhoneNotice: vi.fn(),
  testPhoneNotice: vi.fn(async () => ({ ok: false, detail: 'HTTP 404' })),
}))

const { ClaudeCodeSettings, SETTINGS_TABS } = await import('../src/client/ClaudeCodeSettings.tsx')
const transport = await import('../src/client/plugin-transport.ts')

const t = (key: keyof typeof en, params?: Record<string, unknown>): string =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replace(`{${name}}`, String(value)), en[key] ?? key)

// useSyncExternalStore needs the same snapshot object on every read.
const snapshot = { status: 'ready' as const, value: { keeper: true, model: 'default' }, writable: true }
const config = {
  getSnapshot: () => snapshot,
  subscribe: () => () => {},
  set: vi.fn(async () => true),
  unset: vi.fn(async () => true),
}

let root: Root | undefined
let host: HTMLElement | undefined

async function render(openPluginPage?: () => void, close?: () => void): Promise<HTMLElement> {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  await act(async () => { root!.render(<ClaudeCodeSettings t={t as never} pluginConfig={config} openPluginPage={openPluginPage} {...(close === undefined ? {} : { close })} />) })
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
  return host
}

afterEach(() => {
  vi.mocked(transport.pluginWrite).mockClear()
  act(() => { root?.unmount() })
  host?.remove()
})

const rowsIn = (element: HTMLElement): string[] => [...element.querySelectorAll('[data-setting]')].map(node => node.getAttribute('data-setting')!)

describe('settings page layouts', () => {
  it('shows every declared setting once across the tabs', async () => {
    const page = await render()
    const seen: string[] = []
    for (const tab of SETTINGS_TABS) {
      await act(async () => { (page.querySelector(`#dshc-settings-tab-${tab}`) as HTMLElement).click() })
      seen.push(...rowsIn(page))
    }
    expect(seen.filter(key => !key.includes(':')).sort()).toEqual(SETTING_ROWS.map(row => row.key).sort())
    expect(seen.filter(key => key.startsWith('config:')).sort()).toEqual(['config:dshTools', 'config:executablePath', 'config:foregroundBashBackgroundMs', 'config:gatewayKeyFile', 'config:gatewayUrl', 'config:keeper', 'config:model'])
  })

  it('shows Claude\'s quota as one strip with the sign-in state in its label', async () => {
    const page = await render()
    const group = page.querySelector(`[data-group="${en.planUsage}"]`)!
    expect(group.querySelector('.dsh-claude-clean-label-meta')?.textContent).toBe(`${en.authSignedIn} · ${en.authMethodSubscription}`)
    expect([...group.querySelectorAll('[data-quota]')].map(node => node.getAttribute('data-quota'))).toEqual([en.planWindow_five_hour, en.planWindow_seven_day, 'Fable'])
    expect(group.querySelectorAll('.dsh-claude-clean-row')).toHaveLength(0)
  })

  it('says how to install Claude Code when the check does not find it', async () => {
    const read = vi.mocked(transport.pluginRead)
    const real = read.getMockImplementation()!
    read.mockImplementation(async (path: string, ...rest: unknown[]) => path.endsWith('/doctor')
      ? { ...doctor, executable: { status: 'missing', searched: ['claude'] }, version: { status: 'not-run' }, authentication: { status: 'not-run' }, handshake: 'not-run' }
      : (real as (...args: unknown[]) => Promise<unknown>)(path, ...rest))
    const page = await render()
    await act(async () => { (page.querySelector('#dshc-settings-tab-runtime') as HTMLElement).click() })
    expect(page.querySelector('[role=alert]')?.textContent).toContain('https://code.claude.com/docs/en/terminal-guide')
    read.mockImplementation(real)
  })

  it('closes the settings window and opens the page of the Host that updates the plugin, and shows no button without that page', async () => {
    const steps: string[] = []
    const open = (): void => { steps.push('open') }
    const button = async (page: HTMLElement): Promise<HTMLElement | undefined> => {
      await act(async () => { (page.querySelector('#dshc-settings-tab-runtime') as HTMLElement).click() })
      return [...page.querySelectorAll('button')].find(node => node.textContent === en.openPluginPage)
    }
    const page = await render(open, () => { steps.push('close') })
    const shown = await button(page)
    await act(async () => { shown!.click() })
    expect(steps).toEqual(['close', 'open'])
    act(() => { root!.unmount() })
    page.remove()
    expect(await button(await render())).toBeUndefined()
  })

  it('marks the rows that reload the plugin with the reload clock, not a description', async () => {
    const page = await render()
    await act(async () => { (page.querySelector('#dshc-settings-tab-runtime') as HTMLElement).click() })
    const reloading = [...page.querySelectorAll('[data-setting]')]
      .filter(node => node.querySelector('[data-effect]')?.getAttribute('aria-label') === en.effectReload)
      .map(node => node.getAttribute('data-setting'))
    expect(reloading).toEqual(['config:keeper'])
    expect(page.querySelectorAll('.dsh-claude-clean-desc')).toHaveLength(0)
  })

  it('reads the quota bars as progress bars', async () => {
    const page = await render()
    const bars = [...page.querySelectorAll('[data-group="' + en.planUsage + '"] [role=progressbar]')]
    expect(bars.map(bar => bar.getAttribute('aria-valuenow'))).toEqual(['4', '45', '0'])
    expect(bars.every(bar => (bar.getAttribute('aria-label') ?? '') !== '')).toBe(true)
  })
})

const tabRows = async (page: HTMLElement, tab: string): Promise<HTMLElement> => {
  await act(async () => { (page.querySelector(`#dshc-settings-tab-${tab}`) as HTMLElement).click() })
  return page
}
const row = (page: HTMLElement, key: string): HTMLElement => page.querySelector(`[data-setting="${key}"]`) as HTMLElement

describe('settings page states', () => {
  it('discards a text edit on Escape', async () => {
    const page = await tabRows(await render(), 'runtime')
    const input = row(page, 'worktreeBranchPrefix').querySelector('input')!
    await act(async () => {
      input.focus()
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, 'typo')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect(transport.pluginWrite).not.toHaveBeenCalled()
    expect(input.value).toBe('x')
  })

  it('marks a row that differs from its default and resets it', async () => {
    const page = await render()
    const changed = row(page, 'outputStyle')
    expect(changed.hasAttribute('data-modified')).toBe(true)
    expect(row(page, 'permissionSelector').hasAttribute('data-modified')).toBe(false)
    const reset = changed.querySelector(`button[aria-label^="${en.resetDefault}"]`) as HTMLElement
    await act(async () => { reset.click() })
    const outputStyle = view.settings.find(setting => setting.key === 'outputStyle')!
    expect(transport.pluginWrite).toHaveBeenCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { outputStyle: outputStyle.defaultValue } } })
  })

  it('marks only the rows that do not take effect at once, with a clock button a tap opens', async () => {
    const page = await render()
    const tagged = [...page.querySelectorAll('[data-setting]')].filter(node => node.querySelector('[data-effect]')).map(node => node.getAttribute('data-setting'))
    expect(tagged.sort()).toEqual(['config:foregroundBashBackgroundMs', 'config:model', 'modelPicker', 'outputStyle', 'permissionMode'])
    const clock = row(page, 'outputStyle').querySelector('[data-effect]')!
    expect(clock.tagName).toBe('BUTTON')
    expect(clock.getAttribute('aria-label')).toBe(en.effectNewSession)
    // jsdom has no ResizeObserver; the open bubble measures itself with one.
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    await act(async () => { (clock as HTMLElement).click() })
    expect(document.querySelector('[role=tooltip]')?.textContent).toBe(en.effectNewSession)
    await act(async () => { (clock as HTMLElement).click() })
    vi.unstubAllGlobals()
  })

  /** Let the first `failures.length` reads of the settings fail, one error each; returns how many reads came. */
  function failReads(...failures: Error[]): { count: () => number; restore: () => void } {
    const read = vi.mocked(transport.pluginRead)
    const real = read.getMockImplementation()!
    let count = 0
    read.mockImplementation(async (path: string, ...rest: unknown[]) => {
      if (path.endsWith('/settings/global')) {
        const failure = failures[count++]
        if (failure !== undefined) throw failure
      }
      return (real as (...args: unknown[]) => unknown)(path, ...rest)
    })
    return { count: () => count, restore: () => { read.mockImplementation(real) } }
  }
  const late = () => new transport.PluginRequestError('timeout', 'The plugin route did not answer inside its budget.')

  it('reads again after one read ran out of time, and shows no failure', async () => {
    const reads = failReads(late())
    const page = await render()
    expect(reads.count()).toBe(2)
    expect(page.querySelector('[role=alert]')).toBeNull()
    expect(row(page, 'permissionSelector')).not.toBeNull()
    reads.restore()
  })

  it('does not repeat a read that the Host refused', async () => {
    const reads = failReads(new transport.PluginRequestError('http', 'global settings are not valid JSON', 400))
    const page = await render()
    expect(reads.count()).toBe(1)
    expect(page.querySelector('[role=alert]')).not.toBeNull()
    reads.restore()
  })

  it('says that the settings failed to load when the second read fails too, and retries on a click', async () => {
    const reads = failReads(late(), late())
    const page = await render()
    const alert = page.querySelector('[data-group="' + en.groupPermissions + '"] [role=alert]')!
    expect(alert.textContent).toContain(`${en.loadFailed}: ${en.failureTimeout}`)
    expect(alert.textContent).not.toContain(en.globalSettingsError)
    await act(async () => { (alert.querySelector('button') as HTMLElement).click() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(row(page, 'permissionSelector')).not.toBeNull()
    reads.restore()
  })

  it('puts a refused write on its own row, in the reader\'s words', async () => {
    const page = await tabRows(await render(), 'runtime')
    vi.mocked(transport.pluginWrite).mockImplementationOnce(async () => { throw new transport.PluginRequestError('http', 'Invalid value for global setting maxProcesses', 400) })
    const input = row(page, 'maxProcesses').querySelector('input')!
    await act(async () => {
      input.focus()
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
      set.call(input, '99')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.blur() })
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    const alerts = [...page.querySelectorAll('[role=alert]')]
    expect(alerts).toHaveLength(1)
    expect(row(page, 'maxProcesses').querySelector('[role=alert]')?.textContent).toBe(`${en.saveFailed}: ${en.failureInvalid}`)
    expect(input.value).toBe('x')
  })

  it('names the shown value in the menu button', async () => {
    const page = await render()
    const pill = row(page, 'outputStyle').querySelector('button[aria-haspopup=menu]')!
    expect(pill.getAttribute('aria-label')).toContain(pill.textContent!.trim())
  })

  it('folds the DSH tools into one row that opens in place', async () => {
    const page = await tabRows(await render(), 'connections')
    const group = page.querySelector(`[data-group="${en.groupDshTools}"]`)!
    expect(group.querySelectorAll('[role=switch]')).toHaveLength(0)
    const drill = group.querySelector('button[aria-expanded]') as HTMLElement
    await act(async () => { drill.click() })
    expect(drill.getAttribute('aria-expanded')).toBe('true')
    expect(group.querySelectorAll('[role=switch]').length).toBeGreaterThan(0)
  })

  it('asks before it makes skipping permissions the default', async () => {
    const page = await render()
    const pill = row(page, 'permissionMode').querySelector('button[aria-haspopup=menu]') as HTMLElement
    await act(async () => { pill.click() })
    const item = [...document.querySelectorAll('[role=menuitem],[role=menuitemradio],[role=option]')].find(node => node.textContent?.trim() === en.permissionModeBypass) as HTMLElement
    await act(async () => { item.click() })
    expect(transport.pluginWrite).not.toHaveBeenCalled()
    const dialog = [...document.querySelectorAll('[role=dialog],[role=alertdialog]')].find(node => node.textContent?.includes(en.permissionBypassTitle)) as HTMLElement
    expect(dialog).toBeDefined()
    await act(async () => { (dialog.querySelector('input[type=checkbox],[role=checkbox]') as HTMLElement).click() })
    const confirm = [...dialog.querySelectorAll('button')].find(button => button.textContent?.trim() === en.permissionBypassConfirm) as HTMLElement
    await act(async () => { confirm.click() })
    expect(transport.pluginWrite).toHaveBeenCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { permissionMode: 'bypassPermissions' } } })
  })

  it('opens the Jira form in a sheet and connects on Enter', async () => {
    const jira = await import('../src/client/jira-api.ts')
    vi.mocked(jira.connectJira).mockResolvedValueOnce({ connected: true, siteUrl: 'https://x.atlassian.net', email: 'a@b.c' } as never)
    const page = await tabRows(await render(), 'connections')
    await act(async () => { (row(page, 'account:jira').querySelector('button[aria-haspopup=dialog]') as HTMLElement).click() })
    const sheet = [...document.querySelectorAll('[role=dialog]')].find(node => node.querySelector('input[type=password]')) as HTMLElement
    expect(sheet).toBeDefined()
    const fill = async (input: HTMLInputElement, text: string): Promise<void> => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }
    await fill(sheet.querySelector('input[type=url]')!, 'https://x.atlassian.net')
    await fill(sheet.querySelector('input[type=email]')!, 'a@b.c')
    const token = sheet.querySelector('input[type=password]') as HTMLInputElement
    await fill(token, 'secret')
    await act(async () => { token.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(jira.connectJira).toHaveBeenCalledTimes(1)
  })

  it('offers to read the phone notice again, and still takes an address, after a failed read', async () => {
    const phone = await import('../src/client/phone-notice-api.ts')
    vi.mocked(phone.loadPhoneNotice).mockRejectedValueOnce(new Error('offline'))
    const page = await tabRows(await render(), 'connections')
    const group = page.querySelector(`[data-group="${en.phoneNotices}"]`)!
    expect((row(page, 'phone:url').querySelector('input') as HTMLInputElement).disabled).toBe(false)
    vi.mocked(phone.loadPhoneNotice).mockResolvedValueOnce({ configured: true, host: 'ntfy.example', delayMs: 60_000, withTitle: false })
    const retry = [...group.querySelectorAll('[role=alert] button')].find(button => button.textContent === en.retry) as HTMLButtonElement
    await act(async () => { retry.click() })
    expect(group.textContent).toContain('ntfy.example')
    expect(group.querySelector('[role=alert]')).toBeNull()
  })

  it('saves a phone notice address, then shows its host only and what a test answered', async () => {
    const phone = await import('../src/client/phone-notice-api.ts')
    const page = await tabRows(await render(), 'connections')
    const input = row(page, 'phone:url').querySelector('input') as HTMLInputElement
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'https://ntfy.example/topic')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    expect(phone.savePhoneNotice).toHaveBeenCalledWith('https://ntfy.example/topic', 'en')
    const group = page.querySelector(`[data-group="${en.phoneNotices}"]`)!
    expect(group.textContent).toContain('ntfy.example')
    expect(input.value).toBe('')
    const test = [...group.querySelectorAll('button')].find(button => button.textContent === en.phoneTest)!
    await act(async () => { test.click() })
    expect(group.textContent).toContain('Test failed: HTTP 404')
  })

  it('picks the default model from the composer\'s list', async () => {
    const page = await render()
    const modelRow = row(page, 'config:model')
    expect(modelRow.hasAttribute('data-modified')).toBe(false)
    const pill = modelRow.querySelector('button[aria-haspopup=menu]') as HTMLElement
    expect(pill.textContent).toContain('Default (recommended)')
    await act(async () => { pill.click() })
    const item = [...document.querySelectorAll('[role=menuitem],[role=menuitemradio],[role=option]')].find(node => node.textContent?.trim() === 'Opus (1M context)') as HTMLElement
    await act(async () => { item.click() })
    expect(config.set).toHaveBeenCalledWith('model', 'opus[1m]')
  })

  it('leaves the permission selector to Claude Style while its control is on', async () => {
    document.body.setAttribute('data-dsh-claude-style', '')
    document.body.setAttribute('data-dsh-claude-permissions', '')
    try {
      const page = await render()
      const selector = row(page, 'permissionSelector')
      expect(selector.hasAttribute('data-disabled')).toBe(true)
      expect(selector.querySelector('.dsh-claude-clean-note')?.textContent).toBe(en.ownedByStyle)
    } finally {
      document.body.removeAttribute('data-dsh-claude-style')
      document.body.removeAttribute('data-dsh-claude-permissions')
    }
  })

  it('tags features still settling as Beta', async () => {
    const page = await tabRows(await render(), 'display')
    const tagged = [...page.querySelectorAll('[data-setting]')].filter(node => node.querySelector('.dsh-claude-clean-tag')).map(node => node.getAttribute('data-setting'))
    expect(tagged.sort()).toEqual(['awaySummary', 'awaySummaryRoute', 'dshToolCards', 'timelineProgress'])
  })

  it('saves the recap model that is chosen', async () => {
    const page = await tabRows(await render(), 'display')
    const go = [...row(page, 'awaySummaryRoute').querySelectorAll('button')].find(node => node.textContent?.trim() === en.optionRecapGo) as HTMLElement
    await act(async () => { go.click() })
    expect(transport.pluginWrite).toHaveBeenCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { awaySummaryRoute: 'opencode-go' } } })
  })

  it('locks the recap model while the recap is off', async () => {
    const recap = view.settings.find(setting => setting.key === 'awaySummary')!
    const on = recap.value
    recap.value = 'off'
    try {
      const locked = row(await tabRows(await render(), 'display'), 'awaySummaryRoute')
      expect(locked.hasAttribute('data-sub')).toBe(true)
      expect(locked.hasAttribute('data-disabled')).toBe(true)
      expect([...locked.querySelectorAll('button')].filter(node => node.textContent?.trim() === en.optionRecapGo).every(node => node.disabled)).toBe(true)
    } finally {
      recap.value = on
    }
  })

  it('keeps the custom quota thresholds visible but locked until Custom is chosen', async () => {
    const page = await tabRows(await render(), 'display')
    expect(row(page, 'quotaAlert').querySelectorAll('[role=radio], button').length).toBeGreaterThanOrEqual(4)
    for (const key of ['quotaAlertShort', 'quotaAlertLong']) {
      expect(row(page, key).hasAttribute('data-sub')).toBe(true)
      expect(row(page, key).hasAttribute('data-disabled')).toBe(true)
      expect(row(page, key).querySelector('.dsh-claude-clean-note')?.textContent).toBe(en.rowQuotaAlertCustomNote)
    }
  })

  it('marks segmented controls so the phone rule reaches their option buttons', async () => {
    // The phone rule targets `.dsh-claude-clean-seg>button`; DSH must keep the options as direct children.
    const page = await tabRows(await render(), 'display')
    const control = row(page, 'timelineProgress').querySelector('.dsh-claude-clean-seg')!
    expect([...control.children].filter(node => node.tagName === 'BUTTON')).toHaveLength(4)
  })

  it('widens path and URL fields on the element that carries the width', async () => {
    // DSH's Input puts className on a wrapper span and other props on the inner input,
    // so a width rule on the class must not depend on an attribute of the input.
    const page = await tabRows(await render(), 'connections')
    const wrapper = row(page, 'config:gatewayUrl').querySelector('input')!.parentElement!
    expect(wrapper.classList.contains('dsh-claude-clean-input-wide')).toBe(true)
  })

  it('opens the picker models in place and writes the chosen list in order', async () => {
    const page = await render()
    const pickerRow = row(page, 'modelPicker')
    expect(pickerRow.querySelector('.dsh-claude-clean-tag')?.textContent).toBe(en.beta)
    const drill = pickerRow.querySelector('.dsh-claude-clean-drill') as HTMLButtonElement
    expect(drill.getAttribute('aria-expanded')).toBe('false')
    // axe label-content-name-mismatch: the accessible name must contain the visible count.
    const visible = drill.textContent!.trim()
    expect(drill.getAttribute('aria-label')).toContain(visible)
    await act(async () => { drill.click() })
    const boxes = [...page.querySelectorAll('[data-list-option] input[type=checkbox]')] as HTMLInputElement[]
    expect(boxes.map(box => box.checked)).toEqual([true, true, false])
    await act(async () => { boxes[2]!.click() })
    expect(transport.pluginWrite).toHaveBeenLastCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { modelPicker: ['gw/model-x', 'claude-opus-5-5', 'claude-sonnet-5-5'] } } })
    await act(async () => { (pickerRow.querySelector('.dsh-claude-clean-reset') as HTMLButtonElement).click() })
    expect(transport.pluginWrite).toHaveBeenLastCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { modelPicker: [] } } })
  })

  it('keeps the picker checklist locked until every overlapping save answers', async () => {
    // Review of 5767a4a: one pendingKey slot was cleared by the first answer, so a
    // toggle during a later pending reset could send the old list and undo it.
    const page = await render()
    const pickerRow = row(page, 'modelPicker')
    await act(async () => { (pickerRow.querySelector('.dsh-claude-clean-drill') as HTMLButtonElement).click() })
    const resolvers: Array<() => void> = []
    vi.mocked(transport.pluginWrite).mockImplementation(() => new Promise(resolve => { resolvers.push(() => { resolve(view) }) }))
    try {
      const toggle = row(page, 'autoCompactEnabled').querySelector('[role=switch]') as HTMLElement
      await act(async () => { toggle.click() })
      await act(async () => { (pickerRow.querySelector('.dsh-claude-clean-reset') as HTMLButtonElement).click() })
      expect(resolvers).toHaveLength(2)
      await act(async () => { resolvers[0]!() })
      const boxes = [...page.querySelectorAll('[data-list-option] input[type=checkbox]')] as HTMLInputElement[]
      expect(boxes.every(box => box.disabled)).toBe(true)
      await act(async () => { resolvers[1]!() })
      expect(boxes.every(box => !box.disabled)).toBe(true)
    } finally {
      vi.mocked(transport.pluginWrite).mockImplementation(async () => view)
    }
  })

  it('sends off from the auto-compact switch', async () => {
    const page = await render()
    const toggle = row(page, 'autoCompactEnabled').querySelector('[role=switch]') as HTMLElement
    await act(async () => { toggle.click() })
    expect(transport.pluginWrite).toHaveBeenLastCalledWith(expect.stringMatching(/settings\/global$/), 'fast', undefined, { method: 'PATCH', json: { changes: { autoCompactEnabled: 'off' } } })
  })

  it('uses the text colours that axe measured at 4.5:1 or more', async () => {
    // axe color-contrast (2026-12-12): label-tertiary meta text gave 3.44:1 in light,
    // the info Tag's text on its own tint 2.81:1 light and 4.1:1 dark. This test pins the
    // CSS only; the ratios come from an axe color-contrast run on the page.
    await render()
    const css = document.head.querySelector('style[data-dsh-claude-settings-clean]')!.textContent!
    expect(css).toContain('-label-meta{flex:none;font-size:calc(12px * var(--dsh-claude-interface-font-scale,1));font-weight:400;letter-spacing:0;color:var(--dsw-alias-label-secondary)}')
    expect(css).toMatch(/-meter-text\{[^}]*color:var\(--dsw-alias-label-secondary\)/)
    expect(css).toContain('-tag.dsh-claude-clean-tag[data-tone]{color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 70%,var(--dsw-alias-label-primary))}')
  })

  it('has no prototype switch left', async () => {
    const page = await render()
    expect(page.querySelector('[data-settings-proto]')).toBeNull()
    expect(page.querySelector('.dsh-claude-clean-group-foot')).toBeNull()
  })
})
