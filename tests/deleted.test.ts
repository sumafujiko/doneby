// Deleting: what is deleted leaves every device and the cloud and never comes back, and what was added since stays.
import { FakeCloud, FakeDevice } from './fakes.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Marks } from '../src/core/deleted.ts'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item, Settings } from '../src/core/types.ts'

const { setBackend } = (await import('../src/core/backend.ts')) as typeof import('../src/core/backend')
const { cleaner, keepAnyway, mergeMarks, stampNew } =
  (await import('../src/core/deleted.ts')) as typeof import('../src/core/deleted')
const { erase, putBack, wouldErase } =
  (await import('../src/core/erase.ts')) as typeof import('../src/core/erase')
const ev = (await import('../src/core/events.ts')) as typeof import('../src/core/events')
const { syncOnce } = (await import('../src/core/sync.ts')) as typeof import('../src/core/sync')
const { tagIdFor } = (await import('../src/core/tags.ts')) as typeof import('../src/core/tags')

const D1 = '2026-03-01',
  D2 = '2026-03-02'
const task = (id: string, x: Partial<Item> = {}) =>
  ({ id, k: id, t: id, m: 25, w: 'mid', ic: '', status: 'done', ...x }) as Item
const day = (date: string, items: Item[], x: Partial<Day> = {}): Day => ({ date, items, coffee: [], ...x })
const event = (
  id: string,
  date: string,
  itemId: string,
  at: number,
  x: Partial<DayEvent> = {},
): DayEvent => ({
  id,
  v: 1,
  at,
  tz: 0,
  date,
  device: 'pc',
  type: 'started',
  itemId,
  activity: itemId,
  name: itemId,
  ...x,
})
const settings = (x: Partial<Settings> = {}) =>
  ({
    reps: 3,
    cafes: [],
    cafesV: 1,
    lastCafe: 'Home',
    theme: 'Red',
    scheme: 'system',
    widgets: {},
    lib: [],
    ...x,
  }) as Settings
const names = (d: Day | null) => (d ? d.items.map(i => i.id).join() : 'none')

/** A device with two days of history, synced with the cloud; a phone that has the same. */
async function pair() {
  const cloud = new FakeCloud(),
    pc = new FakeDevice('pc', 1000),
    phone = new FakeDevice('phone', 1000)
  pc.setJSON(
    'dp-' + D1,
    day(D1, [task('read', { tag: 'Lo-fi' }), task('walk')], { coffee: [{ t: 500, w: 'Home', p: 0 }] }),
  )
  pc.setJSON('dp-' + D2, day(D2, [task('read', { tag: 'Reader' })]))
  pc.setJSON('dp-settings', settings({ tags: { read: [{ t: 'Lo-fi' }, 'Reader'] } }))
  pc.mergeEvents([
    event('e1', D1, 'read', 100, { type: 'planned' }),
    event('e2', D1, 'read', 110, { data: { tag: 'Lo-fi' } }),
    event('e3', D1, 'read', 200, { type: 'paused', activity: undefined }),
    event('e4', D1, 'walk', 300),
    event('e5', D2, 'read', 400),
    { ...event('e6', D1, '', 500, { type: 'coffee' }), itemId: undefined, activity: undefined },
  ])
  await syncOnce('u', pc, cloud)
  await syncOnce('u', phone, cloud)
  assert.equal(names(phone.getJSON('dp-' + D1)), 'read,walk')
  const at = (t: number) => ((pc.clock = t), (phone.clock = t))
  const del = async (dev: FakeDevice, keys: string[], t: number) => {
    at(t)
    setBackend(dev.backend)
    const old = dev.getJSON<Marks>('dp-deleted') || {}
    const marks = mergeMarks(old, Object.fromEntries(keys.map(k => [k, t])))
    dev.store.set('dp-deleted', JSON.stringify(marks))
  }
  return { cloud, pc, phone, at, del }
}
const ids = (d: FakeDevice) => [...d.events.keys()].sort().join()
const cloudText = async (c: FakeCloud) => {
  const s = await c.pullAll('u')
  return JSON.stringify([s.days, s.events, s.state.settings])
}

