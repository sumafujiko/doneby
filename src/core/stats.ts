// Stats from the log: no DOM, so the dashboard, exports and a future app can share it.
// On recorded days (days with history events), "Time spent" is only ever time that was measured
// (events.ts sessionsFrom, by way of dayToLog): a task ticked off without play counts as done, not real time.
// Days saved before real times were recorded (zero events on that date) keep the times they showed before,
// so older history never turns into "not timed".
// A task done inside another one (`parent`) is already part of that one's time: it is left out of every total.
import { unsureTimes } from './honest'
import type { LogEntry } from './format'
import type { Day, Settings } from './types'
import { type DayEvent, aboutTasks, eventsNow, sessionsFrom } from './events'
import { dayToLog } from './exchange'
import { isFreeTime } from './freetime'
import { tagOf } from './tags'

export interface DayStat {
  date: string
  minutes: number
  done: number
  dropped: number
  notReached: number
  /** done, but never timed: not part of `minutes` */
  untimed: number
  /** finished minus planned finish, minutes (+ = later than planned); undefined if the day had no plan or wasn't finished */
  late?: number
}
export interface Group {
  key: string
  label: string
  minutes: number
  done: number
  reps: number
  days: number
  /** minutes the person said, for what nobody measured; never part of `minutes` */
  said: number
}
export interface Stats {
  days: DayStat[]
  log: LogEntry[]
  minutes: number
  done: number
  dropped: number
  notReached: number
  untimed: number
  /** see Group.said */
  said: number
  modules: Group[]
  details: Group[]
}

/** The measured minutes of a task; 0 when it was never timed. */
export const spent = (e: LogEntry): number => e.actualMinutes ?? 0

/** Pre-record fallback for days saved before event history existed: keeps the time Stats showed before. */
function legacyMinutes(e: LogEntry): number | undefined {
  if (e.actualMinutes !== undefined) return e.actualMinutes
  if (e.reportedMinutes) return undefined
  if (e.status === 'done') return e.plannedMinutes
  if (e.reps && e.repsDone) return Math.round((e.plannedMinutes / e.reps) * e.repsDone)
  return undefined
}

/** True when the day has no event-history records at all (saved before real times were recorded). */
function isPreRecordDay(date: string, explicitEvents?: DayEvent[]): boolean {
  const evs = explicitEvents ? explicitEvents.filter(e => e.date === date) : eventsNow(date, date)
  return !evs.some(aboutTasks)
}

/** The log of a day with, for each task, whether it was done inside another one. */
const dayLog = (d: Day, realByDateItem?: Map<string, number>, explicitEvents?: DayEvent[]) => {
  const items = d.items.filter(i => !i.draft)
  const preRecord = isPreRecordDay(d.date, explicitEvents)
  return dayToLog(d).map((e, i) => {
    const item = items[i]
    let entry = e
    if (realByDateItem && item) {
      const measured = realByDateItem.get(d.date + '|' + item.id)
      const actualMinutes =
        measured !== undefined ? Math.round(measured) : preRecord ? legacyMinutes(e) : undefined
      entry = { ...e, actualMinutes }
    } else if (preRecord && e.actualMinutes === undefined) {
      const m = legacyMinutes(e)
      if (m !== undefined) entry = { ...e, actualMinutes: m }
    }
    return { e: entry, item, inside: !!item?.parent, preRecord }
  })
}

/** The real minutes of a day, and of each of its tasks that was timed (or kept from before event recording). */
export function realTime(d: Day): { total: number; byItem: Map<string, number> } {
  const byItem = new Map<string, number>()
  let total = 0
  for (const { e, item, inside } of dayLog(d)) {
    if (e.actualMinutes === undefined) continue
    byItem.set(item.id, e.actualMinutes)
    if (!inside) total += e.actualMinutes
  }
  return { total, byItem }
}

/** Days that were used at all (started, or something ticked). */
export const usedDay = (d: Day) =>
  !!(d.startedAt || d.items.some(i => !i.draft && (i.status !== 'todo' || (i.repsDone || 0) > 0)))

