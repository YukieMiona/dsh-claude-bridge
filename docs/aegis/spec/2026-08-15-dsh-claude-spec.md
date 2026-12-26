# dsh-claude Product and Architecture Spec

Status: current architecture and behavior reference
Originally created: 2026-08-15
Reviewed against code: 2026-09-26 (plugin 0.1.57, SDK 0.3.247, DSH development graph 0.1.7-rc.2)

The dated filename is retained for existing links. Dated plans and evidence are
historical, not additional current requirements. This describes implemented
behavior; the verification section is a checklist, not a claim that every
scenario has passed on every platform. See [the index](../INDEX.md).

## 1. Product / Requirement Baseline

### 1.1 Problem

DeepSeek Harness (DSH) can run its native agent loop and can expose external coding agents as delegated subagents, but it does not provide a first-class main-conversation experience backed by the user's already-installed local Claude Code CLI. The user wants to stay in the existing DSH profile, choose Claude Code for a new conversation, and retain Claude Code's own agent loop, tools, CLAUDE.md discovery, Skills, Hooks, Plugins, MCP configuration, authentication, and session behavior.

### 1.2 Goal

Ship an out-of-tree DSH bundle named `dsh-claude` that adds a `Claude Code CLI` Agent Preset to the current DSH profile. A session using that preset routes each outer DSH model step into a complete Claude Code turn driven by the user's local CLI. DSH remains the conversation UI, durable presentation mirror, permission UI, process owner, and cancellation surface.

### 1.3 Required experience

1. Install the bundle into the active DSH profile (`desktop` for the audited Desktop installation).
2. Create a blank DSH conversation and select the `Claude` preset.
3. Send ordinary messages through the DSH composer.
4. Claude Code owns its internal agent loop and built-in tools.
5. DSH streams final user-visible text and renders complete Claude activity cards for thinking summaries, tool calls/results, subagents, permissions, usage, status, and failures.
6. Tool permission requests appear in the existing DSH approval flow.
7. A live Claude process remains attached to an active DSH session and is reclaimed after an idle limit, unless it holds a Claude Code schedule (3.8).
8. DSH refresh/restart can resume the Claude session through its persisted Claude session id.
9. Existing non-Claude DSH presets and sessions keep their current behavior.

### 1.4 Non-negotiables

- Use the local Claude Code executable; do not call the Anthropic Messages API directly.
- Reuse the user's existing Claude authentication and `~/.claude` configuration.
- Do not store or return Claude credentials.
- Do not expose DSH tools to Claude as a second agent loop.
- Do not represent Claude-owned tool calls as DSH-owned tool execution.
- Do not automatically replay a prompt whose side-effect outcome is unknown.
- macOS was the initial validation platform. Current code also includes Windows executable and runner compatibility; platform-specific verification must be recorded separately.

### 1.5 Current non-goals

- Managing Claude login or credentials inside DSH.
- Switching a non-empty conversation between native DSH and Claude Code presets.
- Plugin-owned background-agent execution. Claude Code owns background execution; when tasks outlive the primary result, the plugin keeps that DSH turn open and asks the same Claude session for one final report after all tasks settle.
- Treating an npm release or a successful build as proof of live Host compatibility.
- Modifying DeepSeek Harness core APIs.

## 2. Architecture / Runtime Boundary Baseline

### 2.1 Integration shape

The plugin does not replace the process-global DSH `AgentFactory`. The active profile keeps the native `dsh-agent-loop`. A plugin-provided Agent Preset contributes an `agent/request` waterfall listener that replaces the request route with the plugin's `claude` provider. The provider's adapter turns one DSH model request into one complete Claude Code agent turn and maps output according to the per-turn renderer described in section 3.4.

This is an agent bridge at the LLM seam, not a claim that Claude Code is a stateless LLM provider.

### 2.2 Canonical owners

| Surface | Canonical owner |
| --- | --- |
| DSH conversation identity, turn boundaries, standard assistant text | DSH session and native agent loop |
| Claude context, internal agent loop, tool selection/execution | Claude Code CLI |
| Local Claude auth, settings, CLAUDE.md, Skills, Hooks, Plugins, MCP | Existing Claude Code installation and `~/.claude` |
| Claude process lifetime and whole-turn cancellation | Plugin process supervisor over DSH managed subprocess |
| Claude background task execution and per-task lifecycle | Claude Code CLI; plugin observes SDK lifecycle only |
| Claude schedules (`/loop`, `ScheduleWakeup`, `CronCreate`) and their firing | Claude Code CLI; plugin shows fired turns and restarts a lost loop (3.8) |
| Tool permission decision UI and audit | DSH approval service |
| Claude-to-DSH session binding | Plugin-owned sidecar keyed by DSH session id |
| Claude internal activity presentation | Redacted sidecar data exposed through a trusted Host projection |

### 2.3 Agent SDK amendment

Use `@anthropic-ai/claude-agent-sdk` only as the supported typed protocol/process adapter for the local CLI. Configure `pathToClaudeCodeExecutable` with the resolved absolute user executable and set `spawnClaudeCodeProcess` to a wrapper backed by `ctx.subprocess`. The SDK must not choose its optional bundled binary and must not authenticate independently.

The main conversation Query options include:

- `pathToClaudeCodeExecutable`: resolved local CLI path
- `systemPrompt: { type: 'preset', preset: 'claude_code', append: PLAN_MODE_HANDOFF_PROMPT }`
- `settingSources: ['user', 'project', 'local']`
- `includePartialMessages: true`
- `permissionMode`: mapped from the session's durable DSH sandbox mode (`read-only` → `plan`, `workspace-write` → `acceptEdits`, `danger-full-access` → `bypassPermissions`)
- `allowDangerouslySkipPermissions: true`: enables the explicitly confirmed DSH Full access mapping without activating it in other modes
- `canUseTool`: DSH approval bridge for modes where Claude still requests approval
- `hooks`: auto-mode escalation (`PermissionDenied` + `PreToolUse`, see §4)
- `cwd`: immutable DSH session cwd
- `resume`: persisted Claude session id when present
- explicit model only when the selected alias is not `default`
- `spawnClaudeCodeProcess`: DSH-managed process adapter

The pinned SDK is `@anthropic-ai/claude-agent-sdk@0.3.247`; the executable is resolved from the local installation. Auxiliary query helpers have their own options and lifetime; the supervisor options above do not apply wholesale to them. Runtime compatibility is feature-detected and diagnosed rather than inferred only from a version string.

