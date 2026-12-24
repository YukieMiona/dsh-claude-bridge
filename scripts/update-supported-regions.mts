// Makes src/supported-regions.ts from the names on Anthropic's page of
// supported regions, copied into a text file, one name for each line:
//
//   node --experimental-strip-types scripts/update-supported-regions.mts <names.txt> "<effective date>"
//
// It fails when a name has no region code, so that no country is left out unseen.
import { readFileSync, writeFileSync } from 'node:fs'

const SOURCE = 'https://www.anthropic.com/legal/supported-regions'

/** Names the page writes differently from `Intl.DisplayNames`. */
const OTHER_NAMES: Readonly<Record<string, string>> = {
  'Cabo Verde': 'CV',
  'Congo (Brazzaville)': 'CG',
  'Congo, Democratic Republic of (DRC)': 'CD',
  'Czechia (Czech Republic)': 'CZ',
  'Palestine': 'PS',
  'Türkiye (Turkey)': 'TR',
  'Ukraine (except Crimea, Donetsk, Kherson, Luhansk, and Zaporizhzhia regions)': 'UA',
  'United States of America': 'US',
}

/** The page says that the territories of a listed country are supported. */
const TERRITORIES: Readonly<Record<string, readonly string[]>> = {
  AU: ['CC', 'CX', 'HM', 'NF'],
  DK: ['FO', 'GL'],
  FI: ['AX'],
  FR: ['BL', 'GF', 'GP', 'MF', 'MQ', 'NC', 'PF', 'PM', 'RE', 'TF', 'WF', 'YT'],
  GB: ['AI', 'BM', 'FK', 'GG', 'GI', 'GS', 'IM', 'IO', 'JE', 'KY', 'MS', 'PN', 'SH', 'TC', 'VG'],
  NL: ['AW', 'BQ', 'CW', 'SX'],
  NO: ['BV', 'SJ'],
  NZ: ['CK', 'NU', 'TK'],
  US: ['AS', 'GU', 'MP', 'PR', 'UM', 'VI'],
}

const plain = (name: string): string => name.normalize('NFC').replaceAll('&', 'and').replaceAll('’', "'").replace(/^St\. /u, 'Saint ').replace(/and Grenadines$/u, 'and the Grenadines').toLowerCase()

function codesByName(): Map<string, string> {
  const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
  const codes = new Map<string, string>()
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
  for (const code of letters.flatMap(first => letters.map(second => first + second))) {
    // A withdrawn code (BU) has the name of the one that took its place (MM).
    if (Intl.getCanonicalLocales(`und-${code}`)[0] !== `und-${code}`) continue
    const name = names.of(code)
    if (name !== undefined && !codes.has(plain(name))) codes.set(plain(name), code)
  }
  return codes
}

const [file, effective] = process.argv.slice(2)
if (file === undefined || effective === undefined) throw new Error('usage: update-supported-regions.mts <names.txt> "<effective date>"')

const codes = codesByName()
const listed = new Set<string>()
const unknown: string[] = []
for (const name of readFileSync(file, 'utf8').split('\n').map(line => line.trim()).filter(line => line !== '')) {
  const code = OTHER_NAMES[name] ?? codes.get(plain(name))
  if (code === undefined) unknown.push(name)
  else listed.add(code)
}
if (unknown.length > 0) throw new Error(`no region code for: ${unknown.join('; ')}`)

const supported = new Set(listed)
for (const code of listed) for (const territory of TERRITORIES[code] ?? []) supported.add(territory)
const rows: string[] = []
const sorted = [...supported].sort()
for (let at = 0; at < sorted.length; at += 14) rows.push(`  ${sorted.slice(at, at + 14).map(code => `'${code}'`).join(', ')},`)

writeFileSync(new URL('../src/supported-regions.ts', import.meta.url), `// Made by scripts/update-supported-regions.mts: do not edit by hand.
// Source: ${SOURCE}
// Effective: ${effective}
//
// ISO 3166-1 alpha-2 codes: ${String(listed.size)} listed countries and ${String(supported.size - listed.size)} of their territories.
// UA is here because the page names Ukraine. It excludes some regions of
// Ukraine, and a country code cannot tell them apart.

export const SUPPORTED_REGIONS: ReadonlySet<string> = new Set([
${rows.join('\n')}
])
`)
console.log(`src/supported-regions.ts: ${String(listed.size)} countries, ${String(supported.size)} codes`)
