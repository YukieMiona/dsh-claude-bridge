import type { ConnectionHandle } from '@deepseek-ai/dsh-client-connection/client'
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-client-connection/client'
import type { ISessions, SessionBinding } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionInput } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client'

/** What `sessions.scope()` hands back; see {@link sessionInput}. */
type SessionScope = NonNullable<ReturnType<ISessions['scope']>>
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-input-trigger/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { claudeActivityStepDefinition, claudeCallDefinition, claudeProseDefinition, claudeRecapDefinition, claudeTurnDefinition, watchClaudeProse } from './conversation-sidecar.ts'
import { ClaudeActivityTail, type ClaudeActivityTailInjected } from './ClaudeActivityTail.tsx'
import { ClaudeActivityNode, ClaudeCallNode, ClaudeProseNode, type ClaudeActivityNodeInjected } from './ClaudeActivityNode.tsx'
import { ClaudeRecapNode } from './ClaudeRecapNode.tsx'
import { watchAwayRecap } from './away-recap.ts'
import { backgroundToolCall } from './background-task-api.ts'
import { cachedExists, sessionFileAddress, type FileMentionSource } from './file-mentions.ts'
import { ClaudeCodeSettings, startClientSettings, type ClaudeCodeSettingsInjected, type PluginConfigForm } from './ClaudeCodeSettings.tsx'
import { ClaudeQuotaAlert, type ClaudeQuotaAlertInjected } from './ClaudeQuotaAlert.tsx'
import { hostCallSignal } from './plugin-transport.ts'
import { PLUGIN_PACKAGE_NAME } from '../constants.ts'
import { ClaudePlanHeaderAction, type ClaudePlanHeaderActionInjected } from './ClaudePlanHeaderAction.tsx'
import { ClaudeRepositoryLine, ClaudeRepositoryStatus, type ClaudeRepositoryStatusInjected } from './ClaudeRepositoryStatus.tsx'
import { ClaudeWorkingDock, type ClaudeWorkingDockInjected } from './ClaudeWorkingDock.tsx'
import { ClaudeCompactCard, type ClaudeCompactCardInjected } from './ClaudeCompactCard.tsx'
import { ClaudeReviewComments, type ClaudeReviewCommentsInjected } from './ClaudeReviewComments.tsx'
import { CLAUDE_TAB_KINDS, registerClaudeSidebarTabs } from './sidebar-tabs.tsx'
import { dshChildrenHook, type ChildModelStore } from './dsh-children.ts'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import { ClaudeSelectionAsk } from './ClaudeSelectionAsk.tsx'
import { claudeBootCheckFindings } from './boot-check.ts'
import { watchClaudeComposerBar } from './composer-style-probe.ts'
import { createClaudeDiagnosticsReporter } from './client-diagnostics.ts'
import { ClaudeRewind, EMPTY_CHAT_VIEW, type ClaudeChatSource, type ClaudeChatView, type ClaudeRewindInjected } from './ClaudeRewind.tsx'
import { ClaudeHeroRepositoryControls, type ClaudeHeroRepositoryControlsInjected } from './ClaudeHeroRepositoryControls.tsx'
import { ClaudeDiffHeaderAction, type ClaudeDiffHeaderActionInjected } from './ClaudeDiffHeaderAction.tsx'
import { ClaudeTeamHeaderAction, type ClaudeTeamHeaderActionInjected } from './ClaudeTeamHeaderAction.tsx'
import { ClaudeWorkflowsHeaderAction, type ClaudeWorkflowsHeaderActionInjected } from './ClaudeWorkflowsPanel.tsx'
import { ClaudeAgentPresetLabel, type ClaudeAgentPresetLabelInjected } from './ClaudeAgentPresetLabel.tsx'
import { AgentPresetRoster, type AgentPresetRosterApi } from './agent-preset-roster.ts'
import { ClaudeProjectionStore, type ClaudeProjectionSource } from './projection.ts'
import { createClaudeCommandSource } from './claude-command-source.ts'
import { askSideQuestion, closeSideQuestion } from './side-question.ts'
import { ClaudeSideQuestion, type ClaudeSideQuestionInjected } from './ClaudeSideQuestion.tsx'
import { ClaudePromptSaveAction, type ClaudePromptSaveActionInjected } from './ClaudePromptSaveAction.tsx'
import { ClaudePermissionSelect, type ClaudePermissionSelectInjected } from './ClaudePermissionSelect.tsx'
import { setClaudePermissionMode } from './permission-mode-api.ts'
import { ClaudePromptRefineAction, type ClaudePromptRefineActionInjected } from './ClaudePromptRefineAction.tsx'
import { ClaudePromptSuggestion, type ClaudePromptSuggestionInjected } from './ClaudePromptSuggestion.tsx'
import { createClaudePromptSource } from './claude-prompt-source.ts'
import { restyleHostChrome } from './host-chrome.ts'
import { bindRepositoryLease, prepareRepository, sweepWorktrees, type RepositoryPreparationStage } from './repository-setup-api.ts'
import { assignJiraTicket, ticketContext, ticketPrompt } from './jira-api.ts'
import { en, zh, type ClaudeCodeSettingsKey } from './locales.ts'
import { mainSessionId } from './main-session.ts'
import { browserTabMarkEnvironment, watchTabMark, type NoticeSessionList, type NoticeStatusTable } from './session-notices.ts'
import { releaseAfterSubmission, retainForHandoff } from './session-handoff.ts'
import { createOverlayChannel } from './ClaudePromptList.tsx'
import { ClaudeHistorySearch } from './ClaudeHistorySearch.tsx'
import { historyRows, listedDirectory, PromptHistory, type DirectoryListState } from './prompt-history.ts'
import { watchFirstInput } from './warm-start.ts'
import { installComposerKeys, registerFixedRows, watchEscapeSequence, type FixedInput, type FixedRow, type FixedRowsHost } from './composer-keys.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

interface UiSessionFace {
  provide(descriptor: {
    hooks: string[]
    resolve(binding: SessionBinding): { hooks: { claudeProjection: ClaudeProjectionSource } }
  }): () => void
}

interface UiConversationFace {
  events: {
    register(definition: unknown): () => void
  }
  /** Throws for a session the Controller does not hold, so callers must guard. */
  binding(sessionId: string): {
    target(target: string): { subscribe(listener: () => void): () => void; getSnapshot(): unknown }
  }
}

