// The heights in Focus's tree (src/core/fitTree.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FILL_PX, FREE_PX, LEAF_PX, fitTree, gapPx } from '../src/core/fitTree.ts'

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
