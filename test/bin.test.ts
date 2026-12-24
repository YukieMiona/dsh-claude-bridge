import { spawnSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// A copy outside the repository, so that no `node_modules` folder is in reach:
// that is what the command meets in an installed plugin.
let root = ''
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'dsh-claude-bin-'))
  cpSync(fileURLToPath(new URL('../src', import.meta.url)), join(root, 'src'), { recursive: true })
})
afterAll(() => { rmSync(root, { recursive: true, force: true }) })

function doctor(args: string[], env: Record<string, string> = {}) {
  const run = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'src', 'bin.ts'), 'doctor', ...args], {
    encoding: 'utf8',
    env: { ...process.env, HOME: root, USERPROFILE: root, DSH_CLAUDE_CODE_EXECUTABLE: undefined, ...env },
  })
  return { code: run.status, out: run.stdout, err: run.stderr }
}

describe('dsh-claude doctor in an installed plugin', () => {
  it('says how to install Claude Code when it is missing', () => {
    const { code, out, err } = doctor([], { PATH: join(root, 'src'), Path: join(root, 'src') })
    expect(err).toBe('')
    expect(out).toContain('https://code.claude.com/docs/en/terminal-guide')
    expect(code).toBe(1)
  })

  it('names a path that holds no Claude Code', () => {
    const missing = join(root, 'nowhere', 'claude')
    const { code, out, err } = doctor(['--executable', missing])
    expect(err).toBe('')
    expect(out).toContain(missing)
    expect(code).toBe(1)
  })

  it('says what to do with a Claude Code that does not start', () => {
    const broken = join(root, process.platform === 'win32' ? 'broken.exe' : 'broken')
    writeFileSync(broken, 'no program', { mode: 0o755 })
    const { code, out } = doctor(['--executable', broken])
    expect(out).toContain(broken)
    expect(out).toContain('Install it again. Steps: https://code.claude.com/docs/en/terminal-guide')
    expect(code).toBe(1)
  })

  it('names the version it found, and does not claim a sign-in it cannot read', () => {
    // node answers --version like Claude Code does, and knows no `auth status`.
    const { code, out, err } = doctor(['--executable', process.execPath])
    expect(err).toBe('')
    expect(out).toContain(`${process.versions.node}: ${process.execPath}`)
    expect(out).toContain('Cannot tell whether you are signed in')
    expect(code).toBe(0)
  })

  it('finds a fresh install in the home folder that is not on PATH', () => {
    const folder = join(root, '.local', 'bin')
    const installed = join(folder, process.platform === 'win32' ? 'claude.exe' : 'claude')
    mkdirSync(folder, { recursive: true })
    copyFileSync(process.execPath, installed)
    const { out } = doctor([], { PATH: join(root, 'src'), Path: join(root, 'src') })
    expect(out).toContain(`Claude Code ${process.versions.node}: ${installed}`)
  })
})
