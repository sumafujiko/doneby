// The storage backend: the one place that touches the browser's localStorage. Everything else reads and writes saved
// data through here (or through store.ts, which builds the typed day/settings/timer helpers on top), so a future
// Tauri app can swap in files on disk with setBackend() and nothing else has to change.
// No imports on purpose: core/plan.ts reads yesterday's day while it loads, and store.ts imports plan.ts, so this has
// to sit below both. Keys never change: dp-YYYY-MM-DD (a day), dp-settings, dp-timer, dp-rest, dp-xp-unlock.

/** A synchronous key/value backend holding strings (JSON for most keys). */
export interface Backend {
  get(key: string): string | null
  set(key: string, v: string): void
  remove(key: string): void
  keys(): string[]
}

/** The browser's localStorage. Every call is guarded: private mode, a full disk or Node (tests) never throw. */
export const browserBackend: Backend = {
  get: k => {
    try {
      return localStorage.getItem(k)
    } catch {
      return null
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch (err) {
      notifyError(k, err)
    }
  },
  remove: k => {
    try {
      localStorage.removeItem(k)
    } catch (err) {
      notifyError(k, err)
    }
  },
  keys: () => {
    try {
      return Object.keys(localStorage)
    } catch {
      return []
    }
  },
}

let backend: Backend = browserBackend
const errorListeners = new Set<(key: string, err: unknown) => void>()
const changeListeners = new Set<(key: string, value: string | null) => void>()
let suppressNotify = 0
let lastError: { key: string; message: string; at: number } | null = null

function notifyError(key: string, err: unknown) {
  // Ignore Node test environment where global localStorage is absent
  if (typeof localStorage === 'undefined' && backend === browserBackend) return
  lastError = { key, message: err instanceof Error ? err.message : String(err), at: Date.now() }
  for (const fn of errorListeners) {
    try {
      fn(key, err)
    } catch {
      /* listener error */
    }
  }
}

function notifyChange(key: string, value: string | null) {
  if (suppressNotify > 0) return
  for (const fn of changeListeners) {
    try {
      fn(key, value)
    } catch {
      /* listener error */
    }
  }
}

/** Hear about storage write/remove failures so the UI can warn the user. */
export function onStorageError(fn: (key: string, err: unknown) => void): () => void {
  errorListeners.add(fn)
  return () => {
    errorListeners.delete(fn)
  }
}

/** The most recent storage failure on this device, if any. */
export const lastStorageError = () => lastError

/** Hear about every write or removal through writeKey/removeKey (used by cloud sync). */
export function onStorageChange(fn: (key: string, value: string | null) => void): () => void {
  changeListeners.add(fn)
  return () => {
    changeListeners.delete(fn)
  }
}

/** Run `fn` while suppressing storage change notifications (e.g. when applying pulled cloud changes). */
export function withoutStorageNotify<T>(fn: () => T): T {
  suppressNotify++
  try {
    return fn()
  } finally {
    suppressNotify--
  }
}

/**
 * Use another backend (e.g. files on disk in a desktop app). Call it before core/plan.ts loads: that module reads
 * yesterday's saved day once, at load time, to decide which day the app opens on.
 */
export const setBackend = (b: Backend) => {
  backend = b
}

/** The storage key of a saved day: dp-YYYY-MM-DD. */
export const dayKey = (date: string) => 'dp-' + date

/** The raw string saved under `key`, or null (missing, or the backend failed). */
export function readKey(key: string): string | null {
  try {
    return backend.get(key)
  } catch {
    return null
  }
}

/** Save a raw string under `key`. Failures notify listeners registered via onStorageError(). */
export function writeKey(key: string, v: string): void {
  let ok = false
  try {
    backend.set(key, v)
    ok = true
  } catch (err) {
    notifyError(key, err)
  }
  if (ok) notifyChange(key, v)
}

/** Remove whatever is saved under `key`. */
export function removeKey(key: string): void {
  let ok = false
  try {
    backend.remove(key)
    ok = true
  } catch (err) {
    notifyError(key, err)
  }
  if (ok) notifyChange(key, null)
}

/** Every key saved on this device. */
export function storedKeys(): string[] {
  try {
    return backend.keys()
  } catch {
    return []
  }
}

/** The JSON saved under `key`, parsed, or null (missing, empty or unreadable). */
export function readJSON<T>(key: string): T | null {
  try {
    const s = readKey(key)
    return s ? (JSON.parse(s) as T) : null
  } catch {
    return null
  }
}

/** Save `v` as JSON under `key`. */
export const writeJSON = (key: string, v: unknown) => writeKey(key, JSON.stringify(v))
