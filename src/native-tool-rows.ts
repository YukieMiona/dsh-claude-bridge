import { existsSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ToolCallId, createAssistantMessage, createToolResultMessage, type TokenUsage } from '@deepseek-ai/dsh-llm'
import type { AskUserQuestionAnswerItem } from '@deepseek-ai/dsh-user-questions'
import { parseQuestions } from './user-question.ts'
import { NO_LIMITS, redactText, redactValue, safeDetail } from './events.ts'
import { CALL_RECORD_TYPE, PROSE_MARK, PROSE_RECORD_TYPE } from './constants.ts'

/**
 * Claude Code's own tool calls written into the Host session log as the
 * Host's own tool rows, so the Host draws them as its native tool cards.
 *
 * Claude Code runs every tool itself. The Host has no flag for "already
 * executed", and a `tool-call` block in the provider stream would make it run
 * the tool again. So the rows go to the log directly, inside the step that is
 * open, in the shape the Host loader accepts (dsh-session-format-v3-to-v4
 * `assertReleasedV4Relationships`):
 *
 * 1. an `assistant/message` whose only block announces the call;
 * 2. `tool/call` with the same id, name and arguments;
 * 3. `tool/result` answering it, before the step ends.
 *
 * Without the announcement the log does not load again (issue #57, the reason
 * the first mirror was removed in 9232a00). `settle` gives every open call a
 * result; the caller must run it before the turn's output ends, because the
 * Host writes `step/end` as soon as the stream finishes.
 */

/** Claude Code tool names mapped to the names of the Host's tool cards
 *  (dsh-client-ui-tool toolviews). The cards read Claude's own argument keys
 *  (`command`, `file_path`, `pattern`), except for the question card.
 *  A name not listed keeps Claude's name and gets the generic card. */
export const HOST_TOOL_NAMES: Readonly<Record<string, string>> = Object.freeze({
  Bash: 'bash',
  Read: 'read',
  Edit: 'edit',
  MultiEdit: 'edit',
  Write: 'write',
  Grep: 'grep',
  Glob: 'glob',
  WebFetch: 'web_fetch',
  WebSearch: 'web_search',
  TodoWrite: 'todo_write',
  AskUserQuestion: 'ask_user_question',
})

import { dshToolCardsOn } from './live-settings.ts'

/** Task and Agent cards nest subagent calls. The Host has no Workflow card. */
export const PLUGIN_DRAWN_TOOLS: ReadonlySet<string> = new Set(['Task', 'Agent', 'Workflow'])

/** Bridged DSH tools (`mcp__dsh__<name>`) whose DSH card reads the same
 *  arguments and the same result text the bridge passes through, so the
 *  card can take the bare name (global setting `dshToolCards`). */
export const DSH_CARD_TOOLS: ReadonlySet<string> = new Set([
  'subagent', 'wait_agent', 'list_agents', 'send_message', 'list_subagent_models', 'timeline_tasks', 'timeline_tree',
  'timeline_read', 'timeline_pull', 'job_output',
])
const DSH_BRIDGE_PREFIX = 'mcp__dsh__'

/** The Host card name for one Claude tool. */
export function hostToolName(name: string, dshCards: boolean = dshToolCardsOn()): string {
  if (Object.hasOwn(HOST_TOOL_NAMES, name)) return HOST_TOOL_NAMES[name]!
  if (dshCards && name.startsWith(DSH_BRIDGE_PREFIX)) {
    const bare = name.slice(DSH_BRIDGE_PREFIX.length)
    if (DSH_CARD_TOOLS.has(bare)) return bare
  }
  return name
}

/** A tool result kept in the log is capped: the full output stays in Claude's
 *  own transcript, and the log is replayed on every session open. */
export const NATIVE_RESULT_MAX_CHARS = 20_000
/** Arguments are never cut: a cut JSON string would not parse, and the card
 *  would show nothing. Only very large inputs (a Write of a big file) are
 *  replaced by a short notice. */
export const NATIVE_ARGUMENTS_MAX_CHARS = 200_000


/** One block of Claude's prose or thinking, in the order Claude wrote it. */
export interface ProseBlock {
  readonly type: 'text' | 'reasoning'
  readonly text: string
}

/** The part of the Host session the rows need. */
export interface NativeRowSession {
  append(inputs: readonly (readonly unknown[])[]): readonly { readonly seq: number }[]
}

