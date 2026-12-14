// Offline sunrise, sunset, and real-hour sky phases/gradients (src/core/sun.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CITIES,
  SKY_COLORS,
  cityById,
  guessCity,
  isNight,
  skyGradientStops,
  skyPhaseAt,
  sunTimes,
  syntheticSkyStops,
} from '../src/core/sun.ts'

const hhmm = (ms: number, offsetH: number) => {
  const d = new Date(ms + offsetH * 36e5)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}

test('London sunrise and sunset are right within a few minutes', () => {
  const ldn = cityById('london')!
  // midsummer: about 04:43 and 21:21 BST (UTC+1)
  const s = sunTimes(Date.UTC(2026, 5, 21, 12), ldn.lat, ldn.lon)
  assert.ok(Math.abs(hhmm(s.rise!, 1) - (4 * 60 + 43)) < 8)
  assert.ok(Math.abs(hhmm(s.set!, 1) - (21 * 60 + 21)) < 8)
  // midwinter: about 08:04 and 15:54 GMT
  const w = sunTimes(Date.UTC(2026, 11, 21, 12), ldn.lat, ldn.lon)
  assert.ok(Math.abs(hhmm(w.rise!, 0) - (8 * 60 + 4)) < 8)
  assert.ok(Math.abs(hhmm(w.set!, 0) - (15 * 60 + 54)) < 8)
})

test('night and day in Tokyo (UTC+9)', () => {
  const tyo = cityById('tokyo')!
  assert.equal(isNight(Date.UTC(2026, 11, 13, 3), tyo), false) // 12:00 local
  assert.equal(isNight(Date.UTC(2026, 11, 13, 14), tyo), true) // 23:00 local
  assert.equal(isNight(Date.UTC(2026, 11, 12, 19), tyo), true) // 04:00 local
})

test('polar night and midnight sun do not break', () => {
  const north = { lat: 78, lon: 15 }
  assert.equal(isNight(Date.UTC(2026, 11, 21, 12), north), true)
  assert.equal(isNight(Date.UTC(2026, 5, 21, 0), north), false)
})

test('cities have unique ids, and a time zone picks a city', () => {
  assert.equal(new Set(CITIES.map(c => c.id)).size, CITIES.length)
  assert.equal(guessCity('Asia/Tokyo')?.id, 'tokyo')
  assert.equal(guessCity('Europe/London')?.id, 'london') // not Edinburgh, which shares the zone
  assert.equal(guessCity('Europe/Vienna')?.tz.startsWith('Europe/'), true)
  assert.equal(guessCity('Nowhere/Else'), undefined)
})

test('skyPhaseAt tracks real dawn, daylight, dusk, and night across seasons and latitudes', () => {
  const ldn = cityById('london')!
  // London winter solstice (Dec 21, 2026): sunrise ~08:04 GMT, sunset ~15:54 GMT
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 6, 0), ldn), 'night')
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 8, 0), ldn), 'dawn')
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 12, 0), ldn), 'day')
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 15, 55), ldn), 'dusk')
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 17, 15), ldn), 'night')

  // London summer solstice (Jun 21, 2026): 16:30 UTC (17:30 BST) is full daylight; ~20:21 UTC is dusk
  assert.equal(skyPhaseAt(Date.UTC(2026, 5, 21, 16, 30), ldn), 'day')
  assert.equal(skyPhaseAt(Date.UTC(2026, 5, 21, 20, 20), ldn), 'dusk')
  assert.equal(skyPhaseAt(Date.UTC(2026, 5, 21, 22, 0), ldn), 'night')

  // Northern winter (Stockholm, UTC+1): sunset ~14:48 local (13:48 UTC) -> dusk in mid-afternoon, night by 16:00 local
  const sto = cityById('stockholm')!
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 13, 50), sto), 'dusk')
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 15, 0), sto), 'night')

  // Cross-UTC-day city (Tokyo UTC+9)
  const tyo = cityById('tokyo')!
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 13, 3, 0), tyo), 'day') // 12:00 JST
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 13, 7, 30), tyo), 'dusk') // 16:30 JST (sunset ~16:28)
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 13, 12, 0), tyo), 'night') // 21:00 JST

  // Polar extremes
  const north = { lat: 78, lon: 15 }
  assert.equal(skyPhaseAt(Date.UTC(2026, 11, 21, 12, 0), north), 'night')
  assert.equal(skyPhaseAt(Date.UTC(2026, 5, 21, 12, 0), north), 'day')
})

test('skyGradientStops emits smooth ordered daylight -> sunset -> twilight -> night stops', () => {
  const ldn = cityById('london')!
  const t0 = Date.UTC(2026, 11, 21, 10, 0)
  const t1 = Date.UTC(2026, 11, 21, 22, 0)
  const stops = skyGradientStops(t0, t1, ldn)

  assert.equal(stops[0].pos, 0)
  assert.equal(stops[0].phase, 'day')
  assert.equal(stops[0].color, SKY_COLORS.day)
  assert.equal(stops[stops.length - 1].pos, 1)
  assert.equal(stops[stops.length - 1].phase, 'night')
  assert.equal(stops[stops.length - 1].color, SKY_COLORS.night)

  // Must include sunset peak and twilight between 15:00 and 17:00 GMT (~0.42..0.58 of 10:00..22:00)
  const duskStops = stops.filter(s => s.phase === 'dusk')
  assert.ok(duskStops.length >= 2)
  assert.ok(duskStops.some(s => s.color === SKY_COLORS.dusk && s.pos > 0.4 && s.pos < 0.6))
  assert.ok(duskStops.some(s => s.color === SKY_COLORS.twilight))

  // Strictly non-decreasing positions and timestamps
  for (let i = 1; i < stops.length; i++) {
    assert.ok(stops[i].pos >= stops[i - 1].pos)
    assert.ok(stops[i].t >= stops[i - 1].t)
  }
})

