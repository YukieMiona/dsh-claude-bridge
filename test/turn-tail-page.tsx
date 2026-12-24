import { renderToStaticMarkup } from 'react-dom/server'
import type { ConversationTimelineSnapshot, ConversationViewDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ClaudeActivityEvent } from '../src/events.ts'
import { ClaudeActivityTail } from '../src/client/ClaudeActivityTail.tsx'
import { claudeTurnDefinition } from '../src/client/conversation-sidecar.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import type { ClaudeClientProjection } from '../src/client/projection.ts'
import { loadConversationNodeAssembler } from './conversation-assembler.ts'

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

export interface LogEvent { readonly type: string; readonly seq: number; readonly time: number; readonly data: object }

/** The foot of each turn, from a session log through the Host's own assembler. */
export async function openPage(events: readonly LogEvent[]) {
  const Assembler = await loadConversationNodeAssembler()
  const view: ConversationViewDefinition = {
    target: 'timeline',
    create: () => ({
      empty: { turnOrder: [], turns: new Map() } satisfies ConversationTimelineSnapshot,
      replace: input => input.timeline,
      apply: input => input.timeline,
    }),
  }
  const assembler = new Assembler(
    { entries: () => [claudeTurnDefinition], fallbackEntry: () => undefined },
    { entries: () => [view] },
  )
  assembler.activateTarget('timeline')
  const entry = (event: LogEvent) => ({ event, view: undefined }) as never
  assembler.replaceWindow(events.map(entry), false)
  return {
    append: (event: LogEvent) => { assembler.append(entry(event)) },
    /** What the page shows at the end of `turn`. */
    tail(activities: readonly ClaudeActivityEvent[], turn = 1): string {
      assembler.flush()
      const location = (assembler.snapshot('timeline') as ConversationTimelineSnapshot).turns.get(turn)
      const projection = { schemaVersion: 1, revision: 1, owned: true, commands: [], activities } as ClaudeClientProjection
      return renderToStaticMarkup(
        <ClaudeActivityTail
          turn={location as never}
          useClaudeProjection={(<T,>(select: (value: ClaudeClientProjection) => T) => select(projection)) as never}
          t={t}
          openDiff={() => undefined}
        />,
      )
    },
  }
}

/** The paragraphs above the closing line. */
export const paragraphs = (html: string): string[] =>
  [...html.split('class="dsh-claude-turn-closing"')[0]!.matchAll(/<p\b[^>]*>(.*?)<\/p>/gsu)].map(match => match[1]!.replace(/<[^>]+>/gu, ''))
