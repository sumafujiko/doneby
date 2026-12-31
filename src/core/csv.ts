// Excel-safe CSV export for doneby history and coffee logs (zero DOM).
// Always writes a UTF-8 BOM (\uFEFF) and CRLF (\r\n) so Excel opens Japanese, German, and emoji text cleanly,
// and neutralises spreadsheet formula injection (=, +, -, @, tab, CR) on all string cells.
import { isGuess } from './honest'
import { byDay, entriesOf, trackerIdOf, trackerOf, trackersOn } from './trackers'
import { type DayEvent, type Session, aboutTasks, sessionsFrom } from './events'
import { dayToLog } from './exchange'
import { peopleOf, placeOf, thingsOf } from './details'
import { counterOf, countedOn, counters, moduleIdOf } from './modules'
import { title } from './plan'
import type { Picked } from './pick'
import { S } from './state'
import { statesFrom } from './states'
import { tagInHistory, tagOf } from './tags'
import { hm } from './time'
import type { Day, Item } from './types'

export type CsvCell = string | number | boolean | null | undefined

const UTF8_BOM = '\uFEFF'
const FORMULA_PREFIX = /^[\s\t\r]*[=+\-@]|^[\t\r]/

/** Escape one CSV cell for Excel: guard string values against formula injection, then quote per RFC 4180. */
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? 'true' : 'false'

  let text = String(value)
  // Neutralise Excel / Sheets / Calc formula injection on all user-supplied text strings
  if (FORMULA_PREFIX.test(text)) {
    text = "'" + text
  }
  if (/[",\r\n\t]/.test(text) || /^\s|\s$/.test(text)) {
    return '"' + text.replace(/"/g, '""') + '"'
  }
  return text
}

/** Build a complete Excel-friendly UTF-8 CSV document with BOM and CRLF line endings. */
export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(csvCell).join(','), ...rows.map(r => r.map(csvCell).join(','))]
  return UTF8_BOM + lines.join('\r\n') + '\r\n'
}

function formatDetails(details: Record<string, unknown> | undefined): string {
  if (!details) return ''
  return Object.entries(details)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => k + ': ' + (Array.isArray(v) ? v.join(', ') : String(v)))
    .join(' · ')
}

function earliestEventDate(events: DayEvent[]): string | null {
  let first: string | null = null
  for (const e of events) {
    if (aboutTasks(e) && e.date && (!first || e.date < first)) first = e.date
  }
  return first
}

/**
 * Export full task/session history as an Excel-safe CSV.
 * Uses real measured stretches from `events` (src/core/events.ts) when present.
 * `only`: just these tasks (core/pick.ts); pass all events anyway, they decide what can be trusted.
 * Days from before event history (or untimed legacy rows) are explicitly tagged `unreliable`.
 */
