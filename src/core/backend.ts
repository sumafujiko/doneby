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
    } catch {
      /* storage full or blocked */
    }
  },
  remove: k => {
    try {
      localStorage.removeItem(k)
    } catch {
      /* blocked */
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

/** Save a raw string under `key`. A failing backend is ignored, as with localStorage. */
export function writeKey(key: string, v: string): void {
  try {
    backend.set(key, v)
  } catch {
    /* storage full or blocked */
  }
}

/** Remove whatever is saved under `key`. */
export function removeKey(key: string): void {
  try {
    backend.remove(key)
  } catch {
    /* blocked */
  }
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
