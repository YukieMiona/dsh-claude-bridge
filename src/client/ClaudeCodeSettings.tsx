import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Button, Checkbox, IconChevronRightOutlineRegular, Input, Modal, RiskConfirmation } from '@deepseek-ai/dsh-client-ui-primitives'
import { CLAUDE_DOCTOR_PATH, CLAUDE_GLOBAL_SETTINGS_PATH, CLAUDE_UPDATE_CHECK_PATH, CLAUDE_UPDATE_PATH, CLAUDE_USAGE_PATH, DEFAULT_BRIDGED_DSH_TOOLS, DEFAULT_CLAUDE_PROSE_MODE, PHONE_NOTICE_DEFAULT_DELAY, PHONE_NOTICE_DELAYS, RESTART_FIELDS, isClaudeProseMode, type ClaudeProseMode, type PhoneNoticeDelay, type PhoneNoticeResult, type PhoneNoticeStatus } from '../constants.ts'
import { deletePhoneNotice, loadPhoneNotice, savePhoneNotice, setPhoneNotice, testPhoneNotice } from './phone-notice-api.ts'
import type { PlanUsageReport, PlanUsageWindow } from '../plan-usage.ts'
import { applyClaudeMarkdownTheme } from './markdown-theme.ts'
import { applyLinkedRepositoriesMode, linkedRepositoriesModeOf } from './linked-repositories-mode.ts'
import { applyDisplaySwitches } from './display-switches.ts'
import { setQuotaAlertSettings } from './quota-alert.ts'
import { setAwayRecapSetting } from './away-recap.ts'
import type { ClaudeCodeSettingsKey } from './locales.ts'
import { connectJira, disconnectJira, loadJiraStatus, type JiraStatus } from './jira-api.ts'
import { PluginRequestError, pluginRead, pluginWrite } from './plugin-transport.ts'
import { EFFECT_COPY, checkText, requestFailure, signInText, type RequestFailure, type SettingEffect } from './settings-status.ts'
import { SETTING_OPTION_COPY } from './settings-copy.ts'
import { useStyleOwnsPermissions } from './style-ownership.ts'
import { CleanControl, CleanEffect, CleanFailure, CleanMenu, CleanSegmented, CleanFootnote, CleanGroup, CleanMeter, CleanPage, CleanQuota, CleanRow, CleanSwitch, CleanTabs, CleanTextField, CleanValueRow } from './SettingsClean.tsx'
import { ROW_GROUP_TITLES, SETTING_ROWS, type RowGroup, type SettingRowSpec } from './settings-manifest.ts'

interface DoctorReport {
  executable: { status: 'found' | 'missing'; path?: string; searched: readonly string[] }
  version: { status: 'ok' | 'error' | 'not-run'; value?: string; message?: string }
  authentication: { status: 'signed-in' | 'signed-out' | 'unknown' | 'not-run'; method?: string; provider?: string; subscription?: string; message?: string }
  handshake: 'not-run' | 'ok' | 'error'
  initialization?: { status: 'failed'; message: string }
  limits: { idleTimeoutMs: number; maxProcesses: number }
  processes: { count: number; active: number }
}

export interface PluginUpdateStatus {
  currentVersion: string
  latestVersion?: string
  source: 'registry' | 'link' | 'unsupported' | 'unknown'
  state: 'current' | 'available' | 'linked' | 'unsupported' | 'unavailable' | 'error'
  canUpdate: boolean
  restartRequired: boolean
  message?: string
}

export function isPluginUpdateStatus(value: unknown): value is PluginUpdateStatus {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const status = value as Record<string, unknown>
  return typeof status.currentVersion === 'string'
    && (status.latestVersion === undefined || typeof status.latestVersion === 'string')
    && ['registry', 'link', 'unsupported', 'unknown'].includes(String(status.source))
    && ['current', 'available', 'linked', 'unsupported', 'unavailable', 'error'].includes(String(status.state))
    && typeof status.canUpdate === 'boolean'
    && typeof status.restartRequired === 'boolean'
    && (status.message === undefined || typeof status.message === 'string')
}

export interface GlobalSettingOption {
  value: string
  label: string
  source: 'built-in' | 'user' | 'configured'
}

export type GlobalSettingView = {
  key: string
  kind: 'select'
  value: string
  /** Absent from servers older than the modified marks. */
  defaultValue?: string
  options: readonly GlobalSettingOption[]
  effect: 'immediate' | 'new-session' | 'next-turn' | 'next-worktree' | 'restart'
} | {
  key: string
  kind: 'text'
  value: string
  defaultValue?: string
  maxLength: number
  effect: 'immediate' | 'new-session' | 'next-turn' | 'next-worktree' | 'restart'
} | {
  key: string
  kind: 'list'
  value: readonly string[]
  defaultValue?: readonly string[]
  options: readonly GlobalSettingOption[]
  effect: 'immediate' | 'new-session' | 'next-turn' | 'next-worktree' | 'restart'
}

interface GlobalSettingsView {
  settings: readonly GlobalSettingView[]
  models?: readonly { value: string; label: string }[]
}

export function isGlobalSettingsView(value: unknown): value is GlobalSettingsView {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const { settings, models } = value as { settings?: unknown; models?: unknown }
  if (models !== undefined && !(Array.isArray(models) && models.every(model => typeof model === 'object' && model !== null
    && typeof (model as Record<string, unknown>).value === 'string' && typeof (model as Record<string, unknown>).label === 'string'))) return false
  return Array.isArray(settings) && settings.every(setting => {
    if (typeof setting !== 'object' || setting === null || Array.isArray(setting)) return false
    const item = setting as Record<string, unknown>
    const strings = (list: unknown): boolean => Array.isArray(list) && list.every(entry => typeof entry === 'string')
    const list = item.kind === 'list'
    if (typeof item.key !== 'string'
      || (list ? !strings(item.value) : typeof item.value !== 'string')
      || (item.defaultValue !== undefined && (list ? !strings(item.defaultValue) : typeof item.defaultValue !== 'string'))
      || !['immediate', 'new-session', 'next-turn', 'next-worktree', 'restart'].includes(String(item.effect))) return false
    if (item.kind === 'text') return typeof item.maxLength === 'number' && item.maxLength > 0
    return (item.kind === 'select' || list)
      && Array.isArray(item.options)
      && item.options.every(option => typeof option === 'object' && option !== null
        && typeof (option as Record<string, unknown>).value === 'string'
        && typeof (option as Record<string, unknown>).label === 'string'
        && ['built-in', 'user', 'configured'].includes(String((option as Record<string, unknown>).source)))
  })
}


