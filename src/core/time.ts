// Small time and number helpers. Dates are always local time.

export const pad = (n: number) => String(n).padStart(2, '0')

/** Today's date as YYYY-MM-DD (local, never toISOString). */
export const today = () => {
  const d = new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** A timestamp as HH:MM. */
export const hm = (t: number | undefined) => {
  const d = new Date(t ?? NaN)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

/** Whole calendar days between `dateStr` (local midnight) and `ms`: 0 = same day, 1 = next day (+1d), etc. */
export function dayOffset(ms: number | undefined, dateStr: string): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return 0
  const d0 = atDate('00:00', dateStr)
  const d = new Date(ms)
  const d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((d1 - d0) / 86_400_000)
}

/** Format a timestamp as HH:MM, appending " (+1d)" (or "+2d", etc.) when it crosses past midnight of `dateStr`. */
export const hmDay = (ms: number | undefined, dateStr: string): string => {
  const base = hm(ms)
  const off = dayOffset(ms, dateStr)
  return off > 0 ? base + ' (+' + off + 'd)' : base
}

/** The date that times are told from: a day that goes on past midnight says "02:10", not "02:10 (+1d)", once it is night. */
export const toldFrom = (date: string, live: string) => (date === live && today() > date ? today() : date)

/** Minutes as "1h 05m" / "25m". */
export const hmin = (m: number) => {
  const h = Math.floor(m / 60),
    r = m % 60
  return (h ? h + 'h ' : '') + pad(r) + 'm'
}

/** Minutes since midnight as HH:MM. */
export const mm2hm = (m: number) => pad(Math.floor(m / 60) % 24) + ':' + pad(Math.round(m) % 60)

/** Minutes since midnight of a timestamp. */
export const minOfDay = (t: number) => {
  const d = new Date(t)
  return d.getHours() * 60 + d.getMinutes()
}

/** "HH:MM" on the same day as `base` (default: now), as a timestamp. */
export const atToday = (v: string, base?: number) => {
  const [h, m] = v.split(':').map(Number),
    d = new Date(base || Date.now())
  d.setHours(h, m, 0, 0)
  return d.getTime()
}

/** "HH:MM" on a specific local calendar date `YYYY-MM-DD`, as a timestamp. */
export const atDate = (v: string, dateStr: string) => {
  const mDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (!mDate) return atToday(v)
  const [h, m] = v.split(':').map(Number)
  return new Date(+mDate[1], +mDate[2] - 1, +mDate[3], h || 0, m || 0, 0, 0).getTime()
}

const nextDay = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number),
    n = new Date(y, m - 1, d + 1)
  return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate())
}
/** A timestamp as a clock time of the day `dateStr`: "25:30" is 01:30 the next morning. Null outside those two days. */
export const clockOn = (t: number, dateStr: string): string | null => {
  for (const [k, day] of [dateStr, nextDay(dateStr)].entries())
    if (t >= atDate('00:00', day) && t < atDate('00:00', nextDay(day))) {
      const [h, m] = hm(t).split(':')
      return pad(+h + 24 * k) + ':' + m
    }
  return null
}
/** The timestamp of "HH:MM" on the day `dateStr`; "25:30" is 01:30 the next morning. */
export const timeOn = (clock: string, dateStr: string) => {
  const [h, m] = clock.split(':')
  return +h < 24 ? atDate(clock, dateStr) : atDate(pad(+h - 24) + ':' + m, nextDay(dateStr))
}

/**
 * Resolve a typed "HH:MM" clock time on `dateStr`.
 * Early post-midnight times (00:00–04:59) roll to tonight's next-day midnight when the day's
 * bedtime runs past midnight, evening tasks (>= 18:00) are already on the day, or `now` is
 * already in the afternoon/evening of `dateStr`.
 */
export function resolveClockForDay(
  clock: string,
  dateStr: string,
  ctx: { now?: number; bedMs?: number; wakeMs?: number; latestItemMs?: number } = {},
): number {
  const [hStr, mStr] = clock.split(':')
  const h = Number(hStr)
  if (!Number.isFinite(h)) return atDate(clock, dateStr)
  if (h >= 24) return timeOn(clock, dateStr)
  const dayStart = atDate('00:00', dateStr)
  const base = atDate(pad(h) + ':' + (mStr || '00'), dateStr)
  if (h >= 5) return base
  if (ctx.now != null && ctx.now >= dayStart && ctx.now < dayStart + 5 * 36e5 && base >= ctx.now - 60_000) {
    return base
  }
  const nextMorning = base + 86_400_000
  const pastMidnightBed =
    ctx.bedMs != null && ctx.bedMs >= dayStart + 86_400_000 && nextMorning <= ctx.bedMs + 2 * 36e5
  const hasEveningTask = ctx.latestItemMs != null && ctx.latestItemMs >= dayStart + 18 * 36e5
  const isAfternoonOrEveningToday =
    ctx.now != null &&
    ctx.now >= dayStart + 12 * 36e5 &&
    ctx.now < dayStart + 86_400_000 &&
    (!ctx.wakeMs || base < ctx.wakeMs)
  if (pastMidnightBed || hasEveningTask || isAfternoonOrEveningToday) return nextMorning
  return base
}

/** A typed clock time as HH:MM: "745", "7:45", "0745", "7.45pm", "19h30", "7"; null when it is not a time. */
export const parseClock = (raw: string): string | null => {
  const m = /^(\d{1,2})(?:[:.h\s]?(\d{2})|[:.h](\d))?\s*([ap])?\.?(?:m\.?)?$/i.exec(raw.trim())
  if (!m) return null
  let h = +m[1]
  const min = +(m[2] ?? m[3] ?? 0)
  if (m[4]) {
    if (h < 1 || h > 12) return null
    h = (h % 12) + (m[4].toLowerCase() === 'p' ? 12 : 0)
  }
  if (h === 24 && !min) h = 0
  return h < 24 && min < 60 ? pad(h) + ':' + pad(min) : null
}

/** Parse a local YYYY-MM-DD string into a Date at local midnight (never UTC). */
export const parseLocalDate = (dateStr: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date()
}

export const eur = (n: number) => '€' + (Math.round(n * 100) / 100).toFixed(2)

/** The next whole hour or quarter after `t`, or the one before it. */
export function stepTime(t: number, by: number): number {
  const d = new Date(t),
    min = d.getHours() * 60 + d.getMinutes(),
    size = Math.abs(by),
    to = by > 0 ? (Math.floor(min / size) + 1) * size : (Math.ceil(min / size) - 1) * size
  return t - (t % 60_000) + (to - min) * 60_000
}
