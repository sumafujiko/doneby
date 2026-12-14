// 24-hour Edit timeline & Auto-Side organization tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  autoSideId,
  completedFlipSide,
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
