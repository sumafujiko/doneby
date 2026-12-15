// Where data is kept. Every read and write of saved data goes through here, so the app can run on
// different backends without the rest of the code knowing:
//  - the browser (localStorage), today's default
//  - the Windows app (files in Documents\doneby\), later, via setBackend()
//  - the Claude artifact, which also mirrors to its synced db (see save() and the db listener in app.js)
// Keys never change: dp-YYYY-MM-DD (a day), dp-settings, dp-timer.
import type { RestState } from './play'
import type { Day, Settings, Timer } from './types'
import { S } from './state'
import { D, LIVE_DATE, draftDate, setViewedDay, viewDate } from './plan'
import { rebaseDay } from './draft'
import { CAFES } from './content'
import { hm } from './time'

/** A synchronous key/value backend holding JSON strings. */
export interface Backend {
  get(key: string): string | null
  set(key: string, v: string): void
  remove(key: string): void
  keys(): string[]
}

export const browserBackend: Backend = {
  get: k => {
    try {
      return localStorage.getItem(k)
    } catch (e) {
      return null
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(k, v)
    } catch (e) {
      /* storage full or blocked */
    }
  },
  remove: k => {
    try {
      localStorage.removeItem(k)
    } catch (e) {
      /* blocked */
    }
  },
  keys: () => {
    try {
      return Object.keys(localStorage)
    } catch (e) {
      return []
    }
  },
}
let backend: Backend = browserBackend
export const setBackend = (b: Backend) => {
  backend = b
}

export const dayKey = (date: string) => 'dp-' + date
const SETTINGS = 'dp-settings',
  TIMER = 'dp-timer',
  REST = 'dp-rest',
  DRAFT = 'dp-draft'

const read = <T>(key: string): T | null => {
  try {
    const s = backend.get(key)
    return s ? (JSON.parse(s) as T) : null
  } catch (e) {
    return null
  }
}

/** Load the saved draft plan into S.draft, its times moved onto draftDate(). */
export function loadDraft() {
  const d = read<Day>(DRAFT)
  S.draft = d && Array.isArray(d.items) ? rebaseDay(d, draftDate()) : null
}
/** Throw the draft plan away (Edit mode starts blank again). */
export function clearDraft() {
  backend.remove(DRAFT)
  S.draft = null
}

/** A saved day, or null. */
export const loadDay = (date: string) => read<Day>(dayKey(date))
/** Every day saved on this device, oldest first. */
export const listDays = () =>
  backend
    .keys()
    .filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()
    .map(k => read<Day>(k))
    .filter((d): d is Day => !!d && Array.isArray(d.items))
/** The oldest day saved on this device (YYYY-MM-DD), or null: how far back the spine can scroll. */
export const firstDayDate = (): string | null =>
  backend
    .keys()
    .filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()[0]
    ?.slice(3) ?? null
export const writeDay = (date: string, day: Day) => {
  if (S.onboardingReplay) return
  backend.set(dayKey(date), JSON.stringify(day))
}
export const writeSettings = (set: Settings) => {
  if (S.onboardingReplay) return
  backend.set(SETTINGS, JSON.stringify(set))
}

/** Read everything saved for today into S (day, today's timer/rest locked to LIVE_DATE, settings). Runs once at start. */
export function loadAll() {
  S.viewDate = LIVE_DATE
  S.days.clear()
  const d = loadDay(LIVE_DATE)
  if (d) {
    S.day = d
    S.days.set(LIVE_DATE, d)
  } else {
    S.day = null
  }
  const t = read<Timer>(TIMER)
  S.timer = t && t.date === LIVE_DATE ? t : null
  const r = read<RestState>(REST)
  S.rest = r && r.date === LIVE_DATE ? r : null
  const o = read<Settings>(SETTINGS)
  if (o) {
    if (o.cafesV) S.set = Object.assign(S.set, o)
    else S.set.reps = o.reps || 3
  }
}

/** Switch the active viewed day (`S.viewDate`) to `date`, loading from storage if not yet in `S.days`. */
export function switchViewDate(date: string): Day {
  S.drafting = false
  const prev = viewDate()
  if (S.day && (!S.day.date || S.day.date === prev)) {
    S.days.set(prev, S.day)
  }
  const cached = S.days.get(date)
  if (cached) return setViewedDay(date, cached)
  return setViewedDay(date, loadDay(date))
}

export const writeTimer = () => {
  if (S.preview || S.onboardingReplay) return
  if (S.timer && S.timer.date === LIVE_DATE) backend.set(TIMER, JSON.stringify(S.timer))
}
export const clearTimer = () => {
  if (S.preview || S.onboardingReplay) return
  backend.remove(TIMER)
}
export const writeRest = () => {
  if (S.preview || S.onboardingReplay) return
  if (S.rest && S.rest.date === LIVE_DATE) backend.set(REST, JSON.stringify(S.rest))
  else if (!S.rest) backend.remove(REST)
}
export const clearRest = () => {
  if (S.preview || S.onboardingReplay) return
  backend.remove(REST)
}

/** Merge settings that came from the synced db, upgrading old ones that had no café list. Returns true if they needed saving back. */
export function mergeRemoteSettings(rd: Settings) {
  S.set = Object.assign(S.set, rd)
  let upgraded = false
  if (!rd.cafesV) {
    const have = new Set(S.set.cafes.map(c => c.n))
    CAFES.forEach(c => {
      if (!have.has(c.n)) S.set.cafes.push(c)
    })
    S.set.cafesV = 1
    upgraded = true
  }
  writeSettings(S.set)
  return upgraded
}

// ---- saving ----
let chain: Promise<unknown> = Promise.resolve()
/** JSON of the last day we saved, so the db listener can ignore our own echo. */
export let lastSaved = ''
let status = (_t: string) => {
  /* set by the UI */
}
/** Where to show "local", "saving", "saved 12:30". */
export const onSaveStatus = (fn: (t: string) => void) => {
  status = fn
}

/** Save the currently viewed day (`S.viewDate`): locally at once, then to the synced db if there is one. */
export function save() {
  if (S.preview || S.onboardingReplay) return
  if (S.drafting) {
    if (S.draft) backend.set(DRAFT, JSON.stringify(S.draft))
    status('plan saved')
    return
  }
  S.scanNext = true
  const date = viewDate()
  const day = D()
  if (!day.date) day.date = date
  S.days.set(date, day)
  const snap = JSON.parse(JSON.stringify(day)) as Day
  snap.date = date
  if (date === LIVE_DATE) lastSaved = JSON.stringify(snap)
  writeDay(date, snap)
  if (!S.db) {
    status('local')
    return
  }
  status('saving')
  chain = chain
    .then(() => S.db.doc('days/' + date).set(snap))
    .then(() => {
      status('saved ' + hm(Date.now()))
    })
    .catch(() => {
      status('local only')
    })
}
export function saveSet() {
  if (S.onboardingReplay) return
  writeSettings(S.set)
  if (S.db && S.setLoaded)
    S.db
      .doc('settings/main')
      .set(JSON.parse(JSON.stringify(S.set)))
      .catch(() => {
        /* offline */
      })
}
