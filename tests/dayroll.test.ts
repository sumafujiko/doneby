// Days that run past midnight (src/core/dayroll.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carryOver } from '../src/core/dayroll.ts'

const H = 36e5,
  now = Date.UTC(2026, 0, 2, 2) // 02:00

test('a night plan still under way carries on past midnight', () => {
  const y = { startedAt: now - 6 * H, items: [{ status: 'done', doneAt: now - H }, { status: 'todo' }] }
  assert.equal(carryOver(y, now), true)
})

test('a finished, untouched or never started day does not', () => {
  assert.equal(
    carryOver({ startedAt: now - 6 * H, items: [{ status: 'done', doneAt: now - H }] }, now),
    false,
  )
  assert.equal(carryOver({ startedAt: now - 20 * H, items: [{ status: 'todo' }] }, now), false)
  assert.equal(carryOver({ items: [{ status: 'todo' }] }, now), false)
  assert.equal(carryOver(null, now), false)
})
