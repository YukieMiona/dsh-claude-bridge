import { AsyncQueue } from '../src/async-queue.ts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModelInfo } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { AttachmentStore, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import { ReasoningEffortId, type GenerateOptions, type Message, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { LIVE_MS_PER_CHAR, livePieces, ClaudeCodeAdapter, directUserMessageId, resolveDirectUserPrompt, resolveInputs } from '../src/adapter.ts'
import { claudeModelRow, claudeModelValue, latestClaudeModels, recordClaudeModels, resetClaudeModels, setClaudeProviderRoutes } from '../src/model-catalog.ts'
import { initialClaudeProviderRoutes } from '../src/provider-routes.ts'
import type { ClaudeSupervisor, ClaudeTurnRequest, ClaudeTurnStreamEvent } from '../src/supervisor.ts'
import type { ReviewComment } from '../src/review-comments.ts'
import { turnInputs } from '../src/prompt-sources.ts'
import { REATTACHED_TURN_LABEL } from '../src/turn-labels.ts'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const user = (text: string, kind: 'user' | 'plugin' | 'sentinel' | 'claude-turn' | 'claude-notice' = 'user') => ({
  id: crypto.randomUUID(),
  role: 'user',
  content: [{ type: 'text', text }],
  source: kind !== 'plugin' && kind !== 'sentinel'
    ? { kind }
    : kind === 'sentinel'
      ? { kind: 'sentinel', watchIds: ['watch-1'] }
      : { kind: 'plugin', plugin: 'test', form: 'notice', summary: 'test' },
}) as unknown as Message

const agent = { id: 'session-1' } as unknown as Agent
const claudePreset = () => 'claude'

const imageLimits = {
  maxImageBytes: 10,
  maxImagesPerMessage: 2,
  maxMessageImageBytes: 16,
  maxImagePixels: 1_000_000,
  mediaTypes: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const,
}

const imageRef = (overrides: Partial<ImageAttachmentRef> = {}): ImageAttachmentRef => ({
  attachmentId: 'sha256:test-image' as ImageAttachmentRef['attachmentId'],
  mediaType: 'image/png',
  bytes: 3,
  width: 1,
  height: 1,
  ...overrides,
})

function attachmentStore(
  readImage: Pick<AttachmentStore, 'readImage'>['readImage'] = async ref => ({
    ref,
    data: Uint8Array.from([1, 2, 3]),
  }),
  fileHostPath: Pick<AttachmentStore, 'fileHostPath'>['fileHostPath'] = ref => `/var/attachments/${ref.name}`,
): Pick<AttachmentStore, 'imageLimits' | 'readImage' | 'fileHostPath'> {
  return { imageLimits, readImage, fileHostPath }
}

const imageMessage = (content: Message['content']) => ({
  id: crypto.randomUUID(),
  role: 'user',
  content,
  source: { kind: 'user' },
}) as Message

function options(messages: Message[] = [user('hello')]): GenerateOptions {
  return {
    provider: 'claude',
    model: 'default',
    messages,
    sessionId: 'session-1' as never,
  }
}

function supervisorEvents(events: ClaudeTurnStreamEvent[], error?: unknown, contextWindow?: number) {
  return {
    contextWindow: () => contextWindow,
    wasSteered: () => false,
    runTurn: async function* () {
      for (const event of events) yield event
      if (error !== undefined) throw error
    },
  } as unknown as ClaudeSupervisor
}

/** The prompt a supervisor that sends every input would send. */
function sentPrompt(request: { prompt?: unknown; inputs?: ClaudeTurnRequest['inputs'] }): unknown {
  return request.inputs === undefined ? request.prompt : request.inputs.compose(request.inputs.parts)
}

function capturingSupervisor(events: ClaudeTurnStreamEvent[] = [{ type: 'complete', text: 'ok' }]) {
  const calls: Array<{ prompt: unknown; model?: string; thinkingMode?: string; renderMode?: string }> = []
  const supervisor = {
    contextWindow: () => undefined,
    wasSteered: () => false,
    runTurn: (request: { inputs?: ClaudeTurnRequest['inputs']; model?: string; thinkingMode?: string; renderMode?: string }) => {
      calls.push({ ...request, prompt: sentPrompt(request) })
      return (async function* () {
        for (const event of events) yield event
      })()
    },
  } as unknown as ClaudeSupervisor
  return { supervisor, calls }
}

