import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BASE_TAB_TITLE,
  WARN_MS,
  computeAlertTargets,
  evaluateAlertStep,
  formatTabTitle,
  rearmAfterAdjust,
} from '../src/core/alerts.ts'

const fmt = (ms: number) => {
  const neg = ms < 0
  const s = Math.ceil(Math.abs(ms) / 1000)
  const mm = String(Math.floor(s / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return (neg ? '+' : '') + mm + ':' + ss
}

test('formatTabTitle shows countdown and task for running timer and rest', () => {
  assert.equal(
    formatTabTitle({ kind: 'timer', remMs: (24 * 60 + 43) * 1000, taskTitle: 'Reading', fmt }),
    '24:43 · Reading · done/by',
  )
  assert.equal(
    formatTabTitle({ kind: 'rest', remMs: (4 * 60 + 12) * 1000, taskTitle: 'Reading', fmt }),
    '04:12 · Reading · done/by',
  )
  assert.equal(
    formatTabTitle({ kind: 'timer', remMs: 12000, taskTitle: '   ', fmt }),
    '00:12 · Activity · done/by',
  )
})

test('formatTabTitle restores base title when idle or missing remaining time', () => {
  assert.equal(formatTabTitle({ kind: 'idle', fmt }), BASE_TAB_TITLE)
  assert.equal(formatTabTitle({ kind: 'timer', fmt }), BASE_TAB_TITLE)
  assert.equal(BASE_TAB_TITLE, 'done/by')
})

test('computeAlertTargets schedules 1-min warning and end only while running', () => {
  assert.deepEqual(
    computeAlertTargets({ running: false, totalMs: 300_000, remMs: 120_000, warned: false, rang: false }),
    { warnInMs: null, endInMs: null },
  )
  assert.deepEqual(
    computeAlertTargets({ running: true, totalMs: 300_000, remMs: 120_000, warned: false, rang: false }),
    { warnInMs: 60_000, endInMs: 120_000 },
  )
  // After warning fired, only end remains
  assert.deepEqual(
    computeAlertTargets({ running: true, totalMs: 300_000, remMs: 45_000, warned: true, rang: false }),
    { warnInMs: null, endInMs: 45_000 },
  )
  // Short timers (<= 1 min) skip warning and schedule only end
  assert.deepEqual(
    computeAlertTargets({ running: true, totalMs: WARN_MS, remMs: WARN_MS, warned: false, rang: false }),
    { warnInMs: null, endInMs: WARN_MS },
  )
  // After end fired, nothing remains
  assert.deepEqual(
    computeAlertTargets({ running: true, totalMs: 300_000, remMs: -5000, warned: true, rang: true }),
    { warnInMs: null, endInMs: null },
  )
})

test('evaluateAlertStep fires 1-min warning and end once each and respects pause', () => {
  // Paused never fires even past 0
  assert.deepEqual(
    evaluateAlertStep({ running: false, totalMs: 300_000, remMs: -1000, warned: false, rang: false }),
    { fireWarn: false, fireEnd: false, nextWarned: false, nextRang: false },
  )
  // Above 1 minute: silent
  assert.deepEqual(
    evaluateAlertStep({ running: true, totalMs: 300_000, remMs: 61_000, warned: false, rang: false }),
    { fireWarn: false, fireEnd: false, nextWarned: false, nextRang: false },
  )
  // At 1 minute: fires warning once
  assert.deepEqual(
    evaluateAlertStep({ running: true, totalMs: 300_000, remMs: 60_000, warned: false, rang: false }),
    { fireWarn: true, fireEnd: false, nextWarned: true, nextRang: false },
  )
  // Subsequent tick below 1 minute: silent
  assert.deepEqual(
    evaluateAlertStep({ running: true, totalMs: 300_000, remMs: 30_000, warned: true, rang: false }),
    { fireWarn: false, fireEnd: false, nextWarned: true, nextRang: false },
  )
  // At 0: fires end once (and suppresses warning if jumping straight past 0)
  assert.deepEqual(
    evaluateAlertStep({ running: true, totalMs: 300_000, remMs: 0, warned: false, rang: false }),
    { fireWarn: false, fireEnd: true, nextWarned: true, nextRang: true },
  )
  // Past 0 after ringing: silent
  assert.deepEqual(
    evaluateAlertStep({ running: true, totalMs: 300_000, remMs: -5000, warned: true, rang: true }),
    { fireWarn: false, fireEnd: false, nextWarned: true, nextRang: true },
  )
})

test('rearmAfterAdjust re-arms warning and end cleanly after ±5 or +1 rest', () => {
  // Added time past 1 min -> both warning and end can fire again
  assert.deepEqual(rearmAfterAdjust({ remMs: 120_000, warned: true, rang: true }), {
    warned: false,
    rang: false,
  })
  // Added time into (0, 60s] -> keeps warned state, allows end to fire again
  assert.deepEqual(rearmAfterAdjust({ remMs: 40_000, warned: true, rang: true }), {
    warned: true,
    rang: false,
  })
  // Still <= 0 -> does not re-trigger already-rang end alert
  assert.deepEqual(rearmAfterAdjust({ remMs: 0, warned: true, rang: true }), {
    warned: true,
    rang: true,
  })
})
