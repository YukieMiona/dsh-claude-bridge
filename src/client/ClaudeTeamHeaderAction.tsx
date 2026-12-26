import { useMemo, useState, useSyncExternalStore } from 'react'
import { IconUserOutlineRegular, IconUsersOutlineRegular, StateDot, type StateDotState } from '@deepseek-ai/dsh-client-ui-primitives'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots'
import type { ClaudeTaskInfo, ClaudeTaskStatus } from '../events.ts'
import type { ClaudeClientProjection } from './projection.ts'
import type { ClaudeCodeSettingsKey } from './locales.ts'
import type { DshChild, DshChildStatus } from './dsh-children.ts'
import { LEAD_NAME, deriveTeam, memberStatusKey, taskStatusKey, type ClaudeTeamMember, type ClaudeTeamMemberStatus, type ClaudeTeamTaskStatus, type ClaudeTeamView } from './team.ts'

export interface ClaudeTeamHeaderActionInjected {
  t: (key: ClaudeCodeSettingsKey, params?: Record<string, unknown>) => string
  /** Open or close the session's Team tab in the right sidebar. */
  toggleTeam: () => void
  /** Whether that tab is open, for the trigger's pressed state. */
  teamOpen: { subscribe(listener: () => void): () => void; getSnapshot(): boolean }
  /** The session's DSH subagents (dsh-children.ts). */
  useDshChildren?: (sessionId: string) => readonly DshChild[]
}

const NO_CHILDREN = (): readonly DshChild[] => []

export interface ClaudeTeamHeaderActionProps extends ClaudeTeamHeaderActionInjected {
  useClaudeProjection: SnapshotSelectorHook<ClaudeClientProjection>
  sessionId: string
}

const EMPTY_TASKS: readonly ClaudeTaskInfo[] = []
const MAX_MESSAGES = 8

/** The Host's own team roster, seat for seat: the same trigger in the action
 *  row next to the title and the same fixed panel with member cards and task
 *  cards, so a Claude session's team reads exactly like a native one. The
 *  Host's entry is hidden for Claude sessions in host-chrome.ts. */
