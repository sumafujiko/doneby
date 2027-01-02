// Lazy Firebase Auth (Google signInWithPopup) + Firestore adapter for doneby sync.
// Firebase SDK chunks are only imported when sync is enabled or the user taps Sign in.
// All cloud documents live privately under users/{uid}/.
import { CloudMoved, stillSeen, type CloudDoc, type CloudSnapshot, type SyncCloud } from '../../core/sync'

/** Public web app identifier (meant to be committed; Firestore rules protect every user's data). */
export const firebaseConfig = {
  apiKey: 'AIzaSyBljGpRGRiwPznkyOhJJGEBkQ7Y2x-sHe0',
  authDomain: 'doneby-791d7.firebaseapp.com',
  projectId: 'doneby-791d7',
  storageBucket: 'doneby-791d7.firebasestorage.app',
  messagingSenderId: '502962650426',
  appId: '1:502962650426:web:947a4eeabca60ad6bee403',
}

export interface SyncUser {
  uid: string
  label: string
  /** the address of their Google photo, if they have one */
  photo?: string
}

interface FirebaseHandle {
  auth: import('firebase/auth').Auth
  db: import('firebase/firestore/lite').Firestore
  authMod: typeof import('firebase/auth')
  fsMod: typeof import('firebase/firestore/lite')
}

/**
 * Localhost only (never on the real address): `?emulator=1` talks to the Firebase emulator on this computer, with its
 * own made-up project and made-up accounts. Nothing of it can reach the real one.
 */
export const usesEmulator = () =>
  typeof location !== 'undefined' &&
  (location.hostname === 'localhost' || location.hostname === '127.0.0.1') &&
  new URLSearchParams(location.search).get('emulator') === '1'

/** In the emulator there is no Google window: `&as=ann` signs in a made-up person of that name. */
const madeUp = (authMod: typeof import('firebase/auth')) => {
  const who = new URLSearchParams(location.search).get('as') || 'someone'
  return authMod.GoogleAuthProvider.credential(
    JSON.stringify({ sub: who, email: who + '@example.com', name: who + ' Realname', email_verified: true }),
  )
}

let handlePromise: Promise<FirebaseHandle> | null = null

export async function loadFirebase(): Promise<FirebaseHandle> {
  if (handlePromise) return handlePromise
  handlePromise = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore/lite'),
    ])
    const emu = usesEmulator(),
      config = emu ? { apiKey: 'fake', projectId: 'demo-doneby' } : firebaseConfig
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(config)
    const auth = authMod.getAuth(app)
    const db = fsMod.getFirestore(app)
    if (emu) {
      authMod.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
      fsMod.connectFirestoreEmulator(db, '127.0.0.1', 8080)
    }
    return { auth, db, authMod, fsMod }
  })()
  return handlePromise
}

function toUser(u: import('firebase/auth').User | null): SyncUser | null {
  if (!u) return null
  return {
    uid: u.uid,
    label: u.displayName || 'Google account',
    photo: u.photoURL || undefined,
  }
}

/** Map Firebase Auth and Firestore error codes to plain-language messages. */
export function describeFirebaseError(err: unknown): {
  code: string
  message: string
  offline?: boolean
} {
  const code = String((err as { code?: string })?.code || '').toLowerCase()
  const raw = err instanceof Error ? err.message : String(err || '')
  const msg = raw.toLowerCase()

  if (code.includes('popup-blocked')) {
    return {
      code: 'popup-blocked',
      message:
        'Your browser blocked the Google sign-in window. Allow pop-ups for this site, then tap Sign in again.',
    }
  }
  if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
    return {
      code: 'popup-closed',
      message: 'The sign-in window was closed before finishing. Tap Sign in to try again.',
    }
  }
  if (code.includes('user-mismatch')) {
    return {
      code: 'user-mismatch',
      message: 'That was another Google account. Choose the one you are signed in with.',
    }
  }
  if (code.includes('unauthorized-domain')) {
    return {
      code: 'unauthorized-domain',
      message: 'This web address is not allowed for Google sign-in. Open done/by at its live address.',
    }
  }
  if (
    code.includes('permission-denied') ||
    code.includes('operation-not-allowed') ||
    code.includes('user-disabled') ||
    msg.includes('missing or insufficient permissions')
  ) {
    return {
      code: 'permission-denied',
      message:
        'The cloud refused this. Your changes stay safe on this device. Sign out and in again; if it stays, tell whoever runs done/by.',
    }
  }
  if (
    code.includes('network-request-failed') ||
    code.includes('unavailable') ||
    msg.includes('offline') ||
    msg.includes('failed to fetch')
  ) {
    return {
      code: 'offline',
      offline: true,
      message: 'Offline — changes stay safe on this device and will sync when you reconnect.',
    }
  }
  return {
    code: code || 'unknown',
    message: raw || 'Sync failed. Your changes stay safe on this device.',
  }
}

