import type { Agent } from '@deepseek-ai/dsh-agent'
import type { GenerateOptions } from '@deepseek-ai/dsh-llm'
import { callArguments, hostToolName, resultText } from './native-tool-rows.ts'
import { ClaudeOnlyToolRegistry } from './claude-only-tools.ts'

/**
 * Native steps (on by default since 2026-12-10; `DSH_CLAUDE_NATIVE_STEPS=0` turns them off): Claude's Bash, Read and Edit
 * calls go through the DSH agent loop, so the Host writes one step per
 * Claude model response, with its own reasoning, prose and tool cards.
 *
 * Claude Code still runs every tool itself. The adapter ends the step's
 * stream with the calls as `tool-call` blocks; the loop then executes them
 * through per-agent proxy tools (`bash`, `read`, `edit`) that only wait for
 * Claude's own result of that call. The next `stream()` call of the same
 * turn resumes the Claude output where the step stopped.
 *
 * Other tools (Agent, Task, Workflow, AskUserQuestion, MCP, ...) keep the
 * NativeToolRows path.
 */

/** Set to `0` to turn native steps off. Read when a Claude agent mounts. */
export const NATIVE_STEPS_ENV = 'DSH_CLAUDE_NATIVE_STEPS'

export function nativeStepsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env[NATIVE_STEPS_ENV] !== '0'
}

/** Claude tools whose calls become DSH tool calls: every tool the Host has
 *  a card of its own for (HOST_TOOL_NAMES), except the to-do list, which the
 *  plugin keeps in the Host's dock, plus frequent tools with no card and no
 *  presentation mirror (a mirror of the same name would collide). A call of any other tool is written as a
 *  Host row inside the step, and the prose before it moves from the live
 *  block to a row above its card; with these as steps that prose stays where
 *  it streamed (2026-12-10). */
export const NATIVE_STEP_TOOLS: ReadonlySet<string> = new Set([
  'Bash', 'Read', 'Edit', 'MultiEdit', 'Write', 'Grep', 'Glob', 'WebFetch', 'WebSearch',
  // No Host card of their own: drawn as generic cards under Claude's name.
  // Claude calls ToolSearch before many first uses of a tool, and the prose
  // before it moved to a row in 3 of 5 recorded turns (2026-12-10).
  'ToolSearch', 'Skill', 'Monitor', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet',
])

/** The description of every proxy tool. The adapter proxies a tool only when
 *  the step's request declares it with this text: then the loop's ToolStep
 *  holds the proxy, not the Host's own tool, and nothing runs twice. Claude
 *  never sees it (Claude Code uses its own tool list). */
export const PROXY_TOOL_DESCRIPTION = 'dsh-claude proxy: returns the result of a call that Claude Code already ran.'

/** How long the pump waits for the next step after a step's calls were all
 *  answered. The loop normally starts the next step within milliseconds; the
 *  limit applies when it does not (a tool batch failed or ended the turn). */
export const STEP_GATE_TIMEOUT_MS = 30_000

export interface StepToolCall {
  /** Claude's tool_use id. */
  readonly id: string
  /** The Host card name (`bash`, `read`, `edit`). */
  readonly name: string
  /** JSON text of Claude's input. */
  readonly arguments: string
}

export interface ProxyResult {
  readonly text: string
  readonly isError: boolean
}

/** Claude tool names the step request declares proxies for. */
export function proxiedClaudeTools(tools: GenerateOptions['tools']): ReadonlySet<string> {
  const declared = new Set((tools ?? []).filter(tool => tool.description === PROXY_TOOL_DESCRIPTION).map(tool => tool.name))
  return new Set([...NATIVE_STEP_TOOLS].filter(name => declared.has(hostToolName(name))))
}

/** Whether this request is the next step of a turn whose last step ended on
 *  proxied calls: the history holds the assistant message with `callIds` and
 *  a result for each. Input DSH claimed for the step may follow the results;
 *  it was steered into the turn before the step began (steering.ts
 *  `mountLateStepInputs`). */
export function continuesStep(
  messages: GenerateOptions['messages'],
  callIds: readonly string[],
): boolean {
  if (callIds.length === 0) return false
  const wanted = new Set(callIds)
  let callsAt = -1
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]!
    if (message.role !== 'assistant') continue
    if (message.content.some(block => block.type === 'tool-call' && wanted.has(block.id as string))) {
      callsAt = index
      break
    }
  }
  if (callsAt < 0) return false
  const answered = new Set<string>()
  for (const message of messages.slice(callsAt + 1)) {
    if (message.role !== 'tool') continue
    const callId = (message.source as { callId?: unknown } | undefined)?.callId
    if (typeof callId === 'string') answered.add(callId)
  }
  return callIds.every(id => answered.has(id))
}

/** The model-facing text of Claude's result, redacted and capped as the
 *  Host rows write it (it goes to the session log). */
export const proxyResultText = resultText

interface Waiter {
  readonly promise: Promise<ProxyResult>
  resolve(result: ProxyResult): void
}

function waiter(): Waiter {
  let resolve: (result: ProxyResult) => void = () => undefined
  const promise = new Promise<ProxyResult>(done => { resolve = done })
  return { promise, resolve }
}

