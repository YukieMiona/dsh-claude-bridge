import { describe, expect, it, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SUBAGENT_REPORT_RULE, bridgedArguments, bridgedDshTools, createDshToolBridge, mcpContent, type DshToolRegistry } from '../src/dsh-tool-bridge.ts'

const agent = { id: 'session-1' } as unknown as Agent

/** A session on `provider`, in a Host whose settings can name a default child route. */
const parentOn = (provider: string, defaultRoute?: string) => ({
  id: 'session-1',
  model: { current: () => ({ provider, model: 'parent-model' }) },
  ctx: {
    get: (service: string) => service === 'subagentModelSelection'
      ? { defaultRoute: () => defaultRoute === undefined ? undefined : { provider: defaultRoute, model: 'default-child-model' } }
      : undefined,
  },
}) as unknown as Agent

function registry(overrides: Partial<DshToolRegistry> = {}): DshToolRegistry & { execute: ReturnType<typeof vi.fn> } {
  return {
    getAll: () => [
      {
        name: 'sentinel_watch',
        description: 'Register a durable condition watch.',
        parameters: {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['file', 'session'] },
            target: { type: 'string' },
            note: { type: 'string' },
          },
          required: ['kind', 'target', 'note'],
        },
      },
      { name: 'run_code', description: 'Run a program.', parameters: { type: 'object', properties: { code: { type: 'string' } } } },
    ],
    execute: vi.fn(async (input: { calls: readonly { id: string }[] }) => ({ results: [{ callId: input.calls[0]!.id, result: { isError: false, content: [{ type: 'text', text: 'watch-1 registered' }] } }] })),
    ...overrides,
  } as DshToolRegistry & { execute: ReturnType<typeof vi.fn> }
}

