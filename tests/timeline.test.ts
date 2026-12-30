// 24-hour Edit timeline & Auto-Side organization tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DAY_SCALE_MAX_PPM,
  DAY_SCALE_MIN_PPM,
  OVERVIEW_MAX_PPM,
  OVERVIEW_MIN_PPM,
  autoSideId,
  completedFlipSide,
  computeDayScaleLayout,
  computeOverviewLayout,
  dayWakeBedBounds,
  dayPpm,
  dayWindowBounds,
  withinDay,
  flowStarts,
  chronoOrder,
  clampPin,
  isPastInEdit,
  nowDividerIndex,
  resolveBedtimeMs,
  resolveScaleLevel,
  sideForItem,
  timelineAnchor,
} from '../src/core/timeline.ts'

test('sideForItem organizes done vs open cards cleanly for done-left, done-right, and alt', () => {
  assert.equal(autoSideId('done-left'), 'done-left')
  assert.equal(autoSideId('done-right'), 'done-right')
  assert.equal(autoSideId('bogus'), 'alt')

  assert.equal(sideForItem({ status: 'done', side: 'R' }, 0, 'done-left'), 'L')
  assert.equal(sideForItem({ status: 'todo', side: 'L' }, 0, 'done-left'), 'R')

  assert.equal(sideForItem({ status: 'done', side: 'L' }, 0, 'done-right'), 'R')
  assert.equal(sideForItem({ status: 'todo', side: 'R' }, 0, 'done-right'), 'L')

  assert.equal(sideForItem({ status: 'todo', side: 'L' }, 1, 'alt'), 'L')
  assert.equal(sideForItem({ status: 'todo' }, 1, 'alt'), 'R')
})

test('completedFlipSide always flips across the spine in alt mode and honors auto-side modes', () => {
  assert.equal(completedFlipSide('L', 'alt'), 'R')
  assert.equal(completedFlipSide('R', 'alt'), 'L')
  assert.equal(completedFlipSide('R', 'done-left'), 'L')
  assert.equal(completedFlipSide('L', 'done-right'), 'R')
})

test('timelineAnchor uses 24h planStart in Edit mode and real-time now once Play mode starts', () => {
  const sevenAM = 1000
  const ninePM = 9000
  assert.equal(timelineAnchor({ planStart: sevenAM }, ninePM), sevenAM)
  assert.equal(timelineAnchor({}, ninePM), ninePM)
  assert.equal(timelineAnchor({ startedAt: 8500, planStart: sevenAM }, ninePM), ninePM)
})

test('nowDividerIndex places the live now marker chronologically in Edit mode and before first todo in Play mode', () => {
  const now = 500000
  const vis = [
    { id: 'a', status: 'todo' as const },
    { id: 'b', status: 'todo' as const },
    { id: 'c', status: 'todo' as const },
  ]
  const map = { a: 200000, b: 350000, c: 600000 }
  assert.equal(nowDividerIndex(vis, map, now, false), 2)
  assert.equal(isPastInEdit(vis[0], map, now, false), true)
  assert.equal(isPastInEdit(vis[2], map, now, false), false)

  // All items in the past -> marker sits at the end (below past items)
  assert.equal(nowDividerIndex(vis, { a: 100, b: 200, c: 300 }, now, false), 3)

  // Play mode: right before first unfinished item
  const liveVis = [
    { id: 'a', status: 'done' as const },
    { id: 'b', status: 'todo' as const },
  ]
  assert.equal(nowDividerIndex(liveVis, { b: now }, now, true), 1)
  // Editing a live started plan: currently active item whose timer already started stays at/below nowRoot
  assert.equal(nowDividerIndex(liveVis, { b: now - 120000 }, now, false, 'b'), 1)
})

