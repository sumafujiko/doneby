// Every text the app shows exists in Japanese and German, with the same {placeholders}.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { TEXTS, txt } from '../src/core/texts.ts'
import { RARITIES, TREE_STYLES, TREE_THEMES } from '../src/core/themes.ts'
import { DEF, EXTRAS, REASONS, STARTER, THEMES } from '../src/core/content.ts'
import { COFFEE_FIELDS } from '../src/core/coffee.ts'
import { STARTER_GROUPS } from '../src/core/plans.ts'
import { AVATARS } from '../src/core/avatars.ts'
import { LOOKS } from '../src/core/looks.ts'
import { SPRITES } from '../src/core/sprites.ts'
import { LEVEL_UNLOCKS, RANK_TITLES } from '../src/core/xp.ts'
import { BREAK_KINDS } from '../src/core/breaks.ts'

const files = readdirSync('src', { recursive: true })
  .filter(f => f.endsWith('.ts') && !f.endsWith('lang.ts'))
  .map(f => 'src/' + f)

/** The string literals in the first argument of each tx( … ) call, except ones it compares with. */
function textsIn(src: string): string[] {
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
    for (const l of arg.matchAll(/(===\s*|\[\s*)?'((?:[^'\\]|\\.)*)'/g)) if (!l[1]) out.push(l[2])
  }
  return out
}

const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()

test('every text in the code is translated', () => {
  const missing = files.flatMap(f =>
    textsIn(readFileSync(f, 'utf8'))
      .filter(t => !TEXTS[t])
      .map(t => f + ': ' + t),
  )
  assert.deepEqual([...new Set(missing)], [])
})

test('the built-in names are translated', () => {
  const names: (string | undefined)[] = [
    ...[...Object.values(DEF), ...EXTRAS, ...STARTER, ...STARTER_GROUPS.flatMap(g => g.items)].flatMap(c => [
      c.t,
      c.d,
      'cat' in c ? String(c.cat) : '',
      's' in c && c.s ? String(c.s[0]) : '',
    ]),
    ...STARTER_GROUPS.map(g => g.name),
    ...(REASONS as string[]),
    ...THEMES.map(t => String(t[0])),
    ...COFFEE_FIELDS.map(f => f.label),
    ...BREAK_KINDS.flatMap(b => [b.name, b.prompt]),
    ...RARITIES.flatMap(t => [t.name, t.hint]),
    ...[...LOOKS, ...SPRITES].flatMap(t => [t.name, t.blurb]),
    ...[...AVATARS, ...RANK_TITLES].map(t => t.name),
    ...LEVEL_UNLOCKS.flatMap(u => u.items),
    ...[...TREE_STYLES, ...TREE_THEMES].flatMap(t => [t.name, t.blurb]),
  ]
  assert.deepEqual(
    [...new Set(names)].filter(n => n && !TEXTS[n]),
    [],
  )
})

test('the page itself (index.html) is translated', () => {
  const page = readFileSync('index.html', 'utf8').replace(/^[\s\S]*<body>/, '')
  const texts = [
    ...[...page.matchAll(/(?:aria-label|title|placeholder)="([^"]+)"/g)].map(m => m[1]),
    ...[...page.matchAll(/class="hdName">([^<]+)</g)].map(m => m[1]),
  ]
  assert.deepEqual(
    texts.map(t => t.replace('&amp;', '&')).filter(t => !TEXTS[t]),
    [],
  )
})

test('translations keep the placeholders and are safe to put in the page', () => {
  for (const [en, row] of Object.entries(TEXTS)) {
    assert.equal(row.length, 2, en)
    for (const s of row) {
      assert.ok(s.trim(), en)
      assert.deepEqual(params(s), params(en), en + ' → ' + s)
      assert.ok(!/[<>"]/.test(s), s)
    }
  }
})

test('txt fills in values and falls back to English', () => {
  assert.equal(txt('de', '{n} tasks', { n: 3 }), '3 Aufgaben')
  assert.equal(txt('ja', '{n} tasks', { n: 3 }), '3件')
  assert.equal(txt('en', '{n} tasks', { n: 3 }), '3 tasks')
  assert.equal(txt('de', 'no such text'), 'no such text')
})
