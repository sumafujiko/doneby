// No edit may silently vanish: two devices on one day, an edit while a sync is on its way, an older version of doneby,
// and a connection that goes in the middle.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { CloudDoc, SyncCloud } from '../src/core/sync.ts'
import type { Day, Item, Settings } from '../src/core/types.ts'
import { FakeCloud, FakeDevice } from './fakes.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const B = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const Y = await load<typeof import('../src/core/sync')>('../src/core/sync.ts')
const G = await load<typeof import('../src/core/syncMerge')>('../src/core/syncMerge.ts')

const X = '2026-12-30'
const task = (id: string, extra: object = {}): Item =>
  ({ id, k: 'c', t: id, m: 30, w: 'mid', ic: '', status: 'todo', ...extra }) as Item
const day = (items: Item[], extra: object = {}): Day => ({ date: X, items, coffee: [], ...extra }) as Day
const ids = (d: Day | null) => (d?.items || []).map(i => i.id).sort()
const inCloud = (c: FakeCloud, u = 'u') => JSON.parse(c.users.get(u)!.days.get(X)!.json!) as Day
/** The cloud, with something happening before (or after) one kind of write or read. */
const when = (
  c: FakeCloud,
  at: keyof SyncCloud,
  fn: () => Promise<unknown> | void,
  after = false,
): SyncCloud => {
  let done = false
  const run =
    (k: keyof SyncCloud) =>
    async (...a: unknown[]) => {
      const go = k === at && !done
      if (go) done = true
      if (go && !after) await fn()
      const r = await (c[k] as (...a: unknown[]) => Promise<unknown>).apply(c, a)
      if (go && after) await fn()
      return r
    }
  return {
    pullAll: run('pullAll'),
    putState: run('putState'),
    putDay: run('putDay'),
    putEvents: run('putEvents'),
  } as SyncCloud
}
async function pair(d: Day) {
  const cloud = new FakeCloud(),
    pc = new FakeDevice('pc', 10_000),
    phone = new FakeDevice('phone', 10_000)
  pc.setJSON('dp-' + X, d)
  await Y.syncOnce('u', pc, cloud)
  await Y.syncOnce('u', phone, cloud)
  const edit = (dev: FakeDevice, at: number, fn: (d: Day) => void) => {
    const now = dev.getJSON<Day>('dp-' + X)!
    fn(now)
    dev.clock = at
    dev.setJSON('dp-' + X, now)
  }
  return { cloud, pc, phone, edit }
}

test('two devices save the same day at the same moment: both edits stay', async () => {
  const { cloud, pc, phone, edit } = await pair(day([task('a')]))
  edit(pc, 20_000, d => d.items.push(task('from-pc')))
  edit(phone, 20_001, d => d.items.push(task('from-phone')))
  // the phone writes between the PC's reading and its writing
  const r = await Y.syncOnce(
    'u',
    pc,
    when(cloud, 'putDay', () => Y.syncOnce('u', phone, cloud)),
  )
  assert.equal(r.ok, true)
  await Y.syncOnce('u', phone, cloud)
  for (const d of [inCloud(cloud), pc.getJSON<Day>('dp-' + X), phone.getJSON<Day>('dp-' + X)])
    assert.deepEqual(ids(d), ['a', 'from-pc', 'from-phone'])
})

test('two devices save the settings and the history at the same moment', async () => {
  const { cloud, pc, phone } = await pair(day([task('a')]))
  for (const [dev, n] of [
    [pc, 'Pc'],
    [phone, 'Phone'],
  ] as const) {
    dev.clock = 20_000
    dev.setJSON('dp-settings', { plans: [{ id: n, name: n, items: [] }], cafes: [], lib: [] })
    dev.mergeEvents([{ id: n, v: 1, at: 20_000, tz: 0, date: X, device: n, type: 'finished' }])
  }
  await Y.syncOnce(
    'u',
    pc,
    when(cloud, 'putState', () => Y.syncOnce('u', phone, cloud)),
  )
  await Y.syncOnce('u', phone, cloud)
  for (const dev of [pc, phone]) {
    assert.deepEqual(
      dev
        .getJSON<Settings>('dp-settings')!
        .plans!.map(p => p.id)
        .sort(),
      ['Pc', 'Phone'],
    )
    assert.deepEqual([...dev.events.keys()].sort(), ['Pc', 'Phone'])
  }
})