describe('direct prompt resolution', () => {
  it('uses the newest direct human text and ignores injected plugin context', async () => {
    await expect(resolveDirectUserPrompt([
      user('human prompt'),
      user('injected notice', 'plugin'),
    ], attachmentStore())).resolves.toBe('human prompt')
  })

  it('sends a turn the plugin opened as written, and marks an automatic message', async () => {
    const answer = { id: 'a-1', role: 'assistant', content: [{ type: 'text', text: 'done' }] }
    // A /loop that goes on is a slash command: text around it would stop it.
    const loop = user('/loop check CI', 'claude-turn')
    await expect(resolveDirectUserPrompt([user('older'), answer, loop] as never, attachmentStore())).resolves.toBe('/loop check CI')
    expect(directUserMessageId([user('older'), answer, loop] as never)).toBe(loop.id)
    const text = await resolveDirectUserPrompt([user('older'), answer, user('The restart is done.', 'claude-notice')] as never, attachmentStore())
    expect(text).toContain('not from the owner')
    expect(text).toContain('The restart is done.')
  })

  it('answers a sentinel wakeup as the prompt, ahead of the older human message', async () => {
    // dsh-sentinel delivers a fired watch as a user message with source kind
    // `sentinel`; reading only `user` would resend the previous prompt.
    const answer = { id: 'a-1', role: 'assistant', content: [{ type: 'text', text: 'watching' }] }
    await expect(resolveDirectUserPrompt([
      user('watch the build flag'),
      answer,
      user('[sentinel] watch-1 fired: /tmp/flag changed', 'sentinel'),
    ] as never, attachmentStore())).resolves.toBe('[sentinel] watch-1 fired: /tmp/flag changed')
  })

  it('sends a subagent notice that arrives after an answer, marked as DSH, not the older prompt', async () => {
    // A background subagent finished under a Claude lead; the notice was filtered
    // out, so Claude never read the result. A turn it starts alone must not
    // resend the owner's earlier prompt either.
    const answer = { id: 'a-1', role: 'assistant', content: [{ type: 'text', text: 'started code-review' }] }
    const settled = { id: 'n-1', role: 'user', content: [{ type: 'text', text: 'Background subagent code-review finished.' }], source: { kind: 'subagent-settled', form: 'notice', summary: 's' } }
    const prompt = await resolveDirectUserPrompt([user('review 7afcf0c'), answer, settled] as never, attachmentStore())
    expect(prompt).toBe('<dsh-notice source="subagent-settled">\nThis notice comes from DSH, not from the owner.\nBackground subagent code-review finished.\n</dsh-notice>')
  })

  it('keeps every input after the last answer: the owner\'s message and a notice in one step', async () => {
    const answer = { id: 'a-1', role: 'assistant', content: [{ type: 'text', text: 'ok' }] }
    const message = { id: 'n-2', role: 'user', content: [{ type: 'text', text: 'done, see report' }], source: { kind: 'agent-message', form: 'message' } }
    const prompt = await resolveDirectUserPrompt([user('old'), answer, user('next step please'), user('context', 'plugin'), message] as never, attachmentStore())
    expect(prompt).toBe('next step please\n\n<dsh-notice source="agent-message">\nThis notice comes from DSH, not from the owner.\ndone, see report\n</dsh-notice>')
  })

  it('names the turn by its newest direct input, so a notice cannot hide a follow-up', () => {
    const answer = { id: 'a-1', role: 'assistant', content: [] }
    const followup = { ...user('scheduled loop'), id: 'f-1' }
    const settled = { id: 'n-1', role: 'user', content: [{ type: 'text', text: 'done' }], source: { kind: 'subagent-settled' } }
    expect(directUserMessageId([answer, followup, settled] as never)).toBe('f-1')
    expect(directUserMessageId([answer, settled] as never)).toBe('n-1')
  })

  it('steers every message that arrived between two steps, not only the newest', async () => {
    // The steered list has no assistant message, so
    // the turn-input rule kept only its newest entry.
    const settled = { id: 'n-1', role: 'user', content: [{ type: 'text', text: 'a finished' }], source: { kind: 'subagent-settled' } }
    const prompt = await resolveInputs([user('stop after this'), settled] as never, attachmentStore())
    expect(prompt).toMatch(/^stop after this\n\n<dsh-notice source="subagent-settled">/)
  })

  it('never forwards DSH system, tool, or plugin context to the Claude turn', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, {
      currentInitiator: () => agent,
      get: () => agent,
    }, attachmentStore(), claudePreset)
    const dshSystemPrompt = 'You are an AI agent powered by DeepSeek Harness at a private installation path.'
    const pluginContext = 'Current DSH file policy and approval policy.'

    for await (const _chunk of adapter.stream({
      ...options([
        user('send only this human message'),
        user(pluginContext, 'plugin'),
      ]),
      system: dshSystemPrompt,
      tools: [{
        name: 'PrivateDshTool',
        description: 'DSH-only tool metadata',
        parameters: { type: 'object', properties: {} },
      }],
    })) { /* drain */ }

    expect(calls).toHaveLength(1)
    expect(calls[0]?.prompt).toBe('send only this human message')
    expect(JSON.stringify(calls[0])).not.toContain(dshSystemPrompt)
    expect(JSON.stringify(calls[0])).not.toContain(pluginContext)
    expect(JSON.stringify(calls[0])).not.toContain('PrivateDshTool')
  })

  it('puts the useful runtime-context sections ahead of the prompt, once, and never the file policy', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const runtime = {
      id: 'rc-1', role: 'user', content: [{ type: 'text', text: '<system-reminder>…</system-reminder>' }],
      source: { kind: 'runtime-context', form: 'snapshot', sections: [
        { name: 'sandbox:policy', text: 'Current DSH file policy: danger-full-access.' },
        { name: 'timeline:state', text: 'Current Timeline plan: tree-1 active.' },
      ] },
    }
    for (const text of ['first', 'second']) {
      for await (const _chunk of adapter.stream(options([user(text), runtime] as never))) { /* drain */ }
    }
    expect(calls[0]?.prompt).toMatch(/^<system-reminder>\nDSH runtime context[\s\S]*Current Timeline plan: tree-1 active\.\n<\/system-reminder>\n\nfirst$/)
    expect(String(calls[0]?.prompt)).not.toContain('danger-full-access')
    expect(calls[1]?.prompt).toBe('second')
  })

  it('sends a slash command as the very start of the prompt', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const runtime = { id: 'rc-2', role: 'user', content: [], source: { kind: 'runtime-context', form: 'snapshot', sections: [{ name: 'timeline:state', text: 'plan' }] } }
    for await (const _chunk of adapter.stream(options([user('/goal clear'), runtime] as never))) { /* drain */ }
    expect(calls[0]?.prompt).toBe('/goal clear')
  })

  it('resolves an image-only prompt through the verified attachment store', async () => {
    await expect(resolveDirectUserPrompt([
      imageMessage([{ type: 'image', attachment: imageRef() }]),
    ], attachmentStore())).resolves.toEqual([{
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: 'AQID' },
    }])
  })

  it('hands an attached file to Claude as the path it can read', async () => {
    const ref = { attachmentId: 'sha256:test-file' as never, name: 'quarterly.xlsx', bytes: 3 }
    await expect(resolveDirectUserPrompt([
      imageMessage([{ type: 'file', attachment: ref }]),
    ], attachmentStore())).resolves.toEqual([{
      type: 'text',
      text: 'The user attached these files to this message:\n- quarterly.xlsx — read it from /var/attachments/quarterly.xlsx',
    }])
  })

  it('places the file reference ahead of the words it came with when both are present', async () => {
    const ref = { attachmentId: 'sha256:test-file' as never, name: 'notes.md', bytes: 3 }
    await expect(resolveDirectUserPrompt([
      imageMessage([
        { type: 'text', text: 'summarize this' },
        { type: 'file', attachment: ref },
      ]),
    ], attachmentStore())).resolves.toEqual([
      {
        type: 'text',
        text: 'The user attached these files to this message:\n- notes.md — read it from /var/attachments/notes.md',
      },
      { type: 'text', text: 'summarize this' },
    ])
  })

  it('refuses a file this Host cannot hand out a path for', async () => {
    const ref = { attachmentId: 'sha256:test-file' as never, name: 'remote.bin', bytes: 3 }
    await expect(resolveDirectUserPrompt([
      imageMessage([{ type: 'file', attachment: ref }]),
    ], attachmentStore(undefined, () => undefined))).rejects.toThrow(/file 1 is not readable from this Host/)
  })

  it('preserves interleaved text and multiple-image ordering', async () => {
    const second = imageRef({ attachmentId: 'sha256:second' as ImageAttachmentRef['attachmentId'], mediaType: 'image/jpeg' })
    const readImage = vi.fn(async (ref: ImageAttachmentRef) => ({ ref, data: Uint8Array.from([1, 2, 3]) }))
    await expect(resolveDirectUserPrompt([
      imageMessage([
        { type: 'text', text: 'before' },
        { type: 'image', attachment: imageRef() },
        { type: 'text', text: 'between' },
        { type: 'image', attachment: second },
      ]),
    ], attachmentStore(readImage))).resolves.toEqual([
      { type: 'text', text: 'before' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AQID' } },
      { type: 'text', text: 'between' },
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AQID' } },
    ])
    expect(readImage.mock.calls.map(([ref]) => ref.attachmentId)).toEqual([
      'sha256:test-image',
      'sha256:second',
    ])
  })

  it('rejects declared limits before reading any bytes', async () => {
    const readImage = vi.fn(attachmentStore().readImage)
    await expect(resolveDirectUserPrompt([
      imageMessage([
        { type: 'image', attachment: imageRef() },
        { type: 'image', attachment: imageRef() },
        { type: 'image', attachment: imageRef() },
      ]),
    ], attachmentStore(readImage))).rejects.toThrow(/image-count limit/)
    expect(readImage).not.toHaveBeenCalled()

    await expect(resolveDirectUserPrompt([
      imageMessage([{ type: 'image', attachment: imageRef({ bytes: 11 }) }]),
    ], attachmentStore(readImage))).rejects.toThrow(/byte limit/)
    expect(readImage).not.toHaveBeenCalled()
  })

  it('rejects unsupported media and aggregate bytes without exposing attachment identity', async () => {
    const maliciousId = 'secret/local/path/token' as ImageAttachmentRef['attachmentId']
    const unsupported = imageRef({ attachmentId: maliciousId, mediaType: 'image/svg+xml' as ImageAttachmentRef['mediaType'] })
    const mediaError = await resolveDirectUserPrompt([
      imageMessage([{ type: 'image', attachment: unsupported }]),
    ], attachmentStore()).catch((error: unknown) => error as Error)
    expect(mediaError.message).toMatch(/unsupported media type/)
    expect(mediaError.message).not.toContain(maliciousId)

    await expect(resolveDirectUserPrompt([
      imageMessage([
        { type: 'image', attachment: imageRef({ bytes: 9 }) },
        { type: 'image', attachment: imageRef({ bytes: 9 }) },
      ]),
    ], attachmentStore())).rejects.toThrow(/aggregate image-byte limit/)
  })

  it('bounds unreadable attachment errors and preserves cancellation', async () => {
    const unreadable = attachmentStore(async () => {
      throw new Error('sensitive /private/path bearer-token-value')
    })
    const readError = await resolveDirectUserPrompt([
      imageMessage([{ type: 'image', attachment: imageRef() }]),
    ], unreadable).catch((error: unknown) => error as Error)
    expect(readError.message).toBe('dsh-claude: image 1 could not be read or verified')

    const controller = new AbortController()
    const aborted = attachmentStore(async (_ref, signal) => {
      controller.abort(new DOMException('cancelled', 'AbortError'))
      signal?.throwIfAborted()
      throw new Error('unreachable')
    })
    const abortError = await resolveDirectUserPrompt([
      imageMessage([{ type: 'image', attachment: imageRef() }]),
    ], aborted, controller.signal).catch((error: unknown) => error as Error)
    expect(abortError.name).toBe('AbortError')
  })
})

