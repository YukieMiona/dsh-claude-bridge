import type { CanUseTool, HookCallbackMatcher, HookEvent, PermissionResult, PermissionUpdate } from '@anthropic-ai/claude-agent-sdk'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ApprovalOutcome, ApprovalService } from '@deepseek-ai/dsh-user-approval'
import type { UserQuestionService } from '@deepseek-ai/dsh-user-questions'
import {
  boundText,
  safeDetail,
  type ClaudeActivityInput,
  type ClaudeActivityCursor,
} from './events.ts'
import type { UserQuestionBridge } from './user-question.ts'
import { PLAN_FEEDBACK_TITLE } from './constants.ts'
import { planFeedbackMessage, planNotesText, type PlanFeedbackGate } from './plan-feedback.ts'

export type ApprovalRequester = Pick<ApprovalService, 'request'>
export type PermissionQuestionAsker = Pick<UserQuestionService, 'ask'>

/** The tool a permission question asks about, keyed by the question object:
 *  the Host's question request names none (phone-notices.ts). */
export const permissionQuestionTools = new WeakMap<object, string>()

/** The answers of a permission question that offers a lasting grant. */
const ALLOW_ONCE = 'Allow once'
const REJECT = 'Reject'

/** What one "always" answer would allow, in Claude Code's own rule syntax.
 *  Undefined when Claude Code suggested nothing a user could read. */
export function alwaysRuleText(suggestions: readonly PermissionUpdate[] | undefined): string | undefined {
  const parts: string[] = []
  for (const update of suggestions ?? []) {
    if (update.type === 'addRules' && update.behavior === 'allow') {
      for (const rule of update.rules) parts.push(rule.ruleContent === undefined ? rule.toolName : `${rule.toolName}(${rule.ruleContent})`)
    } else if (update.type === 'addDirectories') {
      parts.push(...update.directories)
    } else if (update.type === 'setMode') {
      parts.push(`${update.mode} mode`)
    }
  }
  return parts.length === 0 ? undefined : parts.join(', ')
}

/** The scope an approval question must state: the rule an "always" answer
 *  grants, then the call being decided. */
function scopeDetail(rule: string, input: Readonly<Record<string, unknown>>): string {
  const call = safeDetail(input)
  return boundText(call === undefined ? `Rule: ${rule}` : `Rule: ${rule}\nInput: ${call}`, MAX_REASON_CHARS)
}

/** Where Claude Code writes the grant: the session only, or a settings file. */
function alwaysScope(suggestions: readonly PermissionUpdate[]): string {
  const destinations = new Set(suggestions.map(update => update.destination))
  return destinations.size === 1 && destinations.has('session') ? 'for this session' : 'in this project'
}

export interface ActivePermissionContext {
  agent: Agent
  cursor: ClaudeActivityCursor
  markActivity?: () => void
  recordDenial?: (toolUseId: string) => void
  hasFullAccess?: () => Promise<boolean>
  appendActivity: (activity: ClaudeActivityInput) => Promise<void>
}

/** May resolve later: while a turn Claude Code's scheduler started is being
 *  attached to a DSH turn, the provider waits for it instead of answering
 *  "no turn" and denying the request as if the user had refused. */
export type ActivePermissionContextProvider = () => ActivePermissionContext | undefined | Promise<ActivePermissionContext | undefined>

function rejectAlwaysMessage(suggestions: readonly PermissionUpdate[] | undefined): string {
  const rule = alwaysRuleText(suggestions)
  return `The user rejected this action in DeepSeek Harness and chose not to be asked again${rule === undefined ? '' : ` for ${rule}`}. Do not retry it or ask for it again in this session.`
}

function denialMessage(outcome: ApprovalOutcome): string {
  switch (outcome) {
    case 'rejected': return 'The user rejected this action in DeepSeek Harness.'
    case 'cancelled': return 'The permission request was cancelled in DeepSeek Harness.'
    case 'unavailable': return 'No DeepSeek Harness approval surface was available; the action was denied.'
    case 'allowed-once': return ''
  }
}

/** Claude leaving plan mode is not an ordinary tool call: its argument is the
 *  plan, written for the user, and the approval that follows is the user
 *  agreeing to it. Everything else reads better as a prompt plus its input. */
const PLAN_TOOL = 'ExitPlanMode'
const MAX_REASON_CHARS = 1_200