test('the same task on two devices: ticks, steps, counts and notes of both stay', async () => {
  const start = task('a', {
    checks: [
      { t: 'one', ok: true },
      { t: 'two', ok: false },
      { t: 'three', ok: false },
    ],
    count: 2,
    d: 'old',
  })
  const { cloud, pc, phone, edit } = await pair(day([start]))
  edit(pc, 20_000, d => {
    const i = d.items[0]
    i.checks = [
      { t: 'one', ok: false },
      { t: 'two', ok: false },
    ]
    i.count = 5
    i.d = 'from the pc'
  })
  edit(phone, 21_000, d => {
    const i = d.items[0]
    i.checks![1].ok = true
    i.count = 3
    i.d = 'from the phone'
    i.status = 'done'
    i.doneAt = 21_000
  })
  for (const dev of [phone, pc, phone]) await Y.syncOnce('u', dev, cloud)
  for (const dev of [pc, phone]) {
    const i = dev.getJSON<Day>('dp-' + X)!.items[0]
    assert.equal(i.status, 'done')
    assert.deepEqual(i.checks, [
      { t: 'one', ok: false },
      { t: 'two', ok: true },
    ])
    assert.equal(i.count, 6, '2, three more here and one more there')
    assert.match(i.d!, /from the pc/)
    assert.match(i.d!, /from the phone/)
  }
})

test('an edit made with the app open while a sync brings something new', async () => {
  const S = (await load<typeof import('../src/core/state')>('../src/core/state.ts')).S
  const cloud = new FakeCloud(),
    pc = new FakeDevice('pc', 10_000),
    phone = new FakeDevice('phone', 10_000)
  B.setBackend(pc.backend)
  const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
  const St = await load<typeof import('../src/core/store')>('../src/core/store.ts')
  const KEY = 'dp-' + P.LIVE_DATE,
    today = (dev: FakeDevice) => dev.getJSON<Day>(KEY)!
  B.onStorageChange(k => Y.touchLocalKey(pc.backend, k, pc.clock))
  St.loadAll()
  P.D().items.push(task('a'))
  St.save()
  await Y.syncOnce('u', pc, cloud)
  await Y.syncOnce('u', phone, cloud)
  phone.clock = 20_000
  phone.setJSON(KEY, { ...today(phone), items: [...today(phone).items, task('from-phone')] })
  phone.setJSON('dp-settings', { ...S.set, plans: [{ id: 'p', name: 'p', items: [] }] })
  await Y.syncOnce('u', phone, cloud)
  // a sheet is open on the task here
  const open = P.D().items[0]
  pc.clock = 30_000
  pc.setJSON('dp-timer', { date: P.LIVE_DATE, id: 'a', acc: 5, run: null })
  const live = Object.assign(Object.create(pc), {
    deviceId: 'pc',
    backend: pc.backend,
    now: pc.now,
    applied: (k: string) => k === KEY && B.withoutStorageNotify(() => St.reloadAll()),
  }) as FakeDevice
  let edited = false
  await Y.syncOnce(
    'u',
    live,
    when(cloud, 'putState', () => {
      // the new day is stored already, the rest is still on its way
      open.m = 55
      St.save()
      edited = true
    }),
  )
  assert.ok(edited)
  await Y.syncOnce('u', live, cloud)
  await Y.syncOnce('u', phone, cloud)
  for (const dev of [pc, phone]) {
    assert.deepEqual(ids(today(dev)), ['a', 'from-phone'])
    assert.equal(today(dev).items.find(i => i.id === 'a')!.m, 55)
  }
})

