// Usernames, cards and friends in Firestore. Who may do what is decided by firestore.rules, not here.
import { cardOf, type Card } from '../../core/friends'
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
