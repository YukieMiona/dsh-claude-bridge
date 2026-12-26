import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClaudeProjectionStore, type ClaudeCarrierDocument } from '../src/client/projection.ts'
import { CLAUDE_ACTIVITY_EVENT, CLAUDE_HISTORY_PATH } from '../src/constants.ts'
import type { ClaudeActivityEvent } from '../src/events.ts'
import { registerClaudeProjectionRoute } from '../src/projection-routes.ts'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'

/**
 * The page against the real routes and a real sidecar: whatever happens to
 * the connection, the page must end with the rows the Host holds.
 */

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>
type Row = Omit<ClaudeActivityEvent, 'turn'>

const SESSION = 'session-a'
/** Where a background Agent's rows go in a step that is over. */
const LATE = 1_000_000

let root: string
let sidecar: ClaudeSidecarRepository
let routes: Record<string, Handler>
/** Each request the page made: its URL, and how many characters came back. */
let requests: { url: string; received: number }[]
/** Lines of each carrier, newest carrier last. */
let carriers: { type: string; [key: string]: unknown }[][]
/** Answers instead of the Host, for the next history requests. */
let failures: number
let stores: ClaudeProjectionStore[]
/** Carriers the Host holds open now. */
let open: number
/** Runs as a carrier request reaches the Host. */
let onCarrier: () => void

vi.setConfig({ testTimeout: 15_000 })

/** Start a Host on the stored sessions; a second call is its restart. */
function startHost(): void {
  sidecar = new ClaudeSidecarRepository({ root })
  routes = {}
  const ctx = {
    effect: (register: () => unknown) => {
      const route = register() as { kind: string; handler: Handler }
      routes[route.kind] = route.handler
    },
    logger: { info: () => {}, warn: () => {} },
    webServer: { register: (route: unknown) => route },
  } as unknown as Context
  registerClaudeProjectionRoute(ctx, sidecar, () => true)
}

const request = (url: string): IncomingMessage => ({
  method: 'GET', url, headers: { host: 'localhost:1' }, on() { return this }, socket: { remoteAddress: '::1' }, complete: true,
}) as unknown as IncomingMessage

/** Serve one `fetch` of the page from the plugin's own route handlers. */
async function serve(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input)
  const entry = { url, received: 0 }
  requests.push(entry)
  const history = url.startsWith(CLAUDE_HISTORY_PATH)
  if (history && failures > 0) {
    failures -= 1
    throw new TypeError('network error')
  }
  const lines: { type: string }[] = []
  if (!history) carriers.push(lines)
  const closers: (() => void)[] = []
  let status = 200
  return await new Promise<Response>(resolve => {
    let controller!: ReadableStreamDefaultController<Uint8Array>
    const stream = new ReadableStream<Uint8Array>({ start(value) { controller = value } })
    const encoder = new TextEncoder()
    const send = (chunk: string): void => {
      entry.received += chunk.length
      if (!history) for (const line of chunk.split('\n')) if (line !== '') lines.push(JSON.parse(line) as { type: string })
      try { controller.enqueue(encoder.encode(chunk)) } catch { /* the page is gone */ }
    }
    const res = {
      headersSent: false,
      writableEnded: false,
      on(event: string, listener: () => void) { if (event === 'close') closers.push(listener); return this },
      flushHeaders() {},
      writeHead(value: number) { status = value; this.headersSent = true; resolve(new Response(stream, { status })); return this },
      write(chunk: string) { send(chunk); return true },
      end(chunk?: string) {
        if (chunk !== undefined) send(chunk)
        this.writableEnded = true
        try { controller.close() } catch { /* already closed */ }
      },
    }
    init?.signal?.addEventListener('abort', () => { for (const close of closers) close() }, { once: true })
    void routes[history ? 'exact' : 'prefix']!(request(url), res as unknown as ServerResponse)
  })
}

/** A page with one session open, that a test can hide and show. */
function openPage() {
  let changed = (): void => {}
  const page = {
    hidden: false,
    addEventListener: (_type: 'visibilitychange', listener: () => void) => { changed = listener },
  }
  const store = new ClaudeProjectionStore({ settleMs: 0, retryDelayMs: 5, hiddenGraceMs: 0, document: page as ClaudeCarrierDocument })
  stores.push(store)
  const source = store.source(SESSION)
  source.subscribe(() => {})
  const rows = () => source.getSnapshot().activities
  return {
    source,
    turns: () => [...new Set(rows().map(row => row.turn))],
    text: (turn: number) => rows().filter(row => row.turn === turn && row.kind === 'text').map(row => row.text).join(''),
    /** Rows as `turn:step:ordinal=text`, to compare with the Host's. */
    held: () => rows().map(identity),
    /** Hide the page until it has let its carrier go. */
    hide: async () => {
      page.hidden = true
      changed()
      await vi.waitFor(() => { expect(open).toBe(0) }, { timeout: 2_000 })
    },
    show: () => {
      page.hidden = false
      changed()
    },
  }
}
const identity = (row: ClaudeActivityEvent): string => `${row.turn}:${row.step}:${row.ordinal}=${row.text ?? row.toolUseId ?? row.title ?? ''}`
const hostRows = async (): Promise<string[]> => (await sidecar.read(SESSION)).activities.map(identity)

