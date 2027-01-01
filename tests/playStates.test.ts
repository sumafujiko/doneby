// Unit tests for PLAY MODE edge-state helpers (Empty Plan & All Tasks Completed).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  ON_TIME_TOLERANCE_MIN,
  classifyPlayState,
  formatPlayDuration,
  itemCompletedMinutes,
  summarizeCompletedDay,
} from '../src/features/now/playStates.ts'

const mk = (p: Partial<Item> = {}): Item => ({
  id: 'a',
  k: 'c',
  t: 'Task',
  m: 30,
  w: 'mid',
  ic: '',
  status: 'todo',
  ...p,
})

const MIN = 60_000
const BASE = Date.UTC(2026, 11, 15, 20, 0, 0) // 20:00 UTC

test('classifyPlayState returns empty for zero tasks, draft-only, or all-dropped plans', () => {
  assert.equal(classifyPlayState({ items: [] }), 'empty')
  assert.equal(classifyPlayState({ items: [], startedAt: BASE }), 'empty')
  assert.equal(classifyPlayState({ items: [mk({ id: 'd', draft: true })], startedAt: BASE }), 'empty')
  assert.equal(classifyPlayState({ items: [mk({ id: 'x', status: 'dropped' })], startedAt: BASE }), 'empty')
})

test('classifyPlayState distinguishes ready, active, resting, and completed states', () => {
  const todo = mk({ id: 't1', status: 'todo' })
  const done = mk({ id: 'd1', status: 'done', doneAt: BASE })
  const draft = mk({ id: 'dr', status: 'todo', draft: true })

  // Unstarted plan with open task -> ready
  assert.equal(classifyPlayState({ items: [todo] }), 'ready')
  // Started plan with open task -> active / resting
  assert.equal(classifyPlayState({ items: [done, todo], startedAt: BASE - 30 * MIN }), 'active')
  assert.equal(
    classifyPlayState({ items: [done, todo], startedAt: BASE - 30 * MIN, hasRest: true }),
    'resting',
  )
  // All real tasks done (even if drafts or dropped items remain, or if startedAt was unset) -> completed
  assert.equal(classifyPlayState({ items: [done, draft], startedAt: BASE - 30 * MIN }), 'completed')
  assert.equal(classifyPlayState({ items: [done] }), 'completed')
})

test('itemCompletedMinutes and formatPlayDuration compute rep + rest totals cleanly', () => {
  assert.equal(itemCompletedMinutes(mk({ m: 45 })), 45)
  assert.equal(itemCompletedMinutes(mk({ k: 'read', m: 25, reps: 3, rest: 5 })), 85)
  assert.equal(itemCompletedMinutes(mk({ k: 'read', m: 25, reps: 3 }), 10), 95)
  assert.equal(itemCompletedMinutes(mk({ m: 20, reps: 1, rest: 5 })), 20)

  assert.equal(formatPlayDuration(0), '0m')
  assert.equal(formatPlayDuration(45), '45m')
  assert.equal(formatPlayDuration(60), '1h')
  assert.equal(formatPlayDuration(135), '2h 15m')
})

test('summarizeCompletedDay compares finish time vs bedtime across early, on-time, and past boundaries', () => {
  const bedMs = BASE + 60 * MIN // 21:00
  const items = [
    mk({ id: 'a', m: 40, status: 'done', doneAt: BASE - 30 * MIN }),
    mk({ id: 'b', k: 'read', m: 25, reps: 2, rest: 5, status: 'done', doneAt: BASE }),
    mk({ id: 'drop', m: 15, status: 'dropped' }),
    mk({ id: 'dr', m: 10, draft: true }),
  ]

  // Finished 60m before bedtime -> early
  const early = summarizeCompletedDay({ items, bedMs, plannedEndMs: BASE + 10 * MIN })
  assert.equal(early.doneCount, 2)
  assert.equal(early.droppedCount, 1)
  assert.equal(early.totalMinutes, 40 + (2 * 25 + 5))
  assert.equal(early.durationLabel, '1h 35m')
  assert.equal(early.finishMs, BASE)
  assert.equal(early.targetKind, 'bedtime')
  assert.equal(early.deltaMin, -60)
  assert.equal(early.status, 'early')
  assert.equal(early.badge, 'BEFORE BED')
  assert.equal(early.span + '|' + early.statusLabel, '1h|{t} before bedtime')
  assert.equal(early.shortDelta, '{t} early')

  // Boundary checks around ±ON_TIME_TOLERANCE_MIN (5m)
  const justEarly = summarizeCompletedDay({
    items: [mk({ status: 'done', doneAt: bedMs - (ON_TIME_TOLERANCE_MIN + 1) * MIN })],
    bedMs,
  })
  assert.equal(justEarly.status, 'early')

  const onTimeBefore = summarizeCompletedDay({
    items: [mk({ status: 'done', doneAt: bedMs - ON_TIME_TOLERANCE_MIN * MIN })],
    bedMs,
  })
  assert.equal(onTimeBefore.status, 'ontime')
  assert.equal(onTimeBefore.badge, 'ON TIME')
  assert.equal(onTimeBefore.statusLabel, 'right on bedtime')

  const onTimeAfter = summarizeCompletedDay({
    items: [mk({ status: 'done', doneAt: bedMs + ON_TIME_TOLERANCE_MIN * MIN })],
    bedMs,
  })
  assert.equal(onTimeAfter.status, 'ontime')

  const late = summarizeCompletedDay({
    items: [mk({ status: 'done', doneAt: bedMs + (ON_TIME_TOLERANCE_MIN + 10) * MIN })],
    bedMs,
  })
  assert.equal(late.status, 'late')
  assert.equal(late.deltaMin, 15)
  assert.equal(late.badge, 'PAST BEDTIME')
  assert.equal(late.span + '|' + late.statusLabel, '15m|{t} past bedtime')
  assert.equal(late.shortDelta, '{t} past')
})