test('pinned leaves keep their clock time; the rest flow around them', () => {
  const H = 36e5,
    a = 8 * H
  const r = flowStarts(
    [
      { id: 'x', min: 30 },
      { id: 'w', min: 480, at: 9 * H },
      { id: 'y', min: 60 },
    ],
    a,
    5,
  )
  assert.equal(r.map.x, a)
  assert.equal(r.map.w, 9 * H)
  assert.equal(r.map.y, 17 * H + 5 * 60000)
  assert.equal(r.end, 18 * H + 5 * 60000)
})

test('a pinned leaf never starts underneath the one before it', () => {
  const H = 36e5,
    a = 8 * H
  // Work (unpinned, 2h from 08:00) then Gym pinned at 09:00: Gym moves up before Work
  assert.deepEqual(
    chronoOrder(
      [
        { id: 'work', min: 120 },
        { id: 'gym', min: 60, at: a + H },
      ],
      a,
      0,
    ),
    ['gym', 'work'],
  )
  // Gym pinned at 11:00 after Work (ends 10:00): it fits, the order stays
  assert.deepEqual(
    chronoOrder(
      [
        { id: 'work', min: 120 },
        { id: 'gym', min: 60, at: a + 3 * H },
      ],
      a,
      0,
    ),
    ['work', 'gym'],
  )
  // the running first leaf stays first
  assert.deepEqual(
    chronoOrder(
      [
        { id: 'now', min: 120 },
        { id: 'gym', min: 60, at: a + H },
      ],
      a,
      0,
      true,
    ),
    ['now', 'gym'],
  )
})

test('computeOverviewLayout (Activity scale) frames NOW -> FINISH cleanly with capped before/after strips', () => {
  const H = 36e5
  const now = 10 * H
  const firstStart = 10 * H
  const lastEnd = 14 * H
  const bed = 23 * H

  const ov = computeOverviewLayout({ firstStart, lastEnd, now, bed, availPx: 600 })
  assert.equal(ov.focusStart, firstStart)
  assert.equal(ov.focusEnd, lastEnd)
  assert.equal(ov.beforeStart, firstStart)
  assert.equal(ov.beforePpm, 0)
  assert.equal(ov.afterEnd, bed)
  assert.ok(ov.afterPpm > 0 && ov.afterPpm <= ov.ppm)
  assert.ok(ov.ppm >= OVERVIEW_MIN_PPM && ov.ppm <= OVERVIEW_MAX_PPM)

  // Future pinned first task (>5 min after NOW) reserves compact pre-plan gap from NOW
  const futureOv = computeOverviewLayout({
    firstStart: 12 * H,
    lastEnd: 15 * H,
    now,
    bed,
    availPx: 600,
    firstActiveStart: 12 * H,
  })
  assert.equal(futureOv.beforeStart, now)
  assert.ok(futureOv.beforePpm > 0 && futureOv.beforePpm <= futureOv.ppm)

  // Past tasks before NOW do not compress upcoming tasks when firstActiveStart is provided
  const withPast = computeOverviewLayout({
    firstStart: 7 * H,
    lastEnd: 13 * H,
    now,
    bed,
    availPx: 600,
    firstActiveStart: 10 * H,
  })
  assert.equal(withPast.focusStart, now)
  assert.ok(withPast.ppm >= OVERVIEW_MIN_PPM && withPast.ppm <= OVERVIEW_MAX_PPM)
})

test('dayWakeBedBounds resolves wake/bed priority and handles late-night bedtime rollover', () => {
  const dayStartMs = new Date(2026, 11, 14, 0, 0, 0, 0).getTime()
  const H = 36e5

  // Fallback defaults: 07:00 -> 23:00
  const def = dayWakeBedBounds({ dayStartMs })
  assert.equal(def.wakeMs, dayStartMs + 7 * H)
  assert.equal(def.bedMs, dayStartMs + 23 * H)
  assert.equal(def.wakeMin, 420)
  assert.equal(def.bedMin, 1380)

  // Settings.wakeTime & Settings.bedtime override defaults
  const pref = dayWakeBedBounds({ dayStartMs, wakeTime: '08:30', bedtime: '00:30' })
  assert.equal(pref.wakeMs, dayStartMs + 8.5 * H)
  assert.equal(pref.bedMs, dayStartMs + 24.5 * H) // past midnight rolls into next morning
  assert.equal(pref.wakeMin, 510)
  assert.equal(pref.bedMin, 30)

  // Explicit wokeAt and bedMs take highest priority
  const explicit = dayWakeBedBounds({
    dayStartMs,
    wokeAt: dayStartMs + 6.5 * H,
    wakeTime: '08:30',
    bedMs: dayStartMs + 22 * H,
    bedtime: '23:30',
  })
  assert.equal(explicit.wakeMs, dayStartMs + 6.5 * H)
  assert.equal(explicit.bedMs, dayStartMs + 22 * H)
})

