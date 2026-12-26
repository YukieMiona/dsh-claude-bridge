/** Real Git, a bare remote and a second clone: whether a button of the
 *  repository bar loses a commit is up to Git, not to the arguments it gets. */
import { execFile, execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { Context } from '@deepseek-ai/cordis'
import type { SubprocessHandle, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CLAUDE_REPOSITORY_SETUP_PATH } from '../src/constants.ts'
import { RepositoryActionService, type RepositoryActionRequest, type RepositoryActionResult } from '../src/repository-actions.ts'
import { registerRepositorySetupRoute } from '../src/repository-setup-routes.ts'
import { RepositorySetupService } from '../src/repository-setup.ts'

let home: string
let env: NodeJS.ProcessEnv
let origin: string
let mine: string
let other: string

const git = (cwd: string, ...args: readonly string[]): string =>
  execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
const tip = (cwd: string, ref: string): string => git(cwd, 'rev-parse', ref)
const subjects = (cwd: string, ref: string): readonly string[] => git(cwd, 'log', '--format=%s', ref).split('\n')
const branches = (cwd: string): readonly string[] => git(cwd, 'for-each-ref', '--format=%(refname:short)', 'refs/heads').split('\n')

async function commit(cwd: string, file: string, subject: string): Promise<string> {
  await writeFile(join(cwd, file), `${subject}\n`)
  git(cwd, 'add', file)
  git(cwd, 'commit', '-qm', subject)
  return tip(cwd, 'HEAD')
}

function runtime() {
  const spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
    const [command = '', ...args] = spec.argv
    let stdout = ''
    let stderr = ''
    const done = command === 'gh'
      ? Promise.resolve({ exitCode: 0, signal: null }).then(outcome => { stdout = 'https://github.com/owner/repo/pull/7\n'; return outcome })
      : new Promise<{ exitCode: number; signal: null }>(resolve => {
          const child = execFile(command, args, { cwd: spec.cwd, env: { ...env, ...spec.env }, encoding: 'utf8' }, (error, out, err) => {
            stdout = out
            stderr = err
            resolve({ exitCode: error === null ? 0 : typeof error.code === 'number' ? error.code : 1, signal: null })
          })
          const { stdin } = spec.stdio as { stdin?: 'ignore' | { data: string } }
          if (typeof stdin === 'object') child.stdin?.end(stdin.data)
        })
    return {
      collected: {
        stdout: { readFrom: () => ({ text: stdout, nextOffset: stdout.length, lossy: false }) },
        stderr: { readFrom: () => ({ text: stderr, nextOffset: stderr.length, lossy: false }) },
      },
      done,
    } as unknown as SubprocessHandle
  }
  return { spawn, resolveExecutable: async (name: string) => name }
}

/** What a dialog of the panel does: read the preview, then act on it. */
async function act(cwd: string, request: Partial<RepositoryActionRequest> & Pick<RepositoryActionRequest, 'action'>): Promise<RepositoryActionResult> {
  const service = new RepositoryActionService(runtime(), async () => 'claude')
  const fingerprint = request.action.startsWith('resolve-') ? '' : (await service.preview(cwd)).fingerprint
  return service.execute(cwd, { message: '', includeUnstaged: false, fingerprint, ...request })
}

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'dsh-claude-commit-safety-'))
  const config = join(home, 'gitconfig')
  await writeFile(config, '[user]\n name = T\n email = t@example.invalid\n[init]\n defaultBranch = main\n[advice]\n detachedHead = false\n')
  env = { ...process.env, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' }
  origin = join(home, 'origin.git')
  mine = join(home, 'mine')
  other = join(home, 'other')
  git(home, 'init', '-q', '--bare', origin)
  git(home, 'init', '-q', mine)
  git(mine, 'remote', 'add', 'origin', origin)
  await commit(mine, 'a.txt', 'base')
  git(mine, 'push', '-qu', 'origin', 'main')
  git(home, 'clone', '-q', origin, other)
}, 30_000)

