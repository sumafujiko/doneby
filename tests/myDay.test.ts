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

const { madeOf, outOf, setMade } = await (import('../src/core/meal.ts') as Promise<
  typeof import('../src/core/meal')
>)
const { finishInside, spanOf } = await (import('../src/core/inside.ts') as Promise<
  typeof import('../src/core/inside')
>)
const { answeredElsewhere, planSign } = await (import('../src/core/talk.ts') as Promise<
  typeof import('../src/core/talk')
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

const names = (l: { name: string }[]) => l.map(f => f.name).join()
const ask = (side: 'done' | 'next', h: number, o = {}) => ({ side, now: at(h), wake: at(7), ...o })
test('a new person gets tiles that fit the hour, and every group has words', () => {
  assert.equal(
    names(M.tilesFor([], ask('next', 9), 8)),
    'Shower,Brush teeth,Breakfast,Work,Lunch,Walk,Dinner,Reading',
  )
  assert.equal(names(M.tilesFor([], ask('done', 8), 4)), 'Shower,Brush teeth,Breakfast,Coffee')
  // at four the morning is no longer to come
  assert.equal(
    names(M.tilesFor([], ask('next', 16), 8)),
    'Walk,Gym,Shopping,Cooking,Cleaning,Dinner,TV,Reading',
  )
  assert.ok(!names(M.tilesFor([], ask('done', 16))).includes('Dinner'))
  const late = names(M.tilesFor([], ask('next', 22, { there: (id: string) => +(id === 'teeth') })))
  assert.match(late, /Reading.*Brush teeth/)
  // somebody who got up at two in the afternoon is at the beginning of their day
  assert.match(names(M.tilesFor([], ask('next', 15, { wake: at(14) }))), /^Shower,Brush teeth,Breakfast/)
  // every activity is in one of the groups
  const all = Object.keys(M.GROUPS).flatMap(g => M.groupIds(g))
  assert.deepEqual(all.sort(), CATS.flatMap(([, ids]) => ids).sort())
})
test('the tiles are what this person does most at this time of day', () => {
  const things: [string, string, number][] = [
    ['coffee', 'Coffee', 7],
    ['c', 'Feed the cat', 6],
    ['walk', 'Walk', 21],
  ]
  const l = M.tilesFor(past(4, things), ask('next', 8)).map(f => f.name)
  assert.equal(l.length, M.TILES)
  assert.deepEqual(l.slice(0, 2), ['Feed the cat', 'Coffee'])
  assert.ok(l.indexOf('Walk') > l.indexOf('Dinner'))
  const eve = names(M.tilesFor(past(4, things), ask('next', 19)))
  assert.ok(!/cat|Coffee/.test(eve) && /Walk/.test(eve), eve)
  // what is on the other half of the day isn't offered again
  assert.ok(
    !names(
      M.tilesFor(past(4, things), ask('next', 8, { there: (id: string) => +(id === 'coffee') })),
    ).includes('Coffee'),
  )
})
test('something chosen once from further down is among the tiles the next time', () => {
  const usual: [string, string, number][] = [
      'shower',
      'teeth',
      'brk',
      'work',
      'lunch',
      'walk',
      'dinner',
      'read',
      'tv',
    ].map((k, i) => [k, k, 8 + i]),
    days = past(6, usual)
  days.at(-1)!.items.push({ id: 'x', k: 'anki', t: 'Anki', m: 20, status: 'todo' } as Item)
  const l = names(M.tilesFor(days, ask('next', 8)))
  assert.match(l, /Anki/)
  assert.equal(l.split(',').length, M.TILES)
})
test('a plan made elsewhere opens with the last step', () => {
  const d = day()
  assert.equal(M.firstStep(d), 0)
  d.tapped = true
  put(d, 'read', 'next', at(9))
  assert.equal(M.firstStep(d), 1)
  delete d.tapped
  assert.equal(M.firstStep(d), 4)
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

test('a day that was emptied begins again, one in the middle of the steps does not', () => {
  const d = day()
  assert.equal(M.stepFor(d, null), 0)
  // tapped nothing yet, or took it all off again in the steps
  assert.equal(M.stepFor(d, { n: 1, full: false }), 1)
  assert.equal(M.stepFor(d, { n: 2, full: false }), 2)
  // "Clear day", here or elsewhere
  for (const n of [1, 2, 3, 4] as const) assert.equal(M.stepFor(d, { n, full: true }), 0)
  assert.equal(M.stepFor(d, { n: 4 }), 0)
  put(d, 'read', 'next', at(9))
  assert.equal(M.stepFor(d, { n: 2, full: true }), 2)
  assert.equal(M.stepFor(d, { n: 0, full: false }), 4)
})
test('a small thing takes no time, and cooking goes into the meal', () => {
  const d = day()
  put(d, 'teeth', 'next', at(17))
  assert.equal(d.items[0].quick, true)
  put(d, 'dinner', 'next', at(17))
  put(d, 'cooking', 'next', at(17))
  const meal = d.items.find(i => i.t === 'Dinner')!,
    cook = d.items.find(i => i.t === 'Cooking')!
  assert.equal(cook.parent, meal.id)
  assert.equal(spanOf(meal, d.items), meal.m + cook.m)
  assert.equal(madeOf(meal, d.items), 'cooked')
  outOf(d, cook)
  assert.ok(!cook.parent && !cook.lead)
  assert.equal(madeOf(meal, d.items), undefined)
  setMade(d, meal.id, 'takeaway')
  assert.equal(madeOf(meal, d.items), 'takeaway')
})
test('the record knows when it was cooked and when it was eaten', () => {
  const d = day()
  put(d, 'dinner', 'next', at(17))
  const meal = d.items[0]
  setMade(d, meal.id, 'cooked', 45)
  Object.assign(meal, { status: 'done', m: 30, startAt: at(18), doneAt: at(19, 15) })
  finishInside(meal, d.items, at(19, 15))
  const cook = d.items.find(i => i.lead)!
  assert.deepEqual([cook.status, cook.startAt, cook.doneAt], ['done', at(18), at(18, 45)])
})
test('the plan pasted on another device ends the wait', () => {
  const d = day(),
    was = planSign(d),
    waiting = { mode: 'plan', text: 'x', sent: 'yes' } as const
  assert.equal(answeredElsewhere(waiting, was, planSign(d)), false)
  put(d, 'read', 'next', at(9))
  assert.equal(answeredElsewhere(waiting, was, planSign(d)), true)
  assert.equal(answeredElsewhere({ ...waiting, sent: '' }, was, planSign(d)), false)
})
