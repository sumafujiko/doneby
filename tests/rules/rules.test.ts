// Tries to break firestore.rules in the Firestore emulator, with made-up people only: npm run test:rules (needs Java).
// Not part of npm test, which runs without Java.
import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app'
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  setDoc,
  setLogLevel,
  terminate,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore/lite'

// every refusal would be written out
setLogLevel('silent')

const PROJECT = 'demo-doneby'
const apps: [FirebaseApp, Firestore][] = []
/** Firestore as one person sees it; without a uid nobody is signed in. */
function as(uid?: string): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'fake' }, 'a' + apps.length),
    db = getFirestore(app)
  connectFirestoreEmulator(db, '127.0.0.1', 8080, uid ? { mockUserToken: { sub: uid } } : {})
  apps.push([app, db])
  return db
}
const ann = as('annUid'),
  ben = as('benUid'),
  cat = as('catUid'),
  nobody = as()

beforeEach(async () => {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
    method: 'DELETE',
  })
})
after(async () => {
  for (const [app, db] of apps) {
    await terminate(db)
    await deleteApp(app)
  }
})

const no = async (p: Promise<unknown>, what = '') => {
  const e = await p.then(
    () => null,
    (x: { code?: string }) => x,
  )
  assert.equal(e?.code, 'permission-denied', 'must be refused: ' + what)
}

const cardOf = (name: string, more: object = {}) => ({
  name,
  icon: 'fox',
  theme: 'doneby',
  level: 3,
  bronze: 1,
  silver: 0,
  gold: 0,
  platinum: 0,
  ...more,
})
function claim(db: Firestore, uid: string, name: string, old?: string) {
  const b = writeBatch(db)
  if (old) b.delete(doc(db, 'names', old))
  b.set(doc(db, 'names', name), { uid })
  b.set(doc(db, 'profiles', uid), cardOf(name))
  return b.commit()
}
const link = (from: string, to: string, fromName: string, toName: string, more: object = {}) => ({
  users: [from, to].sort(),
  from,
  to,
  fromName,
  toName,
  state: 'asked',
  ...more,
})
const AB = 'annUid_benUid'
async function names() {
  await claim(ann, 'annUid', 'ann_1')
  await claim(ben, 'benUid', 'ben_2')
  await claim(cat, 'catUid', 'cat_3')
}
const ask = () => setDoc(doc(ann, 'links', AB), link('annUid', 'benUid', 'ann_1', 'ben_2'))
const accept = () => updateDoc(doc(ben, 'links', AB), { state: 'friends' })
async function friends() {
  await names()
  await ask()
  await accept()
}
const cloudDoc = (json = '{}') => ({ v: 1, updatedAt: 1, updatedBy: 'd1', json })

test('a day is read and written in one go, and only by its owner', async () => {
  const put = (db: Firestore, json: string, seen: string | null) =>
    runTransaction(db, async t => {
      const ref = doc(db, 'users', 'annUid', 'days', '2026-12-16'),
        now = await t.get(ref)
      if ((now.exists() ? now.data()!.json : null) !== seen) throw new Error('moved')
      t.set(ref, cloudDoc(json))
    })
  await put(ann, '{"a":1}', null)
  await put(ann, '{"a":2}', '{"a":1}')
  const e = await put(ann, '{"a":3}', '{"a":1}').then(
    () => null,
    (x: Error) => x.message,
  )
  assert.equal(e, 'moved')
  await no(put(ben, '{"b":1}', '{"a":2}'), 'another person’s day')
  await no(put(nobody, '{"b":1}', null), 'signed out')
})

