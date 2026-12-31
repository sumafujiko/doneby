// Where a passing message goes (src/fx/place.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clearSpot } from '../src/fx/place.ts'

const phone = { w: 390, h: 844 }
const box = (t: number, b: number, cost = 100) => ({ l: 0, t, r: 390, b, cost })

test('a message sits at the bottom when nothing is there', () => {
  assert.equal(clearSpot(300, 48, phone, []).y, 776)
  assert.equal(clearSpot(300, 48, phone, [], 8).y, 788) // close to the tabs
})
test('it moves up past the buttons it would cover', () => {
  const s = clearSpot(300, 48, phone, [box(740, 844)])
  assert.ok(s.y + 48 < 740 && s.y > 640)
  assert.equal(s.cost, 0)
})
test('with no free place it covers a task before a button', () => {
  const s = clearSpot(300, 48, phone, [box(0, 400, 1), box(400, 844)])
  assert.ok(s.y + 48 <= 400)
})
