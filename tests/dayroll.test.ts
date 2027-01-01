// Which day it is: it doesn't end at midnight (src/core/dayroll.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { carryOver, dayNow, maybeSlept, nightEnds, type RollInfo } from '../src/core/dayroll.ts'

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

test('a clock left running keeps its day open until somebody said how it ended', () => {
  const y = { startedAt: now - 20 * H, items: [{ status: 'done', doneAt: now - 14 * H }, { status: 'todo' }] }
  assert.equal(carryOver(y, now), false)
  assert.equal(carryOver(y, now, true), true)
  assert.equal(carryOver({ ...y, items: [{ status: 'done', doneAt: now - 14 * H }] }, now, true), false)
  const morning = at(8, { oldDay: y, running: now - 3 * H }) // started at 23:00, opened at 8:00
  assert.equal(dayNow(morning), 'old')
  assert.equal(maybeSlept(morning), true)
  assert.equal(maybeSlept(at(8, { oldDay: y, running: now + 4 * H })), false) // started two hours ago
  assert.equal(dayNow({ ...morning, newDay: { wokeAt: now } }), 'new')
})

const at = (hour: number, o: Partial<RollInfo> = {}): RollInfo => ({
  today: 'new',
  yesterday: 'old',
  newDay: null,
  oldDay: null,
  used: true,
  now: now + (hour - 2) * H,
  clock: hour * 60,
  ...o,
})
const running = {
  startedAt: now - 6 * H,
  items: [{ status: 'done', doneAt: now - 4 * H }, { status: 'todo' }],
}

test('after midnight it is still the same day, whatever is left on it', () => {
  assert.equal(dayNow(at(0.5)), 'old')
  assert.equal(dayNow(at(3, { oldDay: { startedAt: 1, items: [{ status: 'done', doneAt: 2 }] } })), 'old')
  assert.equal(dayNow(at(0.5, { newDay: { items: [{ status: 'todo' }] } })), 'old')
})
test('it is the new day once it was started, or the wake-up was noted', () => {
  assert.equal(dayNow(at(0.5, { choice: { date: 'new', at: now } })), 'new')
  assert.equal(dayNow(at(3, { newDay: { wokeAt: now, items: [] } })), 'new')
  assert.equal(dayNow(at(3, { newDay: { startedAt: now, items: [] }, oldDay: running })), 'new')
})
test('someone new starts on the date of the calendar', () => {
  assert.equal(dayNow(at(0.5, { used: false })), 'new')
})
test('in the morning the new day comes by itself, unless a plan is still under way', () => {
  assert.equal(dayNow(at(7)), 'new')
  assert.equal(dayNow(at(7, { oldDay: running })), 'old')
  assert.equal(dayNow(at(7, { choice: { date: 'old', at: now } })), 'old')
  assert.equal(dayNow(at(23, { choice: { date: 'old', at: now } })), 'new')
})
test('a plan still under way after a night without a touch: it asks, once', () => {
  assert.equal(maybeSlept(at(7, { oldDay: running })), true)
  assert.equal(maybeSlept(at(7, { oldDay: running, choice: { date: 'old', at: now } })), false)
  assert.equal(maybeSlept(at(2, { oldDay: running })), false)
  const busy = { startedAt: now, items: [{ status: 'done', doneAt: now + 4 * H }, { status: 'todo' }] }
  assert.equal(maybeSlept(at(7, { oldDay: busy })), false)
})
test('the night ends before the usual wake-up, within reason', () => {
  assert.deepEqual(
    [nightEnds(), nightEnds('09:00'), nightEnds('05:00'), nightEnds('15:00')],
    [300, 420, 240, 600],
  )
})
