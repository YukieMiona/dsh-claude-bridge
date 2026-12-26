import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-client-connection/client'
import type { UseSidebarRightTabInfo } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { ClaudeDiffPanel, type ClaudeDiffPanelInjected, type ClaudeDiffPanelProps } from './ClaudeDiffPanel.tsx'
import { ClaudePlanPanel, type ClaudePlanPanelInjected, type ClaudePlanPanelProps } from './ClaudePlanPanel.tsx'
import { ClaudeTeammatePanel, type ClaudeTeammatePanelInjected, type ClaudeTeammatePanelProps } from './ClaudeTeammatePanel.tsx'
import type { ClaudeCodeSettingsKey } from './locales.ts'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { ClaudeTaskInfo } from '../events.ts'
import { EMPTY_CLAUDE_PROJECTION, type ClaudeClientProjection } from './projection.ts'
import { ClaudeTeamPanel } from './ClaudeTeamHeaderAction.tsx'
import type { DshChild } from './dsh-children.ts'
import { deriveTeam } from './team.ts'
import { ClaudeWorkflowsPanel, useWorkflowRuns } from './ClaudeWorkflowsPanel.tsx'

/**
 * The plugin's panels as tabs of the Host's right sidebar.
 *
 * Host 0.1.5 removed the `details` column this package used to register a
 * single panel into, and replaced it with a tabbed, splittable, floatable right
 * sidebar (`@deepseek-ai/dsh-client-ui-sidebar-right`). A panel there is a
 * tab *type*: declared once in `ctx.sidebarRightTabs`, with its body registered
 * into `sidebar.right.pane.tab` under the type's id, and opened per session
 * through `ctx.sidebarRight.openTabIn`. Reopening a type that is already open
 * focuses that tab and re-delivers the navigation params, so a second "show
 * diff" press for another root lands in the same tab.
 *
 * The Host owns fullscreen and closing now: the sidebar chrome carries its
 * own fullscreen toggle, so the panels draw none, and a panel's close button
 * closes its tab.
 */

export const CLAUDE_TAB_KINDS = {
  diff: 'claude-diff',
  plan: 'claude-plan',
  teammate: 'claude-teammate',
  team: 'claude-team',
  workflows: 'claude-workflows',
} as const

export type ClaudeTabKind = (typeof CLAUDE_TAB_KINDS)[keyof typeof CLAUDE_TAB_KINDS]

export interface ClaudeTabParams {
  readonly initialRoot?: string
  /** Teammate task id the teammate tab shows. */
  readonly teammate?: string
}

/** What every tab body is handed beside the Host's standard props. */
export interface ClaudeTabFace {
  /** Report the tab this body occupies, and `undefined` when it unmounts;
   *  this is how the header toggles learn what to close. */
  noteTab(tabId: string | undefined): void
}

/** The tab-open state one header toggle observes for one session. */
export interface ClaudeTabOpenSource {
  subscribe(listener: () => void): () => void
  getSnapshot(): boolean
}

export interface ClaudeSidebarTabs {
  open(kind: ClaudeTabKind, sessionId: string, params: ClaudeTabParams): void
  close(kind: ClaudeTabKind, sessionId: string): void
  toggle(kind: ClaudeTabKind, sessionId: string, params: ClaudeTabParams): void
  isOpen(kind: ClaudeTabKind, sessionId: string): boolean
  sourceFor(kind: ClaudeTabKind, sessionId: string): ClaudeTabOpenSource
}

type Translate = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>) => string

export interface ClaudeSidebarTabOptions {
  t: Translate
  namespace: 'settings.claude-code'
  /** Per-session extras for the diff body; the rest comes from the tab. */
  diffFace: (sessionId: string) => Pick<ClaudeDiffPanelInjected, 'submitPrompt'>
  /** The session's DSH subagents for the Team tab, and how to open one. */
  dshChildren?: {
    use: (sessionId: string) => readonly DshChild[]
    /** Open `child` of `parentSessionId` by its full address, as the Host's own list does. */
    open: (parentSessionId: string, child: DshChild) => void
    /** Load the parent's catalog; the Host's list does this before it reads it. */
    refresh: (parentSessionId: string) => void
  }
}

