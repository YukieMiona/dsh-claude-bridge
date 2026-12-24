import { describe, expect, it } from 'vitest'
import { en, zh } from '../src/client/locales.ts'
import { DEFAULT_BRIDGED_DSH_TOOLS } from '../src/constants.ts'

describe('client locale dictionaries', () => {
  it('keeps English and Chinese dictionaries balanced', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  })

  it('names every default bridged DSH tool on the Settings page', () => {
    // A tool without a label showed its raw name as the switch title.
    for (const name of DEFAULT_BRIDGED_DSH_TOOLS) {
      expect(Object.hasOwn(zh, `dshTool_${name}`), name).toBe(true)
      expect(Object.hasOwn(en, `dshTool_${name}`), name).toBe(true)
    }
    expect(DEFAULT_BRIDGED_DSH_TOOLS).toEqual(expect.arrayContaining(['timeline_read', 'timeline_pull']))
  })

  it('localizes activity and diagnostic summaries', () => {
    expect(zh.thinking).toBe('思考')
    expect(zh.running).toBe('运行中')
    expect(zh.processSummary).toContain('{total}')
    expect(en.processSummary).toContain('{active}')
  })
})
