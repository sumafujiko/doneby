// Unit tests for the landing page interactive zero-backend demo helper.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEMO_MAX_TASK_MIN,
  DEMO_MIN_TASK_MIN,
  DEMO_PRESETS,
  activeDemoTaskId,
  adjustTaskDuration,
  createDemoState,
  formatDemoMin,
  formatSpanMin,
  formatTaskDur,
  isDemoModified,
  pickAdjustableTaskId,
  projectDemo,
  switchDemoPreset,
  taskTotalMin,
  tickFirstTodo,
  toggleBonusTask,
  toggleTaskDone,
} from '../src/core/landingDemo.ts'

test('provides 3 generic presets with valid baseline finish-time projections', () => {
  assert.equal(DEMO_PRESETS.length, 3)
  assert.deepEqual(
    DEMO_PRESETS.map(p => p.id),
    ['focus', 'gym', 'reset'],
  )

  // Focus day: 09:00 + 20m + 10m + (3*60 + 2*10 = 200m) + 10m + 45m + 10m + 90m = 09:00 + 385m = 15:25
  const focus = createDemoState('focus')
  const fp = projectDemo(focus)
  assert.equal(fp.doneBy, '15:25')
  assert.equal(fp.deltaMin, 0)
  assert.equal(fp.progressPct, 0)
  assert.equal(fp.doneCount, 0)
  assert.equal(fp.totalCount, 4)
  assert.equal(fp.allDone, false)
  assert.equal(fp.tasks['f-setup'].startLabel, '09:00')
  assert.equal(fp.tasks['f-deep'].startLabel, '09:30')
  assert.equal(fp.tasks['f-deep'].durLabel, '3×60m')
  assert.equal(fp.tasks['f-lunch'].startLabel, '13:00')
  assert.equal(fp.tasks['f-ship'].startLabel, '13:55')
  assert.equal(fp.tasks['f-ship'].endLabel, '15:25')

  // Gym & reading: 09:30 + 20 + 10 + (3*20 + 2*5 = 70) + 10 + 45 + 10 + 60 = 09:30 + 225m = 13:15
  const gym = createDemoState('gym')
  assert.equal(projectDemo(gym).doneBy, '13:15')

  // Light reset: 10:00 + 20 + 10 + 45 + 10 + 50 + 10 + 45 = 10:00 + 190m = 13:10
  const reset = createDemoState('reset')
  assert.equal(projectDemo(reset).doneBy, '13:10')
})

test('preset switching resets edits and updates projected done-by cleanly', () => {
  let state = createDemoState('focus')
  state = adjustTaskDuration(state, 'f-setup', 15)
  state = tickFirstTodo(state)
  assert.equal(isDemoModified(state), true)

  const switched = switchDemoPreset('gym')
  assert.equal(switched.presetId, 'gym')
  assert.equal(isDemoModified(switched), false)
  assert.equal(projectDemo(switched).doneBy, '13:15')
  assert.equal(projectDemo(switched).doneCount, 0)
})

test('duration tweaks ±15m update finish time, deltaMin, and clamp safely to [5, 240]', () => {
  const base = createDemoState('focus')
  const plus = adjustTaskDuration(base, 'f-setup', 15)
  assert.ok(plus !== base)
  assert.equal(base.tasks[0].minutes, 20)
  assert.equal(plus.tasks[0].minutes, 35)
  assert.equal(projectDemo(plus).doneBy, '15:40')
  assert.equal(projectDemo(plus).deltaMin, 15)

  const minus = adjustTaskDuration(base, 'f-setup', -15)
  assert.equal(minus.tasks[0].minutes, 5)
  assert.equal(projectDemo(minus).doneBy, '15:10')
  assert.equal(projectDemo(minus).deltaMin, -15)

  // Clamping at lower and upper bounds
  const floored = adjustTaskDuration(minus, 'f-setup', -15)
  assert.equal(floored, minus)
  assert.equal(floored.tasks[0].minutes, DEMO_MIN_TASK_MIN)

  const capped = adjustTaskDuration(base, 'f-ship', 999)
  assert.equal(capped.tasks[3].minutes, DEMO_MAX_TASK_MIN)

  // Multi-rep task multiplies per-set delta across all reps
  const moreDeep = adjustTaskDuration(base, 'f-deep', 15)
  assert.equal(taskTotalMin(moreDeep.tasks[1]), 3 * 75 + 2 * 10)
  assert.equal(projectDemo(moreDeep).deltaMin, 45)
})

