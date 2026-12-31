// Pure cross-device sync engine (zero DOM, zero Firebase).
// Talks to any SyncCloud (Firestore in production, FakeCloud in tests) and any SyncDevice (localStorage + IDB events).
// All cloud documents live privately under users/{uid}/ and carry a schema version `v`.
import type { Backend } from './backend'
import { DELETED_KEY, cleaner, keepAnyway, mergeMarks, type Marks } from './deleted'
import type { DayEvent } from './events'
import {
  SYNC_VERSION,
  deepEqual,
  isBlankDay,
  mergeDay3Way,
  mergeEventLists,
  mergeLive3Way,
  mergeSettings3Way,
  type MergeMeta,
} from './syncMerge'
import type { Day, Settings } from './types'

export const SYNC_BASE_KEY = 'dp-sync-base'
export const SYNC_META_KEY = 'dp-sync-meta'
export const SYNC_PREBACKUP_KEY = 'dp-sync-prebackup'

/** Envelope stored in Firestore under users/{uid}/... */
export interface CloudDoc {
  v: number
  updatedAt: number
  updatedBy: string
  /** Whole document stored as JSON (or null when explicitly deleted) so unknown fields survive verbatim. */
  json: string | null
  date?: string
}

export interface CloudSnapshot {
  meta: CloudDoc | null
  state: Record<string, CloudDoc>
  days: Record<string, CloudDoc>
  events: Record<string, CloudDoc>
}

/** Abstract cloud storage interface (users/{uid}/...). */
export interface SyncCloud {
  pullAll(uid: string): Promise<CloudSnapshot>
  putState(uid: string, name: string, doc: CloudDoc): Promise<void>
  putDay(uid: string, date: string, doc: CloudDoc): Promise<void>
  putEvents(uid: string, date: string, doc: CloudDoc): Promise<void>
}

/** Abstract local device interface (browser or test device). */
export interface SyncDevice {
  deviceId: string
  backend: Backend
  listEvents(): Promise<DayEvent[]>
  mergeEvents(events: DayEvent[]): Promise<number> | number
  savePreSyncBackup(snapshotJson: string): Promise<void> | void
  /** take deleted events out, and put changed ones in their place (events.ts rewriteEvents) */
  rewriteEvents?(gone: string[], changed: DayEvent[]): Promise<void> | void
  now?: () => number
}

export interface SyncBase {
  v: number
  days: Record<string, Day>
  settings: Settings | null
  draft: Day | null
  timer: unknown | null
  rest: unknown | null
  pomo: unknown | null
  eventsCount: Record<string, number>
}

export interface SyncMeta {
  v: number
  uid?: string
  /** whose data is on this device: set as soon as an account's data starts to arrive, before `uid` is */
  owner?: string
  lastSyncAt?: number
  backedUpAt?: number
  /** Per-key local modification timestamps (ms) so conflict resolution knows which side edited later. */
  localAt?: Record<string, number>
  /** Monotonic high-water clock (ms) seen from any device so clock skew never makes newer edits or erases lose. */
  clockFloor?: number
}

export interface SyncResult {
  ok: boolean
  pulled: number
  pushed: number
  changedLocal: boolean
  eventsAdded: number
  backedUp: boolean
  error?: string
  code?: 'version-too-new' | 'cloud-error' | 'join-after-erase' | 'other-account'
}

export interface SyncOptions {
  /** What to do when a device with local data joins an account whose cloud was erased (`marks.all`). Default: `'keep'`. */
  onJoinErased?: 'keep' | 'clear' | 'ask'
}

const LIVE_STATE_KEYS = [
  { storage: 'dp-timer', state: 'timer' },
  { storage: 'dp-rest', state: 'rest' },
  { storage: 'dp-pomo', state: 'pomo' },
] as const

function parseJSON<T>(raw: string | null | undefined): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function readBase(b: Backend): SyncBase | null {
  return parseJSON<SyncBase>(b.get(SYNC_BASE_KEY))
}

function writeBase(b: Backend, base: SyncBase) {
  b.set(SYNC_BASE_KEY, JSON.stringify(base))
}

export function readSyncMeta(b: Backend): SyncMeta {
  return parseJSON<SyncMeta>(b.get(SYNC_META_KEY)) || { v: SYNC_VERSION, localAt: {} }
}

