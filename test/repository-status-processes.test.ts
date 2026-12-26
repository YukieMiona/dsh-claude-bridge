import { execFile, execFileSync } from 'node:child_process'
import { appendFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { SubprocessHandle, SubprocessSpawnSpec } from '@deepseek-ai/dsh-subprocess'
import { RepositoryStatusService, type RepositoryStatus } from '../src/repository-status.ts'

interface PullRequest {
  readonly number: number
  readonly state: 'OPEN' | 'CLOSED' | 'MERGED'
  readonly mergedAt?: string
  readonly headCommit?: string
  readonly isCrossRepository?: boolean
  readonly author?: { readonly __typename: string; readonly login: string }
  readonly checks?: readonly Record<string, unknown>[]
  /** GitHub's verdict over all checks, for more of them than one page holds. */
  readonly moreChecks?: string
}

const DEFAULT_BRANCH = 'master'
const homes: string[] = []

afterEach(async () => {
  for (const home of homes.splice(0)) await rm(home, { recursive: true, force: true })
})

/** One repository with a worktree for each branch, real git, and a GitHub that
 *  holds `pulls` by branch, newest first. `gh` answers a GraphQL query, and
 *  `pr view <branch>` by gh's own rules: the reference for what a query must
 *  find, and for what one process for each branch costs. */
async function world(branches: readonly string[]) {
  const home = await mkdtemp(join(tmpdir(), 'dsh-claude-processes-'))
  homes.push(home)
  const root = join(home, 'main')
  await mkdir(root)
  const git = (cwd: string, ...args: readonly string[]): string => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  git(root, 'init', '-q', '-b', DEFAULT_BRANCH)
  await writeFile(join(root, 'a.txt'), 'one\ntwo\nthree\n')
  await writeFile(join(root, 'b.txt'), 'first\nsecond\nthird\nfourth\n')
  git(root, 'add', '.')
  git(root, 'commit', '-qm', 'base')
  git(root, 'remote', 'add', 'origin', 'https://github.com/owner/repo.git')
  git(root, 'update-ref', `refs/remotes/origin/${DEFAULT_BRANCH}`, 'HEAD')
  const checkouts = new Map<string, string>()
  for (const branch of branches) {
    const path = join(home, branch.replaceAll('/', '-'))
    git(root, 'worktree', 'add', '-q', '-b', branch, path)
    await appendFile(join(path, 'a.txt'), `${branch}\n`)
    git(path, 'commit', '-qam', branch)
    checkouts.set(branch, path)
  }

  const pulls = new Map<string, readonly PullRequest[]>()
  const node = (branch: string, pull: PullRequest): Record<string, unknown> => ({
    number: pull.number,
    title: `Pull ${pull.number}`,
    url: `https://github.com/owner/repo/pull/${pull.number}`,
    state: pull.state,
    isDraft: false,
    mergedAt: pull.mergedAt ?? null,
    baseRefName: DEFAULT_BRANCH,
    headRefName: branch,
    headRefOid: pull.headCommit ?? String(pull.number).padStart(40, '0'),
    isCrossRepository: pull.isCrossRepository === true,
    author: pull.author ?? { __typename: 'User', login: 'someone' },
  })
  const github = (args: readonly string[]): string | undefined => {
    if (args[0] === 'pr') {
      const branch = String(args[2])
      const own = (pulls.get(branch) ?? []).filter(pull => pull.isCrossRepository !== true)
      const pull = own.find(item => item.state === 'OPEN') ?? (branch === DEFAULT_BRANCH ? undefined : own[0])
      if (pull === undefined) return undefined
      return JSON.stringify({
        ...node(branch, pull),
        ...(pull.author?.__typename === 'Bot' ? { author: { login: `app/${pull.author.login}` } } : {}),
        statusCheckRollup: [...pull.checks ?? [], ...(pull.moreChecks === undefined ? [] : [{ state: pull.moreChecks }])],
      })
    }
    const fields = new Map(args.filter(arg => arg.includes('=')).map(arg => [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)]))
    const query = fields.get('query') ?? ''
    const answer: Record<string, unknown> = { defaultBranchRef: { name: DEFAULT_BRANCH } }
    for (const [, alias, variable] of query.matchAll(/(\w+)\s*:\s*pullRequests\(headRefName:\s*\$(\w+)/gu)) {
      const branch = fields.get(String(variable)) ?? ''
      answer[String(alias)] = {
        nodes: (pulls.get(branch) ?? []).map(pull => ({
          ...node(branch, pull),
          // GitHub answers with the fields of the query only.
          ...(query.includes('headRefOid') ? {} : { headRefOid: undefined }),
          statusCheckRollup: pull.checks === undefined ? null : {
            state: pull.moreChecks ?? 'SUCCESS',
            contexts: { pageInfo: { hasNextPage: pull.moreChecks !== undefined }, nodes: pull.checks },
          },
        })),
      }
    }
    return JSON.stringify({ data: { repository: answer } })
  }

  const started: (readonly string[])[] = []
  /** Set `gate` to hold every answer of GitHub back until it resolves, and `down` to get none. */
  const network: { gate: Promise<void>; down: boolean } = { gate: Promise.resolve(), down: false }
  const spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
    const [executable = '', ...args] = spec.argv
    started.push([executable, ...args])
    let stdout = ''
    const done = executable === 'gh'
      // What GitHub holds is read when the query is sent, not when it answers.
      ? (async (answer: string | undefined) => {
          await network.gate
          await new Promise(resolve => { setTimeout(resolve, 20) })
          stdout = answer ?? ''
          return { exitCode: answer === undefined ? 1 : 0, signal: null }
        })(network.down ? undefined : github(args))
      : new Promise<{ exitCode: number; signal: null }>(resolve => {
          execFile(executable, args, { cwd: spec.cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (error, output) => {
            stdout = output
            resolve({ exitCode: error === null ? 0 : typeof error.code === 'number' ? error.code : 1, signal: null })
          })
        })
    return {
      pid: 1,
      stdin: undefined,
      stdout: undefined,
      stderr: undefined,
      collected: {
        stdout: { readFrom: () => ({ text: stdout, nextOffset: stdout.length, lossy: false }) },
        stderr: { readFrom: () => ({ text: '', nextOffset: 0, lossy: false }) },
      },
      done,
      terminate: () => undefined,
      waitForExit: async () => true,
    } as unknown as SubprocessHandle
  }
  const runtime = { spawn, resolveExecutable: async (name: string) => name }
  /** No status is kept between two sweeps, as when they are a cache period apart. */
  const service = new RepositoryStatusService(runtime, 0)
  const sweep = async (): Promise<ReadonlyMap<string, RepositoryStatus>> => {
    const statuses = await Promise.all([...checkouts].map(async ([branch, path]) => [branch, await service.inspectLinked(path)] as const))
    return new Map(statuses)
  }
  /** The processes `work` starts, counted by what they are. */
  const count = async (work: () => Promise<unknown>): Promise<{ gh: number; git: number; diff: number }> => {
    started.length = 0
    await work()
    const git = started.filter(argv => argv[0] === 'git')
    return { gh: started.length - git.length, git: git.length, diff: git.filter(argv => argv.includes('diff')).length }
  }
  return { root, checkouts, git, pulls, network, runtime, service, sweep, count }
}

const BRANCHES = Array.from({ length: 12 }, (_, index) => `feature/${index + 1}`)

describe('processes of a repository status sweep', () => {
  it('asks GitHub once for all checkouts of a repository', async () => {
    const repo = await world(BRANCHES)
    for (const [index, branch] of BRANCHES.entries()) repo.pulls.set(branch, [{ number: index + 1, state: 'OPEN' }])
    await repo.sweep()
    let statuses: ReadonlyMap<string, RepositoryStatus> = new Map()
    const { gh } = await repo.count(async () => { statuses = await repo.sweep() })
    expect([...statuses.values()].map(status => status.pullRequest?.number)).toEqual(BRANCHES.map((_, index) => index + 1))
    expect(gh).toBe(1)
  })

  it('does not read the diff of an unchanged checkout again', async () => {
    const repo = await world(BRANCHES)
    for (const [index, branch] of BRANCHES.entries()) repo.pulls.set(branch, [{ number: index + 1, state: 'OPEN' }])
    const first = await repo.sweep()
    let second: ReadonlyMap<string, RepositoryStatus> = new Map()
    const { diff } = await repo.count(async () => { second = await repo.sweep() })
    expect(second).toEqual(first)
    expect(second.get('feature/1')?.diff).toMatchObject({ additions: 1, files: 1, patch: expect.stringContaining('+feature/1') })
    expect(diff).toBe(0)
  })

  it('starts one Git process for each checkout that did not change', async () => {
    const repo = await world(BRANCHES)
    for (const [index, branch] of BRANCHES.entries()) repo.pulls.set(branch, [{ number: index + 1, state: 'OPEN' }])
    const first = await repo.sweep()
    let second: ReadonlyMap<string, RepositoryStatus> = new Map()
    const { git } = await repo.count(async () => { second = await repo.sweep() })
    expect(second).toEqual(first)
    expect(git).toBe(BRANCHES.length)
  })
})

describe('the diff of a checkout whose pull request is merged', () => {
  const base = `refs/remotes/origin/${DEFAULT_BRANCH}`
  /** A branch that GitHub squashed into its base. */
  const landed = async () => {
    const repo = await world(['one'])
    const path = repo.checkouts.get('one')!
    const headCommit = repo.git(path, 'rev-parse', 'HEAD').trim()
    repo.git(repo.root, 'merge', '-q', '--squash', 'one')
    repo.git(repo.root, 'commit', '-qm', 'one (#1)')
    repo.git(repo.root, 'update-ref', base, 'HEAD')
    repo.pulls.set('one', [{ number: 1, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z', headCommit }])
    const diff = async () => {
      repo.service.invalidate(path)
      return (await repo.sweep()).get('one')?.diff
    }
    return { ...repo, path, diff }
  }

  it('leaves out what a squash merge brought to the base', async () => {
    const repo = await landed()
    expect(await repo.diff()).toMatchObject({ additions: 0, deletions: 0, files: 0 })
  })

  it('shows a commit made after the merge, and uncommitted work', async () => {
    const repo = await landed()
    await appendFile(join(repo.path, 'b.txt'), 'fifth\n')
    repo.git(repo.path, 'commit', '-qam', 'after the merge')
    expect(await repo.diff()).toMatchObject({ additions: 1, files: 1, patch: expect.stringContaining('+fifth') })
    await appendFile(join(repo.path, 'b.txt'), 'sixth\n')
    expect(await repo.diff()).toMatchObject({ additions: 2, files: 1 })
  })

  it('compares a new branch that has the name of a merged one with its base', async () => {
    const repo = await landed()
    repo.git(repo.path, 'reset', '-q', '--hard', base)
    await appendFile(join(repo.path, 'b.txt'), 'fifth\n')
    repo.git(repo.path, 'commit', '-qam', 'a new start')
    expect(await repo.diff()).toMatchObject({ additions: 1, files: 1, patch: expect.stringContaining('+fifth') })
  })

  it('does not count the history of the base when its remote branch is gone', async () => {
    const repo = await landed()
    repo.git(repo.path, 'reset', '-q', '--hard', 'HEAD~1')
    repo.git(repo.path, 'merge', '-q', DEFAULT_BRANCH)
    await writeFile(join(repo.root, 'c.txt'), 'later\n')
    repo.git(repo.root, 'add', 'c.txt')
    repo.git(repo.root, 'commit', '-qm', 'later')
    repo.git(repo.path, 'merge', '-q', DEFAULT_BRANCH)
    repo.git(repo.root, 'update-ref', '-d', base)
    expect(await repo.diff()).toMatchObject({ additions: 0, files: 0 })
  })

  it('keeps the diff against the base while the merged commit is not in the repository', async () => {
    const repo = await landed()
    repo.pulls.set('one', [{ number: 1, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    expect(await repo.diff()).toMatchObject({ additions: 1, files: 1, patch: expect.stringContaining('+one') })
  })
})

describe('answers of Git that are kept between sweeps', () => {
  type Git = (cwd: string, ...args: readonly string[]) => string
  const base = `refs/remotes/origin/${DEFAULT_BRANCH}`
  /** Each step changes something that a kept answer depends on. `path` is a worktree of `root`. */
  const steps: readonly (readonly [string, (path: string, root: string, git: Git) => unknown])[] = [
    ['a commit', async (path, _root, git) => {
      await appendFile(join(path, 'b.txt'), 'fifth\n')
      git(path, 'commit', '-qam', 'more')
    }],
    ['a base that a fetch moved', (path, root, git) => {
      git(root, 'commit', '-q', '--allow-empty', '-m', 'upstream')
      git(root, 'update-ref', base, 'HEAD')
    }],
    ['packed refs', (_path, root, git) => git(root, 'pack-refs', '--all')],
    ['a base that moved after the packing', (_path, root, git) => {
      git(root, 'commit', '-q', '--allow-empty', '-m', 'upstream again')
      git(root, 'update-ref', base, 'HEAD')
    }],
    ['a base that moved to the commit of the checkout', (path, _root, git) => git(path, 'update-ref', base, 'HEAD')],
    ['a branch that went back one commit', (path, _root, git) => git(path, 'reset', '-q', '--hard', 'HEAD~1')],
    ['a default branch of the remote', (_path, root, git) => git(root, 'symbolic-ref', 'refs/remotes/origin/HEAD', base)],
    ['another default branch of the remote', (_path, root, git) => {
      git(root, 'update-ref', 'refs/remotes/origin/next', `${DEFAULT_BRANCH}~1`)
      git(root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/next')
    }],
    ['that default branch moved', (_path, root, git) => git(root, 'update-ref', 'refs/remotes/origin/next', `${DEFAULT_BRANCH}~2`)],
    ['no default branch of the remote', (_path, root, git) => git(root, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')],
    ['another address of the remote', (_path, root, git) => git(root, 'remote', 'set-url', 'origin', 'https://github.com/owner/moved.git')],
    ['an address for this worktree only', (path, root, git) => {
      git(root, 'config', 'extensions.worktreeConfig', 'true')
      git(path, 'config', '--worktree', 'remote.origin.url', 'https://github.com/owner/own.git')
    }],
    ['another branch', (path, _root, git) => git(path, 'checkout', '-qb', 'second')],
    ['a detached commit', (path, _root, git) => git(path, 'checkout', '-q', '--detach', 'HEAD~1')],
    ['another repository in the same folder', async (path, root, git) => {
      git(root, 'worktree', 'remove', '--force', path)
      await mkdir(path)
      git(path, 'init', '-q', '-b', 'fresh')
      await writeFile(join(path, 'only.txt'), 'x\n')
      git(path, 'add', '.')
      git(path, 'commit', '-qm', 'fresh')
    }],
    ['no repository', path => rm(join(path, '.git'), { recursive: true })],
    ['no folder', path => rm(path, { recursive: true })],
  ]

  it('are not made of a process that was stopped', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    let stopping = true
    const spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
      const process = repo.runtime.spawn(spec)
      if (!stopping || !['remote', 'merge-base', 'rev-list'].includes(String(spec.argv[1]))) return process
      return { ...process, done: process.done.then(() => ({ exitCode: null, signal: 'SIGTERM' as const })) }
    }
    const service = new RepositoryStatusService({ ...repo.runtime, spawn }, 0)
    expect(await service.inspect(path)).toMatchObject({ status: 'ready', branch: 'one' })
    stopping = false
    expect(await service.inspect(path)).toEqual(await new RepositoryStatusService(repo.runtime, 0).inspect(path))
  })

  it('are given up when a nearer repository appears', async () => {
    const repo = await world(['one'])
    const root = String(repo.checkouts.get('one'))
    const inner = join(root, 'outer', 'inner')
    await mkdir(inner, { recursive: true })
    expect(await repo.service.inspect(inner)).toMatchObject({ status: 'ready', branch: 'one' })
    for (const [folder, branch] of [[join(root, 'outer'), 'outer'], [inner, 'inner']] as const) {
      repo.git(folder, 'init', '-q', '-b', branch)
      expect(await repo.service.inspect(inner)).toMatchObject({ status: 'ready', branch })
    }
  })

  it.each([['with an open pull request', true], ['without a pull request', false]] as const)('are given up when they change, %s', async (_name, open) => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    if (open) for (const branch of ['one', 'second']) repo.pulls.set(branch, [{ number: 1, state: 'OPEN' }])
    const kept = repo.service
    await kept.inspect(path)
    for (const [step, change] of steps) {
      await change(path, repo.root, repo.git)
      const [status, fresh] = [await kept.inspect(path), await new RepositoryStatusService(repo.runtime, 0).inspect(path)]
      // A checkout that is gone keeps showing its last state: that memory is not what this test is about.
      if (fresh.status === 'ready') expect({ step, ...status }).toEqual({ step, ...fresh })
      else expect(await repo.count(() => kept.inspect(path)), step).toMatchObject({ git: 1 })
    }
  })
})

describe('pull requests of a sweep', () => {
  it('shows a merge and a new pull request on the next sweep', async () => {
    const repo = await world(['one', 'two'])
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    const before = await repo.sweep()
    expect(before.get('one')?.pullRequest).toMatchObject({ number: 1, state: 'open' })
    expect(before.get('two')?.pullRequest).toBeUndefined()
    repo.pulls.set('one', [{ number: 1, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    repo.pulls.set('two', [{ number: 2, state: 'OPEN' }])
    const after = await repo.sweep()
    expect(after.get('one')?.pullRequest).toMatchObject({ number: 1, state: 'merged' })
    expect(after.get('two')?.pullRequest).toMatchObject({ number: 2, state: 'open' })
  })

  it('does not take the answer of a query that was sent before the inspection', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    let release = (): void => undefined
    repo.network.gate = new Promise(resolve => { release = resolve })
    const early = repo.service.inspect(path)
    while ((await repo.count(async () => { await new Promise(resolve => { setTimeout(resolve, 100) }) })).gh === 0);
    repo.pulls.set('one', [{ number: 1, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    const late = repo.service.inspect(path)
    release()
    expect((await early).pullRequest?.state).toBe('open')
    expect((await late).pullRequest?.state).toBe('merged')
  })

  it('covers more branches than one query holds with a second query', async () => {
    const paths = Array.from({ length: 90 }, (_, index) => `/checkouts/b${index}`)
    let queries = 0
    const spawn = (spec: SubprocessSpawnSpec): SubprocessHandle => {
      const [executable = '', ...args] = spec.argv
      const cwd = String(spec.cwd)
      const answers: Record<string, string> = {
        'rev-parse': `${cwd}\n${cwd}/.git\n${cwd}/.git\n`,
        status: `# branch.head ${cwd.slice('/checkouts/'.length)}\n`,
        remote: 'https://github.com/owner/repo.git\n',
        api: JSON.stringify({ data: { repository: {} } }),
      }
      if (executable === 'gh') queries += 1
      const stdout = answers[args.find(arg => arg in answers) ?? '']
      return {
        collected: {
          stdout: { readFrom: () => ({ text: stdout ?? '', nextOffset: 0, lossy: false }) },
          stderr: { readFrom: () => ({ text: '', nextOffset: 0, lossy: false }) },
        },
        done: new Promise(resolve => { setTimeout(() => { resolve({ exitCode: stdout === undefined ? 1 : 0, signal: null }) }, executable === 'gh' ? 50 : 0) }),
        terminate: () => undefined,
        waitForExit: async () => true,
      } as unknown as SubprocessHandle
    }
    const service = new RepositoryStatusService({ spawn, resolveExecutable: async (name: string) => name }, 0)
    const sweep = async (): Promise<number> => {
      queries = 0
      await Promise.all(paths.map(async path => service.inspect(path)))
      return queries
    }
    // The first sweep can send its first query before the other branches are known.
    expect(await sweep()).toBeLessThanOrEqual(3)
    expect(await sweep()).toBe(2)
    expect(await sweep()).toBe(2)
  })

  it('does not show the state from before an action that ran during a query', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    let release = (): void => undefined
    repo.network.gate = new Promise(resolve => { release = resolve })
    const early = repo.service.inspect(path)
    const asked = async (): Promise<void> => {
      while ((await repo.count(async () => { await new Promise(resolve => { setTimeout(resolve, 100) }) })).gh === 0);
    }
    await asked()
    repo.pulls.set('one', [{ number: 1, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    repo.service.invalidate(path)
    const late = repo.service.inspect(path)
    await asked()
    release()
    expect((await early).pullRequest?.state).toBe('open')
    expect((await late).pullRequest?.state).toBe('merged')
  })

  it('picks the pull request that gh shows for a branch', async () => {
    const repo = await world(['reopened', 'settled', 'forked', 'bot'])
    repo.pulls.set('reopened', [{ number: 9, state: 'CLOSED' }, { number: 8, state: 'OPEN' }])
    repo.pulls.set('settled', [{ number: 7, state: 'CLOSED' }, { number: 6, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    repo.pulls.set('forked', [{ number: 5, state: 'OPEN', isCrossRepository: true }])
    repo.pulls.set('bot', [{ number: 4, state: 'OPEN', author: { __typename: 'Bot', login: 'dependabot' } }])
    repo.pulls.set(DEFAULT_BRANCH, [{ number: 3, state: 'MERGED', mergedAt: '2026-01-02T03:04:05Z' }])
    const statuses = await repo.sweep()
    expect(statuses.get('reopened')?.pullRequest).toMatchObject({ number: 8, state: 'open' })
    expect(statuses.get('settled')?.pullRequest).toMatchObject({ number: 7, state: 'closed', headCommit: '7'.padStart(40, '0') })
    expect(statuses.get('forked')?.pullRequest).toBeUndefined()
    expect(statuses.get('bot')?.pullRequest).toMatchObject({ number: 4, author: 'app/dependabot' })
    expect((await repo.service.inspect(repo.root)).pullRequest).toBeUndefined()
  })

  it('reads the checks of each pull request, and GitHub\'s verdict when there are more than one page', async () => {
    const passed = { status: 'COMPLETED', conclusion: 'SUCCESS' }
    const repo = await world(['none', 'passing', 'pending', 'failing', 'failing-later'])
    repo.pulls.set('none', [{ number: 1, state: 'OPEN' }])
    repo.pulls.set('passing', [{ number: 2, state: 'OPEN', checks: [passed, { state: 'SUCCESS' }] }])
    repo.pulls.set('pending', [{ number: 3, state: 'OPEN', checks: [passed, { status: 'IN_PROGRESS', conclusion: null }] }])
    repo.pulls.set('failing', [{ number: 4, state: 'OPEN', checks: [passed, { status: 'COMPLETED', conclusion: 'FAILURE' }] }])
    repo.pulls.set('failing-later', [{ number: 5, state: 'OPEN', checks: [passed], moreChecks: 'FAILURE' }])
    const statuses = await repo.sweep()
    expect([...statuses].map(([branch, status]) => [branch, status.pullRequest?.checks])).toEqual([
      ['none', 'none'], ['passing', 'passing'], ['pending', 'pending'], ['failing', 'failing'], ['failing-later', 'failing'],
    ])
  })
})

describe('a pull request while GitHub does not answer', () => {
  it('stays, and the diff against its base goes on', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    // The base is not the default branch of the remote, so only the pull request names it.
    repo.git(repo.root, 'update-ref', 'refs/remotes/origin/next', DEFAULT_BRANCH)
    repo.git(repo.root, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/next')
    repo.git(path, 'update-ref', 'refs/remotes/origin/next', 'HEAD')
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    const before = await repo.service.inspect(path)
    expect(before).toMatchObject({ pullRequest: { number: 1 }, diff: { additions: 1, files: 1 } })
    repo.network.down = true
    for (const [index, line] of ['fifth', 'sixth'].entries()) {
      await appendFile(join(path, 'b.txt'), `${line}\n`)
      const status = await repo.service.inspect(path)
      expect(status.pullRequest).toEqual(before.pullRequest)
      expect(status.diff).toMatchObject({ additions: index + 2, files: 2, patch: expect.stringContaining(`+${line}\n`) })
      expect(status.diff?.patch).toContain('+one\n')
    }
    repo.git(path, 'checkout', '-q', '-b', 'second')
    expect((await repo.service.inspect(path)).pullRequest).toBeUndefined()
  })
})

describe('new files around a session in a folder below the root', () => {
  it('are all listed, by the names that the expander reads', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    const folder = join(path, 'folder')
    await mkdir(folder)
    await writeFile(join(path, 'above.txt'), 'above\n')
    await writeFile(join(folder, 'below.txt'), 'below\n')
    const { diff } = await repo.service.inspect(folder)
    expect(diff?.files).toBe(2)
    const names = [...(diff?.patch ?? '').matchAll(/^diff --git a\/.+ b\/(.+)$/gmu)].map(match => String(match[1]))
    expect(names).toEqual(['above.txt', 'folder/below.txt'])
    expect(await Promise.all(names.map(name => repo.service.fileLines(folder, name, 1, 1)))).toEqual([
      { lines: ['above'], total: 1 }, { lines: ['below'], total: 1 },
    ])
  })
})

describe('names outside ASCII', () => {
  it('are shown as they are in the diff', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    await writeFile(join(path, '说明.txt'), 'one\n')
    repo.git(path, 'add', '.')
    repo.git(path, 'commit', '-qm', 'name')
    await appendFile(join(path, '说明.txt'), 'two\n')
    await writeFile(join(path, 'größe.txt'), 'x\n')
    const patch = (await repo.service.inspect(path)).diff?.patch
    expect(patch).toContain('diff --git a/说明.txt b/说明.txt\n')
    expect(patch).toContain('diff --git a/größe.txt b/größe.txt\n')
  })

  it('are shown as they are in the list of conflicts', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    const folder = join(path, 'folder')
    await mkdir(folder)
    const commit = async (text: string): Promise<void> => {
      await writeFile(join(path, '说明.txt'), `${text}\n`)
      repo.git(path, 'add', '.')
      repo.git(path, 'commit', '-qm', text)
    }
    await commit('base')
    repo.git(path, 'checkout', '-qb', 'other')
    await commit('theirs')
    repo.git(path, 'checkout', '-q', 'one')
    await commit('ours')
    expect(() => repo.git(path, 'merge', 'other')).toThrow()
    expect((await repo.service.inspect(path)).conflicts).toEqual(['说明.txt'])
    expect((await repo.service.inspect(folder)).conflicts).toEqual(['../说明.txt'])
  })
})

describe('a tool that is installed later', () => {
  it.each(['git', 'gh'])('is found without a restart: %s', async tool => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    let installed = false
    const resolveExecutable = async (name: string): Promise<string> => {
      if (name === tool && !installed) throw new Error('not found')
      return name
    }
    const service = new RepositoryStatusService({ ...repo.runtime, resolveExecutable }, 0)
    expect((await service.inspect(path)).pullRequest).toBeUndefined()
    installed = true
    expect(await service.inspect(path)).toMatchObject({ status: 'ready', pullRequest: { number: 1 } })
  })
})

describe('conflicts', () => {
  it('names the files from the folder of the session', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    const folder = join(path, 'folder')
    await mkdir(folder)
    const commit = async (text: string): Promise<void> => {
      await writeFile(join(path, 'b.txt'), `${text}\n`)
      await writeFile(join(folder, 'c.txt'), `${text}\n`)
      repo.git(path, 'add', '.')
      repo.git(path, 'commit', '-qm', text)
    }
    await commit('base')
    repo.git(path, 'checkout', '-qb', 'other')
    await commit('theirs')
    repo.git(path, 'checkout', '-q', 'one')
    await commit('ours')
    expect(() => repo.git(path, 'merge', 'other')).toThrow()
    // The user's own git settings do not change the names.
    repo.git(path, 'config', 'status.relativePaths', 'false')

    expect(await repo.service.inspect(path)).toMatchObject({ operation: 'merge', conflicts: ['b.txt', 'folder/c.txt'] })
    expect(await repo.service.inspect(folder)).toMatchObject({ operation: 'merge', conflicts: ['../b.txt', 'c.txt'] })
  })
})

describe('diff of a checkout that changed', () => {
  const notUtf8 = (path: string): Buffer => Buffer.from(join(path, '\xFF.txt'), 'latin1')
  /** Each step changes the checkout after the last sweep has read it. */
  const steps: readonly (readonly [string, (path: string, git: (cwd: string, ...args: readonly string[]) => string) => Promise<unknown>])[] = [
    ['an edit', path => writeFile(join(path, 'b.txt'), 'first\nsecond\nthird\nFOURTH\n')],
    ['a second edit of the same size', path => writeFile(join(path, 'b.txt'), 'first\nsecond\nTHIRD\nfourth\n')],
    ['a new file', path => writeFile(join(path, 'new.txt'), 'x\n')],
    ['an edit of the new file', path => writeFile(join(path, 'new.txt'), 'y\n')],
    ['a new directory', async path => {
      await mkdir(join(path, 'nested'))
      await writeFile(join(path, 'nested', 'c.txt'), 'x\n')
    }],
    ['an edit inside the new directory', path => writeFile(join(path, 'nested', 'c.txt'), 'y\n')],
    ['a quoted path', path => writeFile(join(path, 'ü.txt'), 'x\n')],
    ['an edit of the quoted path', path => writeFile(join(path, 'ü.txt'), 'y\n')],
    ['a commit of a path that is not UTF-8', async (path, git) => {
      await writeFile(notUtf8(path), 'x\n')
      git(path, 'add', '.')
      git(path, 'commit', '-qm', 'not UTF-8')
    }],
    ['an edit of the path that is not UTF-8', path => writeFile(notUtf8(path), 'y\n')],
    ['a second edit of the path that is not UTF-8', path => writeFile(notUtf8(path), 'z\n')],
    ['a removal of the path that is not UTF-8', path => rm(notUtf8(path))],
    ['a commit', async (path, git) => {
      await writeFile(join(path, 'committed.txt'), 'x\n')
      git(path, 'add', '.')
      git(path, 'commit', '-qm', 'more')
    }],
    ['a rename', async (path, git) => { git(path, 'mv', 'b.txt', 'renamed file.txt') }],
    ['an edit of the renamed file', path => appendFile(join(path, 'renamed file.txt'), 'fifth\n')],
    ['a second edit of the renamed file', path => appendFile(join(path, 'renamed file.txt'), 'sixth\n')],
    ['a moved base', async (path, git) => { git(path, 'update-ref', `refs/remotes/origin/${DEFAULT_BRANCH}`, 'HEAD') }],
  ]

  it('shows every change on the next sweep', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    repo.pulls.set('one', [{ number: 1, state: 'OPEN' }])
    let previous = (await repo.service.inspect(path)).diff
    for (const [name, change] of steps) {
      await change(path, repo.git)
      const { diff } = await repo.service.inspect(path)
      // A service with no memory of the checkout reads what is there now.
      expect(diff, name).toEqual((await new RepositoryStatusService(repo.runtime, 0).inspect(path)).diff)
      expect(diff, name).not.toEqual(previous)
      previous = diff
    }
  })

  it('shows every change to a session in a folder below the root', async () => {
    const repo = await world(['one'])
    const path = String(repo.checkouts.get('one'))
    const folder = join(path, 'folder')
    await mkdir(folder)
    await writeFile(join(folder, 'c.txt'), 'c\n')
    repo.git(path, 'add', '.')
    repo.git(path, 'commit', '-qm', 'folder')
    for (const line of ['first edit', 'second edit', 'third edit']) {
      await appendFile(join(path, 'b.txt'), `${line}\n`)
      await appendFile(join(folder, 'c.txt'), `${line} below\n`)
      const { diff } = await repo.service.inspect(folder)
      expect(diff?.patch).toContain(`+${line}\n`)
      expect(diff?.patch).toContain(`+${line} below\n`)
    }
    const { diff } = await repo.count(async () => { await repo.service.inspect(folder) })
    expect(diff).toBe(0)
    // An action through the panel names the root of the checkout.
    repo.service.invalidate(path)
    expect((await repo.count(async () => { await repo.service.inspect(folder) })).diff).toBeGreaterThan(0)
  })
})
