// Rep rules (src/core/reps.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addRep,
  canRemoveRep,
  nextRep,
  normalizeReps,
  removeRep,
  repProgress,
  repsDoneOf,
  setReps,
  tapRep,
} from '../src/core/reps.ts'
import type { Item } from '../src/core/types.ts'

const card = (reps: number, repsDone = 0, extra: Partial<Item> = {}): Item =>
  ({ id: 'r', k: 'read', t: 'Reading', m: 25, w: 'major', status: 'todo', reps, repsDone, ...extra }) as Item

/** Finish the card the way the app does when a function returns 'completed'. */
const finish = (it: Item) => {
  it.repsDone = it.reps
  it.status = 'done'
  it.doneAt = 1
}
const apply = (it: Item, r: string) => (r === 'completed' ? finish(it) : undefined)

/** The rules every card must keep after any action. */
function valid(it: Item) {
  const n = it.reps || 0,
    d = it.repsDone || 0
  if (n === 0) {
    // reps turned off: one plain task, with nothing ticked or logged
    assert.equal(d, 0)
    assert.equal((it.repLog || []).length, 0)
    return
  }
  assert.ok(d >= 0 && d <= n, 'repsDone within 0..reps (' + d + '/' + n + ')')
  if (it.status === 'done') assert.equal(d, n, 'done means every rep ticked')
  else assert.ok(d < n, 'not done means a rep is left (' + d + '/' + n + ')')
  assert.ok((it.repLog || []).length <= d, 'log no longer than reps ticked')
  const p = repProgress(it)
  assert.equal(p === 1, it.status === 'done', 'bar full only when done')
}

test('7 of 8 is not a full bar', () => {
  const it = card(8, 7)
  assert.equal(repProgress(it), 7 / 8)
  assert.ok(repProgress(it) < 1)
})

test('ticking every rep completes the card; the bar is full only then', () => {
  const it = card(3)
  apply(it, nextRep(it))
  apply(it, nextRep(it))
  assert.equal(repsDoneOf(it), 2)
  assert.equal(it.status, 'todo')
  apply(it, nextRep(it))
  assert.equal(it.status, 'done')
  assert.equal(repProgress(it), 1)
})

test('− at 7 of 8 is locked: planning never finishes a card, and never leaves 7/7 not done (old bug)', () => {
  const it = card(8, 7)
  assert.equal(canRemoveRep(it), false)
  assert.equal(removeRep(it), 'locked')
  assert.equal(it.reps, 8)
  assert.equal(it.repsDone, 7)
  valid(it)
})

test('− takes a rep that is not ticked yet, keeping one to do', () => {
  const it = card(5, 2)
  assert.equal(removeRep(it), 'changed')
  assert.equal(removeRep(it), 'changed')
  assert.equal(it.reps, 3)
  assert.equal(removeRep(it), 'locked')
  assert.equal(it.reps, 3)
  valid(it)
})

test('a done card is locked: + and − change nothing (untick it first)', () => {
  const it = card(4, 4, { status: 'done', doneAt: 5 })
  assert.equal(removeRep(it), 'locked')
  assert.equal(addRep(it), 'locked')
  assert.equal(it.status, 'done')
  assert.equal(it.reps, 4)
  assert.equal(it.repsDone, 4)
  assert.equal(it.doneAt, 5)
  valid(it)
})

test('+ on an open card adds a rep to do', () => {
  const it = card(4, 2)
  assert.equal(addRep(it), 'changed')
  assert.equal(it.reps, 5)
  assert.equal(it.repsDone, 2)
  valid(it)
})

test('− on the last untouched rep turns reps off, and stops there', () => {
  const it = card(1, 0)
  assert.equal(canRemoveRep(it), true)
  assert.equal(removeRep(it), 'changed')
  assert.equal(it.reps, 0)
  assert.equal(removeRep(it), 'none')
})

