/** Which DSH messages reach Claude as input, and how.
 *
 *  Claude Code keeps its own history, so a turn sends Claude only the messages
 *  it has not read yet. A DSH session also carries messages meant for other
 *  readers (runtime context, memory recall, model-change markers); those stay
 *  in DSH. */

/** The Host plugin dsh-session-auto-resume: a turn a restart interrupted. */
export const AUTO_RESUME_SOURCE = 'session-auto-resume'

/** A prompt the supervisor writes to open a turn by itself: the label of a turn
 *  Claude Code started, a /loop that goes on, a continuation after a model
 *  switch. Claude reads it as written, because it can be a slash command. DSH
 *  draws it as a collapsed notice; with the `user` source it drew a message of
 *  the owner. */
export const CLAUDE_TURN_SOURCE = 'claude-turn'

/** A message a script asked this plugin to send (`automatic` of the
 *  scheduled-send route). */
export const CLAUDE_NOTICE_SOURCE = 'claude-notice'

/** Messages a person or a DSH watch wrote for the agent: `user` is the owner,
 *  `sentinel` is a dsh-sentinel wakeup whose report is the prompt. */
const DIRECT_SOURCES = new Set(['user', 'sentinel', CLAUDE_TURN_SOURCE])

/** Notices DSH writes to a parent agent: a subagent that finished
 *  (`subagent-settled`, with its closing message) and a message an agent sent
 *  with send_message (`agent-message`). Before 2026-12-10 the filter dropped
 *  them, so a Claude lead never read its DSH subagents' results. The Host's
 *  `session-auto-resume` asks an agent to go on with a turn a restart cut
 *  short; read as no input, it made the turn resend an older prompt
 *  (2026-12-13). */
const NOTICE_SOURCES = new Set(['subagent-settled', 'agent-message', AUTO_RESUME_SOURCE, CLAUDE_NOTICE_SOURCE])

interface SourcedMessage { readonly role: string; readonly source?: { readonly kind?: unknown } | undefined }

const kindOf = (message: SourcedMessage): string => String(message.source?.kind)

/** Whether Claude reads this message as input. */
export function isPromptMessage(message: SourcedMessage): boolean {
  return message.role === 'user' && (DIRECT_SOURCES.has(kindOf(message)) || NOTICE_SOURCES.has(kindOf(message)))
}

/** Whether this message is the Host's auto-resume of an interrupted turn. */
export function isAutoResumeMessage(message: SourcedMessage): boolean {
  return message.role === 'user' && kindOf(message) === AUTO_RESUME_SOURCE
}

/** Whether this message is a DSH notice: Claude must not take it as the owner's words. */
export function isNoticeMessage(message: SourcedMessage): boolean {
  return message.role === 'user' && NOTICE_SOURCES.has(kindOf(message))
}

/** A notice's text as Claude reads it: marked with its source, so Claude
 *  cannot take it for an instruction or an approval from the owner. */
export function noticeText(kind: string, text: string): string {
  return `<dsh-notice source="${kind}">\nThis notice comes from DSH, not from the owner.\n${text}\n</dsh-notice>`
}

/** The messages one turn sends to Claude: every input after the last
 *  assistant message, in order. With no assistant message in view (a new or
 *  compacted context) no input in view has an answer: taking only the newest
 *  one lost the first prompt of a session when a restart or a Stop came before
 *  Claude had it. The supervisor leaves out what Claude has already. */
export function turnInputs<T extends SourcedMessage>(messages: readonly T[]): T[] {
  return messages.slice(messages.findLastIndex(message => message.role === 'assistant') + 1).filter(isPromptMessage)
}
