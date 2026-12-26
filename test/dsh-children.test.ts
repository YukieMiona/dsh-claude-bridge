import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { dshChildren, dshChildrenHook } from '../src/client/dsh-children.ts'

const list = {
  projectionsBySession: {
    lead: { values: { subagentCatalog: [
      { id: 'c-old', mode: 'continuable', label: '审查提交', createdAt: 1 },
      { id: 'c-ext', mode: 'external', label: 'outside', createdAt: 2 },
      { id: 'c-new', mode: 'continuable', createdAt: 3 },
      { mode: 'continuable', createdAt: 4 },
    ] } },
  },
  byId: {
    'c-old': { title: 'old', running: false, projectionValues: { subagentTiming: { lastTurnCompleted: true } } },
    'c-new': { title: 'ping', running: false },
  },
}

describe('DSH subagents for the Team tab', () => {
  it('lists the direct local children newest first, by the Host catalog rules', () => {
    // The live status table wins over the list row, as the Host section reads it.
    const statuses = new Map([['c-new', { running: true }]])
    expect(dshChildren(list, statuses, 'lead')).toEqual([
      { id: 'c-new', label: 'ping', status: 'running', mode: 'continuable' },
      { id: 'c-old', label: '审查提交', status: 'completed', mode: 'continuable' },
    ])
    expect(dshChildren(list, undefined, 'lead').map(child => child.status)).toEqual(['inactive', 'completed'])
    expect(dshChildren(list, undefined, 'other')).toEqual([])
  })

  it('matches the child request to the picker catalog by provider and model without opening the child', () => {
    const selection = { provider: 'route-a', model: 'alias' }
    const snapshot = { ...list, projectionsBySession: {
      ...list.projectionsBySession,
      'c-new': { values: { modelSelection: { lastUsed: selection, next: { provider: 'route-b', model: 'alias' } } } },
      'c-old': { values: { modelSelection: { lastUsed: null, next: { provider: 'missing', model: 'alias' } } } },
    } }
    const store = { getSnapshot: () => snapshot, subscribe: () => () => undefined }
    const groups = [
      { id: 'route-b', models: [{ id: 'alias', name: 'Other model' }] },
      { id: 'route-a', models: [{ id: 'alias', name: 'Example model' }] },
    ]
    let catalog: { value: { groups: typeof groups } | null } = { value: null }
    const models = { getSnapshot: () => catalog, subscribe: () => () => undefined }
    const useChildren = dshChildrenHook(store, () => undefined, () => models)
    const Probe = () => createElement('span', null, useChildren('lead').map(child => child.modelName ?? '?').join(','))
    expect(renderToStaticMarkup(createElement(Probe))).toBe('<span>?,?</span>')
    catalog = { value: { groups } }
    expect(renderToStaticMarkup(createElement(Probe))).toBe('<span>Example model,?</span>')
  })

  it('uses the initial selection from the list when the child has not made a request yet', () => {
    const modelSelection = { lastUsed: null, next: { provider: 'route', model: 'id' } }
    const byId = { ...list.byId, 'c-new': { ...list.byId['c-new'], projectionValues: { modelSelection } } }
    const catalog = { value: { groups: [{ id: 'route', models: [{ id: 'id', name: 'Initial model' }] }] } }
    expect(dshChildren({ ...list, byId }, undefined, 'lead', catalog)[0]?.modelName).toBe('Initial model')
  })

  it('keeps the list when the status table throws, so the header row does not crash', () => {
    // 2026-12-10: reading the nested service without inject threw inside the
    // slot and the whole header action row disappeared.
    const store = { getSnapshot: () => list, subscribe: () => () => undefined }
    const useChildren = dshChildrenHook(store, () => { throw new Error('cannot get property "uiSession.sessionStatus" without inject') })
    const Probe = () => createElement('span', null, useChildren('lead').map(child => `${child.label}:${child.status}`).join(','))
    expect(renderToStaticMarkup(createElement(Probe))).toBe('<span>ping:inactive,审查提交:completed</span>')
  })
})
