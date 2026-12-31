// Two-device sync tests against an in-memory fake Firestore server.
// Covers: empty phone vs full PC, three-way per-task merge, deletion propagation, delete-vs-edit preservation,
// unknown field preservation, event history merge (one cloud doc per day), running timer, pre-sync backup,
// version guard, and storage error visibility.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Backend } from '../src/core/backend.ts'
import type { DayEvent } from '../src/core/events.ts'
import type { Day, Item, Settings } from '../src/core/types.ts'
import type { SyncCloud } from '../src/core/sync.ts'
import { FakeCloud, FakeDevice } from './fakes.ts'

const { onStorageError, setBackend, writeKey } =
  (await import('../src/core/backend.ts')) as typeof import('../src/core/backend')
const { SYNC_VERSION, classifyKey, shouldReloadOnStorageEvent } =
  (await import('../src/core/syncMerge.ts')) as typeof import('../src/core/syncMerge')
const { ownerHere, syncOnce, touchLocalKey } =
  (await import('../src/core/sync.ts')) as typeof import('../src/core/sync')

const task = (id: string, t: string, extra: Partial<Item> & Record<string, unknown> = {}): Item =>
  ({ id, k: id, t, m: 25, w: 'mid', ic: '', status: 'todo', ...extra }) as Item

const day = (date: string, items: Item[], extra: Record<string, unknown> = {}): Day =>
  ({ date, items, coffee: [], ...extra }) as Day

const ev = (id: string, date: string, at: number, extra: Record<string, unknown> = {}): DayEvent =>
  ({ id, v: 1, at, tz: 0, date, device: 'pc', type: 'started', itemId: 't1', ...extra }) as DayEvent

test('key classification covers every dp- storage key', () => {
  assert.equal(classifyKey('dp-2026-12-30'), 'day')
  assert.equal(classifyKey('dp-settings'), 'settings')
  assert.equal(classifyKey('dp-draft'), 'draft')
  assert.equal(classifyKey('dp-timer'), 'live')
  assert.equal(classifyKey('dp-rest'), 'live')
  assert.equal(classifyKey('dp-pomo'), 'live')
  assert.equal(classifyKey('dp-xp-unlock'), 'local-only')
  assert.equal(classifyKey('dp-device'), 'local-only')
  assert.equal(classifyKey('dp-sync-base'), 'local-only')
})

test('an empty phone never overwrites a full PC, and both devices make a pre-sync backup', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 10_000)
  const phone = new FakeDevice('phone-1', 20_000)

  pc.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Read'), task('b', 'Walk')]))
  pc.setJSON('dp-settings', {
    reps: 4,
    cafes: [{ n: 'Home', p: 0 }],
    lastCafe: 'Home',
    theme: 'Blue',
    scheme: 'dark',
    widgets: { coffee: true, links: true },
    lib: [],
    plans: [{ id: 'p1', name: 'Weekday', items: [] }],
  } as unknown as Settings)
  pc.setJSON('dp-draft', day('2026-12-30', [task('dr1', 'Draft task')]))
  pc.setJSON('dp-timer', { date: '2026-12-30', id: 'a', acc: 120000, run: 10_000, rang: false })
  pc.mergeEvents([ev('e1', '2026-12-30', 10_000)])

  // Phone has an empty day and default settings
  phone.setJSON('dp-2026-12-30', day('2026-12-30', []))
  phone.setJSON('dp-settings', {
    reps: 3,
    cafes: [],
    lastCafe: 'Home',
    theme: 'Red',
    scheme: 'system',
    widgets: {},
    lib: [],
  } as unknown as Settings)

  const r1 = await syncOnce('u1', pc, cloud)
  assert.equal(r1.ok, true)
  assert.equal(r1.backedUp, true)
  assert.equal(pc.preSyncBackups.length, 1)

  // Phone syncs with a newer clock than PC, yet must NOT wipe PC's data
  const r2 = await syncOnce('u1', phone, cloud)
  assert.equal(r2.ok, true)
  assert.equal(r2.backedUp, true)
  assert.equal(phone.preSyncBackups.length, 1)

  assert.deepEqual(
    phone.getJSON<Day>('dp-2026-12-30')!.items.map(i => i.id),
    ['a', 'b'],
  )
  assert.equal(phone.getJSON<Settings>('dp-settings')!.theme, 'Blue')
  assert.equal(phone.getJSON<Settings>('dp-settings')!.plans?.length, 1)
  assert.equal(phone.getJSON<Day>('dp-draft')!.items[0].id, 'dr1')
  assert.equal(phone.getJSON<{ id: string }>('dp-timer')!.id, 'a')
  assert.equal((await phone.listEvents()).length, 1)

  // Second sync does not create duplicate pre-sync backups
  const r3 = await syncOnce('u1', pc, cloud)
  assert.equal(r3.backedUp, false)
  assert.equal(pc.preSyncBackups.length, 1)
})

