// A day that is tapped together gets laid out the way a sensible person would do it, without any AI.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'
const N = await (import('../src/core/sense.ts') as Promise<typeof import('../src/core/sense')>)
const M = await (import('../src/core/myDay.ts') as Promise<typeof import('../src/core/myDay')>)
const { flowStarts } = await (import('../src/core/timeline.ts') as Promise<
  typeof import('../src/core/timeline')
>)
const { topLevel } = await (import('../src/core/inside.ts') as Promise<typeof import('../src/core/inside')>)
const { kindOf } = await (import('../src/core/filter.ts') as Promise<typeof import('../src/core/filter')>)
const { mkAll } = await (import('../src/core/plan.ts') as Promise<typeof import('../src/core/plan')>)

const { place, setDone, tidyStart } = await (import('../src/core/start.ts') as Promise<
  typeof import('../src/core/start')
>)

const DATE = '2031-05-06'
const at = (h: number, m = 0) => new Date(2031, 4, 6, h, m).getTime()
const hm = (t: number) => new Date(t).toTimeString().slice(0, 5)
const LEISURE = new Set(['games', 'tv', 'youtube', 'music', 'podcast', 'rest', 'fun-reading', 'browsing'])
type Opt = { now: number; wake?: number; bed?: number; habits?: ReturnType<typeof N.habitsOf> }
const o = (x: Opt) => ({ gap: 5, len: (i: Item) => i.m, leisure: (i: Item) => LEISURE.has(kindOf(i)), ...x })
const thing = (d: Day, id: string, min?: number) => {
  const [it] = mkAll(M.thingOf(id)?.tpl ?? { t: id, m: 30 }, new Set(d.items.map(i => i.id)), DATE)
  if (min) it.m = min
  d.items.push(it)
  return it
}
/** Tapped in this order, laid out after each tap as in the app. */
const tap = (ids: string, x: Opt) => {
  const d = { date: DATE, coffee: [], items: [], tapped: true } as Day
  for (const id of ids.split(' ')) {
    const [name, min] = id.split(':')
    thing(d, name, +min || undefined)
    N.layOut(d, o(x))
  }
  return d
}
/** "10:24 teeth": when everything starts, in order. */
const plan = (d: Day, x: Opt) => {
  const l = topLevel(d.items).filter(i => i.status === 'todo'),
    { map } = flowStarts(
      l.map(i => ({ id: i.id, min: i.m, at: i.at, around: i.around })),
      x.now,
      5,
      true,
    )
  return l.map(i => hm(map[i.id]) + ' ' + kindOf(i))
}
const order = (d: Day) => topLevel(d.items).map(kindOf).join(' ')
const EIGHT = 'teeth walk read shower brk dinner anki language-output'

