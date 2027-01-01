// One set of answers, and when finishing feels bigger (src/core/answers.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BUZZ, lastMustDo } from '../src/core/answers.ts'

const sum = (p: readonly number[]) => p.reduce((a, b) => a + b, 0)
const t = (status: string, optional = false) => ({ status, optional })

test('no answer to a tap is longer than a quarter of a second, and each is its own', () => {
  for (const [k, p] of Object.entries(BUZZ)) if (k !== 'alarm') assert.ok(sum(p) <= 250, k)
  const all = Object.values(BUZZ).map(String)
  assert.equal(new Set(all).size, all.length)
  assert.ok(sum(BUZZ.done) > sum(BUZZ.saved))
  assert.ok(sum(BUZZ.big) > sum(BUZZ.done))
})
test('the last must-do feels bigger, whatever optional things are left', () => {
  const a = t('done'),
    b = t('done')
  assert.equal(lastMustDo(b, [a, b, t('todo', true)]), true)
  assert.equal(lastMustDo(b, [a, b, t('dropped')]), true)
  assert.equal(lastMustDo(b, [a, b, t('todo')]), false)
  // one task is not a whole day, and an optional one doesn't finish it a second time
  assert.equal(lastMustDo(a, [a]), false)
  const extra = t('done', true)
  assert.equal(lastMustDo(extra, [a, b, extra]), false)
})
