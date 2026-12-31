import './load.ts'
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const N = await load<typeof import('../src/core/nowInsert.ts')>('../src/core/nowInsert.ts')
const P = await load<typeof import('../src/core/plan.ts')>('../src/core/plan.ts')
const { S } = await load<typeof import('../src/core/state.ts')>('../src/core/state.ts')
const H = await load<typeof import('../src/core/handover.ts')>('../src/core/handover.ts')
const Q = await load<typeof import('../src/core/quick.ts')>('../src/core/quick.ts')

const MIN = 60_000
const item = (id: string, m: number, more: Partial<Item> = {}) =>
  ({ id, k: 'c', t: id, m, w: 'mid', status: 'todo', ...more }) as Item
const put = (items: Item[], more: Partial<Day> = {}) => {
  const d = { date: P.LIVE_DATE, gap: 5, items, ...more } as Day
  S.days.set(P.LIVE_DATE, d)
  S.day = d
  S.viewDate = P.LIVE_DATE
  S.screen = 'play'
  return d
}
const order = () => P.liveDay().items.map(i => i.id)
beforeEach(() => {
  S.timer = null
  S.rest = null
  S.edit = null
})
const near = (a: number | undefined, b: number, say?: string) =>
  assert.ok(a !== undefined && Math.abs(a - b) < 2000, (say || '') + ' ' + ((a ?? 0) - b) / MIN + ' min off')

test('what is under way is put aside with its time, and goes on from there', () => {
  const now = Date.now()
  const d = put([item('gym', 60), item('cook', 30)], { startedAt: now - 20 * MIN })
  S.timer = { date: d.date, id: 'gym#0', acc: 0, run: now - 20 * MIN, rang: false }
  const read = item('read', 30)
  P.liveDay()
  const before = JSON.stringify(d)
  const f = N.foresee([read], 'now')
  assert.equal(JSON.stringify(d), before, 'looking changes nothing')
  assert.equal(S.timer.id, 'gym#0')
  near(f.ends, now + 30 * MIN, 'ends')
  near(f.was, now + (40 + 5 + 30) * MIN, 'was')
  near(f.then, now + (30 + 5 + 40 + 5 + 30) * MIN, 'then')
  const r = N.putIn([read], 'now')
  assert.deepEqual(order(), ['read', 'gym', 'cook'])
  assert.equal(S.timer!.id, 'read#0')
  near(P.finish().tasks, f.then, 'as it was said')
  // its turn again: 40 minutes are left, not 60
  read.status = 'done'
  read.doneAt = Date.now()
  S.timer = null
  assert.equal(Math.round(P.shownMs(d.items[1]) / MIN), 40)
  assert.equal(Math.round(P.clockFor(d.items[1]).acc / MIN), 20)
  // finished since: undo leaves it
  r.undo()
  assert.deepEqual(order(), ['read', 'gym', 'cook'])
})

test('undo puts the clock back where it was', () => {
  const now = Date.now()
  const d = put([item('gym', 60)], { startedAt: now - 20 * MIN })
  S.timer = { date: d.date, id: 'gym#0', acc: 0, run: now - 20 * MIN, rang: false }
  const r = N.putIn([item('read', 30), item('music', 30, { parent: 'read' })], 'now')
  r.undo()
  assert.deepEqual(order(), ['gym'])
  assert.equal(S.timer!.id, 'gym#0')
  assert.equal(Math.round(P.elapsed() / MIN), 20)
  assert.equal(d.items[0].held, undefined)
  assert.equal(d.startedAt, now - 20 * MIN)
})

test('next: after what is under way and what is inside it, before what has not begun', () => {
  const now = Date.now()
  const d = put([item('walk', 30), item('podcast', 30, { parent: 'walk' }), item('cook', 30)], {
    startedAt: now,
  })
  S.timer = { date: d.date, id: 'walk#0', acc: 0, run: now, rang: false }
  N.putIn([item('read', 30)], 'next')
  assert.deepEqual(order(), ['walk', 'podcast', 'read', 'cook'])
  assert.equal(S.timer.id, 'walk#0', 'its clock goes on')

  put([item('cook', 30)], { startedAt: now })
  S.timer = null
  S.rest = { itemId: 'cook' } as typeof S.rest
  N.putIn([item('read', 30)], 'next')
  assert.deepEqual(order(), ['read', 'cook'])
  assert.equal(S.rest!.itemId, 'read', 'the break is before this one now')
})