function value(status: string, detail?: string): string {
  return detail === undefined ? status : `${status} · ${detail}`
}


/** Fixed windows carry a translated label; server-named model buckets (e.g.
 *  'Fable') arrive with their own `label` and are shown verbatim. */
export const TRANSLATED_WINDOWS = new Set(['five_hour', 'seven_day', 'seven_day_opus', 'seven_day_sonnet'])


export function proseModeOf(settings: readonly GlobalSettingView[]): ClaudeProseMode {
  const value = settings.find(setting => setting.key === 'prose')?.value
  return isClaudeProseMode(value) ? value : DEFAULT_CLAUDE_PROSE_MODE
}

// The settings panel can finish a read or save while the boot GET is pending.
// Invalidate that GET without aborting a request shared with another reader.
let cancelBootRead: (() => void) | undefined

export function applyClientSettings(settings: readonly GlobalSettingView[]): void {
  cancelBootRead?.()
  applyClaudeMarkdownTheme(proseModeOf(settings))
  applyLinkedRepositoriesMode(linkedRepositoriesModeOf(settings))
  applyDisplaySwitches(settings)
  setQuotaAlertSettings(settings)
  setAwayRecapSetting(settings)
}

interface SessionReadiness {
  getSnapshot(): { readonly phase: string }
  subscribe(listener: () => void): () => void
}

/** The Host or the network was slow, so the same read can work a moment later. */
function ranOutOfTime(error: unknown): boolean {
  return error instanceof PluginRequestError && (error.reason === 'timeout' || error.reason === 'starved' || error.status === 504)
}

function readSettings(): Promise<unknown> {
  return pluginRead(CLAUDE_GLOBAL_SETTINGS_PATH, 'fast')
}

/** Retry a timed-out boot GET once, after the initial session traffic settles. */
export function startClientSettings(list: SessionReadiness | undefined): () => void {
  cancelBootRead?.()
  let stopWaiting: (() => void) | undefined
  function dispose(): void {
    if (cancelBootRead !== dispose) return
    cancelBootRead = undefined
    stopWaiting?.()
    stopWaiting = undefined
  }
  function retry(): void {
    if (cancelBootRead !== dispose || !stopWaiting) return
    stopWaiting()
    stopWaiting = undefined
    void read(false)
  }
  async function read(first: boolean): Promise<void> {
    let payload: unknown
    try {
      payload = await readSettings()
    } catch (error) {
      if (cancelBootRead !== dispose) return
      if (!first || !ranOutOfTime(error)) return dispose()
      // A timer can spend the only retry while the Host is still starting.
      if (list?.getSnapshot().phase === 'pending') {
        const whenReady = () => { if (list.getSnapshot().phase === 'ready') retry() }
        stopWaiting = list.subscribe(whenReady)
        whenReady()
      } else {
        const timer = setTimeout(retry, 1_000)
        stopWaiting = () => clearTimeout(timer)
      }
      return
    }
    if (cancelBootRead !== dispose) return
    if (isGlobalSettingsView(payload)) applyClientSettings(payload.settings)
    else dispose()
  }
  cancelBootRead = dispose
  void read(true)
  return dispose
}

export function settingOptionLabel(
  settingKey: string,
  option: GlobalSettingOption,
  t: ClaudeCodeSettingsInjected['t'],
): string {
  const key = SETTING_OPTION_COPY[`${settingKey}:${option.value}`]
  return key === undefined ? option.label : t(key)
}

export function isPlanUsageReport(value: unknown): value is PlanUsageReport {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const report = value as Record<string, unknown>
  return typeof report.available === 'boolean'
    && typeof report.fetchedAt === 'number'
    && Array.isArray(report.windows)
    && report.windows.every(entry => typeof entry === 'object' && entry !== null
      && typeof (entry as Record<string, unknown>).id === 'string')
}

export function durationLabel(milliseconds: number): string {
  const minutes = Math.max(0, Math.round(milliseconds / 60_000))
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return minutes % 60 === 0 ? `${hours}h` : `${hours}h ${minutes % 60}m`
  return `${Math.floor(hours / 24)}d`
}

export async function loadPlanUsage(refresh: boolean): Promise<PlanUsageReport> {
  const payload = refresh
    ? await pluginWrite(CLAUDE_USAGE_PATH, 'remote')
    : await pluginRead(CLAUDE_USAGE_PATH, 'git')
  if (!isPlanUsageReport(payload)) throw new Error('Invalid plan usage response')
  return payload
}

/** The plan usage report, loaded once and on demand; shared by both page layouts. */
export function usePlanUsage(load: (refresh: boolean) => Promise<PlanUsageReport>, enabled = true): {
  report: PlanUsageReport | undefined
  busy: boolean
  error: RequestFailure | undefined
  request: (refresh: boolean) => Promise<void>
} {
  const [report, setReport] = useState<PlanUsageReport>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<RequestFailure>()

  const request = useCallback(async (refresh: boolean) => {
    setBusy(true)
    setError(undefined)
    try {
      setReport(await load(refresh))
    } catch (cause) {
      setError(requestFailure(cause))
    } finally {
      setBusy(false)
    }
  }, [load])

  useEffect(() => { if (enabled) void request(false) }, [request, enabled])
  return { report, busy, error, request }
}


/** Claude's own usage windows. The gateway names other providers' windows
 *  `magpie:<provider>:<window>` (magpie.ts); Claude's model buckets there are
 *  `magpie:claude:…`, and the direct read uses fixed ids or `model:<name>`. */
export function isClaudeWindow(usageWindow: PlanUsageWindow): boolean {
  return !usageWindow.id.startsWith('magpie:') || usageWindow.id.startsWith('magpie:claude:')
}


/** The plugin's own config entry (`llm-claude` in the profile), edited through
 *  the Host's config forms. A change reloads the plugin (`applies: 'live'`). */