test('a person reaches their own data, and nobody else does, friends included', async () => {
  await friends()
  for (const [kind, id] of [
    ['state', 'settings'],
    ['days', '2026-12-16'],
    ['events', '2026-12-16'],
  ]) {
    await setDoc(doc(ann, 'users', 'annUid', kind, id), cloudDoc())
    assert.ok((await getDoc(doc(ann, 'users', 'annUid', kind, id))).exists())
    for (const [who, db] of [
      ['friend', ben],
      ['stranger', cat],
      ['signed out', nobody],
    ] as const) {
      await no(getDoc(doc(db, 'users', 'annUid', kind, id)), who + ' reads ' + kind)
      await no(getDocs(collection(db, 'users', 'annUid', kind)), who + ' lists ' + kind)
      await no(setDoc(doc(db, 'users', 'annUid', kind, id), cloudDoc()), who + ' writes ' + kind)
      await no(deleteDoc(doc(db, 'users', 'annUid', kind, id)), who + ' deletes ' + kind)
    }
  }
  await no(getDoc(doc(ben, 'users', 'annUid')), 'the document above it')
  await no(getDocs(collection(ben, 'users')), 'the list of people')
})

test('own data keeps its shape', async () => {
  const at = (id: string) => doc(ann, 'users', 'annUid', 'state', id)
  await no(setDoc(at('other'), cloudDoc()), 'an unknown document')
  await no(setDoc(at('settings'), { ...cloudDoc(), more: 1 }), 'an extra field')
  await no(setDoc(doc(ann, 'users', 'annUid', 'days', 'today'), cloudDoc()), 'a day that is no date')
  await no(setDoc(doc(ann, 'users', 'annUid', 'else', 'x'), cloudDoc()), 'an unknown collection')
})

test('a username belongs to one person', async () => {
  await claim(ann, 'annUid', 'ann_1')
  await no(claim(ben, 'benUid', 'ann_1'), 'taking a name in use')
  await no(setDoc(doc(ben, 'names', 'ann_1'), { uid: 'benUid' }), 'pointing it at yourself')
  await no(deleteDoc(doc(ben, 'names', 'ann_1')), 'freeing somebody else’s name')
  await no(claim(ben, 'annUid', 'other'), 'claiming for somebody else')
  assert.equal((await getDoc(doc(ben, 'names', 'ann_1'))).data()?.uid, 'annUid')
})

test('a person has one username, and it always matches the card', async () => {
  await claim(ann, 'annUid', 'ann_1')
  await no(setDoc(doc(ann, 'names', 'second'), { uid: 'annUid' }), 'a second name')
  await no(claim(ann, 'annUid', 'second'), 'a new name while keeping the old')
  await no(deleteDoc(doc(ann, 'names', 'ann_1')), 'a card without its name')
  await no(deleteDoc(doc(ann, 'profiles', 'annUid')), 'a name without its card')
  await no(
    updateDoc(doc(ann, 'profiles', 'annUid'), { name: 'ben_2' }),
    'a card with a name that isn’t yours',
  )
  await no(setDoc(doc(ben, 'profiles', 'benUid'), cardOf('ann_1')), 'a card with her name')
  await no(setDoc(doc(ben, 'profiles', 'benUid'), cardOf('nobody')), 'a card with a name you never took')
  await claim(ann, 'annUid', 'second', 'ann_1')
  assert.equal((await getDoc(doc(ann, 'names', 'ann_1'))).exists(), false)
  await claim(ben, 'benUid', 'ann_1')
})

test('usernames have a plain form and can’t be listed', async () => {
  for (const bad of ['ab', 'Ann', 'a b c', 'ann@example.com', 'x'.repeat(21), 'アン太郎', 'admin', 'doneby'])
    await no(claim(ann, 'annUid', bad), bad)
  await claim(ann, 'annUid', 'ann_1')
  await no(getDocs(collection(ben, 'names')), 'listing names')
  await no(
    getDocs(query(collection(ben, 'names'), where('uid', '==', 'annUid'))),
    'finding a name by account',
  )
  await no(getDoc(doc(nobody, 'names', 'ann_1')), 'signed out')
})

