// Translations keep their {placeholders} and are safe to show. Missing ones are only listed (scripts/missing-texts.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import './load.ts'
import type { Item } from '../src/core/types.ts'
import { NAMES } from '../src/core/names.ts'
import { TEXTS } from '../src/core/texts.ts'
import { laterMd, missingTexts, textsIn } from '../scripts/missing-texts.ts'

const { hasText, txt, useTexts } = await import('../src/core/txt.ts')
const { EXTRAS } = await import('../src/core/content.ts')
const { moduleIdOf } = await import('../src/core/modules.ts')

const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()

test('a text without a translation is listed, never a failure', t => {
  const m = missingTexts()
  if (m.texts.size || m.labels.length)
    t.diagnostic(m.texts.size + ' texts and ' + m.labels.length + ' labels to translate later')
  const md = laterMd({
    texts: new Map([['Hello {n}', 'src/a.ts']]),
    labels: ['ja · x: Y'],
    notes: ['z.md (ja, de)'],
  })
  for (const w of [
    '## src/a.ts',
    '`Hello {n}`',
    'ja · x: Y',
    'z.md (ja, de)',
    '**1 texts, 1 labels, 1 patch notes.**',
  ])
    assert.ok(md.includes(w), w)
})

test('the list finds the texts in the code', () => {
  assert.deepEqual(textsIn("tx('One') + tx(a === 'no' ? 'Two' : \"It's three\", { n: 'not this' })"), [
    'One',
    'Two',
    "It's three",
  ])
})

test('translations keep the placeholders and are safe to put in the page', () => {
  for (const [en, row] of [...Object.entries(TEXTS), ...Object.entries(NAMES)]) {
    assert.equal(row.length, 2, en)
    for (const s of row) {
      assert.ok(s.trim(), en)
      assert.deepEqual(params(s), params(en), en + ' → ' + s)
      assert.ok(!/[<>"]/.test(s), s)
    }
  }
})

test('activities are known in every language before the sentences are loaded', () => {
  assert.equal(txt('de', '{n} tasks', { n: 3 }), '3 tasks')
  assert.ok(!hasText('{n} tasks'))
  for (const [en, row] of Object.entries(NAMES)) {
    assert.equal(txt('de', en), row[1])
    assert.ok(!TEXTS[en], en + ' has two rows')
  }
  // a day planned in German belongs to the same activity when the app is in English
  const x = EXTRAS.find(e => e.id && !e.k && NAMES[e.t])!
  assert.equal(moduleIdOf({ id: 'a', k: 'c', t: NAMES[x.t][1] } as Item), x.id)
})

test('texts.ts is on its own, so English never loads it', () => {
  const src = readFileSync('src/core/texts.ts', 'utf8')
  assert.ok(!/^import/m.test(src))
  const app = readdirSync('src', { recursive: true }) as string[]
  for (const f of app.filter(f => f.endsWith('.ts')))
    assert.ok(
      !/^(import|export) .* from '.*\/(texts|stats\/stats|\.\/stats\/stats)'/m.test(
        readFileSync('src/' + f, 'utf8').replace(/^import type.*$/gm, ''),
      ),
      f + ' brings the texts or Stats into the first script',
    )
})

test('txt fills in values and falls back to English', () => {
  useTexts(TEXTS)
  assert.equal(txt('de', '{n} tasks', { n: 3 }), '3 Aufgaben')
  assert.equal(txt('ja', '{n} tasks', { n: 3 }), '3件')
  assert.equal(txt('en', '{n} tasks', { n: 3 }), '3 tasks')
  assert.equal(txt('de', 'no such text'), 'no such text')
  assert.equal(txt('ja', 'no {n} text', { n: 2 }), 'no 2 text')
})

test('every text of My day, and of what opens from it, is there in Japanese', () => {
  const MY_DAY =
    /^src\/(core\/(myDay|handover|ask|exchange)|features\/(myday|timeline)\/\w+|features\/io\/(talk|ways|io|quickAsk)|features\/edit\/playLine|features\/now\/(rounds|todayTree)|features\/states\/states|features\/trackers\/(logIt|quickLog)|features\/sheets\/add|features\/times\/times|features\/spine\/zoom)\.ts$|^built-in/
  assert.deepEqual(
    [...missingTexts().texts].filter(([, where]) => MY_DAY.test(where)),
    [],
  )
})
test('My day says the same on a phone and on a PC, and every question is there in Japanese', () => {
  const read = (f: string) => readFileSync('src/features/' + f + '.ts', 'utf8'),
    src = ['myday/myDay', 'myday/steps', 'timeline/live', 'timeline/pick', 'details/signs'].map(read)
  for (const t of src.flatMap(textsIn))
    assert.doesNotMatch(t, /\b(below|above|beside|left|right|under)\b/i, t)
  const asked = /QUESTIONS[^=]*= \{([\s\S]*?)\n\}/.exec(src[0])![1].match(/'[^']+'/g)!
  assert.equal(asked.length, 4)
  for (const q of asked) assert.ok(TEXTS[q.slice(1, -1)], q)
})
