import { describe, expect, it } from 'vitest'
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk'
import { normalizeSdkMessage } from '../src/sdk-messages.ts'

const sdk = (value: unknown) => value as SDKMessage

describe('Claude SDK message normalization', () => {
  it('gives a settled task the output path as its detail, not the raw notification', () => {
    const [record] = normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'task_notification',
      task_id: 'bvnd3ovwz',
      tool_use_id: 'toolu_1',
      status: 'completed',
      output_file: '/tmp/tasks/bvnd3ovwz.output',
      summary: 'Monitor "check" stream ended',
      session_id: 'session-1',
      uuid: 'u-1',
    }))
    expect(record).toMatchObject({ kind: 'subagent', phase: 'completed', title: 'Monitor "check" stream ended', detail: '/tmp/tasks/bvnd3ovwz.output' })
    const [bare] = normalizeSdkMessage(sdk({ type: 'system', subtype: 'task_notification', task_id: 't', status: 'completed', session_id: 's', uuid: 'u' }))
    expect(bare).not.toHaveProperty('detail')
  })


  it('normalizes initialization without authentication material', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'init',
      session_id: 'session-1',
      claude_code_version: '2.1.233',
      cwd: '/workspace',
      apiKeySource: 'user',
    }))).toEqual([{ kind: 'init', sessionId: 'session-1', cliVersion: '2.1.233', cwd: '/workspace', namesPrompts: false }])
  })

  it('reads the concrete model that a turn runs on', () => {
    const system = { type: 'system', subtype: 'init', session_id: 'session-1', claude_code_version: '2.1.354', cwd: '/workspace' }
    expect(normalizeSdkMessage(sdk({ ...system, model: 'claude-test-2' }))[0]).toMatchObject({ kind: 'init', model: 'claude-test-2' })
    expect(normalizeSdkMessage(sdk(system))[0]).not.toHaveProperty('model')
  })

  it('reads whether the CLI names the prompt each result answers, and when a prompt has ended', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'init',
      session_id: 'session-1',
      claude_code_version: '2.1.325',
      cwd: '/workspace',
      capabilities: ['interrupt_receipt_v1', 'msg_lifecycle_v1'],
    }))).toEqual([{ kind: 'init', sessionId: 'session-1', cliVersion: '2.1.325', cwd: '/workspace', namesPrompts: true }])
    expect(normalizeSdkMessage(sdk({ type: 'command_lifecycle', command_uuid: 'prompt-1', state: 'completed' })))
      .toEqual([{ kind: 'command-ended', commandUuid: 'prompt-1' }])
    expect(normalizeSdkMessage(sdk({ type: 'command_lifecycle', command_uuid: 'prompt-1', state: 'queued' })))
      .toEqual([{ kind: 'progress', subtype: 'command_lifecycle' }])
    // A start with no wakeup source: a sent prompt, or a turn the CLI began itself.
    expect(normalizeSdkMessage(sdk({ type: 'command_lifecycle', command_uuid: 'prompt-1', state: 'started' })))
      .toEqual([{ kind: 'command-started', commandUuid: 'prompt-1' }])
  })

  it('reads who asked for a turn no prompt asked for', () => {
    const [normalized] = normalizeSdkMessage(sdk({
      type: 'result',
      subtype: 'success',
      is_error: false,
      session_id: 'session-1',
      result: 'received',
      usage: { input_tokens: 1, output_tokens: 1 },
      origin: { kind: 'peer', from: 'uds:/tmp/cc-socks/1.sock' },
    }))
    expect(normalized).toMatchObject({ kind: 'result', success: true, origin: 'peer' })
  })

  it('normalizes partial visible text', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hello' } },
    }))).toEqual([{ kind: 'text-delta', text: 'hello' }])
  })

  it('normalizes assistant tool use and completed thinking', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [
        { type: 'thinking', thinking: 'considering' },
        { type: 'tool_use', id: 'tool-1', name: 'Read', input: { file_path: 'a.txt' } },
      ] },
    }))).toEqual([
      { kind: 'thinking', text: 'considering', phase: 'completed' },
      { kind: 'tool-call', toolUseId: 'tool-1', toolName: 'Read', input: { file_path: 'a.txt' } },
    ])
  })

  it('normalizes structured tool results', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'user',
      parent_tool_use_id: null,
      tool_use_result: { content: 'file contents' },
      message: { content: [{ type: 'tool_result', tool_use_id: 'tool-1', content: 'file contents' }] },
    }))).toEqual([{ kind: 'tool-result', toolUseId: 'tool-1', output: { content: 'file contents' }, content: 'file contents', isError: false }])
  })

  it('ignores replayed and string-content user messages instead of failing the protocol', () => {
    // CLI ≥ 2.1.238 replays prior user messages on resume, including
    // local-command output echoes whose content is a plain string.
    expect(normalizeSdkMessage(sdk({
      type: 'user',
      isReplay: true,
      parent_tool_use_id: null,
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tool-1', content: 'old' }] },
    }))).toEqual([])
    expect(normalizeSdkMessage(sdk({
      type: 'user',
      parent_tool_use_id: null,
      message: { role: 'user', content: '<local-command-stdout>Set model to fable</local-command-stdout>' },
    }))).toEqual([])
    expect(normalizeSdkMessage(sdk({
      type: 'user',
      parent_tool_use_id: null,
      message: { role: 'user' },
    }))).toEqual([{ kind: 'protocol-error', title: 'Malformed Claude user message', detail: expect.anything() }])
  })

  it('normalizes the per-call prompt accounting an assistant message carries', () => {
    // This is the sample DSH's context meter divides by the context window.
    // The result message's usage sums every call the turn made and must never
    // stand in for it.
    expect(normalizeSdkMessage(sdk({
      type: 'assistant',
      parent_tool_use_id: null,
      message: {
        content: [{ type: 'text', text: 'hi' }],
        usage: { input_tokens: 12, output_tokens: 30, cache_read_input_tokens: 155_000, cache_creation_input_tokens: 400 },
      },
    }))).toEqual([
      { kind: 'assistant-text', text: 'hi' },
      {
        kind: 'request-usage',
        usage: { inputTokens: 12, outputTokens: 30, cacheReadTokens: 155_000, cacheCreationTokens: 400 },
      },
    ])
  })

  it('keeps a subagent call out of the main conversation prompt sample', () => {
    // A subagent bills against its own context; adopting its prompt size would
    // make the meter read whichever subagent happened to answer last.
    expect(normalizeSdkMessage(sdk({
      type: 'assistant',
      parent_tool_use_id: 'task-1',
      message: { content: [], usage: { input_tokens: 3, output_tokens: 1 } },
    }))).toEqual([{
      kind: 'request-usage',
      usage: { inputTokens: 3, outputTokens: 1 },
      parentToolUseId: 'task-1',
    }])
  })

  it("reads a request's own prompt size from the partial stream's message_delta", () => {
    // The assistant message on this CLI carries placeholder zeros; the
    // message_delta frame is where one request's real usage survives.
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: {
        type: 'message_delta',
        delta: { stop_reason: 'end_turn' },
        usage: { input_tokens: 5, output_tokens: 40, cache_read_input_tokens: 180_000, cache_creation_input_tokens: 1_200 },
      },
    }))).toEqual([{
      kind: 'request-usage',
      usage: { inputTokens: 5, outputTokens: 40, cacheReadTokens: 180_000, cacheCreationTokens: 1_200 },
    }, { kind: 'request-timing', phase: 'end', outputTokens: 40 }])
  })

  it("marks a request's start and each content block's start for its output clock", () => {
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'message_start', message: {} },
    }))).toEqual([{ kind: 'request-timing', phase: 'start' }])
    // The size of the prompt is known here, before the calls of the answer.
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'message_start', message: { usage: { input_tokens: 5, output_tokens: 1, cache_read_input_tokens: 90 } } },
    }))).toEqual([
      { kind: 'request-usage', usage: { inputTokens: 5, outputTokens: 1, cacheReadTokens: 90 } },
      { kind: 'request-timing', phase: 'start' },
    ])
    // Thinking whose text is not shown still starts a block: its time counts.
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      parent_tool_use_id: null,
      event: { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } },
    }))).toEqual([{ kind: 'request-timing', phase: 'token', blockType: 'thinking' }])
  })

  it('tags a subagent message_delta and ignores one without usage', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      parent_tool_use_id: 'task-1',
      event: { type: 'message_delta', usage: { input_tokens: 3, output_tokens: 1 } },
    }))).toEqual([
      { kind: 'request-usage', usage: { inputTokens: 3, outputTokens: 1 }, parentToolUseId: 'task-1' },
      { kind: 'request-timing', phase: 'end', outputTokens: 1, parentToolUseId: 'task-1' },
    ])
    expect(normalizeSdkMessage(sdk({
      type: 'stream_event',
      event: { type: 'message_delta', delta: { stop_reason: 'end_turn' } },
    }))).toEqual([{ kind: 'request-timing', phase: 'end' }])
  })

  it('reports no prompt sample when an assistant message carries no usage', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'assistant',
      parent_tool_use_id: null,
      message: { content: [{ type: 'text', text: 'hi' }] },
    }))).toEqual([{ kind: 'assistant-text', text: 'hi' }])
  })

  it('normalizes the compaction boundary that /compact leaves behind', () => {
    // `/compact` runs no model turn and its `Compacted` echo is a block-less
    // user message, so this boundary is the only trace the conversation was
    // rewritten. Falling through to the generic 'status' fallback would make a
    // compacted conversation render nothing at all.
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'compact_boundary',
      session_id: 'session-1',
      compact_metadata: { trigger: 'manual', pre_tokens: 128_000, post_tokens: 32_000, duration_ms: 4_200 },
    }))).toEqual([{ kind: 'compaction', trigger: 'manual', preTokens: 128_000, postTokens: 32_000, durationMs: 4_200 }])
  })

  it('keeps the compaction boundary usable when the CLI reports no metadata', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'compact_boundary',
      session_id: 'session-1',
    }))).toEqual([{ kind: 'compaction' }])
    // An unrecognized trigger is dropped rather than guessed: the divider says
    // a compaction happened without claiming who asked for it.
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'compact_boundary',
      session_id: 'session-1',
      compact_metadata: { trigger: 'scheduled', pre_tokens: 'lots' },
    }))).toEqual([{ kind: 'compaction' }])
  })

  it('consumes thinking-token telemetry as progress instead of activity', () => {
    // The SDK documents this frame as "approximate progress for spinners/pills,
    // not the authoritative billed output_tokens", and the CLI emits one per
    // estimated chunk: a single extended-thinking step produces tens of
    // thousands. The transcript draws none of them, so the durable activity log
    // must not store them — each stored row costs a full sidecar rewrite.
    expect(normalizeSdkMessage(sdk({
      type: 'system',
      subtype: 'thinking_tokens',
      estimated_tokens: 128,
      estimated_tokens_delta: 2,
      uuid: 'uuid-1',
      session_id: 'session-1',
    }))).toEqual([{ kind: 'progress', subtype: 'thinking_tokens' }])
  })

  it('consumes tool-progress heartbeats as progress instead of activity', () => {
    // The CLI emits one of these while a tool runs. Like the thinking-token
    // frames they are telemetry no row renders, and the unknown-type fallback
    // used to store every heartbeat as a warning.
    expect(normalizeSdkMessage(sdk({
      type: 'tool_progress',
      tool_use_id: 'tool-1',
      tool_name: 'Bash',
      parent_tool_use_id: null,
      elapsed_time_seconds: 12,
      uuid: 'uuid-2',
      session_id: 'session-1',
    }))).toEqual([{ kind: 'progress', subtype: 'tool_progress' }])
  })

  it('treats command lifecycle transitions as telemetry, not unknown messages', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'command_lifecycle',
      command_uuid: 'command-1',
      state: 'queued',
      uuid: 'uuid-3',
      session_id: 'session-1',
    }))).toEqual([{ kind: 'progress', subtype: 'command_lifecycle' }])
  })

  it('normalizes successful result usage', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'result',
      subtype: 'success',
      session_id: 'session-1',
      result: 'done',
      total_cost_usd: 0.012,
      usage: {
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 2,
        cache_creation_input_tokens: 1,
      },
    }))).toEqual([{
      kind: 'result',
      success: true,
      text: 'done',
      usage: { inputTokens: 10, outputTokens: 5, cacheReadTokens: 2, cacheCreationTokens: 1, cumulativeCostUsd: 0.012 },
      sessionId: 'session-1',
    }])
  })

  it('classifies an is_error success-subtype result as failure', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'result',
      subtype: 'success',
      is_error: true,
      terminal_reason: 'api_error',
      session_id: 'session-1',
      result: 'API Error: 500 Internal Server Error',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
    }))).toEqual([{
      kind: 'result',
      success: false,
      terminalReason: 'api_error',
      failureDetail: 'API Error: 500 Internal Server Error',
      usage: { inputTokens: 1, outputTokens: 1, cumulativeCostUsd: 0 },
      sessionId: 'session-1',
    }])
  })

  it('treats aborted_streaming terminal reasons as non-error', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'result',
      subtype: 'success',
      is_error: false,
      terminal_reason: 'aborted_streaming',
      session_id: 'session-1',
      result: 'partial',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
    }))).toMatchObject([{ kind: 'result', success: true, terminalReason: 'aborted_streaming' }])
  })

  it('normalizes result permission denials for dedup', () => {
    expect(normalizeSdkMessage(sdk({
      type: 'result',
      subtype: 'success',
      session_id: 'session-1',
      result: 'done',
      total_cost_usd: 0,
      usage: { input_tokens: 1, output_tokens: 1 },
      permission_denials: [
        { tool_name: 'Bash', tool_use_id: 'tool-1', tool_input: { command: 'x' } },
        { tool_name: 'Edit', tool_use_id: 'tool-2', tool_input: {} },
      ],
    }))).toMatchObject([{
      kind: 'result',
      permissionDenials: [
        { toolName: 'Bash', toolUseId: 'tool-1' },
        { toolName: 'Edit', toolUseId: 'tool-2' },
      ],
    }])
  })

  it('reads the next-prompt suggestion and drops an empty one', () => {
    expect(normalizeSdkMessage({ type: 'prompt_suggestion', suggestion: ' run the tests ', uuid: 'u', session_id: 's' } as never)).toEqual([{ kind: 'prompt-suggestion', text: 'run the tests' }])
    expect(normalizeSdkMessage({ type: 'prompt_suggestion', suggestion: '  ', uuid: 'u', session_id: 's' } as never)).toEqual([])
  })

  it('keeps a progress status line out of the task description', () => {
    const [progress] = normalizeSdkMessage({ type: 'system', subtype: 'task_progress', task_id: 't1', description: 'Running Read seedableStatus' })
    expect(progress).toMatchObject({ kind: 'subagent', title: 'Running Read seedableStatus' })
    expect(progress).not.toHaveProperty('description')
  })

  it('reads a Workflow run: its name on start, its progress list on progress and notification', () => {
    const progressList = [
      { type: 'workflow_phase', index: 1, title: 'Review' },
      { type: 'workflow_phase', index: 2, title: 'Verify' },
      { type: 'workflow_agent', index: 1, label: 'review:fix', phaseIndex: 1, phaseTitle: 'Review', agentId: 'a1', model: 'claude-fable-5-2', state: 'done', startedAt: 1, attempt: 1, lastToolName: 'StructuredOutput', promptPreview: 'long prompt', tokens: 900, toolCalls: 7 },
      { type: 'workflow_agent', index: 2, label: 'verify:135', phaseIndex: 2, phaseTitle: 'Verify', agentId: 'a2', model: 'auto/claude-opus-5-5', state: 'running', startedAt: 2, attempt: 1, lastToolName: 'Read', promptPreview: 'long prompt' },
    ]
    const [started] = normalizeSdkMessage({ type: 'system', subtype: 'task_started', task_id: 'w1', tool_use_id: 'call-1', task_type: 'local_workflow', workflow_name: 'keeper-fix-rereview', description: 'review' } as never)
    expect(started).toMatchObject({ kind: 'subagent', workflowName: 'keeper-fix-rereview', taskType: 'local_workflow' })
    const [progress] = normalizeSdkMessage({ type: 'system', subtype: 'task_progress', task_id: 'w1', tool_use_id: 'call-1', workflow_progress: progressList } as never)
    expect(progress).toMatchObject({ workflow: {
      phases: [{ index: 1, title: 'Review' }, { index: 2, title: 'Verify' }],
      agents: [
        { index: 1, label: 'review:fix', phaseIndex: 1, state: 'done', model: 'claude-fable-5-2', lastToolName: 'StructuredOutput', tokens: 900, toolCalls: 7 },
        { index: 2, label: 'verify:135', phaseIndex: 2, state: 'running', model: 'auto/claude-opus-5-5', lastToolName: 'Read' },
      ],
    } })
    // The prompt preview is not kept.
    expect(JSON.stringify((progress as { workflow?: unknown }).workflow)).not.toContain('long prompt')
    const [notification] = normalizeSdkMessage({ type: 'system', subtype: 'task_notification', task_id: 'w1', status: 'completed', output_file: '/x', workflow_progress: progressList } as never)
    expect((notification as { workflow?: { agents: unknown[] } }).workflow?.agents).toHaveLength(2)
    const [plain] = normalizeSdkMessage({ type: 'system', subtype: 'task_progress', task_id: 'w1' } as never)
    expect(plain).not.toHaveProperty('workflow')
  })

  it('preserves unknown message types as bounded-normalization inputs', () => {
    expect(normalizeSdkMessage(sdk({ type: 'future_message', value: 1 }))).toEqual([{
      kind: 'unknown',
      type: 'future_message',
      title: 'Unknown Claude SDK message: future_message',
      detail: { type: 'future_message', value: 1 },
    }])
  })

  it('keeps every rate limit update audit-only while titling blocking states distinctly', () => {
    const healthy = normalizeSdkMessage(sdk({
      type: 'rate_limit_event',
      rate_limit_info: { status: 'allowed', resetsAt: 1787042400, rateLimitType: 'five_hour', isUsingOverage: false },
    }))
    expect(healthy).toMatchObject([{ kind: 'status', title: 'Claude rate limit status changed' }])
    const warning = normalizeSdkMessage(sdk({
      type: 'rate_limit_event',
      rate_limit_info: { status: 'allowed_warning', resetsAt: 1787042400, rateLimitType: 'seven_day', utilization: 0.96 },
    }))
    expect(warning).toMatchObject([{ kind: 'status', title: 'Claude rate limit status changed' }])
    const blocked = normalizeSdkMessage(sdk({
      type: 'rate_limit_event',
      rate_limit_info: { status: 'blocked', rateLimitType: 'five_hour' },
    }))
    expect(blocked).toMatchObject([{ kind: 'status', title: 'Claude rate limit is blocking requests' }])
  })
})

