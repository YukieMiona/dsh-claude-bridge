import { mkdtemp, readFile, readdir, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { ClaudeSidecarRepository, parseClaudeSidecar } from '../src/sidecar.ts'
import { exportSidecars } from '../scripts/export-sidecars-v1.mts'

const probe = vi.hoisted(() => ({
  bytes: 0, historyWrites: 0, failTarget: '', failHistory: false,
  beforeHistoryRead: undefined as (() => Promise<void>) | undefined,
}))
vi.mock('node:fs/promises', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...fs,
    async writeFile(...args: Parameters<typeof fs.writeFile>) {
      await fs.writeFile(...args)
      if (String(args[0]).endsWith('.tmp')) probe.bytes += (await fs.stat(String(args[0]))).size
    },
    async readFile(...args: Parameters<typeof fs.readFile>) {
      if (String(args[0]).endsWith('.history')) {
        const once = probe.beforeHistoryRead
        probe.beforeHistoryRead = undefined
        await once?.()
      }
      return fs.readFile(...args)
    },
    async rename(...args: Parameters<typeof fs.rename>) {
      if (String(args[1]).endsWith('.history')) {
        if (probe.failHistory) throw new Error('history failure')
        probe.historyWrites++
      }
      if (args[1] === probe.failTarget) throw new Error('injected rename failure')
      return fs.rename(...args)
    },
  }
})

const roots: string[] = []
const id = 'large-session'
const name = `${Buffer.from(id).toString('base64url')}.json`
const row = (ordinal: number, text = 'a'.repeat(960)) => ({
  turn: 1, step: 1, ordinal, kind: 'text' as const, text,
})

async function seed(count = 1024) {
  const root = await mkdtemp(join(tmpdir(), 'sidecar-writes-'))
  roots.push(root)
  const head = join(root, name)
  const activities = Array.from({ length: count }, (_, i) => row(i, count > 1024 ? 'item' : undefined))
  const body = JSON.stringify({ schemaVersion: 1, revision: 20, activities })
  await writeFile(head, body, { mode: 0o600 })
  const open = () => new ClaudeSidecarRepository({ root })
  return { root, head, open, store: open(), bytes: Buffer.byteLength(body) }
}

