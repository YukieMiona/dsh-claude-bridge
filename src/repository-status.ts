import { lstat, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import type { SubprocessHandle, SubprocessRuntime } from '@deepseek-ai/dsh-subprocess'
import { diffFuncnameArgs } from './diff-funcname.ts'
import { memoizeExecutable } from './http.ts'
import { toolPathEnv } from './spawn.ts'

const MAX_OUTPUT_BYTES = 64 * 1024
/** What the diff panel receives: whole files packed under this budget. */
const MAX_DIFF_BYTES = 256 * 1024
/** What git may hand back before packing; beyond this the diff is truncated. */
const MAX_RAW_DIFF_BYTES = 8 * 1024 * 1024
/** One file's share of the panel; a lockfile or bundle past this is elided by name. */
const MAX_FILE_PATCH_BYTES = 64 * 1024
const MAX_FILE_BYTES = 8 * 1024 * 1024
export const MAX_FILE_LINES_PER_REQUEST = 500
const MAX_UNTRACKED_DIFFS = 50
/** The checks of every pull request in one query; a cut answer is no answer. */
const MAX_PULL_REQUESTS_BYTES = 8 * 1024 * 1024
const GIT_TIMEOUT_MS = 5_000
const GH_TIMEOUT_MS = 8_000
const CACHE_TTL_MS = 5_000
const PULL_REQUEST_TTL_FACTOR = 12
/** How long a linked checkout whose pull request is merged is believed without asking again. */
export const SETTLED_CHECKOUT_TTL_MS = 10 * 60_000
const WORKTREE_LIST_TTL_MS = 30_000
/** How long a branch nobody asks for any more stays in its repository's query. */
const BRANCH_INTEREST_MS = 60_000
/** GitHub refuses a query that can touch too many nodes; one this size stays far below. */
const MAX_BRANCHES_PER_QUERY = 50
/** How long an unchanged checkout keeps its diff. Bounds what the key cannot
 *  see: a git setting, or an edit made and undone while the diff was read. */
const DIFF_REUSE_MS = 60_000
/** How long an answer that only the files under `.git` can change is kept while
 *  those files are the same. Bounds what their stamps cannot show, such as an
 *  edit of the person's own Git configuration. Each Git process costs more
 *  than its own work: the start blocks the Host, and longer the more memory
 *  the Host holds. */
const GIT_FACT_MS = 60_000

/** The paths out of `git worktree list --porcelain`; bare and prunable entries have no checkout to show. */
export function parseWorktreeList(output: string): readonly string[] {
  const paths: string[] = []
  for (const block of output.split(/\r?\n\r?\n/u)) {
    const lines = block.split(/\r?\n/u)
    const path = lines.find(line => line.startsWith('worktree '))?.slice('worktree '.length).trim()
    if (path === undefined || path.length === 0) continue
    if (lines.some(line => line === 'bare' || line.startsWith('prunable'))) continue
    paths.push(resolve(path))
  }
  return paths
}
const MAX_TEXT_CHARS = 1_024
/** Git writes a name outside ASCII as octal escapes unless it is told not to. */
const PLAIN_NAMES = ['-c', 'core.quotePath=false'] as const
const MAX_CONFLICT_PATHS = 100
const PULL_REQUEST_FIELDS = 'number,title,url,state,isDraft,reviewDecision,mergeStateStatus,mergedAt,statusCheckRollup,author,createdAt,baseRefName,headRefName,headRefOid,additions,deletions,changedFiles'

/** A git operation left half-finished in the working tree, waiting for the
 *  user to resolve conflicts and continue -- or to abort. */
export type RepositoryOperation = 'rebase' | 'merge' | 'cherry-pick' | 'revert'
export type RepositoryCheckState = 'passing' | 'pending' | 'failing' | 'none'
export type RepositoryReviewState = 'approved' | 'changes-requested' | 'review-required' | 'none'

export interface RepositoryPullRequestStatus {
  readonly number: number
  readonly title: string
  readonly url: string
  readonly state: 'open' | 'closed' | 'merged'
  readonly draft: boolean
  readonly review: RepositoryReviewState
  readonly checks: RepositoryCheckState
  readonly mergeState?: string
  readonly author?: string
  readonly createdAt?: string
  readonly mergedAt?: string
  readonly baseBranch?: string
  readonly headBranch?: string
  /** The last commit of the pull request. */
  readonly headCommit?: string
}

export interface RepositoryDiffStatus {
  readonly additions: number
  readonly deletions: number
  readonly files: number
  readonly patch?: string
  /** Files left out of `patch` because they alone, or the total, would exceed the budget. */
  readonly elided?: readonly string[]
  readonly truncated: boolean
}

export interface RepositoryStatus {
  readonly status: 'ready' | 'not-repository' | 'unavailable'
  readonly cwd: string
  readonly root?: string
  readonly branch?: string
  readonly detached?: boolean
  readonly worktree?: boolean
  readonly dirty?: boolean
  readonly upstream?: boolean
  readonly ahead?: number
  readonly behind?: number
  readonly remote?: string
  readonly pullRequest?: RepositoryPullRequestStatus
  readonly diff?: RepositoryDiffStatus
  /** Commits on origin/<base> that are not on HEAD, for open pull requests. */
  readonly baseBehind?: number
  /** Unmerged paths: the files a stopped merge or rebase is waiting on. */
  readonly conflicts?: readonly string[]
  /** The stopped operation itself, present even once every conflict is staged. */
  readonly operation?: RepositoryOperation
  /** A pull request the session opened, read by number: no checkout of its
   *  own sits on that branch any more. `root`, when present, is a clone of
   *  the repository through which gh can still act on it. */
  readonly pullRequestOnly?: boolean
}

type RepositoryRuntime = Pick<SubprocessRuntime, 'resolveExecutable' | 'spawn'>

interface CommandResult {
  readonly exitCode: number | null
  readonly stdout: string
  readonly lossy: boolean
}

function bounded(value: string): string {
  return value.trim().slice(0, MAX_TEXT_CHARS)
}

async function collect(handle: SubprocessHandle): Promise<CommandResult> {
  const outcome = await handle.done
  const stdout = handle.collected.stdout?.readFrom(0)
  return {
    exitCode: outcome.exitCode,
    stdout: stdout?.text ?? '',
    lossy: stdout?.lossy === true,
  }
}

/** Like `run`, for an answer that is kept: a process that was stopped, for
 *  example by the clock, has given none. */
async function answer(...args: Parameters<typeof run>): Promise<CommandResult> {
  const result = await run(...args)
  if (result.exitCode === null) throw new Error('git was stopped')
  return result
}

async function run(
  runtime: RepositoryRuntime,
  executable: string,
  args: readonly string[],
  cwd: string,
  timeoutMs: number,
  maxBytes = MAX_OUTPUT_BYTES,
): Promise<CommandResult> {
  const signal = AbortSignal.timeout(timeoutMs)
  return collect(runtime.spawn({
    argv: [executable, ...args],
    cwd,
    stdio: {
      stdin: 'ignore',
      stdout: { maxBytes },
      stderr: { maxBytes: MAX_OUTPUT_BYTES },
    },
    graceMs: 1_000,
    signal,
    env: {},
  }))
}

function normalizedPath(value: string): string {
  return value.replaceAll('\\', '/').replace(/\/+$/u, '').toLocaleLowerCase('en-US')
}

export function parseGitStatus(output: string): {
  branch?: string
  detached: boolean
  dirty: boolean
  upstream: boolean
  ahead?: number
  behind?: number
  conflicts?: readonly string[]
} {
  let branch: string | undefined
  let detached = false
  let dirty = false
  let upstream = false
  let ahead: number | undefined
  let behind: number | undefined
  const conflicts: string[] = []
  for (const line of output.split(/\r?\n/u)) {
    if (line.startsWith('# branch.head ')) {
      const head = bounded(line.slice('# branch.head '.length))
      if (head === '(detached)') detached = true
      else if (head.length > 0 && head !== '(unknown)') branch = head
      continue
    }
    if (line.startsWith('# branch.upstream ')) {
      upstream = true
      continue
    }
    if (line.startsWith('# branch.ab ')) {
      const counts = /^# branch\.ab \+(\d+) -(\d+)$/u.exec(line)
      if (counts !== null) {
        ahead = Number(counts[1])
        behind = Number(counts[2])
      }
      continue
    }
    // `u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>`: unmerged paths
    // are the only conflict signal the status carries, and they also read as
    // dirty below -- a stopped merge owns the tree until it is resolved.
    if (line.startsWith('u ')) {
      const path = line.split(' ').slice(10).join(' ')
      if (path.length > 0 && conflicts.length < MAX_CONFLICT_PATHS) conflicts.push(bounded(path))
    }
    if (line.length > 0 && !line.startsWith('# ')) dirty = true
  }
  return {
    ...(branch === undefined ? {} : { branch }),
    detached,
    dirty,
    upstream,
    ...(ahead === undefined ? {} : { ahead }),
    ...(behind === undefined ? {} : { behind }),
    ...(conflicts.length === 0 ? {} : { conflicts }),
  }
}

/** Ordered so the rebase directories win: a conflicted rebase also writes
 *  MERGE_HEAD-like state, and the two are resumed by different commands. */
const OPERATION_MARKERS: readonly (readonly [string, RepositoryOperation])[] = [
  ['rebase-merge', 'rebase'],
  ['rebase-apply', 'rebase'],
  ['MERGE_HEAD', 'merge'],
  ['CHERRY_PICK_HEAD', 'cherry-pick'],
  ['REVERT_HEAD', 'revert'],
]

export interface RepositoryOperationState {
  readonly operation: RepositoryOperation
  /** The branch the rebase parked. Git status only reports `(detached)` while
   *  it replays, so `head-name` is the only place the real branch survives. */
  readonly branch?: string
}

/** Reads the in-progress operation out of the worktree's own git dir -- linked
 *  worktrees keep their own, so this must not be handed the common dir. */
export async function detectRepositoryOperation(gitDir: string): Promise<RepositoryOperationState | undefined> {
  for (const [marker, operation] of OPERATION_MARKERS) {
    const path = join(gitDir, marker)
    try {
      await stat(path)
    } catch {
      continue
    }
    const headName = operation === 'rebase' ? await readFile(join(path, 'head-name'), 'utf8').catch(() => '') : ''
    const branch = bounded(headName).replace(/^refs\/heads\//u, '')
    // A rebase started from a detached HEAD writes exactly that as the name.
    return { operation, ...(branch.length === 0 || branch.includes(' ') ? {} : { branch }) }
  }
  return undefined
}

/**
 * Pack a unified diff into a byte budget one whole file at a time.
 *
 * A single oversized file (a lockfile, a bundle) used to void the entire
 * patch, which read as "no changes" in the panel. Files are kept in git's
 * order while they fit; a file past its own cap or past what is left of the
 * budget is skipped and named, so the panel still shows every other change.
 */
export function packPatchByFile(
  patch: string,
  budget = MAX_DIFF_BYTES,
  perFile = MAX_FILE_PATCH_BYTES,
): { patch: string; elided: string[] } {
  let packed = ''
  const elided: string[] = []
  for (const section of patch.split(/(?=^diff --git )/mu)) {
    if (section.length === 0) continue
    if (section.length <= perFile && packed.length + section.length <= budget) {
      packed += section
      continue
    }
    const header = /^diff --git a\/(?<a>.*?) b\/(?<b>.*)$/mu.exec(section)
    elided.push(header?.groups?.['b'] ?? header?.groups?.['a'] ?? '?')
  }
  return { patch: packed, elided }
}

export function parseDiffNumstat(value: string): Omit<RepositoryDiffStatus, 'patch' | 'truncated'> {
  let additions = 0
  let deletions = 0
  let files = 0
  for (const line of value.split(/\r?\n/u)) {
    if (line.length === 0) continue
    const [added, deleted] = line.split('\t')
    files += 1
    if (added !== undefined && /^\d+$/u.test(added)) additions += Number(added)
    if (deleted !== undefined && /^\d+$/u.test(deleted)) deletions += Number(deleted)
  }
  return { additions, deletions, files }
}

export function parseGitHubRemote(value: string): string | undefined {
  const remote = bounded(value)
  // An https remote may carry credentials (`https://x-access-token:…@github.com/…`).
  // They are matched and dropped here: only `owner/repo` leaves this function.
  const match = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/iu.exec(remote)
  if (match?.[1] === undefined || match[2] === undefined) return undefined
  return `${match[1]}/${match[2]}`
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function aggregateChecks(value: unknown): RepositoryCheckState {
  if (!Array.isArray(value) || value.length === 0) return 'none'
  let pending = false
  for (const item of value) {
    const check = record(item)
    if (check === undefined) continue
    const conclusion = typeof check.conclusion === 'string' ? check.conclusion.toUpperCase() : undefined
    const status = typeof check.status === 'string' ? check.status.toUpperCase() : undefined
    const state = typeof check.state === 'string' ? check.state.toUpperCase() : undefined
    if (['FAILURE', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED'].includes(conclusion ?? state ?? '')) return 'failing'
    if (status !== undefined && status !== 'COMPLETED') pending = true
    if (['PENDING', 'EXPECTED'].includes(state ?? '')) pending = true
  }
  return pending ? 'pending' : 'passing'
}

function reviewState(value: unknown): RepositoryReviewState {
  if (value === 'APPROVED') return 'approved'
  if (value === 'CHANGES_REQUESTED') return 'changes-requested'
  if (value === 'REVIEW_REQUIRED') return 'review-required'
  return 'none'
}

export function parsePullRequest(value: unknown): RepositoryPullRequestStatus | undefined {
  const input = record(value)
  if (input === undefined
    || !Number.isSafeInteger(input.number)
    || Number(input.number) <= 0
    || typeof input.title !== 'string'
    || typeof input.url !== 'string') return undefined
  let url: URL
  try {
    url = new URL(input.url)
  } catch {
    return undefined
  }
  if (url.protocol !== 'https:' || url.hostname !== 'github.com') return undefined
  const rawState = typeof input.state === 'string' ? input.state.toUpperCase() : ''
  const state = input.mergedAt !== undefined && input.mergedAt !== null
    ? 'merged'
    : rawState === 'OPEN' ? 'open' : rawState === 'CLOSED' ? 'closed' : undefined
  if (state === undefined) return undefined
  return {
    number: Number(input.number),
    title: bounded(input.title),
    url: url.href,
    state,
    draft: input.isDraft === true,
    review: reviewState(input.reviewDecision),
    checks: aggregateChecks(input.statusCheckRollup),
    ...(typeof input.mergeStateStatus === 'string'
      ? { mergeState: bounded(input.mergeStateStatus) }
      : {}),
    ...(typeof input.headRefName === 'string' && input.headRefName.length > 0 ? { headBranch: bounded(input.headRefName) } : {}),
    ...(typeof input.headRefOid === 'string' && input.headRefOid.length > 0 ? { headCommit: bounded(input.headRefOid) } : {}),
    ...(typeof record(input.author)?.login === 'string'
      ? { author: bounded(String(record(input.author)?.login)) }
      : {}),
    ...(typeof input.createdAt === 'string' && Number.isFinite(Date.parse(input.createdAt))
      ? { createdAt: new Date(input.createdAt).toISOString() }
      : {}),
    ...(typeof input.mergedAt === 'string' && Number.isFinite(Date.parse(input.mergedAt))
      ? { mergedAt: new Date(input.mergedAt).toISOString() }
      : {}),
    ...(typeof input.baseRefName === 'string' && bounded(input.baseRefName).length > 0
      ? { baseBranch: bounded(input.baseRefName) }
      : {}),
  }
}

/** One query for the pull requests of `count` branches, `$b0`, `$b1`, ... in
 *  the aliases of the same names. Thirty per branch is what `gh pr view` reads. */
function pullRequestsQuery(count: number): string {
  const branches = Array.from({ length: count }, (_, index) => `b${index}`)
  return `query($owner:String!,$name:String!,${branches.map(name => `$${name}:String!`).join(',')}){
  repository(owner:$owner,name:$name){
    defaultBranchRef{name}
    ${branches.map(name => `${name}:pullRequests(headRefName:$${name},first:30,orderBy:{field:CREATED_AT,direction:DESC}){...found}`).join('\n    ')}
  }
}
fragment found on PullRequestConnection{nodes{
  number title url state isDraft reviewDecision mergeStateStatus mergedAt createdAt baseRefName headRefName headRefOid isCrossRepository
  author{__typename login}
  statusCheckRollup{state contexts(first:100){pageInfo{hasNextPage} nodes{
    ...on StatusContext{state}
    ...on CheckRun{status conclusion}
  }}}
}}`
}

/** The pull request `gh pr view <branch>` shows: an open one before a settled
 *  one, then the newest. A fork's branch of the same name is another branch,
 *  and a settled pull request says nothing about the default branch. Only a
 *  branch named like a number differs: gh reads that name as a pull request. */
function branchPullRequest(connection: unknown, isDefaultBranch: boolean): RepositoryPullRequestStatus | undefined {
  const nodes = record(connection)?.nodes
  if (!Array.isArray(nodes)) return undefined
  const own = nodes.map(record).filter(node => node !== undefined && node.isCrossRepository !== true)
  const node = own.find(item => item?.state === 'OPEN') ?? (isDefaultBranch ? undefined : own[0])
  if (node === undefined) return undefined
  const rollup = record(node.statusCheckRollup)
  const contexts = record(rollup?.contexts)
  const checks: unknown[] = Array.isArray(contexts?.nodes) ? contexts.nodes : []
  const author = record(node.author)
  return parsePullRequest({
    ...node,
    // gh names an app this way, so the author reads the same as before.
    ...(author?.__typename === 'Bot' ? { author: { login: `app/${String(author.login)}` } } : {}),
    // GitHub's own verdict stands in for the checks past the first page.
    statusCheckRollup: record(contexts?.pageInfo)?.hasNextPage === true ? [...checks, { state: rollup?.state }] : checks,
  })
}

/** By the kind of a `git status --porcelain=v2` entry: changed, renamed, unmerged, untracked. */
const FIELDS_BEFORE_PATH: Readonly<Record<string, number>> = { 1: 8, 2: 9, u: 10, '?': 1 }

/** Tells one version of a file from the next. */
async function stamp(path: string, read: typeof stat = stat): Promise<string> {
  const file = await read(path, { bigint: true }).catch(() => undefined)
  return file === undefined ? 'absent' : `${file.ino}:${file.size}:${file.mtimeNs}:${file.ctimeNs}`
}

/** Changes whenever `refs/remotes/origin/<branch>` can have moved: its own
 *  file, the file it points to, and the two places where Git packs refs. */
async function originRefStamp(commonDir: string, branch: string): Promise<string> {
  const file = join(commonDir, 'refs/remotes/origin', branch)
  const target = /^ref: (refs\/[^\0\r\n]+)/u.exec(await readFile(file, 'utf8').catch(() => ''))?.[1]
  return (await Promise.all([
    stamp(file),
    ...(target === undefined || target.split('/').includes('..') ? [] : [stamp(join(commonDir, target))]),
    stamp(join(commonDir, 'packed-refs')),
    stamp(join(commonDir, 'reftable/tables.list')),
    stamp(join(commonDir, 'shallow')),
  ])).join('|')
}

/** Changes whenever Git can find another checkout around `cwd`: it takes the
 *  nearest folder with a `.git`. That entry is made once per checkout, and its
 *  own times change with each command, so only its identity and birth count. */
async function placeStamp(cwd: string): Promise<string> {
  const folders = [await realpath(cwd).catch(() => cwd)]
  for (let at = folders[0]!; dirname(at) !== at;) folders.push(at = dirname(at))
  const made = await Promise.all(folders.map(async folder => {
    const entry = await stat(join(folder, '.git'), { bigint: true }).catch(() => undefined)
    return entry === undefined ? 'absent' : `${entry.ino}:${entry.birthtimeNs}`
  }))
  return [folders[0], ...made].join('|')
}

/** Where Git keeps one checkout. */
interface CheckoutPlace {
  readonly root: string
  readonly gitDir: string
  readonly commonDir: string
}

/** Everything a checkout's diff against `base` depends on, or undefined when
 *  that cannot be told cheaply. The status names HEAD, the index entries and
 *  the changed paths, but not what the changed files hold: each one's inode
 *  times stand for that. An untracked directory or a submodule hides changes
 *  behind one entry. A quoted path would have to be decoded first, and one that
 *  is not UTF-8 is not the name of the file any more. */
async function diffKey(root: string, base: string, status: CommandResult): Promise<string | undefined> {
  if (status.lossy) return undefined
  const parts = [base, status.stdout]
  for (const line of status.stdout.split(/\r?\n/u)) {
    if (line.length === 0 || line.startsWith('# ')) continue
    const fieldsBeforePath = FIELDS_BEFORE_PATH[line.slice(0, 1)]
    if (fieldsBeforePath === undefined) return undefined
    const fields = line.split(' ')
    if (fieldsBeforePath > 1 && fields[2] !== 'N...') return undefined
    // A rename lists the new path, a tab, then the old one.
    const path = fields.slice(fieldsBeforePath).join(' ').split('\t')[0] ?? ''
    if (path.length === 0 || path.startsWith('"') || path.includes('\uFFFD') || path.endsWith('/')) return undefined
    parts.push(await stamp(join(root, path), lstat as typeof stat))
  }
  return parts.join('\n')
}

/** One query to GitHub, and the branches it covers. */
interface PullRequestRound {
  readonly branches: ReadonlySet<string>
  readonly answers: Promise<ReadonlyMap<string, RepositoryPullRequestStatus>>
  readonly sentAt: number
  running: boolean
}

interface PullRequestLookup {
  /** When each branch was last asked for, the ones of the last queries at the end. */
  readonly askedAt: Map<string, number>
  round?: PullRequestRound
}

export interface RepositoryFileLines {
  /** Requested 1-based inclusive slice of the working-tree file, clipped to its end. */
  readonly lines: readonly string[]
  /** Total line count of the file. */
  readonly total: number
}

export class RepositoryFileError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.name = 'RepositoryFileError'
    this.code = code
  }
}

export class RepositoryStatusService {
  readonly #runtime: RepositoryRuntime
  readonly #cacheTtlMs: number
  readonly #cache = new Map<string, { expiresAt: number; value: Promise<RepositoryStatus> }>()
  readonly #lastReady = new Map<string, RepositoryStatus>()
  readonly #settled = new Map<string, { expiresAt: number; value: RepositoryStatus }>()
  readonly #worktrees = new Map<string, { expiresAt: number; value: Promise<readonly string[]> }>()
  /** By repository, so that its checkouts share one query. */
  readonly #pullRequests = new Map<string, PullRequestLookup>()
  readonly #diffs = new Map<string, { expiresAt: number; root: string; key: string; value: RepositoryDiffStatus }>()
  /** Answers of Git that hold while the files in `key` do, by checkout and question. */
  readonly #facts = new Map<string, Map<string, { expiresAt: number; key: string; value: unknown }>>()
  readonly #places = new Map<string, { expiresAt: number; key: string; value: CheckoutPlace }>()
  readonly #git: () => Promise<string>
  readonly #gh: () => Promise<string | undefined>
  readonly #roots = new Map<string, Promise<string | undefined>>()

  constructor(runtime: RepositoryRuntime, cacheTtlMs = CACHE_TTL_MS) {
    this.#runtime = runtime
    this.#cacheTtlMs = cacheTtlMs
    this.#git = memoizeExecutable(signal => runtime.resolveExecutable('git', toolPathEnv(), signal), GIT_TIMEOUT_MS)
    const gh = memoizeExecutable(signal => runtime.resolveExecutable('gh', toolPathEnv(), signal), GIT_TIMEOUT_MS)
    this.#gh = () => gh().catch(() => undefined)
  }

  /** `signal` bounds the scan itself, not just the caller's patience: the
   *  untracked-file diff below is a serial spawn loop that can outlive any
   *  route budget, and work nobody is waiting for still occupies the process. */
  inspect(cwd: string, signal?: AbortSignal): Promise<RepositoryStatus> {
    const current = this.#cache.get(cwd)
    if (current !== undefined && current.expiresAt > Date.now()) return current.value
    const value = this.#inspect(cwd, signal).then(next => this.#stabilize(cwd, next))
    this.#cache.set(cwd, { expiresAt: Date.now() + this.#cacheTtlMs, value })
    void value.catch(() => this.#cache.delete(cwd))
    return value
  }

  /** `inspect` for a checkout the session only passed through. Once its pull
   *  request is merged and nothing is left uncommitted, nothing about it is
   *  going to change, yet every sweep paid a git chain and a GitHub call for
   *  it: nine such checkouts took 34 s. A settled answer is kept for a while;
   *  an action on the checkout invalidates it like any other. */
  async inspectLinked(root: string, signal?: AbortSignal): Promise<RepositoryStatus> {
    const known = this.#settled.get(root)
    if (known !== undefined && known.expiresAt > Date.now()) return known.value
    const status = await this.inspect(root, signal)
    if (status.status === 'ready' && status.pullRequest?.state === 'merged' && status.dirty !== true) {
      this.#settled.set(root, { expiresAt: Date.now() + SETTLED_CHECKOUT_TTL_MS, value: status })
    } else {
      this.#settled.delete(root)
    }
    return status
  }

  /** One pull request by number, as the checkout-shaped status the panels
   *  read: a session that opened a pull request in another repository and
   *  then moved that checkout back to its base branch still has the pull
   *  request. No root, no diff; `cwd` is only where gh runs. Same cache and
   *  stabilisation as `inspect`, keyed off the pull request. */
  inspectPullRequest(cwd: string, repository: string, number: number): Promise<RepositoryStatus> {
    const key = `gh:${repository}#${number}`
    const current = this.#cache.get(key)
    if (current !== undefined && current.expiresAt > Date.now()) return current.value
    const value = (async (): Promise<RepositoryStatus> => {
      const gh = await this.#gh()
      if (gh === undefined) return { status: 'unavailable', cwd }
      const result = await run(this.#runtime, gh, ['pr', 'view', String(number), '--repo', repository, '--json', PULL_REQUEST_FIELDS], cwd, GH_TIMEOUT_MS)
      const raw: unknown = result.exitCode === 0 ? JSON.parse(result.stdout) : undefined
      const pullRequest = parsePullRequest(raw)
      if (pullRequest === undefined) return { status: 'unavailable', cwd }
      // The pull request's own diff stands in for the working tree the
      // session no longer has on that branch.
      const counts = record(raw)
      const count = (value: unknown): number => (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0)
      const patch = await run(this.#runtime, gh, ['pr', 'diff', String(number), '--repo', repository], cwd, GH_TIMEOUT_MS, MAX_RAW_DIFF_BYTES)
      const packed = patch.exitCode === 0 && !patch.lossy ? packPatchByFile(patch.stdout) : undefined
      return {
        status: 'ready',
        cwd,
        remote: repository,
        ...(pullRequest.headBranch === undefined ? {} : { branch: pullRequest.headBranch }),
        detached: false,
        worktree: false,
        dirty: false,
        pullRequest,
        pullRequestOnly: true,
        diff: {
          additions: count(counts?.additions),
          deletions: count(counts?.deletions),
          files: count(counts?.changedFiles),
          ...(packed === undefined ? {} : { patch: packed.patch }),
          ...(packed === undefined || packed.elided.length === 0 ? {} : { elided: packed.elided }),
          truncated: packed === undefined,
        },
      }
    })().then(next => this.#stabilize(key, next), (): RepositoryStatus => ({ status: 'unavailable', cwd }))
    // A pull request moves slower than a working tree, and a log can name
    // ones gh cannot show (a fixture, a deleted fork): one network round per
    // minute each, not one per sweep.
    this.#cache.set(key, { expiresAt: Date.now() + this.#cacheTtlMs * PULL_REQUEST_TTL_FACTOR, value })
    return value
  }

  invalidate(cwd: string): void {
    this.#cache.delete(cwd)
    this.#lastReady.delete(cwd)
    this.#settled.delete(cwd)
    this.#facts.clear()
    this.#places.clear()
    // An action names the root of the checkout; a session can sit in a folder below it.
    for (const [key, diff] of this.#diffs) if (key === cwd || diff.root === cwd) this.#diffs.delete(key)
    // A query sent before the action must not answer for the state after it.
    this.#pullRequests.clear()
    // An action through a clone can be on a pull request read by number (a
    // linked merge); which one is not recorded, and there are only a handful.
    for (const key of this.#cache.keys()) if (key.startsWith('gh:')) this.#cache.delete(key)
  }

  /** Every checkout of the repository at `root`, the one at `root` included:
   *  what `git worktree list` knows. Work a teammate agent does in a sibling
   *  worktree never appears in this session's own tool calls, so the touched
   *  paths cannot find it; git can. Kept briefly, since worktrees come and go. */
  worktreesOf(root: string): Promise<readonly string[]> {
    const known = this.#worktrees.get(root)
    if (known !== undefined && known.expiresAt > Date.now()) return known.value
    const value = (async () => {
      const listed = await run(this.#runtime, await this.#git(), ['worktree', 'list', '--porcelain'], root, GIT_TIMEOUT_MS)
      if (listed.exitCode !== 0) return []
      return parseWorktreeList(listed.stdout)
    })().catch((): readonly string[] => [])
    this.#worktrees.set(root, { expiresAt: Date.now() + WORKTREE_LIST_TTL_MS, value })
    return value
  }

  /** The repository holding `directory`, or undefined outside any. A root
   *  does not move, so a settled answer is kept for the service's lifetime;
   *  a probe that could not run is not an answer and is asked again. */
  rootOf(directory: string): Promise<string | undefined> {
    const known = this.#roots.get(directory)
    if (known !== undefined) return known
    const value = (async () => {
      const top = await run(this.#runtime, await this.#git(), ['rev-parse', '--path-format=absolute', '--show-toplevel'], directory, GIT_TIMEOUT_MS)
      return top.exitCode === 0 ? resolve(top.stdout.trim()) : undefined
    })().catch((): undefined => {
      this.#roots.delete(directory)
      return undefined
    })
    this.#roots.set(directory, value)
    return value
  }

  dispose(): void {
    this.#roots.clear()
    this.#cache.clear()
    this.#lastReady.clear()
    this.#settled.clear()
    this.#worktrees.clear()
    this.#pullRequests.clear()
    this.#diffs.clear()
    this.#facts.clear()
    this.#places.clear()
  }

  /** The kept answer of Git to `question`, or a new one from `ask`. A refusal
   *  is an answer too, and comes back as undefined; a probe that could not
   *  run throws, and is asked again. */
  async #fact<T>(cwd: string, question: string, key: string, ask: () => Promise<T | undefined>): Promise<T | undefined> {
    let facts = this.#facts.get(cwd)
    if (facts === undefined) this.#facts.set(cwd, facts = new Map())
    const known = facts.get(question)
    if (known !== undefined && known.key === key && known.expiresAt > Date.now()) return known.value as T | undefined
    const expiresAt = Date.now() + GIT_FACT_MS
    const value = await ask()
    facts.set(question, { expiresAt, key, value })
    return value
  }

  /** Where Git keeps the checkout around `cwd`; undefined outside any. */
  async #place(cwd: string, git: string): Promise<CheckoutPlace | undefined> {
    const known = this.#places.get(cwd)
    const key = await placeStamp(cwd)
    if (known !== undefined && known.key === key && known.expiresAt > Date.now()) return known.value
    this.#places.delete(cwd)
    const expiresAt = Date.now() + GIT_FACT_MS
    const paths = await answer(this.#runtime, git, [
      'rev-parse', '--path-format=absolute', '--show-toplevel', '--absolute-git-dir', '--git-common-dir',
    ], cwd, GIT_TIMEOUT_MS)
    if (paths.exitCode !== 0) return undefined
    const [root = '', gitDir = '', commonDir = ''] = paths.stdout.split(/\r?\n/u).map(bounded)
    if (root.length === 0 || gitDir.length === 0 || commonDir.length === 0) throw new Error('git named no folder')
    const value = { root, gitDir, commonDir }
    this.#places.set(cwd, { expiresAt, key, value })
    return value
  }

  #stabilize(cwd: string, next: RepositoryStatus): RepositoryStatus {
    const previous = this.#lastReady.get(cwd)
    if (next.status !== 'ready') return previous ?? next
    const sameCheckout = previous?.root === next.root && previous?.branch === next.branch
    // Only a diff that Git could not give is filled in: a new one is what the checkout holds now.
    const stable = sameCheckout && next.diff === undefined && previous?.diff !== undefined ? { ...next, diff: previous.diff } : next
    this.#lastReady.set(cwd, stable)
    return stable
  }

  /** Lines [from, to] of a working-tree file, used to expand unmodified context around diff hunks. */
  async fileLines(cwd: string, relativePath: string, from: number, to: number): Promise<RepositoryFileLines> {
    if (relativePath.length === 0 || isAbsolute(relativePath) || relativePath.includes('\0') || relativePath.split(/[\\/]/u).includes('..')) {
      throw new RepositoryFileError('invalid-request', 'The file path must be relative to the repository.')
    }
    if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < from || to - from >= MAX_FILE_LINES_PER_REQUEST) {
      throw new RepositoryFileError('invalid-request', 'The requested line range is invalid.')
    }
    const git = await this.#git()
    const top = await run(this.#runtime, git, ['rev-parse', '--path-format=absolute', '--show-toplevel'], cwd, GIT_TIMEOUT_MS)
    if (top.exitCode !== 0) throw new RepositoryFileError('not-repository', 'The directory is not inside a git repository.')
    const root = resolve(top.stdout.trim())
    const target = resolve(root, relativePath)
    if (target !== root && !target.startsWith(root + sep)) throw new RepositoryFileError('invalid-request', 'The file path escapes the repository.')
    const content = await readFile(target, 'utf8')
    if (content.length > MAX_FILE_BYTES) throw new RepositoryFileError('too-large', 'The file is too large to expand.')
    const all = content.split(/\r?\n/u)
    if (all.at(-1) === '') all.pop()
    return { lines: all.slice(from - 1, to), total: all.length }
  }

  async #inspect(cwd: string, signal?: AbortSignal): Promise<RepositoryStatus> {
    const safeCwd = bounded(cwd)
    const startedAt = Date.now()
    let git: string
    try {
      git = await this.#git()
    } catch {
      return { status: 'unavailable', cwd: safeCwd }
    }
    try {
      const place = await this.#place(cwd, git)
      if (place === undefined) return { status: 'not-repository', cwd: safeCwd }
      const { root, gitDir, commonDir } = place
      // From the root: git names the paths relative to the folder it runs in, and diffKey reads those files.
      const statusResult = await run(this.#runtime, git, [...PLAIN_NAMES, 'status', '--porcelain=v2', '--branch', '--untracked-files=normal'], root, GIT_TIMEOUT_MS)
      if (statusResult.exitCode !== 0) return { status: 'unavailable', cwd: safeCwd }
      const status = parseGitStatus(statusResult.stdout)
      if (status.conflicts !== undefined && normalizedPath(cwd) !== normalizedPath(root)) {
        // The session is asked to resolve these files, so they are named from its own folder.
        // Those names can be far longer than the ones above: a cut list would read as no conflict.
        const fromCwd = await run(this.#runtime, git, [...PLAIN_NAMES, '-c', 'status.relativePaths=true', 'status', '--porcelain=v2', '--untracked-files=no'], cwd, GIT_TIMEOUT_MS, MAX_RAW_DIFF_BYTES)
        if (fromCwd.exitCode !== 0 || fromCwd.lossy) return { status: 'unavailable', cwd: safeCwd }
        status.conflicts = parseGitStatus(fromCwd.stdout).conflicts ?? []
      }
      const operation = await detectRepositoryOperation(gitDir)
      // A stopped rebase detaches HEAD, which would otherwise drop the branch,
      // its pull request and every control keyed on them for as long as the
      // conflict lasts -- exactly when the user needs them most.
      const branch = operation?.branch ?? status.branch
      const configured = await Promise.all([stamp(join(commonDir, 'config')), stamp(join(gitDir, 'config.worktree'))])
      const remote = await this.#fact(cwd, 'remote', configured.join('|'), async () => {
        const result = await answer(this.#runtime, git, ['remote', 'get-url', 'origin'], cwd, GIT_TIMEOUT_MS)
        return result.exitCode === 0 ? parseGitHubRemote(result.stdout) : undefined
      }).catch(() => undefined)
      const asked = branch === undefined || remote === undefined
        ? undefined
        : await this.#pullRequest(cwd, remote, branch, startedAt)
      // GitHub can be out of reach for a while: the pull request it last named
      // stays, and the diff goes on against the base of that one.
      const last = this.#lastReady.get(cwd)
      const pullRequest = asked ?? (last?.root === root && last.branch === branch ? last.pullRequest : undefined)
      // Without a pull request the branch is measured against origin's
      // default branch (refs/remotes/origin/HEAD), so committed work stays
      // visible before it is pushed; a checkout without that ref falls back
      // to the working tree alone.
      const head = /^# branch\.oid (\S+)$/mu.exec(statusResult.stdout)?.[1] ?? ''
      const against = async <T>(question: string, base: string, ask: (base: string) => Promise<T | undefined>): Promise<T | undefined> =>
        await this.#fact(cwd, `${question} ${base}`, `${head}|${await originRefStamp(commonDir, base)}`, () => ask(base)).catch(() => undefined)
      const fork = await against('merge-base', pullRequest?.baseBranch ?? 'HEAD', base => this.#mergeBase(cwd, git, `refs/remotes/origin/${base}`))
      // A squash merge leaves the commits of the branch out of its base. They
      // have landed all the same: only what came after them is still a change.
      const merged = pullRequest?.state === 'merged' ? pullRequest.headCommit : undefined
      const landed = merged === undefined || fork === undefined
        ? undefined
        : await this.#fact(cwd, 'landed', `${head}|${merged}|${fork}`, () => this.#landed(cwd, git, merged, fork)).catch(() => undefined)
      const diffBase = landed ?? fork ?? 'HEAD'
      const diff = status.dirty || diffBase !== 'HEAD'
        ? await this.#reusedDiff(cwd, git, root, diffBase, statusResult, signal)
        : { additions: 0, deletions: 0, files: 0, truncated: false }
      const baseBehind = pullRequest?.state === 'open' && pullRequest.baseBranch !== undefined
        ? await against('behind', pullRequest.baseBranch, base => this.#baseBehind(cwd, git, base))
        : undefined
      return {
        status: 'ready',
        cwd: safeCwd,
        root,
        ...status,
        ...(branch === undefined ? {} : { branch }),
        ...(operation === undefined ? {} : { operation: operation.operation }),
        worktree: normalizedPath(gitDir) !== normalizedPath(commonDir),
        ...(remote === undefined ? {} : { remote }),
        ...(pullRequest === undefined ? {} : { pullRequest }),
        ...(diff === undefined ? {} : { diff }),
        ...(baseBehind === undefined ? {} : { baseBehind }),
      }
    } catch {
      return { status: 'unavailable', cwd: safeCwd }
    }
  }

  async #baseBehind(cwd: string, git: string, baseBranch: string): Promise<number | undefined> {
    const result = await answer(this.#runtime, git, ['rev-list', '--count', `HEAD..refs/remotes/origin/${baseBranch}`, '--'], cwd, GIT_TIMEOUT_MS)
    if (result.exitCode !== 0 || result.lossy) return undefined
    const count = Number(bounded(result.stdout))
    return Number.isSafeInteger(count) && count >= 0 ? count : undefined
  }

  async #mergeBase(cwd: string, git: string, other: string): Promise<string | undefined> {
    const result = await answer(this.#runtime, git, ['merge-base', 'HEAD', other], cwd, GIT_TIMEOUT_MS)
    if (result.exitCode !== 0 || result.lossy) return undefined
    const oid = bounded(result.stdout)
    return /^[0-9a-f]{40}$/iu.test(oid) ? oid : undefined
  }

  /** The last commit of HEAD that a merged pull request, which ended at
   *  `merged`, brought to its base. Undefined when that commit is not in this
   *  repository, or when it is older than `fork`: a new branch can have the
   *  name of an old one. */
  async #landed(cwd: string, git: string, merged: string, fork: string): Promise<string | undefined> {
    if (!/^[0-9a-f]{40}$/iu.test(merged)) return undefined
    const oid = await this.#mergeBase(cwd, git, merged)
    if (oid === undefined) return undefined
    const newer = await answer(this.#runtime, git, ['merge-base', '--is-ancestor', fork, oid], cwd, GIT_TIMEOUT_MS)
    return newer.exitCode === 0 ? oid : undefined
  }

  /** The diff of the last inspection while the checkout has not changed. It
   *  is by far the most expensive read here, and most sweeps find the same. */
  async #reusedDiff(cwd: string, git: string, root: string, base: string, status: CommandResult, signal?: AbortSignal): Promise<RepositoryDiffStatus | undefined> {
    // Taken before the diff: an edit in between makes the next key differ.
    const key = await diffKey(root, base, status)
    const known = this.#diffs.get(cwd)
    if (key !== undefined && known?.key === key && known.expiresAt > Date.now()) return known.value
    const startedAt = Date.now()
    const value = await this.#diff(root, git, base, signal)
    // A diff cut short by the clock is worth another try; one that is
    // truncated for what the checkout holds comes out the same again.
    const cutShort = signal?.aborted === true || Date.now() - startedAt >= GIT_TIMEOUT_MS
    if (key === undefined || value === undefined || (value.truncated && cutShort)) this.#diffs.delete(cwd)
    else this.#diffs.set(cwd, { expiresAt: Date.now() + DIFF_REUSE_MS, root, key, value })
    return value
  }

  /** Read from the root: in a folder below it, Git lists only the new files of
   *  that folder, and names them from there. */
  async #diff(root: string, git: string, base: string, signal?: AbortSignal): Promise<RepositoryDiffStatus | undefined> {
    try {
      const numstat = await run(this.#runtime, git, ['diff', '--no-ext-diff', '--numstat', base, '--'], root, GIT_TIMEOUT_MS)
      if (numstat.exitCode !== 0 || numstat.lossy) return undefined
      const summary = parseDiffNumstat(numstat.stdout)
      const patch = await run(this.#runtime, git, [...PLAIN_NAMES, ...await diffFuncnameArgs(), 'diff', '--no-ext-diff', '--no-color', '--unified=3', base, '--'], root, GIT_TIMEOUT_MS, MAX_RAW_DIFF_BYTES)
      if (patch.exitCode !== 0) return { ...summary, truncated: true }
      const untracked = await this.#untrackedDiff(root, git, signal)
      const packed = packPatchByFile(`${patch.stdout}${untracked.patch}`)
      return {
        additions: summary.additions + untracked.additions,
        deletions: summary.deletions,
        files: summary.files + untracked.files,
        ...(patch.lossy ? {} : { patch: packed.patch }),
        ...(packed.elided.length === 0 ? {} : { elided: packed.elided }),
        truncated: patch.lossy || untracked.truncated,
      }
    } catch {
      return undefined
    }
  }

  async #untrackedDiff(root: string, git: string, signal?: AbortSignal): Promise<{ additions: number; files: number; patch: string; truncated: boolean }> {
    const listed = await run(this.#runtime, git, ['ls-files', '--others', '--exclude-standard', '-z'], root, GIT_TIMEOUT_MS)
    if (listed.exitCode !== 0 || listed.lossy) return { additions: 0, files: 0, patch: '', truncated: listed.lossy }
    const paths = listed.stdout.split('\0').filter(path => path.length > 0)
    let additions = 0
    let patch = ''
    let truncated = paths.length > MAX_UNTRACKED_DIFFS
    for (const path of paths.slice(0, MAX_UNTRACKED_DIFFS)) {
      // The caller is gone or the route budget elapsed: stop spawning.
      if (signal?.aborted === true) return { additions, files: paths.length, patch, truncated: true }
      const result = await run(this.#runtime, git, [
        ...PLAIN_NAMES, 'diff', '--no-ext-diff', '--no-color', '--unified=3', '--numstat', '--patch', '--no-index', '--', '/dev/null', path,
      ], root, GIT_TIMEOUT_MS, MAX_DIFF_BYTES)
      if (result.exitCode !== 0 && result.exitCode !== 1) {
        truncated = true
        continue
      }
      const start = result.stdout.indexOf('diff --git ')
      additions += parseDiffNumstat(start >= 0 ? result.stdout.slice(0, start) : result.stdout).additions
      if (result.lossy) truncated = true
      else if (start >= 0) patch += result.stdout.slice(start)
    }
    return { additions, files: paths.length, patch, truncated }
  }

  /** The pull request of one branch, for an inspection begun at `since`.
   *
   *  A sweep inspects every checkout of a repository at the same time, so
   *  their branches share a query: one that was sent after the inspection
   *  began is current for it. A branch that came too late for the running
   *  query waits for the next one, with every other branch that came late. */
  async #pullRequest(cwd: string, repository: string, branch: string, since: number): Promise<RepositoryPullRequestStatus | undefined> {
    const gh = await this.#gh()
    if (gh === undefined) return undefined
    let lookup = this.#pullRequests.get(repository)
    if (lookup === undefined) this.#pullRequests.set(repository, lookup = { askedAt: new Map() })
    lookup.askedAt.set(branch, Date.now())
    for (;;) {
      const round = lookup.round
      if (round !== undefined && round.branches.has(branch) && round.sentAt >= since) return (await round.answers).get(branch)
      if (round?.running === true) await round.answers
      else lookup.round = this.#pullRequestRound(cwd, gh, repository, branch, lookup.askedAt)
    }
  }

  #pullRequestRound(cwd: string, gh: string, repository: string, branch: string, askedAt: Map<string, number>): PullRequestRound {
    for (const [name, at] of askedAt) if (Date.now() - at > BRANCH_INTEREST_MS) askedAt.delete(name)
    const branches = [...new Set([branch, ...askedAt.keys()])].slice(0, MAX_BRANCHES_PER_QUERY)
    // The next query starts with the branches that this one leaves out.
    for (const name of branches) {
      const at = askedAt.get(name)
      if (at !== undefined && askedAt.delete(name)) askedAt.set(name, at)
    }
    const round: PullRequestRound = {
      sentAt: Date.now(),
      running: true,
      branches: new Set(branches),
      answers: this.#branchPullRequests(cwd, gh, repository, branches)
        .catch((): ReadonlyMap<string, RepositoryPullRequestStatus> => new Map())
        .then(answers => {
          round.running = false
          return answers
        }),
    }
    return round
  }

  async #branchPullRequests(cwd: string, gh: string, repository: string, branches: readonly string[]): Promise<ReadonlyMap<string, RepositoryPullRequestStatus>> {
    const [owner, name] = repository.split('/')
    const result = await run(this.#runtime, gh, [
      'api', 'graphql',
      '-f', `owner=${owner}`, '-f', `name=${name}`,
      ...branches.flatMap((branch, index) => ['-f', `b${index}=${branch}`]),
      '-f', `query=${pullRequestsQuery(branches.length)}`,
    ], cwd, GH_TIMEOUT_MS, MAX_PULL_REQUESTS_BYTES)
    const found = new Map<string, RepositoryPullRequestStatus>()
    if (result.exitCode !== 0) return found
    const answer = record(record(record(JSON.parse(result.stdout))?.data)?.repository)
    const defaultBranch = record(answer?.defaultBranchRef)?.name
    for (const [index, branch] of branches.entries()) {
      const pullRequest = branchPullRequest(answer?.[`b${index}`], branch === defaultBranch)
      if (pullRequest !== undefined) found.set(branch, pullRequest)
    }
    return found
  }
}