test('the card holds the agreed fields and nothing else', async () => {
  await claim(ann, 'annUid', 'ann_1')
  const at = doc(ann, 'profiles', 'annUid')
  for (const more of [
    { email: 'ann@example.com' },
    { label: 'Ann Example' },
    { photo: 'x' },
    { updatedAt: 5 },
    { tasks: [] },
    { level: 51 },
    { level: 2.5 },
    { gold: -1 },
    { platinum: 'many' },
    { icon: 'https://example.com/a.png' },
    { theme: '<b>' },
  ])
    await no(setDoc(at, cardOf('ann_1', more)), JSON.stringify(more))
  const { gold: _, ...less } = cardOf('ann_1')
  await no(setDoc(at, less), 'a missing field')
  await setDoc(at, cardOf('ann_1', { level: 9, platinum: 2, icon: '' }))
})

test('only accepted friends see the card', async () => {
  await names()
  const card = (db: Firestore) => getDoc(doc(db, 'profiles', 'annUid'))
  await no(card(ben), 'a stranger')
  await no(card(nobody), 'signed out')
  await ask()
  await no(card(ben), 'the one who was asked, before saying yes')
  await no(getDoc(doc(ann, 'profiles', 'benUid')), 'the one who asked, before a yes')
  await accept()
  assert.deepEqual(Object.keys((await card(ben)).data()!).sort(), Object.keys(cardOf('x')).sort())
  assert.ok((await getDoc(doc(ann, 'profiles', 'benUid'))).exists())
  await no(card(cat), 'a third person')
  await no(getDocs(collection(ben, 'profiles')), 'listing cards')
  await no(updateDoc(doc(ben, 'profiles', 'annUid'), { level: 1 }), 'changing a friend’s card')
  await deleteDoc(doc(ben, 'links', AB))
  await no(card(ben), 'a former friend')
})

test('a request is made in your own name, to an exact username', async () => {
  await names()
  const at = (db: Firestore, id = AB) => doc(db, 'links', id)
  await no(setDoc(at(ann), link('annUid', 'benUid', 'cat_3', 'ben_2')), 'somebody else’s name')
  await no(setDoc(at(ann), link('annUid', 'benUid', 'ann_1', 'ben_9')), 'a name nobody has')
  await no(setDoc(at(ann), link('annUid', 'benUid', 'ann_1', 'cat_3')), 'a name of another person')
  await no(setDoc(at(cat), link('annUid', 'benUid', 'ann_1', 'ben_2')), 'for two other people')
  await no(setDoc(at(ben), link('annUid', 'benUid', 'ann_1', 'ben_2')), 'a request from her to you')
  await no(
    setDoc(at(ann), link('annUid', 'benUid', 'ann_1', 'ben_2', { state: 'friends' })),
    'friends without asking',
  )
  await no(setDoc(at(ann), link('annUid', 'benUid', 'ann_1', 'ben_2', { note: 'hi' })), 'a message in it')
  await no(
    setDoc(at(ann), { ...link('annUid', 'benUid', 'ann_1', 'ben_2'), users: ['annUid', 'benUid', 'catUid'] }),
    'a third reader',
  )
  await no(
    setDoc(at(ann, 'benUid_annUid'), link('annUid', 'benUid', 'ann_1', 'ben_2')),
    'a second link for the same pair',
  )
  await no(setDoc(at(ann, 'annUid_annUid'), link('annUid', 'annUid', 'ann_1', 'ann_1')), 'yourself')
  const d = as('danUid')
  await no(
    setDoc(doc(d, 'links', 'benUid_danUid'), link('danUid', 'benUid', 'dan_4', 'ben_2')),
    'without a username',
  )
  await ask()
})

