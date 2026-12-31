// Where data is kept. Every read and write of saved data goes through here (raw access lives in backend.ts), so the
// app can run on different backends without the rest of the code knowing:
//  - the browser (localStorage), today's default
//  - the Windows app (files in Documents\doneby\), later, via setBackend()
//  - the Claude artifact, which also mirrors to its synced db (see save() and the db listener in app.ts)
// Keys never change: dp-YYYY-MM-DD (a day), dp-settings, dp-timer, dp-rest, dp-xp-unlock, dp-draft, dp-pomo.
import type { RestState } from './play'
import { pausePomo, pomoRunning, readPomo } from './pomodoro'
import { isFreeTime } from './freetime'
import type { Day, Item, Settings, Timer } from './types'
import { S, newSettings } from './state'
import { D, LIVE_DATE, draftDate, editCopy, editing, liveDay, setViewedDay, viewDate } from './plan'
import { rebaseDay } from './draft'
import {
  RECORDS,
  countChanges,
  finalDay,
  keepRunningFirst,
  mergeEdit,
  pourDay,
  type EditDraft,
} from './editDraft'
import { deepEqual } from './syncMerge'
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
  DRAFT = 'dp-draft',
  EDIT = 'dp-edit',
  OLD_EDIT = 'dp-edit-old'
/** The Pomodoro timer. Not in backups: a countdown from another time is no use later (its lengths are in settings). */
export const POMO = 'dp-pomo'

/** The language the app was closed in, before anything else is loaded. */
export const savedLang = () => langId(readJSON<Settings>(SETTINGS)?.lang)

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
  loadEdit()
  const o = readJSON<Settings>(SETTINGS)
  if (o) {
    // what was taken out of the settings elsewhere is gone here too
    if (o.cafesV) S.set = Object.assign(newSettings(), o)
    else S.set.reps = o.reps || 3
  } else S.set.lang = 'en' // first visit: the other languages miss texts, so nobody gets half of one by surprise
  if (!S.set.goodreadsV) {
    const updated = ensureGoodreadsLink(S.set.mods)
    S.set.goodreadsV = 1
    if (updated) saveSet()
  }
}

/**
 * Read everything again after a sync or another tab changed it. The tasks stay the same objects: a sheet that is open on
 * one of them, or a finger on its leaf, goes on with it, and its change is saved.
 */