afterEach(async () => {
  probe.failTarget = ''
  probe.failHistory = false
  probe.beforeHistoryRead = undefined
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

it('does not republish the entire history for each awaited activity', async () => {
  const { root, open, store, bytes } = await seed()
  probe.bytes = 0
  for (let i = 0; i < 13; i++) await store.appendActivity(id, row(1024 + i))
  const files = await readdir(root)
  expect(files).toContain(name)
  if (process.platform !== 'win32') {
    for (const file of files) expect((await stat(join(root, file))).mode & 0o777).toBe(0o600)
  }
  const restored = await open().read(id)
  expect(restored.revision).toBe(33)
  expect(restored.activities).toHaveLength(1037)
  expect(restored.activities.at(-1)).toMatchObject(row(1036))
  expect(probe.bytes).toBeGreaterThan(bytes)
  expect(probe.bytes).toBeLessThan(2 * bytes)
  expect(files).toHaveLength(2)
}, 30_000)

it('restores interleaved text, tasks, binding and ordered activity across cold reads', async () => {
  const { store, open, root } = await seed(300)
  await Promise.all([
    store.read(id),
    store.appendActivity(id, row(301)),
    store.appendActivity(id, row(300)),
    store.writeTasks(id, [{ taskId: 'build', description: 'compile', status: 'running' }]),
    store.writeBinding(id, { claudeSessionId: 'session', cwd: '/workspace' }),
  ])
  const reloaded = open()
  expect(await reloaded.read(id)).toEqual(await store.read(id))
  reloaded.appendTranscriptText(id, row(302, 'draft'))
  await reloaded.flushTranscriptText(id)
  await reloaded.writePermissionMode(id, 'plan')
  const next = await open().read(id)
  expect(next.revision).toBe(26)
  expect(next.activities.slice(-3).map(v => v.ordinal)).toEqual([300, 301, 302])
  expect(next.activities.at(-1)?.text).toBe('draft')
  expect(next.permissionMode).toBe('plan')
  expect(next.tasks?.tasks[0]?.taskId).toBe('build')
  expect(next.binding?.cwd).toBe('/workspace')
  expect(await readdir(root)).toHaveLength(2)
})

it('keeps a repeatedly edited earlier ordinal hot and removes discarded rows on rewind', async () => {
  const { store, open, root, bytes } = await seed(300)
  await store.appendActivity(id, row(300))
  await store.appendActivity(id, row(5, 'late result'))
  const reload = open()
  probe.bytes = 0
  await reload.appendActivity(id, row(5, 'edited'))
  await reload.appendActivity(id, row(5, 'final'))
  expect(probe.bytes).toBeLessThan(bytes)
  expect((await open().read(id)).activities[5]?.text).toBe('final')
  await reload.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  expect((await open().read(id)).activities).toEqual([])
  expect(await readdir(root)).toEqual([name])
})

it('does not publish or notify if the new history succeeds but the head rename fails', async () => {
  const { store, open, root, head } = await seed(300)
  const before = await store.appendActivity(id, row(300))
  const files = await readdir(root)
  const listener = vi.fn()
  store.subscribe(id, listener)
  probe.failTarget = head
  await expect(store.appendActivity(id, row(2, 'changed'))).rejects.toThrow('injected rename failure')
  expect(await readdir(root)).toEqual(files)
  expect(listener).not.toHaveBeenCalled()
  expect(await open().read(id)).toEqual(before)
  probe.failTarget = ''
  await store.appendActivity(id, row(301))
  const saved = await open().read(id)
  expect(saved.revision).toBe(before.revision + 1)
  expect(saved.activities[2]?.text).toBe(row(2).text)
})

it('rejects missing, corrupt or misdirected history instead of loading a partial session', async () => {
  const { store, open, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  const data = await readFile(path)
  await writeFile(path, '[]')
  const reader = open()
  await expect(reader.read(id)).rejects.toThrow('checksum')
  await rm(path)
  await expect(reader.read(id)).rejects.toMatchObject({ code: 'ENOENT' })
  await writeFile(path, data)
  expect((await reader.read(id)).activities).toHaveLength(301)
  const parsed = JSON.parse(await readFile(head, 'utf8'))
  await writeFile(head, JSON.stringify({ ...parsed, history: '../outside' }))
  await expect(open().read(id)).rejects.toThrow('invalid history digest')
})

it('redacts both files and keeps the history specific to one session', async () => {
  const { store, root, open } = await seed(300)
  await store.appendActivity(id, row(0, 'token=fixture-value'))
  await store.appendActivity(id, row(301, 'token=fixture-value'))
  const files = await readdir(root)
  expect(files).toHaveLength(2)
  for (const file of files) expect(await readFile(join(root, file), 'utf8')).not.toContain('fixture-value')
  await writeFile(join(root, `${Buffer.from('other').toString('base64url')}.json`), await readFile(join(root, name)))
  await expect(open().read('other')).rejects.toMatchObject({ code: 'ENOENT' })
})

it('rolls the history on large text and preserves the exact activity cap after a cold start', async () => {
  const { store, root, open } = await seed(10_000)
  await store.writeBinding(id, { claudeSessionId: 'session', cwd: '/workspace' })
  await store.appendActivity(id, row(10_000))
  const first = await open().read(id)
  expect(first.activities).toHaveLength(9_000)
  expect(first.activities[0]?.ordinal).toBe(1001)
  for (let i = 1; i <= 6; i++) await store.appendActivity(id, row(10_000 + i, 'x'.repeat(60_000)))
  expect(await readdir(root)).toHaveLength(2)
  expect(await open().read(id)).toEqual(await store.read(id))
}, 60_000)

it('exports a complete single-file v1 projection without overwriting either directory', async () => {
  const { store, root, head } = await seed(300)
  const target = await mkdtemp(join(tmpdir(), 'sidecar-export-'))
  roots.push(target)
  const destination = join(target, 'copy')
  const saved = await store.appendActivity(id, row(300))
  const before = await readFile(head, 'utf8')
  expect(await exportSidecars(root, destination)).toBe(1)
  expect(await readdir(destination)).toEqual([name])
  expect(parseClaudeSidecar(JSON.parse(await readFile(join(destination, name), 'utf8')))).toEqual(saved)
  await expect(exportSidecars(root, destination)).rejects.toThrow('Destination exists')
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects a version mismatch instead of silently treating the head as a complete v1 document', async () => {
  const { store, head, open } = await seed(300)
  await store.appendActivity(id, row(300))
  const doc = JSON.parse(await readFile(head, 'utf8'))
  await writeFile(head, JSON.stringify({ ...doc, schemaVersion: 1 }))
  await expect(open().read(id)).rejects.toThrow('invalid sidecar')
})

it.each(['missing', 'changed'])('rejects writes against %s cached history', async mode => {
  const { store, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const before = await readFile(head, 'utf8')
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  if (mode === 'missing') await rm(path)
  else await writeFile(path, '[]')
  await expect(store.appendActivity(id, row(301))).rejects.toThrow()
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects same-size history damage with the original timestamp', async () => {
  const { store, open, root, head } = await seed(300)
  await store.appendActivity(id, row(300))
  const path = join(root, (await readdir(root)).find(f => f.endsWith('.history'))!)
  const original = await readFile(path, 'utf8')
  const before = await readFile(head, 'utf8')
  const time = new Date(1_700_000_000_000)
  await utimes(path, time, time)
  const writer = open()
  await writer.read(id)
  const changed = original.replace('aaaa', 'baaa')
  expect(changed === original).toBe(false)
  await writeFile(path, changed)
  await utimes(path, time, time)
  await expect(writer.appendActivity(id, row(301))).rejects.toThrow('checksum')
  expect(await readFile(head, 'utf8')).toBe(before)
})

it('rejects export into the source through a symlinked parent', async () => {
  const { root } = await seed(1)
  const base = await mkdtemp(join(tmpdir(), 'sidecar-alias-'))
  roots.push(base)
  const alias = join(base, 'alias')
  await symlink(root, alias, 'junction')
  await expect(exportSidecars(root, join(alias, 'inside'))).rejects.toThrow('outside the source')
  expect(await readdir(root)).toEqual([name])
})

it('does not overwrite a rewind from another repository with a stale cached generation', async () => {
  const { store, open } = await seed(300)
  await store.appendActivity(id, row(300))
  const stale = open()
  await stale.read(id)
  await store.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  await expect(stale.appendActivity(id, row(301))).rejects.toThrow()
  expect((await open().read(id)).activities).toEqual([])
})

it('reopens the head when the previous generation retires during a cold read', async () => {
  const { store, open } = await seed(300)
  await store.appendActivity(id, row(300))
  probe.beforeHistoryRead = async () => {
    await store.writeRewind(id, { ranges: [], anchors: [], snapshots: [] }, 1)
  }
  expect((await open().read(id)).activities).toEqual([])
})

it('rejects a failed explicit transcript flush and keeps the text for retry', async () => {
  const { store, open } = await seed(256)
  store.appendTranscriptText(id, row(256))
  probe.failHistory = true
  await expect(store.flushTranscriptText(id)).rejects.toThrow('history failure')
  expect((await open().read(id)).activities).toHaveLength(256)
  probe.failHistory = false
  await store.flushTranscriptText(id)
  expect((await open().read(id)).activities).toHaveLength(257)
})

it('sorts late warnings before deduplicating their titles', async () => {
  const { store, open } = await seed(300)
  const warning = (ordinal: number) => ({ turn: 1, step: 1, ordinal, kind: 'warning' as const, title: 'Unknown Claude SDK message: example' })
  await store.appendActivity(id, warning(50))
  await store.appendActivity(id, warning(5))
  const next = await open().read(id)
  expect(next.activities.filter(v => v.kind === 'warning').map(v => v.ordinal)).toEqual([5])
})

it('amortizes multibyte text and repeated late edits across history rotations', async () => {
  const { store, open } = await seed(0)
  const large = '例'.repeat(60_000)
  probe.historyWrites = 0
  for (let i = 0; i < 10; i++) await store.appendActivity(id, row(i, large))
  const writes = probe.historyWrites
  for (let i = 0; i < 3; i++) await store.appendActivity(id, row(5, large + String(i)))
  expect(probe.historyWrites - writes).toBeLessThanOrEqual(1)
  expect(writes).toBeLessThan(5)
  expect((await open().read(id)).activities[5]?.text).toBe(large + '2')
}, 30_000)
