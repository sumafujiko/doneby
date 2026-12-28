// Checklist rules (src/core/checklist.ts) and format validation. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addCheck,
  checksDone,
  checksProgress,
  hasChecks,
  removeCheck,
  toggleCheck,
} from '../src/core/checklist.ts'
import { checkFile } from '../src/core/format.ts'
import type { Item } from '../src/core/types.ts'

const card = (extra: Partial<Item> = {}): Item =>
  ({ id: 'c1', k: 'c', t: 'Errands', m: 20, w: 'mid', ic: '', status: 'todo', ...extra }) as Item

test('hasChecks is false for plain cards, empty lists, and rep cards', () => {
  assert.equal(hasChecks(null), false)
  assert.equal(hasChecks(undefined), false)
  assert.equal(hasChecks(card()), false)
  assert.equal(hasChecks(card({ checks: [] })), false)
  assert.equal(hasChecks(card({ checks: [{ t: 'Step 1' }] })), true)
  assert.equal(hasChecks(card({ reps: 3, checks: [{ t: 'Step 1' }] })), false)
  assert.equal(hasChecks(card({ k: 'read', checks: [{ t: 'Step 1' }] })), false)
})

test('addCheck trims text, ignores empty input, and refuses rep cards', () => {
  const it = card()
  assert.equal(addCheck(it, ''), false)
  assert.equal(addCheck(it, '   '), false)
  assert.equal(it.checks, undefined)

  assert.equal(addCheck(it, '  Pack bag  '), true)
  assert.equal(addCheck(it, 'Charge phone'), true)
  assert.deepEqual(it.checks, [{ t: 'Pack bag' }, { t: 'Charge phone' }])

  const rep = card({ reps: 2 })
  assert.equal(addCheck(rep, 'Warm up'), false)
  assert.equal(rep.checks, undefined)

  const read = card({ k: 'read' })
  assert.equal(addCheck(read, 'Chapter 1'), false)
  assert.equal(read.checks, undefined)
})

test('removeCheck deletes by index, ignores out-of-bounds, and cleans up empty array', () => {
  const it = card()
  assert.equal(removeCheck(it, 0), false)
  addCheck(it, 'First')
  addCheck(it, 'Second')
  assert.equal(removeCheck(it, -1), false)
  assert.equal(removeCheck(it, 2), false)

  assert.equal(removeCheck(it, 0), true)
  assert.deepEqual(it.checks, [{ t: 'Second' }])
  assert.equal(removeCheck(it, 0), true)
  assert.equal(it.checks, undefined)
  assert.equal(hasChecks(it), false)
})

test('checksDone and checksProgress track progress from 0 to 1', () => {
  const it = card()
  assert.equal(checksDone(it), 0)
  assert.equal(checksProgress(it), 0)

  addCheck(it, 'One')
  addCheck(it, 'Two')
  addCheck(it, 'Three')
  addCheck(it, 'Four')
  assert.equal(checksDone(it), 0)
  assert.equal(checksProgress(it), 0)

  assert.equal(toggleCheck(it, 0), 'changed')
  assert.equal(toggleCheck(it, 2), 'changed')
  assert.equal(checksDone(it), 2)
  assert.equal(checksProgress(it), 0.5)

  // A done card reports all steps done and progress 1
  it.status = 'done'
  assert.equal(checksDone(it), 4)
  assert.equal(checksProgress(it), 1)
})

test('toggleCheck completes card on last unchecked step and reopens cleanly on untick', () => {
  const it = card()
  addCheck(it, 'A')
  addCheck(it, 'B')

  assert.equal(toggleCheck(it, -1), 'none')
  assert.equal(toggleCheck(it, 2), 'none')

  assert.equal(toggleCheck(it, 0), 'changed')
  assert.equal(it.status, 'todo')
  assert.equal(checksDone(it), 1)

  // Unticking while todo returns changed
  assert.equal(toggleCheck(it, 0), 'changed')
  assert.equal(checksDone(it), 0)

  // Ticking both completes the card
  assert.equal(toggleCheck(it, 0), 'changed')
  assert.equal(toggleCheck(it, 1), 'completed')
  assert.equal(it.status, 'done')
  assert.equal(checksDone(it), 2)
  assert.equal(checksProgress(it), 1)

  // Unticking a step on a done card reopens it cleanly
  it.doneAt = 12345
  it.early = true
  it.startAt = 10000
  assert.equal(toggleCheck(it, 0), 'reopened')
  assert.equal(it.status, 'todo')
  assert.equal(it.doneAt, undefined)
  assert.equal(it.early, undefined)
  assert.equal(it.startAt, null)
  assert.equal(checksDone(it), 1)
  assert.equal(it.checks![0].ok, undefined)
  assert.equal(it.checks![1].ok, true)
})

test('toggleCheck on a card marked done directly syncs remaining checks when reopening', () => {
  const it = card({
    status: 'done',
    doneAt: 999,
    checks: [{ t: 'A' }, { t: 'B' }, { t: 'C' }],
  })
  assert.equal(toggleCheck(it, 1), 'reopened')
  assert.equal(it.status, 'todo')
  assert.equal(it.checks![0].ok, true)
  assert.equal(it.checks![1].ok, undefined)
  assert.equal(it.checks![2].ok, true)
  assert.equal(checksDone(it), 2)
})

test('toggleCheck is a no-op on dropped cards and rep cards', () => {
  const dropped = card({ status: 'dropped', checks: [{ t: 'A' }] })
  assert.equal(toggleCheck(dropped, 0), 'none')

  const rep = card({ reps: 2, checks: [{ t: 'A' }] })
  assert.equal(toggleCheck(rep, 0), 'none')
})

test('format checkFile accepts valid checks on PlanItem and leaves out what is not a list', () => {
  const ok = checkFile({
    doneby: 1,
    plan: { items: [{ name: 'Prep', minutes: 15, checks: ['Step 1', 'Step 2'] }] },
  })
  assert.equal(ok.ok, true)

  const bad = checkFile({
    doneby: 1,
    plan: { items: [{ name: 'Prep', minutes: 15, checks: 123 }] },
  })
  assert.equal(bad.ok, true)
  assert.equal(bad.notes.length, 1)
  assert.equal(bad.file!.plan!.items[0].checks, undefined)
})
