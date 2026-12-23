import { randomUUID } from 'node:crypto'
import { createSdkMcpServer, tool, type McpSdkServerConfigWithInstance, type SdkMcpToolDefinition } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import type ToolsService from '@deepseek-ai/dsh-tools'
import { z } from 'zod'

/** The MCP server name Claude sees: the bridged tools read `mcp__dsh__<name>`. */
export const DSH_TOOL_BRIDGE_SERVER = 'dsh'

/** DSH tools a Claude session may call unless the plugin config names others.
 *
 *  Claude Code runs its own loop and has its own file, shell, web and subagent
 *  tools, so only DSH tools with no Claude twin are offered. The sentinel is
 *  the first: a watch belongs to the session that registers it, and before
 *  this bridge nothing could register one for a Claude session. The Timeline
 *  task tree is the second: DSH-native models fill the panel's task tree and
 *  progress bar with it, and a Claude session left it empty (2026-12-10).
 *  Delegation is the third. */
/** The line every delegated brief ends with. Without it, a delegated child
 *  could end on a progress line, and its findings did not reach the lead. */
export const SUBAGENT_REPORT_RULE = 'Your last message must be the full report itself. Do not end on a progress line.'

/** The arguments sent to the DSH tool. A subagent brief gets the report rule
 *  once, so no caller can leave it out. A child on a Claude route gets the
 *  claude preset unless the caller names one: the adapter refuses that route in
 *  every other preset, and DSH's own default is `standard`.
 *
 *  `inheritedProvider` gives the provider of a child whose call names none.
 *  DSH reads an empty string as no provider. */
export function bridgedArguments(name: string, args: Record<string, unknown>, inheritedProvider: () => string | undefined = () => undefined): Record<string, unknown> {
  if (name !== 'subagent') return args
  const out = { ...args }
  if (typeof out.prompt === 'string' && !out.prompt.includes(SUBAGENT_REPORT_RULE)) {
    out.prompt = `${out.prompt.trimEnd()}\n\n${SUBAGENT_REPORT_RULE}`
  }
  if (out.agent_preset === undefined) {
    const provider = out.provider === undefined || out.provider === '' ? inheritedProvider() : out.provider
    if (isClaudeProvider(provider)) out.agent_preset = CLAUDE_CODE_PRESET_ID
  }
  return out
}

/** The provider DSH gives a child whose call names none: the default child
 *  route of the Host settings, else the parent's current route. */
function inheritedChildProvider(parent: Agent): string | undefined {
  const settings = parent.ctx.get('subagentModelSelection') as { defaultRoute?(): { provider: string } | undefined } | undefined
  // A Host without agent.model (0.1.7) reads the route of the last request, else the one the agent was created with.
  const { model } = parent as { model?: Agent['model'] }
  const current = model === undefined ? parent.session.requestHeader()?.config ?? parent.options : model.current()
  return (settings?.defaultRoute?.() ?? current)?.provider
}

/** The parameters Claude sees. The bundle patch allows the claude preset so
 *  that {@link bridgedArguments} can choose it. It is not offered as a choice:
 *  it has no DSH file tools, so a child on another model could not work in it. */
function bridgedParameters(name: string, parameters: unknown): unknown {
  const schema = parameters as { properties?: Record<string, { enum?: unknown; description?: string }> } | undefined
  const preset = schema?.properties?.agent_preset
  if (name !== 'subagent' || !Array.isArray(preset?.enum)) return parameters
  return {
    ...schema,
    properties: {
      ...schema?.properties,
      agent_preset: {
        ...preset,
        enum: preset.enum.filter(id => id !== CLAUDE_CODE_PRESET_ID),
        description: `${preset.description ?? ''} Omit it for a child on provider \`${CLAUDE_CODE_PROVIDER}\` or \`${CLAUDE_CODE_PROVIDER_PREFIX}*\`, named or inherited: that child runs in the ${CLAUDE_CODE_PRESET_ID} preset.`.trimStart(),
      },
    },
  }
}

