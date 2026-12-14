// Multi-day spine context, Play-first resolution, timer isolation, and onboardingReplay write-guard tests.
// Run: node --test tests/multiday.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types.ts'
import type { Backend } from '../src/core/store.ts'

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

const { atDate, hm, parseLocalDate } =
  (await import('../src/core/time.ts')) as typeof import('../src/core/time')
const { timelineAnchor } = (await import('../src/core/timeline.ts')) as typeof import('../src/core/timeline')
const { S } = (await import('../src/core/state.ts')) as typeof import('../src/core/state')
const {
  D,
  DATE,
  LIVE_DATE,
  bedOf,
  cur,
  dayAnchor,
  inRep,
  isPlay,
  isPlayReady,
  isViewingToday,
  isViewingTomorrow,
  liveDay,
  project,
  resolveMode,
  tOf,
  tid,
  tomorrowDate,
  viewDate,
} = (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')
const {
  clearRest,
  clearTimer,
  dayKey,
  loadAll,
  loadDay,
  save,
  saveSet,
  setBackend,
  switchViewDate,
  writeDay,
  writeRest,
  writeSettings,
  writeTimer,
} = (await import('../src/core/store.ts')) as typeof import('../src/core/store')

function makeMemoryBackend(): { backend: Backend; map: Map<string, string> } {
  const map = new Map<string, string>()
  const backend: Backend = {
    get: k => (map.has(k) ? map.get(k)! : null),
    set: (k, v) => {
      map.set(k, v)
    },
    remove: k => {
      map.delete(k)
    },
    keys: () => [...map.keys()],
  }
  return { backend, map }
}

const mkItem = (p: Partial<Item> = {}): Item => ({
  id: 'read',
  k: 'read',
  t: 'Reading',
  m: 25,
  w: 'major',
  ic: '📖',
  reps: 3,
  repsDone: 0,
  status: 'todo',
  ...p,
})

function resetState(mem: ReturnType<typeof makeMemoryBackend>) {
  setBackend(mem.backend)
  S.preview = false
  S.onboardingReplay = false
  S.timer = null
  S.rest = null
  S.day = null
  S.days.clear()
  S.viewDate = LIVE_DATE
  S.set.onboarded = false
  S.set.bedtime = undefined
  S.set.zoom = 'fit'
}

test('atDate resolves local HH:MM on the specified calendar date across day & month boundaries', () => {
  const t1 = atDate('09:30', '2026-12-31')
  const t2 = atDate('09:30', '2027-01-01')
  const d1 = new Date(t1)
  const d2 = new Date(t2)

  assert.equal(d1.getFullYear(), 2026)
  assert.equal(d1.getMonth(), 11)
  assert.equal(d1.getDate(), 31)
  assert.equal(hm(t1), '09:30')

  assert.equal(d2.getFullYear(), 2027)
  assert.equal(d2.getMonth(), 0)
  assert.equal(d2.getDate(), 1)
  assert.equal(hm(t2), '09:30')
  assert.equal(t2 - t1, 864e5)

  const localMidnight = parseLocalDate('2026-06-15')
  assert.equal(localMidnight.getFullYear(), 2026)
  assert.equal(localMidnight.getMonth(), 5)
  assert.equal(localMidnight.getDate(), 15)
})

test('viewDate switching isolates today and tomorrow storage while preserving liveDay()', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  assert.equal(DATE, LIVE_DATE)
  assert.equal(isViewingToday(), true)
  assert.equal(isViewingTomorrow(), false)

  // Save a task on today
  const todayItem = mkItem({ id: 'gym', k: 'gym', t: 'Gym', m: 45, reps: undefined, repsDone: undefined })
  D().items = [todayItem]
  save()
  assert.equal(loadDay(LIVE_DATE)?.items.length, 1)

  // Switch to tomorrow and add a pinned task at 09:00 tomorrow
  const tmr = tomorrowDate()
  switchViewDate(tmr)
  assert.equal(viewDate(), tmr)
  assert.equal(isViewingToday(), false)
  assert.equal(isViewingTomorrow(), true)
  assert.equal(D().date, tmr)
  assert.equal(D().items.length, 0)
  assert.equal(liveDay().date, LIVE_DATE)
  assert.equal(liveDay().items[0]?.id, 'gym')

  const tmrPin = atDate('09:00', tmr)
  const tmrItem = mkItem({
    id: 'deep',
    k: 'c',
    t: 'Deep work',
    m: 60,
    at: tmrPin,
    reps: undefined,
    repsDone: undefined,
  })
  D().items = [tmrItem]
  save()

  // Storage isolation: dp-<tomorrow> saved with tomorrow's timestamp, dp-<today> untouched
  const savedTmr = loadDay(tmr)
  const savedToday = loadDay(LIVE_DATE)
  assert.equal(savedTmr?.date, tmr)
  assert.equal(savedTmr?.items.length, 1)
  assert.equal(savedTmr?.items[0].at, tmrPin)
  assert.equal(savedToday?.items.length, 1)
  assert.equal(savedToday?.items[0].id, 'gym')

  // Switch back to today
  switchViewDate(LIVE_DATE)
  assert.equal(isViewingToday(), true)
  assert.equal(D().items[0].id, 'gym')
})