test('a fixed time never moves, and a clash is said', () => {
  const now = Date.now(),
    at = now + 40 * MIN
  put([item('call', 30, { at }), item('cook', 30)], { startedAt: now })
  assert.equal(N.foresee([item('read', 30)], 'now').clash, undefined)
  const f = N.foresee([item('read', 60)], 'now')
  assert.equal(f.clash?.it.id, 'call')
  near(f.clash?.until, now + 60 * MIN)
  N.putIn([item('read', 60)], 'now')
  assert.equal(P.liveDay().items.find(i => i.id === 'call')!.at, at)
})

test('no plan at all: it starts, it has an end, and undo leaves an empty day', () => {
  const now = Date.now()
  const d = put([])
  const f = N.foresee([item('read', 60)], 'now')
  assert.equal(f.was, undefined)
  near(f.ends, now + 60 * MIN)
  assert.equal(d.startedAt, undefined)
  const r = N.putIn([item('read', 60)], 'now')
  assert.ok(d.startedAt)
  assert.equal(S.timer!.id, 'read#0')
  r.undo()
  assert.equal(d.items.length, 0)
  assert.equal(d.startedAt, undefined)
  assert.equal(S.timer, null)
})

test('lengths the way they are said', () => {
  const say = (t: string) => {
    const p = Q.parseQuick(Q.spokenLength(t), false)!
    return [p.t, p.m]
  }
  assert.deepEqual(say('read for an hour'), ['Read', 60])
  assert.deepEqual(say('walk for half an hour now'), ['Walk', 30])
  assert.deepEqual(say('Read for 1h 30m'), ['Read', 90])
  assert.deepEqual(say('an hour and a half of yoga'), ['Yoga', 90])
  assert.deepEqual(say('1時間半読書'), ['読書', 90])
  assert.deepEqual(say('読書を１時間'), ['読書', 60])
  assert.deepEqual(say('eine halbe Stunde lesen'), ['Lesen', 30])
  assert.deepEqual(say('für 1,5 Stunden lernen'), ['Lernen', 90])
  assert.deepEqual(say('音楽を聴きながら30分散歩'), ['散歩 with 音楽', 30])
  assert.deepEqual(say('音楽と1時間読書'), ['読書 with 音楽', 60])
  assert.deepEqual(say('Wait for Sam'), ['Wait for Sam', undefined])
  assert.equal(Q.stemOf('read'), Q.stemOf('Reading'))
  assert.equal(Q.stemOf('run'), Q.stemOf('Running'))
  assert.equal(Q.stemOf('write'), Q.stemOf('Writing'))
  assert.equal(Q.stemOf('散歩する'), '散歩')
})

test('what is done often: twice at least, without what was only for that day', () => {
  const day = (date: string, ...items: Item[]) => ({ date, items }) as Day
  const done = (t: string, m: number) => item(t, m, { status: 'done', d: 'x', with: [{ id: 'w', t: 'A' }] })
  const list = H.oftenDone([
    day('2026-01-02', done('Chess', 30), done('Once', 10)),
    day('2026-01-01', done('Chess', 20), item('Chess', 20)),
  ])
  assert.deepEqual([list[0].name, list[0].tpl.m], ['Chess', 30])
  assert.ok(!('with' in list[0].tpl) && !('d' in list[0].tpl))
  assert.ok(!list.some(o => o.name === 'Once'))
  assert.equal(list.length, 8)
})

test('later: after the must-dos, before what is optional at the end; undo takes it out', () => {
  const now = Date.now()
  put([item('walk', 30), item('cook', 30), item('game', 60, { prio: 'routine' })], { startedAt: now })
  S.timer = { date: P.LIVE_DATE, id: 'walk#0', acc: 0, run: now, rang: false }
  const r = N.putIn([item('call', 10)], 'later')
  assert.deepEqual(order(), ['walk', 'cook', 'call', 'game'])
  assert.equal(S.timer!.id, 'walk#0', 'what is under way goes on')
  r.undo()
  assert.deepEqual(order(), ['walk', 'cook', 'game'])
})
