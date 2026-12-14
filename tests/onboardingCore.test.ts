// Unit tests for Phase 5 core onboarding math: 24h clock angle<->time, daylight arc,
// wake/bed awake duration across midnight, and non-mutating onboarding replay sandbox.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Backend } from '../src/core/store.ts'
import type { Day } from '../src/core/types.ts'

// Resolve extensionless relative imports inside src/core/* when running directly under Node.
const nodeMod: string = 'node:module'
const { registerHooks } = await import(nodeMod)
registerHooks({
  resolve(specifier: string, context: unknown, nextResolve: (s: string, c: unknown) => unknown) {
    try {
      return nextResolve(specifier, context)
    } catch (err) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) {
        return nextResolve(specifier + '.ts', context)
      }
      throw err
    }
  },
})

const {
  angleToMinutes,
  arcPath24h,
  awakeDurationMinutes,
  circularMinuteDiff,
  createReplaySnapshot,
  daylightArcForClock,
  formatAwakeDuration,
  hhmmToMinutes,
  minutesToAngle,
  minutesToHHMM,
  pointerToAngle,
  polarPoint,
  restoreReplaySnapshot,
  snapMinutes,
} = (await import('../src/core/clockMath.ts')) as typeof import('../src/core/clockMath')
const { S } = (await import('../src/core/state.ts')) as typeof import('../src/core/state')
const { clearRest, clearTimer, save, saveSet, setBackend, writeDay, writeRest, writeSettings, writeTimer } =
  (await import('../src/core/store.ts')) as typeof import('../src/core/store')
