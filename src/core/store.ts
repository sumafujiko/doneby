// Where data is kept. Every read and write of saved data goes through here (raw access lives in backend.ts), so the
// app can run on different backends without the rest of the code knowing:
//  - the browser (localStorage), today's default
//  - the Windows app (files in Documents\doneby\), later, via setBackend()
//  - the Claude artifact, which also mirrors to its synced db (see save() and the db listener in app.ts)
// Keys never change: dp-YYYY-MM-DD (a day), dp-settings, dp-timer, dp-rest, dp-xp-unlock, dp-draft, dp-pomo.
import type { RestState } from './play'
import { pausePomo, pomoRunning, readPomo } from './pomodoro'
import type { Day, Settings, Timer } from './types'
import { S, newSettings } from './state'
import { D, LIVE_DATE, draftDate, setViewedDay, viewDate } from './plan'
import { rebaseDay } from './draft'
import { CAFES } from './content'
import { ensureGoodreadsLink } from './modules'
import { isRepCard } from './reps'
import { hm } from './time'
import { dayKey, readJSON, removeKey, storedKeys, writeJSON } from './backend'
import { langId } from './i18n'
import { DELETED_KEY, stampNew, type Marks } from './deleted'
import { recordDay, recordTimer, timerLoaded } from './record'

export {
  browserBackend,
  dayKey,
  readJSON,
  readKey,
  removeKey,
  setBackend,
  storedKeys,
  writeJSON,
  writeKey,
  type Backend,
} from './backend'

const SETTINGS = 'dp-settings',
  TIMER = 'dp-timer',
  REST = 'dp-rest',
  DRAFT = 'dp-draft'
/** The Pomodoro timer. Not in backups: a countdown from another time is no use later (its lengths are in settings). */
export const POMO = 'dp-pomo'

/** Load the saved draft plan into S.draft, its times moved onto draftDate(). */
export function loadDraft() {
  const d = readJSON<Day>(DRAFT)
  S.draft = d && Array.isArray(d.items) ? rebaseDay(d, draftDate()) : null
}
/** Throw the draft plan away (Edit mode starts blank again). */
export function clearDraft() {
  removeKey(DRAFT)
  S.draft = null
}

/** Saved days' keys (dp-YYYY-MM-DD), oldest first. */
const dayKeys = () =>
  storedKeys()
    .filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    .sort()

/** A saved day, or null. */
export const loadDay = (date: string) => readJSON<Day>(dayKey(date))
/** Every day saved on this device, oldest first. */
export const listDays = () =>
  dayKeys()
    .map(k => readJSON<Day>(k))
    .filter((d): d is Day => !!d && Array.isArray(d.items))
/** The oldest day saved on this device (YYYY-MM-DD), or null: how far back the spine can scroll. */
export const firstDayDate = (): string | null => dayKeys()[0]?.slice(3) ?? null
export const writeDay = (date: string, day: Day): Day => {
  if (S.onboardingReplay) return day
  const marks = readJSON<Marks>(DELETED_KEY)
  const stamped = marks ? stampNew(marks, loadDay(date), day, Date.now()) : day
  writeJSON(dayKey(date), stamped)
  return stamped
}
export const writeSettings = (set: Settings) => {
  if (S.onboardingReplay) return
  writeJSON(SETTINGS, set)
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
  const t = readJSON<Timer>(TIMER)
  S.timer = t && t.date === LIVE_DATE ? t : null
  timerLoaded(S.timer)
  const r = readJSON<RestState>(REST)
  S.rest = r && r.date === LIVE_DATE ? r : null
  const o = readJSON<Settings>(SETTINGS)
  if (o) {
    // what was taken out of the settings elsewhere is gone here too
    if (o.cafesV) S.set = Object.assign(newSettings(), o)
    else S.set.reps = o.reps || 3
  } else S.set.lang = langId((navigator.language || '').slice(0, 2)) // first visit: the browser's language
  if (!S.set.goodreadsV) {
    const updated = ensureGoodreadsLink(S.set.mods)
    S.set.goodreadsV = 1
    if (updated) saveSet()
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
  if (S.timer?.run) onlyOne('task')
  if (S.timer && S.timer.date === LIVE_DATE) writeJSON(TIMER, S.timer)
  recordTimer(S.timer, S.days.get(LIVE_DATE))
}
export const clearTimer = () => {
  if (S.preview || S.onboardingReplay) return
  removeKey(TIMER)
  recordTimer(null, S.days.get(LIVE_DATE))
}
export const writeRest = () => {
  if (S.preview || S.onboardingReplay) return
  if (S.rest && !S.rest.waiting) onlyOne('task')
  if (S.rest && S.rest.date === LIVE_DATE) writeJSON(REST, S.rest)
  else if (!S.rest) removeKey(REST)
}
export const clearRest = () => {
  if (S.preview || S.onboardingReplay) return
  removeKey(REST)
}

export const loadPomo = () => {
  S.pomo = readPomo(readJSON(POMO))
}
/** Only one clock ever runs: starting a task pauses the Pomodoro timer, and the other way round. */
function onlyOne(who: 'task' | 'pomo') {
  if (who === 'task') {
    if (S.pomo && pomoRunning(S.pomo)) {
      S.pomo = pausePomo(S.pomo, Date.now())
      writePomo()
    }
    return
  }
  if (S.timer?.run) {
    S.timer.acc += Date.now() - S.timer.run
    S.timer.run = null
    writeTimer()
  }
  if (S.rest) {
    S.rest = null
    writeRest()
  }
}
export const writePomo = () => {
  if (S.onboardingReplay) return
  if (S.pomo && pomoRunning(S.pomo)) onlyOne('pomo')
  if (S.pomo) writeJSON(POMO, S.pomo)
  else removeKey(POMO)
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
    const all = readJSON<Marks>(DELETED_KEY)?.all
    if (S.draft && all && !((S.draft.since || 0) > all)) S.draft.since = Math.max(Date.now(), all + 1)
    if (S.draft) writeJSON(DRAFT, S.draft)
    status('plan saved')
    return
  }
  S.scanNext = true
  const date = viewDate()
  const day = D()
  if (!day.date) day.date = date
  S.days.set(date, day)
  // a task with sets keeps to the clock
  for (const i of day.items) if (i.kind && i.kind !== 'clock' && isRepCard(i)) i.kind = 'clock'
  const snap = JSON.parse(JSON.stringify(day)) as Day
  snap.date = date
  if (date === LIVE_DATE) lastSaved = JSON.stringify(snap)
  recordDay(loadDay(date), snap)
  writeDay(date, snap)
  if (!S.db) {
    status('local')
    return
  }
  const db = S.db
  status('saving')
  chain = chain
    .then(() => db.doc('days/' + date).set(snap))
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
