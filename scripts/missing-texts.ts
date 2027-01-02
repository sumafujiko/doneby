// Which texts have no Japanese or German yet. Translations wait for one later round, so this is a list and never a
// failure: the app shows the English there. `node scripts/missing-texts.ts` (also part of `npm run build`) writes the
// list to docs/TRANSLATE-LATER.md.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { AVATARS } from '../src/core/avatars.ts'
import { BREAK_KINDS } from '../src/core/breaks.ts'
import { COFFEE_FIELDS } from '../src/core/coffee.ts'
import { COMPANIONS } from '../src/core/companions.ts'
import { DEF, EXTRAS, STARTER, THEMES } from '../src/core/content.ts'
import { DICTS, type MsgKey } from '../src/core/i18n.ts'
import { LOOKS } from '../src/core/looks.ts'
import { STARTER_GROUPS } from '../src/core/plans.ts'
import { NAMES } from '../src/core/names.ts'
import { TEXTS as SENTENCES } from '../src/core/texts.ts'
import { RARITIES } from '../src/core/themes.ts'
import { LEVEL_UNLOCKS, RANK_TITLES } from '../src/core/xp.ts'

const TEXTS = { ...NAMES, ...SENTENCES }
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f: string) => readFileSync(resolve(root, f), 'utf8').replace(/\r\n/g, '\n')
const list = (dir: string) => (readdirSync(resolve(root, dir), { recursive: true }) as string[]).sort()

