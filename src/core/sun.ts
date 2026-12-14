// Sunrise and sunset, worked out offline from a city's latitude and longitude (no location permission, no
// network). Used to show leaves that fall after dark as night. Accurate to a few minutes, which is plenty here.
// No DOM: tests in tests/sun.test.ts.

export interface City {
  id: string
  name: string
  lat: number
  lon: number
  /** IANA time zone, used only to guess the nearest city from the browser */
  tz: string
}

/** Big cities across every inhabited time zone, sorted by name. Pick the nearest one. */
export const CITIES: City[] = (
  [
    ['Amsterdam', 52.37, 4.9, 'Europe/Amsterdam'],
    ['Anchorage', 61.22, -149.9, 'America/Anchorage'],
    ['Athens', 37.98, 23.73, 'Europe/Athens'],
    ['Auckland', -36.85, 174.76, 'Pacific/Auckland'],
    ['Bangkok', 13.76, 100.5, 'Asia/Bangkok'],
    ['Beijing', 39.9, 116.4, 'Asia/Shanghai'],
    ['Berlin', 52.52, 13.4, 'Europe/Berlin'],
    ['Bogotá', 4.71, -74.07, 'America/Bogota'],
    ['Buenos Aires', -34.6, -58.38, 'America/Argentina/Buenos_Aires'],
    ['Cairo', 30.04, 31.24, 'Africa/Cairo'],
    ['Cape Town', -33.92, 18.42, 'Africa/Johannesburg'],
    ['Chicago', 41.88, -87.63, 'America/Chicago'],
    ['Denver', 39.74, -104.99, 'America/Denver'],
    ['Dubai', 25.2, 55.27, 'Asia/Dubai'],
    ['Dublin', 53.35, -6.26, 'Europe/Dublin'],
    ['Edinburgh', 55.95, -3.19, 'Europe/London'],
    ['Helsinki', 60.17, 24.94, 'Europe/Helsinki'],
    ['Hong Kong', 22.32, 114.17, 'Asia/Hong_Kong'],
    ['Honolulu', 21.31, -157.86, 'Pacific/Honolulu'],
    ['Istanbul', 41.01, 28.98, 'Europe/Istanbul'],
    ['Jakarta', -6.21, 106.85, 'Asia/Jakarta'],
    ['Johannesburg', -26.2, 28.05, 'Africa/Johannesburg'],
    ['Karachi', 24.86, 67.01, 'Asia/Karachi'],
    ['Lagos', 6.52, 3.38, 'Africa/Lagos'],
    ['Lima', -12.05, -77.04, 'America/Lima'],
    ['Lisbon', 38.72, -9.14, 'Europe/Lisbon'],
    ['London', 51.51, -0.13, 'Europe/London'],
    ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
    ['Madrid', 40.42, -3.7, 'Europe/Madrid'],
    ['Manchester', 53.48, -2.24, 'Europe/London'],
    ['Manila', 14.6, 120.98, 'Asia/Manila'],
    ['Melbourne', -37.81, 144.96, 'Australia/Melbourne'],
    ['Mexico City', 19.43, -99.13, 'America/Mexico_City'],
    ['Moscow', 55.76, 37.62, 'Europe/Moscow'],
    ['Mumbai', 19.08, 72.88, 'Asia/Kolkata'],
    ['Nairobi', -1.29, 36.82, 'Africa/Nairobi'],
    ['New York', 40.71, -74.01, 'America/New_York'],
    ['Oslo', 59.91, 10.75, 'Europe/Oslo'],
    ['Paris', 48.86, 2.35, 'Europe/Paris'],
    ['Perth', -31.95, 115.86, 'Australia/Perth'],
    ['Reykjavík', 64.15, -21.94, 'Atlantic/Reykjavik'],
    ['Rome', 41.9, 12.5, 'Europe/Rome'],
    ['São Paulo', -23.55, -46.63, 'America/Sao_Paulo'],
    ['Seoul', 37.57, 126.98, 'Asia/Seoul'],
    ['Singapore', 1.35, 103.82, 'Asia/Singapore'],
    ['Stockholm', 59.33, 18.07, 'Europe/Stockholm'],
    ['Sydney', -33.87, 151.21, 'Australia/Sydney'],
    ['Tokyo', 35.68, 139.69, 'Asia/Tokyo'],
    ['Toronto', 43.65, -79.38, 'America/Toronto'],
    ['Vancouver', 49.28, -123.12, 'America/Vancouver'],
    ['Warsaw', 52.23, 21.01, 'Europe/Warsaw'],
  ] as [string, number, number, string][]
).map(([name, lat, lon, tz]) => ({
  id: name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z]+/g, '-'),
  name,
  lat,
  lon,
  tz,
}))

