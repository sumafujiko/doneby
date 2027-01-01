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
  // but a day to come always leads back to today
  assert.deepEqual(neighbourDays('2026-12-15', live, null).prev, live)
  // a past day goes on down, day by day, to today
  assert.deepEqual(neighbourDays('2026-12-13', live, '2026-12-01').next, live)
})

test('weightedPullProgress & weightedPullMetrics apply non-linear tactile resistance and armed/ready thresholds', async () => {
  const { DAY_NAV_ARM_RATIO, DAY_NAV_THRESHOLD, weightedPullMetrics, weightedPullProgress } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')

  // Boundary & invalid inputs
  assert.equal(weightedPullProgress(0), 0)
  assert.equal(weightedPullProgress(-40), 0)
  assert.equal(weightedPullProgress(Number.NaN), 0)
  assert.equal(weightedPullProgress(DAY_NAV_THRESHOLD), 1)
  assert.equal(weightedPullProgress(DAY_NAV_THRESHOLD * 3), 1)

  // Strictly increasing and concave (tactile resistance: early pull advances faster than late pull)
  const q1 = weightedPullProgress(DAY_NAV_THRESHOLD * 0.25)
  const q2 = weightedPullProgress(DAY_NAV_THRESHOLD * 0.5)
  const q3 = weightedPullProgress(DAY_NAV_THRESHOLD * 0.75)
  const q4 = weightedPullProgress(DAY_NAV_THRESHOLD)
  assert.ok(q1 > 0 && q1 < q2 && q2 < q3 && q3 < q4)
  assert.ok(q1 - 0 > q4 - q3, 'resistance should increase near commit threshold')

  // Armed vs ready progression
  const early = weightedPullMetrics(DAY_NAV_THRESHOLD * 0.2)
  assert.equal(early.armed, false)
  assert.equal(early.ready, false)
  assert.ok(early.reveal > 0 && early.reveal <= 1)

  const armedNotReady = weightedPullMetrics(DAY_NAV_THRESHOLD * 0.85)
  assert.ok(armedNotReady.progress >= DAY_NAV_ARM_RATIO)
  assert.equal(armedNotReady.armed, true)
  assert.equal(armedNotReady.ready, false)

  const ready = weightedPullMetrics(DAY_NAV_THRESHOLD)
  assert.equal(ready.armed, true)
  assert.equal(ready.ready, true)
  assert.equal(ready.progress, 1)
  assert.equal(ready.reveal, 1)
})

test('wheelPush: only a push that starts at the edge may change the day, and its glide stays part of it', async () => {
  const { wheelPush } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')
  // scrolling up through the page and gliding into the top: still the same push, no pull
  let p = wheelPush({ at: 0, edge: null }, 1000, null)
  p = wheelPush(p, 1050, null)
  p = wheelPush(p, 1100, 'up')
  assert.equal(p.edge, null)
  // after a pause, a new push that starts at the top may
  p = wheelPush(p, 1500, 'up')
  assert.equal(p.edge, 'up')
  assert.equal(wheelPush(p, 1550, 'up').edge, 'up')
})

test('shouldShowNowMarker restricts #nowRoot strictly to Today (never past or future days)', async () => {
  const { shouldShowNowMarker } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')
  const live = '2026-12-15'
  const past = '2026-12-14'
  const future = '2026-12-16'

  // Past days: NEVER show NOW regardless of items or mode
  assert.equal(
    shouldShowNowMarker({
      viewDate: past,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: false,
      isStarted: true,
      hasCurrentTask: true,
    }),
    false,
  )
  assert.equal(
    shouldShowNowMarker({
      viewDate: past,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: true,
      isStarted: true,
      hasCurrentTask: true,
    }),
    false,
  )

  // Future days: NEVER show NOW
  assert.equal(
    shouldShowNowMarker({
      viewDate: future,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: false,
      isStarted: false,
      hasCurrentTask: false,
    }),
    false,
  )

  // Today: shows in Edit with items, or Play when started with an active task; hides when empty
  assert.equal(
    shouldShowNowMarker({
      viewDate: live,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: false,
      isStarted: false,
      hasCurrentTask: false,
    }),
    true,
  )
  assert.equal(
    shouldShowNowMarker({
      viewDate: live,
      liveDate: live,
      hasVisibleItems: false,
      isPlayMode: false,
      isStarted: false,
      hasCurrentTask: false,
    }),
    false,
  )
  assert.equal(
    shouldShowNowMarker({
      viewDate: live,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: true,
      isStarted: true,
      hasCurrentTask: true,
    }),
    true,
  )
  assert.equal(
    shouldShowNowMarker({
      viewDate: live,
      liveDate: live,
      hasVisibleItems: true,
      isPlayMode: true,
      isStarted: true,
      hasCurrentTask: false,
    }),
    false,
  )
})