### 2.4 Sandbox boundary amendment

The plugin reuses the DSH permission UI and maps its three durable sandbox modes into Claude permission behavior, but v0.1 does not claim kernel-level workspace confinement.

Reason: DSH's current process sandbox permits writes only to the workspace and temporary roots, while full Claude Code semantics and durable resume require writes under `~/.claude`. The public sandbox contract has no additional technical-state-root vocabulary. Silently bypassing `~/.claude`, copying credentials, or widening the workspace root would each violate a more important boundary.

The process still runs through `ctx.subprocess` for explicit argv, credential-shaped ambient environment scrubbing, cancellation, and whole-process-tree cleanup. A future DSH core extension may add explicit runtime state roots; that is outside this plugin.

### 2.5 Same-profile routing

The bundle adds:

- one host adapter route: `claude`, plus one route `claude:<upstream>` for each upstream a gateway in front of Claude Code lists (see below)
- one preset-scoped route plugin that overrides `agent/request` to `{ provider: 'claude', model: <alias> }`; a selection already on a `claude:<upstream>` route keeps that route
- one user-visible preset: `claude`, declared by the bundle patch as an `@deepseek-ai/dsh-agent-preset` row registered with `agent-preset-registry`; its route uses the profile package source. Removing the dependency removes the declaration. Copies left under `$DSH_HOME/.agent-presets/claude` by plugin 0.1.57 and earlier are no longer read, and the user can delete that folder

The DSH model selector groups models by provider only. A gateway in front of Claude Code reports models of several upstreams in the CLI lineup. It spells each one `<upstream>/<model>` and labels it `<model> · <upstream name>`. From each such row the plugin derives a route `claude:<upstream>` with the heading `Claude Code · <upstream name>`; it keeps no table of upstreams. A row without a `/`, and a row whose label names `Claude Code` itself, stays under `claude`. A provider id belongs to this plugin when it is `claude` or starts with `claude:`; `isClaudeProvider` in `src/constants.ts` is the only test.

The routes are known after the lineup probe. The adapter registers `claude` first, together with the upstream route that the profile default names. It adds the other routes through the `replace` of the registration handle. Routes are only added while the Host runs. On a Host whose handle has no `replace`, or when the Host refuses the routes, every row stays under `claude`.

A model id is the same under every route, and every route resolves every row. A selection saved as `claude` + a gateway model therefore still runs. The profile default and a blank session move to the route that lists the model. A session that already sent a request keeps its saved route.

The preset contains no DSH model-facing filesystem, shell, skill, web, goal, todo, workflow, or subagent tools. Claude Code owns those capabilities. It may include only the route plugin and a minimal persona/presentation contribution needed by DSH.

A preset carries no model, and a session's model selection doubles as the profile default, so a blank session can sit on the other side's model after a preset switch or after the default was last picked on the other side. The host bundle keeps a blank ordinary session (no request header yet, not a subagent) on its preset's side: on `agent-preset/selected`, and on `agent/created` once the preset composition settles, a session under `claude` holding a non-Claude model, or under any other preset holding a Claude model, is moved through `sessionController.selectModel` to the last model seen on that side. Without one, the Claude side uses the configured default alias and the other side the first model of the first non-Claude provider that lists any. The remembered models live in memory only; a refused selection is logged and leaves the session as it was.

## 3. Host Components

### 3.1 Executable resolver and Doctor

Resolution order:

1. configured absolute `executablePath`
2. `ctx.subprocess.resolveExecutable('claude')`
3. macOS fallback `$HOME/.local/bin/claude`
4. macOS fallback `/opt/homebrew/bin/claude`
5. macOS fallback `/usr/local/bin/claude`

The executable Doctor reports:

- resolved path
- CLI version
- authentication status category when the CLI exposes it safely
- process handshake status
- on the Host route, an `initialization` failure when the executable resolved but a later boot step (such as adapter registration) threw; only a failed resolution reports the executable as missing

Doctor never returns token values, environment secrets, keychain data, or complete settings files. The Host route additionally reports coarse supervisor and command-bridge diagnostics. The standalone CLI leaves handshake `not-run` and its exit code checks version detection, not successful authentication. Windows Host discovery resolves supported npm shims to a native executable; standalone CLI discovery is simpler.

### 3.2 Process supervisor

The supervisor is keyed by DSH session id and owns at most one live query/process per session.

Responsibilities:

- lazy start on the first bridged turn or metadata request (command discovery, plan usage)
- maintain a streaming-input Claude query while the DSH session is active
- expose serialized, non-turn metadata reads for the current command catalog and plan usage
- serialize one active DSH request per session
- record the Claude session id from initialization/result messages
- route SDK messages to the active request
- interrupt and terminate the owned process tree on DSH cancellation
- idle eviction (default 30 minutes), except for a process holding a pending wakeup or live session cron (3.8)
- bounded live process count (default 4), evicting enough least-recently-idle entries (those holding a schedule last) to honor a lowered limit and waiting FIFO for user-turn capacity when every entry is busy
- dispose all processes during plugin shutdown
- restart with `resume` after normal eviction or host restart
- never automatically replay an in-flight prompt after an ambiguous crash

