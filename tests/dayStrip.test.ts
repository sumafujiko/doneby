// The strip for wake-up and bedtime: where the night is cut, and what dragging can and can't do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  APART,
  COLS,
  ROWS,
  awakeMin,
  dayArc,
  dragTo,
  nudge,
  placeOn,
  slideTo,
  stripFrom,
} from '../src/core/dayStrip.ts'

const m = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3)

test('the strip begins in the middle of the night, for a night shift too', () => {
  assert.equal(stripFrom(m('07:00'), m('23:00')), m('03:00'))
  assert.equal(stripFrom(m('08:00'), m('01:00')), m('04:00'))
  const from = stripFrom(m('16:00'), m('08:00'))
  assert.equal(from, m('12:00'))
  assert.ok(placeOn(m('16:00'), from) < placeOn(m('08:00'), from))
})
test('a night of any length is cut inside it', () => {
  for (let wake = 0; wake < 1440; wake += 25)
    for (let bed = 0; bed < 1440; bed += 5) {
      const night = (wake - bed + 1440) % 1440
      if (night < 30 || night > 1410) continue
      const from = stripFrom(wake, bed)
      assert.ok(placeOn(wake, from) < placeOn(bed, from), wake + ' ' + bed)
    }
})
test('dragging goes in steps of 5 and never past the other one', () => {
  const o = { wake: m('07:00'), bed: m('23:00'), from: m('03:00') }
  assert.equal(dragTo('wake', 243, o), m('07:05'))
  assert.equal(dragTo('wake', 1400, o), m('22:30'))
  assert.equal(dragTo('bed', 0, o), m('07:30'))
  assert.equal(dragTo('bed', placeOn(m('00:30'), o.from), o), m('00:30'))
})
test('an edge is no end: the strip comes along, and every time can be reached', () => {
  // bed at 01:30 used to stop at 04:55
  const pull = (which: 'wake' | 'bed', o: { wake: number; bed: number; from: number }, by: number) => {
    const seen = new Set<number>()
    for (let i = 0; i < 400; i++) {
      const t = dragTo(which, placeOn(o[which], o.from) + by, o)
      o.from = slideTo(which, t, o)
      o[which] = t
      seen.add(t)
      const at = placeOn(t, o.from)
      assert.ok(at >= 0 && at < 1440 && placeOn(o.wake, o.from) < placeOn(o.bed, o.from))
    }
    return seen
  }
  for (const [wake, bed] of [
    ['08:00', '01:30'],
    ['07:00', '23:00'],
    ['16:00', '08:00'],
    ['12:00', '05:00'],
  ])
    for (const which of ['wake', 'bed'] as const)
      for (const by of [5, -5]) {
        const o = { wake: m(wake), bed: m(bed), from: stripFrom(m(wake), m(bed)) },
          other = which === 'wake' ? o.bed : o.wake,
          start = o[which],
          seen = pull(which, o, by)
        // towards the night it goes on until just before the other one, and every step between is a time
        const goal = by > 0 ? (other - APART + 1440) % 1440 : (other + APART) % 1440
        assert.equal(o[which], goal, [wake, bed, which, by].join(' '))
        for (let t = start; t !== goal; t = (t + by + 1440) % 1440) assert.ok(t === start || seen.has(t))
      }
})
test('grips that would lie on each other move apart', () => {
  const o = { wake: 600, bed: 660, from: 0 }
  assert.equal(nudge(o, 200), 70)
  assert.equal(nudge({ ...o, bed: 900 }, 200), 0)
})
test('the day is one arc, highest in the middle, and nothing stands in the night', () => {
  const arc = dayArc(m('07:00'), m('23:00'), m('03:00'))
  assert.equal(arc.length, COLS)
  assert.deepEqual([arc[0], arc[7], arc[COLS - 1]], [0, 0, 0])
  assert.equal(Math.max(...arc), ROWS)
  assert.equal(arc.filter(Boolean).length, awakeMin(m('07:00'), m('23:00')) / 30)
})