test('only the one who was asked can accept, and only those two see it', async () => {
  await names()
  await ask()
  await no(updateDoc(doc(ann, 'links', AB), { state: 'friends' }), 'accepting your own request')
  await no(updateDoc(doc(cat, 'links', AB), { state: 'friends' }), 'a third person accepting')
  await no(getDoc(doc(cat, 'links', AB)), 'a third person reading')
  await no(getDocs(collection(cat, 'links')), 'listing everything')
  await no(
    getDocs(query(collection(cat, 'links'), where('users', 'array-contains', 'annUid'))),
    'listing somebody else’s friends',
  )
  await no(deleteDoc(doc(cat, 'links', AB)), 'a third person removing it')
  await no(
    updateDoc(doc(ben, 'links', AB), { state: 'friends', users: ['benUid', 'catUid'] }),
    'changing who',
  )
  await no(updateDoc(doc(ben, 'links', AB), { fromName: 'cat_3' }), 'changing her name')
  await accept()
  const mine = await getDocs(query(collection(ann, 'links'), where('users', 'array-contains', 'annUid')))
  assert.equal(mine.size, 1)
  await deleteDoc(doc(ann, 'links', AB))
})

test('a new username reaches the link', async () => {
  await friends()
  await claim(ann, 'annUid', 'ann_new', 'ann_1')
  await no(updateDoc(doc(ann, 'links', AB), { fromName: 'cat_3' }), 'a name that isn’t hers')
  await updateDoc(doc(ann, 'links', AB), { fromName: 'ann_new' })
})

test('blocking ends the link and stops new requests, without telling', async () => {
  await friends()
  const blocked = doc(ben, 'users', 'benUid', 'blocked', 'annUid')
  await no(setDoc(blocked, { name: 'ann_1' }), 'blocking while the link stays')
  const b = writeBatch(ben)
  b.delete(doc(ben, 'links', AB))
  b.set(blocked, { name: 'ann_1' })
  await b.commit()
  await no(getDoc(doc(ann, 'profiles', 'benUid')), 'the card after a block')
  await no(ask(), 'asking the one who blocked you')
  await no(getDoc(doc(ann, 'users', 'benUid', 'blocked', 'annUid')), 'seeing the block')
  await no(getDocs(collection(ann, 'users', 'benUid', 'blocked')), 'listing the blocks')
  await no(deleteDoc(doc(ann, 'users', 'benUid', 'blocked', 'annUid')), 'lifting it yourself')
  await no(
    setDoc(doc(ben, 'links', AB), link('benUid', 'annUid', 'ben_2', 'ann_1')),
    'asking somebody you blocked',
  )
  await no(
    setDoc(doc(ann, 'users', 'annUid', 'blocked', 'catUid'), { name: 'cat_3', why: 'x' }),
    'extra words in a block',
  )
  await deleteDoc(blocked)
  await ask()
})

test('a deleted account leaves nothing, and an old device writes nothing back', async () => {
  await friends()
  await setDoc(doc(ann, 'users', 'annUid', 'days', '2026-12-16'), cloudDoc())
  await no(setDoc(doc(ben, 'gone', 'annUid'), {}), 'deleting somebody else')
  await no(setDoc(doc(ann, 'gone', 'annUid'), { note: 'x' }), 'words in the mark')
  await setDoc(doc(ann, 'gone', 'annUid'), {})
  await no(getDoc(doc(ben, 'gone', 'annUid')), 'somebody else asking')
  // everything can still be taken away
  await deleteDoc(doc(ann, 'users', 'annUid', 'days', '2026-12-16'))
  await deleteDoc(doc(ann, 'links', AB))
  const b = writeBatch(ann)
  b.delete(doc(ann, 'names', 'ann_1'))
  b.delete(doc(ann, 'profiles', 'annUid'))
  await b.commit()
  // and nothing comes back
  await no(setDoc(doc(ann, 'users', 'annUid', 'days', '2026-12-16'), cloudDoc()), 'an old device syncing')
  await no(claim(ann, 'annUid', 'ann_1'), 'a name for a deleted account')
  await no(deleteDoc(doc(ann, 'gone', 'annUid')), 'taking the mark away')
  await claim(cat, 'catUid', 'ann_1', 'cat_3')
})

test('everything else is closed', async () => {
  for (const path of ['shared/annUid', 'other/x', 'users/annUid/feeds/x']) {
    await no(getDoc(doc(ann, path)), path)
    await no(setDoc(doc(ann, path), { a: 1 }), path)
  }
})