/** For a test of what the Host gets when this plugin draws the transcript. */
const pluginRenderer = async () => 'plugin' as const

describe('DSH stream mapping', () => {
  it('sends settled prose without a text delta, so the Host does not time it as a first token', async () => {
    // Seen live: DSH showed 106 913 tok/s, because a delta stamped as the
    // turn ended was read as its first token.
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'text-delta', text: 'Do' },
      { type: 'text-delta', text: 'ne.' },
      { type: 'answer', text: 'Done.' },
      { type: 'complete', text: 'Done.' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.some(chunk => chunk.type === 'text-delta' || chunk.type === 'reasoning-delta')).toBe(false)
    expect(chunks).toContainEqual({ type: 'block-end', index: 0, block: { type: 'text', text: 'Done.' } })
  })

  it('exposes the Desktop prepareCall contract and dispatches through the prepared stream', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, {
      currentInitiator: () => agent,
      get: () => agent,
    }, attachmentStore(), claudePreset)

    const prepared = await adapter.prepareCall('claude', 'default')
    expect(prepared.model).toMatchObject({ provider: 'claude', id: 'default' })
    const chunks = []
    for await (const chunk of prepared.stream(options())) chunks.push(chunk)

    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ prompt: 'hello', model: 'default' })
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
  })

  it('reads the renderer setting once per turn and pins it to that turn', async () => {
    // Read per turn, not cached: a copy held in memory goes stale the moment
    // the settings file is edited outside the Settings dialog. Read once, not
    // per record: both halves of a turn -- the records the supervisor stamps
    // and the blocks streamed here -- have to agree about who is drawing it.
    const { supervisor, calls } = capturingSupervisor()
    const modes = ['plugin', 'native'] as const
    let reads = 0
    const adapter = new ClaudeCodeAdapter(supervisor, {
      currentInitiator: () => agent,
      get: () => agent,
    }, attachmentStore(), claudePreset, () => [], async () => modes[reads++] ?? 'plugin')

    for await (const _chunk of adapter.stream(options())) { /* drain */ }
    for await (const _chunk of adapter.stream(options())) { /* drain */ }

    expect(reads).toBe(2)
    expect(calls.map(call => call.renderMode)).toEqual(['plugin', 'native'])
  })

  it('emits only usage and an empty assistant completion anchor while sidecar owns visible text', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'text-delta', text: 'hel' },
      { type: 'text-delta', text: 'lo' },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1 } },
      { type: 'complete', text: 'hello' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  // Host 0.1.7 folds a finished turn down to its final answer; without one the
  // whole Claude reply disappeared behind the fold.
  it('hands only the closing prose to the Host as the answer under the plugin renderer', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'text-delta', text: 'Reading the file. ' },
      { type: 'text-delta', text: 'Done: renamed it.' },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2 } },
      { type: 'answer', text: 'Done: renamed it.' },
      { type: 'complete', text: 'Reading the file. Done: renamed it.' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Done: renamed it.' } },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('keeps every task-report segment in the sidecar before one empty assistant finish', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'text-delta', text: 'Tasks are still running.' },
      { type: 'segment-complete', text: 'Tasks are still running.' },
      { type: 'text-delta', text: 'Deploy locked on; waiting for the build.' },
      { type: 'segment-complete', text: 'Deploy locked on; waiting for the build.' },
      { type: 'text-delta', text: 'All tasks completed.' },
      { type: 'usage', usage: { inputTokens: 8, outputTokens: 4 } },
      { type: 'complete', text: 'All tasks completed.' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'usage', usage: { inputTokens: 8, outputTokens: 4 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('emits no text block for a turn without visible text', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'usage', usage: { inputTokens: 1, outputTokens: 0 } },
      { type: 'complete', text: '' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.some(chunk => chunk.type === 'block-start')).toBe(false)
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
  })

  it('emits no Claude tool calls into the DSH stream', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'text-delta', text: 'done' },
      { type: 'complete', text: 'done' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.some(chunk => chunk.type === 'tool-call-delta')).toBe(false)
  })

  it('emits an aborted finish instead of throwing an AbortError', async () => {
    const abort = new Error('Claude Code turn aborted')
    abort.name = 'AbortError'
    const adapter = new ClaudeCodeAdapter(supervisorEvents([{ type: 'text-delta', text: 'partial' }], abort), {
      currentInitiator: () => agent,
      get: () => agent,
    }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'finish', reason: { kind: 'aborted', failure: { code: 'aborted', message: 'Claude Code turn aborted' } } },
    ])
  })

  it('rejects a native or recomposed session even if the global provider is selected', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), () => 'standard')
    await expect(async () => {
      for await (const _chunk of adapter.stream(options())) { /* no chunks expected */ }
    }).rejects.toThrow(/available only to the claude preset/)
  })

  it('maps cancellation during image resolution without starting Claude', async () => {
    const controller = new AbortController()
    const { supervisor, calls } = capturingSupervisor()
    const store = attachmentStore(async (_ref, signal) => {
      controller.abort(new DOMException('cancelled', 'AbortError'))
      signal?.throwIfAborted()
      throw new Error('unreachable')
    })
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, store, claudePreset)
    const chunks = []
    for await (const chunk of adapter.stream({
      ...options([imageMessage([{ type: 'image', attachment: imageRef() }])]),
      signal: controller.signal,
    })) chunks.push(chunk)
    expect(chunks).toEqual([{
      type: 'finish',
      reason: { kind: 'aborted', failure: { code: 'aborted', message: 'cancelled' } },
    }])
    expect(calls).toHaveLength(0)
  })

  it('disables outer DSH retries', () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    expect(adapter.providerRetryPolicy('claude')).toMatchObject({ mode: 'normal', maxRetries: 0 })
  })
})

