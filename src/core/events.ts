// The history record: a permanent, append-only list of what happened (docs/DATA.md). Kept in IndexedDB, because
// localStorage is too small for years of it and hides a full disk. The app never edits or deletes an event: a fix is a new
// `corrected` event (only the person can delete, in My data: rewriteEvents), and every total is worked out from the list (sessionsFrom), never stored as the only copy.
// Only type imports, so `node --test` can run this file as it is.
import type { Value } from './format'
import type { Linked, NameRef } from './types'

export type EventType =
  | 'planned'
  | 'changed'
  | 'started'
  | 'paused'
  | 'resumed'
  | 'finished'
  | 'skipped'
  | 'moved'
  | 'reopened'
  | 'corrected'
  | 'coffee'
  // how long it was, as the person said it: `minutes`, null when they don't know; never part of measured time
  | 'reported'
  // a value of an optional tracker (core/trackers.ts): `activity` is tracker:<id>, `value` a number or yes/no, `unit`;
  // `takes` instead of a value takes back the entry with that id
  | 'tracked'
  // what a stretch of the day was like (core/states.ts): `state` its id, `start` and `end` (UTC ms) unless it was the
  // whole day; `takes` takes it back
  | 'state'

export interface DayEvent {
  id: string
  v: number
  /** when it happened, UTC ms */
  at: number
  /** minutes ahead of UTC at the time (UTC+1 is 60) */
  tz: number
  /** the doneby day it belongs to, YYYY-MM-DD (a night past midnight still belongs to the day before) */
  date: string
  device: string
  /** one of EventType; types from a newer version are kept as they are */
  type: EventType | (string & {})
  itemId?: string
  /** the stable activity id (`module` in the file format) */
  activity?: string
  name?: string
  data?: EventData
}
/** Extra facts. Anything unknown here is kept. */
export interface EventData {
  /** minutes planned for this stretch (one set of a task with sets) */
  planned?: number
  /** minutes of planned break before it */
  brk?: number
  set?: number
  sets?: number
  kind?: string
  block?: string
  parent?: string
  tag?: string
  /** the tag's lasting id (core/tags.ts) */
  tagId?: string
  /** put back after a deletion, UTC ms (core/deleted.ts) */
  since?: number
  details?: Record<string, Value>
  /**
   * Who was there, where, and what went with it (core/details.ts). `with` is always there on `planned` and `finished`,
   * empty for nobody: a task whose events don't have it is from before this was written down.
   */
  with?: NameRef[]
  place?: NameRef | null
  linked?: Linked
  trust?: Trust
  /** corrected: the real minutes, or the real start and end (UTC ms) */
  minutes?: number
  start?: number
  end?: number
  [key: string]: unknown
}
export type Trust = 'sure' | 'unsure' | 'outlier'

/** What addEvent needs; it fills in the rest. */
export type NewEvent = Pick<DayEvent, 'type' | 'date'> & Partial<DayEvent>

/** One stretch of real time: from pressing play to a pause, a finished set or the end. */
export interface Session {
  date: string
  itemId: string
  start: number
  end: number
  minutes: number
  /** planned minutes; only on the first stretch of a task or set, so they can be added up */
  planned?: number
  /** planned break right before it, minutes */
  brk?: number
  activity?: string
  name?: string
  details?: Record<string, Value>
  with?: NameRef[]
  place?: NameRef | null
  linked?: Linked
  tag?: string
  tagId?: string
  kind?: string
  block?: string
  parent?: string
  /** which set (from 0), for a task with sets */
  set?: number
  /** how the task stands now */
  status: 'done' | 'skipped' | 'open' | 'running'
  trust: Trust
  /** the time includes other things done along the way */
  extras?: boolean
}

// ---- keeping them ----
const DB = 'doneby',
  STORE = 'events'
const all = new Map<string, DayEvent>()
let sorted: DayEvent[] | null = null
const listeners = new Set<(e: DayEvent) => void>()
let failed: (why: string) => void = () => {}
/** Where to say that the history could not be saved. */
export const onEventError = (fn: (why: string) => void) => {
  failed = fn
}

const openDb = (): Promise<IDBDatabase> =>
  new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => {
      const s = r.result.createObjectStore(STORE, { keyPath: 'id' })
      s.createIndex('date', 'date')
    }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
    r.onblocked = () => no(new Error('blocked'))
  })
