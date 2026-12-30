// Tests for activity insights, rankings, plain-language patterns, and pre-event data unreliability.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item } from '../src/core/types.ts'

const { computeInsights } = (await import('../src/core/insights.ts')) as typeof import('../src/core/insights')

const M = 60000
let seq = 0

function makeEventsForDay(
  date: string,
  hour: number,
  act: string,
  name: string,
  planned: number,
  real: number,
  startMinOffset = 0,
): DayEvent[] {
  const [y, m, d] = date.split('-').map(Number)
  const start = Date.UTC(y, m - 1, d, hour, startMinOffset)
  const itemId = `${act}-${date}-${seq++}`
  return [
    {
      id: 'e' + seq++,
      v: 1,
      at: start,
      tz: 0,
      date,
      device: 'pc',
      type: 'started',
      itemId,
      activity: act,
      name,
      data: { planned },
    },
    {
      id: 'e' + seq++,
      v: 1,
      at: start + real * M,
      tz: 0,
      date,
      device: 'pc',
      type: 'finished',
      itemId,
      activity: act,
      name,
    },
  ]
}

const makeDay = (date: string, items: Partial<Item>[]): Day => ({
  date,
  startedAt: Date.UTC(2026, 4, 1, 9),
  coffee: [],
  items: items.map((x, i) => ({
    id: 'it' + i,
    k: 'read',
    t: 'Read',
    m: 25,
    w: 'mid',
    ic: '',
    status: 'done',
    ...x,
  })) as Item[],
})

test('treats pre-event days as unreliable and emits no patterns when reliable data is sparse', () => {
  const days = new Map<string, Day>([
    ['2026-05-01', makeDay('2026-05-01', [{ t: 'Read', m: 25, status: 'done' }])],
    ['2026-05-02', makeDay('2026-05-02', [{ t: 'Read', m: 25, status: 'done' }])],
    ['2026-05-03', makeDay('2026-05-03', [{ t: 'Read', m: 25, status: 'done' }])],
  ])
  // Only 1 reliable run on May 4
  const events = makeEventsForDay('2026-05-04', 9, 'read', 'Reading', 25, 45)
  const report = computeInsights(['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04'], days, events)

  assert.equal(report.eventHistorySince, '2026-05-04')
  assert.equal(report.preEventDays, 3)
  assert.equal(report.reliableRuns, 1)
  assert.equal(report.patterns.length, 0) // Not enough reliable data for pattern lines
  assert.ok(report.reliabilityNote && report.reliabilityNote.includes('3 days from before event history'))
})

test('computes per-activity insights, rankings, overrun/faster/skip/time-of-day patterns when enough data exists', () => {
  const dates = ['2026-05-04', '2026-05-05', '2026-05-06', '2026-05-07']
  const events: DayEvent[] = []
  for (const dt of dates) {
    // Reading consistently runs over: planned 25, takes 40 (in the morning at 09:00)
    events.push(...makeEventsForDay(dt, 9, 'read', 'Reading', 25, 40, 0))
    // Walk consistently finishes faster: planned 30, takes 18 (after 35m unplanned gap)
    events.push(...makeEventsForDay(dt, 10, 'walk', 'Walk', 30, 18, 15))
  }
  // Gym skipped 3 days in a row
  for (const dt of ['2026-05-05', '2026-05-06', '2026-05-07']) {
    const [y, m, d] = dt.split('-').map(Number)
    events.push({
      id: 'sk-' + dt,
      v: 1,
      at: Date.UTC(y, m - 1, d, 18, 0),
      tz: 0,
      date: dt,
      device: 'pc',
      type: 'skipped',
      itemId: 'gym-' + dt,
      activity: 'gym',
      name: 'Gym',
    })
  }

  const report = computeInsights(dates, new Map(), events)
  assert.equal(report.reliableDays, 4)
  assert.equal(report.reliableRuns, 8)

  const read = report.activities.find(a => a.key === 'read')!
  assert.equal(read.avgReal, 40)
  assert.equal(read.avgPlanned, 25)
  assert.equal(read.avgDiff, 15)

  const walk = report.activities.find(a => a.key === 'walk')!
  assert.equal(walk.avgReal, 18)
  assert.equal(walk.avgDiff, -12)

  assert.equal(report.rankings.mostTime[0].key, 'read')
  assert.equal(report.rankings.runsOver[0].key, 'read')
  assert.equal(report.rankings.mostSkipped[0].key, 'gym')

  const kinds = new Set(report.patterns.map(p => p.kind))
  assert.ok(kinds.has('overrun'))
  assert.ok(kinds.has('faster'))
  assert.ok(kinds.has('skipped'))
  assert.ok(kinds.has('sidetracked'))
  assert.ok(kinds.has('time-of-day'))
})