The Query launch cwd remains the immutable DSH session cwd. Claude Code's
`system/init` is per-turn metadata, not just a process-start handshake: its cwd
can change after a foreground Bash `cd`, including when the session is resumed.
The supervisor checks the cwd on the first fresh initialization and checks an
ordinary resume against the persisted Claude session id. Every subsequent init
must keep the session id accepted by that Query's first init; a rewind's initial
re-binding exception does not permit later identity changes. Reported CLI cwd
stays binding metadata, never a replacement launch cwd or permission root. See
[the SDK session reference](https://code.claude.com/docs/en/agent-sdk/sessions)
and the pinned SDK's `SDKSystemMessage` documentation.

A turn is `preparing` from its admission until its prompt is written, or until it draws a turn that Claude already runs. The worktree snapshot can make this take seconds. In this phase Claude has nothing of the turn:

- a steered message waits in the DSH queue and follows the prompt of the turn
- a result does not end the turn
- a Stop sends no prompt; it interrupts Claude only when Claude runs a turn of its own
- the keeper record does not count the turn as work, so the next Host opens no turn for it and sends the prompt

A crash before the request is accepted may fail normally. A crash after any Claude activity or permission/tool evidence marks the run `outcome-unknown` and requires a new human prompt.

### 3.3 Prompt mapping

For ordinary conversation calls, send the DSH inputs that follow the last assistant message, in order. Leave out an input that the Claude session already holds and one that a rewind took back. The sidecar keeps which inputs the session holds, so this is also true after a Host crash. Do not resend the whole DSH history because Claude's session is the context source of truth. Text-only input retains the existing string prompt path. Messages containing images become ordered Anthropic content blocks so pure-image, mixed text/image, and multiple-image input preserve the DSH block order.

DSH image blocks contain immutable attachment references, not paths or URLs. Resolve them only through the injected public `ctx.attachments.readImage(ref, signal)` service, which verifies stored bytes against the durable reference. Apply the deployment's authoritative `imageLimits` before and after reads: supported raster media types, per-image bytes, images per message, aggregate bytes, pixels, and dimensions where exposed by the compatible Host. Cancellation must settle promptly during resolution. Missing, unreadable, corrupt, unsupported, or over-limit images fail with bounded actionable errors that contain no attachment identity, path, raw bytes, base64, or underlying sensitive diagnostics.

DSH system prompts and tool schemas are not forwarded. Claude Code receives its own `claude_code` system prompt preset and local configuration. Image bytes exist only in the transient SDK input message; they are never written to sidecars, activity records, or logs.

DSH `session-title` requests are handled by `src/session-title.ts` through a
separate single-turn Haiku query; DSH's title instructions are carried in its
prompt. `compaction` remains rejected by the adapter because Claude owns its
context loop. `src/branch-name.ts` similarly summarizes worktree intent in a
separate query. Both naming helpers use `settingSources: ['user', 'project',
'local']`, `maxTurns: 1`, and `cwd: process.cwd()`. They inherit settings-based
authentication and behavior settings without borrowing the main session.
A success subtype with `is_error: true` is still an error: title generation
rejects so DSH keeps its fallback, and branch naming returns `undefined` so
worktree preparation keeps its timestamped fallback. Title and branch budgets
are 60 seconds and 15 seconds respectively.

### 3.4 Output mapping

One `renderer` setting selects who draws a Claude turn. It is plugin state, not
Claude Code state, and defaults to `native`. The Host reads it per message and stamps every
sidecar record it writes — prose included — with the renderer that produced it.
The Client reads that stamp back per step rather than holding its own copy of
the setting: the Host switches on the next turn while a running Client would
keep a boot-time decision, and the failure mode of disagreeing is drawing every
step twice. Reading it per step also keeps history honest in both directions —
a turn recorded under one renderer keeps it after the setting changes, and is
never redrawn under the other.

Under `plugin`, the sidecar owns the complete visible transcript so prose and
Claude tool groups share one exact ordinal stream, and DSH receives only an
empty assistant completion anchor plus usage and lifecycle metadata.

Under `native`, map Claude partial output to DSH `StreamChunk`:

- visible text delta -> buffered, then settled per Claude result as one
  `block-start` / `text-delta` / `block-end` text block
- settled thinking block -> `block-start` / `reasoning-delta` / `block-end`
  reasoning block, emitted ahead of the prose it precedes
- Claude result usage -> DSH `usage`
- successful result -> `finish: stop`
- cancellation -> the delivered prefix settles, then `finish: aborted`
- normalized failure -> throw/finish through DSH LLM error normalization

Claude internal tool calls are never emitted as DSH `tool-call` chunks in
either mode: Claude Code owns execution. They are not mirrored into the durable
`tool/call` / `tool/result` channel either: session format v4 only accepts a
`tool/call` that an `assistant/message` in the same step advertised first, and
a Claude turn is one DSH step whose assistant message the Host settles after
every tool has run, so a mirrored call makes the log unreadable on reload
(issue #57). Under `native` the sidecar's tool records (calls, results,
denials, and nested subagent calls) are left unstamped and the plugin draws
their tool cards; prose and thinking stay with DSH.

The sidecar is written identically in both modes: the diff column, task board,
rewind, and side queries read it regardless of who paints the transcript.

### 3.5 Plugin-owned sidecar

Small sessions keep one version 1 JSON file. For long sessions, version 2 separates stable activity from the mutable head.
The `.json` head holds recent activity, metadata and a SHA-256 digest. A session-specific `.history` file holds the stable rows.

The writer publishes the history first, then atomically replaces the head. A late edit moves its row back into the head.
The reader checks the digest, combines both sets of rows and validates the complete projection before returning it.
A missing or damaged history is an error. The reader never substitutes a partial transcript or a legacy copy.

Back up and restore the entire directory with writers idle. Do not copy only the `.json` files.

Older builds reject version 2. The npm package does not contain the exporter.
To downgrade, check out the source at the installed version and run `pnpm install`.
Then run `node --experimental-strip-types scripts/export-sidecars-v1.mts <sessions directory> <new destination>` with a Node release that supports this flag.
The exporter leaves the source untouched. An interrupted export leaves a `.partial` directory.

Stop every Host. Move `$DSH_HOME/plugins/dsh-claude/sessions` aside, move the export to that path, then start the older build.

Hosts of several DSH profiles can share one sessions directory. A `.lock` file per session serializes their writers.
A write that finds the head or history changed since this Host last read or wrote it is rejected. The next write reloads the session.
A change of timestamps without a change of bytes is not a conflict.

A lock is stale when its process no longer exists on the same machine, or when it is older than 10 minutes. The next writer replaces a stale lock.
A writer deletes a stale lock only while it holds the `.lock.break` file, and it reads the lock again first. So it does not move or delete a fresh lock. One case is left open: a writer that exits while it holds `.lock.break` leaves that file stale. Two later writers that remove it at the same moment can then both delete the lock, and one activity row can be lost.
A process crash or a failed write can leave an unused history file. The writer alternates between two slots.
Only the head selects the current slot.

Atomic replacement protects against process interruption. It does not guarantee recovery after power loss.

DSH session logs contain only DSH-supported event types. The plugin must not mutate `KNOWN_SESSION_EVENT_TYPES` or append `claude-code/*` events: Desktop validates persisted vocabulary before plugin activation, so runtime registration cannot make custom events cold-load compatible.

The canonical plugin state is a schema-versioned JSON sidecar keyed by the DSH session id under `$DSH_HOME/plugins/dsh-claude/sessions`. It stores the Claude resume binding, ordered activity records, and latest task snapshot. It also stores the ids of the newest 128 DSH messages that this Claude session holds. Writes are serialized per session and published with same-directory atomic rename; the directory is mode `0700` and documents are mode `0600`. Revisions increase monotonically, activities are capped, and every read is strictly validated. Streaming assistant prose is additionally held in an in-memory overlay that notifies live projection subscribers synchronously and coalesces its disk persistence within a short trailing window; segment close and turn settlement force a durable flush, so a hard Host crash can lose at most the trailing sub-second of visible prose and never a Claude outcome.

Each ordinary DSH turn maps to one user-initiated Claude turn. The exception is a turn Claude Code's scheduler fires: a plugin-issued follow-up DSH turn attaches to it and sends no prompt (3.8). If the Claude result leaves background tasks running, the DSH turn remains open: its primary text is emitted as one completed text block, all task settlements are coalesced, and one plugin-authored hidden follow-up input asks the same Claude session to report final outcomes as a second text block before the single terminal DSH finish. The plugin never fabricates assistant text. Sidecar activities retain `turn`, `step`, and `ordinal` so the Client can place them immediately before the corresponding standard Claude assistant message in the chat flow. SDK `total_cost_usd` is cumulative across streaming-input turns and is retained as the latest cumulative value rather than summed.

Context usage samples are not collected or persisted; the SDK `getContextUsage()` response is read only for a model's context window (see 5.4). All sidecar payloads are bounded and secret-aware: environment maps, credential-shaped keys, and known token fields are redacted before persistence.

An ordinary turn's final usage activity can include numeric `usage.handoff` durations in milliseconds.
A missing field means no observation. A measured duration can round to zero.
The measurements contain no prompt, path, identifier or model output.
No extra activity, file or model request is created. Cancelled turns without a usage row have no sample.

- `hostLeadMs`: Host `turn/start` to admission queue entry, using the Host wall clock.
- `admissionMs`: queue entry to the final admission attempt, including previous capacity waits.
- `prepareMs`: process setup, permission checks and preparation before the final sidecar read.
- `readMs`, `suggestionMs`, `snapshotMs`, `statusMs`: sidecar read, suggestion clearing, Git snapshot attempt and start activity write.
- `historyVerifyMs`: time reading and hashing reused history in the suggestion and status writes. It overlaps those stages.
- `composeMs`: status completion to submission, including task carryover and prompt composition.
- `submitMs`: total from queue entry to SDK input submission. Do not add stage times to this total.
- `sdkWriteMs`: submission to the matching SDK write through a keeper. `keeperWriteMs`: socket submission to calling the child's stdin writer.
- `firstFrameMs`, `firstBlockMs`, `firstTextMs`: offsets from SDK submission to the first main message start, block start and nonblank text.

Use the final admission attempt as the origin for the following offsets. Durations overlap. Do not sum them with the stage totals.

- `initialReadMs` measures the pre-launch sidecar read. `legacyImportMs` includes the snapshot and legacy import.
- `initialPermissionMs`, `processEnvMs` and `queryCreateMs` measure initial mode selection, environment resolution and the synchronous query factory call.
- `initWaitMs` sums waits on SDK readiness. `initReadyMs` is the offset at the last wait's end, even for a reused process.
- A switch can create two entries. Creation durations accumulate. Only the last new entry supplies the keeper offsets.
- `initSentMs` marks an accepted initialize request at the Host socket. `initRoundTripMs` ends on receipt of the matching control response.
  Neither measures CLI execution alone. Reused processes and unobserved exchanges have no such pair.
- `permissionReadMs` and `permissionResolveMs` measure the synchronization read and mode selection. Only a real change records `permissionSwitchMs`.
- `stateQueueMs` includes waiting for the previous update and callback scheduling. `stateCheckMs` covers directory setup, the wait for the session lock and file version checks.
- `historyReadMs` includes callback scheduling. `historyHashMs` measures synchronous verification. Their sum matches `historyVerifyMs` before rounding.
- `historyRotateMs` measures creation of new history. `headPublishMs` includes serialization and atomic head replacement.
- State timings accumulate across suggestion clearing and the start activity. `suggestionVerifyMs` and `suggestionPublishMs` isolate the first update within those totals.
- `loopLagMaxMs` is the largest observed delay beyond a 50 ms Host timer interval. `loopLagAtMs` marks the observation offset.
  Sampling stops at submission and includes the final overdue interval. Short turns can omit both fields.
  This observation overlaps other stages. It cannot identify the cause of a stall.

The SDK and keeper stages use monotonic clocks. The keeper reports asynchronously on the requesting connection only.
A pre-upgrade keeper ignores the optional probe. No probe reply enters the SDK or its replay and acknowledgement stream.

The stdin timestamp does not certify CLI receipt. Compare with the CLI's queue events to measure the remaining gap.
Provider and browser timestamps are separate. First text can follow tool calls or be superseded by a retry.

For migration only, readable historical `claude-code/session-bound`, `claude-code/activity`, and `claude-code/tasks` events are imported (historical `claude-code/context-usage` events are ignored) idempotently into an absent or incomplete sidecar. They are decode-only legacy formats and are never appended by current runtime code.

### 3.6 Claude command bridge

For agents composed with the Claude preset, initialize the owned Query on the first metadata or turn request and read its authoritative `supportedCommands()` catalog. Project the bounded per-session catalog to the Client whenever it is first loaded or refreshed. The Client registers a public `/` input-trigger source rather than Host commands.

- A non-conflicting Claude command keeps its native name and argument hint.
- Existing effective DSH commands and known Client contributions remain authoritative. A colliding Claude command is exposed as `claude-<name>`; a further collision excludes that entry rather than replacing another owner.
- Claude aliases follow the same rules and never replace DSH commands.
- Selecting or entering a Claude command creates a composer command claim whose submit callback sends the exact Claude slash-command line through the session-scoped `conversation.send()` service. This is an ordinary user message and turn, so status, cancellation, persistence, approval, and adapter behavior remain unchanged.
- Claude catalog entries are never registered with the Host command executor. Therefore Skill submission emits no standalone `command/run` or `command/done` lifecycle node and cannot attach a completion row to the preceding response.
- Invalid command names are excluded with a bounded diagnostic; command metadata is never treated as trusted HTML.
- Catalog discovery failure is non-fatal to ordinary prompts and is retried on the next metadata refresh.

The plugin may provide a plugin-owned context refresh command, but must not shadow an existing DSH command. Claude commands that are local-only or produce no assistant text still complete through the ordinary turn boundary without synthesizing model output.

### 3.7 Additional implemented workflows

- `repository-setup.ts`: branch selection, generated branch names, worktree/workspace leases and cleanup. Deleted-workspace reconciliation can force-remove dirty managed worktrees. Explicit merged-branch cleanup requires a clean tree. It removes nothing while a commit is neither on a remote nor in the merged pull request. That covers the branch and the `HEAD` of a worktree. The page passes the last commit of the pull request (`headRefOid`), because a squash merge often leaves no remote branch. Without it, only the remotes count. New worktrees go under the main checkout's `.claude/worktrees` (excluded through the local `info/exclude`): the Host groups a Session only under a Workspace whose path equals its cwd, so a worktree is always its own Workspace, and only a path inside the repository lets the sidebar's Workspace tree nest it there. The orphan sweep lists only the former `$DSH_HOME/plugins/dsh-claude/worktrees` root; in-repository worktrees are cleaned through their leases, since that directory also holds Claude Code's own. A live checkout that no lease claims is never swept.
- Repository status, action and review routes: Git/PR state, commit/push/merge, base updates, review comments, and auto-fix handoff. A push names its refspec: a branch goes to the branch of its own name, never to another upstream such as `origin/main`. A push after a rebase replaces only a remote commit that the branch contained before the rebase. An earlier state of the branch counts too (`--force-if-includes`). Any other push after a rebase is refused, and an update by rebase asks before it rewrites the branch. These routes use the managed subprocess runtime and trusted bounded routes.
- Messages of the plugin's own (a repository or review prompt, auto-fix, "Clear goal", "Run now", "Stop loop", `/compact`): sent through the session-scoped `conversation.send()`, never through the composer. A draft leaves the composer only when the person sends it.
- Jira routes: ticket lookup, assignment, and ticket-based worktree/session preparation.
- Prompt routes: Markdown snippets under `~/.claude/prompts`, naming and draft refinement. Selection questions use a separate read-only query. These are auxiliary helpers, not another main conversation loop.
- Prompt suggestion: the spawn sets `promptSuggestions: true`; the CLI's `prompt_suggestion` (after `result`, never mid-turn) is stored as sidecar `promptSuggestion` and published as a `promptSuggestion` carrier line, and cleared when the next turn starts. The client draws the part the draft has not typed yet as ghost text through its own attribute and custom property on the Host editor's wrapper (trailing the last paragraph, or in the placeholder seat for an empty draft); Tab, or → with the caret at the end, replaces the draft with it via `setDraft`. A `/` draft is left to the command menu.
- Rewind: transcript anchoring and optional checkout restoration while retaining append-only DSH history. Stop cleanup is serialized with the next same-session turn; do not remove resume state to handle cancellation.

### 3.8 Claude Code scheduler

Claude Code owns `/loop`, `ScheduleWakeup`, and `CronCreate`/`CronDelete`. While its process lives and the streaming input stays open, the CLI fires each wakeup and cron turn itself, on time (wakeup delays are clamped to 60–3600 s and aligned to a minute boundary). Such a turn begins with a `command_lifecycle` frame `{ state: 'started', wakeup_source: 'loop_wakeup' | 'schedule_wakeup', scheduled_for }`, and its result carries no user message uuid. The plugin never fires a wakeup itself while the process holding it is alive; an earlier host-timer bridge double-fired and was removed. The spawn must not set `CLAUDE_CODE_DISABLE_CRON`: `ScheduleWakeup` then reports success but never fires. Verified against Claude Code 2.1.318 through the Agent SDK in streaming-input mode.

- Fired turns: when a scheduler-fired turn starts with no DSH turn open, the supervisor asks the DSH agent for a follow-up turn and holds that process's message stream (bounded wait) until DSH opens it. The follow-up is a plugin-issued message, shown as a user message whose text is the loop prompt (`Scheduled wakeup: <reason>` for a `<<…>>` sentinel; for a cron fire, the cron's prompt when the session has exactly one cron, else `Scheduled task`); its turn attaches to the CLI's in-flight turn and sends no prompt. Plugin-issued follow-ups are matched by DSH message id, never by text, and one that arrives after its scheduled turn is gone closes empty. A user prompt that reaches DSH first takes over the scheduled turn, and the prompt is queued behind it. While a scheduled turn is being attached, permission and `AskUserQuestion` requests wait for the turn instead of being denied, and a model or effort change is deferred to the next turn.
- Process lifetime: a process holding a pending wakeup (until its due time plus 90 s) or a live non-durable session cron is exempt from the idle timeout and is evicted last under the process limit. Non-durable crons are forgotten when their process ends; Claude Code restores a session's jobs when a process resumes it, so the plugin re-reads the full job list from the Stop hook's `session_crons` at the end of every turn and treats it as authoritative. A control request that times out never discards an idle process that holds a schedule.
- Fallback: if a wakeup has not started 90 s after its due time and the process that held it is gone (evicted, crashed while idle, or replaced), the plugin restarts the loop by sending the user's original `/loop …` command as a follow-up turn (or, when none was recorded, the wakeup's own prompt if it is not a sentinel). It never sends a `<<…>>` sentinel, which means something only to the scheduler that armed it. There is no fallback after Stop (a user interrupt cancels the loop), after an outcome-unknown crash during a turn (section 6), after a session reset or rewind, or once the loop has ended without rescheduling.
- Usage limits: if a `/loop` turn fails after a `rate_limit_event` reported `status: 'rejected'` with no overage in use, and the loop did not reschedule, the plugin restarts it once, the same way, at the reported `resetsAt` plus 60 s. Limits are never inferred from assistant prose, and `allowed_warning` is not a blocking state.
- Indicator: the projection carries what the session has scheduled (`loop`: the pending wakeup and the jobs, each with its next fire time when known). A wakeup's time is exact; a job's is estimated from its cron expression plus the offset seen on its last fire. "Run now" submits the job's own prompt; "Stop loop" submits a prompt asking Claude to cancel its jobs, because the scheduler has no control request and a killed process gets its jobs back on resume.
- Dock: everything above the composer is one line of fixed height: the session's checkout, a chip with a status colour for each other checkout the session changed (the rest fold into `+N`), and the loop countdown. The line opens a panel listing the session's row, the other checkouts and the loop in full, each with its controls. The `linkedRepositories` setting chooses whether it starts closed (`auto`), starts open (`expanded`), or leaves other checkouts out (`hidden`). A next-prompt suggestion is taken with Tab or →, or with the button drawn beside the composer's controls while one is offered.
- Reconnects: a carrier's first snapshot carries the session's last probed repository, linked repositories and permission mode, so reopening the carrier never blanks the composer's git bar or mode while the probe reruns.
- Persistence: `loop-store.ts` keeps the `/loop` command, a waiting wakeup and the crons of each session on disk. After a Host restart, `restoreLoops` opens the session again, fires a wakeup at its time, and starts Claude for saved crons.

