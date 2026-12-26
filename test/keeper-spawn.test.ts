import { spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SpawnOptions } from '@anthropic-ai/claude-agent-sdk'
import { dropKeeperSpec, keeperHost, readKeeperInfo, writeKeeperSpec } from '../src/keeper-client.ts'
import { dshHomePath } from '@deepseek-ai/dsh-home-paths'
import { detachedKeepers, KEEPER_ORPHAN_MS, KeeperClaudeProcess, keeperSupported, pruneKeeperDirs, startKeeper } from '../src/keeper-spawn.ts'
import { dirname } from 'node:path'
import { processStart } from '../src/keeper.ts'
import { createManagedClaudeSpawner } from '../src/spawn.ts'

const ENTRY = join(import.meta.dirname, '..', 'src', 'keeper.ts')

/** Echoes stdin lines, reports one env variable, exits 143 on SIGTERM. */
const FAKE_CLAUDE = `
const rl = require('node:readline').createInterface({ input: process.stdin })
rl.on('line', line => {
  if (line === 'env') { process.stdout.write('env:' + (process.env.DSHC_PROBE ?? '') + '\\n'); return }
  if (line === 'warn') { process.stderr.write('careful\\n'); return }
  if (line.startsWith('raw ')) { process.stdout.write(line.slice(4) + '\\n'); return }
  process.stdout.write('echo:' + line + '\\n')
})
rl.on('close', () => process.exit(0))
process.on('SIGTERM', () => process.exit(143))
`

const roots: string[] = []
const processes: KeeperClaudeProcess[] = []

