// My day: which tiles there are, where a tap puts something, what goes along with it, and what the main button does.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'
const M = await (import('../src/core/myDay.ts') as Promise<typeof import('../src/core/myDay')>)
const S = await (import('../src/core/start.ts') as Promise<typeof import('../src/core/start')>)
const B = await (import('../src/core/doneBy.ts') as Promise<typeof import('../src/core/doneBy')>)
const { isOptional } = await (import('../src/core/kind.ts') as Promise<typeof import('../src/core/kind')>)
const { CATS } = await (import('../src/core/content.ts') as Promise<typeof import('../src/core/content')>)
const { stepTime } = await (import('../src/core/time.ts') as Promise<typeof import('../src/core/time')>)
const { timelineEntries } = await (import('../src/core/daySlots.ts') as Promise<
  typeof import('../src/core/daySlots')
>)

const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const hm = (t?: number | null) => (t ? new Date(t).toTimeString().slice(0, 5) : '-')
const day = (items: Item[] = [], wokeAt?: number) =>
  ({ date: '2031-05-06', items, coffee: [], wokeAt }) as Day
const say = (d: Day) =>
  d.items.map(
    i => i.t + ' ' + (i.status === 'done' ? hm(i.startAt) + '-' + hm(i.doneAt) : i.at ? hm(i.at) : '-'),
  )
const put = (d: Day, id: string, side: 'done' | 'next', now: number) =>
  M.addThing(d, M.thingOf(id)!.tpl, side, now)
const past = (n: number, things: [k: string, t: string, h: number][]) =>
  Array.from({ length: n }, (_, i) => ({
    date: '2031-05-0' + (i + 1),
    coffee: [],
    items: things.map(([k, t, h], j) => ({
      id: 'p' + i + j,
      k,
      t,
      m: 20,
      status: 'done',
      startAt: new Date(2031, 4, i + 1, h).getTime(),
    })),
  })) as unknown as Day[]

test('everybody begins with the same twelve, Work among them, and every group has words', () => {
  const l = M.usualTiles([])
  assert.deepEqual(
    l.map(f => f.name),
    'Shower,Brush teeth,Breakfast,Work,Lunch,Walk,Gym,Shopping,Cooking,Dinner,Cleaning,Reading'.split(','),
  )
  for (const [g, ids] of CATS) {
    assert.ok(M.GROUP_WORDS[g], g)
    assert.deepEqual(M.groupIds(g), ids)
  }
})
test('after a few days it is what this person does, in the order of their day', () => {
  const things: [string, string, number][] = [
    ['coffee', 'Coffee', 7],
    ['c', 'Feed the cat', 6],
    ['walk', 'Walk', 21],
  ]
  // two days say nothing yet
  assert.ok(!M.usualTiles(past(2, things)).some(f => f.name === 'Feed the cat'))
  const l = M.usualTiles(past(4, things)).map(f => f.name)
  assert.equal(l.length, M.TILES)
  assert.deepEqual(l.slice(0, 2), ['Feed the cat', 'Coffee'])
  assert.ok(l.indexOf('Walk') > l.indexOf('Dinner'))
})
test('a tap in the morning is planned, one under what was done is done and never ends after now', () => {
  const d = day([], at(7, 30))
  put(d, 'shower', 'done', at(9))
  put(d, 'gym', 'next', at(9))
  put(d, 'brk', 'done', at(9))
  assert.deepEqual(say(d), ['Shower 07:30-07:40', 'Breakfast 07:40-07:55', 'Gym -'])
  assert.ok(d.items.every(i => i.status !== 'done' || i.doneAt! <= at(9)))
})
test('two walks are two walks, breakfast is there once', () => {
  const d = day([], at(7))
  put(d, 'walk', 'next', at(8))
  put(d, 'walk', 'next', at(8))
  put(d, 'brk', 'next', at(8))
  assert.equal(new Set(d.items.map(i => i.id)).size, 3)
  assert.equal(M.alreadyThere(d, 'walk'), undefined)
  assert.equal(M.alreadyThere(d, 'brk')?.t, 'Breakfast')
})
test('in the morning the day is to come; later it begins with what was done, until something is planned', () => {
  assert.equal(M.firstSide(day(), at(8)), 'next')
  assert.equal(M.firstSide(day(), at(15)), 'done')
  assert.equal(M.firstSide(day(), at(22)), 'done')
  const d = day()
  put(d, 'read', 'next', at(15))
  assert.equal(M.firstSide(d, at(15)), 'next')
})
test('the button starts a day with something to come, and keeps one that is over', () => {
  const d = day()
  assert.equal(M.mainStep(d), 'none')
  put(d, 'shower', 'done', at(22))
  assert.equal(M.mainStep(d), 'save')
  put(d, 'read', 'next', at(22))
  assert.equal(M.mainStep(d), 'start')
})
test('ticking a task takes along what goes on inside it, and a start that was set stays', () => {
  const d = day([], at(10, 30))
  const a = put(d, 'shower', 'next', at(16)),
    b = put(d, 'teeth', 'next', at(16))
  b.parent = a.id
  S.setStart(d, a, at(17), at(16))
  S.setDone(d.items, a, true, at(18))
  S.tidyStart(d, at(18))
  assert.equal(b.status, 'done')
  assert.equal(hm(a.startAt), '17:00')
  // it has no time of its own: only the shower fills the time
  assert.equal(hm(a.doneAt), '17:10')
  S.setDone(d.items, a, false, at(18))
  assert.deepEqual([a.status, b.status], ['todo', 'todo'])
})
test('steps of a time go to the next whole quarter or hour', () => {
  assert.equal(stepTime(at(8, 35), 15), at(8, 45))
  assert.equal(stepTime(at(8, 35), -15), at(8, 30))
  assert.equal(stepTime(at(8, 35), 60), at(9))
  assert.equal(stepTime(at(8, 35), -60), at(8))
  assert.equal(stepTime(at(9), 60), at(10))
  assert.equal(stepTime(at(9), -15), at(8, 45))
})
test('in My day now always has a line of its own, between what is done and what is to come', () => {
  const d = day([], at(7))
  put(d, 'shower', 'done', at(7, 5))
  put(d, 'brk', 'next', at(7, 5))
  const [a, b] = d.items,
    l = timelineEntries(
      [
        { it: a, t0: at(7), t1: at(7, 5), min: 5, live: false },
        { it: b, t0: at(7, 5), t1: at(7, 20), min: 15, live: false },
      ] as never,
      { now: at(7, 5), split: true },
    )
  assert.deepEqual(
    l.map(e => e.k),
    ['task', 'now', 'task'],
  )
})
test('under a done/ mark that was put further up, the next thing is optional too', () => {
  const d = day()
  put(d, 'read', 'next', at(9))
  put(d, 'dinner', 'next', at(9))
  put(d, 'laundry', 'next', at(9))
  const [read] = d.items
  B.markAfter(
    d,
    read.id,
    d.items.map(i => i.id),
  )
  assert.deepEqual(
    d.items.map(i => isOptional(i)),
    [false, true, true],
  )
  put(d, 'walk', 'next', at(9))
  assert.ok(isOptional(d.items[3]))
  assert.equal(d.items[3].prio, 'steady')
})