export function reloadAll() {
  const prev = viewDate(),
    drafting = S.drafting,
    days = new Map(S.days),
    draft = S.draft,
    set = S.set,
    edit = S.edit
  loadAll()
  loadDraft()
  loadPomo()
  const same = (date: string, day: Day | null | undefined) => {
    const old = days.get(date)
    if (!old || !day || old === day) return day
    pourDay(old, day)
    S.days.set(date, old)
    return old
  }
  S.day = same(LIVE_DATE, S.day) ?? S.day
  S.set = pourInto(set, S.set)
  if (draft && S.draft) {
    pourDay(draft, S.draft)
    S.draft = draft
  }
  // Edit's copy: what isn't saved is in storage; without changes there is only the open one
  if (edit?.date === LIVE_DATE && (S.edit || !countChanges(edit.base, edit.day))) {
    if (S.edit) {
      pourDay(edit.day, S.edit.day)
      S.edit = Object.assign(edit, { base: S.edit.base, undo: S.edit.undo })
    } else S.edit = edit
    last = JSON.stringify(edit.day)
    syncEdit()
  }
  if (drafting && S.draft) S.drafting = true
  else if (prev && prev !== LIVE_DATE) {
    const day = loadDay(prev)
    setViewedDay(prev, same(prev, day) ?? day)
  }
}
/** `to` with what is in `from`; entries with an id stay the same objects. */
function pourInto<T extends object>(to: T, from: T): T {
  const a = to as Record<string, unknown>,
    b = from as Record<string, unknown>
  for (const k of Object.keys(a)) if (!(k in b)) delete a[k]
  for (const k of Object.keys(b)) {
    const was = a[k],
      now = b[k]
    if (Array.isArray(was) && Array.isArray(now)) {
      const ids = new Map(was.filter(x => x?.id).map(x => [x.id, x]))
      a[k] = now.map(x => {
        const old = x?.id && ids.get(x.id)
        return old ? pourInto(old, x) : x
      })
    } else a[k] = now
  }
  return to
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

/**
 * Save the currently viewed day (`S.viewDate`): locally at once, then to the synced db if there is one. In Edit, today is
 * a copy: that is kept instead, and today stays as it is. `quiet`: the app put something in order by itself, so it is no
 * step to undo.
 */
export function save(quiet = false) {
  if (S.preview || S.onboardingReplay) return
  if (editing()) return saveEdit(quiet)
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

/** Write something down on today, whatever day is on screen. */
export function changeToday(fn: (d: Day) => void) {
  if (viewDate() === LIVE_DATE) {
    fn(D())
    return save()
  }
  const d = liveDay()
  fn(d)
  recordDay(loadDay(LIVE_DATE), d)
  S.days.set(LIVE_DATE, writeDay(LIVE_DATE, d))
}

// ---- Edit's copy of today ----
/** Do something to the real today although Edit is open: what a timer, a notification or the end bar does. */
export function asLive<T>(fn: () => T): T {
  S.live++
  try {
    return fn()
  } finally {
    S.live--
  }
}
const runningId = () => (S.timer?.run && S.timer.date === LIVE_DATE ? S.timer.id.split('#')[0] : undefined)
/** The copy as it was at the last step, and when that was: one tap that saves twice is one step. */
let last = '',
  stepAt = 0
const keepEdit = () => {
  const e = S.edit
  if (!e) return
  if (editDirty()) writeJSON(EDIT, e)
  else {
    e.undo = []
    removeKey(EDIT)
  }
}
/** Is there a change to today that isn't saved yet? */
export const editDirty = () => !!S.edit && countChanges(S.edit.base, S.edit.day) > 0
/** How many changes to today aren't saved yet. */
export const editCount = () => (S.edit ? countChanges(S.edit.base, S.edit.day) : 0)

/** Keep the copy: a step to undo, unless `quiet`. */
export function saveEdit(quiet = false) {
  const day = editCopy(),
    e = S.edit!
  // a coffee or a note is written down, not planned: that doesn't wait
  const noted = RECORDS.filter(k => !deepEqual(day[k] ?? null, e.base[k] ?? null))
  if (noted.length) {
    const to = liveDay() as unknown as Record<string, unknown>,
      from = day as unknown as Record<string, unknown>
    for (const k of noted)
      if (from[k] === undefined) delete to[k]
      else to[k] = JSON.parse(JSON.stringify(from[k]))
    asLive(save)
    syncEdit()
  }
  keepRunningFirst(day.items, runningId())
  const now = JSON.stringify(day)
  if (now === last) return
  if (!quiet) {
    if (!e.undo.length || Date.now() - stepAt > 250)
      e.undo = [...e.undo, last || JSON.stringify(e.base)].slice(-30)
    stepAt = Date.now()
  }
  last = now
  keepEdit()
}
/** Load what wasn't saved when doneby was closed. A copy of a day that is over is put aside (see oldEdit). */
export function loadEdit() {
  const e = readJSON<EditDraft>(EDIT)
  S.edit = null
  last = ''
  if (!e?.day?.items || !e.base?.items) return
  if (e.date !== LIVE_DATE) {
    if (countChanges(e.base, e.day)) writeJSON(OLD_EDIT, e)
    return removeKey(EDIT)
  }
  S.edit = { ...e, undo: Array.isArray(e.undo) ? e.undo : [] }
  last = JSON.stringify(e.day)
  syncEdit()
}
/** Put what happened on the real today since (ticks, times, another device) into the copy, and into its steps. */
export function syncEdit() {
  const e = S.edit
  // a preview plays a copy: nothing of it happened
  if (!e || S.preview || S.onboardingReplay) return
  if (e.date !== LIVE_DATE) {
    S.edit = null
    last = ''
    return
  }
  const live = JSON.parse(JSON.stringify(liveDay())) as Day
  if (deepEqual(live, e.base)) {
    last ||= JSON.stringify(e.day)
    return
  }
  const was = e.base
  e.undo = e.undo.map(u => JSON.stringify(mergeEdit(was, JSON.parse(u) as Day, live)))
  pourDay(e.day, mergeEdit(was, e.day, live))
  e.base = live
  last = JSON.stringify(e.day)
  keepEdit()
}
/** Changes from an earlier day that were never saved: its date, and the open tasks as they were planned then. */
export function oldEdit(): { date: string; items: Item[] } | null {
  const e = readJSON<EditDraft>(OLD_EDIT)
  if (!e?.day?.items || !e.date) return null
  const items = rebaseDay({ ...e.day, date: e.date }, LIVE_DATE).items.filter(
    i => i.status === 'todo' && !i.draft && !isFreeTime(i),
  )
  return items.length ? { date: e.date, items } : null
}
export const dropOldEdit = () => removeKey(OLD_EDIT)
/** One step back in the copy. Returns false when there is none. */
export function undoEdit(): boolean {
  const e = S.edit,
    was = e?.undo.pop()
  if (!e || !was) return false
  pourDay(e.day, JSON.parse(was) as Day)
  last = JSON.stringify(e.day)
  keepEdit()
  return true
}
/** Throw the changes away. Returns what brings them back. */
export function discardEdit(): () => void {
  const was = S.edit && JSON.stringify(S.edit)
  S.edit = null
  last = ''
  removeKey(EDIT)
  return () => {
    if (!was) return
    S.edit = JSON.parse(was) as EditDraft
    last = JSON.stringify(S.edit.day)
    syncEdit()
    keepEdit()
  }
}
/** Today as it would be with the changes. */
export const editedDay = (now = Date.now()): Day => {
  syncEdit()
  const live = liveDay()
  return S.edit ? finalDay(S.edit, live, { now, running: runningId() }) : live
}
/** Put the changes on today. Returns what takes them off again, with everything done since kept, as unsaved changes. */
export function commitEdit(): () => void {
  const before = JSON.parse(JSON.stringify(liveDay())) as Day,
    next = JSON.stringify(editedDay()),
    set = (d: Day) =>
      asLive(() => {
        S.days.set(LIVE_DATE, d)
        if (viewDate() === LIVE_DATE) S.day = d
        save()
        // the task being timed is off the day: its clock stops, and its time is written down
        const id = S.timer?.id.split('#')[0]
        if (id && !d.items.some(i => i.id === id && i.status === 'todo')) {
          S.timer = null
          clearTimer()
        }
        if (S.rest && !d.items.some(i => i.id === S.rest!.itemId && i.status === 'todo')) {
          S.rest = null
          clearRest()
        }
      })
  discardEdit()
  set(JSON.parse(next) as Day)
  return () => {
    const live = JSON.parse(JSON.stringify(liveDay())) as Day,
      back = mergeEdit(JSON.parse(next) as Day, before, live)
    set(back)
    S.edit = { date: LIVE_DATE, base: JSON.parse(JSON.stringify(back)), day: live, undo: [] }
    last = JSON.stringify(live)
    keepEdit()
  }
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
