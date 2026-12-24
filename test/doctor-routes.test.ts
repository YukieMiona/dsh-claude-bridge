import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ExecutableRuntime } from '../src/executable.ts'
import type { ClaudeSupervisor } from '../src/supervisor.ts'
import { CLAUDE_DOCTOR_PATH } from '../src/constants.ts'
import { modelDiagnostics, registerClaudeDoctorRoutes } from '../src/doctor-routes.ts'
import { recordClaudeModels, resetClaudeModels, setClaudeProviderRoutes } from '../src/model-catalog.ts'

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<void>

interface Captured {
  handler: Handler
}

function context(): Context & { captured: Captured } {
  const captured: Captured = { handler: async () => {} }
  return {
    captured,
    agents: { list: () => [] },
    get: () => undefined,
    effect: (register: () => unknown) => {
      const dispose = register() as Captured
      captured.handler = dispose.handler
    },
    webServer: {
      register: (route: Captured & { path: string }) => {
        expect(route.path).toBe(CLAUDE_DOCTOR_PATH)
        return route
      },
    },
  } as unknown as Context & { captured: Captured }
}

function response() {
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

function request(headers: Record<string, string>): IncomingMessage {
  return {
    method: 'GET',
    headers,
    on() { return this },
    socket: { remoteAddress: '127.0.0.1' },
  } as unknown as IncomingMessage
}

const runtime = {
  resolveExecutable: vi.fn(async () => { throw new Error('missing') }),
  spawn: vi.fn(),
} as unknown as ExecutableRuntime

const supervisor = { snapshots: () => [] } as unknown as ClaudeSupervisor

describe('Claude Doctor Web route', () => {
  it('returns a missing-executable diagnosis without starting the provider', async () => {
    const ctx = context()
    registerClaudeDoctorRoutes(ctx, runtime, supervisor, {
      executablePath: '',
      defaultModel: 'default',
      idleTimeoutMs: 1_000,
      maxProcesses: 4,
    }, () => undefined)
    const res = response()
    await ctx.captured.handler(request({ host: 'localhost:56454' }), res)
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toMatchObject({
      executable: { status: 'missing' },
      version: { status: 'not-run' },
      authentication: { status: 'not-run' },
      processes: { count: 0, active: 0 },
    })
  })

  it('reports a failure after resolution as initialization, not a missing executable', async () => {
    const ctx = Object.assign(context(), {
      agents: { list: () => [] },
      get: () => undefined,
    }) as Context & { captured: Captured }
    const found = {
      resolveExecutable: vi.fn(async () => '/usr/local/bin/claude'),
      spawn: vi.fn(() => { throw new Error('probe not needed') }),
    } as unknown as ExecutableRuntime
    registerClaudeDoctorRoutes(ctx, found, supervisor, {
      executablePath: '/usr/local/bin/claude',
      defaultModel: 'default',
      idleTimeoutMs: 1_000,
      maxProcesses: 4,
    }, () => undefined, { error: new Error('an adapter for provider "claude" is already registered') })
    const res = response()
    await ctx.captured.handler(request({ host: 'localhost:56454' }), res)
    expect(res.statusCode).toBe(200)
    expect(JSON.parse(res.body)).toMatchObject({
      executable: { status: 'found', path: '/usr/local/bin/claude' },
      initialization: { status: 'failed', message: 'an adapter for provider "claude" is already registered' },
    })
  })

  it('rejects attacker-controlled Host/Origin combinations', async () => {
    const ctx = context()
    registerClaudeDoctorRoutes(ctx, runtime, supervisor, {
      executablePath: '',
      defaultModel: 'default',
      idleTimeoutMs: 1_000,
      maxProcesses: 4,
    }, () => undefined)
    for (const headers of [
      { host: 'rebinding.example:56454', origin: 'http://rebinding.example:56454' },
      { host: 'localhost:56454', origin: 'http://rebinding.example:56454' },
      { host: '127.0.0.1:56454', origin: 'https://attacker.test' },
    ]) {
      const res = response()
      await ctx.captured.handler(request(headers), res)
      expect(res.statusCode).toBe(403)
    }
  })

  it('checks a selection against the rows of its own provider route', () => {
    recordClaudeModels([{ value: 'opencode-go/step-5[1m]', displayName: 'Step 5 · OpenCode Go', description: '' }] as never)
    setClaudeProviderRoutes(['claude', 'claude:opencode-go'])
    const session = (id: string, provider: string, model: string) => ({ id, session: { requestHeader: () => ({ config: { provider, model } }) } })
    const ctx = {
      get: (name: string) => name === 'agentDefaultModel' ? { currentSelection: () => ({ provider: 'claude:opencode-go', model: 'opencode-go/step-5[1m]' }) } : undefined,
      agents: { list: () => [
        session('split', 'claude:opencode-go', 'opencode-go/step-5[1m]'),
        session('before-split', 'claude', 'opencode-go/step-5[1m]'),
      ] },
    } as unknown as Context
    expect(modelDiagnostics(ctx)).toMatchObject({
      default: { provider: 'claude:opencode-go', model: 'opencode-go/step-5[1m]', listed: true },
      stranded: [{ sessionId: 'before-split', model: 'opencode-go/step-5[1m]', listed: false, repairsToProvider: 'claude:opencode-go' }],
    })
    resetClaudeModels()
  })

  it('names the model selections the selector cannot show', () => {
    recordClaudeModels([
      { value: 'opus', displayName: 'Opus 5.5', description: '' },
      { value: 'claude-fable-5-1[1m]', displayName: 'Fable 5.1', description: '' },
    ])
    const session = (id: string, provider: string, model: string) => ({ id, session: { requestHeader: () => ({ config: { provider, model } }) } })
    const ctx = {
      get: (name: string) => name === 'agentDefaultModel' ? { currentSelection: () => ({ provider: 'claude', model: 'claude-fable-5-1[1m]' }) } : undefined,
      agents: { list: () => [
        session('ok', 'claude', 'opus'),
        session('bumped', 'claude', 'claude-fable-5-2[1m]'),
        session('unknown', 'claude', 'mystery'),
        session('other', 'deepseek', 'mystery'),
      ] },
    } as unknown as Context
    expect(modelDiagnostics(ctx)).toEqual({
      source: 'cli',
      rows: expect.any(Number),
      default: { provider: 'claude', model: 'claude-fable-5-1[1m]', listed: false, repairsTo: 'fable[1m]' },
      stranded: [
        { sessionId: 'bumped', model: 'claude-fable-5-2[1m]', listed: false, repairsTo: 'fable[1m]' },
        { sessionId: 'unknown', model: 'mystery', listed: false },
      ],
    })
    resetClaudeModels()
  })
})