test('the eight taps of a real morning give a sensible day', () => {
  const x = { now: at(10, 24), wake: at(10, 24) },
    d = tap(EIGHT, x)
  assert.deepEqual(plan(d, x), [
    '10:24 teeth',
    '10:34 shower',
    '10:49 brk',
    '11:09 walk',
    '11:44 read',
    '12:14 anki',
    '12:39 language-output',
    '19:00 dinner',
  ])
})
test('with the walk at 11:30, breakfast is before it and the free time in front of it is used', () => {
  const x = { now: at(10, 24), wake: at(10, 24) },
    d = tap(EIGHT, x)
  d.items.find(i => i.k === 'walk')!.at = at(11, 30)
  N.layOut(d, o(x))
  assert.deepEqual(plan(d, x), [
    '10:24 teeth',
    '10:34 shower',
    '10:49 brk',
    '11:09 anki',
    '11:30 walk',
    '12:05 read',
    '12:35 language-output',
    '19:00 dinner',
  ])
})
test('the order things are tapped in makes no difference to the meals', () => {
  for (const ids of ['dinner lunch brk', 'lunch dinner brk', 'brk dinner lunch'])
    assert.equal(order(tap(ids, { now: at(8), wake: at(7, 30) })), 'brk lunch dinner', ids)
})
test('dinner is never in the early afternoon because it was tapped early', () => {
  for (const h of [7, 10, 13, 16]) {
    const x = { now: at(h), wake: at(7) }
    assert.deepEqual(plan(tap('dinner', x), x), ['19:00 dinner'], String(h))
  }
  const late = { now: at(20, 15), wake: at(7) }
  assert.deepEqual(plan(tap('dinner', late), late), ['20:15 dinner'])
})
test('a late breakfast moves lunch back, and lunch moves dinner back', () => {
  const x = { now: at(12, 10), wake: at(11, 50) },
    d = plan(tap('dinner lunch brk', x), x)
  assert.deepEqual(
    d.map(s => s.slice(6)),
    ['brk', 'lunch', 'dinner'],
  )
  assert.equal(d[0].slice(0, 5), '12:10')
  assert.ok(d[1] > '14:50' && d[1] < '16:00', d[1])
  assert.ok(d[2] >= '19:00' && d[2] < '20:30', d[2])
})
test('somebody up at 14:00 has breakfast first and dinner in the evening', () => {
  const x = { now: at(14, 5), wake: at(14) },
    d = plan(tap('dinner read shower brk', x), x)
  assert.deepEqual(d, ['14:05 shower', '14:20 brk', '14:40 read', '20:00 dinner'])
})
test('a night shift: up in the afternoon, work at ten, the meals lie around it', () => {
  const x = { now: at(16, 10), wake: at(16), bed: at(32) },
    d = tap('brk shower lunch dinner', x)
  thing(d, 'work').at = at(22)
  N.layOut(d, o(x))
  const p = plan(d, x)
  assert.deepEqual(
    p.map(s => s.slice(6)),
    ['shower', 'brk', 'lunch', 'work', 'dinner'],
  )
  assert.equal(p[3], '22:00 work')
  assert.equal(p[2], '19:30 lunch')
})
test('nothing planned starts before now, whatever the hour', () => {
  for (let h = 5; h < 24; h++) {
    const x = { now: at(h, 7), wake: at(Math.min(h, 7)) },
      d = tap('teeth shower brk work:120 lunch gym dinner tv read', x)
    const l = d.items.map(i => ({ id: i.id, min: i.m, at: i.at, around: i.around }))
    for (const t of Object.values(flowStarts(l, x.now, 5, true).map)) assert.ok(t >= x.now, h + ': ' + hm(t))
    const o2 = order(d)
    assert.ok(o2.indexOf('brk') < o2.indexOf('lunch') && o2.indexOf('lunch') < o2.indexOf('dinner'), o2)
  }
})
test('what wants the same part of the day keeps the order it was tapped in', () => {
  const x = { now: at(9), wake: at(8) }
  assert.equal(order(tap('anki read project-work groceries', x)), 'anki read project-work groceries')
  assert.equal(order(tap('groceries project-work read anki', x)), 'groceries project-work read anki')
})
test('a fixed time stays, what fits goes before it, what does not fit goes after it', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('project-work read anki', x)
  thing(d, 'appointment').at = at(10)
  N.layOut(d, o(x))
  assert.deepEqual(plan(d, x), ['09:00 read', '09:30 anki', '10:00 appointment', '11:05 project-work'])
})
test('between two fixed times it is filled too', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('read anki laundry', x)
  thing(d, 'appointment').at = at(9, 10)
  thing(d, 'meeting').at = at(11, 10)
  N.layOut(d, o(x))
  assert.deepEqual(plan(d, x), [
    '09:10 appointment',
    '10:15 read',
    '10:45 anki',
    '11:10 meeting',
    '11:45 laundry',
  ])
})
test('on a long day of work lunch is had during it', () => {
  const x = { now: at(8), wake: at(7, 30) },
    d = tap('lunch work brk dinner teeth', x),
    get = (id: string) => d.items.find(i => kindOf(i) === id)!
  assert.equal(order(d), 'teeth brk work dinner')
  assert.equal(get('lunch').parent, get('work').id)
  // a short one isn't: lunch comes after it
  assert.equal(order(tap('lunch work:200 brk', x)), 'brk work lunch')
  // the work is off again, or lunch has a time: it stands on its own
  const off = structuredClone(d)
  off.items = off.items.filter(i => kindOf(i) !== 'work')
  N.layOut(off, o(x))
  assert.equal(order(off), 'teeth brk lunch dinner')
  get('lunch').at = at(13)
  N.layOut(d, o(x))
  assert.equal(get('lunch').parent, undefined)
})
test('the same when it is over', () => {
  const now = at(18),
    d = { date: DATE, coffee: [], items: [], tapped: true, wokeAt: at(7) } as unknown as Day
  for (const id of ['brk', 'work', 'lunch']) {
    setDone(d.items, thing(d, id), true, now)
    N.layOut(d, o({ now, wake: at(7) }))
    tidyStart(d, now)
  }
  assert.equal(order(d), 'brk work')
  const lunch = d.items.find(i => kindOf(i) === 'lunch')!
  assert.deepEqual([lunch.status, !!lunch.parent, lunch.early], ['done', true, true])
  d.items = d.items.filter(i => kindOf(i) !== 'work')
  N.layOut(d, o({ now, wake: at(7) }))
  tidyStart(d, now)
  assert.deepEqual([hm(lunch.startAt!), lunch.early, lunch.parent], ['12:30', undefined, undefined])
})
test('a film and a game wait for the evening, after dinner', () => {
  const x = { now: at(11), wake: at(8) }
  assert.deepEqual(plan(tap('tv dinner read', x), x), ['11:00 read', '19:00 dinner', '20:15 tv'])
})
test('the teeth twice: once now, once before bed', () => {
  const x = { now: at(8), wake: at(7, 50), bed: at(23) },
    d = tap('teeth brk teeth read', x)
  assert.deepEqual(plan(d, x), ['08:00 teeth', '08:10 brk', '08:30 read', '22:40 teeth'])
  // and tapped in the evening it is the last thing
  const late = { now: at(19, 30), wake: at(7, 50), bed: at(23) }
  assert.deepEqual(plan(tap('teeth dinner', late), late), ['19:30 dinner', '22:40 teeth'])
})