/** The plugin record that carries one prose block for the live page. The
 *  web client holds back every `assistant/message` row written during a
 *  step's stream and releases only the Host's own final one at its end
 *  (dsh-api-session-controller client, assistant-stream.ts), so the marked
 *  rows showed only after a reload. Plugin records are not held. */
export { CALL_RECORD_TYPE, PROSE_RECORD_TYPE }

export interface ProseRecordData {
  readonly turn: number
  readonly step: number
  readonly kind: 'text' | 'reasoning'
  readonly text: string
  /** The call row is this many seqs after the record; `at` of `of` is the
   *  block's place among the blocks before that call. */
  readonly toCall: number
  readonly at: number
  readonly of: number
}

/** The record that places a plugin-drawn call's card. */
export interface CallRecordData {
  readonly turn: number
  readonly step: number
  /** A plugin-drawn call card, by Claude's call id. */
  readonly toolUseId?: string
  /** Or a row the plugin draws (a task, warning, error), by the ordinal of
   *  the activity that first showed it. */
  readonly ordinal?: number
}

/** Writes one plugin record and returns its seq (`appendPluginRecord`). */
export type ProseRecordWriter = (type: string, data: ProseRecordData | CallRecordData) => number

export interface NativeRowCursor {
  readonly turn: number
  readonly step: number
}

/** What the rows ask about the DSH step that they go into. */
export interface NativeRowStep {
  /** Whether the step waits for the result of a call that is written now. */
  waits(): boolean
  /** Whether the step is open in the log. */
  open(): boolean
}

/** The rows of one Claude turn. One instance per turn; not reused. */
export class NativeToolRows {
  readonly #session: NativeRowSession
  readonly #cursor: () => NativeRowCursor
  readonly #source: { provider: string; model: string }
  /** Open calls: Claude's id to the seq of its `tool/call` row. */
  readonly #open = new Map<string, number>()
  /** The answer panel can finish before the SDK sends the call or its result. */
  readonly #answers = new Map<string, AskUserQuestionAnswerItem[]>()
  /** Every call this turn wrote, answered or not. */
  readonly #drawn = new Set<string>()
  /** Plugin-drawn calls placed by a call record (`anchor`). */
  readonly #anchored = new Set<string>()
  #broken = false
  /** Set by `settle`: the Host closes the step once the turn output ends, so
   *  nothing may be written after it (a late row breaks the next load). */
  #closed = false
  /** Cleared after a record write fails: rows then draw themselves again. */
  #record: ProseRecordWriter | undefined
  readonly #step: NativeRowStep
  readonly #usage: () => TokenUsage | undefined

  constructor(
    session: NativeRowSession,
    cursor: () => NativeRowCursor,
    source: { provider: string; model: string },
    record?: ProseRecordWriter,
    step: NativeRowStep = { waits: () => true, open: () => true },
    /** The size of the newest model request: a step that only has rows (MCP
     *  tools, a long turn with no proxied call) moves the DSH meter with it. */
    usage: () => TokenUsage | undefined = () => undefined,
  ) {
    this.#session = session
    this.#cursor = cursor
    this.#source = source
    this.#record = record
    this.#step = step
    this.#usage = usage
  }

