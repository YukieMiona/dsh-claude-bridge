/** Export a stopped Host's plugin sidecars to a new directory for an older build. */
import { lstat, mkdir, readdir, realpath, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ClaudeSidecarRepository } from '../src/sidecar.ts'

export async function exportSidecars(source: string, destination: string): Promise<number> {
  const root = await realpath(source)
  const requested = resolve(destination)
  const target = join(await realpath(dirname(requested)), basename(requested))
  const entries = await readdir(root, { withFileTypes: true })
  const names = entries.filter(file => file.name.endsWith('.json'))
  if (!names.length) throw new Error('No sidecar heads found')
  const partial = `${target}.partial`
  const path = relative(root, target)
  if (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep)) {
    throw new Error('Use a destination outside the source')
  }
  const existing = await lstat(target).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (existing) throw new Error('Destination exists')
  await mkdir(partial, { mode: 0o700 })
  for (const file of names) {
    const id = Buffer.from(file.name.slice(0, -5), 'base64url').toString('utf8')
    if (!file.isFile() || !id || `${Buffer.from(id).toString('base64url')}.json` !== file.name) {
      throw new Error('Invalid sidecar filename')
    }
    const before = await lstat(join(root, file.name), { bigint: true })
    const projection = await new ClaudeSidecarRepository({ root }).read(id)
    const after = await lstat(join(root, file.name), { bigint: true })
    if (before.ino !== after.ino || before.mtimeNs !== after.mtimeNs) throw new Error('Source changed during export')
    await writeFile(join(partial, file.name), `${JSON.stringify(projection)}\n`, { mode: 0o600, flag: 'wx' })
  }
  await rename(partial, target)
  return names.length
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , source, destination] = process.argv
  if (!source || !destination || process.argv.length !== 4) throw new Error('Expected source and new destination directories')
  console.log(`Exported ${await exportSidecars(source, destination)} version 1 sidecars`)
}