export function writeSyncMeta(b: Backend, meta: SyncMeta) {
  b.set(SYNC_META_KEY, JSON.stringify(meta))
}

/** The account whose data is on this device, also when its first sync broke off halfway. */
export const ownerHere = (b: Backend) => {
  const m = readSyncMeta(b)
  return m.owner || m.uid || ''
}

/** Record when a local dp-* key changed so three-way conflict tie-breaking uses real edit timestamps. */
export function touchLocalKey(b: Backend, key: string, at = Date.now()) {
  const meta = readSyncMeta(b)
  const mono = Math.max(at, (meta.clockFloor || 0) + 1)
  meta.localAt = meta.localAt || {}
  meta.localAt[key] = mono
  meta.clockFloor = mono
  writeSyncMeta(b, meta)
}

function listLocalDayDates(b: Backend): string[] {
  return b
    .keys()
    .filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    .map(k => k.slice(3))
    .sort()
}

/** True when this device has never synced and has no real user data yet (an empty phone). */
export function isFreshDevice(b: Backend, events: DayEvent[], base: SyncBase | null): boolean {
  if (base) return false
  if (events.length > 0) return false
  for (const date of listLocalDayDates(b)) {
    const d = parseJSON<Day>(b.get('dp-' + date))
    if (!isBlankDay(d)) return false
  }
  const draft = parseJSON<Day>(b.get('dp-draft'))
  if (!isBlankDay(draft)) return false
  const set = parseJSON<Settings>(b.get('dp-settings'))
  if (set) {
    if (set.mods?.some(m => !m.builtin)) return false
    if (set.plans?.length || set.groups?.length || set.lib?.length || set.day?.length) return false
  }
  return true
}

/** Build a complete local JSON backup snapshot before the first sync touches anything. */
export function buildPreSyncBackup(b: Backend, events: DayEvent[], at: number): string {
  const data: Record<string, unknown> = {}
  for (const k of b.keys().sort()) {
    if (!k.startsWith('dp-') || k.startsWith('dp-sync-')) continue
    const raw = b.get(k)
    if (raw === null) continue
    try {
      data[k] = JSON.parse(raw)
    } catch {
      data[k] = raw
    }
  }
  return JSON.stringify(
    {
      donebySyncBackup: SYNC_VERSION,
      createdAt: at,
      keys: data,
      events,
    },
    null,
    2,
  )
}

function checkVersion(snap: CloudSnapshot): number | null {
  const docs: (CloudDoc | null | undefined)[] = [
    snap.meta,
    ...Object.values(snap.state),
    ...Object.values(snap.days),
    ...Object.values(snap.events),
  ]
  for (const d of docs) {
    if (d && typeof d.v === 'number' && d.v > SYNC_VERSION) return d.v
  }
  return null
}

/** Every saved day knows its date; an older copy may lack it. */
const dated = (d: Day | null, date: string): Day | null => (d && !d.date ? { ...d, date } : d)

