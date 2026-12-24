import { createServer, type IncomingHttpHeaders, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CLAUDE_PHONE_NOTICE_PATH, CLAUDE_PHONE_NOTICE_TEST_PATH } from '../src/constants.ts'
import { createPermissionBridge, resetApprovalShapeForTest } from '../src/permission.ts'
import {
  mountPhoneNotices, PhoneNotifier, PhoneNoticeStore, sendPhoneNotice, type PhoneNoticeConfig,
} from '../src/phone-notices.ts'
import { registerClaudePhoneNoticeRoutes } from '../src/phone-notices-routes.ts'

const SECRET = 'topic-s3cret'
const ORIGIN = 'https://dsh.example'
const PRIVATE = ['PROMPT-TEXT', 'ANSWER-TEXT', 'rm -rf /srv/data', '/home/u/file.ts', 'QUESTION-TEXT']

interface Received { path: string; headers: IncomingHttpHeaders; body: string }

let dir: string
let server: Server
let base: string
let received: Received[]
/** How the receiver answers. */
let answer: (res: ServerResponse) => void
const cleanups: (() => void)[] = []

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'phone-notices-'))
  received = []
  answer = res => { res.writeHead(200).end('ok') }
  server = createServer((req, res) => {
    let body = ''
    req.on('data', chunk => { body += String(chunk) })
    req.on('end', () => {
      received.push({ path: req.url ?? '', headers: req.headers, body })
      answer(res)
    })
  })
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve) })
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`
})

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  server.closeAllConnections()
  await new Promise<void>(resolve => { server.close(() => { resolve() }) })
  await rm(dir, { recursive: true, force: true })
})

const config = (extra: Partial<PhoneNoticeConfig> = {}): PhoneNoticeConfig =>
  ({ url: `${base}/${SECRET}`, origin: ORIGIN, language: 'en', delayMs: 0, withTitle: true, ...extra })

function session(id: string, origin?: string) {
  return {
    id,
    header: { ...(origin === undefined ? {} : { origin }) },
    snapshotEvents: () => [
      { type: 'user/message', data: { content: [{ type: 'text', text: PRIVATE[0] }] } },
      { type: 'session/title', data: { title: 'Old title' } },
      { type: 'session/title', data: { title: 'T'.repeat(200) } },
    ],
  }
}

/** The plugin's listeners on a real cordis context, as the Host calls them. */
function host(store: Pick<PhoneNoticeStore, 'read'>, before: (ctx: Context) => void = () => {}) {
  const ctx = new Context()
  before(ctx)
  const warnings: string[] = []
  const notifier = new PhoneNotifier({ store, warn: message => { warnings.push(message) } })
  cleanups.push(mountPhoneNotices(ctx, { notifier, ownsSession: id => id.startsWith('claude') }))
  const emit = (target: ReturnType<typeof session>, type: string, data: unknown = {}): void => {
    (ctx as unknown as { emit: (name: string, ...args: unknown[]) => void }).emit('session/event', target, { type, data })
  }
  const end = (target: ReturnType<typeof session>, kind: string): void => {
    emit(target, 'turn/end', { turn: 1, reason: { kind, error: { message: PRIVATE[1] } } })
  }
  const ask = (target: ReturnType<typeof session>, request: Record<string, unknown>, page: () => Promise<unknown>, signal?: AbortSignal) =>
    (ctx as unknown as { waterfall: (name: string, ...args: unknown[]) => Promise<unknown> }).waterfall(
      'user-questions/request',
      { agent: { id: target.id, session: target }, questions: [{ id: 'q', question: PRIVATE[4], options: [] }], ...request, ...(signal === undefined ? {} : { signal }) },
      page,
    )
  return { ctx, notifier, warnings, emit, end, ask }
}

const bodies = (): Record<string, unknown>[] => received.map(item => JSON.parse(item.body) as Record<string, unknown>)
const arrived = (count: number) => vi.waitFor(() => { expect(received).toHaveLength(count) })
const quiet = () => new Promise(resolve => { setTimeout(resolve, 150) })
const pending = () => new Promise<never>(() => {})

describe('phone notices', () => {
  it('sends nothing until an address is saved', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const { emit, end, ask } = host(new PhoneNoticeStore(join(dir, 'none.json')))
    end(session('claude-1'), 'completed')
    emit(session('claude-2'), 'approval/asked', { id: 'a', toolName: 'Bash' })
    void ask(session('claude-3'), {}, pending)
    await quiet()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sends one body for each of the four events, with nothing private in it', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { emit, end, ask } = host(store)
    end(session('claude-done'), 'completed')
    end(session('claude-broke'), 'error')
    emit(session('claude-tool'), 'approval/asked', { id: 'a', toolName: 'Bash', reason: `${PRIVATE[2]} in ${PRIVATE[3]}` })
    void ask(session('claude-ask'), {}, pending)
    await arrived(4)
    const bySession = Object.fromEntries(bodies().map(body => [body.session, body]))
    const common = { source: 'dsh-claude-link', title: 'T'.repeat(120), url: ORIGIN, at: expect.any(Number) }
    expect(bySession['claude-done']).toEqual({ ...common, session: 'claude-done', event: 'finished', message: 'Claude finished its turn.' })
    expect(bySession['claude-broke']).toEqual({ ...common, session: 'claude-broke', event: 'failed', message: 'The Claude turn failed.' })
    expect(bySession['claude-tool']).toEqual({ ...common, session: 'claude-tool', event: 'permission', tool: 'Bash', message: 'Claude is waiting for your permission.' })
    expect(bySession['claude-ask']).toEqual({ ...common, session: 'claude-ask', event: 'question', message: 'Claude is waiting for your answer.' })
    expect(received[0]!.headers.click).toBe(ORIGIN)
    for (const item of received) for (const text of PRIVATE) expect(item.body).not.toContain(text)
  })

  it('leaves the session title out until the person asks for it', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    const { withTitle: _absent, ...saved } = config()
    await writeFile(join(dir, 'n.json'), JSON.stringify(saved))
    const { end } = host(store)
    end(session('claude-done'), 'completed')
    await arrived(1)
    expect(bodies()[0]).toMatchObject({ event: 'finished', title: 'Claude' })
  })

  it('calls a plan review a question and writes Chinese for a Chinese page', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config({ language: 'zh' }))
    const { emit } = host(store)
    emit(session('claude-plan'), 'approval/asked', { id: 'p', toolName: 'ExitPlanMode' })
    await arrived(1)
    expect(bodies()[0]).toMatchObject({ event: 'question', message: 'Claude 在等你回答。' })
    expect(bodies()[0]).not.toHaveProperty('tool')
  })

  it('names the tool of a permission asked as a question with lasting answers', async () => {
    resetApprovalShapeForTest()
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { ctx } = host(store)
    const target = session('claude-always')
    const agent = { id: target.id, session: { ...target, append: () => {} } }
    const canUseTool = createPermissionBridge(
      { request: vi.fn() },
      () => ({ agent: agent as never, cursor: {} as never, appendActivity: async () => {} }),
      undefined,
      undefined,
      { ask: request => (ctx as unknown as { waterfall: (...args: unknown[]) => Promise<never> }).waterfall('user-questions/request', request, pending) },
    )
    void canUseTool('Bash', { command: PRIVATE[2] }, {
      signal: new AbortController().signal, toolUseID: 't',
      suggestions: [{ type: 'addRules', behavior: 'allow', destination: 'session', rules: [{ toolName: 'Bash' }] }],
    } as never)
    await arrived(1)
    expect(bodies()[0]).toMatchObject({ event: 'permission', tool: 'Bash' })
    expect(received[0]!.body).not.toContain(PRIVATE[2])
  })

  it('drops the notice when an answer, or a new message after a turn, comes inside the wait', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null))
    const { ctx, emit, end, ask } = host({ read: async () => config({ delayMs: 60_000 }) })
    emit(session('claude-a'), 'approval/asked', { id: 'a', toolName: 'Bash' })
    await ask(session('claude-b'), {}, async () => ({ answers: [] }))
    const stop = new AbortController()
    void ask(session('claude-c'), {}, pending, stop.signal)
    end(session('claude-d'), 'completed')
    end(session('claude-e'), 'completed')
    await vi.advanceTimersByTimeAsync(30_000)
    emit(session('claude-a'), 'approval/decided', { id: 'a', outcome: 'allowed-once' })
    stop.abort()
    emit(session('claude-d'), 'turn/start', { turn: 2 })
    ;(ctx as unknown as { emit: (name: string, payload: unknown) => void })
      .emit('agent/inbox/inserted', { agent: { id: 'claude-e' }, message: { source: { kind: 'user' } } })
    await vi.advanceTimersByTimeAsync(600_000)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('keeps one waiting notice per session, and an old answer leaves the new one', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null))
    const { emit } = host({ read: async () => config({ delayMs: 60_000 }) })
    emit(session('claude-a'), 'approval/asked', { id: '1', toolName: 'Bash' })
    emit(session('claude-a'), 'approval/asked', { id: '2', toolName: 'Edit' })
    emit(session('claude-a'), 'approval/decided', { id: '1' })
    await vi.advanceTimersByTimeAsync(59_999)
    expect(fetchSpy).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String(fetchSpy.mock.calls[0]![1]!.body)).toContain('"tool":"Edit"')
  })

  it('goes back to the ask before, when the newer one is answered first', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null))
    const { ctx, emit } = host({ read: async () => config({ delayMs: 60_000 }) })
    emit(session('claude-a'), 'approval/asked', { id: '1', toolName: 'Bash' })
    await vi.advanceTimersByTimeAsync(20_000)
    emit(session('claude-a'), 'approval/asked', { id: '2', toolName: 'Edit' })
    await vi.advanceTimersByTimeAsync(20_000)
    emit(session('claude-a'), 'approval/decided', { id: '2' })
    // A message, for example one that was scheduled, answers no ask.
    ;(ctx as unknown as { emit: (name: string, payload: unknown) => void })
      .emit('agent/inbox/inserted', { agent: { id: 'claude-a' }, message: { source: { kind: 'user' } } })
    await vi.advanceTimersByTimeAsync(19_999)
    expect(fetchSpy).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(String(fetchSpy.mock.calls[0]![1]!.body)).toContain('"tool":"Bash"')
  })

  it('sends nothing when the address is deleted during the wait', async () => {
    vi.useFakeTimers()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null))
    let saved: PhoneNoticeConfig | undefined = config({ delayMs: 60_000 })
    const { end } = host({ read: async () => saved })
    end(session('claude-a'), 'completed')
    await vi.advanceTimersByTimeAsync(30_000)
    saved = undefined
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('sees a question that a listener from before the plugin answers', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { ask } = host(store, ctx => {
      (ctx as unknown as { on: (name: string, listener: () => Promise<never>) => void }).on('user-questions/request', pending)
    })
    void ask(session('claude-a'), {}, pending)
    await arrived(1)
  })

  it('sends nothing for a turn the person stopped', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { end } = host(store)
    end(session('claude-1'), 'aborted')
    end(session('claude-2'), 'interrupted')
    await quiet()
    expect(received).toHaveLength(0)
  })

  it('sends nothing for a subagent turn or another plugin session, but sends a subagent permission', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { emit, end, ask } = host(store)
    end(session('claude-child', 'subagent'), 'completed')
    end(session('other-1'), 'completed')
    emit(session('other-2'), 'approval/asked', { id: 'a', toolName: 'Bash' })
    void ask(session('other-3'), {}, pending)
    await quiet()
    expect(received).toHaveLength(0)
    emit(session('claude-child', 'subagent'), 'approval/asked', { id: 'b', toolName: 'Bash' })
    await arrived(1)
  })

  it.each([
    ['answers 500', (res: ServerResponse) => { res.writeHead(500).end() }, 'HTTP 500'],
    ['redirects', (res: ServerResponse) => { res.writeHead(302, { location: '/elsewhere' }).end() }, 'HTTP 302'],
  ])('leaves the turn alone when the receiver %s, and warns without the address', async (_name, reply, detail) => {
    answer = reply
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { end, warnings, ask } = host(store)
    end(session('claude-1'), 'completed')
    await vi.waitFor(() => { expect(warnings).toEqual([`dsh-claude: phone notice not sent: ${detail}`]) })
    // One try, and the redirect is not followed.
    expect(received.map(item => item.path)).toEqual([`/${SECRET}`])
    await expect(ask(session('claude-2'), {}, async () => 'answered')).resolves.toBe('answered')
  })

  it('gives a receiver that hangs no hold on the turn, and reports a timeout', async () => {
    answer = () => {}
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    await store.write(config())
    const { end, ask } = host(store)
    end(session('claude-1'), 'completed')
    await arrived(1)
    await expect(ask(session('claude-2'), {}, async () => 'answered')).resolves.toBe('answered')
    await expect(sendPhoneNotice(config(), { sessionId: '', event: 'test', title: () => undefined }, 1, 50))
      .resolves.toEqual({ ok: false, detail: 'timeout' })
  })

  it('never repeats the address from a fetch error', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError(`cannot reach ${base}/${SECRET}`, { cause: { code: `bad ${SECRET}` } }))
    await expect(sendPhoneNotice(config(), { sessionId: 's', event: 'finished', title: () => 't' }, 1))
      .resolves.toEqual({ ok: false, detail: 'unreachable' })
  })
})

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

function routes(store: PhoneNoticeStore) {
  const handlers = new Map<string, Handler>()
  const logged: string[] = []
  registerClaudePhoneNoticeRoutes({
    effect: (register: () => unknown) => { register() },
    webServer: { register: (route: { path: string; handler: Handler }) => { handlers.set(route.path, route.handler) } },
    logger: { warn: (message: string) => { logged.push(message) } },
  } as never, store)
  const call = async (method: string, body?: unknown, path = CLAUDE_PHONE_NOTICE_PATH) => {
    const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)
    const stream = Readable.from([Buffer.from(text)])
    const req = {
      method, url: path, headers: { host: 'localhost:1', 'content-length': String(Buffer.byteLength(text)) },
      socket: { remoteAddress: '::1' }, on() { return this }, [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator](),
    } as unknown as IncomingMessage
    const out = { status: 0, text: '' }
    const res = {
      writableEnded: false, headersSent: false, on() { return this },
      writeHead(status: number) { out.status = status; return this },
      end(chunk?: string) { out.text += chunk ?? ''; this.writableEnded = true },
    } as unknown as ServerResponse
    await handlers.get(path)!(req, res)
    return { status: out.status, text: out.text, value: JSON.parse(out.text) as Record<string, unknown> }
  }
  return { call, logged }
}

describe('phone notice routes', () => {
  it('saves to an owner-only file, answers the host only, tests and deletes', async () => {
    const file = join(dir, 'sub', 'phone-notices.json')
    const store = new PhoneNoticeStore(file)
    const { call, logged } = routes(store)
    expect((await call('GET')).value).toEqual({ configured: false, delayMs: 60_000, withTitle: false })
    const saved = await call('POST', { url: `${base}/${SECRET}`, origin: `${ORIGIN}/page?x=1`, language: 'zh' })
    expect(saved.value).toEqual({ configured: true, host: '127.0.0.1', delayMs: 60_000, withTitle: false })
    expect((await stat(file)).mode & 0o777).toBe(0o600)
    expect(JSON.parse(await readFile(file, 'utf8'))).toMatchObject({ origin: ORIGIN, language: 'zh' })
    const patched = await call('PATCH', { delayMs: 30_000 })
    expect(patched.value).toMatchObject({ delayMs: 30_000 })
    expect((await call('PATCH', { withTitle: true })).value).toMatchObject({ delayMs: 30_000, withTitle: true })
    expect((await call('PATCH', { withTitle: 'yes' })).status).toBe(400)
    answer = res => { res.writeHead(404).end() }
    const tested = await call('POST', undefined, CLAUDE_PHONE_NOTICE_TEST_PATH)
    expect(tested.value).toEqual({ ok: false, detail: 'HTTP 404' })
    expect(bodies()[0]).toMatchObject({ event: 'test', url: ORIGIN })
    for (const reply of [saved, patched, tested, await call('GET')]) expect(reply.text).not.toContain(SECRET)
    expect((await call('DELETE')).value).toEqual({ configured: false, delayMs: 60_000, withTitle: false })
    await expect(store.read()).resolves.toBeUndefined()
    expect(logged.join()).not.toContain(SECRET)
  })

  it('leaves a deleted address deleted when another choice changes at the same time', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    const { call } = routes(store)
    await store.write(config())
    await Promise.all([call('PATCH', { delayMs: 0 }), call('DELETE')])
    await expect(store.read()).resolves.toBeUndefined()
    await store.write(config())
    const [, late] = await Promise.all([call('DELETE'), call('PATCH', { delayMs: 0 })])
    expect(late.status).toBe(400)
    await expect(store.read()).resolves.toBeUndefined()
  })

  it('refuses another scheme, a long address and a password, without repeating them', async () => {
    const store = new PhoneNoticeStore(join(dir, 'n.json'))
    const { call } = routes(store)
    for (const [url, error] of [
      [`ftp://host/${SECRET}`, 'bad-url'],
      [`file:///${SECRET}`, 'bad-url'],
      [`https://u:${SECRET}@host/x`, 'bad-url'],
      [`https://host/${SECRET}${'a'.repeat(2_000)}`, 'long-url'],
    ]) {
      const reply = await call('POST', { url, origin: ORIGIN, language: 'en' })
      expect([reply.status, reply.value]).toEqual([400, { error }])
    }
    const broken = await call('POST', `{"url":"${base}/${SECRET}`)
    expect([broken.status, broken.text.includes(SECRET)]).toEqual([400, false])
    await expect(store.read()).resolves.toBeUndefined()
    await writeFile(join(dir, 'n.json'), `{"url":"${base}/${SECRET}`)
    expect((await call('GET')).text).not.toContain(SECRET)
  })

  it('answers a fixed code when the file cannot be written', async () => {
    await writeFile(join(dir, 'taken'), '')
    const { call } = routes(new PhoneNoticeStore(join(dir, 'taken', 'n.json')))
    const reply = await call('POST', { url: `${base}/${SECRET}`, origin: ORIGIN, language: 'en' })
    expect([reply.status, reply.value]).toEqual([500, { error: 'phone-notice-unavailable' }])
  })
})
