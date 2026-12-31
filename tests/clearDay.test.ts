// Clear day: the plan goes and what is done stays, or the whole day goes, everywhere, and undo brings it back.
import './load.ts'
import { FakeCloud, FakeDevice } from './fakes.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { DayEvent } from '../src/core/events.ts'
import type { Marks } from '../src/core/deleted.ts'
import type { Day, Item } from '../src/core/types.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const C = await load<typeof import('../src/core/clearDay')>('../src/core/clearDay.ts')
const { mergeMarks } = await load<typeof import('../src/core/deleted')>('../src/core/deleted.ts')
const { erase, putBack } = await load<typeof import('../src/core/erase')>('../src/core/erase.ts')
const { setBackend } = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const { computeStats } = await load<typeof import('../src/core/stats')>('../src/core/stats.ts')
const { statesFrom } = await load<typeof import('../src/core/states')>('../src/core/states.ts')
const { syncOnce } = await load<typeof import('../src/core/sync')>('../src/core/sync.ts')

const D1 = '2026-04-01',
  D2 = '2026-04-02',
  NOW = new Date(2026, 3, 1, 15).getTime()
const task = (id: string, x: Partial<Item> = {}) =>
  ({ id, k: id, t: id, m: 25, w: 'mid', ic: '', status: 'todo', ...x }) as Item
const day = (date: string, items: Item[], x: Partial<Day> = {}): Day => ({ date, items, coffee: [], ...x })
const ev = (id: string, date: string, x: Partial<DayEvent>): DayEvent => ({
  id,
  v: 1,
  at: 100,
  tz: 0,
  date,
  device: 'pc',
  type: 'started',
  ...x,
})

test('what is done or skipped stays as it was, the rest of the plan goes', () => {
  const d = day(
      D1,
      [
        task('read', { status: 'done', doneAt: 5 }),
        task('walk'),
        task('gym', { status: 'dropped' }),
        task('song', { status: 'done', parent: 'walk' }),
        task('maybe', { draft: true, status: 'done' }),
      ],
      { startedAt: 1, plannedEnd: 9, coffee: [{ t: 5, w: 'Home', p: 0 }] },
    ),
    out = C.withoutPlan(d, NOW)
  assert.deepEqual(
    out.items.map(i => [i.id, i.status, i.parent]),
    [
      ['read', 'done', undefined],
      ['gym', 'dropped', undefined],
      ['song', 'done', undefined],
    ],
  )
  assert.equal(out.items[0], d.items[0])
  assert.equal(out.coffee.length, 1)
  assert.equal(out.startedAt, 1)
  assert.equal(d.items.length, 5)
})

test('two of three sets happened: they stay, and when they ended is not made up', () => {
  const [it] = C.withoutPlan(day(D1, [task('a', { reps: 3, repsDone: 2, repLog: [25, 25] })]), NOW).items
  assert.deepEqual([it.status, it.reps, it.repsDone, it.orig?.reps, it.stoppedEarly], ['done', 2, 2, 3, true])
  assert.equal(it.known?.e?.[0], 'unknown')
})

test('nothing happened yet: the day has not begun. Everything ticked: nothing to clear', () => {
  const out = C.withoutPlan(day(D1, [task('a')], { startedAt: 5, blocks: [] as Day['blocks'] }), NOW)
  assert.deepEqual([out.items.length, 'startedAt' in out, 'blocks' in out], [0, false, false])
  const all = day(D1, [task('a', { status: 'done' })])
  assert.equal(C.withoutPlan(all, NOW), all)
})

test('undo gives the plan back and keeps what was added meanwhile', () => {
  const was = day(D1, [task('a', { status: 'done' }), task('b')], { startedAt: 7 }),
    cleared = C.withoutPlan(was, NOW),
    back = C.planBack(was, cleared, { ...cleared, items: [...cleared.items, task('new')] })
  assert.deepEqual(
    back.items.map(i => i.id),
    ['a', 'b', 'new'],
  )
  assert.equal(back.startedAt, 7)
})

test('erasing a finished day leaves nothing of it here or in Stats, and undo brings all of it back', async () => {
  const dev = new FakeDevice('pc', 1000),
    read = (d: string) => dev.getJSON<Day>('dp-' + d)
  setBackend(dev.backend)
  const done = (id: string) => task(id, { status: 'done', startAt: NOW, doneAt: NOW + 25 * 60_000 })
  dev.setJSON('dp-' + D1, day(D1, [done('read'), done('walk')], { coffee: [{ t: 5, w: 'Home', p: 0 }] }))
  dev.setJSON('dp-' + D2, day(D2, [done('read')]))
  E.mergeEvents([
    ev('c1', D1, { itemId: 'read', activity: 'read' }),
    ev('c2', D1, { type: 'tracked', activity: 'tracker:weight', data: { value: 70 } }),
    ev('c3', D1, { type: 'state', name: 'Ill', activity: 'state:ill', data: { state: 's1' } }),
    ev('c4', D2, { type: 'tracked', activity: 'tracker:weight', data: { value: 71 } }),
  ])
  const minutes = (d: string) =>
      computeStats([d], new Map([D1, D2].flatMap(x => (read(x) ? [[x, read(x)!]] : []))), {}).days.reduce(
        (a, x) => a + x.done,
        0,
      ),
    other = JSON.stringify(read(D2))
  assert.equal(minutes(D1), 2)
  const back = await erase(['day:' + D1])
  assert.equal(read(D1), null)
  assert.equal(minutes(D1), 0)
  assert.deepEqual(E.eventsNow(D1, D1), [])
  assert.equal(JSON.stringify(read(D2)), other)
  assert.equal(E.eventsNow(D2, D2).length, 1)
  putBack(back)
  assert.equal(minutes(D1), 2)
  assert.equal(E.eventsNow(D1, D1).length, 3)
  assert.equal(statesFrom(E.eventsNow(D1, D1)).length, 1)
})

test('a cleared plan and an erased day reach the other device', async () => {
  const cloud = new FakeCloud(),
    pc = new FakeDevice('pc', 1000),
    phone = new FakeDevice('phone', 1000),
    ids = (d: FakeDevice, date: string) => d.getJSON<Day>('dp-' + date)?.items.map(i => i.id) ?? null
  const d1 = day(D1, [task('read', { status: 'done' }), task('walk')])
  pc.setJSON('dp-' + D1, d1)
  pc.setJSON('dp-' + D2, day(D2, [task('gym', { status: 'done' })]))
  await syncOnce('u', pc, cloud)
  await syncOnce('u', phone, cloud)
  assert.deepEqual(ids(phone, D1), ['read', 'walk'])
  const go = async (t: number) => {
    pc.clock = phone.clock = t
    await syncOnce('u', pc, cloud)
    pc.clock = phone.clock = t + 500
    await syncOnce('u', phone, cloud)
  }
  pc.setJSON('dp-' + D1, C.withoutPlan(d1, NOW))
  await go(2000)
  assert.deepEqual(ids(phone, D1), ['read'])
  pc.store.set('dp-deleted', JSON.stringify(mergeMarks({} as Marks, { ['day:' + D2]: 3000 })))
  await go(3000)
  assert.equal(ids(phone, D2), null)
  assert.deepEqual(ids(phone, D1), ['read'])
})
