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

test('past-midnight bedtimes (01:00 / 02:00) keep freeWindows and afterRange accurate across midnight', () => {
  // Wake 09:00, work 10:00-18:00, late task 23:30-00:30, bedtime 02:00 (26:00)
  const f = freeWindows(
    [
      { t0: at(10), t1: at(18) },
      { t0: at(23.5), t1: at(24.5) },
    ],
    at(9),
    at(26),
  )
  // Free: 09-10 (1h), 18-23:30 (5.5h), 00:30-02:00 (1.5h) = 8h total, 1.5h tail
  assert.equal(f.totalMin, 8 * 60)
  assert.equal(f.tailMin, 90)

  // Active plan afterRange with 01:00 bedtime (25:00) after 22:00 finish
  const active = afterRange(at(22), at(25), at(25))
  assert.deepEqual(
    [active.toBed.t0, active.toBed.t1, active.night.t0, active.night.t1].map(x => x / H),
    [22, 25, 25, 25],
  )

  // Active plan finishing after midnight (00:30) before 02:00 bedtime
  const pastMid = afterRange(at(24.5), at(26), at(26))
  assert.deepEqual(
    [pastMid.toBed.t0, pastMid.toBed.t1, pastMid.night.t0, pastMid.night.t1].map(x => x / H),
    [24.5, 26, 26, 26],
  )

  // Bounded past/future view (boundEnd = 24:00) caps a 01:00 bedtime at 24:00 with zero negative spans
  const bounded = afterRange(at(20), at(25), at(24), at(24))
  assert.deepEqual(
    [bounded.toBed.t0, bounded.toBed.t1, bounded.night.t0, bounded.night.t1].map(x => x / H),
    [20, 24, 24, 24],
  )
  const boundedLate = afterRange(at(25), at(26), at(24), at(24))
  assert.deepEqual(
    [boundedLate.toBed.t0, boundedLate.toBed.t1, boundedLate.night.t0, boundedLate.night.t1].map(x => x / H),
    [24, 24, 24, 24],
  )
})

test('dayFree and bedOf support past-midnight bedtimes (01:00 / 02:00) without breaking finish or free tail', async () => {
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

  const { S } = (await import('../src/core/state.ts')) as typeof import('../src/core/state')
  const { LIVE_DATE, bedOf, dayFree, setViewedDay } =
    (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')
  const { atDate } = (await import('../src/core/time.ts')) as typeof import('../src/core/time')

  const tmr = '2099-06-15'
  const day0 = atDate('00:00', tmr)
  const prevBed = S.set.bedtime
  const prevWake = S.set.wakeTime
  const prevView = S.viewDate
  const prevDay = S.day

  try {
    S.set.wakeTime = '08:00'
    S.set.bedtime = '02:00'
    setViewedDay(tmr, {
      date: tmr,
      coffee: [],
      gap: 0,
      planStart: day0 + 23 * H,
      items: [
        {
          id: 'late',
          k: 'c',
          t: 'Late study',
          m: 90, // 23:00 -> 00:30 next morning
          w: 'major',
          ic: '',
          status: 'todo',
        },
      ],
    })

    const d = S.day!
    assert.equal(bedOf(d), day0 + 26 * H)
    const free = dayFree()
    assert.equal(free.wakeMs, day0 + 8 * H)
    assert.equal(free.bedMs, day0 + 26 * H)
    // Free: 08:00-23:00 (15h = 900m) + 00:30-02:00 (90m) = 990m total, 90m tail
    assert.equal(free.totalMin, 990)
    assert.equal(free.tailMin, 90)
  } finally {
    S.set.bedtime = prevBed
    S.set.wakeTime = prevWake
    S.days.delete(tmr)
    S.viewDate = prevView || LIVE_DATE
    S.day = prevDay
  }
})
