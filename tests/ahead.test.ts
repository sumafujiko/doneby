// A plan put on today starts now (src/core/ahead.ts).
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const { comeAhead, pastBed, wakeDay } = await load<typeof import('../src/core/ahead')>('../src/core/ahead.ts')
const { atDate, hm } = await load<typeof import('../src/core/time')>('../src/core/time.ts')

const D = '2026-03-10',
  N = '2026-03-11',
  t = (v: string, d = D) => atDate(v, d)
const it = (id: string, o: object = {}): Item =>
  ({ id, k: 'c', t: id, m: 30, w: 'major', ic: '', d: '', status: 'todo', ...o }) as unknown as Item
const day = (items: Item[], o: object = {}): Day =>
  ({ date: D, items, coffee: [], brief: {}, ...o }) as unknown as Day
const go = (d: Day, now: number, o = {}) => comeAhead(d, { now, ends: t('05:00', N), ...o })
const ids = (d: Day) => d.items.map(i => i.id).join(' ')

test('a time that has gone by is taken away and named; one to come stays', () => {
  const d = day([it('a', { at: t('10:00') }), it('b', { at: t('18:00') })]),
    out = go(d, t('15:00'))
  assert.deepEqual([d.items[0].at, hm(d.items[1].at)], [undefined, '18:00'])
  assert.deepEqual(
    out.map(x => [x.item.id, x.kind, hm(x.at)]),
    [['a', 'over', '10:00']],
  )
})
test('one that is under way comes first, with what is left of it', () => {
  const d = day([it('a'), it('work', { at: t('14:00'), m: 240 })]),
    out = go(d, t('15:00'))
  assert.equal(ids(d), 'work a')
  assert.deepEqual([d.items[0].m, d.items[0].at, out[0].kind, out[0].min], [180, undefined, 'left', 180])
})
test('01:30 in the evening is tonight, and after midnight still this night', () => {
  const eve = day([it('a', { at: t('01:30') })])
  assert.equal(go(eve, t('22:00')).length, 0)
  assert.equal(eve.items[0].at, t('01:30', N))
  const night = day([it('a', { at: t('01:30', '2026-03-12') })])
  go(night, t('00:40', N))
  assert.equal(night.items[0].at, t('01:30', N))
})
test('what is done, begun, running or not from the plan is left alone', () => {
  const past = { at: t('10:00') },
    d = day([
      it('done', { ...past, status: 'done' }),
      it('begun', { ...past, startAt: t('10:02') }),
      it('run', past),
      it('mine', past),
    ])
  assert.equal(go(d, t('15:00'), { running: 'run', only: new Set(['done', 'begun', 'run']) }).length, 0)
  assert.ok(d.items.every(i => i.at === past.at))
})
test('a start that has gone by means now', () => {
  const d = day([it('a')], { planStart: t('09:00') })
  go(d, t('15:00'))
  assert.equal(d.planStart, undefined)
  const later = day([it('a')], { planStart: t('17:00') })
  go(later, t('15:00'))
  assert.equal(later.planStart, t('17:00'))
})
test('what ends after bedtime is named, in the order it runs', () => {
  const items = [it('c'), it('b'), it('a'), it('x', { status: 'done' })],
    ends = { a: t('22:00'), b: t('23:45'), c: t('00:30', N), x: t('23:59') }
  assert.deepEqual(
    pastBed(items, ends, t('23:30')).map(i => i.id),
    ['b', 'c'],
  )
  assert.deepEqual(pastBed(items, ends, undefined), [])
})

test('waking up: the day follows from it, and undo puts it back', () => {
  const d = day(
      [
        it('a'),
        it('call', { at: t('09:00') }),
        it('work', { at: t('10:00'), m: 120 }),
        it('film', { at: t('20:00') }),
      ],
      { planStart: t('08:00') },
    ),
    was = JSON.stringify(d)
  const { passed, undo } = wakeDay(d, t('10:30'), { now: t('10:30'), ends: t('05:00', N) })
  assert.deepEqual([hm(d.wokeAt), d.planStart, ids(d)], ['10:30', undefined, 'work a call film'])
  assert.deepEqual(
    passed.map(p => p.kind),
    ['over', 'left'],
  )
  d.items.push(it('new'))
  undo(d)
  assert.equal(ids(d), 'a call work film new')
  d.items.pop()
  assert.deepEqual(JSON.parse(JSON.stringify(d)), JSON.parse(was))
})
test('waking up on a day that is under way only writes the time down', () => {
  const d = day([it('a', { at: t('09:00') })], { startedAt: t('08:30'), planStart: t('08:00') })
  const { passed, undo } = wakeDay(d, t('08:10'), { now: t('10:30'), ends: t('05:00', N) })
  assert.deepEqual([passed.length, hm(d.items[0].at), hm(d.planStart)], [0, '09:00', '08:00'])
  undo(d)
  assert.equal(d.wokeAt, undefined)
})

test('a counter never has to fit before bed', () => {
  const water = it('water', { type: 'counter', goal: 8 }),
    ends = { water: t('23:50'), a: t('23:50') }
  assert.deepEqual(
    pastBed([water, it('a')], ends, t('23:30')).map(i => i.id),
    ['a'],
  )
})
