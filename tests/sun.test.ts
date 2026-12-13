// Offline sunrise and sunset (src/core/sun.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CITIES, cityById, guessCity, isNight, sunTimes } from '../src/core/sun.ts'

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
