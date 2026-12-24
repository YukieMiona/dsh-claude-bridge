import { randomUUID } from 'node:crypto'
import { CLAUDE_PERMISSION_MODES, CLAUDE_PERMISSION_SELECTORS, DEFAULT_CLAUDE_PERMISSION_SELECTOR, isClaudePermissionMode, isClaudePermissionSelector, type ClaudePermissionMode, type ClaudePermissionSelector } from './permission-mode.ts'
import { homedir } from 'node:os'
import { chmod, mkdir, opendir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, extname, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { DEFAULT_TIMELINE_PROGRESS, TIMELINE_PROGRESS_MODES, isTimelineProgressMode } from './timeline-sync.ts'
import {
  CLAUDE_GLOBAL_SETTINGS_PATH,
  CLAUDE_RENDER_MODES,
  CLAUDE_PROSE_MODES,
  CLAUDE_LINKED_REPOSITORIES_MODES,
  DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE,
  DEFAULT_CLAUDE_PROSE_MODE,
  DEFAULT_CLAUDE_RENDER_MODE,
  RECAP_ROUTE_CHOICES,
  isClaudeLinkedRepositoriesMode,
  isClaudeProseMode,
  isClaudeRenderMode,
  type ClaudeLinkedRepositoriesMode,
  type ClaudeRenderMode,
} from './constants.ts'
import { registerPluginRoute, type PluginRouteIo } from './http.ts'

const MAX_SETTINGS_BYTES = 256 * 1024
const MAX_REQUEST_BYTES = 8 * 1024
const MAX_STYLE_BYTES = 64 * 1024
const MAX_STYLE_FILES = 256
const BUILTIN_OUTPUT_STYLES = ['Default', 'Proactive', 'Concise', 'Explanatory', 'Learning'] as const
const STYLE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._()\[\]-]{0,127}$/u
const DEFAULT_WORKTREE_BRANCH_PREFIX = 'claude'
const MAX_BRANCH_PREFIX_CHARS = 128
const MAX_PROCESSES_LIMIT = 16
const MAX_IDLE_TIMEOUT_MINUTES = 24 * 60
const DEFAULT_LIMITS: SupervisorLimits = { maxProcesses: 4, idleTimeoutMs: 30 * 60_000 }

type JsonObject = Record<string, unknown>
export type GlobalSettingEffect = 'immediate' | 'new-session' | 'next-turn' | 'next-worktree' | 'restart'

export interface GlobalSettingOption {
  value: string
  label: string
  source: 'built-in' | 'user' | 'configured'
}

export type GlobalSettingView = {
  key: string
  kind: 'select'
  value: string
  /** The value an empty settings document gives; the page marks rows that differ. */
  defaultValue: string
  options: readonly GlobalSettingOption[]
  effect: GlobalSettingEffect
} | {
  key: string
  kind: 'text'
  value: string
  defaultValue: string
  maxLength: number
  effect: GlobalSettingEffect
} | {
  key: string
  kind: 'list'
  /** The chosen options, in order. */
  value: readonly string[]
  defaultValue: readonly string[]
  options: readonly GlobalSettingOption[]
  effect: GlobalSettingEffect
}

/** A model the CLI can be given: its own spelling and its label. */
export interface CliModelChoice {
  value: string
  label: string
}

export interface GlobalSettingsView {
  settings: readonly GlobalSettingView[]
  /** Choices for the plugin's default model: the rows the composer picker lists. */
  models?: readonly { value: string; label: string }[]
}

interface GlobalSettingsPaths {
  settingsFile: string
  outputStylesDir: string
  pluginSettingsFile: string
}

/** Effective supervisor limits: the plugin config values unless overridden in Settings. */
export interface SupervisorLimits {
  maxProcesses: number
  idleTimeoutMs: number
}

export interface GlobalSettingsDependencies {
  paths?: Partial<GlobalSettingsPaths>
  /** Limits from the plugin config, shown when Settings holds no override. */
  defaultLimits?: SupervisorLimits
  /** Invoked after a successful update so live runtime state can follow. */
  onUpdated?: () => void | Promise<void>
  /** The default-model choices sent with every answer. */
  models?: () => readonly { value: string; label: string }[]
  /** The CLI's spellings of the models it lists, for the model-picker and fallback rows. */
  cliModels?: () => readonly CliModelChoice[]
}

/** What option lists may read besides the files on disk. */
interface OptionContext {
  claude: JsonObject
  cliModels: readonly CliModelChoice[]
}

interface SelectSettingDescriptor {
  key: string
  kind: 'select'
  document: 'claude' | 'plugin'
  effect: GlobalSettingEffect
  options(paths: GlobalSettingsPaths, context: OptionContext): Promise<readonly GlobalSettingOption[]>
  read(document: JsonObject, options: readonly GlobalSettingOption[]): string
  apply(document: JsonObject, value: unknown, options: readonly GlobalSettingOption[]): void
}

