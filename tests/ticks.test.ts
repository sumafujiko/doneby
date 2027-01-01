// Clock-style spine tick hierarchy tests (src/core/ticks.ts).
// Run: node --test tests/ticks.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildClockTicks, formatTickLabel, isMajorHour, type TickSeg } from '../src/core/ticks.ts'

const H = 3_600_000
const M = 60_000

// Local midnight for a deterministic non-DST calendar day
const DAY0 = new Date(2026, 11, 15, 0, 0, 0, 0).getTime()
const DAY1 = DAY0 + 24 * H

test('formatTickLabel renders 00:00 at day start, HH:MM in-day, 24:00 at day end, and next-morning hours past midnight', () => {
  assert.equal(formatTickLabel(DAY0, DAY0, DAY1), '00:00')
  assert.equal(formatTickLabel(DAY0 + 3 * H, DAY0, DAY1), '03:00')
  assert.equal(formatTickLabel(DAY0 + 9 * H + 30 * M, DAY0, DAY1), '09:30')
  assert.equal(formatTickLabel(DAY0 + 21 * H, DAY0, DAY1), '21:00')
  assert.equal(formatTickLabel(DAY1, DAY0, DAY1), '24:00')
  assert.equal(formatTickLabel(DAY0 + 25 * H, DAY0, DAY1), '01:00')
  assert.equal(formatTickLabel(DAY0 + 26 * H + 15 * M, DAY0, DAY1), '02:15')
})

test('isMajorHour identifies every 3-hour clock mark (00, 03, 06, 09, 12, 15, 18, 21, 24)', () => {
  for (let h = 0; h <= 24; h++) {
    assert.equal(isMajorHour(DAY0 + h * H, DAY0), h % 3 === 0, `hour ${h}`)
  }
  assert.equal(isMajorHour(DAY0 + 9 * H + 30 * M, DAY0), false)
})

test('an hour mark under a sign on the spine (now, where the plan ends) keeps its line and loses its label', () => {
  const segs: TickSeg[] = [{ t0: DAY0, t1: DAY1, y0: 0, y1: 1440 }] // 1px a minute
  const at = (signs: number[], h: number) =>
    buildClockTicks({ segs, from: DAY0, to: DAY1, dayStartMs: DAY0, dayEndMs: DAY1, signs }).find(
      t => t.t === DAY0 + h * H,
    )
  assert.equal(at([DAY0 + 15 * H - 10 * M], 15)?.label, '')
  assert.equal(at([DAY0 + 15 * H - 28 * M], 15)?.label, '15:00')
  assert.equal(at([DAY0 + 20 * H + 50 * M], 21)?.label, '')
  assert.equal(at([], 21)?.label, '21:00')
})

test('sparse 24h day emits exactly 9 major labeled 3h ticks and 16 subtle unlabeled minor ticks', () => {
  // 24h fitted into 720px (30px/hour, 0.5px/min)
  const segs: TickSeg[] = [{ t0: DAY0, t1: DAY1, y0: 0, y1: 720 }]
  const ticks = buildClockTicks({ segs, from: DAY0, to: DAY1, dayStartMs: DAY0, dayEndMs: DAY1 })

  const majors = ticks.filter(t => t.kind === 'major')
  const minors = ticks.filter(t => t.kind === 'minor')
  const dynamics = ticks.filter(t => t.kind === 'dynamic')

  assert.deepEqual(
    majors.map(t => t.label),
    ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00', '24:00'],
  )
  assert.equal(minors.length, 16)
  assert.ok(minors.every(t => t.label === ''))
  assert.equal(dynamics.length, 0)
})

