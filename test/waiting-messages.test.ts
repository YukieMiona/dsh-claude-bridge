import { describe, expect, it } from 'vitest'
import type { UserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { AUTO_RESUME_SOURCE } from '../src/prompt-sources.ts'
import { FOREIGN_TURN_LABEL } from '../src/turn-labels.ts'
import { messagesLostAtStop } from '../src/waiting-messages.ts'
import { HostProcess, pageMessage, textOf } from './fixtures/host-queue.ts'

const settle = () => new Promise(resolve => { setTimeout(resolve, 0) })

const autoResume = (): UserMessage => ({
  id: 'resume-1', role: 'user', source: { kind: AUTO_RESUME_SOURCE }, content: [{ type: 'text', text: 'The Harness was restarted.' }],
}) as unknown as UserMessage

const pluginPrompt = (text: string): UserMessage => ({
  id: `plugin-${text}`, role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text }],
}) as unknown as UserMessage

/** A session whose first message Claude works on. */
function working(options: ConstructorParameters<typeof HostProcess>[1] = {}): HostProcess {
  const host = new HostProcess([], options).open()
  host.agent.followup(pageMessage('alpha'))
  host.startTurn()
  return host
}

describe('a message that waits when DSH stops', () => {
  it('is found in the log that a stopped DSH wrote', () => {
    // Events 25 to 30 of a session log of DSH 0.3.0-rc.4, with their times.
    const beta = pageMessage('beta please')
    const at = (seq: number, time: string, type: string, data: unknown) => ({ seq, time: Date.parse(`2026-12-24T${time}Z`), type, data }) as unknown as SessionEvent
    const log = [
      at(24, '19:48:50.000', 'turn/start', { turn: 2 }),
      at(25, '19:48:54.316', 'agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [beta] }),
      at(26, '19:48:58.294', 'agent/inbox/spliced', { target: 'next-turn', start: 0, removedCount: 1, inserted: [], outcome: 'canceled' }),
      at(27, '19:48:58.387', 'assistant/attempt', {}),
      at(28, '19:48:58.389', 'step/end', { turn: 2, step: 1 }),
      at(29, '19:48:58.398', 'turn/end', { turn: 2, reason: { kind: 'aborted', reason: { kind: 'disposed' } } }),
      at(30, '19:49:32.167', 'session/end-seed', {}),
    ]
    expect(messagesLostAtStop(log)).toEqual([beta])
  })

  it('is back in the queue after the start, unchanged and in its order', () => {
    const first = working()
    const image = { type: 'image', attachment: { id: 'image-1', mediaType: 'image/png' } }
    const beta = pageMessage('beta', [image])
    const gamma = pageMessage('gamma')
    first.agent.followup(beta)
    first.agent.followup(gamma)
    first.stop()
    expect(first.waiting).toEqual([])

    const second = new HostProcess(first.log).open()
    expect(second.agent.inbox.nextTurn).toEqual([beta, gamma])
    expect(second.warnings).toEqual([])
  })

  it('comes back one time', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.stop()
    const second = new HostProcess(first.log).open()
    expect(textOf(second.startTurn())).toBe('beta')
    second.endTurn()
    second.stop()
    expect(new HostProcess(second.log).open().waiting).toEqual([])
  })

  it('stays in the queue one time when DSH ends before a turn takes it', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.stop()
    const crashed = new HostProcess(first.log).open()
    expect(crashed.waiting).toEqual(['beta'])
    crashed.unmount()
    const third = new HostProcess(crashed.log).open()
    expect(third.waiting).toEqual(['beta'])
    expect(third.warnings).toEqual([])
    // Deleted before a turn took it: the next start must not find it again.
    third.delete(third.agent.inbox.nextTurn[0]!)
    third.stop()
    expect(new HostProcess(third.log).open().waiting).toEqual([])
  })

  it('comes back again when the next DSH stops in the turn before it', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.stop()
    const second = new HostProcess(first.log).open()
    second.agent.followup(autoResume())
    second.startTurn()
    second.stop()
    expect(new HostProcess(second.log).open().waiting).toEqual(['beta'])
  })

  it('does not come back when the person deleted it just before the stop', async () => {
    const first = working()
    const beta = pageMessage('beta')
    first.agent.followup(beta)
    first.delete(beta)
    await settle()
    first.stop()
    expect(new HostProcess(first.log).open().waiting).toEqual([])
  })

  it('does not come back when the person deleted it and another one waited', async () => {
    const first = working()
    const beta = pageMessage('beta')
    first.agent.followup(beta)
    first.agent.followup(pageMessage('gamma'))
    first.delete(beta)
    await settle()
    first.stop()
    expect(new HostProcess(first.log).open().waiting).toEqual(['gamma'])
  })

  it('does not come back after an earlier delete that has no record', async () => {
    const first = working({ records: false })
    const beta = pageMessage('beta')
    first.agent.followup(beta)
    first.delete(beta)
    await settle()
    first.now += 5_000
    first.stop()
    expect(new HostProcess(first.log).open().waiting).toEqual([])
  })

  it('does not come back when the person steered it into the turn before the stop', async () => {
    const first = working()
    const beta = pageMessage('beta')
    first.agent.followup(beta)
    first.delete(beta)
    first.agent.inbox.append('next-step', beta)
    first.agent.inbox.remove(beta.id)
    await settle()
    first.stop()
    expect(new HostProcess(first.log).open().waiting).toEqual([])
  })

  it('comes back when it was steered and Claude did not take it, before the messages that waited for a turn', async () => {
    const first = working()
    const beta = pageMessage('beta')
    first.agent.followup(pageMessage('gamma'))
    // The steering bridge takes it out, cannot deliver it, and puts it back.
    first.agent.inbox.append('next-step', beta)
    first.agent.inbox.remove(beta.id)
    await settle()
    first.agent.inbox.append('next-step', beta)
    first.stop()
    expect(new HostProcess(first.log).open().agent.inbox.nextTurn.map(textOf)).toEqual(['beta', 'gamma'])
  })

  it('does not come back when Claude took it while another steered one waited, which the next step then took', () => {
    const [alpha, beta] = [pageMessage('alpha'), pageMessage('beta')]
    const events = [
      ['turn/start', { turn: 1 }],
      ['agent/inbox/spliced', { target: 'next-step', start: 0, inserted: [alpha] }],
      ['agent/inbox/spliced', { target: 'next-step', start: 1, inserted: [beta] }],
      ['agent/inbox/spliced', { target: 'next-step', start: 0, removedCount: 1, inserted: [], outcome: 'canceled' }],
      ['agent/inbox/spliced', { target: 'next-step', start: 0, removedCount: 1, inserted: [] }],
      ['turn/end', { turn: 1, reason: { kind: 'aborted', reason: { kind: 'disposed' } } }],
    ]
    expect(messagesLostAtStop(events.map(([type, data], seq) => ({ type, data, seq, time: 1_000 + seq }) as unknown as SessionEvent))).toEqual([])
  })

  it('does not come back when a later turn ran or the session is a fork', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.stop()
    const next = first.log.length
    const event = (type: string, data: unknown) => ({ type, data, seq: next, time: first.now }) as unknown as SessionEvent
    expect(messagesLostAtStop(first.log)).toHaveLength(1)
    expect(messagesLostAtStop([...first.log, event('turn/start', { turn: 2 })])).toEqual([])
    expect(messagesLostAtStop([...first.log, event('session/end-seed', { inherited: true })])).toEqual([])
  })

  it('leaves out the auto-resume and the prompts of the plugin', () => {
    const first = working()
    first.agent.followup(autoResume())
    first.agent.followup(pluginPrompt(FOREIGN_TURN_LABEL))
    first.agent.followup(pluginPrompt('/loop check the build'))
    first.agent.followup(pageMessage('beta'))
    first.stop()
    expect(new HostProcess(first.log).open().waiting).toEqual(['beta'])
  })

  it('waits for the turn of the auto-resume', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.agent.followup(pageMessage('gamma'))
    first.stop()
    const second = new HostProcess(first.log).open()
    second.agent.followup(autoResume())
    second.agent.followup(pageMessage('delta'))
    expect(second.waiting).toEqual(['The Harness was restarted.', 'beta', 'gamma', 'delta'])
  })

  it('is not touched in a session of another agent', async () => {
    const first = working({ preset: 'code' })
    const beta = pageMessage('beta')
    first.agent.followup(beta)
    first.delete(beta)
    await settle()
    expect(first.log.some(event => (event.type as string).startsWith('plugin:'))).toBe(false)
    first.agent.followup(pageMessage('gamma'))
    first.stop()
    const second = new HostProcess(first.log, { preset: 'code' }).open()
    expect(second.waiting).toEqual([])
  })

  it('writes one warning when the queue refuses it, and the session opens', () => {
    const first = working()
    first.agent.followup(pageMessage('beta'))
    first.stop()
    const second = new HostProcess(first.log)
    second.agent.inbox.splice = () => { throw new Error('refused') }
    second.open()
    expect(second.warnings).toEqual([expect.stringContaining('refused')])
    second.agent.followup = () => undefined
    expect(second.startTurn()).toBeUndefined()
  })
})
