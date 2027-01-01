// Two people, one browser. Made-up accounts only. One person's data must never reach the other's account.
import './load.ts'
import { disk, local } from './fakeDb.ts'
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day } from '../src/core/types.ts'
import { FakeCloud } from './fakes.ts'

const load = <T>(p: string) => import(p) as Promise<T>
const { browserBackend: B } = await load<typeof import('../src/core/backend')>('../src/core/backend.ts')
const E = await load<typeof import('../src/core/events')>('../src/core/events.ts')
const { ownerHere, syncOnce } = await load<typeof import('../src/core/sync')>('../src/core/sync.ts')
const { bringBack, makeRoomFor, putAside } = await load<typeof import('../src/features/sync/aside')>(
  '../src/features/sync/aside.ts',
)
const { S } = await load<typeof import('../src/core/state')>('../src/core/state.ts')

const D = '2026-12-30'
const day = (...names: string[]) =>
  JSON.stringify({
    date: D,
    coffee: [],
    items: names.map(t => ({ id: t, k: 'c', t, m: 30, w: 'mid', ic: '', status: 'todo' })),
  })
const names = (json: string | null | undefined) =>
  json ? (JSON.parse(json) as Day).items.map(i => i.t).sort() : null
const device = () => ({
  deviceId: 'one-browser',
  backend: B,
  listEvents: async () => [...(await E.listEvents())],
  mergeEvents: E.mergeEvents,
  rewriteEvents: E.rewriteEvents,
  savePreSyncBackup: () => {},
})
const wrote = (name: string) => E.addEvent({ type: 'finished', date: D, itemId: name, name })
const history = (cloud: FakeCloud, uid: string) =>
  [...(cloud.users.get(uid)?.events.values() || [])]
    .flatMap(d => JSON.parse(d.json!) as { name: string }[])
    .map(e => e.name)

let cloud: FakeCloud
beforeEach(async () => {
  local.map.clear()
  local.room = Infinity
  disk.full = false
  await E.eventsReady
  E.rewriteEvents((await E.listEvents()).map(e => e.id))
  await E.eventsSaved()
  S.onboardingReplay = false
  cloud = new FakeCloud()
})
/** As when somebody signs in: the page loads again after data was moved. */
const signIn = async (uid: string) => {
  const moved = await makeRoomFor(uid, ownerHere(B))
  S.onboardingReplay = false
  const r = await syncOnce(uid, device(), cloud)
  assert.equal(r.ok, true, r.error)
  return moved
}

test('a second account on one browser starts empty, and each gets their own back', async () => {
  B.set('dp-' + D, day('Ann reads'))
  B.set('dp-settings', JSON.stringify({ tags: { read: ['Ann book'] }, plans: [] }))
  wrote('Ann reads')
  assert.equal(await signIn('ann'), false)
  // not in the cloud yet when she leaves
  B.set('dp-' + D, day('Ann reads', 'Ann late'))
  B.set('dp-edit', JSON.stringify({ date: D, day: { items: [] }, base: { items: [] } }))
  wrote('Ann late')

  assert.equal(await signIn('ben'), true)
  assert.equal(B.get('dp-' + D), null)
  assert.equal(B.get('dp-edit'), null)
  assert.deepEqual(await E.listEvents(), [])
  B.set('dp-' + D, day('Ben runs'))
  wrote('Ben runs')
  await syncOnce('ben', device(), cloud)

  assert.equal(await signIn('ann'), true)
  assert.deepEqual(names(B.get('dp-' + D)), ['Ann late', 'Ann reads'])
  assert.ok(B.get('dp-edit'), 'her unsaved changes are back too')
  assert.deepEqual(names(cloud.users.get('ann')!.days.get(D)!.json), ['Ann late', 'Ann reads'])
  assert.deepEqual(names(cloud.users.get('ben')!.days.get(D)!.json), ['Ben runs'])
  assert.deepEqual(history(cloud, 'ben'), ['Ben runs'])
  assert.deepEqual(history(cloud, 'ann').sort(), ['Ann late', 'Ann reads'])
  for (const doc of cloud.users.get('ben')!.state.values()) assert.doesNotMatch(doc.json || '', /Ann/)
})

