// A small IndexedDB in memory, enough for core/events.ts and features/sync/kept.ts. Import it before them.
type Req = { result?: unknown; error?: unknown; onsuccess?: () => void; onupgradeneeded?: () => void }
type Store = { data: Map<unknown, unknown>; keyPath?: string }
const dbs = new Map<string, Map<string, Store>>()
const later = (r: Req, value: unknown) => {
  r.result = value
  queueMicrotask(() => r.onsuccess?.())
  return r
}
/** Turn on to let every write fail, as on a full disk. */
export const disk = { full: false }

const g = globalThis as unknown as Record<string, unknown>
g.indexedDB = {
  open(name: string) {
    const r: Req = {},
      isNew = !dbs.has(name)
    if (isNew) dbs.set(name, new Map())
    const stores = dbs.get(name)!
    const db = {
      objectStoreNames: { contains: (n: string) => stores.has(n) },
      createObjectStore(n: string, o: { keyPath?: string } = {}) {
        stores.set(n, { data: new Map(), keyPath: o.keyPath })
        return { createIndex() {} }
      },
      transaction() {
        const t: { error?: unknown; oncomplete?: () => void; onerror?: () => void; objectStore?: unknown } =
          {}
        let bad = false
        t.objectStore = (n: string) => {
          const s = stores.get(n)!
          return {
            put(v: Record<string, unknown>, k?: unknown) {
              if (disk.full) bad = true
              else s.data.set(s.keyPath ? v[s.keyPath] : k, structuredClone(v))
            },
            delete: (k: unknown) => void s.data.delete(k),
            get: (k: unknown) => later({}, structuredClone(s.data.get(k))),
            getAll: () => later({}, structuredClone([...s.data.values()])),
          }
        }
        setTimeout(() => (bad ? t.onerror?.() : t.oncomplete?.()), 0)
        return t
      },
      close() {},
    }
    r.result = db
    queueMicrotask(() => {
      if (isNew) r.onupgradeneeded?.()
      r.onsuccess?.()
    })
    return r
  },
}

/** localStorage, for core/backend.ts. `room`: how many characters fit. */
export const local = { map: new Map<string, string>(), room: Infinity }
const proxy = new Proxy({} as Record<string, unknown>, {
  get: (_t, k) =>
    k === 'getItem'
      ? (key: string) => local.map.get(key) ?? null
      : k === 'setItem'
        ? (key: string, v: string) => {
            const used = [...local.map].reduce((n, [a, b]) => n + (a === key ? 0 : b.length), 0)
            if (used + v.length > local.room) throw new Error('QuotaExceededError')
            local.map.set(key, v)
          }
        : k === 'removeItem'
          ? (key: string) => void local.map.delete(key)
          : local.map.get(String(k)),
  ownKeys: () => [...local.map.keys()],
  getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
})
// an open channel would keep the test running for ever
g.BroadcastChannel = undefined
Object.defineProperty(globalThis, 'localStorage', { value: proxy, configurable: true })
