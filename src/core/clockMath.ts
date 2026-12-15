// Pure zero-DOM 24-hour interactive clock math, daylight/night arc computation,
// and non-mutating onboarding replay snapshot/restore helpers.
import type { RestState } from './play.ts'
import { sunTimes, TWILIGHT_MIN, type City } from './sun.ts'
import type { Day, Settings, Timer } from './types.ts'

export const MINUTES_PER_DAY = 1440
export const CLOCK_STEP_MIN = 15

export interface ClockPoint {
  x: number
  y: number
}

export interface DaylightArcInfo {
  /** Sunrise in local minutes since midnight (0..1440), or null in polar night/day. */
  riseMin: number | null
  /** Sunset in local minutes since midnight (0..1440), or null in polar night/day. */
  setMin: number | null
  /** True when the sun never rises (polar night). */
  polarNight: boolean
  /** True when the sun never sets (midnight sun). */
  polarDay: boolean
  /** Dawn twilight band [startMin, endMin] around sunrise. */
  dawn: [number, number] | null
  /** Daylight span [startMin, endMin] from sunrise to sunset. */
  daylight: [number, number] | null
  /** Dusk twilight band [startMin, endMin] around sunset. */
  dusk: [number, number] | null
}

/** Normalize any minute count cleanly into [0, 1440). */
export function normalizeMinutes(min: number): number {
  const m = Math.round(min)
  return ((m % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
}

/** Snap minutes to the nearest `step` (default 15m), normalized into [0, 1440). */
export function snapMinutes(min: number, step = CLOCK_STEP_MIN): number {
  const s = Math.max(1, Math.round(step))
  return normalizeMinutes(Math.round(min / s) * s)
}

/** Parse "HH:MM" into minutes since midnight [0, 1440), or fallback if invalid. */
export function hhmmToMinutes(v: string | undefined, fallback: number): number {
  if (!v) return normalizeMinutes(fallback)
  const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim())
  if (!m) return normalizeMinutes(fallback)
  const h = Number(m[1])
  const mm = Number(m[2])
  if (!Number.isFinite(h) || !Number.isFinite(mm) || h < 0 || h > 23 || mm < 0 || mm > 59) {
    return normalizeMinutes(fallback)
  }
  return h * 60 + mm
}

/** A typed 24-hour time as "HH:MM", or '' when it isn't one. Accepts 9:05, 0930, 930, 09.30, 21h15 and 7 (07:00). */
export function parse24h(v: string): string {
  const m = /^\s*([01]?\d|2[0-3])\s*[:.h]?\s*([0-5]\d)?\s*$/.exec(v)
  if (!m) return ''
  return m[1].padStart(2, '0') + ':' + (m[2] ?? '00')
}

/** Format minutes since midnight as 24h "HH:MM". */
export function minutesToHHMM(min: number): string {
  const n = normalizeMinutes(min)
  const h = Math.floor(n / 60)
  const m = n % 60
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
}

/**
 * Convert minutes since midnight (0..1440) to clockwise angle in degrees where
 * 00:00 = 0° (12 o'clock top), 06:00 = 90° (right), 12:00 = 180° (bottom), 18:00 = 270° (left).
 */
export function minutesToAngle(min: number): number {
  return (normalizeMinutes(min) / MINUTES_PER_DAY) * 360
}

/** Convert a clockwise angle in degrees (0° = top) back to minutes since midnight (optionally snapped). */
export function angleToMinutes(deg: number, step = CLOCK_STEP_MIN): number {
  const normDeg = ((deg % 360) + 360) % 360
  const raw = (normDeg / 360) * MINUTES_PER_DAY
  return step > 0 ? snapMinutes(raw, step) : normalizeMinutes(raw)
}

/** Convert pointer coordinates relative to ring center `(dx, dy)` into clockwise degrees (0° = top). */
export function pointerToAngle(dx: number, dy: number): number {
  const rad = Math.atan2(dx, -dy)
  return ((rad * 180) / Math.PI + 360) % 360
}

/** Polar point on a circle centered at `(cx, cy)` with radius `r` at clockwise `deg` (0° = top). */
export function polarPoint(cx: number, cy: number, r: number, deg: number): ClockPoint {
  const rad = (deg * Math.PI) / 180
  return {
    x: cx + Math.sin(rad) * r,
    y: cy - Math.cos(rad) * r,
  }
}

/** SVG arc path from `startMin` clockwise to `endMin` on a 24h circle of radius `r` centered at `(cx, cy)`. */
export function arcPath24h(cx: number, cy: number, r: number, startMin: number, endMin: number): string {
  const span = awakeDurationMinutes(startMin, endMin)
  if (span <= 0) return ''
  // Clamp full-circle SVG arc slightly below 360° so start and end points don't collapse.
  const clampedSpan = Math.min(span, MINUTES_PER_DAY - 1)
  const a0 = minutesToAngle(startMin)
  const a1 = a0 + (clampedSpan / MINUTES_PER_DAY) * 360
  const p0 = polarPoint(cx, cy, r, a0)
  const p1 = polarPoint(cx, cy, r, a1)
  const large = clampedSpan > MINUTES_PER_DAY / 2 ? 1 : 0
  return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`
}

/**
 * Duration in minutes from `wakeMin` clockwise to `bedMin` (handles cross-midnight bedtimes like 08:00 → 01:00 = 17h).
 * When wake and bed are equal, returns 0.
 */
export function awakeDurationMinutes(wakeMin: number, bedMin: number): number {
  const w = normalizeMinutes(wakeMin)
  const b = normalizeMinutes(bedMin)
  return b >= w ? b - w : MINUTES_PER_DAY - w + b
}

/** Shortest circular distance in minutes between two 24h clock times. */
export function circularMinuteDiff(a: number, b: number): number {
  const d = Math.abs(normalizeMinutes(a) - normalizeMinutes(b))
  return Math.min(d, MINUTES_PER_DAY - d)
}

/** Minutes asleep: from bedtime clockwise round to wake-up (the rest of the 24h ring). */
export function sleepDurationMinutes(wakeMin: number, bedMin: number): number {
  const awake = awakeDurationMinutes(wakeMin, bedMin)
  return awake === 0 ? 0 : MINUTES_PER_DAY - awake
}

/**
 * A point part-way (`t` 0..1) from `from` to `to` round the 24h ring, taking the shorter way round
 * (so 23:30 → 00:30 passes midnight instead of sweeping back through the day). Used to animate the handles.
 */
export function lerpMinutes(from: number, to: number, t: number): number {
  const a = normalizeMinutes(from)
  let d = normalizeMinutes(to) - a
  if (d > MINUTES_PER_DAY / 2) d -= MINUTES_PER_DAY
  else if (d < -MINUTES_PER_DAY / 2) d += MINUTES_PER_DAY
  return normalizeMinutes(a + d * Math.max(0, Math.min(1, t)))
}

/** Hour labels round the full 24h ring, every `every` hours: [label, clockwise angle in degrees]. */
export function hourLabels24(every = 3): [string, number][] {
  const out: [string, number][] = []
  for (let h = 0; h < 24; h += every) out.push([String(h).padStart(2, '0'), (h / 24) * 360])
  return out
}

/** Human-readable awake span, e.g. "16h awake" or "15h 30m awake". */
export function formatAwakeDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h && r) return `${h}h ${r}m awake`
  if (h) return `${h}h awake`
  return `${r}m awake`
}

/**
 * Compute daylight, dawn, and dusk bands (in local minutes since midnight) for the 24h clock ring.
 * Uses `core/sun.ts` when a city is given; falls back to a gentle 06:30–19:30 curve when unset.
 */
export function daylightArcForClock(
  city?: Pick<City, 'lat' | 'lon'> | null,
  refTimestamp = Date.now(),
): DaylightArcInfo {
  if (!city) {
    const riseMin = 6 * 60 + 30
    const setMin = 19 * 60 + 30
    return {
      riseMin,
      setMin,
      polarNight: false,
      polarDay: false,
      dawn: [normalizeMinutes(riseMin - TWILIGHT_MIN), normalizeMinutes(riseMin + TWILIGHT_MIN / 2)],
      daylight: [riseMin, setMin],
      dusk: [normalizeMinutes(setMin - TWILIGHT_MIN / 2), normalizeMinutes(setMin + TWILIGHT_MIN)],
    }
  }
  const s = sunTimes(refTimestamp, city.lat, city.lon)
  if (s.rise === null || s.set === null) {
    return {
      riseMin: null,
      setMin: null,
      polarNight: s.night,
      polarDay: !s.night,
      dawn: null,
      daylight: s.night ? null : [0, MINUTES_PER_DAY - 1],
      dusk: null,
    }
  }
  const toLocalMin = (ms: number) => {
    const d = new Date(ms)
    return d.getHours() * 60 + d.getMinutes()
  }
  const riseMin = toLocalMin(s.rise)
  const setMin = toLocalMin(s.set)
  return {
    riseMin,
    setMin,
    polarNight: false,
    polarDay: false,
    dawn: [normalizeMinutes(riseMin - TWILIGHT_MIN), normalizeMinutes(riseMin + TWILIGHT_MIN / 2)],
    daylight: [riseMin, setMin],
    dusk: [normalizeMinutes(setMin - TWILIGHT_MIN / 2), normalizeMinutes(setMin + TWILIGHT_MIN)],
  }
}

// ---- Non-mutating onboarding replay snapshot/restore contract ----

export interface ReplayTargetState {
  day: Day | null
  days: Map<string, Day>
  set: Settings
  timer: Timer | null
  rest: RestState | null
  viewDate: string
  onboardingReplay: boolean
}

export interface ReplaySnapshot {
  day: Day | null
  days: [string, Day][]
  set: Settings
  timer: Timer | null
  rest: RestState | null
  viewDate: string
}

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** Capture an isolated deep snapshot of live in-memory app state before entering onboarding replay. */
export function createReplaySnapshot(state: ReplayTargetState): ReplaySnapshot {
  const days: [string, Day][] = []
  state.days.forEach((d, k) => {
    days.push([k, deepClone(d)])
  })
  return {
    day: state.day ? deepClone(state.day) : null,
    days,
    set: deepClone(state.set),
    timer: state.timer ? deepClone(state.timer) : null,
    rest: state.rest ? deepClone(state.rest) : null,
    viewDate: state.viewDate,
  }
}

/** Restore a previously captured snapshot byte-for-byte back onto live app state and clear replay mode. */
export function restoreReplaySnapshot(state: ReplayTargetState, snap: ReplaySnapshot): void {
  state.days.clear()
  for (const [k, d] of snap.days) {
    state.days.set(k, deepClone(d))
  }
  state.viewDate = snap.viewDate
  if (snap.day) {
    const restoredDay = state.days.get(snap.day.date) ?? deepClone(snap.day)
    state.day = restoredDay
    if (restoredDay.date) state.days.set(restoredDay.date, restoredDay)
  } else {
    state.day = null
  }
  state.set = deepClone(snap.set)
  state.timer = snap.timer ? deepClone(snap.timer) : null
  state.rest = snap.rest ? deepClone(snap.rest) : null
  state.onboardingReplay = false
}
