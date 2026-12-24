/** Global settings read synchronously where the reader cannot wait: a tool
 *  row's card name (native-tool-rows.ts) and the Timeline sync mode. Both
 *  live in the plugin's settings.json, written by the Settings page
 *  (global-settings.ts); a missing or unreadable file gives the defaults. */

import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import type { RecapRouteChoice } from './constants.ts'
import { DEFAULT_TIMELINE_PROGRESS, isTimelineProgressMode, type TimelineProgressMode } from './timeline-sync.ts'

export function pluginSettingsFile(): string {
  return dshHomePath('plugins', 'dsh-claude', 'settings.json')
}

function readSettings(file: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

/** Effort levels Claude Code's settings file takes (`max` is session-only). */
const FILE_EFFORT_LEVELS = ['low', 'medium', 'high', 'xhigh'] as const
export type FileEffortLevel = (typeof FILE_EFFORT_LEVELS)[number] | 'ultracode'

/** The user's default effort in ~/.claude/settings.json (`effortLevel`, or `ultracode`), set on the Settings page;
 *  undefined when absent or not a level the file takes. */
export function claudeEffortLevel(file = join(homedir(), '.claude', 'settings.json')): FileEffortLevel | undefined {
  const settings = readSettings(file)
  // The row writes ultracode together with effortLevel xhigh; ultracode names the choice.
  if (settings.ultracode === true) return 'ultracode'
  const value = settings.effortLevel
  return FILE_EFFORT_LEVELS.includes(value as never) ? value as FileEffortLevel : undefined
}

/** Whether Claude's calls of bridged DSH tools are drawn with DSH's own cards. */
export function dshToolCardsOn(file = pluginSettingsFile()): boolean {
  return readSettings(file).dshToolCards !== 'off'
}

/** Whether a return to a session after 5 minutes away writes a recap (default on). */
export function awaySummaryOn(file = pluginSettingsFile()): boolean {
  return readSettings(file).awaySummary !== 'off'
}

/** The route that writes the recap (default: the Claude subscription). */
export function awaySummaryRoute(file = pluginSettingsFile()): RecapRouteChoice {
  return readSettings(file).awaySummaryRoute === 'opencode-go' ? 'opencode-go' : 'claude'
}

/** Whether Claude starts only from a supported region (default off, region-gate.ts). */
export function regionGuardOn(file = pluginSettingsFile()): boolean {
  return readSettings(file).regionGuard === 'on'
}

/** How much of Claude's task list goes into the Timeline tree. */
export function timelineProgressMode(file = pluginSettingsFile()): TimelineProgressMode {
  const value = readSettings(file).timelineProgress
  return isTimelineProgressMode(value) ? value : DEFAULT_TIMELINE_PROGRESS
}

/** The system prompt lines a progress mode needs; empty for the modes that ask nothing of Claude. */
/** Tree and parent of a task, read by the sync in every mode but `status`. */
const TASK_STRUCTURE_PROMPT = [
  'Task structure: give tasks of one goal the same metadata.tree = a short goal title (a new title starts a new Timeline tree; leave it out for the default tree).',
  'For a task that is a step of a larger task, set metadata.parent = the larger task\'s id. The larger task then shows the combined progress of its steps; do not report progress on it yourself.',
].join('\n')

export function timelineProgressPrompt(mode: TimelineProgressMode): string {
  if (mode === 'metadata') {
    return [
      'Task progress: when you create or update a task with TaskCreate or TaskUpdate, put its progress in metadata.',
      'Use metadata.progress = [stepsDone, stepsTotal] (numbers; stepsTotal is your current estimate), metadata.weight = relative effort (1 = a normal task), and on completion metadata.result = one sentence with the outcome.',
      'Update metadata.progress after each step you finish, in the same TaskUpdate call you would make anyway.',
      TASK_STRUCTURE_PROMPT,
    ].join('\n')
  }
  if (mode === 'tool') {
    return [
      'Task progress: your tasks are mirrored into the DSH Timeline tree as ids "claude-<task id>".',
      'After each step you finish, call mcp__dsh__timeline_tasks with { tasks: [{ id: "claude-<task id>", done: [stepsDone, stepsTotal], note: "<what changed>" }] }.',
      'When a task completes, also send details: one to three sentences with the outcome and evidence. Do not change status there; TaskUpdate owns status.',
      'Pass tree: the id of the task\'s tree, from the Timeline plan in the runtime context (the tree titled with the task\'s metadata.tree, or "Claude 待办").',
      TASK_STRUCTURE_PROMPT,
    ].join('\n')
  }
  return ''
}
