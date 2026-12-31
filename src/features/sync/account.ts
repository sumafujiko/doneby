// What an account leaves in the cloud, and taking all of it away. The rules are in firestore.rules.
import type { DocumentReference, Firestore } from 'firebase/firestore/lite'
import { loadFirebase } from './firebase'

const refused = (e: unknown) => String((e as { code?: string })?.code).includes('permission-denied')

/** Was this account deleted? A device may still be signed in for a while then. */
export async function isGone(uid: string): Promise<boolean> {
  const { db, fsMod } = await loadFirebase()
  try {
    return (await fsMod.getDoc(fsMod.doc(db, 'gone', uid))).exists()
  } catch (e) {
    // rules from before accounts could be deleted don't know the question
    if (refused(e)) return false
    throw e
  }
}

/**
 * Take away everything an account has in the cloud: days, history, settings, blocked people, friends, card and username.
 * It can be run again after it broke off. The sign-in itself goes last (deleteSignIn).
 */
export async function deleteCloud(uid: string): Promise<void> {
  const { db, fsMod } = await loadFirebase()
  const { collection, doc, getDoc, getDocs, query, setDoc, where, writeBatch } = fsMod
  const all = async (refs: DocumentReference[]) => {
    for (let i = 0; i < refs.length; i += 400) {
      const b = writeBatch(db)
      for (const r of refs.slice(i, i + 400)) b.delete(r)
      await b.commit()
    }
  }
  // first the mark, so that no other device writes anything back
  const card = await cardFirst(uid, db)
  if (card.open && !(await getDoc(doc(db, 'gone', uid))).exists()) await setDoc(doc(db, 'gone', uid), {})
  const own = ['state', 'days', 'events', ...(card.open ? ['blocked'] : [])]
  for (const kind of own) await all((await getDocs(collection(db, 'users', uid, kind))).docs.map(d => d.ref))
  if (!card.open) return
  const links = await getDocs(query(collection(db, 'links'), where('users', 'array-contains', uid)))
  await all(links.docs.map(d => d.ref))
  if (card.name) await all([doc(db, 'names', card.name), doc(db, 'profiles', uid)])
}

/** The username to give back. `open` is false while the cloud still has rules without usernames: then there is none. */
async function cardFirst(uid: string, db: Firestore): Promise<{ open: boolean; name: string }> {
  const { fsMod } = await loadFirebase()
  try {
    const d = await fsMod.getDoc(fsMod.doc(db, 'profiles', uid))
    return { open: true, name: String(d.data()?.name || '') }
  } catch (e) {
    if (refused(e)) return { open: false, name: '' }
    throw e
  }
}