afterEach(async () => {
  await rm(home, { recursive: true, force: true })
})

/** `feature` with one pushed commit, checked out in `mine`. */
async function feature(): Promise<string> {
  git(mine, 'switch', '-q', '--no-track', '-c', 'feature', 'origin/main')
  const pushed = await commit(mine, 'mine.txt', 'my work')
  git(mine, 'push', '-qu', 'origin', 'feature')
  return pushed
}

async function mainMoves(file: string, subject: string): Promise<void> {
  git(other, 'switch', '-q', 'main')
  await commit(other, file, subject)
  git(other, 'push', '-q')
}

async function someoneElsePushes(): Promise<string> {
  git(other, 'fetch', '-q')
  git(other, 'switch', '-q', 'feature')
  const theirs = await commit(other, 'theirs.txt', 'their work')
  git(other, 'push', '-q')
  return theirs
}

describe('update branch by rebase', { timeout: 30_000 }, () => {
  it.each([['fetched', true], ['not fetched', false]])('refuses while the remote has a commit of someone else, %s, and changes nothing', async (_name, fetched) => {
    const before = await feature()
    await mainMoves('main.txt', 'main moves')
    const theirs = await someoneElsePushes()
    if (fetched) git(mine, 'fetch', '-q')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'remote-ahead' })
    expect(tip(origin, 'feature')).toBe(theirs)
    // A branch that was already rewritten could only be put on top of the
    // missing commit together with copies of the commits of main.
    expect(tip(mine, 'feature')).toBe(before)
  })

  it('replaces its own commits on the remote, twice in a row', async () => {
    await feature()
    for (const round of ['one', 'two']) {
      await mainMoves(`${round}.txt`, `main moves ${round}`)
      await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
      expect(tip(origin, 'feature')).toBe(tip(mine, 'feature'))
      expect(subjects(origin, 'feature').slice(0, 2)).toEqual(['my work', `main moves ${round}`])
    }
  })

  it('replaces a pushed commit that was amended here since', async () => {
    await feature()
    git(mine, 'commit', '-q', '--amend', '-m', 'my better work')
    await mainMoves('main.txt', 'main moves')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
    expect(subjects(origin, 'feature')).toEqual(['my better work', 'main moves', 'base'])
  })

  it('replaces an amended commit of a branch that came with the clone', async () => {
    await feature()
    git(other, 'fetch', '-q')
    git(home, 'clone', '-q', origin, 'fresh')
    const fresh = join(home, 'fresh')
    git(fresh, 'switch', '-q', 'feature')
    git(fresh, 'commit', '-q', '--amend', '-m', 'my better work')
    await mainMoves('main.txt', 'main moves')
    await expect(act(fresh, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
    expect(subjects(origin, 'feature')).toEqual(['my better work', 'main moves', 'base'])
  })

  it('refuses to remove a commit of someone else that was pulled and then dropped here', async () => {
    const before = await feature()
    git(other, 'config', 'user.email', 'other@example.invalid')
    const theirs = await someoneElsePushes()
    git(mine, 'pull', '-q', '--ff-only')
    git(mine, 'reset', '-q', '--hard', before)
    await mainMoves('main.txt', 'main moves')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'remote-ahead' })
    expect(tip(origin, 'feature')).toBe(theirs)
    expect(tip(mine, 'feature')).toBe(before)
  })

  it('accepts a commit of someone else that was reworded here', async () => {
    await feature()
    git(other, 'config', 'user.email', 'other@example.invalid')
    await someoneElsePushes()
    git(mine, 'pull', '-q', '--ff-only')
    git(mine, 'commit', '-q', '--amend', '-m', 'their work, reworded')
    await mainMoves('main.txt', 'main moves')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
    expect(subjects(origin, 'feature')).toEqual(['their work, reworded', 'my work', 'main moves', 'base'])
  })

  it('goes back to the commits of the remote when the server refuses the push', async () => {
    const before = await feature()
    await mainMoves('main.txt', 'main moves')
    const hook = join(origin, 'hooks', 'pre-receive')
    await writeFile(hook, '#!/bin/sh\nexit 1\n')
    await chmod(hook, 0o755)
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'push-failed' })
    expect(tip(mine, 'feature')).toBe(before)
    await rm(hook)
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
  })

  it('keeps a commit that was made while the refused push ran', async () => {
    await feature()
    await mainMoves('main.txt', 'main moves')
    const hook = join(mine, '.git', 'hooks', 'pre-push')
    await writeFile(hook, '#!/bin/sh\ngit commit -q --allow-empty -m "made meanwhile"\nexit 1\n')
    await chmod(hook, 0o755)
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'push-failed' })
    expect(subjects(mine, 'feature')).toEqual(['made meanwhile', 'my work', 'main moves', 'base'])
  })

  it('leaves the branch alone that was switched to while the refused push ran', async () => {
    await feature()
    await mainMoves('main.txt', 'main moves')
    const hook = join(mine, '.git', 'hooks', 'pre-push')
    await writeFile(hook, '#!/bin/sh\ngit switch -q -c next\nexit 1\n')
    await chmod(hook, 0o755)
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'push-failed' })
    expect(subjects(mine, 'next')).toEqual(['my work', 'main moves', 'base'])
  })

  it.each([
    ['a commit', 'git commit -q --allow-empty -m "made meanwhile"', 'feature', ['made meanwhile', 'my work', 'base']],
    ['a switch to another branch', 'git switch -q -c next', 'next', ['my work', 'base']],
  ])('rebases nothing after %s during the fetch', async (_name, command, branch, expected) => {
    await feature()
    await mainMoves('main.txt', 'main moves')
    const hook = join(origin, 'hooks', 'pre-receive')
    await writeFile(hook, '#!/bin/sh\nexit 1\n')
    await chmod(hook, 0o755)
    const upload = join(home, 'upload-pack')
    await writeFile(upload, `#!/bin/sh\nif mkdir "${home}/once" 2>/dev/null; then (cd "${mine}" && ${command}); fi\nexec git-upload-pack "$@"\n`)
    await chmod(upload, 0o755)
    git(mine, 'config', 'remote.origin.uploadpack', upload)
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).rejects.toMatchObject({ code: 'repository-changed' })
    expect(subjects(mine, branch)).toEqual(expected)
  })

  it('still works on a branch so old that Git has dropped its reflog', async () => {
    await feature()
    git(mine, 'reflog', 'expire', '--expire=now', '--all')
    await mainMoves('main.txt', 'main moves')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
    expect(subjects(origin, 'feature')).toEqual(['my work', 'main moves', 'base'])
  })

  it('leaves every other branch of the remote alone, also with push.default=matching', async () => {
    await feature()
    git(mine, 'push', '-q', 'origin', 'feature:shared')
    git(mine, 'branch', '-q', '--no-track', 'shared', 'feature')
    git(other, 'fetch', '-q')
    git(other, 'switch', '-q', 'shared')
    const theirs = await commit(other, 'theirs.txt', 'their work')
    git(other, 'push', '-q')
    await mainMoves('main.txt', 'main moves')
    git(mine, 'fetch', '-q')
    git(mine, 'config', 'push.default', 'matching')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: true })
    expect(tip(origin, 'shared')).toBe(theirs)
  })
})

