import { defineConfig } from 'tsdown'

export function wrapDshClientModule(code: string): string {
  const importPattern = /import\s+\{([^}]+)\}\s+from\s+"([^"]+)";?\n?/g
  const imports = [...code.matchAll(importPattern)]
  if (imports.length === 0) return code
  const replaced = code.replace(importPattern, '')
  const requires = imports.map(([, bindings, module]) => {
    const objectBindings = bindings
      .split(',')
      .map(binding => {
        const match = binding.trim().match(/^(.+?)\s+as\s+(.+)$/)
        return match === null ? binding.trim() : `${match[1]}: ${match[2]}`
      })
      .join(', ')
    return `\t\tvar { ${objectBindings} } = require("${module}");`
  }).join('\n')
  const exports = replaced.match(/export\s*\{([^}]+)\};?\n?/m)
  const exportNames = exports ? exports[1].split(',').map(n => n.trim().split(' as ').pop()!.trim()).filter(Boolean) : []
  const body = replaced.replace(/export\s*\{[^}]+\};?\n?/m, '')
  const assigns = exportNames.map(n => `\t\tmodule.exports.${n} = ${n};`).join('\n')
  return `window.__ModuleLoader__.load({\n\tid: "dsh-claude-link",\n\tfactory: (require) => {\n\t\tvar module = { exports: {} };\n\t\tvar exports = module.exports;\n${requires}\n${body.replace(/^/gm, '\t\t')}${assigns}\n\t\treturn module.exports;\n\t}\n});`
}

export default defineConfig([
  {
    entry: {
      index: 'src/index.ts',
      'preset-route': 'src/preset-route.ts',
      bin: 'src/bin.ts',
    },
    outDir: 'lib',
    format: 'esm',
    dts: true,
    sourcemap: true,
    clean: true,
    deps: { neverBundle: [/^@deepseek-ai\//, /^@anthropic-ai\//] },
  },
  {
    // Runs on its own outside the Host: node lib/keeper.mjs <dir>. Built apart
    // from the plugin: a chunk shared with it took the entry check of the
    // keeper along, and `node lib/keeper.mjs` then exited without a word.
    entry: { keeper: 'src/keeper.ts' },
    outDir: 'lib',
    format: 'esm',
    dts: true,
    sourcemap: true,
    clean: false,
    plugins: [{
      name: 'keeper-stands-alone',
      generateBundle(_options, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== 'chunk' || !chunk.fileName.endsWith('.mjs')) continue
          const near = chunk.imports.filter(name => !name.startsWith('node:'))
          if (near.length > 0) this.error(`${chunk.fileName} imports ${near.join(', ')}: the keeper must run on its own`)
        }
      },
    }],
  },
  {
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'esm',
    platform: 'browser',
    format: 'esm',
    plugins: [{
      name: 'dsh-module-loader',
      renderChunk: {
        order: 'post',
        handler(code, chunk) {
          if (chunk.fileName.endsWith('.d.ts')) return code
          return wrapDshClientModule(code)
        },
      },
    }],
    sourcemap: true,
    // The Host resolves only its own packages and React for this bundle, so
    // everything else — the review comment renderer's Markdown and sanitizer —
    // must be inlined rather than left as a bare import the browser cannot
    // resolve. The module wrapper only rewrites named imports, so a stray
    // external default import would not even parse.
    deps: {
      neverBundle: [/^@deepseek-ai\//, /^react(?:\/.*)?$/, /^react-dom(?:\/.*)?$/],
      alwaysBundle: [/^marked$/, /^dompurify$/],
    },
  },
])