test('resolveDayCapState isolates bedtime/finish per day, scopes sleep/wake animations to Today, and never outputs --:--', async () => {
  S.set.lang = 'en'
  const { resolveDayCapState } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')
  const live = '2026-12-15'
  const past = '2026-12-14'
  const future = '2026-12-16'

  const todayBed = atDate('23:00', live)
  const pastBed = atDate('23:00', past)
  const futureBed = atDate('23:00', future)
  const todayNow = atDate('14:00', live)

  // 1. Today unstarted with tasks -> live wake pulse + live sleep animation + accurate finish & free time
  const todayPlan = resolveDayCapState({
    day: { date: live, items: [mkItem({ id: 'a', m: 45, reps: undefined, repsDone: undefined })] },
    viewDate: live,
    liveDate: live,
    projectedEndMs: atDate('18:30', live),
    bedMs: todayBed,
    freeTotalMin: 270,
    hasCurrentTask: false,
  })
  assert.equal(todayPlan.isToday, true)
  assert.equal(todayPlan.animateWake, true)
  assert.equal(todayPlan.animateSleep, true)
  assert.equal(todayPlan.charged, false)
  assert.equal(todayPlan.finishText, '18:30')
  assert.equal(todayPlan.bedText, '23:00')
  assert.equal(todayPlan.bedOver, false)
  assert.equal(todayPlan.bedSubText, '4h 30m free')

  // 2. Today empty -> never emits "--:--"
  const todayEmpty = resolveDayCapState({
    day: { date: live, items: [] },
    viewDate: live,
    liveDate: live,
    projectedEndMs: todayNow,
    bedMs: todayBed,
    freeTotalMin: 540,
    hasCurrentTask: false,
  })
  assert.equal(todayEmpty.finishMs, null)
  assert.ok(todayEmpty.finishText !== '--:--')
  assert.equal(todayEmpty.finishText, 'no tasks')
  assert.equal(todayEmpty.animateSleep, true)

  // 3. Past empty day with Today's clock accidentally passed as projectedEndMs -> NEVER leaks Today's clock!
  const pastEmpty = resolveDayCapState({
    day: { date: past, items: [] },
    viewDate: past,
    liveDate: live,
    projectedEndMs: todayNow, // 15h AFTER pastBed — must be ignored on past days!
    bedMs: pastBed,
    freeTotalMin: 0,
    hasCurrentTask: false,
  })
  assert.equal(pastEmpty.kind, 'past')
  assert.equal(pastEmpty.isToday, false)
  assert.equal(pastEmpty.animateWake, false)
  assert.equal(pastEmpty.animateSleep, false)
  assert.equal(pastEmpty.charged, false)
  assert.equal(pastEmpty.finishMs, null)
  assert.equal(pastEmpty.finishText, 'no record')
  assert.ok(pastEmpty.finishText !== '--:--')
  assert.equal(pastEmpty.bedOver, false)
  assert.equal(pastEmpty.bedSubText, '')

  // 4. Past day with completed item doneAt before pastBed -> historical finish & before-bed delta, static caps
  const pastDone = resolveDayCapState({
    day: {
      date: past,
      startedAt: atDate('09:00', past),
      items: [
        mkItem({
          id: 'p1',
          status: 'done',
          doneAt: atDate('21:30', past),
          reps: undefined,
          repsDone: undefined,
        }),
      ],
    },
    viewDate: past,
    liveDate: live,
    projectedEndMs: todayNow,
    bedMs: pastBed,
    freeTotalMin: 0,
    hasCurrentTask: false,
  })
  assert.equal(pastDone.animateWake, false)
  assert.equal(pastDone.animateSleep, false)
  assert.equal(pastDone.charged, false)
  assert.equal(pastDone.finishText, '21:30')
  assert.equal(pastDone.bedText, '23:00')
  assert.equal(pastDone.bedOver, false)
  assert.equal(pastDone.bedSubText, '1h 30m before bed')

  // 5. Past day finished AFTER pastBed -> accurately reports over bedtime on that day
  const pastOver = resolveDayCapState({
    day: {
      date: past,
      startedAt: atDate('10:00', past),
      items: [
        mkItem({
          id: 'p2',
          status: 'done',
          doneAt: atDate('23:45', past),
          reps: undefined,
          repsDone: undefined,
        }),
      ],
    },
    viewDate: past,
    liveDate: live,
    projectedEndMs: todayNow,
    bedMs: pastBed,
    freeTotalMin: 0,
    hasCurrentTask: false,
  })
  assert.equal(pastOver.bedOver, true)
  assert.equal(pastOver.bedSubText, '45m over')

  // 6. Future day (Tomorrow) empty -> static caps, never "--:--"
  const futureEmpty = resolveDayCapState({
    day: { date: future, items: [] },
    viewDate: future,
    liveDate: live,
    projectedEndMs: atDate('09:00', future),
    bedMs: futureBed,
    freeTotalMin: 840,
    hasCurrentTask: false,
  })
  assert.equal(futureEmpty.kind, 'future')
  assert.equal(futureEmpty.animateWake, false)
  assert.equal(futureEmpty.animateSleep, false)
  assert.equal(futureEmpty.charged, false)
  assert.equal(futureEmpty.finishText, 'no tasks')
  assert.ok(futureEmpty.finishText !== '--:--')
  assert.equal(futureEmpty.bedOver, false)
  assert.equal(futureEmpty.bedSubText, '14h 00m free')

  // 7. Future day with planned items -> accurate finish & free time, still no sleep/wake live animations
  const futurePlanned = resolveDayCapState({
    day: { date: future, items: [mkItem({ id: 'f1', m: 60, reps: undefined, repsDone: undefined })] },
    viewDate: future,
    liveDate: live,
    projectedEndMs: atDate('17:00', future),
    bedMs: futureBed,
    freeTotalMin: 360,
    hasCurrentTask: false,
  })
  assert.equal(futurePlanned.animateWake, false)
  assert.equal(futurePlanned.animateSleep, false)
  assert.equal(futurePlanned.finishText, '17:00')
  assert.equal(futurePlanned.bedOver, false)
  assert.equal(futurePlanned.bedSubText, '6h 00m free')

  // 8. Tight buffer (<10m, freeTotalMin=0) -> never displays "00m free"
  const todayTight = resolveDayCapState({
    day: { date: live, items: [mkItem({ id: 't1', m: 60, reps: undefined, repsDone: undefined })] },
    viewDate: live,
    liveDate: live,
    projectedEndMs: atDate('23:28', live),
    bedMs: atDate('23:30', live),
    freeTotalMin: 0,
    hasCurrentTask: true,
  })
  assert.equal(todayTight.bedOver, false)
  assert.equal(todayTight.bedSubText, '02m before bed')

  const todayOnTime = resolveDayCapState({
    day: { date: live, items: [mkItem({ id: 't1', m: 60, reps: undefined, repsDone: undefined })] },
    viewDate: live,
    liveDate: live,
    projectedEndMs: atDate('23:30', live),
    bedMs: atDate('23:30', live),
    freeTotalMin: 0,
    hasCurrentTask: true,
  })
  assert.equal(todayOnTime.bedOver, false)
  assert.equal(todayOnTime.bedSubText, 'on time')
})

