import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { attachKeeper, keeperSocketPath, readKeeperInfo, writeKeeperSpec, type KeeperConnection } from '../src/keeper-client.ts'
import type { KeeperSpec } from '../src/keeper.ts'

const KEEPER = join(import.meta.dirname, '..', 'src', 'keeper.ts')

/** A stand-in for Claude: echoes each stdin line as `echo:<line>`, writes
 *  `burst <n>` lines on request, and exits on `quit`. */
const FAKE_CLAUDE = `
const rl = require('node:readline').createInterface({ input: process.stdin })
rl.on('line', line => {
  if (line === 'quit') process.exit(3)
  if (line === 'stream') setInterval(() => process.stdout.write('tick\\n'), 25)
  const burst = /^burst (\\d+)$/.exec(line)
  if (burst) { for (let i = 1; i <= Number(burst[1]); i++) process.stdout.write('b' + i + '\\n'); return }
  if (line === 'warn') { process.stderr.write('careful\\n'); return }
  process.stdout.write('echo:' + line + '\\n')
})
rl.on('close', () => process.exit(0))
process.on('SIGTERM', () => process.exit(143))
`

const dirs: string[] = []
const keepers: ChildProcess[] = []
const connections: KeeperConnection[] = []

afterEach(() => {
  for (const connection of connections.splice(0)) {
    connection.kill()
    connection.close()
  }
  for (const keeper of keepers.splice(0)) keeper.kill('SIGKILL')
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function startKeeper(extra: Partial<KeeperSpec> = {}): { dir: string; sock: string; keeper: ChildProcess } {
  const dir = mkdtempSync(join(tmpdir(), 'dshc-k-'))
  dirs.push(dir)
  const script = join(dir, 'fake-claude.cjs')
  writeFileSync(script, FAKE_CLAUDE)
  const spec: KeeperSpec = { command: process.execPath, args: [script], cwd: dir, env: { PATH: process.env.PATH ?? '' }, sessionId: 's1', ...extra }
  writeKeeperSpec(dir, spec)
  const keeper = spawn(process.execPath, [KEEPER, dir], { stdio: 'ignore' })
  keepers.push(keeper)
  return { dir, sock: keeperSocketPath(dir, spec), keeper }
}

async function attach(sock: string, dir: string): Promise<KeeperConnection> {
  const connection = await attachKeeper(sock, 10_000, dir)
  connections.push(connection)
  return connection
}

/** Collect stdout lines until `count` arrive. */
function lines(connection: KeeperConnection, count: number): Promise<Array<[string, number]>> {
  const got: Array<[string, number]> = []
  return new Promise(resolve => {
    connection.onOut((line, n) => {
      got.push([line, n])
      if (got.length === count) resolve(got)
    })
  })
}

const until = async (check: () => boolean, ms = 10_000): Promise<void> => {
  const end = Date.now() + ms
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise(resolve => setTimeout(resolve, 25))
  }
}

describe('keeper', () => {
  it('relays stdin and numbers each stdout line', async () => {
    const { dir, sock } = startKeeper()
    const connection = await attach(sock, dir)
    expect(connection.hello.claudePid).toBeGreaterThan(0)
    const got = lines(connection, 2)
    connection.write('a\n')
    connection.write('b\n')
    expect(await got).toEqual([['echo:a', 1], ['echo:b', 2]])
    const info = readKeeperInfo(dir)
    expect(info).toMatchObject({ sessionId: 's1', exit: null, endedBy: null })
    expect(existsSync(join(dir, 'spec.json'))).toBe(false)
  })

  it('keeps Claude running across a detach and sends again what was not acknowledged', async () => {
    const { dir, sock } = startKeeper()
    const first = await attach(sock, dir)
    const two = lines(first, 2)
    first.write('used\n')
    first.write('read-but-unused\n')
    await two
    first.ack(1)
    first.close()
    // Written while nobody is attached: kept for the next client.
    await new Promise(resolve => setTimeout(resolve, 100))
    const pid = readKeeperInfo(dir)!.claudePid!
    const second = await attach(sock, dir)
    expect(second.hello.claudePid).toBe(pid)
    expect(second.hello.buffered).toBe(1)
    const replay = lines(second, 2)
    second.write('after\n')
    expect(await replay).toEqual([['echo:read-but-unused', 2], ['echo:after', 3]])
  })

  it('keeps output Claude writes while nobody is attached', async () => {
    const { dir, sock } = startKeeper()
    const first = await attach(sock, dir)
    first.write('burst 3\n')
    first.close()
    await new Promise(resolve => setTimeout(resolve, 300))
    const second = await attach(sock, dir)
    expect(await lines(second, 3)).toEqual([['b1', 1], ['b2', 2], ['b3', 3]])
  })

  it('reports stderr and Claude exit, also to a client that attaches after it', async () => {
    const { dir, sock } = startKeeper()
    const first = await attach(sock, dir)
    const errors: string[] = []
    first.onOut(() => {})
    first.onErr(line => { errors.push(line) })
    const exited = new Promise<[number | null, string | null]>(resolve => { first.onExit((code, signal) => { resolve([code, signal]) }) })
    first.write('warn\n')
    await until(() => errors.length === 1)
    expect(errors).toEqual(['careful'])
    first.write('quit\n')
    expect(await exited).toEqual([3, null])
    expect(readKeeperInfo(dir)).toMatchObject({ exit: { code: 3, signal: null }, endedBy: 'child' })
    const late = await attach(sock, dir)
    const lateExit = new Promise<number | null>(resolve => { late.onExit(code => { resolve(code) }) })
    late.onOut(() => {})
    expect(await lateExit).toBe(3)
  })

  it('ends Claude on a kill message and records who ended it', async () => {
    const { dir, sock } = startKeeper()
    const connection = await attach(sock, dir)
    // Wait until the stand-in runs its script, so its SIGTERM handler is set.
    const ready = lines(connection, 1)
    connection.write('ready\n')
    await ready
    const exited = new Promise<string | null>(resolve => { connection.onExit(code => { resolve(String(code)) }) })
    connection.kill()
    expect(await exited).toBe('143')
    expect(readKeeperInfo(dir)?.endedBy).toBe('client')
  })

  it('ends Claude at once when the kill message says so', async () => {
    const { dir, sock } = startKeeper()
    const connection = await attach(sock, dir)
    const ready = lines(connection, 1)
    connection.write('ready\n')
    await ready
    const exited = new Promise<[number | null, string | null]>(resolve => { connection.onExit((code, signal) => { resolve([code, signal]) }) })
    connection.kill(true)
    // The stand-in answers SIGTERM with exit code 143.
    expect(await exited).toEqual([null, 'SIGKILL'])
    expect(readKeeperInfo(dir)?.endedBy).toBe('client')
  })

  it('ignores SIGTERM to itself, so a service stop does not end Claude', async () => {
    const { dir, sock, keeper } = startKeeper()
    const connection = await attach(sock, dir)
    keeper.kill('SIGTERM')
    await new Promise(resolve => setTimeout(resolve, 200))
    const got = lines(connection, 1)
    connection.write('still\n')
    expect(await got).toEqual([['echo:still', 1]])
  })

  it('ends Claude after orphanMs with nobody attached and no output', async () => {
    const { dir, sock } = startKeeper({ orphanMs: 600 })
    const connection = await attach(sock, dir)
    const ready = lines(connection, 1)
    connection.write('ready\n')
    await ready
    connection.close()
    await until(() => readKeeperInfo(dir)?.exit != null, 1_400)
    expect(readKeeperInfo(dir)).toMatchObject({ endedBy: 'orphan', exit: { code: 0 } })
  })

  it('bounds the orphan lifetime even when Claude keeps writing', async () => {
    const { dir, sock } = startKeeper({ orphanMs: 600 })
    const connection = await attach(sock, dir)
    const ready = lines(connection, 3)
    connection.write('stream\n')
    expect((await ready).at(-1)?.[0]).toBe('tick')
    connection.close()
    await new Promise(resolve => setTimeout(resolve, 950))
    expect(readKeeperInfo(dir)?.exit, 'output extends the idle limit').toBeNull()
    await until(() => readKeeperInfo(dir)?.exit != null, 2_000)
    expect(readKeeperInfo(dir)).toMatchObject({ endedBy: 'orphan', exit: { code: 0 } })
  })

  it('continues the handshake when the keeper record cannot be written', async () => {
    const { dir, sock } = startKeeper()
    const first = await attach(sock, dir)
    mkdirSync(join(dir, 'keeper.json.tmp'))
    const detached = new Promise<void>(resolve => { first.onExit(() => { resolve() }) })
    first.close()
    await detached
    const second = await attachKeeper(sock, 1_000, dir)
    connections.push(second)
    const reply = lines(second, 1)
    second.write('ready\n')
    expect(await reply).toEqual([['echo:ready', 1]])
    const ended = new Promise<void>(resolve => { second.onExit(() => { resolve() }) })
    second.kill(true)
    await ended
    expect(readFileSync(join(dir, 'keeper.log'), 'utf8')).toContain('cannot write keeper info')
  })

  it('refuses a competing attach without disconnecting the live Host', async () => {
    const { dir, sock } = startKeeper()
    const owner = await attach(sock, dir)
    await expect(attachKeeper(sock, 300, dir)).rejects.toThrow(/busy|attached/)
    const reply = lines(owner, 1)
    owner.write('still attached\n')
    expect(await reply).toEqual([['echo:still attached', 1]])
  })

  it('gives the last output to a Host that connects after Claude exits and before its pipe closes', async () => {
    const source = `
      require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 5000)'], {
        stdio: ['ignore', 'ignore', 'inherit']
      }).unref()
      process.stdout.write('final answer\\n')
    `
    const { dir, sock } = startKeeper({ args: ['-e', source] })
    await until(() => readKeeperInfo(dir)?.endedBy === 'child')
    expect(readKeeperInfo(dir)?.exit).toBeNull()
    const connection = await attach(sock, dir)
    expect(await lines(connection, 1)).toEqual([['final answer', 1]])
  })

  it('protects an owner between connects and releases the claim if it dies before adoption', async () => {
    const { dir, sock } = startKeeper()
    await until(() => existsSync(sock))
    const source = `
      const socket = require('node:net').connect(process.argv[1])
      const owner = { pid: process.pid, start: null, home: process.argv[2] }
      socket.write(JSON.stringify({ t: 'hello', owner }) + '\\n')
      socket.once('data', () => socket.end())
      socket.once('close', () => process.send('claimed'))
      process.on('message', () => process.exit(0))
    `
    const claimant = spawn(process.execPath, ['-e', source, sock, dshHomePath()], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] })
    keepers.push(claimant)
    await new Promise(resolve => { claimant.once('message', resolve) })
    await expect(attachKeeper(sock, 300, dir)).rejects.toThrow(/busy|attached/)
    const died = new Promise(resolve => { claimant.once('exit', resolve) })
    claimant.send('exit')
    await died
    const next = await attach(sock, dir)
    const reply = lines(next, 1)
    next.write('survived\n')
    expect(await reply).toEqual([['echo:survived', 1]])
  })

  it('reports a Claude binary that is not found as an exit', async () => {
    const { dir } = startKeeper({ command: '/nonexistent/claude' })
    await until(() => readKeeperInfo(dir)?.exit != null)
    expect(readKeeperInfo(dir)).toMatchObject({ exit: { code: -1 }, endedBy: 'child' })
  })

  it('refuses a socket path longer than the unix limit before starting Claude', async () => {
    const { dir, keeper } = startKeeper({ sock: join(tmpdir(), 'x'.repeat(120)) })
    const code = await new Promise<number | null>(resolve => { keeper.once('exit', resolve) })
    expect(code).toBe(78)
    expect(readKeeperInfo(dir)).toBeUndefined()
    expect(existsSync(join(dir, 'keeper.log'))).toBe(true)
  })

  it('rejects an attach to a keeper that never answers, with its last log line', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dshc-k-'))
    dirs.push(dir)
    writeFileSync(join(dir, 'keeper.log'), 'x start\ny socket path is too long\n')
    await expect(attachKeeper(join(dir, 'keeper.sock'), 300, dir)).rejects.toThrow(/socket path is too long/)
  })
})