/** Which tab (if any) each kind currently occupies, per session. */
class TabOccupancy {
  readonly #byKey = new Map<string, string>()
  readonly #listeners = new Map<string, Set<() => void>>()

  static key(kind: ClaudeTabKind, sessionId: string): string {
    // A separator no kind or session id can contain, written as an escape so
    // the source stays text: a literal NUL here made git treat the file as binary.
    return `${kind}\0${sessionId}`
  }

  tabId(kind: ClaudeTabKind, sessionId: string): string | undefined {
    return this.#byKey.get(TabOccupancy.key(kind, sessionId))
  }

  note(kind: ClaudeTabKind, sessionId: string, tabId: string | undefined): void {
    const key = TabOccupancy.key(kind, sessionId)
    const previous = this.#byKey.get(key)
    if (tabId === undefined) this.#byKey.delete(key)
    else this.#byKey.set(key, tabId)
    if (previous === tabId) return
    for (const listener of this.#listeners.get(key) ?? []) listener()
  }

  source(kind: ClaudeTabKind, sessionId: string): ClaudeTabOpenSource {
    const key = TabOccupancy.key(kind, sessionId)
    return {
      subscribe: listener => {
        let set = this.#listeners.get(key)
        if (set === undefined) {
          set = new Set()
          this.#listeners.set(key, set)
        }
        set.add(listener)
        return () => { set.delete(listener) }
      },
      getSnapshot: () => this.#byKey.has(key),
    }
  }
}

/** Bind a panel body to the tab it lives in: report occupancy, and map the
 *  tab surface onto the panel's close / maximize props. */
function useClaudeTab(useTabInfo: UseSidebarRightTabInfo, noteTab: ClaudeTabFace['noteTab']) {
  const info = useTabInfo()
  const tabId = info.tab.id
  useEffect(() => {
    noteTab(tabId)
    return () => { noteTab(undefined) }
  }, [noteTab, tabId])
  const actions = info.tab.actions
  const closeDetails = useCallback(() => { actions.close() }, [actions])
  return {
    closeDetails,
    tabId,
    params: (info.tab.navigation.params ?? {}) as ClaudeTabParams,
  }
}

type TabBodyProps<P> = Omit<P, 'closeDetails'> & ClaudeTabFace & {
  useTabInfo: UseSidebarRightTabInfo
}

/** The Host draws an open tab again after a page reload, before the first
 *  snapshot of its session arrives. A panel closes its tab when there is
 *  nothing to show, so it is not mounted until that is known. For the diff
 *  this is later: the first snapshot can come before the repository is read. */
export function ClaudeDiffTab({ useTabInfo, noteTab, ...panel }: TabBodyProps<ClaudeDiffPanelProps>) {
  const { closeDetails, params } = useClaudeTab(useTabInfo, noteTab)
  const known = panel.useClaudeProjection(value => value !== EMPTY_CLAUDE_PROJECTION && !(value.owned && value.repository === undefined))
  if (!known) return null
  return <ClaudeDiffPanel
    {...panel}
    closeDetails={closeDetails}
    {...(params.initialRoot === undefined ? {} : { initialRoot: params.initialRoot })}
  />
}

export function ClaudePlanTab({ useTabInfo, noteTab, ...panel }: TabBodyProps<ClaudePlanPanelProps>) {
  const { closeDetails } = useClaudeTab(useTabInfo, noteTab)
  const known = panel.useClaudeProjection(value => value !== EMPTY_CLAUDE_PROJECTION)
  if (!known) return null
  return <ClaudePlanPanel {...panel} closeDetails={closeDetails} />
}

/** The Host restores an open tab after a page reload without its navigation
 *  params, so a Teammate tab forgot whose conversation it showed ("no longer
 *  on the task board"). The id is kept per tab in the page's storage. */
const TEAMMATE_TAB_KEY = 'dsh-claude:teammate-tabs'
const MAX_REMEMBERED_TEAMMATE_TABS = 50

function rememberedTeammates(): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(TEAMMATE_TAB_KEY) ?? '{}')
    return parsed !== null && typeof parsed === 'object' ? parsed as Record<string, string> : {}
  } catch {
    return {}
  }
}

