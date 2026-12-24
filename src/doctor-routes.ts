import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-agent-preset-registry'
import type {} from '@deepseek-ai/dsh-commands'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { CLAUDE_DOCTOR_PATH } from './constants.ts'
import { runClaudeDoctor, type ExecutableRuntime } from './executable.ts'
import type { ClaudeSupervisor, ClaudeSupervisorConfig } from './supervisor.ts'
import { redactText } from './events.ts'
import { registerPluginRoute } from './http.ts'
import { isClaudeProvider } from './constants.ts'
import { canonicalClaudeSelection, claudeLineupKnown, claudeModelsOf, latestClaudeModels } from './model-catalog.ts'

export const CLAUDE_DOCTOR_PROBE_TIMEOUT_MS = 15_000

/** Live metadata-bridge state per agent, maintained by the host plugin. */
export interface ClaudeBridgeDiagnostic {
  attempts: number
  lastError?: string
  lastCatalog?: number
  registered?: string[]
}

export const claudeBridgeDiagnostics = new WeakMap<Agent, ClaudeBridgeDiagnostic>()

function safeMessage(error: unknown): string {
  return redactText(error instanceof Error ? error.message : String(error), 1_000)
}

/** Model selections the selector cannot name: the profile default and each
 *  live Claude session's persisted model (its latest request header), checked
 *  against the rows its own provider route lists. A stranded one shows as
 *  `<provider>/<id>` in the composer; `repairsTo` is the row that stands for
 *  it and `repairsToProvider` the route that lists that row, when they differ. */
export function modelDiagnostics(ctx: Context): unknown {
  try {
    const rows = new Set(latestClaudeModels().map(row => row.id))
    const listed = (provider: string, model: string) => claudeModelsOf(provider).some(row => row.id === model)
    const check = (provider: string, model: string) => {
      if (listed(provider, model)) return { model, listed: true }
      const repair = canonicalClaudeSelection({ provider, model })
      return {
        model,
        listed: false,
        ...(rows.has(repair.model) && repair.model !== model ? { repairsTo: repair.model } : {}),
        ...(rows.has(repair.model) && repair.provider !== provider ? { repairsToProvider: repair.provider } : {}),
      }
    }
    const defaults = (ctx.get('agentDefaultModel') as { currentSelection(): { provider: string; model: string } } | undefined)?.currentSelection()
    const stranded = ctx.agents.list().flatMap(agent => {
      const config = agent.session.requestHeader()?.config
      if (config === undefined || !isClaudeProvider(config.provider) || listed(config.provider, config.model)) return []
      return [{ sessionId: String(agent.id), ...check(config.provider, config.model) }]
    })
    return {
      source: claudeLineupKnown() ? 'cli' : 'seed',
      rows: rows.size,
      ...(defaults === undefined ? {} : {
        default: isClaudeProvider(defaults.provider)
          ? { provider: defaults.provider, ...check(defaults.provider, defaults.model) }
          : { provider: defaults.provider, model: defaults.model },
      }),
      stranded,
    }
  } catch (error) {
    return { error: safeMessage(error) }
  }
}

/** Live command-bridge diagnostics: which agents exist, their presets, and how
 *  many slash commands each agent's registry layer resolves. */
function commandDiagnostics(ctx: Context): unknown {
  try {
    const agents = ctx.agents.list()
    return {
      total: agents.length,
      agents: agents.map(agent => {
        const info: { id: string; preset?: string; commandCount?: number; sample?: string[]; error?: string; bridge?: ClaudeBridgeDiagnostic } = { id: String(agent.id) }
        try {
          const preset = ctx.agentPresets.composedPreset(agent.ctx)
          if (preset !== undefined) info.preset = preset
        } catch (error) {
          info.error = safeMessage(error)
        }
        try {
          const list = ctx.commands.list(agent)
          info.commandCount = list.length
          info.sample = list.slice(0, 10).map(command => command.name)
        } catch (error) {
          info.error = info.error === undefined ? safeMessage(error) : `${info.error}; ${safeMessage(error)}`
        }
        const bridge = claudeBridgeDiagnostics.get(agent)
        if (bridge !== undefined) info.bridge = bridge
        return info
      }),
    }
  } catch (error) {
    return { error: safeMessage(error) }
  }
}

let cachedDoctorReport: any = null
let cachedDoctorAt = 0
let doctorInflight: Promise<any> | null = null
const DOCTOR_CACHE_TTL_MS = 10_000

export function registerClaudeDoctorRoutes(
  ctx: Context,
  runtime: ExecutableRuntime,
  supervisor: ClaudeSupervisor,
  config: Pick<ClaudeSupervisorConfig, 'idleTimeoutMs' | 'maxProcesses'>,
  /** The path in the plugin's settings, if one is set. */
  configuredPath: () => string | undefined,
  /** What stopped the plugin's start, if anything did. */
  bootFailure?: { readonly error: unknown },
  /** Rejects while Claude must not be started (region-gate.ts). */
  allowStart?: () => Promise<void>,
): void {
  registerPluginRoute(ctx, {
    mode: 'unary',
    kind: 'exact',
    path: CLAUDE_DOCTOR_PATH,
    methods: ['GET'],
    budget: 'git',
    handler: async io => {
      try {
        const now = Date.now()
        let report: any
        if (cachedDoctorReport !== null && now - cachedDoctorAt < DOCTOR_CACHE_TTL_MS) {
          report = { ...cachedDoctorReport }
        } else {
          if (!doctorInflight) {
            doctorInflight = runClaudeDoctor(runtime, {
              configuredPath: configuredPath(),
              cwd: process.cwd(),
              signal: AbortSignal.any([io.signal, AbortSignal.timeout(CLAUDE_DOCTOR_PROBE_TIMEOUT_MS)]),
              ...(allowStart === undefined ? {} : { allowStart }),
            }).then(res => {
              // A missing program is looked up again at the next refresh:
              // the person may be installing it.
              if (res.executable.status === 'found') {
                cachedDoctorReport = res
                cachedDoctorAt = Date.now()
              }
              return res
            }).finally(() => {
              doctorInflight = null
            })
          }
          report = { ...(await doctorInflight) }
        }
        const processes = supervisor.snapshots()
        if (processes.some(process => process.claudeSessionId !== undefined)) report.handshake = 'ok'
        return { status: 200, value: {
          ...report,
          ...(bootFailure === undefined ? {} : { initialization: { status: 'failed', message: safeMessage(bootFailure.error) } }),
          limits: {
            idleTimeoutMs: config.idleTimeoutMs,
            maxProcesses: config.maxProcesses,
          },
          processes: {
            count: processes.length,
            active: processes.filter(process => process.state === 'running' || process.state === 'starting').length,
          },
          commandBridge: commandDiagnostics(ctx),
          models: modelDiagnostics(ctx),
        } }
      } catch (error) {
        return { status: 500, value: { error: safeMessage(error) } }
      }
    },
  })
}