export interface PluginConfigValue {
  executablePath?: string
  model?: string
  foregroundBashBackgroundMs?: number
  dshTools?: string[]
  gatewayUrl?: string
  gatewayKeyFile?: string
  keeper?: boolean
}

/** The part of the Host's ConfigForm this page uses. */
export interface PluginConfigForm {
  getSnapshot(): { status: 'loading' | 'ready' | 'unavailable'; value: PluginConfigValue | undefined; writable?: boolean }
  subscribe(listener: () => void): () => void
  set(field: string, value: unknown): Promise<boolean>
  unset(field: string): Promise<boolean>
}

export interface ClaudeCodeSettingsInjected {
  t: (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>) => string
  /** Absent where the Host has no config forms (no settings service). */
  pluginConfig?: PluginConfigForm | undefined
}

/** Tabs name the thing the user looks at. */
export const SETTINGS_TABS = ['conversation', 'display', 'connections', 'runtime'] as const
export type SettingsTab = typeof SETTINGS_TABS[number]
const TAB_LABELS: Readonly<Record<SettingsTab, ClaudeCodeSettingsKey>> = {
  conversation: 'tabConversation',
  display: 'tabDisplay',
  connections: 'tabConnections',
  runtime: 'tabRuntime',
}

/** The schema's limit for a timer in milliseconds (setTimeout's maximum). */
const MAX_TIMER_MS = 2_147_483_647

const NO_CONFIG: ReturnType<PluginConfigForm['getSnapshot']> = { status: 'unavailable', value: undefined }
function usePluginConfig(form: PluginConfigForm | undefined): ReturnType<PluginConfigForm['getSnapshot']> {
  return useSyncExternalStore(
    form === undefined ? () => () => {} : listener => form.subscribe(listener),
    () => form?.getSnapshot() ?? NO_CONFIG,
    () => form?.getSnapshot() ?? NO_CONFIG,
  )
}

/** Schema defaults of config fields whose saved value can equal the default. */
const CONFIG_DEFAULTS: Partial<Record<keyof PluginConfigValue, unknown>> = { model: 'default', keeper: true }

