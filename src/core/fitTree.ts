// How high the leaves of Focus's tree are in Activity (features/spine/scale.ts): as long as their time as far as it goes,
// but never too low to read and never so high that one long task pushes the rest away. Pure, no DOM.
export interface FitRow {
  min: number
  done?: boolean
  /** fills the remaining gap (e.g. YouTube): real leaf, lighter cap than a must-do */
  fill?: boolean
  /** pure free-time strip: capped compactly so bedtime stays close under the plan */
  free?: boolean
}
/** px a leaf may be high, at least and at most. Finished ones stay visible, but smaller. */
export const LEAF_PX = { todo: [66, 190], done: [46, 96] } as const
/** px bounds for filling tasks and free-time strips in Activity view. */
export const FILL_PX = [52, 108] as const
export const FREE_PX = [36, 60] as const
/** px a minute, at least and at most */
const PPM = [0.2, 4] as const

/** One height for each row: together they fill `height`, as far as the bounds let them. */
export function fitTree(rows: FitRow[], height: number): number[] {
  const boundsOf = (r: FitRow) => (r.free ? FREE_PX : r.fill ? FILL_PX : LEAF_PX[r.done ? 'done' : 'todo'])
  const lay = (ppm: number) =>
    rows.map(r => {
      const [lo, hi] = boundsOf(r)
      return Math.round(Math.max(lo, Math.min(hi, r.min * ppm)))
    })
  let [lo, hi]: [number, number] = [...PPM]
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (lay(mid).reduce((a, h) => a + h, 0) <= height) lo = mid
    else hi = mid
  }
  return lay(lo)
}
/** Free time between two leaves: seen, but a long one never leaves a hole. */
export const gapPx = (min: number) => (min > 0 ? Math.round(Math.min(56, 8 + min * 0.4)) : 0)
