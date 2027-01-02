// What npm run holes answers: "No holes" only when it saw everything.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { report } from '../scripts/holes-report.ts'

const hole = { kind: 'hollow', at: 'div#a', px: 120, what: 'x', place: 'play', w: [390], in: ['phone/few'] }

test('everything seen and nothing found: no holes', () => {
  const r = report([], [], 40)
  assert.equal(r.code, 0)
  assert.match(r.text, /^\nNo holes: 40 different/)
})
test('stopped early: it fails and names what it did not see', () => {
  const r = report([], [{ place: 'stats › All', in: 'pc/many', why: 'no time left' }], 40)
  assert.equal(r.code, 1)
  assert.doesNotMatch(r.text, /No holes/)
  assert.match(r.text, /pc\/many {2}stats › All: no time left/)
  assert.match(r.text, /1 not seen/)
})
test('nothing opened at all is no answer either', () => assert.equal(report([], [], 0).code, 1))
test('a hole fails', () => {
  const r = report([hole], [], 40)
  assert.equal(r.code, 1)
  assert.match(r.text, /1 hole: 40/)
})