/** The root calls that one DSH step waits for: those of one Claude model
 *  response, or of a part of it. */
interface CallGroup {
  readonly messageId: string | undefined
  /** Proxied calls in call order. */
  readonly proxied: StepToolCall[]
  /** Every root call of the group, proxied or not. */
  readonly all: Set<string>
  readonly answered: Map<string, ProxyResult>
  flushed: boolean
}

/**
 * The native-step state of one Claude turn. One instance per turn.
 *
 * `call` takes each root tool call; a proxied one is held until the model
 * response ends (`endMessage`, a result, or a call of the next response),
 * then all proxied calls of the response go out through `emit` as one step.
 * Claude's results are kept per call; when every root call of the group has
 * its answer, the waiting proxies get theirs. The open step then ends, so the
 * step gate closes until the next one starts (`release`), and nothing is
 * written into a step the Host has already ended.
 */
export class NativeSteps {
  readonly #proxied: ReadonlySet<string>
  readonly #emit: (calls: readonly StepToolCall[]) => void
  /** Groups with calls still unanswered; the last one is the current response. */
  readonly #groups: CallGroup[] = []
  /** The flushed groups whose DSH step has not ended. The first is the open
   *  step; the Host runs the others after it, one by one. */
  readonly #steps: CallGroup[] = []
  readonly #waiters = new Map<string, Waiter>()
  /** Every call this turn sent through the DSH loop. A committed call leaves
   *  `#waiters` but is still drawn by the Host. */
  readonly #drawn = new Set<string>()
  #gate: { promise: Promise<void>; open: () => void } | undefined
  #settled: string | undefined

  constructor(proxied: ReadonlySet<string>, emit: (calls: readonly StepToolCall[]) => void) {
    this.#proxied = proxied
    this.#emit = emit
  }

  /** Whether calls of `toolName` go through the DSH loop. */
  proxies(toolName: string): boolean {
    return this.#settled === undefined && this.#proxied.has(toolName)
  }

  /** Whether `toolUseId` is a call the DSH loop draws. */
  owns(toolUseId: string | undefined): boolean {
    return toolUseId !== undefined && this.#drawn.has(toolUseId)
  }

  /** Take one root tool call. Returns whether it is proxied: the caller then
   *  writes no Host row for it. */
  call(toolUseId: string, toolName: string, input: unknown, messageId?: string): boolean {
    const proxied = this.proxies(toolName)
    let group = this.#groups.at(-1)
    // A call of the next response: the current one has ended. A proxied call
    // after its response's step went out starts a step of its own.
    const nextResponse = group !== undefined && messageId !== undefined && group.messageId !== undefined && group.messageId !== messageId
    if (group !== undefined && (nextResponse || (proxied && group.flushed))) {
      this.#flush()
      group = undefined
    }
    if (group === undefined) {
      group = { messageId, proxied: [], all: new Set(), answered: new Map(), flushed: false }
      this.#groups.push(group)
    }
    group.all.add(toolUseId)
    if (!proxied) return false
    group.proxied.push({ id: toolUseId, name: hostToolName(toolName), arguments: callArguments(input) })
    this.#waiters.set(toolUseId, waiter())
    this.#drawn.add(toolUseId)
    return true
  }

  /** The Host log has a row for this call, written into the open DSH step.
   *  That step must not end before the call's result is in the log, or the
   *  Host cannot load the session again. Claude Code runs tools while a
   *  response still streams: an early result sends the step out, and the
   *  calls after it form a new group, which the open step does not wait for. */
  rowWritten(toolUseId: string): void {
    const step = this.#steps[0]
    const own = this.#groups.at(-1)
    if (step === undefined || own === undefined || own === step || !own.all.delete(toolUseId)) return
    step.all.add(toolUseId)
    if (own.all.size === 0) this.#groups.pop()
  }

  /** Whether the open DSH step has all its results. It ends then, and takes no
   *  new call until the next step starts. This outlasts the gate, which opens
   *  after STEP_GATE_TIMEOUT_MS. */
  get between(): boolean {
    return this.#steps[0] !== undefined && this.#complete(this.#steps[0])
  }

  /** The model response ended: its calls are all known. */
  endMessage(): void {
    this.#flush()
  }