describe('continue a stopped rebase and push', { timeout: 30_000 }, () => {
  async function stoppedRebase(): Promise<void> {
    git(mine, 'switch', '-q', '--no-track', '-c', 'feature', 'origin/main')
    await commit(mine, 'a.txt', 'my work')
    git(mine, 'push', '-qu', 'origin', 'feature')
    await mainMoves('a.txt', 'main moves')
    await expect(act(mine, { action: 'update-branch', baseBranch: 'main' })).resolves.toMatchObject({ pushed: false, conflicts: ['a.txt'] })
    await writeFile(join(mine, 'a.txt'), 'both\n')
    git(mine, 'add', 'a.txt')
  }

  it('keeps a commit that someone else pushed while the rebase was stopped', async () => {
    await stoppedRebase()
    const theirs = await someoneElsePushes()
    git(mine, 'fetch', '-q')
    const refused = await act(mine, { action: 'resolve-continue', push: true }).catch((error: unknown) => error)
    expect(tip(origin, 'feature')).toBe(theirs)
    // The rebase itself is done, and the error names the commit it ended on.
    expect(refused).toMatchObject({ code: 'remote-ahead', commit: tip(mine, 'feature') })
    expect(subjects(mine, 'feature')).toEqual(['my work', 'main moves', 'base'])
  })

  it('replaces its own commits on the remote', async () => {
    await stoppedRebase()
    await expect(act(mine, { action: 'resolve-continue', push: true })).resolves.toMatchObject({ pushed: true })
    expect(subjects(origin, 'feature')).toEqual(['my work', 'main moves', 'base'])
  })
})

