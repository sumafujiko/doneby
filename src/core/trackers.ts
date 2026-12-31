// Optional trackers: a value logged beside the plan, such as weight or a habit. All are off until switched on. What a
// tracker is lives in Settings.trackers; what was logged are `tracked` events in the history (events.ts), so sync, the
// backup and deleting cover them. Once a day: the last value of a day counts, and the earlier ones stay in the record.
// Coffee is not logged here: it is what the app counts already (counters.ts), shown among the trackers. So is everything
// else that counts when it is mentioned (water, tea, their own): nothing of it is moved, its values stay on the days. No DOM.
import { addEvent, eventsNow, type DayEvent } from './events'
import { countedOn, counterOf, counters, saveUserModules } from './modules'
import { S } from './state'
import type { Day, Tracker } from './types'

/** What ships with the app. Nothing here is on by itself. */
const BUILT_IN: Tracker[] = [
  { id: 'weight', name: 'Weight', icon: '⚖️', type: 'number', per: 'day', unit: 'kg' },
  { id: 'coffee', name: 'Coffee', icon: '☕', type: 'count', per: 'many', counter: 'coffee' },
  { id: 'drinks', name: 'Water and other drinks', icon: '🥤', type: 'count', per: 'many' },
]
export const TYPES = ['number', 'count', 'yes'] as const
export const MAX_TRACKERS = 40
const MAX_VALUE = 1e6

export const isBuiltIn = (id: string) => BUILT_IN.some(b => b.id === id)
/** The ones that ship with the app as the person has them, then their own. */
export function trackers(): Tracker[] {
  const mine = (S.set.trackers || []).filter(t => t && typeof t.id === 'string')
  return [
    ...BUILT_IN.map(b => {
      const m = mine.find(t => t.id === b.id)
      return {
        ...b,
        ...(m ? { on: !!m.on, ...(b.id === 'weight' && m.unit === 'lb' ? { unit: 'lb' } : {}) } : {}),
      }
    }),
    ...counters()
      .filter(m => m.id !== 'coffee')
      .map((m): Tracker => ({
        id: COUNTED + m.id,
        name: m.name,
        ...(m.icon ? { icon: m.icon } : {}),
        type: 'count',
        per: 'many',
        counter: m.id,
        on: !!m.button,
      })),
    ...mine.filter(t => !isBuiltIn(t.id)).flatMap(t => cleanTracker(t) || []),
  ]
}
/** In front of what counts when it is mentioned. No tracker of one's own can have the colon in its id. */
const COUNTED = 'counted:'
/** What Log offers: the ones that are on, or while none is, the ones that ship with the app. */
export const starters = () => {
  const on = trackersOn()
  return on.length ? on : trackers().filter(t => isBuiltIn(t.id))
}
/** On or off. What counts when it is mentioned keeps that where it always was. */
export function switchTracker(t: Tracker, on: boolean) {
  if (!t.id.startsWith(COUNTED)) return saveTracker({ ...t, on })
  const m = counterOf(t.counter!)
  if (m) saveUserModules([{ ...m, button: on }])
}
export const trackerOf = (id: string) => trackers().find(t => t.id === id)
export const trackersOn = () => trackers().filter(t => t.on)

/** A definition from a file, another device or a pasted text: only what is known and sane is kept. */
export function cleanTracker(raw: unknown): Tracker | null {
  const x = raw as Partial<Tracker> | null
  if (!x || typeof x !== 'object' || typeof x.id !== 'string' || typeof x.name !== 'string') return null
  const text = (v: unknown, n: number) =>
      typeof v === 'string'
        ? v
            .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, n)
            .trim()
        : '',
    name = text(x.name, 40),
    id = x.id
      .toLowerCase()
      .replace(/[^\p{L}\p{N}-]/gu, '')
      .slice(0, 60)
  if (!name || !id || !TYPES.includes(x.type as Tracker['type'])) return null
  const unit = x.type === 'yes' ? '' : text(x.unit, 12),
    icon = text(x.icon, 8)
  return {
    id,
    name,
    type: x.type as Tracker['type'],
    per: x.per === 'many' ? 'many' : 'day',
    ...(icon ? { icon } : {}),
    ...(unit ? { unit } : {}),
    ...(x.on ? { on: true } : {}),
  }
}
/** Save a definition; a new one gets an id of its own. */
export function saveTracker(t: Tracker) {
  const all = S.set.trackers || [],
    i = all.findIndex(x => x.id === t.id)
  S.set.trackers = i < 0 ? all.concat(t) : all.map((x, n) => (n === i ? t : x))
}
export const removeTracker = (id: string) =>
  void (S.set.trackers = (S.set.trackers || []).filter(t => t.id !== id))