export function teammateOfTab(tabId: string, fromParams: string | undefined): string {
  const remembered = rememberedTeammates()
  if (fromParams === undefined || fromParams === '') return remembered[tabId] ?? ''
  if (remembered[tabId] !== fromParams) {
    const entries = Object.entries({ ...remembered, [tabId]: fromParams }).slice(-MAX_REMEMBERED_TEAMMATE_TABS)
    try {
      globalThis.localStorage?.setItem(TEAMMATE_TAB_KEY, JSON.stringify(Object.fromEntries(entries)))
    } catch {
      // Storage full or blocked: the tab still shows its teammate until a reload.
    }
  }
  return fromParams
}

export function ClaudeTeammateTab({ useTabInfo, noteTab, ...panel }: TabBodyProps<Omit<ClaudeTeammatePanelProps, 'taskId'>>) {
  const { closeDetails, params, tabId } = useClaudeTab(useTabInfo, noteTab)
  return <ClaudeTeammatePanel {...panel} closeDetails={closeDetails} taskId={teammateOfTab(tabId, params.teammate)} />
}

/** The session's Claude Agent Team, beside the chat. A member opens its own
 *  Teammate tab; the Team tab stays. */
const NO_CHILDREN = (): readonly DshChild[] => []

export function ClaudeTeamTab({ useTabInfo, noteTab, t, openTeammate, useClaudeProjection, sessionId, useDshChildren = NO_CHILDREN, openChild, refreshChildren }: TabBodyProps<{
  t: Translate
  openTeammate: (taskId: string) => void
  useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
  closeDetails: () => void
  sessionId: string
  useDshChildren?: (sessionId: string) => readonly DshChild[]
  openChild?: (child: DshChild) => void
  refreshChildren?: () => void
}>) {
  useClaudeTab(useTabInfo, noteTab)
  const dshChildren = useDshChildren(sessionId)
  // Once per session: the face may be rebuilt on every render, and a refresh
  // that changes the list would then run again without end.
  const refreshRef = useRef(refreshChildren)
  refreshRef.current = refreshChildren
  useEffect(() => { refreshRef.current?.() }, [sessionId])
  const activities = useClaudeProjection(projection => projection.activities)
  const tasks = useClaudeProjection(projection => projection.tasks?.tasks ?? NO_TASKS)
  const leadRunning = useClaudeProjection(projection => projection.permissionMode?.locked === true)
  const team = useMemo(() => deriveTeam(activities, tasks), [activities, tasks])
  return <ClaudeTeamPanel t={t} team={team} openTeammate={openTeammate} leadRunning={leadRunning} dshChildren={dshChildren} {...(openChild === undefined ? {} : { openChild })} />
}

/** The session's Workflow runs, beside the chat. An agent opens a Teammate tab. */
export function ClaudeWorkflowsTab({ useTabInfo, noteTab, t, openTeammate, useClaudeProjection }: TabBodyProps<{
  t: Translate
  openTeammate: (taskId: string) => void
  useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
  closeDetails: () => void
}>) {
  useClaudeTab(useTabInfo, noteTab)
  const runs = useWorkflowRuns(useClaudeProjection)
  return <ClaudeWorkflowsPanel t={t} runs={runs} openAgent={openTeammate} />
}

const NO_TASKS: readonly ClaudeTaskInfo[] = []

/** Declare the tab types and their bodies; returns the per-session
 *  open / close / toggle face the rest of the client drives them through. */
