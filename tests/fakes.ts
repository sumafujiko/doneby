// Stand-ins for the cloud and for a device, for the sync tests.
import './load.ts'
import type { Backend } from '../src/core/backend.ts'
import type { DayEvent } from '../src/core/events.ts'
import type { CloudDoc, CloudSnapshot, SyncCloud, SyncDevice } from '../src/core/sync.ts'

const { CloudMoved, stillSeen, touchLocalKey } =
  (await import('../src/core/sync.ts')) as typeof import('../src/core/sync')

/** In-memory fake Firestore partitioned privately by users/{uid}/. */
export class FakeCloud implements SyncCloud {
  users = new Map<
    string,
    { state: Map<string, CloudDoc>; days: Map<string, CloudDoc>; events: Map<string, CloudDoc> }
  >()
  private bucket(uid: string) {
    let b = this.users.get(uid)
    if (!b) {
      b = { state: new Map(), days: new Map(), events: new Map() }
      this.users.set(uid, b)
    }
    return b
  }
  async pullAll(uid: string): Promise<CloudSnapshot> {
    const b = this.bucket(uid)
    const state: Record<string, CloudDoc> = {}
    let meta: CloudDoc | null = null
    for (const [k, v] of b.state) {
      const copy = JSON.parse(JSON.stringify(v)) as CloudDoc
      if (k === 'meta') meta = copy
      else state[k] = copy
    }
    const days: Record<string, CloudDoc> = {}
    for (const [k, v] of b.days) days[k] = JSON.parse(JSON.stringify(v)) as CloudDoc
    const events: Record<string, CloudDoc> = {}
    for (const [k, v] of b.events) events[k] = JSON.parse(JSON.stringify(v)) as CloudDoc
    return { meta, state, days, events }
  }
  async putState(uid: string, name: string, doc: CloudDoc, seen?: CloudDoc | null): Promise<void> {
    if (!stillSeen(seen, this.bucket(uid).state.get(name))) throw new CloudMoved()
    this.bucket(uid).state.set(name, JSON.parse(JSON.stringify(doc)))
  }
  async putDay(uid: string, date: string, doc: CloudDoc, seen?: CloudDoc | null): Promise<void> {
    if (!stillSeen(seen, this.bucket(uid).days.get(date))) throw new CloudMoved()
    this.bucket(uid).days.set(date, JSON.parse(JSON.stringify(doc)))
  }
  async putEvents(uid: string, date: string, doc: CloudDoc, seen?: CloudDoc | null): Promise<void> {
    if (!stillSeen(seen, this.bucket(uid).events.get(date))) throw new CloudMoved()
    this.bucket(uid).events.set(date, JSON.parse(JSON.stringify(doc)))
  }
}

/** In-memory fake device with its own localStorage backend, IndexedDB events, and pre-sync backup slot. */
export class FakeDevice implements SyncDevice {
  store = new Map<string, string>()
  events = new Map<string, DayEvent>()
  preSyncBackups: string[] = []
  clock: number
  deviceId: string

  constructor(deviceId: string, startMs = 1_700_000_000_000) {
    this.deviceId = deviceId
    this.clock = startMs
  }

  now = () => this.clock

  backend: Backend = {
    get: k => this.store.get(k) ?? null,
    set: (k, v) => {
      this.store.set(k, v)
    },
    remove: k => {
      this.store.delete(k)
    },
    keys: () => [...this.store.keys()],
  }

  async listEvents(): Promise<DayEvent[]> {
    return [...this.events.values()].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1))
  }

  mergeEvents(list: DayEvent[]): number {
    let added = 0
    for (const e of list) {
      if (!this.events.has(e.id)) {
        this.events.set(e.id, JSON.parse(JSON.stringify(e)))
        added++
      }
    }
    return added
  }

  rewriteEvents(gone: string[], changed: DayEvent[]): void {
    for (const id of gone) this.events.delete(id)
    for (const e of changed) this.events.set(e.id, JSON.parse(JSON.stringify(e)))
  }

  savePreSyncBackup(json: string): void {
    this.preSyncBackups.push(json)
  }

  setJSON(key: string, value: unknown) {
    this.store.set(key, JSON.stringify(value))
    touchLocalKey(this.backend, key, this.clock)
  }

  getJSON<T>(key: string): T | null {
    const raw = this.store.get(key)
    return raw ? (JSON.parse(raw) as T) : null
  }
}