/** The Host shortcuts service (dsh-client-shortcuts), read structurally. */
interface ShortcutsFace extends FixedRowsHost {
  readonly runtime: 'web' | 'desktop'
  readonly stopSequenceMs: number
  observeFixedInput(listener: (input: FixedInput) => void): () => void
}

interface UiWorkspaceFace {
  connectWorkspace?(workspaceId: string): Promise<SessionId>
  openSession?(sessionId: SessionId): void
}

interface AgentPresetRemote {
  list(): Promise<{ ok: true; value: { presets: readonly import('./agent-preset-roster.ts').AgentPresetRow[] } } | { ok: false }>
  select(sessionId: string, agentPreset: string): Promise<{ ok: true; value: string } | { ok: false; error: { message: string } }>
}

interface RemoteFace {
  agentPresets: AgentPresetRemote
  /** Host `dsh-api-session-controller`: one history page of a session's log. */
  session?: {
    events(request: { address: { kind: 'session'; sessionId: string }; maxMessages: number }, cancel: AbortSignal):
      Promise<{ ok: true; value: { records: readonly unknown[] } } | { ok: false }>
  }
  /** Host `dsh-api-workspace-files`; absent when the bundle leaves it out. */
  workspaceFiles?: { stat(sessionId: string, path: string, signal?: AbortSignal): Promise<{ ok: boolean }> }
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'settings.claude-code': ClaudeCodeSettingsKey
  }
}

export const name = 'dsh-claude-client'

export const inject = ['slots', 'locale', 'remote', 'remote.agentPresets', 'remote.workspaceFiles', 'remote.session', 'sessions', 'uiSession', 'uiConversation', 'workspaces', 'inputTriggers', 'conversation', 'connection', 'sidebarRight', 'sidebarRightTabs']

/** Resolve one session's composer facade.
 *
 *  `sessions.scope()` returns the client runtime's AgentContext, and the
 *  conversation package -- a release ahead of the runtime in the graph the Host
 *  itself ships -- types `input.for` against a Context whose `remote` has since
 *  gained `$stream` and `$host`. It is the same object at runtime; only the two
 *  declarations disagree, and they disagree inside the Host too, so the cast
 *  lives here once instead of at all nine call sites. */
function sessionInput(conversation: IConversation, scope: SessionScope): SessionInput {
  return conversation.input.for(scope as never)
}