describe('Claude Code model catalog', () => {
  afterEach(() => { resetClaudeModels() })

  it('registers only the current Claude provider before the lineup names an upstream', () => {
    expect(initialClaudeProviderRoutes(undefined)).toEqual(['claude'])
    expect(initialClaudeProviderRoutes('deepseek-official')).toEqual(['claude'])
  })

  const gatewayLineup: ModelInfo[] = [
    { value: 'default', displayName: 'Default (recommended)', description: '' },
    { value: 'opencode-go/step-5[1m]', displayName: 'Step 5 · OpenCode Go', description: 'via magpie' },
    { value: 'codex/gpt-6-astra', displayName: 'GPT-6-Astra · ChatGPT', description: 'via magpie' },
  ] as ModelInfo[]

  it('lists each upstream of a gateway under its own provider route', async () => {
    recordClaudeModels(gatewayLineup)
    setClaudeProviderRoutes(['claude', 'claude:opencode-go', 'claude:codex'])
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    expect(adapter.providerInfo('claude')).toEqual({ id: 'claude', name: 'Claude Code' })
    expect(adapter.providerInfo('claude:opencode-go')).toEqual({ id: 'claude:opencode-go', name: 'Claude Code · OpenCode Go' })
    expect(adapter.providerInfo('claude:codex')).toEqual({ id: 'claude:codex', name: 'Claude Code · ChatGPT' })
    expect((await adapter.listModels('claude')).map(model => model.id)).toEqual(['default', 'opus[1m]', 'opus', 'fable', 'sonnet', 'haiku'])
    // The model id stays the CLI's own, so a selection saved before the split
    // and one saved after it name the same row.
    expect(await adapter.listModels('claude:opencode-go')).toEqual([
      { provider: 'claude:opencode-go', id: 'opencode-go/step-5[1m]', name: 'Step 5', description: 'via magpie', inputModalities: ['text', 'image'] },
    ])
    expect((await adapter.listModels('claude:codex')).map(model => [model.provider, model.id, model.name])).toEqual([['claude:codex', 'codex/gpt-6-astra', 'GPT-6-Astra']])
  })

  it('keeps every row under the one provider while the Host holds no upstream route', async () => {
    recordClaudeModels(gatewayLineup)
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    expect((await adapter.listModels('claude')).map(model => [model.id, model.name])).toEqual([
      ['default', 'Claude Default (recommended)'],
      ['opencode-go/step-5[1m]', 'Step 5 · OpenCode Go'],
      ['codex/gpt-6-astra', 'GPT-6-Astra · ChatGPT'],
      ['opus[1m]', 'Claude Opus (1M context)'], ['opus', 'Claude Opus'], ['fable', 'Claude Fable'], ['sonnet', 'Claude Sonnet'], ['haiku', 'Claude Haiku'],
    ])
  })

  it('still resolves a gateway model selected under the claude route before the split', async () => {
    recordClaudeModels(gatewayLineup)
    setClaudeProviderRoutes(['claude', 'claude:opencode-go', 'claude:codex'])
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    await expect(adapter.resolveModel('claude', 'opencode-go/step-5[1m]')).resolves.toMatchObject({
      provider: 'claude', id: 'opencode-go/step-5[1m]', name: 'Step 5 · OpenCode Go', context: { contextWindow: 1_000_000 },
    })
    expect(claudeModelValue('opencode-go/step-5[1m]')).toBe('opencode-go/step-5[1m]')
  })

  it('advertises whichever lineup the running CLI reported, in its order', async () => {
    // The point of the catalog: a model Claude Code ships after this release
    // reaches the selector without an edit here.
    recordClaudeModels([
      { value: 'default', resolvedModel: 'claude-opus-5[1m]', displayName: 'Default (recommended)', description: 'Opus 5 with 1M context' },
      { value: 'claude-nextthing-9', displayName: 'Nextthing', description: 'Ships after this plugin release' },
    ])
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const models = await adapter.listModels('claude')
    expect(models.every(model => model.inputModalities?.join(',') === 'text,image')).toBe(true)
    expect(models.map(model => ({ id: model.id, name: model.name }))).toEqual([
      // Named "Claude …" so dsh-claude-style draws the vendor mark and the
      // family line, which it matches on the word.
      { id: 'default', name: 'Claude Default (recommended)' },
      { id: 'nextthing', name: 'Claude Nextthing' },
      // The stable aliases this lineup did not list stay selectable after it.
      { id: 'opus[1m]', name: 'Claude Opus (1M context)' },
      { id: 'opus', name: 'Claude Opus' },
      { id: 'fable', name: 'Claude Fable' },
      { id: 'sonnet', name: 'Claude Sonnet' },
      { id: 'haiku', name: 'Claude Haiku' },
    ])
  })

  it('seeds the selector with the stable aliases before any session reports', async () => {
    // A fresh app launch must not show a one-row menu until someone starts a session.
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    expect((await adapter.listModels('claude')).map(model => model.id)).toEqual(['default', 'opus[1m]', 'opus', 'fable', 'sonnet', 'haiku'])
  })

  it('publishes the 1M capacity spelled in a route id through the native DSH model contract', async () => {
    recordClaudeModels([{ value: 'opus[1m]', resolvedModel: 'claude-opus-5[1m]', displayName: 'Opus (1M context)', description: '' }])
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    await expect(adapter.resolveModel('claude', 'opus[1m]')).resolves.toMatchObject({
      context: { contextWindow: 1_000_000 },
    })
  })

  it('publishes an SDK-observed capacity for dynamic Claude aliases', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([], undefined, 272_000), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    await expect(adapter.resolveModel('claude', 'default')).resolves.toMatchObject({
      context: { contextWindow: 272_000 },
    })
  })

  it('omits unverified capacity until Claude reports it', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const model = await adapter.resolveModel('claude', 'sonnet')
    expect(model.context).toBeUndefined()
  })

  it('forwards the selected native alias unchanged to the supervisor', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    for await (const _chunk of adapter.stream({ ...options(), model: 'opus[1m]' })) { /* drain */ }
    expect(calls[0]).toMatchObject({ model: 'opus[1m]' })
  })

  it('never advertises a CLI model id, so a version bump cannot dangle a persisted selection', async () => {
    // DSH persists the row id verbatim and matches it back by string equality.
    // An id carrying the version (`claude-fable-5-1[1m]`) stops resolving the
    // day Anthropic ships `-5-2`, and the composer prints the raw id instead.
    recordClaudeModels([
      { value: 'claude-fable-5-1[1m]', resolvedModel: 'claude-fable-5-1[1m]', displayName: 'Fable', description: '' },
      { value: 'claude-3-5-sonnet-20241022', displayName: 'Sonnet', description: '' },
    ])
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    // A concrete id takes its family alias unless a stable alias already means
    // something else: `sonnet` is the latest Sonnet, so an older concrete
    // Sonnet keeps its own spelling rather than hijacking a persisted `sonnet`.
    expect((await adapter.listModels('claude')).map(model => model.id)).toEqual([
      // One family's rows stand together (familyOrder).
      'fable[1m]', 'fable', 'claude-3-5-sonnet-20241022', 'sonnet', 'default', 'opus[1m]', 'opus', 'haiku',
    ])
    expect(claudeModelValue('fable[1m]')).toBe('claude-fable-5-1[1m]')
    expect(claudeModelValue('sonnet')).toBe('sonnet')
  })

  it('keeps a family apart from its 1M route, and keeps a repeated family addressable', () => {
    recordClaudeModels([
      { value: 'claude-opus-5', displayName: 'Opus', description: '' },
      { value: 'claude-opus-5[1m]', displayName: 'Opus (1M context)', description: '' },
      { value: 'claude-opus-4-8', displayName: 'Opus 4.8', description: '' },
    ])
    expect(latestClaudeModels().map(row => row.id).slice(0, 3)).toEqual(['claude-opus-5', 'claude-opus-5[1m]', 'claude-opus-4-8'])
  })

  it('keeps every stable alias selectable whichever of them this release lists', () => {
    // 2.1.280 listed Opus only as `opus[1m]`, 2.1.283 only as `opus`. A
    // session or profile default that picked the other one must still find a
    // row, or DSH prints the raw `claude/<id>`.
    recordClaudeModels([
      { value: 'default', resolvedModel: 'claude-opus-5-5', displayName: 'Default (recommended)', description: '' },
      { value: 'opus', resolvedModel: 'claude-opus-5-5', displayName: 'Opus 5.5', description: '' },
      { value: 'claude-fable-5', displayName: 'Fable 5', description: '' },
    ])
    expect(latestClaudeModels().map(row => [row.id, row.value, row.name])).toEqual([
      ['default', 'default', 'Default (recommended)'],
      ['opus', 'opus', 'Opus 5.5'],
      // `fable` already means the latest Fable to anyone who picked it.
      ['claude-fable-5', 'claude-fable-5', 'Fable 5'],
      ['opus[1m]', 'opus[1m]', 'Opus (1M context)'],
      ['fable', 'fable', 'Fable'],
      ['sonnet', 'sonnet', 'Sonnet'],
      ['haiku', 'haiku', 'Haiku'],
    ])
  })

  it('still resolves a concrete id persisted before the selector aliased anything', () => {
    recordClaudeModels([{ value: 'claude-fable-5-1[1m]', displayName: 'Fable', description: '' }])
    // The old session holds the CLI id; dispatch has to keep working on it.
    expect(claudeModelValue('claude-fable-5-1[1m]')).toBe('claude-fable-5-1[1m]')
    expect(claudeModelRow('claude-fable-5-2[1m]')?.id).toBe('fable[1m]')
  })

  it('learns the lineup from a throwaway CLI probe, without waiting for a session', async () => {
    // DSH loads the catalog once per Host generation, at connect. Left on the
    // seed until a session starts, the selector hands out seed ids that the
    // next launch cannot resolve.
    let probes = 0
    const probe = async (): Promise<readonly ModelInfo[]> => {
      probes += 1
      return [{ value: 'claude-nextthing-9', displayName: 'Nextthing', description: '' }]
    }
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, undefined, undefined, probe)
    const [first, second] = await Promise.all([adapter.listModels('claude'), adapter.listModels('claude')])
    expect(first.map(model => model.id)[0]).toBe('nextthing')
    expect(second.map(model => model.id)).toEqual(first.map(model => model.id))
    expect(probes).toBe(1)
  })

  it('falls back to the seed when the probe cannot answer', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, undefined, undefined, async () => { throw new Error('claude: not logged in') })
    expect((await adapter.listModels('claude')).map(model => model.id)).toEqual(['default', 'opus[1m]', 'opus', 'fable', 'sonnet', 'haiku'])
  })
})

