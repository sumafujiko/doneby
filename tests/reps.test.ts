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
  assert.ok(n >= 1, 'at least one rep')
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

test('− at 7 of 8 completes the card instead of leaving 7/7 not done (old bug)', () => {
  const it = card(8, 7)
  const r = removeRep(it)
  assert.equal(r, 'completed')
  apply(it, r)
  valid(it)
  assert.equal(it.reps, 7)
})

test('− on a done card unticks the last rep and reopens it', () => {
  const it = card(4, 4, { status: 'done', doneAt: 5 })
  assert.equal(removeRep(it), 'reopened')
  assert.equal(it.status, 'todo')
  assert.equal(it.repsDone, 3)
  assert.equal(it.doneAt, undefined)
  valid(it)
})

test('+ on a done card reopens it with one rep to do', () => {
  const it = card(4, 4, { status: 'done', doneAt: 5 })
  assert.equal(addRep(it), 'reopened')
  assert.equal(it.reps, 5)
  assert.equal(it.repsDone, 4)
  valid(it)
})

test('− cannot go below one rep', () => {
  const it = card(1, 0)
  assert.equal(canRemoveRep(it), false)
  assert.equal(removeRep(it), 'none')
  assert.equal(it.reps, 1)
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

test('setting more reps on a done card reopens it (old bug: stayed done at 7/8)', () => {
  const it = card(7, 7, { status: 'done', doneAt: 5 })
  assert.equal(setReps(it, 8), 'reopened')
  valid(it)
  assert.equal(repProgress(it), 7 / 8)
})

test('setting reps down to the reps ticked completes the card', () => {
  const it = card(8, 5)
  const r = setReps(it, 3)
  assert.equal(r, 'completed')
  assert.equal(it.reps, 5) // never below what was ticked
  apply(it, r)
  valid(it)
})

test('Reading always keeps at least one rep; other cards can turn reps off', () => {
  const rd = card(3, 0)
  setReps(rd, 0)
  assert.equal(rd.reps, 1)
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
  const c = card(0, 0) // Reading with no reps
  normalizeReps(c)
  assert.equal(c.reps, 1)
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
