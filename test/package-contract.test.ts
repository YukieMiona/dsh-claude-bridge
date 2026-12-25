import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import * as buildConfigModule from '../tsdown.config.ts'
import { PLUGIN_PACKAGE_NAME } from '../src/constants.ts'

const root = join(import.meta.dirname, '..')

describe('published package contract', () => {
  // Host 0.1.7's registry does not scan preset directories: a preset exists
  // only as a declared `@deepseek-ai/dsh-agent-preset` row.
  it('declares the Claude preset as an agent-preset row in the bundle patch', async () => {
    const patch = await readFile(join(root, 'cordis.patch.yml'), 'utf8')
    expect(patch).toContain("name: '@deepseek-ai/dsh-agent-preset'")
    expect(patch).toMatch(/config:\s+id: claude\s+name: Claude/u)
    expect(patch).toContain("name: 'dsh-claude-link/preset-route'")
    expect(patch).toContain('claudeCommands: true')
    // The pre-0.1.7 directory root patched a Host entry that no longer exists.
    expect(patch).not.toContain('id: agent-presets')
  })

  it('lets a Claude session start a child in the claude preset, with standard as the default', async () => {
    const patch = await readFile(join(root, 'cordis.patch.yml'), 'utf8')
    expect(patch).toMatch(/^\s+agentPreset: standard$/mu)
    const allowed = /^\s+allowedAgentPresets: \[(.*)\]$/mu.exec(patch)?.[1]?.split(', ')
    expect(allowed).toEqual(['standard', 'ptc', 'claude'])
  })

  it('contains no legacy claude-code-cli runtime or migration identifier', async () => {
    const paths = [
      'src/constants.ts',
      'src/index.ts',
      'src/adapter.ts',
      'src/client/conversation-sidecar.ts',
      'src/preset-installer.ts',
      'test/adapter.test.ts',
      'test/preset-installer.test.ts',
    ]
    const contents = await Promise.all(paths.map(path => readFile(join(root, path), 'utf8')))
    expect(contents.join('\n')).not.toContain('claude-code-cli')
  })

  it('has the name under which the settings open it on the Plugins page', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { name: string }
    expect(PLUGIN_PACKAGE_NAME).toBe(packageJson.name)
  })

  it('declares the public DSH attachment service contract on the Desktop development graph', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      peerDependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    const [host, workspace] = await Promise.all([
      readFile(join(root, 'src/index.ts'), 'utf8'),
      readFile(join(root, 'pnpm-workspace.yaml'), 'utf8'),
    ])
    const dshDevelopmentVersions = Object.entries(packageJson.devDependencies)
      .filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
      .map(([, version]) => version)
    // Issue #19: a `*` peer let a 0.1.1-rc.2 Host install 0.1.37+ and die on
    // `import { ToolCallId } from '@deepseek-ai/dsh-llm'`. Every dsh-* peer
    // must name the line the plugin is built on. Host 0.1.7 replaced the preset
    // registry and renamed the shared icons, so it is also the floor.
    const dshPeers = Object.entries(packageJson.peerDependencies).filter(([name]) => name.startsWith('@deepseek-ai/dsh-'))
    expect(dshPeers.length).toBeGreaterThan(0)
    for (const [name, range] of dshPeers) {
      // The session store package exists only from Host 0.2.3-alpha.4, and the
      // peer is optional: older Hosts keep `appendPluginRecord` in dsh-session.
      if (name === '@deepseek-ai/dsh-session-store') {
        expect(range, name).toBe('>=0.2.3-alpha.4')
        expect(packageJson.peerDependenciesMeta?.[name]?.optional, name).toBe(true)
        continue
      }
      expect(range, name).toBe('>=0.1.7-rc.2')
    }
    expect(packageJson.peerDependencies['@deepseek-ai/dsh-agent-preset-registry']).toBe('>=0.1.7-rc.2')
    expect(dshDevelopmentVersions.length).toBeGreaterThan(0)
    // Every development package is on the Host line this plugin targets
    // (0.3.0-alpha.1), so the typecheck sees the Host's own APIs.
    expect(new Set(dshDevelopmentVersions)).toEqual(new Set(['0.3.0-alpha.1']))
    expect(workspace).toContain("'@deepseek-ai/dsh-*': 0.1.7-rc.2")
    expect(host).toContain("'attachments'")
    expect(host).toContain('ctx.attachments')
  })

  it('gives the plugin page a name and a sentence in both languages', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { exports: Record<string, unknown>; files: string[] }
    expect(packageJson.exports['./locale/*.json']).toBe('./locale/*.json')
    expect(packageJson.files).toContain('locale')
    for (const language of ['en', 'zh']) {
      const { meta } = JSON.parse(await readFile(join(root, 'locale', `${language}.json`), 'utf8')) as { meta: { title: string; description: string } }
      expect(meta.title).toBe('Claude Link')
      expect(meta.description).toContain('Claude Code')
    }
  })

  it('documents the DSH package line the plugin is actually built on', async () => {
    const install = await readFile(join(root, 'INSTALL.md'), 'utf8')
    expect(install).toContain('developed against the DSH `0.3.0-alpha.1` package line')
    expect(install).not.toContain('developed against the DSH `0.1.5-rc.2` package line')
    expect(install).toContain('0.1.36')
    expect(install).toContain('0.1.57')
  })

  it('declares every required client service provider in the boot graph', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      dsh: { client: { inject: string[] } }
    }
    const client = await readFile(join(root, 'src/client/index.tsx'), 'utf8')

    expect(client).toContain("'connection'")
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-client-connection')
    expect(client).toMatch(/export const inject = \[[^\]]*'uiConversation'/u)
    expect(client).toContain("ctx.get('uiConversation')")
    expect(client).not.toContain("['conversationEvents']")
  })

  it('uses the split Desktop client controllers instead of the removed runtime bundle', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      dsh: { client: { inject: string[] } }
    }

    expect(packageJson.dsh.client.inject).not.toContain('@deepseek-ai/dsh-client-runtime')
    expect(packageJson.dsh.client.inject).not.toContain('@deepseek-ai/dsh-client-ui-primitives')
    expect(packageJson.dsh.client.inject).not.toContain('@deepseek-ai/dsh-client-ui-slots')
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-api-session-controller')
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-api-workspace-controller')
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-api-remotes')
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-client-ui-session')
  })

  // dsh.client.inject is the client module graph's readiness declaration: every
  // package owning a service this plugin injects, or a Slot it registers into,
  // must be listed or the entry can apply before that owner mounts. Desktop's
  // own client-ui-deliverables — the other 'conversation.chat.turnTail'
  // occupant — declares exactly this pair alongside the conversation seats.
  it('declares the owners of the chat Slots and the slots service', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as {
      dsh: { client: { inject: string[] } }
    }
    const client = await readFile(join(root, 'src/client/index.tsx'), 'utf8')

    expect(client).toContain("slots.inject('conversation.chat.node'")
    expect(client).toContain("slots.inject('conversation.chat.turnTail'")
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-client-ui-chat')
    expect(packageJson.dsh.client.inject).toContain('@deepseek-ai/dsh-client-ui-renderer')
  })

  // cordis throws on reading an undeclared `remote.*` service. The throw lands
  // in a Slot entry's inject, the Host drops the entry, and the whole live
  // Claude transcript silently never renders.
  it('injects every remote service the client reads', async () => {
    const client = await readFile(join(root, 'src/client/index.tsx'), 'utf8')
    const declared = /export const inject = \[([^\]]*)\]/u.exec(client)?.[1] ?? ''
    const reads = new Set([...client.matchAll(/\bremote\??\.(\w+)/gu)].map(match => `remote.${match[1]}`))
    expect(reads.size).toBeGreaterThan(0)
    for (const service of reads) expect(declared).toContain(`'${service}'`)
  })

  // Renderer failures reach nobody on their own: the Host catches a crashed
  // Slot entry, drops it, and still reports a healthy boot. Losing this wiring
  // would return the plugin to failing invisibly, which is what made every
  // Desktop 2.0 breakage here cost hours to find.
  it('reports renderer failures and boot drift to the Host log', async () => {
    const [client, host] = await Promise.all([
      readFile(join(root, 'src/client/index.tsx'), 'utf8'),
      readFile(join(root, 'src/index.ts'), 'utf8'),
    ])

    expect(client).toContain('createClaudeDiagnosticsReporter()')
    expect(client).toContain('claudeBootCheckFindings(')
    // The composer properties are scoped to the Host's composer subtree, so a
    // probe on the document root reports them missing forever.
    expect(client).toContain('watchClaudeComposerBar(')
    expect(client).not.toContain('document.documentElement).getPropertyValue')
    // Not just the diff overlay: onEntryError has to report before it recovers.
    expect(client).toMatch(/onEntryError\(\(key, entry, error\)/u)
    expect(client).toContain("diagnostics.report('slot-entry-crashed'")
    expect(host).toContain('registerClaudeClientDiagnosticsRoute(webCtx)')
  })

  it('uses the npm package name in the DSH host and browser bundles', async () => {
    const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')) as { name: string }
    const [patch, buildConfig] = await Promise.all([
      readFile(join(root, 'cordis.patch.yml'), 'utf8'),
      readFile(join(root, 'tsdown.config.ts'), 'utf8'),
    ])

    expect(patch).toContain(`name: '${packageJson.name}'`)
    expect(patch).not.toMatch(/^\s+name: (?:dsh-claude|@\S+)\s*$/mu)
    expect(buildConfig).toContain(`id: \"${packageJson.name}\"`)
    expect(buildConfig).not.toContain('id: \"dsh-claude\"')
  })

  it('converts aliased ESM imports into valid ModuleLoader require bindings', () => {
    const wrapDshClientModule = Reflect.get(buildConfigModule, 'wrapDshClientModule') as ((code: string) => string) | undefined
    const source = [
      'import { Fragment as Fragment$1, jsx, jsxs } from "react/jsx-runtime";',
      'const name = "dsh-claude-client";',
      'export { name };',
    ].join('\n')

    expect(wrapDshClientModule).toBeTypeOf('function')
    const wrapped = wrapDshClientModule?.(source)
    expect(wrapped).toContain('window.__ModuleLoader__.load')
    expect(wrapped).toContain('var { Fragment: Fragment$1, jsx, jsxs } = require("react/jsx-runtime");')
    expect(wrapped).not.toContain('var { Fragment as Fragment$1')
  })
})
