import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { CLAUDE_WARM_PATH } from '../src/constants.ts'
import { registerClaudeWarmRoute } from '../src/warm-start-routes.ts'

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
        expect(route).toMatchObject({ kind: 'exact', path: CLAUDE_WARM_PATH })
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

describe('POST warm', () => {
  function route(warm: (sessionId: string) => Promise<unknown> | undefined): Handler {
    const ctx = context()
    registerClaudeWarmRoute(ctx, warm)
    return ctx.handler
  }

  it('answers before the start is over, also when the start fails', async () => {
    let fail: (error: Error) => void = () => undefined
    const warm = vi.fn(() => new Promise((_resolve, reject) => { fail = reject }))
    expect(await post(route(warm), { sessionId: 's1' })).toEqual({ status: 200, body: {} })
    expect(warm).toHaveBeenCalledWith('s1')
    fail(new Error('not signed in'))
    await new Promise(resolve => { setImmediate(resolve) })
  })

  it('refuses a session of another plugin and a request without a session', async () => {
    const handler = route(() => undefined)
    expect((await post(handler, { sessionId: 's1' })).status).toBe(404)
    for (const body of [{}, { sessionId: '' }, { sessionId: 1 }, null, '{']) expect((await post(handler, body)).status).toBe(400)
  })
})
