// Small time and number helpers. Dates are always local time.

export const pad = (n: number) => String(n).padStart(2, '0')

/** Today's date as YYYY-MM-DD (local, never toISOString). */
export const today = () => {
  const d = new Date()
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
}

/** A timestamp as HH:MM. */
export const hm = (t: number | undefined) => {
  const d = new Date(t as number)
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
  const d = new Date(t as number)
  return d.getHours() * 60 + d.getMinutes()
}

/** "HH:MM" on the same day as `base` (default: now), as a timestamp. */
export const atToday = (v: string, base?: number) => {
  const [h, m] = v.split(':').map(Number),
    d = new Date(base || Date.now())
  d.setHours(h, m, 0, 0)
  return d.getTime()
}

export const eur = (n: number) => '€' + (Math.round(n * 100) / 100).toFixed(2)
