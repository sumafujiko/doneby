// States: what a stretch of a day was like. Never a task, so never in the way of one.
import './load.ts'
import { FakeCloud, FakeDevice } from './fakes.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DayEvent } from '../src/core/events.ts'
import type { Marks } from '../src/core/deleted.ts'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { setBackend } = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const { mergeMarks } = await load<typeof import('../src/core/deleted')>('../src/core/deleted.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const T = await load<typeof import('../src/core/states')>('../src/core/states.ts')
const C = await load<typeof import('../src/core/stateStats')>('../src/core/stateStats.ts')
const { readCard, writeCard } = await load<typeof import('../src/core/card')>('../src/core/card.ts')
const { checkFile } = await load<typeof import('../src/core/format')>('../src/core/format.ts')
const { statesCsv } = await load<typeof import('../src/core/csv')>('../src/core/csv.ts')
const { cardOf } = await load<typeof import('../src/core/friends')>('../src/core/friends.ts')
const { syncOnce } = await load<typeof import('../src/core/sync')>('../src/core/sync.ts')
const { totalXP } = await load<typeof import('../src/core/xp')>('../src/core/xp.ts')

const D1 = '2026-03-01',
  D2 = '2026-03-02',
  D3 = '2026-03-10',
  at = (h: number, m = 0) => new Date(2026, 2, 1, h, m).getTime()
const ev = (id: string, date: string, t: number, name: string, data: Record<string, unknown>): DayEvent => ({
  id,
  v: 1,
  at: t,
  tz: 0,
  date,
  device: 'pc',
  type: 'state',
  activity: 'state:' + name.toLowerCase(),
  name,
  data,
})
const task = (id: string, x: Partial<Item> = {}) =>
  ({ id, k: id, t: id, m: 25, w: 'mid', ic: '', status: 'done', ...x }) as Item
const fresh = () => {
  const dev = new FakeDevice('pc', 1000)
  setBackend(dev.backend)
  return dev
}

test('the last word about a state counts, whatever order the events come in', () => {
  const list = [
    ev('3', D1, 30, 'Ill', { state: 'a', start: at(15) }),
    ev('1', D1, 10, 'Ill', { state: 'a', start: at(14) }),
    ev('2', D1, 20, 'Visitors', { state: 'b' }),
    ev('4', D1, 40, 'Visitors', { state: 'b', takes: true }),
  ]
  assert.deepEqual(T.statesFrom(list), [{ id: 'a', date: D1, name: 'Ill', start: at(15) }])
  assert.deepEqual(T.statesFrom([...list].reverse()), T.statesFrom(list))
})

test('write one down, put it right, take it off and bring it back', () => {
  fresh()
  const s = T.putState({ date: D1, name: 'drinking', start: at(19) })!
  assert.equal(s.icon, '🍺')
  T.putState({ ...s, start: at(20), end: at(23) })
  assert.deepEqual(
    T.statesOn(D1).map(x => [x.start, x.end]),
    [[at(20), at(23)]],
  )
  T.takeState(s)
  assert.deepEqual(T.statesOn(D1), [])
  T.putState(s)
  assert.equal(T.statesOn(D1).length, 1)
  assert.deepEqual(T.statesOn(D2), [])
})

test('a state is nothing about tasks: no task events, no XP, nothing for friends', () => {
  const e = ev('1', D1, 10, 'Ill', { state: 'a' })
  assert.equal(E.aboutTasks(e), false)
  assert.deepEqual(E.sessionsFrom([e]), [])
  const day: Day = { date: D1, items: [task('read')], coffee: [] },
    xp = totalXP([day])
  assert.equal(totalXP([{ ...day, states: [{ name: 'Ill' }] } as Day]), xp)
  assert.ok(!JSON.stringify(cardOf({ name: 'robin', states: [{ name: 'Ill' }] })).includes('Ill'))
})

test('it reaches the other device and leaves with its day, and only with its day', async () => {
  const cloud = new FakeCloud(),
    pc = new FakeDevice('pc', 1000),
    phone = new FakeDevice('phone', 1000)
  pc.mergeEvents([
    ev('1', D1, 100, 'Ill', { state: 'a' }),
    ev('2', D2, 200, 'Visitors', { state: 'b', start: at(40) }),
  ])
  await syncOnce('u', pc, cloud)
  await syncOnce('u', phone, cloud)
  const on = (d: FakeDevice) => T.statesFrom([...d.events.values()]).map(s => s.name)
  assert.deepEqual(on(phone), ['Ill', 'Visitors'])
  pc.clock = phone.clock = 2000
  pc.store.set('dp-deleted', JSON.stringify(mergeMarks({} as Marks, { ['day:' + D1]: 2000 })))
  await syncOnce('u', pc, cloud)
  pc.clock = phone.clock = 3000
  await syncOnce('u', phone, cloud)
  assert.deepEqual(on(pc), ['Visitors'])
  assert.deepEqual(on(phone), ['Visitors'])
  assert.ok(!JSON.stringify((await cloud.pullAll('u')).events).includes('Ill'))
})

test('the goal is the first state the must-dos come before', () => {
  const s = (name: string, h: number, before = true) => ({ id: name, date: D1, name, start: at(h), before })
  const goal = T.goalState([s('late', 21), s('first', 19), s('other', 12, false)])
  assert.equal(goal?.name, 'first')
  assert.equal(T.pastGoal(goal, at(19, 25)), 25)
  assert.equal(T.pastGoal(goal, at(18)), 0)
  assert.equal(T.pastGoal(undefined, at(23)), 0)
  assert.equal(T.goalState([{ id: 'x', date: D1, name: 'Ill', before: true }]), undefined)
})

test('a card says it on a line of its own, and gives it back the same', () => {
  const text =
      'doneby plan\nState: Drinking · from 19:00 to 23:00 · must-dos before\nState: Ill · all day\n\nMUST-DOS\n- Reading · 30 min',
    c = readCard(text)!
  assert.deepEqual(c.plan.states, [
    { name: 'Drinking', start: '19:00', end: '23:00', before: true },
    { name: 'Ill' },
  ])
  assert.deepEqual(
    c.plan.items.map(i => i.name),
    ['Reading'],
  )
  assert.deepEqual(readCard(writeCard(c.plan))!.plan.states, c.plan.states)
  // a card from before states has none, and a task that is called something like it stays a task
  const old = readCard('doneby plan\n\nMUST-DOS\n- Statement for the bank · 30 min')!
  assert.equal(old.plan.states, undefined)
  assert.equal(old.plan.items.length, 1)
})

test('a change adds one, moves one and takes one off; what is not named stays', () => {
  fresh()
  T.putState({ date: D3, name: 'Ill' })
  T.putState({ date: D3, name: 'Visitors', start: at(12) + 9 * 864e5 })
  const undo = T.applyStates(
    [
      { name: 'Drinking', start: '22:00', end: '01:00' },
      { name: 'Ill', change: 'removed' },
    ],
    D3,
  )
  const names = () => T.statesOn(D3).map(s => s.name)
  assert.deepEqual(names(), ['Visitors', 'Drinking'])
  assert.equal(T.statesOn(D3)[1].end, at(25) + 9 * 864e5) // it goes on after midnight
  undo()
  assert.deepEqual(names(), ['Ill', 'Visitors'])
  const same = T.planStates([{ name: 'visitors', start: '12:00' }], D3, T.statesOn(D3))
  assert.deepEqual(same, { put: [], take: [] })
})

test('a file with odd states is read, not trusted', () => {
  const r = checkFile({
    doneby: 2,
    plan: { items: [{ name: 'Walk' }], states: [{ name: '<b>Ill</b>', start: '26:99' }, { icon: 'x' }, 5] },
  })
  assert.deepEqual(r.errors, [])
  for (const s of r.file!.plan!.states || []) assert.ok(!/[<>]/.test(s.name) && !s.start)
})

test('one line per state in the CSV', () => {
  const csv = statesCsv([ev('1', D1, 10, 'Ill', { state: 'a', start: at(14) })])
  assert.ok(csv.includes(D1) && csv.includes('Ill') && csv.includes('14:00'))
  assert.equal(csv.trim().split(/\r?\n/).length, 2)
})

test('days with and without: only from three days on each side', () => {
  const dates = [1, 2, 3, 4, 5, 6].map(n => '2026-03-0' + n),
    days = dates.map((date, n): Day => ({
      date,
      coffee: [],
      items: [task('a'), task('b', { status: n < 3 ? 'todo' : 'done' })],
    })),
    ill = dates.slice(0, 3).map((date, n) => ({ id: 'i' + n, date, name: 'Ill' })),
    sleep = {
      id: 'sleep',
      name: 'Sleep',
      unit: 'h',
      values: dates.map((date, n) => ({ date, value: n < 3 ? 6 : 8 })),
    }
  const [row] = C.compareStates(ill, days, [sleep])
  assert.equal(row.days, 3)
  assert.deepEqual(
    row.rows.map(r => [r.id, r.with, r.without, r.nWith, r.nWithout]),
    [
      ['tasks', 50, 100, 3, 3],
      ['sleep', 6, 8, 3, 3],
    ],
  )
  assert.deepEqual(C.compareStates(ill.slice(1), days, [sleep])[0].rows, [])
})