describe('Stop hook feedback', () => {
  const refusal = (feedback: string) => normalizeSdkMessage({
    type: 'user', message: { role: 'user', content: [{ type: 'text', text: `Stop hook feedback:\n${feedback}` }] },
  } as unknown as SDKMessage)

  // Only the hook's replace-reply mark replaces the refused reply; any other
  // feedback adds to it (session 7e3af452, 2026-12-18: a supplement request
  // lost the answer). The wording is never read: guesses failed both ways.
  const MODAL = 'The final reply uses modal or degree words: 很. language-standard core rules 5 and 6: write 必须 / 建议 / 可以 (must / can / will), "预计" or "推断" for a guess, and a number in place of 很 / 非常 / 尽快 / very. Rewrite the same reply without them.'

  it.each([
    `${MODAL}\n[dsh-claude replace-reply]`,
    'Rewrite the same reply in Chinese.\r\n[dsh-claude replace-reply]\r\n',
    '  [dsh-claude replace-reply]  \nRewrite the reply.',
  ])('replaces the reply on the mark: %j', feedback => {
    expect(refusal(feedback)).toEqual([{ kind: 'stop-refused', rewrite: true }])
  })

  it.each([
    MODAL,
    'Rewrite the same reply in Chinese.',
    'Progress notes were in English. Write any later notes in Chinese.',
    '不重写回复，只补充一句。',
    'Rewrite the failing test and run the suite again.',
    'Do not print [dsh-claude replace-reply] in the reply.',
    '[dsh-claude replace-reply] is not needed.',
    '[all tests pass]: two still fail',
  ])('keeps the reply without the mark: %j', feedback => {
    expect(refusal(feedback)).toEqual([{ kind: 'stop-refused', rewrite: false }])
  })
})
