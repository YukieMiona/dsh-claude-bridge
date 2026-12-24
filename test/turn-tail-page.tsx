import { renderToStaticMarkup } from 'react-dom/server'
import type { ChatConversationViewNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { ConversationTimelineSnapshot, ConversationViewDefinition } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ClaudeActivityEvent } from '../src/events.ts'
import { ClaudeActivityNode, type ClaudeActivityNodeProps } from '../src/client/ClaudeActivityNode.tsx'
import { ClaudeActivityTail } from '../src/client/ClaudeActivityTail.tsx'
import { claudeActivityStepDefinition, claudeTurnDefinition } from '../src/client/conversation-sidecar.ts'
import { en, type ClaudeCodeSettingsKey } from '../src/client/locales.ts'
import type { ClaudeClientProjection } from '../src/client/projection.ts'
import { loadConversationNodeAssembler } from './conversation-assembler.ts'

const t = (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>): string =>
  en[key].replace(/\{(\w+)\}/gu, (_, name: string) => String(params?.[name] ?? ''))

export interface LogEvent { readonly type: string; readonly seq: number; readonly time: number; readonly data: object }

const projectionOf = (activities: readonly ClaudeActivityEvent[]) => {
  const projection = { schemaVersion: 1, revision: 1, owned: true, commands: [], activities } as ClaudeClientProjection
  return (<T,>(select: (value: ClaudeClientProjection) => T) => select(projection)) as never
}

/** The plugin's step nodes and the foot of each turn, from a session log
 *  through the Host's own assembler. */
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
  const chat: ConversationViewDefinition<ChatConversationViewNode, ReadonlyMap<string, ChatConversationViewNode>> = {
    target: 'chat',
    create: () => {
      let nodes = new Map<string, ChatConversationViewNode>()
      return {
        empty: nodes,
        replace: input => nodes = new Map(input.nodes.map(node => [node.key, node])),
        apply: input => {
          for (const node of input.upserts) nodes.set(node.key, node)
          return nodes = new Map(nodes)
        },
      }
    },
  }
  const assembler = new Assembler(
    { entries: () => [claudeTurnDefinition, claudeActivityStepDefinition], fallbackEntry: () => undefined },
    { entries: () => [view, chat] },
  )
  assembler.activateTarget('timeline')
  assembler.activateTarget('chat')
  const entry = (event: LogEvent) => ({ event, view: undefined }) as never
  assembler.replaceWindow(events.map(entry), false)
  const stepNodes = (turn: number) => {
    assembler.flush()
    return [...(assembler.snapshot('chat') as ReadonlyMap<string, ChatConversationViewNode>).values()]
      .filter(node => node.kind === 'claude-activity-step' && (node.data as { turn: number }).turn === turn)
      .sort((left, right) => left.anchorSeq - right.anchorSeq)
  }
  return {
    append: (event: LogEvent) => { assembler.append(entry(event)) },
    stepNodes,
    /** What the step nodes of `turn` draw: the part DSH puts in its groups. */
    steps(activities: readonly ClaudeActivityEvent[], turn = 1): string {
      return stepNodes(turn).map(node => renderToStaticMarkup(
        <ClaudeActivityNode {...{ node, t, useClaudeProjection: projectionOf(activities) } as unknown as ClaudeActivityNodeProps} />,
      )).join('')
    },
    /** What the page shows at the end of `turn`. */
    tail(activities: readonly ClaudeActivityEvent[], turn = 1): string {
      assembler.flush()
      const location = (assembler.snapshot('timeline') as ConversationTimelineSnapshot).turns.get(turn)
      return renderToStaticMarkup(
        <ClaudeActivityTail
          turn={location as never}
          useClaudeProjection={projectionOf(activities)}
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