/** Last `n` calendar days ending at `today` (YYYY-MM-DD), oldest first; n = 0 means all saved days. */
export function rangeDates(today: string, n: number, saved: string[]): string[] {
  if (!n) return saved.filter(d => d <= today).sort()
  const out: string[] = [],
    [y, m, dd] = today.split('-').map(Number)
  for (let i = n - 1; i >= 0; i--) {
    const t = new Date(y, m - 1, dd - i)
    out.push(
      t.getFullYear() +
        '-' +
        String(t.getMonth() + 1).padStart(2, '0') +
        '-' +
        String(t.getDate()).padStart(2, '0'),
    )
  }
  return out
}

export interface PlanVsActualRow {
  key: string
  label: string
  planned: number
  actual: number
  runs: number
  /** actual minus planned in minutes (+ = took longer than planned) */
  diff: number
}

export interface HourBucket {
  hour: number
  minutes: number
  count: number
  level: 0 | 1 | 2 | 3 | 4
}

export interface DayPartTotal {
  key: 'night' | 'morning' | 'afternoon' | 'evening'
  minutes: number
  pct: number
}

export interface HourlyHeatmap {
  hours: HourBucket[]
  totalMinutes: number
  peakHour: number | null
  peakWindow: { start: number; end: number; minutes: number } | null
  parts: DayPartTotal[]
}

export interface ActivitySpark {
  key: string
  label: string
  minutes: number
  done: number
  days: number
  /** One point per date in the requested range, oldest first. */
  points: { date: string; minutes: number; done: number }[]
}

/** Spread a [startMs, endMs] span across the 24 local hours of the day (0..23). */
function addSpanToHours(mins: number[], counts: number[], startMs: number, endMs: number) {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return
  // Cap runaway sessions at 12 hours so a forgotten timer doesn't paint all 24h flat.
  const clampedEnd = Math.min(endMs, startMs + 12 * 3600000)
  const seen = new Set<number>()
  let cur = startMs
  while (cur < clampedEnd) {
    const d = new Date(cur)
    const h = d.getHours()
    const nextHour = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1, 0, 0, 0).getTime()
    const segEnd = Math.min(clampedEnd, nextHour)
    const segMin = (segEnd - cur) / 60000
    if (segMin > 0) {
      mins[h] += segMin
      seen.add(h)
    }
    cur = segEnd
  }
  for (const h of seen) counts[h]++
}

/** 0 to 24 hour heat map of when recorded activity happens across the selected dates. */
export function hourlyHeatmap(
  dates: string[],
  byDate: Map<string, Day>,
  explicitEvents?: DayEvent[],
): HourlyHeatmap {
  const mins = Array<number>(24).fill(0)
  const counts = Array<number>(24).fill(0)
  const dateSet = new Set(dates)
  const evs = (explicitEvents ?? eventsNow()).filter(e => dateSet.has(e.date))
  const eventDates = new Set(evs.map(e => e.date))

  for (const s of sessionsFrom(evs)) {
    if (s.parent || !dateSet.has(s.date)) continue
    addSpanToHours(mins, counts, s.start, s.end)
  }

  // Fallback for pre-record days (zero events on that date) using saved startAt/doneAt timestamps.
  for (const date of dates) {
    if (eventDates.has(date)) continue
    const day = byDate.get(date)
    if (!day || !usedDay(day)) continue
    for (const item of day.items) {
      if (item.draft || item.parent || isFreeTime(item)) continue
      if (item.status !== 'done') continue
      const end = item.doneAt
      if (unsureTimes(item)) continue
      const start = item.startAt ?? (end ? end - Math.max(1, item.m) * 60000 : undefined)
      if (start && end && end > start) addSpanToHours(mins, counts, start, end)
    }
  }

  const rounded = mins.map(m => Math.round(m))
  const maxMin = Math.max(0, ...rounded)
  const totalMinutes = rounded.reduce((a, b) => a + b, 0)
  const hours: HourBucket[] = rounded.map((m, hour) => {
    let level: 0 | 1 | 2 | 3 | 4 = 0
    if (m > 0 && maxMin > 0) {
      const r = m / maxMin
      level = r >= 0.75 ? 4 : r >= 0.45 ? 3 : r >= 0.2 ? 2 : 1
    }
    return { hour, minutes: m, count: counts[hour], level }
  })

  let peakHour: number | null = null
  if (maxMin > 0) {
    for (const b of hours) {
      if (peakHour === null || b.minutes > hours[peakHour].minutes) peakHour = b.hour
    }
  }

  let peakWindow: { start: number; end: number; minutes: number } | null = null
  if (totalMinutes > 0) {
    let bestStart = 0
    let bestSum = -1
    for (let h = 0; h < 24; h++) {
      const sum = rounded[h] + rounded[(h + 1) % 24] + rounded[(h + 2) % 24]
      if (sum > bestSum) {
        bestSum = sum
        bestStart = h
      }
    }
    if (bestSum > 0) peakWindow = { start: bestStart, end: (bestStart + 3) % 24, minutes: bestSum }
  }

  const sumRange = (a: number, b: number) => {
    let s = 0
    for (let h = a; h < b; h++) s += rounded[h]
    return s
  }
  const rawParts: [DayPartTotal['key'], number][] = [
    ['morning', sumRange(6, 12)],
    ['afternoon', sumRange(12, 18)],
    ['evening', sumRange(18, 24)],
    ['night', sumRange(0, 6)],
  ]
  const parts: DayPartTotal[] = rawParts.map(([key, minutes]) => ({
    key,
    minutes,
    pct: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
  }))

  return { hours, totalMinutes, peakHour, peakWindow, parts }
}