export function registerClaudeSidebarTabs(ctx: ClientContext, options: ClaudeSidebarTabOptions): ClaudeSidebarTabs {
  const { t, namespace } = options
  const occupancy = new TabOccupancy()
  const faceFor = (kind: ClaudeTabKind, sessionId: string): ClaudeTabFace => ({
    noteTab: tabId => { occupancy.note(kind, sessionId, tabId) },
  })

  const titles: Record<ClaudeTabKind, () => string> = {
    [CLAUDE_TAB_KINDS.diff]: () => t('diffTabTitle'),
    [CLAUDE_TAB_KINDS.plan]: () => t('planPanelTitle'),
    [CLAUDE_TAB_KINDS.teammate]: () => t('teammatePanelTitle'),
    [CLAUDE_TAB_KINDS.team]: () => t('teamTrigger'),
    [CLAUDE_TAB_KINDS.workflows]: () => t('workflowsTrigger'),
  }
  for (const kind of Object.values(CLAUDE_TAB_KINDS)) {
    ctx.effect(() => ctx.sidebarRightTabs.register({
      id: kind,
      kind,
      priority: 'extension',
      title: titles[kind],
    }), `dsh-claude: ${kind} tab type`)
  }

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: CLAUDE_TAB_KINDS.diff,
    locale: namespace,
    inject: (sessionId: string) => ({ t, sessionId, ...faceFor(CLAUDE_TAB_KINDS.diff, sessionId), ...options.diffFace(sessionId) }),
  }, ClaudeDiffTab))
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: CLAUDE_TAB_KINDS.plan,
    locale: namespace,
    inject: (sessionId: string): Omit<ClaudePlanPanelInjected, 'closeDetails'> & ClaudeTabFace => (
      { t, sessionId, ...faceFor(CLAUDE_TAB_KINDS.plan, sessionId) }
    ),
  }, ClaudePlanTab))
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: CLAUDE_TAB_KINDS.teammate,
    locale: namespace,
    inject: (sessionId: string): Omit<ClaudeTeammatePanelInjected, 'closeDetails' | 'taskId'> & ClaudeTabFace => (
      { t, ...faceFor(CLAUDE_TAB_KINDS.teammate, sessionId) }
    ),
  }, ClaudeTeammateTab))

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: CLAUDE_TAB_KINDS.team,
    locale: namespace,
    inject: (sessionId: string) => ({
      t,
      ...faceFor(CLAUDE_TAB_KINDS.team, sessionId),
      openTeammate: (taskId: string) => { open(CLAUDE_TAB_KINDS.teammate, sessionId, { teammate: taskId }) },
      sessionId,
      ...(options.dshChildren === undefined ? {} : {
        useDshChildren: options.dshChildren.use,
        openChild: (child: DshChild) => { options.dshChildren?.open(sessionId, child) },
        refreshChildren: () => { options.dshChildren?.refresh(sessionId) },
      }),
    }),
  }, ClaudeTeamTab))

  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: CLAUDE_TAB_KINDS.workflows,
    locale: namespace,
    inject: (sessionId: string) => ({
      t,
      ...faceFor(CLAUDE_TAB_KINDS.workflows, sessionId),
      openTeammate: (taskId: string) => { open(CLAUDE_TAB_KINDS.teammate, sessionId, { teammate: taskId }) },
    }),
  }, ClaudeWorkflowsTab))

  const open = (kind: ClaudeTabKind, sessionId: string, params: ClaudeTabParams): void => {
    ctx.sidebarRight.openTabIn(sessionId as SessionId, kind, { params: params as never })
  }
  const close = (kind: ClaudeTabKind, sessionId: string): void => {
    const tabId = occupancy.tabId(kind, sessionId)
    if (tabId !== undefined) ctx.sidebarRight.closeIn(sessionId as SessionId, tabId as never)
  }
  return {
    open,
    close,
    toggle: (kind, sessionId, params) => {
      if (occupancy.tabId(kind, sessionId) === undefined) open(kind, sessionId, params)
      else close(kind, sessionId)
    },
    isOpen: (kind, sessionId) => occupancy.tabId(kind, sessionId) !== undefined,
    sourceFor: (kind, sessionId) => occupancy.source(kind, sessionId),
  }
}
