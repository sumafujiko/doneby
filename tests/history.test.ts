// Calendar heatmap, streaks, and universal numeric detail total tests (Phase 9).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'
import {
  classifyCalendarDay,
  computeNumericTotals,
  computeStreaks,
  dayHeat,
  monthGrid,
  shiftDate,
  shiftMonth,
  weekDates,
  dayMark,
} from '../src/core/history.ts'

const mkItem = (p: Partial<Item> = {}): Item => ({
  id: 'a',
  k: 'walk',
  t: 'Morning walk',
  m: 30,
  w: 'mid',
  ic: '🚶',
  status: 'done',
  ...p,
})

const mkDay = (date: string, items: Item[], coffee: Day['coffee'] = []): Day => ({
  date,
  items,
  coffee,
})

test('monthGrid builds a Monday-first grid covering the whole month cleanly', () => {
  // Dec 2026 starts on Tuesday (index 1 in Mon..Sun) and has 31 days -> 35 cells
  const grid = monthGrid(2026, 12)
  assert.equal(grid.length, 35)
  assert.equal(grid[0].date, '2026-11-30')
  assert.equal(grid[0].inMonth, false)
  assert.equal(grid[1].date, '2026-12-01')
  assert.equal(grid[1].inMonth, true)
  assert.equal(grid.filter(c => c.inMonth).length, 31)
  assert.equal(shiftDate('2026-12-01', -1), '2026-11-30')
})

test('dayHeat computes 0..4 intensity levels without mutating the day', () => {
  assert.equal(dayHeat(undefined).level, 0)
  assert.equal(dayHeat(mkDay('2026-12-10', [mkItem({ status: 'todo' })])).level, 0)
  assert.equal(
    dayHeat(
      mkDay('2026-12-11', [
        mkItem({ m: 15, status: 'done' }),
        mkItem({ id: 'b', status: 'todo' }),
        mkItem({ id: 'c', status: 'todo' }),
      ]),
    ).level,
    1,
  )
  assert.equal(dayHeat(mkDay('2026-12-12', [mkItem({ m: 60, status: 'done' })])).level, 4)
})

test('computeStreaks tracks current streak (with yesterday grace) and longest streak', () => {
  const byDate = new Map<string, Day>([
    ['2026-12-01', mkDay('2026-12-01', [mkItem()])],
    ['2026-12-02', mkDay('2026-12-02', [mkItem()])],
    ['2026-12-03', mkDay('2026-12-03', [mkItem()])],
    ['2026-12-04', mkDay('2026-12-04', [mkItem()])],
    ['2026-12-11', mkDay('2026-12-11', [mkItem()])],
    ['2026-12-12', mkDay('2026-12-12', [mkItem()])],
  ])
  // Today is 2026-12-13 (not completed yet), yesterday was 2026-12-12 -> current streak = 2, longest = 4
  const s1 = computeStreaks(byDate, '2026-12-13')
  assert.deepEqual(s1, { current: 2, longest: 4, activeDays: 6 })

  // Completing today extends current streak to 3
  byDate.set('2026-12-13', mkDay('2026-12-13', [mkItem()]))
  assert.deepEqual(computeStreaks(byDate, '2026-12-13'), { current: 3, longest: 4, activeDays: 7 })
})

test('computeNumericTotals sums universal numeric module details and legacy Day.coffee cups', () => {
  const days: Day[] = [
    mkDay(
      '2026-12-11',
      [mkItem({ k: 'run', t: 'Run', values: { distance: 5.5 } })],
      [
        { t: 1000, w: 'Home', p: 0 },
        { t: 2000, w: 'Café', p: 3.5 },
      ],
    ),
    mkDay('2026-12-12', [
      mkItem({ k: 'run', t: 'Run', values: { distance: 4.5 } }),
      mkItem({ k: 'coffee', t: 'Coffee', values: { cups: 2, spend: 4.0 } }),
    ]),
  ]
  const totals = computeNumericTotals(days)
  const byKey = new Map(totals.map(t => [t.key, t]))
  assert.equal(byKey.get('run|distance')?.total, 10)
  assert.equal(byKey.get('run|distance')?.entries, 2)
  assert.equal(byKey.get('coffee|cups')?.total, 4)
  assert.equal(byKey.get('coffee|spend')?.total, 7.5)
})