export function newTrackerId(name: string) {
  const base =
      name
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'tracker',
    used = new Set([...trackers().map(t => t.id), ...eventsNow().flatMap(e => trackerIdOf(e) || [])])
  // an id that was used before keeps its own history: a new tracker never picks that up
  let id = base
  for (let n = 2; used.has(id); n++) id = base + '-' + n
  return id
}

// ---- what was logged ----
const PRE = 'tracker:'
export const activityOfTracker = (id: string) => PRE + id
export const trackerIdOf = (e: DayEvent) =>
  e.type === 'tracked' && e.activity?.startsWith(PRE) ? e.activity.slice(PRE.length) : undefined
export interface Entry {
  id: string
  date: string
  at: number
  value: number | boolean
  unit?: string
  name: string
}
const okValue = (v: unknown): v is number | boolean =>
  typeof v === 'boolean' || (typeof v === 'number' && isFinite(v) && Math.abs(v) <= MAX_VALUE)

/** What counts for a tracker, oldest first; once a day that is the last value of the day. */
export function entriesOf(t: Pick<Tracker, 'id' | 'per'>, events: DayEvent[] = eventsNow()): Entry[] {
  const mine = events.filter(e => trackerIdOf(e) === t.id),
    taken = new Set(mine.map(e => e.data?.takes)),
    all = mine
      .flatMap((e): Entry[] => {
        const v = e.data?.value
        return okValue(v) && !taken.has(e.id)
          ? [
              {
                id: e.id,
                date: e.date,
                at: e.at,
                value: v,
                name: e.name || t.id,
                ...(typeof e.data?.unit === 'string' ? { unit: e.data.unit } : {}),
              },
            ]
          : []
      })
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.at - b.at || (a.id < b.id ? -1 : 1)))
  return t.per === 'day' ? all.filter((x, i) => all[i + 1]?.date !== x.date) : all
}

const LB = 0.45359237
/** Kilos and pounds are the same weight; other units are only a word. */
export const inUnit = (v: number, from?: string, to?: string) =>
  from === 'lb' && to === 'kg' ? v * LB : from === 'kg' && to === 'lb' ? v / LB : v
export const tidyNumber = (v: number) => Math.round(v * 10) / 10

export interface DayValue {
  date: string
  /** a number; for yes/no 1 or 0 */
  value: number
  /** how many entries it comes from */
  n: number
}
/** One value per day: a count is added up, several numbers are averaged, a yes wins. */
export function byDay(t: Tracker, events?: DayEvent[], days: Day[] = []): DayValue[] {
  if (t.counter) {
    const m = counterOf(t.counter)
    return m
      ? days
          .map(d => ({ date: d.date, value: countedOn(d, m).n, n: 1 }))
          .filter(d => d.value > 0)
          .sort((a, b) => (a.date < b.date ? -1 : 1))
      : []
  }
  const by = new Map<string, number[]>()
  for (const e of entriesOf(t, events)) {
    const v = typeof e.value === 'boolean' ? Number(e.value) : inUnit(e.value, e.unit, t.unit)
    by.set(e.date, [...(by.get(e.date) || []), v])
  }
  return [...by].map(([date, l]) => {
    const sum = l.reduce((a, b) => a + b, 0)
    return {
      date,
      n: l.length,
      value: t.type === 'count' ? sum : t.type === 'yes' ? Math.max(...l) : tidyNumber(sum / l.length),
    }
  })
}

/**
 * The values smoothed, so that one odd day doesn't look like a change: each one pulls the line towards itself, the more
 * the longer ago the last one was.
 */
export function trendOf(vals: DayValue[], days = 7): { date: string; value: number }[] {
  let s = 0,
    last = 0
  return vals.map((v, i) => {
    const t = dayNo(v.date)
    s = i ? s + (v.value - s) * (1 - Math.exp(-(t - last) / days)) : v.value
    last = t
    return { date: v.date, value: s }
  })
}
const dayNo = (date: string) => Math.round(Date.parse(date + 'T00:00:00Z') / 864e5)
/** How much the trend moves in a week, or null while there is too little to say. */
export function perWeek(trend: { date: string; value: number }[]): number | null {
  const a = trend[0],
    z = trend.at(-1)
  if (!a || !z || trend.length < 3) return null
  const n = dayNo(z.date) - dayNo(a.date)
  return n < 7 ? null : tidyNumber(((z.value - a.value) / n) * 7)
}
/** The values in runs of days without a gap: a day with nothing is a hole in the line, never a guess. */
export function runsOf<T extends { date: string }>(vals: T[]): T[][] {
  const out: T[][] = []
  for (const v of vals) {
    const run = out.at(-1)
    if (run && dayNo(v.date) - dayNo(run.at(-1)!.date) <= 1) run.push(v)
    else out.push([v])
  }
  return out
}