describe('reasoning effort', () => {
  it('advertises the seven Claude thinking modes for selector surfaces', async () => {
    // An empty home: the host's own Claude settings must not set the default.
    const home = process.env.HOME
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-effort-home-'))
    try {
      process.env.HOME = root
      const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
      const info = await adapter.resolveModel('claude', 'sonnet')
      expect(info.reasoning?.efforts.map(effort => effort.id)).toEqual(['off', 'low', 'medium', 'high', 'xhigh', 'max', 'ultracode'])
      expect(info.reasoning?.defaultEffort).toBeUndefined()
    } finally {
      process.env.HOME = home
      await rm(root, { recursive: true, force: true })
    }
  })

  it('offers the effortLevel of the Claude settings file as the default effort', async () => {
    const home = process.env.HOME
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-effort-home-'))
    try {
      await mkdir(join(root, '.claude'), { recursive: true })
      await writeFile(join(root, '.claude', 'settings.json'), JSON.stringify({ effortLevel: 'medium' }))
      process.env.HOME = root
      const adapter = new ClaudeCodeAdapter(supervisorEvents([]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
      expect((await adapter.resolveModel('claude', 'sonnet')).reasoning?.defaultEffort).toBe('medium')
    } finally {
      process.env.HOME = home
      await rm(root, { recursive: true, force: true })
    }
  })

  it('forwards the selected thinking mode to the supervisor', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    for await (const _chunk of adapter.stream({ ...options(), reasoningEffort: ReasoningEffortId('max') })) { /* drain */ }
    expect(calls).toHaveLength(1)
    expect(calls[0]).toMatchObject({ prompt: 'hello', thinkingMode: 'max' })
  })

  it('omits the thinking mode when no effort is selected', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    for await (const _chunk of adapter.stream(options())) { /* drain */ }
    expect(calls[0]).not.toHaveProperty('thinkingMode')
  })

  it('rejects an unknown reasoning effort before touching the Claude session', async () => {
    const { supervisor, calls } = capturingSupervisor()
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    await expect(async () => {
      for await (const _chunk of adapter.stream({ ...options(), reasoningEffort: ReasoningEffortId('turbo') })) { /* no chunks expected */ }
    }).rejects.toThrow(/unsupported reasoning effort/)
    expect(calls).toHaveLength(0)
  })
})

