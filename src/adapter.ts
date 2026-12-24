import { claudeEffortLevel } from './live-settings.ts'
import {
  LlmAdapter,
  ReasoningEffortId,
  ToolCallId,
  type GenerateOptions,
  type LlmModelInfo,
  type LlmProviderInfo,
  type LlmResolvedModelInfo,
  type PreparedAdapterCall,
  type ResolvedRetryPolicy,
  type StreamChunk,
  type TokenUsage,
} from '@deepseek-ai/dsh-llm'
import type { Agent, AgentRegistry } from '@deepseek-ai/dsh-agent'
import type { AttachmentStore, ImageAttachmentRef, ImageMediaType } from '@deepseek-ai/dsh-attachment'
import type { ModelInfo, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { CLAUDE_CODE_PRESET_ID, CLAUDE_CODE_PROVIDER, DEFAULT_CLAUDE_RENDER_MODE, type ClaudeRenderMode } from './constants.ts'
import type { ClaudeSupervisor, ClaudeThinkingMode, ClaudeTurnInput, ClaudeTurnStreamEvent } from './supervisor.ts'
import { nativeStepsEnabled, proxiedClaudeTools, stepContinuation, type ProxyResult } from './native-steps.ts'
import type { ClaudeUsage } from './events.ts'
import { claudeBrandedName, claudeModelRow, claudeModelsOf, claudeProviderName, ensureClaudeModels } from './model-catalog.ts'
import { formatReviewComments, type ReviewComment } from './review-comments.ts'
import { summarizeSessionTitle, type SessionTitleRequest } from './session-title.ts'
import { answerTimelineReport, type TimelineReportRequest } from './timeline-report.ts'
import { isAutoResumeMessage, isNoticeMessage, noticeText, turnInputs } from './prompt-sources.ts'
import { SUPERVISOR_TURN_LABELS } from './turn-labels.ts'
import { RuntimeContextForwarder, isSlashCommand } from './runtime-context.ts'

const THINKING_MODES = [
  { id: 'off', name: 'Off', description: 'No extended thinking.' },
  { id: 'low', name: 'Low', description: 'Minimal thinking, fastest responses.' },
  { id: 'medium', name: 'Medium', description: 'Moderate thinking.' },
  { id: 'high', name: 'High', description: 'Deep reasoning (Claude Code default).' },
  { id: 'xhigh', name: 'Extra High', description: 'Deeper than high; unsupported models silently downgrade to high.' },
  { id: 'max', name: 'Max', description: 'Maximum effort; unsupported models silently downgrade.' },
  { id: 'ultracode', name: 'Ultracode', description: 'Extra-high effort plus standing dynamic-workflow orchestration; requires an xhigh-capable model.' },
] as const

export function thinkingModeFor(effort: ReasoningEffortId | undefined): ClaudeThinkingMode | undefined {
  if (effort === undefined) return undefined
  if (THINKING_MODES.some(mode => mode.id === (effort as string))) return effort as unknown as ClaudeThinkingMode
  throw new Error(`dsh-claude: unsupported reasoning effort ${JSON.stringify(effort)}`)
}

const NO_RETRY_POLICY: ResolvedRetryPolicy = Object.freeze({
  mode: 'normal',
  maxRetries: 0,
  retryableCodes: Object.freeze([]),
  initialDelayMs: 500,
  maxDelayMs: 10_000,
  jitterRatio: 0.1,
})

type ClaudePrompt = SDKUserMessage['message']['content']
type ClaudePromptBlock = Exclude<ClaudePrompt, string>[number]
type AttachmentReader = Pick<AttachmentStore, 'imageLimits' | 'readImage' | 'fileHostPath'>

/** One line per attached file, ahead of the text it came with.
 *
 *  Claude Code reads files through its own tools, and the SDK's prompt content
 *  has no file block, so an attachment travels as the path it was stored at —
 *  the same thing the CLI user would have typed. */
function fileReferenceBlock(files: readonly { name: string; path: string }[]): ClaudePromptBlock {
  const lines = files.map(file => `- ${file.name} — read it from ${file.path}`)
  return {
    type: 'text',
    text: ['The user attached these files to this message:', ...lines].join('\n'),
  }
}

function abortIfRequested(signal: AbortSignal | undefined): void {
  if (signal?.aborted !== true) return
  if (signal.reason instanceof Error) throw signal.reason
  const error = new Error('Claude Code input resolution aborted')
  error.name = 'AbortError'
  throw error
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function validateImageRef(ref: ImageAttachmentRef, attachments: AttachmentReader, imageIndex: number): void {
  const limits = attachments.imageLimits
  if (!limits.mediaTypes.includes(ref.mediaType)) {
    throw new Error(`dsh-claude: image ${imageIndex} has an unsupported media type`)
  }
  if (!finiteNonNegative(ref.bytes) || ref.bytes > limits.maxImageBytes) {
    throw new Error(`dsh-claude: image ${imageIndex} exceeds the configured byte limit`)
  }
  const maxDimension = 'maxImageDimension' in limits && finiteNonNegative(limits.maxImageDimension)
    ? limits.maxImageDimension
    : undefined
  if (!finiteNonNegative(ref.width) || !finiteNonNegative(ref.height)
    || ref.width * ref.height > limits.maxImagePixels
    || (maxDimension !== undefined && (ref.width > maxDimension || ref.height > maxDimension))) {
    throw new Error(`dsh-claude: image ${imageIndex} exceeds the configured dimension limit`)
  }
}

/**
 * Prepend the session's pending diff-review comments to the outgoing user
 * prompt. The comments are drained once per turn: they are formatted into one
 * `<user-review-comments>` block placed ahead of the user's own text (or as a
 * leading text block for multi-part prompts) so Claude reads them in the same
 * turn that consumed them.
 */
export function injectReviewComments(prompt: ClaudePrompt, comments: readonly ReviewComment[]): ClaudePrompt {
  if (comments.length === 0) return prompt
  return prependBlock(prompt, formatReviewComments(comments))
}

/** Put `block` ahead of the prompt's own text. */
function prependBlock(prompt: ClaudePrompt, block: string | undefined): ClaudePrompt {
  if (block === undefined) return prompt
  if (typeof prompt === 'string') return `${block}\n\n${prompt}`
  return [{ type: 'text', text: block }, ...prompt]
}

function imageBlock(data: Uint8Array, mediaType: ImageMediaType): ClaudePromptBlock {
  return {
    type: 'image',
    source: {
      type: 'base64',
      media_type: mediaType,
      data: Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('base64'),
    },
  }
}


/** Live prose pacing. The gateway hands Claude's text deltas on in bursts
 *  (62 deltas, about 20 of them inside 20 ms, measured 2026-12-07, with
 *  redaction on and off), so the page drew a whole paragraph at once. Each
 *  live piece waits in proportion to the piece before it.
 *
 *  A fixed 16 ms per piece made pieces of 5 to 8 characters (the median
 *  delta) leave at about 46 characters a second, slower than Claude writes:
 *  a backlog built up and its last 100 to 240 characters appeared at once
 *  when the answer settled (2026-12-10, 5 recorded turns). */
export const LIVE_MS_PER_CHAR = 2
/** Per character while more live prose is already queued: catch up. */
export const LIVE_MS_PER_CHAR_BEHIND = 0.5
/** No piece waits longer than the old fixed pace: a Stop or the finish is
 *  checked between pieces, and a long burst still takes about a second. */
export const LIVE_MAX_WAIT_MS = 16
/** At most this many paced pieces per delta: a long delta is cut into
 *  word-sized pieces, so one burst of text takes about a second at most. */
const LIVE_MAX_PIECES = 60
const LIVE_PIECE_CHARS = 24

/** Cut one delta into pieces on word (or CJK character) borders. */
export function livePieces(text: string): string[] {
  if (text.length <= LIVE_PIECE_CHARS) return [text]
  const size = Math.max(LIVE_PIECE_CHARS, Math.ceil(text.length / LIVE_MAX_PIECES))
  const pieces: string[] = []
  let current = ''
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) {
    if (current.length > 0 && current.length + segment.length > size) {
      pieces.push(current)
      current = ''
    }
    current += segment
  }
  if (current.length > 0) pieces.push(current)
  return pieces
}

/** A supervisor turn label (turn-labels.ts) that is not the turn's own
 *  newest input. The label of a follow-up turn whose answer the Host dropped
 *  from the model view then reads as unread input (2026-12-13: it was glued
 *  to the owner's next message). */
function staleTurnLabel(inputs: GenerateOptions['messages'], at: number): boolean {
  const message = inputs[at]!
  if (at === inputs.length - 1 || message.role !== 'user') return false
  const text = message.content
    .map(block => (block.type === 'text' ? block.text : ''))
    .join('')
  return SUPERVISOR_TURN_LABELS.has(text)
}

/** Id of the message this turn answers (its newest input), so the supervisor
 *  can recognise a follow-up turn it asked the agent for itself. Request-only
 *  user inputs (Host 0.1.7) carry no source and are not that durable turn. */
export function directUserMessageId(messages: GenerateOptions['messages']): string | undefined {
  // A follow-up the supervisor issued is a `user` message; a notice after it
  // must not hide its id, or the scheduled turn would run a second time.
  const inputs = turnInputs(messages)
  const id = (inputs.findLast(message => !isNoticeMessage(message)) ?? inputs.at(-1))?.id
  return typeof id === 'string' ? id : undefined
}

/** Resolve the inputs Claude has not read yet (prompt-sources.ts); Claude's
 *  session owns the history before them. Several inputs (a message and a
 *  subagent notice that arrived in the same step) become one prompt. */
export async function resolveDirectUserPrompt(
  messages: GenerateOptions['messages'],
  attachments: AttachmentReader,
  signal?: AbortSignal,
): Promise<ClaudePrompt> {
  return resolveInputs(turnInputs(messages), attachments, signal)
}

/** Several inputs, all of them, in order, as one prompt: the messages steered
 *  into a running turn, or the inputs of a new one. */
export async function resolveInputs(
  inputs: GenerateOptions['messages'],
  attachments: AttachmentReader,
  signal?: AbortSignal,
): Promise<ClaudePrompt> {
  if (inputs.length === 0) {
    throw new Error('dsh-claude: no direct human input was present in this model step')
  }
  const prompts: ClaudePrompt[] = []
  for (const message of inputs) prompts.push(await resolveMessagePrompt(message, attachments, signal))
  return joinPrompts(prompts)
}

/** Several prompts as one, in order. */
function joinPrompts(prompts: readonly ClaudePrompt[]): ClaudePrompt {
  if (prompts.length === 1) return prompts[0]!
  if (prompts.every(prompt => typeof prompt === 'string')) return prompts.join('\n\n')
  return prompts.flatMap(prompt => typeof prompt === 'string' ? [{ type: 'text' as const, text: prompt }] : prompt)
}

/** One input as Claude reads it. */
async function resolveMessagePrompt(
  message: GenerateOptions['messages'][number],
  attachments: AttachmentReader,
  signal?: AbortSignal,
): Promise<ClaudePrompt> {
  if (isNoticeMessage(message)) {
    const text = message.content
      .filter((block): block is Extract<typeof block, { type: 'text' }> => block.type === 'text')
      .map(block => block.text)
      .join('\n')
      .trim()
    return noticeText(String(message.source?.kind), text)
  }

  const imageRefs = message.content
    .filter((block): block is Extract<typeof block, { type: 'image' }> => block.type === 'image')
    .map(block => block.attachment)
  // A file needs no byte accounting here: the prompt carries its path, and
  // Claude Code reads the bytes itself.
  const fileCount = message.content.filter(block => block.type === 'file').length
  const limits = attachments.imageLimits
  if (imageRefs.length > limits.maxImagesPerMessage) {
    throw new Error('dsh-claude: prompt exceeds the configured image-count limit')
  }
  let declaredBytes = 0
  imageRefs.forEach((ref, index) => {
    validateImageRef(ref, attachments, index + 1)
    declaredBytes += ref.bytes
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes > limits.maxMessageImageBytes) {
      throw new Error('dsh-claude: prompt exceeds the configured aggregate image-byte limit')
    }
  })

  if (imageRefs.length === 0 && fileCount === 0) {
    const text = message.content
      .filter((block): block is Extract<typeof block, { type: 'text' }> => block.type === 'text')
      .map(block => block.text)
      .join('\n')
      .trim()
    if (text.length > 0) return text
    throw new Error('dsh-claude: the newest direct human message has no supported content')
  }

  const content: ClaudePromptBlock[] = []
  const files: { name: string; path: string }[] = []
  let imageIndex = 0
  let fileIndex = 0
  let verifiedBytes = 0
  for (const block of message.content) {
    abortIfRequested(signal)
    if (block.type === 'text') {
      content.push({ type: 'text', text: block.text })
      continue
    }
    if (block.type === 'file') {
      fileIndex += 1
      const path = attachments.fileHostPath(block.attachment)
      if (path === undefined || path.length === 0) {
        throw new Error(`dsh-claude: file ${fileIndex} is not readable from this Host`)
      }
      files.push({ name: block.attachment.name, path })
      continue
    }
    if (block.type !== 'image') continue
    imageIndex += 1
    let stored: Awaited<ReturnType<AttachmentStore['readImage']>>
    try {
      stored = await attachments.readImage(block.attachment, signal)
    } catch {
      abortIfRequested(signal)
      throw new Error(`dsh-claude: image ${imageIndex} could not be read or verified`)
    }
    abortIfRequested(signal)
    validateImageRef(stored.ref, attachments, imageIndex)
    if (stored.data.byteLength !== stored.ref.bytes || stored.ref.mediaType !== block.attachment.mediaType) {
      throw new Error(`dsh-claude: image ${imageIndex} failed attachment verification`)
    }
    verifiedBytes += stored.data.byteLength
    if (!Number.isSafeInteger(verifiedBytes) || verifiedBytes > limits.maxMessageImageBytes) {
      throw new Error('dsh-claude: prompt exceeds the configured aggregate image-byte limit')
    }
    content.push(imageBlock(stored.data, stored.ref.mediaType))
  }
  // The paths ride ahead of the user's own words, so Claude reads what the
  // message is about before acting on it.
  if (files.length > 0) content.unshift(fileReferenceBlock(files))
  if (content.length === 0) {
    throw new Error('dsh-claude: the newest direct human message has no supported content')
  }
  return content
}