## 4. Permission Contract

`canUseTool(toolName, input, context)` performs:

1. write permission-pending sidecar activity with a stable tool-use id
2. derive a bounded human-readable reason and activity detail
3. call `ctx.approval.request({ agent, toolName, callId?, reason, signal })`
4. map `allowed-once` to `{ behavior: 'allow', updatedInput: input }`
5. map rejected/cancelled/unavailable to `{ behavior: 'deny', message }`
6. write the resulting sidecar permission activity

The native DSH access selector remains the sole write path and its `sandbox/mode` event is the sole durable source of truth. The supervisor folds that event at Query creation, before every turn or metadata operation, and before and after each approval request, mapping `read-only` to Claude `plan`, `workspace-write` to `acceptEdits`, and `danger-full-access` to `bypassPermissions`. If the user explicitly selects Full access while an approval request is open, the newest durable mode overrides the stale request being closed as rejected or cancelled. The native UI already requires explicit risk acknowledgement before Full access.

The plugin keeps `canUseTool` active for modes where Claude requests approval. `bypassPermissions` skips those SDK requests only after the user selects DSH Full access. A missing or invalid sandbox event fails safe to `plan`. This is Claude behavior mapping, not kernel confinement of the Claude subprocess.

Under `auto`, a classifier block never reaches `canUseTool`. A `PermissionDenied` hook tells Claude it may retry, and a `PreToolUse` hook forces that exact retry (same tool and input, once) to `ask`, so it reaches the DSH approval above. This stands in for the CLI's `/permissions` Recently denied retry, which DSH has no surface for.

