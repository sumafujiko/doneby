// Free time is the real gaps between commitments (clipped to wake → bed), and bedtime splits the after-finish stretch.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { afterRange, effectiveLevel, freeWindows, isFreeTimeTitle } from '../src/core/timeline.ts'

const H = 3_600_000
const at = (h: number) => h * H

test('free time = gaps between commitments + finish to bed, inside wake → bed', () => {
  // wake 7, work 9–17, gym 18–19, bed 23 → free 7–9 (2h), 17–18 (1h), 19–23 (4h)
  const f = freeWindows(
    [
      { t0: at(9), t1: at(17) },
      { t0: at(18), t1: at(19) },
    ],
    at(7),
    at(23),
  )
  assert.equal(f.totalMin, 7 * 60)
  assert.equal(f.tailMin, 4 * 60)
  assert.deepEqual(
    f.windows.map(w => [w.t0 / H, w.t1 / H]),
    [
      [7, 9],
      [17, 18],
      [19, 23],
    ],
  )
})

test('breaks are busy, tiny gaps are ignored, overlaps never go negative', () => {
  const f = freeWindows(
    [
      { t0: at(8), t1: at(10) },
      { t0: at(9.5), t1: at(11) }, // overlaps the first
      { t0: at(11) + 5 * 60_000, t1: at(12) }, // a 5 min gap: not free time
    ],
    at(8),
    at(12),
  )
  assert.equal(f.totalMin, 0)
  assert.equal(f.tailMin, 0)
})

test('a "Free time" block counts as free even between two commitments', () => {
  const f = freeWindows(
    [
      { t0: at(9), t1: at(12) },
      { t0: at(14), t1: at(17) },
    ],
    at(9),
    at(17),
    [{ t0: at(12), t1: at(14) }],
  )
  assert.equal(f.totalMin, 120)
  assert.equal(isFreeTimeTitle('Free time'), true)
  assert.equal(isFreeTimeTitle(' free  TIME '), true)
  assert.equal(isFreeTimeTitle('Freedom'), false)
})

test('commitments outside wake → bed are clipped; no bedtime → nothing', () => {
  const f = freeWindows([{ t0: at(5), t1: at(8) }], at(7), at(10))
  assert.equal(f.totalMin, 120)
  assert.equal(freeWindows([], at(10), at(9)).totalMin, 0)
})

test('afterRange puts bedtime exactly at its time, the rest of the view after it', () => {
  const r = afterRange(at(18), at(23), at(24))
  assert.deepEqual(
    [r.toBed.t0, r.toBed.t1, r.night.t0, r.night.t1].map(x => x / H),
    [18, 23, 23, 24],
  )
  const over = afterRange(at(23.5), at(23), at(24))
  assert.equal(over.toBed.t1 - over.toBed.t0, 0)
  assert.deepEqual(
    [over.night.t0, over.night.t1].map(x => x / H),
    [23.5, 24],
  )
  const none = afterRange(at(18), null, at(20))
  assert.equal(none.toBed.t1, at(18))
})

test('settlePins moves an impossible pin to where the leaf really starts, and leaves good pins alone', async () => {
  const { settlePins } = await import('../src/core/timeline.ts')
  const items = [
    { id: 'a', min: 120, at: at(9) }, // 9–11
    { id: 'b', min: 30, at: at(10) }, // pinned inside a: really starts 11:00 (+ no break for pinned)
    { id: 'c', min: 30, at: at(15) }, // fine
  ]
  const out = settlePins(items, at(8), 5)
  assert.deepEqual(Object.keys(out), ['b'])
  assert.equal(out.b, at(11))
  assert.deepEqual(settlePins([{ id: 'x', min: 30 }], at(8), 5), {})
})

test('effectiveLevel: Activity only with activities, other scales untouched', () => {
  assert.equal(effectiveLevel('fit', true, 'hour'), 'fit')
  assert.equal(effectiveLevel('fit', false, 'hour'), 'hour')
  assert.equal(effectiveLevel('day', false, 'hour'), 'day')
  assert.equal(effectiveLevel('hour', true, 'hour'), 'hour')
})
