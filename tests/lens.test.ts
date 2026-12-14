// The zoom lens maths (src/core/lens.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lensPx, pieces, quarters, zoomAt } from '../src/core/lens.ts'

const H = 36e5,
  day0 = Date.UTC(2026, 11, 14)

test('without a lens everything is at the inner scale', () => {
  assert.equal(lensPx(day0, day0 + H, null, 2, 0.5), 120)
})

test('a stretch across the lens edge is split into its pieces', () => {
  const lens = { t0: day0 + 6 * H, t1: day0 + 12 * H }
  const p = pieces(day0 + 5 * H, day0 + 7 * H, lens, 2, 0.5)
  assert.equal(p.length, 2)
  assert.equal(lensPx(day0 + 5 * H, day0 + 7 * H, lens, 2, 0.5), 30 + 120)
})

test('quarters cover the day in four 6-hour lenses', () => {
  const q = quarters(day0)
  assert.equal(q.length, 4)
  assert.equal(q[3].t1 - q[0].t0, 24 * H)
})

test('zooming keeps the lens inside the day, at least an hour, and the whole day means no lens', () => {
  const a = zoomAt(null, day0 + 9 * H, 0.5, day0)!
  assert.equal(a.t1 - a.t0, 12 * H)
  assert.ok(a.t0 >= day0 && a.t1 <= day0 + 24 * H)
  let l: ReturnType<typeof zoomAt> = a
  for (let i = 0; i < 10; i++) l = zoomAt(l, day0 + 9 * H, 0.5, day0)
  assert.equal(l!.t1 - l!.t0, H)
  assert.equal(zoomAt(a, day0 + 9 * H, 4, day0), null)
})
