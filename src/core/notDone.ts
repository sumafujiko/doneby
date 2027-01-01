// "Not done" is information. A task that was planned and never begun stays on its day as not done: it is never carried to
// the next day, and nothing offers to. All of it is worked out from what a day keeps anyway; no field says "not done".
// Free and optional tasks are never not done. What was seen here only says what happened, never why. Pure, no DOM.
import { isFreeTime } from './freetime.ts'
import { isOptional } from './kind.ts'
import { shiftDate } from './history.ts'
import { usedDay } from './stats.ts'
import { totalMinutes } from './reps.ts'
import type { Day, Item } from './types'

/** How a task of a day that is over ended. `part`: begun, not finished. `left`: free or optional, and not done. */
export type Ending = 'done' | 'part' | 'not' | 'skipped' | 'left'
const isCounter = (it: Item) => it.type === 'counter' || (!it.type && !it.reps && (it.goal || 0) > 0)
/** `minutes`: what its clock measured. */
export function endingOf(it: Item, day: Pick<Day, 'blocks'>, minutes = 0): Ending {
  if (it.status === 'done') return 'done'
  if (it.status === 'dropped') return 'skipped'
  if (minutes >= 1 || it.repsDone || it.count || it.held || it.checks?.some(c => c.ok)) return 'part'
  return isFreeTime(it) || isOptional(it, day.blocks) || isCounter(it) ? 'left' : 'not'
}
/** How far a task got that was begun and not finished: sets, a count or steps, else minutes. */
export function howFar(
  it: Item,
  minutes = 0,
): { n: number; m: number; of: 'sets' | 'count' | 'steps' | 'min' } {
  if (it.reps && it.repsDone) return { n: it.repsDone, m: it.reps, of: 'sets' }
  if (it.goal && it.count) return { n: it.count, m: it.goal, of: 'count' }
  const ok = it.checks?.filter(c => c.ok).length
  if (ok) return { n: ok, m: it.checks!.length, of: 'steps' }
  return { n: Math.round(minutes || (it.held?.ms || 0) / 60_000), m: totalMinutes(it, 0), of: 'min' }
}

// ---- planned and done ----
export type Part = 'morning' | 'midday' | 'evening'
/** The evening begins at this hour; the morning ends at noon. */
export const EVENING = 19
export const partOf = (hour: number): Part => (hour < 12 ? 'morning' : hour < EVENING ? 'midday' : 'evening')
export interface Planned {
  date: string
  /** hours since the day's midnight, past 24 at night; undefined: nobody knows */
  hour?: number
  /** the activity, or the name of a task without one */
  key: string
  label: string
  done: boolean
}
const H = 3_600_000
const midnight = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).getTime()
}
/**
 * What a day planned, and when. A fixed or soft time is what it says; the others follow each other from the day's start
 * in the order they were planned (`order`), not in the order they were finished.
 */
export function plannedOn(
  day: Day,
  nameOf: (it: Item) => { key: string; label: string },
  order: Map<string, number> = new Map(),
): Planned[] {
  const list = day.items.filter(i => !i.draft && !i.parent && i.status !== 'dropped' && !isFreeTime(i)),
    at = new Map(list.map((i, n) => [i, order.get(i.id) ?? n])),
    zero = midnight(day.date),
    gap = (day.gap ?? 5) * 60_000
  let t = day.planStart || day.startedAt || day.wokeAt || 0
  const out: Planned[] = []
  for (const it of [...list].sort((a, b) => at.get(a)! - at.get(b)!)) {
    const when = it.at ?? it.around ?? (t || undefined)
    if (when) t = Math.max(t, when) + totalMinutes(it, it.rest ?? 5) * 60_000 + gap
    // told afterwards: it was never a plan. Free and optional ones are nobody's promise
    if (it.known || isOptional(it, day.blocks) || (isCounter(it) && it.status !== 'done')) continue
    out.push({
      date: day.date,
      ...(when ? { hour: (when - zero) / H } : {}),
      ...nameOf(it),
      done: it.status === 'done',
    })
  }
  return out
}

export interface Tally {
  key: string
  label: string
  planned: number
  done: number
  days: number
}
export interface PlannedDone {
  /** days with something planned, and how many it takes before anything is said */
  days: number
  missing: number
  planned: number
  done: number
  parts: Tally[]
  /** Monday first */
  weekdays: Tally[]
  activities: Tally[]
  pattern?: Pattern
}
/** About `n` things are planned in this part of a day, and `m` of them get done. */
export interface Pattern {
  part: Part
  n: number
  m: number
}
export const NEED = 7
/** How far back it looks: what was true half a year ago says little about now. */
export const WEEKS = 8

const tally = (list: Planned[], key: string, label: string): Tally => ({
  key,
  label,
  planned: list.length,
  done: list.filter(p => p.done).length,
  days: new Set(list.map(p => p.date)).size,
})
/** The part of the day where the most of what is planned stays undone, if that happens again and again. */
function patternIn(parts: Tally[]): Pattern | undefined {
  return parts
    .filter(p => p.days >= 5 && p.planned / p.days >= 1.5 && p.done / p.planned <= 0.5)
    .map(p => ({ part: p.key as Part, n: Math.round(p.planned / p.days), m: Math.round(p.done / p.days) }))
    .filter(p => p.m < p.n)
    .sort((a, b) => b.n - b.m - (a.n - a.m))[0]
}
/** Over the last weeks up to yesterday; days on which doneby wasn't used say nothing about that day. */
export function plannedDone(
  days: Iterable<Day>,
  today: string,
  nameOf: (it: Item) => { key: string; label: string },
  orderOf: (date: string) => Map<string, number> = () => new Map(),
): PlannedDone {
  const from = shiftDate(today, -7 * WEEKS),
    all: Planned[] = []
  for (const d of days)
    if (d.date < today && d.date >= from && usedDay(d)) all.push(...plannedOn(d, nameOf, orderOf(d.date)))
  const n = new Set(all.map(p => p.date)).size,
    parts = (['morning', 'midday', 'evening'] as const).map(k =>
      tally(
        all.filter(p => p.hour !== undefined && partOf(p.hour) === k),
        k,
        k,
      ),
    ),
    weekdays = Array.from({ length: 7 }, (_, i) =>
      tally(
        all.filter(p => (new Date(midnight(p.date)).getDay() + 6) % 7 === i),
        String(i),
        '',
      ),
    ),
    acts = [...new Set(all.map(p => p.key))]
      .map(k => {
        const mine = all.filter(p => p.key === k)
        return tally(mine, k, mine.at(-1)!.label)
      })
      .filter(a => a.planned >= 3)
      .sort((a, b) => b.planned - a.planned)
      .slice(0, 8)
  const enough = n >= NEED
  return {
    days: n,
    missing: Math.max(0, NEED - n),
    planned: all.length,
    done: all.filter(p => p.done).length,
    parts,
    weekdays,
    activities: acts,
    ...(enough ? { pattern: patternIn(parts) } : {}),
  }
}
