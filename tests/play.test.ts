// Play mode rules: rep rests, card breaks, spontaneous card insertion, and plan/run split.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  isRestOver,
  makeBreakRest,
  makeRepRest,
  resetDayClock,
  restRemaining,
  splitPlanAndRun,
  spontaneousAfterId,
} from '../src/core/play.ts'

const mk = (p: Partial<Item> = {}): Item => ({
  id: 'a',
  k: 'read',
  t: 'Reading',
  m: 25,
  w: 'major',
  ic: '📖',
  status: 'todo',
  ...p,
})

test('restRemaining and isRestOver track elapsed time cleanly without auto-resetting', () => {
  const r = { date: '2026-12-13', kind: 'rep' as const, itemId: 'a', minutes: 5, startedAt: 1000 }
  assert.equal(restRemaining(r, 1000), 300000)
  assert.equal(isRestOver(r, 1000), false)
  assert.equal(restRemaining(r, 1000 + 120000), 180000)
  assert.equal(isRestOver(r, 1000 + 300000), true)
  assert.equal(restRemaining(r, 1000 + 330000), -30000)
})

test('makeRepRest starts a rest only between reps and never after the last rep or with 0 rest', () => {
  const card = mk({ reps: 3, repsDone: 1, status: 'todo' })
  const r = makeRepRest('2026-12-13', card, 5, 5000)
  assert.deepEqual(r, {
    date: '2026-12-13',
    kind: 'rep',
    itemId: 'a',
    minutes: 5,
    startedAt: 5000,
    warned: false,
    rang: false,
  })
  assert.equal(makeRepRest('2026-12-13', card, 0, 5000), null)
  assert.equal(makeRepRest('2026-12-13', mk({ reps: 3, repsDone: 3, status: 'done' }), 5, 5000), null)
  assert.equal(makeRepRest('2026-12-13', mk({ reps: 1, repsDone: 0, status: 'todo' }), 5, 5000), null)
})

test('makeBreakRest uses the next card break override or day gap, and skips 0-minute breaks', () => {
  const next = mk({ id: 'b', k: 'walk', t: 'Walk', status: 'todo' })
  assert.equal(makeBreakRest('2026-12-13', next, 5, 2000)?.minutes, 5)
  assert.equal(makeBreakRest('2026-12-13', next, 0, 2000), null)
  assert.equal(makeBreakRest('2026-12-13', mk({ id: 'b', gb: 10 }), 5, 2000)?.minutes, 10)
  assert.equal(makeBreakRest('2026-12-13', mk({ id: 'b', gb: 0 }), 5, 2000), null)
  assert.equal(makeBreakRest('2026-12-13', undefined, 5, 2000), null)
})

test('spontaneousAfterId places play-mode additions right after the active NOW card', () => {
  const items = [
    mk({ id: 'a', status: 'done' }),
    mk({ id: 'b', status: 'todo' }),
    mk({ id: 'c', status: 'todo' }),
  ]
  assert.equal(spontaneousAfterId(items, 'b'), 'b')
  assert.equal(spontaneousAfterId(items, 'a'), undefined)
  assert.equal(spontaneousAfterId(items, undefined), undefined)
})

test('splitPlanAndRun separates static plan fields from live run state without mutating items', () => {
  const items = [mk({ id: 'a', reps: 3, repsDone: 2, status: 'todo', startAt: 100 })]
  const { plan, run } = splitPlanAndRun(items)
  assert.equal(plan[0].reps, 3)
  assert.equal(run[0].repsDone, 2)
  assert.equal(run[0].status, 'todo')
  assert.equal('repsDone' in plan[0], false)
})

test('resetDayClock clears startedAt, plannedEnd, planStart and open startAt while preserving progress', () => {
  const day = {
    startedAt: 1000,
    plannedEnd: 9000,
    planStart: 500,
    items: [
      mk({ id: 'd1', status: 'done', startAt: 1000, doneAt: 2000 }),
      mk({ id: 'r1', status: 'todo', reps: 3, repsDone: 2, repLog: [2100, 2200], startAt: 2300 }),
    ],
  }
  resetDayClock(day)
  assert.equal(day.startedAt, undefined)
  assert.equal(day.plannedEnd, undefined)
  assert.equal(day.planStart, undefined)
  assert.equal(day.items[0].status, 'done')
  assert.equal(day.items[0].doneAt, 2000)
  assert.equal(day.items[0].startAt, 1000)
  assert.equal(day.items[1].status, 'todo')
  assert.equal(day.items[1].repsDone, 2)
  assert.deepEqual(day.items[1].repLog, [2100, 2200])
  assert.equal(day.items[1].startAt, null)
})
