// Today's tree on one screen (Play Focus, features/now/todayTree.ts): everything to scale as far as it goes, but never
// too low to read, so that the whole day fits the height there is. Pure, no DOM.
export interface FitRow {
  t0: number
  t1: number
  /** the least it may be high, px */
  low: number
}
export interface FitTree {
  y: { top: number; h: number }[]
  /** the height all of it takes: `height`, or more when even the smallest rows don't fit */
  total: number
  /** where a time is */
  at(t: number): number
}
/** px between two rows that follow each other straight away */
const GAP = 4

/** `rows` in time order; `end` closes the scale (the finish). */
export function fitTree(rows: FitRow[], end: number, height: number): FitTree {
  const lay = (ppm: number) => {
    let y = 0
    return rows.map((r, i) => {
      const h = Math.max(r.low, ((r.t1 - r.t0) / 6e4) * ppm),
        next = i + 1 < rows.length ? rows[i + 1].t0 : Math.max(end, r.t1),
        top = y
      y += h + Math.max(GAP, ((next - r.t1) / 6e4) * ppm)
      return { top, h }
    })
  }
  const size = (y: { top: number; h: number }[]) => (y.length ? y.at(-1)!.top + y.at(-1)!.h + GAP : 0)
  let lo = 0,
    hi = 40
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2
    if (size(lay(mid)) <= height) lo = mid
    else hi = mid
  }
  const y = lay(lo),
    total = Math.max(height, size(y))
  const stops: [number, number][] = rows.flatMap((r, i): [number, number][] => [
    [r.t0, y[i].top],
    [r.t1, y[i].top + y[i].h],
  ])
  if (rows.length) stops.push([Math.max(end, rows.at(-1)!.t1), size(y)])
  const at = (t: number) => {
    if (!stops.length || t <= stops[0][0]) return 0
    for (let i = 1; i < stops.length; i++) {
      const [a, ya] = stops[i - 1],
        [b, yb] = stops[i]
      if (t <= b) return b > a ? ya + ((t - a) / (b - a)) * (yb - ya) : yb
    }
    return stops.at(-1)![1]
  }
  return { y, total, at }
}