function tokenUsage(usage: ClaudeUsage): TokenUsage {
  const normalized: TokenUsage = {
    inputTokens: usage.inputTokens ?? 0,
    outputTokens: usage.outputTokens ?? 0,
  }
  if (usage.cacheReadTokens !== undefined) normalized.cacheReadTokens = usage.cacheReadTokens
  if (usage.cacheCreationTokens !== undefined) normalized.cacheWriteTokens = usage.cacheCreationTokens
  return normalized
}

/** Flatten a hand-built auxiliary request to text. Unlike a conversation turn
 *  it has no images and no human-sourced message to single out: every message
 *  in it was assembled by the plugin that asked the question. */
function auxiliaryText(messages: GenerateOptions['messages']): string {
  return messages
    .flatMap(message => message.content
      .filter((block): block is Extract<typeof block, { type: 'text' }> => block.type === 'text')
      .map(block => block.text))
    .join('\n')
}

function resolveAgent(agents: Pick<AgentRegistry, 'currentInitiator' | 'get'>, options: GenerateOptions): Agent {
  const initiator = agents.currentInitiator()
  if (initiator !== undefined) return initiator
  if (options.sessionId !== undefined) {
    const agent = agents.get(options.sessionId)
    if (agent !== undefined) return agent
  }
  throw new Error('dsh-claude: the model request has no live owning DSH agent')
}

