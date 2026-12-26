import { useEffect, useRef, useState } from 'react'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { ClaudeCodeSettingsKey } from './locales.ts'
import type { ClaudeClientProjection } from './projection.ts'
import { floatSeat, workingDock as dockStyle } from './styles.ts'
import { elapsedClock, phaseLabel, workingState } from './working-line.ts'

export interface ClaudeWorkingDockInjected {
  t: (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>) => string
}

export interface ClaudeWorkingDockProps extends ClaudeWorkingDockInjected {
  sessionId: string
  useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
  useSessions: SnapshotSelectorHook<{ readonly byId: Readonly<Record<string, { readonly running?: boolean } | undefined>> }>
}

/** The Host's chat root marks itself while it follows the newest output
 *  (ChatView, `data-chat-following-tail`, present or absent). */
const CHAT_ROOT = '[data-conversation-overscroll]'
const FOLLOWING = 'data-chat-following-tail'

/** The chat root of the conversation this dock sits in. The search stays
 *  inside the dock's own conversation, so a split view never answers with
 *  the other pane's chat. */
function chatRootNear(node: Element | null): Element | null {
  return node?.closest('[data-conversation-content]')?.querySelector(CHAT_ROOT) ?? null
}

/** Whether the owner reads the newest output. One attribute observer on the
 *  chat root, no scroll listener and no per-frame work. Unknown counts as
 *  following, so the line never shows beside the Host's own. */
function useFollowingTail(anchor: React.RefObject<HTMLElement | null>, active: boolean): boolean {
  const [following, setFollowing] = useState(true)
  useEffect(() => {
    if (!active) return
    let root: Element | null = null
    let observer: MutationObserver | undefined
    const attach = (): void => {
      // The chat root goes when the owner opens another view tab and a new
      // one comes back with the chat, so a root that left the page is found
      // again; until then nothing is shown beside the Host's own row.
      if (root?.isConnected === true) return
      observer?.disconnect()
      observer = undefined
      root = chatRootNear(anchor.current)
      if (root === null) {
        setFollowing(true)
        return
      }
      const watched = root
      const read = (): void => { setFollowing(watched.hasAttribute(FOLLOWING)) }
      read()
      observer = new MutationObserver(read)
      observer.observe(watched, { attributes: true, attributeFilter: [FOLLOWING] })
    }
    attach()
    // One cheap check a second while the turn runs: closest() and one query.
    const check = setInterval(attach, 1000)
    return () => {
      clearInterval(check)
      observer?.disconnect()
    }
  }, [anchor, active])
  return following
}

/** The running turn's working line, repeated above the composer while the
 *  owner has scrolled away from it. Static text: the clock ticks once a
 *  second only while the line shows, and nothing animates. */
export function ClaudeWorkingDock({ sessionId, useClaudeProjection, useSessions, t }: ClaudeWorkingDockProps) {
  const running = useSessions(value => value.byId[sessionId]?.running === true)
  const owned = useClaudeProjection(value => value.owned)
  const wait = useClaudeProjection(value => value.processWait)
  const state = useClaudeProjection(value => workingState(value.activities), sameWorkingState)
  const anchor = useRef<HTMLDivElement | null>(null)
  const active = running && owned && wait === undefined && state !== undefined
  const following = useFollowingTail(anchor, active)
  const shown = active && !following
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!shown) return
    setNow(Date.now())
    const timer = setInterval(() => { setNow(Date.now()) }, 1000)
    return () => { clearInterval(timer) }
  }, [shown])
  // Admission precedes the first activity. Show this even at the end of the chat.
  if (wait !== undefined && owned) return (
    <div style={floatSeat}>
      <div role="status" data-claude-process-wait="" style={dockStyle}>
        <span style={labelStyle}>{t('workingWaitingProcess', { busy: wait.busy, limit: wait.limit })}</span>
      </div>
    </div>
  )
  if (!active) return null
  return (
    // The inline display would beat the `hidden` attribute, so hiding is in
    // the style itself.
    <div style={floatSeat}>
      <div ref={anchor} data-claude-working-dock="" hidden={!shown} style={shown ? dockStyle : hiddenStyle}>
        <span aria-hidden="true" style={glyphStyle}>✻</span>
        <span style={labelStyle}>{phaseLabel(state.phase, t)}</span>
        <span aria-hidden="true">·</span>
        <span style={clockStyle}>{elapsedClock(now - state.startedAt)}</span>
      </div>
    </div>
  )
}

function sameWorkingState(a: ReturnType<typeof workingState>, b: ReturnType<typeof workingState>): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  return a.startedAt === b.startedAt && a.phase.kind === b.phase.kind
    && (a.phase.kind !== 'tool' || (b.phase.kind === 'tool' && a.phase.name === b.phase.name))
}

const hiddenStyle: React.CSSProperties = { display: 'none' }
const glyphStyle: React.CSSProperties = { flex: 'none', color: 'var(--dsw-alias-label-caption)' }
const labelStyle: React.CSSProperties = { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }
const clockStyle: React.CSSProperties = { flex: 'none', fontVariantNumeric: 'tabular-nums' }