interface ListSettingDescriptor {
  key: string
  kind: 'list'
  document: 'claude' | 'plugin'
  effect: GlobalSettingEffect
  options(paths: GlobalSettingsPaths, context: OptionContext): Promise<readonly GlobalSettingOption[]>
  read(document: JsonObject): readonly string[]
  apply(document: JsonObject, value: unknown, options: readonly GlobalSettingOption[]): void
}

interface TextSettingDescriptor {
  key: string
  kind: 'text'
  document: 'claude' | 'plugin'
  effect: GlobalSettingEffect
  maxLength: number
  read(document: JsonObject, defaults?: SupervisorLimits): string
  apply(document: JsonObject, value: unknown): void
}

type SettingDescriptor = SelectSettingDescriptor | TextSettingDescriptor | ListSettingDescriptor

function pathsFor(deps: GlobalSettingsDependencies): GlobalSettingsPaths {
  const root = join(homedir(), '.claude')
  return {
    settingsFile: deps.paths?.settingsFile ?? join(root, 'settings.json'),
    outputStylesDir: deps.paths?.outputStylesDir ?? join(root, 'output-styles'),
    pluginSettingsFile: deps.paths?.pluginSettingsFile ?? dshHomePath('plugins', 'dsh-claude', 'settings.json'),
  }
}

function object(value: unknown): JsonObject | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as JsonObject
    : undefined
}

async function readDocument(path: string): Promise<JsonObject> {
  try {
    const text = await readFile(path, 'utf8')
    if (Buffer.byteLength(text) > MAX_SETTINGS_BYTES) throw new Error('Claude Code settings file is too large')
    const parsed = object(JSON.parse(text))
    if (parsed === undefined) throw new Error('Claude Code settings file must contain a JSON object')
    return parsed
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

function frontmatterName(text: string): string | undefined {
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) return undefined
  const normalized = text.replaceAll('\r\n', '\n')
  const end = normalized.indexOf('\n---\n', 4)
  if (end < 0) return undefined
  for (const line of normalized.slice(4, end).split('\n')) {
    const match = /^name:\s*(.+?)\s*$/.exec(line)
    if (match?.[1] === undefined) continue
    const raw = match[1]
    const value = (raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))
      ? raw.slice(1, -1)
      : raw
    return STYLE_NAME.test(value) ? value : undefined
  }
  return undefined
}

async function userOutputStyleOptions(directory: string): Promise<GlobalSettingOption[]> {
  const options: GlobalSettingOption[] = []
  let entries
  try {
    entries = await opendir(directory)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return options
    throw error
  }
  for await (const entry of entries) {
    if (options.length >= MAX_STYLE_FILES) break
    if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.md') continue
    try {
      const text = await readFile(join(directory, entry.name), 'utf8')
      if (Buffer.byteLength(text) > MAX_STYLE_BYTES) continue
      const name = frontmatterName(text) ?? entry.name.slice(0, -3)
      if (STYLE_NAME.test(name)) options.push({ value: name, label: name, source: 'user' })
    } catch {
      // Ignore unreadable or malformed optional style files.
    }
  }
  return options
}

const OUTPUT_STYLE: SettingDescriptor = {
  key: 'outputStyle',
  kind: 'select',
  document: 'claude',
  effect: 'new-session',
  async options(paths) {
    const builtIn = BUILTIN_OUTPUT_STYLES.map(value => ({ value, label: value, source: 'built-in' as const }))
    const user = await userOutputStyleOptions(paths.outputStylesDir)
    const seen = new Set<string>(builtIn.map(option => option.value))
    return [...builtIn, ...user.filter(option => !seen.has(option.value)).sort((a, b) => a.label.localeCompare(b.label))]
  },
  read(document, options) {
    const value = document.outputStyle
    return typeof value === 'string' && STYLE_NAME.test(value) ? value : 'Default'
  },
  apply(document, value, options) {
    if (typeof value !== 'string' || !options.some(option => option.value === value)) {
      throw new Error('Invalid value for global setting outputStyle')
    }
    if (value === 'Default') delete document.outputStyle
    else document.outputStyle = value
  },
}

