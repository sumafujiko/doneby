// 24-hour Edit-mode timeline anchoring & Auto-Side status organization rules.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Day, Item, Side } from './types'

export type AutoSide = 'alt' | 'done-left' | 'done-right'

export const AUTO_SIDES: { id: AutoSide; label: string }[] = [
  { id: 'alt', label: 'Alternating' },
  { id: 'done-left', label: 'Done → Left' },
  { id: 'done-right', label: 'Done → Right' },
]

export function autoSideId(v?: string): AutoSide {
  return v === 'done-left' || v === 'done-right' ? v : 'alt'
}

/**
 * Determine which side of the spine a leaf sits on.
 * - 'done-left': finished leaves organize on the left, open leaves on the right
 * - 'done-right': finished leaves organize on the right, open leaves on the left
 * - 'alt': preserve manual side or alternate left/right
 */
export function sideForItem(it: Pick<Item, 'status' | 'side'>, ix: number, mode: AutoSide = 'alt'): Side {
  if (mode === 'done-left') return it.status === 'done' ? 'L' : 'R'
  if (mode === 'done-right') return it.status === 'done' ? 'R' : 'L'
  return it.side || (ix % 2 ? 'R' : 'L')
}

/** Target side when a leaf is swiped/marked complete: chosen Done side if auto-organized, else opposite side. */
export function completedFlipSide(currentSide: Side, mode: AutoSide = 'alt'): Side {
  if (mode === 'done-left') return 'L'
  if (mode === 'done-right') return 'R'
  return currentSide === 'L' ? 'R' : 'L'
}

/**
 * Base anchor timestamp (ms) for projecting the day's timeline.
 * - In Edit mode before the day starts: uses explicit 24h `day.planStart` if set (enabling past/hypothetical hours),
 *   otherwise defaults to `now`.
 * - Once started (Play mode): live remaining items always project forward from `now`.
 */
export function timelineAnchor(day: Pick<Day, 'startedAt' | 'planStart'>, now: number): number {
  if (!day.startedAt && typeof day.planStart === 'number' && isFinite(day.planStart)) return day.planStart
  return now
}

/**
 * Find the index among visible items where the live `now` root marker belongs on the 24-hour tree.
 * Returns the index of the first visible item whose timestamp is >= `now`, or `vis.length` if all items
 * are scheduled earlier than `now`.
 */
export function nowDividerIndex(
  vis: Pick<Item, 'id' | 'status' | 'doneAt'>[],
  projectedStart: Record<string, number>,
  now: number,
  isLivePlay: boolean,
  activeId?: string | null,
): number {
  if (isLivePlay) {
    const firstTodo = vis.findIndex(i => i.status !== 'done')
    return firstTodo < 0 ? vis.length : firstTodo
  }
  for (let i = 0; i < vis.length; i++) {
    const it = vis[i]
    if (it.status === 'done') continue
    if (activeId && it.id === activeId) return i
    const t = projectedStart[it.id]
    if (t == null || t >= now - 60000) return i
  }
  return vis.length
}

/** True when a projected item in Edit mode falls strictly before the current wall-clock time `now`. */
export function isPastInEdit(
  it: Pick<Item, 'id' | 'status'>,
  projectedStart: Record<string, number>,
  now: number,
  isLivePlay: boolean,
): boolean {
  if (isLivePlay || it.status === 'done') return false
  const t = projectedStart[it.id]
  return typeof t === 'number' && t < now - 30000
}

/**
 * Start times along the plan. Unpinned leaves flow one after another (a break between each); a pinned leaf
 * (`at`) starts at its own clock time whatever comes before it, and the ones after it flow on from its end.
 * Returns each start and the finish.
 */
export function flowStarts(
  items: { id: string; min: number; gb?: number; at?: number }[],
  anchor: number,
  gapMin: number,
): { map: Record<string, number>; end: number } {
  const map: Record<string, number> = {}
  let t = anchor
  items.forEach((it, i) => {
    const flow = i === 0 ? anchor : t + (it.gb ?? gapMin) * 60000,
      start = typeof it.at === 'number' && isFinite(it.at) ? it.at : flow
    map[it.id] = start
    t = start + it.min * 60000
  })
  return { map, end: t }
}

/**
 * Keep the plan in time order. A leaf pinned to a clock time can't sit after something that is still going at that
 * time (it would start underneath it): it moves up, before that leaf, until it fits. Leaves without a pin keep the
 * order the user gave them; two pinned leaves keep theirs. With lockFirst the first leaf (the running one) stays put.
 * Returns the ids in their new order.
 */