/** A turn paused between native steps. */
interface PendingStep {
  readonly events: AsyncIterable<ClaudeTurnStreamEvent>
  /** The proxied calls the paused step ended on. */
  readonly callIds: readonly string[]
}

export class ClaudeCodeAdapter extends LlmAdapter {
  readonly #supervisor: ClaudeSupervisor
  readonly #agents: Pick<AgentRegistry, 'currentInitiator' | 'get'>
  readonly #attachments: AttachmentReader
  /** DSH runtime context Claude has read, per session (runtime-context.ts). */
  readonly #runtimeContext = new RuntimeContextForwarder()
  readonly #presetIdFor: (agent: Agent) => string | undefined
  readonly #drainReviewComments: (sessionId: string) => readonly ReviewComment[]
  /** The renderer setting, read from its file at the start of each turn. A
   *  cached copy would go stale whenever the file is edited outside the
   *  Settings dialog, and the read is dwarfed by the process the turn spawns. */
  readonly #renderMode: () => Promise<ClaudeRenderMode>
  readonly #summarizeTitle: (request: SessionTitleRequest) => Promise<string>
  /** Reads the CLI's own `/model` rows, so the selector never has to advertise
   *  the seed vocabulary once the CLI can answer for itself. */
  readonly #probeModels: () => Promise<readonly ModelInfo[]>
  readonly #reportTimeline: (request: TimelineReportRequest) => Promise<string>
  readonly #pendingSteps = new WeakMap<Agent, PendingStep>()
  /** Read per turn; a test passes its own. */
  readonly #nativeSteps: () => boolean