export const cityById = (id?: string) => CITIES.find(c => c.id === id)

/** The best guess at the user's city from a time zone (e.g. the browser's): same zone, else same region. */
export function guessCity(tz?: string): City | undefined {
  if (!tz) return undefined
  const named = tz.split('/').pop()!.replace(/_/g, ' ')
  return (
    CITIES.find(c => c.tz === tz && c.name === named) ||
    CITIES.find(c => c.tz === tz) ||
    CITIES.find(c => c.tz.split('/')[0] === tz.split('/')[0])
  )
}

const RAD = Math.PI / 180
const sin = (d: number) => Math.sin(d * RAD)
const cos = (d: number) => Math.cos(d * RAD)

/**
 * Sunrise and sunset (ms) for the UTC day containing `t`. `null` rise/set: the sun never rises (polar night,
 * `night: true`) or never sets (midnight sun, `night: false`) that day.
 */
export function sunTimes(t: number, lat: number, lon: number) {
  const jd = Math.floor(t / 864e5) + 0.5 + 2440587.5, // that UTC day's noon, as a Julian day
    n = Math.round(jd - 2451545 + 0.0008),
    js = n - lon / 360,
    m = (((357.5291 + 0.98560028 * js) % 360) + 360) % 360,
    c = 1.9148 * sin(m) + 0.02 * sin(2 * m) + 0.0003 * sin(3 * m),
    l = (m + c + 180 + 102.9372) % 360,
    transit = 2451545 + js + 0.0053 * sin(m) - 0.0069 * sin(2 * l),
    dec = Math.asin(sin(l) * sin(23.4397)) / RAD,
    cw = (sin(-0.833) - sin(lat) * sin(dec)) / (cos(lat) * cos(dec))
  if (cw > 1) return { rise: null, set: null, night: true }
  if (cw < -1) return { rise: null, set: null, night: false }
  const w = Math.acos(cw) / RAD / 360,
    ms = (j: number) => Math.round((j - 2440587.5) * 864e5)
  return { rise: ms(transit - w), set: ms(transit + w), night: false }
}

/** Is it dark at time `t` in this city? */
export function isNight(t: number, city: { lat: number; lon: number }) {
  for (const k of [-1, 0, 1]) {
    const s = sunTimes(t + k * 864e5, city.lat, city.lon)
    if (s.rise === null) {
      if (k === 0) return s.night
      continue
    }
    if (t >= s.rise && t < s.set) return false
  }
  return true
}

export type SkyPhase = 'day' | 'dawn' | 'dusk' | 'night'

/** Length of dawn/dusk twilight transition (minutes) around sunrise and sunset. */
export const TWILIGHT_MIN = 45
const TWILIGHT_MS = TWILIGHT_MIN * 60_000
const DAY_MS = 864e5

/** Theme-friendly CSS color tokens for each stage of the real-hour sky wash. */
export const SKY_COLORS = {
  day: 'var(--sky-day)',
  dawn: 'var(--sky-dawn)',
  dusk: 'var(--sky-dusk)',
  twilight: 'var(--sky-twilight)',
  night: 'var(--sky-night)',
} as const

export interface SkyStop {
  /** Normalized position along [t0, t1], in [0, 1] */
  pos: number
  /** Clock timestamp (ms) */
  t: number
  /** Solar phase at this stop */
  phase: SkyPhase
  /** CSS color token or blended color-mix() for this stop */
  color: string
}

/**
 * Which part of the solar cycle `t` falls in for this city:
 * - 'day': full daylight (more than 45 min after sunrise and 45 min before sunset)
 * - 'dawn': ~45-min dawn/sunrise transition around sunrise
 * - 'dusk': ~45-min golden sunset/dusk twilight transition around sunset
 * - 'night': full night
 */