### 4.1 User-question contract

Claude `AskUserQuestion` is an interaction, not an approval. `canUseTool` must route it before approval or Full access handling, map its bounded `questions` array to `ctx.userQuestions.ask({ questions, agent, signal })`, wait for the native DSH answer, and return an SDK allow result whose `updatedInput` preserves the original questions and adds Claude's required `answers` object keyed by question text. Multi-select values are comma-separated labels; DSH custom text replaces a single-select choice and supplements multi-select labels.

Full access never bypasses a user question. A question asked while a scheduled turn is being attached waits for that turn (3.8); otherwise missing active-turn ownership, malformed or duplicate questions, native provider failure, cancellation, and abort all fail closed with an SDK deny result. Sidecar activity records pending/completed/cancelled state and bounded question prompts. The completed row also keeps the answers (selected labels and custom text) in its summary and as `detail.answers` keyed by question text, redacted and bounded like any activity, so the transcript's `AskUserQuestion` card can show what was decided. Claude's own tool result already carries the same answers, and the sidecar is a local, owner-only file; the row exists because that result is a bounded blob whose answers come last and can be cut. Ordinary tools continue through `ctx.approval` unchanged.

## 5. Client Components

### 5.1 Conversation projection

Register one session-scoped projection source through the public Client session provider. The source opens the same-origin trusted Host NDJSON stream immediately when its first subscriber mounts and only while subscribed: the first line is a validated full snapshot and subsequent lines are validated incremental deltas (transcript text appends, activity upserts, tasks) plus slow-moving metadata and heartbeat lines. Publication to React is coalesced to at most one notification per animation frame, and per-step activity slices keep referential identity so only the streaming step re-renders. A dropped stream reconnects with a fresh snapshot after a bounded delay; the source aborts requests and timers when the session unmounts. Failures degrade to the last verified snapshot and never block the conversation.