test('skyGradientStops handles midday-only, overnight, mid-twilight, and polar spans cleanly', () => {
  const ldn = cityById('london')!
  // Pure midday -> all day stops
  const midday = skyGradientStops(Date.UTC(2026, 5, 21, 10, 0), Date.UTC(2026, 5, 21, 14, 0), ldn)
  assert.equal(midday.length, 2)
  assert.ok(midday.every(s => s.phase === 'day' && s.color === SKY_COLORS.day))

  // Starting mid-sunset interpolates smoothly with color-mix
  const s = sunTimes(Date.UTC(2026, 11, 21, 12, 0), ldn.lat, ldn.lon)
  const midSunset = skyGradientStops(s.set! - 20 * 60_000, s.set! + 120 * 60_000, ldn)
  assert.equal(midSunset[0].phase, 'dusk')
  assert.ok(midSunset[0].color.startsWith('color-mix('))

  // Overnight span (18:00 -> 10:00 next morning) crosses night -> dawn -> day
  const overnight = skyGradientStops(Date.UTC(2026, 11, 21, 18, 0), Date.UTC(2026, 11, 22, 10, 0), ldn)
  assert.equal(overnight[0].phase, 'night')
  assert.ok(overnight.some(st => st.phase === 'dawn'))
  assert.equal(overnight[overnight.length - 1].phase, 'day')

  // Polar night & midnight sun
  const north = { lat: 78, lon: 15 }
  const pNight = skyGradientStops(Date.UTC(2026, 11, 21, 9, 0), Date.UTC(2026, 11, 21, 21, 0), north)
  assert.equal(pNight.length, 2)
  assert.ok(pNight.every(st => st.phase === 'night' && st.color === SKY_COLORS.night))

  const pDay = skyGradientStops(Date.UTC(2026, 5, 21, 9, 0), Date.UTC(2026, 5, 21, 21, 0), north)
  assert.equal(pDay.length, 2)
  assert.ok(pDay.every(st => st.phase === 'day' && st.color === SKY_COLORS.day))

  // Zero/reversed span does not throw or produce NaN
  const zero = skyGradientStops(Date.UTC(2026, 11, 21, 12, 0), Date.UTC(2026, 11, 21, 12, 0), ldn)
  assert.equal(zero.length, 2)
  assert.equal(zero[0].pos, 0)
  assert.equal(zero[1].pos, 1)
})

test('syntheticSkyStops provides a smooth fallback curve with seamless midnight loop continuity', () => {
  const day0 = new Date(2026, 11, 14, 0, 0, 0, 0).getTime()
  const day1 = new Date(2026, 11, 15, 0, 0, 0, 0).getTime()

  const fullDay = syntheticSkyStops(day0, day1, 7 * 60, 23 * 60)
  assert.equal(fullDay[0].pos, 0)
  assert.equal(fullDay[fullDay.length - 1].pos, 1)
  // Midnight loop continuity: 00:00 and 24:00 both resolve identically to --sky-night
  assert.equal(fullDay[0].phase, 'night')
  assert.equal(fullDay[0].color, SKY_COLORS.night)
  assert.equal(fullDay[fullDay.length - 1].phase, 'night')
  assert.equal(fullDay[fullDay.length - 1].color, SKY_COLORS.night)

  // Includes dawn, day, and dusk transitions in non-decreasing order
  assert.ok(fullDay.some(s => s.phase === 'dawn'))
  assert.ok(fullDay.some(s => s.phase === 'day' && s.color === SKY_COLORS.day))
  assert.ok(fullDay.some(s => s.phase === 'dusk'))
  for (let i = 1; i < fullDay.length; i++) {
    assert.ok(fullDay[i].pos >= fullDay[i - 1].pos)
    assert.ok(fullDay[i].t >= fullDay[i - 1].t)
  }

  // Late-night bedtime past midnight (01:00) still yields midnight-safe night bounds
  const late = syntheticSkyStops(day0, day1, 8 * 60, 1 * 60)
  assert.equal(late[0].color, SKY_COLORS.night)
  assert.equal(late[late.length - 1].color, SKY_COLORS.night)

  // Real city 24h span also loops identically on --sky-night across midnight (00:00 == 24:00)
  const ldn = cityById('london')!
  const ldn24 = skyGradientStops(Date.UTC(2026, 11, 14, 0, 0), Date.UTC(2026, 11, 15, 0, 0), ldn)
  assert.equal(ldn24[0].color, SKY_COLORS.night)
  assert.equal(ldn24[ldn24.length - 1].color, SKY_COLORS.night)

  // Zero-length span safe
  const z = syntheticSkyStops(day0 + 12 * 36e5, day0 + 12 * 36e5)
  assert.equal(z.length, 2)
  assert.equal(z[0].phase, 'day')
})