/** Per-activity daily series across `dates`, for drawing small graphs per activity. */
export function activitySeries(
  dates: string[],
  byDate: Map<string, Day>,
  explicitEvents?: DayEvent[],
): ActivitySpark[] {
  let realByDateItem: Map<string, number> | undefined
  if (explicitEvents) {
    realByDateItem = new Map<string, number>()
    for (const s of sessionsFrom(explicitEvents)) {
      const k = s.date + '|' + s.itemId
      realByDateItem.set(k, (realByDateItem.get(k) || 0) + s.minutes)
    }
  }
  const idxOf = new Map(dates.map((d, i) => [d, i]))
  const map = new Map<
    string,
    {
      key: string
      label: string
      minutes: number
      done: number
      daySet: Set<string>
      points: { date: string; minutes: number; done: number }[]
    }
  >()

  const get = (key: string, label: string) => {
    let row = map.get(key)
    if (!row) {
      row = {
        key,
        label,
        minutes: 0,
        done: 0,
        daySet: new Set<string>(),
        points: dates.map(date => ({ date, minutes: 0, done: 0 })),
      }
      map.set(key, row)
    }
    return row
  }

  for (const date of dates) {
    const day = byDate.get(date)
    if (!day || !usedDay(day)) continue
    const di = idxOf.get(date)!
    for (const { e, inside } of dayLog(day, realByDateItem, explicitEvents)) {
      const s = inside ? 0 : spent(e)
      if (!s && e.status !== 'done') continue
      const row = get(e.module, e.name)
      row.minutes += s
      if (e.status === 'done') row.done++
      row.daySet.add(date)
      row.points[di].minutes += s
      if (e.status === 'done') row.points[di].done++
    }
  }

  return [...map.values()]
    .map(({ daySet, ...rest }) => ({ ...rest, days: daySet.size }))
    .filter(r => r.minutes > 0 || r.done > 0)
    .sort((a, b) => b.minutes - a.minutes || b.done - a.done)
}

/** Compare planned vs actual measured minutes per activity (only entries with measured actualMinutes). */
export function plannedVsActual(log: LogEntry[]): PlanVsActualRow[] {
  const by = new Map<string, PlanVsActualRow>()
  for (const e of log) {
    if (e.actualMinutes === undefined || e.actualMinutes <= 0 || e.plannedMinutes <= 0) continue
    const cur = by.get(e.module) || {
      key: e.module,
      label: e.name,
      planned: 0,
      actual: 0,
      runs: 0,
      diff: 0,
    }
    cur.planned += e.plannedMinutes
    cur.actual += e.actualMinutes
    cur.runs++
    cur.diff = Math.round(cur.actual - cur.planned)
    by.set(e.module, cur)
  }
  return [...by.values()].sort((a, b) => b.actual - a.actual || b.planned - a.planned)
}

