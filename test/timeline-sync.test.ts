import { describe, expect, it } from 'vitest'
import { CLAUDE_TODO_TREE_TITLE, listKey, sessionTrees, syncClaudeTree, treeDescription, treePatches } from '../src/timeline-sync.ts'

const record = (id: string, subject: string, status: 'pending' | 'in_progress' | 'completed') => ({ id, subject, status })
const treeEvent = (tasks: { id: string; title: string; status: string }[]) => ({
  type: 'plugin:timeline/tree',
  data: { tree: { id: 'tree-1', title: CLAUDE_TODO_TREE_TITLE, tasks } },
})

describe('Claude task list into the Timeline tree', () => {
  it('adds new tasks, notes each status change and retires deleted ones', () => {
    const trees = sessionTrees([
      { type: 'plugin:timeline/tree', data: { tree: { id: 'tree-0', title: 'Another goal', tasks: [] } } },
      treeEvent([
        { id: 'claude-1', title: 'Observe the run', status: 'active' },
        { id: 'claude-2', title: 'Old title', status: 'pending' },
        { id: 'claude-3', title: 'Deleted', status: 'pending' },
        { id: 'manual', title: 'Written by hand', status: 'pending' },
      ]),
    ])
    const tree = trees.find(entry => entry.title === CLAUDE_TODO_TREE_TITLE)
    expect(tree?.id).toBe('tree-1')
    expect(treePatches([
      record('1', 'Observe the run', 'completed'),
      record('2', 'New title', 'pending'),
      record('4', 'Fresh', 'in_progress'),
    ], tree)).toEqual([
      { id: 'claude-1', status: 'done', note: 'Claude Code: completed' },
      { id: 'claude-2', title: 'New title', note: 'Claude Code: renamed' },
      { id: 'claude-4', title: 'Fresh', status: 'active' },
      { id: 'claude-3', status: 'retired', note: 'Claude Code: task deleted' },
    ])
  })

  it('keeps a finished task that left the list as history', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Shipped', status: 'done' as const },
      { id: 'claude-2', title: 'Dropped', status: 'active' as const },
    ] }
    expect(treePatches([], before)).toEqual([{ id: 'claude-2', status: 'retired', note: 'Claude Code: task deleted' }])
  })

  it('leaves a tree that the user removed alone, and does not start another', async () => {
    const calls: string[] = []
    const events = [
      treeEvent([{ id: 'claude-1', title: 'A', status: 'pending' }]),
      { type: 'plugin:timeline/remove', data: { version: 1, sessionId: 's', treeId: 'tree-1' } },
    ]
    expect(sessionTrees(events)[0]?.removed).toBe(true)
    await syncClaudeTree(async (name) => { calls.push(name); return { isError: false, text: '{}' } }, events, [record('1', 'A', 'completed')])
    expect(calls).toEqual([])
    // A removal of another tree does not hide this one.
    expect(sessionTrees([treeEvent([]), { type: 'plugin:timeline/remove', data: { treeId: 'tree-9' } }])[0]?.removed).toBe(false)
  })

  it('writes nothing when the tree already matches', () => {
    expect(treePatches([record('1', 'A', 'pending')], { tasks: [{ id: 'claude-1', title: 'A', status: 'pending' }] })).toEqual([])
  })

  it('starts the tree once, then patches it by id', async () => {
    const calls: [string, Record<string, unknown>][] = []
    await syncClaudeTree(async (name, args) => {
      calls.push([name, args])
      return { isError: false, text: name === 'timeline_tree' ? '{"activeTree":"tree-9","trees":[]}' : '{}' }
    }, [], [record('1', 'A', 'pending')])
    expect(calls).toEqual([
      ['timeline_tree', expect.objectContaining({ action: 'start', title: CLAUDE_TODO_TREE_TITLE })],
      ['timeline_tasks', { tree: 'tree-9', tasks: [{ id: 'claude-1', title: 'A', status: 'pending' }] }],
    ])
    calls.length = 0
    await syncClaudeTree(async (name, args) => { calls.push([name, args]); return { isError: false, text: '{}' } },
      [treeEvent([{ id: 'claude-1', title: 'A', status: 'pending' }])], [record('1', 'A', 'completed')])
    expect(calls).toEqual([['timeline_tasks', { tree: 'tree-1', tasks: [{ id: 'claude-1', status: 'done', note: 'Claude Code: completed' }] }]])
  })

  it('reports a refused write', async () => {
    await expect(syncClaudeTree(async () => ({ isError: true, text: 'Task claude-1 needs a note' }), [treeEvent([])], [record('1', 'A', 'pending')]))
      .rejects.toThrow(/needs a note/)
  })
})