test('computeDayScaleLayout (Day scale) frames wake -> bed proportionally without clipping early/late tasks', () => {
  const H = 36e5
  const wakeMs = 7 * H
  const bedMs = 23 * H

  const ds = computeDayScaleLayout({
    wakeMs,
    bedMs,
    firstStart: 9 * H,
    lastEnd: 18 * H,
    availPx: 720,
  })
  assert.equal(ds.wakeStart, wakeMs)
  assert.equal(ds.bedEnd, bedMs)
  assert.equal(ds.beforeStart, wakeMs)
  assert.equal(ds.afterEnd, bedMs)
  assert.ok(ds.ppm >= DAY_SCALE_MIN_PPM && ds.ppm <= DAY_SCALE_MAX_PPM)

  // Early task before wake and late task past bed expand bounds so nothing clips
  const wide = computeDayScaleLayout({
    wakeMs,
    bedMs,
    firstStart: 5.5 * H,
    lastEnd: 24.5 * H,
    availPx: 720,
  })
  assert.equal(wide.wakeStart, 5.5 * H)
  assert.equal(wide.bedEnd, 24.5 * H)

  // Degenerate/inverted bedMs safely falls back to 16h awake window
  const safe = computeDayScaleLayout({
    wakeMs,
    bedMs: wakeMs - H,
    firstStart: 9 * H,
    lastEnd: 12 * H,
    availPx: 720,
  })
  assert.equal(safe.bedEnd, wakeMs + 16 * H)
})

test('no two open leaves overlap: a pinned leaf waits for the one above it to end', () => {
  const H = 36e5,
    a = 12 * H
  // Lunch pinned 12:00-13:00, then Gym pinned at 12:30 (inside Lunch): Gym starts at 13:00, not 12:30
  const r = flowStarts(
    [
      { id: 'lunch', min: 60, at: a },
      { id: 'gym', min: 60, at: a + H / 2 },
    ],
    a,
    5,
  )
  assert.equal(r.map.gym, a + H)
  assert.equal(r.end, a + 2 * H)
  // two pins out of clock order swap into clock order
  assert.deepEqual(
    chronoOrder(
      [
        { id: 'late', min: 30, at: a + 2 * H },
        { id: 'early', min: 30, at: a + H },
      ],
      a,
      0,
    ),
    ['early', 'late'],
  )
  // clampPin: a drop at 12:30 under a 12:00-13:00 leaf is saved as 13:00
  assert.equal(clampPin([{ id: 'lunch', min: 60, at: a }], a + H / 2, a, 5), a + H)
  assert.equal(clampPin([{ id: 'lunch', min: 60, at: a }], a + 2 * H, a, 5), a + 2 * H)
  assert.equal(clampPin([], a - H, a, 5), a - H)
})

