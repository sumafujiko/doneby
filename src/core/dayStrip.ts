// The day as a strip from one night to the next: where wake-up, bedtime and tasks stand on it. Minutes of the day in
// (0 to 1439), a place on the strip out (0 to 1439 from its left edge). Pure.
export const DAY_MIN = 1440
/** Wake-up and bedtime can't be dragged closer than this: their grips would lie on each other. */
export const APART = 240
const wrap = (m: number) => ((m % DAY_MIN) + DAY_MIN) % DAY_MIN

/** Where the strip begins: a whole hour in the middle of the night, so both nights show, for night shifts too. */
export function stripFrom(wake: number, bed: number): number {
  const sleep = wrap(wake - bed)
  return wrap(Math.floor((bed + sleep / 2) / 60) * 60)
}
export const placeOn = (min: number, from: number) => wrap(min - from)
export const timeAt = (place: number, from: number) => wrap(place + from)
/** The time a grip gets when it is dragged to a place: in steps of 5, on its own side of the other one. */
export function dragTo(
  which: 'wake' | 'bed',
  place: number,
  o: { wake: number; bed: number; from: number },
): number {
  const other = placeOn(which === 'wake' ? o.bed : o.wake, o.from),
    [lo, hi] = which === 'wake' ? [0, other - APART] : [other + APART, DAY_MIN - 5],
    p = Math.round(place / 5) * 5
  return timeAt(Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), p)), o.from)
}
export const awakeMin = (wake: number, bed: number) => wrap(bed - wake)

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