test('a deleted day leaves the other device and the cloud, and an edit made there earlier does not save it', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  // the phone was offline and ticked something on that day
  phone.setJSON('dp-' + D1, day(D1, [task('read', { count: 5 }), task('walk'), task('gym')]))
  phone.mergeEvents([event('p1', D1, 'gym', 1500, { type: 'planned' }), event('p2', D1, 'read', 2500)])
  await del(pc, ['day:' + D1], 2000)
  await syncOnce('u', pc, cloud)
  assert.equal(pc.getJSON('dp-' + D1), null)
  assert.equal(ids(pc), 'e5')
  assert.ok(!(await cloudText(cloud)).includes('walk'))
  at(3000)
  await syncOnce('u', phone, cloud)
  assert.equal(phone.getJSON('dp-' + D1), null)
  assert.equal(ids(phone), 'e5')
  await syncOnce('u', pc, cloud)
  assert.equal(pc.getJSON('dp-' + D1), null)
  assert.equal(names(pc.getJSON('dp-' + D2)), 'read')
  assert.ok(!(await cloudText(cloud)).includes('gym'))
})

test('what the other device planned on that day afterwards is kept', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  await del(pc, ['day:' + D1], 2000)
  await syncOnce('u', pc, cloud)
  phone.setJSON('dp-' + D1, day(D1, [task('read'), task('walk'), task('gym')]))
  phone.mergeEvents([event('p1', D1, 'gym', 2500, { type: 'planned' }), event('p2', D1, 'gym', 2600)])
  at(3000)
  await syncOnce('u', phone, cloud)
  await syncOnce('u', pc, cloud)
  for (const d of [pc, phone]) {
    assert.equal(names(d.getJSON('dp-' + D1)), 'gym')
    assert.equal(ids(d), 'e5,p1,p2')
  }
})

test('one task: the rest of its day stays, and the same task can be added again', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  await del(pc, ['item:' + D1 + '|read'], 2000)
  await syncOnce('u', pc, cloud)
  assert.equal(names(pc.getJSON('dp-' + D1)), 'walk')
  assert.equal(ids(pc), 'e4,e5,e6')
  // added again on the PC, with the same id, while the phone still has the old one
  const was = pc.getJSON<Day>('dp-' + D1)!
  pc.setJSON(
    'dp-' + D1,
    stampNew(
      pc.getJSON<Marks>('dp-deleted')!,
      was,
      { ...was, items: [...was.items, task('read', { status: 'todo' })] },
      2500,
    ),
  )
  pc.mergeEvents([event('n1', D1, 'read', 2500, { type: 'planned' })])
  at(3000)
  await syncOnce('u', pc, cloud)
  await syncOnce('u', phone, cloud)
  await syncOnce('u', pc, cloud)
  for (const d of [pc, phone]) {
    const read = d.getJSON<Day>('dp-' + D1)!.items.find(i => i.id === 'read')!
    assert.equal(read.status, 'todo')
    assert.equal(read.tag, undefined)
    assert.equal(ids(d), 'e4,e5,e6,n1')
  }
})

test('an activity goes from every day, coffee and tags too', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  await del(pc, ['act:read', 'coffee'], 2000)
  await syncOnce('u', pc, cloud)
  at(3000)
  await syncOnce('u', phone, cloud)
  assert.equal(names(phone.getJSON('dp-' + D1)), 'walk')
  assert.equal(names(phone.getJSON('dp-' + D2)), '')
  assert.deepEqual(phone.getJSON<Day>('dp-' + D1)!.coffee, [])
  assert.equal(ids(phone), 'e4')
})

test('a deleted tag leaves the tasks, the history and the saved tags; the time stays', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  await del(phone, ['tag:' + tagIdFor('read', 'lo-fi')], 2000)
  await syncOnce('u', phone, cloud)
  at(3000)
  await syncOnce('u', pc, cloud)
  for (const d of [pc, phone]) {
    assert.equal(d.getJSON<Day>('dp-' + D1)!.items[0].tag, undefined)
    assert.equal(d.getJSON<Day>('dp-' + D2)!.items[0].tag, 'Reader')
    assert.deepEqual(d.getJSON<Settings>('dp-settings')!.tags, { read: ['Reader'] })
    assert.equal(ids(d), 'e1,e2,e3,e4,e5,e6')
    assert.equal(d.events.get('e2')!.data!.tag, undefined)
  }
  assert.ok(!(await cloudText(cloud)).includes('Lo-fi'))
})

test('everything: the cloud and the other device are empty, and a device that joins later keeps its own days', async () => {
  const { cloud, pc, phone, del, at } = await pair()
  await del(pc, ['all'], 2000)
  pc.setJSON('dp-settings', settings({ since: 2001 }))
  await syncOnce('u', pc, cloud)
  assert.ok(!/read|walk/.test(await cloudText(cloud)))
  at(3000)
  await syncOnce('u', phone, cloud)
  assert.equal(phone.getJSON('dp-' + D1), null)
  assert.equal(ids(phone), '')
  assert.equal(phone.getJSON<Settings>('dp-settings')!.tags, undefined)

  const tablet = new FakeDevice('tablet', 4000)
  tablet.setJSON('dp-' + D1, day(D1, [task('draw')]))
  tablet.setJSON('dp-settings', settings())
  tablet.mergeEvents([event('t1', D1, 'draw', 150)])
  await syncOnce('u', tablet, cloud)
  assert.equal(names(tablet.getJSON('dp-' + D1)), 'draw')
  at(5000)
  await syncOnce('u', pc, cloud)
  await syncOnce('u', phone, cloud)
  assert.equal(names(pc.getJSON('dp-' + D1)), 'draw')
  assert.equal(ids(phone), 't1')
})

