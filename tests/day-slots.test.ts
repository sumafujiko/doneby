// The rows of the timeline: gaps, now, done by and bedtime in the order of the clock.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types'
const { timelineEntries } = await import('../src/core/daySlots.ts')
type Slot = import('../src/core/daySlots').DaySlot

const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const slot = (id: string, h: number, m: number, min: number, done = false): Slot => ({
  it: { id, t: id, m: min, status: done ? 'done' : 'todo' } as Item,
  t0: at(h, m),
  t1: at(h, m) + min * 60_000,
  min,
  actual: done,
})
/** "gap 30", "now", "Read 0.5", "bed" */
const say = (es: ReturnType<typeof timelineEntries>) =>
  es.map(e =>
    e.k === 'gap'
      ? (e.brk ? 'break ' : e.soon ? 'free ' : 'gap ') + Math.round((e.t1 - e.t0) / 60_000)
      : e.k === 'task'
        ? e.slot.it.id + (e.now === undefined ? '' : ' ' + e.now)
        : e.k === 'cap'
          ? e.what
          : 'now',
  )

test('a day that is over: gaps, wake-up and bedtime, no now', () => {
  const es = timelineEntries([slot('Read', 9, 0, 30, true), slot('Cook', 9, 33, 30, true)], {
    wokeAt: at(8),
    bed: at(23),
  })
  assert.deepEqual(say(es), ['wake', 'gap 60', 'Read', 'Cook', 'gap 777', 'bed'])
})
test('now is a mark inside the free time; only while a break runs does it split it', () => {
  const l = [slot('Read', 9, 0, 30, true), slot('Cook', 12, 0, 30)],
    es = timelineEntries(l, { now: at(10) })
  assert.deepEqual(say(es), ['Read', 'free 150', 'Cook'])
  assert.equal(es[1].k === 'gap' && es[1].now, at(10))
  assert.deepEqual(say(timelineEntries(l, { now: at(10), apart: true })), [
    'Read',
    'gap 30',
    'now',
    'free 120',
    'Cook',
  ])
})
test('now inside a task is how far it is, and stands nowhere else', () => {
  const es = timelineEntries([slot('Read', 9, 0, 60), slot('Cook', 12, 0, 30)], {
    now: at(9, 30),
    wokeAt: at(8),
  })
  assert.deepEqual(say(es), ['wake', 'gap 60', 'Read 0.5', 'free 120', 'Cook'])
})
test('a planned break is a break, a longer gap is free time', () => {
  const o = { now: at(9), breakOf: () => 5 }
  assert.deepEqual(
    say(timelineEntries([slot('A', 9, 0, 30), slot('B', 9, 35, 30), slot('C', 10, 30, 30)], o)),
    ['A 0', 'break 5', 'B', 'free 25', 'C'],
  )
})
test('done by comes right after the task that decides it, free time follows', () => {
  const es = timelineEntries([slot('Read', 9, 0, 60), slot('Game', 10, 5, 60)], {
    now: at(8),
    bed: at(23),
    done: { after: 'Read', t: at(10) },
    breakOf: () => 5,
  })
  assert.deepEqual(say(es), ['free 60', 'Read', 'done', 'break 5', 'Game', 'free 715', 'bed'])
})
test('bedtime keeps its place when the plan runs on after it, and now after everything is last', () => {
  const es = timelineEntries([slot('Read', 22, 0, 60), slot('Game', 25, 0, 30)], { bed: at(24), now: at(26) })
  assert.deepEqual(say(es), ['Read', 'gap 60', 'bed', 'gap 60', 'Game', 'now'])
})

// ----- true to scale -----
const { rowsToScale } = await import('../src/core/daySlots.ts')
const scale = (slots: Slot[], o = {}, more = {}) =>
  rowsToScale(timelineEntries(slots, o), { from: at(8), to: at(23), ppm: 2, line: 44, ...more })
test('to scale: an hour is the same height everywhere and a gap as big as it was', () => {
  const r = scale([slot('A', 8, 0, 60), slot('B', 11, 0, 60), slot('C', 20, 0, 90)])
  const row = (id: string) => r.rows.find(x => x.e.k === 'task' && x.e.slot.it.id === id)!
  assert.deepEqual([row('A').top, row('A').h], [0, 120])
  assert.deepEqual([row('B').top, row('B').h], [360, 120])
  assert.deepEqual([row('C').top, row('C').h], [1440, 180])
  const gaps = r.rows.filter(x => x.e.k === 'gap')
  assert.deepEqual(
    gaps.map(g => [g.top, g.h]),
    [
      [120, 240],
      [480, 960],
    ],
  )
  assert.equal(r.y(at(12)), 480)
  assert.equal(r.height, 15 * 120)
})
test('to scale: short tasks stay readable, never cover each other, and the next long gap puts it right', () => {
  const r = scale([
    slot('A', 8, 0, 5),
    slot('B', 8, 5, 5),
    slot('C', 8, 10, 5),
    slot('D', 8, 15, 60),
    slot('E', 12, 0, 10),
  ])
  const t = r.rows.filter(x => x.e.k === 'task')
  t.forEach((x, i) => {
    assert.ok(x.h >= 44)
    if (i) assert.ok(x.top >= t[i - 1].top + t[i - 1].h)
  })
  // where each of them really was is still known
  assert.deepEqual([t[2].y0, t[2].y1], [20, 30])
  // the long one gives the room back: it ends when it ended
  assert.equal(t[3].top + t[3].h, Math.max(r.y(at(9, 15)), t[3].top + 44))
  assert.equal(t[4].top, r.y(at(12)))
})
test('to scale: 24 hours are cut at midnight', () => {
  const r = scale([slot('A', 7, 0, 90), slot('B', 23, 30, 60), slot('C', 25, 0, 30)], { bed: at(26) })
  const t = r.rows.filter(x => x.e.k === 'task')
  assert.equal(t.length, 1)
  assert.deepEqual([t[0].top, t[0].h], [0, 60])
})
