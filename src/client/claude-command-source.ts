import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {
  ClientSessionContext,
  CommandClaim,
  InputTriggerCandidate,
  InputTriggerPick,
  InputTriggerSource,
  PickOutcome,
} from '@deepseek-ai/dsh-client-ui-input-trigger/client'
import type { ClaudeCommandView } from '../command-bridge.ts'
import type { ClaudeProjectionStore } from './projection.ts'

const SOURCE_NAME = 'Claude Code'
export const SIDE_QUESTION_NAME = 'btw'

/** `/btw`: Claude Code answers beside the conversation. Its terminal draws that
 *  answer, so the command list of a Claude Code without a terminal leaves the
 *  command out, and the page adds it. */
export interface SideQuestionCommand {
  readonly description: () => string
  readonly hint: () => string
  /** What to say when the question is missing. */
  readonly usage: () => string
  readonly failed: () => string
  readonly ask: (sessionId: string, question: string) => Promise<void>
}

function commandsFor(store: ClaudeProjectionStore, session: ClientSessionContext, aside: SideQuestionCommand): readonly ClaudeCommandView[] {
  const projection = store.source(session.sessionId).getSnapshot()
  if (!projection.owned) return []
  const sideQuestion = { publicName: SIDE_QUESTION_NAME, claudeName: SIDE_QUESTION_NAME, description: aside.description(), hint: aside.hint(), prefixed: false }
  return [sideQuestion, ...projection.commands]
}

const isSideQuestion = (typedName: string): boolean => typedName.toLowerCase() === SIDE_QUESTION_NAME

/** The name at the start of a line. Any white space ends `/btw`, because the
 *  question must not go into the conversation. Another command goes there
 *  anyway, so a line that has no plain space after its name stays a message,
 *  with its attachments. */
function typedNameOf(line: string): string {
  const word = line.slice(1).split(/\s/u, 1)[0]!
  if (isSideQuestion(word)) return word
  const separator = line.indexOf(' ')
  return line.slice(1, separator === -1 ? undefined : separator)
}

function findCommand(
  store: ClaudeProjectionStore,
  session: ClientSessionContext,
  typedName: string,
  aside: SideQuestionCommand,
): ClaudeCommandView | undefined {
  const publicName = isSideQuestion(typedName) ? SIDE_QUESTION_NAME : typedName
  return commandsFor(store, session, aside).find(command => command.publicName === publicName)
}

function claimFor(ctx: ClientContext, session: ClientSessionContext, command: ClaudeCommandView, aside: SideQuestionCommand, typedName = command.publicName): CommandClaim {
  return {
    name: command.publicName,
    // As typed: DSH takes the arguments from the draft after this text.
    token: `/${typedName} `,
    ...(command.hint === undefined ? {} : { hint: command.hint }),
    async submit(args) {
      if (command.publicName === SIDE_QUESTION_NAME) {
        const question = args.trim()
        if (question.length === 0) return { kind: 'error', text: aside.usage() }
        try {
          await aside.ask(session.sessionId, question)
          return { kind: 'success' }
        } catch {
          return { kind: 'error', text: aside.failed() }
        }
      }
      return await submitClaudeCommand(ctx, session, command, args)
    },
  }
}

function pickCommand(ctx: ClientContext, store: ClaudeProjectionStore, pick: InputTriggerPick, aside: SideQuestionCommand): PickOutcome {
  const command = findCommand(store, pick.session, pick.candidate.name, aside)
  if (command === undefined) return undefined
  return { claim: claimFor(ctx, pick.session, command, aside) }
}

/** Build a client-owned slash source. It never calls command.execute, so
 * Claude Skill submission creates only the ordinary user-message turn. */
export function createClaudeCommandSource(
  ctx: ClientContext,
  store: ClaudeProjectionStore,
  aside: SideQuestionCommand,
  /** What to say when an image or a file is attached to a command. */
  noAttachments: (typedName: string) => string,
): InputTriggerSource {
  return {
    trigger: '/',
    name: SOURCE_NAME,
    order: 10,
    async candidates(session, request): Promise<readonly InputTriggerCandidate[]> {
      if (request.position !== 'leading') return []
      const query = request.query.toLocaleLowerCase()
      return commandsFor(store, session, aside)
        .filter(command => command.publicName.toLocaleLowerCase().includes(query))
        .map(command => ({
          name: command.publicName,
          description: command.description,
          ...(command.hint === undefined ? {} : { hint: command.hint }),
        }))
    },
    onPick(pick) {
      return pickCommand(ctx, store, pick, aside)
    },
    matchSpace(session, token) {
      if (!token.startsWith('/')) return undefined
      const typedName = token.slice(1)
      const command = findCommand(store, session, typedName, aside)
      return command === undefined ? undefined : { claim: claimFor(ctx, session, command, aside, typedName) }
    },
    async matchEnter(session, line, _signal, envelope) {
      if (!line.startsWith('/')) return undefined
      const typedName = typedNameOf(line)
      const command = findCommand(store, session, typedName, aside)
      if (command === undefined) return undefined
      // A claimed command sends its text only. DSH shows this and keeps the draft.
      if (envelope.attachments > 0) throw new Error(noAttachments(typedName))
      return { claim: claimFor(ctx, session, command, aside, typedName) }
    },
    lexicon(session) {
      return commandsFor(store, session, aside).map(command => command.publicName)
    },
    subscribeLexicon(session, listener) {
      return store.source(session.sessionId).subscribe(listener)
    },
  }
}

/** Execute through this plugin's injected services rebound to the target
 * session scope; the input-trigger action context does not inject them. */
export async function submitClaudeCommand(
  ctx: ClientContext,
  session: ClientSessionContext,
  command: ClaudeCommandView,
  args: string,
): Promise<{ kind: 'success' | 'error'; text?: string }> {
  const sessionCtx = ctx.sessions.scope(session.sessionId)
  if (sessionCtx === undefined) return { kind: 'error', text: 'Claude session is unavailable' }
  const scoped = ctx.extend(sessionCtx)
  const line = `/${command.claudeName}${args.length === 0 ? '' : ` ${args}`}`
  try {
    await scoped.conversation.send(line)
    return { kind: 'success' }
  } catch (error) {
    return {
      kind: 'error',
      text: error instanceof Error ? error.message : String(error),
    }
  }
}