/** The string literals in the first argument of each tx( … ) call, except ones it compares with. */
export function textsIn(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/\btx\(/g)) {
    let i = m.index + m[0].length,
      depth = 0,
      quote = '',
      arg = ''
    for (; i < src.length; i++) {
      const c = src[i]
      if (quote) {
        arg += c
        if (c === '\\') arg += src[++i]
        else if (c === quote) quote = ''
        continue
      }
      if ('\'"`'.includes(c)) quote = c
      else if ('([{'.includes(c)) depth++
      else if (')]}'.includes(c)) {
        if (!depth) break
        depth--
      } else if (c === ',' && !depth) break
      arg += c
    }
    for (const l of arg.matchAll(/(===\s*|\[\s*)?(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g))
      if (!l[1]) out.push((l[2] ?? l[3]).replace(/\\(['"])/g, '$1'))
  }
  return out
}

/** Names that come with the app: activities, themes, breaks, profile icons, notes about a pasted plan. */
function builtIn(): string[] {
  const names: (string | undefined)[] = [
    ...[...Object.values(DEF), ...EXTRAS, ...STARTER, ...STARTER_GROUPS.flatMap(g => g.items)].flatMap(c => [
      c.t,
      c.d,
      'cat' in c ? String(c.cat) : '',
      's' in c && c.s ? String(c.s[0]) : '',
    ]),
    ...STARTER_GROUPS.map(g => g.name),
    ...THEMES.map(t => String(t[0])),
    ...COFFEE_FIELDS.map(f => f.label),
    ...BREAK_KINDS.flatMap(b => [b.name, b.prompt]),
    ...RARITIES.map(t => t.name),
    ...[...LOOKS, ...COMPANIONS].flatMap(t => [t.name, t.blurb]),
    ...[...AVATARS, ...RANK_TITLES].map(t => t.name),
    ...LEVEL_UNLOCKS.flatMap(u => u.items),
  ]
  return names.filter((n): n is string => !!n)
}

/** The page itself: its labels, and the names in the header. */
function page(): string[] {
  const html = read('index.html').replace(/^[\s\S]*<body>/, '')
  return [
    ...[...html.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)].map(m => m[1]),
    ...[...html.matchAll(/class="hdName">([^<]+)</g)].map(m => m[1]),
  ].map(t => t.replace('&amp;', '&'))
}

export interface Missing {
  /** English text → where it is used */
  texts: Map<string, string>
  /** 'ja · key: English' for the older labels in core/i18n.ts */
  labels: string[]
  /** patch notes without one of the languages */
  notes: string[]
}
export function missingTexts(): Missing {
  const texts = new Map<string, string>()
  const need = (t: string, where: string) => {
    if (/\p{L}/u.test(t) && !TEXTS[t] && !texts.has(t)) texts.set(t, where)
  }
  for (const f of list('src').filter(f => f.endsWith('.ts') && !f.endsWith('lang.ts')))
    for (const t of textsIn(read('src/' + f))) need(t, 'src/' + f.replaceAll('\\', '/'))
  page().forEach(t => need(t, 'index.html'))
  builtIn().forEach(t => need(t, 'built-in names'))
  // what doneby says about a pasted plan is kept as text in a table (core/format.ts, core/exchange.ts)
  for (const m of read('src/core/format.ts').matchAll(/^export const NOTES = \{([\s\S]*?)^\}/gm))
    for (const l of m[1].matchAll(/:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g))
      need((l[1] ?? l[2]).replace(/\\(['"])/g, '$1'), 'src/core/format.ts')
  // the groups of My day in simple words
  const groups = /export const GROUPS[^=]*= \{([\s\S]*?)^\}/m.exec(read('src/core/myDay.ts'))![1]
  for (const l of groups.matchAll(/name: '([^']+)'/g)) need(l[1], 'src/core/myDay.ts')
  for (const l of read('src/core/exchange.ts').matchAll(/^export const [A-Z_]+ = '((?:[^'\\]|\\.)*)'$/gm))
    need(l[1].replace(/\\(['"])/g, '$1'), 'src/core/exchange.ts')
  const labels = (['ja', 'de'] as const).flatMap(lang =>
    (Object.keys(DICTS.en) as MsgKey[])
      .filter(k => !DICTS[lang][k])
      .map(k => lang + ' · ' + k + ': ' + DICTS.en[k]),
  )
  const notes = list('changes')
    .filter(f => f.endsWith('.md') && !/readme\.md$/i.test(f))
    .flatMap(f => {
      const raw = read('changes/' + f),
        gone = ['ja', 'de'].filter(l => !new RegExp('^## ' + l + '\\s*$', 'm').test(raw))
      return gone.length ? [f + ' (' + gone.join(', ') + ')'] : []
    })
  return { texts, labels, notes }
}

export function laterMd(m = missingTexts()): string {
  const byFile = new Map<string, string[]>()
  for (const [t, where] of m.texts) byFile.set(where, [...(byFile.get(where) || []), t])
  const part = (title: string, lines: string[]) =>
    lines.length ? '\n## ' + title + '\n\n' + lines.map(l => '- ' + l).join('\n') + '\n' : ''
  return (
    `# Translate later

Texts without Japanese and German. The app shows them in English until one later round does them all.
Written by \`npm run translate:list\` (also part of \`npm run build\`); don't edit it by hand.

To translate: add a row \`'English': ['Japanese', 'German']\` to \`src/core/texts.ts\`, keep every \`{placeholder}\`, and run
the script again. Labels go into \`src/core/i18n.ts\`, patch notes into their own file in \`changes/\`.

**${m.texts.size} texts, ${m.labels.length} labels, ${m.notes.length} patch notes.**
` +
    [...byFile]
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([f, ts]) =>
        part(
          f,
          ts.map(t => '`' + t.replaceAll('`', "'").replace(/\\n/g, ' ') + '`'),
        ),
      )
      .join('') +
    part(
      'Labels (src/core/i18n.ts)',
      m.labels.map(l => '`' + l + '`'),
    ) +
    part('Patch notes (changes/)', m.notes)
  )
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = missingTexts()
  writeFileSync(resolve(root, 'docs/TRANSLATE-LATER.md'), laterMd(m), 'utf8')
  console.log('To translate later: ' + m.texts.size + ' texts, ' + m.labels.length + ' labels')
}