test('summarizeCompletedDay falls back to plannedEndMs, then none when no target is set', () => {
  const items = [mk({ id: 'a', m: 50, status: 'done', doneAt: BASE })]

  const startedAtMs = BASE - 80 * MIN
  const earlyPlan = summarizeCompletedDay({ items, startedAtMs, plannedEndMs: BASE + 20 * MIN })
  assert.equal(earlyPlan.targetKind, 'planned')
  assert.equal(earlyPlan.status, 'early')
  assert.equal(earlyPlan.badge, 'FINISHED EARLY')
  assert.equal(earlyPlan.span + '|' + earlyPlan.statusLabel, '20m|{t} ahead of plan')

  const latePlan = summarizeCompletedDay({ items, startedAtMs, plannedEndMs: BASE - 25 * MIN })
  assert.equal(latePlan.targetKind, 'planned')
  assert.equal(latePlan.status, 'late')
  assert.equal(latePlan.badge, 'LATER THAN PLANNED')
  assert.equal(latePlan.span + '|' + latePlan.statusLabel, '25m|{t} past plan')

  const noTarget = summarizeCompletedDay({ items: [mk({ id: 'a', m: 30, status: 'done' })], nowMs: BASE })
  assert.equal(noTarget.targetKind, 'none')
  assert.equal(noTarget.targetMs, null)
  assert.equal(noTarget.deltaMin, null)
  assert.equal(noTarget.status, 'none')
  assert.equal(noTarget.finishMs, BASE)
  assert.equal(noTarget.badge, 'ALL DONE')
  assert.equal(noTarget.shortDelta, 'complete')
})

test('the end is held against the plan only when that says something true', () => {
  const plan = (min: number, after: number, items: Item[]) =>
    summarizeCompletedDay({
      items,
      gapMin: 5,
      startedAtMs: BASE - after * MIN,
      plannedEndMs: BASE - after * MIN + min * MIN,
    })
  const one = (m: number, p: Partial<Item> = {}) => mk({ m, status: 'done', doneAt: BASE, ...p })
  // five minutes planned and ended after one: nothing was "right on plan"
  assert.equal(plan(5, 1, [one(5)]).status, 'none')
  // an hour planned, done within a few minutes of it
  assert.equal(plan(60, 57, [one(60)]).status, 'ontime')
  assert.equal(plan(60, 40, [one(60)]).status, 'early')
  // ticked off long before its time: nothing to praise the plan for
  assert.equal(plan(60, 2, [one(60, { startAt: BASE - 2 * MIN })]).status, 'none')
  // half an hour planned: five minutes off is not on plan any more
  assert.equal(plan(30, 35, [one(30)]).status, 'late')
  // something skipped, or added later: the plan it began with is not what was done
  assert.equal(plan(60, 60, [one(30), mk({ id: 'x', status: 'dropped' })]).status, 'none')
  assert.equal(plan(30, 90, [one(30), one(40, { id: 'b' })]).status, 'none')
  // breaks are part of the plan
  assert.equal(plan(65, 64, [one(30), one(30, { id: 'b' })]).status, 'ontime')
  // never begun: there is nothing to compare with
  assert.equal(summarizeCompletedDay({ items: [one(60)], plannedEndMs: BASE }).status, 'none')
})

test('a finished task counts for the time it took, not for what was planned', () => {
  const it = mk({ m: 10, status: 'done', startAt: BASE - 15_000, doneAt: BASE })
  assert.equal(summarizeCompletedDay({ items: [it] }).totalMinutes, 1)
  assert.equal(summarizeCompletedDay({ items: [it], tookMin: () => 25 }).totalMinutes, 25)
  // ticked without a clock: nobody knows, so the plan stands
  assert.equal(
    summarizeCompletedDay({ items: [mk({ m: 10, status: 'done', doneAt: BASE })] }).totalMinutes,
    10,
  )
})