const hasDb = typeof indexedDB !== 'undefined'
const db = hasDb ? openDb() : null
db?.catch(() => {}) // reported by whoever uses it

let inMemory = false
/** Is the saved history in memory already (or never coming)? */
export const eventsIn = () => inMemory || !db
/** Settles once the saved history is in memory. False when it could not be read. */
export const eventsReady: Promise<boolean> = (async () => {
  if (!db) return false
  try {
    const d = await db
    const rows = await new Promise<DayEvent[]>((ok, no) => {
      const r = d.transaction(STORE).objectStore(STORE).getAll()
      r.onsuccess = () => ok(r.result as DayEvent[])
      r.onerror = () => no(r.error)
    })
    for (const e of rows) if (!all.has(e.id)) all.set(e.id, e)
    sorted = null
    return true
  } catch (err) {
    setTimeout(() => failed(String(err)), 0)
    return false
  }
})()

void eventsReady.then(() => (inMemory = true))

let writing: Promise<boolean> = Promise.resolve(true)
function store(list: DayEvent[], gone: string[] = []) {
  if (!db || !(list.length + gone.length)) return
  writing = Promise.all([
    writing,
    (async () => {
      try {
        const d = await db
        await new Promise<void>((ok, no) => {
          const t = d.transaction(STORE, 'readwrite')
          for (const id of gone) t.objectStore(STORE).delete(id)
          for (const e of list) t.objectStore(STORE).put(e)
          t.oncomplete = () => ok()
          t.onerror = t.onabort = () => no(t.error)
        })
        return true
      } catch (err) {
        failed(String(err))
        return false
      }
    })(),
  ]).then(([, ok]) => ok)
}
/** Settles once everything so far is on the disk (before a reload). False when the last save failed. */
export const eventsSaved = () => writing

// other tabs of the app keep their list up to date
const tabs = hasDb && typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('doneby-events') : null
if (tabs)
  tabs.onmessage = m => {
    if (Array.isArray(m.data)) return void take(m.data as DayEvent[])
    const { gone, changed } = m.data as { gone: string[]; changed: DayEvent[] }
    swap(gone, changed, true)
  }

const order = (a: DayEvent, b: DayEvent) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
function take(list: DayEvent[]) {
  const fresh = list.filter(e => isEvent(e) && !all.has(e.id))
  const once = new Map(fresh.map(e => [e.id, e]))
  for (const e of once.values()) all.set(e.id, e)
  if (once.size) sorted = null
  for (const e of once.values()) for (const fn of listeners) fn(e)
  return [...once.values()]
}
const erased = new Set<(elsewhere: boolean) => void>()
/** Hear when the person deleted something here, or in another tab (`elsewhere`). */
export function onErased(fn: (elsewhere: boolean) => void) {
  erased.add(fn)
  return () => {
    erased.delete(fn)
  }
}
function swap(gone: string[], changed: DayEvent[], elsewhere = false) {
  for (const id of gone) all.delete(id)
  for (const e of changed) all.set(e.id, e)
  sorted = null
  for (const fn of erased) fn(elsewhere)
}
/**
 * What the person deleted: takes events out for good, or replaces them by the same event without the deleted part.
 * Only for My data and for another device's deletions (core/erase.ts). Nothing else may change what happened.
 */
export function rewriteEvents(gone: string[], changed: DayEvent[] = []) {
  swap(gone, changed)
  tabs?.postMessage({ gone, changed })
  store(changed, gone)
}
/** A logged value or a state says nothing about how a day's tasks were recorded. */
export const aboutTasks = (e: DayEvent) => e.type !== 'tracked' && e.type !== 'state'
const isEvent = (e: unknown): e is DayEvent => {
  const x = e as DayEvent
  return (
    !!x &&
    typeof x === 'object' &&
    typeof x.id === 'string' &&
    !!x.id &&
    typeof x.at === 'number' &&
    isFinite(x.at) &&
    typeof x.type === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(x.date)
  )
}