export function ClaudeCodeSettings({ t, pluginConfig }: ClaudeCodeSettingsInjected) {
  const [tab, setTab] = useState<SettingsTab>('conversation')
  const [report, setReport] = useState<DoctorReport>()
  const [error, setError] = useState<RequestFailure>()
  const [busy, setBusy] = useState(false)
  const [updateStatus, setUpdateStatus] = useState<PluginUpdateStatus>()
  const [updateError, setUpdateError] = useState<RequestFailure>()
  const [updateBusy, setUpdateBusy] = useState<'check' | 'update'>()
  const [globalSettings, setGlobalSettings] = useState<GlobalSettingsView>()
  // Making 'skip permissions' the default for new sessions waits for the same risk confirmation as the composer menu.
  const [bypassPending, setBypassPending] = useState(false)
  const [bypassAcknowledged, setBypassAcknowledged] = useState(false)
  /** A failed read belongs to the page; a failed write belongs to its row. */
  const [globalSettingsError, setGlobalSettingsError] = useState<{ key: string | undefined; failure: RequestFailure }>()
  const [pendingKey, setPendingKey] = useState<string>()
  // Saves can overlap (a switch, then a reset): count them, so the first answer does not unlock a row whose own save is still pending.
  const inFlight = useRef(0)
  const [savesInFlight, setSavesInFlight] = useState(0)
  const [revision, setRevision] = useState(0)
  const [jiraStatus, setJiraStatus] = useState<JiraStatus>()
  const [jiraError, setJiraError] = useState<RequestFailure>()
  const [jiraBusy, setJiraBusy] = useState(false)
  const [jiraSite, setJiraSite] = useState('')
  const [jiraEmail, setJiraEmail] = useState('')
  const [jiraToken, setJiraToken] = useState('')
  const [jiraSheet, setJiraSheet] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [openList, setOpenList] = useState<string>()
  const [configError, setConfigError] = useState<keyof PluginConfigValue>()
  const usage = usePlanUsage(loadPlanUsage)
  const styleOwnsPermissions = useStyleOwnsPermissions()
  const config = usePluginConfig(pluginConfig)
  useEffect(() => {
    const controller = new AbortController()
    void loadJiraStatus(controller.signal).then(setJiraStatus, (reason: unknown) => {
      if (!controller.signal.aborted) setJiraError(requestFailure(reason))
    })
    return () => { controller.abort() }
  }, [])
  const connectJiraNow = async (): Promise<void> => {
    setJiraBusy(true)
    setJiraError(undefined)
    try {
      setJiraStatus(await connectJira({ siteUrl: jiraSite, email: jiraEmail, apiToken: jiraToken }))
      setJiraToken('')
      setJiraSheet(false)
    } catch (cause) {
      setJiraError(requestFailure(cause))
    } finally {
      setJiraBusy(false)
    }
  }
  const disconnectJiraNow = async (): Promise<void> => {
    setJiraBusy(true)
    setJiraError(undefined)
    try {
      await disconnectJira()
      setJiraStatus({ connected: false })
    } catch (cause) {
      setJiraError(requestFailure(cause))
    } finally {
      setJiraBusy(false)
    }
  }

  const refresh = useCallback(async () => {
    setBusy(true)
    setError(undefined)
    setReport(undefined)
    try {
      setReport(await pluginRead<DoctorReport>(CLAUDE_DOCTOR_PATH, 'git'))
    } catch (cause) {
      setError(requestFailure(cause))
    } finally {
      setBusy(false)
    }
  }, [])

  const requestGlobalSettings = useCallback(async (changes?: Record<string, string | readonly string[]>) => {
    const key = changes === undefined ? undefined : Object.keys(changes)[0]
    setPendingKey(key)
    inFlight.current += 1
    setSavesInFlight(inFlight.current)
    setGlobalSettingsError(undefined)
    try {
      const payload = changes === undefined
        ? await readSettings().catch(error => {
          if (ranOutOfTime(error)) return readSettings()
          throw error
        })
        : await pluginWrite(CLAUDE_GLOBAL_SETTINGS_PATH, 'fast', undefined, { method: 'PATCH', json: { changes } })
      if (!isGlobalSettingsView(payload)) throw new Error('Invalid global settings response')
      setGlobalSettings(payload)
      applyClientSettings(payload.settings)
    } catch (cause) {
      setGlobalSettingsError({ key, failure: requestFailure(cause) })
      // A refused text value goes back to the saved one.
      if (key !== undefined) setRevision(value => value + 1)
    } finally {
      inFlight.current -= 1
      setSavesInFlight(inFlight.current)
      if (inFlight.current === 0) setPendingKey(undefined)
    }
  }, [])
  useEffect(() => { void requestGlobalSettings() }, [requestGlobalSettings])
  useEffect(() => { void refresh() }, [refresh])

  const requestUpdate = useCallback(async (action: 'check' | 'update') => {
    setUpdateBusy(action)
    setUpdateError(undefined)
    try {
      const payload = action === 'check'
        ? await pluginRead(CLAUDE_UPDATE_CHECK_PATH, 'remote')
        : await pluginWrite(CLAUDE_UPDATE_PATH, 'remote')
      if (!isPluginUpdateStatus(payload)) throw new Error('Invalid update response')
      setUpdateStatus(payload)
    } catch (cause) {
      setUpdateError(requestFailure(cause))
    } finally {
      setUpdateBusy(undefined)
    }
  }, [])

  const setConfig = (field: keyof PluginConfigValue, next: unknown): void => {
    setConfigError(undefined)
    // An emptied field clears the override, so the schema default applies again.
    const write = next === '' || next === undefined ? pluginConfig?.unset(field) : pluginConfig?.set(field, next)
    void write?.then(accepted => { if (!accepted) setConfigError(field) }, () => { setConfigError(field) })
  }

  const failureText = (verb: ClaudeCodeSettingsKey, failure: RequestFailure): string => t('failureLine', { verb: t(verb), reason: t(failure.reason) })
  const effectFor = (effect: SettingEffect): string | undefined => effect === 'immediate' ? undefined : t(EFFECT_COPY[effect])
  const effectNode = (effect: SettingEffect): ReactNode => {
    const text = effectFor(effect)
    return text === undefined ? undefined : <CleanEffect text={text} />
  }
  const configEffect = (field: keyof PluginConfigValue): SettingEffect => RESTART_FIELDS.has(field) ? 'reload' : 'new-session'

  const signIn = report === undefined ? undefined : signInText(t, report.authentication)
  // The sign-in state rides in the quota label; the diagnostics group lists the rest.
  const statusRows = report === undefined ? [] : [
    [t('executable'), report.executable.status === 'found' ? report.executable.path ?? t('unknown') : `${checkText(t, 'missing')} · ${report.executable.searched.join(', ')}`],
    [t('version'), report.version.status === 'ok' && report.version.value !== undefined ? report.version.value : checkText(t, report.version.status)],
    [t('handshake'), checkText(t, report.handshake)],
    ...(report.initialization === undefined ? [] : [[t('initialization'), t('failed')]]),
    [t('processes'), t('processSummary', { total: report.processes.count, active: report.processes.active })],
  ]

  const settingByKey = new Map((globalSettings?.settings ?? []).map(setting => [setting.key, setting]))
  const changeSetting = (key: string, nextValue: string | readonly string[]): void => {
    if (key === 'permissionMode' && nextValue === 'bypassPermissions') { setBypassAcknowledged(false); setBypassPending(true); return }
    void requestGlobalSettings({ [key]: nextValue })
  }
  const closeBypass = (): void => { setBypassPending(false); setBypassAcknowledged(false) }
  /** A list setting (the picker's models): one row with a count, opened in
   *  place into a checklist, like the tool list. A new choice goes last. */
  const listRow = (spec: SettingRowSpec, setting: Extract<GlobalSettingView, { kind: 'list' }>, title: string, blocked: boolean): ReactNode => {
    const open = openList === spec.key
    const defaultValue = setting.defaultValue
    const modified = defaultValue !== undefined && JSON.stringify(setting.value) !== JSON.stringify(defaultValue)
    const failure = globalSettingsError?.key === spec.key ? globalSettingsError.failure : undefined
    // Each toggle builds on setting.value, so wait for any save in flight to answer.
    const busy = blocked || savesInFlight > 0
    const toggle = (model: string, on: boolean): void => {
      changeSetting(spec.key, on ? [...setting.value.filter(value => value !== model), model] : setting.value.filter(value => value !== model))
    }
    return (
      <Fragment key={spec.key}>
        <CleanRow
          rowKey={spec.key}
          title={title}
          badge={spec.beta === true ? t('beta') : undefined}
          effect={effectNode(setting.effect)}
          modified={modified}
          reset={defaultValue === undefined ? undefined : { label: t('resetDefault'), onReset: () => { changeSetting(spec.key, defaultValue) } }}
          disabled={blocked}
          controlKind={spec.control}
          failure={failure === undefined ? undefined : <span title={failure.detail}>{failureText('saveFailed', failure)}</span>}
          control={(
            <button type="button" className="dsh-claude-clean-drill" aria-label={`${title}: ${t('listCount', { on: setting.value.length })}`} aria-expanded={open} disabled={blocked} onClick={() => { setOpenList(open ? undefined : spec.key) }}>
              {t('listCount', { on: setting.value.length })}
              <IconChevronRightOutlineRegular />
            </button>
          )}
        />
        {open ? (
          <div className="dsh-claude-clean-rows" data-columns="">
            {setting.options.map(option => (
              <div key={option.value} className="dsh-claude-clean-row" data-dense="" data-list-option={option.value}>
                <Checkbox checked={setting.value.includes(option.value)} label={settingOptionLabel(spec.key, option, t)} disabled={busy} onChange={on => { toggle(option.value, on) }} />
              </div>
            ))}
          </div>
        ) : null}
      </Fragment>
    )
  }
  const groupSpecs = (group: RowGroup) => SETTING_ROWS.filter(spec => spec.group === group && settingByKey.has(spec.key))
  const settingRows = (group: RowGroup) => groupSpecs(group).map(spec => {
    const setting = settingByKey.get(spec.key)!
    const parent = spec.parent === undefined ? undefined : settingByKey.get(spec.parent)
    // Settings both plugins offer belong to Claude Style while its control is on.
    const styleOwned = spec.key === 'permissionSelector' && styleOwnsPermissions
    const blocked = styleOwned || (spec.disabledWhen !== undefined && parent !== undefined && typeof parent.value === 'string' && spec.disabledWhen.values.includes(parent.value))
    const title = t(spec.title)
    if (setting.kind === 'list') return listRow(spec, setting, title, blocked)
    const optionLabel = (optionValue: string): string => {
      const short = spec.optionLabels?.[optionValue]
      if (short !== undefined) return t(short)
      const option = setting.kind === 'select' ? setting.options.find(entry => entry.value === optionValue) : undefined
      return option === undefined ? optionValue : settingOptionLabel(setting.key, option, t)
    }
    const modified = setting.defaultValue !== undefined && setting.value !== setting.defaultValue
    const failure = globalSettingsError?.key === spec.key ? globalSettingsError.failure : undefined
    return (
      <CleanRow
        key={spec.key}
        rowKey={spec.key}
        title={title}
        badge={spec.beta === true ? t('beta') : undefined}
        effect={effectNode(setting.effect)}
        modified={modified}
        reset={setting.defaultValue === undefined ? undefined : { label: t('resetDefault'), onReset: () => { changeSetting(spec.key, setting.defaultValue!) } }}
        note={styleOwned ? t('ownedByStyle') : blocked && spec.disabledWhen?.note !== undefined ? t(spec.disabledWhen.note) : undefined}
        sub={spec.parent !== undefined}
        disabled={blocked}
        controlKind={spec.control}
        failure={failure === undefined ? undefined : <span title={failure.detail}>{failureText('saveFailed', failure)}</span>}
        control={<CleanControl spec={spec} setting={setting} label={title} disabled={blocked || pendingKey === spec.key} revision={revision} optionLabel={optionLabel} onChange={nextValue => { changeSetting(spec.key, nextValue) }} />}
      />
    )
  })
  const loadFailure = globalSettingsError !== undefined && globalSettingsError.key === undefined ? globalSettingsError.failure : undefined
  const settingsGroup = (group: RowGroup, extra?: ReactNode) => (
    <CleanGroup label={t(ROW_GROUP_TITLES[group])}>
      {globalSettings === undefined
        ? loadFailure === undefined
          ? <CleanRow title={t('globalSettingsLoading')} />
          : <CleanFailure text={failureText('loadFailed', loadFailure)} detail={loadFailure.detail} action={{ label: t('retry'), onClick: () => { void requestGlobalSettings() } }} />
        : settingRows(group)}
      {extra}
    </CleanGroup>
  )

  const configValue = config.value
  const configReady = config.status === 'ready' && configValue !== undefined
  const configDisabled = !configReady || config.writable === false
  const configNotice = config.status === 'unavailable'
    ? <CleanRow title={t('configUnavailable')} />
    : config.writable === false ? <CleanRow title={t('configReadOnly')} /> : null
  const configFailure = (fields: readonly (keyof PluginConfigValue)[]): ReactNode =>
    configError !== undefined && fields.includes(configError) ? <CleanFailure text={t('failureLine', { verb: t('saveFailed'), reason: t('failureServer') })} /> : null
  const configReset = (field: keyof PluginConfigValue) => ({ label: t('resetDefault'), onReset: () => { setConfig(field, undefined) } })
  const tools = configValue?.dshTools ?? [...DEFAULT_BRIDGED_DSH_TOOLS]
  // Writes queue in order but the snapshot changes only once the Host accepts
  // one, so a second toggle builds on the list the first one asked for.
  const pendingTools = useRef<readonly string[] | undefined>(undefined)
  useEffect(() => { pendingTools.current = undefined }, [configValue?.dshTools])
  const toggleTool = (name: string, on: boolean): void => {
    const base = pendingTools.current ?? tools
    const next = on ? [...base.filter(entry => entry !== name), name] : base.filter(entry => entry !== name)
    pendingTools.current = next
    setConfig('dshTools', next)
  }
  const toolNames = [...new Set([...DEFAULT_BRIDGED_DSH_TOOLS, ...tools])]
  const toolLabel = (name: string): string => {
    const key = `dshTool_${name}` as ClaudeCodeSettingsKey
    const text = t(key)
    return text === key ? name : text
  }
  const toolsModified = configValue?.dshTools !== undefined
    && (configValue.dshTools.length !== DEFAULT_BRIDGED_DSH_TOOLS.length || !DEFAULT_BRIDGED_DSH_TOOLS.every(name => configValue.dshTools!.includes(name)))
  const bashMinutes = configValue?.foregroundBashBackgroundMs === undefined ? '' : String(Math.round(configValue.foregroundBashBackgroundMs / 60_000))

  const configRows = (fields: readonly (keyof PluginConfigValue)[], rows: ReactNode): ReactNode => <>{configNotice ?? rows}{configFailure(fields)}</>
  const configRow = (field: keyof PluginConfigValue, title: string, control: ReactNode): ReactNode => (
    <CleanRow
      title={title}
      rowKey={`config:${field}`}
      effect={effectNode(configEffect(field))}
      modified={configValue?.[field] !== undefined && configValue[field] !== CONFIG_DEFAULTS[field]}
      reset={configReset(field)}
      disabled={configDisabled}
      control={control}
    />
  )
  // The composer picker's rows; a saved value the list lacks stays choosable.
  const modelValue = configValue?.model ?? 'default'
  const modelOptions = globalSettings?.models ?? [{ value: 'default', label: 'default' }]
  const modelChoices = modelOptions.some(option => option.value === modelValue) ? modelOptions : [...modelOptions, { value: modelValue, label: modelValue }]
  const modelRow = configRow('model', t('configModel'), <CleanMenu value={modelValue} options={modelChoices} label={t('configModel')} disabled={configDisabled} onChange={next => { setConfig('model', next) }} />)
  const bashRow = configRow('foregroundBashBackgroundMs', t('configBashBackground'), <CleanTextField numeric value={bashMinutes} label={t('configBashBackground')} disabled={configDisabled} onCommit={next => {
    if (next.trim() === '') { setConfig('foregroundBashBackgroundMs', ''); return true }
    const minutes = Number(next.trim())
    if (!Number.isFinite(minutes) || minutes < 0) return false
    setConfig('foregroundBashBackgroundMs', Math.min(MAX_TIMER_MS, Math.round(minutes * 60_000)))
    return true
  }} />)
  const keeperRow = configRow('keeper', t('configKeeper'), <CleanSwitch checked={configValue?.keeper !== false} label={t('configKeeper')} disabled={configDisabled} onChange={on => { setConfig('keeper', on) }} />)
  const executableRow = configRow('executablePath', t('configExecutablePath'), <CleanTextField wide value={configValue?.executablePath ?? ''} label={t('configExecutablePath')} placeholder={t('configExecutableAuto')} disabled={configDisabled} onCommit={next => { setConfig('executablePath', next.trim()) }} />)

  const conversation = (
    <>
      {settingsGroup('permissions')}
      {settingsGroup('sessionDefaults', configRows(['model', 'foregroundBashBackgroundMs'], <>{modelRow}{bashRow}</>))}
      <CleanFootnote>{t('securityBody')}</CleanFootnote>
    </>
  )

  const display = <>{settingsGroup('output')}{settingsGroup('conversationView')}{settingsGroup('quotaAlerts')}</>

  const toolSwitches = (
    <div className="dsh-claude-clean-rows" data-columns="">
      {toolNames.map(name => (
        <CleanRow
          key={name}
          dense
          title={toolLabel(name)}
          control={<CleanSwitch checked={tools.includes(name)} label={toolLabel(name)} disabled={configDisabled} onChange={on => { toggleTool(name, on) }} />}
        />
      ))}
    </div>
  )
  const toolsOn = toolNames.filter(name => tools.includes(name)).length
  const toolsSummary = t('toolsSummary', { on: toolsOn, total: toolNames.length })
  // The tool list folds into one row and opens in place.
  const toolsGroup = (
    <CleanGroup label={t('groupDshTools')}>
      {configNotice ?? <>
        <CleanRow
          rowKey="config:dshTools"
          title={toolsSummary}
          badge={t('beta')}
          effect={effectNode(configEffect('dshTools'))}
          modified={toolsModified}
          reset={configReset('dshTools')}
          control={(
            <button
              type="button"
              className="dsh-claude-clean-drill"
              aria-label={`${t('toolsManage')}: ${t('groupDshTools')}`}
              aria-expanded={toolsOpen}
              onClick={() => { setToolsOpen(open => !open) }}
            >
              {t('toolsManage')}
              <IconChevronRightOutlineRegular />
            </button>
          )}
        />
        {toolsOpen ? toolSwitches : null}
      </>}
      {configFailure(['dshTools'])}
    </CleanGroup>
  )

  const jiraConnectedNow = jiraStatus?.connected === true
  const jiraReady = !jiraBusy && jiraSite.trim() !== '' && jiraEmail.trim() !== '' && jiraToken.trim() !== ''
  // A form in a sheet: label above a full-width field.
  const jiraField = (label: string, input: ReactNode): ReactNode => <label className="dsh-claude-clean-field"><span className="dsh-claude-clean-field-label">{label}</span>{input}</label>
  const jiraFields = (
    <>
      {jiraField(t('jiraSite'), <Input className="dsh-claude-clean-field-input" type="url" aria-label={t('jiraSite')} value={jiraSite} placeholder={t('jiraSitePlaceholder')} disabled={jiraBusy} data-modal-autofocus="" onChange={event => { setJiraSite(event.currentTarget.value) }} />)}
      {jiraField(t('jiraEmail'), <Input className="dsh-claude-clean-field-input" type="email" aria-label={t('jiraEmail')} value={jiraEmail} disabled={jiraBusy} onChange={event => { setJiraEmail(event.currentTarget.value) }} />)}
      {jiraField(t('jiraToken'), <Input className="dsh-claude-clean-field-input" type="password" autoComplete="off" aria-label={t('jiraToken')} value={jiraToken} disabled={jiraBusy} onChange={event => { setJiraToken(event.currentTarget.value) }} onKeyDown={event => { if (event.key === 'Enter' && jiraReady) void connectJiraNow() }} />)}
    </>
  )
  const jiraOpenToken = <Button size="sm" variant="ghost" onClick={() => { window.open('https://id.atlassian.com/manage-profile/security/api-tokens', '_blank', 'noopener,noreferrer') }}>{t('jiraTokenOpen')}</Button>
  const jiraConnectButton = <Button size="sm" variant="primary" disabled={!jiraReady} onClick={() => { void connectJiraNow() }}>{jiraBusy ? t('jiraConnecting') : t('jiraConnect')}</Button>
  const jiraFailure = jiraError === undefined ? null : <CleanFailure text={failureText('jiraError', jiraError)} detail={jiraError.detail} />
  const jiraGroup = (
    <CleanGroup
      label={t('jiraTitle')}
      aside={jiraConnectedNow ? <Button size="sm" variant="outline" disabled={jiraBusy} onClick={() => { void disconnectJiraNow() }}>{t('jiraDisconnect')}</Button> : undefined}
    >
      {jiraStatus === undefined && jiraError === undefined ? <CleanRow title={t('jiraLoading')} /> : null}
      {jiraConnectedNow
        ? <CleanValueRow label={t('jiraConnected')} value={`${jiraStatus.siteUrl} · ${jiraStatus.displayName ?? jiraStatus.email}`} />
        : jiraStatus === undefined ? null
          // The sign-in form opens in a sheet.
          : <CleanRow rowKey="account:jira" title={t('jiraNotConnected')} control={<Button size="sm" variant="outline" aria-haspopup="dialog" onClick={() => { setJiraSheet(true) }}>{t('jiraConnect')}</Button>} />}
      {jiraSheet ? null : jiraFailure}
      <Modal open={jiraSheet} onClose={() => { setJiraSheet(false) }} title={t('jiraTitle')} closeLabel={t('close')} footer={<>{jiraOpenToken}{jiraConnectButton}</>}>
          <div className="dsh-claude-clean dsh-claude-clean-sheet">
            {jiraFields}
            {jiraFailure}
          </div>
        </Modal>
    </CleanGroup>
  )

  const connections = (
    <>
      {toolsGroup}
      <CleanGroup label={t('groupGateway')}>
        {configRows(['gatewayUrl', 'gatewayKeyFile'], <>
          <CleanRow title={t('configGatewayUrl')} rowKey="config:gatewayUrl" effect={effectNode(configEffect('gatewayUrl'))} modified={configValue?.gatewayUrl !== undefined} reset={configReset('gatewayUrl')} disabled={configDisabled} control={<CleanTextField wide value={configValue?.gatewayUrl ?? ''} label={t('configGatewayUrl')} placeholder="http://127.0.0.1:3425" disabled={configDisabled} onCommit={next => { setConfig('gatewayUrl', next.trim()) }} />} />
          <CleanRow title={t('configGatewayKeyFile')} rowKey="config:gatewayKeyFile" effect={effectNode(configEffect('gatewayKeyFile'))} modified={configValue?.gatewayKeyFile !== undefined} reset={configReset('gatewayKeyFile')} disabled={configDisabled} control={<CleanTextField wide value={configValue?.gatewayKeyFile ?? ''} label={t('configGatewayKeyFile')} disabled={configDisabled} onCommit={next => { setConfig('gatewayKeyFile', next.trim()) }} />} />
        </>)}
      </CleanGroup>
      <CleanUsageGroup t={t} usage={usage} part="other" account={undefined} />
      {jiraGroup}
      <PhoneNoticeGroup t={t} />
    </>
  )

  // Settings first, then the read-only status of what runs.
  const runtime = (
    <>
      {settingsGroup('processes', configRows(['keeper'], keeperRow))}
      {settingsGroup('program', configRows(['executablePath'], executableRow))}
      <CleanGroup label={t('diagnostics')} aside={<Button size="sm" variant="outline" disabled={busy} onClick={() => { void refresh() }}>{busy ? t('refreshing') : t('doctor')}</Button>}>
        {statusRows.length === 0 && error === undefined ? <CleanRow title={t('diagnosticsLoading')} /> : statusRows.map(([label, rowValue]) => <CleanValueRow key={label} label={label!} value={rowValue} />)}
        {report?.executable.status !== 'missing' ? null : <CleanFailure text={configValue?.executablePath ? t('claudePathHelp', { path: configValue.executablePath }) : t('claudeMissingHelp')} />}
        {error === undefined ? null : <CleanFailure text={failureText('error', error)} detail={error.detail} action={{ label: t('retry'), onClick: () => { void refresh() } }} />}
      </CleanGroup>
      <CleanGroup
        label={t('pluginUpdate')}
        aside={<>
          <Button size="sm" variant="outline" disabled={updateBusy !== undefined} onClick={() => { void requestUpdate('check') }}>{updateBusy === 'check' ? t('checkingUpdates') : t('checkUpdates')}</Button>
          {updateStatus?.canUpdate === true ? <Button size="sm" variant="primary" disabled={updateBusy !== undefined} onClick={() => { void requestUpdate('update') }}>{updateBusy === 'update' ? t('updatingPlugin') : t('updatePlugin')}</Button> : null}
        </>}
      >
        {updateStatus === undefined ? <CleanRow title={t('updateNotChecked')} /> : <>
          <CleanValueRow label={t('installedVersion')} value={updateStatus.currentVersion} />
          <CleanValueRow label={t('installSource')} value={t(`updateSource_${updateStatus.source}`)} />
          <CleanValueRow label={t('updateStatus')} value={t(`updateState_${updateStatus.state}`)} />
          {updateStatus.latestVersion === undefined ? null : <CleanValueRow label={t('latestVersion')} value={updateStatus.latestVersion} />}
        </>}
        {updateStatus?.message === undefined ? null : <CleanRow title={updateStatus.message} />}
        {updateStatus?.restartRequired !== true ? null : <CleanRow title={t('restartRequired')} />}
        {updateError === undefined ? null : <CleanFailure text={failureText('updateError', updateError)} detail={updateError.detail} />}
      </CleanGroup>
    </>
  )

  const panels: Readonly<Record<SettingsTab, ReactNode>> = { conversation, display, connections, runtime }
  const tabs = SETTINGS_TABS.map(value => ({ value, label: t(TAB_LABELS[value]) })) as [{ value: SettingsTab; label: string }, ...{ value: SettingsTab; label: string }[]]
  return (
    <div data-settings-tab={tab}>
      <CleanPage title={t('title')}>
        {/* Sign-in and Claude's own quota stay above the tabs. */}
        <CleanUsageGroup t={t} usage={usage} part="claude" account={signIn} />
        <CleanTabs tabs={tabs} value={tab} label={t('title')} onChange={setTab} />
        <div id={`dshc-settings-panel-${tab}`} className="dsh-claude-clean-panel" role="tabpanel" aria-labelledby={`dshc-settings-tab-${tab}`}>
          {panels[tab]}
        </div>
      </CleanPage>
      <RiskConfirmation
        open={bypassPending}
        title={t('permissionBypassTitle')}
        description={t('permissionBypassDescription')}
        acknowledgeLabel={t('permissionBypassAcknowledge')}
        cancelLabel={t('permissionBypassCancel')}
        closeLabel={t('permissionBypassClose')}
        confirmLabel={t('permissionBypassConfirm')}
        acknowledged={bypassAcknowledged}
        disabled={pendingKey !== undefined}
        onAcknowledgedChange={setBypassAcknowledged}
        onCancel={closeBypass}
        onConfirm={() => {
          if (!bypassAcknowledged) return
          closeBypass()
          void requestGlobalSettings({ permissionMode: 'bypassPermissions' })
        }}
      />
    </div>
  )
}

