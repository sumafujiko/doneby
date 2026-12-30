// Stats from the log: no DOM, so the dashboard, exports and a future app can share it.
// On recorded days (days with history events), "Time spent" is only ever time that was measured
// (events.ts sessionsFrom, by way of dayToLog): a task ticked off without play counts as done, not real time.
// Days saved before real times were recorded (zero events on that date) keep the times they showed before,
// so older history never turns into "not timed".
// A task done inside another one (`parent`) is already part of that one's time: it is left out of every total.
import type { LogEntry } from './format'
import type { Day, Settings } from './types'
import { type DayEvent, eventsNow, sessionsFrom } from './events'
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
}
export interface Stats {
  days: DayStat[]
  log: LogEntry[]
  minutes: number
  done: number
  dropped: number
  notReached: number
  untimed: number
  modules: Group[]
  details: Group[]
}

/** The measured minutes of a task; 0 when it was never timed. */
export const spent = (e: LogEntry): number => e.actualMinutes ?? 0

/** Pre-record fallback for days saved before event history existed: keeps the time Stats showed before. */
function legacyMinutes(e: LogEntry): number | undefined {
  if (e.actualMinutes !== undefined) return e.actualMinutes
  if (e.status === 'done') return e.plannedMinutes
  if (e.reps && e.repsDone) return Math.round((e.plannedMinutes / e.reps) * e.repsDone)
  return undefined
}

/** True when the day has no event-history records at all (saved before real times were recorded). */
function isPreRecordDay(date: string, explicitEvents?: DayEvent[]): boolean {
  const evs = explicitEvents ? explicitEvents.filter(e => e.date === date) : eventsNow(date, date)
  return evs.length === 0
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
    const g = map.get(key) || { key, label, minutes: 0, done: 0, reps: 0, days: 0, dates: new Set<string>() }
    g.minutes += s
    if (e.status === 'done') g.done++
    g.reps += e.repsDone || 0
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
    done: days.reduce((a, d) => a + d.done, 0),
    dropped: days.reduce((a, d) => a + d.dropped, 0),
    notReached: days.reduce((a, d) => a + d.notReached, 0),
    untimed: days.reduce((a, d) => a + d.untimed, 0),
    modules: fin(mod),
    details: fin(det),
  }
}
