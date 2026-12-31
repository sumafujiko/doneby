// Deleting on this device, and putting it back. Only My data calls this: the app never deletes by itself.
// What a deletion means is worked out in deleted.ts; this file applies it to what is saved here. The mark it leaves
// behind is what other devices and the cloud follow (sync.ts).
import { joinDay } from './backup'
import { dayKey, readJSON, removeKey, storedKeys, writeJSON } from './backend'
import { DELETED_KEY, cleaner, keepAnyway, mergeMarks, type Marks } from './deleted'
import { SYNC_META_KEY, type SyncMeta } from './sync'
import { eventsNow, eventsReady, mergeEvents, rewriteEvents, type DayEvent } from './events'
import type { DonebyFile } from './format'
import { newSettings } from './state'
import { asEntry, entryId } from './tags'
import type { Day, Settings, Timer } from './types'
import { isAccentUnlocked } from './xp'

const LIVE = ['dp-timer', 'dp-rest', 'dp-pomo']
const LOCAL_RESET = ['dp-day', 'dp-edit', 'dp-edit-old', 'dp-xp-unlock', 'dp-swipe-hint-seen']

/** What a deletion took away, for undo. Only kept in memory. */
export interface Erased {
  /** the days it changed, as they were */
  days: Day[]
  /** the events it took out or changed, as they were */
  events: DayEvent[]
  /** as they were; unset when the settings stayed the same */
  settings?: Settings
  draft?: Day
  live: Record<string, unknown>
}

export const readMarks = (): Marks => readJSON<Marks>(DELETED_KEY) || {}
const savedDays = (): Day[] =>
  storedKeys()
    .filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    .flatMap(k => {
      const d = readJSON<Day>(k)
      return d && Array.isArray(d.items) ? { ...d, date: k.slice(3) } : []
    })

/** What deleting `keys` (see Marks) would take away, without doing it. */
export function wouldErase(keys: string[]) {
  const marks = Object.fromEntries(keys.map(k => [k, Date.now() + 1000])),
    days = savedDays(),
    events = eventsNow(),
    clean = cleaner(marks, { days, events })
  let tasks = 0,
    cups = 0,
    touched = 0
  for (const d of days) {
    const left = clean.day(d)
    if (left === d) continue
    touched++
    tasks += d.items.filter(i => !i.draft).length - (left?.items.filter(i => !i.draft).length || 0)
    cups += (d.coffee?.length || 0) - (left?.coffee?.length || 0)
  }
  return { tasks, cups, days: touched }
}

/** Delete `keys` (see Marks) here, and leave the marks that make every other copy follow. */
export async function erase(keys: string[]): Promise<Erased> {
  await eventsReady
  const days = savedDays(),
    events = eventsNow(),
    old = readMarks(),
    syncFloor = readJSON<SyncMeta>(SYNC_META_KEY)?.clockFloor || 0,
    dataMax = Math.max(
      0,
      syncFloor,
      ...Object.values(old),
      ...events.map(e => Math.max(e.at || 0, Number(e.data?.since) || 0)),
      ...days.flatMap(d => [d.since || 0, ...d.items.map(i => i.since || 0)]),
    ),
    // strictly later than everything local or synced from a faster-clock device
    at = Math.max(Date.now(), dataMax + 1),
    marks = mergeMarks(old, Object.fromEntries(keys.map(k => [k, at]))),
    clean = cleaner(marks, { days, events }),
    out: Erased = { days: [], events: [], live: {} }
  writeJSON(DELETED_KEY, marks)
  for (const d of days) {
    const left = clean.day(d)
    if (left === d) continue
    out.days.push(d)
    if (left) writeJSON(dayKey(d.date), left)
    else removeKey(dayKey(d.date))
  }
  const kept = clean.events(events),
    ids = new Set(kept.map(e => e.id)),
    same = new Set(events)
  const gone = events.filter(e => !ids.has(e.id)),
    changed = kept.filter(e => !same.has(e)),
    changedIds = new Set(changed.map(e => e.id))
  out.events = gone.concat(events.filter(e => changedIds.has(e.id)))
  if (gone.length || changed.length)
    rewriteEvents(
      gone.map(e => e.id),
      changed,
    )
  const set = readJSON<Settings>('dp-settings')
  if (set) {
    const left = clean.settings(set)
    if (left !== set) {
      out.settings = set
      // Keep language, light/dark scheme, motion and Lv-1 starter accent; reset all XP unlocks & plans.
      const { lang, scheme, motion, onboarded } = set
      const theme = isAccentUnlocked(set.theme, 1, false) ? set.theme : 'Red'
      writeJSON(
        'dp-settings',
        left || { ...newSettings(), lang, theme, scheme, motion, onboarded, since: at + 1 },
      )
    }
  }
  if (keys.includes('all')) {
    // what was changed in Edit and not saved comes back with the rest on undo
    const edit = readJSON('dp-edit')
    if (edit) out.live['dp-edit'] = edit
    for (const k of LOCAL_RESET) removeKey(k)
  }
  const draft = readJSON<Day>('dp-draft')
  if (draft && Array.isArray(draft.items)) {
    const left = clean.draft(draft)
    if (left !== draft) {
      out.draft = draft
      if (left) writeJSON('dp-draft', left)
      else removeKey('dp-draft')
    }
  }
  for (const k of LIVE) {
    const v = readJSON<Timer>(k)
    if (!v || clean.live(v, at)) continue
    out.live[k] = v
    removeKey(k)
  }
  return out
}