export function historyCsv(days: Day[], events: DayEvent[], now?: number, only?: Picked['has']): string {
  const headers = [
    'date',
    'start_time',
    'end_time',
    'activity_id',
    'task',
    'details',
    'tag',
    'status',
    'planned_min',
    'real_min',
    'set',
    'sets_total',
    'trust',
    'source',
    'note',
    // new columns come last: a sheet built on the old ones keeps working
    'with',
    'where',
    'along_with_it',
    'during',
    'company_recorded',
    'reported_min',
  ]

  const sessions = sessionsFrom(events, now)
  const firstEvDate = earliestEventDate(events)

  const written = new Set(
      events.flatMap(e => (e.itemId && Array.isArray(e.data?.with) ? [e.date + '|' + e.itemId] : [])),
    ),
    mods = counters()
  /** who came along, where, what went with it, inside what, and whether anybody wrote that down */
  const company = (date: string, id: string, it: Item | undefined, s?: Session): CsvCell[] => {
    const x = { with: it?.with ?? s?.with, place: it?.place ?? s?.place ?? undefined },
      host = it?.parent && dayByDate.get(date)?.items.find(i => i.id === it.parent),
      things = it
        ? thingsOf(it, mods, moduleIdOf(it), title(it)).map(t => [t.m.name, t.n] as const)
        : Object.entries(s?.linked || {}).map(([k, v]) => [counterOf(k)?.name || k, v.n] as const)
    return [
      peopleOf(S.set.tags, x)
        .map(r => r.t)
        .join(', '),
      placeOf(S.set.tags, x)?.t || '',
      things.map(([n, c]) => (c > 1 ? c + ' x ' : '') + n).join(', '),
      host ? title(host) : '',
      written.has(date + '|' + id) ? 'yes' : 'no',
    ]
  }

  // Group event sessions by date|itemId so we know which items have real measured stretches
  const sessionsByDayItem = new Map<string, Session[]>()
  for (const s of sessions) {
    const key = s.date + '|' + s.itemId
    const arr = sessionsByDayItem.get(key) || []
    arr.push(s)
    sessionsByDayItem.set(key, arr)
  }

  // Index days by date for enriching sets_total, notes, and untimed/legacy items
  const dayByDate = new Map(days.map(d => [d.date, d]))
  const allDates = new Set<string>([...dayByDate.keys(), ...sessions.map(s => s.date)])

  const rows: CsvCell[][] = []

  for (const date of [...allDates].sort()) {
    const d = dayByDate.get(date)
    const itemById = new Map((d?.items || []).map(it => [it.id, it]))
    const emittedItems = new Set<string>()

    // 1. Emit event-backed sessions for this date in chronological order
    const daySessions = sessions.filter(s => s.date === date && (!only || only(date, s.itemId)))
    for (const s of daySessions) {
      emittedItems.add(s.itemId)
      const it = itemById.get(s.itemId)
      const detailsText = formatDetails(s.details || (it?.values as Record<string, unknown> | undefined))
      const setsTotal = it?.reps && it.reps > 1 ? it.reps : ''
      const setNum = s.set !== undefined ? s.set + 1 : ''
      const note = it?.reason || ''
      rows.push([
        s.date,
        hm(s.start),
        hm(s.end),
        s.activity || (it ? moduleIdOf(it) : ''),
        s.name || it?.t || s.itemId,
        detailsText,
        tagInHistory(S.set.tags, s)?.t || (it && tagOf(S.set.tags, it)?.t) || '',
        s.status,
        s.planned ?? '',
        s.minutes,
        setNum,
        setsTotal,
        s.trust,
        'events',
        note,
        ...company(date, s.itemId, it, s),
        '',
      ])
    }

    // 2. Emit day items that had no timed event sessions (e.g. ticked without Play, skipped, or pre-event legacy days)
    if (d) {
      const isPreEvents = !firstEvDate || date < firstEvDate
      const log = dayToLog(d)
      for (let idx = 0; idx < log.length; idx++) {
        const e = log[idx]
        const rawItem = d.items.filter(i => !i.draft)[idx]
        if (rawItem && emittedItems.has(rawItem.id)) continue
        if (only && !(rawItem && only(date, rawItem.id))) continue
        if (e.status === 'not reached' && !e.repsDone) continue

        const startStr =
          rawItem?.startAt && !rawItem.early && !isGuess(rawItem, 's') ? hm(rawItem.startAt) : ''
        const endStr = rawItem?.doneAt && !rawItem.early && !isGuess(rawItem, 'e') ? hm(rawItem.doneAt) : ''
        const source = isPreEvents ? 'pre-events' : 'untimed'
        const trust = 'unreliable'
        const noteParts: string[] = []
        if (e.reason) noteParts.push(e.reason)
        if (isPreEvents) noteParts.push('before event history')
        else if (e.status === 'done')
          noteParts.push(e.reportedMinutes ? 'time as told, not measured' : 'ticked without timer')

        rows.push([
          e.date,
          startStr,
          endStr,
          e.module,
          e.name,
          formatDetails(e.values as Record<string, unknown> | undefined),
          (rawItem && tagOf(S.set.tags, rawItem)?.t) || '',
          e.status,
          e.plannedMinutes,
          e.actualMinutes ?? '',
          e.repsDone ?? '',
          e.reps ?? '',
          trust,
          source,
          noteParts.join(' · '),
          ...company(date, rawItem?.id || '', rawItem),
          e.reportedMinutes ?? '',
        ])
      }
    }
  }

  return buildCsv(headers, rows)
}

export interface CoffeeRow {
  date: string
  time: string
  cafe: string
  drink: string
  cups: number
  priceEur: number
  source: string
}