import { CLAUDE_CODE_PRESET_ID, CLAUDE_CODE_PROVIDER, CLAUDE_CODE_PROVIDER_PREFIX, DEFAULT_BRIDGED_DSH_TOOLS, isClaudeProvider } from './constants.ts'

/** The model-facing fields of one Host tool, as either listing API returns them. */
export interface DshToolSchema {
  name: string
  description?: string
  parameters?: unknown
}

/** The parts of the Host's tool registry the bridge uses, typed from the
 *  Host package where that has stayed stable.
 *
 *  `execute` takes a batch of raw model calls; a hand-written single-call
 *  shape here once made every bridged call fail on the Host.
 *
 *  Listing changed shape: DSH 0.2.3-alpha.3 removed `schemas()` and kept
 *  `getAll()`, which lists the entries of the root the scope selects. Hosts
 *  before it have `schemas()` and no `getAll()`. Both list the tools the
 *  session's agent can call, so the bridge probes for whichever the loaded
 *  Host offers instead of pinning one generation. */
export type DshToolRegistry = Pick<ToolsService, 'execute'> & {
  getAll?: (scope?: Agent) => readonly DshToolSchema[]
  schemas?: (scope?: Agent) => readonly DshToolSchema[]
}

type ContentBlock = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string }

/** The registry's model-facing content as MCP content: text stays text, an
 *  image with base64 data stays an image, anything else is shown as JSON. */
export function mcpContent(blocks: readonly unknown[]): ContentBlock[] {
  const out: ContentBlock[] = []
  for (const block of blocks) {
    const value = block !== null && typeof block === 'object' ? block as Record<string, unknown> : undefined
    if (value?.type === 'text' && typeof value.text === 'string') {
      out.push({ type: 'text', text: value.text })
      continue
    }
    const source = value?.source !== null && typeof value?.source === 'object' ? value.source as Record<string, unknown> : undefined
    if (value?.type === 'image' && typeof source?.data === 'string' && typeof source.media_type === 'string') {
      out.push({ type: 'image', data: source.data, mimeType: source.media_type })
      continue
    }
    out.push({ type: 'text', text: JSON.stringify(block) })
  }
  return out.length === 0 ? [{ type: 'text', text: '(no output)' }] : out
}

/** A tool's JSON Schema parameters as the zod shape the SDK's `tool()` takes.
 *  Undefined when the schema is not an object schema zod can read. */
function inputShape(parameters: unknown): z.ZodRawShape | undefined {
  const schema = parameters ?? { type: 'object', properties: {} }
  try {
    const parsed = z.fromJSONSchema(schema as Parameters<typeof z.fromJSONSchema>[0])
    return parsed instanceof z.ZodObject ? parsed.shape : undefined
  } catch {
    return undefined
  }
}

/** The tools one session's agent can call, from whichever listing the Host has.
 *
 *  A Host without a selected root throws `ToolRegistryUnavailableError`, and a
 *  name with several definitions throws `ToolCompositionError`. Both leave the
 *  bridge with nothing to offer right now, so it reports the reason and serves
 *  no tools: a missing list must not fail the Claude session that asked for it. */
function listedSchemas(
  registry: DshToolRegistry,
  scope: Agent,
  warn: (message: string) => void,
): readonly DshToolSchema[] {
  try {
    if (typeof registry.getAll === 'function') return registry.getAll(scope)
    if (typeof registry.schemas === 'function') return registry.schemas(scope)
    warn('dsh-claude: the Host tool registry offers neither getAll() nor schemas(), so no DSH tool is bridged')
  } catch (error) {
    warn(`dsh-claude: the Host tool registry cannot list this session's tools: ${error instanceof Error ? error.message : String(error)}`)
  }
  return []
}

/**
 * An in-process MCP server that hands one Claude session the named DSH tools.
 *
 * The tools are listed as the session's agent sees them when the process
 * starts. Each call resolves the session's agent again, then runs through the
 * Host registry's own pipeline (its policy, guards and approvals), so a call
 * from Claude is the same call a DSH model would make in that session.
 *
 * Undefined when the registry is missing or offers none of the named tools.
 */
