// Calendar heatmap, streaks, historical day summaries, and universal numeric detail totals (Phase 9).
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import { isFreeTime } from './freetime.ts'
import { isOptional } from './kind.ts'
import { countOf, typeOf } from './taskType.ts'
import type { Day, Item } from './types'

export interface CalCell {
  date: string // YYYY-MM-DD
  day: number
  inMonth: boolean
}

export interface DayHeat {
  done: number
  total: number
  minutes: number
  /** 0 = unused, 1..4 = increasing completion/time intensity */
  level: 0 | 1 | 2 | 3 | 4
}

export interface StreakInfo {
  current: number
  longest: number
  activeDays: number
}

export interface DetailTotal {
  key: string
  label: string
  total: number
  entries: number
}

export type CalendarDayKind = 'future-planned' | 'future-empty' | 'today' | 'past-active' | 'past-empty'

export interface CalendarDaySummary {
  kind: CalendarDayKind
  isFuture: boolean
  /** Number of non-dropped, non-draft planned items on this date. */
  planned: number
  /** Planned duration (minutes) across non-dropped, non-draft items on this date. */
  plannedMinutes: number
  /** Heatmap metrics (always zeroed to level 0 for future dates so upcoming plans never count as completed). */
  heat: DayHeat
}

const pad2 = (n: number) => (n < 10 ? '0' + n : String(n))
export const fmtDate = (y: number, m: number, d: number) => y + '-' + pad2(m) + '-' + pad2(d)

/** Shift a YYYY-MM-DD date string by `deltaDays` calendar days. */
export function shiftDate(date: string, deltaDays: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const t = new Date(y, m - 1, d + deltaDays)
  return fmtDate(t.getFullYear(), t.getMonth() + 1, t.getDate())
}

/** The seven days of the week `date` is in, Monday to Sunday. */
export function weekDates(date: string): string[] {
  const [y, m, d] = date.split('-').map(Number),
    monday = shiftDate(date, -((new Date(y, m - 1, d).getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => shiftDate(monday, i))
}

/** The same day `n` months on, or the last one of that month where it has no such day. */
export function shiftMonth(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number),
    last = new Date(y, m + n, 0)
  return fmtDate(last.getFullYear(), last.getMonth() + 1, Math.min(d, last.getDate()))
}

/** Build a Monday-first calendar grid (35 or 42 cells) for `year` and 1-based `month`. */
export function monthGrid(year: number, month: number): CalCell[] {
  const first = new Date(year, month - 1, 1)
  const startDow = (first.getDay() + 6) % 7 // 0 = Mon .. 6 = Sun
  const daysInMonth = new Date(year, month, 0).getDate()
  const totalCells = startDow + daysInMonth <= 35 ? 35 : 42
  const out: CalCell[] = []
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, month - 1, 1 - startDow + i)
    const y = dt.getFullYear(),
      m = dt.getMonth() + 1,
      d = dt.getDate()
    out.push({ date: fmtDate(y, m, d), day: d, inMonth: y === year && m === month })
  }
  return out
}

/**
 * Compute heat level (0..4) and summary counts for one saved day without mutating it. `real` is the measured time of
 * the day (stats.ts realTime); without it the minutes are the planned ones of what was done.
 * A task done during another one (`parent`) counts as a task of its own; its minutes are the outer one's already.
 */
export function dayHeat(d?: Day, real?: number): DayHeat {
  if (!d) return { done: 0, total: 0, minutes: 0, level: 0 }
  let done = 0,
    total = 0,
    plannedDoneMin = 0
  for (const it of d.items || []) {
    // free and optional tasks that were left are not missing
    if (
      it.status === 'dropped' ||
      it.draft ||
      (it.status === 'todo' && (isFreeTime(it) || (isOptional(it, d.blocks) && !it.repsDone)))
    )
      continue
    total++
    if (it.status === 'done') done++
    if (it.parent) continue
    if (it.status === 'done') {
      const reps = it.reps && it.reps > 0 ? it.reps : 1
      plannedDoneMin += it.m * reps
    } else if (it.reps && it.repsDone) {
      plannedDoneMin += it.m * it.repsDone
    }
  }
  const minutes = real !== undefined ? Math.round(real) : plannedDoneMin
  if (done === 0 && minutes === 0) return { done: 0, total, minutes: 0, level: 0 }
  const ratio = total > 0 ? done / total : 0
  const level: 1 | 2 | 3 | 4 =
    ratio >= 0.95 || minutes >= 180
      ? 4
      : ratio >= 0.65 || minutes >= 90
        ? 3
        : ratio >= 0.35 || minutes >= 40
          ? 2
          : 1
  return { done, total, minutes, level }
}

/**
 * Classify a calendar cell relative to `today` (YYYY-MM-DD) so future planned days
 * render as upcoming plans rather than missed past days and never report completion heat.
 */
export function classifyCalendarDay(date: string, today: string, d?: Day, real?: number): CalendarDaySummary {
  const raw = dayHeat(d, real)
  let plannedMinutes = 0
  for (const it of d?.items || []) {
    if (it.status === 'dropped' || it.draft || it.parent) continue
    const reps = it.reps && it.reps > 0 ? it.reps : 1
    plannedMinutes += it.m * reps
  }
  const isFuture = date > today
  if (isFuture) {
    return {
      kind: raw.total > 0 ? 'future-planned' : 'future-empty',
      isFuture: true,
      planned: raw.total,
      plannedMinutes,
      heat: { done: 0, total: raw.total, minutes: 0, level: 0 },
    }
  }
  const kind: CalendarDayKind =
    date === today ? 'today' : raw.done > 0 || raw.minutes > 0 ? 'past-active' : 'past-empty'
  return {
    kind,
    isFuture: false,
    planned: raw.total,
    plannedMinutes,
    heat: raw,
  }
}