test('signing out and in with the same account keeps everything, also what was done in between', async () => {
  B.set('dp-' + D, day('Read'))
  await signIn('ann')
  B.set('dp-' + D, day('Read', 'Signed out'))
  assert.equal(await signIn('ann'), false)
  assert.deepEqual(names(cloud.users.get('ann')!.days.get(D)!.json), ['Read', 'Signed out'])
})

/** Signing out with the app: put aside, signed out, and the page loads again. */
const signOut = async (uid: string) => {
  let out = false
  await putAside(uid, async () => void (out = true))
  S.onboardingReplay = false
  assert.ok(out)
}

test('signing out leaves an empty app, and the same account finds everything again, also what was never sent', async () => {
  B.set('dp-' + D, day('Cleo reads'))
  wrote('Cleo reads')
  await signIn('cleo')
  B.set('dp-' + D, day('Cleo reads', 'Cleo late'))
  B.set('dp-edit', '{"date":"x"}')
  await signOut('cleo')
  assert.equal(ownerHere(B), '')
  assert.equal(B.get('dp-' + D), null)
  assert.equal(B.get('dp-edit'), null)
  assert.deepEqual(await E.listEvents(), [])

  assert.equal(await signIn('dora'), false)
  assert.equal(B.get('dp-' + D), null, 'nothing of hers for somebody else')
  await signOut('dora')

  assert.equal(await signIn('cleo'), true)
  assert.deepEqual(names(B.get('dp-' + D)), ['Cleo late', 'Cleo reads'])
  assert.deepEqual(names(cloud.users.get('cleo')!.days.get(D)!.json), ['Cleo late', 'Cleo reads'])
  assert.ok(B.get('dp-edit'))
  assert.equal(cloud.users.get('dora')!.days.size, 0)
})

test('what was done signed out and what was put aside both end up in the account', async () => {
  B.set('dp-' + D, day('Read'))
  await signIn('cleo')
  B.set('dp-' + D, day('Read', 'Never sent'))
  wrote('Never sent')
  await signOut('cleo')
  B.set('dp-' + D, day('Signed out'))
  wrote('Signed out')
  // it joins first, then the rest comes back
  assert.equal(await signIn('cleo'), false)
  assert.equal(await bringBack('cleo', () => false), false, 'something changed meanwhile: later')
  assert.equal(await bringBack('cleo', () => true), true)
  S.onboardingReplay = false
  assert.equal((await syncOnce('cleo', device(), cloud)).ok, true)
  assert.deepEqual(names(B.get('dp-' + D)), ['Never sent', 'Read', 'Signed out'])
  assert.deepEqual(names(cloud.users.get('cleo')!.days.get(D)!.json), ['Never sent', 'Read', 'Signed out'])
  assert.deepEqual(history(cloud, 'cleo').sort(), ['Never sent', 'Signed out'])
  assert.equal(await bringBack('cleo', () => true), false, 'only once')
})

test('a browser that can’t put it away signs nobody out', async () => {
  B.set('dp-' + D, day('Ann reads'))
  await signIn('ann')
  disk.full = true
  let out = false
  await assert.rejects(putAside('ann', async () => void (out = true)))
  assert.equal(out, false)
  assert.deepEqual(names(B.get('dp-' + D)), ['Ann reads'])
})

test('two tabs hear of the same sign-in: the second one moves nothing', async () => {
  B.set('dp-' + D, day('Ann reads'))
  await signIn('ann')
  assert.equal(await makeRoomFor('ben', 'ann'), true)
  B.set('dp-' + D, day('Ben runs'))
  B.set('dp-sync-meta', JSON.stringify({ v: 1, owner: 'ben' }))
  // the other tab still has Ann's data in memory
  assert.equal(await makeRoomFor('ben', 'ann'), true, 'it has to load again')
  assert.deepEqual(names(B.get('dp-' + D)), ['Ben runs'])
  assert.equal(await signIn('ann'), true)
  assert.deepEqual(names(B.get('dp-' + D)), ['Ann reads'])
})

