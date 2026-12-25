/**
 * The proxy of Claude Code's requests to Anthropic.
 *
 * Claude Code puts the `env` block of its user settings over its environment,
 * name by name, also with an empty value. A proxy in the settings of a project
 * has no effect. A query that loads no user settings misses the block: it would
 * go out another way than the conversation does, and another way than the
 * region check asks (region-gate.ts). So every start of Claude gets the
 * variables from here. (Seen with Claude Code 2.1.357.)
 */
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { hasProxyEnv, type ProxyEnv } from './system-proxy.ts'

type Env = Readonly<Record<string, string | undefined>>

const CLAUDE_API_HOST = 'api.anthropic.com'
/** In the order in which Claude Code looks for one that is set. */
const PROXY_NAMES = ['https_proxy', 'HTTPS_PROXY', 'http_proxy', 'HTTP_PROXY'] as const
const NO_PROXY_NAMES = ['no_proxy', 'NO_PROXY'] as const

export interface ProxySources {
  /** Claude Code's user settings. */
  readonly settingsFile?: string
  readonly env?: Env
  readonly systemProxy?: ProxyEnv | undefined
}

/** The `env` block of Claude Code's user settings. */
export function userSettingsEnv(file = join(process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude'), 'settings.json')): Env {
  try {
    const env = (JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/u, '')) as { env?: unknown } | null)?.env
    if (env === null || typeof env !== 'object') return {}
    return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch {
    return {}
  }
}

/** The proxy variables that a conversation of Claude Code ends up with. */
export function claudeProxyVariables(sources: ProxySources = {}): Readonly<Record<string, string>> {
  const host = sources.env ?? process.env
  const env: Env = {
    ...host,
    // The system proxy reaches a child only when the Host names none (system-proxy.ts).
    ...(hasProxyEnv(host) ? undefined : sources.systemProxy),
    ...userSettingsEnv(sources.settingsFile),
  }
  return Object.fromEntries([...PROXY_NAMES, ...NO_PROXY_NAMES].flatMap(name => {
    const value = env[name]
    return value === undefined ? [] : [[name, value]]
  }))
}

/** Whether a NO_PROXY value keeps the requests off the proxy, as Claude Code
 *  reads it: `*` only when it stands alone, and no `*.` form. */
function bypasses(noProxy: string): boolean {
  if (noProxy.trim() === '*') return true
  return noProxy.toLowerCase().split(/[\s,]+/u).some(entry => (
    entry.startsWith('.') ? `.${CLAUDE_API_HOST}`.endsWith(entry) : entry === CLAUDE_API_HOST || entry === `${CLAUDE_API_HOST}:443`
  ))
}

/** The proxy that requests to Anthropic go through with these variables, or
 *  undefined when they go out directly. */
export function claudeProxy(variables: Env): string | undefined {
  if (NO_PROXY_NAMES.some(name => bypasses(variables[name] ?? ''))) return undefined
  return PROXY_NAMES.map(name => variables[name]?.trim()).find(value => value !== undefined && value !== '')
}

/** What a start with the environment `env` lacks of these variables. A start
 *  with an endpoint of its own is no request to Anthropic, and keeps its own. */
export function missingProxyVariables(env: Env, variables: Readonly<Record<string, string>>): Readonly<Record<string, string>> {
  if (env.ANTHROPIC_BASE_URL !== undefined && env.ANTHROPIC_BASE_URL !== process.env.ANTHROPIC_BASE_URL) return {}
  return Object.fromEntries(Object.entries(variables).filter(([name, value]) => env[name] !== value))
}
