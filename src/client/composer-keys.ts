/** Composer keys for Claude sessions: Up/Down prompt recall, Ctrl+R history
 *  search and Esc Esc rewind menu. DeepSeek sessions keep the Host's keys.
 *
 *  Esc is never consumed or stopped: the Host's Esc Esc stop reads the same
 *  key through its fixed-input observer and its `defaultPrevented` check.
 *
 *  Ported in part from oh-my-claude (MIT, lcestou): recall.ts, edit-last.ts,
 *  shortcut-rows.ts. */
import { caretEdge, doublePress, IDLE_WALK, recallStep, type PromptHistory, type RecallWalk } from './prompt-history.ts'

/** The Host's modal and popup selector (dsh-client-ui-primitives useModalLayer). */
const OVERLAY = '[role="dialog"][aria-modal="true"], [data-menu-popup], [role="menu"]'
export const COMPOSER = '[data-composer-input]'

/** The fixed-input shape of the Host shortcuts service, read structurally. */
export type FixedInput = {
  readonly type: 'keydown'
  readonly gesture: {
    readonly code: string
    readonly control: boolean
    readonly alt: boolean
    readonly shift: boolean
    readonly meta: boolean
    readonly repeat: boolean
    readonly composing: boolean
    readonly defaultPrevented: boolean
  }
  readonly context: { readonly modal: string | null; readonly target: Element | null }
} | { readonly type: 'reset' }

export interface ComposerKeysDeps {
  readonly document: Document
  /** Whether this plugin owns the session; other sessions keep the Host keys. */
  owns(sessionId: string): boolean
  /** The draft, and whether the composer takes edits ('plain' phase). */
  draft(sessionId: string): { readonly text: string; readonly editable: boolean } | undefined
  setDraft(sessionId: string, text: string): void
  cwd(sessionId: string): string | undefined
  readonly history: PromptHistory
  openSearch(sessionId: string): void
  /** False where Ctrl+R stays with the app (DSH Desktop reloads with it). */
  searchBound(): boolean
}

export interface EscapeSequenceDeps extends Pick<ComposerKeysDeps, 'document' | 'owns' | 'draft'> {
  /** Idle: no turn runs and no approval or question waits. */
  idle(sessionId: string): boolean
  openRewindMenu(sessionId: string): void
  stopSequenceMs(): number
  observeFixedInput(listener: (input: FixedInput) => void): () => void
  now?: () => number
}

/** The session a DOM node belongs to. */
export function sessionOf(target: EventTarget | null): string | undefined {
  const element = target as Element | null
  if (element === null || typeof element.closest !== 'function') return undefined
  return element.closest<HTMLElement>('[data-conversation-session]')?.dataset.conversationSession
}

/** Whether a menu of the composer or any popup or dialog is open. */
function overlayOpen(document: Document, input: Element): boolean {
  return input.closest('[data-composer-card]')?.querySelector('[data-trigger-menu]') != null
    || document.querySelector('[data-trigger-menu]') !== null
    || document.querySelector(OVERLAY) !== null
}

const plain = (event: KeyboardEvent): boolean =>
  !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  // keyCode 229 is the IME signal engines send without isComposing.
  && !event.isComposing && event.keyCode !== 229

export function installComposerKeys(deps: ComposerKeysDeps): () => void {
  const { document, history } = deps
  let walk: RecallWalk & { sessionId?: string; older?: ReturnType<PromptHistory['read']> } = IDLE_WALK

  /** The draft that a read runs for: a held key must not start more of them. */
  let reading: { readonly sessionId: string; readonly from: string } | undefined

  /** Up past the entries read so far: read on until there is one more. */
  const recallOlder = async (sessionId: string, from: string): Promise<void> => {
    const { older } = walk
    if (older === undefined) return
    const mine = reading = { sessionId, from }
    for (let next = await older.next(); next.done !== true; next = await older.next()) {
      if (reading !== mine) break
      // Kept also when the draft has moved on: this step is not read again.
      walk = { ...walk, entries: next.value }
      // Typing during the read wins over the recall.
      if (deps.draft(sessionId)?.text !== from) break
      const move = recallStep(walk, 'up', from, next.value)
      walk = { ...walk, ...move.walk }
      if (move.set === undefined) continue
      deps.setDraft(sessionId, move.set)
      break
    }
    if (reading === mine) reading = undefined
  }

  const recall = (event: KeyboardEvent, input: Element, sessionId: string): void => {
    const state = deps.draft(sessionId)
    if (state === undefined || !state.editable) return
    // From here on the Host's own recall (Lexical arrow command) must not run.
    event.stopPropagation()
    const key = event.key === 'ArrowUp' ? 'up' : 'down'
    const edge = caretEdge(input, document.getSelection())
    // Not on the edge line: the browser moves the caret.
    if (key === 'up' ? !edge.first : !edge.last) return
    if (key === 'up' && reading?.sessionId === sessionId && reading.from === state.text) {
      event.preventDefault()
      return
    }
    const live = walk.sessionId === sessionId && walk.index >= 0 && walk.shown === state.text
    if (live) {
      const move = recallStep(walk, key, state.text, walk.entries)
      if (move.set === undefined) {
        if (key === 'up') void recallOlder(sessionId, state.text)
        return
      }
      event.preventDefault()
      walk = { ...walk, ...move.walk }
      deps.setDraft(sessionId, move.set)
      return
    }
    if (key === 'down') return
    const cwd = deps.cwd(sessionId)
    if (cwd === undefined) return
    event.preventDefault()
    walk = { ...IDLE_WALK, sessionId, older: history.read(cwd, sessionId) }
    void recallOlder(sessionId, state.text)
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as Element | null
    const input = target !== null && typeof target.closest === 'function' ? target.closest(COMPOSER) : null
    if (input === null) return
    const sessionId = sessionOf(input)
    if (sessionId === undefined || !deps.owns(sessionId)) return
    if ((event.key === 'ArrowUp' || event.key === 'ArrowDown') && plain(event)) {
      if (overlayOpen(document, input)) return
      recall(event, input, sessionId)
      return
    }
    if (event.code === 'KeyR' && event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey
      && !event.isComposing && deps.searchBound() && deps.draft(sessionId)?.editable === true) {
      // The browser would reload the page.
      event.preventDefault()
      event.stopPropagation()
      deps.openSearch(sessionId)
    }
  }

  document.addEventListener('keydown', onKeyDown, true)
  return () => { document.removeEventListener('keydown', onKeyDown, true) }
}