export function isValidWorktreeBranchPrefix(value: string): boolean {
  return value.length > 0
    && value.length <= MAX_BRANCH_PREFIX_CHARS
    && value.trim() === value
    && !value.startsWith('/')
    && !value.endsWith('/')
    && !value.includes('//')
    && !value.includes('..')
    && !value.includes('@{')
    && !/[\0-\x20\x7f~^:?*[\\]/u.test(value)
    && value.split('/').every(segment => segment.length > 0 && !segment.startsWith('.') && !segment.endsWith('.lock'))
}

const WORKTREE_BRANCH_PREFIX: TextSettingDescriptor = {
  key: 'worktreeBranchPrefix',
  kind: 'text',
  document: 'plugin',
  effect: 'next-worktree',
  maxLength: MAX_BRANCH_PREFIX_CHARS,
  read(document) {
    const value = document.worktreeBranchPrefix
    return typeof value === 'string' && isValidWorktreeBranchPrefix(value) ? value : DEFAULT_WORKTREE_BRANCH_PREFIX
  },
  apply(document, value) {
    if (typeof value !== 'string' || !isValidWorktreeBranchPrefix(value)) {
      throw new Error('Invalid value for global setting worktreeBranchPrefix')
    }
    if (value === DEFAULT_WORKTREE_BRANCH_PREFIX) delete document.worktreeBranchPrefix
    else document.worktreeBranchPrefix = value
  },
}

/** Which access control Claude sessions get. `native` is the Host's own
 *  selector and nothing else: the sandbox alone decides the mode, as it did
 *  before this plugin grew a selector; the default-mode setting and the
 *  creation-time alignment stand down. The Client reads this to decide which
 *  selector to draw, so the switch shows at once; a turn already running
 *  keeps the mode it started under. */
const PERMISSION_SELECTOR: SelectSettingDescriptor = {
  key: 'permissionSelector',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return CLAUDE_PERMISSION_SELECTORS.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.permissionSelector
    return isClaudePermissionSelector(value) ? value : DEFAULT_CLAUDE_PERMISSION_SELECTOR
  },
  apply(document, value) {
    if (!isClaudePermissionSelector(value)) throw new Error('Invalid value for global setting permissionSelector')
    if (value === DEFAULT_CLAUDE_PERMISSION_SELECTOR) delete document.permissionSelector
    else document.permissionSelector = value
  },
}

/** `auto` unless the user says otherwise: Claude Code's classifier approves the
 *  routine and asks about the rest, which is the mode a fresh session should
 *  start in when nobody has thought about it yet. */
export const DEFAULT_CLAUDE_PERMISSION_MODE: ClaudePermissionMode = 'auto'

/** The Claude permission mode a session runs under until its own selector
 *  is used. Plugin settings: a new Claude session is moved onto the DSH
 *  sandbox this mode needs as it is created (permission-mode-host.ts); a
 *  session whose sandbox was switched since yields to that sandbox's own
 *  mode (permission-mode.ts). */
const PERMISSION_MODE: SelectSettingDescriptor = {
  key: 'permissionMode',
  kind: 'select',
  document: 'plugin',
  // A new Claude session is put on this mode's sandbox as it is created;
  // a session already open keeps the sandbox it has (see permission-mode-host.ts).
  effect: 'new-session',
  async options() {
    return CLAUDE_PERMISSION_MODES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.permissionMode
    return isClaudePermissionMode(value) ? value : DEFAULT_CLAUDE_PERMISSION_MODE
  },
  apply(document, value) {
    if (!isClaudePermissionMode(value)) throw new Error('Invalid value for global setting permissionMode')
    if (value === DEFAULT_CLAUDE_PERMISSION_MODE) delete document.permissionMode
    else document.permissionMode = value
  },
}

/** Which renderer draws Claude's visible output. Plugin settings, not Claude's:
 *  the CLI has no opinion about how DSH paints a turn. The option labels stay
 *  machine-readable ids; the Client translates the two known values. */
const RENDERER: SelectSettingDescriptor = {
  key: 'renderer',
  kind: 'select',
  document: 'plugin',
  // The Host reads this per message and stamps every record it writes with the
  // renderer that produced it, so the switch lands on the next turn and a turn
  // already recorded keeps the renderer it was recorded with.
  effect: 'next-turn',
  async options() {
    return CLAUDE_RENDER_MODES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.renderer
    return isClaudeRenderMode(value) ? value : DEFAULT_CLAUDE_RENDER_MODE
  },
  apply(document, value) {
    if (!isClaudeRenderMode(value)) throw new Error('Invalid value for global setting renderer')
    if (value === DEFAULT_CLAUDE_RENDER_MODE) delete document.renderer
    else document.renderer = value
  },
}

/** Whether Claude's prose gets the highlight palette. Presentation only: no
 *  record carries it and nothing on the server reads it back, so unlike
 *  {@link RENDERER} the switch lands the moment the Client rewrites its own
 *  stylesheet — hence 'immediate' rather than 'next-turn'. */