/** Collect coffee records from legacy Day.coffee, Coffee module items, and coffee history events without double-counting. */
export function collectCoffeeRows(days: Day[], events: DayEvent[] = []): CoffeeRow[] {
  const rows: CoffeeRow[] = []
  const datesFromDays = new Set<string>()
  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date))

  for (const day of sortedDays) {
    datesFromDays.add(day.date)
    const legacyCups = day.coffee || []
    const legacySpend = legacyCups.reduce((a, c) => a + (c.p || 0), 0)
    for (const c of legacyCups) {
      rows.push({
        date: day.date,
        time: c.t ? hm(c.t) : '',
        cafe: c.w || 'Home',
        drink: c.dr || (c.w === 'Home' ? 'Home coffee' : 'Cappuccino'),
        cups: 1,
        priceEur: Number((c.p || 0).toFixed(2)),
        source: 'coffee-log',
      })
    }

    // Coffee tracked via the Coffee module: skip only when it is an exact synced mirror of Day.coffee
    for (const it of day.items || []) {
      if (it.draft || it.status === 'dropped' || moduleIdOf(it) !== 'coffee') continue
      const cups = Number(it.values?.cups || 0)
      if (!cups || cups <= 0) continue
      const where = String(it.values?.where || 'Coffee module')
      const spend = Number(it.values?.spend || 0)
      const isSyncedMirror =
        legacyCups.length > 0 &&
        cups === legacyCups.length &&
        Math.abs(spend - legacySpend) < 0.01 &&
        legacyCups.some(c => where.includes(c.w))
      if (isSyncedMirror) continue
      const each = spend > 0 ? spend / cups : 0
      const time = it.doneAt ? hm(it.doneAt) : ''
      for (let i = 0; i < cups; i++) {
        rows.push({
          date: day.date,
          time,
          cafe: where,
          drink: 'Coffee',
          cups: 1,
          priceEur: Number(each.toFixed(2)),
          source: 'coffee-module',
        })
      }
    }
  }

  // Coffees mentioned in other tasks, in tonight's notes, or in a coffee task without a number (core/counters.ts)
  const coffee = counterOf('coffee')
  for (const day of coffee ? sortedDays : [])
    for (const h of countedOn(day, coffee!).hits) {
      const it = h.itemId && day.items.find(i => i.id === h.itemId)
      if (h.from === 'tap' || (h.from === 'own' && it && Number(it.values?.cups))) continue
      const spend = Number(h.values.spend) || 0
      for (let i = 0; i < h.n; i++)
        rows.push({
          date: day.date,
          time: h.t && !(it && it.doneAbout) ? hm(h.t) : '',
          cafe: String(h.values.where || ''),
          drink: String(h.values.drink || 'Coffee'),
          cups: 1,
          priceEur: Number((spend / h.n).toFixed(2)),
          source: h.from === 'own' ? 'coffee-module' : 'mention',
        })
    }

  // Include coffee events for any day not present in `days`
  const removedTimes = new Set<string>()
  for (const e of events) {
    if (e.type === 'corrected' && e.data?.of === 'coffee' && e.data.removed) {
      const rem = e.data.removed as { t?: number; w?: string }
      removedTimes.add(`${e.date}|${rem.t || ''}|${rem.w || ''}`)
    }
  }
  for (const e of events) {
    if (e.type !== 'coffee' || datesFromDays.has(e.date)) continue
    const t = typeof e.data?.time === 'number' ? e.data.time : e.at
    const w = String(e.data?.where || 'Home')
    if (removedTimes.has(`${e.date}|${t}|${w}`)) continue
    const p = Number(e.data?.price || 0)
    rows.push({
      date: e.date,
      time: t ? hm(t) : '',
      cafe: w,
      drink: e.name || (w === 'Home' ? 'Home coffee' : 'Cappuccino'),
      cups: 1,
      priceEur: Number(p.toFixed(2)),
      source: 'events',
    })
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
}

/** Export coffee history as an Excel-safe UTF-8 CSV. */
export function coffeeCsv(days: Day[], events: DayEvent[] = []): string {
  const headers = ['date', 'time', 'cafe', 'drink', 'cups', 'price_eur', 'source']
  const data = collectCoffeeRows(days, events)
  const rows: CsvCell[][] = data.map(r => [
    r.date,
    r.time,
    r.cafe,
    r.drink,
    r.cups,
    r.priceEur.toFixed(2),
    r.source,
  ])
  return buildCsv(headers, rows)
}

/** Every value of the optional trackers, one per line; a corrected one is there too, marked. */
export function trackersCsv(events: DayEvent[], days: Day[] = []): string {
  const rows: (CsvCell[] & { 0: string })[] = [],
    ids = [...new Set(events.flatMap(e => trackerIdOf(e) || []))]
  for (const id of ids) {
    const t = trackerOf(id),
      counts = new Set(entriesOf({ id, per: t?.per || 'day' }, events).map(e => e.id))
    for (const e of events) {
      const v = e.data?.value
      if (trackerIdOf(e) !== id || v === undefined || v === null) continue
      rows.push([
        e.date,
        e.data?.from === 'csv' ? '' : hm(e.at),
        t?.name || e.name || id,
        typeof v === 'boolean' ? (v ? 'yes' : 'no') : (v as number),
        String(e.data?.unit || ''),
        counts.has(e.id) ? 'yes' : 'no',
        id,
      ])
    }
  }
  // what the app counts itself has no events of its own
  for (const t of trackersOn())
    if (t.counter)
      for (const d of byDay(t, events, days)) rows.push([d.date, '', t.name, d.value, '', 'yes', t.id])
  rows.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  return buildCsv(['date', 'time', 'tracker', 'value', 'unit', 'counts', 'tracker_id'], rows)
}

/** One line per state. */
export function statesCsv(events: DayEvent[]): string {
  return buildCsv(
    ['date', 'state', 'start', 'end', 'whole_day'],
    statesFrom(events).map(s => [
      s.date,
      s.name,
      s.start === undefined ? '' : hm(s.start),
      s.end === undefined ? '' : hm(s.end),
      s.start === undefined ? 'yes' : 'no',
    ]),
  )
}
