// Stats from the log: no DOM, so the dashboard, exports and a future app can share it.
// "Time spent" on a card = its measured time when it was timed, else its planned time once done;
// a rep card that wasn't finished counts the reps that were done.
import type { LogEntry } from './format'
import type { Day } from './types'
import { dayToLog } from './exchange'

export interface DayStat {
  date: string
  minutes: number
  done: number
  dropped: number
  notReached: number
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
  modules: Group[]
  details: Group[]
}

export function spent(e: LogEntry): number {
  if (e.status === 'done') return e.actualMinutes ?? e.plannedMinutes
  if (e.reps && e.repsDone) return Math.round((e.plannedMinutes / e.reps) * e.repsDone)
  return 0
}

/** Days that were used at all (started, or something ticked). */
export const usedDay = (d: Day) =>
  !!(d.startedAt || d.items.some(i => i.status !== 'todo' || (i.repsDone || 0) > 0))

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

export function computeStats(dates: string[], byDate: Map<string, Day>): Stats {
  const days: DayStat[] = [],
    log: LogEntry[] = []
  const mod = new Map<string, Group & { dates: Set<string> }>(),
    det = new Map<string, Group & { dates: Set<string> }>()
  const add = (map: typeof mod, key: string, label: string, e: LogEntry) => {
    const g = map.get(key) || { key, label, minutes: 0, done: 0, reps: 0, days: 0, dates: new Set<string>() }
    const s = spent(e)
    g.minutes += s
    if (e.status === 'done') g.done++
    g.reps += e.repsDone || 0
    if (s) g.dates.add(e.date)
    map.set(key, g)
  }
  for (const date of dates) {
    const d = byDate.get(date)
    const st: DayStat = { date, minutes: 0, done: 0, dropped: 0, notReached: 0 }
    if (d && usedDay(d)) {
      const L = dayToLog(d)
      log.push(...L)
      for (const e of L) {
        st.minutes += spent(e)
        if (e.status === 'done') st.done++
        else if (e.status === 'dropped') st.dropped++
        else st.notReached++
        if (spent(e) || e.status === 'done') {
          add(mod, e.module, e.name, e)
          for (const [k, v] of Object.entries(e.values || {}))
            add(
              det,
              e.module + '|' + k + '|' + String(v),
              e.name + ' · ' + (Array.isArray(v) ? v.join(', ') : v),
              e,
            )
        }
      }
      const last = Math.max(0, ...d.items.filter(i => i.status === 'done' && i.doneAt).map(i => i.doneAt!))
      if (d.plannedEnd && last && !d.items.some(i => i.status === 'todo'))
        st.late = Math.round((last - d.plannedEnd) / 60000)
    }
    days.push(st)
  }
  const fin = (m: typeof mod) =>
    [...m.values()]
      .map(({ dates, ...g }) => ({ ...g, days: dates.size }))
      .filter(g => g.minutes > 0 || g.done > 0)
      .sort((a, b) => b.minutes - a.minutes)
  return {
    days,
    log,
    minutes: days.reduce((a, d) => a + d.minutes, 0),
    done: days.reduce((a, d) => a + d.done, 0),
    dropped: days.reduce((a, d) => a + d.dropped, 0),
    notReached: days.reduce((a, d) => a + d.notReached, 0),
    modules: fin(mod),
    details: fin(det),
  }
}
