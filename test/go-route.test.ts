import { describe, expect, it } from 'vitest'
import { goRoute } from '../src/go-route.ts'

describe('OpenCode Go route for side tasks', () => {
  it('routes through the local gateway with the key file and drops the Claude credentials', () => {
    const route = goRoute('claude-haiku-5-5', { ANTHROPIC_API_KEY: 'plan', CLAUDE_CODE_OAUTH_TOKEN: 'sign-in', CLAUDE_CODE_OAUTH_REFRESH_TOKEN: 'refresh', PATH: '/bin', CLAUDE_GO_KEY_FILE: '/k' }, () => ' k-1 \n')
    expect(route?.model).toBe('opencode-go/claude-haiku-5-5')
    expect(route?.env).toMatchObject({ ANTHROPIC_BASE_URL: 'http://127.0.0.1:3425', ANTHROPIC_AUTH_TOKEN: 'k-1', ANTHROPIC_SMALL_FAST_MODEL: 'opencode-go/claude-haiku-5-5', PATH: '/bin', OPENVIKING_MEMORY_ENABLED: '0' })
    expect(Object.keys(route!.env).filter(name => name === 'ANTHROPIC_API_KEY' || name.startsWith('CLAUDE_CODE_OAUTH'))).toEqual([])
  })

  it('passes on only what the turn needs to start and to reach the gateway', () => {
    const needed = { PATH: '/bin', HOME: '/home/u', LC_ALL: 'C.UTF-8', https_proxy: 'http://proxy.example', NODE_EXTRA_CA_CERTS: '/ca.pem', SystemRoot: 'C:\\Windows', 'ProgramFiles(x86)': 'C:\\Programs' }
    const other = {
      ANTHROPIC_CUSTOM_HEADERS: 'x-api-key: other', ANTHROPIC_FOUNDRY_API_KEY: 'other', AWS_SECRET_ACCESS_KEY: 'other', AWS_PROFILE: 'other', GOOGLE_APPLICATION_CREDENTIALS: '/other',
      CLAUDE_CODE_USE_BEDROCK: '1', CLAUDE_CODE_CLIENT_KEY: '/other', CLAUDE_CODE_HOST_CREDS_FILE: '/other', CLAUDE_CODE_EXTRA_BODY: '{}', CLAUDE_CODE_REMOTE: '1', GITHUB_TOKEN: 'other',
      MY_PATH: 'other', PATH_TOKEN: 'other', NEW_SECRET: 'other',
    }
    const alone = goRoute('x', { CLAUDE_GO_KEY_FILE: '/k' }, () => 'k-1')!.env
    expect(goRoute('x', { ...needed, ...other, ANTHROPIC_AUTH_TOKEN: 'other', ANTHROPIC_BASE_URL: 'https://other.example', CLAUDE_GO_KEY_FILE: '/k' }, () => 'k-1')?.env).toEqual({ ...needed, ...alone })
    expect(alone).toMatchObject({ CLAUDE_CODE_PROVIDER_MANAGED_BY_HOST: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' })
  })

  it('is off when the key file is unset, cannot be read or is empty', () => {
    expect(goRoute('x', {}, () => 'k-1')).toBeUndefined()
    expect(goRoute('x', { CLAUDE_GO_KEY_FILE: '' }, () => 'k-1')).toBeUndefined()
    expect(goRoute('x', { CLAUDE_GO_KEY_FILE: '/k' }, () => { throw new Error('ENOENT') })).toBeUndefined()
    expect(goRoute('x', { CLAUDE_GO_KEY_FILE: '/k' }, () => '  ')).toBeUndefined()
  })

  it('treats an empty CLAUDE_GO_GATEWAY as unset', () => {
    const route = goRoute('x', { CLAUDE_GO_KEY_FILE: '/k', CLAUDE_GO_GATEWAY: '' }, () => 'k-1')
    expect(route?.env.ANTHROPIC_BASE_URL).toBe('http://127.0.0.1:3425')
  })

  it('takes the gateway URL from CLAUDE_GO_GATEWAY', () => {
    const route = goRoute('x', { CLAUDE_GO_KEY_FILE: '/k', CLAUDE_GO_GATEWAY: 'http://127.0.0.1:8080' }, () => 'k-1')
    expect(route?.env.ANTHROPIC_BASE_URL).toBe('http://127.0.0.1:8080')
  })
})
