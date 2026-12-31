// The heights in Focus's tree (src/core/fitTree.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  FILL_PX,
  FREE_PX,
  LEAF_PX,
  computeSpineSpan,
  fitTree,
  gapPx,
  planLeafPx,
} from '../src/core/fitTree.ts'

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

test('a longer task is higher, and together they fill the screen', () => {
  const h = fitTree([{ min: 60 }, { min: 120 }, { min: 90 }], 420)
  assert.ok(h[0] < h[2] && h[2] < h[1])
  assert.ok(sum(h) > 400 && sum(h) <= 421)
})
test('a very long task has a highest size and a short one a lowest', () => {
  assert.deepEqual(fitTree([{ min: 600 }, { min: 2 }], 2000), [LEAF_PX.todo[1], LEAF_PX.todo[0]])
})
test('finished tasks stay readable, and smaller than what is to do', () => {
  const h = fitTree([{ min: 180, done: true }, { min: 5, done: true }, { min: 180 }], 2000)
  assert.deepEqual(h, [LEAF_PX.done[1], LEAF_PX.done[0], LEAF_PX.todo[1]])
})
test('a full day never gets lower than the smallest sizes', () => {
  assert.ok(
    fitTree(
      Array.from({ length: 30 }, () => ({ min: 60 })),
      500,
    ).every(h => h === LEAF_PX.todo[0]),
  )
  assert.deepEqual(fitTree([], 500), [])
})
test('free time is seen, but never a hole', () => {
  assert.deepEqual([gapPx(0), gapPx(20), gapPx(600)], [0, 16, 56])
})
test('filling tasks and free strips stay capped in Activity view', () => {
  const h = fitTree([{ min: 60 }, { min: 360, fill: true }, { min: 480, free: true }], 2000)
  assert.deepEqual(h, [LEAF_PX.todo[1], FILL_PX[1], FREE_PX[1]])
  const minH = fitTree(
    [
      { min: 2, fill: true },
      { min: 2, free: true },
    ],
    2000,
  )
  assert.deepEqual(minH, [FILL_PX[0], FREE_PX[0]])
})

test('continuous spine spans from first visible anchor to bedtime/done/last leaf even when capE is hidden', () => {
  // Day with tasks, hidden capE (merged), bedtime at y=680
  const withBed = computeSpineSpan({ centerX: 420, startY: 40, endAnchors: [680, null, 520] })
  assert.equal(withBed.cx, 420)
  assert.equal(withBed.top, 40)
  assert.ok(withBed.height > 0, 'spine height must never be 0 on a day with tasks')
  assert.equal(withBed.height, 640)

  // No bedtime set, visible done/ sign at 560, last leaf at 490
  const noBed = computeSpineSpan({ centerX: 420, startY: 40, endAnchors: [null, 560, 490] })
  assert.equal(noBed.height, 520)

  // No bedtime and capE hidden: still reaches the last visible leaf
  const leafOnly = computeSpineSpan({ centerX: 15, startY: 40, endAnchors: [null, null, 490] })
  assert.equal(leafOnly.cx, 15)
  assert.equal(leafOnly.height, 450)

  // Empty day with no anchors produces 0 cleanly without NaN
  const empty = computeSpineSpan({ centerX: 420, startY: 40, endAnchors: [null, null] })
  assert.equal(empty.height, 0)
})

test('prog.ts and scale.ts never measure hidden .capE i', () => {
  for (const file of ['src/features/spine/prog.ts', 'src/features/spine/scale.ts']) {
    const src = readFileSync(file, 'utf8')
    assert.ok(
      !src.includes("'.capE i'") && !src.includes('".capE i"'),
      `${file} must not measure hidden .capE i`,
    )
  }
})

test('a leaf of the plan is higher the longer it takes, within what reads well', () => {
  const at = [5, 15, 30, 60, 120].map(m => planLeafPx(m))
  assert.deepEqual(
    at,
    [...at].sort((a, b) => a - b),
  )
  assert.equal(new Set(at).size, at.length)
  assert.equal(planLeafPx(0), 48)
  assert.equal(planLeafPx(NaN), 48)
  assert.ok(planLeafPx(600) <= 190)
  assert.ok(planLeafPx(600, true) <= 96)
})