test('three-way merge per task combines parallel edits and carries deletions across', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 1000)
  const phone = new FakeDevice('phone-1', 1000)

  pc.setJSON(
    'dp-2026-12-30',
    day(
      '2026-12-30',
      [
        task('t1', 'Read', { m: 25, futureTaskField: 'keep-me' }),
        task('t2', 'Stretch', { m: 10 }),
        task('t3', 'Write', { m: 45 }),
      ],
      { futureDayField: { nested: 42 } },
    ),
  )

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)

  // Offline edits on both devices
  pc.clock = 2000
  const pcDay = pc.getJSON<Day>('dp-2026-12-30')!
  pcDay.items[0].m = 40 // PC changes Read duration
  pcDay.items.splice(1, 1) // PC deletes Stretch (t2)
  pcDay.items.push(task('t4', 'Walk')) // PC adds Walk
  pc.setJSON('dp-2026-12-30', pcDay)

  phone.clock = 2500
  const phDay = phone.getJSON<Day>('dp-2026-12-30')!
  phDay.items[0].status = 'done' // Phone marks Read done
  phDay.items[0].doneAt = 2400
  phDay.items[2].t = 'Write notes' // Phone renames Write (t3)
  phDay.items.push(task('t5', 'Cook')) // Phone adds Cook
  phone.setJSON('dp-2026-12-30', phDay)

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)
  await syncOnce('u1', pc, cloud)

  const finalPc = pc.getJSON<Day>('dp-2026-12-30')! as Day & { futureDayField?: { nested: number } }
  const finalPh = phone.getJSON<Day>('dp-2026-12-30')!

  assert.deepEqual(finalPc, finalPh)
  // t2 deletion carried across; both additions (t4, t5) kept
  const ids = finalPc.items.map(i => i.id)
  assert.equal(ids.includes('t2'), false)
  assert.equal(ids.includes('t4'), true)
  assert.equal(ids.includes('t5'), true)

  // t1 merged both PC's duration (40) and Phone's status (done) AND preserved unknown field!
  const t1 = finalPc.items.find(i => i.id === 't1')! as Item & { futureTaskField?: string }
  assert.equal(t1.m, 40)
  assert.equal(t1.status, 'done')
  assert.equal(t1.futureTaskField, 'keep-me')
  assert.equal(finalPc.items.find(i => i.id === 't3')!.t, 'Write notes')
  assert.deepEqual(finalPc.futureDayField, { nested: 42 })
})

test('delete vs edit conflict preserves the edited task', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 1000)
  const phone = new FakeDevice('phone-1', 1000)

  pc.setJSON('dp-2026-12-30', day('2026-12-30', [task('t1', 'Gym', { m: 45 })]))
  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)

  // PC deletes t1, Phone marks t1 done
  pc.clock = 2000
  pc.setJSON('dp-2026-12-30', day('2026-12-30', []))

  phone.clock = 1800
  const phDay = phone.getJSON<Day>('dp-2026-12-30')!
  phDay.items[0].status = 'done'
  phone.setJSON('dp-2026-12-30', phDay)

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)
  await syncOnce('u1', pc, cloud)

  assert.equal(pc.getJSON<Day>('dp-2026-12-30')!.items.length, 1)
  assert.equal(pc.getJSON<Day>('dp-2026-12-30')!.items[0].status, 'done')
})

