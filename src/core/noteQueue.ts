// Taps on the notification, written down by the service worker (public/sw.js uses the same names) until doneby is open.
const DB = 'doneby-taps',
  STORE = 'taps'

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { autoIncrement: true })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })

/** All taps so far, oldest first. Taking them also removes them, so that only one open doneby applies each. */
export async function takeTapped(): Promise<unknown[]> {
  if (typeof indexedDB === 'undefined') return []
  try {
    const db = await open()
    return await new Promise((ok, no) => {
      const t = db.transaction(STORE, 'readwrite'),
        s = t.objectStore(STORE),
        all = s.getAll()
      all.onsuccess = () => s.clear()
      t.oncomplete = () => {
        db.close()
        ok(all.result)
      }
      t.onerror = () => no(t.error)
    })
  } catch {
    return []
  }
}