export function apply(ctx: Context): void {
  const namespace = 'settings.claude-code'
  const diagnostics = createClaudeDiagnosticsReporter()
  // Assert the Host still matches this package's assumptions. The Desktop build
  // ships no type declarations, so tsc validates against whatever @deepseek-ai/*
  // happens to be installed rather than the Host this runs inside; drift is
  // invisible until a feature silently stops appearing.
  for (const finding of claudeBootCheckFindings({
    services: [...inject, 'uiWorkspace'],
    resolve: name => ctx.get(name),
  })) diagnostics.report('boot-check', finding)
  // The scoped custom properties cannot be read here: the Host publishes them
  // onto the composer subtree, and inheritance means only an element inside it
  // sees one. Probe the plugin's own bar once it mounts instead.
  ctx.effect(() => watchClaudeComposerBar(finding => {
    diagnostics.report('boot-check', finding)
  }), 'dsh-claude: composer style drift probe')
  ctx.effect(() => ctx.locale.register(namespace, { zh, en }), 'dsh-claude: client copy')
  const t = ctx.locale.bind(namespace) as ClaudeCodeSettingsInjected['t']
  ctx.effect(() => restyleHostChrome(() => t('presetClaudeDescription')), 'dsh-claude: Host chrome restyling')
  // A carrier that loses a line leaves the projection quietly behind the
  // server; the store resyncs itself, and says so here rather than letting a
  // finished tool group pulse forever with a clean log.
  const projections = new ClaudeProjectionStore({
    report: (kind, detail) => { diagnostics.report(kind, detail) },
  })
  ctx.effect(() => ctx.inputTriggers.registerSource(createClaudeCommandSource(ctx, projections, {
    description: () => t('sideQuestionDescription'),
    hint: () => t('sideQuestionHint'),
    usage: () => t('sideQuestionUsage'),
    failed: () => t('askFailed'),
    ask: askSideQuestion,
  }, name => t('commandNoAttachments', { name }))), 'dsh-claude: Claude slash source')
  // ponytail: the group title is fixed at registration, so a language switch
  // needs a reload to relabel it; subscribe to the locale if anyone minds.
  ctx.effect(() => ctx.inputTriggers.registerSource(createClaudePromptSource(t('promptSource'))), 'dsh-claude: Claude prompt source')
  const sessions = ctx.get('sessions') as ISessions | undefined
  ctx.effect(() => startClientSettings(sessions?.list), 'dsh-claude: client settings at boot')
  const workspaces = ctx.get('workspaces') as IWorkspaces | undefined
  // Desktop 0.1.2 split the Workspace runtime in two: the `workspaces`
  // controller kept create/delete/list, while `connectWorkspace` moved to a
  // new `uiWorkspace` service. Host 0.1.7 also moved opening a Session there
  // (`sessions.open` is gone). The package ships no client declarations, so
  // this seat is typed locally.
  const uiWorkspace = ctx.get('uiWorkspace') as UiWorkspaceFace | undefined
  const connectWorkspace = uiWorkspace?.connectWorkspace?.bind(uiWorkspace)
  // A notice or a link can name a session the list does not hold (archived,
  // deleted); the Host throws then, and at boot that failed the whole plugin.
  const openSession = (id: SessionId): void => {
    try {
      // A new navigation aborts the Host's own start-up restore when it is
      // still waiting on the network, so the restore cannot replace this
      // session with the previous tab afterwards.
      ;(ctx.get('layout') as { beginNavigation?: () => AbortSignal } | undefined)?.beginNavigation?.()
      uiWorkspace?.openSession?.(id)
    } catch (error) {
      console.warn(`dsh-claude: cannot open session ${id}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  // Tab mark for every top-level session, DeepSeek ones too.
  // The status table is the Host's own (ui-session-status); reading it here
  // keeps the plugin off any timer.
  // Optional: a profile without the status table (any but the Web bundle)
  // keeps the rest of this plugin; a hard inject would hold it all pending.
  if (sessions !== undefined && typeof document !== 'undefined') ctx.inject(['uiSession.sessionStatus'], inner => {
    const sessionStatus = (inner.get('uiSession') as { sessionStatus?: NoticeStatusTable } | undefined)?.sessionStatus
    if (sessionStatus === undefined) return
    const list = sessions.list as unknown as NoticeSessionList
    inner.effect(() => watchTabMark({
      status: sessionStatus,
      sessions: list,
      onScreen: () => mainSessionId(sessions.list.getSnapshot()),
      env: browserTabMarkEnvironment(),
    }), 'dsh-claude: tab mark')
    inner.effect(() => watchAwayRecap({
      sessions: list,
      onScreen: () => mainSessionId(sessions.list.getSnapshot()),
      env: browserTabMarkEnvironment(),
    }), 'dsh-claude: away recap')
  })
  // Deleting a workspace only mutates the durable registry -- no agent edge,
  // no server-side event -- so the Host would never tell the plugin its
  // worktree is now unclaimed. Watching the list here is the only place that
  // knows, and the kick spares the user the sweep interval.
  if (workspaces !== undefined) {
    ctx.effect(() => {
      let known = new Set(workspaces.list.getSnapshot().items.map(item => item.workspaceId))
      return workspaces.list.subscribe(() => {
        const next = new Set(workspaces.list.getSnapshot().items.map(item => item.workspaceId))
        const removed = [...known].some(id => !next.has(id))
        known = next
        if (removed) void sweepWorktrees().catch(() => undefined)
      })
    }, 'dsh-claude: worktree sweep on workspace deletion')
  }
  const conversation = ctx.get('conversation') as IConversation | undefined
  const connection = ctx.get('connection') as ConnectionHandle | undefined
  const remote = ctx.get('remote') as RemoteFace | undefined
  /** Send a message that the person did not type. It goes past the composer:
   *  the draft and its attachments leave only when the person sends them. */
  const sendMessage = async (sessionId: string, text: string): Promise<void> => {
    const scope = sessions?.scope(sessionId as SessionId)
    if (scope === undefined) throw new Error('Claude session is unavailable')
    await (ctx.extend(scope) as unknown as { conversation: { send(line: string): Promise<unknown> } }).conversation.send(text)
  }
  const sending = new Map<string, Promise<boolean>>()
  /** `sendMessage` for a button. A second click while the same text is on its
   *  way joins the first. Answers whether the Host took the message; the Host
   *  shows a refusal itself. */
  const submitPromptFor = (sessionId: string): ((text: string) => Promise<boolean>) | undefined => {
    if (sessions === undefined || conversation === undefined) return undefined
    return (text) => {
      const key = `${sessionId}\n${text}`
      const started = sending.get(key)
      if (started !== undefined) return started
      const sent = sendMessage(sessionId, text).then(() => true, () => false).finally(() => { sending.delete(key) })
      sending.set(key, sent)
      return sent
    }
  }
  /** Put text in the composer without sending it, below what is typed there. */
  const addToDraft = conversation === undefined ? undefined : (sessionId: string, text: string): void => {
    const scope = sessions?.scope(sessionId as SessionId)
    if (scope === undefined) return
    const input = sessionInput(conversation, scope)
    const current = input.state.getSnapshot().draft
    input.setDraft(current.trim() === '' ? text : `${current}\n\n${text}`)
  }
  const uiSession = ctx.get('uiSession') as UiSessionFace | undefined
  if (uiSession !== undefined) {
    const watching = new Map<SessionBinding, () => void>()
    ctx.effect(() => () => {
      for (const stop of watching.values()) stop()
      watching.clear()
    }, 'dsh-claude: live prose subscriptions')
    ctx.effect(() => uiSession.provide({
      hooks: ['claudeProjection'],
      resolve(binding) {
        if (binding.eventSource !== undefined && !watching.has(binding)) {
          const stop = watchClaudeProse(binding.eventSource)
          watching.set(binding, stop)
          binding.ctx.effect(() => () => {
            if (watching.delete(binding)) stop()
          }, 'dsh-claude: live prose in this session')
        }
        return { hooks: { claudeProjection: projections.source(binding.sessionId) } }
      },
    }), 'dsh-claude: sidecar projection provider')
  }
  ctx.effect(() => () => projections.dispose(), 'dsh-claude: sidecar projection lifecycle')
  // Desktop 2.0 publishes the target-neutral Conversation registry through
  // uiConversation. Registering against the removed conversationEvents service
  // never fires, leaving a live sidecar projection with no custom Chat nodes.
  const uiConversation = ctx.get('uiConversation') as UiConversationFace | undefined
  if (uiConversation !== undefined) {
    ctx.effect(() => uiConversation.events.register(claudeTurnDefinition), 'dsh-claude: Claude turn marker')
    ctx.effect(() => uiConversation.events.register(claudeActivityStepDefinition), 'dsh-claude: Claude activity flow node')
    ctx.effect(() => uiConversation.events.register(claudeProseDefinition), 'dsh-claude: Claude prose between tool cards')
    ctx.effect(() => uiConversation.events.register(claudeCallDefinition), 'dsh-claude: plugin-drawn calls in call order')
    ctx.effect(() => uiConversation.events.register(claudeRecapDefinition), 'dsh-claude: away recap line')
  }
  // The transcript node is always registered. Which renderer actually draws a
  // step is decided from the step's own records, not from a Client-side copy
  // of the setting: the Host switches on the next turn while a running Client
  // would keep a boot-time decision, and disagreeing draws everything twice.
  // A step the Host drew natively folds to no items and the node renders null.
  // One source per Session: its identity keys every message's lookups, and
  // its cache spares re-asking the Host about a path each render.
  const fileSources = new Map<string, FileMentionSource>()
  const filesFor = (sessionId: string): FileMentionSource | undefined => {
    const workspaceFiles = remote?.workspaceFiles
    if (workspaceFiles === undefined) return undefined
    let source = fileSources.get(sessionId)
    if (source === undefined) {
      source = {
        exists: cachedExists(async path => (await workspaceFiles.stat(sessionId, path)).ok),
        open: (path, line) => ctx.sidebarRight.openResourceIn(
          sessionId as SessionId,
          sessionFileAddress(sessionId, path),
          line === undefined ? undefined : { params: { line } as never },
        ),
      }
      fileSources.set(sessionId, source)
    }
    return source
  }
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'claude-activity-step',
    locale: namespace,
    // A running root Bash card offers the terminal's Ctrl+B.
    inject: (sessionId: string): ClaudeActivityNodeInjected => {
      const files = filesFor(sessionId)
      return {
        backgroundCall: toolUseId => backgroundToolCall(sessionId, toolUseId),
        openAgent: agentId => { sidebarTabs.open(CLAUDE_TAB_KINDS.teammate, sessionId, { teammate: agentId }) },
        ...(files === undefined ? {} : { files }),
      }
    },
  }, ClaudeActivityNode))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'claude-call',
    locale: namespace,
    inject: (sessionId: string): ClaudeActivityNodeInjected => {
      const files = filesFor(sessionId)
      return {
        backgroundCall: toolUseId => backgroundToolCall(sessionId, toolUseId),
        openAgent: agentId => { sidebarTabs.open(CLAUDE_TAB_KINDS.teammate, sessionId, { teammate: agentId }) },
        ...(files === undefined ? {} : { files }),
      }
    },
  }, ClaudeCallNode))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'claude-prose',
    locale: namespace,
    inject: (sessionId: string): { files?: FileMentionSource } => {
      const files = filesFor(sessionId)
      return files === undefined ? {} : { files }
    },
  }, ClaudeProseNode))
  ctx.slots.inject('conversation.chat.node', () => ctx.slots.register({
    name: 'conversation.chat.node',
    key: 'claude-recap',
    locale: namespace,
  }, ClaudeRecapNode))
  // Host 0.1.5 has no details column: the panels are tab types of the
  // right sidebar, declared once here and opened per session below.
  // DSH subagents a Claude lead started over mcp__dsh: Host child sessions,
  // read from the Host list and status table as its own subagents section does.
  // The status table is a nested service: read through ctx.get it throws
  // "cannot get property uiSession.sessionStatus without inject", which
  // crashed the whole header row (2026-12-10). Held here once injected.
  type ChildStatusTable = Parameters<typeof dshChildrenHook>[1] extends () => infer S ? S : never
  let childStatus: ChildStatusTable = undefined
  // Optional, as for the session notices above: a profile without the table keeps the list's own flag.
  if (sessions !== undefined && typeof document !== 'undefined') ctx.inject(['uiSession.sessionStatus'], inner => {
    childStatus = (inner.get('uiSession') as { sessionStatus?: ChildStatusTable } | undefined)?.sessionStatus
    inner.effect(() => () => { childStatus = undefined }, 'dsh-claude: subagent status table')
  })
  let childModels: ChildModelStore | undefined
  if (sessions !== undefined && typeof document !== 'undefined') ctx.inject(['modelDirectories'], inner => {
    childModels = (inner.get('modelDirectories') as { catalogState?: ChildModelStore } | undefined)?.catalogState
    inner.effect(() => () => { childModels = undefined }, 'dsh-claude: subagent model catalog')
  })
  const useDshChildren = dshChildrenHook(
    sessions?.list as unknown as Parameters<typeof dshChildrenHook>[0],
    () => childStatus,
    () => childModels,
  )
  const sidebarTabs = registerClaudeSidebarTabs(ctx, {
    t,
    namespace,
    diffFace: sessionId => {
      const submitPrompt = submitPromptFor(sessionId)
      return submitPrompt === undefined ? {} : { submitPrompt }
    },
    dshChildren: {
      use: useDshChildren,
      // The full address: a bare id the Host's list no longer holds is refused
      // ("unknown session"), and this child may be pruned from it.
      open: (parentSessionId, child) => {
        try {
          ;(ctx.get('layout') as { beginNavigation?: () => AbortSignal } | undefined)?.beginNavigation?.()
          ;(uiWorkspace as { openSession?: (target: unknown) => void } | undefined)?.openSession?.({ parentSessionId, childSessionId: child.id, mode: child.mode })
        } catch (error) {
          ctx.logger?.warn?.(`dsh-claude: could not open subagent ${child.id}: ${error instanceof Error ? error.message : String(error)}`)
        }
      },
      refresh: parentSessionId => {
        void (sessions as { refreshProjections?: (id: string) => Promise<unknown> } | undefined)?.refreshProjections?.(parentSessionId)?.catch?.(() => {})
      },
    },
  })
  const openDiffPanel = (sessionId: string, initialRoot?: string): void => {
    sidebarTabs.open(CLAUDE_TAB_KINDS.diff, sessionId, initialRoot === undefined ? {} : { initialRoot })
  }
  // Every Slot entry crash, not just the one this package knows how to recover.
  // The Host catches these and drops the entry, so an untold crash reads as
  // "the feature quietly vanished" — which is how each Desktop 2.0 breakage in
  // this package presented, with a clean Host log and a healthy boot report.
  ctx.effect(() => ctx.slots.onEntryError((key, entry, error) => {
    // Host 0.1.7 also reports Factory definitions, which carry a name, not options.
    const label = 'options' in entry ? entry.options.id : entry.name
    const id = label === undefined ? '' : ` id="${String(label)}"`
    const message = error instanceof Error
      ? `${error.message}
${error.stack ?? ''}`
      : String(error)
    diagnostics.report('slot-entry-crashed', `slot "${key}"${id}: ${message}`)
  }), 'dsh-claude: Slot entry failure reporting')
  ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
    name: 'conversation.chat.turnTail',
    id: 'claude-activity-tail',
    inject: (sessionId: string): ClaudeActivityTailInjected => ({
      t,
      openDiff: initialRoot => { openDiffPanel(sessionId, initialRoot) },
    }),
  }, ClaudeActivityTail))
  // Icon-only diff trigger in the Session header's right-aligned utility
  // group. The action row next to the title is left-aligned (it rides inside
  // the flex:1 title cluster), so the utilities group is the actual top-right
  // corner — the seat the Host's hidden Session log capsule used to hold.
  // Shadow the Host's header preset label: same slot id, lower priority, so
  // one cell renders and it is this one. Only two things change — the native
  // `title` popup becomes the DSH tooltip bubble, and the Claude preset gets
  // its own mark instead of the generic preset glyph. Everything else is
  // reproduced, because this entry renders in every Session, not only
  // plugin-owned ones.
  if (remote !== undefined) {
    const roster = new AgentPresetRoster(remote.agentPresets as AgentPresetRosterApi)
    const hostT = ctx.locale.bind('settings.agentPreset')
    ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
      name: 'conversation.session.header.actions',
      id: 'agent-preset',
      order: -10,
      priority: -10,
      locale: namespace,
      inject: (): ClaudeAgentPresetLabelInjected => ({
        t,
        hostT: key => hostT(key as never),
        roster: { subscribe: roster.subscribe, getSnapshot: roster.getSnapshot, load: () => roster.load() },
      }),
    }, ClaudeAgentPresetLabel))
  }
  // Claude Code's own Agent Team in the Host roster's seat (its `agent-team`
  // entry sits at order -20 in this row and is hidden for Claude sessions by
  // host-chrome.ts): members, the shared task list, and mail, with a teammate
  // tab per member.
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions',
    id: 'claude-team',
    order: -19,
    locale: namespace,
    inject: (sessionId: string): ClaudeTeamHeaderActionInjected => ({
      t,
      toggleTeam: () => { sidebarTabs.toggle(CLAUDE_TAB_KINDS.team, sessionId, {}) },
      teamOpen: sidebarTabs.sourceFor(CLAUDE_TAB_KINDS.team, sessionId),
      useDshChildren,
    }),
  }, ClaudeTeamHeaderAction))
  ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
    name: 'conversation.session.header.actions',
    id: 'claude-workflows',
    order: -18.5,
    locale: namespace,
    inject: (sessionId: string): ClaudeWorkflowsHeaderActionInjected => ({
      t,
      toggleWorkflows: () => { sidebarTabs.toggle(CLAUDE_TAB_KINDS.workflows, sessionId, {}) },
      workflowsOpen: sidebarTabs.sourceFor(CLAUDE_TAB_KINDS.workflows, sessionId),
    }),
  }, ClaudeWorkflowsHeaderAction))
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'claude-plan',
    order: 29,
    locale: namespace,
    inject: (sessionId: string): ClaudePlanHeaderActionInjected => ({
      t,
      togglePlan: () => { sidebarTabs.toggle(CLAUDE_TAB_KINDS.plan, sessionId, {}) },
      planOpen: sidebarTabs.sourceFor(CLAUDE_TAB_KINDS.plan, sessionId),
    }),
  }, ClaudePlanHeaderAction))
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'claude-diff',
    order: 30,
    locale: namespace,
    inject: (sessionId: string): ClaudeDiffHeaderActionInjected => ({
      t,
      toggleDiff: () => { sidebarTabs.toggle(CLAUDE_TAB_KINDS.diff, sessionId, {}) },
      diffOpen: sidebarTabs.sourceFor(CLAUDE_TAB_KINDS.diff, sessionId),
    }),
  }, ClaudeDiffHeaderAction))
  // In the composer's own tool row beside the attach and access controls: the
  // owner hands this slot the live draft, and an icon there costs the layout
  // nothing, where a docked row would move the composer on every keystroke.
  // Claude Code's own permission modes, in the seat the Host's three-mode
  // access selector holds for other presets (host-chrome.ts hides that one
  // for Claude sessions). First in the row, where the access control was.
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'claude-permission-mode',
    order: 30,
    locale: namespace,
    inject: (sessionId: string): ClaudePermissionSelectInjected => {
      const scope = sessions?.scope(sessionId as SessionId)
      return {
        t,
        setMode: mode => setClaudePermissionMode(sessionId, mode),
        ...(scope === undefined || conversation === undefined
          ? {}
          : { notify: (level, text) => { sessionInput(conversation, scope).notify(level, text) } }),
      }
    },
  }, ClaudePermissionSelect))
  // Needs a seat inside the composer card to find the editor it ghosts the
  // next-prompt suggestion into; while one is offered it also draws the
  // button that takes it, for screens with no Tab key.
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'claude-prompt-suggestion',
    order: 90,
    locale: namespace,
    inject: (sessionId: string): ClaudePromptSuggestionInjected => {
      const report = (detail: string): void => { diagnostics.report('prompt-suggestion', detail) }
      const scope = sessions?.scope(sessionId as SessionId)
      if (scope === undefined || conversation === undefined) return { report }
      const facade = sessionInput(conversation, scope)
      return { report, acceptLabel: t('promptSuggestionAccept'), acceptDraft: text => { facade.setDraft(text) } }
    },
  }, ClaudePromptSuggestion))
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'claude-prompt-save',
    order: 40,
    locale: namespace,
    inject: (): ClaudePromptSaveActionInjected => ({ t }),
  }, ClaudePromptSaveAction))
  ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
    name: 'conversation.input.left',
    id: 'claude-prompt-refine',
    order: 41,
    locale: namespace,
    inject: (sessionId: string): ClaudePromptRefineActionInjected => {
      if (sessions === undefined || conversation === undefined) return { t }
      const scope = sessions.scope(sessionId as SessionId)
      if (scope === undefined) return { t }
      const facade = sessionInput(conversation, scope)
      return {
        t,
        replaceDraft: text => { facade.setDraft(text) },
        notify: (level, text) => { facade.notify(level, text) },
      }
    },
  }, ClaudePromptRefineAction))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'claude-review-comments',
    // Topmost dock row: pending comments render above DSH's QueueDock (20)
    // and the repository status readout (20.5).
    order: 18,
    locale: namespace,
    inject: (sessionId: string): ClaudeReviewCommentsInjected => {
      const submitPrompt = submitPromptFor(sessionId)
      return { t, sessionId, ...(submitPrompt === undefined ? {} : { submitPrompt }) }
    },
  }, ClaudeReviewComments))
  // The repository as one line of dim text in the statistics row under the
  // composer (the Host's usage pills sit at 0 and 1, its context meter after
  // the slot), first in the row like Claude Code's status line. A click opens
  // the panel registered in the dock below.
  ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
    name: 'conversation.composer.dock',
    id: 'claude-repository-line',
    order: -1,
    locale: namespace,
    inject: (sessionId: string): { readonly t: ClaudeRepositoryStatusInjected['t']; readonly sessionId: string } => ({ t, sessionId }),
  }, ClaudeRepositoryLine))
  // Beside the repository line: a plan window at or under its alert threshold.
  ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
    name: 'conversation.composer.dock',
    id: 'claude-quota-alert',
    order: -0.5,
    locale: namespace,
    inject: (): ClaudeQuotaAlertInjected => ({ t }),
  }, ClaudeQuotaAlert))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'claude-repository-status',
    // The opened repository panel. Below DSH's QueueDock (20) and above the
    // hero controls (21), so the dock stacks comments (18) → queue (20) →
    // repository panel.
    order: 20.5,
    locale: namespace,
    inject: (sessionId: string): ClaudeRepositoryStatusInjected => {
      const submitPrompt = submitPromptFor(sessionId)
      return {
        t,
        openDiff: root => openDiffPanel(sessionId, root),
        ...(submitPrompt === undefined ? {} : { submitPrompt }),
      }
    },
  }, ClaudeRepositoryStatus))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'claude-working-dock',
    // First in the dock: it floats upward from a seat with no height, so
    // it lies over the foot of the chat and never over a dock bar (at the
    // end of the dock it covered the repository bar, 2026-12-07).
    order: 1,
    locale: namespace,
    inject: (): ClaudeWorkingDockInjected => ({ t }),
  }, ClaudeWorkingDock))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'claude-compact-card',
    // Floats like the working line, from the top of the dock; the two never
    // show at once (the card shows only between turns).
    order: 1.1,
    locale: namespace,
    inject: (sessionId: string): ClaudeCompactCardInjected => ({
      t,
      ...(sessions === undefined ? {} : {
        // Claude's own /compact, sent like any Claude slash command: the
        // composer path would hand the draft to DSH's /compact instead.
        compact: () => sendMessage(sessionId, '/compact'),
      }),
    }),
  }, ClaudeCompactCard))
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'claude-side-question',
    order: 1.2,
    locale: namespace,
    inject: (): ClaudeSideQuestionInjected => ({ t, close: closeSideQuestion }),
  }, ClaudeSideQuestion))
  // Selection toolbar over assistant replies (copy / ask a follow-up). Root
  // scoped: it resolves the on-screen session itself and only arms inside
  // sessions this plugin owns.
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay',
    id: 'claude-selection-ask',
    locale: namespace,
  }, () => <ClaudeSelectionAsk
    t={t}
    currentSessionId={() => sessions === undefined ? undefined : mainSessionId(sessions.list.getSnapshot())}
    ownsSession={sessionId => projections.source(sessionId).getSnapshot().owned}
    {...(sessions === undefined || addToDraft === undefined ? {} : { insertIntoChat: addToDraft })}
  />))
  /** Compose the chat view the rewind control reads.
   *
   *  Desktop 2.0 split what used to be one Session snapshot: the Controller's
   *  `binding.session` kept `running`, while the assembled Chat nodes moved to
   *  the Conversation binding's 'chat' target. Reading the old combined shape
   *  threw on `snapshot.chat.order` and took the whole overlay entry down. */
  const chatSourceCache = new Map<string, ClaudeChatSource>()
  const claudeChatSource = (sessionId: string): ClaudeChatSource | undefined => {
    const cached = chatSourceCache.get(sessionId)
    if (cached !== undefined) return cached
    if (sessions === undefined || uiConversation === undefined) return undefined
    const session = sessions.binding(sessionId as SessionId)?.session as unknown as {
      subscribe(listener: () => void): () => void
      getSnapshot(): { running?: boolean }
    } | undefined
    if (session === undefined) return undefined
    let chatTarget
    try {
      chatTarget = uiConversation.binding(sessionId).target('chat')
    } catch {
      return undefined
    }
    // useSyncExternalStore compares by identity, so the composed view must stay
    // the same object until one of its two inputs actually moves.
    let lastChat: unknown
    let lastRunning: boolean | undefined
    let view: ClaudeChatView = EMPTY_CHAT_VIEW
    const source: ClaudeChatSource = {
      subscribe(listener) {
        const dropChat = chatTarget.subscribe(listener)
        const dropSession = session.subscribe(listener)
        return () => { dropChat(); dropSession() }
      },
      getSnapshot() {
        const chat = chatTarget.getSnapshot()
        const running = session.getSnapshot().running === true
        if (chat === lastChat && running === lastRunning) return view
        lastChat = chat
        lastRunning = running
        view = chat === undefined
          ? EMPTY_CHAT_VIEW
          : { chat: chat as ClaudeChatView['chat'], running }
        return view
      },
    }
    chatSourceCache.set(sessionId, source)
    return source
  }
  // "Rewind to here" beside the copy action of every user message. Root
  // scoped like the selection toolbar: it resolves the on-screen session
  // itself and only arms inside sessions this plugin owns.
  const rewindMenu = createOverlayChannel()
  if (sessions !== undefined) {
    // Stable prop identities: the control subscribes to them, so a re-render
    // of the seat must not tear down and rebuild every subscription.
    const rewind: ClaudeRewindInjected = {
      t,
      currentSessionId: () => mainSessionId(sessions.list.getSnapshot()),
      subscribeSessions: listener => sessions.list.subscribe(listener),
      chatOf: sessionId => claudeChatSource(sessionId),
      projectionOf: sessionId => projections.source(sessionId),
      menu: rewindMenu,
      ...(addToDraft === undefined ? {} : { addToDraft }),
    }
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'claude-rewind',
      locale: namespace,
    }, () => <ClaudeRewind {...rewind} />))
  }

  // Composer keys of Claude sessions: Up/Down recall, Ctrl+R search, Esc Esc
  // rewind menu. Needs the Host shortcuts service for the Esc sequence and
  // its interval; without it the plugin keeps everything else.
  if (sessions !== undefined && conversation !== undefined && typeof document !== 'undefined') {
    const history = new PromptHistory({
      rows: () => historyRows(sessions.list.getSnapshot() as unknown as DirectoryListState),
      page: async (sessionId, maxMessages) => {
        if (remote?.session?.events === undefined) {
          diagnostics.report('boot-check', 'prompt history: the Host remote.session.events is missing')
          return []
        }
        const result = await remote.session.events({ address: { kind: 'session', sessionId }, maxMessages }, hostCallSignal())
        if (!result.ok) throw new Error('The Host gave no page of the session.')
        return result.value.records
      },
    })
    // The Host's own rule (dsh-api-session-controller client/directories.ts):
    // the projected workingDirectory first; the list row's cwd is often unset.
    const cwdOf = (sessionId: string): string | undefined => {
      const live: unknown = sessions.binding(sessionId as SessionId)?.session.projections.faceOf('workingDirectory').getSnapshot()
      return (typeof live === 'string' ? live : undefined) ?? listedDirectory(sessions.list.getSnapshot() as unknown as DirectoryListState, sessionId)
    }
    const inputOf = (sessionId: string) => {
      const scope = sessions.scope(sessionId as SessionId)
      return scope === undefined ? undefined : sessionInput(conversation, scope)
    }
    const setDraft = (sessionId: string, text: string): void => { inputOf(sessionId)?.setDraft(text) }
    const search = createOverlayChannel()
    const readHistory = (sessionId: string): AsyncIterable<readonly string[]> | undefined => {
      const cwd = cwdOf(sessionId)
      return cwd === undefined ? undefined : history.read(cwd, sessionId)
    }
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({
      name: 'shell.overlay',
      id: 'claude-history-search',
      locale: namespace,
    }, () => <ClaudeHistorySearch t={t} channel={search} read={readHistory} setDraft={setDraft} />))
    const pending = (ctx.get('uiSession') as { pendingInteractions?: { getSnapshot(): ReadonlyMap<string, unknown> } } | undefined)?.pendingInteractions
    const owns = (sessionId: string): boolean => projections.source(sessionId).getSnapshot().owned
    const draft = (sessionId: string) => {
      const state = inputOf(sessionId)?.state.getSnapshot()
      // Only a plain-text draft: setDraft writes plain text, so a draft with
      // chips, attachments or a claimed command would come back flattened.
      return state === undefined ? undefined : {
        text: state.draft,
        editable: state.phase === 'plain' && state.occurrences.length === 0 && state.attachmentIds.length === 0,
      }
    }
    // DSH Desktop owns Ctrl/Cmd+R natively (page refresh); binding it in the
    // page would fight the menu accelerator. The page has no
    // process.versions: the Host's runtime or the user agent tells.
    const desktop = (): boolean => (ctx.get('shortcuts') as ShortcutsFace | undefined)?.runtime === 'desktop'
      || (typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron'))
    ctx.effect(() => installComposerKeys({
      document,
      owns,
      draft,
      setDraft,
      cwd: cwdOf,
      history,
      openSearch: sessionId => { search.open(sessionId) },
      searchBound: () => !desktop(),
    }), 'dsh-claude: composer recall and search keys')
    ctx.effect(() => watchFirstInput({ document, owns }), 'dsh-claude: start Claude when the person begins to write')
    ctx.inject(['shortcuts'], inner => {
      const shortcuts = inner.get('shortcuts') as ShortcutsFace | undefined
      if (shortcuts === undefined) return
      inner.effect(() => watchEscapeSequence({
        document,
        owns,
        draft,
        idle: sessionId => sessions.binding(sessionId as SessionId)?.session.getSnapshot().running !== true
          && pending?.getSnapshot().get(sessionId) === undefined,
        openRewindMenu: sessionId => { rewindMenu.open(sessionId) },
        stopSequenceMs: () => shortcuts.stopSequenceMs,
        observeFixedInput: listener => shortcuts.observeFixedInput(listener),
      }), 'dsh-claude: Esc Esc rewind menu')
      const searchBound = !desktop()
      const rows: FixedRow[] = [
        { id: 'dsh-claude.recall', label: () => t('shortcutRecall'), presses: [{ code: 'ArrowUp', modifiers: [] }, { code: 'ArrowDown', modifiers: [] }] },
        ...(searchBound ? [{ id: 'dsh-claude.historySearch', label: () => t('shortcutHistorySearch'), presses: [{ code: 'KeyR', modifiers: ['control'] }] } as FixedRow] : []),
        { id: 'dsh-claude.rewindMenu', label: () => t('shortcutRewindMenu'), presses: [{ code: 'Escape', modifiers: [] }, { code: 'Escape', modifiers: [] }] },
      ]
      inner.effect(() => registerFixedRows(shortcuts, rows, detail => { diagnostics.report('boot-check', detail) }), 'dsh-claude: composer shortcut rows')
    })
  }

  if (sessions !== undefined && workspaces !== undefined && connectWorkspace !== undefined && conversation !== undefined && connection !== undefined && remote !== undefined) {
    /** Attach a prepared worktree to its session without blocking the flow. */
    const bindLease = (leaseId: string | undefined, targetSessionId: SessionId): void => {
      if (leaseId === undefined) return
      void bindRepositoryLease(leaseId, targetSessionId).catch((reason: unknown) => {
        console.warn(`dsh-claude: could not bind the worktree lease: ${reason instanceof Error ? reason.message : String(reason)}`)
      })
    }
    /** The mode picked on the hero was recorded on the hero's session; a
     *  worktree session is a new one and would otherwise start on the default. */
    const carryPermissionMode = async (sourceSessionId: SessionId, targetSessionId: SessionId): Promise<void> => {
      const mode = projections.source(sourceSessionId).getSnapshot().permissionMode?.mode
      if (mode !== undefined) await setClaudePermissionMode(targetSessionId, mode)
    }
    ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'claude-hero-repository-controls',
      order: 21,
      locale: namespace,
      inject: (sourceSessionId: SessionId): ClaudeHeroRepositoryControlsInjected => ({
        t,
        lockComposer: reason => { conversation.blocks.set(sourceSessionId, reason === undefined ? undefined : { reason }) },
        prepare: async (cwd, branch, useWorktree, onProgress, ticket) => {
          const sourceScope = sessions.scope(sourceSessionId)
          if (sourceScope === undefined) throw new Error(t('repositorySessionUnavailable'))
          const sourceInput = sessionInput(conversation, sourceScope)
          const rawDraft = sourceInput.state.getSnapshot().draft
          // Starting from a ticket seeds an empty composer with the ticket
          // brief; a written draft keeps the user's words and gets the ticket
          // appended as context so the session always knows its ticket.
          const draft = ticket === undefined
            ? rawDraft
            : rawDraft.trim() === '' ? ticketPrompt(ticket) : `${rawDraft.trimEnd()}\n\n${ticketContext(ticket)}`
          const imageIds = sourceInput.state.getSnapshot().attachmentIds
          // No ticket to name the branch after: let the draft name it instead.
          const prepared = await prepareRepository(cwd, branch, useWorktree, ticket?.key, onProgress, ticket === undefined ? draft : undefined)
          // The workspace is ready: take the ticket. Best-effort so a Jira
          // hiccup never blocks the session from starting.
          if (ticket !== undefined) {
            void assignJiraTicket(ticket.key).catch((reason: unknown) => {
              console.warn(`dsh-claude: could not assign ${ticket.key}: ${reason instanceof Error ? reason.message : String(reason)}`)
            })
          }
          if (prepared.mode === 'checkout') {
            // A rewrite of the draft can land while the checkout is prepared:
            // what goes out is what the box held at Enter.
            if (sourceInput.state.getSnapshot().draft !== draft) sourceInput.setDraft(draft)
            sourceInput.submit()
            return
          }
          onProgress('creating-workspace')
          const workspace = await workspaces.create({ path: prepared.path })
          onProgress('starting-session')
          const targetSessionId = await connectWorkspace(workspace.workspaceId)
          const reference = await retainForHandoff(sessions, targetSessionId)
          try {
            const targetScope = sessions.scope(targetSessionId)
            if (targetScope === undefined) throw new Error(t('repositorySessionUnavailable'))
            const presetResponse = await remote.agentPresets.select(targetSessionId, 'claude')
            if (!presetResponse.ok) throw new Error(presetResponse.error.message)
            await carryPermissionMode(sourceSessionId, targetSessionId)
            const targetInput = sessionInput(conversation, targetScope)
            onProgress('transferring-draft')
            if (imageIds.length > 0 && !targetInput.addAttachments(imageIds)) throw new Error(t('repositoryDraftTransferFailed'))
            if (draft !== '') targetInput.setDraft(draft)
            // Lease bookkeeping only matters at cleanup time, so it rides
            // alongside the submit the way the ticket assignment does. Awaiting
            // it here once left the prepared worktree holding the user's typed
            // message with no way to send it when the route was slow.
            bindLease(prepared.leaseId, targetSessionId)
            openSession(targetSessionId)
            onProgress('submitting')
            targetInput.submit()
          } catch (error) {
            reference.release()
            throw error
          }
          releaseAfterSubmission(reference)
          sourceInput.setDraft('')
          for (const imageId of imageIds) sourceInput.removeAttachment(imageId)
        },
        prepareMany: async (cwd, branch, tickets, onProgress) => {
          const sourceScope = sessions.scope(sourceSessionId)
          if (sourceScope === undefined) throw new Error(t('repositorySessionUnavailable'))
          const sourceInput = sessionInput(conversation, sourceScope)
          // One shared draft applies to every ticket; images stay behind
          // because a single attachment cannot be split across sessions.
          const rawDraft = sourceInput.state.getSnapshot().draft
          const failures: string[] = []
          for (const [index, ticket] of tickets.entries()) {
            const report = (stage: RepositoryPreparationStage): void => {
              onProgress({ ticketKey: ticket.key, index, total: tickets.length, stage })
            }
            try {
              report('inspecting')
              const prepared = await prepareRepository(cwd, branch, true, ticket.key, report)
              void assignJiraTicket(ticket.key).catch((reason: unknown) => {
                console.warn(`dsh-claude: could not assign ${ticket.key}: ${reason instanceof Error ? reason.message : String(reason)}`)
              })
              report('creating-workspace')
              const workspace = await workspaces.create({ path: prepared.path })
              report('starting-session')
              const targetSessionId = await connectWorkspace(workspace.workspaceId)
              const reference = await retainForHandoff(sessions, targetSessionId)
              try {
                const targetScope = sessions.scope(targetSessionId)
                if (targetScope === undefined) throw new Error(t('repositorySessionUnavailable'))
                const presetResponse = await remote.agentPresets.select(targetSessionId, 'claude')
                if (!presetResponse.ok) throw new Error(presetResponse.error.message)
                await carryPermissionMode(sourceSessionId, targetSessionId)
                const targetInput = sessionInput(conversation, targetScope)
                report('transferring-draft')
                targetInput.setDraft(rawDraft.trim() === '' ? ticketPrompt(ticket) : `${rawDraft.trimEnd()}\n\n${ticketContext(ticket)}`)
                bindLease(prepared.leaseId, targetSessionId)
                report('submitting')
                targetInput.submit()
              } catch (error) {
                reference.release()
                throw error
              }
              // None of these Sessions is opened, so this hold is the only one
              // keeping each submission alive until the Host takes it.
              releaseAfterSubmission(reference)
            } catch (cause) {
              failures.push(`${ticket.key}: ${cause instanceof Error ? cause.message : String(cause)}`)
            }
          }
          if (failures.length < tickets.length) sourceInput.setDraft('')
          if (failures.length > 0) throw new Error(failures.join(' · '))
        },
      }),
    }, ClaudeHeroRepositoryControls))
  }
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section',
    id: 'claude-code',
    // Below the Agent presets of the Host (20), above Claude Style (22).
    order: 21,
    label: () => t('nav'),
    inject: (): ClaudeCodeSettingsInjected => ({ t, pluginConfig: pluginConfigForm(ctx), openPluginPage: pluginPageOpener(ctx) }),
  }, ClaudeCodeSettings))
}

/** The profile entry id of this plugin (the server's `name`). */
const PLUGIN_CONFIG_ENTRY = 'llm-claude'

/** Opens this plugin on DSH's page "Plugins". Undefined where that page is off. */
function pluginPageOpener(ctx: Context): (() => void) | undefined {
  const navigation = ctx.get('pluginNavigation') as { openBundle?: (packageName: string) => void } | undefined
  if (typeof navigation?.openBundle !== 'function') return undefined
  return () => { navigation.openBundle?.(PLUGIN_PACKAGE_NAME) }
}

/** The plugin's own profile entry (`llm-claude`) as a Host config form, or
 *  undefined where the Host serves no config forms. Not in `inject`, so a
 *  Host without the settings service still loads the plugin. */
function pluginConfigForm(ctx: Context): PluginConfigForm | undefined {
  try {
    return (ctx.get('configForms') as { get(id: string): PluginConfigForm } | undefined)?.get(PLUGIN_CONFIG_ENTRY)
  } catch {
    return undefined
  }
}