/** What the approval dialog says instead of the plan.
 *
 *  A plan is written to be read at length, and the approval dialog is a
 *  cramped modal that renders its reason as plain text: pasting the plan there
 *  turned a document into an unreadable wall. The decision stays with the Host
 *  — this is still an ordinary tool approval — and the plan itself is drawn by
 *  the plugin's own panel, where Markdown and the reader's chosen prose
 *  palette both apply. The dialog only has to say what is being decided and
 *  where to read it. */
const PLAN_APPROVAL_PROMPT = 'Claude proposed a plan. Read it in the Plan panel, then approve or reject here.'

/** The plan an `ExitPlanMode` call carries, if it carries one.
 *
 *  Travels to the client on the permission activity's `text` field: `summary`
 *  is capped at 1k and `detail` at 4k, both of which truncate a real plan,
 *  while `text` holds 64k. Only `kind: 'text'` activities are drawn as prose
 *  by the transcript, so a plan riding a `kind: 'permission'` record reaches
 *  the panel without being painted twice. */
export function planText(toolName: string, input: Readonly<Record<string, unknown>>): string | undefined {
  if (toolName !== PLAN_TOOL) return undefined
  return typeof input.plan === 'string' && input.plan.length > 0 ? input.plan : undefined
}

/** The session's approval-policy override, or undefined when it never switched.
 *
 *  The same fold the approval service does — the last `approval/policy` event
 *  wins, because replaying the log IS the state. Read here rather than
 *  imported so this package keeps its runtime surface to the Host services it
 *  is actually handed. */
export function approvalPolicyOf(events: readonly { type: string; data: unknown }[]): string | undefined {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index]
    if (event?.type !== 'approval/policy') continue
    const policy = (event.data as { policy?: unknown }).policy
    return typeof policy === 'string' ? policy : undefined
  }
  return undefined
}

/** The policy that answers every request with `rejected` before reaching an
 *  answerer, so no approval surface is ever shown. DSH writes it alongside
 *  `sandbox/mode: danger-full-access` — Full access means "stop asking". */
const SILENT_POLICY = 'never'
const ASKING_POLICY = 'ask'

export function permissionReason(
  toolName: string,
  input: Readonly<Record<string, unknown>>,
  options: Parameters<CanUseTool>[2],
): string {
  if (planText(toolName, input) !== undefined) return PLAN_APPROVAL_PROMPT
  const title = options.title ?? options.description
  // Under `auto`, an ask that reaches here is one the classifier escalated,
  // and `decisionReason` says why (a safety check, a rule, a call the
  // classifier would not vouch for). The title alone reads as an ordinary
  // ask; the reason is what the user is actually deciding on.
  const reason = options.decisionReason?.trim()
  const prompt = title === undefined
    ? reason ?? `Claude Code wants to use ${toolName}.`
    : reason === undefined || reason === title ? title : `${title}\n${reason}`
  const detail = safeDetail(input)
  return boundText(detail === undefined ? prompt : `${prompt}\nInput: ${detail}`, MAX_REASON_CHARS)
}

export function mapApprovalOutcome(
  outcome: ApprovalOutcome | 'allowed-always' | 'rejected-always',
  input: Record<string, unknown>,
  toolUseID: string,
  suggestions?: PermissionUpdate[],
): PermissionResult {
  if (outcome === 'rejected-always') {
    // Claude Code takes no lasting rule with a denial, so the answer reaches
    // the model as words: refused, and not to be asked again this session.
    return {
      behavior: 'deny',
      message: rejectAlwaysMessage(suggestions),
      toolUseID,
      decisionClassification: 'user_reject',
    }
  }
  if (outcome === 'allowed-always') {
    // Claude Code's own "always allow": the rules it suggested go back as
    // updatedPermissions, and it stops asking for matching calls.
    return {
      behavior: 'allow',
      updatedInput: input,
      ...(suggestions === undefined || suggestions.length === 0 ? {} : { updatedPermissions: suggestions }),
      toolUseID,
      decisionClassification: 'user_permanent',
    }
  }
  if (outcome === 'allowed-once') {
    return {
      behavior: 'allow',
      updatedInput: input,
      toolUseID,
      decisionClassification: 'user_temporary',
    }
  }
  return {
    behavior: 'deny',
    message: denialMessage(outcome),
    toolUseID,
    decisionClassification: 'user_reject',
  }
}