describe('treePatches progress modes', () => {
  const tree = (tasks: Record<string, unknown>[]) => ({ tasks: tasks as never })

  it('keeps the old behaviour in status mode: no description, no progress', () => {
    const patches = treePatches([{ id: '1', subject: 'A', status: 'in_progress', description: 'why', progress: [1, 3] }], undefined, 'status')
    expect(patches).toEqual([{ id: 'claude-1', title: 'A', status: 'active' }])
  })

  it('copies the description, the active line and blocked in fields mode', () => {
    const records = [
      { id: '1', subject: 'A', status: 'in_progress' as const, description: 'why', activeForm: 'Doing A' },
      { id: '2', subject: 'B', status: 'pending' as const, blockedBy: ['1'] },
    ]
    const before = tree([
      { id: 'claude-1', title: 'A', status: 'pending', description: '', note: '' },
      { id: 'claude-2', title: 'B', status: 'pending' },
    ])
    expect(treePatches(records, before, 'fields')).toEqual([
      { id: 'claude-1', description: 'why', status: 'active', note: 'Doing A · Claude Code: in progress' },
      { id: 'claude-2', status: 'blocked', note: 'Claude Code: waiting for another task' },
    ])
  })

  it('writes progress, weight and the result in metadata mode, and never shows an open task as finished', () => {
    const before = tree([{ id: 'claude-1', title: 'A', status: 'active', done: [0, 1], timeShare: 1, note: '' }])
    expect(treePatches([{ id: '1', subject: 'A', status: 'in_progress', progress: [3, 3], weight: 2 }], before, 'metadata')).toEqual([
      { id: 'claude-1', done: [2, 3], weight: 2, note: 'Claude Code: 2 / 3 · Claude Code: weight 2' },
    ])
    const doneBefore = tree([{ id: 'claude-1', title: 'A', status: 'active', done: [2, 3], timeShare: 2, details: '' }])
    expect(treePatches([{ id: '1', subject: 'A', status: 'completed', progress: [3, 3], weight: 2, result: 'Shipped.' }], doneBefore, 'metadata')).toEqual([
      { id: 'claude-1', status: 'done', details: 'Shipped.', note: 'Claude Code: completed' },
    ])
  })

  it('writes nothing when nothing changed in metadata mode', () => {
    const before = tree([{ id: 'claude-1', title: 'A', status: 'active', description: '', done: [1, 3], timeShare: 1, note: '' }])
    expect(treePatches([{ id: '1', subject: 'A', status: 'in_progress', progress: [1, 3], weight: 1 }], before, 'metadata')).toEqual([])
  })
})

describe('treePatches refusals the Timeline would raise', () => {
  it('gives a new blocked task a reason', () => {
    const patches = treePatches([
      { id: '1', subject: 'A', status: 'pending' },
      { id: '2', subject: 'B', status: 'pending', blockedBy: ['1'] },
    ], undefined, 'fields')
    expect(patches[1]).toEqual({ id: 'claude-2', title: 'B', status: 'blocked', note: 'Claude Code: waiting for another task' })
  })

  it('clips a long title and description to the Timeline limits', () => {
    const [patch] = treePatches([{ id: '1', subject: 'x'.repeat(200), status: 'pending', description: 'y'.repeat(500) }], undefined, 'fields')
    expect((patch!.title as string).length).toBe(120)
    expect((patch!.description as string).length).toBe(320)
    const [plain] = treePatches([{ id: '1', subject: 'x'.repeat(200), status: 'pending' }], undefined, 'status')
    expect((plain!.title as string).length).toBe(120)
  })

  it('shows progress on a pending task as active, and sends no units for a blocked one', () => {
    expect(treePatches([{ id: '1', subject: 'A', status: 'pending', progress: [2, 5] }], undefined, 'metadata'))
      .toEqual([{ id: 'claude-1', title: 'A', status: 'active', done: [2, 5] }])
    const blocked = treePatches([
      { id: '1', subject: 'A', status: 'in_progress' },
      { id: '2', subject: 'B', status: 'pending', blockedBy: ['1'], progress: [0, 3] },
    ], undefined, 'metadata')
    expect(blocked[1]).not.toHaveProperty('done')
  })

  it('keeps the old note in status mode when a task is renamed and changes status', () => {
    const before = { tasks: [{ id: 'claude-1', title: 'Old', status: 'active' }] as never }
    expect(treePatches([{ id: '1', subject: 'New', status: 'completed' }], before, 'status'))
      .toEqual([{ id: 'claude-1', title: 'New', status: 'done', note: 'Claude Code: completed' }])
  })
})

