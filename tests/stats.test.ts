// Stats only ever show measured time: a planned length is never passed off as a real one.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

const { addEvent } = (await import('../src/core/events.ts')) as typeof import('../src/core/events')
const { computeStats, realTime } =
  (await import('../src/core/stats.ts')) as typeof import('../src/core/stats')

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

test('a day from before the record keeps the times that were saved then', () => {
  const d = '2024-02-03',
    a = new Date(2024, 1, 3, 9).getTime()
  const day: Day = {
    date: d,
    startedAt: a,
    coffee: [],
    items: [task('old', 30, { startAt: a, doneAt: a + 42 * 60000 }), task('older', 30, { doneAt: a })],
  }
  const s = computeStats([d], new Map([[d, day]]))
  assert.equal(s.minutes, 42)
  assert.equal(s.untimed, 1)
})