/** Hooks that turn an auto-mode block into a question for the user.
 *
 *  A classifier block is a denial Claude Code resolves on its own:
 *  `canUseTool` never runs, so no DSH dialog appears. The CLI lets the user
 *  approve it afterwards from `/permissions` (Recently denied → retry); DSH
 *  has no such surface. So every block tells Claude it may retry, and the
 *  retry of that exact call is forced to `ask`, which reaches `canUseTool`
 *  and the ordinary DSH approval. The user still decides; a rejection there
 *  reaches Claude as one. */
export function createAutoModeEscalation(): Partial<Record<HookEvent, HookCallbackMatcher[]>> {
  const blocked = new Map<string, string>()
  const key = (toolName: string, input: unknown) => `${toolName}\n${JSON.stringify(input)}`
  return {
    PermissionDenied: [{
      hooks: [async input => {
        if (input.hook_event_name !== 'PermissionDenied') return {}
        blocked.set(key(input.tool_name, input.tool_input), input.reason)
        return { hookSpecificOutput: { hookEventName: 'PermissionDenied', retry: true } }
      }],
    }],
    PreToolUse: [{
      hooks: [async input => {
        if (input.hook_event_name !== 'PreToolUse') return {}
        const callKey = key(input.tool_name, input.tool_input)
        const reason = blocked.get(callKey)
        if (reason === undefined) return {}
        blocked.delete(callKey)
        const why = reason.trim() === '' ? '' : ` (${reason.trim()})`
        return {
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'ask',
            permissionDecisionReason: `Auto mode blocked this action${why}. Approve to run it anyway.`,
          },
        }
      }],
    }],
  }
}