test('the connection goes at every single step: nothing is lost, and the next sync finishes', async () => {
  for (let cut = 0; cut < 12; cut++) {
    const { cloud, pc, phone, edit } = await pair(day([task('a'), task('gone')]))
    edit(phone, 20_000, d => d.items.push(task('from-phone')))
    phone.setJSON('dp-draft', day([task('draft')]))
    phone.mergeEvents([{ id: 'e1', v: 1, at: 1, tz: 0, date: X, device: 'phone', type: 'finished' }])
    await Y.syncOnce('u', phone, cloud)
    edit(pc, 21_000, d => {
      d.items = d.items.filter(i => i.id !== 'gone')
      d.items.push(task('from-pc'))
    })
    pc.setJSON('dp-timer', { date: X, id: 'a', acc: 1, run: 21_000 })
    pc.mergeEvents([{ id: 'e2', v: 1, at: 2, tz: 0, date: X, device: 'pc', type: 'started' }])
    let n = 0
    const step =
      (k: keyof SyncCloud) =>
      async (...a: unknown[]) => {
        if (n++ === cut) {
          // half of the time it did arrive, and only the answer was lost
          if (cut % 2) await (cloud[k] as (...a: unknown[]) => Promise<unknown>).apply(cloud, a)
          throw new Error('offline')
        }
        return (cloud[k] as (...a: unknown[]) => Promise<unknown>).apply(cloud, a)
      }
    const bad = {
      pullAll: step('pullAll'),
      putState: step('putState'),
      putDay: step('putDay'),
      putEvents: step('putEvents'),
    }
    await Y.syncOnce('u', pc, bad as SyncCloud).catch(() => {})
    edit(pc, 22_000, d => (d.items[0].m = 45))
    for (const dev of [pc, phone, pc]) assert.equal((await Y.syncOnce('u', dev, cloud)).ok, true)
    for (const dev of [pc, phone]) {
      const d = dev.getJSON<Day>('dp-' + X)
      assert.deepEqual(ids(d), ['a', 'from-pc', 'from-phone'], 'cut at ' + cut)
      assert.equal(d!.items.find(i => i.id === 'a')!.m, 45, 'cut at ' + cut)
      assert.deepEqual(ids(dev.getJSON<Day>('dp-draft')), ['draft'])
      assert.deepEqual([...dev.events.keys()].sort(), ['e1', 'e2'])
      assert.equal(dev.getJSON<{ id: string }>('dp-timer')!.id, 'a')
    }
  }
})

test('an empty phone whose first sync broke off still takes the settings from the cloud', async () => {
  const { cloud, pc } = await pair(day([task('a')]))
  pc.setJSON('dp-settings', { reps: 7, plans: [{ id: 'p', name: 'p', items: [] }], tags: {} })
  await Y.syncOnce('u', pc, cloud)
  const phone = new FakeDevice('new-phone', 50_000)
  phone.setJSON('dp-settings', { reps: 3, plans: [], tags: {} })
  const bad: SyncCloud = { pullAll: u => cloud.pullAll(u), putState: no, putDay: no, putEvents: no }
  let first = true
  const cutAt = phone.backend.set
  phone.backend.set = (k, v) => {
    cutAt(k, v)
    if (first && k === 'dp-' + X) {
      first = false
      throw new Error('closed')
    }
  }
  await Y.syncOnce('u', phone, bad).catch(() => {})
  assert.equal(first, false)
  await Y.syncOnce('u', phone, cloud)
  assert.equal(phone.getJSON<Settings>('dp-settings')!.reps, 7)
})
const no = () => Promise.reject(new Error('offline'))

