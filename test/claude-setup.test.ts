import { describe, expect, it } from 'vitest'
import { installedClaudePaths } from '../src/claude-setup.ts'
import { signInHelp } from '../src/setup-help.ts'

describe('where Claude Code installs itself', () => {
  it.each([
    ['win32', 'D:\\home', 'D:\\home\\.local\\bin\\claude.exe'],
    ['linux', '/home/a', '/home/a/.local/bin/claude'],
    ['darwin', '/Users/a', '/Users/a/.local/bin/claude'],
  ] as const)('%s', (platform, home, first) => {
    expect(installedClaudePaths(platform, home)[0]).toBe(first)
  })
})

describe('a failure that asks for the /login of the terminal', () => {
  it.each([
    ['Not logged in · Please run /login', '(Not logged in)'],
    ['OAuth token has expired. Please run /login', '(OAuth token has expired)'],
  ])('keeps the reason and drops the advice that does not work in DSH: %s', (reported, reason) => {
    const help = signInHelp(reported)
    expect(help).toContain('open a terminal, type claude')
    expect(help).toContain('打开终端')
    expect(help).toContain(reason)
    expect(help).not.toContain('/login')
  })

  it.each([
    'API Error: 500 Internal server error',
    "You've hit your 5-hour limit · resets 7:10am",
    'Route /login returned 404',
  ])('leaves another failure as it is: %s', reported => {
    expect(signInHelp(reported)).toBeUndefined()
  })
})
