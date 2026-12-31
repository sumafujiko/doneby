// Translations keep their {placeholders} and are safe to show. Missing ones are only listed (scripts/missing-texts.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TEXTS, txt } from '../src/core/texts.ts'
import { laterMd, missingTexts, textsIn } from '../scripts/missing-texts.ts'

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
  assert.equal(txt('ja', 'no {n} text', { n: 2 }), 'no 2 text')
})
