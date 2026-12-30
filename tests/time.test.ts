// Typed clock times. Run: node --test tests/time.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { atDate, dayOffset, hmDay, parseClock, resolveClockForDay } from '../src/core/time.ts'

test('parseClock reads the ways people type a time', () => {
  for (const [typed, want] of [
    ['745', '07:45'],
    ['0745', '07:45'],
    ['7:45', '07:45'],
    ['7.45', '07:45'],
    ['7:45pm', '19:45'],
    ['7 pm', '19:00'],
    ['12am', '00:00'],
    ['12:30 PM', '12:30'],
    ['1930', '19:30'],
    ['19h30', '19:30'],
    ['7', '07:00'],
    ['7:5', '07:05'],
    ['24:00', '00:00'],
  ])
    assert.equal(parseClock(typed), want, typed)
})

test('parseClock refuses what is not a time', () => {
  for (const typed of ['', 'soon', '25:00', '7:75', '13pm', '12345', '-3'])
    assert.equal(parseClock(typed), null, typed)
})

test('resolveClockForDay places 00:00 on tonight when added in evening or after 23:55', () => {
  const d = '2026-12-30'
  const nextMidnight = atDate('00:00', '2026-12-31')
  const sameMidnight = atDate('00:00', d)
  // After an evening task (23:55)
  assert.equal(resolveClockForDay('00:00', d, { latestItemMs: atDate('23:55', d) }), nextMidnight)
  // In the evening on today (19:24)
  assert.equal(resolveClockForDay('00:00', d, { now: atDate('19:24', d) }), nextMidnight)
  // Past-midnight bedtime (01:00 tomorrow)
  assert.equal(
    resolveClockForDay('00:30', d, { bedMs: atDate('01:00', '2026-12-31') }),
    atDate('00:30', '2026-12-31'),
  )
  // Already in early morning (00:30) adding 01:00 stays on the same morning
  assert.equal(
    resolveClockForDay('01:00', d, { now: atDate('00:30', d), bedMs: atDate('02:00', '2026-12-31') }),
    atDate('01:00', d),
  )
  // Morning on a blank future day with normal bedtime stays on that morning
  assert.equal(resolveClockForDay('00:00', d, { bedMs: atDate('23:00', d) }), sameMidnight)
})

test('dayOffset and hmDay flag finish times that cross midnight', () => {
  const d = '2026-12-30'
  assert.equal(dayOffset(atDate('23:30', d), d), 0)
  assert.equal(hmDay(atDate('23:30', d), d), '23:30')
  assert.equal(dayOffset(atDate('00:25', '2026-12-31'), d), 1)
  assert.equal(hmDay(atDate('00:25', '2026-12-31'), d), '00:25 (+1d)')
  assert.equal(dayOffset(atDate('13:11', '2026-12-31'), d), 1)
  assert.equal(hmDay(atDate('13:11', '2026-12-31'), d), '13:11 (+1d)')
})