/** Put a deletion back. What was added in the meantime stays. */
export function putBack(e: Erased) {
  const p = keepAnyway(readMarks(), e, Date.now())
  for (const d of p.days) {
    const now = readJSON<Day>(dayKey(d.date))
    writeJSON(dayKey(d.date), now && Array.isArray(now.items) ? joinDay(now, d) : d)
  }
  const here = new Set(eventsNow().map(x => x.id))
  mergeEvents(p.events.filter(x => !here.has(x.id)))
  const back = p.events.filter(x => here.has(x.id))
  if (back.length) rewriteEvents([], back)
  if (p.settings) {
    const now = readJSON<Settings>('dp-settings'),
      set = p.settings
    // settings changed since then stay; only a deleted tag comes back
    const all = !now || (now.since || 0) > (e.settings!.since || 0)
    writeJSON('dp-settings', all ? set : { ...now, tags: joinTags(now.tags, set.tags) })
  }
  if (p.draft && !readJSON('dp-draft')) writeJSON('dp-draft', p.draft)
  for (const [k, v] of Object.entries(e.live)) if (!readJSON(k)) writeJSON(k, v)
}

function joinTags(now: Settings['tags'], was: Settings['tags']): Settings['tags'] {
  const out = { ...now }
  for (const [k, list] of Object.entries(was || {})) {
    const has = new Set((out[k] || []).flatMap(e => [entryId(k, e), ...(asEntry(e).ids || [])]))
    const names = new Set((out[k] || []).map(e => asEntry(e).t.toLowerCase()))
    out[k] = (out[k] || []).concat(
      list.filter(e => !has.has(entryId(k, e)) && !names.has(asEntry(e).t.toLowerCase())),
    )
  }
  return out
}

/** Marks from elsewhere, or a backup made before a deletion: the same file without what was deleted since. */
export function cleanSavedCopy(json: string, marks: Marks): string {
  try {
    const f = JSON.parse(json) as DonebyFile & { keys?: Record<string, unknown>; events?: DayEvent[] }
    const keys = f.keys || {},
      events = f.events || []
    const dates = Object.keys(keys).filter(k => /^dp-\d{4}-\d{2}-\d{2}$/.test(k))
    const days = dates.map(k => ({ ...(keys[k] as Day), date: k.slice(3) }))
    const clean = cleaner(marks, { days, events })
    if (clean.idle) return json
    dates.forEach((k, i) => {
      const d = clean.day(days[i])
      if (d) keys[k] = d
      else delete keys[k]
    })
    for (const [k, f] of [
      ['dp-settings', clean.settings],
      ['dp-draft', clean.draft],
    ] as const) {
      const v = keys[k] && (f as (x: unknown) => unknown)(keys[k])
      if (v) keys[k] = v
      else delete keys[k]
    }
    return JSON.stringify({ ...f, keys, events: clean.events(events) }, null, 2)
  } catch {
    return json
  }
}
