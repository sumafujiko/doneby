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
  flowStarts,
  chronoOrder,
  isPastInEdit,
  nowDividerIndex,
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