export function skyPhaseAt(t: number, city: { lat: number; lon: number }): SkyPhase {
  let polarDay = false
  let inDawn = false
  let inDusk = false
  for (const k of [-2, -1, 0, 1, 2]) {
    const s = sunTimes(t + k * DAY_MS, city.lat, city.lon)
    if (s.rise === null) {
      if (k === 0 && !s.night) polarDay = true
      continue
    }
    const tw = Math.min(TWILIGHT_MS, Math.max(0, (s.set - s.rise) / 2))
    if (t > s.rise + tw && t < s.set - tw) return 'day'
    const mid = (s.rise + s.set) / 2
    if (t >= s.rise - TWILIGHT_MS && t <= s.rise + tw && t < mid) inDawn = true
    if (t >= s.set - tw && t <= s.set + TWILIGHT_MS && t >= mid) inDusk = true
  }
  if (polarDay) return 'day'
  if (inDusk) return 'dusk'
  if (inDawn) return 'dawn'
  return 'night'
}

interface SkyPoint {
  t: number
  phase: SkyPhase
  color: string
}

function buildControlPointsFromSpans(spans: { rise: number; set: number }[]): SkyPoint[] {
  spans.sort((a, b) => a.rise - b.rise)
  const pts: SkyPoint[] = []
  for (let i = 0; i < spans.length; i++) {
    const { rise, set } = spans[i]
    const twDay = Math.min(TWILIGHT_MS, Math.max(0, (set - rise) / 2))
    const prevNight = i > 0 ? rise - spans[i - 1].set : DAY_MS
    const nextNight = i + 1 < spans.length ? spans[i + 1].rise - set : DAY_MS
    const twPre = Math.min(TWILIGHT_MS, Math.max(0, prevNight / 2))
    const twPost = Math.min(TWILIGHT_MS, Math.max(0, nextNight / 2))

    if (prevNight >= 2 * TWILIGHT_MS) {
      pts.push({ t: rise - TWILIGHT_MS, phase: 'night', color: SKY_COLORS.night })
    }
    if (twPre > 0) {
      pts.push({ t: Math.round(rise - twPre * 0.45), phase: 'dawn', color: SKY_COLORS.twilight })
    }
    pts.push({ t: rise, phase: 'dawn', color: SKY_COLORS.dawn })
    pts.push({ t: Math.round(rise + twDay), phase: 'day', color: SKY_COLORS.day })
    if (set - twDay > rise + twDay + 1000) {
      pts.push({ t: Math.round(set - twDay), phase: 'day', color: SKY_COLORS.day })
    }
    pts.push({ t: set, phase: 'dusk', color: SKY_COLORS.dusk })
    if (twPost > 0) {
      pts.push({ t: Math.round(set + twPost * 0.5), phase: 'dusk', color: SKY_COLORS.twilight })
    }
    if (nextNight >= 2 * TWILIGHT_MS) {
      pts.push({ t: set + TWILIGHT_MS, phase: 'night', color: SKY_COLORS.night })
    }
  }
  return pts
}

function solarControlPoints(t0: number, t1: number, city: { lat: number; lon: number }): SkyPoint[] {
  const d0 = Math.floor(t0 / DAY_MS) - 2
  const d1 = Math.floor(t1 / DAY_MS) + 2
  const spans: { rise: number; set: number }[] = []
  for (let d = d0; d <= d1; d++) {
    const s = sunTimes(d * DAY_MS + 432e5, city.lat, city.lon)
    if (s.rise !== null && s.set !== null) spans.push({ rise: s.rise, set: s.set })
  }
  return buildControlPointsFromSpans(spans)
}

function colorAtPoint(t: number, pts: SkyPoint[], fallbackPhase: SkyPhase): string {
  if (!pts.length) return fallbackPhase === 'day' ? SKY_COLORS.day : SKY_COLORS.night
  if (t <= pts[0].t) return pts[0].color
  if (t >= pts[pts.length - 1].t) return pts[pts.length - 1].color
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1]
    if (t >= a.t && t <= b.t) {
      if (a.color === b.color || b.t <= a.t) return a.color
      const pct = Math.round(((t - a.t) / (b.t - a.t)) * 100)
      if (pct <= 0) return a.color
      if (pct >= 100) return b.color
      return `color-mix(in srgb, ${b.color} ${pct}%, ${a.color})`
    }
  }
  return SKY_COLORS.night
}

function phaseFromSpans(t: number, spans: { rise: number; set: number }[]): SkyPhase {
  let inDawn = false
  let inDusk = false
  for (const s of spans) {
    const tw = Math.min(TWILIGHT_MS, Math.max(0, (s.set - s.rise) / 2))
    if (t > s.rise + tw && t < s.set - tw) return 'day'
    const mid = (s.rise + s.set) / 2
    if (t >= s.rise - TWILIGHT_MS && t <= s.rise + tw && t < mid) inDawn = true
    if (t >= s.set - tw && t <= s.set + TWILIGHT_MS && t >= mid) inDusk = true
  }
  if (inDusk) return 'dusk'
  if (inDawn) return 'dawn'
  return 'night'
}

