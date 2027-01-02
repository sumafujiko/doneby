// Trophies, worked out from the saved days each time and never stored: two devices that have the same days have the
// same trophies, and syncing can't count one twice. Pure, zero-DOM.
//
// A day counts when at least 3 of its tasks are not optional and all of those are done. Only tasks that were planned
// before they were done count (Item.logged); days from before that mark was there keep what they earned. Days in a row that count make a
// streak of up to 7: days 1 to 3 give bronze, 4 and 5 silver, 6 and 7 gold, and day 7 a platinum on top. After day 7 it
// starts again, and so it does after a day that doesn't count.
import { shiftDate } from './history'
import { isOptional } from './kind'
import type { Day } from './types'

export type Tier = 'bronze' | 'silver' | 'gold' | 'platinum'
export const TIERS: readonly Tier[] = ['bronze', 'silver', 'gold', 'platinum']
/** What the day needs at least. */
export const MIN_TASKS = 3

type Dayish = Pick<Day, 'items' | 'blocks'> & { date?: string }

export function dayCounts(day?: Dayish | null): boolean {
  if (!Array.isArray(day?.items)) return false
  // a task taken off the day is no longer part of it
  // and what was only logged afterwards was never one to finish
  const real = day.items.filter(
    i => !i.draft && !i.logged && i.status !== 'dropped' && !isOptional(i, day.blocks),
  )
  return real.length >= MIN_TASKS && real.every(i => i.status === 'done')
}

/** What a day gives by its place in the streak, 1 to 7. */
export const tiersOf = (place: number): Tier[] =>
  place >= 7 ? ['gold', 'platinum'] : [place >= 6 ? 'gold' : place >= 4 ? 'silver' : 'bronze']

export interface DayTrophy {
  /** its day in the streak, 1 to 7 */
  place: number
  tiers: Tier[]
}

/** The trophies of every day up to `today`. Today counts once it is done, and until then it breaks nothing. */
export function trophies(days: Iterable<Dayish | null | undefined>, today: string): Map<string, DayTrophy> {
  const good = new Set<string>()
  for (const d of days) if (d?.date && d.date <= today && dayCounts(d)) good.add(d.date)
  const out = new Map<string, DayTrophy>()
  for (const date of [...good].sort()) {
    const before = out.get(shiftDate(date, -1))?.place ?? 0,
      place = (before % 7) + 1
    out.set(date, { place, tiers: tiersOf(place) })
  }
  return out
}

export function countTrophies(all: Map<string, DayTrophy>): Record<Tier, number> {
  const n = { bronze: 0, silver: 0, gold: 0, platinum: 0 }
  for (const t of all.values()) for (const tier of t.tiers) n[tier]++
  return n
}

/** How a day stands: does it count, and how many tasks are on it. */
export interface DayStand {
  counts: boolean
  tasks: number
}
export const standOf = (d: Day): DayStand => ({
  counts: dayCounts(d),
  tasks: d.items.filter(i => i.status !== 'dropped').length,
})
/** A trophy is for finishing the last task. A day that only counts because the open ones were taken off is no moment. */
export const justEarned = (was: DayStand, now: DayStand) =>
  now.counts && !was.counts && now.tasks >= was.tasks