A session with many rows is sent in parts. The snapshot holds the newest turns in full and names the first of them (`historyBefore`). The page fetches the older turns in pieces from the history route. These rules keep the page complete:

- Each published change has a count. The Host starts its counts again at each start, and when another writer changed the session. So a count is valid only with its `origin`.
- The page has a position: the last change that it applied with no change missing before it. It offers the position when it connects.
- If the Host is at that position, it answers with a `resume` line and sends no rows.
- If not, it sends a snapshot. With a trimmed snapshot it lists the older turns whose rows changed after the position (`changed`). A background Agent makes such a change when it adds rows to the turn that started it.
- The Host cannot compare counts of different origins. The page then asks for each turn from its newest one on, and the Host lists the turns with late rows.
- The page keeps a list of the turns that it must ask for, and shows the rows it has until the answer replaces them. A failed request stays on the list. The page asks again after a delay, and on each new connection. If no answer arrives in time, it asks for fewer rows.

The Host endpoint accepts trusted loopback/same-origin GET requests with a bounded encoded session id. It returns schema version, revision, activities, and tasks with non-cacheable headers. It never exposes the sidecar binding or Claude resume identity.

A lightweight `ConversationNodeDefinition` starts exactly once at each standard `turn/start` and marks that turn through updates from standard `assistant/message` events whose provider is `claude` or `claude:<upstream>`. This keeps multi-step turns replay-safe while publishing location data only for Claude-owned turns and for turns DSH cut short (`interrupted`, or `aborted` because the agent was disposed). A cut turn also carries the Claude prose DSH drew. Its tail then shows the native prose rows of the sidecar that come after the last drawn one, so an answer that a restart cut off stays readable. A cut turn with no logged Claude message shows that prose and nothing else. A second step-scoped Definition materializes one keyed `chat` node for each Claude assistant step, anchored immediately before that assistant message; its public `conversation.chat.node` renderer folds only the matching sidecar `turn` and `step` into ordered DSH `DisclosureRow` activity rows. A third Definition mounts a plugin-owned active-turn task node from `turn/start`, keeps its anchor near the latest step or assistant event, and removes it at `turn/end`; its renderer stays null until the sidecar owns tasks for that origin turn and then updates the running, completed, or failed launcher without waiting for the turn to close. The completed-only `conversation.chat.turnTail` contribution uses the same launcher after `turn/end`, so active and historical launchers never overlap. Tasks without a known origin turn are not given a detached global UI entry.

### 5.2 Activity card

The activity card is the `plugin` renderer's contribution. Its chat node is
registered unconditionally and skips every record carrying the `native` stamp,
so DSH's assistant message and reasoning are drawn once. Under `native` the
tool records are unstamped and still fold into this node's tool groups; steps
recorded before that change stamped their tools too, because the Host drew
them from mirrored `tool/call` events. The turn marker and
every other control surface this package contributes stay mounted under both
renderers because they have no native counterpart.
Compaction boundaries and non-tool activity rows (status, warning) have no
native equivalent either and remain sidecar-only under `native`.