/* ----- what this person usually does ----- */
const past = (n: number, things: [k: string, h: number, m?: number][], wake = 7.5): Day[] =>
  Array.from({ length: n }, (_, i) => ({
    date: '2031-04-' + String(10 + i),
    coffee: [],
    wokeAt: new Date(2031, 3, 10 + i).getTime() + wake * 36e5,
    items: things.map(([k, h, m = 0], j) => ({
      id: 'p' + i + j,
      k,
      t: M.thingOf(k)?.name ?? k,
      m: 30,
      status: 'done',
      startAt: new Date(2031, 3, 10 + i, h, m).getTime(),
      doneAt: new Date(2031, 3, 10 + i, h, m + 30).getTime(),
    })),
  })) as unknown as Day[]
test('what this person usually does wins over what people usually do', () => {
  const habits = N.habitsOf(
      past(4, [
        ['dinner', 17, 30],
        ['read', 21, 30],
        ['walk', 18, 15],
      ]),
    ),
    x = { now: at(9), wake: at(7, 30), habits }
  assert.deepEqual(plan(tap('read dinner walk anki', x), x), [
    '09:00 anki',
    '17:30 dinner',
    '18:05 walk',
    '21:30 read',
  ])
})
test('two days are no habit, and neither is a different hour each day', () => {
  assert.equal(N.habitsOf(past(2, [['read', 21]])).size, 0)
  const wild = [6, 12, 18, 22].flatMap((h, i) =>
    past(1, [['read', h]]).map(d => ({ ...d, date: '2031-04-1' + i })),
  )
  wild.forEach(
    (d, i) => (d.items[0].startAt = new Date(d.date + 'T00:00').getTime() + [6, 12, 18, 22][i] * 36e5),
  )
  assert.equal(N.habitsOf(wild).size, 0)
})
test('times that were only guessed are no evidence', () => {
  const days = past(5, [['read', 21]])
  for (const d of days) d.items[0].known = { s: ['guess', d.items[0].startAt!] }
  assert.equal(N.habitsOf(days).size, 0)
})
test('somebody who gets up at a different hour each day is counted from waking up', () => {
  const days = [6, 8, 10, 12].map((w, i) => {
    const date = '2031-04-1' + i,
      up = new Date(date + 'T00:00').getTime() + w * 36e5
    return {
      date,
      coffee: [],
      wokeAt: up,
      items: [
        { id: 'a', k: 'yoga', t: 'Yoga', m: 20, status: 'done', startAt: up + 40 * 6e4, doneAt: up + 36e5 },
      ],
    } as unknown as Day
  })
  assert.deepEqual(N.habitsOf(days).get('yoga'), { min: 40, awake: true, n: 4 })
})
test('the second time of a day has its own usual hour', () => {
  const habits = N.habitsOf(
      past(4, [
        ['teeth', 7, 40],
        ['teeth', 22, 10],
      ]),
    ),
    x = { now: at(8), wake: at(7, 30), habits }
  assert.deepEqual(plan(tap('teeth teeth read', x), x), ['08:00 teeth', '08:10 read', '22:10 teeth'])
})

