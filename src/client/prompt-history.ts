/** Prompt history for Claude composers: Up/Down recall and the Ctrl+R search.
 *
 *  The list is every prompt typed in a DSH session that shares this session's
 *  working directory, the way the Claude Code CLI keeps one history per
 *  project. It comes from the Host's own log: a typed prompt is a
 *  `user/message` event with `source.kind === 'user'` (the same record the
 *  Host's own recall reads, `loadedPrompts` in the conversation facade).
 *
 *  Ported in part from oh-my-claude (MIT, lcestou): recall.ts, history-search.tsx. */

import { SUPERVISOR_TURN_LABELS } from '../turn-labels.ts'

/** Upper bounds: sessions read, messages per session page, prompts listed. */
export const HISTORY_SESSION_LIMIT = 30
export const HISTORY_PAGE_MESSAGES = 60
export const HISTORY_PROMPT_LIMIT = 200

export interface HistoryPrompt {
  readonly text: string
  readonly time: number
  readonly sessionId: string
}

interface RecordLike {
  readonly type?: unknown
  readonly event?: { readonly type?: unknown; readonly time?: unknown; readonly data?: unknown }
}

/** The typed prompts of one page of log records, oldest first. */
export function promptsOfRecords(sessionId: string, records: readonly unknown[]): HistoryPrompt[] {
  const prompts: HistoryPrompt[] = []
  for (const raw of records) {
    const record = raw as RecordLike
    if (record?.type !== 'event' || record.event?.type !== 'user/message') continue
    const data = record.event.data as { source?: { kind?: unknown }; content?: unknown } | undefined
    if (data?.source?.kind !== 'user' || !Array.isArray(data.content)) continue
    const text = data.content
      .map(block => {
        const item = block as { type?: unknown; text?: unknown }
        return item?.type === 'text' && typeof item.text === 'string' ? item.text : ''
      })
      .join('')
    if (text.trim() === '' || SUPERVISOR_TURN_LABELS.has(text)) continue
    prompts.push({ text, time: typeof record.event.time === 'number' ? record.event.time : 0, sessionId })
  }
  return prompts
}

/** The texts of one batch of sessions, newest first. */
function newestFirst(prompts: readonly HistoryPrompt[]): string[] {
  return prompts
    .map((prompt, index) => ({ prompt, index }))
    // Same time: later in the log is newer.
    .sort((left, right) => right.prompt.time - left.prompt.time || right.index - left.index)
    .map(({ prompt }) => prompt.text)
}

/** Walk state: `index` -1 means the user's own draft is shown, saved in `draft`. */
export interface RecallWalk {
  readonly entries: readonly string[]
  readonly index: number
  readonly draft: string
  /** The text last written into the composer; any other draft ends the walk. */
  readonly shown: string | undefined
}

export const IDLE_WALK: RecallWalk = { entries: [], index: -1, draft: '', shown: undefined }

export interface RecallMove {
  readonly walk: RecallWalk
  /** New composer text; undefined leaves the key to the editor. */
  readonly set?: string
}

/** One Up or Down. A walk that was edited (the draft differs from what it
 *  wrote) restarts from the current draft, as the CLI does. */
export function recallStep(walk: RecallWalk, key: 'up' | 'down', draft: string, entries: readonly string[]): RecallMove {
  const live = walk.shown !== undefined && walk.shown === draft && walk.index >= 0
  const current: RecallWalk = live ? walk : { entries, index: -1, draft, shown: undefined }
  if (key === 'up') {
    const index = current.index + 1
    const text = current.entries[index]
    if (text === undefined) return { walk: current }
    return { walk: { ...current, index, shown: text }, set: text }
  }
  if (current.index < 0) return { walk: current }
  if (current.index === 0) return { walk: { ...current, index: -1, shown: undefined }, set: current.draft }
  const index = current.index - 1
  const text = current.entries[index] ?? ''
  return { walk: { ...current, index, shown: text }, set: text }
}

