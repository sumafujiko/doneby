import './load.ts'
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { DayEvent } from '../src/core/events.ts'
import type { Module } from '../src/core/format.ts'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state')
const E = await load<typeof import('../src/core/effort.ts')>('../src/core/effort')
const V = await load<typeof import('../src/core/events.ts')>('../src/core/events')
const R = await load<typeof import('../src/core/record.ts')>('../src/core/record')
const A = await load<typeof import('../src/core/apply.ts')>('../src/core/apply')
const X = await load<typeof import('../src/core/exchange.ts')>('../src/core/exchange')
const ST = await load<typeof import('../src/core/stats.ts')>('../src/core/stats')
const F = await load<typeof import('../src/core/filter.ts')>('../src/core/filter')
const CSV = await load<typeof import('../src/core/csv.ts')>('../src/core/csv')
const MG = await load<typeof import('../src/core/syncMerge.ts')>('../src/core/syncMerge')

const DATE = '2026-05-04'
const it = (id: string, k: string, o: Partial<Item> = {}): Item =>
  ({ id, k, t: k, m: 30, w: 'mid', ic: '', status: 'done', ...o }) as Item
const day = (...items: Item[]): Day => ({ date: DATE, items, coffee: [] }) as Day
const ev = (e: Partial<DayEvent>, at: number) => ({ id: 'e' + at, date: DATE, at, ...e }) as DayEvent

beforeEach(() => {
  delete S.set.effort
  S.set.mods = []
})

test('reading and gym are timed, shopping and a shower are just done', () => {
  for (const id of ['read', 'gym', 'study', 'med']) assert.equal(E.effortFor(id), 'timed', id)
  for (const id of ['shower', 'groceries', 'brush', 'no-such-thing'])
    assert.equal(E.effortFor(id), 'done', id)
})

test('an activity of my own is timed when it has sets or a set length', () => {
  S.set.mods = [
    { id: 'planks', name: 'Planks', minutes: 5, reps: 3 },
    { id: 'plants', name: 'Water plants', minutes: 5, type: 'tick' },
  ] as Module[]
  assert.equal(E.effortFor('planks'), 'timed')
  assert.equal(E.effortFor('plants'), 'done')
})

test('my choice wins, and going back to the start keeps nothing', () => {
  E.setEffort('read', 'done')
  assert.equal(E.effortOf(it('a', 'read')), 'done')
  E.setEffort('read', 'timed')
  assert.equal(S.set.effort, undefined)
})

test('choices made on two devices both stay', () => {
  const base = { effort: {} },
    m = MG.mergeSettings3Way(
      base as never,
      { effort: { read: 'done' } } as never,
      { effort: { shower: 'timed' } } as never,
      { localAt: 1, remoteAt: 2 } as never,
      false,
    )!
  assert.deepEqual(m.effort, { read: 'done', shower: 'timed' })
})

test('it asks once, only for a timed task that nobody measured', () => {
  assert.equal(E.asksLength(DATE, it('a', 'read')), true)
  assert.equal(E.asksLength(DATE, it('a', 'read', { reported: 0 })), false, 'answered with "don’t know"')
  assert.equal(E.asksLength(DATE, it('a', 'read', { reported: 20 })), false)
  assert.equal(E.asksLength(DATE, it('a', 'read', { status: 'todo' })), false)
  assert.equal(E.asksLength(DATE, it('a', 'read', { parent: 'w' })), false, 'the outer one owns the time')
  assert.equal(E.asksLength(DATE, it('a', 'shower')), false)
})

test('the quick answers stay around the planned length', () => {
  assert.ok(E.lengthChoices(30).includes(30))
  for (const n of [1, 30, 500]) assert.equal(E.lengthChoices(n).length, 5)
})

test('what was said is an event of its own and never becomes measured time', () => {
  const at = 1777888800000,
    before = day(it('a', 'read', { status: 'todo' })),
    after = day(it('a', 'read', { doneAt: at, early: true, reported: 45 })),
    evs = R.dayEvents(before, after)
  const said = evs.filter(e => e.type === 'reported')
  assert.equal(said.length, 1)
  assert.equal(said[0].data?.minutes, 45)
  assert.deepEqual(
    V.sessionsFrom([...evs.map((e, i) => ev(e as Partial<DayEvent>, at + i))]).filter(s => s.minutes > 0),
    [],
  )
})

test('stats count measured time and keep the told time beside it', () => {
  const d = day(it('a', 'read', { doneAt: 2, early: true, reported: 45 })),
    s = ST.computeStats([DATE], new Map([[DATE, d]]), [])
  assert.equal(s.minutes, 0)
  assert.equal(s.said, 45)
  assert.equal(s.modules[0].said, 45)
  assert.equal(X.dayToLog(d)[0].actualMinutes, undefined)
  assert.equal(X.dayToLog(d)[0].reportedMinutes, 45)
})

test('looking something up keeps the two apart', () => {
  const r = F.findTasks({ activity: 'read', from: DATE, to: DATE }, {
    days: [day(it('a', 'read', { doneAt: 2, early: true, reported: 45 }))],
    events: [],
    tags: {},
    counters: [],
  } as never)
  assert.equal(r.total, 0)
  assert.equal(r.average, null)
  assert.deepEqual(r.said, { n: 1, total: 45 })
})

test('it survives a file and a broken value is dropped', () => {
  assert.equal(A.cleanDay(day(it('a', 'read', { reported: 45 })))!.items[0].reported, 45)
  assert.equal(A.cleanDay(day(it('a', 'read', { reported: -3 })))!.items[0].reported, undefined)
})

test('the CSV has it in a last column of its own', () => {
  const text = CSV.historyCsv([day(it('a', 'read', { doneAt: 2, early: true, reported: 45 }))], [])
  const [head, row] = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
  assert.ok(head.endsWith('reported_min'))
  assert.ok(row.endsWith(',45'))
})
