import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEEP_AFTER_MS, deepInput, deepStart, deepTick } from '../src/core/deepFocus.ts'

const T = 1_000_000
/** nothing runs, then a task is started at T */
const started = () => deepTick(deepTick(deepStart(), T - 5000, null, true), T, 'a', true)

test('a started task goes quiet after a moment without a touch', () => {
  let d = started()
  assert.equal(d.on, 'off')
  d = deepTick(d, T + DEEP_AFTER_MS - 1, 'a', true)
  assert.equal(d.on, 'off')
  assert.equal(deepTick(d, T + DEEP_AFTER_MS, 'a', true).on, 'quiet')
  d = deepInput(d, T + 3000)
  assert.equal(deepTick(d, T + DEEP_AFTER_MS, 'a', true).on, 'off')
  assert.equal(deepTick(d, T + 3000 + DEEP_AFTER_MS, 'a', true).on, 'quiet')
})

test('a timer that ran before the app was opened leaves the page alone', () => {
  const d = deepTick(deepStart(), T, 'a', true)
  assert.equal(deepTick(d, T + 60_000, 'a', true).on, 'off')
})

test('a touch brings the buttons back, and without another one they go again', () => {
  let d = deepTick(started(), T + 5000, 'a', true)
  d = deepInput(d, T + 9000)
  assert.equal(d.on, 'awake')
  assert.equal(deepTick(d, T + 9000 + DEEP_AFTER_MS - 1, 'a', true).on, 'awake')
  assert.equal(deepTick(d, T + 9000 + DEEP_AFTER_MS, 'a', true).on, 'quiet')
})

test('who leaves stays out until something is started again', () => {
  let d = deepInput(deepTick(started(), T + 5000, 'a', true), T + 6000, true)
  assert.equal(d.on, 'off')
  d = deepTick(d, T + 60_000, 'a', true)
  assert.equal(d.on, 'off')
  // paused, then started again
  d = deepTick(deepTick(d, T + 61_000, null, true), T + 62_000, 'a', true)
  assert.equal(deepTick(d, T + 62_000 + DEEP_AFTER_MS, 'a', true).on, 'quiet')
})

test('pausing, finishing and anything opening on top end it', () => {
  const quiet = deepTick(started(), T + 5000, 'a', true)
  assert.equal(quiet.on, 'quiet')
  assert.equal(deepTick(quiet, T + 6000, null, true).on, 'off')
  assert.equal(deepTick(quiet, T + 6000, 'b', true).on, 'off')
  const covered = deepTick(quiet, T + 6000, 'a', false)
  assert.equal(covered.on, 'off')
  assert.equal(deepTick(covered, T + 7000, 'a', true).on, 'off')
})
