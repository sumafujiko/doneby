// Lazy Firebase Auth (Google signInWithPopup) + Firestore adapter for doneby sync.
// Firebase SDK chunks are only imported when sync is enabled or the user taps Sign in.
// All cloud documents live privately under users/{uid}/.
import type { CloudDoc, CloudSnapshot, SyncCloud } from '../../core/sync'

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

let handlePromise: Promise<FirebaseHandle> | null = null

export async function loadFirebase(): Promise<FirebaseHandle> {
  if (handlePromise) return handlePromise
  handlePromise = (async () => {
    const [appMod, authMod, fsMod] = await Promise.all([
      import('firebase/app'),
      import('firebase/auth'),
      import('firebase/firestore/lite'),
    ])
    const app = appMod.getApps().length ? appMod.getApps()[0] : appMod.initializeApp(firebaseConfig)
    const auth = authMod.getAuth(app)
    const db = fsMod.getFirestore(app)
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
  if (code.includes('unauthorized-domain')) {
    return {
      code: 'unauthorized-domain',
      message: 'This web address is not allowed for Google sign-in. Open doneby at its live address.',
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
        'This Google account is not allowed to sync here. Check that you chose the right account, or ask the owner to allow it.',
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
  const provider = new authMod.GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const cred = await authMod.signInWithPopup(auth, provider)
  return toUser(cred.user)!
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
  const { collection, doc, getDocs, setDoc } = fsMod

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

    async putState(uid: string, name: string, payload: CloudDoc): Promise<void> {
      await setDoc(doc(db, 'users', uid, 'state', name), payload)
    },

    async putDay(uid: string, date: string, payload: CloudDoc): Promise<void> {
      await setDoc(doc(db, 'users', uid, 'days', date), payload)
    },

    async putEvents(uid: string, date: string, payload: CloudDoc): Promise<void> {
      await setDoc(doc(db, 'users', uid, 'events', date), payload)
    },
  }
}
