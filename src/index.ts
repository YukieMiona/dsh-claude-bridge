import type { Context } from '@deepseek-ai/cordis'
import { createDshToolBridge, dshToolCaller, type DshToolRegistry } from './dsh-tool-bridge.ts'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { query as claudeQuery } from '@anthropic-ai/claude-agent-sdk'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import type {} from '@deepseek-ai/dsh-attachment'
import { Config, configValue, needsRestart } from './plugin-config.ts'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-jobs'
import type {} from '@deepseek-ai/dsh-subprocess'
import type {} from '@deepseek-ai/dsh-user-approval'
import type {} from '@deepseek-ai/dsh-user-questions'
import { CLAUDE_CODE_PRESET_ID, CLAUDE_CODE_PROVIDER, CLAUDE_STEERING_SERVICE, DEFAULT_BRIDGED_DSH_TOOLS, MAX_EXTRA_REPOSITORIES, isClaudeProvider } from './constants.ts'
import { initialClaudeProviderRoutes, syncClaudeProviderRoutes, type ClaudeRouteRegistration } from './provider-routes.ts'
import { CLAUDE_COMMANDS_SERVICE, projectClaudeCommands, type ClaudeAgentCommandService, type ClaudeCommandView } from './command-bridge.ts'
import { ClaudeSidecarRepository } from './sidecar.ts'
import { keeperSupported, keeperTrace, pruneKeeperDirs } from './keeper-spawn.ts'
import { resolveClaudeExecutable } from './executable.ts'
import { probeNativeToolRows, type NativeRowsSupport } from './native-tool-rows.ts'
import { CLAUDE_FOREGROUND_BASH_BACKGROUND_MS, ClaudeMetadataDeferredError, ClaudeProcessLimitError, ClaudeSupervisor, ClaudeTurnBusyError, pluginRecordWriter, type ClaudeSteeringOutcome, type ClaudeSteeringService } from './supervisor.ts'
import { mountClaudeSteering, mountLateStepInputs } from './steering.ts'
import { mountWaitingMessages } from './waiting-messages.ts'
import { createClaudeCodeAdapter, thinkingModeFor } from './adapter.ts'
import { nativeStepsEnabled, registerProxyTools } from './native-steps.ts'
import { claudeBridgeDiagnostics, registerClaudeDoctorRoutes, type ClaudeBridgeDiagnostic } from './doctor-routes.ts'
import { registerClaudeProjectionRoute } from './projection-routes.ts'
import { RepositoryStatusService, type RepositoryStatus } from './repository-status.ts'
import { redactText, type ClaudeActivityEvent } from './events.ts'
import { comparablePath, RepositorySetupService } from './repository-setup.ts'
import { summarizeBranchSlug } from './branch-name.ts'
import { summarizeSessionTitle } from './session-title.ts'
import { answerTimelineReport } from './timeline-report.ts'
import { RepositoryActionService } from './repository-actions.ts'
import { registerRepositorySetupRoute } from './repository-setup-routes.ts'
import { registerRepositoryActionRoute } from './repository-action-routes.ts'
import { PromptAssistService, registerClaudePromptNameRoute, registerClaudePromptRefineRoute, registerClaudePromptsRoute } from './prompts.ts'
import { PullRequestFeedbackService } from './pr-feedback.ts'
import { registerPullRequestFeedbackRoute } from './pr-feedback-routes.ts'
import { registerRepositoryFileRoute } from './repository-file-routes.ts'
import { JiraService } from './jira.ts'
import { registerJiraRoute } from './jira-routes.ts'
import { AskService } from './ask.ts'
import { registerAskRoute } from './ask-routes.ts'
import { registerSideQuestionRoute, SideQuestionStore } from './side-question.ts'
import { registerReviewCommentRoute } from './review-comment-routes.ts'
import { registerPlanFeedbackRoute } from './plan-feedback-routes.ts'
import { registerClaudeClientDiagnosticsRoute } from './client-diagnostics-routes.ts'
import { registerClaudeRewindRoute } from './rewind-routes.ts'
import { registerClaudeRecapRoute } from './away-summary-routes.ts'
import { summarizeAway } from './away-summary.ts'
import { mountPhoneNotices, PhoneNotifier, PhoneNoticeStore } from './phone-notices.ts'
import { registerClaudePhoneNoticeRoutes } from './phone-notices-routes.ts'
import { awaySummaryOn, awaySummaryRoute, regionGuardOn } from './live-settings.ts'
import { claudeProxy, claudeProxyVariables, missingProxyVariables } from './claude-proxy.ts'
import { spawnQueryProcess, type QueryProcess } from './spawn.ts'
import { RegionGate, withRegionWatch, type HelperQuery, type HelperStart } from './region-gate.ts'
import { registerClaudeBackgroundTaskRoute } from './background-task-routes.ts'
import { registerClaudePermissionModeRoute } from './permission-mode-routes.ts'
import { claudePermissionMode, type ClaudePermissionModeView, type ClaudePermissionSelector } from './permission-mode.ts'
import { alignSessionWithDefault, applyHostPreset, type HostPermissionPresetService, type HostPresetAccess } from './permission-mode-host.ts'
import { restoreWorktreeTree } from './worktree-snapshot.ts'
import { linkedRepositoryShown, touchedFilePaths, touchedPullRequests, touchedRepositoryRoots, visitedPaths } from './touched-repositories.ts'
import { SessionRootLedger } from './session-root-ledger.ts'
import { ReviewCommentStore } from './review-comments.ts'
import { registerClaudeUpdateRoutes } from './update-routes.ts'
import { registerClaudeWarmRoute } from './warm-start-routes.ts'
import { canonicalClaudeSelection, claudeModelRow, claudeModelsOf, claudeModelValue, ensureClaudeModels, latestClaudeModels, onClaudeLineup, probeClaudeModels, recordGatewayModels } from './model-catalog.ts'
import { withElectronNodeRunner } from './windows-job-runner.ts'
import { detectWindowsSystemProxy, withSystemProxy, type ProxyEnv } from './system-proxy.ts'
import { normalizePlanUsage, probePlanUsage, recordPlanUsage, type PlanUsageReport } from './plan-usage.ts'
import { registerPlanUsageRoute } from './plan-usage-routes.ts'
import { claudeGateway, claudeLimitResetAt, gatewayProcessEnv, isGatewayModel, readGatewayModels, readMagpieQuotas } from './magpie.ts'
import { ScheduledSendStore, registerScheduledSendRoute, scheduledSendWaker } from './scheduled-sends.ts'
import { LoopStore } from './loop-store.ts'
import { ClaudeHostJobs } from './host-jobs.ts'
import { createPresetModelSync, type ModelSelection } from './preset-model-sync.ts'
import { readDefaultPermissionMode, readPermissionSelector, readRenderMode, readSupervisorLimitOverrides, readWorktreeBranchPrefix, registerClaudeGlobalSettingsRoute } from './global-settings.ts'

// The steering contract is published for a plugin that wants to reach a running
// Claude turn itself: the service name to look up, and the shape it can rely on.
export { CLAUDE_STEERING_SERVICE } from './constants.ts'
export type { ClaudeSteeringOutcome, ClaudeSteeringService } from './supervisor.ts'

export const name = 'llm-claude'
export const inject = ['llm', 'agents', 'agentPresets', 'commands', 'subprocess', 'approval', 'userQuestions', 'attachments']

export { Config }

const CLAUDE_SCOPE_UNAVAILABLE_MESSAGE = 'agent command scope unavailable (preset route not mounted?)'
const CATALOG_RETRY_MS = 5_000
/** How long after the plugin loads it restarts the schedules of the last run. */
const LOOP_RESTORE_DELAY_MS = 20_000
/** Keepers start sooner than the loops: a mid-turn session shows its turn
 *  stopped until it is adopted. A resume the Host refuses this early is
 *  tried again (supervisor KEEPER_AGENT_RETRY). */
