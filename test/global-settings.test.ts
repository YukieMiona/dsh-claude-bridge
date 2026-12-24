import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readDefaultPermissionMode, readGlobalSettings, readPermissionSelector, readRenderMode, readSupervisorLimitOverrides, updateGlobalSettings } from '../src/global-settings.ts'
import { isGlobalSettingsView } from '../src/client/ClaudeCodeSettings.tsx'
import { awaySummaryOn, awaySummaryRoute, regionGuardOn } from '../src/live-settings.ts'

const roots: string[] = []

afterEach(async () => {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-claude-global-settings-'))
  roots.push(root)
  return {
    root,
    settingsFile: join(root, '.claude', 'settings.json'),
    outputStylesDir: join(root, '.claude', 'output-styles'),
    pluginSettingsFile: join(root, 'dsh', 'settings.json'),
  }
}

describe('Claude Code global settings registry', () => {
  it('returns built-in and bounded custom output-style names without prompt bodies', async () => {
    const paths = await fixture()
    await mkdir(paths.outputStylesDir, { recursive: true })
    await writeFile(join(paths.outputStylesDir, 'review.md'), [
      '---',
      'name: Code Reviewer',
      'description: Private description',
      '---',
      'SECRET STYLE PROMPT BODY',
    ].join('\n'))
    await writeFile(join(paths.outputStylesDir, 'fallback.md'), 'No frontmatter\nSECRET FALLBACK BODY')

    const result = await readGlobalSettings({ paths })
    const outputStyle = result.settings.find(setting => setting.key === 'outputStyle')!
    expect(outputStyle).toMatchObject({ value: 'Default', effect: 'new-session' })
    expect(outputStyle.options.map(option => option.value)).toEqual(expect.arrayContaining([
      'Default', 'Proactive', 'Concise', 'Explanatory', 'Learning', 'Code Reviewer', 'fallback',
    ]))
    expect(JSON.stringify(result)).not.toContain('SECRET')
    expect(JSON.stringify(result)).not.toContain('Private description')
  })

  it('stores the Worktree branch prefix in plugin settings with a claude default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'worktreeBranchPrefix')).toMatchObject({
      kind: 'text', value: 'claude', effect: 'next-worktree', maxLength: 128,
    })

    const updated = await updateGlobalSettings({ worktreeBranchPrefix: 'team/claude' }, { paths })
    expect(updated.settings.find(setting => setting.key === 'worktreeBranchPrefix')).toMatchObject({ value: 'team/claude' })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ worktreeBranchPrefix: 'team/claude' })
    await expect(readFile(paths.settingsFile, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(updateGlobalSettings({ worktreeBranchPrefix: '../invalid' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('stores the prose highlight mode in plugin settings, defaulting to plain', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'prose')).toMatchObject({
      kind: 'select', value: 'plain', effect: 'immediate',
    })
    expect(initial.settings.find(setting => setting.key === 'prose')?.options).toEqual([
      { value: 'plain', label: 'plain', source: 'built-in' },
      { value: 'enhanced', label: 'enhanced', source: 'built-in' },
    ])

    const updated = await updateGlobalSettings({ prose: 'enhanced' }, { paths })
    expect(updated.settings.find(setting => setting.key === 'prose')).toMatchObject({ value: 'enhanced' })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ prose: 'enhanced' })

    // Back to the default: the key is deleted rather than written, so a
    // never-touched setting leaves no trace in the document.
    await updateGlobalSettings({ prose: 'plain' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ prose: 'neon' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('stores the AI output renderer in plugin settings, defaulting to the plugin transcript', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'renderer')).toMatchObject({
      kind: 'select', value: 'plugin', effect: 'next-turn',
    })
    expect(initial.settings.find(setting => setting.key === 'renderer')?.options).toEqual([
      { value: 'plugin', label: 'plugin', source: 'built-in' },
      { value: 'native', label: 'native', source: 'built-in' },
    ])
    await expect(readRenderMode({ paths })).resolves.toBe('plugin')

    const updated = await updateGlobalSettings({ renderer: 'native' }, { paths })
    expect(updated.settings.find(setting => setting.key === 'renderer')).toMatchObject({ value: 'native' })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ renderer: 'native' })
    // The renderer is a plugin concern; Claude Code's own settings stay untouched.
    await expect(readFile(paths.settingsFile, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readRenderMode({ paths })).resolves.toBe('native')

    // Choosing the default clears the key rather than pinning today's default.
    await updateGlobalSettings({ renderer: 'plugin' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ renderer: 'Native' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('switches between this plugin\'s permission selector and the Host\'s, plugin unless changed', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'permissionSelector')).toMatchObject({ kind: 'select', value: 'plugin', effect: 'immediate' })
    expect(initial.settings.find(setting => setting.key === 'permissionSelector')?.options.map(option => option.value)).toEqual(['plugin', 'native'])
    // The switch sits right before the default mode it gates.
    const keys = initial.settings.map(setting => setting.key)
    expect(keys.indexOf('permissionSelector')).toBe(keys.indexOf('permissionMode') - 1)
    await expect(readPermissionSelector({ paths })).resolves.toBe('plugin')
    await updateGlobalSettings({ permissionSelector: 'native' }, { paths })
    await expect(readPermissionSelector({ paths })).resolves.toBe('native')
    await updateGlobalSettings({ permissionSelector: 'plugin' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ permissionSelector: 'host' }, { paths })).rejects.toThrow('Invalid value')
    await writeFile(paths.pluginSettingsFile, 'not json')
    await expect(readPermissionSelector({ paths })).resolves.toBe('plugin')
  })

  it('offers every Claude Code permission mode as the default, auto unless changed', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'permissionMode')).toMatchObject({ kind: 'select', value: 'auto', effect: 'new-session' })
    expect(initial.settings.find(setting => setting.key === 'permissionMode')?.options.map(option => option.value))
      .toEqual(['plan', 'default', 'acceptEdits', 'dontAsk', 'auto', 'bypassPermissions'])
    await expect(readDefaultPermissionMode({ paths })).resolves.toBe('auto')

    await updateGlobalSettings({ permissionMode: 'acceptEdits' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ permissionMode: 'acceptEdits' })
    await expect(readDefaultPermissionMode({ paths })).resolves.toBe('acceptEdits')
    // The default clears the key; a mode Claude Code lacks is refused.
    await updateGlobalSettings({ permissionMode: 'auto' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ permissionMode: 'yolo' }, { paths })).rejects.toThrow('Invalid value')
    // Unreadable settings mean the classifier decides, not a crash.
    await writeFile(paths.pluginSettingsFile, JSON.stringify({ permissionMode: 'yolo' }))
    await expect(readDefaultPermissionMode({ paths })).resolves.toBe('auto')
    await writeFile(paths.pluginSettingsFile, 'not json')
    await expect(readDefaultPermissionMode({ paths })).resolves.toBe('auto')
  })

  it('falls back to the plugin transcript for a malformed or absent renderer value', async () => {
    const paths = await fixture()
    await mkdir(join(paths.root, 'dsh'), { recursive: true })
    await writeFile(paths.pluginSettingsFile, JSON.stringify({ renderer: 'holographic' }))
    expect((await readGlobalSettings({ paths })).settings.find(setting => setting.key === 'renderer')).toMatchObject({ value: 'plugin' })
    await expect(readRenderMode({ paths })).resolves.toBe('plugin')

    await writeFile(paths.pluginSettingsFile, 'not json')
    await expect(readRenderMode({ paths })).resolves.toBe('plugin')
  })

  it('reports each setting\'s default beside its value, so the page can mark changed rows', async () => {
    const paths = await fixture()
    const deps = { paths, defaultLimits: { maxProcesses: 6, idleTimeoutMs: 45 * 60_000 } }
    const changed = await updateGlobalSettings({ outputStyle: 'Concise', maxProcesses: '3', worktreeBranchPrefix: 'wt' }, deps)
    const byKey = new Map(changed.settings.map(setting => [setting.key, setting]))
    expect(byKey.get('outputStyle')).toMatchObject({ value: 'Concise', defaultValue: 'Default' })
    expect(byKey.get('maxProcesses')).toMatchObject({ value: '3', defaultValue: '6' })
    expect(byKey.get('worktreeBranchPrefix')).toMatchObject({ value: 'wt', defaultValue: 'claude' })
    expect(byKey.get('idleTimeoutMinutes')).toMatchObject({ value: '45', defaultValue: '45' })
    for (const setting of changed.settings) expect(setting.kind === 'list' ? Array.isArray(setting.defaultValue) : typeof setting.defaultValue === 'string').toBe(true)
  })

  it('exposes supervisor limits as bounded integers seeded from the plugin config', async () => {
    const paths = await fixture()
    const deps = { paths, defaultLimits: { maxProcesses: 6, idleTimeoutMs: 45 * 60_000 } }
    const initial = await readGlobalSettings(deps)
    expect(initial.settings.find(setting => setting.key === 'maxProcesses')).toMatchObject({
      kind: 'text', value: '6', effect: 'immediate', maxLength: 2,
    })
    expect(initial.settings.find(setting => setting.key === 'idleTimeoutMinutes')).toMatchObject({
      kind: 'text', value: '45', effect: 'new-session', maxLength: 4,
    })
    await expect(readSupervisorLimitOverrides(deps)).resolves.toEqual({})

    const updated = await updateGlobalSettings({ maxProcesses: '8', idleTimeoutMinutes: '10' }, deps)
    expect(updated.settings.find(setting => setting.key === 'maxProcesses')).toMatchObject({ value: '8' })
    expect(updated.settings.find(setting => setting.key === 'idleTimeoutMinutes')).toMatchObject({ value: '10' })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ maxProcesses: 8, idleTimeoutMinutes: 10 })
    await expect(readSupervisorLimitOverrides(deps)).resolves.toEqual({ maxProcesses: 8, idleTimeoutMs: 600_000 })

    await expect(updateGlobalSettings({ maxProcesses: '0' }, deps)).rejects.toThrow('Invalid value')
    await expect(updateGlobalSettings({ maxProcesses: '17' }, deps)).rejects.toThrow('Invalid value')
    await expect(updateGlobalSettings({ idleTimeoutMinutes: '2.5' }, deps)).rejects.toThrow('Invalid value')
    await expect(updateGlobalSettings({ idleTimeoutMinutes: '' }, deps)).rejects.toThrow('Invalid value')
  })

  it('updates only outputStyle, preserves unknown settings, and writes user-only permissions', async () => {
    const paths = await fixture()
    await mkdir(join(paths.root, '.claude'), { recursive: true })
    await writeFile(paths.settingsFile, JSON.stringify({ permissions: { allow: ['Read'] }, theme: 'dark' }))

    const result = await updateGlobalSettings({ outputStyle: 'Explanatory' }, { paths })
    expect(result.settings[0]).toMatchObject({ key: 'outputStyle', value: 'Explanatory' })
    expect(JSON.parse(await readFile(paths.settingsFile, 'utf8'))).toEqual({
      permissions: { allow: ['Read'] },
      theme: 'dark',
      outputStyle: 'Explanatory',
    })
    if (process.platform !== 'win32') expect((await stat(paths.settingsFile)).mode & 0o777).toBe(0o600)
  })

  it('preserves an existing undiscovered style in the public options', async () => {
    const paths = await fixture()
    await mkdir(join(paths.root, '.claude'), { recursive: true })
    await writeFile(paths.settingsFile, JSON.stringify({ outputStyle: 'Managed Reviewer' }))
    const result = await readGlobalSettings({ paths })
    expect(result.settings[0]).toMatchObject({ value: 'Managed Reviewer' })
    expect(result.settings[0]?.options).toContainEqual({ value: 'Managed Reviewer', label: 'Managed Reviewer', source: 'configured' })
  })

  it('removes the override for Default and rejects unknown fields or unavailable styles', async () => {
    const paths = await fixture()
    await mkdir(join(paths.root, '.claude'), { recursive: true })
    await writeFile(paths.settingsFile, JSON.stringify({ outputStyle: 'Learning', keep: true }))

    await updateGlobalSettings({ outputStyle: 'Default' }, { paths })
    expect(JSON.parse(await readFile(paths.settingsFile, 'utf8'))).toEqual({ keep: true })
    await expect(updateGlobalSettings({ arbitrary: true }, { paths })).rejects.toThrow('Unsupported global setting')
    await expect(updateGlobalSettings({ outputStyle: 'Missing private style' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('stores the linkedRepositories display mode in plugin settings, off by default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'linkedRepositories')).toMatchObject({
      kind: 'select', value: 'off', effect: 'immediate',
    })

    const updated = await updateGlobalSettings({ linkedRepositories: 'expanded' }, { paths })
    expect(updated.settings.find(setting => setting.key === 'linkedRepositories')).toMatchObject({ value: 'expanded' })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ linkedRepositories: 'expanded' })
    await expect(updateGlobalSettings({ linkedRepositories: 'invalid-mode' }, { paths })).rejects.toThrow('Invalid value')
    // A value an earlier version offered reads as the default, not as an error.
    await writeFile(paths.pluginSettingsFile, JSON.stringify({ linkedRepositories: 'collapsed' }))
    expect((await readGlobalSettings({ paths })).settings.find(setting => setting.key === 'linkedRepositories')).toMatchObject({ value: 'off' })
  })

  it('stores the turn duration and working dock switches, hidden by default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    for (const key of ['turnDuration', 'workingDock']) {
      expect(initial.settings.find(setting => setting.key === key)).toMatchObject({ kind: 'select', value: 'hidden', effect: 'immediate' })
    }
    await updateGlobalSettings({ turnDuration: 'shown', workingDock: 'shown' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ turnDuration: 'shown', workingDock: 'shown' })
    await updateGlobalSettings({ turnDuration: 'hidden' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ workingDock: 'shown' })
    await expect(updateGlobalSettings({ workingDock: 'off' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('stores the recap model in the plugin document, the Claude subscription by default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'awaySummaryRoute')).toMatchObject({ kind: 'select', value: 'claude', defaultValue: 'claude', effect: 'immediate' })
    expect(awaySummaryRoute(paths.pluginSettingsFile)).toBe('claude')
    await updateGlobalSettings({ awaySummaryRoute: 'opencode-go' }, { paths })
    expect(awaySummaryRoute(paths.pluginSettingsFile)).toBe('opencode-go')
    await updateGlobalSettings({ awaySummaryRoute: 'claude' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ awaySummaryRoute: 'other' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('stores the away recap switch in the plugin document, on by default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'awaySummary')).toMatchObject({ kind: 'select', value: 'on', defaultValue: 'on', effect: 'immediate' })
    await updateGlobalSettings({ awaySummary: 'off' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ awaySummary: 'off' })
    expect(awaySummaryOn(paths.pluginSettingsFile)).toBe(false)
    await updateGlobalSettings({ awaySummary: 'on' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    expect(awaySummaryOn(paths.pluginSettingsFile)).toBe(true)
    await expect(updateGlobalSettings({ awaySummary: 'shown' }, { paths })).rejects.toThrow('Invalid value')
    // ~/.claude/settings.json (and its awaySummaryEnabled key) is never written.
    await expect(stat(paths.settingsFile)).rejects.toThrow()
  })

  it('stores the region check switch only when it is on, off by default', async () => {
    const paths = await fixture()
    const initial = await readGlobalSettings({ paths })
    expect(initial.settings.find(setting => setting.key === 'regionGuard')).toMatchObject({ kind: 'select', value: 'off', defaultValue: 'off', effect: 'immediate' })
    expect(regionGuardOn(paths.pluginSettingsFile)).toBe(false)
    await updateGlobalSettings({ regionGuard: 'on' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({ regionGuard: 'on' })
    expect(regionGuardOn(paths.pluginSettingsFile)).toBe(true)
    await updateGlobalSettings({ regionGuard: 'off' }, { paths })
    expect(JSON.parse(await readFile(paths.pluginSettingsFile, 'utf8'))).toEqual({})
    await expect(updateGlobalSettings({ regionGuard: 'shown' }, { paths })).rejects.toThrow('Invalid value')
  })

  it('serializes concurrent changes without producing malformed settings', async () => {
    const paths = await fixture()
    await Promise.all([
      updateGlobalSettings({ outputStyle: 'Proactive' }, { paths }),
      updateGlobalSettings({ outputStyle: 'Learning' }, { paths }),
    ])
    expect(JSON.parse(await readFile(paths.settingsFile, 'utf8'))).toEqual({ outputStyle: 'Learning' })
  })
})

describe('global settings client response validation', () => {
  it('accepts registered select and text metadata and rejects incomplete options', () => {
    expect(isGlobalSettingsView({
      settings: [{
        key: 'outputStyle',
        kind: 'select',
        value: 'Default',
        effect: 'new-session',
        options: [{ value: 'Default', label: 'Default', source: 'built-in' }],
      }],
    })).toBe(true)
    expect(isGlobalSettingsView({
      settings: [{ key: 'worktreeBranchPrefix', kind: 'text', value: 'claude', effect: 'next-worktree', maxLength: 128 }],
    })).toBe(true)
    expect(isGlobalSettingsView({
      settings: [{ key: 'outputStyle', kind: 'select', value: 'Default', effect: 'new-session', options: [{}] }],
    })).toBe(false)
  })
})

describe('model settings in the Claude settings file (round 4)', () => {
  const cliModels = () => [{ value: 'claude-opus-5-5', label: 'Opus 5.5' }, { value: 'claude-sonnet-5-5', label: 'Sonnet 5.5' }]
  const setup = async (claude: Record<string, unknown>) => {
    const paths = await fixture()
    await mkdir(join(paths.root, '.claude'), { recursive: true })
    await writeFile(paths.settingsFile, JSON.stringify(claude))
    return { paths, cliModels }
  }
  const file = async (deps: { paths: { settingsFile: string } }) => JSON.parse(await readFile(deps.paths.settingsFile, 'utf8')) as Record<string, unknown>
  const view = async (deps: Parameters<typeof readGlobalSettings>[0], key: string) => (await readGlobalSettings(deps)).settings.find(setting => setting.key === key)

  it('stores effortLevel, deletes it for the default, and refuses max', async () => {
    const deps = await setup({ effortLevel: 'high', keep: 1 })
    expect(await view(deps, 'effortLevel')).toMatchObject({ kind: 'select', value: 'high', defaultValue: 'default', effect: 'new-session' })
    await updateGlobalSettings({ effortLevel: 'xhigh' }, deps)
    expect(await file(deps)).toEqual({ effortLevel: 'xhigh', keep: 1 })
    await updateGlobalSettings({ effortLevel: 'default' }, deps)
    expect(await file(deps)).toEqual({ keep: 1 })
    await expect(updateGlobalSettings({ effortLevel: 'max' }, deps)).rejects.toThrow('Invalid value')
  })

  it('shows ultracode as the default effort and keeps one key for the choice', async () => {
    // Ultracode and effortLevel are separate keys in the file, and both decide how
    // a session runs, so both belong to this one row.
    const deps = await setup({ ultracode: true, effortLevel: 'low', keep: 1 })
    expect(await view(deps, 'effortLevel')).toMatchObject({ value: 'ultracode' })
    expect((await view(deps, 'effortLevel') as { options: { value: string }[] }).options.map(option => option.value)).toEqual(['default', 'low', 'medium', 'high', 'xhigh', 'ultracode'])
    await updateGlobalSettings({ effortLevel: 'high' }, deps)
    expect(await file(deps)).toEqual({ effortLevel: 'high', keep: 1 })
    await updateGlobalSettings({ effortLevel: 'ultracode' }, deps)
    expect(await file(deps)).toEqual({ ultracode: true, effortLevel: 'xhigh', keep: 1 })
    await updateGlobalSettings({ effortLevel: 'default' }, deps)
    expect(await file(deps)).toEqual({ keep: 1 })
  })

  it('stores autoCompactEnabled as a JSON Boolean and deletes it when switched back on', async () => {
    const deps = await setup({ autoCompactEnabled: true, keep: 1 })
    expect(await view(deps, 'autoCompactEnabled')).toMatchObject({ value: 'on', defaultValue: 'on', effect: 'new-session' })
    await updateGlobalSettings({ autoCompactEnabled: 'off' }, deps)
    expect(await file(deps)).toEqual({ autoCompactEnabled: false, keep: 1 })
    await updateGlobalSettings({ autoCompactEnabled: 'on' }, deps)
    expect(await file(deps)).toEqual({ keep: 1 })
    await expect(updateGlobalSettings({ autoCompactEnabled: false }, deps)).rejects.toThrow('Invalid value')
  })

  it('offers the picker\'s own models as fallback, writes one, and keeps a longer list untouched', async () => {
    const deps = await setup({ modelPicker: { options: [{ model: 'gw/model-x', label: 'X' }] }, fallbackModel: ['a', 'b'], keep: 1 })
    const fallback = await view(deps, 'fallbackModel')
    expect(fallback).toMatchObject({ value: 'a, b', defaultValue: 'none' })
    expect(fallback?.kind === 'select' ? fallback.options.map(option => option.value) : []).toEqual(['none', 'gw/model-x', 'claude-opus-5-5', 'claude-sonnet-5-5', 'a, b'])
    const before = await readFile(deps.paths.settingsFile, 'utf8')
    await updateGlobalSettings({ fallbackModel: 'a, b' }, deps)
    expect(await file(deps)).toEqual(JSON.parse(before))
    await updateGlobalSettings({ fallbackModel: 'gw/model-x' }, deps)
    expect((await file(deps)).fallbackModel).toEqual(['gw/model-x'])
    await updateGlobalSettings({ fallbackModel: 'none' }, deps)
    expect(await file(deps)).not.toHaveProperty('fallbackModel')
    await expect(updateGlobalSettings({ fallbackModel: 'not-listed' }, deps)).rejects.toThrow('Invalid value')
  })

  it('edits the picker list in place: keeps entry labels and other keys, adds, drops, orders, and resets by deleting', async () => {
    const deps = await setup({
      modelPicker: { replaceBuiltInOptions: true, options: [{ model: 'gw/model-x', label: 'X', description: 'mine' }, { model: 'claude-opus-5-5', label: 'Opus (mine)' }] },
      theme: 'dark',
    })
    const picker = await view(deps, 'modelPicker')
    expect(picker).toMatchObject({ kind: 'list', value: ['gw/model-x', 'claude-opus-5-5'], defaultValue: [], effect: 'new-session' })
    expect(picker?.kind === 'list' ? picker.options.map(option => option.value) : []).toEqual(['gw/model-x', 'claude-opus-5-5', 'claude-sonnet-5-5'])
    await updateGlobalSettings({ modelPicker: ['claude-sonnet-5-5', 'gw/model-x'] }, deps)
    expect(await file(deps)).toEqual({
      modelPicker: { replaceBuiltInOptions: true, options: [{ model: 'claude-sonnet-5-5', label: 'Sonnet 5.5' }, { model: 'gw/model-x', label: 'X', description: 'mine' }] },
      theme: 'dark',
    })
    await expect(updateGlobalSettings({ modelPicker: ['gw/model-x', 'gw/model-x'] }, deps)).rejects.toThrow('Invalid value')
    await expect(updateGlobalSettings({ modelPicker: ['unknown'] }, deps)).rejects.toThrow('Invalid value')
    await expect(updateGlobalSettings({ modelPicker: 'gw/model-x' }, deps)).rejects.toThrow('Invalid value')
    await updateGlobalSettings({ modelPicker: [] }, deps)
    expect(await file(deps)).toEqual({ theme: 'dark' })
  })

  it('starts a new picker list that replaces the built-in lineup, and reads duplicate entries once', async () => {
    const deps = await setup({ keep: 1 })
    await updateGlobalSettings({ modelPicker: ['claude-sonnet-5-5'] }, deps)
    expect((await file(deps)).modelPicker).toEqual({ replaceBuiltInOptions: true, options: [{ model: 'claude-sonnet-5-5', label: 'Sonnet 5.5' }] })
    const dup = await setup({ modelPicker: { options: [{ model: 'gw/a', label: 'A1' }, { model: 'gw/a', label: 'A2' }] } })
    expect((await view(dup, 'modelPicker'))?.value).toEqual(['gw/a'])
    await updateGlobalSettings({ modelPicker: ['gw/a', 'claude-opus-5-5'] }, dup)
    expect((await file(dup)).modelPicker).toEqual({ options: [{ model: 'gw/a', label: 'A1' }, { model: 'claude-opus-5-5', label: 'Opus 5.5' }] })
  })

  it('accepts a list view and rejects a list with a non-string value', () => {
    const base = { key: 'modelPicker', kind: 'list', value: ['a'], defaultValue: [], options: [{ value: 'a', label: 'A', source: 'configured' }], effect: 'new-session' }
    expect(isGlobalSettingsView({ settings: [base] })).toBe(true)
    expect(isGlobalSettingsView({ settings: [{ ...base, value: [1] }] })).toBe(false)
  })
})