  constructor(
    supervisor: ClaudeSupervisor,
    agents: Pick<AgentRegistry, 'currentInitiator' | 'get'>,
    attachments: AttachmentReader,
    presetIdFor: (agent: Agent) => string | undefined,
    drainReviewComments: (sessionId: string) => readonly ReviewComment[] = () => [],
    renderMode: () => Promise<ClaudeRenderMode> = async () => DEFAULT_CLAUDE_RENDER_MODE,
    summarizeTitle: (request: SessionTitleRequest) => Promise<string> = request => summarizeSessionTitle('', request),
    probeModels: () => Promise<readonly ModelInfo[]> = async () => [],
    reportTimeline: (request: TimelineReportRequest) => Promise<string> = request => answerTimelineReport('', request),
    nativeSteps: () => boolean = () => nativeStepsEnabled(),
  ) {
    super()
    this.#nativeSteps = nativeSteps
    this.#supervisor = supervisor
    this.#agents = agents
    this.#attachments = attachments
    this.#presetIdFor = presetIdFor
    this.#drainReviewComments = drainReviewComments
    this.#renderMode = renderMode
    this.#summarizeTitle = summarizeTitle
    this.#probeModels = probeModels
    this.#reportTimeline = reportTimeline
  }

  override providerInfo(provider: string): LlmProviderInfo {
    return { id: provider, name: claudeProviderName(provider) }
  }

  override providerRetryPolicy(): ResolvedRetryPolicy {
    return NO_RETRY_POLICY
  }