describe('push of a branch that was started from the base branch of the remote', { timeout: 30_000 }, () => {
  beforeEach(async () => {
    git(mine, 'switch', '-q', '-c', 'feat', 'origin/main')
    await writeFile(join(mine, 'b.txt'), 'new\n')
  })

  it.each(['simple', 'upstream', 'nothing'])('goes to a branch of its own name with push.default=%s', async pushDefault => {
    git(mine, 'config', 'push.default', pushDefault)
    const main = tip(origin, 'main')
    await expect(act(mine, { action: 'commit-push', message: 'work', includeUnstaged: true })).resolves.toMatchObject({ pushed: true })
    expect(tip(origin, 'main')).toBe(main)
    expect(tip(origin, 'feat')).toBe(tip(mine, 'feat'))
    expect(git(mine, 'rev-parse', '--abbrev-ref', 'feat@{upstream}')).toBe('origin/feat')
  })

  it.each([
    ['branch.feat.pushRemote', 'fork'],
    ['remote.pushDefault', 'fork'],
    ['push.default', 'current'],
  ])('goes to the fork that %s names', async (name, value) => {
    const fork = join(home, 'fork.git')
    git(home, 'clone', '-q', '--bare', origin, fork)
    git(mine, 'remote', 'add', 'fork', fork)
    git(mine, 'fetch', '-q', 'fork')
    git(mine, 'branch', '-q', '--set-upstream-to', 'fork/main')
    git(mine, 'config', name, value)
    await expect(act(mine, { action: 'commit-push', message: 'work', includeUnstaged: true })).resolves.toMatchObject({ pushed: true })
    expect(tip(fork, 'feat')).toBe(tip(mine, 'feat'))
    expect(branches(origin)).not.toContain('feat')
  })

  it('goes to the only remote when none is called origin', async () => {
    git(mine, 'remote', 'rename', 'origin', 'github')
    await expect(act(mine, { action: 'commit-push', message: 'work', includeUnstaged: true })).resolves.toMatchObject({ pushed: true })
    expect(tip(origin, 'feat')).toBe(tip(mine, 'feat'))
  })

  it('goes there too before a pull request is created', async () => {
    git(mine, 'config', 'push.default', 'upstream')
    const main = tip(origin, 'main')
    await expect(act(mine, {
      action: 'create-pr', message: 'work', includeUnstaged: true, prTitle: 'Work', prBody: 'Summary: Work\n\nChanges:\n- Work',
    })).resolves.toMatchObject({ pullRequestUrl: 'https://github.com/owner/repo/pull/7' })
    expect(tip(origin, 'main')).toBe(main)
    expect(tip(origin, 'feat')).toBe(tip(mine, 'feat'))
  })

  it('goes to the remote that Git is set to push to', async () => {
    const fork = join(home, 'fork.git')
    git(home, 'init', '-q', '--bare', fork)
    git(mine, 'remote', 'add', 'fork', fork)
    git(mine, 'config', 'remote.pushDefault', 'fork')
    await act(mine, { action: 'commit-push', message: 'work', includeUnstaged: true })
    expect(tip(fork, 'feat')).toBe(tip(mine, 'feat'))
    expect(branches(origin)).toEqual(['main'])
  })

  it('is previewed with that branch and the commits that are on no remote', async () => {
    await act(mine, { action: 'commit', message: 'pushed by hand', includeUnstaged: true })
    git(mine, 'push', '-q', 'origin', 'feat')
    await commit(mine, 'c.txt', 'not pushed')
    const preview = await new RepositoryActionService(runtime(), async () => 'claude').preview(mine)
    expect(preview.upstream).toBe('origin/feat')
    expect(preview.unpushedCommits.map(item => item.subject)).toEqual(['not pushed'])
  })
})

