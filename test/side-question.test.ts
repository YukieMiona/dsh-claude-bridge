import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, vi } from 'vitest'
import { CLAUDE_SIDE_QUESTION_PATH } from '../src/constants.ts'
import { registerSideQuestionRoute, SIDE_QUESTION_MAX_CHARS, SideQuestionStore } from '../src/side-question.ts'

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

function context(): Context & { handler: Handler } {
  const target = { handler: async () => {} } as { handler: Handler }
  return Object.assign(target, {
    effect: (register: () => unknown) => {
      const route = register() as { handler: Handler }
      target.handler = route.handler
    },
    webServer: {
      register: (route: { kind: string; path: string; handler: Handler }) => {
        expect(route).toMatchObject({ kind: 'exact', path: CLAUDE_SIDE_QUESTION_PATH })
        return route
      },
    },
  }) as unknown as Context & { handler: Handler }
}

function request(body: unknown): IncomingMessage {
  const text = typeof body === 'string' ? body : JSON.stringify(body)
  const stream = Readable.from([Buffer.from(text)])
  return {
    method: 'POST',
    headers: { host: 'localhost:56454', 'content-length': String(Buffer.byteLength(text)) },
    socket: { remoteAddress: '::1' },
    on() { return this },
    [Symbol.asyncIterator]: () => stream[Symbol.asyncIterator](),
  } as unknown as IncomingMessage
}

function response(): ServerResponse & { statusCode: number; body: string } {
  return {
    statusCode: 0,
    body: '',
    headersSent: false,
    writableEnded: false,
    on() { return this },
    flushHeaders() {},
    write(chunk: string) { this.body += chunk; return true },
    writeHead(status: number) { this.statusCode = status; this.headersSent = true; return this },
    end(body?: string) { this.writableEnded = true; if (body !== undefined) this.body += body },
  } as unknown as ServerResponse & { statusCode: number; body: string }
}

async function post(handler: Handler, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const res = response()
  await handler(request(body), res)
  return { status: res.statusCode, body: JSON.parse(res.body) as Record<string, unknown> }
}

const settled = () => new Promise(resolve => setTimeout(resolve, 0))

/** Every question waits until the test answers it. */
function held() {
  const open: { sessionId: string; question: string; signal: AbortSignal; answer: (text: string | undefined) => void; fail: (error: Error) => void }[] = []
  const store = new SideQuestionStore((sessionId, question, signal) => new Promise((resolve, reject) => {
    open.push({ sessionId, question, signal, answer: resolve, fail: reject })
  }))
  const changed = vi.fn()
  store.subscribe(changed)
  return { open, store, changed }
}

describe('the side question of a session', () => {
  it('shows the question at once and the answer when it is there', async () => {
    const { open, store, changed } = held()
    store.ask('one', 'which port?')
    expect(store.get('one')).toEqual({ question: 'which port?' })
    expect(store.get('two')).toBeUndefined()
    open[0]!.answer('3080')
    await settled()
    expect(store.get('one')).toEqual({ question: 'which port?', answer: '3080' })
    expect(changed.mock.calls).toEqual([['one'], ['one']])
  })

  it('waits in many sessions at once', async () => {
    const { open, store } = held()
    for (const id of ['one', 'two', 'three', 'four']) store.ask(id, `from ${id}`)
    expect(open.some(item => item.signal.aborted)).toBe(false)
    open[0]!.answer('done')
    await settled()
    expect(store.get('one')).toMatchObject({ answer: 'done' })
  })

  it('drops the old question for a new one, and for a close', async () => {
    const { open, store, changed } = held()
    store.ask('one', 'first')
    store.ask('one', 'second')
    expect(open[0]!.signal.aborted).toBe(true)
    open[0]!.fail(new Error('late'))
    await settled()
    expect(store.get('one')).toEqual({ question: 'second' })
    store.close('one')
    expect(open[1]!.signal.aborted).toBe(true)
    open[1]!.answer('late')
    await settled()
    expect(store.get('one')).toBeUndefined()
    expect(changed).toHaveBeenCalledTimes(3)
  })

  it('says why there is no answer, without a secret', async () => {
    const { open, store } = held()
    store.ask('one', 'why?')
    open[0]!.fail(new Error(`request with ${['sk', 'ant', 'api03', 'abcdefghijklmnopqrstuvwxyz'].join('-')} failed`))
    store.ask('two', 'why?')
    open[1]!.answer(undefined)
    await settled()
    expect(store.get('one')?.error).toContain('failed')
    expect(store.get('one')?.error).not.toContain('abcdefghijklmnop')
    expect(store.get('two')).toEqual({ question: 'why?', error: 'Claude Code gave no answer.' })
  })
})

describe('the route of the side question', () => {
  function mounted() {
    const store = { ask: vi.fn(), close: vi.fn() }
    const ctx = context()
    registerSideQuestionRoute(ctx, store, id => id === 'owned')
    return { store, send: (body: unknown) => post(ctx.handler, body) }
  }

  it('asks with a question and closes without one', async () => {
    const { store, send } = mounted()
    expect((await send({ sessionId: 'owned', question: ' which port? ' })).status).toBe(200)
    expect(store.ask).toHaveBeenCalledWith('owned', 'which port?')
    expect((await send({ sessionId: 'owned' })).status).toBe(200)
    expect(store.close).toHaveBeenCalledWith('owned')
  })

  it.each([
    [{ sessionId: 'other', question: 'x' }, 409],
    [{ question: 'x' }, 400],
    [{ sessionId: 'owned', question: '  ' }, 400],
    [{ sessionId: 'owned', question: 7 }, 400],
    [{ sessionId: 'owned', question: 'x'.repeat(SIDE_QUESTION_MAX_CHARS + 1) }, 413],
    [null, 400],
  ])('refuses %j', async (body, status) => {
    const { store, send } = mounted()
    expect((await send(body)).status).toBe(status)
    expect(store.ask).not.toHaveBeenCalled()
    expect(store.close).not.toHaveBeenCalled()
  })
})
