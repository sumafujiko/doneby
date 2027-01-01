// Clock-style spine tick hierarchy for Day and 24h scales (also clean on Activity).
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.

const HOUR_MS = 3_600_000
const MIN_MS = 60_000
/** half a sign on the spine and half a label */
const SIGN_PX = 18

export interface TickSeg {
  t0: number
  t1: number
  y0: number
  y1: number
}

export type TickKind = 'major' | 'minor' | 'dynamic'
export type TickAnchorSource = 'task' | 'break' | 'marker'

export interface TickAnchor {
  /** Timestamp (ms) where a scheduled task, break, or active marker sits. */
  t: number
  /** Priority/styling hint: 'marker' > 'task' > 'break'. */
  source?: TickAnchorSource
}

export interface ClockTick {
  /** Timestamp (ms). */
  t: number
  /** Pixel Y position inside the container. */
  y: number
  /** Hierarchy tier: major (every 3h), minor (unlabeled intermediate hour), or dynamic (off-interval anchor). */
  kind: TickKind
  /** Formatted HH:MM label (or '24:00' at the 24h end boundary); empty string for unlabeled minor ticks. */
  label: string
  /** Source when kind === 'dynamic'. */
  source?: TickAnchorSource
}

export interface BuildTicksOptions {
  segs: TickSeg[]
  from: number
  to: number
  /** Local 00:00 timestamp (ms) for the viewed day. */
  dayStartMs: number
  /** Optional end-of-day 24:00 timestamp (ms); defaults to dayStartMs + 24h. */
  dayEndMs?: number
  /** Off-interval timestamps where tasks, breaks, or active markers sit. */
  anchors?: TickAnchor[]
  /** Times with a sign of their own on the spine (now, where the plan ends): an hour mark under one has no label. */
  signs?: number[]
  /** Minimum pixel spacing between labeled ticks (default: 20). */
  minLabelGapPx?: number
  /** Minimum pixel spacing between a minor tick and any major/dynamic tick (default: 4). */
  minMinorGapPx?: number
  /** Whether to emit unlabeled minor ticks for intermediate hours (default: true). */
  includeMinor?: boolean
  /** Exclude ticks right at `from` (prevents duplicate boundary ticks across adjacent containers). */
  excludeStart?: boolean
  /** Exclude ticks right at `to` (prevents duplicate boundary ticks across adjacent containers). */
  excludeEnd?: boolean
  /** True when another tick container sits immediately above `segs` (guards against cross-boundary label collision). */
  hasBefore?: boolean
  /** True when another tick container sits immediately below `segs` (guards against cross-boundary label collision). */
  hasAfter?: boolean
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** True when `dayStartMs` aligns with local wall-clock 00:00:00.000 (handles DST accurately). */
function isLocalMidnight(ms: number): boolean {
  const d = new Date(ms)
  return d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
}

/** Clock hour (0..23) and minute (0..59) for timestamp `t` relative to `dayStartMs`. */
function clockParts(t: number, dayStartMs: number, useLocal: boolean): { hour: number; min: number } {
  if (useLocal) {
    const d = new Date(t)
    return { hour: d.getHours(), min: d.getMinutes() }
  }
  const totalMin = Math.round((t - dayStartMs) / MIN_MS)
  const mod = ((totalMin % 1440) + 1440) % 1440
  return { hour: Math.floor(mod / 60), min: mod % 60 }
}

/** Format a tick timestamp as HH:MM, rendering the exact end of the 24h day as '24:00'. */
export function formatTickLabel(t: number, dayStartMs: number, dayEndMs = dayStartMs + 24 * HOUR_MS): string {
  if (Math.abs(t - dayEndMs) < 30_000) return '24:00'
  const useLocal = isLocalMidnight(dayStartMs)
  const { hour, min } = clockParts(t, dayStartMs, useLocal)
  return pad2(hour) + ':' + pad2(min)
}

/** True when a whole-hour timestamp sits on the 3-hour major clock-face interval (00, 03, 06, 09, 12, 15, 18, 21, 24). */
export function isMajorHour(t: number, dayStartMs: number): boolean {
  const useLocal = isLocalMidnight(dayStartMs)
  const { hour, min } = clockParts(t, dayStartMs, useLocal)
  return min === 0 && hour % 3 === 0
}

/** Linearly interpolate pixel Y for timestamp `t` across ordered segments. */
export function yInTickSegs(segs: TickSeg[], t: number): number | null {
  for (const s of segs) {
    if (t >= s.t0 && t <= s.t1) {
      return s.y0 + ((t - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0)
    }
  }
  return null
}

/** Enumerate whole-hour timestamps within `[from, to]`. */
function wholeHoursIn(from: number, to: number, dayStartMs: number, useLocal: boolean): number[] {
  const out: number[] = []
  if (!(to >= from)) return out
  if (useLocal) {
    const d = new Date(from)
    if (d.getMinutes() !== 0 || d.getSeconds() !== 0 || d.getMilliseconds() !== 0) {
      d.setMinutes(0, 0, 0)
      d.setHours(d.getHours() + 1)
    }
    let safety = 0
    while (d.getTime() <= to && safety++ < 96) {
      out.push(d.getTime())
      d.setHours(d.getHours() + 1)
    }
    return out
  }
  const startStep = Math.ceil((from - dayStartMs) / HOUR_MS)
  const endStep = Math.floor((to - dayStartMs) / HOUR_MS)
  for (let k = startStep; k <= endStep && out.length < 96; k++) {
    out.push(dayStartMs + k * HOUR_MS)
  }
  return out
}

/** Nearest major (3h) timestamp strictly before `t`. */
function prevMajorBefore(t: number, dayStartMs: number, useLocal: boolean): number {
  if (useLocal) {
    const d = new Date(t)
    const isExact = d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
    d.setMinutes(0, 0, 0)
    const h = d.getHours()
    const rem = h % 3
    if (rem === 0 && isExact) d.setHours(h - 3)
    else d.setHours(h - rem)
    return d.getTime()
  }
  const hFloat = (t - dayStartMs) / HOUR_MS
  const step = Math.floor((hFloat - 1e-9) / 3) * 3
  return dayStartMs + step * HOUR_MS
}

/** Nearest major (3h) timestamp strictly after `t`. */
function nextMajorAfter(t: number, dayStartMs: number, useLocal: boolean): number {
  if (useLocal) {
    const d = new Date(t)
    const isExact = d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0
    d.setMinutes(0, 0, 0)
    const h = d.getHours()
    const rem = h % 3
    if (rem === 0 && isExact) d.setHours(h + 3)
    else d.setHours(h + (3 - rem))
    return d.getTime()
  }
  const hFloat = (t - dayStartMs) / HOUR_MS
  const step = Math.ceil((hFloat + 1e-9) / 3) * 3
  return dayStartMs + step * HOUR_MS
}

const SOURCE_PRIORITY: Record<TickAnchorSource, number> = {
  marker: 0,
  task: 1,
  break: 2,
}

/**
 * Build clock-face ticks for a spine segment container:
 * 1. Major ticks every 3 hours (00:00, 03:00, 06:00, 09:00, 12:00, 15:00, 18:00, 21:00, 24:00) with bold labels.
 * 2. Minor ticks for intermediate whole hours as subtle unlabeled tick marks.
 * 3. Dynamic off-interval timestamps ONLY where scheduled tasks, breaks, or active markers sit,
 *    skipping any label within `minLabelGapPx` (~20px) of a major tick or higher-priority dynamic label.
 */
export function buildClockTicks(opts: BuildTicksOptions): ClockTick[] {
  const {
    segs,
    from,
    to,
    dayStartMs,
    dayEndMs = dayStartMs + 24 * HOUR_MS,
    anchors = [],
    signs = [],
    minLabelGapPx = 20,
    minMinorGapPx = 4,
    includeMinor = true,
    excludeStart = false,
    excludeEnd = false,
    hasBefore = false,
    hasAfter = false,
  } = opts
  if (!segs.length || to < from) return []

  const useLocal = isLocalMidnight(dayStartMs)
  const inBounds = (t: number) => {
    if (t < from || t > to) return false
    if (excludeStart && Math.abs(t - from) < 1000) return false
    if (excludeEnd && Math.abs(t - to) < 1000) return false
    return true
  }

  const hours = wholeHoursIn(from, to, dayStartMs, useLocal).filter(inBounds)
  const majors: ClockTick[] = []
  const minors: ClockTick[] = []

  const signYs = signs.map(t => yInTickSegs(segs, t)).filter(y => y !== null)

  // Pass 1: Major 3-hour ticks
  let lastMajorY = -Infinity
  for (const t of hours) {
    if (!isMajorHour(t, dayStartMs)) continue
    const y = yInTickSegs(segs, t)
    if (y === null) continue
    if (y - lastMajorY < minLabelGapPx) continue
    majors.push({
      t,
      y,
      kind: 'major',
      label: signYs.some(s => Math.abs(s - y) < SIGN_PX) ? '' : formatTickLabel(t, dayStartMs, dayEndMs),
    })
    lastMajorY = y
  }

  // Virtual major tick Y positions just across adjacent container boundaries so dynamic labels never collide across seams.
  const majorGuardYs = majors.map(m => m.y)
  if (hasBefore) {
    const s0 = segs[0]
    const span = s0.t1 - s0.t0
    if (span > 0) {
      const ppm = (s0.y1 - s0.y0) / span
      const pm = prevMajorBefore(from, dayStartMs, useLocal)
      majorGuardYs.push(s0.y0 + (pm - s0.t0) * ppm)
    }
  }
  if (hasAfter) {
    const sLast = segs[segs.length - 1]
    const span = sLast.t1 - sLast.t0
    if (span > 0) {
      const ppm = (sLast.y1 - sLast.y0) / span
      const nm = nextMajorAfter(to, dayStartMs, useLocal)
      majorGuardYs.push(sLast.y1 + (nm - sLast.t1) * ppm)
    }
  }

  // Pass 2: Dynamic off-interval timestamps (markers > tasks > breaks), skipping collisions with major labels
  const sortedAnchors = [...anchors]
    .filter(a => typeof a.t === 'number' && isFinite(a.t) && inBounds(a.t))
    .sort((a, b) => {
      const pa = SOURCE_PRIORITY[a.source ?? 'task']
      const pb = SOURCE_PRIORITY[b.source ?? 'task']
      return pa !== pb ? pa - pb : a.t - b.t
    })

  const dynamics: ClockTick[] = []
  for (const a of sortedAnchors) {
    const y = yInTickSegs(segs, a.t)
    if (y === null) continue
    // Never collide with a major 3h tick label (including exact major hours)
    if (majorGuardYs.some(my => Math.abs(y - my) < minLabelGapPx)) continue
    // Never collide with an already-accepted dynamic label
    if (dynamics.some(d => Math.abs(y - d.y) < minLabelGapPx)) continue
    dynamics.push({
      t: a.t,
      y,
      kind: 'dynamic',
      label: formatTickLabel(a.t, dayStartMs, dayEndMs),
      source: a.source ?? 'task',
    })
  }

  // Pass 3: Subtle unlabeled minor ticks for intermediate hours (omitted if a dynamic or major tick already sits there)
  if (includeMinor) {
    const occupiedYs = [...majors.map(m => m.y), ...dynamics.map(d => d.y)]
    for (const t of hours) {
      if (isMajorHour(t, dayStartMs)) continue
      const y = yInTickSegs(segs, t)
      if (y === null) continue
      if (occupiedYs.some(oy => Math.abs(y - oy) < minMinorGapPx)) continue
      minors.push({
        t,
        y,
        kind: 'minor',
        label: '',
      })
    }
  }

  return [...majors, ...minors, ...dynamics].sort((a, b) => a.y - b.y)
}
