// Free time is not a task: it never runs, never moves "done by", and lies over what the tasks leave free.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freeLeft, isFreeTime, orderFree, placeFree, suggestLog } from '../src/core/freetime.ts'
import { donePlaces } from '../src/core/timeline.ts'
import type { Item } from '../src/core/types.ts'

const { isLeisure } = (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')

const M = 60_000,
  at = (h: number, m = 0) => new Date(2026, 4, 4, h, m).getTime()

test('free time is known by its name in every language; renamed it is a task', () => {
  assert.ok(isFreeTime({ t: 'Free time' }) && isFreeTime({ t: '自由時間' }) && isFreeTime({ t: 'Freizeit' }))
  assert.ok(isFreeTime({ k: 'free', t: '' }))
  assert.ok(!isFreeTime({ k: 'free', t: 'Chess club' }))
  assert.ok(!isFreeTime({ t: 'Free time', draft: true }))
})

test('loose free time comes after the tasks of its stretch, cut short by the next fixed one', () => {
  const open = [
    { id: 'a', min: 30 },
    { id: 'f', min: 90, free: true },
    { id: 'b', min: 20 },
    { id: 'c', min: 30, at: at(12) },
  ]
  const start = { a: at(10), b: at(10, 35), c: at(12) }
  assert.deepEqual(placeFree(open, start, at(10)), { f: { start: at(10, 55), min: 65 } })
  assert.deepEqual(orderFree(open, ['a', 'b', 'c'], start), ['a', 'b', 'f', 'c'])
})

test('pinned free time stays at its time; one that fills runs to bed; two do not overlap', () => {
  const start = { a: at(10) }
  assert.deepEqual(
    placeFree(
      [
        { id: 'a', min: 60 },
        { id: 'p', min: 30, free: true, at: at(10, 15) },
        { id: 'x', min: 30, free: true },
        { id: 'y', min: 30, free: true, fill: true },
      ],
      start,
      at(10),
      at(23),
    ),
    {
      p: { start: at(10, 15), min: 30 },
      x: { start: at(11), min: 30 },
      y: { start: at(11, 30), min: 690 },
    },
  )
})

test('ordering twice changes nothing', () => {
  const open = [
      { id: 'f', min: 30, free: true },
      { id: 'a', min: 30 },
      { id: 'c', min: 30, at: at(12) },
    ],
    start = { a: at(10), c: at(12) },
    once = orderFree(open, ['a', 'c'], start),
    byId = new Map(open.map(e => [e.id, e]))
  assert.deepEqual(
    orderFree(
      once.map(id => byId.get(id)!),
      ['a', 'c'],
      start,
    ),
    once,
  )
})

test('what was logged comes off the free time, at the end where it lies', () => {
  assert.deepEqual(freeLeft({ m: 60 }, { t0: at(10), t1: at(10, 40) }), { m: 20 })
  assert.equal(freeLeft({ m: 60 }, { t0: at(10), t1: at(10, 57) }), null)
  const f = { at: at(18), m: 120 }
  assert.deepEqual(freeLeft(f, { t0: at(18), t1: at(18, 45) }), { at: at(18, 45), m: 75 })
  assert.deepEqual(freeLeft(f, { t0: at(19, 30), t1: at(20) }), { at: at(18), m: 90 })
  assert.deepEqual(freeLeft(f, { t0: at(9), t1: at(10) }), f)
})

test('the time suggested is what has gone by, or the last half hour before it starts', () => {
  const f = { t0: at(18), t1: at(20) }
  assert.deepEqual(suggestLog(f, at(18, 40)), { t0: at(18), min: 40 })
  assert.deepEqual(suggestLog(f, at(21)), { t0: at(18), min: 120 })
  assert.deepEqual(suggestLog(f, at(15)), { t0: at(14, 30), min: 30 })
})

test('taking a log back takes its minutes out of the record', async () => {
  const { sessionsFrom } = (await import('../src/core/events.ts')) as typeof import('../src/core/events')
  const ev = (type: string, n: number, data: object) =>
    ({
      id: String(n),
      v: 1,
      at: at(20) + n,
      tz: 0,
      date: '2026-05-04',
      device: 'd',
      type,
      itemId: 'g',
      data,
    }) as never
  const log = [ev('finished', 1, {}), ev('corrected', 2, { start: at(18), end: at(19), trust: 'sure' })]
  assert.deepEqual(
    sessionsFrom(log).map(r => [r.minutes, r.trust]),
    [[60, 'sure']],
  )
  assert.equal(sessionsFrom([...log, ev('reopened', 3, {}), ev('corrected', 4, { minutes: 0 })]).length, 0)
})

test('finished tasks lie at their real times and never on top of each other', () => {
  const p = donePlaces([
    { id: 'a', doneAt: at(9), startAt: at(8, 30), min: 10 },
    { id: 'b', doneAt: at(9, 5), startAt: null, min: 30 },
    { id: 'c', doneAt: at(9, 5), startAt: null, min: 15 },
    { id: 'n', min: 15 },
  ])
  assert.equal(p.n, undefined)
  const spans = Object.values(p).sort((x, y) => x.t0 - y.t0)
  spans.slice(1).forEach((s, i) => assert.ok(s.t0 >= spans[i].t1, 'overlap'))
  assert.equal(spans.at(-1)!.t1, at(9, 5))
  assert.ok(spans.every(s => s.t1 - s.t0 >= M))
})

test('what one does in free time is drawn as free time, unless its colour says it matters', () => {
  const it = (x: Partial<Item>) =>
    ({ id: 'x', k: 'c', t: 'X', m: 60, w: 'mid', ic: '', status: 'todo', ...x }) as Item
  assert.ok(isLeisure(it({ t: 'Free time' }), []))
  assert.ok(isLeisure(it({ k: 'games', t: 'Gaming' }), []))
  assert.ok(isLeisure(it({ kind: 'fill', prio: 'routine' }), []))
  assert.ok(isLeisure(it({ block: 'Evening' }), [{ name: 'Evening', role: 'free' }]))
  assert.ok(!isLeisure(it({ k: 'games', prio: 'anchor' }), []))
  assert.ok(!isLeisure(it({ t: 'Cleaning', prio: 'routine' }), []))
  assert.ok(!isLeisure(it({ k: 'games', reps: 3 }), []))
})
