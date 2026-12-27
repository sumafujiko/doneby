// The first visit: its steps, saved progress from older versions, and which hint fits the plan (src/core/onboarding.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  FIRST_HINT_STEP,
  JOURNEY_STEPS,
  SETUP_KEY,
  SKIP_SETUP_REASON,
  dropSetupActivity,
  hasPlayablePlan,
  hintFor,
  isJourneyDone,
  isSetupActivity,
  normalizeQuestStep,
} from '../src/core/onboarding.ts'

const T0 = Date.UTC(2026, 0, 1, 9, 0, 0)
const mkItem = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  k: 'c',
  t: 'Task ' + id,
  m: 25,
  w: 'mid',
  ic: '📖',
  status: 'todo',
  ...extra,
})
const setup = (extra: Partial<Item> = {}) => mkItem(SETUP_KEY, { k: SETUP_KEY, w: 'minor', ...extra })

test('the first visit is short: landing, one setup screen, two hints on the plan', () => {
  assert.deepEqual([...JOURNEY_STEPS], ['landing', 'times', 'first-task', 'finish'])
  assert.equal(JOURNEY_STEPS[FIRST_HINT_STEP - 1], 'first-task')
})

test('saved progress is safe, also from the older 9 and 12 step versions', () => {
  assert.equal(normalizeQuestStep('done'), 'done')
  assert.equal(normalizeQuestStep(undefined), 1)
  assert.equal(normalizeQuestStep(null), 1)
  assert.equal(normalizeQuestStep(Number.NaN), 1)
  assert.equal(normalizeQuestStep(0), 1)
  assert.equal(normalizeQuestStep(-3), 1)
  assert.equal(normalizeQuestStep(3), 3)
  assert.equal(normalizeQuestStep(4.9), 4)
  assert.equal(normalizeQuestStep(9), 4)
  assert.equal(normalizeQuestStep(12), 4)

  assert.equal(isJourneyDone('done', false), true)
  assert.equal(isJourneyDone(3, true), true)
  assert.equal(isJourneyDone(3, false), false)
})

test('an unfinished practice task from an older version is taken off the day, a finished one stays', () => {
  const fresh = setup()
  assert.equal(isSetupActivity(fresh), true)
  assert.equal(isSetupActivity(mkItem('walk')), false)
  assert.equal(dropSetupActivity([fresh, mkItem('b')], T0), true)
  assert.equal(fresh.status, 'dropped')
  assert.equal(fresh.droppedAt, T0)
  assert.equal(fresh.reason, SKIP_SETUP_REASON)

  const done = setup({ status: 'done', doneAt: T0 })
  assert.equal(dropSetupActivity([done], T0), false)
  assert.equal(done.status, 'done')
  assert.equal(dropSetupActivity([], T0), false)
})

test('the hint follows the plan: add a task first, then its finish time', () => {
  const draft = mkItem('d1', { draft: true })
  const dropped = mkItem('x1', { status: 'dropped' })
  assert.equal(hasPlayablePlan([]), false)
  assert.equal(hintFor([]), 'first-task')
  assert.equal(hintFor([setup(), draft, dropped]), 'first-task')
  assert.equal(hintFor([setup(), draft, dropped, mkItem('real')]), 'finish')
})