export function createPermissionBridge(
  approval: ApprovalRequester,
  activeContext: ActivePermissionContextProvider,
  userQuestion?: UserQuestionBridge,
  planFeedback?: PlanFeedbackGate,
  questions?: PermissionQuestionAsker,
): CanUseTool {
  return async (toolName, input, options) => {
    if (toolName === 'AskUserQuestion') {
      return userQuestion === undefined
        ? {
            behavior: 'deny',
            message: 'DeepSeek Harness user questions are unavailable; the question was cancelled.',
            toolUseID: options.toolUseID,
            decisionClassification: 'user_reject',
          }
        : userQuestion(input, options)
    }
    const active = await activeContext()
    if (active === undefined) {
      return {
        behavior: 'deny',
        message: 'No active DeepSeek Harness turn owns this Claude Code action.',
        toolUseID: options.toolUseID,
        decisionClassification: 'user_reject',
      }
    }

    active.markActivity?.()
    const reason = permissionReason(toolName, input, options)
    const plan = planText(toolName, input)
    const session = active.agent.session
    // Tracked outside the try so a throw anywhere below still puts the
    // session's own policy back; a failed ask must not leave Full access
    // asking about everything else.
    let silenced = false
    try {
      await active.appendActivity({
        kind: 'permission',
        phase: 'started',
        toolUseId: options.toolUseID,
        toolName,
        title: options.displayName ?? toolName,
        summary: options.title ?? options.description ?? reason,
        detail: input,
        // The plan panel reads this; see planText.
        ...(plan === undefined ? {} : { text: plan }),
      })
      // Full access says "stop asking me before you act". A plan is not an
      // action: it is the decision the user asked Claude to bring back, and
      // answering it on their behalf hands the plan straight back to Claude
      // before anyone has read it. So it is the one approval Full access does
      // not stand in for — a user who wanted the plan waived would not have
      // asked for a plan.
      //
      // Full access does not merely pre-answer the request, it silences it:
      // DSH writes `approval/policy: never` next to the access mode, and the
      // approval service returns `rejected` from that policy alone, before any
      // answerer runs, so no surface is ever shown. Waiving the short-circuit
      // below is therefore not enough — the ask has to be un-silenced for as
      // long as it is open, and put back exactly as it was afterwards.
      const userDecides = plan !== undefined
      silenced = userDecides && approvalPolicyOf(session.snapshotEvents()) === SILENT_POLICY
      if (silenced) session.append('approval/policy', { policy: ASKING_POLICY })
      const alreadyFullAccess = !userDecides && await active.hasFullAccess?.() === true
      // Approving and rejecting are the only answers the approval dialog has,
      // and neither is "change this". A reviewer who wants an edit can only
      // reject, which reaches Claude as a bare refusal it cannot act on. So a
      // plan's approval is raced against the panel: the dialog and the panel's
      // notes are two answers to the same question, and whichever arrives
      // first ends it. The loser is aborted rather than left hanging, so a
      // dialog nobody answered does not outlive the plan it was asking about.
      const revision = new AbortController()
      const notes = plan === undefined || planFeedback === undefined
        ? undefined
        : planFeedback.wait(options.toolUseID, AbortSignal.any([options.signal, revision.signal]))
      const decided = new AbortController()
      // DSH's approval dialog can only allow once or reject. When Claude Code
      // offers a lasting rule, ask a DSH question instead: the same decision
      // with a third answer that grants the rule.
      const rule = plan === undefined && questions !== undefined ? alwaysRuleText(options.suggestions) : undefined
      const asked: Promise<ApprovalOutcome | 'allowed-always' | 'rejected-always'> = alreadyFullAccess
        ? Promise.resolve<ApprovalOutcome>('allowed-once')
        : rule !== undefined
          ? askWithAlways(questions!, active.agent, toolName, reason, `Always allow ${rule} ${alwaysScope(options.suggestions!)}`, `Always reject ${rule}`, scopeDetail(rule, input), options.signal)
          : approval.request({
            agent: active.agent,
            toolName,
            reason,
            signal: notes === undefined ? options.signal : AbortSignal.any([options.signal, decided.signal]),
          })
      const answer = notes === undefined
        ? { outcome: await asked }
        : await Promise.race([
            asked.then(outcome => { revision.abort(); return { outcome } }),
            notes.then(value => value === undefined ? undefined : { revisions: value }),
          ]).then(async first => {
            if (first !== undefined && 'revisions' in first) decided.abort()
            // `notes` resolving undefined means the wait was abandoned, which
            // only happens once the dialog has answered.
            return first ?? { outcome: await asked }
          })
      if ('revisions' in answer) {
        const message = planFeedbackMessage(answer.revisions)
        active.recordDenial?.(options.toolUseID)
        await active.appendActivity({
          kind: 'permission',
          phase: 'denied',
          toolUseId: options.toolUseID,
          toolName,
          title: options.displayName ?? toolName,
          summary: 'Sent back for changes in DeepSeek Harness',
          text: message,
        })
        // The notes were typed in the Plan panel, so without this the chat
        // only ever shows the plan call failing. Drawn like a steered message:
        // it is the reader's own words reaching the running turn.
        await active.appendActivity({
          kind: 'steering',
          phase: 'completed',
          title: PLAN_FEEDBACK_TITLE,
          summary: planNotesText(answer.revisions),
        })
        return {
          behavior: 'deny',
          message,
          toolUseID: options.toolUseID,
          decisionClassification: 'user_reject',
        }
      }
      const outcome = answer.outcome
      // The access selector can change while the approval UI is open. Re-read
      // its durable state so an explicit Full access choice wins over the stale
      // request being closed as rejected/cancelled by that mode transition.
      // Not for a plan: there the user's answer IS the decision, and a Full
      // access switch mid-read must not overturn a rejection they just made.
      const fullAccess = alreadyFullAccess || (!userDecides && await active.hasFullAccess?.() === true)
      const effectiveOutcome = fullAccess ? 'allowed-once' : outcome
      const result = mapApprovalOutcome(effectiveOutcome, input, options.toolUseID, options.suggestions)
      if (result.behavior === 'deny') active.recordDenial?.(options.toolUseID)
      const allowed = effectiveOutcome === 'allowed-once' || effectiveOutcome === 'allowed-always'
      await active.appendActivity({
        kind: 'permission',
        phase: allowed ? 'completed' : 'denied',
        toolUseId: options.toolUseID,
        toolName,
        title: options.displayName ?? toolName,
        summary: fullAccess
          ? 'Allowed by Full access in DeepSeek Harness'
          : effectiveOutcome === 'allowed-always'
            ? `Always allowed in DeepSeek Harness · ${alwaysRuleText(options.suggestions) ?? toolName}`
            : effectiveOutcome === 'allowed-once'
              ? 'Allowed once in DeepSeek Harness'
              : effectiveOutcome === 'rejected-always'
                ? `Always rejected in DeepSeek Harness · ${alwaysRuleText(options.suggestions) ?? toolName}`
                : denialMessage(effectiveOutcome),
      })
      return result
    } catch (error) {
      const message = options.signal.aborted
        ? 'The permission request was cancelled in DeepSeek Harness.'
        : 'DeepSeek Harness could not record or answer the permission request; the action was denied.'
      try {
        await active.appendActivity({
          kind: 'permission',
          phase: 'failed',
          toolUseId: options.toolUseID,
          toolName,
          title: options.displayName ?? toolName,
          summary: message,
          isError: true,
          detail: error,
        })
      } catch {
        // The permission path is already fail-closed; a second audit failure cannot widen it.
      }
      return {
        behavior: 'deny',
        message,
        toolUseID: options.toolUseID,
        decisionClassification: 'user_reject',
      }
    } finally {
      // Best effort: an append that fails here cannot be reported without
      // overwriting the decision this call already reached.
      try {
        if (silenced) session.append('approval/policy', { policy: SILENT_POLICY })
      } catch {
        // The session log is the only place this could be recorded, and it is
        // the thing that just failed.
      }
    }
  }
}