describe('a branch that shares its name with a tag', { timeout: 30_000 }, () => {
  it('is pushed', async () => {
    await feature()
    git(mine, 'tag', 'feature', 'main')
    const more = await commit(mine, 'more.txt', 'more work')
    await expect(act(mine, { action: 'push' })).resolves.toMatchObject({ pushed: true })
    expect(tip(origin, 'refs/heads/feature')).toBe(more)
  })
})

describe('a push that fails', { timeout: 30_000 }, () => {
  async function hook(path: string, script: string): Promise<void> {
    await writeFile(path, `#!/bin/sh\n${script}\nexit 1\n`)
    await chmod(path, 0o755)
  }

  it('says that the remote refused the branch', async () => {
    await feature()
    await commit(mine, 'more.txt', 'more work')
    await hook(join(origin, 'hooks', 'pre-receive'), 'echo "no pushes today" >&2')
    await expect(act(mine, { action: 'push' })).rejects.toMatchObject({
      code: 'push-failed', message: '! [remote rejected] feature -> feature (pre-receive hook declined)',
    })
  })

  it('says what a hook printed, without the credentials of a URL', async () => {
    await feature()
    await commit(mine, 'more.txt', 'more work')
    await hook(join(mine, '.git', 'hooks', 'pre-push'), 'echo "cannot reach https://someone:hunter2@example.invalid/x or https://hunter3@example.invalid/y" >&2')
    await expect(act(mine, { action: 'push' })).rejects.toMatchObject({
      code: 'push-failed', message: 'cannot reach https://example.invalid/x or https://example.invalid/y',
    })
  })
})