  /** Write one record per block of the next batch, just before it. The
   *  batch follows in the same tick: the blocks' rows, the announcement,
   *  then the call, so each record knows how far after it the call sits.
   *  Returns whether all were written; on a failure the rows draw themselves. */
  #writeRecords(blocks: readonly ProseBlock[], turn: number, step: number, target: 'tool' | 'card' | 'progress'): boolean {
    const record = this.#record
    if (record === undefined || blocks.length === 0) return false
    try {
      for (const [at, block] of blocks.entries()) {
        // A tool has an announcement before its call. Progress has no call:
        // use the last row so the next live chunk (row seq + 0.5) follows it.
        const toCall = (blocks.length - at) + blocks.length + (target === 'tool' ? 1 : target === 'card' ? 0 : -1)
        record(PROSE_RECORD_TYPE, { turn, step, kind: block.type, text: block.text, toCall, at, of: blocks.length })
      }
      return true
    } catch {
      this.#record = undefined
      return false
    }
  }

  /** False after a write failed: the turn then writes no more rows, and the
   *  caller keeps drawing the remaining tools itself. */
  get writing(): boolean {
    return !this.#broken && !this.#closed
  }

  /** Whether the step can take a row that needs no result (prose, a record). */
  get #stepOpen(): boolean {
    return this.writing && this.#step.open()
  }

  /** Whether the step can take a tool call: a step that has all its results
   *  ends, and the result of a new call then comes too late. */
  get #takesCalls(): boolean {
    return this.writing && this.#step.waits()
  }

  /** Whether the Host will draw a call of `toolName` from these rows. Read
   *  by name, so records written before the call row (a permission prompt
   *  can come first) decide the same way as the ones after it. */
  draws(toolName: string | undefined): boolean {
    return this.#takesCalls && toolName !== undefined && !PLUGIN_DRAWN_TOOLS.has(toolName)
  }

  /** Whether `toolUseId` has an open `tool/call` row in this turn. */
  has(toolUseId: string): boolean {
    return this.#open.has(toolUseId)
  }

  /** Whether the Host draws `toolUseId`: its `tool/call` row was written. */
  drew(toolUseId: string): boolean {
    return this.#drawn.has(toolUseId)
  }

  /** Announce and write one root tool call. Returns whether it was written. */
  call(toolUseId: string, toolName: string, input: unknown, prose: readonly ProseBlock[] = []): boolean {
    if (!this.#takesCalls || PLUGIN_DRAWN_TOOLS.has(toolName) || this.#open.has(toolUseId)) return false
    const { turn, step } = this.#cursor()
    const callId = ToolCallId(toolUseId)
    const name = hostToolName(toolName)
    const questions = toolName === 'AskUserQuestion' ? parseQuestions(input, toolUseId) : undefined
    const args = callArguments(questions === undefined ? input : {
      questions: questions.map(({ multiSelect, ...item }) => ({ ...item, multi_select: multiSelect })),
    })
    const announcement = createAssistantMessage({
      content: [{ type: 'tool-call', id: callId, name, arguments: args }],
      source: this.#source,
    } as never)
    // The prose Claude wrote before the call, one row per block, in the same
    // batch, so the rows sit right before the call. Each carries its place
    // (`at` of `of`): the plugin node anchors it just ahead of the call's
    // card, after the Host's turn-process control (call seq - 0.1).
    const blocks = prose.filter(block => block.text.trim() !== '')
    // The record draws the block; the row stays for the model and the
    // loader, and on a reload it is claimed but not drawn again.
    const recorded = this.#writeRecords(blocks, turn, step, 'tool')
    const proseRows = blocks.map((block, at) => ['assistant/message', {
      turn,
      step,
      message: createAssistantMessage({ content: [{ ...block }], source: { ...this.#source, [PROSE_MARK]: { at, of: blocks.length, ...(recorded ? { record: true } : {}) } } } as never),
      stream: [],
    }, { surfaceOp: 'append' }] as const)
    const usage = this.#usage()
    try {
      const written = this.#session.append([
        ...proseRows,
        ['assistant/message', { turn, step, message: announcement, stream: [], ...(usage === undefined ? {} : { usage }) }, { surfaceOp: 'append' }],
        ['tool/call', { turn, step, callId, name, arguments: args }],
      ])
      const call = written.at(-1)
      if (call === undefined) throw new Error('tool/call row was not written')
      this.#open.set(toolUseId, call.seq)
      this.#drawn.add(toolUseId)
      return true
    } catch {
      this.#broken = true
      return false
    }
  }

  /** Place one plugin-drawn root call (PLUGIN_DRAWN_TOOLS) in call order:
   *  the prose before it as records and marked rows, as `call` writes them,
   *  then a call record its card anchors at. Returns 'anchored' when the call
   *  record was written; 'prose' when only the prose records were, so the
   *  prose is drawn and must not go out again, but the card stays in the
   *  step's group; 'none' when nothing was written. */
  anchor(toolUseId: string, toolName: string, prose: readonly ProseBlock[] = []): 'anchored' | 'prose' | 'none' {
    if (!this.#stepOpen || !PLUGIN_DRAWN_TOOLS.has(toolName) || this.#record === undefined || this.#anchored.has(toolUseId)) return 'none'
    const { turn, step } = this.#cursor()
    const blocks = prose.filter(block => block.text.trim() !== '')
    const recorded = this.#writeRecords(blocks, turn, step, 'card')
    if (blocks.length > 0 && !recorded) return 'none'
    const drawn = blocks.length > 0 ? 'prose' : 'none'
    try {
      if (blocks.length > 0) {
        this.#session.append(blocks.map((block, at) => ['assistant/message', {
          turn,
          step,
          message: createAssistantMessage({ content: [{ ...block }], source: { ...this.#source, [PROSE_MARK]: { at, of: blocks.length, record: true } } } as never),
          stream: [],
        }, { surfaceOp: 'append' }] as const))
      }
    } catch {
      // The records draw the prose live; only the rows for a reload are lost.
      this.#broken = true
      return drawn
    }
    try {
      this.#record!(CALL_RECORD_TYPE, { turn, step, toolUseId })
    } catch {
      this.#record = undefined
      return drawn
    }
    this.#anchored.add(toolUseId)
    return 'anchored'
  }

  /** Write prose that no tool call follows yet (the turn waits on background
   *  tasks) as records and marked rows, anchored at the last row.
   *  Returns whether the records were written; when not, nothing is written
   *  and the prose stays with the caller. */
  settleProse(prose: readonly ProseBlock[]): boolean {
    if (!this.#stepOpen || this.#record === undefined) return false
    const blocks = prose.filter(block => block.text.trim() !== '')
    if (blocks.length === 0) return true
    const { turn, step } = this.#cursor()
    if (!this.#writeRecords(blocks, turn, step, 'progress')) return false
    try {
      this.#session.append(blocks.map((block, at) => ['assistant/message', {
        turn,
        step,
        message: createAssistantMessage({ content: [{ ...block }], source: { ...this.#source, [PROSE_MARK]: { at, of: blocks.length, record: true } } } as never),
        stream: [],
      }, { surfaceOp: 'append' }] as const))
    } catch {
      // The records draw the prose; only the rows for the model are lost.
      this.#broken = true
    }
    return true
  }

  /** Place a row the plugin draws (a background task, a warning, an error)
   *  where it first appeared, so it neither waits at the step's tail nor
   *  regroups the rows around it at each new call. Returns whether the
   *  record was written; when not, the row stays in the step's group. */
  anchorRow(ordinal: number): boolean {
    if (!this.#stepOpen || this.#record === undefined) return false
    const { turn, step } = this.#cursor()
    try {
      this.#record(CALL_RECORD_TYPE, { turn, step, ordinal })
      return true
    } catch {
      this.#record = undefined
      return false
    }
  }

  /** Write Claude's thinking and prose that came before a tool call as one
   *  assistant message row, so it stays above the tool card after the turn
   *  settles. Returns whether it was written; empty blocks are left out. */
  prose(blocks: readonly ProseBlock[]): boolean {
    const content = blocks.filter(block => block.text.trim() !== '')
    if (content.length === 0) return true
    if (!this.#stepOpen) return false
    const { turn, step } = this.#cursor()
    // Unmarked: a turn ending without its answer writes its last prose as
    // one row, the step's last message, which the Host's own node draws.
    const message = createAssistantMessage({ content: content.map(block => ({ ...block })), source: this.#source } as never)
    try {
      this.#session.append([['assistant/message', { turn, step, message, stream: [] }, { surfaceOp: 'append' }]])
      return true
    } catch {
      this.#broken = true
      return false
    }
  }

  recordAnswers(toolUseId: string, answers: AskUserQuestionAnswerItem[]): void {
    if (!this.#closed) this.#answers.set(toolUseId, answers)
  }

  /** Write the result of a call this turn announced. Returns whether it was written. */
  result(toolUseId: string, output: unknown, isError: boolean): boolean {
    const callSeq = this.#open.get(toolUseId)
    if (callSeq === undefined || this.#closed) return false
    this.#open.delete(toolUseId)
    const answers = this.#answers.get(toolUseId)
    this.#answers.delete(toolUseId)
    const { turn, step } = this.#cursor()
    try {
      this.#session.append([
        ['tool/result', {
          turn,
          step,
          message: createToolResultMessage({
            callId: ToolCallId(toolUseId),
            content: [{ type: 'text', text: resultText(isError || answers === undefined ? output : { answers }) }],
            isError,
          }),
        }, { surfaceOp: 'append', sourceEventSeqs: [callSeq] }],
      ])
      return true
    } catch {
      // The call stays answered for the loader's sake only if this write
      // landed; a failed write leaves it to `settle`.
      this.#open.set(toolUseId, callSeq)
      this.#broken = true
      return false
    }
  }

  /** Stop writing without a word more: DSH closed this turn. Any row now,
   *  settling results included, would name a closed turn, and the next load
   *  of the log fails on it ("does not match an open turn and step",
   *  2026-12-10: the session could not be opened until the rows were cut). */
  detach(): void {
    this.#closed = true
    this.#open.clear()
  }

  /** Answer every open call with `summary` as a failed result. Run before the
   *  turn's output ends; a call left open breaks the next load of the log. */
  settle(summary: string): void {
    if (this.#closed) return
    this.#closed = true
    for (const [toolUseId, callSeq] of [...this.#open]) {
      this.#open.delete(toolUseId)
      const { turn, step } = this.#cursor()
      try {
        this.#session.append([
          ['tool/result', {
            turn,
            step,
            message: createToolResultMessage({
              callId: ToolCallId(toolUseId),
              content: [{ type: 'text', text: summary }],
              isError: true,
            }),
          }, { surfaceOp: 'append', sourceEventSeqs: [callSeq] }],
        ])
      } catch {
        this.#broken = true
      }
    }
  }
}

export function callArguments(input: unknown): string {
  const redacted = redactValue(input ?? {}, NO_LIMITS)
  const text = typeof redacted === 'string' ? redacted : JSON.stringify(redacted)
  if (text.length > NATIVE_ARGUMENTS_MAX_CHARS) return JSON.stringify({ note: 'input too large to show' })
  try {
    JSON.parse(text)
    return text
  } catch {
    return JSON.stringify({ input: text })
  }
}

/** The model-facing text of a result: a string, or the text blocks of a
 *  tool_result block list. The structured `tool_use_result` (a Read's
 *  `{type, file: {...}}`) is not shown to the model and would print as JSON. */
export function resultText(output: unknown): string {
  if (typeof output === 'string') return redactText(output, NATIVE_RESULT_MAX_CHARS)
  if (Array.isArray(output) && output.length > 0 && output.every(block => typeof block === 'object' && block !== null && 'type' in block)) {
    const texts = output.flatMap(block => (block as { type: string; text?: unknown }).type === 'text' && typeof (block as { text?: unknown }).text === 'string' ? [(block as { text: string }).text] : [])
    if (texts.length > 0) return redactText(texts.join('\n'), NATIVE_RESULT_MAX_CHARS)
  }
  return safeDetail(output, NATIVE_RESULT_MAX_CHARS) ?? ''
}

// ---------------------------------------------------------------------------
// Load probe
// ---------------------------------------------------------------------------

/** What the probe found. `ok: false` keeps the plugin drawing the tools. */
export interface NativeRowsSupport {
  readonly ok: boolean
  readonly reason: string
}

/** The Host modules the probe calls: the restore its JSONL loader runs, the
 *  per-row admission check and the relationship check after the restore. */
export interface HostLogLoader {
  readonly currentVersion: number
  createRestore(header: unknown, options: { recovery: string; validation: string }): {
    decodeRow(row: unknown): void
    finish(): unknown
  }
  admitRow(row: unknown): void
  assertRelationships(artifact: unknown): void
}

const T0 = 1_700_000_000_000

/** A small session log with one turn and one Claude tool, written by the same
 *  `NativeToolRows` code the turns use, so the probe tests what is written. */
export function sampleLog(version: number): { header: unknown; rows: unknown[] } {
  const rows: { type: string; seq: number; time: number; data: unknown; surfaceOp?: string; sourceEventSeqs?: number[] }[] = []
  const push = (type: string, data: unknown, opts?: { surfaceOp?: string; sourceEventSeqs?: number[] }): { seq: number } => {
    const seq = rows.length
    rows.push({ type, seq, time: T0 + seq, ...(opts ?? {}), data })
    return { seq }
  }
  push('turn/start', { turn: 1 })
  push('step/start', { turn: 1, step: 1 })
  push('user/message', { content: [{ type: 'text', text: 'hi' }], source: { kind: 'user' }, role: 'user', id: 'probe-user' }, { surfaceOp: 'append' })
  const writer = new NativeToolRows({
    append: inputs => inputs.map(input => {
      const [type, data, opts] = input as [string, unknown, { surfaceOp?: string; sourceEventSeqs?: number[] } | undefined]
      // Events carry plain JSON in the log.
      return push(type, JSON.parse(JSON.stringify(data)), opts)
    }),
  }, () => ({ turn: 1, step: 1 }), { provider: 'claude', model: 'probe' }, undefined, undefined, () => ({ inputTokens: 1, outputTokens: 0, cacheReadTokens: 2 }))
  writer.call('toolu_probe_1', 'Bash', { command: 'true' }, [{ type: 'reasoning', text: 'Checking.' }, { type: 'text', text: 'Listing first.' }])
  writer.result('toolu_probe_1', 'ok', false)
  writer.call('toolu_probe_2', 'Read', { file_path: '/tmp/x' })
  writer.settle('Cancelled with the turn')
  const answer = JSON.parse(JSON.stringify(createAssistantMessage({
    content: [{ type: 'text', text: 'done' }],
    source: { provider: 'claude', model: 'probe' },
  } as never)))
  push('assistant/message', {
    turn: 1,
    step: 1,
    message: answer,
    stream: [
      { type: 'chunk', time: T0, chunk: { type: 'block-start', index: 0, blockType: 'text' } },
      { type: 'chunk', time: T0, chunk: { type: 'block-end', index: 0, block: { type: 'text', text: 'done' } } },
    ],
  }, { surfaceOp: 'append' })
  push('step/end', { turn: 1, step: 1 })
  push('turn/end', { turn: 1, reason: { kind: 'completed' } })
  return {
    header: {
      type: 'session',
      version,
      id: 'session-00000000-0000-4000-8000-000000000000',
      createdAt: T0,
      cwd: '/',
      isSeeded: false,
      delegationDepth: 0,
      agentPreset: 'probe',
    },
    rows,
  }
}

/** Run the sample log through the Host loader. */
export function probeWithLoader(loader: HostLogLoader): NativeRowsSupport {
  try {
    const { header, rows } = sampleLog(loader.currentVersion)
    const restore = loader.createRestore(header, { recovery: 'strict', validation: 'transformed' })
    for (const row of rows) {
      loader.admitRow(row)
      restore.decodeRow(row)
    }
    loader.assertRelationships(restore.finish())
    return { ok: true, reason: '' }
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

/** The Host's own module of `pkg`, found next to the running Host entry: a
 *  copy in this plugin's node_modules would test a different Host. */
function hostModulePath(pkg: string, entry: string): string | undefined {
  let start: string
  try {
    start = realpathSync(entry)
  } catch {
    start = resolve(entry)
  }
  const rel = join('node_modules', '@deepseek-ai', pkg, 'lib', 'index.js')
  for (let dir = dirname(start); ; dir = dirname(dir)) {
    const at = join(dir, rel)
    if (existsSync(at)) return at
    if (dir === dirname(dir)) return undefined
  }
}

/** Load the Host's loader modules. Undefined when one is missing or changed shape. */
export async function hostLogLoader(entry = process.argv[1] ?? ''): Promise<HostLogLoader | undefined> {
  const paths = ['dsh-session-format-catalog', 'dsh-session-format-v3-to-v4', 'dsh-session'].map(pkg => hostModulePath(pkg, entry))
  if (paths.some(path => path === undefined)) return undefined
  const [catalogModule, v4Module, sessionModule] = await Promise.all(
    paths.map(path => import(pathToFileURL(path!).href) as Promise<Record<string, unknown>>),
  )
  const catalog = catalogModule?.sessionFormatCatalog as { currentVersion?: number; createRestore?: HostLogLoader['createRestore'] } | undefined
  const admit = v4Module?.assertV4RowAdmission as ((row: unknown, known: ReadonlySet<string>) => void) | undefined
  const relationships = v4Module?.assertReleasedV4Relationships as ((artifact: unknown, known: ReadonlySet<string>) => void) | undefined
  const known = sessionModule?.KNOWN_SESSION_EVENT_TYPES as ReadonlySet<string> | undefined
  if (typeof catalog?.createRestore !== 'function' || typeof admit !== 'function'
    || typeof relationships !== 'function' || !(known instanceof Set)) return undefined
  return {
    currentVersion: catalog.currentVersion ?? 4,
    createRestore: (header, options) => catalog.createRestore!.call(catalog, header, options),
    admitRow: row => admit(row, known),
    assertRelationships: artifact => relationships(artifact, known),
  }
}

/** Whether the running Host loads a log with these rows. Never throws. */
export async function probeNativeToolRows(entry?: string): Promise<NativeRowsSupport> {
  try {
    const loader = await hostLogLoader(entry)
    if (loader === undefined) return { ok: false, reason: 'Host session loader not found' }
    return probeWithLoader(loader)
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) }
  }
}
