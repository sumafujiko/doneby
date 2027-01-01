// The day as a strip from one night to the next: where wake-up, bedtime and tasks stand on it. Minutes of the day in
// (0 to 1439), a place on the strip out (0 to 1439 from its left edge). The strip has edges, the day has none: a grip
// that is pulled past one takes the strip along (slideTo), so every time can be reached. Pure.
export const DAY_MIN = 1440
/** The shortest day and the shortest night that can be dragged. */
export const APART = 30
const wrap = (m: number) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))
type Which = 'wake' | 'bed'
export interface StripAt {
  wake: number
  bed: number
  from: number
}

/** Where the strip begins: a whole hour (when there is one) in the middle of the night, so both nights show, for night shifts too. */
export function stripFrom(wake: number, bed: number): number {
  const sleep = wrap(wake - bed),
    middle = bed + sleep / 2,
    hour = wrap(Math.floor(middle / 60) * 60)
  // a night that is over within the hour is cut right in its middle
  return placeOn(wake, hour) < placeOn(bed, hour) ? hour : wrap(Math.round(middle / 5) * 5)
}
export const placeOn = (min: number, from: number) => wrap(min - from)
export const timeAt = (place: number, from: number) => wrap(place + from)

/**
 * The time a grip gets when it is dragged to a place, in steps of 5. A place past an edge (below 0, from 1440 on) is a
 * time too. Only the other one stops it: wake-up stays after the night before it, bedtime before the next one.
 */
export function dragTo(which: Which, place: number, o: StripAt): number {
  const w = placeOn(o.wake, o.from),
    b = placeOn(o.bed, o.from),
    // wake-up lies between the bedtime of the night before and the one of this day, bedtime between two wake-ups
    [lo, hi] = which === 'wake' ? [b - DAY_MIN + APART, b - APART] : [w + APART, w + DAY_MIN - APART]
  return timeAt(clamp(Math.round(place / 5) * 5, lo, hi), o.from)
}
/** Where the strip begins once the dragged grip is on it again: it moves only as far as it has to. */
export function slideTo(which: Which, time: number, o: StripAt): number {
  const w = placeOn(which === 'wake' ? time : o.wake, o.from),
    b = placeOn(which === 'bed' ? time : o.bed, o.from)
  if (w < b) return o.from
  // wake-up went over the left edge: it is the edge now; bedtime over the right one: it is the last thing on it
  return which === 'wake' ? wrap(time) : wrap(time + 5)
}
export const awakeMin = (wake: number, bed: number) => wrap(bed - wake)
/** How far the grips move apart so that both can be taken: `size` is the width of a grip in minutes of the strip. */
export function nudge(o: StripAt, size: number): number {
  const d = placeOn(o.bed, o.from) - placeOn(o.wake, o.from)
  return d >= 0 && d < size ? (size - d) / 2 : 0
}

export const COLS = 48
export const ROWS = 13
/** How high the day stands in each half hour, in cells: 0 while asleep, an arc from wake-up to bedtime. */
export function dayArc(wake: number, bed: number, from: number): number[] {
  const w = placeOn(wake, from),
    b = placeOn(bed, from)
  return Array.from({ length: COLS }, (_, c) => {
    const at = ((c + 0.5) * DAY_MIN) / COLS
    if (at < w || at >= b) return 0
    return 3 + Math.round((ROWS - 3) * Math.sin(((at - w) / (b - w)) * Math.PI))
  })
}