test('fuzz: whatever the pins and order, chronoOrder + flowStarts never overlap', () => {
  const H = 36e5,
    a = 8 * H
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let n = 0; n < 300; n++) {
    const items = Array.from({ length: 2 + Math.floor(rnd() * 6) }, (_, i) => ({
      id: 'i' + i,
      min: 5 + Math.floor(rnd() * 180),
      gb: Math.floor(rnd() * 10),
      ...(rnd() < 0.5 ? { at: a + Math.floor(rnd() * 14 * 4) * 9e5 } : {}),
    }))
    const order = chronoOrder(items, a, 5)
    const sorted = order.map(id => items.find(i => i.id === id)!)
    const { map } = flowStarts(sorted, a, 5)
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      assert.ok(map[sorted[i].id] >= map[prev.id] + prev.min * 6e4, 'overlap at run ' + n)
    }
  }
})

test('suggestStarts: only the first start is asked; the rest follow from lengths and breaks', async () => {
  const { suggestStarts } = await import('../src/core/timeline.ts')
  const H = 36e5,
    first = 7.5 * H // 07:30
  // 07:30 for 30 min, no break -> next at 08:00 (the annotation's example)
  assert.deepEqual(suggestStarts([{ min: 30 }, { min: 60 }], first, 0), [first, 8 * H])
  // with a 5 min break: 08:05, then 09:10
  assert.deepEqual(suggestStarts([{ min: 30 }, { min: 60 }, { min: 15 }], first, 5), [
    first,
    8 * H + 5 * 6e4,
    9 * H + 10 * 6e4,
  ])
  // a task pinned by hand keeps its time; the next flows from it
  assert.deepEqual(suggestStarts([{ min: 30 }, { min: 60, at: 10 * H }, { min: 15 }], first, 5), [
    first,
    10 * H,
    11 * H + 5 * 6e4,
  ])
})

test('resolveScaleLevel keeps the scale last picked, starting with Activity', () => {
  assert.equal(resolveScaleLevel({ hasItems: true }), 'fit')
  assert.equal(resolveScaleLevel({ saved: 'fit', hasItems: true }), 'fit')
  assert.equal(resolveScaleLevel({ saved: 'hour', hasItems: true }), 'hour')
  assert.equal(resolveScaleLevel({ saved: 'day', hasItems: true }), 'day')
  // Activity has nothing to space on an empty day
  assert.equal(resolveScaleLevel({ hasItems: false }), 'day')
  assert.equal(resolveScaleLevel({ saved: 'fit', hasItems: false }), 'day')
  assert.equal(resolveScaleLevel({ saved: 'hour', hasItems: false }), 'hour')
})

test('timelineAnchor keeps past days anchored to their own calendar date instead of today’s now', () => {
  const pastStart = new Date(2026, 11, 10, 9, 0, 0, 0).getTime()
  const pastStarted = new Date(2026, 11, 10, 8, 15, 0, 0).getTime()
  const todayNow = new Date(2026, 11, 15, 16, 0, 0, 0).getTime()

  assert.equal(timelineAnchor({ date: '2026-12-10' }, todayNow, '2026-12-15', pastStart), pastStart)
  assert.equal(
    timelineAnchor({ date: '2026-12-10', startedAt: pastStarted }, todayNow, '2026-12-15', pastStart),
    pastStarted,
  )
  assert.equal(
    timelineAnchor(
      { date: '2026-12-10', planStart: pastStart, startedAt: pastStarted },
      todayNow,
      '2026-12-15',
    ),
    pastStart,
  )
})