test('event history merges by event id with one cloud document per day and preserves unknown fields', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 1000)
  const phone = new FakeDevice('phone-1', 1000)

  pc.mergeEvents([ev('e1', '2026-12-29', 500, { futureEventField: 'abc' }), ev('e2', '2026-12-30', 1000)])
  phone.mergeEvents([
    ev('e2', '2026-12-30', 1000), // duplicate id
    ev('e3', '2026-12-30', 1500, { type: 'finished' }),
  ])

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)
  await syncOnce('u1', pc, cloud)

  // One cloud document per day under users/u1/events
  const cloudEvents = cloud.users.get('u1')!.events
  assert.deepEqual([...cloudEvents.keys()].sort(), ['2026-12-29', '2026-12-30'])
  assert.equal(cloudEvents.get('2026-12-30')!.v, SYNC_VERSION)

  const pcEvs = await pc.listEvents()
  const phEvs = await phone.listEvents()
  assert.deepEqual(
    pcEvs.map(e => e.id),
    ['e1', 'e2', 'e3'],
  )
  assert.deepEqual(pcEvs, phEvs)
  assert.equal((phEvs[0] as unknown as { futureEventField: string }).futureEventField, 'abc')
})

test('running timer syncs across devices and clears when stopped', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 1000)
  const phone = new FakeDevice('phone-1', 1000)

  pc.setJSON('dp-timer', { date: '2026-12-30', id: 't1', acc: 0, run: 1000, rang: false })
  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)
  assert.equal(phone.getJSON<{ run: number }>('dp-timer')!.run, 1000)

  // Phone stops and clears the timer
  phone.clock = 5000
  phone.store.delete('dp-timer')
  touchLocalKey(phone.backend, 'dp-timer', phone.clock)

  await syncOnce('u1', phone, cloud)
  await syncOnce('u1', pc, cloud)
  assert.equal(pc.getJSON('dp-timer'), null)
})

test('settings deletions (saved plans / activities) carry across while parallel additions survive', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-1', 1000)
  const phone = new FakeDevice('phone-1', 1000)

  pc.setJSON('dp-settings', {
    reps: 3,
    cafes: [{ n: 'Home', p: 0 }],
    lastCafe: 'Home',
    theme: 'Red',
    scheme: 'dark',
    widgets: {},
    lib: [],
    plans: [
      { id: 'p1', name: 'Old plan', items: [] },
      { id: 'p2', name: 'Keep plan', items: [] },
    ],
  } as unknown as Settings)

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)

  // PC deletes p1; Phone adds p3
  pc.clock = 2000
  const ps = pc.getJSON<Settings>('dp-settings')!
  ps.plans = ps.plans!.filter(p => p.id !== 'p1')
  pc.setJSON('dp-settings', ps)

  phone.clock = 2100
  const hs = phone.getJSON<Settings>('dp-settings')!
  hs.plans!.push({
    id: 'p3',
    name: 'Phone plan',
    items: [],
    createdAt: 2100,
  } as NonNullable<Settings['plans']>[number])
  phone.setJSON('dp-settings', hs)

  await syncOnce('u1', pc, cloud)
  await syncOnce('u1', phone, cloud)
  await syncOnce('u1', pc, cloud)

  assert.deepEqual(
    pc.getJSON<Settings>('dp-settings')!.plans!.map(p => p.id),
    ['p2', 'p3'],
  )
})

test('newer cloud schema version refuses to overwrite safely', async () => {
  const cloud = new FakeCloud()
  await cloud.putState('u1', 'meta', {
    v: SYNC_VERSION + 1,
    updatedAt: 9999,
    updatedBy: 'future',
    json: '{}',
  })
  const pc = new FakeDevice('pc-1', 1000)
  const res = await syncOnce('u1', pc, cloud)
  assert.equal(res.ok, false)
  assert.equal(res.code, 'version-too-new')
})

test('backend.ts surfaces storage write failures to registered listeners', () => {
  const seen: string[] = []
  const off = onStorageError(key => seen.push(key))
  const failing: Backend = {
    get: () => null,
    set: () => {
      throw new Error('QuotaExceededError')
    },
    remove: () => {},
    keys: () => [],
  }
  setBackend(failing)
  writeKey('dp-2026-12-30', '{}')
  off()
  assert.deepEqual(seen, ['dp-2026-12-30'])
})

