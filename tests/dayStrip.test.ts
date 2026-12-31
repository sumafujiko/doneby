// The strip for wake-up and bedtime: where the night is cut, and what dragging can and can't do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { APART, COLS, ROWS, awakeMin, dayArc, dragTo, placeOn, stripFrom } from '../src/core/dayStrip.ts'

const m = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3)

test('the strip begins in the middle of the night, for a night shift too', () => {
  assert.equal(stripFrom(m('07:00'), m('23:00')), m('03:00'))
  assert.equal(stripFrom(m('08:00'), m('01:00')), m('04:00'))
  const from = stripFrom(m('16:00'), m('08:00'))
  assert.equal(from, m('12:00'))
  assert.ok(placeOn(m('16:00'), from) < placeOn(m('08:00'), from))
})
test('dragging goes in steps of 5 and never past the other one or off the strip', () => {
  const o = { wake: m('07:00'), bed: m('23:00'), from: m('03:00') }
  assert.equal(dragTo('wake', 243, o), m('07:05'))
  assert.equal(dragTo('wake', -50, o), m('03:00'))
  assert.equal(dragTo('wake', 1400, o), m('23:00') - APART)
  assert.equal(dragTo('bed', 0, o), m('07:00') + APART)
  assert.equal(dragTo('bed', 2000, o), m('02:55'))
  assert.equal(dragTo('bed', placeOn(m('00:30'), o.from), o), m('00:30'))
})
test('the day is one arc, highest in the middle, and nothing stands in the night', () => {
  const arc = dayArc(m('07:00'), m('23:00'), m('03:00'))
  assert.equal(arc.length, COLS)
  assert.deepEqual([arc[0], arc[7], arc[COLS - 1]], [0, 0, 0])
  assert.equal(Math.max(...arc), ROWS)
  assert.equal(arc.filter(Boolean).length, awakeMin(m('07:00'), m('23:00')) / 30)
})
