import { describe, expect, it } from 'vitest'
import { goRoute } from '../src/go-route.ts'

describe('OpenCode Go route for side tasks', () => {
  it('routes through the local gateway with the key file and drops the Claude credentials', () => {
    const route = goRoute('claude-haiku-5-5', { ANTHROPIC_API_KEY: 'plan', CLAUDE_CODE_OAUTH_TOKEN: 'sign-in', CLAUDE_CODE_OAUTH_REFRESH_TOKEN: 'refresh', PATH: '/bin', CLAUDE_GO_KEY_FILE: '/k' }, () => ' k-1 \n')
    expect(route?.model).toBe('opencode-go/claude-haiku-5-5')
    expect(route?.env).toMatchObject({ ANTHROPIC_BASE_URL: 'http://127.0.0.1:3425', ANTHROPIC_AUTH_TOKEN: 'k-1', ANTHROPIC_SMALL_FAST_MODEL: 'opencode-go/claude-haiku-5-5', PATH: '/bin', OPENVIKING_MEMORY_ENABLED: '0' })
    expect(Object.keys(route!.env).filter(name => name === 'ANTHROPIC_API_KEY' || name.startsWith('CLAUDE_CODE_OAUTH'))).toEqual([])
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
