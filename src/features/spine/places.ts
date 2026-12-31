// Phones, Day and 24h: only clean blocks at their real times. Where finished tasks sit there, and in what order.
import { knownBy } from '../../core/honest'
import { topLevel } from '../../core/inside'
import { isFreeTime } from '../../core/freetime'
import { dur, isViewingPast, project, rest } from '../../core/plan'
import { totalMinutes } from '../../core/reps'
import { donePlaces, type TimeSpan } from '../../core/timeline'
import type { Item } from '../../core/types'
import { isPhone } from './dom'
import { level, scaleState } from './scaleState'

/** Is the tree drawn as clean blocks, to scale (phones, Day and 24h)? */
export const cleanScale = () => isPhone() && level() !== 'fit'

/** Does everything stand at its real time, finished tasks too (24h everywhere, Day on phones and under Focus)? */
export const clockScale = () =>
  cleanScale() || level() === 'day' || (scaleState.viewOnly && level() === 'hour')

/** How much room a finished task gets when nobody knows how long it was. */
const LOST_MIN = 10
/** When each finished task was, for the clean blocks. */
export const donePlacesOf = (items: Item[]): Record<string, TimeSpan> =>
  donePlaces(
    topLevel(items)
      .filter(i => i.status === 'done' && !i.draft)
      .map(i => ({
        id: i.id,
        doneAt: knownBy(i, 'e') === 'unknown' ? null : i.doneAt,
        startAt: i.startAt,
        min: knownBy(i, 'm') === 'unknown' ? LOST_MIN : totalMinutes(i, rest(i)),
        lost: knownBy(i, 'e') === 'unknown',
        lostAt: i.doneAt,
      })),
  )

/** Start and end of everything that has a time on the clean blocks. On a day that is over: only what was done. */
export function placesOf(items: Item[], p: ReturnType<typeof project>): Record<string, TimeSpan> {
  const out = donePlacesOf(items)
  if (!isViewingPast())
    for (const i of items)
      if (i.status === 'todo' && p.map[i.id] !== undefined)
        out[i.id] = { t0: p.map[i.id], t1: p.map[i.id] + dur(i) * 60_000 }
  return out
}

/** The items in the order of the clock; what has no time stays where it was, after the one before it. */
export function byClock(items: Item[], at: Record<string, TimeSpan>): Item[] {
  let last = -Infinity
  return items
    .map((it, ix) => ({ it, ix, t: at[it.id] ? (last = at[it.id].t0) : last }))
    .sort((a, b) => a.t - b.t || ix(a, b))
    .map(x => x.it)
}
const ix = (a: { it: Item; ix: number }, b: { it: Item; ix: number }) =>
  Number(isFreeTime(a.it)) - Number(isFreeTime(b.it)) || a.ix - b.ix
