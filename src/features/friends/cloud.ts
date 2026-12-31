// Usernames, cards and friends in Firestore. Who may do what is decided by firestore.rules, not here.
import { cardOf, otherName, otherOf, pairId, type Card, type Link } from '../../core/friends'
import { loadFirebase } from '../sync/firebase'

/** The rules said no. */
export const refused = (e: unknown) => String((e as { code?: string })?.code).includes('permission-denied')

/** My own card; null when I have no username yet. */
export async function readMyCard(uid: string): Promise<Card | null> {
  const { db, fsMod } = await loadFirebase()
  const d = await fsMod.getDoc(fsMod.doc(db, 'profiles', uid))
  return d.exists() ? cardOf(d.data()) : null
}

/** The account a username belongs to, or ''. */
export async function whoIs(name: string): Promise<string> {
  const { db, fsMod } = await loadFirebase()
  const d = await fsMod.getDoc(fsMod.doc(db, 'names', name))
  return String(d.data()?.uid || '')
}

/** Take a username (and give back the `old` one). False when somebody else has it, also when they were a moment faster. */
export async function takeName(uid: string, card: Card, old: string): Promise<boolean> {
  const taken = await whoIs(card.name)
  if (taken) return taken === uid
  const { db, fsMod } = await loadFirebase()
  const b = fsMod.writeBatch(db)
  if (old) b.delete(fsMod.doc(db, 'names', old))
  b.set(fsMod.doc(db, 'names', card.name), { uid })
  b.set(fsMod.doc(db, 'profiles', uid), { ...card })
  try {
    await b.commit()
    return true
  } catch (e) {
    if (refused(e) && (await whoIs(card.name))) return false
    throw e
  }
}

export async function writeCard(uid: string, card: Card) {
  const { db, fsMod } = await loadFirebase()
  await fsMod.setDoc(fsMod.doc(db, 'profiles', uid), { ...card })
}

// ---- friends ----
export async function readLinks(uid: string): Promise<Link[]> {
  const { db, fsMod } = await loadFirebase()
  const { collection, getDocs, query, where } = fsMod
  const all = await getDocs(query(collection(db, 'links'), where('users', 'array-contains', uid)))
  return all.docs.map(d => d.data() as Link)
}
/** A friend's card; null when it can't be seen (any more). */
export async function readCard(uid: string): Promise<Card | null> {
  try {
    return await readMyCard(uid)
  } catch (e) {
    if (refused(e)) return null
    throw e
  }
}
/** The people I blocked: account → the username they had. */
export async function readBlocked(uid: string): Promise<[string, string][]> {
  const { db, fsMod } = await loadFirebase()
  const all = await fsMod.getDocs(fsMod.collection(db, 'users', uid, 'blocked'))
  return all.docs.map(d => [d.id, String(d.data().name)])
}
const linkRef = async (l: Pick<Link, 'from' | 'to'>) => {
  const { db, fsMod } = await loadFirebase()
  return { db, fsMod, ref: fsMod.doc(db, 'links', pairId(l.from, l.to)) }
}
export async function writeAsk(l: Link) {
  const { fsMod, ref } = await linkRef(l)
  await fsMod.setDoc(ref, { ...l })
}
export async function sayYes(l: Link) {
  const { fsMod, ref } = await linkRef(l)
  await fsMod.updateDoc(ref, { state: 'friends' })
}
/** Withdraw, decline or remove. The other person is not told. */
export async function endLink(l: Link) {
  const { fsMod, ref } = await linkRef(l)
  await fsMod.deleteDoc(ref)
}
export async function blockPerson(uid: string, l: Link) {
  const { db, fsMod, ref } = await linkRef(l)
  const b = fsMod.writeBatch(db)
  b.delete(ref)
  b.set(fsMod.doc(db, 'users', uid, 'blocked', otherOf(l, uid)), { name: otherName(l, uid) })
  await b.commit()
}
export async function unblockPerson(uid: string, other: string) {
  const { db, fsMod } = await loadFirebase()
  await fsMod.deleteDoc(fsMod.doc(db, 'users', uid, 'blocked', other))
}
/** My new username, on every link that still has the old one. */
export async function renameLinks(uid: string, links: Link[], name: string) {
  for (const l of links) {
    const field = l.from === uid ? 'fromName' : 'toName'
    if (l[field] === name) continue
    const { fsMod, ref } = await linkRef(l)
    await fsMod.updateDoc(ref, { [field]: name })
  }
}