const PHONE_DELAY_LABELS: Readonly<Record<PhoneNoticeDelay, ClaudeCodeSettingsKey>> = {
  0: 'phoneDelayNow',
  30000: 'phoneDelayHalfMinute',
  60000: 'phoneDelayMinute',
  300000: 'phoneDelayFiveMinutes',
}

/** The webhook for phone notices. The page never gets the saved address back,
 *  only its host, so the field is empty once it is saved. */
function PhoneNoticeGroup({ t }: { t: ClaudeCodeSettingsInjected['t'] }) {
  const [status, setStatus] = useState<PhoneNoticeStatus>()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [result, setResult] = useState<PhoneNoticeResult>()
  const fail = (cause: unknown): void => {
    const code = cause instanceof PluginRequestError ? cause.code : undefined
    setFailure(code === 'bad-url' ? t('phoneBadUrl') : code === 'long-url' ? t('phoneLongUrl') : t(requestFailure(cause).reason))
  }
  useEffect(() => {
    const controller = new AbortController()
    void loadPhoneNotice(controller.signal).then(setStatus, (cause: unknown) => {
      if (!controller.signal.aborted) fail(cause)
    })
    return () => { controller.abort() }
  }, [])
  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setFailure(undefined)
    setResult(undefined)
    try {
      await action()
    } catch (cause) {
      fail(cause)
    } finally {
      setBusy(false)
    }
  }
  const save = (): void => {
    if (url.trim() === '' || busy) return
    void run(async () => {
      setStatus(await savePhoneNotice(url.trim(), t('phoneNoticeLanguage')))
      setUrl('')
    })
  }
  const configured = status?.configured === true
  return (
    <CleanGroup
      label={t('phoneNotices')}
      aside={configured ? <>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { void run(async () => { setResult(await testPhoneNotice()) }) }}>{t('phoneTest')}</Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => { void run(async () => { setStatus(await deletePhoneNotice()) }) }}>{t('phoneDelete')}</Button>
      </> : undefined}
    >
      {configured ? <CleanValueRow label={t('phoneSendsTo')} value={status.host} /> : null}
      <CleanRow
        rowKey="phone:url"
        title={t('phoneUrl')}
        control={<>
          <Input className="dsh-claude-clean-input dsh-claude-clean-input-wide" type="url" autoComplete="off" aria-label={t('phoneUrl')} value={url} placeholder="https://ntfy.sh/…" disabled={busy} onChange={event => { setUrl(event.currentTarget.value) }} onKeyDown={event => { if (event.key === 'Enter') save() }} />
          <Button size="sm" variant="outline" disabled={busy || url.trim() === ''} onClick={save}>{t('phoneSave')}</Button>
        </>}
      />
      <CleanRow
        rowKey="phone:title"
        title={t('phoneWithTitle')}
        disabled={!configured}
        control={<CleanSwitch checked={status?.withTitle === true} label={t('phoneWithTitle')} disabled={busy || !configured} onChange={on => { void run(async () => { setStatus(await setPhoneNotice({ withTitle: on })) }) }} />}
      />
      <CleanRow
        rowKey="phone:delay"
        controlKind="segmented"
        title={t('phoneDelay')}
        disabled={!configured}
        control={<CleanSegmented
          value={String(status?.delayMs ?? PHONE_NOTICE_DEFAULT_DELAY)}
          options={PHONE_NOTICE_DELAYS.map(delay => ({ value: String(delay), label: t(PHONE_DELAY_LABELS[delay]) }))}
          label={t('phoneDelay')}
          disabled={busy || !configured}
          onChange={next => { void run(async () => { setStatus(await setPhoneNotice({ delayMs: Number(next) as PhoneNoticeDelay })) }) }}
        />}
      />
      {result === undefined ? null : result.ok
        ? <CleanRow title={t('phoneTestSent', { detail: result.detail })} />
        : <CleanFailure text={t('phoneTestFailed', { detail: result.detail })} />}
      {failure === undefined ? null : (
        <CleanFailure
          text={failure}
          action={status === undefined ? { label: t('retry'), onClick: () => { void run(async () => { setStatus(await loadPhoneNotice()) }) } } : undefined}
        />
      )}
    </CleanGroup>
  )
}