describe('treePatches with units Claude wrote itself (tool mode)', () => {
  it('does not set a task with units back to pending', () => {
    const before = { tasks: [{ id: 'claude-1', title: 'A', status: 'active', done: [1, 3] }] as never }
    expect(treePatches([{ id: '1', subject: 'A', status: 'pending' }], before, 'tool')).toEqual([])
  })

  it('brings a retired task with units back as active', () => {
    const before = { tasks: [{ id: 'claude-1', title: 'A', status: 'retired' as const, done: [1, 3] as const }] }
    expect(treePatches([{ id: '1', subject: 'A', status: 'pending' }], before, 'tool')).toEqual([{ id: 'claude-1', status: 'active', note: 'Claude Code: in progress' }])
  })
})

describe('trees and parents from task metadata', () => {
  const KEY_SESSION = '5e55a0c1-0000-4000-8000-000000000001'
  const ok = (calls: [string, Record<string, unknown>][], started = 'tree-new') => async (name: string, args: Record<string, unknown>) => {
    calls.push([name, args])
    return { isError: false, text: name === 'timeline_tree' ? JSON.stringify({ activeTree: `${started}-${calls.length}` }) : '{}' }
  }

  it('starts one tree per metadata.tree, marked with the list key', async () => {
    const calls: [string, Record<string, unknown>][] = []
    await syncClaudeTree(ok(calls), [], [
      { id: '1', subject: 'A', status: 'pending', tree: 'Settings tabs' },
      { id: '2', subject: 'B', status: 'pending' },
    ], 'metadata', KEY_SESSION)
    expect(listKey(KEY_SESSION)).toBe('5e55a0c1')
    expect(calls.map(([name, args]) => [name, args.title ?? args.tree])).toEqual([
      ['timeline_tree', 'Settings tabs'], ['timeline_tasks', 'tree-new-1'],
      ['timeline_tree', CLAUDE_TODO_TREE_TITLE], ['timeline_tasks', 'tree-new-3'],
    ])
    expect(calls[0]![1].description).toBe(treeDescription('5e55a0c1'))
  })

  it('keeps status mode in the one default tree', async () => {
    const calls: [string, Record<string, unknown>][] = []
    await syncClaudeTree(ok(calls), [], [{ id: '1', subject: 'A', status: 'pending', tree: 'Elsewhere', parent: '2' }, { id: '2', subject: 'B', status: 'pending' }], 'status', KEY_SESSION)
    expect(calls.filter(([name]) => name === 'timeline_tree').map(([, args]) => args.title)).toEqual([CLAUDE_TODO_TREE_TITLE])
    expect(JSON.stringify(calls)).not.toContain('parent')
  })

  it('writes a parent before its children and leaves status off a group', () => {
    const patches = treePatches([
      { id: '1', subject: 'Step', status: 'in_progress', parent: '3', progress: [1, 2] },
      { id: '2', subject: 'Other step', status: 'completed', parent: '3' },
      { id: '3', subject: 'Goal', status: 'in_progress', weight: 3, progress: [1, 4] },
    ], undefined, 'metadata')
    expect(patches.map(patch => patch.id)).toEqual(['claude-3', 'claude-1', 'claude-2'])
    expect(patches[0]).toEqual({ id: 'claude-3', title: 'Goal', weight: 3 })
    expect(patches[1]).toMatchObject({ id: 'claude-1', parent: 'claude-3', status: 'active', done: [1, 2] })
  })

  it('moves a task under a new parent, and never sends status to a task that became a group', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Goal', status: 'active' as const },
      { id: 'claude-2', title: 'Step', status: 'pending' as const, parent: null },
    ] }
    expect(treePatches([
      { id: '1', subject: 'Goal', status: 'completed' },
      { id: '2', subject: 'Step', status: 'pending', parent: '1' },
    ], before, 'fields')).toEqual([
      { id: 'claude-2', parent: 'claude-1', note: 'Claude Code: moved' },
    ])
  })

  it('drops a parent that is missing or leads back to the task', () => {
    const patches = treePatches([
      { id: '1', subject: 'A', status: 'pending', parent: '2' },
      { id: '2', subject: 'B', status: 'pending', parent: '1' },
      { id: '3', subject: 'C', status: 'pending', parent: '9' },
    ], undefined, 'fields')
    expect(patches.every(patch => !('parent' in patch))).toBe(true)
  })

  it('retires a dropped group and keeps its finished steps at the top level', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Goal', status: 'active' as const },
      { id: 'claude-2', title: 'Step', status: 'pending' as const, parent: 'claude-1' },
      { id: 'claude-3', title: 'Done step', status: 'done' as const, parent: 'claude-1' },
    ] }
    expect(treePatches([], before, 'fields')).toEqual([
      { id: 'claude-3', parent: null, note: 'Claude Code: moved' },
      { id: 'claude-1', status: 'retired', note: 'Claude Code: task deleted' },
      { id: 'claude-2', status: 'retired', note: 'Claude Code: task deleted' },
    ])
    // A step the user added stays with the subtree.
    expect(treePatches([], { tasks: [...before.tasks, { id: 'manual', title: 'Mine', status: 'pending' as const, parent: 'claude-1' }] }, 'fields'))
      .toContainEqual({ id: 'claude-1', status: 'retired', note: 'Claude Code: task deleted', subtree: true })
  })

  it('sends no status to a task whose only children are finished history', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Goal', status: 'active' as const },
      { id: 'claude-2', title: 'Step', status: 'done' as const, parent: 'claude-1' },
    ] }
    expect(treePatches([{ id: '1', subject: 'Goal', status: 'completed' }], before, 'status')).toEqual([])
  })

  it('sends no status in status mode to a group that a richer mode made', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Goal', status: 'active' as const },
      { id: 'claude-2', title: 'Step', status: 'active' as const, parent: 'claude-1' },
    ] }
    expect(treePatches([{ id: '1', subject: 'Goal', status: 'completed' }, { id: '2', subject: 'Step', status: 'completed' }], before, 'status'))
      .toEqual([{ id: 'claude-2', status: 'done', note: 'Claude Code: completed' }])
  })

  it('moves a step out of a deleted group in status mode', () => {
    const before = { tasks: [
      { id: 'claude-1', title: 'Goal', status: 'active' as const },
      { id: 'claude-2', title: 'Step', status: 'active' as const, parent: 'claude-1' },
    ] }
    expect(treePatches([{ id: '2', subject: 'Step', status: 'in_progress' }], before, 'status')).toEqual([
      { id: 'claude-2', parent: null, note: 'Claude Code: moved' },
      { id: 'claude-1', status: 'retired', note: 'Claude Code: task deleted' },
    ])
  })

  it.each([
    ['stays below a live task', 'active', [{ id: 'claude-1', status: 'pending', note: 'Claude Code: pending' }]],
    ['leaves a retired task, which stays retired,', 'retired', [{ id: 'claude-1', parent: null, status: 'pending', note: 'Claude Code: pending' }]],
  ] as const)('%s that someone else wrote when it comes back in status mode', async (_case, status, tasks) => {
    const calls: [string, Record<string, unknown>][] = []
    const tree = { id: 'tree-1', title: CLAUDE_TODO_TREE_TITLE, description: treeDescription(listKey(KEY_SESSION)), tasks: [
      { id: 'o1', title: 'Read the map', status },
      { id: 'claude-1', title: 'A', status: 'retired', parent: 'o1' },
    ] }
    await syncClaudeTree(ok(calls), [{ type: 'plugin:timeline/tree', data: { tree } }], [{ id: '1', subject: 'A', status: 'pending' }], 'status', KEY_SESSION)
    expect(calls).toEqual([['timeline_tasks', { tree: 'tree-1', tasks }]])
  })

  it('brings a retired group back before its steps in status mode too', async () => {
    const calls: [string, Record<string, unknown>][] = []
    const tree = { id: 'tree-1', title: CLAUDE_TODO_TREE_TITLE, description: treeDescription(listKey(KEY_SESSION)), tasks: [
      { id: 'claude-1', title: 'Goal', status: 'retired' },
      { id: 'claude-2', title: 'Step', status: 'retired', parent: 'claude-1', done: [1, 3] },
    ] }
    await syncClaudeTree(ok(calls), [{ type: 'plugin:timeline/tree', data: { tree } }],
      [{ id: '1', subject: 'Goal', status: 'pending' }, { id: '2', subject: 'Step', status: 'pending', parent: '1' }], 'status', KEY_SESSION)
    expect(calls.map(([, args]) => args.tasks)).toEqual([
      [{ id: 'claude-1', parent: null, status: 'active', note: 'Claude Code: in progress' }],
      [{ id: 'claude-2', status: 'active', note: 'Claude Code: in progress' }],
    ])
  })

  it('keeps the legacy tree after a rename or a deleted task', async () => {
    const calls: [string, Record<string, unknown>][] = []
    const legacy = treeEvent([
      { id: 'claude-1', title: 'A', status: 'done' },
      { id: 'claude-2', title: 'B', status: 'active' },
      { id: 'claude-3', title: 'C', status: 'pending' },
    ])
    await syncClaudeTree(ok(calls), [legacy], [
      { id: '1', subject: 'A', status: 'completed' },
      { id: '2', subject: 'B renamed', status: 'in_progress' },
    ], 'fields', KEY_SESSION)
    expect(calls.map(([name]) => name)).toEqual(['timeline_tasks'])
    expect(calls[0]![1].tree).toBe('tree-1')
  })

  it('writes the other trees when one fails, then reports it', async () => {
    const calls: string[] = []
    await expect(syncClaudeTree(async (name, args) => {
      calls.push(`${name}:${String(args.title ?? args.tree)}`)
      if (name === 'timeline_tree' && args.title === 'Bad') return { isError: true, text: 'too many trees' }
      return { isError: false, text: name === 'timeline_tree' ? '{"activeTree":"tree-ok"}' : '{}' }
    }, [], [{ id: '1', subject: 'A', status: 'pending', tree: 'Bad' }, { id: '2', subject: 'B', status: 'pending', tree: 'Good' }], 'fields', KEY_SESSION))
      .rejects.toThrow(/too many trees/)
    expect(calls).toContain('timeline_tasks:tree-ok')
  })

  it('leaves the trees of an earlier task list alone', async () => {
    const calls: [string, Record<string, unknown>][] = []
    const events = [
      // An unmarked default tree whose claude-1 is another task: an earlier list.
      treeEvent([{ id: 'claude-1', title: 'Old task', status: 'done' }]),
      { type: 'plugin:timeline/tree', data: { tree: { id: 'tree-2', title: 'Goal', description: treeDescription('deadbeef'), tasks: [{ id: 'claude-1', title: 'Old', status: 'active' }] } } },
    ]
    await syncClaudeTree(ok(calls), events, [{ id: '1', subject: 'New task', status: 'pending' }], 'fields', KEY_SESSION)
    expect(calls.map(([name, args]) => [name, args.title ?? args.tree])).toEqual([
      ['timeline_tree', CLAUDE_TODO_TREE_TITLE], ['timeline_tasks', 'tree-new-1'],
    ])
  })

  it('takes over the unmarked default tree of the same list', async () => {
    const calls: [string, Record<string, unknown>][] = []
    await syncClaudeTree(ok(calls), [treeEvent([{ id: 'claude-1', title: 'A', status: 'done' }])],
      [{ id: '1', subject: 'A', status: 'completed' }, { id: '2', subject: 'B', status: 'pending' }], 'fields', KEY_SESSION)
    expect(calls).toEqual([['timeline_tasks', { tree: 'tree-1', tasks: [{ id: 'claude-2', title: 'B', status: 'pending' }] }]])
  })

  describe('a tree made with timeline_tree that has the title of metadata.tree', () => {
    type Task = Record<string, unknown>
    const MINE = 'claude-5e55a0c1-'
    const plan = (tasks: Task[], id = 'tree-plan') => ({ type: 'plugin:timeline/tree', data: { tree: { id, title: 'Plan', tasks } } })
    const marked = (tasks: Task[]) => ({ type: 'plugin:timeline/tree', data: { tree: { id: 'tree-own', title: 'Plan', description: treeDescription(listKey(KEY_SESSION)), tasks } } })
    const removed = (treeId: string) => ({ type: 'plugin:timeline/remove', data: { treeId } })
    // Written by the author of the tree, by another list and by a model.
    const others = [
      { id: 'o1', title: 'Step of the plan', status: 'active' },
      { id: 'claude-deadbeef-1', title: 'A', status: 'active' },
      { id: 'claude-1', title: 'A', status: 'active' },
      { id: 'claude-notes', title: 'Notes', status: 'pending' },
    ]
    const sync = async (events: { type: string; data: unknown }[], records: Parameters<typeof syncClaudeTree>[2], mode: Parameters<typeof syncClaudeTree>[3] = 'metadata') => {
      const calls: [string, Record<string, unknown>][] = []
      await syncClaudeTree(ok(calls), events, records, mode, KEY_SESSION)
      return calls.map(([name, args]) => [name, args.title ?? args.tree, ...(args.tasks === undefined ? [] : [(args.tasks as Task[]).map(({ id, title, status, parent }) => ({ id, ...(title === undefined ? {} : { title }), ...(status === undefined ? {} : { status }), ...(parent === undefined ? {} : { parent }) }))])])
    }
    const inPlan = (subject: string, more: Partial<Parameters<typeof syncClaudeTree>[2][number]> = {}) => ({ id: '1', subject, status: 'pending' as const, tree: 'Plan', ...more })

    it('takes the tasks under ids of their own, and leaves the tasks of others alone', async () => {
      expect(await sync([plan(others)], [inPlan('A', { status: 'in_progress' }), inPlan('B', { id: '2', parent: '1' })])).toEqual([
        ['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, title: 'A' }, { id: `${MINE}2`, title: 'B', status: 'pending', parent: `${MINE}1` }]],
      ])
    })

    it('keeps a renamed task', async () => {
      expect(await sync([plan([...others, { id: `${MINE}1`, title: 'A', status: 'pending' }])], [inPlan('Another name')])).toEqual([
        ['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, title: 'Another name' }]],
      ])
    })

    it.each([
      ['the list is empty', []],
      ['its task names another tree', [inPlan('A', { tree: 'Elsewhere' })]],
    ])('retires only the task of this list when %s', async (_case, records) => {
      const calls = await sync([plan([...others, { id: `${MINE}1`, title: 'A', status: 'active' }])], records)
      expect(calls.filter(([, target]) => target === 'tree-plan')).toEqual([['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, status: 'retired' }]]])
    })

    it('takes the tasks over from a second tree that this list started', async () => {
      const events = [plan(others), marked([{ id: 'claude-1', title: 'A', status: 'active' }, { id: 'claude-2', title: 'B', status: 'done' }])]
      const records = [inPlan('A', { status: 'in_progress' }), inPlan('B', { id: '2', status: 'completed' })]
      expect(await sync(events, records)).toEqual([
        ['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, title: 'A', status: 'active' }, { id: `${MINE}2`, title: 'B', status: 'done' }]],
        ['timeline_tasks', 'tree-own', [{ id: 'claude-1', status: 'retired' }]],
      ])
      // Nothing is left to write after that.
      expect(await sync([
        marked([{ id: 'claude-1', title: 'A', status: 'retired' }, { id: 'claude-2', title: 'B', status: 'done' }]),
        plan([...others, { id: `${MINE}1`, title: 'A', status: 'active' }, { id: `${MINE}2`, title: 'B', status: 'done' }]),
      ], records)).toEqual([])
    })

    it('stays in the tree that holds the tasks when another one gets the same title', async () => {
      const events = [plan([{ id: `${MINE}1`, title: 'A', status: 'pending' }]), plan(others, 'tree-later')]
      expect(await sync(events, [inPlan('A', { status: 'completed' })])).toEqual([['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, status: 'done' }]]])
    })

    it('does not take the tasks when Claude writes to them itself', async () => {
      const events = [plan([...others, { id: `${MINE}1`, title: 'A', status: 'pending' }])]
      expect(await sync(events, [inPlan('A')], 'tool')).toEqual([
        ['timeline_tree', 'Plan'], ['timeline_tasks', 'tree-new-1', [{ id: 'claude-1', title: 'A', status: 'pending' }]],
        // Written before the mode changed.
        ['timeline_tasks', 'tree-plan', [{ id: `${MINE}1`, status: 'retired' }]],
      ])
    })

    it('shows each task live in one tree after every change of the mode', async () => {
      const trees: { id: string; title: string; description?: string; tasks: Task[] }[] = [{ id: 'tree-plan', title: 'Plan', tasks: others }]
      let writes = 0
      // Refuses what the Timeline refuses (patchTasks of dsh-timeline).
      const timeline = async (name: string, args: Record<string, unknown>) => {
        writes += 1
        if (name === 'timeline_tree') {
          const id = `tree-${trees.length + 1}`
          trees.push({ id, title: String(args.title), description: String(args.description), tasks: [] })
          return { isError: false, text: JSON.stringify({ activeTree: id }) }
        }
        const refused = (text: string) => ({ isError: true, text })
        const tree = trees.find(({ id }) => id === args.tree)!
        const tasks = new Map(tree.tasks.map(task => [task.id, task]))
        const patches = new Map((args.tasks as Task[]).map(patch => [patch.id, patch]))
        for (const [id, patch] of patches) {
          const before = tasks.get(id)
          if (before?.status === 'retired' && patch.status === undefined) return refused(`Restoring ${String(id)} needs an explicit status`)
          if (before !== undefined && ('status' in patch || 'parent' in patch) && !patch.note) return refused(`${String(id)} needs a note`)
          tasks.set(id, { status: 'pending', parent: null, ...before, ...patch })
        }
        for (const task of tasks.values()) {
          if (task.status === 'retired') continue
          if (tasks.get(task.parent)?.status === 'retired') return refused('Retire the subtree or move its children')
          const group = [...tasks.values()].some(child => child.parent === task.id && child.status !== 'retired')
          if (group && patches.get(task.id)?.status !== undefined) return refused(`Group ${String(task.id)} derives its status`)
        }
        tree.tasks = [...tasks.values()]
        return { isError: false, text: '{}' }
      }
      const records = [inPlan('Goal'), inPlan('Part', { id: '2', parent: '1' }), inPlan('Step', { id: '3', parent: '2' })]
      const foreign = others.map(task => task.id)
      for (const mode of ['metadata', 'tool', 'metadata', 'tool'] as const) {
        const run = async () => syncClaudeTree(timeline, trees.map(tree => ({ type: 'plugin:timeline/tree', data: { tree } })), records, mode, KEY_SESSION)
        await run()
        const live = trees.map(tree => tree.tasks.filter(task => task.status !== 'retired').map(task => task.id))
        expect(live).toEqual(mode === 'metadata'
          ? [[...foreign, `${MINE}1`, `${MINE}2`, `${MINE}3`], ...(trees.length > 1 ? [[]] : [])]
          : [foreign, ['claude-1', 'claude-2', 'claude-3']])
        expect(trees[mode === 'metadata' ? 0 : 1]!.tasks.slice(-2).map(task => task.parent)).toEqual(mode === 'metadata' ? [`${MINE}1`, `${MINE}2`] : ['claude-1', 'claude-2'])
        writes = 0
        await run()
        expect(writes).toBe(0)
      }
    })

    it('keeps the tasks of the second tree while the write into this one fails', async () => {
      const calls: unknown[] = []
      const events = [plan(others), marked([{ id: 'claude-1', title: 'A', status: 'active' }])]
      await expect(syncClaudeTree(async (_name, args) => { calls.push(args.tree); return { isError: true, text: 'At most 500 tasks per tree' } },
        events, [inPlan('A', { status: 'in_progress' })], 'metadata', KEY_SESSION)).rejects.toThrow(/At most/)
      expect(calls).toEqual(['tree-plan'])
    })

    it('starts a tree when the user had removed that one before it held a task of this list', async () => {
      expect(await sync([plan(others), removed('tree-plan')], [inPlan('A')])).toEqual([
        ['timeline_tree', 'Plan'], ['timeline_tasks', 'tree-new-1', [{ id: 'claude-1', title: 'A', status: 'pending' }]],
      ])
    })

    it('starts no tree when the user removed that one with the tasks of this list', async () => {
      expect(await sync([plan([{ id: `${MINE}1`, title: 'A', status: 'pending' }]), removed('tree-plan')], [inPlan('A', { status: 'completed' })])).toEqual([])
    })
  })
})