test('future planned days classify as upcoming plans and never inflate heat, streaks, or totals', () => {
  const today = '2026-12-13'
  const tomorrow = '2026-12-14'
  const tomorrowDay = mkDay(tomorrow, [
    mkItem({ id: 't1', t: 'Morning walk', m: 30, status: 'todo' }),
    mkItem({ id: 't2', k: 'read', t: 'Reading', m: 25, reps: 2, status: 'todo' }),
    mkItem({ id: 't3', t: 'Draft placeholder', m: 15, status: 'todo', draft: true }),
    mkItem({ id: 't4', t: 'Dropped', m: 10, status: 'dropped' }),
  ])

  const futurePlanned = classifyCalendarDay(tomorrow, today, tomorrowDay)
  assert.equal(futurePlanned.kind, 'future-planned')
  assert.equal(futurePlanned.isFuture, true)
  assert.equal(futurePlanned.planned, 2)
  assert.equal(futurePlanned.plannedMinutes, 80)
  assert.equal(futurePlanned.heat.level, 0)
  assert.equal(futurePlanned.heat.done, 0)

  const futureEmpty = classifyCalendarDay('2026-12-15', today, undefined)
  assert.equal(futureEmpty.kind, 'future-empty')
  assert.equal(futureEmpty.isFuture, true)
  assert.equal(futureEmpty.planned, 0)
  assert.equal(futureEmpty.heat.level, 0)

  // Even if a future day carries stray done items or numeric values, streaks and totals ignore > today
  const futureStray = mkDay(tomorrow, [
    mkItem({ id: 's1', k: 'run', t: 'Run', m: 30, status: 'done', values: { distance: 10 } }),
  ])
  const futureStrayClass = classifyCalendarDay(tomorrow, today, futureStray)
  assert.equal(futureStrayClass.heat.level, 0)
  assert.equal(futureStrayClass.heat.done, 0)

  const byDate = new Map<string, Day>([
    ['2026-12-12', mkDay('2026-12-12', [mkItem()])],
    [tomorrow, futureStray],
  ])
  assert.deepEqual(computeStreaks(byDate, today), { current: 1, longest: 1, activeDays: 1 })

  const totals = computeNumericTotals(
    [mkDay('2026-12-12', [mkItem({ k: 'run', t: 'Run', values: { distance: 5 } })]), futureStray],
    today,
  )
  assert.equal(totals.length, 1)
  assert.equal(totals[0].total, 5)
})

test('a week is Monday to Sunday, over the end of a year too', () => {
  const w = weekDates('2026-12-30')
  assert.deepEqual([w[0], w[6], w.length], ['2026-12-28', '2027-01-03', 7])
  assert.deepEqual(weekDates('2026-12-28'), w)
  assert.deepEqual(weekDates('2027-01-03'), w)
})

test('a month on: the same day, or the last one there is', () => {
  assert.equal(shiftMonth('2026-12-30', 1), '2027-01-30')
  assert.equal(shiftMonth('2027-01-30', 1), '2027-02-28')
  assert.equal(shiftMonth('2027-01-15', -1), '2026-12-15')
  assert.equal(shiftMonth('2028-02-29', 12), '2029-02-28')
})

test('dayMark: done, partly done, planned or empty, and a day to come is never done', () => {
  const day = (...status: string[]) =>
    ({ date: '2026-03-10', items: status.map((st, i) => ({ id: 'a' + i, m: 20, status: st })) }) as any
  const today = '2026-03-10'
  assert.equal(dayMark('2026-03-09', today, day('done', 'done')).kind, 'done')
  assert.deepEqual(dayMark('2026-03-09', today, day('done', 'todo')), {
    kind: 'part',
    done: 1,
    total: 2,
    part: 0.5,
  })
  assert.equal(dayMark(today, today, day('todo')).kind, 'planned')
  assert.equal(dayMark('2026-03-12', today, day('done')).kind, 'planned')
  assert.equal(dayMark('2026-03-12', today).kind, 'empty')
  assert.equal(dayMark('2026-03-09', today, day('dropped')).kind, 'empty')
})
