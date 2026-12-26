/** Host chrome this plugin restyles from the browser side.
 *
 *  Every rule here reaches across into markup this package does not own, so
 *  every one is written to fail open: a Host rename makes the selector miss and
 *  the stock chrome comes back, rather than leaving the header broken.
 *
 *  Chrome this plugin wants to *change* rather than remove goes through slot
 *  shadowing where the slot's occupant is replaceable — see
 *  `ClaudeAgentPresetLabel`.
 */
import { claudeMarkUrl } from './claude-mark.ts'
import { CLAUDE_SESSION_ATTRIBUTE } from './markdown-theme.ts'
import { CLAUDE_SEAT_ATTRIBUTE, trackClaudePresetSeats } from './preset-seat-mark.ts'
import { permissionSelectClass as PERMISSION_SELECT_CLASS } from './styles.ts'

/** The `Session log` capsule is contributed by
 *  `@deepseek-ai/dsh-session-log-export` into
 *  `conversation.session.header.utilities`. Shadowing that slot entry would
 *  also take its download-progress dialog down with it, so the capsule is
 *  hidden with CSS instead (Host 0.1.5 turned the capsule into an ellipsis
 *  more-actions menu whose only item is the download): the controller, its dialog, and the
 *  `/export` slash command all keep working.
 *
 *  The selector matches the CSS Module local name rather than the emitted
 *  class, because only the build-hash prefix changes across Host releases. */
const SESSION_LOG_CSS = 'button[class*="sessionLogButton"],button[class*="moreButton"][aria-haspopup="menu"]{display:none}'

/** The agent-preset seat draws `IconAgentPresetOutlineRegular` at its default 16px.
 *  Swapping it needs one fact CSS cannot read — whether the seat currently
 *  names the Claude preset — which `preset-seat-mark` supplies as an
 *  attribute. Without that flag set, nothing here matches and the Host's own
 *  glyph renders. */
const PRESET_SEAT_CSS = [
  `button[${CLAUDE_SEAT_ATTRIBUTE}]>[class*="seatIcon"]{display:none}`,
  `button[${CLAUDE_SEAT_ATTRIBUTE}]::before{content:"";flex:none;width:16px;height:16px;`,
    `background:${claudeMarkUrl()} center/contain no-repeat}`,
].join('')

/** The Host's access selector (PermissionSelect, in the composer's `modes`
 *  group) offers DSH's three sandbox modes; a Claude session runs Claude
 *  Code's own modes from this plugin's selector instead, which sits in the
 *  same tool row (`conversation.input.left`). It is hidden rather than
 *  shadowed, and only in a row where the plugin's own selector has mounted --
 *  which it does for Claude sessions alone. Host 0.1.7 renders it through the
 *  `conversation.input.permission` Slot, whose outlet carries an inline
 *  `display:contents`, so the rule needs `!important`; the `triggerLabel`
 *  local-name match stays for a Host without that outlet. */
const PERMISSION_SELECT_CSS = [
  `[class*="_tools"]:has(.${PERMISSION_SELECT_CLASS}) [data-slot="conversation.input.permission"]{display:none!important}`,
  `[class*="_tools"]:has(.${PERMISSION_SELECT_CLASS}) [class*="_modes"]>*:has(span[class*="_triggerLabel"]){display:none!important}`,
].join('')

/** The Host's experimental Agent Team roster (`[data-team-action]`, in the
 *  header action row) only ever shows the Lead for a Claude session: its
 *  teammates live inside Claude Code, not in Host child Sessions. The plugin's
 *  roster takes the same seat, so the Host's is hidden wherever ours mounted,
 *  which is Claude sessions alone; other presets keep the native one. */
const AGENT_TEAM_CSS = 'header:has(.dsh-claude-team-root) [data-team-action]{display:none}'

/** The Host's optional forge bundle puts its own branch and "New worktree"
 *  option on the new-session screen. It records a directory change in the
 *  session log, and Claude Code starts in the directory of the session header,
 *  so a Claude session would not work in that worktree. The Host's option is
 *  hidden where the plugin's own picker is drawn. One that is already checked
 *  stays, so that the reader can withdraw it. */
