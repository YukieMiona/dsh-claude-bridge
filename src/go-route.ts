/** Optional side-task route: session titles and Timeline reports can go to a
 *  cheaper model through a local Anthropic-compatible gateway (for example
 *  one that serves the OpenCode Go subscription).
 *
 *  Set CLAUDE_GO_KEY_FILE to a file that holds the gateway key to enable it;
 *  CLAUDE_GO_GATEWAY overrides the gateway URL. A key that reaches only the
 *  gateway's models keeps side tasks off the Claude plan. Undefined when
 *  CLAUDE_GO_KEY_FILE is unset or the file cannot be read: the caller then
 *  stays on the Claude route. */
import { readFileSync } from 'node:fs'

export const GO_GATEWAY = 'http://127.0.0.1:3425'

/** What a turn on this route gets from the Host: enough to start, to find its
 *  folders and to reach the gateway. A list of what to drop never ends, and a
 *  name that is missing there would hand a credential to the gateway. */
const PASSED_ON = new RegExp(`^(?:${[
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TERM', 'TZ', 'LANG', 'LANGUAGE', 'LC_\\w+', 'TMPDIR', 'TMP', 'TEMP',
  'XDG_\\w+_HOME', 'XDG_RUNTIME_DIR', 'LD_LIBRARY_PATH', 'NIX_LD\\w*', 'CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_TMPDIR',
  '(?:HTTPS?|ALL|NO)_PROXY', 'CLAUDE_CODE_PROXY_RESOLVES_HOSTS', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_(?:FILE|DIR)', 'CLAUDE_CODE_CERT_STORE',
  // Windows
  'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'USERNAME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA',
  'PROGRAMDATA', 'PROGRAMFILES(?:\\(X86\\))?', 'PROGRAMW6432', 'OS', 'PROCESSOR_ARCHITECTURE', 'NUMBER_OF_PROCESSORS', 'CLAUDE_CODE_GIT_BASH_PATH',
].join('|')})$`, 'iu')

/** Run a turn on this route with `settingSources: []`, so that no hook or
 *  plugin of the user runs in it. */
export interface GoRoute {
  readonly model: string
  readonly env: Record<string, string | undefined>
}

export function goRoute(
  model: string,
  env: NodeJS.ProcessEnv = process.env,
  readKey: (path: string) => string = path => readFileSync(path, 'utf8'),
): GoRoute | undefined {
  const keyFile = env.CLAUDE_GO_KEY_FILE
  if (keyFile === undefined || keyFile.length === 0) return undefined
  let key: string
  try {
    key = readKey(keyFile).replace(/\s+/gu, '')
  } catch {
    return undefined
  }
  if (key.length === 0) return undefined
  const routed = model.includes('/') ? model : `opencode-go/${model}`
  return {
    model: routed,
    env: {
      ...Object.fromEntries(Object.entries(env).filter(([name]) => PASSED_ON.test(name))),
      // Claude Code then leaves out its saved login key, and ignores the
      // endpoint and credentials in ~/.claude.json and in managed settings.
      CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '1',
      // The user's own opt-outs can sit in the settings that this turn does not read.
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      ANTHROPIC_BASE_URL: env.CLAUDE_GO_GATEWAY || GO_GATEWAY,
      ANTHROPIC_AUTH_TOKEN: key,
      // Claude Code's own background helpers must stay on a model Go serves.
      ANTHROPIC_MODEL: routed,
      ANTHROPIC_SMALL_FAST_MODEL: routed,
      ANTHROPIC_DEFAULT_HAIKU_MODEL: routed,
      ANTHROPIC_DEFAULT_SONNET_MODEL: routed,
      ANTHROPIC_DEFAULT_OPUS_MODEL: routed,
      OPENVIKING_MEMORY_ENABLED: '0',
    },
  }
}

/** One attempt's abort controller: ends with the whole request, and on the Go
 *  route after `budgetMs` too, so a gateway that accepts and then stalls still
 *  leaves time for the Claude route. */
export function attemptController(lifetime: AbortSignal, budgetMs: number | undefined): { controller: AbortController; done: () => void } {
  const controller = new AbortController()
  const stop = (): void => { controller.abort() }
  lifetime.addEventListener('abort', stop, { once: true })
  const timer = budgetMs === undefined ? undefined : setTimeout(stop, budgetMs)
  timer?.unref?.()
  return {
    controller,
    done: () => {
      if (timer !== undefined) clearTimeout(timer)
      lifetime.removeEventListener('abort', stop)
    },
  }
}