test('the data of one account never goes into another, also when its first sync broke off', async () => {
  const cloud = new FakeCloud(),
    dev = new FakeDevice('dev-a', 10_000)
  dev.setJSON('dp-2026-12-28', day('2026-12-28', [task('d1', 'Read')]))
  const broken: SyncCloud = {
    pullAll: u => cloud.pullAll(u),
    putState: (u, n, d) => cloud.putState(u, n, d),
    putDay: () => Promise.reject(new Error('unavailable')),
    putEvents: (u, n, d) => cloud.putEvents(u, n, d),
  }
  await syncOnce('u-one', dev, broken).catch(() => {})
  assert.equal(ownerHere(dev.backend), 'u-one')
  const res = await syncOnce('u-two', dev, cloud)
  assert.equal(res.code, 'other-account')
  assert.equal(res.pushed, 0)
  assert.deepEqual((await cloud.pullAll('u-two')).days, {})
  assert.equal((await syncOnce('u-one', dev, cloud)).ok, true)
})

test('describeFirebaseError explains popup-blocked, disallowed accounts, and offline cleanly', async () => {
  const { describeFirebaseError } =
    (await import('../src/features/sync/firebase.ts')) as typeof import('../src/features/sync/firebase')

  const blocked = describeFirebaseError({ code: 'auth/popup-blocked' })
  assert.equal(blocked.code, 'popup-blocked')
  assert.ok(blocked.message.toLowerCase().includes('pop-up'))

  const denied = describeFirebaseError({ code: 'permission-denied' })
  assert.equal(denied.code, 'permission-denied')
  assert.ok(denied.message.toLowerCase().includes('refused'))

  const off = describeFirebaseError({ code: 'unavailable' })
  assert.equal(off.offline, true)
  assert.ok(off.message.toLowerCase().includes('offline'))
})

test('Erase everything and start over wipes Device A and cloud, keeps lang/theme, and clears Device B without syncing old data back', async () => {
  const { DELETED_KEY } = (await import('../src/core/deleted.ts')) as typeof import('../src/core/deleted')
  const { levelFromXP, totalXP } = (await import('../src/core/xp.ts')) as typeof import('../src/core/xp')
  const cloud = new FakeCloud()
  const devA = new FakeDevice('dev-a', 10_000)
  const devB = new FakeDevice('dev-b', 20_000)

  // Device A has history, events, XP, unlocks, avatar, plans, and JA dark Blue theme
  devA.setJSON('dp-2026-12-28', day('2026-12-28', [task('d1', 'Read', { status: 'done', w: 'xl' })]))
  devA.setJSON('dp-2026-12-29', day('2026-12-29', [task('d2', 'Walk', { status: 'done', w: 'major' })]))
  devA.setJSON('dp-settings', {
    reps: 4,
    cafes: [{ n: 'Home', p: 0 }],
    lastCafe: 'Home',
    lang: 'ja',
    theme: 'Blue',
    scheme: 'dark',
    avatar: 'fox',
    treeTheme: 'oak',
    widgets: { coffee: true, links: true },
    lib: [],
    plans: [{ id: 'p1', name: 'Weekday', items: [] }],
  } as unknown as Settings)
  devA.backend.set('dp-xp-unlock', '1')
  devA.mergeEvents([ev('e1', '2026-12-28', 10_000), ev('e2', '2026-12-29', 15_000)])

  // Both devices sync and share the full history
  await syncOnce('fake-u', devA, cloud)
  await syncOnce('fake-u', devB, cloud)
  assert.equal(devB.getJSON<Day>('dp-2026-12-28')?.items.length, 1)
  assert.equal((await devB.listEvents()).length, 2)
  devB.backend.set('dp-xp-unlock', '1')

  // Device A runs "Erase everything and start over" at t=30_000: leaves marks.all, keeps lang/theme/scheme
  const eraseAt = 30_000
  devA.setJSON(DELETED_KEY, { all: eraseAt })
  devA.backend.remove('dp-2026-12-28')
  devA.backend.remove('dp-2026-12-29')
  devA.backend.remove('dp-xp-unlock')
  devA.rewriteEvents(['e1', 'e2'], [])
  devA.setJSON('dp-settings', {
    reps: 3,
    cafes: [{ n: 'Home', p: 0 }],
    lastCafe: 'Home',
    lang: 'ja',
    theme: 'Blue',
    scheme: 'dark',
    widgets: { coffee: false, links: true },
    lib: [],
    since: eraseAt + 1,
  } as unknown as Settings)

  devA.clock = 35_000
  await syncOnce('fake-u', devA, cloud)

  // Device B (still holding all old days, events, avatar, plans, dp-xp-unlock) reconnects and syncs
  devB.clock = 40_000
  const rB = await syncOnce('fake-u', devB, cloud)
  assert.equal(rB.ok, true)
  assert.equal(devB.getJSON<Day>('dp-2026-12-28'), null, 'Device B must clear old day 1')
  assert.equal(devB.getJSON<Day>('dp-2026-12-29'), null, 'Device B must clear old day 2')
  assert.equal((await devB.listEvents()).length, 0, 'Device B must clear old events')
  assert.equal(devB.backend.get('dp-xp-unlock'), null, 'Device B must clear unlock-all flag')
  const setB = devB.getJSON<Settings>('dp-settings')!
  assert.equal(setB.lang, 'ja')
  assert.equal(setB.theme, 'Blue')
  assert.equal(setB.scheme, 'dark')
  assert.equal(setB.avatar, undefined, 'Device B must clear equipped avatar')
  assert.equal(setB.plans, undefined, 'Device B must clear saved plans')
  assert.equal(levelFromXP(totalXP([])).level, 1)

  // Device A syncs again: nothing old ever comes back from cloud or Device B
  devA.clock = 45_000
  await syncOnce('fake-u', devA, cloud)
  assert.equal(devA.getJSON<Day>('dp-2026-12-28'), null)
  assert.equal(devA.getJSON<Day>('dp-2026-12-29'), null)
  assert.equal((await devA.listEvents()).length, 0)
})