const TEAM_CSS = [
  // flex:none: on a phone the header ran out of width and squeezed this button
  // to nothing beside the diff action, which never shrinks.
  '.dsh-claude-team-root{position:relative;display:inline-flex;flex:none}',
  '.dsh-claude-team-trigger{min-height:28px;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:0;border-radius:6px;',
    'align-items:center;gap:5px;padding:3px 7px;font-size:12px;font-family:inherit;display:inline-flex}',
  '.dsh-claude-team-trigger:hover,.dsh-claude-team-trigger:focus-visible,.dsh-claude-team-trigger[aria-pressed="true"]{color:var(--dsw-alias-label-primary);outline:none}',
  '@container (width<=480px){.dsh-claude-team-trigger-label{display:none}}',
  '.dsh-claude-team-count{color:var(--dsw-alias-label-caption);font-variant-numeric:tabular-nums;font-size:12px;font-weight:400;line-height:16px}',
  '.dsh-claude-team-body{box-sizing:border-box;height:100%;padding:8px 9px 16px 14px;overflow-y:auto;scrollbar-gutter:stable;color:var(--dsw-alias-label-primary);font-family:var(--dsw-font-family);font-size:12px;line-height:17px}',
  '.dsh-claude-team-body h3{color:var(--dsw-alias-label-primary);align-items:center;gap:8px;margin:16px 0 8px 4px;font-size:13px;font-weight:500;display:flex}',
  '.dsh-claude-team-body section:first-of-type h3{margin-top:8px}',
  '.dsh-claude-team-roster{grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;display:grid}',
  '.dsh-claude-team-member{--dsw-elevation-stroke-color:var(--dsw-alias-border-l2);min-width:0;box-shadow:var(--dsw-elevation-stroke);background:var(--dsw-alias-bg-layer-2);',
    'color:var(--dsw-alias-label-primary);text-align:left;cursor:pointer;border:0;border-radius:8px;align-items:flex-start;gap:8px;padding:10px 12px;display:flex;font:inherit}',
  '.dsh-claude-team-member:disabled{cursor:default}',
  '.dsh-claude-team-member[data-current]{--dsw-elevation-stroke-color:color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, transparent);',
    'box-shadow:var(--dsw-elevation-stroke), inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-business-primary) 40%, transparent)}',
  '.dsh-claude-team-member:not(:disabled):hover,.dsh-claude-team-member:not(:disabled):focus-visible{--dsw-elevation-stroke-color:var(--dsw-alias-border-l3);box-shadow:var(--dsw-elevation-panel);outline:none}',
  '.dsh-claude-team-member-dot{flex:none;align-items:center;height:1lh;display:inline-flex;color:var(--dsw-alias-label-tertiary)}',
  '.dsh-claude-team-member-text{flex-direction:column;min-width:0;display:flex}',
  '.dsh-claude-team-member-name{align-items:center;gap:5px;min-width:0;display:inline-flex}',
  '.dsh-claude-team-member-name-text,.dsh-claude-team-member-text small{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}',
  '.dsh-claude-team-member-text small,.dsh-claude-team-meta{color:var(--dsw-alias-label-tertiary);font-size:11px}',
  '.dsh-claude-team-tag{flex:none;max-width:50%;white-space:nowrap;min-width:0;padding:0 4px;border-radius:4px;font-size:10px;line-height:15px;display:inline-block;overflow:hidden;text-overflow:ellipsis;',
    'background:color-mix(in srgb, var(--dsw-alias-state-business-primary) 16%, transparent);color:var(--dsw-alias-state-business-primary)}',
  '.dsh-claude-team-tasks{flex-direction:column;gap:7px;display:flex}',
  '.dsh-claude-team-empty{color:var(--dsw-alias-label-tertiary);margin:16px 0 0 4px;font-size:12px}',
  '.dsh-claude-team-task{border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);border-radius:9px;padding:11px 13px}',
  '.dsh-claude-team-task-title{align-items:center;gap:8px;display:flex}',
  '.dsh-claude-team-task-title strong{font-size:13px;font-weight:500;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dsh-claude-team-task-state{color:var(--dsw-alias-label-tertiary);align-items:center;gap:6px;margin-left:auto;font-size:11px;display:inline-flex;flex:none}',
  '.dsh-claude-team-task p{color:var(--dsw-alias-label-secondary);white-space:pre-wrap;margin:5px 0;font-size:12px;line-height:18px;overflow-wrap:anywhere}',
  '.dsh-claude-team-meta{line-height:20px}.dsh-claude-team-meta>span{margin-right:10px}',
  '.dsh-claude-workflows-phase+.dsh-claude-workflows-phase{margin-top:10px}.dsh-claude-workflows-phase>.dsh-claude-team-meta{margin:0 0 4px 4px}',
].join('')

let cssInjected = false
export function ensureTeamCss(): void {
  if (cssInjected || typeof document === 'undefined') return
  cssInjected = true
  const element = document.createElement('style')
  element.dataset.dshClaudeTeam = ''
  element.textContent = TEAM_CSS
  document.head.appendChild(element)
}

export function memberDot(status: ClaudeTeamMemberStatus): StateDotState {
  switch (status) {
    case 'ended': return 'idle'
    case 'running': return 'ongoing'
    case 'completed': return 'done'
    case 'failed': return 'error'
    case 'stopped':
    case 'killed': return 'warning'
  }
}

/** Finished members shown before the rest fold under "+N". */
const RECENT_FINISHED_MEMBERS = 6

/** The roster in reading order: running members, then the most recently
 *  active. A long session can hold dozens of finished subagents; unless the
 *  reader asks for all, only the newest few of them are listed. */