test('toggling bonus sample activity adds and removes it while preserving other edits', () => {
  let state = createDemoState('gym')
  state = adjustTaskDuration(state, 'g-brk', 15)
  const withBonus = toggleBonusTask(state)
  assert.equal(withBonus.bonusAdded, true)
  assert.equal(withBonus.tasks.length, 5)
  assert.equal(withBonus.tasks[4].id, 'g-walk')
  assert.equal(withBonus.tasks[4].isBonus, true)
  // +15m on breakfast + 10m gap + 30m evening walk = +55m over 13:15 -> 14:10
  assert.equal(projectDemo(withBonus).doneBy, '14:10')
  assert.equal(projectDemo(withBonus).deltaMin, 55)

  const withoutBonus = toggleBonusTask(withBonus)
  assert.equal(withoutBonus.bonusAdded, false)
  assert.equal(withoutBonus.tasks.length, 4)
  assert.equal(withoutBonus.tasks[0].minutes, 35)
  assert.equal(projectDemo(withoutBonus).doneBy, '13:30')
})

test('ticking first item advances progress, pulls finish time earlier, and handles all-done state', () => {
  let state = createDemoState('reset')
  assert.equal(activeDemoTaskId(state), 'r-desk')

  // Tick first item (20m) + 10m gap between 1st & 2nd removed -> 30m earlier (13:10 -> 12:40)
  state = tickFirstTodo(state)
  const p1 = projectDemo(state)
  assert.equal(p1.doneCount, 1)
  assert.equal(p1.doneBy, '12:40')
  assert.equal(p1.deltaMin, -30)
  assert.equal(p1.progressPct, Math.round((20 / 160) * 100))
  assert.equal(activeDemoTaskId(state), 'r-shop')

  // Preferred adjustable task falls back to next unticked task when ticked done
  assert.equal(pickAdjustableTaskId(state, 'r-desk'), 'r-shop')
  assert.equal(pickAdjustableTaskId(state, 'r-cook'), 'r-cook')

  // Tick remaining 3 tasks
  state = tickFirstTodo(tickFirstTodo(tickFirstTodo(state)))
  const pAll = projectDemo(state)
  assert.equal(pAll.allDone, true)
  assert.equal(pAll.doneCount, 4)
  assert.equal(pAll.progressPct, 100)
  assert.equal(pAll.remainingMin, 0)
  assert.equal(pAll.doneBy, '10:00')
  assert.equal(activeDemoTaskId(state), null)
  assert.equal(pickAdjustableTaskId(state, 'r-cook'), null)

  // Ticking again when all done is a no-op
  assert.equal(tickFirstTodo(state), state)

  // Unticking a task restores it to remaining projection
  const unticked = toggleTaskDone(state, 'r-rest')
  assert.equal(projectDemo(unticked).allDone, false)
  assert.equal(projectDemo(unticked).doneBy, '10:45')
})

test('time and duration formatters wrap across midnight and format cleanly', () => {
  assert.equal(formatDemoMin(0), '00:00')
  assert.equal(formatDemoMin(23 * 60 + 45), '23:45')
  assert.equal(formatDemoMin(24 * 60 + 15), '00:15')
  assert.equal(formatDemoMin(-30), '23:30')

  assert.equal(formatTaskDur({ minutes: 20 }), '20m')
  assert.equal(formatTaskDur({ minutes: 60 }), '1h')
  assert.equal(formatTaskDur({ minutes: 90 }), '1h 30m')
  assert.equal(formatTaskDur({ minutes: 20, reps: 3 }), '3×20m')

  assert.equal(formatSpanMin(0), '0m')
  assert.equal(formatSpanMin(45), '45m')
  assert.equal(formatSpanMin(120), '2h')
  assert.equal(formatSpanMin(135), '2h 15m')
})
