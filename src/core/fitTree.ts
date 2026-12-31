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
/**
 * How high a leaf of the plan is in Activity: more for a longer one, though an hour is not four times a quarter, so that
 * a long day still fits. Finished ones are there to see.
 */
export function planLeafPx(min: number, done = false): number {
  const px = Math.round(34 + 9.5 * Math.sqrt(Math.max(0, min || 0)))
  return Math.max(48, Math.min(done ? LEAF_PX.done[1] : LEAF_PX.todo[1], px))
}
/** Free time between two leaves: seen, but a long one never leaves a hole. */
export const gapPx = (min: number) => (min > 0 ? Math.round(Math.min(56, 8 + min * 0.4)) : 0)

export interface SpineGeometryInput {
  /** Tree centre X (sec-relative), derived from `#list` or a visible diamond — never a hidden marker. */
  centerX: number
  /** Top anchor (sec-relative): wake diamond, dayBefore edge, first visible leaf, or list top. */
  startY: number | null
  /** Bottom-most visible anchors (bedtime, done/ sign, last leaf diamond, now marker). Hidden markers pass null. */
  endAnchors: Array<number | null | undefined>
}

export interface SpineSpan {
  cx: number
  top: number
  height: number
}

/** One continuous spine span from first visible anchor to the bottom-most visible anchor (done/, last leaf, or bedtime). */
export function computeSpineSpan(inp: SpineGeometryInput): SpineSpan {
  const validEnds = inp.endAnchors.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
  if (inp.startY === null || !Number.isFinite(inp.startY) || !validEnds.length) {
    return { cx: Math.round(inp.centerX), top: Math.round(inp.startY ?? 0), height: 0 }
  }
  const endY = Math.max(...validEnds)
  return {
    cx: Math.round(inp.centerX),
    top: Math.round(inp.startY),
    height: Math.max(0, Math.round(endY - inp.startY)),
  }
}