export function rosterView(members: readonly ClaudeTeamMember[], showAll: boolean): ClaudeTeamMember[] {
  const ordered = [...members].sort((left, right) => (
    Number(right.status === 'running') - Number(left.status === 'running')
    || (right.lastActive ?? 0) - (left.lastActive ?? 0)
  ))
  if (showAll) return ordered
  const running = ordered.filter(member => member.status === 'running')
  return [...running, ...ordered.filter(member => member.status !== 'running').slice(0, RECENT_FINISHED_MEMBERS)]
}

function taskDot(status: ClaudeTeamTaskStatus): StateDotState {
  return status === 'in_progress' ? 'ongoing' : status === 'completed' ? 'done' : 'idle'
}

export function ClaudeTeamHeaderAction({ t, sessionId, toggleTeam, teamOpen, useClaudeProjection, useDshChildren = NO_CHILDREN }: ClaudeTeamHeaderActionProps) {
  const owned = useClaudeProjection(projection => projection.owned)
  const activities = useClaudeProjection(projection => projection.activities)
  const tasks = useClaudeProjection(projection => projection.tasks?.tasks ?? EMPTY_TASKS)
  const team = useMemo(() => deriveTeam(activities, tasks), [activities, tasks])
  const open = useSyncExternalStore(teamOpen.subscribe, teamOpen.getSnapshot, teamOpen.getSnapshot)
  const children = useDshChildren(sessionId)
  // Every hook above this line: the slot crashes on a conditional hook.
  if (!owned || (team.members.length === 0 && team.tasks.length === 0 && children.length === 0)) return null
  ensureTeamCss()
  const running = team.members.some(member => member.status === 'running') || children.some(child => child.status === 'running')
  const label = t('teamTrigger')
  return (
    <div className="dsh-claude-team-root" data-session={sessionId}>
      <button
        type="button"
        className="dsh-claude-team-trigger"
        aria-label={label}
        aria-pressed={open}
        onClick={toggleTeam}
      >
        <IconUsersOutlineRegular size={14} />
        <span className="dsh-claude-team-trigger-label">{label}</span>
        <span className="dsh-claude-team-count">{team.members.length + children.length + 1}</span>
        {running ? <StateDot state="ongoing" /> : null}
      </button>
    </div>
  )
}

export interface ClaudeTeamPanelProps {
  t: ClaudeTeamHeaderActionInjected['t']
  team: ClaudeTeamView
  /** Open one teammate's own conversation in the right sidebar. */
  openTeammate: (taskId: string) => void
  /** The lead's own turn is in flight. Before 2026-12-10 the lead read
   *  "not running" while it worked, because only the members were counted. */
  leadRunning?: boolean
  /** DSH subagents the lead started (dsh-children.ts), listed with the members. */
  dshChildren?: readonly DshChild[]
  /** Open one DSH subagent's session. */
  openChild?: (child: DshChild) => void
}

function childDot(status: DshChildStatus): StateDotState {
  return status === 'running' ? 'ongoing' : status === 'completed' ? 'done' : 'idle'
}

function childStatusKey(status: DshChildStatus): 'teamStatusRunning' | 'teamStatusCompleted' | 'teamStatusEnded' {
  return status === 'running' ? 'teamStatusRunning' : status === 'completed' ? 'teamStatusCompleted' : 'teamStatusEnded'
}

/** The team itself: members, the shared task list and mail. Drawn by the
 *  Team tab of the right sidebar, so it stays beside the chat while the lead
 *  works and updates as the projection does. */