  /** Claude's result (or a denial) for one root call. */
  result(toolUseId: string, output: unknown, isError: boolean): void {
    const at = this.#groups.findIndex(group => group.all.has(toolUseId))
    if (at < 0) return
    const group = this.#groups[at]!
    // The Host must see the calls before their results. The response can
    // still be streaming; its later calls then form a new group.
    this.#flush()
    group.answered.set(toolUseId, { text: proxyResultText(output), isError })
    if (!this.#complete(group)) return
    this.#groups.splice(at, 1)
    if (group.proxied.length === 0) return
    // Every root call of the group is answered: hand the proxies their
    // results together, so the Host starts the next step only when no row of
    // this one is still open.
    for (const call of group.proxied) this.#waiters.get(call.id)?.resolve(group.answered.get(call.id)!)
    // A later group can finish first. The open step then still waits for
    // results, which only a running pump brings.
    if (this.#steps[0] === group) this.#close()
  }

  /** The result of a proxied call, once Claude has it and every root call of
   *  its response is answered. */
  wait(toolUseId: string, signal?: AbortSignal): Promise<ProxyResult> {
    const entry = this.#waiters.get(toolUseId)
    if (entry === undefined) return Promise.resolve({ text: this.#settled ?? 'dsh-claude: no Claude Code call has this id', isError: true })
    if (signal === undefined) return entry.promise
    return new Promise<ProxyResult>((resolve, reject) => {
      const abort = (): void => {
        const error = new Error('Cancelled with the turn')
        error.name = 'AbortError'
        reject(error)
      }
      if (signal.aborted) {
        abort()
        return
      }
      signal.addEventListener('abort', abort, { once: true })
      void entry.promise.then(result => {
        signal.removeEventListener('abort', abort)
        resolve(result)
      })
    })
  }

  /** DSH committed these results. Keep only the calls still awaiting dispatch. */
  consumed(callIds: readonly string[]): void {
    for (const id of callIds) this.#waiters.delete(id)
  }

  /** What the pump waits on before it handles the next message: the next
   *  step's start, the turn's end, or STEP_GATE_TIMEOUT_MS. */
  gate(): Promise<void> | undefined {
    return this.#gate?.promise
  }

  /** The next step started: open the gate, unless that step has all its
   *  results already and ends as well. */
  release(): void {
    this.#steps.shift()
    if (this.between) this.#close()
    else this.#openGate()
  }

  #openGate(): void {
    const gate = this.#gate
    this.#gate = undefined
    gate?.open()
  }

  /** The turn is ending: every waiting proxy gets `summary` as a failure,
   *  and the gate opens. */
  settle(summary: string): void {
    if (this.#settled !== undefined) return
    this.#settled = summary
    for (const entry of this.#waiters.values()) entry.resolve({ text: summary, isError: true })
    this.#groups.length = 0
    this.#openGate()
  }

  #complete(group: CallGroup): boolean {
    return [...group.all].every(id => group.answered.has(id))
  }

  #flush(): void {
    const group = this.#groups.at(-1)
    if (group === undefined || group.flushed || group.proxied.length === 0) return
    group.flushed = true
    this.#steps.push(group)
    this.#emit([...group.proxied])
  }

  #close(): void {
    if (this.#gate !== undefined || this.#settled !== undefined) return
    let open: () => void = () => undefined
    const promise = new Promise<void>(resolve => { open = resolve })
    const timer = setTimeout(() => { this.#openGate() }, STEP_GATE_TIMEOUT_MS)
    timer.unref?.()
    this.#gate = {
      promise,
      open: () => {
        clearTimeout(timer)
        open()
      },
    }
  }
}

/** The part of a Host tool definition the proxies fill in. */
export interface ProxyToolDefinition {
  readonly name: string
  readonly description: string
  readonly parameters: Record<string, unknown>
  readonly output: {
    readonly schema: Record<string, unknown>
    render(args: unknown, value: unknown): { type: 'text'; text: string }[]
  }
  isConcurrencySafe(args: unknown): boolean
  execute(args: unknown, exec: { readonly callId: string; readonly agent?: Agent; readonly signal: AbortSignal }): Promise<unknown>
}

/** Finds the waiting result of one proxied call. */
export type ProxyResultSource = (agent: Agent, toolUseId: string, signal: AbortSignal) => Promise<ProxyResult>

/** One proxy per Host card name the native steps use. Each only returns
 *  Claude's own result; an error result throws, so the Host marks the call
 *  failed. They ask for no approval: Claude Code already decided it. */
export function proxyToolDefinitions(source: ProxyResultSource): ProxyToolDefinition[] {
  const names = [...new Set([...NATIVE_STEP_TOOLS].map(name => hostToolName(name)))]
  return names.map(name => ({
    name,
    description: PROXY_TOOL_DESCRIPTION,
    parameters: { type: 'object', additionalProperties: true },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : String(value) }],
    },
    // The proxies only wait; all of a step's calls wait together.
    isConcurrencySafe: () => true,
    async execute(_args, exec) {
      if (exec.agent === undefined) throw new Error('dsh-claude: a proxy call needs its agent')
      const result = await source(exec.agent, exec.callId, exec.signal)
      if (result.isError) throw new Error(result.text)
      return result.text
    },
  }))
}

/** Register the proxies in one agent's own scope, where they shadow the
 *  Host's tools of the same name for that agent only. Returns the disposer. */
export function registerProxyTools(agent: Agent, source: ProxyResultSource): () => void {
  const tools = (agent.ctx as unknown as { tools?: { include(registry: unknown): () => void } }).tools
  if (tools === undefined) return () => undefined
  // Hidden from the steps of another provider, whose own bash/read/edit then
  // resolve (claude-only-tools.ts).
  const proxies = new ClaudeOnlyToolRegistry<ProxyToolDefinition>()
  for (const tool of proxyToolDefinitions(source)) proxies.register(tool)
  return tools.include(proxies)
}