/** Turns that ended before the page opened, 121 rows each. */
async function pastTurns(from: number, to: number): Promise<void> {
  const rows: ClaudeActivityEvent[] = []
  for (let turn = from; turn <= to; turn += 1) {
    for (let call = 0; call < 60; call += 1) {
      rows.push({ turn, step: 1, ordinal: call * 2, kind: 'tool-call', phase: 'started', toolUseId: `call-${turn}-${call}`, toolName: 'Bash', detail: '{"command":"true"}' })
      rows.push({ turn, step: 1, ordinal: call * 2 + 1, kind: 'tool-result', phase: 'completed', toolUseId: `call-${turn}-${call}`, detail: 'ok' })
    }
    rows.push({ turn, step: 1, ordinal: 200, kind: 'text', phase: 'updated', text: `Answer ${turn}.` })
  }
  await sidecar.importLegacy(SESSION, rows.map((data, seq) => ({ type: CLAUDE_ACTIVITY_EVENT, data, seq, time: 1 })) as never)
}

/** One turn as the supervisor writes it, row by row. */
async function runTurn(turn: number): Promise<void> {
  const row = async (value: Row): Promise<void> => { await sidecar.appendActivity(SESSION, { turn, ...value }) }
  await row({ step: 1, ordinal: 0, kind: 'status', phase: 'started', title: 'Turn' })
  await row({ step: 1, ordinal: 1, kind: 'tool-call', phase: 'started', toolUseId: `call-${turn}`, toolName: 'Bash', detail: '{"command":"true"}' })
  await row({ step: 1, ordinal: 2, kind: 'tool-result', phase: 'completed', toolUseId: `call-${turn}`, detail: 'ok' })
  sidecar.appendTranscriptText(SESSION, { turn, step: 1, ordinal: 3, text: `Answer ${turn}.` })
  await sidecar.flushTranscriptText(SESSION)
}

/** A background Agent's call, filed in the step that started the Agent. */
async function fileLate(turn: number, index: number): Promise<void> {
  await sidecar.appendActivity(SESSION, {
    turn, step: 1, ordinal: LATE + index, kind: 'subagent', phase: 'started', toolUseId: `late-${turn}-${index}`, parentToolUseId: `call-${turn}-0`, toolName: 'Bash',
  })
}

const historyRequests = (): string[] => requests.filter(item => item.url.startsWith(CLAUDE_HISTORY_PATH)).map(item => item.url)
/** Wait until the page shows exactly the Host's rows. */
async function inStep(page: ReturnType<typeof openPage>): Promise<void> {
  await vi.waitFor(async () => { expect(page.held()).toEqual(await hostRows()) }, { timeout: 4_000 })
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'dsh-claude-gaps-'))
  requests = []
  carriers = []
  failures = 0
  stores = []
  open = 0
  onCarrier = () => {}
  startHost()
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const carrier = !String(input).startsWith(CLAUDE_HISTORY_PATH)
    if (carrier) {
      open += 1
      init?.signal?.addEventListener('abort', () => { open -= 1 }, { once: true })
      onCarrier()
    }
    return await serve(input, init)
  })
})

afterEach(async () => {
  for (const store of stores) store.dispose()
  vi.unstubAllGlobals()
  await sidecar.close()
  await rm(root, { recursive: true, force: true })
})