test('dynamic off-interval timestamps surface where tasks, breaks, or markers sit and skip collisions within 20px of major labels', () => {
  // 12h Day scale in 720px -> 60px/hour (1px/min)
  const from = DAY0 + 6 * H
  const to = DAY0 + 18 * H
  const segs: TickSeg[] = [{ t0: from, t1: to, y0: 0, y1: 720 }]

  const ticks = buildClockTicks({
    segs,
    from,
    to,
    dayStartMs: DAY0,
    dayEndMs: DAY1,
    anchors: [
      { t: DAY0 + 9 * H + 10 * M, source: 'task' }, // 10px from 09:00 major -> SKIP
      { t: DAY0 + 10 * H + 30 * M, source: 'task' }, // 90px from 09:00 & 12:00 -> SHOW
      { t: DAY0 + 10 * H + 35 * M, source: 'break' }, // 5px from 10:30 task -> SKIP
      { t: DAY0 + 11 * H + 45 * M, source: 'marker' }, // 15px from 12:00 major -> SKIP
      { t: DAY0 + 13 * H, source: 'task' }, // minor hour (60px from 12:00) -> SHOW dynamic, replacing unlabeled minor
      { t: DAY0 + 16 * H + 20 * M, source: 'marker' }, // 80px from 15:00 & 100px from 18:00 -> SHOW
    ],
  })

  const dynamics = ticks.filter(t => t.kind === 'dynamic')
  assert.deepEqual(
    dynamics.map(t => [t.label, t.source]),
    [
      ['10:30', 'task'],
      ['13:00', 'task'],
      ['16:20', 'marker'],
    ],
  )
  // Unlabeled minor tick at 13:00 was replaced by the dynamic task tick (no duplicate tick at 13:00)
  const at13 = ticks.filter(t => t.t === DAY0 + 13 * H)
  assert.equal(at13.length, 1)
  assert.equal(at13[0].kind, 'dynamic')
})

test('active markers take priority over tasks and breaks when two dynamic anchors are within 20px', () => {
  const from = DAY0 + 9 * H
  const to = DAY0 + 12 * H
  const segs: TickSeg[] = [{ t0: from, t1: to, y0: 0, y1: 180 }] // 1px/min

  const ticks = buildClockTicks({
    segs,
    from,
    to,
    dayStartMs: DAY0,
    dayEndMs: DAY1,
    anchors: [
      { t: DAY0 + 10 * H + 25 * M, source: 'break' },
      { t: DAY0 + 10 * H + 30 * M, source: 'task' },
      { t: DAY0 + 10 * H + 35 * M, source: 'marker' },
    ],
  })

  const dynamics = ticks.filter(t => t.kind === 'dynamic')
  assert.equal(dynamics.length, 1)
  assert.equal(dynamics[0].label, '10:35')
  assert.equal(dynamics[0].source, 'marker')
})

test('cross-container boundary guards prevent duplicate boundary ticks and cross-seam label collisions', () => {
  // #dayBefore: 00:00..09:10 at 0.5px/min (275px); #hours: 09:10..12:00 at 0.5px/min (85px)
  const split = DAY0 + 9 * H + 10 * M
  const before = buildClockTicks({
    segs: [{ t0: DAY0, t1: split, y0: 0, y1: 275 }],
    from: DAY0,
    to: split,
    dayStartMs: DAY0,
    dayEndMs: DAY1,
    excludeEnd: true,
    hasAfter: true,
  })
  const plan = buildClockTicks({
    segs: [{ t0: split, t1: DAY0 + 12 * H, y0: 0, y1: 85 }],
    from: split,
    to: DAY0 + 12 * H,
    dayStartMs: DAY0,
    dayEndMs: DAY1,
    anchors: [
      { t: split, source: 'task' }, // 09:10 is only 5px below 09:00 major in #dayBefore -> must skip!
      { t: DAY0 + 10 * H + 30 * M, source: 'task' }, // 45px from 09:00 & 45px from 12:00 -> show!
    ],
    hasBefore: true,
  })

  // 09:00 appears once (in #dayBefore)
  assert.equal(before.filter(t => t.label === '09:00').length, 1)
  // 09:10 skipped in #hours because virtual previous major (09:00) is only 5px above
  assert.deepEqual(
    plan.filter(t => t.kind === 'dynamic').map(t => t.label),
    ['10:30'],
  )
})

test('past-midnight active plan window renders 24:00 major tick and early-morning ticks cleanly', () => {
  const to = DAY0 + 26 * H // 02:00 next morning
  const segs: TickSeg[] = [{ t0: DAY0 + 21 * H, t1: to, y0: 0, y1: 300 }] // 60px/hr
  const ticks = buildClockTicks({
    segs,
    from: DAY0 + 21 * H,
    to,
    dayStartMs: DAY0,
    dayEndMs: DAY1,
    anchors: [{ t: DAY0 + 25 * H + 30 * M, source: 'marker' }], // 01:30 bedtime
  })
  assert.deepEqual(
    ticks.filter(t => t.kind === 'major').map(t => t.label),
    ['21:00', '24:00'],
  )
  assert.deepEqual(
    ticks.filter(t => t.kind === 'dynamic').map(t => t.label),
    ['01:30'],
  )
})