const { cityById } = (await import('../src/core/sun.ts')) as typeof import('../src/core/sun')
const { LIVE_DATE } = (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')

test('24h clock angle <-> minutes round-trips cleanly around the dial and snaps to 15m', () => {
  assert.equal(minutesToAngle(0), 0)
  assert.equal(minutesToAngle(6 * 60), 90)
  assert.equal(minutesToAngle(12 * 60), 180)
  assert.equal(minutesToAngle(18 * 60), 270)
  assert.equal(minutesToAngle(24 * 60), 0)

  assert.equal(angleToMinutes(0), 0)
  assert.equal(angleToMinutes(90), 360)
  assert.equal(angleToMinutes(180), 720)
  assert.equal(angleToMinutes(270), 1080)
  assert.equal(angleToMinutes(-90), 1080)

  // Snapping to 15m increments
  assert.equal(snapMinutes(7 * 60 + 7), 7 * 60)
  assert.equal(snapMinutes(7 * 60 + 8), 7 * 60 + 15)
  assert.equal(snapMinutes(23 * 60 + 55), 0)

  // Pointer polar directions (0° top, 90° right, 180° bottom, 270° left)
  assert.equal(Math.round(pointerToAngle(0, -100)), 0)
  assert.equal(Math.round(pointerToAngle(100, 0)), 90)
  assert.equal(Math.round(pointerToAngle(0, 100)), 180)
  assert.equal(Math.round(pointerToAngle(-100, 0)), 270)

  const top = polarPoint(100, 100, 80, 0)
  assert.equal(Math.round(top.x), 100)
  assert.equal(Math.round(top.y), 20)
})

test('hhmm parsing, formatting, awake duration across midnight, and SVG arc paths', () => {
  assert.equal(hhmmToMinutes('07:30', 420), 450)
  assert.equal(hhmmToMinutes('23:45', 0), 1425)
  assert.equal(hhmmToMinutes('invalid', 420), 420)
  assert.equal(minutesToHHMM(450), '07:30')
  assert.equal(minutesToHHMM(-15), '23:45')

  // Normal daytime awake span: 07:00 -> 23:00 = 16h
  assert.equal(awakeDurationMinutes(7 * 60, 23 * 60), 16 * 60)
  assert.equal(formatAwakeDuration(16 * 60), '16h awake')
  assert.equal(formatAwakeDuration(15 * 60 + 30), '15h 30m awake')

  // Cross-midnight night-owl span: 08:00 -> 01:00 = 17h
  assert.equal(awakeDurationMinutes(8 * 60, 1 * 60), 17 * 60)
  assert.equal(formatAwakeDuration(17 * 60), '17h awake')

  // Shortest circular diff wraps across midnight
  assert.equal(circularMinuteDiff(23 * 60 + 50, 10), 20)

  // Arc path emits valid SVG M ... A ... command
  const arc = arcPath24h(110, 110, 88, 7 * 60, 23 * 60)
  assert.ok(arc.startsWith('M '))
  assert.ok(arc.includes(' A 88 88 0 1 1 '))
  assert.equal(arcPath24h(110, 110, 88, 420, 420), '')
})

test('daylightArcForClock computes valid daylight/dawn/dusk spans for cities, fallback, and polar extremes', () => {
  // Fallback when no city is selected
  const fallback = daylightArcForClock(null)
  assert.equal(fallback.polarNight, false)
  assert.equal(fallback.polarDay, false)
  assert.equal(fallback.riseMin, 390)
  assert.equal(fallback.setMin, 1170)
  assert.ok(fallback.dawn !== null && fallback.daylight !== null && fallback.dusk !== null)

  // Mid-latitude city (London at summer solstice: 2026-06-21 noon UTC)
  const london = cityById('london')!
  const summer = daylightArcForClock(london, Date.UTC(2026, 5, 21, 12, 0))
  assert.equal(summer.polarNight, false)
  assert.equal(summer.polarDay, false)
  assert.ok(summer.riseMin !== null && summer.setMin !== null)
  assert.ok(summer.daylight !== null)

  // Polar night (high arctic latitude in December)
  const arcticWinter = daylightArcForClock({ lat: 78, lon: 15 }, Date.UTC(2026, 11, 21, 12, 0))
  assert.equal(arcticWinter.polarNight, true)
  assert.equal(arcticWinter.daylight, null)

  // Midnight sun (high arctic latitude in June)
  const arcticSummer = daylightArcForClock({ lat: 78, lon: 15 }, Date.UTC(2026, 5, 21, 12, 0))
  assert.equal(arcticSummer.polarDay, true)
  assert.ok(arcticSummer.daylight !== null)
})

test('onboarding replay snapshot/restore preserves live state byte-for-byte with zero storage writes', () => {
  const store = new Map<string, string>()
  let writes = 0
  let removes = 0
  const memBackend: Backend = {
    get: k => store.get(k) ?? null,
    set: (k, v) => {
      writes++
      store.set(k, v)
    },
    remove: k => {
      removes++
      store.delete(k)
    },
    keys: () => [...store.keys()],
  }
  setBackend(memBackend)

  const originalDay: Day = {
    date: LIVE_DATE,
    items: [{ id: 'a1', k: 'read', t: 'Reading', m: 30, w: 'mid', ic: '▤', status: 'todo' }],
    coffee: [],
  }
  S.viewDate = LIVE_DATE
  S.day = originalDay
  S.days.clear()
  S.days.set(LIVE_DATE, originalDay)
  S.set.city = 'london'
  S.set.bedtime = '23:00'
  S.set.wakeTime = '07:00'
  S.set.onboarded = true
  S.timer = { date: LIVE_DATE, id: 'a1', acc: 5000, run: null, rang: false }
  S.rest = null
  S.onboardingReplay = false

  // Seed initial storage baseline
  writeDay(LIVE_DATE, originalDay)
  writeSettings(S.set)
  writeTimer()
  const beforeEntries = JSON.stringify([...store.entries()].sort())
  const beforeState = JSON.stringify({
    day: S.day,
    days: [...S.days.entries()],
    set: S.set,
    timer: S.timer,
    rest: S.rest,
    viewDate: S.viewDate,
  })
  writes = 0
  removes = 0

  // Enter replay sandbox
  const snap = createReplaySnapshot(S)
  S.onboardingReplay = true

  // Mutate everything freely during replay and attempt all storage write/clear paths
  S.set.city = 'tokyo'
  S.set.tz = 'Asia/Tokyo'
  S.set.bedtime = '01:00'
  S.set.wakeTime = '09:00'
  S.set.purposes = ['study']
  S.day!.items.push({ id: 'tmp', k: 'c', t: 'Class', m: 60, w: 'major', ic: '◆', status: 'todo' })
  S.days.set('2099-01-01', { date: '2099-01-01', items: [], coffee: [] })
  S.timer = null
  S.rest = { date: LIVE_DATE, kind: 'break', itemId: 'tmp', minutes: 5, startedAt: 1000 }
  S.viewDate = '2099-01-01'

  save()
  saveSet()
  writeDay(LIVE_DATE, S.day!)
  writeSettings(S.set)
  writeTimer()
  clearTimer()
  writeRest()
  clearRest()

  // Zero writes and zero removes during replay
  assert.equal(writes, 0)
  assert.equal(removes, 0)
  assert.equal(JSON.stringify([...store.entries()].sort()), beforeEntries)

  // Restore snapshot and confirm byte-for-byte identity
  restoreReplaySnapshot(S, snap)
  assert.equal(S.onboardingReplay, false)
  const afterState = JSON.stringify({
    day: S.day,
    days: [...S.days.entries()],
    set: S.set,
    timer: S.timer,
    rest: S.rest,
    viewDate: S.viewDate,
  })
  assert.equal(afterState, beforeState)
  assert.equal(JSON.stringify([...store.entries()].sort()), beforeEntries)
})