test('bedOf resolves independently on past, today, and tomorrow dates without leaking Today', () => {
  const mem = makeMemoryBackend()
  resetState(mem)
  const { shiftDate } = {
    shiftDate: (d: string, n: number) => {
      const dt = parseLocalDate(d)
      dt.setDate(dt.getDate() + n)
      const pad2 = (x: number) => (x < 10 ? '0' + x : String(x))
      return dt.getFullYear() + '-' + pad2(dt.getMonth() + 1) + '-' + pad2(dt.getDate())
    },
  }
  const yest = shiftDate(LIVE_DATE, -1)
  const tmr = tomorrowDate()
  S.set.bedtime = '23:15'

  const pastBed = bedOf({ date: yest, items: [], coffee: [] } as Day)
  const todayBed = bedOf({ date: LIVE_DATE, items: [], coffee: [] } as Day)
  const tmrBed = bedOf({ date: tmr, items: [], coffee: [] } as Day)

  assert.equal(pastBed, atDate('23:15', yest))
  assert.equal(tmrBed, atDate('23:15', tmr))
  assert.ok(pastBed! < todayBed! && todayBed! < tmrBed!)
})

test('formatDayBannerMeta summarizes past, today, and future days cleanly', async () => {
  const { formatDayBannerMeta } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')
  const mem = makeMemoryBackend()
  resetState(mem)
  S.set.lang = 'en'
  const tmr = tomorrowDate()
  const yestDt = parseLocalDate(LIVE_DATE)
  yestDt.setDate(yestDt.getDate() - 1)
  const pad2 = (x: number) => (x < 10 ? '0' + x : String(x))
  const yest = yestDt.getFullYear() + '-' + pad2(yestDt.getMonth() + 1) + '-' + pad2(yestDt.getDate())

  assert.equal(formatDayBannerMeta(LIVE_DATE), 'today')
  assert.equal(formatDayBannerMeta(tmr), 'nothing planned')
  assert.equal(formatDayBannerMeta(yest), 'no record')

  writeDay(yest, {
    date: yest,
    items: [
      mkItem({ id: 'a', status: 'done', reps: undefined, repsDone: undefined }),
      mkItem({ id: 'b', status: 'todo', reps: undefined, repsDone: undefined }),
    ],
    coffee: [],
  } as Day)
  assert.equal(formatDayBannerMeta(yest), '1/2 done')

  writeDay(tmr, {
    date: tmr,
    items: [mkItem({ id: 'c', status: 'todo', reps: undefined, repsDone: undefined })],
    coffee: [],
  } as Day)
  assert.equal(formatDayBannerMeta(tmr), '1 planned')
})

test('Edit mode disables edge scroll/swipe day navigation by default', async () => {
  const { EDIT_EDGE_DAY_NAV_DEFAULT } =
    (await import('../src/features/spine/dayNav.ts')) as typeof import('../src/features/spine/dayNav')
  assert.equal(EDIT_EDGE_DAY_NAV_DEFAULT, false)
})

test('while a break runs, the task after it starts when it is over, and only then', () => {
  resetState(makeMemoryBackend())
  const it = mkItem({ id: 'a', t: 'Reading', m: 30, reps: undefined, repsDone: undefined })
  D().items = [it]
  D().startedAt = Date.now() - 3_600_000
  const startsIn = () => Math.abs(Math.round((project().map.a - Date.now()) / 60_000))
  assert.equal(startsIn(), 0)
  const rest = { date: LIVE_DATE, kind: 'break' as const, itemId: 'a', minutes: 10, startedAt: Date.now() }
  S.rest = rest
  assert.equal(startsIn(), 10)
  S.rest = { ...rest, waiting: true }
  assert.equal(startsIn(), 0, 'only asked about, not running')
  S.rest = { ...rest, startedAt: Date.now() - 15 * 60_000 }
  assert.equal(startsIn(), 0, 'over')
  S.rest = null
})
