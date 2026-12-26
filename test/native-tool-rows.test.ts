import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NativeToolRows, hostLogLoader, hostToolName, probeNativeToolRows, probeWithLoader, sampleLog, type HostLogLoader } from '../src/native-tool-rows.ts'

/** A session that keeps what it is given, numbering rows like the Host does. */
function recordingSession(failAt?: number) {
  const rows: { type: string; data: Record<string, unknown>; opts?: Record<string, unknown>; seq: number }[] = []
  return {
    rows,
    append(inputs: readonly (readonly unknown[])[]) {
      if (failAt !== undefined && rows.length >= failAt) throw new Error('append refused')
      return inputs.map(input => {
        const [type, data, opts] = input as [string, Record<string, unknown>, Record<string, unknown> | undefined]
        const seq = rows.length
        rows.push({ type, data, ...(opts === undefined ? {} : { opts }), seq })
        return { seq }
      })
    },
  }
}

const cursor = () => ({ turn: 3, step: 1 })
const source = { provider: 'claude', model: 'opus' }

describe('native tool rows', () => {
  const argumentsOf = (toolName: string, input: unknown): Record<string, unknown> => {
    const session = recordingSession()
    new NativeToolRows(session, cursor, source).call('toolu_1', toolName, input)
    return JSON.parse(session.rows.find(row => row.type === 'tool/call')?.data.arguments as string) as Record<string, unknown>
  }

  it('gives the card each line of a long file and each item of a long list', () => {
    const content = Array.from({ length: 300 }, (_, index) => `const line${index} = ${index} // text`).join('\n')
    expect(argumentsOf('Write', { file_path: '/w/a.ts', content })).toEqual({ file_path: '/w/a.ts', content })
    const todos = Array.from({ length: 55 }, (_, index) => ({ content: `item ${index}`, status: 'pending', activeForm: 'x' }))
    expect(argumentsOf('TodoWrite', { todos })).toEqual({ todos })
  })

  it('redacts a secret wherever it stands in long arguments', () => {
    const content = `${'x = 1\n'.repeat(2_000)}token=raw-secret\n`
    const written = JSON.stringify(argumentsOf('Write', { file_path: '/w/a.ts', content, env: { KEY: 'raw-value' } }))
    expect(written.length).toBeGreaterThan(12_000)
    expect(written).not.toContain('raw-secret')
    expect(written).not.toContain('raw-value')
  })

  it('says that an input is too large, and never shows a part of it', () => {
    // Each newline takes two characters in the row, so a cut would fit again.
    expect(argumentsOf('Write', { file_path: '/w/a.ts', content: 'line\n'.repeat(60_000) })).toEqual({ note: 'input too large to show' })
  })

  it('puts the size of the newest request on the announcement', () => {
    const session = recordingSession()
    let usage: { inputTokens: number; outputTokens: number } | undefined
    const rows = new NativeToolRows(session, cursor, source, undefined, undefined, () => usage)
    rows.call('toolu_1', 'Bash', { command: 'ls' })
    usage = { inputTokens: 7, outputTokens: 0 }
    rows.call('toolu_2', 'Bash', { command: 'ls' }, [{ type: 'text', text: 'Again.' }])
    expect(session.rows.filter(row => row.type === 'assistant/message').map(row => row.data.usage)).toEqual([undefined, undefined, usage])
    expect('usage' in session.rows[0]!.data).toBe(false)
  })

  it('announces each call in its own assistant message before the tool/call row', () => {
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    expect(rows.call('toolu_1', 'Bash', { command: 'ls' })).toBe(true)
    const [announce, call] = session.rows
    expect(announce?.type).toBe('assistant/message')
    expect(announce?.opts).toEqual({ surfaceOp: 'append' })
    const message = announce?.data.message as { content: { type: string; id: string; name: string; arguments: string }[] }
    expect(message.content).toEqual([{ type: 'tool-call', id: 'toolu_1', name: 'bash', arguments: '{"command":"ls"}' }])
    expect(announce?.data.stream).toEqual([])
    expect(call).toMatchObject({ type: 'tool/call', data: { turn: 3, step: 1, callId: 'toolu_1', name: 'bash', arguments: '{"command":"ls"}' } })
  })

  it('writes nothing more once DSH closed the turn, not even settling results', () => {
    // 2026-12-10: rows written after DSH ended the turn named a closed turn,
    // and the session's log failed to load until they were cut.
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    rows.call('toolu_1', 'Bash', { command: 'ls' })
    const before = session.rows.length
    rows.detach()
    expect(rows.writing).toBe(false)
    expect(rows.call('toolu_2', 'Read', { file_path: '/a' })).toBe(false)
    expect(rows.result('toolu_1', 'late', false)).toBe(false)
    rows.settle('turn over')
    expect(session.rows).toHaveLength(before)
  })

  it('answers a call with a tool/result that cites the call row', () => {
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    rows.call('toolu_1', 'Read', { file_path: '/a' })
    expect(rows.result('toolu_1', 'file text', false)).toBe(true)
    const result = session.rows[2]
    expect(result?.type).toBe('tool/result')
    expect(result?.opts).toEqual({ surfaceOp: 'append', sourceEventSeqs: [1] })
    expect(result?.data.message).toMatchObject({ role: 'tool', toolCallId: 'toolu_1', isError: false, content: [{ type: 'text', text: 'file text' }] })
    expect(rows.result('toolu_1', 'again', false)).toBe(false)
  })

  it('writes the text of a tool_result block list', () => {
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    rows.call('toolu_1', 'Read', { file_path: '/a' })
    rows.result('toolu_1', [{ type: 'text', text: '1\tline one' }, { type: 'text', text: '2\tline two' }], false)
    expect(session.rows[2]?.data.message).toMatchObject({ content: [{ type: 'text', text: '1\tline one\n2\tline two' }] })
  })

  it('settles every open call as a failure', () => {
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    rows.call('toolu_1', 'Bash', { command: 'sleep 9' })
    rows.call('toolu_2', 'Grep', { pattern: 'x' })
    rows.result('toolu_1', 'done', false)
    rows.settle('Cancelled with the turn')
    const results = session.rows.filter(row => row.type === 'tool/result')
    expect(results.map(row => (row.data.message as { toolCallId: string; isError: boolean }))).toMatchObject([
      { toolCallId: 'toolu_1', isError: false },
      { toolCallId: 'toolu_2', isError: true },
    ])
    expect(rows.has('toolu_2')).toBe(false)
  })

  it('stops writing after a failed write and leaves the rest to the caller', () => {
    const session = recordingSession(0)
    const rows = new NativeToolRows(session, cursor, source)
    expect(rows.call('toolu_1', 'Bash', {})).toBe(false)
    expect(rows.writing).toBe(false)
    expect(rows.call('toolu_2', 'Bash', {})).toBe(false)
  })

  // The web client holds the marked rows back until a reload; a plugin
  // record per block, written just before the batch, draws them live.
  it('writes a prose record per block just before the batch, pointing at the call', () => {
    const session = recordingSession()
    const records: Array<{ type: string; data: Record<string, unknown>; seq: number }> = []
    const writer = (type: string, data: object) => {
      const [written] = session.append([['plugin:record', data]])
      records.push({ type, data: data as Record<string, unknown>, seq: written!.seq })
      return written!.seq
    }
    const rows = new NativeToolRows(session, cursor, source, writer)
    rows.call('toolu_1', 'Bash', { command: 'ls' }, [{ type: 'reasoning', text: 'Need a listing.' }, { type: 'text', text: 'Listing first.' }])
    const call = session.rows.find(row => row.type === 'tool/call')!
    expect(records.map(record => record.type)).toEqual(['plugin:dsh-claude/prose', 'plugin:dsh-claude/prose'])
    expect(records.map(record => record.seq + (record.data.toCall as number))).toEqual([call.seq, call.seq])
    expect(records.map(record => [record.data.kind, record.data.text, record.data.at, record.data.of])).toEqual([['reasoning', 'Need a listing.', 0, 2], ['text', 'Listing first.', 1, 2]])
    const marks = session.rows.filter(row => row.type === 'assistant/message')
      .map(row => (row.data.message as { source: Record<string, unknown> }).source.dshClaudeProse)
    expect(marks).toEqual([{ at: 0, of: 2, record: true }, { at: 1, of: 2, record: true }, undefined])
  })

  it('lets the rows draw themselves once a record is refused', () => {
    const session = recordingSession()
    let calls = 0
    const rows = new NativeToolRows(session, cursor, source, () => { calls += 1; throw new Error('not a store session') })
    rows.call('toolu_1', 'Bash', {}, [{ type: 'text', text: 'one' }])
    rows.call('toolu_2', 'Bash', {}, [{ type: 'text', text: 'two' }])
    expect(calls).toBe(1)
    const marks = session.rows.filter(row => row.type === 'assistant/message' && (row.data.message as { content: { type: string }[] }).content[0]?.type === 'text')
      .map(row => (row.data.message as { source: Record<string, unknown> }).source.dshClaudeProse)
    expect(marks).toEqual([{ at: 0, of: 1 }, { at: 0, of: 1 }])
    expect(rows.writing).toBe(true)
  })

  it('places a plugin-drawn call with a call record, its prose records pointing at it', () => {
    const session = recordingSession()
    const records: Array<{ type: string; data: Record<string, unknown>; seq: number }> = []
    const writer = (type: string, data: object) => {
      const [written] = session.append([['plugin:record', data]])
      records.push({ type, data: data as Record<string, unknown>, seq: written!.seq })
      return written!.seq
    }
    const rows = new NativeToolRows(session, cursor, source, writer)
    expect(rows.anchor('toolu_a', 'Agent', [{ type: 'text', text: 'Sending a scout.' }, { type: 'text', text: ' ' }])).toBe('anchored')
    const call = records.find(record => record.type === 'plugin:dsh-claude/call')!
    expect(call.data).toEqual({ turn: 3, step: 1, toolUseId: 'toolu_a' })
    const prose = records.filter(record => record.type === 'plugin:dsh-claude/prose')
    expect(prose.map(record => record.seq + (record.data.toCall as number))).toEqual([call.seq])
    expect(session.rows.filter(row => row.type === 'tool/call')).toEqual([])
    // Placed once; the Host draws no card for it, so drew() stays false.
    expect(rows.anchor('toolu_a', 'Agent')).toBe('none')
    expect(rows.drew('toolu_a')).toBe(false)
    expect(rows.anchor('toolu_b', 'Bash')).toBe('none')
  })

  it('places a plugin-drawn row with a record by its ordinal', () => {
    const records: Array<{ type: string; data: object }> = []
    const rows = new NativeToolRows(recordingSession(), cursor, source, (type, data) => { records.push({ type, data }); return records.length })
    expect(rows.anchorRow(7)).toBe(true)
    expect(records).toEqual([{ type: 'plugin:dsh-claude/call', data: { turn: 3, step: 1, ordinal: 7 } }])
    expect(new NativeToolRows(recordingSession(), cursor, source).anchorRow(7)).toBe(false)
  })

  it('settles prose with no call after it as records pointing past its rows', () => {
    const session = recordingSession()
    const records: Array<{ type: string; data: Record<string, unknown>; seq: number }> = []
    const writer = (type: string, data: object) => {
      const [written] = session.append([['plugin:record', data]])
      records.push({ type, data: data as Record<string, unknown>, seq: written!.seq })
      return written!.seq
    }
    const rows = new NativeToolRows(session, cursor, source, writer)
    expect(rows.settleProse([{ type: 'text', text: 'Report.' }, { type: 'text', text: 'More.' }])).toBe(true)
    const last = session.rows.at(-1)!
    expect(last.type).toBe('assistant/message')
    // Each record anchors just before the seq after the last marked row.
    expect(records.map(record => record.seq + (record.data.toCall as number))).toEqual([last.seq + 1, last.seq + 1])
    expect(new NativeToolRows(recordingSession(), cursor, source).settleProse([{ type: 'text', text: 'x' }])).toBe(false)
  })

  it('leaves a plugin-drawn call in the step group without a record writer', () => {
    const rows = new NativeToolRows(recordingSession(), cursor, source)
    expect(rows.anchor('toolu_a', 'Workflow', [{ type: 'text', text: 'x' }])).toBe('none')
  })

  it('reports drawn prose when the call record is refused, so the prose is not sent again', () => {
    const session = recordingSession()
    const writer = (type: string, data: object) => {
      if (type === 'plugin:dsh-claude/call') throw new Error('refused')
      return session.append([['plugin:record', data]])[0]!.seq
    }
    const rows = new NativeToolRows(session, cursor, source, writer)
    expect(rows.anchor('toolu_a', 'Agent', [{ type: 'text', text: 'Sending a scout.' }])).toBe('prose')
    expect(rows.anchor('toolu_b', 'Agent', [])).toBe('none')
  })

  it('gives the Host question card the same stable ids as the answer panel', () => {
    const input = { questions: [{ question: 'Which files?', multiSelect: true, options: [{ label: 'Logs' }] }] }
    expect(hostToolName('AskUserQuestion')).toBe('ask_user_question')
    expect(argumentsOf('AskUserQuestion', input)).toEqual({
      questions: [{ id: 'toolu_1:0', question: 'Which files?', multi_select: true, options: [{ label: 'Logs' }] }],
    })
  })

  it('leaves Task, Agent and Workflow to the plugin', () => {
    const session = recordingSession()
    const rows = new NativeToolRows(session, cursor, source)
    for (const name of ['Task', 'Agent', 'Workflow']) {
      expect(rows.call(`toolu_${name}`, name, {})).toBe(false)
      expect(rows.draws(name)).toBe(false)
    }
    expect(session.rows).toEqual([])
    expect(rows.draws('Bash')).toBe(true)
  })

  it('uses the job output card only for the DSH bridge and leaves incompatible tools alone', () => {
    expect(hostToolName('mcp__dsh__job_output', true)).toBe('job_output')
    expect(hostToolName('mcp__dsh__job_output', false)).toBe('mcp__dsh__job_output')
    for (const name of ['TaskCreate', 'TaskUpdate', 'TaskGet', 'TaskList', 'TaskStop', 'ToolSearch', 'Skill', 'SendMessage', 'mcp__other__job_output']) {
      expect(hostToolName(name, true)).toBe(name)
    }
  })

  it('maps Claude tools to the Host card names and keeps unknown names', () => {
    expect(hostToolName('Bash')).toBe('bash')
    expect(hostToolName('MultiEdit')).toBe('edit')
    expect(hostToolName('mcp__x__y')).toBe('mcp__x__y')
    expect(hostToolName('constructor')).toBe('constructor')
  })

  it('reports a loader that refuses the sample log', () => {
    const loader: HostLogLoader = {
      currentVersion: 4,
      createRestore: () => ({ decodeRow: () => undefined, finish: () => ({}) }),
      admitRow: () => undefined,
      assertRelationships: () => { throw new Error('has no advertised tool lifecycle') },
    }
    expect(probeWithLoader(loader)).toEqual({ ok: false, reason: 'has no advertised tool lifecycle' })
  })

  // The regression check for issue #57: the rows must load in the Host that
  // is installed on this machine. Skipped where no Host is installed.
  const hostEntry = '/usr/lib/node_modules/@deepseek-ai/dsh/lib/bin.js'
  it.runIf(existsSync(hostEntry))('loads through the installed Host loader', async () => {
    expect(await probeNativeToolRows(hostEntry)).toEqual({ ok: true, reason: '' })
  })

  // DSH can die at any row of a native turn. On reopen the Host appends its
  // own crash closers (dsh-session interruptedTurnClosers: an error result for
  // each announced call left open, then step/end and turn/end). Every cut of a
  // turn written by these rows must load after that repair.
  it.runIf(existsSync(hostEntry))('loads after the Host crash repair at every cut of a turn', async () => {
    const loader = await hostLogLoader(hostEntry)
    const session = await import('/usr/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-session/lib/index.js' as string) as { interruptedTurnClosers: (events: readonly unknown[]) => unknown[] }
    const { header, rows } = sampleLog(loader!.currentVersion)
    const body = (rows as { type: string }[]).filter(row => row.type !== 'step/end' && row.type !== 'turn/end')
    for (let cut = 1; cut <= body.length; cut++) {
      const kept = body.slice(0, cut)
      const all = [...kept, ...JSON.parse(JSON.stringify(session.interruptedTurnClosers(kept))) as unknown[]]
      const restore = loader!.createRestore(header, { recovery: 'strict', validation: 'transformed' })
      expect(() => {
        for (const row of all) {
          loader!.admitRow(row)
          restore.decodeRow(row)
        }
        loader!.assertRelationships(restore.finish())
      }, `cut after row ${cut}`).not.toThrow()
    }
  })

  // Prose records sit in the log next to the rows; a reload must accept them.
  it.runIf(existsSync(hostEntry))('loads with prose records in the log', async () => {
    const loader = await hostLogLoader(hostEntry)
    const { header, rows } = sampleLog(loader!.currentVersion)
    type Row = { type: string; seq: number; sourceEventSeqs?: number[] }
    const callAt = (rows as Row[]).findIndex(row => row.type === 'tool/call')
    const record = { type: 'plugin:dsh-claude/prose', seq: 0, time: 1, ignorable: true, data: { turn: 1, step: 1, kind: 'text', text: 'Listing first.', toCall: 2, at: 0, of: 1 } }
    const withRecord = [...(rows as Row[]).slice(0, callAt - 1), record, ...(rows as Row[]).slice(callAt - 1)]
    const renumbered = new Map((withRecord as Row[]).filter(row => row !== record).map(row => [row.seq, withRecord.indexOf(row)]))
    const log = withRecord.map((row, seq) => ({
      ...row,
      seq,
      ...((row as Row).sourceEventSeqs === undefined ? {} : { sourceEventSeqs: (row as Row).sourceEventSeqs!.map(old => renumbered.get(old)!) }),
    }))
    const restore = loader!.createRestore(header, { recovery: 'strict', validation: 'transformed' })
    expect(() => {
      for (const row of log) {
        loader!.admitRow(row)
        restore.decodeRow(row)
      }
      loader!.assertRelationships(restore.finish())
    }).not.toThrow()
  })

  // The probe must be able to fail: the same log without the announcing
  // messages is the shape issue #57 wrote, and the Host refuses it.
  it.runIf(existsSync(hostEntry))('is refused by the installed Host without the announcements', async () => {
    const loader = await hostLogLoader(hostEntry)
    expect(loader).toBeDefined()
    const { header, rows } = sampleLog(loader!.currentVersion)
    type Row = { type: string; seq: number; sourceEventSeqs?: number[]; data: { message?: { content?: { type: string }[] } } }
    const kept = (rows as Row[])
      .filter(row => !(row.type === 'assistant/message' && row.data.message?.content?.[0]?.type === 'tool-call'))
    const renumbered = new Map(kept.map((row, seq) => [row.seq, seq]))
    const unannounced = kept.map((row, seq) => ({
      ...row,
      seq,
      ...(row.sourceEventSeqs === undefined ? {} : { sourceEventSeqs: row.sourceEventSeqs.map(old => renumbered.get(old)!) }),
    }))
    const restore = loader!.createRestore(header, { recovery: 'strict', validation: 'transformed' })
    expect(() => {
      for (const row of unannounced) {
        loader!.admitRow(row)
        restore.decodeRow(row)
      }
      loader!.assertRelationships(restore.finish())
    }).toThrow(/advertised/)
  })
})

describe('hostToolName for bridged DSH tools (experiment dshToolCards)', () => {
  it('keeps the bridged name while the experiment is off', () => {
    expect(hostToolName('mcp__dsh__subagent', false)).toBe('mcp__dsh__subagent')
  })
  it('uses the DSH card name for known tools when on, and leaves others alone', () => {
    expect(hostToolName('mcp__dsh__subagent', true)).toBe('subagent')
    expect(hostToolName('mcp__dsh__timeline_tasks', true)).toBe('timeline_tasks')
    expect(hostToolName('mcp__dsh__timeline_read', true)).toBe('timeline_read')
    expect(hostToolName('mcp__dsh__timeline_pull', true)).toBe('timeline_pull')
    expect(hostToolName('mcp__dsh__sentinel_watch', true)).toBe('mcp__dsh__sentinel_watch')
    expect(hostToolName('mcp__other__subagent', true)).toBe('mcp__other__subagent')
    expect(hostToolName('Bash', true)).toBe('bash')
  })
})