let device = ''
/** A random name for this browser. It says nothing about the person or the machine. */
export function deviceId() {
  if (device) return device
  try {
    device = localStorage.getItem('dp-device') || ''
    if (!device) localStorage.setItem('dp-device', (device = 'd' + Math.random().toString(36).slice(2, 10)))
  } catch {
    device = device || 'd' + Math.random().toString(36).slice(2, 10)
  }
  return device
}

let seq = 0
/** Ids sort in the order they were made, so two events in the same millisecond keep their order. */
const newId = () =>
  Date.now().toString(36).padStart(9, '0') +
  (seq++ % 46656).toString(36).padStart(3, '0') +
  Math.random().toString(36).slice(2, 10).padEnd(8, '0')

/** Write down that something happened. In memory at once, on the disk right after. */
export function addEvent(e: NewEvent): DayEvent {
  const at = e.at ?? Date.now()
  const full: DayEvent = JSON.parse(
    JSON.stringify({
      ...e,
      id: e.id || newId(),
      v: 1,
      at,
      tz: e.tz ?? -new Date(at).getTimezoneOffset(),
      device: e.device || deviceId(),
    }),
  )
  if (all.has(full.id)) return all.get(full.id)!
  take([full])
  store([full])
  tabs?.postMessage([full])
  return full
}