test('somebody else signs in while a sync is on its way: that sync stops there', async () => {
  for (const at of ['pullAll', 'putDay', 'putState', 'putEvents'] as const) {
    local.map.clear()
    cloud = new FakeCloud()
    B.set('dp-' + D, day('Ann reads'))
    B.set('dp-2026-12-31', day('Ann later'))
    wrote('Ann reads')
    let done = false
    const slow = new Proxy(cloud, {
      get: (c, k: keyof FakeCloud) =>
        k !== at
          ? typeof c[k] === 'function'
            ? (c[k] as (...a: unknown[]) => unknown).bind(c)
            : c[k]
          : async (...a: unknown[]) => {
              const r = await (c[k] as (...a: unknown[]) => Promise<unknown>).apply(c, a)
              if (!done) {
                done = true
                for (const key of [...local.map.keys()]) B.remove(key)
                B.set('dp-sync-meta', JSON.stringify({ v: 1, owner: 'ben' }))
                B.set('dp-' + D, day('Ben runs'))
                B.set('dp-2026-12-31', day('Ben swims'))
                B.set('dp-settings', JSON.stringify({ tags: { read: ['Ben book'] } }))
              }
              return r
            },
    })
    const r = await syncOnce('ann', device(), slow)
    assert.equal(r.code, 'other-account', at)
    assert.deepEqual(names(B.get('dp-' + D)), ['Ben runs'], at)
    assert.equal(ownerHere(B), 'ben')
    const all = JSON.stringify([
      ...cloud.users.get('ann')!.days.values(),
      ...cloud.users.get('ann')!.state.values(),
    ])
    assert.doesNotMatch(all, /Ben/, at)
  }
})

test('no room for the data that comes back: nothing is lost, and nobody gets the other’s', async () => {
  B.set('dp-' + D, day(...Array.from({ length: 30 }, (_, i) => 'Ann ' + i)))
  await signIn('ann')
  await signIn('ben')
  B.set('dp-' + D, day('Ben runs'))
  local.room = 1200
  await assert.rejects(makeRoomFor('ann', 'ben'))
  assert.equal(ownerHere(B), 'ben')
  assert.deepEqual(names(B.get('dp-' + D)), ['Ben runs'])
  local.room = Infinity
  assert.equal(await signIn('ann'), true)
  assert.equal(names(B.get('dp-' + D))!.length, 30)
})

test('a browser that can’t keep the two apart lets nobody in', async () => {
  B.set('dp-' + D, day('Ann reads'))
  await signIn('ann')
  disk.full = true
  await assert.rejects(makeRoomFor('ben', 'ann'))
  assert.equal(ownerHere(B), 'ann')
  assert.deepEqual(names(B.get('dp-' + D)), ['Ann reads'])
})

test('one account’s weights, also imported ones, never show in another', async () => {
  const T = await load<typeof import('../src/core/trackers')>('../src/core/trackers.ts')
  const mine = () => T.entriesOf(T.trackerOf('weight')!).map(e => e.value)
  await signIn('ann')
  T.log(T.trackerOf('weight')!, 61.5, D)
  T.addWeights(T.readWeights('date,kg\n2026-12-01,62.5\n2026-12-02,62.4', new Set(), D))
  assert.deepEqual(mine(), [62.5, 62.4, 61.5])
  assert.equal((await syncOnce('ann', device(), cloud)).ok, true)

  await signIn('ben')
  assert.deepEqual(mine(), [])
  T.log(T.trackerOf('weight')!, 80, D)
  assert.equal((await syncOnce('ben', device(), cloud)).ok, true)
  const cloudOf = (uid: string) => [...cloud.users.get(uid)!.events.values()].map(d => d.json).join()
  assert.ok(!cloudOf('ben').includes('62.5') && !cloudOf('ann').includes(':80'))

  await signIn('ann')
  assert.deepEqual(mine(), [62.5, 62.4, 61.5])
})
