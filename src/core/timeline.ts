// 24-hour Edit-mode timeline anchoring & Auto-Side status organization rules.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Day, Item, Side } from './types'

/** Does another view of the plan open at now? Today's does, unless one was looking at something still to come. */
export const opensAtNow = (today: boolean, looking: number | null, now: number) =>
  today && (looking === null || looking < now)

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
 * Base anchor timestamp (ms) for projecting a day's timeline.
 * - On future days (`day.date > liveDate`): uses explicit `day.planStart` if set, else `defaultStartMs`
 *   (so tomorrow's unpinned tasks never anchor to today's wall-clock `now`).
 * - On past days (`day.date < liveDate`): uses explicit `day.planStart`, else `day.startedAt`, else `defaultStartMs`
 *   (so past days stay anchored on their own calendar date and never drift to today's `now`).
 * - In Edit mode on today before the day starts: uses explicit 24h `day.planStart` if set (enabling past/hypothetical hours),
 *   otherwise defaults to `now`.
 * - Once started on today (Play mode): live remaining items always project forward from `now`.
 */
export function timelineAnchor(
  day: Pick<Day, 'startedAt' | 'planStart'> & { date?: string },
  now: number,
  liveDate?: string,
  defaultStartMs?: number,
): number {
  const isFuture = !!(day.date && liveDate && day.date > liveDate)
  const isPast = !!(day.date && liveDate && day.date < liveDate)
  if (isFuture) {
    if (typeof day.planStart === 'number' && isFinite(day.planStart)) return day.planStart
    if (typeof defaultStartMs === 'number' && isFinite(defaultStartMs)) return defaultStartMs
  }
  if (isPast) {
    if (typeof day.planStart === 'number' && isFinite(day.planStart)) return day.planStart
    if (typeof day.startedAt === 'number' && isFinite(day.startedAt)) return day.startedAt
    if (typeof defaultStartMs === 'number' && isFinite(defaultStartMs)) return defaultStartMs
  }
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
 * Where a pinned leaf really starts: at its own clock time, but never before the leaf above it has ended
 * (`prevEnd`, null for the first leaf). This is the one rule that stops two leaves overlapping.
 */
export const pinnedStart = (at: number, prevEnd: number | null) =>
  prevEnd === null ? at : Math.max(at, prevEnd)

/**
 * Start times along the plan. Unpinned leaves flow one after another (a break between each); a pinned leaf
 * (`at`) starts at its own clock time, but never underneath the one before it, and the ones after it flow on from
 * its end. With `live` the anchor is the present moment: what flows never starts before it, so a fixed time that has
 * passed doesn't pull the rest of the plan into the past with it, and one whose whole time is over comes now. Returns each start and the finish.
 */
export function flowStarts(
  items: { id: string; min: number; gb?: number; at?: number; around?: number }[],
  anchor: number,
  gapMin: number,
  live = false,
): { map: Record<string, number>; end: number } {
  const map: Record<string, number> = {}
  let t = anchor
  items.forEach((it, i) => {
    const start = flowStart(it, i === 0 ? null : t, anchor, gapMin, live, it.min)
    map[it.id] = start
    t = start + it.min * 60000
  })
  return { map, end: live ? Math.max(t, anchor) : t }
}
/** When one leaf starts, given when the one above it ends (null: it is the first). See flowStarts. */
export function flowStart(
  it: { gb?: number; at?: number; around?: number },
  prevEnd: number | null,
  anchor: number,
  gapMin: number,
  live = false,
  len = 0,
): number {
  if (typeof it.at === 'number' && isFinite(it.at)) {
    const pin = pinnedStart(it.at, prevEnd)
    // all of its time is over and it isn't done: it can only still be done from now on, and it counts
    return live && len && pin + len * 60000 <= anchor ? anchor : pin
  }
  // a soft time waits for its hour; once that is over it is simply next
  const soft = it.around ?? -Infinity
  if (prevEnd === null) return Math.max(anchor, soft)
  const t = Math.max(prevEnd + (it.gb ?? gapMin) * 60000, soft)
  return live ? Math.max(t, anchor) : t
}

/**
 * When the tasks are done, apart from the fixed items that come after them (dinner at 20:00 shouldn't make the
 * tasks look unfinished until 21:00). `open` is the plan in order; with nothing to tell apart, `later` is empty.
 */
export function splitFinish(open: { id: string; start: number; end: number; fixed: boolean }[]): {
  tasks: number | null
  later: string[]
} {
  const last = open.reduce((k, o, i) => (o.fixed ? k : i), -1)
  if (last < 0) return { tasks: open.length ? open[open.length - 1].end : null, later: [] }
  const tasks = open[last].end
  return {
    tasks,
    later: open
      .slice(last + 1)
      .filter(o => o.end > tasks)
      .map(o => o.id),
  }
}

/** What is wrong with a fixed time: it is over, or something else is still going then (until `until`). */
export type PinIssue = { kind: 'passed'; at: number } | { kind: 'clash'; at: number; until: number }
/** `start`: when the plan gets to it. `now`: null on days other than today. A minute either way is fine. */
export function pinIssue(at: number, start: number, now: number | null): PinIssue | null {
  if (now !== null && at < now - 60_000) return { kind: 'passed', at }
  return start - at >= 60_000 ? { kind: 'clash', at, until: start } : null
}

/**
 * The time a leaf dropped (or typed) at `at` can really have, placed after the leaves in `before` (in plan order):
 * no earlier than the end of the last one. Use it before saving a pin so the saved time is the time shown.
 */
export function clampPin(
  before: { id: string; min: number; gb?: number; at?: number }[],
  at: number,
  anchor: number,
  gapMin: number,
): number {
  if (!before.length) return at
  return Math.max(at, flowStarts(before, anchor, gapMin).end)
}

/**
 * Keep the plan in time order. A leaf pinned to a clock time can't sit after something that is still going at that
 * time (it would start underneath it): it moves up, before that leaf, until it fits. Leaves without a pin keep the
 * order the user gave them; two pinned leaves keep theirs. With lockFirst the first leaf (the running one) stays put.
 * Returns the ids in their new order.
 */
export function chronoOrder(
  items: { id: string; min: number; gb?: number; at?: number; around?: number }[],
  anchor: number,
  gapMin: number,
  lockFirst = false,
  live = false,
): string[] {
  const arr = [...items],
    pin = (i: { at?: number }) => typeof i.at === 'number' && isFinite(i.at)
  for (let pass = 0; pass < arr.length * arr.length; pass++) {
    const { map } = flowStarts(arr, anchor, gapMin, live)
    let moved = false
    for (let i = lockFirst ? 2 : 1; i < arr.length; i++) {
      const it = arr[i],
        prev = arr[i - 1]
      if (!pin(it)) continue
      // two pinned leaves: the earlier clock time goes first
      const early = pin(prev) ? it.at! < prev.at! : it.at! < map[prev.id] + prev.min * 6e4 - 6e4
      if (early) {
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

/** Bounds for Day (`hour`) proportional scaling across the user's awake window (wake -> bedtime). */
export const DAY_SCALE_MIN_PPM = 1.2
export const DAY_SCALE_MAX_PPM = 1.6

export interface DayScaleLayout {
  /** Start of the framed awake window (ms): wake-up or earlier first planned task */
  wakeStart: number
  /** End of the framed awake window (ms): bedtime or later finish */
  bedEnd: number
  /** Uniform proportional px per minute across the awake window */
  ppm: number
  /** Start of optional empty hours before the first task (ms) */
  beforeStart: number
  /** End of optional empty hours after the last task (ms) */
  afterEnd: number
}

const parseHHMM = (v?: string): number | null => {
  if (!v) return null
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim())
  if (!m) return null
  const hh = +m[1],
    mm = +m[2]
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null
  return hh * 60 + mm
}

/** Resolve a calendar day's wake-up timestamp and minute-of-day from `wokeAt` -> `wakeTime` -> 07:00 fallback. */
function resolveWake(
  dayStartMs: number,
  wokeAt?: number,
  wakeTime?: string,
): { wakeMs: number; wakeMin: number } {
  const defaultWakeMin = parseHHMM(wakeTime) ?? 7 * 60
  const validWoke =
    typeof wokeAt === 'number' &&
    isFinite(wokeAt) &&
    wokeAt >= dayStartMs - 4 * 36e5 &&
    wokeAt <= dayStartMs + 24 * 36e5
  const wakeMs = validWoke ? wokeAt! : dayStartMs + defaultWakeMin * 60_000
  const wakeMin = validWoke
    ? Math.max(0, Math.min(1439, Math.round((wakeMs - dayStartMs) / 60_000)))
    : defaultWakeMin
  return { wakeMs, wakeMin }
}

/**
 * Resolve a calendar day's bedtime timestamp (ms) anchored at `dayStartMs` (local 00:00).
 * - Evening bedtimes (e.g. 22:00, 23:00) stay on that calendar evening (never jumping to tomorrow when `now` is past bed).
 * - Past-midnight bedtimes (e.g. 00:30, 01:00, 02:00) roll cleanly into the early hours of the next morning
 *   (`dayStartMs + 24h + HH:MM`), whether provided via `bedtime` ("HH:MM") or an unrolled early-morning `bedMs`.
 */
export function resolveBedtimeMs(opts: {
  dayStartMs: number
  bedMs?: number
  bedtime?: string
  wokeAt?: number
  wakeTime?: string
}): number | undefined {
  const { wakeMs } = resolveWake(opts.dayStartMs, opts.wokeAt, opts.wakeTime)

  if (
    typeof opts.bedMs === 'number' &&
    isFinite(opts.bedMs) &&
    opts.bedMs >= opts.dayStartMs - 12 * 36e5 &&
    opts.bedMs <= opts.dayStartMs + 48 * 36e5
  ) {
    let b = opts.bedMs
    // Explicit early-morning timestamp stored on `dayStartMs` (e.g. 01:00 or 02:00) rolls into the next morning.
    if (b >= opts.dayStartMs && b <= wakeMs + 36e5 && b - opts.dayStartMs < 12 * 36e5) {
      b += 864e5
    }
    return b
  }

  const bedMinParsed = parseHHMM(opts.bedtime)
  if (bedMinParsed === null) return undefined
  let b = opts.dayStartMs + bedMinParsed * 60_000
  if (b <= wakeMs + 36e5) b += 864e5
  return b
}

/**
 * Resolve wake-up and bedtime timestamps (ms) for a calendar day anchored at `dayStartMs` (local 00:00).
 * Priority: explicit `wokeAt` / `bedMs` -> `Settings.wakeTime` / `Settings.bedtime` -> `07:00` / `23:00` fallback.
 */
export function dayWakeBedBounds(opts: {
  dayStartMs: number
  wokeAt?: number
  wakeTime?: string
  bedMs?: number
  bedtime?: string
}): { wakeMs: number; bedMs: number; wakeMin: number; bedMin: number } {
  const { wakeMs, wakeMin } = resolveWake(opts.dayStartMs, opts.wokeAt, opts.wakeTime)

  const resolvedBed = resolveBedtimeMs({
    dayStartMs: opts.dayStartMs,
    bedMs: opts.bedMs,
    bedtime: opts.bedtime ?? '23:00',
    wokeAt: opts.wokeAt,
    wakeTime: opts.wakeTime,
  })
  let bedMs = resolvedBed ?? opts.dayStartMs + 23 * 36e5
  if (bedMs <= wakeMs + 36e5) {
    const fallbackBed = resolveBedtimeMs({
      dayStartMs: opts.dayStartMs,
      bedtime: opts.bedtime ?? '23:00',
      wokeAt: opts.wokeAt,
      wakeTime: opts.wakeTime,
    })
    bedMs = fallbackBed && fallbackBed > wakeMs + 36e5 ? fallbackBed : wakeMs + 16 * 36e5
  }
  const bedMin = Math.max(0, Math.round((bedMs - opts.dayStartMs) / 60_000)) % 1440
  return { wakeMs, bedMs, wakeMin, bedMin }
}

/**
 * Compute proportional Day-scale (`hour`) framing across the user's awake window (wake-up through bedtime),
 * preserving all planned + free daylight/evening hours between wake and bed without clipping early or late tasks.
 * Optional `clampStart` / `clampEnd` bound past & future day views strictly within their 00:00–24:00 window.
 */
export function computeDayScaleLayout(opts: {
  wakeMs: number
  bedMs: number
  firstStart: number
  lastEnd: number
  availPx: number
  clampStart?: number
  clampEnd?: number
}): DayScaleLayout {
  const bedNorm = opts.bedMs > opts.wakeMs + 36e5 ? opts.bedMs : opts.wakeMs + 16 * 36e5
  let wakeStart = Math.min(opts.wakeMs, opts.firstStart)
  let bedEnd = Math.max(bedNorm, opts.lastEnd)
  if (typeof opts.clampStart === 'number' && isFinite(opts.clampStart)) {
    wakeStart = Math.max(opts.clampStart, wakeStart)
  }
  if (typeof opts.clampEnd === 'number' && isFinite(opts.clampEnd)) {
    bedEnd = Math.min(opts.clampEnd, bedEnd)
    wakeStart = Math.min(wakeStart, bedEnd)
  }
  const spanMin = Math.max(60, (bedEnd - wakeStart) / 60_000)
  const availPx = Math.max(320, opts.availPx)
  const rawPpm = (availPx * 1.15) / spanMin
  const ppm = Math.max(DAY_SCALE_MIN_PPM, Math.min(DAY_SCALE_MAX_PPM, rawPpm))
  return {
    wakeStart,
    bedEnd,
    ppm,
    beforeStart: wakeStart,
    afterEnd: bedEnd,
  }
}

/** A leaf called "Free time" (any capitalisation, in any of the app's languages) is free time, not a commitment. */
export const isFreeTimeTitle = (t: string | undefined) =>
  /^\s*(free\s*time|freizeit|自由時間)\s*$/i.test(t || '')

export interface TimeSpan {
  t0: number
  t1: number
}
export interface FreeTime {
  /** the free stretches, in time order, inside wake → bed */
  windows: TimeSpan[]
  /** total free minutes */
  totalMin: number
  /** free minutes from the plan's finish to bedtime (part of totalMin) */
  tailMin: number
}

/**
 * Real free time in a day: the gaps between what is planned, clipped to wake → bed, plus any "Free time" leaves.
 * - `busy`: each planned activity from the start of its break to its end (breaks and rests are not free time).
 * - `freeLeaves`: activities that ARE free time (a "Free time" block); they count as free and never as busy.
 * - gaps shorter than `minGapMin` (a few spare minutes between two tasks) don't count.
 * Overlapping busy spans are merged first, so commitments that overlap never make free time negative.
 */
export function freeWindows(
  busy: TimeSpan[],
  wakeMs: number,
  bedMs: number,
  freeLeaves: TimeSpan[] = [],
  minGapMin = 10,
): FreeTime {
  const empty: FreeTime = { windows: [], totalMin: 0, tailMin: 0 }
  if (!(bedMs > wakeMs)) return empty
  const clip = (s: TimeSpan): TimeSpan | null => {
    const t0 = Math.max(wakeMs, s.t0),
      t1 = Math.min(bedMs, s.t1)
    return t1 > t0 ? { t0, t1 } : null
  }
  const merged: TimeSpan[] = []
  for (const s of busy
    .map(clip)
    .filter((s): s is TimeSpan => !!s)
    .sort((a, b) => a.t0 - b.t0)) {
    const last = merged[merged.length - 1]
    if (last && s.t0 <= last.t1) last.t1 = Math.max(last.t1, s.t1)
    else merged.push({ ...s })
  }
  const gaps: TimeSpan[] = []
  let cur = wakeMs
  for (const s of merged) {
    if (s.t0 > cur) gaps.push({ t0: cur, t1: s.t0 })
    cur = Math.max(cur, s.t1)
  }
  if (bedMs > cur) gaps.push({ t0: cur, t1: bedMs })
  const minMs = minGapMin * 60_000
  const windows = gaps.filter(g => g.t1 - g.t0 >= minMs)
  // free-time leaves are free even when they sit between two busy blocks (they were never busy)
  for (const f of freeLeaves) {
    const c = clip(f)
    if (c) windows.push(c)
  }
  windows.sort((a, b) => a.t0 - b.t0)
  // merge touching windows (a free leaf next to a gap)
  const out: TimeSpan[] = []
  for (const w of windows) {
    const last = out[out.length - 1]
    if (last && w.t0 <= last.t1) last.t1 = Math.max(last.t1, w.t1)
    else out.push({ ...w })
  }
  const lastBusyEnd = merged.length ? merged[merged.length - 1].t1 : wakeMs
  const mins = (ms: number) => Math.round(ms / 60_000)
  return {
    windows: out,
    totalMin: mins(out.reduce((a, w) => a + (w.t1 - w.t0), 0)),
    tailMin: bedMs > lastBusyEnd && bedMs - lastBusyEnd >= minMs ? mins(bedMs - lastBusyEnd) : 0,
  }
}

/**
 * The stretch shown below the finish on each scale, split at bedtime so the bedtime node always sits at bedtime:
 * `toBed` runs finish → bed (the free tail), `night` runs bed → the end of the view (24h: midnight; Day: its margin).
 * When the plan runs past bedtime there is no free tail: `toBed` is empty and bed is not drawn at its time.
 * Optional `boundEnd` strictly caps both spans at a bounded day's 24:00 ceiling (past/future views).
 */
export function afterRange(
  lastEnd: number,
  bed: number | null,
  viewEnd: number,
  boundEnd?: number,
): { toBed: TimeSpan; night: TimeSpan } {
  const cap = (t: number) => (boundEnd !== undefined ? Math.min(t, boundEnd) : t)
  const start = cap(lastEnd)
  const end = Math.max(start, cap(viewEnd))
  if (bed === null || bed <= lastEnd) {
    return { toBed: { t0: start, t1: start }, night: { t0: start, t1: end } }
  }
  const bedEnd = Math.max(start, cap(bed))
  return {
    toBed: { t0: start, t1: bedEnd },
    night: { t0: bedEnd, t1: Math.max(bedEnd, end) },
  }
}

export type ScaleLevel = 'fit' | 'hour' | 'day'

/**
 * The scale actually shown: Activity (`fit`) spaces the day's activities, so a day with none falls back to the Day
 * scale (the typical day, wake → bed). The saved choice is kept and comes back as soon as the day has an activity.
 */
export function effectiveLevel<L extends string>(saved: L, hasItems: boolean, fallback: L): L {
  return !hasItems && saved === 'fit' ? fallback : saved
}

/**
 * The timeline scale to show: the one last picked, on every day and in every mode, so it never changes by itself.
 * Activity (`fit`) until one is picked; a day with nothing on it falls back to 24h.
 */
export function resolveScaleLevel(opts: { saved?: ScaleLevel; hasItems: boolean }): ScaleLevel {
  return effectiveLevel<ScaleLevel>(opts.saved ?? 'fit', opts.hasItems, 'day')
}

export interface DayWindowBounds {
  /** Start of the visible timeline window (ms). */
  viewStart: number
  /** End of the visible timeline window (ms). */
  viewEnd: number
  /** Clamped start-of-plan boundary where `#dayBefore` ends (ms). */
  beforeEnd: number
  /** Clamped end-of-plan boundary where `#dayAfter` / `#dayNight` start (ms). */
  afterStart: number
  /** Optional strict ceiling (`dayEndMs`) for past/future day views; undefined on today so past-midnight bedtimes fit. */
  boundEnd?: number
}

/**
 * Compute bounded timeline boundaries for a viewed day:
 * - 24h (`day`) is always exactly 00:00–24:00 of the viewed day.
 * - Past & future days (`!isToday`) stay strictly inside `[dayStartMs, dayEndMs]` (00:00–24:00) with no negative spans
 *   and no drift into adjacent days.
 * - Today (`isToday`) on the other scales preserves past-midnight bedtimes (e.g. 01:00 / 02:00 next morning) and late finishes cleanly.
 */
export function dayWindowBounds(opts: {
  dayStartMs: number
  dayEndMs?: number
  firstStart: number
  lastEnd: number
  bedMs: number | null
  isToday: boolean
  level: ScaleLevel
  overviewBefore?: number
  overviewAfter?: number
  dayScaleBefore?: number
  dayScaleAfter?: number
  folded?: boolean
  refNow?: number
}): DayWindowBounds {
  const dayStart = opts.dayStartMs
  const dayEnd = opts.dayEndMs ?? dayStart + 24 * 36e5
  const clamp = (t: number) => Math.max(dayStart, Math.min(dayEnd, t))

  // 24h is always exactly that day, today too
  if (!opts.isToday || opts.level === 'day') {
    const first = clamp(opts.firstStart)
    const last = Math.max(first, clamp(opts.lastEnd))
    const viewStart =
      opts.level === 'day'
        ? dayStart
        : opts.level === 'fit'
          ? Math.min(first, clamp(opts.overviewBefore ?? first))
          : Math.min(first, clamp(opts.dayScaleBefore ?? dayStart))
    const viewEnd =
      opts.level === 'day'
        ? dayEnd
        : opts.level === 'fit'
          ? Math.max(last, clamp(opts.overviewAfter ?? last))
          : Math.max(last, clamp(opts.dayScaleAfter ?? dayEnd))
    return {
      viewStart,
      viewEnd,
      beforeEnd: first,
      afterStart: last,
      boundEnd: dayEnd,
    }
  }

  const first = opts.firstStart
  const last = Math.max(first, opts.lastEnd)
  const bed = opts.bedMs !== null && isFinite(opts.bedMs) && opts.bedMs > last ? opts.bedMs : null
  const viewStart =
    opts.level === 'fit'
      ? (opts.overviewBefore ?? first)
      : opts.folded && opts.refNow != null
        ? Math.min(opts.refNow, first)
        : (opts.dayScaleBefore ?? Math.min(dayStart, first))
  const viewEnd =
    opts.level === 'fit'
      ? Math.max(last, opts.overviewAfter ?? last, bed ?? last)
      : Math.max(last, opts.dayScaleAfter ?? dayEnd, bed ?? last)
  return {
    viewStart,
    viewEnd,
    beforeEnd: first,
    afterStart: last,
  }
}

/** The part of each stretch inside the day; what lies wholly outside it is left out. */
export function withinDay(
  at: Record<string, TimeSpan>,
  dayStart: number,
  dayEnd: number,
): Record<string, TimeSpan> {
  return Object.fromEntries(
    Object.entries(at)
      .filter(([, s]) => s.t0 < dayEnd && s.t1 > dayStart)
      .map(([id, s]) => [id, { t0: Math.max(s.t0, dayStart), t1: Math.min(s.t1, dayEnd) }]),
  )
}

/** Pixels per minute of the 24h view: at least `base`, more when tasks start close together, so that each is a line one
 *  can read (`linePx`) without being drawn longer than it is; never more than 2, or the day gets too long to scroll. */
export function dayPpm(starts: number[], base: number, linePx: number): number {
  const s = [...starts].sort((a, b) => a - b)
  let gap = Infinity
  for (let i = 1; i < s.length; i++) if (s[i] - s[i - 1] >= 60_000) gap = Math.min(gap, s[i] - s[i - 1])
  return Math.max(base, Math.min(2, (linePx * 60_000) / gap))
}

/**
 * Where finished tasks sit on a true time scale. A task ends when it was ticked and starts when its timer did, else its
 * planned length before that. Two ticked together stand one after the other instead of on top of each other.
 * Tasks without a finish time are left out; `lost` ones, which were done at some time nobody knows, stand right after
 * the one before them in the list, or before the one after it.
 */
export function donePlaces(
  done: {
    id: string
    doneAt?: number | null
    startAt?: number | null
    min: number
    lost?: boolean
    lostAt?: number
  }[],
): Record<string, TimeSpan> {
  const out: Record<string, TimeSpan> = {}
  let next = Infinity
  for (const it of done
    .filter(i => typeof i.doneAt === 'number' && isFinite(i.doneAt))
    .sort((a, b) => b.doneAt! - a.doneAt!)) {
    const t1 = Math.min(it.doneAt!, next),
      timed = typeof it.startAt === 'number' && it.startAt < t1 && t1 - it.startAt < 12 * 36e5,
      t0 = timed ? it.startAt! : t1 - Math.max(1, it.min) * 60_000
    out[it.id] = { t0, t1 }
    next = t0
  }
  done.forEach((it, i) => {
    if (!it.lost) return
    const was =
        out[
          done
            .slice(0, i)
            .reverse()
            .find(x => out[x.id])?.id ?? ''
        ],
      then = out[done.slice(i + 1).find(x => out[x.id])?.id ?? ''],
      len = it.min * 60_000
    if (was)
      out[it.id] = { t0: was.t1, t1: Math.max(was.t1 + 60_000, Math.min(was.t1 + len, then?.t0 ?? Infinity)) }
    else if (then) out[it.id] = { t0: then.t0 - len, t1: then.t0 }
    else out[it.id] = { t0: it.lostAt! - len, t1: it.lostAt! }
  })
  return out
}