test('joining device with old local data pauses on erased cloud when onJoinErased=ask and clears cleanly when clear', async () => {
  const cloud = new FakeCloud()
  const devA = new FakeDevice('dev-a', 10_000)
  const devB = new FakeDevice('dev-b', 10_000)
  const { DELETED_KEY } = (await import('../src/core/deleted.ts')) as typeof import('../src/core/deleted')

  // Device A is signed into u-erase with existing data, then erases everything at t=20_000
  devA.setJSON('dp-2026-12-28', day('2026-12-28', [task('old1', 'Stale task')]))
  await syncOnce('u-erase', devA, cloud)
  devA.clock = 20_000
  devA.setJSON(DELETED_KEY, { all: 20_000 })
  devA.backend.remove('dp-2026-12-28')
  devA.setJSON('dp-settings', { lang: 'en', theme: 'Red', since: 20_001 } as unknown as Settings)
  await syncOnce('u-erase', devA, cloud)

  // Device B (never linked / forgotten account) still holds old local days & events and joins with ask
  devB.setJSON('dp-2026-12-28', day('2026-12-28', [task('old1', 'Stale task')]))
  devB.mergeEvents([ev('old-ev', '2026-12-28', 9_000)])
  devB.clock = 30_000

  const asked = await syncOnce('u-erase', devB, cloud, { onJoinErased: 'ask' })
  assert.equal(asked.ok, false)
  assert.equal(asked.code, 'join-after-erase')
  // Cloud must remain untouched (erased tombstone stays null, nothing resurrected!)
  const snapAfterAsk = await cloud.pullAll('u-erase')
  assert.equal(snapAfterAsk.days['2026-12-28']?.json, null)

  // User chooses "Clear this device": old local days & events are wiped and never uploaded to cloud
  const cleared = await syncOnce('u-erase', devB, cloud, { onJoinErased: 'clear' })
  assert.equal(cleared.ok, true)
  assert.equal(devB.getJSON<Day>('dp-2026-12-28'), null)
  assert.equal((await devB.listEvents()).length, 0)
  const snapAfterClear = await cloud.pullAll('u-erase')
  assert.equal(snapAfterClear.days['2026-12-28']?.json, null)
})