/** The approval intent shape the host accepts. DSH 0.3.0 pairs the lasting
 *  answers behind a remember toggle (`remember: { approve, reject }`, four
 *  options); earlier hosts take one lasting grant (`always`, three options).
 *  Each host rejects the other shape with BAD_INTENT before it shows a card,
 *  so the first refusal settles the shape for this process. Drop `always`
 *  once no installed host predates 0.3.0. */
let approvalShape: 'remember' | 'always' = 'remember'

/** For tests: start again from the newest shape. */
export function resetApprovalShapeForTest(): void {
  approvalShape = 'remember'
}

function permissionQuestion(shape: 'remember' | 'always', reason: string, always: string, rejectAlways: string, detail: string) {
  return shape === 'remember'
    ? {
        id: 'permission', header: 'Permission', question: reason, detail,
        options: [{ label: ALLOW_ONCE }, { label: REJECT }, { label: always }, { label: rejectAlways }],
        intent: { kind: 'approval' as const, approve: ALLOW_ONCE, reject: REJECT, remember: { approve: always, reject: rejectAlways } },
      }
    : {
        id: 'permission', header: 'Permission', question: reason, detail,
        options: [{ label: ALLOW_ONCE }, { label: always }, { label: REJECT }],
        // The pre-0.3.0 intent field; the 0.3.0 types no longer declare it.
        intent: { kind: 'approval' as const, approve: ALLOW_ONCE, reject: REJECT, always } as never,
      }
}

function isShapeRefusal(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'BAD_INTENT'
}

/** Ask a permission as a DSH question whose answers include a lasting grant.
 *  The `approval` intent lets a capable UI draw it as an approval card;
 *  others show the answers as options. Any answer other than the grants is a
 *  rejection, and a withdrawn question is a cancellation. */
async function askWithAlways(
  questions: PermissionQuestionAsker,
  agent: Agent,
  toolName: string,
  reason: string,
  always: string,
  rejectAlways: string,
  detail: string,
  signal: AbortSignal,
): Promise<ApprovalOutcome | 'allowed-always' | 'rejected-always'> {
  const ask = (shape: 'remember' | 'always') => {
    const question = permissionQuestion(shape, reason, always, rejectAlways, detail)
    permissionQuestionTools.set(question, toolName)
    return questions.ask({ agent, signal, questions: [question] })
  }
  let response
  try {
    try {
      response = await ask(approvalShape)
    } catch (error) {
      if (signal.aborted || !isShapeRefusal(error)) throw error
      const other = approvalShape === 'remember' ? 'always' : 'remember'
      response = await ask(other)
      approvalShape = other
    }
  } catch (error) {
    if (signal.aborted) return 'cancelled'
    throw error
  }
  const selected = response.answers.find(answer => answer.id === 'permission')?.selected ?? []
  if (selected.includes(always)) return 'allowed-always'
  if (selected.includes(ALLOW_ONCE)) return 'allowed-once'
  if (selected.includes(rejectAlways)) return 'rejected-always'
  return 'rejected'
}