export function ClaudeTeamPanel({ t, team, openTeammate, leadRunning = false, dshChildren = [], openChild }: ClaudeTeamPanelProps) {
  const [showAll, setShowAll] = useState(false)
  ensureTeamCss()
  const running = leadRunning || team.members.some(member => member.status === 'running')
  const memberCount = team.members.length + dshChildren.length + 1
  const hidden = showAll ? 0 : Math.max(0, team.members.length - rosterView(team.members, false).length)
  return (
    <div className="dsh-claude-team-body">
      <section>
        <h3>{t('teamMembers')}<span className="dsh-claude-team-count">{memberCount}</span></h3>
        <div className="dsh-claude-team-roster">
          <button type="button" className="dsh-claude-team-member" data-current disabled>
            <span className="dsh-claude-team-member-dot"><IconUserOutlineRegular size={14} /></span>
            <span className="dsh-claude-team-member-text">
              <span className="dsh-claude-team-member-name">
                <span className="dsh-claude-team-member-name-text">{LEAD_NAME}</span>
                <span className="dsh-claude-team-tag">{t('teamLead')}</span>
              </span>
              <small>{t(running ? 'teamStatusRunning' : 'teamLeadIdle')}</small>
            </span>
          </button>
          {rosterView(team.members, showAll).map(member => (
            <button
              key={member.taskId}
              type="button"
              className="dsh-claude-team-member"
              aria-label={t('teammateOpen', { name: member.name })}
              title={member.description}
              onClick={() => {
                openTeammate(member.taskId)
              }}
            >
              <span className="dsh-claude-team-member-dot"><StateDot state={memberDot(member.status)} /></span>
              <span className="dsh-claude-team-member-text">
                <span className="dsh-claude-team-member-name"><span className="dsh-claude-team-member-name-text">{member.name}</span></span>
                <small>{t(memberStatusKey(member.status))}{member.lastToolName === undefined ? '' : ` · ${member.lastToolName}`}</small>
              </span>
            </button>
          ))}
          {dshChildren.map(child => (
            <button
              key={child.id}
              type="button"
              className="dsh-claude-team-member"
              aria-label={t('teammateOpen', { name: child.label })}
              title={child.label}
              disabled={openChild === undefined}
              onClick={() => { openChild?.(child) }}
            >
              <span className="dsh-claude-team-member-dot"><StateDot state={childDot(child.status)} /></span>
              <span className="dsh-claude-team-member-text">
                <span className="dsh-claude-team-member-name">
                  <span className="dsh-claude-team-member-name-text">{child.label}</span>
                  {child.modelName ? <span className="dsh-claude-team-tag" title={child.modelName}>{child.modelName}</span> : null}
                </span>
                <small>{t(childStatusKey(child.status))}</small>
              </span>
            </button>
          ))}
          {hidden === 0 ? null : (
            <button type="button" className="dsh-claude-team-member" onClick={() => { setShowAll(true) }}>
              <span className="dsh-claude-team-member-text">
                <span className="dsh-claude-team-member-name"><span className="dsh-claude-team-member-name-text">+{hidden}</span></span>
              </span>
            </button>
          )}
        </div>
      </section>
      <section>
        {team.tasks.length === 0 ? <p className="dsh-claude-team-empty">{t('teamNoTasks')}</p> : (
          <>
            <h3>{t('teamTasks')}<span className="dsh-claude-team-count">{team.tasks.length}</span></h3>
            <div className="dsh-claude-team-tasks">
              {team.tasks.map(task => (
                <div key={task.id} className="dsh-claude-team-task">
                  <div className="dsh-claude-team-task-title">
                    <strong>{task.subject}</strong>
                    <span className="dsh-claude-team-task-state"><StateDot state={taskDot(task.status)} />{t(taskStatusKey(task.status))}</span>
                  </div>
                  {task.description === undefined ? null : <p>{task.description}</p>}
                  <div className="dsh-claude-team-meta">
                    {task.owner === undefined ? null : <span>{t('teamTaskOwner', { owner: task.owner })}</span>}
                    {task.blockedBy.length === 0 ? null : <span>{t('teamTaskBlockedBy', { tasks: task.blockedBy.map(id => `#${id}`).join(', ') })}</span>}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
      {team.messages.length === 0 ? null : (
        <section>
          <h3>{t('teamMessages')}<span className="dsh-claude-team-count">{team.messages.length}</span></h3>
          <div className="dsh-claude-team-tasks">
            {team.messages.slice(-MAX_MESSAGES).map(message => (
              <div key={message.ordinal} className="dsh-claude-team-task">
                <div className="dsh-claude-team-task-title"><strong>{message.from} → {message.to}</strong></div>
                <p>{message.summary ?? message.message}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