test('timelineAnchor, dayAnchor, bedOf, and project keep tomorrow anchored on tomorrow’s calendar date', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  const tmr = tomorrowDate()
  const now = atDate('20:00', LIVE_DATE)
  const defaultTmrStart = atDate('09:00', tmr)

  // Pure timelineAnchor uses defaultStartMs on future dates instead of today's wall-clock now
  assert.equal(timelineAnchor({ date: tmr }, now, LIVE_DATE, defaultTmrStart), defaultTmrStart)
  const customStart = atDate('07:30', tmr)
  assert.equal(
    timelineAnchor({ date: tmr, planStart: customStart }, now, LIVE_DATE, defaultTmrStart),
    customStart,
  )

  // Bedtime resolves onto tomorrow (and late-night bedtime rolls to day+2)
  S.set.bedtime = '23:00'
  switchViewDate(tmr)
  const d = D()
  assert.equal(bedOf(d), atDate('23:00', tmr))

  S.set.bedtime = '00:30'
  assert.equal(bedOf(d), atDate('00:30', tmr) + 864e5)

  // Unpinned task on tomorrow projects from tomorrow 09:00 (not today's clock)
  d.items = [mkItem({ id: 't1', k: 'c', t: 'Plan', m: 30, reps: undefined, repsDone: undefined })]
  assert.equal(dayAnchor(d, now), defaultTmrStart)
  const p = project()
  assert.equal(p.map.t1, defaultTmrStart)
  assert.equal(p.end, defaultTmrStart + 30 * 60_000)
})

test('dp-timer and dp-rest stay strictly locked to LIVE_DATE across day switches', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  const tmr = tomorrowDate()
  const todayRead = mkItem({ id: 'read' })
  D().startedAt = Date.now() - 60_000
  D().items = [todayRead]
  S.timer = { date: LIVE_DATE, id: tid(todayRead), acc: 15_000, run: Date.now(), rang: false }
  S.rest = { date: LIVE_DATE, kind: 'rep', itemId: 'read', minutes: 5, startedAt: Date.now(), rang: false }
  save()
  writeTimer()
  writeRest()

  assert.equal(cur()?.id, 'read')
  assert.equal(tOf(todayRead), true)
  assert.equal(inRep(todayRead), true)

  // Switch to tomorrow and add an item with the EXACT SAME id ('read')
  switchViewDate(tmr)
  const tmrRead = mkItem({ id: 'read' })
  D().items = [tmrRead]
  save()

  // Live timer/rest must NOT bleed onto tomorrow's 'read' card
  assert.equal(cur(), null)
  assert.equal(tOf(tmrRead), false)
  assert.equal(inRep(tmrRead), false)

  // Storage still preserves today's timer and rest untouched
  assert.ok(mem.map.get('dp-timer')?.includes(LIVE_DATE))
  assert.ok(mem.map.get('dp-rest')?.includes(LIVE_DATE))

  // Attempting to write a timer or rest tagged with tomorrow is refused
  const savedTimerBefore = mem.map.get('dp-timer')
  const savedRestBefore = mem.map.get('dp-rest')
  S.timer = { date: tmr, id: 'read#0', acc: 0, run: Date.now(), rang: false }
  S.rest = { date: tmr, kind: 'rep', itemId: 'read', minutes: 5, startedAt: Date.now(), rang: false }
  writeTimer()
  writeRest()
  assert.equal(mem.map.get('dp-timer'), savedTimerBefore)
  assert.equal(mem.map.get('dp-rest'), savedRestBefore)

  // Reloading from storage restores LIVE_DATE timer/rest cleanly
  loadAll()
  assert.equal(S.timer?.date, LIVE_DATE)
  assert.equal(S.rest?.date, LIVE_DATE)
})