const PROSE: SelectSettingDescriptor = {
  key: 'prose',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return CLAUDE_PROSE_MODES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.prose
    return isClaudeProseMode(value) ? value : DEFAULT_CLAUDE_PROSE_MODE
  },
  apply(document, value) {
    if (!isClaudeProseMode(value)) throw new Error('Invalid value for global setting prose')
    if (value === DEFAULT_CLAUDE_PROSE_MODE) delete document.prose
    else document.prose = value
  },
}


/** How linked repositories (other checkouts touched by the session) are shown
 *  above the composer dock. Plugin settings: immediate effect in client UI. */
const LINKED_REPOSITORIES: SelectSettingDescriptor = {
  key: 'linkedRepositories',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return CLAUDE_LINKED_REPOSITORIES_MODES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.linkedRepositories
    return isClaudeLinkedRepositoriesMode(value) ? value : DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE
  },
  apply(document, value) {
    if (!isClaudeLinkedRepositoriesMode(value)) throw new Error('Invalid value for global setting linkedRepositories')
    if (value === DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE) delete document.linkedRepositories
    else document.linkedRepositories = value
  },
}

/** A shown/hidden switch for one piece of the plugin's own chat chrome,
 *  applied by the Client at once. Hidden is the default and is not stored. */
const ON_OFF = ['on', 'off'] as const

export const DISPLAY_SWITCH_VALUES = ['shown', 'hidden'] as const
export type DisplaySwitch = (typeof DISPLAY_SWITCH_VALUES)[number]

function displaySwitch(key: 'turnDuration' | 'workingDock'): SelectSettingDescriptor {
  return {
    key,
    kind: 'select',
    document: 'plugin',
    effect: 'immediate',
    async options() {
      return DISPLAY_SWITCH_VALUES.map(value => ({ value, label: value, source: 'built-in' as const }))
    },
    read(document) {
      return document[key] === 'shown' ? 'shown' : 'hidden'
    },
    apply(document, value) {
      if (value !== 'shown' && value !== 'hidden') throw new Error(`Invalid value for global setting ${key}`)
      if (value === 'hidden') delete document[key]
      else document[key] = value
    },
  }
}

/** "✻ Took 7m 58s" under each finished turn. */
const TURN_DURATION = displaySwitch('turnDuration')
/** The running turn's step and clock above the composer while scrolled up. */
const WORKING_DOCK = displaySwitch('workingDock')

/** A recap line when the owner comes back to a session after 5 minutes away
 *  (away-summary-routes.ts). On by default; only 'off' is stored. A plugin key,
 *  so Claude Code's own awaySummaryEnabled in ~/.claude/settings.json (the
 *  terminal recap) stays independent. */
const AWAY_SUMMARY: SelectSettingDescriptor = {
  key: 'awaySummary',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return ON_OFF.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return document.awaySummary === 'off' ? 'off' : 'on'
  },
  apply(document, value) {
    if (value !== 'on' && value !== 'off') throw new Error('Invalid value for global setting awaySummary')
    if (value === 'on') delete document.awaySummary
    else document.awaySummary = 'off'
  },
}

/** Start Claude only from a region that Anthropic supports (region-gate.ts).
 *  Off by default, because the check asks a third party; only 'on' is stored. */
const REGION_GUARD: SelectSettingDescriptor = {
  key: 'regionGuard',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return ON_OFF.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return document.regionGuard === 'on' ? 'on' : 'off'
  },
  apply(document, value) {
    if (value !== 'on' && value !== 'off') throw new Error('Invalid value for global setting regionGuard')
    if (value === 'off') delete document.regionGuard
    else document.regionGuard = 'on'
  },
}

/** The model route that writes the recap (away-summary.ts). Read for each recap;
 *  the default is not stored. */
const AWAY_SUMMARY_ROUTE: SelectSettingDescriptor = {
  key: 'awaySummaryRoute',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return RECAP_ROUTE_CHOICES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return document.awaySummaryRoute === 'opencode-go' ? 'opencode-go' : 'claude'
  },
  apply(document, value) {
    if (value !== 'claude' && value !== 'opencode-go') throw new Error('Invalid value for global setting awaySummaryRoute')
    if (value === 'claude') delete document.awaySummaryRoute
    else document.awaySummaryRoute = value
  },
}

/** How much of Claude's task list reaches the Timeline tree (timeline-sync.ts).
 *  "metadata" is the default. Read on each sync; the system prompt line it
 *  adds is fixed when a Claude process starts. */
const TIMELINE_PROGRESS: SelectSettingDescriptor = {
  key: 'timelineProgress',
  kind: 'select',
  document: 'plugin',
  effect: 'new-session',
  async options() {
    return TIMELINE_PROGRESS_MODES.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return isTimelineProgressMode(document.timelineProgress) ? document.timelineProgress : DEFAULT_TIMELINE_PROGRESS
  },
  apply(document, value) {
    if (!isTimelineProgressMode(value)) throw new Error('Invalid value for global setting timelineProgress')
    if (value === DEFAULT_TIMELINE_PROGRESS) delete document.timelineProgress
    else document.timelineProgress = value
  },
}

