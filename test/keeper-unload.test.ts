/**
 * What becomes of a Claude Code process in a keeper when the plugin stops but
 * DSH goes on: the whole plugin runs in a real cordis Context, with a fake
 * Claude behind a real keeper.
 */
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAUDE_CODE_PRESET_ID } from '../src/constants.ts'
import * as plugin from '../src/index.ts'
import { readKeeperInfo } from '../src/keeper-client.ts'
import { detachedKeepers, startKeeper, writeAdoptRecord } from '../src/keeper-spawn.ts'

/** Answers each request of the SDK, and says once that it does. */
const FAKE_CLAUDE = `#!/usr/bin/env node
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')
const answer = { commands: [], agents: [], models: [], account: {}, output_style: 'default', available_output_styles: [] }
require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
  const message = JSON.parse(line)
  if (message.type !== 'control_request') return
  process.stdout.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: message.request_id, response: answer } }) + '\\n')
  writeFileSync(join(__dirname, 'ready-' + process.pid), '')
}).on('close', () => process.exit(0))
process.on('SIGTERM', () => process.exit(143))
`

const MINUTE = 60_000
let root: string
let claude: string
let host: Context
/** Whether DSH has the session open, or can open it. */
let open: boolean
/** What DSH does when the plugin asks for the session while it is not open. */
let resume: () => Promise<unknown>

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'dshc-ku-'))
  claude = join(root, 'claude')
  writeFileSync(claude, FAKE_CLAUDE)
  chmodSync(claude, 0o755)
  vi.stubEnv('TMPDIR', root)
  vi.stubEnv('DSH_HOME', join(root, 'home'))
  vi.stubEnv('IS_SANDBOX', '1')
  vi.stubEnv('DSH_CLAUDE_NATIVE_STEPS', '0')
  host = new Context()
  open = true
  resume = async () => { throw new Error('the session is not open yet') }
  const agent = {
    id: 'kept-session',
    status: 'idle',
    ctx: host,
    inbox: { nextTurn: [], nextStep: [] },
    session: { id: 'kept-session', header: { cwd: root }, snapshotEvents: () => [], append: async () => undefined },
  }
  const services: Record<string, unknown> = {
    llm: { registerAdapter: () => ({}) },
    agents: {
      list: () => (open ? [agent] : []),
      get: (id: string) => (open && id === agent.id ? agent : undefined),
      resume: async () => { await resume(); return { agent } },
      withoutInitiator: (run: () => unknown) => run(),
    },
    agentPresets: { composedPreset: () => CLAUDE_CODE_PRESET_ID, serviceFor: () => undefined },
    commands: {},
    subprocess: { resolveExecutable: async (path: string) => path, spawn: () => { throw new Error('no other process in this test') } },
    approval: {},
    userQuestions: {},
    attachments: {},
  }
  for (const [name, service] of Object.entries(services)) host.provide(name, service)
})

afterEach(async () => {
  vi.useRealTimers()
  await host.fiber.dispose()
  for (const dir of keepers()) {
    const info = readKeeperInfo(dir)
    for (const pid of [info?.claudePid, info?.pid]) if (pid !== undefined && alive(pid)) process.kill(pid, 'SIGKILL')
  }
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})

function keepers(): string[] {
  const at = join(root, 'dshc-keepers')
  return existsSync(at) ? readdirSync(at).map(name => join(at, name)).filter(dir => readKeeperInfo(dir) !== undefined) : []
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** Loads the plugin as the Host does. */
async function load(config: { keeper?: boolean } = {}) {
  const fiber = host.plugin(plugin as never, { executablePath: claude, ...config } as never)
  await fiber
  return fiber
}

/** The Claude process that the plugin started for the session. */
async function startedClaude(): Promise<number> {
  return vi.waitFor(() => {
    const pid = keepers().map(dir => readKeeperInfo(dir)?.claudePid).find(claudePid => claudePid !== undefined && existsSync(join(root, `ready-${String(claudePid)}`)))
    expect(pid, 'Claude Code runs in a keeper').toBeDefined()
    return pid!
  }, { timeout: 15_000, interval: 50 })
}

/** What DSH's plugin manager reports about one of its operations. */
function operation(id: string, phase: 'started' | 'settled'): void {
  host.emit('plugin-manager/operation' as never, { id, phase } as never)
}

/** The time of the plugin; the keeper and Claude run on their own. */
function holdTime(): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
}