/** Run one full sync pass between `device` and `cloud` for user `uid`. */
export async function syncOnce(
  uid: string,
  device: SyncDevice,
  cloud: SyncCloud,
  opts: SyncOptions = {},
): Promise<SyncResult> {
  const now = device.now ? device.now() : Date.now()
  const b = device.backend
  const meta = readSyncMeta(b)
  // What is here belongs to somebody else: it never goes into this account (features/sync/aside.ts puts it aside first)
  if ((meta.owner || meta.uid || uid) !== uid)
    return {
      ok: false,
      pulled: 0,
      pushed: 0,
      changedLocal: false,
      eventsAdded: 0,
      backedUp: false,
      code: 'other-account',
      error: 'This device holds the data of another account.',
    }
  const base = readBase(b)
  let localEvents = await device.listEvents()
  const fresh = isFreshDevice(b, localEvents, base)

  // 1. Make a local backup before the very first sync on this device
  let backedUp = false
  if (!meta.backedUpAt) {
    const snapJson = buildPreSyncBackup(b, localEvents, now)
    await device.savePreSyncBackup(snapJson)
    meta.backedUpAt = now
    writeSyncMeta(b, meta)
    backedUp = true
  }

  // 2. Pull current cloud snapshot
  let remote: CloudSnapshot
  try {
    remote = await cloud.pullAll(uid)
  } catch (err) {
    return {
      ok: false,
      pulled: 0,
      pushed: 0,
      changedLocal: false,
      eventsAdded: 0,
      backedUp,
      code: 'cloud-error',
      error: err instanceof Error ? err.message : String(err),
    }
  }

  // 3. Refuse to overwrite if cloud contains a newer schema version
  const newerV = checkVersion(remote)
  if (newerV !== null) {
    return {
      ok: false,
      pulled: 0,
      pushed: 0,
      changedLocal: false,
      eventsAdded: 0,
      backedUp,
      code: 'version-too-new',
      error: `Cloud data uses a newer format (v${newerV}). Update doneby before syncing.`,
    }
  }

  // Advance monotonic clock past any timestamp seen in cloud so a slower device clock never loses newer edits or erases.
  const allRemoteDocs: (CloudDoc | null | undefined)[] = [
    remote.meta,
    ...Object.values(remote.state),
    ...Object.values(remote.days),
    ...Object.values(remote.events),
  ]
  const maxRemoteTs = Math.max(
    meta.clockFloor || 0,
    ...allRemoteDocs.map(d =>
      d && typeof d.updatedAt === 'number' && isFinite(d.updatedAt) ? d.updatedAt : 0,
    ),
  )
  const syncClock = Math.max(now, maxRemoteTs + 1)

  let pulled = 0
  let pushed = 0
  let changedLocal = false

  const localTs = (key: string) =>
    readSyncMeta(b).localAt?.[key] ?? meta.localAt?.[key] ?? meta.lastSyncAt ?? (fresh ? 0 : now)
  const midSyncDirty = new Set<string>()
  const safeSetLocal = (key: string, beforeRaw: string | null, nextJson: string): boolean => {
    if (b.get(key) !== beforeRaw) {
      midSyncDirty.add(key)
      return false
    }
    b.set(key, nextJson)
    return true
  }
  const safeRemoveLocal = (key: string, beforeRaw: string | null): boolean => {
    if (b.get(key) !== beforeRaw) {
      midSyncDirty.add(key)
      return false
    }
    b.remove(key)
    return true
  }
  const mkMeta = (key: string, remoteDoc: CloudDoc | undefined): MergeMeta => ({
    localAt: localTs(key),
    remoteAt: remoteDoc?.updatedAt ?? 0,
    localDev: device.deviceId,
    remoteDev: remoteDoc?.updatedBy ?? '',
  })

  const nextBase: SyncBase = base
    ? (JSON.parse(JSON.stringify(base)) as SyncBase)
    : {
        v: SYNC_VERSION,
        days: {},
        settings: null,
        draft: null,
        timer: null,
        rest: null,
        pomo: null,
        eventsCount: {},
      }
  const commitBase = () => writeBase(b, nextBase)

  // 3b. What was deleted, here or on another device. The marks go out first: if the rest fails, they still hold.
  const joining = meta.uid !== uid
  const hereMarks = joining ? null : parseJSON<Marks>(b.get(DELETED_KEY)),
    cloudMarks = parseJSON<Marks>(remote.state.deleted?.json)
  const marks = mergeMarks(hereMarks, cloudMarks)
  const joinPolicy = opts.onJoinErased ?? 'keep'
  if (joining && !fresh && marks.all && joinPolicy === 'ask') {
    return {
      ok: false,
      pulled: 0,
      pushed: 0,
      changedLocal: false,
      eventsAdded: 0,
      backedUp,
      code: 'join-after-erase',
      error:
        'This account was erased on another device. Choose whether to clear or keep data on this device.',
    }
  }
  meta.owner = uid
  writeSyncMeta(b, { ...readSyncMeta(b), owner: uid })
  if (!deepEqual(marks, mergeMarks(cloudMarks))) {
    await cloud.putState(uid, 'deleted', {
      v: SYNC_VERSION,
      updatedAt: syncClock,
      updatedBy: device.deviceId,
      json: JSON.stringify(marks),
    })
    pushed++
  }
  if (joining && !fresh && Object.keys(marks).length && !(marks.all && joinPolicy === 'clear')) {
    // this device was never part of the account: what is on it was not deleted by anyone
    const days = listLocalDayDates(b).flatMap(d => parseJSON<Day>(b.get('dp-' + d)) || [])
    const mine = keepAnyway(
      marks,
      {
        days,
        events: localEvents,
        settings: parseJSON<Settings>(b.get('dp-settings')),
        draft: parseJSON<Day>(b.get('dp-draft')),
      },
      now,
    )
    for (const [i, d] of mine.days.entries()) b.set('dp-' + (days[i].date || d.date), JSON.stringify(d))
    if (mine.settings) b.set('dp-settings', JSON.stringify(mine.settings))
    if (mine.draft) b.set('dp-draft', JSON.stringify(mine.draft))
    await device.rewriteEvents?.([], mine.events)
    localEvents = mine.events
    changedLocal = true
  }
  // read again: something may have been deleted while the cloud was answering
  const newest = mergeMarks(marks, joining ? null : parseJSON<Marks>(b.get(DELETED_KEY)))
  if (Object.keys(newest).length || b.get(DELETED_KEY)) b.set(DELETED_KEY, JSON.stringify(newest))
  if (marks.all && marks.all > (hereMarks?.all || 0)) {
    // Another device ran "Erase everything and start over": clear local unlock/hint toggles too.
    b.remove('dp-xp-unlock')
    b.remove('dp-swipe-hint-seen')
  }
  const cloudDay = (date: string): Day | null => parseJSON<Day>(remote.days[date]?.json)
  const cloudEvents = (date: string): DayEvent[] => parseJSON<DayEvent[]>(remote.events[date]?.json) || []
  const clean = cleaner(marks, {
    days: [
      ...listLocalDayDates(b).map(d => dated(parseJSON<Day>(b.get('dp-' + d)), d)),
      ...Object.keys(remote.days).map(d => dated(cloudDay(d), d)),
    ],
    events: localEvents.concat(Object.keys(remote.events).flatMap(cloudEvents)),
  })
  if (!clean.idle) {
    const kept = clean.events(localEvents),
      ids = new Set(kept.map(e => e.id)),
      was = new Set(localEvents)
    const gone = localEvents.filter(e => !ids.has(e.id)).map(e => e.id),
      changed = kept.filter(e => !was.has(e))
    if (gone.length || changed.length) {
      await device.rewriteEvents?.(gone, changed)
      pulled += gone.length + changed.length
      changedLocal = true
      localEvents = kept
    }
  }

  // 4. Sync days (one cloud document per day, stored as JSON, three-way merge per task)
  const allDates = new Set<string>([
    ...listLocalDayDates(b),
    ...Object.keys(remote.days),
    ...Object.keys(base?.days || {}),
  ])

  for (const date of [...allDates].sort()) {
    const storageKey = 'dp-' + date
    const rawLocal = b.get(storageKey)
    const localDay = dated(parseJSON<Day>(rawLocal), date)
    const remoteDoc = remote.days[date]
    const remoteDay = dated(cloudDay(date), date)
    const baseDay = clean.day(base?.days[date] ?? null)

    // Skip completely empty/non-existent days on both sides
    if (!localDay && !remoteDay) continue

    const merged = mergeDay3Way(
      baseDay,
      clean.day(localDay),
      clean.day(remoteDay),
      mkMeta(storageKey, remoteDoc),
    )

    if (merged) {
      const mergedJson = JSON.stringify(merged)
      if (!remoteDoc || !deepEqual(remoteDay, merged)) {
        await cloud.putDay(uid, date, {
          v: SYNC_VERSION,
          date,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json: mergedJson,
        })
        pushed++
      }
      if (!deepEqual(localDay, merged)) {
        if (safeSetLocal(storageKey, rawLocal, mergedJson)) {
          pulled++
          changedLocal = true
        }
      } else if (b.get(storageKey) !== rawLocal) {
        midSyncDirty.add(storageKey)
      }
      if (midSyncDirty.has(storageKey)) {
        if (baseDay) nextBase.days[date] = baseDay
        else delete nextBase.days[date]
      } else {
        nextBase.days[date] = merged
        commitBase()
      }
    } else {
      // Deletion propagated
      if (remoteDoc && remoteDoc.json !== null) {
        await cloud.putDay(uid, date, {
          v: SYNC_VERSION,
          date,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json: null,
        })
        pushed++
      }
      if (localDay) {
        if (safeRemoveLocal(storageKey, rawLocal)) {
          pulled++
          changedLocal = true
        }
      }
      if (!midSyncDirty.has(storageKey)) {
        delete nextBase.days[date]
        commitBase()
      }
    }
  }

  // 5. Sync settings (includes activities/mods, lib, saved plans, groups, cafés, tags)
  {
    const rawLocalSet = b.get('dp-settings')
    const localSet = parseJSON<Settings>(rawLocalSet)
    const remoteDoc = remote.state.settings
    const remoteSet = remoteDoc ? parseJSON<Settings>(remoteDoc.json) : null
    const mergedSet = mergeSettings3Way(
      clean.settings(base?.settings ?? null),
      clean.settings(localSet),
      clean.settings(remoteSet),
      mkMeta('dp-settings', remoteDoc),
      fresh,
    )
    if (mergedSet) {
      const json = JSON.stringify(mergedSet)
      if (!remoteDoc || !deepEqual(remoteSet, mergedSet)) {
        await cloud.putState(uid, 'settings', {
          v: SYNC_VERSION,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json,
        })
        pushed++
      }
      if (!deepEqual(localSet, mergedSet)) {
        if (safeSetLocal('dp-settings', rawLocalSet, json)) {
          pulled++
          changedLocal = true
        }
      } else if (b.get('dp-settings') !== rawLocalSet) {
        midSyncDirty.add('dp-settings')
      }
      nextBase.settings = midSyncDirty.has('dp-settings') ? clean.settings(base?.settings ?? null) : mergedSet
      if (!midSyncDirty.has('dp-settings')) commitBase()
    } else if (localSet || remoteSet) {
      // everything was deleted, and nothing new was set anywhere yet
      await cloud.putState(uid, 'settings', {
        v: SYNC_VERSION,
        updatedAt: syncClock,
        updatedBy: device.deviceId,
        json: null,
      })
      pushed++
      if (localSet && safeRemoveLocal('dp-settings', rawLocalSet)) changedLocal = true
      if (!midSyncDirty.has('dp-settings')) {
        nextBase.settings = null
        commitBase()
      }
    }
  }

  // 6. Sync draft plan (dp-draft)
  {
    const rawLocalDraft = b.get('dp-draft')
    const localDraft = parseJSON<Day>(rawLocalDraft)
    const remoteDoc = remote.state.draft
    const remoteDraft = remoteDoc ? parseJSON<Day>(remoteDoc.json) : null
    const mergedDraft = mergeDay3Way(
      clean.draft(base?.draft ?? null),
      clean.draft(localDraft),
      clean.draft(remoteDraft),
      mkMeta('dp-draft', remoteDoc),
    )
    nextBase.draft = mergedDraft
    if (mergedDraft) {
      const json = JSON.stringify(mergedDraft)
      if (!remoteDoc || !deepEqual(remoteDraft, mergedDraft)) {
        await cloud.putState(uid, 'draft', {
          v: SYNC_VERSION,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json,
        })
        pushed++
      }
      if (!deepEqual(localDraft, mergedDraft)) {
        if (safeSetLocal('dp-draft', rawLocalDraft, json)) {
          pulled++
          changedLocal = true
        }
      } else if (b.get('dp-draft') !== rawLocalDraft) {
        midSyncDirty.add('dp-draft')
      }
      if (midSyncDirty.has('dp-draft')) nextBase.draft = clean.draft(base?.draft ?? null)
      else commitBase()
    } else {
      if (remoteDoc && remoteDoc.json !== null) {
        await cloud.putState(uid, 'draft', {
          v: SYNC_VERSION,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json: null,
        })
        pushed++
      }
      if (localDraft && safeRemoveLocal('dp-draft', rawLocalDraft)) {
        pulled++
        changedLocal = true
      }
      if (!midSyncDirty.has('dp-draft')) commitBase()
    }
  }

  // 7. Sync live states (dp-timer, dp-rest, dp-pomo)
  for (const { storage, state } of LIVE_STATE_KEYS) {
    const rawLocalVal = b.get(storage)
    const localVal = parseJSON<unknown>(rawLocalVal)
    const remoteDoc = remote.state[state]
    const remoteVal = remoteDoc ? parseJSON<unknown>(remoteDoc.json) : null
    const baseVal = base ? base[state] : null
    const mergedVal = mergeLive3Way(
      clean.live(baseVal),
      clean.live(localVal, localTs(storage)),
      clean.live(remoteVal, remoteDoc?.updatedAt),
      mkMeta(storage, remoteDoc),
      fresh,
    )
    nextBase[state] = mergedVal
    if (mergedVal !== null) {
      const json = JSON.stringify(mergedVal)
      if (!remoteDoc || !deepEqual(remoteVal, mergedVal)) {
        await cloud.putState(uid, state, {
          v: SYNC_VERSION,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json,
        })
        pushed++
      }
      if (!deepEqual(localVal, mergedVal)) {
        if (safeSetLocal(storage, rawLocalVal, json)) {
          pulled++
          changedLocal = true
        }
      } else if (b.get(storage) !== rawLocalVal) {
        midSyncDirty.add(storage)
      }
      if (midSyncDirty.has(storage)) nextBase[state] = clean.live(baseVal)
      else commitBase()
    } else {
      if (remoteDoc && remoteDoc.json !== null) {
        await cloud.putState(uid, state, {
          v: SYNC_VERSION,
          updatedAt: syncClock,
          updatedBy: device.deviceId,
          json: null,
        })
        pushed++
      }
      if (localVal !== null && safeRemoveLocal(storage, rawLocalVal)) {
        pulled++
        changedLocal = true
      }
      if (!midSyncDirty.has(storage)) commitBase()
    }
  }

  // 8. Sync event history (merge by event id, one cloud document per day)
  const localByDate = new Map<string, DayEvent[]>()
  for (const e of localEvents) {
    const arr = localByDate.get(e.date) || []
    arr.push(e)
    localByDate.set(e.date, arr)
  }
  const eventDates = new Set<string>([...localByDate.keys(), ...Object.keys(remote.events)])
  const newForLocal: DayEvent[] = []

  for (const date of [...eventDates].sort()) {
    const loc = localByDate.get(date) || []
    const remoteDoc = remote.events[date]
    const all = cloudEvents(date),
      rem = clean.events(all)
    const merged = mergeEventLists(loc, rem)
    nextBase.eventsCount[date] = merged.length

    const locIds = new Set(loc.map(e => e.id))
    for (const e of merged) if (!locIds.has(e.id)) newForLocal.push(e)

    const remIds = new Set(rem.map(e => e.id))
    const needsPush =
      rem !== all || (merged.length > 0 && (!remoteDoc || merged.some(e => !remIds.has(e.id))))
    if (needsPush) {
      await cloud.putEvents(uid, date, {
        v: SYNC_VERSION,
        date,
        updatedAt: syncClock,
        updatedBy: device.deviceId,
        json: JSON.stringify(merged),
      })
      pushed++
    }
  }

  let eventsAdded = 0
  if (newForLocal.length) {
    eventsAdded = await device.mergeEvents(newForLocal)
    if (eventsAdded > 0) {
      pulled += eventsAdded
      changedLocal = true
    }
  }

  // 9. Ensure meta doc carries the version number under users/{uid}/state/meta
  if (!remote.meta || pushed > 0) {
    await cloud.putState(uid, 'meta', {
      v: SYNC_VERSION,
      updatedAt: syncClock,
      updatedBy: device.deviceId,
      json: JSON.stringify({ schemaVersion: SYNC_VERSION }),
    })
  }

  // 10. Save updated local base and sync metadata, preserving any edits made mid-sync
  writeBase(b, nextBase)
  const latestMeta = readSyncMeta(b)
  const keptLocalAt: Record<string, number> = {}
  for (const [k, t] of Object.entries(latestMeta.localAt || {})) {
    if (t > Math.max(now, meta.clockFloor || 0) || midSyncDirty.has(k)) keptLocalAt[k] = t
  }
  meta.uid = uid
  meta.lastSyncAt = syncClock
  meta.clockFloor = Math.max(latestMeta.clockFloor || 0, syncClock)
  meta.localAt = keptLocalAt
  writeSyncMeta(b, meta)

  return {
    ok: true,
    pulled,
    pushed,
    changedLocal,
    eventsAdded,
    backedUp,
  }
}