/**
 * Compute smooth daylight → golden sunset/twilight → night gradient stops across any clock span [t0, t1]
 * using real sunrise & sunset times for `city`.
 */
export function skyGradientStops(t0: number, t1: number, city: { lat: number; lon: number }): SkyStop[] {
  if (t1 <= t0) {
    const phase = skyPhaseAt(t0, city)
    const color =
      phase === 'day'
        ? SKY_COLORS.day
        : phase === 'dawn'
          ? SKY_COLORS.dawn
          : phase === 'dusk'
            ? SKY_COLORS.dusk
            : SKY_COLORS.night
    return [
      { pos: 0, t: t0, phase, color },
      { pos: 1, t: t0, phase, color },
    ]
  }
  const pts = solarControlPoints(t0, t1, city)
  const span = t1 - t0
  const p0 = skyPhaseAt(t0, city),
    p1 = skyPhaseAt(t1, city)
  const stops: SkyStop[] = [{ pos: 0, t: t0, phase: p0, color: colorAtPoint(t0, pts, p0) }]
  for (const p of pts) {
    if (p.t <= t0 + 1000 || p.t >= t1 - 1000) continue
    stops.push({ pos: (p.t - t0) / span, t: p.t, phase: p.phase, color: p.color })
  }
  stops.push({ pos: 1, t: t1, phase: p1, color: colorAtPoint(t1, pts, p1) })
  return stops
}

/**
 * Fallback synthetic solar curve when no city is chosen (derived from usual wake & bed minutes in [0, 1440)).
 * Dawn sits near wake (clamped to 05:00..09:00) and dusk sits ~2h before bed (clamped to 17:00..21:30),
 * guaranteeing `00:00` and `24:00` always resolve to identical `SKY_COLORS.night` tokens for seamless day looping.
 */
export function syntheticSkyStops(t0: number, t1: number, wakeMin = 420, bedMin = 1380): SkyStop[] {
  const normWake = ((wakeMin % 1440) + 1440) % 1440
  const normBedRaw = ((bedMin % 1440) + 1440) % 1440
  const riseMin = Math.max(300, Math.min(540, normWake)) // 05:00 .. 09:00
  const effBed = normBedRaw <= riseMin + 240 ? normBedRaw + 1440 : normBedRaw
  const setMin = Math.max(1020, Math.min(1290, effBed - 120)) // 17:00 .. 21:30

  const startDay = new Date(Math.min(t0, t1))
  startDay.setHours(0, 0, 0, 0)
  const endDay = new Date(Math.max(t0, t1))
  endDay.setHours(0, 0, 0, 0)

  const spans: { rise: number; set: number }[] = []
  const cursor = new Date(startDay)
  cursor.setDate(cursor.getDate() - 1)
  const limit = endDay.getTime() + DAY_MS
  while (cursor.getTime() <= limit) {
    const mid = cursor.getTime()
    spans.push({ rise: mid + riseMin * 60_000, set: mid + setMin * 60_000 })
    cursor.setDate(cursor.getDate() + 1)
  }

  if (t1 <= t0) {
    const phase = phaseFromSpans(t0, spans)
    const color =
      phase === 'day'
        ? SKY_COLORS.day
        : phase === 'dawn'
          ? SKY_COLORS.dawn
          : phase === 'dusk'
            ? SKY_COLORS.dusk
            : SKY_COLORS.night
    return [
      { pos: 0, t: t0, phase, color },
      { pos: 1, t: t0, phase, color },
    ]
  }

  const pts = buildControlPointsFromSpans(spans)
  const span = t1 - t0
  const p0 = phaseFromSpans(t0, spans),
    p1 = phaseFromSpans(t1, spans)
  const stops: SkyStop[] = [{ pos: 0, t: t0, phase: p0, color: colorAtPoint(t0, pts, p0) }]
  for (const p of pts) {
    if (p.t <= t0 + 1000 || p.t >= t1 - 1000) continue
    stops.push({ pos: (p.t - t0) / span, t: p.t, phase: p.phase, color: p.color })
  }
  stops.push({ pos: 1, t: t1, phase: p1, color: colorAtPoint(t1, pts, p1) })
  return stops
}