describe('a page that comes back', () => {
  it('shows each turn and the whole answer of a session that went on while the page was hidden', async () => {
    await pastTurns(1, 8)
    const page = openPage()
    await inStep(page)
    sidecar.appendTranscriptText(SESSION, { turn: 9, step: 1, ordinal: 0, text: 'The first half. ' })
    await vi.waitFor(() => { expect(page.text(9)).toBe('The first half. ') })
    await page.hide()

    sidecar.appendTranscriptText(SESSION, { turn: 9, step: 1, ordinal: 0, text: 'The first half. The second half.' })
    await sidecar.flushTranscriptText(SESSION)
    for (let turn = 10; turn <= 16; turn += 1) await runTurn(turn)
    const before = historyRequests().length
    page.show()

    await vi.waitFor(() => {
      expect(page.turns()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
      expect(page.text(9)).toBe('The first half. The second half.')
    }, { timeout: 4_000 })
    await inStep(page)
    // Only the turns of the gap travel again.
    expect(historyRequests()).toHaveLength(before + 1)
  })

  it('shows the rows that a background Agent filed into an older turn while the page was hidden', async () => {
    await pastTurns(1, 8)
    await fileLate(2, 0)
    const page = openPage()
    await inStep(page)
    await fileLate(2, 1)
    await inStep(page)
    await page.hide()

    await fileLate(2, 2)
    const before = historyRequests().length
    page.show()
    await inStep(page)
    // One turn changed, so one turn travels.
    expect(historyRequests()).toHaveLength(before + 1)

    // In step again: the next return restates nothing.
    await page.hide()
    page.show()
    await vi.waitFor(() => { expect(carriers.at(-1)?.[0]?.type).toBe('resume') })
    expect(historyRequests()).toHaveLength(before + 1)
  })

  it.each([['', false], [', also after a restart of the Host', true]])('drops the turns that a rewind took back while the page was hidden%s', async (_name, restart) => {
    await pastTurns(1, 9)
    const page = openPage()
    await inStep(page)
    await page.hide()
    await sidecar.writeRewind(SESSION, { ranges: [{ start: 10, end: 20 }], anchors: [], snapshots: [] }, 6)
    for (let turn = 10; turn <= 14; turn += 1) await runTurn(turn)
    if (restart) {
      await sidecar.close()
      startHost()
    }
    page.show()
    await vi.waitFor(() => { expect(page.turns()).toEqual([1, 2, 3, 4, 5, 10, 11, 12, 13, 14]) }, { timeout: 4_000 })
    await inStep(page)
  })

  it('shows what was written before a restart of the Host', async () => {
    await pastTurns(1, 8)
    const page = openPage()
    await inStep(page)
    sidecar.appendTranscriptText(SESSION, { turn: 9, step: 1, ordinal: 0, text: 'The first half. ' })
    await vi.waitFor(() => { expect(page.text(9)).toBe('The first half. ') })
    await page.hide()

    sidecar.appendTranscriptText(SESSION, { turn: 9, step: 1, ordinal: 0, text: 'The first half. The second half.' })
    await sidecar.flushTranscriptText(SESSION)
    await fileLate(3, 0)
    for (let turn = 10; turn <= 14; turn += 1) await runTurn(turn)
    // Kept for a later rewind: it takes no turn back.
    await sidecar.recordRewindAnchor(SESSION, 14, 'anchor')
    await sidecar.close()
    startHost()
    const before = historyRequests().length
    page.show()
    await inStep(page)
    // The gap and the turn with the late row, not the whole history.
    expect(historyRequests()).toHaveLength(before + 2)
  })
})

describe('a session that another Host writes to', () => {
  it('shows the rows of both to a page that comes back', async () => {
    await pastTurns(1, 8)
    const page = openPage()
    await inStep(page)
    await page.hide()
    const other = new ClaudeSidecarRepository({ root })
    await other.appendActivity(SESSION, { turn: 9, step: 1, ordinal: 0, kind: 'status', phase: 'completed', title: 'From the other Host' })
    await other.close()
    // This Host notices with its next write, and reads the session again.
    await expect(fileLate(8, 0)).rejects.toThrow('changed outside this repository')
    page.show()
    await inStep(page)
    expect(page.turns()).toContain(9)
  })
})

describe('a history request that fails', () => {
  it('is made again without a reconnect', async () => {
    await pastTurns(1, 8)
    failures = 1
    const page = openPage()
    await inStep(page)
    expect(carriers).toHaveLength(1)
  })

  it('is made again when the page comes back to an unchanged session', async () => {
    await pastTurns(1, 8)
    failures = 1
    const page = openPage()
    await vi.waitFor(() => { expect(page.turns()).toEqual([5, 6, 7, 8]) })
    await page.hide()
    const started = Date.now()
    page.show()
    await inStep(page)
    expect(carriers.at(-1)?.[0]?.type).toBe('resume')
    // It does not wait for the retry of the failed request.
    expect(Date.now() - started).toBeLessThan(1_500)
  })
})

describe('text that arrives while the snapshot is read', () => {
  it('is on the page once the count includes it', async () => {
    await pastTurns(1, 1)
    let text = ''
    const say = (): void => {
      text += 'x'
      sidecar.appendTranscriptText(SESSION, { turn: 2, step: 1, ordinal: 0, text })
    }
    say()
    // One delta in each microtask turn, across the whole read of the snapshot.
    onCarrier = () => { void (async () => { for (let count = 0; count < 100; count += 1) { say(); await Promise.resolve() } })() }
    const page = openPage()
    await vi.waitFor(() => { expect(text).toHaveLength(101) })
    await sidecar.flushTranscriptText(SESSION)
    sidecar.checkpoint(SESSION)
    await vi.waitFor(() => { expect(page.text(2)).toHaveLength(text.length) }, { timeout: 3_000 })
    expect(carriers).toHaveLength(1)
  })
})