afterEach(async () => {
  for (const kept of processes.splice(0)) {
    kept.kill('SIGTERM')
    await kept.waitForExit(AbortSignal.timeout(8_000)).catch(() => undefined)
  }
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function fixture(): { root: string; script: string } {
  const root = mkdtempSync(join(tmpdir(), 'dshc-ks-'))
  roots.push(root)
  const script = join(root, 'fake-claude.cjs')
  writeFileSync(script, FAKE_CLAUDE)
  return { root, script }
}

function start(signal?: AbortSignal, entry = ENTRY): KeeperClaudeProcess {
  const { root, script } = fixture()
  const kept = new KeeperClaudeProcess(startKeeper(
    { command: process.execPath, args: [script], cwd: root, env: { PATH: process.env.PATH ?? '' }, sessionId: 's1' },
    { root, entry, scope: false },
  ), signal)
  processes.push(kept)
  return kept
}

function nextLines(kept: KeeperClaudeProcess, count: number): Promise<string[]> {
  const got: string[] = []
  const reader = createInterface({ input: kept.stdout })
  return new Promise(resolve => {
    reader.on('line', line => {
      got.push(line)
      if (got.length === count) {
        reader.close()
        resolve(got)
      }
    })
  })
}

describe('Claude through a keeper', () => {
  it('times only the accepted initialize handoff and its matching control response', async () => {
    for (const accepted of [false, true]) {
      let send: (line: string, n: number) => void = () => { throw new Error('not connected') }
      const writes: string[] = []
      const connection = {
        hello: { pid: 1, claudePid: 2, buffered: 0, dropped: 0 },
        write(line: string) { writes.push(line); return accepted },
        onOut(callback: typeof send) { send = callback }, onErr() {}, onExit() {}, ack() {}, close() {}, kill() {},
      }
      const kept = new KeeperClaudeProcess({ dir: 'fixture', connection: Promise.resolve(connection) })
      const request = JSON.stringify({ type: 'control_request', request_id: 'one', request: { subtype: 'initialize' } })
      const response = (id: string) => JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: id } })
      const lines = [response('other'), response('one'), response('one')]
      const got = nextLines(kept, lines.length)
      const before = performance.now()
      const error = await new Promise<Error | null | undefined>(resolve => { kept.stdin.write(`${request}\n`, resolve) })
      expect(Boolean(error)).toBe(!accepted)
      send(lines[0]!, 1)
      expect(kept.initializeSpan).toBeUndefined()
      send(lines[1]!, 2)
      const span = kept.initializeSpan
      if (accepted) {
        expect(span?.sent).toBeGreaterThanOrEqual(before)
        expect(span?.received).toBeGreaterThanOrEqual(span!.sent)
        expect(Object.keys(span!).sort()).toEqual(['received', 'sent'])
      } else expect(span).toBeUndefined()
      send(lines[2]!, 3)
      expect(kept.initializeSpan).toEqual(span)
      expect(await got).toEqual(lines)
      expect(writes).toEqual([`${request}\n`])
    }
  })

  it('times the matching handoff through the keeper without adding an SDK line', async () => {
    const kept = start()
    const got = nextLines(kept, 3)
    const timing = {}
    kept.measurePrompt('sample-id', timing, performance.now())
    const lines = [
      JSON.stringify({ type: 'control_request', uuid: 'sample-id' }),
      JSON.stringify({ type: 'user', uuid: 'other' }),
      JSON.stringify({ type: 'user', uuid: 'sample-id' }),
    ]
    for (const line of lines) kept.stdin.write(`${line}\n`)
    expect(await got).toEqual(lines.map(line => `echo:${line}`))
    expect(timing).toEqual({ sdkWriteMs: expect.any(Number), keeperWriteMs: expect.any(Number) })
    expect(kept.exitCode).toBeNull()
  })

  it('reports no handoff write for a closed socket and needs no reply from a legacy keeper', async () => {
    for (const accepted of [false, true]) {
      const writes: string[] = []
      const connection = {
        hello: { pid: 1, claudePid: 2, buffered: 0, dropped: 0 },
        write(line: string) { writes.push(line); return accepted },
        onOut() {}, onErr() {}, onExit() {}, ack() {}, close() {}, kill() {},
      }
      const kept = new KeeperClaudeProcess({ dir: 'fixture', connection: Promise.resolve(connection) })
      const timing = {}
      kept.measurePrompt('sample-id', timing, performance.now())
      const line = JSON.stringify({ type: 'user', uuid: 'sample-id' }) + '\n'
      const error = await new Promise<Error | null | undefined>(resolve => { kept.stdin.write(line, resolve) })
      expect(Boolean(error)).toBe(!accepted)
      expect(writes).toEqual([line])
      expect(timing).toEqual(accepted ? { sdkWriteMs: expect.any(Number) } : {})
    }
  })

  it('forwards partial handoff frames without guessing the prompt or mixing the next sample', async () => {
    const kept = start()
    const got = nextLines(kept, 2)
    const missed = {}, next = {}
    kept.measurePrompt('split', missed, performance.now())
    const line = '{"type":"user","uuid":"split"}'
    await new Promise<void>(resolve => { kept.stdin.write(line.slice(0, -1), () => resolve()) })
    kept.stdin.write('}\n')
    kept.measurePrompt('fresh', next, performance.now())
    kept.stdin.write('{"type":"user","uuid":"fresh"}\n')
    expect(await got).toEqual([`echo:${line}`, 'echo:{"type":"user","uuid":"fresh"}'])
    expect(missed).toEqual({})
    expect(next).toEqual({ sdkWriteMs: expect.any(Number), keeperWriteMs: expect.any(Number) })
  })

  it('takes stdin written before the keeper answers and reads stdout in order', async () => {
    const kept = start()
    const got = nextLines(kept, 2)
    kept.stdin.write('one\n')
    kept.stdin.write('two\n')
    expect(await got).toEqual(['echo:one', 'echo:two'])
    expect(kept.exitCode).toBeNull()
  })

  it('ends Claude on kill and reports the exit to waiters and listeners', async () => {
    const kept = start()
    const ready = nextLines(kept, 1)
    kept.stdin.write('ready\n')
    await ready
    const exited = new Promise<[number | null, NodeJS.Signals | null]>(resolve => { kept.once('exit', (code, signal) => { resolve([code, signal]) }) })
    expect(kept.kill('SIGTERM')).toBe(true)
    await kept.waitForExit(AbortSignal.timeout(8_000))
    expect(await exited).toEqual([143, null])
    expect(kept.killed).toBe(true)
    expect(kept.kill('SIGTERM')).toBe(false)
  })

  it('ends Claude when the SDK closes stdin', async () => {
    const kept = start()
    const ready = nextLines(kept, 1)
    kept.stdin.write('ready\n')
    await ready
    kept.stdin.end()
    await kept.waitForExit(AbortSignal.timeout(8_000))
    expect(kept.exitCode).toBe(143)
  })

  it('ends Claude when the spawn signal aborts', async () => {
    const abort = new AbortController()
    const kept = start(abort.signal)
    const ready = nextLines(kept, 1)
    kept.stdin.write('ready\n')
    await ready
    abort.abort()
    await kept.waitForExit(AbortSignal.timeout(8_000))
    expect(kept.exitCode).toBe(143)
  })

  it('keeps the stderr tail for the failure message', async () => {
    const kept = start()
    const ready = nextLines(kept, 1)
    kept.stdin.write('warn\n')
    kept.stdin.write('ready\n')
    await ready
    expect(kept.stderrTail()).toBe('careful\n')
  })

  it('reports a keeper that never answers as an error and an exit', async () => {
    const { root } = fixture()
    const missing = join(root, 'no-keeper.mjs')
    const kept = start(undefined, missing)
    const errored = new Promise<Error>(resolve => { kept.once('error', resolve) })
    await kept.waitForExit(AbortSignal.timeout(15_000))
    expect(kept.exitCode).toBe(-1)
    expect((await errored).message).toMatch(/keeper did not answer.*launch: .*no-keeper\.mjs/s)
    // It holds Claude's environment, and no keeper came to read and delete it.
    expect(existsSync(join(kept.dir, 'spec.json'))).toBe(false)
  }, 20_000)

  it('leaves no start file when the start fails at once', () => {
    const { root, script } = fixture()
    const keepers = join(root, 'keepers')
    expect(() => startKeeper({ command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 's1' }, { root: keepers, node: 'no\0node', scope: false })).toThrow()
    const [dir] = readdirSync(keepers)
    expect(readdirSync(join(keepers, dir!))).toEqual(['launch.log'])
  })

  it('leaves no half-written start file, and does not hide the error when one cannot be deleted', () => {
    const { root } = fixture()
    mkdirSync(join(root, 'spec.json', 'in-the-way'), { recursive: true })
    expect(() => { writeKeeperSpec(root, { command: 'claude', args: [], cwd: root, env: { KEY: 'not-a-real-key' }, sessionId: 's1' }) }).toThrow()
    expect(readdirSync(root).some(name => name.endsWith('.tmp'))).toBe(true)
    dropKeeperSpec(root)
    expect(readdirSync(root).filter(name => name.endsWith('.tmp'))).toEqual([])
  })

  it.each(['inherited stderr', 'slow shutdown', 'reused keeper PID'])('restarts a session despite %s', async reason => {
    const { root, script } = fixture()
    const spec = { command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 'restart' }
    const launch = { root, scope: false, entry: ENTRY }
    const begin = (args = spec.args) => {
      const kept = new KeeperClaudeProcess(startKeeper({ ...spec, args }, launch))
      processes.push(kept)
      return kept
    }
    if (reason === 'reused keeper PID') {
      const stale = join(root, 'stale')
      mkdirSync(stale)
      writeFileSync(join(stale, 'keeper.json'), JSON.stringify({
        pid: process.pid, keeperStart: '0', sessionId: spec.sessionId, owner: keeperHost(), attached: true, exit: null,
      }))
    } else if (reason === 'inherited stderr') {
      const old = begin(['-e', `
        require('node:child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 3500)'], {
          stdio: ['ignore', 'ignore', 'inherit']
        }).unref()
        process.stdout.write('final answer\\n')
      `])
      expect(await nextLines(old, 1)).toEqual(['final answer'])
      const pid = readKeeperInfo(old.dir)!.claudePid!
      await vi.waitFor(() => { expect(() => process.kill(pid, 0)).toThrow() }, { timeout: 2_000 })
    } else {
      const old = begin(['-e', `
        process.on('SIGTERM', () => {})
        process.stdin.on('data', () => require('node:fs').writeFileSync('late-prompt', 'received'))
        process.stdout.write('ready\\n')
      `])
      await nextLines(old, 1)
      old.kill('SIGTERM')
      await vi.waitFor(() => { expect(readKeeperInfo(old.dir)?.endedBy).toBe('client') })
      old.stdin.write('late\n')
    }
    const next = begin()
    const reply = nextLines(next, 1)
    next.stdin.write('new turn\n')
    expect(await reply).toEqual(['echo:new turn'])
    expect(existsSync(join(root, 'late-prompt'))).toBe(false)
  }, 12_000)

  it.runIf(process.platform === 'linux')('starts again when the keeper, its Claude and its Host ended but were never collected', async () => {
    const { root, script } = fixture()
    // The shell becomes a sleep, which never collects its ended child.
    const parent = spawn('sh', ['-c', 'true & echo $!; exec sleep 30'], { stdio: ['ignore', 'pipe', 'ignore'] })
    try {
      const pid = Number(await new Promise<string>(resolve => { parent.stdout.once('data', (data: Buffer) => { resolve(data.toString()) }) }))
      await vi.waitFor(() => { expect(readFileSync(`/proc/${String(pid)}/stat`, 'utf8')).toMatch(/\) Z /) })
      const start = processStart(pid)
      const left = join(root, 'left')
      mkdirSync(left)
      writeFileSync(join(left, 'keeper.json'), JSON.stringify({
        pid, keeperStart: start, claudePid: pid, sessionId: 'same', owner: { ...keeperHost(), pid, start }, attached: true, exit: null, endedBy: null,
      }))
      const kept = new KeeperClaudeProcess(startKeeper({ command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 'same' }, { root, scope: false, entry: ENTRY }))
      processes.push(kept)
      const reply = nextLines(kept, 1)
      kept.stdin.write('again\n')
      expect(await reply).toEqual(['echo:again'])
    } finally {
      parent.kill()
    }
  })

  it('refuses a second start before the first keeper can report its PID', async () => {
    const { root, script } = fixture()
    const spec = { command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 'same' }
    const launch = { root, scope: false, entry: ENTRY }
    const first = new KeeperClaudeProcess(startKeeper(spec, launch))
    processes.push(first)
    expect(() => { processes.push(new KeeperClaudeProcess(startKeeper(spec, launch))) }).toThrow(/keeper/)
    const reply = nextLines(first, 1)
    first.stdin.write('only one\n')
    expect(await reply).toEqual(['echo:only one'])
  })

  it.each([undefined, { pid: process.ppid, start: null }])('warns and starts separately for a legacy keeper or missing process start time: %j', async owner => {
    const { root, script } = fixture()
    const legacy = join(root, 'legacy')
    mkdirSync(legacy)
    const info = { pid: process.pid, sessionId: 'same', exit: null, ...(owner && { owner: { ...owner, home: dshHomePath() }, attached: false }) }
    writeFileSync(join(legacy, 'keeper.json'), JSON.stringify(info))
    writeFileSync(join(legacy, 'recovery.json'), JSON.stringify({ sessionId: 'same', model: 'default', midTurn: true, promptUuids: [] }))
    expect(detachedKeepers(root)).toEqual([])
    const spec = { command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 'same' }
    const logs: string[] = []
    const next = new KeeperClaudeProcess(startKeeper(spec, { root, scope: false, entry: ENTRY, log: line => { logs.push(line) } }))
    processes.push(next)
    const reply = nextLines(next, 1)
    next.stdin.write('new\n')
    expect(await reply).toEqual(['echo:new'])
    expect(logs.filter(line => line.includes('legacy'))).toHaveLength(1)
  })

  it('distinguishes a reused owner PID from a live owner and a different DSH home', () => {
    const { root } = fixture()
    const dir = join(root, 'detached')
    mkdirSync(dir)
    const record = { sessionId: 'same', model: 'default', midTurn: true, promptUuids: ['alpha'] }
    writeFileSync(join(dir, 'recovery.json'), JSON.stringify(record))
    const scan = (home: string, start: string) => {
      const owner = { home, start, pid: process.ppid }
      writeFileSync(join(dir, 'keeper.json'), JSON.stringify({ pid: process.pid, sessionId: 'same', attached: false, owner, exit: null }))
      return detachedKeepers(root)
    }
    expect(scan(join(root, 'other-home'), '0')).toEqual([])
    if (!existsSync(`/proc/${String(process.ppid)}/stat`)) {
      expect(scan(dshHomePath(), '0')).toEqual([])
      return
    }
    const stat = readFileSync(`/proc/${String(process.ppid)}/stat`, 'utf8')
    const start = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19]!
    expect(scan(dshHomePath(), start)).toEqual([])
    expect(scan(dshHomePath(), `${start}0`)[0]?.record).toEqual(record)
  })

  it('gives the keeper an orphan limit, so a Host that dies without unloading does not leave Claude running', () => {
    const { root, script } = fixture()
    const started = startKeeper({ command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 's1' }, { root, entry: join(root, 'idle.cjs'), scope: false, attachTimeoutMs: 1 })
    started.connection.catch(() => undefined)
    // The keeper never ran (no entry), so the spec is still there to read.
    expect(JSON.parse(readFileSync(join(started.dir, 'spec.json'), 'utf8'))).toMatchObject({ orphanMs: KEEPER_ORPHAN_MS })
  })

  it('stops a keeper that starts but never answers', async () => {
    const { root, script } = fixture()
    const idle = join(root, 'idle.cjs')
    writeFileSync(idle, "require('node:fs').writeFileSync('pid', String(process.pid)); setInterval(() => {}, 1000)")
    const kept = new KeeperClaudeProcess(startKeeper(
      { command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 's1' },
      { root, entry: idle, scope: false, attachTimeoutMs: 1_000 },
    ))
    await kept.waitForExit(AbortSignal.timeout(8_000))
    const pid = Number(readFileSync(join(kept.dir, 'pid'), 'utf8'))
    await new Promise(resolve => setTimeout(resolve, 100))
    expect(() => process.kill(pid, 0)).toThrow()
  })

  it('refuses a keeper root that others can open', () => {
    const { root, script } = fixture()
    const shared = join(root, 'shared')
    mkdirSync(shared)
    chmodSync(shared, 0o777)
    expect(() => startKeeper({ command: process.execPath, args: [script], cwd: root, env: {}, sessionId: 's1' }, { root: shared, scope: false }))
      .toThrow(/not a private directory/)
    expect(existsSync(join(shared, 'x'))).toBe(false)
  })

  it('acknowledges a message line only once the plugin consumed it, and control lines with it', async () => {
    const kept = start()
    const got = nextLines(kept, 3)
    kept.stdin.write('raw {"type":"assistant"}\n')
    kept.stdin.write('raw {"type":"control_response"}\n')
    kept.stdin.write('raw {"type":"result"}\n')
    await got
    const { attachKeeper } = await import('../src/keeper-client.ts')
    kept.consumed()
    // The result is not consumed: a Host that unloads now leaves it to replay.
    await new Promise(resolve => setTimeout(resolve, 100))
    kept.detach()
    await new Promise(resolve => setTimeout(resolve, 100))
    const next = await attachKeeper(join(kept.dir, 'keeper.sock'), 5_000, kept.dir)
    try {
      expect(next.hello.buffered).toBe(1)
      const replay = await new Promise<string>(resolve => { next.onOut(line => { resolve(line) }) })
      expect(replay).toBe('{"type":"result"}')
    } finally {
      // Detached: afterEach cannot end it through `kept`.
      next.kill()
      await new Promise(resolve => setTimeout(resolve, 300))
      next.close()
    }
  })

  it('keeps a control request from Claude until the SDK answers it', async () => {
    const kept = start()
    const { attachKeeper } = await import('../src/keeper-client.ts')
    const buffered = async (): Promise<number> => {
      kept.detach()
      await new Promise(resolve => setTimeout(resolve, 100))
      const next = await attachKeeper(join(kept.dir, 'keeper.sock'), 5_000, kept.dir)
      try {
        return next.hello.buffered
      } finally {
        next.kill()
        await new Promise(resolve => setTimeout(resolve, 300))
        next.close()
      }
    }
    const got = nextLines(kept, 2)
    kept.stdin.write('raw {"type":"control_request","request_id":"r1","request":{"subtype":"can_use_tool"}}\n')
    kept.stdin.write('raw {"type":"control_request","request_id":"r2","request":{"subtype":"can_use_tool"}}\n')
    await got
    // r1 answered, r2 still open (the owner had not answered the prompt).
    const echoed = nextLines(kept, 1)
    kept.stdin.write('{"type":"control_response","response":{"subtype":"success","request_id":"r1","response":{}}}\n')
    await echoed
    await new Promise(resolve => setTimeout(resolve, 100))
    // Kept: r2 and the echo line after it. r1 went with its answer.
    expect(await buffered()).toBe(2)
  })

  it('prunes the directories of keepers that exited and keeps live and starting ones', async () => {
    const live = start()
    const ready = nextLines(live, 1)
    live.stdin.write('ready\n')
    await ready
    const keepers = dirname(live.dir)
    // A keeper whose pid is gone, and a directory with no record yet.
    const exited = join(keepers, 'exited')
    mkdirSync(exited)
    writeFileSync(join(exited, 'keeper.json'), JSON.stringify({ pid: 2 ** 22 + 7, claudePid: 1, sessionId: 's', startedAt: 1, exit: { code: 0, signal: null }, endedBy: 'child' }))
    const unrecorded = join(keepers, 'unrecorded')
    mkdirSync(unrecorded)
    // Now: the record-less one may still be starting, so it stays.
    expect(pruneKeeperDirs(keepers)).toBe(1)
    expect(existsSync(exited)).toBe(false)
    expect(existsSync(unrecorded)).toBe(true)
    expect(existsSync(live.dir)).toBe(true)
    // Eleven minutes on, it is a start that failed.
    expect(pruneKeeperDirs(keepers, Date.now() + 11 * 60_000)).toBe(1)
    expect(existsSync(unrecorded)).toBe(false)
    expect(existsSync(live.dir)).toBe(true)
  })

  it('runs keepers only outside Windows and Electron', () => {
    expect(keeperSupported('linux', undefined)).toBe(true)
    expect(keeperSupported('darwin', undefined)).toBe(true)
    expect(keeperSupported('win32', undefined)).toBe(false)
    expect(keeperSupported('darwin', '39.0.0')).toBe(false)
  })

  it('prunes nothing under a root others can write to', () => {
    const { root } = fixture()
    const shared = join(root, 'shared')
    mkdirSync(join(shared, 'old'), { recursive: true })
    chmodSync(shared, 0o777)
    expect(pruneKeeperDirs(shared, Date.now() + 60 * 60_000)).toBe(0)
    expect(existsSync(join(shared, 'old'))).toBe(true)
  })

  it('rejects a wait that its signal aborts first', async () => {
    const kept = start()
    await expect(kept.waitForExit(AbortSignal.timeout(50))).rejects.toThrow()
  })

  it('is what the spawner returns when a keeper is configured, with the Claude environment in the spec', async () => {
    const { root, script } = fixture()
    const spawner = createManagedClaudeSpawner(
      { spawn: () => { throw new Error('the Host runtime must not be used') } },
      process.execPath,
      undefined,
      { exists: () => false, uid: 1000 },
      { DSHC_PROBE: 'trusted' },
      { root, entry: ENTRY, scope: false, sessionId: 's1' },
    )
    const kept = spawner({ command: process.execPath, args: [script], cwd: root, env: { PATH: process.env.PATH ?? '' }, signal: new AbortController().signal } as SpawnOptions)
    expect(kept).toBeInstanceOf(KeeperClaudeProcess)
    processes.push(kept as KeeperClaudeProcess)
    const got = nextLines(kept as KeeperClaudeProcess, 1)
    kept.stdin.write('env\n')
    expect(await got).toEqual(['env:trusted'])
  })
})