The activity card shows:

- running/completed/error status
- thinking summary when supplied by Claude
- tool name and bounded input summary
- permission pending/allowed/denied state
- bounded result summary and error state
- subagent activity when represented in SDK messages
- tokens and cost when supplied

Do not render raw JSON by default. An expand control may show already-redacted detail. Use DSH theme tokens and existing primitive styles; no private shell modification.

### 5.3 Background tasks

The plugin draws no tasks launcher, tasks tab, or per-task Stop control of its own; whole-turn cancellation remains the native DSH composer Stop action. The Host's session-header background-job list is the one surface for Claude's detached work.

Tasks are mirrored into the Host job registry (`ctx.jobs`) under the DSH session: detached tasks from the `background_tasks_changed` level signal and every `local_agent` subagent from `task_started` (ambient tasks excluded), with kind `bash`, `subagent`, or `claude` by task type. The plugin settles on the task notification (or, after a short grace, on the task leaving the live set), publishes `task_progress` as the progress line (the CLI summary, else last tool, tool-use count, and tokens), and relays the Host's kill to the SDK `stop_task` request, declaring `perTaskStopAffordance` so a turn interrupt spares background work. Live output is read from the `<taskId>.output` path the CLI names in the backgrounding tool result's block content; when none was seen, the notification's `output_file` is drained at settlement. The preset route attaches a job controller for its agents because the Claude preset does not load `dsh-tool-jobs`; a Host without a job registry runs unchanged.

A blocking root `Bash` call can be moved to the background — the terminal's Ctrl+B for one call, the SDK `backgroundTasks(toolUseId)` request: Claude receives a "running in the background" result at once and the command joins the Host job list. The running card offers it as a control (`POST` the background-task route with `{ sessionId, toolUseId }`), and the supervisor does it on its own once a foreground `Bash` call has run for one minute (`CLAUDE_FOREGROUND_BASH_BACKGROUND_MS`); a call that was already `run_in_background` is left alone. Either move leaves a status row naming why.

The sidecar still records the task board (`tasks` snapshot): the supervisor holds a DSH turn open until that turn's detached tasks settle, and activity folding uses it to classify lifecycle rows. Each task also records the `toolUseId` of the call that dispatched it.

Claude's own task list reaches the Host's to-do dock above the composer. Claude Code turns its task tools off by default for every model newer than its legacy list (Opus 4.8+, Opus 5.x, Fable, Sonnet 5), so the spawn environment sets `CLAUDE_CODE_ENABLE_TODO_TOOLS=1`; a value the user sets still wins. The dock reads the process-wide `todos` session projection, which `dsh-tool-todo` folds from `todo/write` whole-list events, so the supervisor appends one whenever the list changes: the lead's `TodoWrite` input as given, or the board the task tools build (`TaskCreate` results name the id, `TaskUpdate` patches status and subject, `deleted` removes; any member's calls count). An unchanged list is not rewritten. The projection empties at every `turn/start`, so a list with open items is re-appended when the next turn starts. The event is presentation only and a failed append never affects the turn.

### 5.3.1 Agent Team