test('only the last ticked rep can be unticked', () => {
  const it = card(5, 3)
  assert.equal(tapRep(it, 0), 'none')
  assert.equal(it.repsDone, 3)
  assert.equal(tapRep(it, 2), 'changed')
  assert.equal(it.repsDone, 2)
})

test('tapping a later rep ticks everything up to it', () => {
  const it = card(6, 1)
  assert.equal(tapRep(it, 3, 9), 'changed')
  assert.equal(it.repsDone, 4)
  assert.deepEqual(it.repLog, [9, 9, 9, 9])
})

test('unticking the last rep of a done card reopens it', () => {
  const it = card(3, 3, { status: 'done', doneAt: 5 })
  assert.equal(tapRep(it, 2), 'reopened')
  valid(it)
  assert.equal(it.repsDone, 2)
})

test('the rep count of a done card is locked (old bug: it stayed done at 7/8)', () => {
  const it = card(7, 7, { status: 'done', doneAt: 5 })
  assert.equal(setReps(it, 8), 'locked')
  assert.equal(setReps(it, 7), 'none')
  assert.equal(it.reps, 7)
  assert.equal(it.status, 'done')
  valid(it)
})

test('setting reps never goes down to the reps ticked: one is always left to do', () => {
  const it = card(8, 5)
  assert.equal(setReps(it, 3), 'changed')
  assert.equal(it.reps, 6)
  assert.equal(setReps(it, 2), 'locked')
  assert.equal(setReps(it, 0), 'locked') // reps can't be turned off once some are ticked
  assert.equal(it.reps, 6)
  valid(it)
})

test('planning actions (+, −, set reps) never complete or reopen a card', () => {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let run = 0; run < 300; run++) {
    const n = 1 + Math.floor(rnd() * 9),
      done = rnd() < 0.3
    const it = done ? card(n, n, { status: 'done', doneAt: 1 }) : card(n, Math.floor(rnd() * n))
    for (let step = 0; step < 30; step++) {
      const a = Math.floor(rnd() * 3)
      const before = JSON.stringify(it)
      const r = a === 0 ? addRep(it) : a === 1 ? removeRep(it) : setReps(it, Math.floor(rnd() * 10))
      assert.ok(r !== 'completed' && r !== 'reopened', 'planning finished or reopened a card')
      assert.equal(it.status, done ? 'done' : 'todo')
      if (r === 'locked' || r === 'none') assert.equal(JSON.stringify(it), before, r + ' changed the card')
      valid(it)
    }
  }
})

test('every card can turn reps off, Reading included', () => {
  const rd = card(3, 0)
  assert.equal(setReps(rd, 0), 'changed')
  assert.equal(rd.reps, 0)
  const gym = card(3, 0, { k: 'gym' })
  assert.equal(setReps(gym, 0), 'changed')
  assert.equal(gym.reps, 0)
})

test('normalize fixes broken saved data', () => {
  const a = card(8, 8) // all ticked but not done
  assert.equal(normalizeReps(a), 'completed')
  const b = card(3, 9, { status: 'done' }) // ticked more than planned
  normalizeReps(b)
  valid(b)
  const c = card(0, 0) // Reading with its reps turned off: left alone
  assert.equal(normalizeReps(c), 'none')
  assert.equal(c.reps, 0)
  const e = card(3, 0) // an old Reading card saved without a rep count is still a rep card
  delete e.reps
  normalizeReps(e)
  assert.equal(e.reps, 1)
})

test('random sequences of tick, untick, + and − always keep the rules', () => {
  let seed = 42
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let run = 0; run < 300; run++) {
    const it = card(1 + Math.floor(rnd() * 9), 0)
    for (let step = 0; step < 40; step++) {
      const a = Math.floor(rnd() * 5)
      const r =
        a === 0
          ? addRep(it)
          : a === 1
            ? removeRep(it)
            : a === 2
              ? setReps(it, Math.floor(rnd() * 10))
              : a === 3
                ? nextRep(it)
                : tapRep(it, Math.floor(rnd() * (it.reps || 1)))
      apply(it, r)
      valid(it)
    }
  }
})