test('mid-sync local edit is not overwritten and keeps its localAt timestamp for the next sync', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-mid', 10_000)
  const phone = new FakeDevice('phone-mid', 10_000)

  pc.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Read')]))
  await syncOnce('u-mid', pc, cloud)
  await syncOnce('u-mid', phone, cloud)

  // Phone edits task 'a' and adds 'b' -> cloud now has both
  phone.clock = 20_000
  phone.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Read'), task('b', 'Walk')]))
  touchLocalKey(phone.backend, 'dp-2026-12-30', 20_000)
  await syncOnce('u-mid', phone, cloud)

  // PC starts syncing at t=25_000; while putDay is in flight, user adds task 'c' locally at t=25_500
  pc.clock = 25_000
  pc.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Read', { m: 40 })]))
  touchLocalKey(pc.backend, 'dp-2026-12-30', 25_000)
  let injected = false
  const wrappedCloud = {
    pullAll: (u: string) => cloud.pullAll(u),
    putState: (u: string, n: string, d: Parameters<FakeCloud['putState']>[2]) => cloud.putState(u, n, d),
    putEvents: (u: string, dt: string, d: Parameters<FakeCloud['putEvents']>[2]) => cloud.putEvents(u, dt, d),
    putDay: async (u: string, dt: string, d: Parameters<FakeCloud['putDay']>[2]) => {
      await cloud.putDay(u, dt, d)
      if (!injected && dt === '2026-12-30') {
        injected = true
        pc.setJSON(
          'dp-2026-12-30',
          day('2026-12-30', [task('a', 'Read', { m: 40 }), task('c', 'Mid-sync task')]),
        )
        touchLocalKey(pc.backend, 'dp-2026-12-30', 25_500)
      }
    },
  }

  await syncOnce('u-mid', pc, wrappedCloud)
  const afterFirst = pc.getJSON<Day>('dp-2026-12-30')!
  assert.ok(
    afterFirst.items.some(i => i.id === 'c'),
    'Mid-sync task c must survive the in-flight sync without being overwritten',
  )
  const { readSyncMeta } = (await import('../src/core/sync.ts')) as typeof import('../src/core/sync')
  assert.equal(readSyncMeta(pc.backend).localAt?.['dp-2026-12-30'], 25_500)

  // Follow-up sync merges task b (from cloud) and task c (mid-sync edit) cleanly!
  pc.clock = 26_000
  await syncOnce('u-mid', pc, cloud)
  const finalIds = pc
    .getJSON<Day>('dp-2026-12-30')!
    .items.map(i => i.id)
    .sort()
  assert.deepEqual(finalIds, ['a', 'b', 'c'])
})

test('mid-sync network drop persists incremental base so already-synced deletions never resurrect', async () => {
  const cloud = new FakeCloud()
  const pc = new FakeDevice('pc-drop', 10_000)
  const phone = new FakeDevice('phone-drop', 10_000)

  pc.setJSON('dp-2026-12-28', day('2026-12-28', [task('x1', 'Keep'), task('x2', 'Delete me')]))
  pc.setJSON('dp-2026-12-29', day('2026-12-29', [task('y1', 'Day 2')]))
  await syncOnce('u-drop', pc, cloud)
  await syncOnce('u-drop', phone, cloud)

  // Phone deletes task x2 on Dec 28 -> pushes to cloud
  phone.clock = 20_000
  phone.setJSON('dp-2026-12-28', day('2026-12-28', [task('x1', 'Keep')]))
  touchLocalKey(phone.backend, 'dp-2026-12-28', 20_000)
  await syncOnce('u-drop', phone, cloud)

  // PC edits Dec 29 locally, then starts syncing; network fails while pushing Dec 29 (after Dec 28 already pulled!)
  pc.clock = 25_000
  pc.setJSON('dp-2026-12-29', day('2026-12-29', [task('y1', 'Day 2 edited')]))
  touchLocalKey(pc.backend, 'dp-2026-12-29', 25_000)
  const flakyCloud = {
    pullAll: (u: string) => cloud.pullAll(u),
    putState: (u: string, n: string, d: Parameters<FakeCloud['putState']>[2]) => cloud.putState(u, n, d),
    putEvents: (u: string, dt: string, d: Parameters<FakeCloud['putEvents']>[2]) => cloud.putEvents(u, dt, d),
    putDay: async (u: string, dt: string, d: Parameters<FakeCloud['putDay']>[2]) => {
      if (dt === '2026-12-29') throw new Error('network dropped')
      await cloud.putDay(u, dt, d)
    },
  }
  let threw = ''
  try {
    await syncOnce('u-drop', pc, flakyCloud)
  } catch (e) {
    threw = e instanceof Error ? e.message : String(e)
  }
  assert.match(threw, /network dropped/)

  // Dec 28 was already updated locally AND its base was committed incrementally
  assert.deepEqual(
    pc.getJSON<Day>('dp-2026-12-28')!.items.map(i => i.id),
    ['x1'],
  )

  // On reconnect, retry completes cleanly: x2 stays deleted and Day 2 edit pushes!
  pc.clock = 30_000
  const ok = await syncOnce('u-drop', pc, cloud)
  assert.equal(ok.ok, true)
  assert.deepEqual(
    pc.getJSON<Day>('dp-2026-12-28')!.items.map(i => i.id),
    ['x1'],
  )
  assert.equal(pc.getJSON<Day>('dp-2026-12-29')!.items[0].t, 'Day 2 edited')
})