/* ----- their own order ----- */
test('in somebody’s own order a new thing is fitted in and nothing else moves', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('read anki dinner groceries', x)
  // moved by hand: shopping first
  d.items.unshift(
    ...d.items.splice(
      d.items.findIndex(i => kindOf(i) === 'groceries'),
      1,
    ),
  )
  const was = order(d)
  const put = (id: string) => {
    const it = thing(d, id)
    N.fitIn(d, it.id, o(x))
    return it
  }
  put('brk')
  assert.equal(order(d), 'brk ' + was)
  put('tv')
  assert.equal(order(d), 'brk ' + was + ' tv')
  put('lunch')
  assert.equal(order(d), 'brk groceries read anki lunch dinner tv')
  assert.deepEqual(plan(d, x).slice(-3), ['12:30 lunch', '19:00 dinner', '20:15 tv'])
})
test('a new thing never pushes something off its fixed time', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('read', x),
    dentist = thing(d, 'appointment')
  dentist.at = at(9, 50)
  const a = thing(d, 'shower')
  N.fitIn(d, a.id, o(x))
  assert.deepEqual(plan(d, x), ['09:00 shower', '09:15 read', '09:50 appointment'])
  const b = thing(d, 'brk', 30)
  N.fitIn(d, b.id, o(x))
  assert.deepEqual(plan(d, x), ['09:00 shower', '09:15 read', '09:50 appointment', '10:55 brk'])
})
test('a second time set by hand moves only that one', () => {
  const x = { now: at(10), wake: at(9) },
    d = tap('read anki laundry walk', x)
  const walk = d.items.find(i => i.k === 'walk')!
  walk.at = at(10, 40)
  N.fitTime(d, walk.id, o(x))
  assert.equal(order(d), 'read walk anki laundry')
  walk.at = at(11)
  N.fitTime(d, walk.id, o(x))
  assert.equal(order(d), 'read anki walk laundry')
})
test('a soft time somebody said is kept, one of the app is worked out again', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('dinner read', x),
    dinner = d.items.find(i => kindOf(i) === 'dinner')!
  assert.equal(dinner.around, at(19))
  dinner.around = at(18)
  N.layOut(d, o(x))
  assert.equal(dinner.around, at(18))
})
test('what was done is put in the order of a day, unless somebody said when', () => {
  const done = (id: string, d: Day) => (thing(d, id).status = 'done')
  const d = { date: DATE, coffee: [], items: [], tapped: true } as Day
  for (const id of ['lunch', 'walk', 'brk', 'teeth']) done(id, d)
  N.layOut(d, o({ now: at(16), wake: at(8) }))
  assert.equal(order(d), 'teeth brk walk lunch')
})
test('what goes on inside a task stays with it', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('walk', x),
    pod = thing(d, 'podcast')
  pod.parent = d.items[0].id
  thing(d, 'shower')
  N.layOut(d, o(x))
  assert.deepEqual(d.items.map(kindOf), ['shower', 'walk', 'podcast'])
})
test('a new thing takes a free stretch that is long enough, in their own order too', () => {
  const x = { now: at(9), wake: at(8) },
    d = tap('read', x)
  thing(d, 'appointment').at = at(11)
  const a = thing(d, 'laundry')
  N.fitIn(d, a.id, o(x))
  assert.deepEqual(plan(d, x), ['09:00 read', '09:30 laundry', '11:00 appointment'])
  // one that is too long goes after it
  const b = thing(d, 'project-work', 90)
  N.fitIn(d, b.id, o(x))
  assert.equal(order(d), 'read laundry appointment project-work')
})
test('a time the app gave is nothing to be reminded of, and nothing to save with a plan', async () => {
  const { softDue } = await (import('../src/core/inside.ts') as Promise<typeof import('../src/core/inside')>),
    { itemToTemplate } = await (import('../src/core/plans.ts') as Promise<
      typeof import('../src/core/plans')
    >),
    d = tap('dinner', { now: at(9), wake: at(8) }),
    it = d.items[0]
  assert.equal(it.around, at(19))
  assert.equal(softDue(d.items, at(20)), undefined)
  assert.equal(itemToTemplate(it, undefined, DATE).aroundHm, undefined)
  it.around = at(18)
  assert.equal(softDue(d.items, at(20)), it)
})
test('a tap puts a thing where it belongs on a day with an order of its own', () => {
  const x = { now: at(9), wake: at(8) },
    d = { date: DATE, coffee: [], items: [] } as Day
  M.addThing(d, M.thingOf('dinner')!.tpl, 'next', x.now, o(x))
  M.addThing(d, M.thingOf('brk')!.tpl, 'next', x.now, o(x))
  assert.equal(order(d), 'brk dinner')
})
test('a plan from outside is an order of its own', async () => {
  const { applyPlan } = await (import('../src/core/apply.ts') as Promise<typeof import('../src/core/apply')>),
    d = tap('read dinner', { now: at(9), wake: at(8) }),
    r = applyPlan(d, { items: [{ name: 'Walk' }] } as never, { mode: 'append', date: DATE })
  assert.equal(d.tapped, true)
  assert.equal(r.day.tapped, undefined)
})
test('what was done without a time was at its usual time, never after now', () => {
  const log = (now: number) => {
      const d = { date: DATE, coffee: [], items: [], tapped: true, wokeAt: at(7) } as unknown as Day
      for (const id of ['dinner', 'lunch', 'teeth', 'brk']) {
        setDone(d.items, thing(d, id), true, now)
        N.layOut(d, o({ now, wake: at(7) }))
        tidyStart(d, now)
      }
      return d
    },
    say = (d: Day) => d.items.map(i => hm(i.startAt!) + ' ' + kindOf(i)).join()
  assert.equal(say(log(at(22))), '07:05 teeth,07:30 brk,12:30 lunch,19:00 dinner')
  // somebody had dinner by three: before now, and after lunch
  const early = log(at(15))
  assert.equal(say(early), '07:05 teeth,07:30 brk,12:30 lunch,14:30 dinner')
  assert.ok(early.items.every(i => i.doneAt! <= at(15)))
  // put somewhere else by hand, its new place says when
  place(early, early.items[3].id, { side: 'done', before: early.items[2].id }, at(15))
  tidyStart(early, at(15))
  assert.match(say(early), /^07:05 teeth,07:30 brk,07:45 dinner,12:30 lunch$/)
})
test('breakfast comes first on a day like the others, whatever else usually comes early', () => {
  const habits = new Map([
      ['brk', { min: 90, awake: true, n: 9 }],
      ['project-work', { min: 150, awake: true, n: 9 }],
    ]),
    d = tap('project-work brk', { now: at(8, 5), wake: at(8, 5), habits })
  assert.equal(order(d), 'brk project-work')
})
