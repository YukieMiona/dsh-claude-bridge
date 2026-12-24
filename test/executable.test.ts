import { PassThrough } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import type { SubprocessHandle, SubprocessOutcome } from '@deepseek-ai/dsh-subprocess'
import {
  ClaudeExecutableNotFoundError,
  probeClaudeAuthentication,
  resolveClaudeExecutable,
  runClaudeDoctor,
} from '../src/executable.ts'
import { parseClaudeVersion } from '../src/claude-setup.ts'

function handle(stdout: string, stderr = '', outcome: SubprocessOutcome = { exitCode: 0, signal: null }): SubprocessHandle {
  const makeReader = (text: string) => ({ readFrom: () => ({ text, nextOffset: text.length, lossy: false }) })
  return {
    pid: 1,
    stdin: new PassThrough(),
    stdout: undefined,
    stderr: undefined,
    collected: { stdout: makeReader(stdout), stderr: makeReader(stderr) },
    done: Promise.resolve(outcome),
    terminate: () => undefined,
    waitForExit: async () => true,
  }
}

describe('Claude executable resolution', () => {
  it('prefers the configured path and does not inspect PATH', async () => {
    const calls: string[] = []
    const runtime = {
      resolveExecutable: async (candidate: string) => { calls.push(candidate); return '/resolved/claude' },
      spawn: () => handle(''),
    }
    await expect(resolveClaudeExecutable(runtime, '/custom/claude')).resolves.toEqual({
      path: '/resolved/claude',
      searched: ['/custom/claude'],
    })
    expect(calls).toEqual(['/custom/claude'])
  })

  it('accepts a configured absolute Windows path', async () => {
    const configuredPath = String.raw`C:\Users\Administrator\AppData\Local\Microsoft\WinGet\Links\claude.EXE`
    const runtime = {
      resolveExecutable: async (candidate: string) => candidate,
      spawn: () => handle(''),
    }

    await expect(resolveClaudeExecutable(runtime, configuredPath)).resolves.toEqual({
      path: configuredPath,
      searched: [configuredPath],
    })
  })

  it('finds a fresh install that the PATH of the running Host does not have yet', async () => {
    const calls: string[] = []
    const runtime = {
      resolveExecutable: async (candidate: string) => {
        calls.push(candidate)
        if (candidate === 'claude') throw new Error('missing')
        return candidate
      },
      spawn: () => handle(''),
    }
    const resolved = await resolveClaudeExecutable(runtime)
    expect(resolved.path).toMatch(/\.local[\\/]bin[\\/]claude(\.exe)?$/)
    expect(calls[0]).toBe('claude')
  })

  it('prefers a native install to a Windows npm shim, and keeps the shim as the last choice', async () => {
    const platform = Object.getOwnPropertyDescriptor(process, 'platform')!
    Object.defineProperty(process, 'platform', { ...platform, value: 'win32' })
    try {
      const shim = 'D:\\npm\\claude.CMD'
      let native = true
      const runtime = {
        resolveExecutable: async (candidate: string) => {
          if (candidate === 'claude') return shim
          if (!native) throw new Error('missing')
          return candidate
        },
        spawn: () => handle(''),
      }
      expect((await resolveClaudeExecutable(runtime)).path).toMatch(/claude\.exe$/)
      native = false
      expect((await resolveClaudeExecutable(runtime)).path).toBe(shim)
    } finally {
      Object.defineProperty(process, 'platform', platform)
    }
  })

  it('reports every searched candidate when missing', async () => {
    const runtime = {
      resolveExecutable: async () => { throw new Error('missing') },
      spawn: () => handle(''),
    }
    const missing = await resolveClaudeExecutable(runtime).catch((error: unknown) => error)
    expect(missing).toBeInstanceOf(ClaudeExecutableNotFoundError)
    expect((missing as ClaudeExecutableNotFoundError).searched[0]).toBe('claude')
    expect((missing as Error).message).toContain('https://code.claude.com/docs/en/terminal-guide')
  })
})

describe('A path from Settings that does not work', () => {
  const runtime = {
    resolveExecutable: async () => { throw new Error('missing') },
    spawn: () => handle(''),
  }
  it.each(['/no/such/claude', 'claude'])('names the path and where to correct it: %s', async path => {
    const error = await resolveClaudeExecutable(runtime, path).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ClaudeExecutableNotFoundError)
    expect((error as Error).message).toContain(path)
    expect((error as Error).message).toContain('Settings')
    await expect(runClaudeDoctor(runtime, { configuredPath: path, cwd: '/workspace' })).resolves.toMatchObject({
      executable: { status: 'missing', searched: [path] },
    })
  })
})

describe('Doctor probes', () => {
  it('parses current and prefixed version output', () => {
    expect(parseClaudeVersion('2.1.233 (Claude Code)')).toBe('2.1.233')
    expect(parseClaudeVersion('Claude Code v2.1.233')).toBe('2.1.233')
  })

  it('returns only non-sensitive authentication categories', async () => {
    const runtime = {
      resolveExecutable: async () => '/claude',
      spawn: () => handle(JSON.stringify({
        loggedIn: true,
        authMethod: 'claude.ai',
        apiProvider: 'firstParty',
        subscriptionType: 'max',
        email: 'private@example.com',
        token: 'secret',
      })),
    }
    const report = await probeClaudeAuthentication(runtime, '/claude', '/workspace')
    expect(report).toEqual({
      status: 'signed-in',
      method: 'claude.ai',
      provider: 'firstParty',
      subscription: 'max',
    })
    expect(JSON.stringify(report)).not.toContain('private@example.com')
    expect(JSON.stringify(report)).not.toContain('secret')
  })

  it.each([
    ['{"loggedIn":false,"authMethod":"none"}', 'signed-out'],
    ['', 'unknown'],
  ])('reads the answer of a status command that exits with 1: %s', async (stdout, status) => {
    const runtime = {
      resolveExecutable: async () => '/claude',
      spawn: () => handle(stdout, '', { exitCode: 1, signal: null }),
    }
    await expect(probeClaudeAuthentication(runtime, '/claude', '/workspace')).resolves.toMatchObject({ status })
  })

  it('bounds hostile authentication fields without leaking credentials', async () => {
    const runtime = {
      resolveExecutable: async () => '/claude',
      spawn: () => handle(JSON.stringify({
        loggedIn: true,
        authMethod: 'sk-ant-abcdefghijklmnop',
        apiProvider: 'Authorization: Bearer bearer-value',
        subscriptionType: 'a'.repeat(5_000),
      })),
    }
    const report = await probeClaudeAuthentication(runtime, '/claude', '/workspace')
    expect(JSON.stringify(report)).not.toContain('sk-ant-abcdefghijklmnop')
    expect(JSON.stringify(report)).not.toContain('bearer-value')
    expect((report.subscription ?? '').length).toBeLessThanOrEqual(100)
  })
})

describe('Doctor while Claude must not be started', () => {
  it('finds the program and starts no probe', async () => {
    const spawn = vi.fn(() => handle('2.1.233 (Claude Code)'))
    const report = await runClaudeDoctor({ resolveExecutable: async () => '/bin/claude', spawn }, {
      cwd: '/workspace',
      allowStart: async () => { throw new Error('the region is not supported') },
    })
    expect(report.executable.status).toBe('found')
    expect(report.version).toEqual({ status: 'not-run', message: 'the region is not supported' })
    expect(report.authentication).toEqual({ status: 'not-run', message: 'the region is not supported' })
    expect(spawn).not.toHaveBeenCalled()
  })
})