  override async listModels(provider: string): Promise<readonly LlmModelInfo[]> {
    await ensureClaudeModels(this.#probeModels)
    return claudeModelsOf(provider).map(model => ({
      provider,
      id: model.id,
      // Gateway rows listed here keep their own vendor's name.
      name: provider === CLAUDE_CODE_PROVIDER && model.upstream === undefined ? claudeBrandedName(model.name) : model.name,
      description: model.description,
      inputModalities: ['text', 'image'],
    }))
  }

  override async resolveModel(provider: string, model: string, _signal?: AbortSignal): Promise<LlmResolvedModelInfo> {
    const known = claudeModelRow(model)
    const contextWindow = this.#supervisor.contextWindow(model) ?? known?.contextWindow
    const defaultEffort = claudeEffortLevel()
    return {
      provider,
      id: model,
      name: known?.name ?? `Claude Code ${model}`,
      ...(known === undefined ? {} : { description: known.description }),
      ...(contextWindow === undefined ? {} : { context: { contextWindow } }),
      inputModalities: ['text', 'image'],
      reasoning: {
        // The Settings page's default effort: a new selection starts there.
        ...(defaultEffort === undefined ? {} : { defaultEffort: ReasoningEffortId(defaultEffort) }),
        efforts: THINKING_MODES.map(mode => ({
          id: ReasoningEffortId(mode.id),
          name: mode.name,
          description: mode.description,
        })),
      },
    }
  }

  override async prepareCall(
    provider: string,
    model: string,
    signal?: AbortSignal,
  ): Promise<PreparedAdapterCall> {
    return {
      model: await this.resolveModel(provider, model, signal),
      stream: options => this.stream(options),
    }
  }

  /** Title the session from its own provider without touching its process.
   *
   *  DSH routes the title request at the session's model, which is this
   *  adapter; a deployment with no second provider configured would otherwise
   *  never get a title at all and keep the first five words of the first
   *  message. A throwaway Haiku turn answers it, so the session's transcript,
   *  context, and permission bridge stay out of it. */
  async *#titleStream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const title = await this.#summarizeTitle({
      ...(options.system === undefined ? {} : { system: options.system }),
      input: auxiliaryText(options.messages),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: title }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: title } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }

  /** A Timeline report from a throwaway turn (timeline-report.ts). */
  async *#timelineStream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const report = await this.#reportTimeline({
      ...(options.system === undefined ? {} : { system: options.system }),
      messages: options.messages,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: report }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: report } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }

  async proxyResult(agent: Agent, callId: string, signal: AbortSignal): Promise<ProxyResult> {
    const pending = this.#pendingSteps.get(agent)
    if (!pending?.callIds.includes(callId)) return { text: 'dsh-claude: no Claude Code call has this id', isError: true }
    return this.#supervisor.proxyResult(agent, pending.events, callId, signal)
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    if (options.purpose === 'session-title') {
      yield* this.#titleStream(options)
      return
    }
    if (options.purpose === 'timeline-report') {
      yield* this.#timelineStream(options)
      return
    }
    if (options.purpose !== undefined) {
      // Compaction stays out: Claude Code compacts its own context, and a DSH
      // summary of a transcript it does not own would be replayed at nobody.
      throw new Error(`dsh-claude: auxiliary ${options.purpose} calls are not routed into the Claude session`)
    }
    const agent = resolveAgent(this.#agents, options)
    if (this.#presetIdFor(agent) !== CLAUDE_CODE_PRESET_ID) {
      throw new Error(`dsh-claude: provider ${options.provider} is available only to the ${CLAUDE_CODE_PRESET_ID} preset`)
    }
    const thinkingMode = thinkingModeFor(options.reasoningEffort)
    const agentId = agent.id as string
    const pending = this.#pendingSteps.get(agent)
    if (pending !== undefined) {
      this.#pendingSteps.delete(agent)
      this.#supervisor.consumedStep(agent, pending.events, pending.callIds)
      // The loop runs the next step after the proxied calls: the same Claude
      // turn goes on. Anything else (a new prompt after a turn that ended
      // between steps) starts a turn as before.
      // A continuation never sends the prompt again: when the turn ended in
      // between (Stop, failure), its events end this step the same way.
      const next = stepContinuation(options.messages, pending.callIds)
      // A message sent during the turn reaches DSH's step boundary before the
      // steering bridge takes it (2026-12-10: "already has an active or
      // interrupting turn" when it went out as a new prompt). It goes to
      // Claude as steering; only a turn that already ended takes it as a new
      // prompt below.
      // The steering bridge already handed some of them to Claude and put
      // them on DSH's surface, where this step sees them again.
      const fresh = next?.steered.filter(message => typeof message.id !== 'string' || !this.#supervisor.wasSteered(agentId, message.id)) ?? []
      const steered = fresh.length === 0 ? 'none'
        : this.#supervisor.deliverSteering(
          agentId,
          await resolveInputs(fresh, this.#attachments, options.signal),
          fresh.flatMap(message => typeof message.id === 'string' ? [message.id] : []),
        )
      if (next !== undefined && (steered === 'none' || steered === 'delivered')) {
        this.#supervisor.continueTurn(agent, options.signal)
        yield* this.#drain(pending.events, true, options.signal, agent)
        return
      }
      // Refused while the Claude turn still runs (the steering bound): the
      // turn goes on, and the messages open the next one. Taken as a new
      // prompt instead, they failed the whole DSH turn with "already has an
      // active or interrupting turn", and Claude worked on with no DSH turn
      // to show it (2026-12-10, after a restart).
      if (next !== undefined && this.#supervisor.hasRunningTurn(agentId)) {
        for (const message of fresh) if (message.role === 'user') agent.inbox.append('next-turn', message as never)
        this.#supervisor.continueTurn(agent, options.signal)
        yield* this.#drain(pending.events, true, options.signal, agent)
        return
      }
    }
    const parts: ClaudeTurnInput[] = []
    try {
      // Every input of the turn, with its DSH id. Which of them Claude has
      // already (steered in, sent by a turn a restart or a Stop cut short,
      // restored from a keeper) the supervisor decides after admission:
      // deciding here, before a keeper takeover or adoption had restored
      // them, sent a prompt into the kept Claude again (2026-12-13). A
      // supervisor label is never input.
      const inputs = turnInputs(options.messages)
      for (const [at, message] of inputs.entries()) {
        if (staleTurnLabel(inputs, at)) continue
        parts.push({
          ...(typeof message.id === 'string' ? { id: message.id } : {}),
          ...(isAutoResumeMessage(message) ? { autoResume: true as const } : {}),
          prompt: await resolveMessagePrompt(message, this.#attachments, options.signal),
        })
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') throw error
      yield {
        type: 'finish',
        reason: {
          kind: 'aborted',
          failure: { code: 'aborted', message: error instanceof Error ? error.message : 'Claude Code input resolution aborted' },
        },
      }
      return
    }
    // The plugin renderer draws the visible transcript from the sidecar, so
    // prose and Claude tool groups share one exact ordinal stream and DSH
    // receives only the turn's closing prose (the answer its fold keeps in
    // view) plus usage/lifecycle metadata. The native renderer needs the
    // opposite: every visible span
    // arrives as ordinary DSH content blocks.
    //
    // Read once, here, and handed to the supervisor: the setting is live, and
    // the two halves of a turn must agree. Deciding separately let a switch
    // mid-turn leave the prose buffered for a renderer that was no longer
    // drawing it, so the turn finished with nothing on screen.
    const renderMode = await this.#renderMode()
    const native = renderMode === 'native'
    const messageId = directUserMessageId(options.messages)
    const proxiedTools = native && this.#nativeSteps() ? proxiedClaudeTools(options.tools) : undefined
    const events = await this.#supervisor.runTurn({
      agent,
      ...(messageId === undefined ? {} : { messageId }),
      ...(proxiedTools === undefined || proxiedTools.size === 0 ? {} : { proxiedTools }),
      inputs: {
        parts,
        // Called by the supervisor only when it sends: a turn that only draws
        // a kept Claude, or closes, must leave review comments queued and
        // runtime context unsent (2026-12-13).
        compose: fresh => {
          const prompt = joinPrompts(fresh.map(part => part.prompt))
          // A slash command must start the prompt, or Claude Code takes it as
          // text: review comments and runtime context wait for the next turn.
          return isSlashCommand(prompt) ? prompt : prependBlock(
            injectReviewComments(prompt, this.#drainReviewComments(agentId)),
            this.#runtimeContext.next(agentId, options.messages, prompt),
          )
        },
      },
      model: options.model,
      renderMode,
      ...(thinkingMode === undefined ? {} : { thinkingMode }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    })
    yield* this.#drain(events, native, options.signal, agent)
  }

  /** Turn Claude's events into the stream of one DSH step. Ends at the turn's
   *  end, or (native steps) at a step's proxied calls, leaving the rest of
   *  the events for the next step. */
  async *#drain(
    events: AsyncIterable<ClaudeTurnStreamEvent>,
    native: boolean,
    signal: AbortSignal | undefined,
    agent: Agent,
  ): AsyncIterable<StreamChunk> {
    const iterator = events[Symbol.asyncIterator]()
    /** Set when the step ends on tool calls: the events stay open. */
    let paused = false
    let pendingUsage: TokenUsage | undefined
    let completed = false
    let blockIndex = 0
    let text = ''
    /** A block opened at Claude's first output and not yet closed. A bare
     *  block-start gives the Host's assistant step a block, so the turn reads
     *  as active (the theme's "No response yet" badge reads exactly that);
     *  it carries no delta, so it changes neither the first-token time nor
     *  the output speed, and an empty block is not drawn. The first block of
     *  the same type closes it; another type first closes it empty. */
    let opened: { index: number; type: 'text' | 'reasoning' } | undefined
    /** The text block Claude's prose streams into as it arrives (native
     *  renderer), with what it holds and whether a segment ended since. */
    let live: { index: number; text: string; broken: boolean } | undefined
    /** Stream one piece of prose into the live block, opening it first. */
    let nextLive = 0
    /** Wait until the next live piece may leave (LIVE_MS_PER_CHAR). */
    const queue = events as { closed?: boolean; queued?: (match: (event: { type: string }) => boolean) => boolean }
    /** A queued live-reset: the prose is drawn elsewhere now, so the rest of
     *  the live pieces would only show it twice for a moment. */
    const dropLive = (): boolean => queue.queued?.(event => event.type === 'live-reset') === true
    /** Stopped: drain at once, so a Stop never waits behind the timers. */
    const hurry = (): boolean => signal?.aborted === true
    /** More prose is already here, or the segment has ended: catch up. A
     *  step boundary holds Claude's events until the next DSH step starts, so
     *  a closing answer often arrives whole with its end; drained at once, it
     *  appeared in one jump of 100 to 600 characters (2026-12-10, 5 turns). */
    const behind = (): boolean => queue.closed === true
      || queue.queued?.(event => event.type === 'live-text' || event.type === 'complete' || event.type === 'blocks' || event.type === 'segment-complete' || event.type === 'tool-calls') === true
    async function pace(piece: string): Promise<void> {
      if (hurry()) return
      const wait = nextLive - Date.now()
      if (wait > 0) await new Promise(done => { setTimeout(done, wait) })
      nextLive = Date.now() + Math.min(LIVE_MAX_WAIT_MS, piece.length * (behind() ? LIVE_MS_PER_CHAR_BEHIND : LIVE_MS_PER_CHAR))
    }
    function* streamLive(piece: string): Generator<StreamChunk> {
      if (piece === '') return
      if (live === undefined) {
        yield* startBlock('text')
        live = { index: blockIndex, text: '', broken: false }
        blockIndex += 1
      }
      const delta = live.broken && live.text !== '' ? `\n\n${piece}` : piece
      live.broken = false
      live.text += delta
      yield { type: 'text-delta', index: live.index, text: delta }
    }
    /** Settle the live block: with its final text, or empty when the same
     *  prose is drawn elsewhere (a row before a tool card, the final blocks). */
    function* endLive(final: string): Generator<StreamChunk> {
      if (live === undefined) return
      const { index } = live
      live = undefined
      yield { type: 'block-end', index, block: { type: 'text', text: final } }
    }
    /** Start a block of `type`, reusing the opened one when it matches. */
    function* startBlock(type: 'text' | 'reasoning'): Generator<StreamChunk> {
      if (opened !== undefined && opened.type === type) {
        opened = undefined
        return
      }
      yield* closeOpened()
      yield { type: 'block-start', index: blockIndex, blockType: type }
    }
    /** Close the opened block with no text (no block of its type came). */
    function* closeOpened(): Generator<StreamChunk> {
      if (opened === undefined) return
      const { index, type } = opened
      opened = undefined
      yield { type: 'block-end', index, block: { type, text: '' } }
      blockIndex = index + 1
    }
    /** Settle the buffered prose as one text block. Each Claude result is one
     *  block so tool activity stays ahead of the prose it explains and a
     *  background-task report can follow in a block of its own. */
    function* flushText(): Generator<StreamChunk> {
      if (text.length === 0) return
      const settled = text
      text = ''
      // Streamed already: the live block holds this prose; settle it there.
      if (live !== undefined) {
        yield* endLive(settled)
        return
      }
      // No text-delta: the prose is settled, so a delta would be stamped now
      // and read by the Host as the turn's first token, which made its output
      // speed tokens over a few milliseconds (100 000 tok/s and more). The
      // Host assembles the block from block-end alone, and a step with no
      // token delta is left out of its speed figures instead.
      yield* startBlock('text')
      yield { type: 'block-end', index: blockIndex, block: { type: 'text', text: settled } }
      blockIndex += 1
    }
    try {
      while (true) {
        const next = await iterator.next()
        if (next.done === true) break
        const event = next.value
        if (event.type === 'tool-calls') {
          // Native steps: the step ends on Claude's calls; the loop runs the
          // proxies, and its next step resumes these events.
          yield* flushText()
          yield* endLive('')
          yield* closeOpened()
          for (const call of event.calls) {
            yield { type: 'block-start', index: blockIndex, blockType: 'tool-call' }
            yield { type: 'block-end', index: blockIndex, block: { type: 'tool-call', id: ToolCallId(call.id), name: call.name, arguments: call.arguments } }
            blockIndex += 1
          }
          if (pendingUsage !== undefined) yield { type: 'usage', usage: pendingUsage }
          this.#pendingSteps.set(agent, { events, callIds: event.calls.map(call => call.id) })
          paused = true
          yield { type: 'finish', reason: { kind: 'tool-calls' } }
          return
        }
        if (event.type === 'usage') {
          pendingUsage = tokenUsage(event.usage)
          continue
        }
        if (event.type === 'output-started') {
          if (opened !== undefined) continue
          // Always a text block: one left empty is dropped when the history
          // goes to another provider (dsh-llm-deepseek, pi-ai), while an
          // empty reasoning block would go out as an empty thinking part.
          yield { type: 'block-start', index: blockIndex, blockType: 'text' }
          opened = { index: blockIndex, type: 'text' }
          continue
        }
        if (event.type === 'text-delta') {
          if (!native) continue
          text += event.text
          for (const piece of livePieces(event.text)) {
            await pace(piece)
            if (dropLive()) break
            yield* streamLive(piece)
          }
          continue
        }
        if (event.type === 'live-text') {
          if (native) {
            for (const piece of livePieces(event.text)) {
              await pace(piece)
              if (dropLive()) break
              yield* streamLive(piece)
            }
          }
          continue
        }
        if (event.type === 'live-reasoning') {
          if (!native) continue
          // Claude settled its thinking before the prose that follows it.
          // Text already streaming stays as it is (the supervisor leaves it,
          // and this thinking, out of the rows and final blocks); what
          // follows starts a new block.
          if (live !== undefined) yield* endLive(live.text)
          yield* startBlock('reasoning')
          yield { type: 'block-end', index: blockIndex, block: { type: 'reasoning', text: event.text } }
          blockIndex += 1
          continue
        }
        if (event.type === 'live-reset') {
          yield* endLive('')
          // Without tool rows the same prose waits in the text buffer: cut
          // only the retracted tail (left there, a refused reply came back
          // in the next settled block), and draw what stays again.
          if (native && event.retracted !== undefined) {
            text = text.slice(0, Math.max(0, text.length - event.retracted))
            yield* streamLive(text)
          }
          continue
        }
        if (event.type === 'live-break') {
          if (live !== undefined) live.broken = true
          continue
        }
        if (event.type === 'blocks') {
          // Native tool rows: the final thinking and prose, already in
          // Claude's order (earlier segments went to the log as rows).
          yield* flushText()
          // Prose only, and all of it streamed: the live block keeps it, so
          // the answer is not drawn a second time and nothing remounts.
          // Thinking drawn live is not in these blocks (live-reasoning).
          const prose = event.blocks.filter(block => block.text.trim() !== '')
          if (live !== undefined && prose.length > 0 && prose.every(block => block.type === 'text')
            && prose.map(block => block.text).join('\n\n') === live.text) {
            yield* endLive(live.text)
            continue
          }
          yield* endLive('')
          for (const block of prose) {
            yield* startBlock(block.type)
            yield { type: 'block-end', index: blockIndex, block: { type: block.type, text: block.text } }
            blockIndex += 1
          }
          continue
        }
        if (event.type === 'answer') {
          // Plugin renderer: only the closing prose reaches the Host, as the
          // answer its fold keeps visible; the process stays plugin-drawn.
          if (!native) text = event.text
          continue
        }
        if (event.type === 'thinking') {
          if (!native) continue
          // Thinking settles before the prose it precedes, so nothing is
          // buffered yet; flush anyway to keep block order faithful when a
          // model interleaves the two.
          yield* flushText()
          yield* startBlock('reasoning')
          yield { type: 'block-end', index: blockIndex, block: { type: 'reasoning', text: event.text } }
          blockIndex += 1
          continue
        }
        // A turn the supervisor closed without Claude: its text is the answer.
        if (event.type === 'complete' && event.visible === true) text = event.text
        yield* flushText()
        if (event.type === 'segment-complete') {
          // Native tool rows: the segment stays open (the final blocks carry
          // it), so the live block does too, with a break before what follows.
          if (live !== undefined) live.broken = true
          continue
        }
        yield* endLive('')
        yield* closeOpened()
        completed = true
        if (pendingUsage !== undefined) yield { type: 'usage', usage: pendingUsage }
        yield { type: 'finish', reason: { kind: 'stop' } }
      }
    } catch (error) {
      if ((error as Error).name === 'AbortError') {
        completed = true
        yield* flushText()
        yield* endLive('')
        yield* closeOpened()
        yield {
          type: 'finish',
          reason: {
            kind: 'aborted',
            failure: { code: 'aborted', message: error instanceof Error ? error.message : 'Claude Code turn aborted' },
          },
        }
        return
      }
      throw error
    } finally {
      // As `for await` did: a step that stops early ends the events. A step
      // that ended on tool calls keeps them for the next one.
      if (!paused) await iterator.return?.()
    }
    if (!completed) throw new Error('dsh-claude: Claude turn stream ended without a result')
  }
}

export function createClaudeCodeAdapter(
  supervisor: ClaudeSupervisor,
  agents: Pick<AgentRegistry, 'currentInitiator' | 'get'>,
  attachments: AttachmentReader,
  presetIdFor: (agent: Agent) => string | undefined,
  drainReviewComments: (sessionId: string) => readonly ReviewComment[] = () => [],
  renderMode: () => Promise<ClaudeRenderMode> = async () => DEFAULT_CLAUDE_RENDER_MODE,
  summarizeTitle: (request: SessionTitleRequest) => Promise<string> = request => summarizeSessionTitle('', request),
  probeModels: () => Promise<readonly ModelInfo[]> = async () => [],
  reportTimeline: (request: TimelineReportRequest) => Promise<string> = request => answerTimelineReport('', request),
): ClaudeCodeAdapter {
  return new ClaudeCodeAdapter(supervisor, agents, attachments, presetIdFor, drainReviewComments, renderMode, summarizeTitle, probeModels, reportTimeline)
}