describe('clean up', { timeout: 30_000 }, () => {
  const setup = () => new RepositorySetupService(runtime(), { leasePath: join(home, 'leases.json'), legacyWorktreeRoot: join(home, 'legacy') })

  /** What the page sends, through the route that answers it. */
  async function cleanUp(body: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
    let handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> = async () => {}
    registerRepositorySetupRoute({
      effect: (register: () => unknown) => { handler = (register() as { handler: typeof handler }).handler },
      logger: { info: () => {}, warn: () => {} },
      webServer: { register: (route: unknown) => route },
    } as unknown as Context, setup())
    const text = JSON.stringify(body)
    const req = Object.assign(Readable.from([Buffer.from(text)], { emitClose: false }), {
      method: 'POST',
      url: `${CLAUDE_REPOSITORY_SETUP_PATH}/cleanup`,
      headers: { host: 'localhost:1', 'content-length': String(Buffer.byteLength(text)) },
      socket: { remoteAddress: '::1' },
    })
    const answer = { status: 0, text: '' }
    const res = {
      headersSent: false,
      writableEnded: false,
      on() { return this },
      flushHeaders() {},
      writeHead(status: number) { answer.status = status; this.headersSent = true; return this },
      write(chunk: string) { answer.text += chunk; return true },
      end(chunk?: string) { this.writableEnded = true; answer.text += chunk ?? '' },
    }
    await handler(req as unknown as IncomingMessage, res as unknown as ServerResponse)
    return { status: answer.status, body: JSON.parse(answer.text) as Record<string, unknown> }
  }

  /** The places a merged branch can be in, each with the folder to work in and what the page sends for it. */
  const places = {
    'a worktree of the plugin': async () => {
      const { path } = await setup().setup(mine, 'main', true, 'feature')
      return { path, body: { path, baseBranch: 'main' }, leave: () => {} }
    },
    'a worktree of another tool': async () => {
      const path = join(home, 'linked')
      git(mine, 'worktree', 'add', '-q', '--no-track', '-b', 'feature', path, 'origin/main')
      return { path, body: { path, baseBranch: 'main' }, leave: () => {} }
    },
    'a checkout on the merged branch': async () => {
      git(mine, 'switch', '-q', '--no-track', '-c', 'feature', 'origin/main')
      return { path: mine, body: { path: mine, baseBranch: 'main' }, leave: () => {} }
    },
    'a checkout back on the base branch': async () => {
      git(mine, 'switch', '-q', '--no-track', '-c', 'feature', 'origin/main')
      return { path: mine, body: { path: mine, baseBranch: 'main', branch: 'feature' }, leave: () => { git(mine, 'switch', '-q', 'main') } }
    },
  }

  /** A pull request with one commit, squashed into main, its remote branch deleted. */
  async function mergedPullRequest(place: keyof typeof places) {
    const at = await places[place]()
    const head = await commit(at.path, 'work.txt', 'the work')
    git(at.path, 'push', '-qu', 'origin', 'feature')
    git(origin, 'update-ref', 'refs/pull/7/head', head)
    await mainMoves('work.txt', 'the work (#7)')
    git(origin, 'branch', '-D', 'feature')
    git(mine, 'fetch', '-q', '--prune')
    return { ...at, head }
  }

  describe.each(Object.keys(places) as (keyof typeof places)[])('of %s', place => {
    it('keeps everything while a commit was made after the merge and never pushed', async () => {
      const { path, body, head, leave } = await mergedPullRequest(place)
      const followUp = await commit(path, 'more.txt', 'follow-up')
      // Git takes a tag before a branch of the same name.
      git(mine, 'tag', 'feature', head)
      leave()
      const on = git(path, 'symbolic-ref', 'HEAD')
      await expect(cleanUp({ ...body, pullRequestHead: head })).resolves.toMatchObject({ status: 409, body: { error: 'unpushed-commits' } })
      expect(tip(mine, 'refs/heads/feature')).toBe(followUp)
      expect(git(path, 'symbolic-ref', 'HEAD')).toBe(on)
    })

    it('removes the branch once the pull request has every commit, although the remote branch is gone', async () => {
      const { path, body, head, leave } = await mergedPullRequest(place)
      leave()
      await expect(cleanUp({ ...body, pullRequestHead: head })).resolves.toMatchObject({ status: 200, body: { branch: 'feature' } })
      expect(branches(mine)).toEqual(['main'])
      expect(existsSync(path)).toBe(path === mine)
    })
  })

  it('refuses when nothing says what the pull request held', async () => {
    const { path, body, head } = await mergedPullRequest('a worktree of another tool')
    await expect(cleanUp(body)).resolves.toMatchObject({ status: 409, body: { error: 'unpushed-commits' } })
    expect(tip(path, 'HEAD')).toBe(head)
  })

  it('refuses without a pull request when the remote branch was deleted since the last fetch', async () => {
    const pushed = await feature()
    git(mine, 'switch', '-q', 'main')
    const path = join(home, 'wt')
    git(mine, 'worktree', 'add', '-q', path, 'feature')
    git(origin, 'branch', '-D', 'feature')
    await expect(cleanUp({ path })).resolves.toMatchObject({ status: 409, body: { error: 'unpushed-commits' } })
    expect(tip(mine, 'feature')).toBe(pushed)
    expect(existsSync(path)).toBe(true)
  })

  it('needs no other remote once origin has every commit', async () => {
    await feature()
    git(mine, 'switch', '-q', 'main')
    git(mine, 'remote', 'add', 'gone', join(home, 'gone.git'))
    const path = join(home, 'wt')
    git(mine, 'worktree', 'add', '-q', path, 'feature')
    await expect(cleanUp({ path })).resolves.toMatchObject({ status: 200 })
    expect(existsSync(path)).toBe(false)
  })

  it('does not take the word of a remote that cannot be asked', async () => {
    const pushed = await feature()
    const unpushed = await commit(mine, 'more.txt', 'only on the other remote')
    git(mine, 'switch', '-q', 'main')
    git(mine, 'remote', 'add', 'gone', join(home, 'gone.git'))
    git(mine, 'update-ref', 'refs/remotes/gone/feature', unpushed)
    const path = join(home, 'wt')
    git(mine, 'worktree', 'add', '-q', path, 'feature')
    expect((await cleanUp({ path })).status).not.toBe(200)
    expect(tip(mine, 'feature')).toBe(unpushed)
    expect(unpushed).not.toBe(pushed)
    expect(existsSync(path)).toBe(true)
  })

  it('does not take the word of a ref that the fetch of origin leaves out', async () => {
    const pushed = await feature()
    git(mine, 'switch', '-q', 'main')
    git(mine, 'remote', 'add', 'gone', join(home, 'gone.git'))
    git(mine, 'remote', 'set-branches', 'origin', 'main')
    git(origin, 'branch', '-D', 'feature')
    const path = join(home, 'wt')
    git(mine, 'worktree', 'add', '-q', path, 'feature')
    expect((await cleanUp({ path })).status).not.toBe(200)
    expect(tip(mine, 'feature')).toBe(pushed)
  })

  it('refuses a name in place of the commit of the pull request', async () => {
    const { path, body, head } = await mergedPullRequest('a worktree of another tool')
    await expect(cleanUp({ ...body, pullRequestHead: 'HEAD' })).resolves.toMatchObject({ status: 409, body: { error: 'invalid-request' } })
    expect(tip(path, 'HEAD')).toBe(head)
  })

  it('knows a pull request that ended with a commit made on GitHub', async () => {
    const { path, body, head } = await mergedPullRequest('a worktree of another tool')
    git(other, 'fetch', '-q', 'origin', 'refs/pull/7/head')
    git(other, 'switch', '-q', '-c', 'updated', head)
    const updated = await commit(other, 'late.txt', 'made on GitHub')
    git(other, 'push', '-q', 'origin', `${updated}:refs/pull/7/head`)
    await expect(cleanUp({ ...body, pullRequestHead: updated })).resolves.toMatchObject({ status: 200 })
    expect(existsSync(path)).toBe(false)
  })

  it('keeps a worktree whose detached HEAD holds a commit that no branch has', async () => {
    const { path, body, head } = await mergedPullRequest('a worktree of another tool')
    git(path, 'switch', '-q', '--detach')
    const loose = await commit(path, 'loose.txt', 'loose')
    await expect(cleanUp({ ...body, branch: 'feature', pullRequestHead: head })).resolves.toMatchObject({ status: 409, body: { error: 'unpushed-commits' } })
    expect(tip(path, 'HEAD')).toBe(loose)
  })

  it('keeps the commits of another branch that the checkout has moved on to', async () => {
    const { body, head, leave } = await mergedPullRequest('a checkout back on the base branch')
    leave()
    git(mine, 'switch', '-q', '-c', 'next')
    const next = await commit(mine, 'next.txt', 'next work')
    await cleanUp({ ...body, pullRequestHead: head })
    expect(tip(mine, 'refs/heads/next')).toBe(next)
  })

  it('has nothing to refuse for a branch that is already deleted', async () => {
    const { body, head, leave } = await mergedPullRequest('a checkout back on the base branch')
    leave()
    git(mine, 'branch', '-D', 'feature')
    await expect(cleanUp({ ...body, pullRequestHead: head })).resolves.toMatchObject({ status: 200 })
  })
})