export function computeStats(
  dates: string[],
  byDate: Map<string, Day>,
  tagsOrEvents?: Settings['tags'] | DayEvent[],
  maybeEvents?: DayEvent[],
): Stats {
  const tags = Array.isArray(tagsOrEvents) ? undefined : tagsOrEvents
  const events = Array.isArray(tagsOrEvents) ? tagsOrEvents : maybeEvents
  const days: DayStat[] = [],
    log: LogEntry[] = []
  const mod = new Map<string, Group & { dates: Set<string> }>(),
    det = new Map<string, Group & { dates: Set<string> }>()
  const add = (map: typeof mod, key: string, label: string, e: LogEntry, s: number) => {
    const g = map.get(key) || {
      key,
      label,
      minutes: 0,
      done: 0,
      reps: 0,
      days: 0,
      said: 0,
      dates: new Set<string>(),
    }
    g.minutes += s
    if (e.status === 'done') g.done++
    g.reps += e.repsDone || 0
    if (e.actualMinutes === undefined) g.said += e.reportedMinutes || 0
    if (s || e.status === 'done') g.dates.add(e.date)
    map.set(key, g)
  }

  let realByDateItem: Map<string, number> | undefined
  if (events) {
    realByDateItem = new Map<string, number>()
    for (const s of sessionsFrom(events)) {
      const k = s.date + '|' + s.itemId
      realByDateItem.set(k, (realByDateItem.get(k) || 0) + s.minutes)
    }
  }

  for (const date of dates) {
    const d = byDate.get(date)
    const st: DayStat = { date, minutes: 0, done: 0, dropped: 0, notReached: 0, untimed: 0 }
    if (d && usedDay(d)) {
      for (const { e, item, inside } of dayLog(d, realByDateItem, events)) {
        log.push(e)
        const s = inside ? 0 : spent(e)
        st.minutes += s
        if (e.status === 'done') {
          st.done++
          if (e.actualMinutes === undefined && !inside) st.untimed++
        } else if (e.status === 'dropped') st.dropped++
        else st.notReached++
        if (s || e.status === 'done') {
          add(mod, e.module, e.name, e, s)
          const tag = item && tagOf(tags, item)
          if (tag) add(det, e.module + '|#' + tag.id, e.name + ' · ' + tag.t, e, s)
          for (const [k, v] of Object.entries(e.values || {}))
            add(
              det,
              e.module + '|' + k + '|' + String(v),
              e.name + ' · ' + (Array.isArray(v) ? v.join(', ') : v),
              e,
              s,
            )
        }
      }
      const last = Math.max(0, ...d.items.filter(i => i.status === 'done' && i.doneAt).map(i => i.doneAt!))
      if (d.plannedEnd && last && !d.items.some(i => i.status === 'todo' && !isFreeTime(i)))
        st.late = Math.round((last - d.plannedEnd) / 60000)
    }
    days.push(st)
  }
  const fin = (m: typeof mod) =>
    [...m.values()]
      .map(({ dates, ...g }) => ({ ...g, days: dates.size }))
      .filter(g => g.minutes > 0 || g.done > 0)
      .sort((a, b) => b.minutes - a.minutes || b.done - a.done)
  return {
    days,
    log,
    minutes: days.reduce((a, d) => a + d.minutes, 0),
    said: [...mod.values()].reduce((a, g) => a + g.said, 0),
    done: days.reduce((a, d) => a + d.done, 0),
    dropped: days.reduce((a, d) => a + d.dropped, 0),
    notReached: days.reduce((a, d) => a + d.notReached, 0),
    untimed: days.reduce((a, d) => a + d.untimed, 0),
    modules: fin(mod),
    details: fin(det),
  }
}