const FORGE_WORKTREE_CSS = '[data-phase="hero"]:has([data-dsh-claude-hero-controls]>*) [data-forge-worktree]:not(:has(input:checked)){display:none!important}'


/** dsh-claude-style's details rail offers "Compact session", which runs the
 *  Host's own compaction; a Claude session refuses that (adapter.ts), and the
 *  compact card above the composer sends Claude's /compact instead. Hidden in
 *  Claude sessions only. !important: the theme's rule
 *  has the same weight, and its sheet can land after this one. */
const THEME_COMPACT_CSS = `body[${CLAUDE_SESSION_ATTRIBUTE}] .dsh-claude-panel-compact{display:none!important}`
/** claude-style's own context card never fills in a Claude session (it reads
 *  DSH's model usage), and dsh-context's card shows the same figures: one
 *  card, not two, in the right panel. */
/** A live text block that a row before a tool card took over settles empty,
 *  and the Host still draws it as an empty markdown box in a 16px-gap flex
 *  body: two of them left a 32px blank above the answer (2026-12-07). */
const EMPTY_ANSWER_BLOCK_CSS = `body[${CLAUDE_SESSION_ATTRIBUTE}] [data-chat-flow-kind="assistant-step"] [data-text-interaction-source]:empty{display:none!important}`
const DUPLICATE_CONTEXT_CSS = `body[${CLAUDE_SESSION_ATTRIBUTE}] [data-session-panel-section="claude-style-context"]{display:none!important}`

/** The display switches of the plugin's settings (display-switches.ts). */
export const HIDE_TURN_DURATION_ATTRIBUTE = 'data-dsh-claude-hide-turn-duration'
export const HIDE_WORKING_DOCK_ATTRIBUTE = 'data-dsh-claude-hide-working-dock'
const DISPLAY_SWITCH_CSS = `body[${HIDE_TURN_DURATION_ATTRIBUTE}] .dsh-claude-turn-closing{display:none!important}body[${HIDE_WORKING_DOCK_ATTRIBUTE}] [data-claude-working-dock]{display:none!important}`

export const HOST_CHROME_CSS = `${SESSION_LOG_CSS}${PRESET_SEAT_CSS}${PERMISSION_SELECT_CSS}${AGENT_TEAM_CSS}${FORGE_WORKTREE_CSS}${THEME_COMPACT_CSS}${DUPLICATE_CONTEXT_CSS}${EMPTY_ANSWER_BLOCK_CSS}${DISPLAY_SWITCH_CSS}`

/** The Host's viewport, with the phone keyboard shrinking the layout.
 *
 *  Chrome on Android by default shrinks only the visual viewport when the
 *  keyboard opens. The Host's page is 100dvh tall, so the browser scrolled
 *  the whole page up to show the composer, which then floated mid-screen
 *  with chat below it. With resizes-content the
 *  layout itself shrinks and the composer sits on the keyboard. */
export function withKeyboardResize(content: string): string {
  if (/interactive-widget\s*=/i.test(content)) return content
  return content.trim() === '' ? 'interactive-widget=resizes-content' : `${content.trim().replace(/,\s*$/, '')}, interactive-widget=resizes-content`
}

function resizeContentWithKeyboard(): () => void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (meta === null) return () => {}
  const before = meta.content
  const after = withKeyboardResize(before)
  if (after === before) return () => {}
  meta.content = after
  return () => { if (meta.content === after) meta.content = before }
}

/** Install the stylesheet and the one DOM flag it depends on.
 *  @returns a disposer that removes both again. */
export function restyleHostChrome(presetDescription?: () => string): () => void {
  if (typeof document === 'undefined') return () => {}
  const element = document.createElement('style')
  element.dataset.dshClaudeHostChrome = ''
  element.textContent = HOST_CHROME_CSS
  document.head.appendChild(element)
  const untrack = trackClaudePresetSeats(presetDescription)
  const unresize = resizeContentWithKeyboard()
  return () => {
    unresize()
    untrack()
    element.remove()
  }
}