describe('DSH stream mapping under the native renderer', () => {
  const nativeAdapter = (events: ClaudeTurnStreamEvent[], error?: unknown) => new ClaudeCodeAdapter(
    supervisorEvents(events, error),
    { currentInitiator: () => agent, get: () => agent },
    attachmentStore(),
    claudePreset,
    () => [],
    () => 'native',
  )

  it('settles each Claude result as one assistant text block', async () => {
    const adapter = nativeAdapter([
      { type: 'text-delta', text: 'hel' },
      { type: 'text-delta', text: 'lo' },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1 } },
      { type: 'complete', text: 'hello' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      // Each piece streams as it arrives, then the block settles whole.
      { type: 'text-delta', index: 0, text: 'hel' },
      { type: 'text-delta', index: 0, text: 'lo' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'hello' } },
      { type: 'usage', usage: { inputTokens: 4, outputTokens: 2, cacheReadTokens: 1 } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('gives each task-report segment its own block before one finish', async () => {
    const adapter = nativeAdapter([
      { type: 'text-delta', text: 'Tasks are still running.' },
      { type: 'segment-complete', text: 'Tasks are still running.' },
      { type: 'text-delta', text: 'All tasks completed.' },
      { type: 'usage', usage: { inputTokens: 8, outputTokens: 4 } },
      { type: 'complete', text: 'All tasks completed.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.filter(chunk => chunk.type === 'block-end')).toEqual([
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Tasks are still running.' } },
      { type: 'block-end', index: 1, block: { type: 'text', text: 'All tasks completed.' } },
    ])
  })

  it('draws settled thinking as a reasoning block ahead of the prose it precedes', async () => {
    const adapter = nativeAdapter([
      { type: 'thinking', text: 'Weighing the options.' },
      { type: 'text-delta', text: 'Here is the plan.' },
      { type: 'complete', text: 'Here is the plan.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'reasoning' },
      { type: 'block-end', index: 0, block: { type: 'reasoning', text: 'Weighing the options.' } },
      { type: 'block-start', index: 1, blockType: 'text' },
      { type: 'text-delta', index: 1, text: 'Here is the plan.' },
      { type: 'block-end', index: 1, block: { type: 'text', text: 'Here is the plan.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  // The theme's "No response yet" badge shows while the Host step has no
  // block; a bare block-start at Claude's first output gives it one.
  it('opens the answer block at Claude first output under the plugin renderer', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'output-started', kind: 'thinking' },
      { type: 'text-delta', text: 'Done.' },
      { type: 'answer', text: 'Done.' },
      { type: 'complete', text: 'Done.' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Done.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('closes the early block empty when the turn ends without an answer', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'output-started', kind: 'tool' },
      { type: 'complete', text: '' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  // Never an early reasoning block: one left empty (hidden thinking) would go
  // to another provider as an empty thinking part; an empty text part is dropped.
  it('opens a text block even when the first output is thinking under the native renderer', async () => {
    const adapter = nativeAdapter([
      { type: 'output-started', kind: 'thinking' },
      { type: 'text-delta', text: 'Here is the plan.' },
      { type: 'complete', text: 'Here is the plan.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'Here is the plan.' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'Here is the plan.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('closes an early block of another type empty before the first real block', async () => {
    const adapter = nativeAdapter([
      { type: 'output-started', kind: 'tool' },
      { type: 'thinking', text: 'Checking.' },
      { type: 'complete', text: '' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'block-start', index: 1, blockType: 'reasoning' },
      { type: 'block-end', index: 1, block: { type: 'reasoning', text: 'Checking.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('draws the final blocks in Claude order and reuses the early block', async () => {
    const adapter = nativeAdapter([
      { type: 'output-started', kind: 'thinking' },
      { type: 'blocks', blocks: [{ type: 'reasoning', text: 'Weighing.' }, { type: 'text', text: 'Done.' }, { type: 'reasoning', text: ' ' }] },
      { type: 'complete', text: 'Done.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'block-start', index: 1, blockType: 'reasoning' },
      { type: 'block-end', index: 1, block: { type: 'reasoning', text: 'Weighing.' } },
      { type: 'block-start', index: 2, blockType: 'text' },
      { type: 'block-end', index: 2, block: { type: 'text', text: 'Done.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('closes the early block before an aborted finish', async () => {
    const abort = new Error('Claude Code turn aborted')
    abort.name = 'AbortError'
    const adapter = nativeAdapter([{ type: 'output-started', kind: 'text' }], abort)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'finish', reason: { kind: 'aborted', failure: { code: 'aborted', message: 'Claude Code turn aborted' } } },
    ])
  })

  it('streams prose live under native tool rows and clears it once a row holds it', async () => {
    const adapter = nativeAdapter([
      { type: 'live-text', text: 'Checking ' },
      { type: 'live-text', text: 'the log.' },
      { type: 'live-reset' },
      { type: 'live-text', text: 'Found it.' },
      { type: 'blocks', blocks: [{ type: 'text', text: 'Found it.' }] },
      { type: 'complete', text: 'Found it.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'Checking ' },
      { type: 'text-delta', index: 0, text: 'the log.' },
      // The row before the tool card draws it now.
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'block-start', index: 1, blockType: 'text' },
      { type: 'text-delta', index: 1, text: 'Found it.' },
      // The final prose is what streamed: the live block keeps it.
      { type: 'block-end', index: 1, block: { type: 'text', text: 'Found it.' } },
      { type: 'finish', reason: { kind: 'stop' } },
    ])
  })

  it('leaves the thinking and text before a row out of the next answer', async () => {
    const adapter = nativeAdapter([
      { type: 'live-text', text: 'Before.' },
      { type: 'live-reasoning', text: 'Check.' },
      { type: 'live-text', text: 'Waiting.' },
      { type: 'live-reset' },
      { type: 'live-reasoning', text: 'Report.' },
      { type: 'live-text', text: 'Ready.' },
      { type: 'blocks', blocks: [{ type: 'text', text: 'Ready.' }] },
      { type: 'complete', text: 'Ready.' },
    ])
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    const settled = chunks.flatMap(chunk => chunk.type === 'block-end' && chunk.block.type !== 'tool-call' ? [chunk.block] : [])
    expect(settled.filter(block => 'text' in block && block.text)).toEqual([
      { type: 'reasoning', text: 'Report.' }, { type: 'text', text: 'Ready.' },
    ])
    expect(settled).not.toContainEqual({ type: 'reasoning', text: '' })
  })

  it('drops retracted prose from the text buffer when no tool rows draw the turn', async () => {
    const adapter = nativeAdapter([
      { type: 'text-delta', text: 'Draft answer.' },
      { type: 'live-reset', retracted: 13 },
      { type: 'text-delta', text: 'Final answer.' },
      { type: 'complete', text: 'Final answer.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    const settled = chunks.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: { text: string } }).block.text)
    expect(settled).toEqual(['', 'Final answer.'])
  })

  it('keeps the prose before a retracted tail in the text buffer and draws it again', async () => {
    const adapter = nativeAdapter([
      { type: 'text-delta', text: 'Let me check.' },
      { type: 'text-delta', text: 'Draft answer.' },
      { type: 'live-reset', retracted: 13 },
      { type: 'text-delta', text: 'Final answer.' },
      { type: 'complete', text: 'Final answer.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    const settled = chunks.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: { text: string } }).block.text)
    expect(settled).toEqual(['', 'Let me check.Final answer.'])
    // The kept prose is drawn again in the new live block, ahead of the rewrite.
    const deltas = chunks.filter(chunk => chunk.type === 'text-delta') as { index: number; text: string }[]
    const last = deltas.at(-1)!.index
    expect(deltas.filter(chunk => chunk.index === last).map(chunk => chunk.text).join('')).toBe('Let me check.Final answer.')
  })

  it('puts a paragraph break in the live block after a call that kept its prose', async () => {
    const adapter = nativeAdapter([
      { type: 'live-text', text: 'Done.' },
      { type: 'live-break' },
      { type: 'live-text', text: 'Next.' },
      { type: 'blocks', blocks: [{ type: 'text', text: 'Done.' }, { type: 'text', text: 'Next.' }] },
      { type: 'complete', text: 'Next.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.filter(chunk => chunk.type === 'block-end')).toEqual([{ type: 'block-end', index: 0, block: { type: 'text', text: 'Done.\n\nNext.' } }])
  })

  it('keeps a task report in the live block across a segment end', async () => {
    const adapter = nativeAdapter([
      { type: 'live-text', text: 'Waiting.' },
      { type: 'segment-complete', text: 'Waiting.' },
      { type: 'live-text', text: 'Done.' },
      { type: 'blocks', blocks: [{ type: 'text', text: 'Waiting.' }, { type: 'text', text: 'Done.' }] },
      { type: 'complete', text: 'Done.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.filter(chunk => chunk.type === 'text-delta').map(chunk => (chunk as { text: string }).text)).toEqual(['Waiting.', '\n\nDone.'])
    expect(chunks.filter(chunk => chunk.type === 'block-end')).toEqual([{ type: 'block-end', index: 0, block: { type: 'text', text: 'Waiting.\n\nDone.' } }])
  })

  /** A flicker: a text block that streamed and
   *  then ended empty, its text drawn again in a later block. */
  function erasedTexts(chunks: readonly StreamChunk[]): string[] {
    const streamed = new Map<number, string>()
    const erased: string[] = []
    for (const chunk of chunks) {
      if (chunk.type === 'text-delta') streamed.set(chunk.index, (streamed.get(chunk.index) ?? '') + chunk.text)
      if (chunk.type === 'block-end' && chunk.block.type === 'text' && chunk.block.text === '' && (streamed.get(chunk.index) ?? '') !== '') erased.push(streamed.get(chunk.index)!)
    }
    return erased
  }

  it('draws settled thinking ahead of the streaming answer and never erases the answer', async () => {
    // The order a recorded step takes: the
    // thinking settles, the answer streams, then the final blocks come. The
    // supervisor leaves the thinking drawn live out of them.
    const answer = 'ls 列出了三项。TCP 需要三次握手，因为双方都要确认对方的初始序列号。'
    const adapter = nativeAdapter([
      { type: 'output-started', kind: 'thinking' },
      { type: 'live-reasoning', text: 'Run it, then explain.' },
      { type: 'live-text', text: answer.slice(0, 12) },
      { type: 'live-text', text: answer.slice(12) },
      { type: 'blocks', blocks: [{ type: 'text', text: answer }] },
      { type: 'complete', text: answer },
    ])
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(erasedTexts(chunks)).toEqual([])
    // The early block that only marked the output as started closes empty.
    expect(chunks.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: { type: string; text: string } }).block).filter(block => block.text !== ''))
      .toEqual([{ type: 'reasoning', text: 'Run it, then explain.' }, { type: 'text', text: answer }])
  })

  it('keeps text a later thinking block closed, and draws each block once', async () => {
    const adapter = nativeAdapter([
      { type: 'live-reasoning', text: 'First.' },
      { type: 'live-text', text: 'Part one.' },
      { type: 'live-reasoning', text: 'Second.' },
      { type: 'live-text', text: 'Part two.' },
      // The text a later thinking closed stays drawn: only the rest comes.
      { type: 'blocks', blocks: [{ type: 'text', text: 'Part two.' }] },
      { type: 'complete', text: 'Part two.' },
    ])
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(erasedTexts(chunks)).toEqual([])
    expect(chunks.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: { text: string } }).block.text))
      .toEqual(['First.', 'Part one.', 'Second.', 'Part two.'])
  })

  it('keeps live thinking when the final text differs from what streamed', async () => {
    const adapter = nativeAdapter([
      { type: 'live-reasoning', text: 'Think.' },
      { type: 'live-text', text: 'Draft.' },
      { type: 'blocks', blocks: [{ type: 'text', text: 'Final.' }] },
      { type: 'complete', text: 'Final.' },
    ])
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.filter(chunk => chunk.type === 'block-end').map(chunk => (chunk as { block: { text: string } }).block.text))
      .toEqual(['Think.', '', 'Final.'])
  })

  it('clears the live block and draws final blocks that hold thinking in their order', async () => {
    const adapter = nativeAdapter([
      { type: 'live-text', text: 'Answer.' },
      { type: 'blocks', blocks: [{ type: 'reasoning', text: 'Think.' }, { type: 'text', text: 'Answer.' }] },
      { type: 'complete', text: 'Answer.' },
    ])
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.filter(chunk => chunk.type === 'block-end')).toEqual([
      { type: 'block-end', index: 0, block: { type: 'text', text: '' } },
      { type: 'block-end', index: 1, block: { type: 'reasoning', text: 'Think.' } },
      { type: 'block-end', index: 2, block: { type: 'text', text: 'Answer.' } },
    ])
  })

  it('ignores live prose under the plugin renderer', async () => {
    const adapter = new ClaudeCodeAdapter(supervisorEvents([
      { type: 'live-text', text: 'x' },
      { type: 'complete', text: '' },
    ]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, pluginRenderer)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks.some(chunk => chunk.type === 'text-delta')).toBe(false)
  })

  it('paces a burst of live prose and cuts a long delta on word borders', async () => {
    const long = 'word '.repeat(40)
    expect(livePieces('short')).toEqual(['short'])
    expect(livePieces(long).join('')).toBe(long)
    expect(livePieces(long).every(piece => piece.length <= 30)).toBe(true)
    expect(livePieces('中文'.repeat(100)).join('')).toBe('中文'.repeat(100))
    const adapter = nativeAdapter([
      ...Array.from({ length: 6 }, () => ({ type: 'live-text' as const, text: 'abcdefgh' })),
      { type: 'complete', text: '' },
    ])
    const times: number[] = []
    for await (const chunk of adapter.stream(options())) if (chunk.type === 'text-delta') times.push(Date.now())
    expect(times).toHaveLength(6)
    // Each piece waits in proportion to the one before it: 8 characters.
    expect(times.at(-1)! - times[0]!).toBeGreaterThanOrEqual(5 * 8 * LIVE_MS_PER_CHAR - 5)
  })

  it('drains at once and drops live pieces a queued reset replaces', async () => {
    const queue = new AsyncQueue<ClaudeTurnStreamEvent>()
    queue.push({ type: 'live-text', text: 'word '.repeat(60) })
    queue.push({ type: 'live-reset' })
    queue.push({ type: 'complete', text: '' })
    queue.close()
    const supervisor = { contextWindow: () => undefined, wasSteered: () => false, runTurn: async () => queue } as unknown as ClaudeSupervisor
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, async () => 'native')
    const started = Date.now()
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    // No pacing timers on a closed queue, and nothing of the reset prose streamed.
    expect(Date.now() - started).toBeLessThan(80)
    expect(chunks.filter(chunk => chunk.type === 'text-delta')).toEqual([])
    expect(chunks.at(-1)).toEqual({ type: 'finish', reason: { kind: 'stop' } })
  })

  it('does not repeat text and thinking that a queued reset already moved to rows', async () => {
    const said = 'word '.repeat(60)
    const queue = new AsyncQueue<ClaudeTurnStreamEvent>()
    queue.push({ type: 'live-text', text: said })
    queue.push({ type: 'live-reasoning', text: 'Run it.' })
    queue.push({ type: 'live-reset' })
    queue.push({ type: 'complete', text: '' })
    queue.close()
    const supervisor = { contextWindow: () => undefined, wasSteered: () => false, runTurn: async () => queue } as unknown as ClaudeSupervisor
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, undefined, async () => 'native')
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([{ type: 'finish', reason: { kind: 'stop' } }])
  })

  it('settles the delivered prefix before an aborted finish', async () => {
    const abort = new Error('Claude Code turn aborted')
    abort.name = 'AbortError'
    const adapter = nativeAdapter([{ type: 'text-delta', text: 'partial' }], abort)
    const chunks = []
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toEqual([
      { type: 'block-start', index: 0, blockType: 'text' },
      { type: 'text-delta', index: 0, text: 'partial' },
      { type: 'block-end', index: 0, block: { type: 'text', text: 'partial' } },
      { type: 'finish', reason: { kind: 'aborted', failure: { code: 'aborted', message: 'Claude Code turn aborted' } } },
    ])
  })
})

describe('inputs handed to the supervisor (resume redesign, S2, S3, S9, S12)', () => {
  const answer = (text: string) => ({ id: crypto.randomUUID(), role: 'assistant', content: [{ type: 'text', text }] })
  const autoResume = { id: 'resume-1', role: 'user', content: [{ type: 'text', text: 'Continue from where you left off.' }], source: { kind: 'session-auto-resume' } }

  function inputSupervisor(comments: ReviewComment[] = []) {
    const calls: Array<{ inputs: NonNullable<ClaudeTurnRequest['inputs']>; prompt?: unknown }> = []
    const supervisor = {
      contextWindow: () => undefined,
      // The adapter must not decide what Claude has before the supervisor admits the turn.
      wasSteered: () => { throw new Error('a new turn asked wasSteered') },
      runTurn: (request: { inputs: NonNullable<ClaudeTurnRequest['inputs']>; prompt?: unknown }) => {
        calls.push(request)
        return (async function* () { yield { type: 'complete', text: 'ok' } as ClaudeTurnStreamEvent })()
      },
    } as unknown as ClaudeSupervisor
    const adapter = new ClaudeCodeAdapter(supervisor, { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset, () => comments.splice(0))
    return { adapter, calls }
  }
  const partsOf = (call: { inputs: NonNullable<ClaudeTurnRequest['inputs']> }) => call.inputs.parts.map(({ id, autoResume }) => ({ id, autoResume }))

  async function run(adapter: ClaudeCodeAdapter, messages: unknown[]): Promise<StreamChunk[]> {
    const chunks: StreamChunk[] = []
    for await (const chunk of adapter.stream(options(messages as Message[]))) chunks.push(chunk)
    return chunks
  }

  it('S2: never hands over a supervisor turn label, even when the Host dropped the empty answer after it', async () => {
    const { adapter, calls } = inputSupervisor()
    await run(adapter, [user('q'), answer('a'), user(REATTACHED_TURN_LABEL), user('next')])
    expect(calls).toHaveLength(1)
    expect(sentPrompt(calls[0]!)).toBe('next')
  })

  it('hands every input with its DSH id to the supervisor and gives no ready prompt', async () => {
    const label = { ...user('Scheduled wakeup: waiting on CI'), id: 'f-1' }
    const { adapter, calls } = inputSupervisor()
    await run(adapter, [user('q'), answer('a'), label, { ...user('next'), id: 'm-1' }])
    expect(calls[0]!.prompt).toBeUndefined()
    expect(partsOf(calls[0]!)).toEqual([{ id: 'f-1', autoResume: undefined }, { id: 'm-1', autoResume: undefined }])
  })

  it('S3: marks the Host auto-resume and never falls back to the older prompt before the answer', async () => {
    const sentinel = { ...user('[sentinel] watch-9 fired', 'sentinel'), id: 's-1' }
    const { adapter, calls } = inputSupervisor()
    await run(adapter, [user('older'), sentinel, answer('done'), autoResume])
    expect(partsOf(calls[0]!)).toEqual([{ id: 'resume-1', autoResume: true }])
    expect(calls[0]!.inputs.parts[0]!.prompt).toBe('<dsh-notice source="session-auto-resume">\nThis notice comes from DSH, not from the owner.\nContinue from where you left off.\n</dsh-notice>')
  })

  it('S9: takes queued review comments only when the supervisor composes a prompt to send', async () => {
    const comments: ReviewComment[] = [{ id: 'c-1', path: 'src/x.ts', line: 3, side: 'new', text: 'rename this variable' }]
    const { adapter, calls } = inputSupervisor(comments)
    await run(adapter, [user('older'), answer('done'), autoResume])
    expect(comments).toHaveLength(1)
    const prompt = calls[0]!.inputs.compose(calls[0]!.inputs.parts)
    expect(String(prompt)).toContain('rename this variable')
    expect(comments).toEqual([])
  })

  it('S12: composes the same prompt as before for an ordinary turn and a slash command', async () => {
    const { adapter, calls } = inputSupervisor()
    await run(adapter, [user('first'), answer('a'), user('one'), user('two')])
    expect(sentPrompt(calls[0]!)).toBe('one\n\ntwo')
    await run(adapter, [user('first'), answer('a'), user('/loop 5m check CI')])
    expect(sentPrompt(calls[1]!)).toBe('/loop 5m check CI')
  })

  it('shows the text of a turn the supervisor closes without Claude', async () => {
    const chunks: StreamChunk[] = []
    const adapter = new ClaudeCodeAdapter(supervisorEvents([{ type: 'complete', text: 'shown in the previous turn', visible: true } as ClaudeTurnStreamEvent]), { currentInitiator: () => agent, get: () => agent }, attachmentStore(), claudePreset)
    for await (const chunk of adapter.stream(options())) chunks.push(chunk)
    expect(chunks).toContainEqual({ type: 'block-end', index: 0, block: { type: 'text', text: 'shown in the previous turn' } })
  })
})

describe('turnInputs (S3)', () => {
  it('never falls back to an older prompt when an answer is in view', () => {
    const s1 = { id: 's-1', role: 'user', content: [], source: { kind: 'sentinel' } }
    const done = { id: 'a-1', role: 'assistant', content: [] }
    const resume = { id: 'r-1', role: 'user', content: [], source: { kind: 'session-auto-resume' } }
    const plugin = { id: 'p-1', role: 'user', content: [], source: { kind: 'plugin' } }
    expect(turnInputs([s1, done, resume]).map(message => message.id)).toEqual(['r-1'])
    expect(turnInputs([s1, done, plugin])).toEqual([])
    expect(turnInputs([s1, plugin]).map(message => message.id)).toEqual(['s-1'])
  })

  it('takes every input when no answer is in view, so a first prompt that Claude did not get is not lost', () => {
    const first = { id: 'u-1', role: 'user', content: [], source: { kind: 'user' } }
    const resume = { id: 'r-1', role: 'user', content: [], source: { kind: 'session-auto-resume' } }
    const next = { id: 'u-2', role: 'user', content: [], source: { kind: 'user' } }
    expect(turnInputs([first, resume]).map(message => message.id)).toEqual(['u-1', 'r-1'])
    expect(turnInputs([first, next]).map(message => message.id)).toEqual(['u-1', 'u-2'])
  })
})