const KEEPER_ADOPT_DELAY_MS = 3_000
const KEEPER_PRUNE_INTERVAL_MS = 60 * 60 * 1_000
const GATEWAY_MODELS_REFRESH_MS = 10 * 60 * 1_000
const GATEWAY_MODELS_RETRY_MS = 30_000
const SCOPE_RETRY_MS = 500
const MAX_CATALOG_RETRIES = 3
// MAX_EXTRA_REPOSITORIES is bounded: each extra checkout costs a git chain per
// sweep, and each extra repository a GitHub query. A fan-out over every backend service is the largest real case.
const MAX_SCOPE_RETRIES = 24

export function mountClaudeMetadata(
  ctx: Context,
  supervisor: ClaudeSupervisor,
  agent: Agent,
  model: string,
  publishCommands: (commands: readonly ClaudeCommandView[]) => void = () => {},
  // IMPORTANT: call through the injected agentPresets SERVICE, never an
  // imported serviceForAgent() — a linked plugin resolves peer packages from
  // its own node_modules, which creates a second module instance with empty
  // module-level mount state. The service method runs on the app's instance.
  resolveCommands: () => ClaudeAgentCommandService | undefined =
    () => ctx.agentPresets.serviceFor(agent, CLAUDE_COMMANDS_SERVICE),
  /** The plan windows from a configured gateway; undefined asks the session's CLI. */
  readQuotas: (fetchedAt: number) => Promise<PlanUsageReport | undefined> = async () => undefined,
): (() => Promise<void>) | undefined {
  if (ctx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID) return undefined

  let stopped = false
  let pending = Promise.resolve()
  let commandScope: ClaudeAgentCommandService | undefined

  // The commands service is unreachable from this host view of agent.ctx;
  // the preset route plugin provides it as an isolated per-session service.
  const scopedCommands = () => {
    const scoped = commandScope ?? resolveCommands()
    if (scoped === undefined) throw new Error(CLAUDE_SCOPE_UNAVAILABLE_MESSAGE)
    commandScope = scoped
    return scoped
  }

  const commandTarget = {
    list: () => scopedCommands().list(agent),
  }

  const warn = (area: string, error: unknown) => {
    ctx.logger.warn(`dsh-claude: ${area} refresh failed for ${String(agent.id)}: ${error instanceof Error ? error.message : String(error)}`)
  }

  /** A session that is mid-turn, or a process pool with no free slot, is not a
   *  failed refresh: it is one that has to wait. The metadata lane refuses to
   *  disturb a running turn by design, so warning about it filled the log for
   *  the whole length of every long turn. A busy session refreshes again on its
   *  own idle transition; a full pool is another session's turn, so the catalog
   *  keeps its bounded retry, just without the warning. */
  const deferrable = (error: unknown): boolean =>
    error instanceof ClaudeTurnBusyError || error instanceof ClaudeProcessLimitError || error instanceof ClaudeMetadataDeferredError

  const isScopeUnavailable = (error: unknown): boolean => {
    if (error instanceof Error) return error.message === CLAUDE_SCOPE_UNAVAILABLE_MESSAGE
    return String(error) === CLAUDE_SCOPE_UNAVAILABLE_MESSAGE
  }

  const diagnostic: ClaudeBridgeDiagnostic = claudeBridgeDiagnostics.get(agent) ?? { attempts: 0 }
  claudeBridgeDiagnostics.set(agent, diagnostic)

  // A fresh session's first catalog fetch races CLI startup (skills/plugins
  // can make init slow); retry with backoff so the command palette still
  // populates without waiting for the first completed turn.
  let catalogRetries = 0
  let scopeRetries = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  const scheduleRetry = (area: 'command catalog' | 'command scope', attempt: number) => {
    if (retryTimer !== undefined) clearTimeout(retryTimer)
    const delay = area === 'command catalog' ? CATALOG_RETRY_MS * attempt : Math.min(SCOPE_RETRY_MS * 2 ** attempt, 5_000)
    retryTimer = setTimeout(() => {
      if (!stopped) refresh()
    }, delay)
    retryTimer.unref?.()
  }

  const refresh = () => {
    pending = pending.then(async () => {
      if (stopped) return
      diagnostic.attempts += 1

      let catalog: Awaited<ReturnType<ClaudeSupervisor['supportedCommands']>> | undefined

      try {
        const result = await supervisor.supportedCommands(agent, model)
        catalog = result
        catalogRetries = 0
        scopeRetries = 0
        diagnostic.lastCatalog = catalog.length
        delete diagnostic.lastError
      } catch (error) {
        diagnostic.lastError = error instanceof Error ? error.message : String(error)
        if (!deferrable(error)) warn('command catalog', error)
        if (!stopped && !(error instanceof ClaudeTurnBusyError) && catalogRetries < MAX_CATALOG_RETRIES) {
          catalogRetries += 1
          scheduleRetry('command catalog', catalogRetries)
        }
      }

      if (stopped || catalog === undefined) return

      try {
        const commands = projectClaudeCommands(catalog, commandTarget)
        publishCommands(commands)
        diagnostic.registered = commands.map(view => view.publicName)
        if (!stopped) scopeRetries = 0
      } catch (error) {
        diagnostic.lastError = error instanceof Error ? error.message : String(error)
        warn('command catalog', error)
        if (!stopped && isScopeUnavailable(error) && scopeRetries < MAX_SCOPE_RETRIES) {
          scopeRetries += 1
          scheduleRetry('command scope', scopeRetries)
        }
      }

      if (stopped) return
      // Plan limits belong to the account, not the session, so any idle Claude
      // agent can refresh the cache the (session-less) settings page reads.
      try {
        // A configured gateway knows the windows of every subscription it
        // serves; asking it starts no process and needs no session.
        const quotas = await readQuotas(Date.now())
        if (quotas !== undefined) {
          if (!stopped) recordPlanUsage(quotas)
        } else {
          const plan = await supervisor.planUsage(agent, model)
          if (!stopped) recordPlanUsage(normalizePlanUsage(plan, Date.now()))
        }
      } catch (error) {
        if (!deferrable(error)) warn('plan usage', error)
      }
    })
  }

  return agent.ctx.effect(() => {
    const stopStatus = agent.ctx.on('agent/status', ({ status }) => {
      if (status === 'idle') refresh()
    })

    refresh()

    return async () => {
      stopped = true
      publishCommands([])
      if (retryTimer !== undefined) clearTimeout(retryTimer)
      stopStatus()
      await pending
    }
  }, 'dsh-claude: agent metadata bridge')
}