const ends = (pid: number): Promise<void> => vi.waitFor(() => { expect(alive(pid), 'Claude Code still runs').toBe(false) }, { timeout: 8_000, interval: 50 })

/** Long enough for an end that was asked for to show. */
async function staysAlive(pid: number): Promise<void> {
  await new Promise(resolve => { setTimeout(resolve, 1_500) })
  expect(alive(pid), 'Claude Code still runs').toBe(true)
}

describe('Claude Code in a keeper when the plugin stops and DSH goes on', { timeout: 40_000 }, () => {
  it('ends within a minute after the plugin is removed or switched off', async () => {
    const fiber = await load()
    const pid = await startedClaude()
    holdTime()
    operation('remove', 'started')
    await fiber.dispose()
    operation('remove', 'settled')
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(pid)
  })

  it('ends within a minute when the plugin is taken out of the profile by hand', async () => {
    const fiber = await load()
    const pid = await startedClaude()
    holdTime()
    await fiber.dispose()
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(pid)
  })

  it('goes on through an update, however long the download takes, and the new version takes it back', async () => {
    const old = await load()
    const pid = await startedClaude()
    holdTime()
    operation('remove', 'started')
    await old.dispose()
    operation('remove', 'settled')
    operation('install', 'started')
    await vi.advanceTimersByTimeAsync(60 * MINUTE)
    vi.useRealTimers()
    expect(detachedKeepers(), 'waits for the new version').toHaveLength(1)
    await load()
    operation('install', 'settled')
    await vi.waitFor(() => { expect(detachedKeepers()).toEqual([]) }, { timeout: 8_000 })
    await staysAlive(pid)
    expect(keepers()).toHaveLength(1)
  })

  it('goes on through a reload, also while the session is not open yet', async () => {
    const old = await load()
    const pid = await startedClaude()
    open = false
    holdTime()
    await old.dispose()
    await vi.advanceTimersByTimeAsync(MINUTE / 2)
    await load()
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await staysAlive(pid)
  })

  it('ends when the plugin is removed after a reload and before it took Claude Code back', async () => {
    const old = await load()
    const pid = await startedClaude()
    open = false
    holdTime()
    await old.dispose()
    const reloaded = await load()
    await vi.advanceTimersByTimeAsync(MINUTE)
    await reloaded.dispose()
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(pid)
  })

  it('ends when an update fails and leaves no version behind', async () => {
    const fiber = await load()
    const pid = await startedClaude()
    holdTime()
    operation('remove', 'started')
    await fiber.dispose()
    operation('remove', 'settled')
    operation('install', 'started')
    await vi.advanceTimersByTimeAsync(5 * MINUTE)
    operation('install', 'settled')
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(pid)
  })

  it('ends when the plugin starts again without keepers', async () => {
    const old = await load()
    const pid = await startedClaude()
    holdTime()
    await old.dispose()
    await load({ keeper: false })
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(pid)
  })

  it('ends when an earlier run of DSH left it and the plugin is removed before the session is open', async () => {
    const kept = startKeeper({ command: claude, args: [], cwd: root, env: { PATH: process.env.PATH ?? '' }, sessionId: 'kept-session' })
    const connection = await kept.connection
    writeAdoptRecord(kept.dir, { sessionId: 'kept-session', model: 'default', midTurn: true, promptUuids: [] })
    connection.close()
    open = false
    let opened = (): void => {}
    const asked = new Promise<void>(called => { resume = () => new Promise<void>(done => { opened = done; called() }) })
    const fiber = await load()
    await asked
    holdTime()
    await fiber.dispose()
    opened()
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(connection.hello.claudePid!)
  })

  it('leaves the Claude Code that another DSH left alone', async () => {
    const fiber = await load()
    const own = await startedClaude()
    const other = startKeeper({ command: claude, args: [], cwd: root, env: { PATH: process.env.PATH ?? '' }, sessionId: 'other' })
    const connection = await other.connection
    writeAdoptRecord(other.dir, { sessionId: 'other', model: 'default', midTurn: true, promptUuids: [] })
    connection.close()
    holdTime()
    await fiber.dispose()
    await vi.advanceTimersByTimeAsync(MINUTE)
    vi.useRealTimers()
    await ends(own)
    await staysAlive(connection.hello.claudePid!)
  })
})