describe('DSH tool bridge', () => {
  it('offers only the named tools the session can see', () => {
    const tools = bridgedDshTools(registry(), () => agent, ['sentinel_watch', 'sentinel_list'])
    expect(tools.map(definition => definition.name)).toEqual(['sentinel_watch'])
    expect(Object.keys(tools[0]!.inputSchema)).toEqual(['kind', 'target', 'note'])
  })

  it("runs a call through the Host registry as the session's own agent", async () => {
    const host = registry()
    const [watch] = bridgedDshTools(host, () => agent, ['sentinel_watch'])
    const args = { kind: 'file', target: '/tmp/flag', note: 'wake me' }
    const result = await watch!.handler(args as never, {})
    expect(host.execute).toHaveBeenCalledWith(expect.objectContaining({
      calls: [expect.objectContaining({ type: 'tool-call', name: 'sentinel_watch', arguments: JSON.stringify(args) })],
      agent,
    }))
    expect(result).toEqual({ content: [{ type: 'text', text: 'watch-1 registered' }] })
  })

  it('ends every subagent brief with the report rule, once', async () => {
    // A subagent can end on a progress line; the lead then never gets the
    // findings.
    const host = registry({ getAll: () => [{ name: 'subagent', description: 'Delegate.', parameters: { type: 'object', properties: { prompt: { type: 'string' }, description: { type: 'string' } }, required: ['prompt'] } }] })
    const [spawn] = bridgedDshTools(host, () => parentOn('other'), ['subagent'])
    await spawn!.handler({ prompt: 'Review the diff.\n', description: 'review' } as never, {})
    const sent = JSON.parse(host.execute.mock.calls[0]![0].calls[0].arguments) as { prompt: string }
    expect(sent.prompt).toBe(`Review the diff.\n\n${SUBAGENT_REPORT_RULE}`)
    expect(bridgedArguments('subagent', { prompt: sent.prompt })).toEqual({ prompt: sent.prompt })
    expect(bridgedArguments('send_message', { message: 'go on' })).toEqual({ message: 'go on' })
  })

  describe('subagent preset', () => {
    const presetField = { type: 'string', enum: ['standard', 'ptc', 'claude'], description: 'Agent preset for this child. Omit to use standard.' }
    const subagentHost = () => registry({
      getAll: () => [{
        name: 'subagent',
        description: 'Delegate.',
        parameters: {
          type: 'object',
          properties: { prompt: { type: 'string' }, agent_preset: presetField, provider: { type: 'string' }, model: { type: 'string' } },
          required: ['prompt'],
        },
      }],
    })
    async function presetSent(args: Record<string, unknown>, parent = parentOn('claude:auto')): Promise<unknown> {
      const host = subagentHost()
      const [spawn] = bridgedDshTools(host, () => parent, ['subagent'])
      await spawn!.handler({ prompt: 'Review the diff.', ...args } as never, {})
      return (JSON.parse(host.execute.mock.calls[0]![0].calls[0].arguments) as { agent_preset?: unknown }).agent_preset
    }

    it.each(['claude', 'claude:auto'])('starts a child on the %s route with the claude preset', async provider => {
      expect(await presetSent({ provider, model: 'some-model' })).toBe('claude')
    })

    it('keeps an explicit preset on a Claude route', async () => {
      expect(await presetSent({ provider: 'claude:auto', model: 'some-model', agent_preset: 'standard' })).toBe('standard')
    })

    it.each([
      ['another provider', { provider: 'other', model: 'some-model' }],
      ['a provider whose id only starts like claude', { provider: 'claudette', model: 'some-model' }],
    ])('leaves the preset to DSH for %s', async (_case, args) => {
      expect(await presetSent(args)).toBeUndefined()
    })

    // A child with no route of its own takes the Host's default child route,
    // else the parent's. DSH reads empty strings as omitted fields.
    it.each([
      ['no route', {}],
      ['empty route fields', { provider: '', model: '' }],
    ])('chooses the preset from the inherited route for %s', async (_case, args) => {
      expect(await presetSent(args, parentOn('claude:auto'))).toBe('claude')
      expect(await presetSent(args, parentOn('other'))).toBeUndefined()
      expect(await presetSent(args, parentOn('claude:auto', 'other'))).toBeUndefined()
      expect(await presetSent(args, parentOn('other', 'claude'))).toBe('claude')
    })

    it('reads the inherited route on a Host whose agents have no model member', async () => {
      const parent = (created: string, requested?: string) => ({
        id: 'session-1',
        options: { provider: created, model: 'parent-model' },
        session: { requestHeader: () => requested === undefined ? undefined : { config: { provider: requested, model: 'request-model' } } },
        ctx: { get: () => undefined },
      }) as unknown as Agent
      expect(await presetSent({}, parent('claude:auto'))).toBe('claude')
      expect(await presetSent({}, parent('claude:auto', 'other'))).toBeUndefined()
      expect(await presetSent({}, parent('other', 'claude'))).toBe('claude')
    })

    it('does not look up the inherited route for an explicit preset', async () => {
      expect(await presetSent({ agent_preset: 'standard' }, { id: 'session-1' } as unknown as Agent)).toBe('standard')
    })

    it('keeps an explicit preset on another provider', async () => {
      expect(await presetSent({ provider: 'other', model: 'some-model', agent_preset: 'ptc' })).toBe('ptc')
    })

    it('does not offer the claude preset as a choice', () => {
      // The claude preset has no DSH file tools, so a child on another model
      // could not work in it.
      const [spawn] = bridgedDshTools(subagentHost(), () => agent, ['subagent'])
      const preset = spawn!.inputSchema.agent_preset as unknown as { safeParse(value: unknown): { success: boolean } }
      expect(['standard', 'ptc', undefined, 'claude'].map(value => preset.safeParse(value).success)).toEqual([true, true, true, false])
    })
  })

  it('reports a failed call as an MCP error', async () => {
    const host = registry({ execute: vi.fn(async (input: { calls: readonly { id: string }[] }) => ({ results: [{ callId: input.calls[0]!.id, result: { isError: true, content: [{ type: 'text', text: 'bad target' }] } }] })) })
    const [watch] = bridgedDshTools(host, () => agent, ['sentinel_watch'])
    await expect(watch!.handler({ kind: 'file', target: 'x', note: 'n' } as never, {})).resolves.toEqual({
      isError: true,
      content: [{ type: 'text', text: 'bad target' }],
    })
  })

  it('refuses a call once the DSH session is gone', async () => {
    let live: Agent | undefined = agent
    const host = registry()
    const [watch] = bridgedDshTools(host, () => live, ['sentinel_watch'])
    live = undefined
    const result = await watch!.handler({ kind: 'file', target: 'x', note: 'n' } as never, {})
    expect(result.isError).toBe(true)
    expect(host.execute).not.toHaveBeenCalled()
  })

  it('serves nothing without a registry, an agent or a match', () => {
    expect(createDshToolBridge(undefined, () => agent)).toBeUndefined()
    expect(createDshToolBridge(registry(), () => undefined)).toBeUndefined()
    expect(createDshToolBridge(registry(), () => agent, [])).toBeUndefined()
    expect(createDshToolBridge(registry(), () => agent, ['missing'])).toBeUndefined()
    expect(createDshToolBridge(registry(), () => agent)).toMatchObject({ type: 'sdk', name: 'dsh' })
  })

  it('keeps text and base64 images, and shows anything else as JSON', () => {
    expect(mcpContent([
      { type: 'text', text: 'ok' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } },
      { type: 'reference', id: 7 },
    ])).toEqual([
      { type: 'text', text: 'ok' },
      { type: 'image', data: 'AAAA', mimeType: 'image/png' },
      { type: 'text', text: '{"type":"reference","id":7}' },
    ])
    expect(mcpContent([])).toEqual([{ type: 'text', text: '(no output)' }])
  })

  it('lists tools through schemas on a Host that predates getAll', () => {
    const host = registry({ getAll: undefined, schemas: () => [{ name: 'sentinel_watch', parameters: { type: 'object', properties: { note: { type: 'string' } } } }] })
    const tools = bridgedDshTools(host, () => agent, ['sentinel_watch'])
    expect(tools.map(definition => definition.name)).toEqual(['sentinel_watch'])
  })

  it('serves nothing, and says why, when the Host cannot list a session tools', () => {
    const warned: string[] = []
    const unreachable = registry({ getAll: () => { throw new Error('TOOL_REGISTRY_UNAVAILABLE') } })
    expect(createDshToolBridge(unreachable, () => agent, ['sentinel_watch'], message => { warned.push(message) })).toBeUndefined()
    expect(warned).toEqual([expect.stringContaining('cannot list this session\'s tools')])

    const none = registry({ getAll: undefined })
    expect(createDshToolBridge(none, () => agent, ['sentinel_watch'], message => { warned.push(message) })).toBeUndefined()
    expect(warned).toEqual(expect.arrayContaining([expect.stringContaining('neither getAll() nor schemas()')]))
  })

  it('stays quiet when the registry lists nothing at all', () => {
    const warned: string[] = []
    expect(createDshToolBridge(registry({ getAll: () => [] }), () => agent, ['sentinel_watch'], message => { warned.push(message) })).toBeUndefined()
    expect(warned).toEqual([])
  })

  it('names the tools it asked for and the tools it found when none match', () => {
    // A PTC root lists only run_code, so a requested named tool cannot match.
    const warned: string[] = []
    const ptcRoot = registry({ getAll: () => [{ name: 'run_code', parameters: { type: 'object', properties: {} } }] })
    expect(createDshToolBridge(ptcRoot, () => agent, ['sentinel_watch', 'sentinel_list'], message => { warned.push(message) })).toBeUndefined()
    expect(warned).toEqual(['dsh-claude: none of the requested DSH tools (sentinel_watch, sentinel_list) are callable in this session; it offers: run_code'])
  })
})
