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