/** Whether Claude's calls of bridged DSH tools use DSH's own tool cards
 *  (native-tool-rows.ts). On by default since the 2026-12-10 experiment;
 *  only the native renderer draws these rows. */
const DSH_TOOL_CARDS: SelectSettingDescriptor = {
  key: 'dshToolCards',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return ON_OFF.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return document.dshToolCards === 'off' ? 'off' : 'on'
  },
  apply(document, value) {
    if (value !== 'on' && value !== 'off') throw new Error('Invalid value for global setting dshToolCards')
    if (value === 'on') delete document.dshToolCards
    else document.dshToolCards = value
  },
}

function isBoundedInteger(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
}

function integerSetting(
  key: 'maxProcesses' | 'idleTimeoutMinutes' | 'quotaAlertShort' | 'quotaAlertLong',
  min: number,
  max: number,
  defaultFor: (limits: SupervisorLimits) => number,
  effect: GlobalSettingEffect = 'new-session',
): TextSettingDescriptor {
  return {
    key,
    kind: 'text',
    document: 'plugin',
    effect,
    maxLength: String(max).length,
    read(document, defaults = DEFAULT_LIMITS) {
      const value = document[key]
      return String(isBoundedInteger(value, min, max) ? value : defaultFor(defaults))
    },
    apply(document, value) {
      const parsed = typeof value === 'string' && /^\d{1,6}$/u.test(value.trim()) ? Number(value.trim()) : value
      if (!isBoundedInteger(parsed, min, max)) throw new Error(`Invalid value for global setting ${key}`)
      document[key] = parsed
    },
  }
}

const MAX_PROCESSES = integerSetting('maxProcesses', 1, MAX_PROCESSES_LIMIT, limits => limits.maxProcesses, 'immediate')
const IDLE_TIMEOUT_MINUTES = integerSetting('idleTimeoutMinutes', 1, MAX_IDLE_TIMEOUT_MINUTES, limits => Math.max(1, Math.round(limits.idleTimeoutMs / 60_000)))

/** When the composer warns about Claude's plan quota (client quota-alert.ts):
 *  never, at 20% or 10% remaining in every window, or at the two custom
 *  thresholds below. Default 20%, as in the Codex plugin's preset. */
const QUOTA_ALERT_LEVELS = ['off', '20', '10', 'custom'] as const
const DEFAULT_QUOTA_ALERT = '20'
const QUOTA_ALERT: SelectSettingDescriptor = {
  key: 'quotaAlert',
  kind: 'select',
  document: 'plugin',
  effect: 'immediate',
  async options() {
    return QUOTA_ALERT_LEVELS.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    const value = document.quotaAlert
    return typeof value === 'string' && (QUOTA_ALERT_LEVELS as readonly string[]).includes(value) ? value : DEFAULT_QUOTA_ALERT
  },
  apply(document, value) {
    if (typeof value !== 'string' || !(QUOTA_ALERT_LEVELS as readonly string[]).includes(value)) throw new Error('Invalid value for global setting quotaAlert')
    if (value === DEFAULT_QUOTA_ALERT) delete document.quotaAlert
    else document.quotaAlert = value
  },
}
/** Custom thresholds, in percent remaining: the 5-hour window, and the weekly ones. */
const QUOTA_ALERT_SHORT = integerSetting('quotaAlertShort', 1, 100, () => 20, 'immediate')
const QUOTA_ALERT_LONG = integerSetting('quotaAlertLong', 1, 100, () => 20, 'immediate')

/** Effort levels a settings file takes; `max` is session-only (supervisor.ts). */
const EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh'] as const

/** The effort a session starts with when DSH sends none; the adapter also
 *  offers it as the composer's default (adapter.ts). Read at session start.
 *  `ultracode` is its own key in the file and does not set the effort, so this
 *  row owns both keys: Ultracode writes `ultracode: true` with `effortLevel: xhigh`. */
const EFFORT_LEVEL: SelectSettingDescriptor = {
  key: 'effortLevel',
  kind: 'select',
  document: 'claude',
  effect: 'new-session',
  async options() {
    return ['default', ...EFFORT_LEVELS, 'ultracode'].map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    if (document.ultracode === true) return 'ultracode'
    return EFFORT_LEVELS.includes(document.effortLevel as never) ? document.effortLevel as string : 'default'
  },
  apply(document, value) {
    if (value !== 'default' && value !== 'ultracode' && !EFFORT_LEVELS.includes(value as never)) throw new Error('Invalid value for global setting effortLevel')
    delete document.ultracode
    delete document.effortLevel
    if (value === 'ultracode') {
      document.ultracode = true
      document.effortLevel = 'xhigh'
    } else if (value !== 'default') document.effortLevel = value
  },
}