/** Plan usage on the clean page. `claude`: first on the page, the sign-in
 *  state and Claude's own windows, refresh in the label. `other`: the
 *  gateway's windows, after the settings; nothing when there are none. */
function CleanUsageGroup({ t, usage, part, account }: {
  t: ClaudeCodeSettingsInjected['t']
  usage: ReturnType<typeof usePlanUsage>
  part: 'claude' | 'other'
  account: string | undefined
}) {
  const { report, busy, error, request } = usage
  const now = Date.now()
  const windows = (report?.windows ?? []).filter(usageWindow => isClaudeWindow(usageWindow) === (part === 'claude'))
  if (part === 'other' && windows.length === 0) return null
  const windowView = (usageWindow: PlanUsageWindow) => {
    const resetsIn = usageWindow.resetsAt === undefined ? undefined : Date.parse(usageWindow.resetsAt)
    const used = usageWindow.utilization
    const text = (used === undefined ? '—' : t('planUsageUsed', { percent: Math.round(used) }))
      + (resetsIn === undefined || !Number.isFinite(resetsIn) ? '' : ` · ${t('planUsageResets', { age: durationLabel(resetsIn - now) })}`)
    const label = usageWindow.label ?? (TRANSLATED_WINDOWS.has(usageWindow.id) ? t(`planWindow_${usageWindow.id}` as ClaudeCodeSettingsKey) : usageWindow.id)
    return { id: usageWindow.id, label, used, text }
  }
  if (part === 'other') {
    return <CleanGroup label={t('planUsageOther')}>{windows.map(windowView).map(view => <CleanValueRow key={view.id} label={view.label} value={<CleanMeter label={view.label} used={view.used} text={view.text} />} />)}</CleanGroup>
  }
  // Claude's own windows sit side by side in one strip, and the sign-in state
  // rides in the label, so the first screen keeps room for settings.
  const rows = <div className="dsh-claude-clean-quota">{windows.map(windowView).map(view => <CleanQuota key={view.id} label={view.label} used={view.used} text={view.text} />)}</div>
  return (
    <CleanGroup
      label={t('planUsage')}
      meta={account}
      aside={<Button size="sm" variant="outline" disabled={busy} onClick={() => { void request(true) }}>{busy ? t('planUsageRefreshing') : t('planUsageRefresh')}</Button>}
    >
      {report === undefined
        ? <CleanRow title={busy ? t('planUsageLoading') : t('planUsageNever')} />
        : windows.length === 0
          ? <CleanRow title={report.fetchedAt === 0 ? t('planUsageNever') : t('planUsageUnavailable')} />
          : rows}
      {error === undefined ? null : <CleanFailure text={`${t('planUsageError')}: ${error.detail}`} />}
    </CleanGroup>
  )
}
