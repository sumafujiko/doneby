// The history record: what is written down, and the real time worked out from it.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const R = await load<typeof import('../src/core/record')>('../src/core/record.ts')
type Ev = import('../src/core/events').DayEvent

const D = '2026-05-04',
  T0 = new Date(2026, 4, 4, 9).getTime(),
  M = 60000
let n = 0
const ev = (type: string, min: number, itemId: string, data = {}, date = D): Ev => ({
  id: 'e' + String(n++).padStart(5, '0'),
  v: 1,
  at: T0 + min * M,
  tz: 0,
  date,
  device: 'x',
  type,
  itemId,
  activity: itemId,
  data,
})
const day = (items: object[], more = {}) => ({ date: D, items, coffee: [], ...more }) as unknown as Day
const card = (id: string, o = {}) => ({ id, k: id, t: id, m: 25, w: 'mid', ic: '', status: 'todo', ...o })

test('waiting and wandering are not task time: shower 25, wait 40, reading 175', () => {
  const rows = E.sessionsFrom([
    ev('started', 0, 'shower', { planned: 10, kind: 'open' }),
    ev('paused', 25, 'shower'),
    ev('finished', 25, 'shower'),
    ev('started', 65, 'read', { planned: 25, brk: 5, kind: 'clock' }),
    ev('paused', 240, 'read'),
    ev('finished', 240, 'read'),
  ])
  assert.deepEqual(
    rows.map(r => [r.itemId, r.minutes, r.planned, r.status]),
    [
      ['shower', 25, 10, 'done'],
      ['read', 175, 25, 'done'],
    ],
  )
  assert.deepEqual(E.gapsOf(rows), { breaks: 5, sidetracked: 35 })
})

test('pauses split a task into stretches; planned counts once; no play means no row', () => {
  const rows = E.sessionsFrom([
    ev('started', 0, 'a', { planned: 30 }),
    ev('paused', 10, 'a'),
    ev('resumed', 20, 'a'),
    ev('finished', 40, 'a'),
    ev('finished', 50, 'b'),
  ])
  assert.deepEqual(
    rows.map(r => [r.minutes, r.planned]),
    [
      [10, 30],
      [20, undefined],
    ],
  )
})

test('a time far over the usual is an outlier until it is confirmed', () => {
  const list: Ev[] = []
  for (let i = 0; i < 3; i++) {
    const d = '2026-05-0' + (1 + i)
    list.push(ev('started', i * 1000, 'shower', {}, d), ev('finished', i * 1000 + 20, 'shower', {}, d))
  }
  list.push(ev('started', 5000, 'shower', {}, '2026-05-08'), ev('finished', 5070, 'shower', {}, '2026-05-08'))
  assert.equal(E.sessionsFrom(list).at(-1)!.trust, 'outlier')
  list.push(ev('corrected', 5071, 'shower', { trust: 'sure' }, '2026-05-08'))
  assert.equal(E.sessionsFrom(list).at(-1)!.trust, 'sure')
})

test('a correction is a new event: minutes, or start and end', () => {
  const base = [ev('started', 0, 'a', { planned: 25 }), ev('finished', 175, 'a', { trust: 'unsure' })]
  const fixed = E.sessionsFrom([...base, ev('corrected', 176, 'a', { minutes: 25, trust: 'sure' })])
  assert.deepEqual([fixed[0].minutes, fixed[0].end - fixed[0].start, fixed[0].trust], [25, 25 * M, 'sure'])
  const told = E.sessionsFrom([
    ev('finished', 9, 'b'),
    ev('corrected', 10, 'b', { start: T0, end: T0 + 30 * M }),
  ])
  assert.deepEqual([told[0].minutes, told[0].status], [30, 'done'])
})

test('a task left running when another starts is unsure', () => {
  const rows = E.sessionsFrom([ev('started', 0, 'a'), ev('started', 20, 'b'), ev('finished', 30, 'b')])
  assert.deepEqual(
    rows.map(r => r.trust),
    ['unsure', 'sure'],
  )
  assert.equal(E.sessionsFrom([ev('started', 0, 'a')]).length, 0)
  assert.equal(E.sessionsFrom([ev('started', 0, 'a')], T0 + 5 * M)[0].status, 'running')
})

test('joining lists: the same id once, unknown types and fields kept, rubbish left out', async () => {
  const odd = { ...ev('brandnew', 1, 'a'), extra: { x: 1 } }
  assert.equal(E.mergeEvents([odd, odd, { id: 1 }, null]), 1)
  assert.equal(E.mergeEvents([odd]), 0)
  assert.deepEqual(
    (await E.listEvents(D, D)).find(e => e.id === odd.id),
    odd,
  )
})

test('saving a day writes what changed, and nothing when nothing did', () => {
  const types = (a: Day | null, b: Day) => R.dayEvents(a, b).map(e => e.type + ':' + (e.itemId || ''))
  const a = day([card('read'), card('walk')])
  assert.deepEqual(types(null, a), ['planned:read', 'planned:walk'])
  assert.deepEqual(types(a, a), [])
  assert.deepEqual(
    types(a, day([card('read', { status: 'done', m: 30 }), card('walk', { status: 'dropped' })])),
    ['changed:read', 'finished:read', 'skipped:walk'],
  )
  assert.deepEqual(types(day([card('read', { status: 'done' })]), day([card('read', { at: 5 })])), [
    'moved:read',
    'reopened:read',
  ])
  assert.deepEqual(types(a, day([card('read')], { coffee: [{ t: 1, w: 'Home', p: 0 }] })), [
    'changed:walk',
    'coffee:',
  ])
})