/** Claude Code compacts a long conversation on its own unless this is false. */
const AUTO_COMPACT: SelectSettingDescriptor = {
  key: 'autoCompactEnabled',
  kind: 'select',
  document: 'claude',
  effect: 'new-session',
  async options() {
    return ON_OFF.map(value => ({ value, label: value, source: 'built-in' as const }))
  },
  read(document) {
    return document.autoCompactEnabled === false ? 'off' : 'on'
  },
  apply(document, value) {
    if (value !== 'on' && value !== 'off') throw new Error('Invalid value for global setting autoCompactEnabled')
    if (value === 'on') delete document.autoCompactEnabled
    else document.autoCompactEnabled = false
  },
}

interface PickerEntry {
  model: string
  label?: string
}

function pickerObject(document: JsonObject): JsonObject | undefined {
  return object(document.modelPicker)
}

function pickerEntries(document: JsonObject): JsonObject[] {
  const options = pickerObject(document)?.options
  return Array.isArray(options)
    ? options.map(object).filter((entry): entry is JsonObject => typeof entry?.model === 'string' && entry.model !== '')
    : []
}

/** The models a picker or fallback row can name: the picker's own entries
 *  first (the user's labels), then what the CLI lists that they do not. */
function modelChoices(context: OptionContext): GlobalSettingOption[] {
  const seen = new Set<string>()
  const choices: GlobalSettingOption[] = []
  const add = (entry: PickerEntry, source: GlobalSettingOption['source']) => {
    if (seen.has(entry.model)) return
    seen.add(entry.model)
    choices.push({ value: entry.model, label: entry.label ?? entry.model, source })
  }
  for (const entry of pickerEntries(context.claude)) add({ model: entry.model as string, ...(typeof entry.label === 'string' ? { label: entry.label } : {}) }, 'user')
  for (const model of context.cliModels) add({ model: model.value, label: model.label }, 'built-in')
  return choices
}

/** The model the CLI falls back to when the main one is overloaded. The file
 *  holds an ordered list; this row writes one and leaves a longer list as it is. */
const FALLBACK_MODEL: SelectSettingDescriptor = {
  key: 'fallbackModel',
  kind: 'select',
  document: 'claude',
  effect: 'new-session',
  async options(_paths, context) {
    return [{ value: 'none', label: 'none', source: 'built-in' as const }, ...modelChoices(context)]
  },
  read(document) {
    const list = document.fallbackModel
    if (!Array.isArray(list) || list.length === 0) return 'none'
    return list.map(String).join(', ')
  },
  apply(document, value, options) {
    if (typeof value !== 'string') throw new Error('Invalid value for global setting fallbackModel')
    if (value === FALLBACK_MODEL.read(document, options) && value !== 'none') return
    if (!options.some(option => option.value === value)) throw new Error('Invalid value for global setting fallbackModel')
    if (value === 'none') delete document.fallbackModel
    else document.fallbackModel = [value]
  },
}

/** The models Claude Code's picker lists (and DSH's, which reads the CLI's).
 *  An entry the list keeps keeps its own label and description; other keys of
 *  modelPicker stay. An empty list removes modelPicker: the CLI's own list returns. */
const MODEL_PICKER: ListSettingDescriptor = {
  key: 'modelPicker',
  kind: 'list',
  document: 'claude',
  effect: 'new-session',
  async options(_paths, context) {
    return modelChoices(context)
  },
  read(document) {
    // A hand-written file can name one model twice; the row lists it once.
    return [...new Set(pickerEntries(document).map(entry => entry.model as string))]
  },
  apply(document, value, options) {
    if (!Array.isArray(value) || value.some(model => typeof model !== 'string' || !options.some(option => option.value === model))
      || new Set(value).size !== value.length) {
      throw new Error('Invalid value for global setting modelPicker')
    }
    if (value.length === 0) {
      delete document.modelPicker
      return
    }
    const kept = new Map<string, JsonObject>()
    for (const entry of pickerEntries(document)) if (!kept.has(entry.model as string)) kept.set(entry.model as string, entry)
    const entries = (value as string[]).map(model => kept.get(model) ?? { model, label: options.find(option => option.value === model)!.label })
    // A list this row starts is the whole picker: without the flag the CLI adds
    // the entries after its built-in lineup (sdk.d.ts modelPicker). An existing
    // object keeps whatever its owner set.
    const current = pickerObject(document)
    document.modelPicker = current === undefined ? { replaceBuiltInOptions: true, options: entries } : { ...current, options: entries }
  },
}

