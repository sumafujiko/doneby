// Stats only ever show measured time: a planned length is never passed off as a real one.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item } from '../src/core/types.ts'

const { addEvent } = (await import('../src/core/events.ts')) as typeof import('../src/core/events')
const { computeStats, plannedVsActual, realTime, hourlyHeatmap, activitySeries } =
  (await import('../src/core/stats.ts')) as typeof import('../src/core/stats')
const { computeInsights } = (await import('../src/core/insights.ts')) as typeof import('../src/core/insights')
const { dayHeat, classifyCalendarDay } =
  (await import('../src/core/history.ts')) as typeof import('../src/core/history')

const DATE = '2026-05-04'
const at = (h: number, m = 0) => new Date(2026, 4, 4, h, m).getTime()
const task = (id: string, m: number, more: Partial<Item> = {}): Item =>
  ({ id, k: id, t: id, m, w: 'mid', ic: '', status: 'done', doneAt: at(12), ...more }) as Item
const timed = (id: string, start: number, end: number, parent?: string) => {
  const data = parent ? { parent } : {}
  addEvent({ type: 'started', date: DATE, itemId: id, activity: id, name: id, at: start, data })
  addEvent({ type: 'finished', date: DATE, itemId: id, activity: id, name: id, at: end, data })
}

test('time spent is the measured time, not the planned length', () => {
  timed('desk', at(9), at(9, 50)) // planned 25, took 50
  timed('wash', at(10), at(10, 20))
  timed('teeth', at(10, 5), at(10, 10), 'wash')
  addEvent({ type: 'finished', date: DATE, itemId: 'tidy', activity: 'tidy', name: 'tidy', at: at(11) })
  const day: Day = {
    date: DATE,
    startedAt: at(9),
    coffee: [],
    items: [task('desk', 25), task('wash', 10), task('teeth', 3, { parent: 'wash' }), task('tidy', 90)],
  }
  const s = computeStats([DATE], new Map([[DATE, day]]))
  assert.equal(s.done, 4)
  assert.equal(s.untimed, 1, 'tidy was only ticked')
  const min = (k: string) => s.modules.find(g => g.key === k)!.minutes
  assert.equal(min('desk'), 50)
  assert.equal(min('tidy'), 0, 'its 90 planned minutes are not real')
  assert.equal(min('teeth'), 0, 'already inside the wash')
  assert.equal(s.minutes, min('desk') + min('wash'))
  assert.equal(realTime(day).total, s.minutes)
  assert.equal(realTime(day).byItem.has('tidy'), false)
})

test('a day from before the record keeps the times it showed before and never becomes not timed', () => {
  const d = '2024-02-03',
    a = new Date(2024, 1, 3, 9).getTime()
  const day: Day = {
    date: d,
    startedAt: a,
    coffee: [],
    items: [task('old', 30, { startAt: a, doneAt: a + 42 * 60000 }), task('older', 30, { doneAt: a })],
  }
  const s = computeStats([d], new Map([[d, day]]))
  assert.equal(s.minutes, 72)
  assert.equal(s.untimed, 0)
  assert.equal(realTime(day).byItem.get('old'), 42)
  assert.equal(realTime(day).byItem.get('older'), 30)
})

test('computeStats with explicit events, computeInsights, and dayHeat count a task done during another, but not its time', () => {
  const date = '2026-05-10'
  const M = 60000
  const base = Date.UTC(2026, 4, 10, 9, 0)
  const day: Day = {
    date,
    startedAt: base,
    coffee: [],
    items: [
      task('rd', 30, { k: 'read', t: 'Reading', doneAt: base + 40 * M }),
      task('tea', 1, { k: 'c', t: 'Tea', parent: 'rd', doneAt: base + 15 * M }),
    ],
  }
  const events: DayEvent[] = [
    {
      id: 'e10',
      v: 1,
      at: base,
      tz: 0,
      date,
      device: 'pc',
      type: 'started',
      itemId: 'rd',
      activity: 'read',
      name: 'Reading',
      data: { planned: 30 },
    },
    {
      id: 'e11',
      v: 1,
      at: base + 40 * M,
      tz: 0,
      date,
      device: 'pc',
      type: 'finished',
      itemId: 'rd',
      activity: 'read',
      name: 'Reading',
    },
    {
      id: 'e12',
      v: 1,
      at: base + 41 * M,
      tz: 0,
      date,
      device: 'pc',
      type: 'started',
      itemId: 'tea',
      activity: 'c',
      name: 'Tea',
      data: { planned: 1, parent: 'rd' },
    },
    {
      id: 'e13',
      v: 1,
      at: base + 46 * M,
      tz: 0,
      date,
      device: 'pc',
      type: 'finished',
      itemId: 'tea',
      activity: 'c',
      name: 'Tea',
      data: { parent: 'rd' },
    },
  ]

  const st = computeStats([date], new Map([[date, day]]), events)
  assert.equal(st.minutes, 40)
  assert.equal(st.modules.find(m => m.label === 'Tea')?.minutes, 0)

  const ins = computeInsights([date], new Map([[date, day]]), events)
  const tea = ins.activities.find(a => a.label === 'Tea')
  assert.deepEqual([tea?.doneCount, tea?.avgReal], [1, null])
  assert.equal(ins.activities.length, 2)

  const heat = dayHeat(day, 40)
  assert.equal(heat.done, 2)
  assert.equal(heat.total, 2)
  assert.equal(heat.minutes, 40)

  const cal = classifyCalendarDay(date, date, day, 40)
  assert.equal(cal.planned, 2)
  assert.equal(cal.plannedMinutes, 30)
})