/** A day in the month behind the date: all done, partly done (and how far), planned, or nothing there. */
export function dayMark(
  date: string,
  today: string,
  d?: Day,
): { kind: 'done' | 'part' | 'planned' | 'empty'; done: number; total: number; part: number } {
  const { done, total } = dayHeat(d)
  if (!total) return { kind: 'empty', done: 0, total: 0, part: 0 }
  // a day to come has nothing done yet, whatever its copy says
  if (date > today) return { kind: 'planned', done: 0, total, part: 0 }
  return { kind: done >= total ? 'done' : done ? 'part' : 'planned', done, total, part: done / total }
}

/** True when a day counts as active for streak tracking (at least one item or rep completed). */
export function isActiveDay(d?: Day): boolean {
  const h = dayHeat(d)
  return h.done > 0 || h.minutes > 0
}

/** Does the day keep a streak going? Only with something that was planned before it was done. */
export const keepsStreak = (d?: Day): boolean =>
  isActiveDay(d && d.items.some(i => i.logged) ? { ...d, items: d.items.filter(i => !i.logged) } : d)

/** Compute current and longest consecutive active-day streaks up to `today` (YYYY-MM-DD). */
export function computeStreaks(byDate: Map<string, Day>, today: string): StreakInfo {
  const active = [...byDate.entries()]
    .filter(([dt, d]) => dt <= today && keepsStreak(d))
    .map(([dt]) => dt)
    .sort()
  if (!active.length) return { current: 0, longest: 0, activeDays: 0 }
  const activeSet = new Set(active)

  // longest streak across all saved dates
  let longest = 1,
    run = 1
  for (let i = 1; i < active.length; i++) {
    if (shiftDate(active[i - 1], 1) === active[i]) {
      run++
      if (run > longest) longest = run
    } else {
      run = 1
    }
  }

  // current streak: active today, OR active yesterday (grace until today's first tick)
  let current = 0
  let cursor = activeSet.has(today) ? today : activeSet.has(shiftDate(today, -1)) ? shiftDate(today, -1) : ''
  while (cursor && activeSet.has(cursor)) {
    current++
    cursor = shiftDate(cursor, -1)
  }
  return { current, longest, activeDays: active.length }
}

/**
 * Sum numeric module details across saved days (skipping future dates when `today` is supplied). `counted` adds what
 * was counted elsewhere on a day (core/counters.ts); a detail named here is then left to it.
 */
export function computeNumericTotals(
  days: Day[],
  today?: string,
  counted?: { of(it: Item): boolean; on(d: Day): { id: string; label: string; n: number }[] },
): DetailTotal[] {
  const acc = new Map<string, DetailTotal>()
  const add = (key: string, label: string, val: number) => {
    if (!isFinite(val) || val === 0) return
    const cur = acc.get(key) || { key, label, total: 0, entries: 0 }
    cur.total = Math.round((cur.total + val) * 100) / 100
    cur.entries++
    acc.set(key, cur)
  }
  for (const d of days) {
    if (today && d.date > today) continue
    let hasCoffeeLeaf = false
    for (const it of d.items || []) {
      if (it.status === 'dropped' || it.draft) continue
      if (it.k === 'coffee' || (it.k === 'c' && it.t.trim().toLowerCase() === 'coffee')) hasCoffeeLeaf = true
      if (!counted?.of(it) && typeOf(it) === 'counter') {
        const n = countOf(it)
        if (n > 0) {
          const modName = it.t || it.k
          const lbl = it.unit ? modName + ' (' + it.unit + ')' : modName
          add(modName.toLowerCase() + '|count', lbl, n)
        }
      }
      if (!it.values || counted?.of(it)) continue
      const modName = it.t || it.k
      for (const [k, v] of Object.entries(it.values)) {
        if (typeof v === 'number' && isFinite(v)) add(modName.toLowerCase() + '|' + k, modName + ' · ' + k, v)
      }
    }
    if (counted) for (const c of counted.on(d)) add(c.id, c.label, c.n)
    else if (!hasCoffeeLeaf && d.coffee && d.coffee.length) {
      add('coffee|cups', 'Coffee · cups', d.coffee.length)
      const spend = d.coffee.reduce((s, c) => s + (c.p || 0), 0)
      if (spend > 0) add('coffee|spend', 'Coffee · spend', spend)
    }
  }
  return [...acc.values()].sort((a, b) => b.entries - a.entries || b.total - a.total)
}

/**
 * The days next to `view` on the continuous spine: the next one while it is no later than tomorrow, the one before
 * while it is no earlier than the oldest saved day (`first`; null = nothing saved, so no going back past today).
 */
export function neighbourDays(
  view: string,
  live: string,
  first: string | null,
): { prev: string | null; next: string | null } {
  const tomorrow = shiftDate(live, 1),
    p = shiftDate(view, -1)
  return {
    prev: p >= live || (first && p >= first) ? p : null,
    next: view < tomorrow ? shiftDate(view, 1) : null,
  }
}