/** The events of the days from..to (YYYY-MM-DD, both included), oldest first, as far as they are loaded. */
export function eventsNow(from?: string, to?: string): DayEvent[] {
  sorted ||= [...all.values()].sort(order)
  return from || to ? sorted.filter(e => (!from || e.date >= from) && (!to || e.date <= to)) : sorted.slice()
}
/** The same, once the saved history is loaded. */
export async function listEvents(from?: string, to?: string): Promise<DayEvent[]> {
  await eventsReady
  return eventsNow(from, to)
}
/** Add events from a backup or another device. The same id is the same event. Returns how many were new here. */
export function mergeEvents(list: unknown): number {
  const fresh = take(Array.isArray(list) ? (list as DayEvent[]) : [])
  store(fresh)
  if (fresh.length) tabs?.postMessage(fresh)
  return fresh.length
}
/** Hear about every event that is added. Returns a function that stops it. */
export function onEvent(fn: (e: DayEvent) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

// ---- reading them ----
/** Shorter than this was a slip of the finger, not a time (minutes). */
export const MIN_REAL = 0.5
const MIN = 60000
const round = (m: number) => Math.round(m * 10) / 10

/**
 * One row per stretch of real time, oldest first. With `now`, the stretch that is still running is a row too.
 * A task ticked off without play has no row: nobody knows how long it took.
 */
export function sessionsFrom(events: DayEvent[], now?: number): Session[] {
  interface Task {
    rows: Session[]
    status: Session['status']
    trust?: Trust
    confirmed?: boolean
    info: Partial<Session>
    order: number
  }
  const tasks = new Map<string, Task>()
  let open: { task: Task; row: Session } | null = null
  let n = 0
  const close = (at: number, trust?: Trust) => {
    if (!open) return
    const { row, task } = open
    open = null
    row.end = Math.max(row.start, at)
    row.minutes = round((row.end - row.start) / MIN)
    if (trust) row.trust = trust
    if (row.end > row.start) task.rows.push(row)
  }
  for (const e of events.slice().sort(order)) {
    if (!e.itemId) continue
    const key = e.date + '|' + e.itemId
    let t = tasks.get(key)
    if (!t) tasks.set(key, (t = { rows: [], status: 'open', info: {}, order: n++ }))
    const d = e.data || {}
    const info = t.info
    if (e.activity) info.activity = e.activity
    if (e.name) info.name = e.name
    for (const k of ['kind', 'block', 'parent', 'tag', 'tagId'] as const)
      if (k in d) info[k] = (d[k] as string) || undefined
    if ('details' in d) info.details = d.details
    if ('with' in d) info.with = d.with
    if ('place' in d) info.place = d.place
    if ('linked' in d) info.linked = d.linked
    const mine = (open as { task: Task } | null)?.task === t
    if (e.type === 'started' || e.type === 'resumed') {
      // something else was still going: when it really stopped isn't known
      close(e.at, mine ? undefined : 'unsure')
      const row: Session = {
        date: e.date,
        itemId: e.itemId,
        start: e.at,
        end: e.at,
        minutes: 0,
        status: 'open',
        trust: 'sure',
      }
      if (e.type === 'started') {
        // started over: its plan counts once
        const again = t.rows.some(r => r.planned !== undefined && r.set === d.set)
        if (typeof d.planned === 'number' && !again) row.planned = d.planned
        if (typeof d.brk === 'number') row.brk = d.brk
      }
      if (typeof d.set === 'number') row.set = d.set
      open = { task: t, row }
      t.status = 'open'
    } else if (e.type === 'paused') {
      if (mine) close(e.at)
    } else if (e.type === 'finished' || e.type === 'skipped') {
      if (mine) close(e.at)
      t.status = e.type === 'finished' ? 'done' : 'skipped'
      t.trust = d.trust
      t.order = n++
    } else if (e.type === 'reopened') {
      t.status = 'open'
      t.trust = undefined
      t.confirmed = false
    } else if (e.type === 'corrected') correct(t, e, d)
  }
  if (now !== undefined && open) {
    const o = open as { task: Task; row: Session }
    close(now)
    if (o.row.end > o.row.start) o.task.status = 'running'
  }
  // how far each time can be trusted, compared with what this activity took before
  const usual = new Map<string, number[]>()
  const out: Session[] = []
  for (const t of [...tasks.values()].sort((a, b) => a.order - b.order)) {
    if (!t.rows.length) continue
    const total = t.rows.reduce((s, r) => s + r.minutes, 0)
    const who = t.info.activity || t.info.name || ''
    const past = usual.get(who) || []
    let trust = t.trust
    if (!t.confirmed && trust !== 'unsure') {
      const plan = t.rows.reduce((s, r) => s + (r.planned || 0), 0)
      const norm = past.length ? past.reduce((a, b) => a + b, 0) / past.length : Math.max(60, plan)
      if (total > 3 * norm) trust = 'outlier'
    }
    if (total < MIN_REAL) trust = 'unsure'
    for (const r of t.rows) {
      Object.assign(r, t.info)
      r.status = t.status
      if (trust) r.trust = trust
      out.push(r)
    }
    if (t.status === 'done' && !t.info.extras && t.rows.every(r => r.trust === 'sure'))
      usual.set(who, past.concat(total).slice(-5))
  }
  return out.sort((a, b) => a.start - b.start)

  function correct(t: Task, e: DayEvent, d: EventData) {
    if (d.trust) t.trust = d.trust
    if (d.trust === 'sure') t.confirmed = true
    if (d.extras !== undefined) t.info.extras = !!d.extras
    const start = d.start,
      end = d.end
    if (typeof start === 'number' && typeof end === 'number' && end > start) {
      // the person said when it was
      const first = t.rows[0]
      t.rows = [
        {
          date: e.date,
          itemId: e.itemId!,
          planned: typeof d.planned === 'number' ? d.planned : first?.planned,
          brk: first?.brk,
          start,
          end,
          minutes: round((end - start) / MIN),
          status: 'open',
          trust: 'sure',
        },
      ]
      t.trust = d.trust || 'sure'
      t.confirmed = true
    } else if (typeof d.minutes === 'number' && d.minutes >= 0 && t.rows.length) {
      let left = d.minutes
      const keep: Session[] = []
      for (const [i, r] of t.rows.entries()) {
        const m = i === t.rows.length - 1 ? left : Math.min(left, r.minutes)
        if (m <= 0) break
        keep.push({ ...r, minutes: round(m), end: r.start + m * MIN })
        left -= m
      }
      t.rows = keep
    }
  }
}

/** The time between the stretches of a day: planned breaks, and the rest ("sidetracked"). Minutes. */
export function gapsOf(rows: Session[]): { breaks: number; sidetracked: number } {
  let breaks = 0,
    sidetracked = 0
  const list = rows.slice().sort((a, b) => a.start - b.start)
  let end = list[0]?.end ?? 0
  for (const r of list.slice(1)) {
    const gap = (r.start - end) / MIN
    if (gap > 0) {
      const b = Math.min(gap, r.brk || 0)
      breaks += b
      sidetracked += gap - b
    }
    end = Math.max(end, r.end)
  }
  return { breaks: Math.round(breaks), sidetracked: Math.round(sidetracked) }
}