test('plannedVsActual compares measured actual minutes against planned minutes per activity', () => {
  const rows = plannedVsActual([
    {
      date: '2026-05-04',
      module: 'read',
      name: 'Reading',
      status: 'done',
      plannedMinutes: 25,
      actualMinutes: 35,
    },
    {
      date: '2026-05-05',
      module: 'read',
      name: 'Reading',
      status: 'done',
      plannedMinutes: 25,
      actualMinutes: 20,
    },
    {
      date: '2026-05-05',
      module: 'walk',
      name: 'Walk',
      status: 'done',
      plannedMinutes: 30,
      actualMinutes: 25,
    },
    { date: '2026-05-05', module: 'untimed', name: 'Shower', status: 'done', plannedMinutes: 10 },
  ])
  assert.equal(rows.length, 2)
  assert.equal(rows[0].key, 'read')
  assert.equal(rows[0].planned, 50)
  assert.equal(rows[0].actual, 55)
  assert.equal(rows[0].diff, 5)
  assert.equal(rows[1].key, 'walk')
  assert.equal(rows[1].diff, -5)
})

test('hourlyHeatmap buckets sessions across 0..23 hours and finds the peak window', () => {
  const d1 = '2026-05-11'
  const d2 = '2026-05-12'
  const at1 = (h: number, m = 0) => new Date(2026, 4, 11, h, m).getTime()
  const at2 = (h: number, m = 0) => new Date(2026, 4, 12, h, m).getTime()
  const evs: DayEvent[] = [
    {
      id: 'h1',
      v: 1,
      at: at1(9, 30),
      tz: 0,
      date: d1,
      device: 'pc',
      type: 'started',
      itemId: 'a',
      activity: 'read',
      name: 'Reading',
    },
    {
      id: 'h2',
      v: 1,
      at: at1(10, 30),
      tz: 0,
      date: d1,
      device: 'pc',
      type: 'finished',
      itemId: 'a',
      activity: 'read',
      name: 'Reading',
    },
    {
      id: 'h3',
      v: 1,
      at: at2(10, 0),
      tz: 0,
      date: d2,
      device: 'pc',
      type: 'started',
      itemId: 'b',
      activity: 'code',
      name: 'Coding',
    },
    {
      id: 'h4',
      v: 1,
      at: at2(10, 45),
      tz: 0,
      date: d2,
      device: 'pc',
      type: 'finished',
      itemId: 'b',
      activity: 'code',
      name: 'Coding',
    },
  ]
  const day1: Day = { date: d1, startedAt: at1(9, 30), coffee: [], items: [task('a', 60)] }
  const day2: Day = { date: d2, startedAt: at2(10, 0), coffee: [], items: [task('b', 45)] }
  const hm = hourlyHeatmap(
    [d1, d2],
    new Map([
      [d1, day1],
      [d2, day2],
    ]),
    evs,
  )
  assert.equal(hm.hours.length, 24)
  assert.equal(hm.hours[9].minutes, 30)
  assert.equal(hm.hours[10].minutes, 75)
  assert.equal(hm.peakHour, 10)
  assert.equal(hm.hours[10].level, 4)
  assert.equal(hm.totalMinutes, 105)
  assert.equal(hm.parts.find(p => p.key === 'morning')?.pct, 100)
})

test('activitySeries produces per-day points for each active activity', () => {
  const d1 = '2026-05-11'
  const d2 = '2026-05-12'
  const at1 = (h: number, m = 0) => new Date(2026, 4, 11, h, m).getTime()
  const at2 = (h: number, m = 0) => new Date(2026, 4, 12, h, m).getTime()
  const evs: DayEvent[] = [
    {
      id: 's1',
      v: 1,
      at: at1(9, 0),
      tz: 0,
      date: d1,
      device: 'pc',
      type: 'started',
      itemId: 'r1',
      activity: 'read',
      name: 'Reading',
    },
    {
      id: 's2',
      v: 1,
      at: at1(9, 40),
      tz: 0,
      date: d1,
      device: 'pc',
      type: 'finished',
      itemId: 'r1',
      activity: 'read',
      name: 'Reading',
    },
    {
      id: 's3',
      v: 1,
      at: at2(18, 0),
      tz: 0,
      date: d2,
      device: 'pc',
      type: 'started',
      itemId: 'w1',
      activity: 'walk',
      name: 'Walk',
    },
    {
      id: 's4',
      v: 1,
      at: at2(18, 25),
      tz: 0,
      date: d2,
      device: 'pc',
      type: 'finished',
      itemId: 'w1',
      activity: 'walk',
      name: 'Walk',
    },
  ]
  const day1: Day = {
    date: d1,
    startedAt: at1(9, 0),
    coffee: [],
    items: [task('r1', 30, { k: 'read', t: 'Reading' })],
  }
  const day2: Day = {
    date: d2,
    startedAt: at2(18, 0),
    coffee: [],
    items: [task('w1', 25, { k: 'walk', t: 'Walk' })],
  }
  const series = activitySeries(
    [d1, d2],
    new Map([
      [d1, day1],
      [d2, day2],
    ]),
    evs,
  )
  assert.equal(series.length, 2)
  assert.equal(series[0].key, 'read')
  assert.equal(series[0].minutes, 40)
  assert.deepEqual(
    series[0].points.map(p => p.minutes),
    [40, 0],
  )
  assert.equal(series[1].key, 'walk')
  assert.deepEqual(
    series[1].points.map(p => p.minutes),
    [0, 25],
  )
})