test('a full disk: what could not be stored is not taken for deleted later', async () => {
  const { cloud, pc, phone, edit } = await pair(day([task('a')]))
  edit(phone, 20_000, d => d.items.push(task('from-phone')))
  await Y.syncOnce('u', phone, cloud)
  const set = pc.backend.set
  pc.backend.set = (k, v) => (k === 'dp-' + X ? undefined : set(k, v))
  await assert.rejects(Y.syncOnce('u', pc, cloud))
  pc.backend.set = set
  edit(pc, 30_000, d => (d.items[0].m = 45))
  await Y.syncOnce('u', pc, cloud)
  assert.deepEqual(ids(inCloud(cloud)), ['a', 'from-phone'])
})

test('an older version keeps fields it doesn’t know, also when both sides changed them', () => {
  const meta = { localAt: 1, remoteAt: 2, localDev: 'a', remoteDev: 'b' }
  const base = day([task('a', { newer: { x: 1 }, folk: [{ id: 'p1', n: 'One' }] })], { later: ['one'] }),
    mine = day(
      [
        task('a', {
          newer: { x: 1, y: 2 },
          folk: [
            { id: 'p1', n: 'One' },
            { id: 'p2', n: 'Two' },
          ],
        }),
      ],
      {
        later: ['one', 'two'],
      },
    ),
    theirs = day(
      [
        task('a', {
          m: 40,
          newer: { x: 3 },
          folk: [
            { id: 'p1', n: 'Uno' },
            { id: 'p3', n: 'Three' },
          ],
        }),
      ],
      {
        later: ['one', 'three'],
      },
    )
  const d = G.mergeDay3Way(base, mine, theirs, meta) as unknown as {
    later: string[]
    items: { m: number; newer: object; folk: { id: string; n: string }[] }[]
  }
  assert.deepEqual([...d.later].sort(), ['one', 'three', 'two'])
  assert.deepEqual(d.items[0].newer, { x: 3, y: 2 })
  assert.equal(d.items[0].m, 40)
  assert.deepEqual(d.items[0].folk.map(f => f.id + f.n).sort(), ['p1Uno', 'p2Two', 'p3Three'])
  const s = G.mergeSettings3Way(
    { plans: [] } as unknown as Settings,
    { plans: [], folk: [{ id: 'p1' }] } as unknown as Settings,
    { plans: [], folk: [{ id: 'p2' }] } as unknown as Settings,
    meta,
    false,
  ) as unknown as { folk: { id: string }[] }
  assert.deepEqual(s.folk.map(f => f.id).sort(), ['p1', 'p2'])
})

test('opening and saving in the app keeps fields and history of a newer version', async () => {
  const dev = new FakeDevice('old', 1)
  B.setBackend(dev.backend)
  const P = await load<typeof import('../src/core/plan')>('../src/core/plan.ts')
  const St = await load<typeof import('../src/core/store')>('../src/core/store.ts')
  const KEY = 'dp-' + P.LIVE_DATE
  dev.setJSON(KEY, { ...day([task('a', { newer: { x: 1 } })]), date: P.LIVE_DATE, later: ['one'] })
  dev.setJSON('dp-settings', { cafesV: 1, cafes: [], tags: {}, folk: [{ id: 'p1' }] })
  St.loadAll()
  P.D().items[0].m = 50
  St.save()
  St.saveSet()
  const d = dev.getJSON<Day & { later: string[] }>(KEY)!
  assert.deepEqual(
    [d.later, (d.items[0] as Item & { newer: object }).newer, d.items[0].m],
    [['one'], { x: 1 }, 50],
  )
  assert.deepEqual(dev.getJSON<{ folk: object[] }>('dp-settings')!.folk, [{ id: 'p1' }])
})

test('a write is refused when the document is no longer the one that was read', async () => {
  const cloud = new FakeCloud(),
    doc = (at: number): CloudDoc => ({ v: 1, updatedAt: at, updatedBy: 'x', json: '{}' })
  await cloud.putDay('u', X, doc(1), null)
  await assert.rejects(cloud.putDay('u', X, doc(2), null))
  await assert.rejects(cloud.putDay('u', X, doc(2), doc(5)))
  await cloud.putDay('u', X, doc(2), doc(1))
})