Claude Code's native Agent Team is rendered by the plugin in the seat the Host gives its own team roster: a `conversation.session.header.actions` entry beside the title, drawn like the Host's (`IconUsersOutlineRegular` trigger, fixed panel with member and task cards), that appears once the session has a teammate or a shared task, and a `claude-teammate` right-sidebar tab per member. The Host's experimental `agent-team` entry can only ever show the Lead for a Claude session, so host-chrome.ts hides it in any header where the plugin roster mounted. Every subagent is a member: an `in_process_teammate` task or any `Agent` call running as a `local_agent` task, named or not (the CLI (2.1.x) initializes a session team only for interactive launches, so over the SDK even a named agent runs as `local_agent`). Members are joined to the spawning call on `toolUseId` for the name, falling back to its description; only named ones are addressable through `SendMessage`. The flag (`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in the spawn environment) and `teammateMode: 'in-process'` stay set so a CLI that lifts that restriction upgrades in place. Nothing is projected server-side for it: the client derives the team from the sidecar. the shared task list is folded from `TaskCreate` results and `TaskUpdate` patches; mail is every `SendMessage` call, attributed to the member whose call it ran under, else the Lead. The teammate tab draws the member as a conversation: the Lead's brief (the spawning call's prompt) as the opening turn, then the member's own prose and tool cards in order (`forwardSubagentText` is on, and subagent text blocks are recorded as `text` activities under their `parentToolUseId`, one copy per block; the lead step's transcript skips them), then its report (the task's settlement summary). Mail appears there as the `SendMessage` tool cards it is. Teammates also register in the Host job list as `subagent`, which carries the stop control; the plugin adds no messaging or task-editing controls of its own.

### 5.4 Context meter

The plugin does not collect context usage samples and registers no
`conversation.input.right` context-meter slot. After a process's first
completed turn on a model, the supervisor probes `getContextUsage()` once to
learn that model's context window, so the model route can publish a capacity
for DSH's own meter. The probe is best-effort and must never block prompting.

Diff, plan, and teammate tabs are registered through `sidebarRightTabs` and
`sidebar.right.pane.tab`; `sidebarRight.openTabIn` opens them per session.
The Host owns fullscreen and close. Composer bars use `conversation.input.dock`,
and prompt save/refine actions use `conversation.input.left` with standard input
hooks. Host DOM bridges use local class names and data attributes, not build hashes.

### 5.5 Settings, Doctor, and updates

Add a settings section with:

- executable path
- default model alias (`default`, `opus[1m]`, `fable`, `sonnet`, `haiku`)
- idle timeout
- maximum live processes
- redacted Doctor output and rerun action
- npm release discovery and an in-place update action for uniquely identified registry installations

Bundle configuration supplies the executable and default supervisor configuration. `src/global-settings.ts` stores plugin overrides under `$DSH_HOME/plugins/dsh-claude/settings.json`: renderer, prose style, worktree prefix, maximum processes, and idle timeout. Selected Claude settings such as output style are merged into Claude's own settings file. Do not invent a credentials file. The settings menu may expose selected Claude Code user settings through one extensible global-settings registry and a trusted same-origin API. Every field requires an explicit descriptor, validation, effect scope, and bounded public metadata; the browser must never receive or write arbitrary settings JSON.

The `renderer` field selects the AI output renderer (`plugin` or `native`, see
3.4). It is stored in the plugin's own settings document, never in
`~/.claude/settings.json`, and a missing, unknown or malformed value reads back
as `native`. Its effect scope is `next-turn`: the Host applies it to the next turn
it runs, and the Client needs no copy of it because the renderer travels with
each record.

The initial global field is `outputStyle`. Read its current value from `~/.claude/settings.json`, enumerate built-in styles plus bounded names from `~/.claude/output-styles/*.md`, and update only that field while preserving all unknown settings. Selecting Default removes the override. Serialize updates, reject malformed or unlisted values, limit settings/style/request sizes, and replace the settings file atomically with user-only permissions. Never return style prompt bodies or unrelated settings. Output-style changes apply only to newly created Claude sessions.

DSH updates this plugin on its own page "Plugins". The plugin has no route that installs packages. Its settings open that page through the optional service `pluginNavigation`.

## 6. Failure and Recovery

| Failure | Required behavior |
| --- | --- |
| executable missing | Doctor and request fail with searched paths and repair instruction |
| CLI not authenticated | fail with `claude auth login` instruction; no browser auth proxy |
| initialization timeout | terminate tree; report handshake timeout |
| malformed SDK/CLI message | preserve bounded diagnostic, terminate affected process, fail turn |
| permission answer unavailable | deny action and continue Claude turn where possible |
| user cancels | call query interrupt, then terminate tree if not quiescent |
| process exits while idle | mark disconnected; resume on next prompt |
| process exits mid-turn after activity | persist a sidecar outcome-unknown error; never replay prompt automatically, and suppress the `/loop` fallback (3.8) |
| scheduled wakeup not started 90 s after its due time; holding process gone | send the user's original `/loop …` command as a follow-up turn (3.8); this restarts a loop whose last turn settled, not a replay of an ambiguous turn |
| `/loop` turn rejected by a usage limit and not rescheduled | restart the loop once at the reported `resetsAt` plus 60 s (3.8) |
| persisted Claude session missing | fail explicitly with option to start a new DSH conversation; no silent context reset |
| process limit reached | evict enough least-recently-idle entries, those holding a schedule last; if every entry is busy, wait FIFO before prompt submission until capacity changes or the user cancels; metadata reads remain best-effort and do not wait |
| plugin unload | terminate and await all owned trees; leave a Claude in a keeper to the next instance. If the Host process goes on and has no instance 60 s later (10 s after the plugin manager operation that unloaded it), end that Claude. A running plugin manager operation holds this back: an update removes the plugin before it downloads the new version |

## 7. Compatibility

- Develop against DSH `0.1.7-rc.2` (Desktop 2.0.15), which is also the runtime peer floor: 0.1.7 replaced directory-scanned presets with declared rows, renamed the shared primitive icons, and removed `sessions.open`. Client types come from the split controllers and UI packages; the unpublished `dsh-client-runtime` and `dsh-host-apiproxy` are no longer used. A 0.1.5 Host must stay on plugin 0.1.57.
- Keep peer dependency ranges broad enough for compatible rc updates but test against the installed host.
- Never import DSH internal source paths or copy `dsh-agent-loop` implementation.
- Use public agent request waterfall, LLM adapter, subprocess, approval, Web prefix route, per-agent command registry, session provider, client conversation projection, and additive input-slot APIs.
- Never depend on runtime mutation of DSH's persisted event vocabulary.
- Boot checks report missing declared client services/methods and the scoped composer CSS property. Slot failures are reported separately. These checks do not guarantee that every possible Host incompatibility fails at activation; follow the installed-source audit in `docs/upgrading-dsh-desktop.md`.

## 8. Verification and Acceptance

### 8.1 Automated

- executable resolution and version parsing
- global-settings registry validation, bounded output-style discovery, atomic merge writes, malformed input, and concurrent updates
- newest-direct-message resolution for text-only, pure-image, interleaved text/image, and multiple-image input
- attachment media/count/byte/pixel/dimension limits, verified reads, bounded errors, and cancellation
- stream mapping without duplicate text
- activity normalization, truncation, and redaction
- sidecar binding persistence, legacy-event import, and resume selection
- permission allow/deny/cancel/unavailable mapping
- process supervisor serialization, cancellation, idle eviction, process cap, crash classification, and disposal
- scheduler-fired turn attach, follow-up matching by message id, schedule eviction exemption, `/loop` fallback and its suppression cases, and usage-limit restart
- SDK message fixtures for init, partial text, tool use/result, permission, usage, success, failure, and malformed input
- command catalog projection, aliases, DSH/Client-name collision prefixing, ordinary-message delivery, and absence of Host command lifecycle events
- context-window probe after a completed turn, cached per model, never blocking the turn
- trusted projection route, Client initial stream/reconnect/cleanup/failure degradation, per-step chat-node ordering, active task-node lifecycle, and completed turn-tail handoff
- Desktop cold-load of a newly produced session with no `claude-code/*` events
- typecheck Host and Client builds
- bundle build and package contents check

### 8.2 Local integration

- link-install into the current DSH profile
- verify existing native preset session still works
- create a Claude preset session
- run text-only, pure-image, interleaved text/image, and multiple-image prompts
- reject one unreadable or over-limit image without starting a Claude turn or exposing attachment data
- run a file-edit prompt and approve once in DSH
- deny a Bash prompt and confirm Claude receives the denial
- cancel a running prompt and confirm no orphan process
- refresh the page and continue the same live session
- restart DSH and resume the persisted Claude session
- idle-evict and resume
- run `/loop` and confirm each wakeup fires once and appears as its own DSH turn while the composer is idle
- type `/` and verify Claude Skills/Commands are discoverable with DSH collisions prefixed
- execute one Claude Skill and confirm it runs as an ordinary DSH turn with activity and approval behavior intact, with no command status row under the preceding response
- run Doctor with the actual resolved local executable; do not assume a macOS path

### 8.3 Completion evidence

The plugin is complete only when automated checks pass and the local linked profile demonstrates native/Claude coexistence, streaming, approval, cancellation, and resume without leaked processes or credentials.

## 9. Retirement / Future Work

Future work may:

- replace the LLM-seam bridge with a keyed DSH AgentFactory if DSH adds that public contract
- add explicit runtime state roots to DSH sandbox policy and enable kernel confinement
- complete and record platform-specific smoke coverage, including Linux and Windows
- continue publishing validated releases; the package is already distributed through npm

No compatibility fallback should copy the native DSH agent loop or silently downgrade Claude sessions to the native model route.
