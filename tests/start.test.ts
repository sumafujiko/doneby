// How the day started, tapped together: the times doneby works out, and what a time or a new order does to them.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'
const S = await (import('../src/core/start.ts') as Promise<typeof import('../src/core/start')>)
const { isOptional } = await (import('../src/core/kind.ts') as Promise<typeof import('../src/core/kind')>)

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
  S.place(d, 'Breakfast', { side: 'done', before: 'Shower' }, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Breakfast 07:00-07:20', 'Shower 07:20-07:30', 'Walk -'])
  S.place(d, 'Shower', { side: 'next', before: null }, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Breakfast 07:00-07:20', 'Walk -', 'Shower -'])
  S.place(d, 'Shower', { side: 'done', before: 'Breakfast' }, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:00-07:10', 'Breakfast 07:10-07:30', 'Walk -'])
})
test('dragged over the now line it is done or to come, and it goes among the others where it was dropped', () => {
  const d = day([it('Shower', 10), it('Walk', 30, 'todo'), it('Dinner', 40, 'todo')], at(7))
  S.setStart(d, d.items[2], at(19), at(9))
  S.place(d, 'Dinner', { side: 'done', before: null }, at(9))
  S.tidyStart(d, at(9))
  // its own time belonged to the old place
  assert.deepEqual(say(d), ['Shower 07:00-07:10', 'Dinner 07:10-07:50', 'Walk -'])
  S.place(d, 'Shower', { side: 'next', before: 'Walk' }, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Dinner 07:00-07:40', 'Shower -', 'Walk -'])
})
test('under the done/ mark it is optional, above it it counts, and its colour stays', () => {
  const d = day([it('Read', 25, 'todo'), it('Game', 60, 'todo')])
  S.place(d, 'Read', { side: 'next', before: null, under: true }, at(9))
  assert.deepEqual([d.items[1].prio, isOptional(d.items[1])], [undefined, true])
  S.place(d, 'Read', { side: 'next', before: 'Game', under: false }, at(9))
  assert.deepEqual([d.items[0].prio, isOptional(d.items[0])], [undefined, false])
})
test('out of a task that is over: done, right after it, or to come', () => {
  const inside = () =>
    day([it('Shower', 10), { ...it('Teeth', 5), parent: 'Shower' }, it('Breakfast', 20)], at(7))
  const a = inside()
  S.tidyStart(a, at(9))
  S.place(a, 'Teeth', { side: 'done', before: 'Breakfast' }, at(9))
  S.tidyStart(a, at(9))
  assert.deepEqual(say(a), ['Shower 07:00-07:10', 'Teeth 07:10-07:15', 'Breakfast 07:15-07:35'])
  const b = inside()
  S.tidyStart(b, at(9))
  S.place(b, 'Teeth', { side: 'next', before: null }, at(9))
  assert.deepEqual(say(b), ['Shower 07:00-07:10', 'Breakfast 07:10-07:30', 'Teeth -'])
  assert.equal(b.items[2].parent, undefined)
})
test('a day under way: what is over swaps places over the same stretch, each as long as it was', () => {
  const done = (id: string, a: number, b: number) => ({ ...it(id, 10), startAt: a, doneAt: b }) as Item,
    d = day([
      done('Shower', at(8), at(8, 10)),
      done('Breakfast', at(9), at(9, 20)),
      done('Work', at(10), at(11, 30)),
      done('Lunch', at(12), at(12, 30)),
    ])
  d.startedAt = at(7, 45)
  S.place(d, 'Work', { side: 'done', before: 'Breakfast' }, at(14))
  const l = [...d.items].sort((a, b) => a.startAt! - b.startAt!)
  assert.deepEqual(
    l.map(i => i.id + ' ' + hm(i.startAt) + '-' + hm(i.doneAt)),
    ['Shower 08:00-08:10', 'Work 09:00-10:30', 'Breakfast 11:10-11:30', 'Lunch 12:00-12:30'],
  )
})
test('a length keeps the start, and nothing ends after now', () => {
  const d = day([it('Shower', 10), it('Breakfast', 20)], at(7))
  S.setLen(d, d.items[0], 30, at(9))
  S.tidyStart(d, at(9))
  assert.deepEqual(say(d), ['Shower 07:00-07:30', 'Breakfast 07:30-07:50'])
  const e = day([{ ...it('Lunch', 30), startAt: at(12), doneAt: at(12, 30) } as Item])
  e.startedAt = at(8)
  S.setLen(e, e.items[0], 240, at(13))
  assert.deepEqual(say(e), ['Lunch 12:00-13:00'])
  S.setBegan(e, e.items[0], at(11, 30), at(13))
  assert.deepEqual(say(e), ['Lunch 11:30-12:30'])
})
