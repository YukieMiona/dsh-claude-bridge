import type { TurnEndReason } from '@deepseek-ai/dsh-session/types'
import { REDACTED, TRUNCATED, type ClaudeActivityEvent } from '../events.ts'

export type ProseRow = ClaudeActivityEvent & { readonly text: string }

/** Whether DSH closed a turn before it had drawn all of it: a restart found
 *  the turn open in the log, or its agent was disposed. Before any other end
 *  DSH has drawn what it was going to draw. A log of an older Host can lack a
 *  reason. */
export function turnCutShort(reason: TurnEndReason | undefined): boolean {
  return reason?.kind === 'interrupted' || (reason?.kind === 'aborted' && reason.reason?.kind === 'disposed')
}

/** Whether a turn ended before it was done: the person stopped it, DSH cut it
 *  short, or it failed. DSH keeps such a turn's process open, but still closes
 *  the group around each run of steps. */
export function turnEndedEarly(reason: TurnEndReason | undefined): boolean {
  return reason?.kind === 'aborted' || reason?.kind === 'interrupted' || reason?.kind === 'error'
}

export interface ClaudeEarlyEnd {
  /** The steps DSH got a Claude message for: it draws their answer itself. */
  readonly answered: readonly number[]
  /** DSH cut the turn, so the next one can bring its last message again. */
  readonly cut: boolean
}

/** The prose the plugin renderer had in the steps of an ended turn that have no
 *  message, in Claude's order. Those steps would hold it inside a closed group. */
export function endedTurnProse(activities: readonly ClaudeActivityEvent[], turn: number, end: ClaudeEarlyEnd): readonly ProseRow[] {
  const rows = proseRows(activities, turn).filter(row => row.renderer !== 'native' && !end.answered.includes(row.step))
  return end.cut ? withoutRepeated(rows, activities, turn) : rows
}

/** The prose rows of a cut turn that DSH was to draw, in Claude's order. */
export function cutTurnProse(activities: readonly ClaudeActivityEvent[], turn: number): readonly ProseRow[] {
  return withoutRepeated(proseRows(activities, turn).filter(row => row.renderer === 'native'), activities, turn)
}

/** A Claude that outlived the restart goes on in the next turn. When only the
 *  end of its last message was still to come, that turn gets the whole message
 *  again and shows it, so the row is left out of the cut turn. */
function withoutRepeated(rows: readonly ProseRow[], activities: readonly ClaudeActivityEvent[], turn: number): readonly ProseRow[] {
  const next = proseRows(activities, turn + 1)[0]
  return next !== undefined && next.text === rows.at(-1)?.text ? rows.slice(0, -1) : rows
}

function proseRows(activities: readonly ClaudeActivityEvent[], turn: number): ProseRow[] {
  return activities
    .filter((activity): activity is ProseRow => activity.turn === turn
      && activity.kind === 'text'
      && activity.parentToolUseId === undefined
      && activity.text !== undefined
      && activity.text.trim() !== '')
    .sort((left, right) => left.step - right.step || left.ordinal - right.ordinal)
}

/** The rows of a cut turn that DSH did not draw: the ones after the last row it
 *  drew in full. The log can hold the prose of one step in another order than
 *  Claude wrote it, so a row takes its text from any drawn block, and each part
 *  of a block counts once. In doubt a row counts as not drawn. */
export function undrawnProse(rows: readonly ProseRow[], drawn: readonly string[]): readonly ProseRow[] {
  const free = drawn.map(withoutSpace)
  const whole = rowsBefore(free, rows)
  if (whole !== undefined) return rows.slice(whole)
  let shown = 0
  for (const [index, row] of rows.entries()) {
    if (takeRow(row.text, free)) shown = index + 1
  }
  return rows.slice(shown)
}

/** How many rows DSH drew in full, when what it drew is just the first rows and
 *  perhaps the start of the next one: the same characters, and each block in
 *  one piece. So equal rows, the split into blocks and the order of the log do
 *  not matter. Undefined when that does not fit, because a row is masked, cut
 *  or missing from the log. */
function rowsBefore(blocks: readonly string[], rows: readonly ProseRow[]): number | undefined {
  const drawn = blocks.join('')
  let expected = ''
  let count = 0
  for (const row of rows) {
    const next = expected + withoutSpace(row.text)
    if (next.length > drawn.length) {
      expected = next.slice(0, drawn.length)
      break
    }
    expected = next
    count += 1
  }
  return sameCharacters(expected, drawn) && blocks.every(block => expected.includes(block)) ? count : undefined
}

function sameCharacters(left: string, right: string): boolean {
  if (left === right || left.length !== right.length) return left === right
  const counts = new Map<string, number>()
  for (const character of left) counts.set(character, (counts.get(character) ?? 0) + 1)
  for (const character of right) {
    const count = counts.get(character) ?? 0
    if (count === 0) return false
    counts.set(character, count - 1)
  }
  return true
}

/** Take a stored row from the free text of the blocks. Returns whether all of
 *  it was there. A row that is there in part is the one DSH stopped in: what it
 *  took stays taken, so no later row is found in it. */
function takeRow(stored: string, free: string[]): boolean {
  const cut = stored.endsWith(TRUNCATED)
  const pieces = (cut ? stored.slice(0, -TRUNCATED.length) : stored).split(REDACTED).map(withoutSpace)
  // Nothing tells which block starts with a value that is masked.
  if (pieces[0] === '') return false
  let at = -1
  for (const [index, piece] of pieces.entries()) {
    // The log has the value that is masked here: the row goes on behind it.
    if (index > 0) free[at] = behindValue(free[at]!, piece)
    let rest = piece
    while (rest !== '') {
      if (at === -1 || free[at] === '') at = blockFor(rest, free)
      if (at === -1) return false
      const block = free[at]!
      free[at] = block.slice(rest.length)
      rest = rest.slice(block.length)
    }
  }
  // The stored row ends early, so what is left of the block is still its text.
  if (cut || pieces.at(-1) === '') free[at] = ''
  return true
}

/** The block a row goes on in. One block can hold two rows, and thinking splits
 *  one row into two blocks. */
function blockFor(rest: string, free: readonly string[]): number {
  const whole = free.findIndex(block => block.startsWith(rest))
  return whole !== -1 ? whole : free.findIndex(block => block !== '' && rest.startsWith(block))
}

/** A block from `piece` on, or from where the block ends inside `piece`. */
function behindValue(block: string, piece: string): string {
  let from = block.indexOf(piece)
  if (from === -1) for (from = 0; !piece.startsWith(block.slice(from));) from += 1
  return block.slice(from)
}

function withoutSpace(text: string): string {
  return text.replace(/\s+/gu, '')
}