test('clock skew: monotonic clockFloor prevents a fast-clock device from beating a later edit on a slow-clock device', async () => {
  const cloud = new FakeCloud()
  // Fast phone is 10 minutes ahead of slow PC
  const fastPhone = new FakeDevice('phone-fast', 700_000)
  const slowPc = new FakeDevice('pc-slow', 100_000)

  fastPhone.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Initial', { m: 20 })]))
  await syncOnce('u-skew', fastPhone, cloud)
  await syncOnce('u-skew', slowPc, cloud)

  // Both devices now edit task 'a' length: slowPc edits AFTER syncing with fastPhone (wall clock still 105_000!)
  slowPc.clock = 105_000
  slowPc.setJSON('dp-2026-12-30', day('2026-12-30', [task('a', 'Initial', { m: 45 })]))
  touchLocalKey(slowPc.backend, 'dp-2026-12-30', 105_000)

  const { readSyncMeta } = (await import('../src/core/sync.ts')) as typeof import('../src/core/sync')
  assert.ok(
    (readSyncMeta(slowPc.backend).localAt?.['dp-2026-12-30'] || 0) > 700_000,
    'localAt must advance monotonically past the fast phone timestamp',
  )

  await syncOnce('u-skew', slowPc, cloud)
  fastPhone.clock = 701_000
  await syncOnce('u-skew', fastPhone, cloud)
  assert.equal(fastPhone.getJSON<Day>('dp-2026-12-30')!.items[0].m, 45)
})

test('restoreBackup after erase stamps draft and settings so the next sync keeps them without false failures', async () => {
  const cloud = new FakeCloud()
  const dev = new FakeDevice('dev-restore', 10_000)
  setBackend(dev.backend)
  const { DELETED_KEY } = (await import('../src/core/deleted.ts')) as typeof import('../src/core/deleted')
  const { restoreBackup } = (await import('../src/core/exchange.ts')) as typeof import('../src/core/exchange')

  // Simulate post-erase state: marks.all is in localStorage and cloud
  const eraseAt = Date.now()
  dev.setJSON(DELETED_KEY, { all: eraseAt })
  await syncOnce('u-rest', dev, cloud)

  const backup = {
    days: [day('2026-12-28', [task('r1', 'Restored task')])],
    settings: {
      theme: 'Blue',
      plans: [{ id: 'p1', name: 'My routine', items: [] }],
    } as unknown as Partial<Settings>,
    extra: {
      'dp-draft': day('2026-12-30', [task('dr1', 'Restored draft')]),
    },
    events: [],
  }

  const failed = restoreBackup(backup, { replaceDays: true, theirSettings: true })
  assert.deepEqual(failed, [], 'restoreBackup must not report false out-of-space errors when marks exist')

  // Next sync must keep the restored day, draft, and settings!
  dev.clock = eraseAt + 5000
  const r = await syncOnce('u-rest', dev, cloud)
  assert.equal(r.ok, true)
  assert.equal(dev.getJSON<Day>('dp-2026-12-28')?.items[0].t, 'Restored task')
  assert.equal(dev.getJSON<Day>('dp-draft')?.items[0].t, 'Restored draft')
  assert.equal(dev.getJSON<Settings>('dp-settings')?.plans?.[0].name, 'My routine')
})

test('cross-tab storage event filter reloads synced keys and ignores local-only keys', () => {
  assert.equal(shouldReloadOnStorageEvent(null), true)
  assert.equal(shouldReloadOnStorageEvent('dp-2026-12-30'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-settings'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-draft'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-timer'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-rest'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-pomo'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-deleted'), true)
  assert.equal(shouldReloadOnStorageEvent('dp-sync-meta'), false)
  assert.equal(shouldReloadOnStorageEvent('dp-sync-base'), false)
  assert.equal(shouldReloadOnStorageEvent('dp-device'), false)
})