export async function apply(ctx: Context, config: Config): Promise<void> {
  // Claude Code refuses to skip permission prompts as root unless told it runs
  // in a sandbox. Only a root host needs that, and only then is it set.
  if (process.getuid?.() === 0) process.env.IS_SANDBOX = '1'
  // Every subprocess this plugin starts goes through one runtime so the
  // Desktop 2.0.7 Windows Job runner workaround applies to all of them, and so
  // each inherits the system proxy when the Host passes none (see
  // system-proxy.ts). Detection runs in the background, so boot is not held on
  // the registry; a start of Claude waits for it.
  const runner = withElectronNodeRunner(ctx.subprocess)
  let systemProxy: ProxyEnv | undefined
  const subprocess = withSystemProxy(runner, () => systemProxy)
  const systemProxyKnown = detectWindowsSystemProxy(runner).then(proxy => {
    systemProxy = proxy
    if (proxy !== undefined) ctx.logger.info('dsh-claude: child processes use the Windows system proxy')
  })
  // The process limit and idle timeout are global settings (Settings page);
  // these are their defaults when settings.json holds none.
  const defaultLimits = {
    idleTimeoutMs: 30 * 60 * 1_000,
    maxProcesses: 4,
  }
  // The Settings page edits this entry's volatile fields live. The ones read
  // only here at start restart the plugin, as an ordinary config edit would.
  ctx.on('loader/volatile-update' as never, ((paths: readonly (readonly string[])[]) => {
    if (needsRestart(paths)) void Promise.resolve().then(() => ctx.fiber.restart())
  }) as never)
  const gateway = claudeGateway(configValue(config, 'gatewayUrl'), configValue(config, 'gatewayKeyFile'))
  const readGatewayQuotas = async (fetchedAt: number): Promise<PlanUsageReport | undefined> =>
    gateway === undefined ? undefined : readMagpieQuotas(gateway.url, fetchedAt)
  /** The reasoning levels of each gateway model, from its last model list. */
  const gatewayLevels = new Map<string, readonly string[]>()
  // A Claude model gets no gateway env of its own. If Claude Code's user
  // settings route requests through a gateway, the CLI follows them.
  const gatewayEnv = async (model: string): Promise<Record<string, string> | undefined> =>
    gateway === undefined || !isGatewayModel(model) ? undefined : gatewayProcessEnv(gateway, model, gatewayLevels.get(model) ?? [])
  // Whether this Host loads Claude's tools as its own tool rows. Probed once
  // at start against the Host's own loader; until it answers, and if it
  // fails, the plugin keeps drawing the tools (issue #57).
  let nativeToolRowsSupport: NativeRowsSupport | undefined
  void probeNativeToolRows().then(support => {
    nativeToolRowsSupport = support
    if (!support.ok) ctx.logger.warn(`dsh-claude: Claude tools stay plugin-drawn under the native renderer: ${support.reason}`)
  })
  // On by default where a keeper can run; never where it cannot, whatever the
  // setting says (a Desktop Host would fail every Claude start).
  const keeperSetting = configValue(config, 'keeper')
  const keeperOn = keeperSetting !== false && keeperSupported()
  if (keeperSetting === true && !keeperSupported()) ctx.logger.warn('dsh-claude: keeper is not supported in this Host (Windows or Electron); Claude runs under the Host')
  // Nothing keeps the answer: the user can install, move or upgrade Claude Code
  // while the Host runs. A lookup only checks a few folders.
  const claudePaths = new Set<string>()
  const findClaude = async (): Promise<string> => {
    const { path } = await resolveClaudeExecutable(subprocess, configValue(config, 'executablePath') || undefined)
    claudePaths.add(path)
    return path
  }
  // Every start of Claude asks for the executable here, so the region check
  // sits here (region-gate.ts). With its switch off it asks nothing.
  const proxyVariables = (): Readonly<Record<string, string>> => claudeProxyVariables({ systemProxy })
  const regionGate = new RegionGate({ enabled: () => regionGuardOn(), proxy: () => claudeProxy(proxyVariables()) })
  const locateClaude = async (): Promise<string> => {
    await systemProxyKnown
    await regionGate.ensure()
    return findClaude()
  }
  // For the services that start Claude themselves, and the SDK helpers: their
  // processes go out through the proxy of the conversations (claude-proxy.ts),
  // and end with the others when the region is no longer supported.
  const claudeRuntime = withRegionWatch(subprocess, regionGate, executable => claudePaths.has(executable), spec => (
    { ...spec, env: { ...spec.env, ...missingProxyVariables({ ...process.env, ...spec.env }, proxyVariables()) } }
  ))
  // The `env` of an SDK query replaces the Host's environment.
  const claudeHelper = async <T>(run: (executablePath: string, query: HelperQuery) => Promise<T>): Promise<T> => {
    const path = await locateClaude()
    let last: QueryProcess | undefined
    const start: HelperStart = ({ prompt, options }, running) => {
      const env = options.env ?? process.env
      return claudeQuery({
        prompt,
        options: {
          ...options,
          env: { ...env, ...missingProxyVariables(env, proxyVariables()) },
          spawnClaudeCodeProcess: spec => {
            last = spawnQueryProcess(spec)
            running(last.end)
            return last.process
          },
        },
      })
    }
    try {
      return await regionGate.helper(query => run(path, query), start)
    } catch (error) {
      // As the SDK does for a process that it started itself.
      const stderr = last?.process.exitCode ? await last.stderr() : ''
      if (stderr !== '' && error instanceof Error) error.message += `. stderr: ${redactText(stderr)}`
      throw error
    }
  }
  const supervisorConfig = {
    nativeToolRows: () => nativeToolRowsSupport,
    ...(keeperOn ? { keeper: () => ({ log: (message: string) => { ctx.logger.info(message) } }) } : {}),
    locateExecutable: locateClaude,
    findExecutable: findClaude,
    // Read at each use, so a Settings edit applies to the next session.
    get defaultModel(): string { return configValue(config, 'model') || 'default' },
    get foregroundBashBackgroundMs(): number { return configValue(config, 'foregroundBashBackgroundMs') ?? CLAUDE_FOREGROUND_BASH_BACKGROUND_MS },
    ...defaultLimits,
  }
  // Settings overrides win over the plugin config; the supervisor reads the
  // shared config object on every admission and idle schedule, so updates take
  // effect without a restart. The renderer is not kept here: the adapter reads
  // its file at the start of each turn and pins the answer to that turn, so
  // both halves of a turn -- the records the supervisor stamps and the blocks
  // the adapter streams -- agree about who is drawing it, and a settings file
  // edited outside the Settings dialog lands on the next turn all the same.
  const applySettingsOverrides = async (): Promise<void> => {
    const overrides = await readSupervisorLimitOverrides()
    supervisorConfig.idleTimeoutMs = overrides.idleTimeoutMs ?? defaultLimits.idleTimeoutMs
    supervisorConfig.maxProcesses = overrides.maxProcesses ?? defaultLimits.maxProcesses
  }
  await applySettingsOverrides()
  // Cached so the projection can put it on the first snapshot line without a
  // file read; refreshed whenever the Settings panel writes.
  let permissionSelector: ClaudePermissionSelector = await readPermissionSelector()
  const sidecar = new ClaudeSidecarRepository()
  const repositoryStatus = new RepositoryStatusService(subprocess)
  const repositorySetup = new RepositorySetupService(subprocess, {
    branchPrefix: () => readWorktreeBranchPrefix(),
    summarizeBranch: intent => claudeHelper((path, query) => summarizeBranchSlug(path, intent, query)),
  })
  const reviewComments = new ReviewCommentStore()
  const commandCatalogs = new Map<string, readonly ClaudeCommandView[]>()
  /** The Host's access knobs, driven from a Claude mode; see permission-mode-host.ts. */
  const hostPresets: HostPresetAccess = {
    presets: () => ctx.get('permissionPresets') as HostPermissionPresetService | undefined,
    setPolicy: (agent, policy) => { ctx.approval.setPolicy(agent, policy as never) },
  }
  const loops = new LoopStore({
    file: dshHomePath('plugins', 'dsh-claude', 'loops.json'),
    logger: { warn: message => { ctx.logger.warn(message) } },
  })
  const supervisor = new ClaudeSupervisor({
    runtime: subprocess,
    regionGate,
    // Approvals push from the Host's approval events, for every session.
    approval: ctx.approval,
    userQuestions: ctx.userQuestions,
    config: supervisorConfig,
    resolveAgent: sessionId => ctx.agents.get(sessionId as never),
    hostStopping: () => hostStopping(ctx),
    saveLoop: (sessionId, loop) => { loops.save(sessionId, loop) },
    limitResetAt: async () => gateway === undefined ? undefined : claudeLimitResetAt(await readMagpieQuotas(gateway.url, Date.now()), Date.now()),
    processEnv: gatewayEnv,
    // DSH tools Claude has no twin of (the sentinel first), as an MCP server.
    dshTools: sessionId => createDshToolBridge(
      ctx.get('tools') as DshToolRegistry | undefined,
      () => ctx.agents.get(sessionId as never),
      configValue(config, 'dshTools') ?? DEFAULT_BRIDGED_DSH_TOOLS,
      // A Host whose tool registry cannot list a session's tools leaves the
      // bridge empty; say so in the log instead of failing the session.
      message => { ctx.logger.warn(message) },
    ),
    // Claude's task list mirrored into the Timeline tree (timeline-sync.ts).
    dshToolCall: sessionId => dshToolCaller(ctx.get('tools') as DshToolRegistry | undefined, () => ctx.agents.get(sessionId as never)),
    runDetached: operation => ctx.agents.withoutInitiator(operation),
    sidecar,
    defaultPermissionMode: () => readDefaultPermissionMode(),
    permissionSelector: async () => permissionSelector,
    // A CLI that dies mid-turn is diagnosed from the log, not from the
    // conversation it was in the middle of.
    logger: { warn: message => { ctx.logger.warn(message) } },
    hostJobs: new ClaudeHostJobs(() => ctx.get('jobs'), message => { ctx.logger.warn(message) }),
  })
  let bootFailure: { error: unknown } | undefined
  // Without Claude Code the provider is still registered: a Claude session
  // then says what is missing. With no provider it kept the profile's other
  // model, and its first message asked for that vendor's API key.
  await findClaude().catch((error: unknown) => { ctx.logger.warn(`dsh-claude: ${error instanceof Error ? error.message : String(error)}`) })
  try {
    const defaultProvider = (ctx.get('agentDefaultModel') as { currentSelection(): { provider: string } } | undefined)?.currentSelection().provider
    const adapter = createClaudeCodeAdapter(supervisor, ctx.agents, ctx.attachments, agent => ctx.agentPresets.composedPreset(agent.ctx), sessionId => reviewComments.drain(sessionId), () => readRenderMode(), request => claudeHelper((path, query) => summarizeSessionTitle(path, request, query)), () => claudeHelper(probeClaudeModels), request => claudeHelper((path, query) => answerTimelineReport(path, request, query)))
    const routes: ClaudeRouteRegistration = ctx.llm.registerAdapter(
      initialClaudeProviderRoutes(defaultProvider),
      adapter,
    )
    // A gateway's upstreams each get a provider route, and they are known only
    // from the lineup: the probe below and every session start report one.
    // A lineup an earlier load of this plugin recorded is still in memory.
    const syncRoutes = (): void => { syncClaudeProviderRoutes(routes, message => { ctx.logger.warn(message) }) }
    ctx.effect(() => onClaudeLineup(syncRoutes), 'dsh-claude: provider routes')
    syncRoutes()
    // The gateway's own models join the lineup next to the CLI's. Its list is
    // read again every 10 minutes (one local request), so a model added in
    // magpie shows without a Host restart; until the first read succeeds it is
    // tried every 30 s. The rows leave with the config or the plugin: a row
    // left behind would run on the direct sign-in, which has no such model.
    recordGatewayModels([])
    if (gateway !== undefined) {
      let stopped = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const refreshGatewayModels = async (): Promise<void> => {
        const models = await readGatewayModels(gateway)
        if (stopped) return
        if (models !== undefined) {
          gatewayLevels.clear()
          for (const model of models) gatewayLevels.set(model.info.value, model.levels)
          recordGatewayModels(models.map(model => model.info))
        }
        timer = setTimeout(() => { void refreshGatewayModels() }, models === undefined ? GATEWAY_MODELS_RETRY_MS : GATEWAY_MODELS_REFRESH_MS)
        timer.unref?.()
      }
      void refreshGatewayModels()
      ctx.effect(() => () => {
        stopped = true
        if (timer !== undefined) clearTimeout(timer)
        recordGatewayModels([])
      }, 'dsh-claude: gateway models')
    }
    // The profile's default model is written by whatever the user last picked,
    // so it can hold a spelling a later lineup no longer lists -- every new
    // session then opens on it and the selector prints `claude/<id>`. Once
    // the lineup is known, a default the lineup maps is rewritten to its row,
    // under the route that lists the row.
    void ensureClaudeModels(() => claudeHelper(probeClaudeModels)).then(() => {
      const defaults = ctx.get('agentDefaultModel') as {
        currentSelection(): { provider: string; model: string; reasoningEffort?: string }
        saveSelection(next: { provider: string; model: string; reasoningEffort?: string }): Promise<void>
      } | undefined
      const current = defaults?.currentSelection()
      if (defaults === undefined || current === undefined || !isClaudeProvider(current.provider)) return
      const next = canonicalClaudeSelection(current)
      if (next.provider === current.provider && next.model === current.model) return
      return defaults.saveSelection(next)
    }).catch((error: unknown) => {
      ctx.logger.warn(`dsh-claude: could not normalize the default model: ${error instanceof Error ? error.message : String(error)}`)
    })
    // Steering entry point. A message steered into a running Claude turn has to
    // pass through the supervisor that owns that turn's process; whoever takes
    // it out of the agent inbox calls this first, and `unavailable` tells them
    // to keep the message for a later turn instead of losing it.
    ctx.provide(CLAUDE_STEERING_SERVICE, {
      deliver: (sessionId, prompt): ClaudeSteeringOutcome => supervisor.deliverSteering(sessionId, prompt),
    } satisfies ClaudeSteeringService)
    // A row written into a turn DSH already closed corrupts the whole log
    // (2026-12-10). The supervisor stops a running Claude turn's rows when
    // DSH ends the turn they write to.
    ctx.effect(() => ctx.on('session/event', (session, event) => {
      if (event.type !== 'turn/end') return
      const turn = (event.data as { turn?: unknown } | undefined)?.turn
      if (typeof turn === 'number') supervisor.dshTurnEnded(session.id as string, turn)
    }), 'dsh-claude: stop rows when DSH ends their turn')
    // And the one caller that always exists: DSH's own Steer action, which puts
    // the message in the agent's next-step inbox. Nothing else would claim it
    // until this turn ended.
    ctx.effect(() => mountClaudeSteering(
      ctx,
      supervisor,
      ctx.attachments,
      async () => (await readRenderMode()) === 'native',
      message => { ctx.logger.warn(message) },
    ), 'dsh-claude: steering bridge')
    // DSH empties an agent's queue when it stops: the next start fills it again.
    ctx.effect(() => mountWaitingMessages(ctx, {
      ownsSession: agent => {
        // An agent can be announced before its preset is composed; the session
        // log names the preset at that point already.
        const projections = ctx.get('sessionProjections') as { stateOf(session: unknown, name: string): unknown } | undefined
        const preset = ctx.agentPresets.composedPreset(agent.ctx) ?? projections?.stateOf(agent.session, 'agentPreset')
        return preset === CLAUDE_CODE_PRESET_ID
      },
      hostStopping: () => hostStopping(ctx),
      recordWriter: pluginRecordWriter,
      warn: message => { ctx.logger.warn(message) },
    }), 'dsh-claude: messages that waited when DSH stopped')
    // Input DSH claims between two steps of one Claude turn: steered into the
    // turn, or left for the next DSH turn.
    ctx.effect(() => mountLateStepInputs(
      ctx,
      {
        isBusy: sessionId => supervisor.isBusy(sessionId),
        canSteer: sessionId => supervisor.canSteer(sessionId),
        deliverSteering: (sessionId, prompt, messageIds, notice) => supervisor.deliverSteering(sessionId, prompt, messageIds, notice),
        wasSteered: (sessionId, messageId) => supervisor.wasSteered(sessionId, messageId),
        holdsSteps: agent => adapter.holdsSteps(agent),
        dropSteps: agent => { adapter.dropSteps(agent) },
      },
      ctx.attachments,
      message => { ctx.logger.warn(message) },
    ), 'dsh-claude: input between Claude steps')
    ctx.effect(() => {
      const mounted = new Map<Agent, () => Promise<void>>()
      const pending = new Set<Agent>()
      const MOUNT_RETRY_MS = 200
      const MOUNT_RETRY_LIMIT = 50
      /** A session this plugin just met (created, or switched to the Claude
       *  preset) is put on the sandbox its default mode needs, so a Host whose
       *  default preset is full access does not turn a configured `auto` into
       *  bypass. Sessions found on boot keep whatever they were on. */
      const align = async (agent: Agent): Promise<void> => {
        if (permissionSelector === 'native') return
        const sessionId = agent.id as string
        try {
          const [projection, defaultMode] = await Promise.all([sidecar.read(sessionId), readDefaultPermissionMode()])
          alignSessionWithDefault(hostPresets, agent, projection.permissionMode, defaultMode)
        } catch (error) {
          ctx.logger.warn(`dsh-claude: default permission mode not applied for ${sessionId}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      const mount = (agent: Agent, fresh: boolean) => {
        if (mounted.has(agent)) return
        const sessionId = agent.id as string
        if (fresh) void align(agent)
        const dispose = mountClaudeMetadata(
          ctx,
          supervisor,
          agent,
          supervisorConfig.defaultModel,
          commands => {
            if (commands.length === 0) commandCatalogs.delete(sessionId)
            else commandCatalogs.set(sessionId, commands)
          },
          undefined,
          readGatewayQuotas,
        )
        // Native steps (default on; DSH_CLAUDE_NATIVE_STEPS=0 turns them off): proxies that
        // shadow the Host's bash, read and edit for this Claude agent only.
        // Registered before its first step, so the step declares them.
        const unproxy = dispose !== undefined && nativeStepsEnabled()
          ? registerProxyTools(agent, (caller, toolUseId, signal) => adapter.proxyResult(caller, toolUseId, signal))
          : undefined
        if (dispose !== undefined) {
          mounted.set(agent, unproxy === undefined ? dispose : async () => {
            unproxy()
            await dispose()
          })
        }
        pending.delete(agent)
      }
      // The standing preset mount lands AFTER agent/created (the PresetTree is
      // applied asynchronously), so composedPreset is still undefined at that
      // point. Poll briefly until the join settles, then decide.
      const mountWhenPresetSettles = (agent: Agent, fresh: boolean) => {
        if (mounted.has(agent) || pending.has(agent)) return
        if (ctx.agentPresets.composedPreset(agent.ctx) !== undefined) {
          mount(agent, fresh)
          return
        }
        pending.add(agent)
        let attempts = 0
        const retry = () => {
          if (mounted.has(agent) || !pending.has(agent)) return
          if (ctx.agentPresets.composedPreset(agent.ctx) !== undefined) {
            mount(agent, fresh)
            return
          }
          attempts += 1
          if (attempts >= MOUNT_RETRY_LIMIT) {
            pending.delete(agent)
            return
          }
          const timer = setTimeout(retry, MOUNT_RETRY_MS)
          timer.unref?.()
        }
        const timer = setTimeout(retry, MOUNT_RETRY_MS)
        timer.unref?.()
      }
      const stopCreated = ctx.on('agent/created', ({ agent }) => {
        mountWhenPresetSettles(agent, true)
        return undefined
      })
      // Belt and suspenders: the session records its preset selection as a
      // durable event, which agent-presets republishes as agent-preset/selected.
      // agent-preset/selected is emitted by dsh-agent-preset-registry but is not part
      // of the typed host event map yet; subscribe through a typed escape hatch.
      const onPresetSelected = ctx.on as (event: 'agent-preset/selected', handler: (sessionId: string, preset: string) => void) => () => void
      const stopSelected = onPresetSelected('agent-preset/selected', (sessionId, preset) => {
        if (preset !== CLAUDE_CODE_PRESET_ID) return
        const agent = ctx.agents.get(sessionId as never)
        if (agent !== undefined) mountWhenPresetSettles(agent, true)
      })
      for (const agent of ctx.agents.list()) mountWhenPresetSettles(agent, false)
      return async () => {
        stopCreated()
        stopSelected()
        pending.clear()
        await Promise.allSettled([...mounted.values()].map(dispose => dispose()))
        mounted.clear()
      }
    }, 'dsh-claude: metadata bridges')
    // A preset carries no model, so a blank session switched to or created
    // under one preset can still sit on the other side's model. Move it over
    // through the session controller, the only writer that keeps the Host's
    // per-session selection cache in step with the logged pick.
    ctx.effect(() => {
      type Selection = ModelSelection
      const agentOf = (sessionId: string) => ctx.agents.get(sessionId as never)
      const defaults = () => ctx.get('agentDefaultModel') as { currentSelection(): Selection } | undefined
      const sync = createPresetModelSync({
        currentSelection: sessionId => {
          const agent = agentOf(sessionId)
          const projections = ctx.get('sessionProjections') as { stateOf(session: unknown, name: string): { pending: Selection | null } | undefined } | undefined
          const pending = agent === undefined ? undefined : projections?.stateOf(agent.session, 'modelSelection')?.pending
          return pending ?? defaults()?.currentSelection()
        },
        isBlank: sessionId => {
          const session = agentOf(sessionId)?.session as { header: { origin?: string; parentSession?: string }; requestHeader?(): unknown } | undefined
          // Subagents follow their parent; the controller refuses to select for them.
          if (session === undefined || session.header.origin === 'subagent' || session.header.parentSession !== undefined) return false
          return session.requestHeader?.() === undefined
        },
        selectModel: async request => {
          const controller = ctx.get('sessionController') as { selectModel(request: { sessionId: string } & Selection): Promise<unknown> } | undefined
          if (controller === undefined) throw new Error('the Host mounts no session controller')
          return controller.selectModel(request)
        },
        fallbackOtherModel: async () => {
          for (const provider of ctx.llm.listProviders()) {
            if (isClaudeProvider(provider.id)) continue
            const models = await ctx.llm.listModels(provider.id).catch(() => [])
            if (models[0] !== undefined) return { provider: provider.id, model: models[0].id }
          }
          return undefined
        },
        defaultClaudeModel: () => supervisorConfig.defaultModel,
        warn: message => { ctx.logger.warn(message) },
      })
      sync.remember(defaults()?.currentSelection())
      const onPresetSelected = ctx.on as (event: 'agent-preset/selected', handler: (sessionId: string, preset: string) => void) => () => void
      const stopSelected = onPresetSelected('agent-preset/selected', (sessionId, preset) => {
        void sync.sync(sessionId, preset)
      })
      // A new session records its preset in its header, not as a selection
      // event, and its composition lands after agent/created: wait for it.
      const stopCreated = ctx.on('agent/created', ({ agent }) => {
        let attempts = 0
        const check = (): void => {
          const preset = ctx.agentPresets.composedPreset(agent.ctx)
          if (preset !== undefined) {
            void sync.sync(agent.id as string, preset)
            return
          }
          if (++attempts < 25) setTimeout(check, 200).unref?.()
        }
        check()
        return undefined
      })
      return () => {
        stopSelected()
        stopCreated()
      }
    }, 'dsh-claude: preset model sync')
  } catch (error) {
    bootFailure = { error }
  }
  ctx.on('agent/disposed', async ({ agent }) => {
    reviewComments.disposeSession(agent.id as string)
    await supervisor.disposeSession(agent.id as string, 'agent disposed by the Host')
  })
  // Set once the reconciliation below is wired; the Client's sweep route kicks
  // it so a deleted workspace does not wait out the interval.
  let sweepWorktrees: (() => void) | undefined
  // Deleting a workspace from the sidebar is a durable-registry mutation with
  // no agent lifecycle edge, so worktree cleanup reconciles leases against
  // the workspace registry instead: unreferenced clean worktrees are removed
  // on boot, on the Client's deletion kick, and on a slow interval.
  // workspaceRegistry is not part of this plugin's typed host surface yet;
  // inject through an untyped escape hatch so older Hosts without the service
  // simply never start the sweep.
  const injectWorkspaceRegistry = ctx.inject as unknown as (
    deps: readonly string[],
    callback: (sweepCtx: Context & {
      workspaceRegistry: {
        list(): readonly { readonly path: string }[]
        archiveSession(sessionId: string): Promise<void>
      }
    }) => void,
  ) => void
  injectWorkspaceRegistry(['workspaceRegistry'], sweepCtx => {
    // Deleting a workspace only drops its registration: the Host keeps every
    // session log, and rebuilds the workspace from those headers on the next
    // boot. Archiving the sessions that lived in the worktree is what makes
    // the deletion stick. Resolved per sweep rather than injected so a Host
    // without the service still gets worktree cleanup.
    const archiveSessions = async (worktreePath: string): Promise<void> => {
      const persistence = sweepCtx.get('sessionPersistence') as {
        list(): Promise<readonly { readonly id?: unknown; readonly cwd?: unknown }[]>
      } | undefined
      if (persistence === undefined) return
      const target = comparablePath(worktreePath)
      for (const header of await persistence.list()) {
        if (typeof header.id !== 'string' || typeof header.cwd !== 'string') continue
        if (comparablePath(header.cwd) !== target) continue
        await sweepCtx.workspaceRegistry.archiveSession(header.id).catch(() => undefined)
      }
    }
    const sweep = (): void => {
      try {
        const paths = sweepCtx.workspaceRegistry.list().map(workspace => workspace.path)
        void repositorySetup.cleanupOrphans(paths, archiveSessions).catch(() => undefined)
      } catch {
        // The registry can be mid-teardown; skip this pass.
      }
    }
    sweepCtx.effect(() => {
      sweep()
      sweepWorktrees = sweep
      // The kick covers the deletion the user is watching; this poll is the
      // backstop for a Client that never sent one. A pass with nothing to
      // reconcile is one small file read.
      const timer = setInterval(sweep, 60_000)
      timer.unref?.()
      return () => {
        sweepWorktrees = undefined
        clearInterval(timer)
      }
    }, 'dsh-claude: worktree reconciliation')
  })
  const wakeForScheduledSend = scheduledSendWaker({
    resume: async sessionId => { await ensureAgent(ctx, sessionId) },
    cancelAll: sessionId => { for (const send of scheduledSends.list(sessionId)) scheduledSends.cancel(sessionId, send.id) },
    warn: message => { ctx.logger.warn(message) },
  })
  const scheduledSends = new ScheduledSendStore({
    file: dshHomePath('plugins', 'dsh-claude', 'scheduled-sends.json'),
    logger: { warn: message => { ctx.logger.warn(message) } },
    deliver: (sessionId, text) => {
      const agent = ctx.agents.get(sessionId as never)
      if (agent === undefined) {
        // A session the Host has not loaded (after a restart, or never opened)
        // is resumed the way a /loop restore resumes one; the next tick sends.
        wakeForScheduledSend(sessionId)
        return 'unavailable'
      }
      agent.followup({
        id: randomUUID() as never,
        role: 'user' as const,
        source: { kind: 'user' as const },
        content: [{ type: 'text' as const, text }],
      })
      return 'sent'
    },
  })
  // After a restart, start the /loop schedules and crons the last run held.
  // Wait for the Host to finish loading; a dormant session is resumed the way
  // dsh-sentinel resumes one (default model selection, saved agent preset).
  ctx.effect(() => {
    const timer = setTimeout(() => {
      void loops.load().then(saved => supervisor.restoreLoops(saved, sessionId => ensureAgent(ctx, sessionId)))
    }, LOOP_RESTORE_DELAY_MS)
    timer.unref?.()
    return () => { clearTimeout(timer) }
  }, 'dsh-claude: restore /loop schedules')
  // After a restart, take back the Claude processes the last run left in
  // keepers, once the Host has loaded its sessions.
  if (keeperOn) {
    const pruneKeepers = (): void => {
      try {
        const removed = pruneKeeperDirs()
        if (removed > 0) ctx.logger.info(`dsh-claude: removed ${String(removed)} directories of keepers that exited`)
      } catch (error) {
        ctx.logger.warn(`dsh-claude: keeper clean-up failed: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    ctx.effect(() => {
      const timer = setTimeout(() => {
        keeperTrace('adoption timer fired')
        void supervisor.adoptKeepers(sessionId => ensureAgent(ctx, sessionId))
          .finally(() => { pruneKeepers() })
      }, KEEPER_ADOPT_DELAY_MS)
      timer.unref?.()
      // Keepers that exited since: their directories go once an hour.
      const sweep = setInterval(pruneKeepers, KEEPER_PRUNE_INTERVAL_MS)
      sweep.unref?.()
      return () => {
        clearTimeout(timer)
        clearInterval(sweep)
      }
    }, 'dsh-claude: adopt Claude processes left in keepers')
  }
  ctx.effect(() => {
    void scheduledSends.load().then(() => { scheduledSends.start() })
    return () => { void scheduledSends.dispose() }
  }, 'dsh-claude: scheduled sends')
  // Whether a Claude turn is running, in a file a restart script can read
  // without the web session's cookie: restarting DSH aborts every open turn.
  ctx.effect(() => {
    const file = dshHomePath('plugins', 'dsh-claude', 'activity.json')
    let last = ''
    let lastWrite = 0
    // kept: sessions whose running turn lives in a keeper, which a restart
    // leaves running (a restart script can choose not to wait for them).
    const write = (running: number, stopped = false, kept: readonly string[] = []): void => {
      const key = `${running}:${stopped}:${kept.join(',')}`
      const now = Date.now()
      if (key === last && now - lastWrite < 20_000) return
      last = key
      lastWrite = now
      try {
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, JSON.stringify({ pid: process.pid, running, stopped, updatedAt: now, kept }))
      } catch { /* a status file must never disturb a turn */ }
    }
    const sample = (): void => {
      const snapshots = supervisor.snapshots()
      write(
        snapshots.filter(item => item.state === 'running' || item.state === 'interrupting').length,
        false,
        snapshots.filter(item => item.keptTurn === true).map(item => item.sessionId),
      )
    }
    sample()
    const timer = setInterval(sample, 2_000)
    timer.unref?.()
    return () => {
      clearInterval(timer)
      write(0, true)
    }
  }, 'dsh-claude: activity file')
  const phoneNoticeStore = new PhoneNoticeStore(dshHomePath('plugins', 'dsh-claude', 'phone-notices.json'))
  ctx.effect(() => mountPhoneNotices(ctx, {
    notifier: new PhoneNotifier({ store: phoneNoticeStore, warn: message => { ctx.logger.warn(message) } }),
    ownsSession: sessionId => {
      const agent = ctx.agents.get(sessionId as never)
      return agent !== undefined && ctx.agentPresets.composedPreset(agent.ctx) === CLAUDE_CODE_PRESET_ID
    },
  }), 'dsh-claude: phone notices')
  ctx.effect(() => () => reviewComments.dispose(), 'dsh-claude: review comments store')
  ctx.effect(() => () => supervisor.dispose(), 'dsh-claude: process supervisor')
  ctx.effect(() => () => repositoryStatus.dispose(), 'dsh-claude: repository status cache')
  ctx.inject(['webServer'], webCtx => {
    registerClaudeClientDiagnosticsRoute(webCtx)
    registerClaudeDoctorRoutes(webCtx, subprocess, supervisor, supervisorConfig, () => configValue(config, 'executablePath') || undefined, bootFailure, () => regionGate.ensure())
    const desktopActions = webCtx.get('desktopActions') as { requestRestart?: () => void } | undefined
    registerClaudeUpdateRoutes(webCtx, subprocess, {
      ...(typeof desktopActions?.requestRestart === 'function'
        ? { requestRestart: desktopActions.requestRestart.bind(desktopActions) }
        : {}),
    })
    registerClaudeGlobalSettingsRoute(webCtx, {
      defaultLimits,
      models: () => claudeModelsOf(CLAUDE_CODE_PROVIDER).map(row => ({ value: row.id, label: row.name })),
      cliModels: () => latestClaudeModels().map(row => ({ value: row.value, label: row.name })),
      onUpdated: async () => {
        await applySettingsOverrides()
        permissionSelector = await readPermissionSelector()
        supervisor.limitsChanged()
        regionGate.refresh()
      },
    })
    /** Linked pull requests cleaned up, as `clone root + branch`: the log
     *  still names them, so the sweep has to be told to stop listing them. */
    const cleanedLinked = new Set<string>()
    registerRepositorySetupRoute(webCtx, repositorySetup, () => sweepWorktrees?.(), (path, branch) => {
      repositoryStatus.invalidate(path)
      if (branch !== undefined) cleanedLinked.add(`${path}\0${branch}`)
    })
    registerRepositoryFileRoute(webCtx, repositoryStatus)
    registerJiraRoute(webCtx, new JiraService())
    const repositoryActions = new RepositoryActionService(claudeRuntime, locateClaude, cwd => repositoryStatus.invalidate(cwd))
    /** Checkouts besides its own a session's routes may act on: every root a
     *  projection sweep has ever vouched for, so a transient probe failure in
     *  one sweep does not un-authorise a linked bar the client still shows. */
    const extraRoots = new SessionRootLedger(MAX_EXTRA_REPOSITORIES * 4)
    const cwdForClaudeSession = (sessionId: string, root?: string): string | undefined => {
      const agent = webCtx.agents.get(sessionId as never)
      if (agent === undefined || webCtx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID) return undefined
      if (root === undefined) return agent.session.header.cwd
      return extraRoots.allows(sessionId, root) ? root : undefined
    }
    const extraRepositoriesForClaudeSession = async (sessionId: string, activities: readonly ClaudeActivityEvent[]): Promise<readonly RepositoryStatus[]> => {
      const cwd = cwdForClaudeSession(sessionId)
      if (cwd === undefined) return []
      // Not awaited yet: the other checkouts are inspected alongside it, so
      // those of one repository share a single GitHub query.
      const inspected = repositoryStatus.inspect(cwd)
      const own = await repositoryStatus.rootOf(cwd)
      const touched = await touchedRepositoryRoots(touchedFilePaths(activities), own ?? cwd, directory => repositoryStatus.rootOf(directory), MAX_EXTRA_REPOSITORIES)
      // The repository's other worktrees too: a teammate agent's edits are in
      // its own process, not in this session's tool calls, and a worktree
      // with unfinished work in it went unlisted. Only one with something
      // pending survives the filter below, so an idle sibling adds nothing.
      const siblings = own === undefined ? [] : (await repositoryStatus.worktreesOf(own)).filter(root => root !== own && root !== cwd)
      const roots = [...new Set([...touched, ...siblings])].slice(0, MAX_EXTRA_REPOSITORIES)
      const probed = await Promise.all(roots.map(root => repositoryStatus.inspectLinked(root)))
      const checkouts = probed.filter(status => linkedRepositoryShown(status))
      // Pull requests the log names that no linked checkout is sitting on any
      // more: the checkout moved on, the pull request did not. A clone of the
      // same repository the session went through, even one back on its base
      // branch, is still where gh can merge it or read its checks from.
      const covered = new Set(checkouts.map(status => `${status.remote?.toLowerCase()}#${status.pullRequest?.number}`))
      const pullRequests = touchedPullRequests(activities, (await inspected).remote)
        .filter(item => !covered.has(`${item.repository}#${item.number}`))
        .slice(0, Math.max(0, MAX_EXTRA_REPOSITORIES - checkouts.length))
      // Clones stand side by side: the session's own next to the user's other
      // checkouts, a fan-out's under one scratch directory. A pull request the
      // log named but whose clone no command named by its full path is looked
      // for under those parents by its repository name.
      const parents = [...new Set([own ?? cwd, ...probed.flatMap(status => (status.root === undefined ? [] : [status.root]))].map(root => dirname(root)))]
      const visited = pullRequests.length === 0 ? [] : visitedPaths(activities)
      const cloneFor = async (item: { repository: string }): Promise<string | undefined> => {
        const named = probed.find(status => status.status === 'ready' && status.remote?.toLowerCase() === item.repository && status.root !== undefined)
        if (named?.root !== undefined) return named.root
        const name = item.repository.split('/').at(-1) ?? ''
        // A checkout the session went into, even only to read it, first.
        // ponytail: only paths naming the repository, so a long log costs no probes.
        const went = visited.filter(path => path.toLowerCase().includes(name.toLowerCase()))
        for (const candidate of [...went, ...parents.map(parent => join(parent, name))]) {
          const root = await repositoryStatus.rootOf(candidate)
          if (root === undefined) continue
          const status = await repositoryStatus.inspect(root)
          if (status.status === 'ready' && status.remote?.toLowerCase() === item.repository) return root
        }
        return undefined
      }
      const detached = (await Promise.all(pullRequests.map(async item => {
        const cloneRoot = await cloneFor(item)
        const status = await repositoryStatus.inspectPullRequest(cloneRoot ?? cwd, item.repository, item.number)
        if (cloneRoot === undefined || status.status !== 'ready') return status
        if (status.branch !== undefined && cleanedLinked.has(`${cloneRoot}\0${status.branch}`)) return { status: 'unavailable' as const, cwd }
        return { ...status, root: cloneRoot }
      }))).filter(status => linkedRepositoryShown(status))
      const linked = [...checkouts, ...detached]
      extraRoots.vouch(sessionId, linked.flatMap(status => (status.root === undefined ? [] : [status.root])))
      return linked
    }
    registerRepositoryActionRoute(webCtx, repositoryActions, cwdForClaudeSession)
    registerClaudePromptsRoute(webCtx)
    const promptAssist = new PromptAssistService(claudeRuntime, locateClaude)
    registerClaudePromptNameRoute(webCtx, promptAssist)
    registerClaudePromptRefineRoute(webCtx, promptAssist)
    registerPullRequestFeedbackRoute(webCtx, new PullRequestFeedbackService(subprocess), cwdForClaudeSession)
    registerAskRoute(webCtx, new AskService(claudeRuntime, locateClaude, gatewayEnv), cwdForClaudeSession, sessionId => {
      const snapshot = supervisor.snapshots().find(item => item.sessionId === sessionId)
      return snapshot === undefined ? undefined : { model: claudeModelValue(snapshot.model), ...(snapshot.thinkingMode === undefined ? {} : { thinkingMode: snapshot.thinkingMode }) }
    })
    const ownsClaudeSession = (sessionId: string): boolean => {
      const agent = webCtx.agents.get(sessionId as never)
      return agent !== undefined && webCtx.agentPresets.composedPreset(agent.ctx) === CLAUDE_CODE_PRESET_ID
    }
    const sideQuestions = new SideQuestionStore(async (sessionId, question, signal) => {
      const agent = claudeAgent(sessionId)
      const next = agent?.model?.current()
      if (agent === undefined || next === undefined || !isClaudeProvider(next.provider)) throw new Error('The Claude session is unavailable.')
      return supervisor.sideQuestion(agent, next.model, thinkingModeFor(next.reasoningEffort), question, signal)
    })
    webCtx.on('agent/disposed', ({ agent }) => { sideQuestions.close(agent.id as string) })
    registerSideQuestionRoute(webCtx, sideQuestions, ownsClaudeSession)
    registerReviewCommentRoute(webCtx, reviewComments, ownsClaudeSession)
    registerPlanFeedbackRoute(webCtx, supervisor.planFeedback, ownsClaudeSession)
    registerClaudeBackgroundTaskRoute(webCtx, { background: (sessionId, toolUseId) => supervisor.backgroundToolCall(sessionId, toolUseId) })
    registerClaudeRewindRoute(webCtx, sidecar, {
      eventsFor: sessionId => {
        const agent = webCtx.agents.get(sessionId as never)
        return agent === undefined || webCtx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID
          ? undefined
          : agent.session.snapshotEvents()
      },
      busy: sessionId => supervisor.snapshots().some(item => (
        item.sessionId === sessionId && (item.state === 'running' || item.state === 'interrupting')
      )),
      reset: sessionId => {
        sideQuestions.close(sessionId)
        return supervisor.disposeSession(sessionId, 'rewind reset')
      },
      restoreFiles: async (sessionId, tree) => {
        const agent = webCtx.agents.get(sessionId as never)
        const cwd = agent?.session.header.cwd
        return cwd === undefined ? false : restoreWorktreeTree(subprocess, cwd, tree)
      },
    })
    const claudeAgent = (sessionId: string) => {
      const agent = webCtx.agents.get(sessionId as never)
      return agent === undefined || webCtx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID ? undefined : agent
    }
    registerClaudePhoneNoticeRoutes(webCtx, phoneNoticeStore)
    registerClaudeRecapRoute(webCtx, {
      eventsFor: sessionId => claudeAgent(sessionId)?.session.snapshotEvents(),
      enabled: () => awaySummaryOn(),
      writerFor: sessionId => {
        const agent = claudeAgent(sessionId)
        return agent === undefined ? undefined : pluginRecordWriter(agent.session)
      },
      summarize: context => claudeHelper((path, query) => summarizeAway(path, { context, route: awaySummaryRoute() }, query)),
    })
    registerClaudeWarmRoute(webCtx, sessionId => {
      const agent = claudeAgent(sessionId)
      if (agent === undefined) return undefined
      // What the next turn will run with: a process on another model or on
      // `ultracode` cannot be switched, and the turn would replace it.
      const next = agent.model?.current()
      if (next === undefined || !isClaudeProvider(next.provider)) return Promise.resolve(false)
      return supervisor.warm(agent, next.model, thinkingModeFor(next.reasoningEffort))
    })
    registerPlanUsageRoute(webCtx, async fetchedAt => {
      const quotas = await readGatewayQuotas(fetchedAt)
      return quotas ?? claudeHelper((path, query) => probePlanUsage(path, fetchedAt, query))
    })
    const claudeSessionBusy = (sessionId: string): boolean => supervisor.snapshots().some(item => (
      item.sessionId === sessionId && (item.state === 'running' || item.state === 'interrupting')
    ))
    registerClaudePermissionModeRoute(webCtx, sidecar, {
      ownsSession: ownsClaudeSession,
      busy: claudeSessionBusy,
      applyHostPreset: async (sessionId, sandbox) => {
        const agent = webCtx.agents.get(sessionId as never)
        return agent !== undefined && applyHostPreset(hostPresets, agent, sandbox)
      },
    })
    const permissionModeForClaudeSession = async (sessionId: string): Promise<ClaudePermissionModeView | undefined> => {
      const agent = webCtx.agents.get(sessionId as never)
      if (agent === undefined || webCtx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID) return undefined
      const projection = await sidecar.read(sessionId)
      const folded = claudePermissionMode(agent.session.snapshotEvents(), permissionSelector === 'native' ? undefined : projection.permissionMode ?? await readDefaultPermissionMode())
      // `auto` is per model. The model is only known here while a process is
      // live; a session between processes is offered the mode, and the CLI
      // answers for itself on the next spawn.
      const live = supervisor.snapshots().find(item => item.sessionId === sessionId)
      const autoSupported = live === undefined ? undefined : claudeModelRow(live.model)?.supportsAutoMode
      const mode = folded === 'auto' && autoSupported === false ? 'default' : folded
      return { mode, locked: claudeSessionBusy(sessionId), ...(autoSupported === undefined ? {} : { autoSupported }) }
    }
    registerClaudeProjectionRoute(webCtx, sidecar, ownsClaudeSession, sessionId => commandCatalogs.get(sessionId) ?? [], async sessionId => {
      const agent = webCtx.agents.get(sessionId as never)
      if (agent === undefined || webCtx.agentPresets.composedPreset(agent.ctx) !== CLAUDE_CODE_PRESET_ID) return undefined
      const cwd = agent.session.header.cwd
      return cwd === undefined ? undefined : repositoryStatus.inspect(cwd)
    }, sessionId => reviewComments.list(sessionId), extraRepositoriesForClaudeSession, permissionModeForClaudeSession, () => permissionSelector, (listener) => {
      // The selection event lands before the preset mount does (see the
      // metadata bridges), so wait for ownership to match the pick.
      const onPresetSelected = webCtx.on as (event: 'agent-preset/selected', handler: (sessionId: string, preset: string) => void) => () => void
      return onPresetSelected('agent-preset/selected', (sessionId, preset) => {
        let attempts = 0
        const check = (): void => {
          attempts += 1
          if (ownsClaudeSession(sessionId) === (preset === CLAUDE_CODE_PRESET_ID) || attempts >= 25) {
            listener(sessionId)
            return
          }
          setTimeout(check, 200).unref?.()
        }
        check()
      })
    }, sessionId => {
      const view = supervisor.loopView(sessionId)
      const sends = scheduledSends.list(sessionId)
      return sends.length === 0 ? view : { ...(view ?? { jobs: [] }), sends }
    }, sideQuestions)
    // A session the Host has not loaded takes a send if Claude Code ran it; the
    // send wakes it when due. Resuming here would outlast the route's budget.
    registerScheduledSendRoute(webCtx, scheduledSends, sessionId =>
      webCtx.agents.get(sessionId as never) === undefined ? sidecar.hasRecord(sessionId) : ownsClaudeSession(sessionId))
  })
}

const ensureAgentResumes = new WeakMap<object, Map<string, Promise<Agent | undefined>>>()

/** A session's live agent, resumed when dormant: the way dsh-sentinel wakes a
 *  dormant session (the default model selection, then the session's saved
 *  agent preset, which routes a Claude session to this plugin). Callers for
 *  one session share one resume. */
async function ensureAgent(ctx: Context, sessionId: string): Promise<Agent | undefined> {
  const live = ctx.agents.get(sessionId as never)
  if (live !== undefined) return live
  let pending = ensureAgentResumes.get(ctx)
  if (pending === undefined) ensureAgentResumes.set(ctx, pending = new Map())
  const running = pending.get(sessionId)
  if (running !== undefined) return running
  const resume = (async () => {
    const defaults = ctx.get('agentDefaultModel') as { currentSelection(): Record<string, unknown> } | undefined
    const handle = await ctx.agents.resume({
      resumeSessionId: sessionId as never,
      agentOptions: { ...(defaults?.currentSelection() ?? {}) } as never,
      setup: async (agentCtx: Context, agent: Agent) => {
        const projections = ctx.get('sessionProjections') as { stateOf(session: unknown, name: string): unknown } | undefined
        const presetId = projections?.stateOf(agent.session, 'agentPreset') ?? undefined
        await (ctx.agentPresets as unknown as { mount(ctx: Context, id: unknown): Promise<void> }).mount(agentCtx, presetId)
      },
    } as never)
    return handle.agent
  })().finally(() => { pending!.delete(sessionId) })
  pending.set(sessionId, resume)
  return resume
}

/** A cordis fiber, as far as this check reads it. */
interface FiberView {
  readonly uid: number | null
  readonly state: number
  readonly parent: { readonly fiber: FiberView }
}

/** Set on the first SIGTERM or SIGINT, the Host's own stop signals. */
let stopSignalled = false
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { stopSignalled = true })

/** Whether the Host is stopping or unloading this plugin: a stop signal came,
 *  or this plugin's fiber or an ancestor (the root, at shutdown) is being
 *  disposed (cordis: `uid` null, or state 5, unloading). An agent that is
 *  disposed while all of them stay up is not a stop. */
export function hostStopping(ctx: Context): boolean {
  if (stopSignalled) return true
  let fiber = (ctx as unknown as { fiber?: FiberView }).fiber
  for (let depth = 0; fiber !== undefined && depth < 64; depth++) {
    if (fiber.uid === null || fiber.state === 5) return true
    const parent: FiberView | undefined = fiber.parent?.fiber
    if (parent === undefined || parent === fiber) return false
    fiber = parent
  }
  return false
}
