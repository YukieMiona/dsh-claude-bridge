// Every start of Claude goes through the region check. A file that looks the
// executable up by itself would start Claude without it.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '..', 'src')

/** The files that may look for Claude Code without asking the gate, and why. */
const MAY_LOOK_UP: Readonly<Record<string, string>> = {
  'bin.ts': 'a command line of its own, outside the plugin and its switch',
  'claude-setup.ts': 'lists the folders an installer uses; starts nothing',
  'executable.ts': 'defines the lookup; its doctor asks `allowStart` before it starts anything',
  'index.ts': 'defines `locateClaude`, which asks the gate, and `findClaude` for starting nothing',
}

const sources = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  // The page's code runs in the browser and starts no process.
  .filter(file => /\.tsx?$/u.test(file) && !/^client[\\/]/u.test(file))
  .map(file => ({ file, text: readFileSync(join(SRC, file), 'utf8') }))
const index = sources.find(source => source.file === 'index.ts')!.text

describe('the starts of Claude', () => {
  it('get their executable from the gated lookup or from a caller', () => {
    const own = sources.filter(source => /\b(resolveClaudeExecutable|installedClaudePaths)\b/u.test(source.text)).map(source => source.file)
    expect(own.sort()).toEqual(Object.keys(MAY_LOOK_UP).sort())
  })

  it('pass the plugin\'s lookups on only behind the gate', () => {
    expect(index.match(/resolveClaudeExecutable\(/gu)).toHaveLength(1)
    expect(index).toContain('await systemProxyKnown\n    await regionGate.ensure()\n    return findClaude()')
    expect(index).toContain('locateExecutable: locateClaude,')
    // The lookup that asks nothing: its definition, the log line at start, a
    // Claude that already runs in a keeper, and the return of the gated one.
    expect(index.split('\n').filter(line => /\bfindClaude\b/u.test(line)).map(line => line.trim().slice(0, 28))).toEqual([
      'const findClaude = async ():',
      'return findClaude()',
      'findExecutable: findClaude,',
      'await findClaude().catch((er',
    ])
  })

  it('run every SDK helper as one the check can end', () => {
    for (const helper of ['summarizeBranchSlug', 'summarizeSessionTitle', 'answerTimelineReport', 'probeClaudeModels', 'probePlanUsage', 'summarizeAway']) {
      const calls = index.split('\n').filter(line => new RegExp(`\\b${helper}\\b`, 'u').test(line) && !line.startsWith('import '))
      expect(calls.length, helper).toBeGreaterThan(0)
      for (const line of calls) expect(line, helper).toContain('claudeHelper(')
    }
  })

  it('go out through the proxy that the check asks through', () => {
    expect(index).toContain('proxy: () => claudeProxy(proxyVariables())')
    expect(index).toContain('missingProxyVariables(env, proxyVariables())')
    expect(index).toContain('missingProxyVariables({ ...process.env, ...spec.env }, proxyVariables())')
    expect(index.match(/\bclaudeQuery\(/gu)).toHaveLength(1)
  })

  it('give the services that start Claude themselves the watched runtime', () => {
    for (const service of ['RepositoryActionService', 'PromptAssistService', 'AskService']) {
      expect(index, service).toContain(`new ${service}(claudeRuntime, locateClaude`)
    }
  })
})