/** Substring match, case-insensitive, order kept (newest first). */
export function searchHistory(entries: readonly string[], query: string): string[] {
  const needle = query.trim().toLowerCase()
  return needle === '' ? [...entries] : entries.filter(entry => entry.toLowerCase().includes(needle))
}

/** Whether a press is the second of a double press: same target, within the interval. */
export function doublePress(first: { at: number; target: string } | undefined, at: number, target: string, intervalMs: number): boolean {
  return first !== undefined && first.target === target && at - first.at <= intervalMs
}

/** Hard line breaks in a slice of the composer DOM. Lexical draws a hard
 *  line as a `<br>` or as a new block, so the text alone cannot answer it. */
function breaksIn(fragment: DocumentFragment): number {
  let breaks = 0
  let blocks = 0
  const visit = (node: Node): void => {
    if (node.nodeType === 3) {
      breaks += ((node.textContent ?? '').match(/\n/gu) ?? []).length
      return
    }
    const tag = (node as Element).tagName
    if (tag === 'BR') breaks += 1
    else if (tag !== undefined && /^(P|DIV|LI|BLOCKQUOTE|PRE|H[1-6])$/u.test(tag)) blocks += 1
    for (const child of Array.from(node.childNodes)) visit(child)
  }
  visit(fragment)
  // A slice that crosses blocks holds part of each; the gaps are the breaks.
  return breaks + Math.max(0, blocks - 1)
}

/** Whether the caret is on the first or last line of the draft. Logical
 *  breaks decide first; a wrapped line is then checked against the layout,
 *  where the browser gives one (jsdom does not). */
export function caretEdge(root: Element, selection: Selection | null): { first: boolean; last: boolean } {
  if (selection === null || selection.rangeCount === 0 || !selection.isCollapsed) return { first: false, last: false }
  const node = selection.focusNode
  if (node === null || !root.contains(node)) return { first: false, last: false }
  const document = root.ownerDocument
  const head = document.createRange()
  head.setStart(root, 0)
  head.setEnd(node, selection.focusOffset)
  const tail = document.createRange()
  tail.setStart(node, selection.focusOffset)
  tail.setEnd(root, root.childNodes.length)
  return {
    first: breaksIn(head.cloneContents()) === 0 && !wraps(head),
    last: breaksIn(tail.cloneContents()) === 0 && !wraps(tail),
  }
}

/** Whether a range spans more than one visual row (a soft-wrapped line). */
function wraps(range: Range): boolean {
  if (typeof range.getClientRects !== 'function') return false
  const rects = Array.from(range.getClientRects()).filter(rect => rect.height > 0)
  if (rects.length < 2) return false
  const height = Math.min(...rects.map(rect => rect.height))
  const tops = rects.map(rect => rect.top)
  return Math.max(...tops) - Math.min(...tops) > height / 2
}

export interface HistorySessionRow {
  readonly sessionId: string
  readonly updatedAt: number
  readonly cwd?: string
  readonly parentSessionId?: string
}

export interface PromptHistoryDeps {
  /** Top-level sessions with their working directory. */
  rows(): readonly HistorySessionRow[]
  /** One page of a session's log, newest messages. Rejects when the Host gives none. */
  page(sessionId: string, maxMessages: number): Promise<readonly unknown[]>
}

/** The prompts of a working directory, read from the Host only as far as
 *  someone asks. A page of a session that is not open makes the Host read and
 *  parse that session's whole log on its main thread, so nothing is read
 *  ahead of a key press. */
export class PromptHistory {
  /** What a session said at its `updatedAt`; an unchanged one is not read
   *  again, nor asked for twice while its page is on the way. */
  readonly #read = new Map<string, { readonly updatedAt: number; readonly prompts: Promise<readonly HistoryPrompt[]> }>()

  constructor(private readonly deps: PromptHistoryDeps) {}

