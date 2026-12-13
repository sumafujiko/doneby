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