test('marks from another account are not carried into this one', async () => {
  const { cloud, pc, del } = await pair()
  await del(pc, ['all'], 2000)
  await syncOnce('other', pc, cloud)
  const s = await cloud.pullAll('other')
  assert.equal(s.state.deleted, undefined)
})

test('nothing marked: nothing is touched', () => {
  const d = day(D1, [task('read')])
  const c = cleaner({}, { days: [d], events: [] })
  assert.equal(c.day(d), d)
  assert.equal(stampNew({}, null, d, 1), d)
  // a mark somewhere else leaves a day as the very same object
  assert.equal(cleaner({ ['day:' + D2]: 9 }, { days: [d], events: [] }).day(d), d)
})

test('erase and undo on this device', async () => {
  const dev = new FakeDevice('here')
  setBackend(dev.backend)
  const old = Date.now() - 1e6
  dev.setJSON(
    'dp-' + D1,
    day(D1, [task('read', { tag: 'Lo-fi' }), task('walk')], {
      coffee: [{ t: old, w: 'Home', p: 0 }],
      wrap: { note: 'good' },
    }),
  )
  dev.setJSON('dp-settings', settings({ theme: 'Blue', tags: { read: ['Lo-fi'] } }))
  ev.mergeEvents([event('h1', D1, 'read', old, { data: { tag: 'Lo-fi' } }), event('h2', D1, 'walk', old)])
  const has = () =>
    ev
      .eventsNow(D1, D1)
      .map(e => e.id)
      .join()

  assert.deepEqual(wouldErase(['item:' + D1 + '|read']), { tasks: 1, cups: 0, days: 1 })
  let gone = await erase(['item:' + D1 + '|read'])
  assert.equal(names(dev.getJSON('dp-' + D1)), 'walk')
  assert.equal(has(), 'h2')
  putBack(gone)
  assert.equal(names(dev.getJSON('dp-' + D1)), 'read,walk')
  assert.equal(has(), 'h1,h2')

  // a tag, and back under a new id
  gone = await erase(['tag:' + tagIdFor('read', 'Lo-fi')])
  assert.equal(dev.getJSON<Day>('dp-' + D1)!.items[0].tag, undefined)
  assert.equal(ev.eventsNow(D1, D1)[0].data!.tag, undefined)
  putBack(gone)
  assert.equal(dev.getJSON<Day>('dp-' + D1)!.items[0].tag, 'Lo-fi')
  assert.equal(ev.eventsNow(D1, D1)[0].data!.tag, 'Lo-fi')
  assert.equal((dev.getJSON<Settings>('dp-settings')!.tags!.read[0] as { t: string }).t, 'Lo-fi')

  gone = await erase(['all'])
  assert.equal(dev.getJSON('dp-' + D1), null)
  assert.equal(has(), '')
  assert.equal(dev.getJSON<Settings>('dp-settings')!.tags, undefined)
  assert.equal(dev.getJSON<Settings>('dp-settings')!.theme, 'Blue')
  putBack(gone)
  const d = dev.getJSON<Day>('dp-' + D1)!
  assert.equal(names(d), 'read,walk')
  assert.equal(d.wrap!.note, 'good')
  assert.equal(d.coffee.length, 1)
  assert.equal(has(), 'h1,h2')
  // and what was put back survives the marks
  const marks = dev.getJSON<Marks>('dp-deleted')!
  const c = cleaner(marks, { days: [d], events: ev.eventsNow() })
  assert.equal(c.day(d), d)
  assert.equal(c.events(ev.eventsNow()).length, 2)
  assert.ok(c.settings(dev.getJSON('dp-settings')))
  setBackend(new FakeDevice('none').backend)
})

test('pieces that are wanted anyway are not taken by an older mark', () => {
  const marks: Marks = { all: 100, ['act:read']: 300 }
  const p = keepAnyway(marks, { days: [day(D1, [task('read')])], events: [event('x', D1, 'read', 50)] }, 200)
  const c = cleaner(marks, p)
  assert.equal(names(c.day(p.days[0])), 'read')
  assert.equal(c.events(p.events).length, 1)
})
