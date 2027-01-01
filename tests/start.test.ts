// How the day started, tapped together: the times doneby works out, and what a time or a new order does to them.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'
const S = await (import('../src/core/start.ts') as Promise<typeof import('../src/core/start')>)

const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const it = (id: string, m: number, status: 'done' | 'todo' = 'done'): Item =>
  ({ id, t: id, m, status }) as Item
const day = (items: Item[], wokeAt?: number) => ({ date: '2031-05-06', items, coffee: [], wokeAt }) as Day
const hm = (t?: number | null) => (t ? new Date(t).toTimeString().slice(0, 5) : '-')
const say = (d: Day) =>
  d.items.map(i => i.id + ' ' + (i.status === 'done' ? hm(i.startAt) + '-' + hm(i.doneAt) : hm(i.at)))

test('after waking up, one after the other, and every worked out time is a guess', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20), it('Walk', 30, 'todo')], at(7, 30))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:30-07:40', 'Breakfast 07:40-08:00', 'Walk -'])
  assert.deepEqual(d.items[0].known?.s, ['guess', at(7, 30)])
})
test('without a wake-up time they end now', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20)])
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 08:30-08:40', 'Breakfast 08:40-09:00'])
})
test('less time than they take is shared, and nothing ends after now', () => {
  const d = day([it('Shower', 10), it('Breakfast', 30)], at(8, 40))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 08:40-08:45', 'Breakfast 08:45-09:00'])
})
test('a wake-up nobody set the time of moves back for what was done since', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20)], at(9))
  d.wokeBy = ['guess', at(9)]
  S.tidyStart(d, at(9))
  assert.equal(hm(d.wokeAt), '08:30')
  assert.deepEqual(say(d), ['Shower 08:30-08:40', 'Breakfast 08:40-09:00'])
  // one that was said stays
  const e = day([it('Shower', 10)], at(8, 55))
  S.tidyStart(e, at(9))
  assert.equal(hm(e.wokeAt), '08:55')
})
test('a time set by hand stays, and the others go around it', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20), it('Coffee', 10)], at(7))
  S.setStart(d, d.items[1], at(8), at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:00-07:10', 'Breakfast 08:00-08:20', 'Coffee 08:20-08:30'])
  assert.deepEqual(d.items[1].known?.s, ['told', at(8)])
  // and it goes to its place
  S.setStart(d, d.items[2], at(7, 30), at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:00-07:10', 'Coffee 07:30-07:40', 'Breakfast 08:00-08:20'])
})
test('a time still to come is a plan, one that has gone by is done', () => {
  const d = day([it('Shower', 10, 'todo'), it('Breakfast', 20, 'todo')])
  S.setStart(d, d.items[0], at(10), at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 10:00', 'Breakfast -'])
  S.setStart(d, d.items[1], at(8), at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Breakfast 08:00-08:20', 'Shower 10:00'])
})
test('a new order gives new times, and what is done stays before what isn’t', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20), it('Walk', 30, 'todo')], at(7))
  S.reorder(d, 'Breakfast', 0, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Breakfast 07:00-07:20', 'Shower 07:20-07:30', 'Walk -'])
  S.reorder(d, 'Shower', 2, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Breakfast 07:00-07:20', 'Walk -', 'Shower -'])
  S.reorder(d, 'Shower', 0, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:00-07:10', 'Breakfast 07:10-07:30', 'Walk -'])
})
