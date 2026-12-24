// Title mark adapted from oh-my-claude 1.7.2 (MIT, copyright 2026 lcestou).

import type { SessionNoticeEvent } from '../constants.ts'

export type { SessionNoticeEvent }

/** The part of one Host status-table row (`uiSession.sessionStatus`) read here. */
export interface NoticeStatusRow {
  readonly running: boolean | undefined
  readonly pendingInteraction: { readonly key: string; readonly kind: string } | undefined
  readonly completionUnread: boolean
  readonly completionFailed: boolean
}

export interface NoticeStatusTable {
  getSnapshot(): ReadonlyMap<string, NoticeStatusRow>
  subscribe(listener: () => void): () => void
  /** True once the Host reading baseline of the current connection has arrived;
   *  false before it and again while reconnecting. */
  readonly readingReady: {
    getSnapshot(): boolean
    subscribe(listener: () => void): () => void
  }
}

/** The part of the Host session list read here: parent link. */
export interface NoticeSessionList {
  getSnapshot(): {
    readonly byId: Readonly<Record<string, {
      readonly parentSessionId?: string
      readonly retainedBy?: Readonly<Record<string, number | undefined>>
    } | undefined>>
  }
  subscribe(listener: () => void): () => void
}

export interface SessionNotice {
  readonly sessionId: string
  readonly event: SessionNoticeEvent
}

/** What the tracker remembers per session between two snapshots. */
interface Seen {
  /** Seen running since the last turn end was counted: the next unread idle
   *  snapshot is a real turn end, not a hand-made "mark unread". */
  armed: boolean
  pendingKey: string | undefined
}

export function pendingEvent(kind: string): SessionNoticeEvent {
  return kind === 'approval' ? 'permission' : 'question'
}

/**
 * Turns status snapshots into "newly finished / failed / waiting" events.
 *
 * `completionUnread` stays true across later turns until the owner reads the
 * session, it also turns true on a manual "mark unread", and the reading record
 * and the running flag arrive in either order. So a turn end counts once per
 * run: armed while running, fired on the first idle snapshot that is unread.
 */
export class NoticeTracker {
  private seen: Map<string, Seen> | undefined

  /**
   * @param attended - the session the owner is looking at now (page visible, focused, on screen).
   * @param baseline - the reading records are not in yet, or just arrived on
   *  a new connection: record turn ends without notices. Pending asks do not
   *  depend on reading records, so they still notify.
   */
  next(
    table: ReadonlyMap<string, NoticeStatusRow>,
    isTopLevel: (id: string) => boolean,
    attended: string | undefined,
    baseline = false,
  ): SessionNotice[] {
    const before = this.seen ?? new Map<string, Seen>()
    const after = new Map<string, Seen>()
    const notices: SessionNotice[] = []
    for (const [id, row] of table) {
      if (!isTopLevel(id)) continue
      const prior = before.get(id)
      const pendingKey = row.pendingInteraction?.key
      // A session seen for the first time (all of them at load) is a baseline.
      const quiet = prior === undefined || id === attended
      let armed = prior?.armed ?? false
      if (row.running === true) armed = true
      // A baseline cannot tell an old unread turn from a new one: start unarmed.
      else if (baseline || id === attended) armed = false
      else if (armed && row.completionUnread) {
        armed = false
        if (!quiet && !baseline) notices.push({ sessionId: id, event: row.completionFailed ? 'failed' : 'finished' })
      }
      if (row.pendingInteraction !== undefined && pendingKey !== prior?.pendingKey && !quiet) {
        notices.push({ sessionId: id, event: pendingEvent(row.pendingInteraction.kind) })
      }
      after.set(id, { armed, pendingKey })
    }
    this.seen = after
    return notices
  }
}

export const TITLE_MARK = '● '

export function markTitle(title: string, marked: boolean): string {
  const bare = title.startsWith(TITLE_MARK) ? title.slice(TITLE_MARK.length) : title
  return marked ? TITLE_MARK + bare : bare
}

/** Browser seams, so the watcher runs under test without a real window. */
export interface TabMarkEnvironment {
  readonly document: Document
  readonly window: Pick<Window, 'addEventListener' | 'removeEventListener'>
  readonly MutationObserver: typeof MutationObserver
}

export function browserTabMarkEnvironment(): TabMarkEnvironment {
  return { document, window, MutationObserver }
}

export interface TabMarkOptions {
  readonly status: NoticeStatusTable
  readonly sessions: NoticeSessionList
  readonly onScreen: () => string | undefined
  readonly env: TabMarkEnvironment
}

/**
 * Watch the status table for the tab mark. Everything runs on Host store and
 * window events; there is no timer.
 */
export function watchTabMark(options: TabMarkOptions): () => void {
  const { status, sessions, env } = options
  const doc = env.document
  const tracker = new NoticeTracker()
  const marked = new Set<string>()
  const pageAttended = (): boolean => doc.visibilityState === 'visible' && doc.hasFocus()

  const applyMark = (): void => {
    const wanted = markTitle(doc.title, marked.size > 0)
    if (wanted !== doc.title) doc.title = wanted
  }

  // Before the reading baseline of a connection, completionUnread is empty or
  // stale; the first snapshot after it lands only restates old turns.
  let wasReady = false

  const update = (): void => {
    const screen = options.onScreen()
    const attended = pageAttended() ? screen : undefined
    const byId = sessions.getSnapshot().byId
    const ready = status.readingReady.getSnapshot()
    const notices = tracker.next(
      status.getSnapshot(),
      id => byId[id] !== undefined && byId[id]?.parentSessionId === undefined,
      attended,
      !ready || !wasReady,
    )
    wasReady = ready
    for (const notice of notices) marked.add(notice.sessionId)
    if (attended !== undefined) marked.delete(attended)
    applyMark()
  }

  const onAttention = (): void => {
    if (pageAttended()) marked.clear()
    update()
  }

  // The Host rewrites the title on each session switch; put the mark back.
  // Writing the marked title fires once more and then matches, so this settles.
  const titleWatch = new env.MutationObserver(() => {
    if (marked.size > 0 && !doc.title.startsWith(TITLE_MARK)) applyMark()
  })
  titleWatch.observe(doc.head, { childList: true, subtree: true, characterData: true })

  update()
  const dropStatus = status.subscribe(update)
  // Ready can flip without a status change (same rows); follow it so the
  // baseline is never a later snapshot that holds a real event.
  const dropReady = status.readingReady.subscribe(update)
  const dropSessions = sessions.subscribe(update)
  env.window.addEventListener('focus', onAttention)
  env.window.addEventListener('blur', onAttention)
  doc.addEventListener('visibilitychange', onAttention)
  return () => {
    dropStatus()
    dropReady()
    dropSessions()
    env.window.removeEventListener('focus', onAttention)
    env.window.removeEventListener('blur', onAttention)
    doc.removeEventListener('visibilitychange', onAttention)
    titleWatch.disconnect()
    marked.clear()
    applyMark()
  }
}
