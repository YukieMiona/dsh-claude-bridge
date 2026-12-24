/**
 * The settings page as data. One row per global setting: its control, its
 * group (and so its tab), the setting it depends on, and the copy keys. Rows
 * carry no description: the title and the control explain the setting; a note
 * appears only on a row that cannot act.
 */

import type { ClaudeCodeSettingsKey } from './locales.ts'

export type RowControl = 'switch' | 'segmented' | 'menu' | 'input' | 'list'
export type RowGroup = 'permissions' | 'sessionDefaults' | 'output' | 'conversationView' | 'quotaAlerts' | 'processes' | 'program'

export interface SettingRowSpec {
  readonly key: string
  readonly control: RowControl
  readonly group: RowGroup
  readonly title: ClaudeCodeSettingsKey
  readonly description: ClaudeCodeSettingsKey | null
  /** The setting this row hangs under. */
  readonly parent?: string
  /** Parent values under which this row cannot act, with the note it shows then.
   *  A row directly under the switch that turns it off needs no note. */
  readonly disabledWhen?: { readonly values: readonly string[]; readonly note?: ClaudeCodeSettingsKey }
  /** Short option labels for a segmented control or a switch, keyed by value. */
  readonly optionLabels?: Readonly<Record<string, ClaudeCodeSettingsKey>>
  /** Switch values: the value written when on and when off. */
  readonly switchValues?: { readonly on: string; readonly off: string }
  /** A feature still settling: the row carries a Beta tag. */
  readonly beta?: true
}

export const SETTING_ROWS: readonly SettingRowSpec[] = [
  { key: 'permissionSelector', control: 'segmented', group: 'permissions', title: 'permissionSelector', description: null,
    optionLabels: { plugin: 'optionPlugin', native: 'optionDshNative' } },
  { key: 'permissionMode', control: 'menu', group: 'permissions', title: 'defaultPermissionMode', description: null,
    parent: 'permissionSelector', disabledWhen: { values: ['native'], note: 'rowPermissionModeNote' } },
  { key: 'outputStyle', control: 'menu', group: 'sessionDefaults', title: 'outputStyle', description: null },
  { key: 'effortLevel', control: 'menu', group: 'sessionDefaults', title: 'effortLevelSetting', description: null, beta: true },
  { key: 'modelPicker', control: 'list', group: 'sessionDefaults', title: 'modelPickerSetting', description: null, beta: true },
  { key: 'fallbackModel', control: 'menu', group: 'sessionDefaults', title: 'fallbackModelSetting', description: null, beta: true },
  { key: 'autoCompactEnabled', control: 'switch', group: 'sessionDefaults', title: 'autoCompactSetting', description: null, beta: true,
    switchValues: { on: 'on', off: 'off' } },
  { key: 'worktreeBranchPrefix', control: 'input', group: 'program', title: 'worktreeBranchPrefix', description: null },
  { key: 'renderer', control: 'segmented', group: 'output', title: 'renderer', description: null,
    optionLabels: { plugin: 'optionPlugin', native: 'optionDshNative' } },
  { key: 'dshToolCards', control: 'switch', group: 'output', title: 'dshToolCardsSetting', description: null, beta: true,
    parent: 'renderer', disabledWhen: { values: ['plugin'], note: 'rowDshToolCardsNote' },
    switchValues: { on: 'on', off: 'off' } },
  { key: 'prose', control: 'switch', group: 'output', title: 'prose', description: null,
    switchValues: { on: 'enhanced', off: 'plain' } },
  { key: 'linkedRepositories', control: 'segmented', group: 'conversationView', title: 'linkedRepositories', description: null,
    optionLabels: { auto: 'optionLinkedAuto', hidden: 'optionLinkedHidden', expanded: 'optionLinkedExpanded', off: 'optionLinkedOff' } },
  { key: 'turnDuration', control: 'switch', group: 'conversationView', title: 'turnDurationSetting', description: null,
    switchValues: { on: 'shown', off: 'hidden' } },
  { key: 'workingDock', control: 'switch', group: 'conversationView', title: 'workingDockSetting', description: null,
    switchValues: { on: 'shown', off: 'hidden' } },
  { key: 'awaySummary', control: 'switch', group: 'conversationView', title: 'awaySummarySetting', description: null, beta: true,
    switchValues: { on: 'on', off: 'off' } },
  { key: 'awaySummaryRoute', control: 'segmented', group: 'conversationView', title: 'awaySummaryRouteSetting', description: null, beta: true,
    parent: 'awaySummary', disabledWhen: { values: ['off'] },
    optionLabels: { claude: 'optionRecapClaude', 'opencode-go': 'optionRecapGo' } },
  { key: 'timelineProgress', control: 'segmented', group: 'conversationView', title: 'timelineProgressSetting', description: null, beta: true,
    optionLabels: { status: 'optionProgressStatus', fields: 'optionProgressFields', metadata: 'optionProgressMetadata', tool: 'optionProgressTool' } },
  { key: 'quotaAlert', control: 'segmented', group: 'quotaAlerts', title: 'quotaAlertSetting', description: null,
    optionLabels: { off: 'optionAlertOff', 20: 'optionAlert20', 10: 'optionAlert10', custom: 'optionAlertCustom' } },
  { key: 'quotaAlertShort', control: 'input', group: 'quotaAlerts', title: 'quotaAlertShortSetting', description: null,
    parent: 'quotaAlert', disabledWhen: { values: ['off', '20', '10'], note: 'rowQuotaAlertCustomNote' } },
  { key: 'quotaAlertLong', control: 'input', group: 'quotaAlerts', title: 'quotaAlertLongSetting', description: null,
    parent: 'quotaAlert', disabledWhen: { values: ['off', '20', '10'], note: 'rowQuotaAlertCustomNote' } },
  { key: 'regionGuard', control: 'switch', group: 'processes', title: 'regionGuardSetting', description: null, beta: true,
    switchValues: { on: 'on', off: 'off' } },
  { key: 'maxProcesses', control: 'input', group: 'processes', title: 'maxProcessesSetting', description: null },
  { key: 'idleTimeoutMinutes', control: 'input', group: 'processes', title: 'idleTimeoutSetting', description: null },
]

export const ROW_GROUP_TITLES: Readonly<Record<RowGroup, ClaudeCodeSettingsKey>> = {
  permissions: 'groupPermissions',
  sessionDefaults: 'groupSessionDefaults',
  output: 'groupOutput',
  conversationView: 'groupConversationView',
  quotaAlerts: 'groupQuotaAlerts',
  processes: 'groupProcesses',
  program: 'groupProgram',
}

/** The row spec for a setting key, if the page declares one. */
export function rowSpec(key: string): SettingRowSpec | undefined {
  return SETTING_ROWS.find(row => row.key === key)
}