export function chronoOrder(
  items: { id: string; min: number; gb?: number; at?: number }[],
  anchor: number,
  gapMin: number,
  lockFirst = false,
): string[] {
  const arr = [...items],
    pin = (i: { at?: number }) => typeof i.at === 'number' && isFinite(i.at)
  for (let pass = 0; pass < arr.length * arr.length; pass++) {
    const { map } = flowStarts(arr, anchor, gapMin)
    let moved = false
    for (let i = lockFirst ? 2 : 1; i < arr.length; i++) {
      const it = arr[i],
        prev = arr[i - 1]
      if (!pin(it) || pin(prev)) continue
      if (it.at! < map[prev.id] + prev.min * 6e4 - 6e4) {
        arr[i - 1] = it
        arr[i] = prev
        moved = true
        break
      }
    }
    if (!moved) break
  }
  return arr.map(i => i.id)
}

/** Bounds for Overview (`fit`) proportional scaling so planned spans fit comfortably on screen without crushing cards. */
export const OVERVIEW_MIN_PPM = 0.35
export const OVERVIEW_MAX_PPM = 1.6
export const OVERVIEW_MAX_BEFORE_PX = 120
export const OVERVIEW_MAX_AFTER_PX = 88

export interface OverviewLayout {
  /** Start of the focused timeline span (ms): NOW or first active task */
  focusStart: number
  /** End of the planned tasks (ms) */
  focusEnd: number
  /** Proportional px per minute for planned tasks in Overview */
  ppm: number
  /** Start of optional pre-plan gap (ms); equals firstStart when hidden */
  beforeStart: number
  /** px per minute for the optional pre-plan gap when first task is pinned in the future */
  beforePpm: number
  /** End of optional compact free-time strip after finish (ms); equals lastEnd when none */
  afterEnd: number
  /** px per minute for the compact free-time strip after finish */
  afterPpm: number
}

/**
 * Compute proportional Overview (`fit`) scaling for the user's ACTUAL planned span (hiding unnecessary empty hours
 * of the day). Fits comfortably within `availPx` (viewport height minus sticky chrome), while leaving card minimum
 * heights untouched so no leaf is ever crushed smaller than its readable size.
 */
export function computeOverviewLayout(opts: {
  firstStart: number
  lastEnd: number
  now: number
  bed: number | null
  availPx: number
  firstActiveStart?: number | null
}): OverviewLayout {
  const { firstStart, lastEnd, now, bed, firstActiveStart } = opts
  const availPx = Math.max(240, opts.availPx)

  // Only show a pre-plan gap if the first task is pinned noticeably in the future (> 5 min after NOW)
  const hasFutureGap = firstStart > now + 5 * 60_000
  const beforeStart = hasFutureGap ? now : firstStart
  const beforeMin = hasFutureGap ? (firstStart - now) / 60_000 : 0

  // Focus span starts from NOW / first active task so past hours above NOW don't compress upcoming tasks
  const focusStart =
    firstActiveStart != null ? (hasFutureGap ? now : Math.min(now, firstActiveStart)) : firstStart
  const focusEnd = Math.max(focusStart + 15 * 60_000, lastEnd)

  // Compact free-time strip after finish up to bedtime (only if bedtime is actually after finish)
  const afterEnd = bed != null && bed > lastEnd + 60_000 ? bed : lastEnd
  const afterMin = Math.max(0, (afterEnd - lastEnd) / 60_000)

  // Reserve modest, capped space for before/after strips so empty hours never crowd out planned tasks
  const beforeCapPx = beforeMin > 0 ? Math.min(OVERVIEW_MAX_BEFORE_PX, Math.max(28, beforeMin * 0.5)) : 0
  const afterCapPx = afterMin > 0 ? Math.min(OVERVIEW_MAX_AFTER_PX, Math.max(34, afterMin * 0.4)) : 0
  const planBudget = Math.max(160, availPx - beforeCapPx - afterCapPx)

  const planMin = Math.max(15, (focusEnd - Math.max(focusStart, firstStart)) / 60_000)
  const rawPpm = planBudget / planMin
  const ppm = Math.max(OVERVIEW_MIN_PPM, Math.min(OVERVIEW_MAX_PPM, rawPpm))

  const beforePpm = beforeMin > 0 ? Math.min(ppm, beforeCapPx / beforeMin) : 0
  const afterPpm = afterMin > 0 ? Math.min(ppm, afterCapPx / afterMin) : 0

  return { focusStart, focusEnd, ppm, beforeStart, beforePpm, afterEnd, afterPpm }
}