export function createDshToolBridge(
  registry: DshToolRegistry | undefined,
  agent: () => Agent | undefined,
  names: readonly string[] = DEFAULT_BRIDGED_DSH_TOOLS,
  warn: (message: string) => void = () => {},
): McpSdkServerConfigWithInstance | undefined {
  const tools = bridgedDshTools(registry, agent, names, warn)
  if (tools.length === 0) return undefined
  return createSdkMcpServer({ name: DSH_TOOL_BRIDGE_SERVER, version: '1.0.0', tools })
}

/** The tool definitions {@link createDshToolBridge} serves; empty when there are none. */
export function bridgedDshTools(
  registry: DshToolRegistry | undefined,
  agent: () => Agent | undefined,
  names: readonly string[] = DEFAULT_BRIDGED_DSH_TOOLS,
  warn: (message: string) => void = () => {},
): SdkMcpToolDefinition[] {
  const current = agent()
  if (registry === undefined || current === undefined || names.length === 0) return []
  const wanted = new Set(names)
  const listed = listedSchemas(registry, current, warn)
  const matched = listed.filter(schema => wanted.has(schema.name))
  if (matched.length === 0 && listed.length > 0) {
    // The registry listed tools, so it is reachable; it just cannot see the
    // requested ones. Name both sides: under a PTC root the only entry is
    // `run_code`, and a silent empty bridge would look like a plugin bug.
    warn(`dsh-claude: none of the requested DSH tools (${names.join(', ')}) are callable in this session; it offers: ${listed.map(schema => schema.name).join(', ')}`)
  }
  return matched
    .flatMap(schema => {
      const shape = inputShape(bridgedParameters(schema.name, schema.parameters))
      if (shape === undefined) return []
      return [tool(schema.name, schema.description ?? schema.name, shape, async (args, extra) => {
        const owner = agent()
        if (owner === undefined) {
          return { isError: true, content: [{ type: 'text', text: 'The DSH session behind this Claude session is not available.' }] }
        }
        const signal = (extra as { signal?: AbortSignal } | undefined)?.signal ?? new AbortController().signal
        const id = randomUUID() as ToolCallId
        const batch = await registry.execute({
          calls: [{ type: 'tool-call', id, name: schema.name, arguments: JSON.stringify(bridgedArguments(schema.name, args, () => inheritedChildProvider(owner))) }],
          signal,
          agent: owner,
        })
        const result = batch.results.find(item => item.callId === id)?.result
        if (result === undefined) {
          return { isError: true, content: [{ type: 'text', text: `DSH returned no result for ${schema.name}.` }] }
        }
        return { ...(result.isError ? { isError: true } : {}), content: mcpContent(result.content) }
      })]
    })
}

/** Run one DSH tool for the session's agent outside Claude's turn (the
 *  Timeline tree sync), through the same registry pipeline as a bridged call.
 *  Undefined when the registry or the agent is missing. */
export function dshToolCaller(
  registry: DshToolRegistry | undefined,
  agent: () => Agent | undefined,
): ((name: string, args: Record<string, unknown>) => Promise<{ isError: boolean; text: string }>) | undefined {
  if (registry === undefined) return undefined
  return async (name, args) => {
    const owner = agent()
    if (owner === undefined) return { isError: true, text: 'The DSH session behind this Claude session is not available.' }
    const id = randomUUID() as ToolCallId
    const batch = await registry.execute({
      calls: [{ type: 'tool-call', id, name, arguments: JSON.stringify(args) }],
      signal: AbortSignal.timeout(30_000),
      agent: owner,
    })
    const result = batch.results.find(item => item.callId === id)?.result
    if (result === undefined) return { isError: true, text: `DSH returned no result for ${name}.` }
    const text = mcpContent(result.content).map(block => block.type === 'text' ? block.text : '').join('\n')
    return { isError: result.isError === true, text }
  }
}