/** Esc Esc in an idle, empty Claude composer opens the rewind menu. It reads
 *  the Host's fixed input, after the composer and menus had the key, and
 *  never consumes it, so the Host's own Esc Esc stop is untouched. */
export function watchEscapeSequence(deps: EscapeSequenceDeps): () => void {
  const { document } = deps
  const now = deps.now ?? (() => performance.now())
  let escape: { at: number; target: string } | undefined
  /** An Esc whose capture saw a menu or dialog open: it closes that, so it is not a first press. */
  let escapeBlocked = false
  const onCapture = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    const target = event.target as Element | null
    const input = target !== null && typeof target.closest === 'function' ? target.closest(COMPOSER) : null
    escapeBlocked = overlayOpen(document, input ?? document.documentElement)
  }
  const onFixed = (input: FixedInput): void => {
    if (input.type === 'reset') { escape = undefined; return }
    const { gesture, context } = input
    const blocked = escapeBlocked
    escapeBlocked = false
    if (gesture.code !== 'Escape' || gesture.repeat || gesture.composing || gesture.defaultPrevented
      || gesture.control || gesture.alt || gesture.shift || gesture.meta || blocked
      || context.modal !== null || context.target === null
      || context.target.closest('[data-approval-key], iframe, .xterm, [inert]') !== null) {
      escape = undefined
      return
    }
    const sessionId = sessionOf(context.target)
    if (sessionId === undefined || !deps.owns(sessionId) || !deps.idle(sessionId)
      || (deps.draft(sessionId)?.text ?? '').trim() !== '') {
      escape = undefined
      return
    }
    const at = now()
    if (doublePress(escape, at, sessionId, deps.stopSequenceMs())) {
      escape = undefined
      deps.openRewindMenu(sessionId)
      return
    }
    escape = { at, target: sessionId }
  }

  document.addEventListener('keydown', onCapture, true)
  const stopObserving = deps.observeFixedInput(onFixed)
  return () => {
    document.removeEventListener('keydown', onCapture, true)
    stopObserving()
  }
}

/** One physical key of a shortcut row, as the Host's registry takes it. */
export interface ShortcutBindingLike {
  readonly code: string
  readonly modifiers: readonly string[]
}

export interface FixedRowsHost {
  registerFixed(command: {
    id: string
    label: () => string
    keys: readonly string[]
    bindings: readonly [ShortcutBindingLike, ...ShortcutBindingLike[]]
    group: 'input'
  }): () => void
  describeBinding(binding: ShortcutBindingLike): { keys: readonly string[] }
}

export interface FixedRow {
  readonly id: string
  readonly label: () => string
  readonly presses: readonly [ShortcutBindingLike, ...ShortcutBindingLike[]]
}

/** List the gestures in the Host's shortcut help. Display-only: the keys are
 *  handled above, the Host only shows the row and reserves the keys. */
export function registerFixedRows(shortcuts: FixedRowsHost, rows: readonly FixedRow[], report: (detail: string) => void): () => void {
  const disposers: (() => void)[] = []
  for (const row of rows) {
    try {
      disposers.push(shortcuts.registerFixed({
        id: row.id,
        label: row.label,
        keys: row.presses.flatMap(press => shortcuts.describeBinding(press).keys),
        bindings: row.presses,
        group: 'input',
      }))
    } catch (error) {
      // The registry throws on an id or key it refuses; the gesture still works.
      report(`shortcut row ${row.id}: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  return () => { for (const dispose of disposers) dispose() }
}