  /** The list, longer with each step: this session's prompts, then those of
   *  the three sessions used last, and so on, newest first in each step.
   *  Entries that were given keep their place. A prompt sent twice in a row
   *  is kept once, as a shell does. */
  async *read(cwd: string, currentSessionId: string): AsyncGenerator<readonly string[], void> {
    const rows = this.deps.rows()
      .filter(row => row.cwd === cwd && row.parentSessionId === undefined)
      .sort((left, right) => Number(right.sessionId === currentSessionId) - Number(left.sessionId === currentSessionId)
        || right.updatedAt - left.updatedAt)
      .slice(0, HISTORY_SESSION_LIMIT)
    const own = rows[0]?.sessionId === currentSessionId ? 1 : 0
    let entries: readonly string[] = []
    // Three reads at a time keeps the Host responsive on a small box.
    for (let start = 0, end = own; start < rows.length && entries.length < HISTORY_PROMPT_LIMIT; start = end, end += 3) {
      const batch = await Promise.all(rows.slice(start, end).map(row => this.#prompts(row, currentSessionId)))
      const longer = [...entries]
      for (const text of newestFirst(batch.flat())) if (longer.at(-1) !== text) longer.push(text)
      entries = longer.slice(0, HISTORY_PROMPT_LIMIT)
      yield entries
    }
  }

  async #prompts(row: HistorySessionRow, currentSessionId: string): Promise<readonly HistoryPrompt[]> {
    const known = this.#read.get(row.sessionId)
    // This session is open, so its page is cheap, and it may have a prompt
    // that the list does not show yet.
    if (row.sessionId !== currentSessionId && known?.updatedAt === row.updatedAt) return known.prompts
    const read = {
      updatedAt: row.updatedAt,
      prompts: this.deps.page(row.sessionId, HISTORY_PAGE_MESSAGES).then(
        records => promptsOfRecords(row.sessionId, records),
        () => {
          // Asked for again next time; until then what it said before.
          if (this.#read.get(row.sessionId) === read) {
            if (known === undefined) this.#read.delete(row.sessionId)
            else this.#read.set(row.sessionId, { ...known, updatedAt: Number.NaN })
          }
          return known?.prompts ?? []
        },
      ),
    }
    this.#read.set(row.sessionId, read)
    return read.prompts
  }
}

/** The list snapshot as the Host's directory rule reads it. */
export interface DirectoryListState {
  readonly byId: Readonly<Record<string, { readonly id?: string; readonly sessionId?: string; readonly updatedAt: number; readonly parentSessionId?: string; readonly cwd?: string; readonly projectionValues?: object }>>
  readonly projectionsBySession?: Readonly<Record<string, { readonly values?: object } | undefined>>
}

/** A session's directory from the list snapshot: the Host's selectSessionDirectory, inlined. */
export function listedDirectory(state: DirectoryListState, sessionId: string): string | undefined {
  const projected = (values: object | undefined): string | undefined => {
    const value: unknown = values === undefined ? undefined : Reflect.get(values, 'workingDirectory')
    return typeof value === 'string' ? value : undefined
  }
  return projected(state.projectionsBySession?.[sessionId]?.values)
    ?? projected(state.byId[sessionId]?.projectionValues)
    ?? state.byId[sessionId]?.cwd
}

/** The history rows of the list snapshot. The client list keys its rows by
 *  `id` (seen live 2026-12-06: no `sessionId` field), so reading
 *  `sessionId` sent every page read out with no session. */
export function historyRows(state: DirectoryListState): HistorySessionRow[] {
  return Object.entries(state.byId).map(([key, row]) => {
    const cwd = listedDirectory(state, key)
    return {
      sessionId: row.id ?? row.sessionId ?? key,
      updatedAt: row.updatedAt,
      ...(row.parentSessionId === undefined ? {} : { parentSessionId: row.parentSessionId }),
      ...(cwd === undefined ? {} : { cwd }),
    }
  })
}