test('resolveBedtimeMs handles past-midnight bedtimes (01:00, 02:00) without jumping passed evening bedtimes to tomorrow', () => {
  const dayStartMs = new Date(2026, 11, 15, 0, 0, 0, 0).getTime()
  const H = 36e5

  // Same-evening bedtime stays on that evening
  assert.equal(resolveBedtimeMs({ dayStartMs, bedtime: '22:00', wakeTime: '07:00' }), dayStartMs + 22 * H)
  assert.equal(resolveBedtimeMs({ dayStartMs, bedtime: '23:00' }), dayStartMs + 23 * H)

  // Past-midnight bedtimes roll into the early hours of the next morning
  assert.equal(resolveBedtimeMs({ dayStartMs, bedtime: '00:00' }), dayStartMs + 24 * H)
  assert.equal(resolveBedtimeMs({ dayStartMs, bedtime: '01:00' }), dayStartMs + 25 * H)
  assert.equal(resolveBedtimeMs({ dayStartMs, bedtime: '02:00' }), dayStartMs + 26 * H)

  // Unrolled early-morning explicit bedMs (e.g. 01:30 saved on dayStartMs) rolls into next morning
  assert.equal(resolveBedtimeMs({ dayStartMs, bedMs: dayStartMs + 1.5 * H }), dayStartMs + 25.5 * H)
  // Already-rolled bedMs stays unchanged
  assert.equal(resolveBedtimeMs({ dayStartMs, bedMs: dayStartMs + 25.5 * H }), dayStartMs + 25.5 * H)
  // Corrupt / epoch-0 bedMs falls back cleanly to bedtime string (or undefined) instead of returning 1970
  assert.equal(resolveBedtimeMs({ dayStartMs, bedMs: 0, bedtime: '23:00' }), dayStartMs + 23 * H)
  assert.equal(resolveBedtimeMs({ dayStartMs, bedMs: 0 }), undefined)

  // dayWakeBedBounds preserves explicit past-midnight bedMs too
  const b = dayWakeBedBounds({ dayStartMs, wakeTime: '08:00', bedMs: dayStartMs + 2 * H })
  assert.equal(b.bedMs, dayStartMs + 26 * H)
  assert.equal(b.bedMin, 120)
})

test('dayWindowBounds enforces strict 00:00-24:00 bounds on past/future views and in 24h, and past-midnight bedtimes in Day on today', () => {
  const day0 = new Date(2026, 11, 15, 0, 0, 0, 0).getTime()
  const H = 36e5
  const day1 = day0 + 24 * H

  // Future day with past-midnight bedtime (02:00 next morning) stays strictly bounded 00:00-24:00
  const fut = dayWindowBounds({
    dayStartMs: day0,
    dayEndMs: day1,
    firstStart: day0 + 9 * H,
    lastEnd: day0 + 18 * H,
    bedMs: day0 + 26 * H,
    isToday: false,
    level: 'day',
  })
  assert.equal(fut.viewStart, day0)
  assert.equal(fut.viewEnd, day1)
  assert.equal(fut.boundEnd, day1)

  // Past day with out-of-range task timestamps never produces negative or multi-day spans
  const past = dayWindowBounds({
    dayStartMs: day0,
    dayEndMs: day1,
    firstStart: day0 - 2 * H,
    lastEnd: day0 + 27 * H,
    bedMs: day0 + 23 * H,
    isToday: false,
    level: 'day',
  })
  assert.equal(past.viewStart, day0)
  assert.equal(past.beforeEnd, day0)
  assert.equal(past.afterStart, day1)
  assert.equal(past.viewEnd, day1)

  // Today in 24h, with a plan and a bedtime past midnight: still exactly 00:00-24:00
  const today = dayWindowBounds({
    dayStartMs: day0,
    dayEndMs: day1,
    firstStart: day0 + 10 * H,
    lastEnd: day0 + 25 * H,
    bedMs: day0 + 26 * H,
    isToday: true,
    level: 'day',
    folded: true,
    refNow: day0 + 15 * H,
  })
  assert.deepEqual(
    [today.viewStart, today.afterStart, today.viewEnd, today.boundEnd],
    [day0, day1, day1, day1],
  )

  // The Day scale today with a 02:00 past-midnight bedtime extends cleanly to 26:00 without clamping
  const active = dayWindowBounds({
    dayStartMs: day0,
    dayEndMs: day1,
    firstStart: day0 + 10 * H,
    lastEnd: day0 + 23 * H,
    bedMs: day0 + 26 * H,
    isToday: true,
    level: 'hour',
  })
  assert.equal(active.viewStart, day0)
  assert.equal(active.viewEnd, day0 + 26 * H)
  assert.equal(active.boundEnd, undefined)

  // Day scale clamping keeps non-today awake window within 00:00-24:00
  const dsClamped = computeDayScaleLayout({
    wakeMs: day0 + 7 * H,
    bedMs: day0 + 26 * H,
    firstStart: day0 + 9 * H,
    lastEnd: day0 + 18 * H,
    availPx: 720,
    clampStart: day0,
    clampEnd: day1,
  })
  assert.equal(dsClamped.wakeStart, day0 + 7 * H)
  assert.equal(dsClamped.bedEnd, day1)
})