/** Sign in with Google using a pop-up window (never redirect). */
export async function signInWithGooglePopup(): Promise<SyncUser> {
  const { auth, authMod } = await loadFirebase()
  if (usesEmulator()) return toUser((await authMod.signInWithCredential(auth, madeUp(authMod))).user)!
  const provider = new authMod.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const cred = await authMod.signInWithPopup(auth, provider)
  return toUser(cred.user)!
}

/** Ask Google once more who is there, right before something that can't be undone. The same account, or it fails. */
export async function confirmWithGoogle(): Promise<void> {
  const { auth, authMod } = await loadFirebase()
  if (!auth.currentUser) throw Object.assign(new Error('signed out'), { code: 'signed-out' })
  if (usesEmulator()) await authMod.reauthenticateWithCredential(auth.currentUser, madeUp(authMod))
  else await authMod.reauthenticateWithPopup(auth.currentUser, new authMod.GoogleAuthProvider())
}

/** Remove the sign-in itself. Needs a sign-in from the last minutes. */
export async function deleteSignIn(): Promise<void> {
  const { auth, authMod } = await loadFirebase()
  if (auth.currentUser) await authMod.deleteUser(auth.currentUser)
}

export async function signOutFirebase(): Promise<void> {
  const { auth, authMod } = await loadFirebase()
  await authMod.signOut(auth)
}

/** Subscribe to auth state changes (loads Firebase lazily). */
export async function watchFirebaseAuth(cb: (u: SyncUser | null) => void): Promise<() => void> {
  const { auth, authMod } = await loadFirebase()
  return authMod.onAuthStateChanged(auth, u => cb(toUser(u)))
}

/** Firestore implementation of SyncCloud under users/{uid}/. */
export async function getFirestoreCloud(): Promise<SyncCloud> {
  const { db, fsMod } = await loadFirebase()
  const { collection, doc, getDocs, runTransaction } = fsMod
  // read and written in one go, so that nothing another device saved in between is overwritten
  const put = (uid: string, kind: string, id: string, payload: CloudDoc, seen?: CloudDoc | null) => {
    const ref = doc(db, 'users', uid, kind, id)
    return runTransaction(db, async t => {
      const now = await t.get(ref)
      if (!stillSeen(seen, now.exists() ? (now.data() as CloudDoc) : null)) throw new CloudMoved()
      t.set(ref, payload)
    })
  }

  return {
    async pullAll(uid: string): Promise<CloudSnapshot> {
      const [stateSnap, daysSnap, eventsSnap] = await Promise.all([
        getDocs(collection(db, 'users', uid, 'state')),
        getDocs(collection(db, 'users', uid, 'days')),
        getDocs(collection(db, 'users', uid, 'events')),
      ])

      const state: Record<string, CloudDoc> = {}
      let meta: CloudDoc | null = null
      stateSnap.forEach(s => {
        const d = s.data() as CloudDoc
        if (s.id === 'meta') meta = d
        else state[s.id] = d
      })

      const days: Record<string, CloudDoc> = {}
      daysSnap.forEach(s => {
        days[s.id] = s.data() as CloudDoc
      })

      const events: Record<string, CloudDoc> = {}
      eventsSnap.forEach(s => {
        events[s.id] = s.data() as CloudDoc
      })

      return { meta, state, days, events }
    },

    putState: (uid, name, payload, seen) => put(uid, 'state', name, payload, seen),
    putDay: (uid, date, payload, seen) => put(uid, 'days', date, payload, seen),
    putEvents: (uid, date, payload, seen) => put(uid, 'events', date, payload, seen),
  }
}