test('S.onboardingReplay suppresses every storage write and removal without mutating backend', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  const realItem = mkItem({ id: 'real', t: 'Real task', reps: undefined, repsDone: undefined })
  D().items = [realItem]
  S.set.onboarded = true
  S.set.theme = 'Amber'
  S.timer = { date: LIVE_DATE, id: 'real#0', acc: 1000, run: null, rang: false }
  S.rest = { date: LIVE_DATE, kind: 'break', itemId: 'real', minutes: 5, startedAt: Date.now(), rang: false }
  save()
  saveSet()
  writeTimer()
  writeRest()

  const snapshot = JSON.stringify([...mem.map.entries()].sort())

  // Enable replay sandbox and exercise every write/clear path
  S.onboardingReplay = true
  D().items.push(mkItem({ id: 'fake', t: 'Sandbox task', reps: undefined, repsDone: undefined }))
  S.set.theme = 'Teal'
  S.set.bedtime = '22:00'
  save()
  saveSet()
  writeDay(LIVE_DATE, D())
  writeDay(tomorrowDate(), { date: tomorrowDate(), items: [], coffee: [] } as Day)
  writeSettings(S.set)
  writeTimer()
  clearTimer()
  writeRest()
  clearRest()

  const afterSnapshot = JSON.stringify([...mem.map.entries()].sort())
  assert.equal(afterSnapshot, snapshot)
  assert.equal(loadDay(tomorrowDate()), null)
  assert.equal(JSON.parse(mem.map.get(dayKey(LIVE_DATE))!).items.length, 1)

  S.onboardingReplay = false
})

test('S.set.zoom persists unchanged across today <-> tomorrow switches', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  S.set.zoom = 'hour'
  saveSet()
  switchViewDate(tomorrowDate())
  assert.equal(S.set.zoom, 'hour')
  switchViewDate(LIVE_DATE)
  assert.equal(S.set.zoom, 'hour')

  S.set.zoom = 'day'
  switchViewDate(tomorrowDate())
  assert.equal(S.set.zoom, 'day')
  switchViewDate(LIVE_DATE)
  assert.equal(S.set.zoom, 'day')
})

test('Play-first resolution opens unstarted onboarded today in Play Mode without stamping startedAt', () => {
  const mem = makeMemoryBackend()
  resetState(mem)

  const item = mkItem({ id: 'first', t: 'Morning walk', reps: undefined, repsDone: undefined })
  const tmr = tomorrowDate()

  // Pure resolveMode checks
  assert.equal(
    resolveMode({ date: LIVE_DATE, items: [item] }, { liveDate: LIVE_DATE, onboarded: true }),
    'play',
  )
  assert.equal(
    resolveMode({ date: LIVE_DATE, items: [item] }, { liveDate: LIVE_DATE, onboarded: false }),
    'edit',
  )
  assert.equal(
    resolveMode({ date: LIVE_DATE, items: [item], mode: 'edit' }, { liveDate: LIVE_DATE, onboarded: true }),
    'edit',
  )
  assert.equal(resolveMode({ date: LIVE_DATE, items: [] }, { liveDate: LIVE_DATE, onboarded: true }), 'edit')
  assert.equal(resolveMode({ date: tmr, items: [item] }, { liveDate: LIVE_DATE, onboarded: true }), 'edit')

  // Live state checks: onboarded user with unstarted plan on today opens in Play-first ready state
  S.set.onboarded = true
  D().items = [item]
  assert.equal(D().startedAt, undefined)
  assert.equal(isPlay(), true)
  assert.equal(isPlayReady(), true)
  assert.equal(D().startedAt, undefined) // never auto-stamped on open

  // Switching to Edit mode explicitly exits Play mode
  D().mode = 'edit'
  assert.equal(isPlay(), false)
  assert.equal(isPlayReady(), false)

  // Switching back to Play mode enters Play-ready cleanly
  D().mode = 'play'
  assert.equal(isPlay(), true)
  assert.equal(isPlayReady(), true)

  // Navigating to tomorrow is ALWAYS Edit mode (non-live)
  switchViewDate(tmr)
  D().items = [mkItem({ id: 'tmr1', t: 'Tomorrow task', reps: undefined, repsDone: undefined })]
  assert.equal(isPlay(), false)
  assert.equal(isPlayReady(), false)
})

test('neighbourDays: the spine runs from the oldest saved day to tomorrow', async () => {
  const { neighbourDays } = await import('../src/core/history.ts')
  const live = '2026-12-14'
  // today: back to yesterday (saved), on to tomorrow
  assert.deepEqual(neighbourDays(live, live, '2026-12-01'), { prev: '2026-12-13', next: '2026-12-15' })
  // tomorrow is the end
  assert.deepEqual(neighbourDays('2026-12-15', live, '2026-12-01').next, null)
  // the oldest saved day is the start
  assert.deepEqual(neighbourDays('2026-12-01', live, '2026-12-01').prev, null)
  // nothing saved yet: no going back, even from today
  assert.deepEqual(neighbourDays(live, live, null).prev, null)
  // a past day goes on down, day by day, to today
  assert.deepEqual(neighbourDays('2026-12-13', live, '2026-12-01').next, live)
})