/** Write a value down. Once a day, a second one corrects the first; both stay in the record. */
export function log(
  t: Tracker,
  value: number | boolean,
  date: string,
  more: { from?: string } = {},
): DayEvent | null {
  if (!okValue(value) || t.counter) return null
  return addEvent({
    type: 'tracked',
    date,
    activity: activityOfTracker(t.id),
    name: t.name,
    data: { value, ...(t.unit && t.type !== 'yes' ? { unit: t.unit } : {}), ...more },
  })
}
/** Take one entry back: it stays in the record, but no longer counts. Once a day, the one before it counts again. */
export const takeBack = (t: Tracker, e: Pick<DayEvent, 'id' | 'date'>) =>
  addEvent({
    type: 'tracked',
    date: e.date,
    activity: activityOfTracker(t.id),
    name: t.name,
    data: { takes: e.id },
  })

// ---- a list of weights from another app ----
export interface Imported {
  rows: { date: string; value: number }[]
  /** lines that could not be read (the heading is not one) */
  bad: number
  /** days that have a value here already; those stay as they are */
  had: number
  unit: 'kg' | 'lb'
  /** the dates can be read two ways (03/04): day first is assumed */
  unsure: boolean
}
const LIMIT = 20000
/** "2026-05-04, 72.4": a date and a weight on each line, with commas, semicolons or tabs. */
export function readWeights(text: string, have: Set<string>, today: string): Imported {
  const lines = text
      .replace(/^\uFEFF/, '')
      .slice(0, 2e6)
      .split(/\r?\n/)
      .filter(l => l.trim())
      .slice(0, LIMIT),
    unit = /\b(lbs?|pounds?)\b/i.test(lines[0] || '') && !/\bkg\b/i.test(lines[0]) ? 'lb' : 'kg',
    head = !/\d/.test((lines[0] || '').replace(/["']/g, '').split(/[,;\t]/)[0]),
    rows = new Map<string, number>()
  let bad = 0,
    had = 0
  // 13/04 can only be day first, 04/13 only month first; one such line settles all of them
  const slashed = lines.flatMap(
      l =>
        l
          .match(/^\W*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/)
          ?.slice(1, 3)
          .map(Number) || [],
    ),
    first = slashed.filter((_, i) => i % 2 === 0),
    second = slashed.filter((_, i) => i % 2 === 1),
    monthFirst = second.some(n => n > 12) && !first.some(n => n > 12),
    unsure = !!slashed.length && !second.some(n => n > 12) && !first.some(n => n > 12)
  for (const [i, line] of lines.entries()) {
    if (i === 0 && head) continue
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',',
      cells = line.split(sep).map(c => c.replace(/["']/g, '').trim()),
      iso = cells[0]?.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/),
      dmy = cells[0]?.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/),
      [y, m, d] = iso
        ? [+iso[1], +iso[2], +iso[3]]
        : dmy
          ? [+dmy[3], +dmy[monthFirst ? 1 : 2], +dmy[monthFirst ? 2 : 1]]
          : [0, 0, 0],
      // "72,4" with commas between the cells comes as two of them
      raw =
        sep === ',' && cells.length === 3 && /^\d+$/.test(cells[1]) && /^\d{1,2}$/.test(cells[2])
          ? cells[1] + '.' + cells[2]
          : cells[1],
      num = raw?.replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(?:kgs?|lbs?)?$/i),
      value = num ? tidyNumber(+num[1]) : NaN,
      date = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'),
      real = new Date(Date.UTC(y, m - 1, d))
    if (
      y < 1900 ||
      real.getUTCMonth() !== m - 1 ||
      real.getUTCDate() !== d ||
      date > today ||
      !(value > 0 && value < 1000)
    ) {
      bad++
      continue
    }
    if (have.has(date)) had++
    else rows.set(date, value)
  }
  return {
    rows: [...rows].map(([date, value]) => ({ date, value })).sort((a, b) => (a.date < b.date ? -1 : 1)),
    bad,
    had,
    unit,
    unsure,
  }
}
export function addWeights(x: Imported) {
  const t = trackerOf('weight')!
  for (const r of x.rows) log({ ...t, unit: x.unit }, r.value, r.date, { from: 'csv' })
}
