// A colour says how big a deal a task is and nothing else; optional is a mark of its own; done by follows the big one.
// Days from before read exactly as they did, also after a sync with an older doneby.
import './load.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
const B = await load<typeof import('../src/core/doneBy')>('../src/core/doneBy.ts')
const C = await load<typeof import('../src/core/colours')>('../src/core/colours.ts')
const K = await load<typeof import('../src/core/kind')>('../src/core/kind.ts')
const A = await load<typeof import('../src/core/apply')>('../src/core/apply.ts')
const M = await load<typeof import('../src/core/syncMerge')>('../src/core/syncMerge.ts')
const H = await load<typeof import('../src/core/history')>('../src/core/history.ts')
const { kindOf } = await load<typeof import('../src/core/filter')>('../src/core/filter.ts')
const { CATS } = await load<typeof import('../src/core/content')>('../src/core/content.ts')
const { builtinModules, saveUserModules } =
  await load<typeof import('../src/core/modules')>('../src/core/modules.ts')
const { thingOf } = await load<typeof import('../src/core/myDay')>('../src/core/myDay.ts')
const { xpForItem } = await load<typeof import('../src/core/xp')>('../src/core/xp.ts')
const { itemToTemplate } = await load<typeof import('../src/core/plans')>('../src/core/plans.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = P.LIVE_DATE
const day = (items: object[], o = {}): Day =>
  ({
    date: D,
    items,
    coffee: [],
    brief: {},
    v3: 1,
    v4: 1,
    planStart: atDate('10:00', D),
    ...o,
  }) as unknown as Day
const it = (t: string, prio?: string, o = {}) =>
  ({ id: t, k: 'c', t, m: 60, w: 'mid', status: 'todo', gb: 0, ...(prio ? { prio } : {}), ...o }) as Item
const by = (d: Day) => {
  S.day = d
  S.days.clear()
  S.viewDate = D
  const f = P.finish()
  return hm(f.tasks) + ' ' + (f.over ? 'over' : P.decides()?.t)
}
const tap = (id: string, used = new Set<string>()) => P.mkAll(thingOf(id)!.tpl, used, D)[0]
beforeEach(() => {
  S.set.mods = []
  S.set.colours = undefined
  S.timer = null
})

test('every built-in activity has a sensible colour, and none starts as the big one', () => {
  const c = (id: string) => tap(id).prio
  for (const id of ['teeth', 'trash', 'coffee', 'tv', 'games']) assert.equal(c(id), 'routine', id)
  for (const id of ['shower', 'brk', 'walk', 'groceries', 'dinner', 'read', 'anki'])
    assert.equal(c(id), 'steady', id)
  for (const id of ['work', 'gym', 'study', 'language-output']) assert.equal(c(id), 'keystone', id)
  const ids = new Set(CATS.flatMap(([, l]) => l))
  for (const id of Object.keys(C.COLOUR)) assert.ok(ids.has(id), id + ' is an activity')
  for (const m of builtinModules()) assert.notEqual(C.colourOf(m.id), 'anchor')
})
test('what somebody changes is remembered for that activity, gold is not', () => {
  const a = tap('walk')
  C.keepColour(a, 'keystone')
  assert.equal(tap('walk').prio, 'keystone')
  C.keepColour(a, 'anchor')
  assert.equal(tap('walk').prio, 'keystone')
  // the activity's own editor says something else later: that holds
  saveUserModules([{ id: 'walk', name: 'Walk', rarity: 'routine', minutes: 30 }])
  assert.equal(tap('walk').prio, 'routine')
  const own = it('Feed the cat', 'steady')
  C.keepColour(own, 'routine')
  assert.equal(P.mkFrom({ t: 'Feed the cat', m: 5 }, new Set()).prio, 'routine')
  assert.equal(P.mkFrom({ t: 'Feed the dog', m: 5 }, new Set()).prio, 'steady')
})
test('everyday is not optional; watching TV is, in whatever colour', () => {
  assert.equal(K.isOptional(tap('teeth')), false)
  const tv = tap('tv')
  assert.equal(K.isOptional(tv), true)
  B.paint(day([tv]), tv, 'keystone')
  assert.equal(tv.prio, 'keystone')
  assert.equal(K.isOptional(tv), true)
  const t = tap('teeth')
  B.paint(day([t]), t, 'steady')
  B.paint(day([t]), t, 'routine')
  assert.equal(K.isOptional(t), false)
})
test('a grey task counts like any other', () => {
  const t = { ...tap('teeth'), gb: 0 },
    w = { ...tap('walk'), gb: 0 }
  assert.equal(by(day([w, t])), '10:35 Brush teeth')
  assert.equal(H.dayHeat(day([w, t])).total, 2)
})

/* ----- done by ----- */
test('done by is the end of the big one, with everything before it', () => {
  const l = [it('a', 'steady'), it('Write', 'anchor'), it('b', 'keystone'), it('Dinner', 'steady')]
  assert.equal(by(day(l)), '12:00 Write')
  assert.equal(by(day([l[1], l[0], l[2]])), '11:00 Write')
  // several: the last
  assert.equal(by(day([l[1], l[0], it('Call', 'anchor'), l[3]])), '13:00 Call')
})
test('the big one finished before its turn: what stood before it still counts', () => {
  const d = day([it('a', 'steady'), it('Write', 'anchor'), it('b', 'keystone')])
  B.passMark(d, d.items[1])
  Object.assign(d.items[1], { status: 'done', doneAt: atDate('10:00', D) })
  assert.match(by(d), / a$/)
  // and taken back
  d.items.sort((x, y) => x.id.localeCompare(y.id))
  Object.assign(
    d.items.find(i => i.id === 'Write')!,
    { status: 'todo' },
  )
  B.takeMark(
    d,
    d.items.find(i => i.id === 'Write')!,
  )
  assert.match(by(d), / Write$/)
  // done in its turn there is nothing before it, and the mark stays where it is
  const e = day([it('Write', 'anchor'), it('b', 'keystone')])
  B.passMark(e, e.items[0])
  assert.equal(e.doneAfter, undefined)
})
test('when the big one is done, what comes after it changes nothing', () => {
  const at = atDate('11:00', D),
    d = day(
      [{ ...it('Write', 'anchor'), status: 'done', startAt: at - 36e5, doneAt: at }, it('Laundry', 'steady')],
      {
        startedAt: at - 36e5,
      },
    )
  assert.equal(by(d), '11:00 over')
  // and what was done after it doesn't either
  const e = structuredClone(d)
  e.items.splice(1, 0, { ...it('Lunch', 'steady'), status: 'done', startAt: at, doneAt: at + 18e5 })
  assert.equal(by(e), '11:00 over')
  // one that was only logged was never what the day was for
  d.items[0].logged = true
  assert.match(by(d), /Laundry$/)
})
test('without a big one: the mark, else the last thing that is no meal or leisure', () => {
  const l = [it('Anki', 'steady'), it('Tidy', 'steady'), it('Dinner', 'steady'), it('TV', 'steady')]
  assert.equal(by(day(l)), '12:00 Tidy')
  const d = day(l.map(i => ({ ...i })))
  B.markAfter(d, 'Dinner', ['Anki', 'Tidy', 'Dinner', 'TV'])
  assert.equal(by(d), '13:00 Dinner')
  assert.equal(d.items[3].prio, 'steady', 'its colour stays')
  assert.ok(K.isOptional(d.items[3]))
  B.markAfter(d, 'Anki', ['Anki', 'Tidy', 'Dinner', 'TV'])
  assert.equal(by(d), '11:00 Anki')
  // a big one takes over, and what the mark had made optional counts again
  B.setBig(d, 'Tidy', true)
  assert.equal(by(d), '12:00 Tidy')
  assert.equal(K.isOptional(d.items[2]), false)
  // only meals: the last of them
  assert.equal(by(day([l[2]])), '11:00 Dinner')
})
test('what matters is done, only dinner is left: the day is done', () => {
  const at = atDate('11:00', D),
    d = day(
      [{ ...it('Anki', 'steady'), status: 'done', startAt: at - 36e5, doneAt: at }, it('Dinner', 'steady')],
      {
        startedAt: at - 36e5,
      },
    )
  assert.equal(by(d), '11:00 over')
})
test('there is one big one: another one gets its own colour back', () => {
  const d = day([tap('work'), tap('walk', new Set(['work']))])
  B.setBig(d, d.items[0].id, true)
  B.setBig(d, d.items[1].id, true)
  assert.deepEqual(
    d.items.map(i => i.prio),
    ['keystone', 'anchor'],
  )
  B.setBig(d, d.items[1].id, false)
  assert.deepEqual(
    d.items.map(i => i.prio),
    ['keystone', 'steady'],
  )
})
test('the usual big one is suggested only when the days make it clear', () => {
  const past = (n: number, big: string) =>
      Array.from({ length: n }, () =>
        day([tap('work'), tap('read')].map(i => ({ ...i, prio: kindOf(i) === big ? 'anchor' : 'steady' }))),
      ),
    d = day([tap('read'), tap('work')])
  assert.equal(B.usualBig(d, past(2, 'work'), kindOf), undefined)
  assert.equal(kindOf(B.usualBig(d, past(4, 'work'), kindOf)!), 'work')
  assert.equal(B.usualBig(d, [...past(4, 'work'), ...past(4, 'read')], kindOf), undefined)
  assert.equal(B.usualBig(day([tap('walk')]), past(6, 'work'), kindOf), undefined)
})

/* ----- old days ----- */
/** Days as they were saved by doneby 0.8 and before. */
const OLD = () =>
  day([
    it('Write', 'steady'),
    it('Shower', 'routine'),
    it('Gaming', 'routine', { kind: 'fill' }),
    it('Film', 'keystone'),
    it('Done', 'routine', { status: 'done', doneAt: 5 }),
  ])
test('a grey task of an old day is optional, as it always was', () => {
  const d = OLD()
  assert.deepEqual(
    d.items.map(i => K.isOptional(i)),
    [false, true, true, false, true],
  )
  const was = JSON.stringify(d)
  // read, exported and put back: nothing about it changes
  assert.equal(JSON.stringify(A.cleanDay(JSON.parse(was))), was)
  const back = A.applyPlan(day([]), A.dayToPlan(d, true), {
    date: D,
    happened: true,
    now: 0,
    mode: 'update',
  }).day
  assert.deepEqual(
    back.items.map(i => [i.prio, i.free]),
    d.items.map(i => [i.prio, i.free]),
  )
  // what was left of it is not missing, and its XP stays
  assert.equal(H.dayHeat(d).total, 3)
  assert.equal(xpForItem(d.items[4]), 10)
})
test('the mark for optional goes with a task: in a file, in a saved plan, and nowhere else', () => {
  const t = tap('teeth'),
    tv = tap('tv'),
    d = day([t, tv])
  assert.deepEqual([t.free, tv.free], [[false, 'routine'], undefined])
  const back = A.applyPlan(day([]), JSON.parse(JSON.stringify(A.dayToPlan(d, true))), {
    date: D,
    happened: true,
    now: 0,
    mode: 'update',
  }).day
  assert.deepEqual(
    back.items.map(i => K.isOptional(i)),
    [false, true],
  )
  assert.equal(K.isOptional(P.mkFrom(itemToTemplate(t), new Set())), false)
  // rubbish from outside is thrown away
  assert.equal((A.cleanItem({ ...t, free: 'yes' }) as Item).free, undefined)
})
test('synced with an older doneby: what it doesn’t know stays, and what it says holds', () => {
  const meta = { localAt: 2, remoteAt: 3, localDev: 'new', remoteDev: 'old' },
    base = day([tap('teeth'), tap('walk', new Set(['teeth']))]),
    [teeth, walk] = base.items.map(i => i.id),
    copy = () => JSON.parse(JSON.stringify(base)) as Day,
    find = (d: Day, id: string) => d.items.find(i => i.id === id)!
  // the older one ticks something and leaves the mark alone
  const ticks = copy()
  Object.assign(find(ticks, teeth), { status: 'done', doneAt: 5 })
  const one = M.mergeItem3Way(find(base, teeth), find(copy(), teeth), find(ticks, teeth), meta)
  assert.equal(K.isOptional(one), false)
  // it makes a task grey, which means optional there
  const grey = { ...find(copy(), walk), prio: 'routine' } as Item,
    two = M.mergeItem3Way(find(base, walk), find(copy(), walk), grey, meta)
  assert.equal(K.isOptional(two), true)
  // and blue again: a must-do there, and here
  const opt = { ...find(copy(), walk) }
  K.setOptional(opt, true)
  assert.equal(K.isOptional(opt), true)
  assert.equal(K.isOptional({ ...opt, prio: 'keystone' }), false)
  // an old day that only one side touched is still read the old way
  const old = OLD()
  const mixed = M.mergeItem3Way(
    old.items[1],
    { ...old.items[1], m: 20 },
    { ...old.items[1], t: 'Bath' },
    meta,
  )
  assert.deepEqual([K.isOptional(mixed), mixed.free, mixed.prio], [true, undefined, 'routine'])
})