const DESCRIPTORS: readonly SettingDescriptor[] = [OUTPUT_STYLE, EFFORT_LEVEL, MODEL_PICKER, FALLBACK_MODEL, AUTO_COMPACT, PERMISSION_SELECTOR, PERMISSION_MODE, RENDERER, PROSE, LINKED_REPOSITORIES, TURN_DURATION, WORKING_DOCK, AWAY_SUMMARY, AWAY_SUMMARY_ROUTE, DSH_TOOL_CARDS, TIMELINE_PROGRESS, WORKTREE_BRANCH_PREFIX, MAX_PROCESSES, IDLE_TIMEOUT_MINUTES, REGION_GUARD, QUOTA_ALERT, QUOTA_ALERT_SHORT, QUOTA_ALERT_LONG]
const DESCRIPTOR_BY_KEY = new Map(DESCRIPTORS.map(descriptor => [descriptor.key, descriptor]))
let pendingWrite: Promise<unknown> = Promise.resolve()

function documentFor(descriptor: SettingDescriptor, documents: { claude: JsonObject; plugin: JsonObject }): JsonObject {
  return documents[descriptor.document]
}

async function views(documents: { claude: JsonObject; plugin: JsonObject }, paths: GlobalSettingsPaths, defaults: SupervisorLimits, cliModels: readonly CliModelChoice[]): Promise<GlobalSettingsView> {
  const context: OptionContext = { claude: documents.claude, cliModels }
  return {
    settings: await Promise.all(DESCRIPTORS.map(async descriptor => {
      const document = documentFor(descriptor, documents)
      if (descriptor.kind === 'text') {
        return {
          key: descriptor.key,
          kind: descriptor.kind,
          value: descriptor.read(document, defaults),
          defaultValue: descriptor.read({}, defaults),
          maxLength: descriptor.maxLength,
          effect: descriptor.effect,
        }
      }
      if (descriptor.kind === 'list') {
        const discovered = await descriptor.options(paths, context)
        const value = descriptor.read(document)
        return {
          key: descriptor.key,
          kind: descriptor.kind,
          value,
          defaultValue: descriptor.read({}),
          options: discovered,
          effect: descriptor.effect,
        }
      }
      const discovered = await descriptor.options(paths, context)
      const value = descriptor.read(document, discovered)
      const options = discovered.some(option => option.value === value)
        ? discovered
        : [...discovered, { value, label: value, source: 'configured' as const }]
      return {
        key: descriptor.key,
        kind: descriptor.kind,
        value,
        defaultValue: descriptor.read({}, discovered),
        options,
        effect: descriptor.effect,
      }
    })),
  }
}

async function readDocuments(paths: GlobalSettingsPaths): Promise<{ claude: JsonObject; plugin: JsonObject }> {
  const [claude, plugin] = await Promise.all([readDocument(paths.settingsFile), readDocument(paths.pluginSettingsFile)])
  return { claude, plugin }
}

export async function readGlobalSettings(deps: GlobalSettingsDependencies = {}): Promise<GlobalSettingsView> {
  const paths = pathsFor(deps)
  return views(await readDocuments(paths), paths, deps.defaultLimits ?? DEFAULT_LIMITS, deps.cliModels?.() ?? [])
}

/** Supervisor limits the user overrode in Settings; absent keys fall back to the plugin config. */
export async function readSupervisorLimitOverrides(deps: GlobalSettingsDependencies = {}): Promise<Partial<SupervisorLimits>> {
  let document: JsonObject
  try {
    document = await readDocument(pathsFor(deps).pluginSettingsFile)
  } catch {
    return {}
  }
  const maxProcesses = document.maxProcesses
  const idleTimeoutMinutes = document.idleTimeoutMinutes
  return {
    ...(isBoundedInteger(maxProcesses, 1, MAX_PROCESSES_LIMIT) ? { maxProcesses } : {}),
    ...(isBoundedInteger(idleTimeoutMinutes, 1, MAX_IDLE_TIMEOUT_MINUTES) ? { idleTimeoutMs: idleTimeoutMinutes * 60_000 } : {}),
  }
}

/** The renderer the Host should produce output for. A missing, unreadable, or
 *  malformed plugin settings file keeps today's plugin-owned transcript. */
export async function readRenderMode(deps: GlobalSettingsDependencies = {}): Promise<ClaudeRenderMode> {
  let document: JsonObject
  try {
    document = await readDocument(pathsFor(deps).pluginSettingsFile)
  } catch {
    return DEFAULT_CLAUDE_RENDER_MODE
  }
  return isClaudeRenderMode(document.renderer) ? document.renderer : DEFAULT_CLAUDE_RENDER_MODE
}

