import type { ConversationMatch } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { TurnEndReason } from '@deepseek-ai/dsh-session/types'
import { REDACTED, TRUNCATED, type ClaudeActivityEvent } from '../events.ts'

/** A stored prose row that DSH draws from its own log (native renderer). */
export type NativeProseRow = ClaudeActivityEvent & { readonly text: string }

/** Whether DSH closed a turn before it had drawn all of it: a restart found
 *  the turn open in the log, or its agent was disposed. Before any other end
 *  DSH has drawn what it was going to draw. A log of an older Host can lack a
 *  reason. */
export function turnCutShort(reason: TurnEndReason | undefined): boolean {
  return reason?.kind === 'interrupted' || (reason?.kind === 'aborted' && reason.reason?.kind === 'disposed')
}

/** The Claude prose DSH drew in a turn, without white space, from the turn's
 *  Claude messages. */
export function drawnProse(matches: readonly Pick<ConversationMatch, 'event'>[]): string {
  return withoutSpace(matches
    .flatMap(({ event }) => event.type === 'assistant/message' ? event.data.message.content : [])
    .map(block => block.type === 'text' ? block.text : '')
    .join(''))
}

/** The prose rows of a cut turn, in Claude's order. A Claude that outlived the
 *  restart goes on in the next turn. When only the end of its last message was
 *  still to come, that turn gets the whole message again and shows it, so the
 *  row is left out here. */
export function cutTurnProse(activities: readonly ClaudeActivityEvent[], turn: number): readonly NativeProseRow[] {
  const rows = nativeProse(activities, turn)
  const next = nativeProse(activities, turn + 1)[0]
  return next !== undefined && next.text === rows.at(-1)?.text ? rows.slice(0, -1) : rows
}

function nativeProse(activities: readonly ClaudeActivityEvent[], turn: number): NativeProseRow[] {
  return activities
    .filter((activity): activity is NativeProseRow => activity.turn === turn
      && activity.kind === 'text'
      && activity.renderer === 'native'
      && activity.parentToolUseId === undefined
      && activity.text !== undefined
      && activity.text.trim() !== '')
    .sort((left, right) => left.step - right.step || left.ordinal - right.ordinal)
}

/** The rows of a cut turn that DSH did not draw. DSH draws in order, so they
 *  are the ones after the last row found in `drawn`. Each search starts where
 *  the row before it ended. */
export function undrawnProse(rows: readonly NativeProseRow[], drawn: string): readonly NativeProseRow[] {
  let from = 0
  let shown = 0
  for (const [index, row] of rows.entries()) {
    const pieces = rawPieces(row.text)
    if (endsInside(pieces[0]!, drawn, from)) break
    const end = endOf(pieces, drawn, from)
    if (end === undefined) continue
    from = end
    shown = index + 1
  }
  return rows.slice(shown)
}

/** What a stored row keeps of Claude's own text: the parts around its masked
 *  values, up to where the row was cut. DSH logs the text as Claude wrote it. */
function rawPieces(stored: string): readonly string[] {
  const kept = stored.endsWith(TRUNCATED) ? stored.slice(0, -TRUNCATED.length) : stored
  return kept.split(REDACTED).map(withoutSpace)
}

/** Whether the drawn text stops at `from` or within the row that starts there:
 *  then DSH drew no later row. */
function endsInside(start: string, drawn: string, from: number): boolean {
  const left = drawn.length - from
  return left === 0 || (left < start.length && start.startsWith(drawn.slice(from)))
}

/** The end of `pieces` in `drawn`, each after the one before it. */
function endOf(pieces: readonly string[], drawn: string, from: number): number | undefined {
  let end = from
  for (const piece of pieces) {
    const at = drawn.indexOf(piece, end)
    if (at === -1) return undefined
    end = at + piece.length
  }
  return end
}

/** Thinking splits one stored row into two drawn blocks, and one block can hold
 *  two rows, so the white space between them tells nothing. */
function withoutSpace(text: string): string {
  return text.replace(/\s+/gu, '')
}
