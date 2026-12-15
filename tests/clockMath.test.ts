// The wake & bed clock maths: typed 24h times, awake vs sleep spans, gliding round the ring, hour labels.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  awakeDurationMinutes,
  hourLabels24,
  lerpMinutes,
  parse24h,
  sleepDurationMinutes,
} from '../src/core/clockMath.ts'

test('parse24h reads common 24-hour spellings and rejects the rest', () => {
  assert.equal(parse24h('07:30'), '07:30')
  assert.equal(parse24h('7:30'), '07:30')
  assert.equal(parse24h('0730'), '07:30')
  assert.equal(parse24h('730'), '07:30')
  assert.equal(parse24h('23.59'), '23:59')
  assert.equal(parse24h('21h15'), '21:15')
  assert.equal(parse24h('7'), '07:00')
  assert.equal(parse24h('00:00'), '00:00')
  assert.equal(parse24h('24:00'), '')
  assert.equal(parse24h('12:60'), '')
  assert.equal(parse24h('7pm'), '')
  assert.equal(parse24h(''), '')
})

test('awake + sleep always fill the 24h ring, also across midnight', () => {
  for (const [w, b] of [
    [7 * 60, 23 * 60],
    [8 * 60, 60],
    [22 * 60, 14 * 60],
  ]) {
    assert.equal(awakeDurationMinutes(w, b) + sleepDurationMinutes(w, b), 1440)
  }
  assert.equal(sleepDurationMinutes(7 * 60, 23 * 60), 8 * 60)
  assert.equal(sleepDurationMinutes(8 * 60, 60), 7 * 60)
  // equal times: nothing to show, not a full day either way
  assert.equal(sleepDurationMinutes(300, 300), 0)
})

test('lerpMinutes glides the short way round the ring', () => {
  assert.equal(lerpMinutes(23 * 60 + 30, 30, 0.5), 0)
  assert.equal(lerpMinutes(30, 23 * 60 + 30, 0.5), 0)
  assert.equal(lerpMinutes(6 * 60, 8 * 60, 0.5), 7 * 60)
  assert.equal(lerpMinutes(6 * 60, 8 * 60, 0), 6 * 60)
  assert.equal(lerpMinutes(6 * 60, 8 * 60, 1), 8 * 60)
  assert.equal(lerpMinutes(6 * 60, 8 * 60, 2), 8 * 60)
})

test('hour labels cover the full 24-hour clock', () => {
  const l = hourLabels24(3)
  assert.equal(l.length, 8)
  assert.deepEqual(l[0], ['00', 0])
  assert.deepEqual(l[2], ['06', 90])
  assert.deepEqual(l[7], ['21', 315])
})