test('live: a fixed time that has passed stays put and the rest flows from now', async () => {
  const { flowStarts, pinIssue } = await import('../src/core/timeline.ts')
  const M = 6e4,
    now = 100 * M * 60
  const items = [
    { id: 'call', min: 30, at: now - 180 * M },
    { id: 'a', min: 20 },
    { id: 'b', min: 10 },
    { id: 'dinner', min: 60, at: now + 120 * M },
  ]
  const r = flowStarts(items, now, 5, true)
  assert.deepEqual(r.map, {
    call: now - 180 * M,
    a: now,
    b: now + 25 * M,
    dinner: now + 120 * M,
  })
  // one still going holds the next until it ends
  assert.equal(
    flowStarts(
      [
        { id: 'x', min: 60, at: now - 20 * M },
        { id: 'a', min: 5 },
      ],
      now,
      5,
      true,
    ).map.a,
    now + 45 * M,
  )
  // nothing but a passed one: the day doesn't end in the past
  assert.equal(flowStarts(items.slice(0, 1), now, 5, true).end, now)
  // planned from a set time (another day, or today before starting), nothing changes
  assert.equal(flowStarts(items, now, 5).map.a, now - 145 * M)
  assert.deepEqual(pinIssue(now - 180 * M, r.map.call, now), { kind: 'passed', at: now - 180 * M })
  assert.equal(pinIssue(now + 120 * M, r.map.dinner, now), null)
  assert.deepEqual(pinIssue(now, now + 30 * M, now), { kind: 'clash', at: now, until: now + 30 * M })
  assert.equal(pinIssue(now - 180 * M, now - 180 * M, null), null)
})

test('splitFinish: the tasks are done apart from the fixed items after them', async () => {
  const { splitFinish } = await import('../src/core/timeline.ts')
  const o = (id: string, start: number, end: number, fixed = false) => ({ id, start, end, fixed })
  assert.deepEqual(splitFinish([o('a', 0, 50), o('b', 55, 75), o('dinner', 300, 360, true)]), {
    tasks: 75,
    later: ['dinner'],
  })
  // something still flows after dinner: the tasks end there
  assert.deepEqual(splitFinish([o('a', 0, 50), o('dinner', 300, 360, true), o('b', 365, 380)]), {
    tasks: 380,
    later: [],
  })
  assert.deepEqual(splitFinish([o('dinner', 300, 360, true)]), { tasks: 360, later: [] })
  assert.deepEqual(splitFinish([]), { tasks: null, later: [] })
})

test('24h: only the part of a task on this day is drawn, and close starts get room without being drawn longer', () => {
  const H = 36e5
  const at = {
    before: { t0: -2 * H, t1: -H },
    into: { t0: -H, t1: H },
    noon: { t0: 12 * H, t1: 13 * H },
    over: { t0: 23 * H, t1: 26 * H },
    after: { t0: 24 * H, t1: 25 * H },
  }
  assert.deepEqual(withinDay(at, 0, 24 * H), {
    into: { t0: 0, t1: H },
    noon: { t0: 12 * H, t1: 13 * H },
    over: { t0: 23 * H, t1: 24 * H },
  })
  assert.equal(dayPpm([0, H], 0.8, 20), 0.8)
  assert.equal(dayPpm([0, H / 4], 0.8, 20), 20 / 15)
  assert.equal(dayPpm([0, H / 60], 0.8, 20), 2)
  assert.equal(dayPpm([], 0.8, 20), 0.8)
})
