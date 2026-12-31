// The copies sync keeps on this device (IndexedDB): the one made before the first sync, and what is put aside for
// another account (aside.ts).
const DB = 'doneby-sync-backup'
const STORE = 'backups'
export const BACKUP_ID = 'pre-sync'

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    if (typeof indexedDB === 'undefined') return no(new Error('no storage'))
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE)
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}
async function change(fn: (s: IDBObjectStore) => void): Promise<void> {
  const db = await open()
  try {
    await new Promise<void>((ok, no) => {
      const tx = db.transaction(STORE, 'readwrite')
      fn(tx.objectStore(STORE))
      tx.oncomplete = () => ok()
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}
export const writeKept = (id: string, json: string) => change(s => s.put(json, id))
export const deleteKept = (id: string) => change(s => s.delete(id))
export async function readKept(id: string): Promise<string | null> {
  const db = await open()
  try {
    return await new Promise((ok, no) => {
      const r = db.transaction(STORE).objectStore(STORE).get(id)
      r.onsuccess = () => ok((r.result as string) || null)
      r.onerror = () => no(r.error)
    })
  } finally {
    db.close()
  }
}
