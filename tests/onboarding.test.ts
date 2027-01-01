// What older versions left of a first visit (src/core/onboarding.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  SETUP_KEY,
  SKIP_SETUP_REASON,
  dropSetupActivity,
  isSetupActivity,
  pastSetup,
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

test('the first visit is over once it was finished, skipped, or left on the plan in an older version', () => {
  assert.equal(pastSetup('done'), true)
  assert.equal(pastSetup(undefined, true), true)
  assert.equal(pastSetup(3), true)
  assert.equal(pastSetup(9), true)
  assert.equal(pastSetup(2), false)
  assert.equal(pastSetup(Number.NaN), false)
  assert.equal(pastSetup(undefined), false)
  assert.equal(pastSetup(null, false), false)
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