/** Which selector Claude sessions use; unreadable settings mean this plugin's. */
export async function readPermissionSelector(deps: GlobalSettingsDependencies = {}): Promise<ClaudePermissionSelector> {
  let document: JsonObject
  try {
    document = await readDocument(pathsFor(deps).pluginSettingsFile)
  } catch {
    return DEFAULT_CLAUDE_PERMISSION_SELECTOR
  }
  return isClaudePermissionSelector(document.permissionSelector) ? document.permissionSelector : DEFAULT_CLAUDE_PERMISSION_SELECTOR
}

/** The mode a session runs under until it chooses one. A missing, unreadable,
 *  or malformed plugin settings file means Claude Code's classifier decides. */
export async function readDefaultPermissionMode(deps: GlobalSettingsDependencies = {}): Promise<ClaudePermissionMode> {
  let document: JsonObject
  try {
    document = await readDocument(pathsFor(deps).pluginSettingsFile)
  } catch {
    return DEFAULT_CLAUDE_PERMISSION_MODE
  }
  return isClaudePermissionMode(document.permissionMode) ? document.permissionMode : DEFAULT_CLAUDE_PERMISSION_MODE
}


export async function readLinkedRepositoriesMode(deps: GlobalSettingsDependencies = {}): Promise<ClaudeLinkedRepositoriesMode> {
  let document: JsonObject
  try {
    document = await readDocument(pathsFor(deps).pluginSettingsFile)
  } catch {
    return DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE
  }
  return isClaudeLinkedRepositoriesMode(document.linkedRepositories) ? document.linkedRepositories : DEFAULT_CLAUDE_LINKED_REPOSITORIES_MODE
}

export async function readWorktreeBranchPrefix(deps: GlobalSettingsDependencies = {}): Promise<string> {
  const paths = pathsFor(deps)
  return WORKTREE_BRANCH_PREFIX.read(await readDocument(paths.pluginSettingsFile))
}

async function atomicWrite(path: string, document: JsonObject): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, `${JSON.stringify(document, null, 2)}\n`, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    await chmod(temporary, 0o600)
    await rename(temporary, path)
    await chmod(path, 0o600)
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined)
  }
}

export function updateGlobalSettings(changes: unknown, deps: GlobalSettingsDependencies = {}): Promise<GlobalSettingsView> {
  const changeObject = object(changes)
  if (changeObject === undefined || Object.keys(changeObject).length === 0) {
    return Promise.reject(new Error('Global settings changes must be a non-empty object'))
  }
  for (const key of Object.keys(changeObject)) {
    if (!DESCRIPTOR_BY_KEY.has(key)) return Promise.reject(new Error(`Unsupported global setting: ${key}`))
  }
  const paths = pathsFor(deps)
  const operation = pendingWrite.catch(() => undefined).then(async () => {
    const documents = await readDocuments(paths)
    const changedDocuments = new Set<'claude' | 'plugin'>()
    for (const [key, value] of Object.entries(changeObject)) {
      const descriptor = DESCRIPTOR_BY_KEY.get(key)!
      const document = documentFor(descriptor, documents)
      const context: OptionContext = { claude: documents.claude, cliModels: deps.cliModels?.() ?? [] }
      if (descriptor.kind === 'text') descriptor.apply(document, value)
      else descriptor.apply(document, value, await descriptor.options(paths, context))
      changedDocuments.add(descriptor.document)
    }
    if (changedDocuments.has('claude')) await atomicWrite(paths.settingsFile, documents.claude)
    if (changedDocuments.has('plugin')) await atomicWrite(paths.pluginSettingsFile, documents.plugin)
    return views(documents, paths, deps.defaultLimits ?? DEFAULT_LIMITS, deps.cliModels?.() ?? [])
  })
  pendingWrite = operation
  return operation
}

async function requestJson(io: PluginRouteIo): Promise<unknown> {
  const body = object(await io.body(MAX_REQUEST_BYTES))
  if (body === undefined || Object.keys(body).some(key => key !== 'changes')) throw new Error('Invalid global settings request')
  return body.changes
}

export function registerClaudeGlobalSettingsRoute(ctx: Context, deps: GlobalSettingsDependencies = {}): void {
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_GLOBAL_SETTINGS_PATH,
    methods: ['GET', 'PATCH'],
    // Reads and writes two small JSON files under the home directory.
    budget: 'fast',
    handler: async io => {
      try {
        const result = io.method === 'GET'
          ? await readGlobalSettings(deps)
          : await updateGlobalSettings(await requestJson(io), deps)
        if (io.method === 'PATCH') await deps.onUpdated?.()
        return { status: 200, value: deps.models === undefined ? result : { ...result, models: deps.models() } }
      } catch (error) {
        return { status: 400, value: { error: error instanceof Error ? error.message : 'Invalid global settings request' } }
      }
    },
  })
}
