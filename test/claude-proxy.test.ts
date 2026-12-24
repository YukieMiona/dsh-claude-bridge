import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { claudeProxy, claudeProxyVariables, missingProxyVariables, type ProxySources } from '../src/claude-proxy.ts'

const roots: string[] = []

afterEach(async () => {
  vi.unstubAllEnvs()
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })))
})

const proxyOf = (sources: ProxySources): string | undefined => claudeProxy(claudeProxyVariables(sources))

describe('the proxy Claude Code uses', () => {
  async function settings(env: Record<string, unknown> | undefined): Promise<string> {
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-region-'))
    roots.push(root)
    const file = join(root, 'settings.json')
    if (env !== undefined) await writeFile(file, JSON.stringify({ env }))
    return file
  }

  it('takes https_proxy, HTTPS_PROXY, http_proxy, HTTP_PROXY in that order, and skips an empty one', async () => {
    const settingsFile = await settings(undefined)
    const env = { https_proxy: 'http://a', HTTPS_PROXY: 'http://b', http_proxy: 'http://c', HTTP_PROXY: 'http://d' }
    expect(proxyOf({ settingsFile, env })).toBe('http://a')
    expect(proxyOf({ settingsFile, env: { ...env, https_proxy: '' } })).toBe('http://b')
    expect(proxyOf({ settingsFile, env: { http_proxy: 'http://c', HTTP_PROXY: 'http://d' } })).toBe('http://c')
    expect(proxyOf({ settingsFile, env: { HTTP_PROXY: 'http://d' } })).toBe('http://d')
    expect(proxyOf({ settingsFile, env: {} })).toBeUndefined()
  })

  it('takes the settings file before the environment, and the environment before the system proxy', async () => {
    const settingsFile = await settings({ HTTPS_PROXY: 'http://settings', NOT_A_STRING: 1 })
    const systemProxy = { HTTPS_PROXY: 'http://system', HTTP_PROXY: 'http://system' }
    expect(proxyOf({ settingsFile, env: { HTTPS_PROXY: 'http://host' }, systemProxy })).toBe('http://settings')
    expect(proxyOf({ settingsFile, env: {}, systemProxy })).toBe('http://settings')
    const none = await settings({})
    expect(proxyOf({ settingsFile: none, env: { https_proxy: 'http://host' }, systemProxy })).toBe('http://host')
    expect(proxyOf({ settingsFile: none, env: {}, systemProxy })).toBe('http://system')
    // A Host with a proxy of its own keeps children off the system proxy.
    expect(proxyOf({ settingsFile: none, env: { ALL_PROXY: 'socks5://x' }, systemProxy })).toBeUndefined()
  })

  // What Claude Code 2.1.357 did with both places set.
  it('replaces the environment by the settings file name by name, not as a whole', async () => {
    expect(proxyOf({ settingsFile: await settings({ HTTPS_PROXY: 'http://settings' }), env: { https_proxy: 'http://host' } })).toBe('http://host')
    expect(proxyOf({ settingsFile: await settings({ HTTP_PROXY: 'http://settings' }), env: { HTTPS_PROXY: 'http://host' } })).toBe('http://host')
    expect(proxyOf({ settingsFile: await settings({ HTTPS_PROXY: '' }), env: { HTTPS_PROXY: 'http://host' } })).toBeUndefined()
    expect(proxyOf({ settingsFile: await settings({ NO_PROXY: 'a.test' }), env: { HTTPS_PROXY: 'http://host', NO_PROXY: 'api.anthropic.com' } })).toBe('http://host')
  })

  it('goes out directly when one of the two spellings of NO_PROXY says so', async () => {
    const settingsFile = await settings(undefined)
    expect(proxyOf({ settingsFile, env: { HTTPS_PROXY: 'http://p', no_proxy: 'a.test', NO_PROXY: 'api.anthropic.com' } })).toBeUndefined()
    expect(proxyOf({ settingsFile, env: { HTTPS_PROXY: 'http://p', no_proxy: 'api.anthropic.com', NO_PROXY: 'a.test' } })).toBeUndefined()
  })

  it.each(['*', 'api.anthropic.com', 'localhost,.anthropic.com', 'api.anthropic.com:443', 'a.test API.ANTHROPIC.COM'])('goes out directly when NO_PROXY is %s', async noProxy => {
    const settingsFile = await settings(undefined)
    expect(proxyOf({ settingsFile, env: { HTTPS_PROXY: 'http://p', NO_PROXY: noProxy } })).toBeUndefined()
  })

  it.each(['', 'localhost,127.0.0.1', 'anthropic.com', '*.anthropic.com', 'a.test,*', 'anthropic.com.example', '.example.com', 'console.anthropic.com'])('keeps the proxy when NO_PROXY is "%s"', async noProxy => {
    const settingsFile = await settings(undefined)
    expect(proxyOf({ settingsFile, env: { HTTPS_PROXY: 'http://p', NO_PROXY: noProxy } })).toBe('http://p')
  })

  it('reads a settings file that starts with a byte order mark', async () => {
    const settingsFile = await settings(undefined)
    await writeFile(settingsFile, `\uFEFF${JSON.stringify({ env: { HTTPS_PROXY: 'http://settings' } })}`)
    expect(proxyOf({ settingsFile, env: {} })).toBe('http://settings')
  })
})

describe('the proxy variables a start is given', () => {
  it('are those of the user settings and the system, and nothing else of them', async () => {
    const root = await mkdtemp(join(tmpdir(), 'dsh-claude-proxy-'))
    roots.push(root)
    const settingsFile = join(root, 'settings.json')
    await writeFile(settingsFile, JSON.stringify({ env: { HTTPS_PROXY: 'http://settings', HTTP_PROXY: '', ANTHROPIC_API_KEY: 'k' } }))
    const variables = claudeProxyVariables({ settingsFile, env: { PATH: '/bin' }, systemProxy: { HTTPS_PROXY: 'http://system', HTTP_PROXY: 'http://system', NO_PROXY: 'localhost' } })
    expect(variables).toEqual({ HTTPS_PROXY: 'http://settings', HTTP_PROXY: '', NO_PROXY: 'localhost' })
    expect(missingProxyVariables({ PATH: '/bin', HTTPS_PROXY: 'http://host' }, variables)).toEqual(variables)
    expect(missingProxyVariables({ ...variables }, variables)).toEqual({})
  })

  it('stay away from a start that has an endpoint of its own', () => {
    vi.stubEnv('ANTHROPIC_BASE_URL', 'https://gateway.test')
    const variables = { HTTPS_PROXY: 'http://p' }
    expect(missingProxyVariables({ ANTHROPIC_BASE_URL: 'http://127.0.0.1:1' }, variables)).toEqual({})
    expect(missingProxyVariables({ ANTHROPIC_BASE_URL: 'https://gateway.test' }, variables)).toEqual(variables)
    // A recap drops the gateway of the Host, and goes to Anthropic.
    expect(missingProxyVariables({}, variables)).toEqual(variables)
  })
})
