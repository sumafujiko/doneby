// Rest between reps and how rep blocks sit in rows (src/core/reps.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MAX_REPS,
  addRep,
  canRemoveRep,
  removeRep,
  minutesLeft,
  repRows,
  repStartOffset,
  resize,
  resizeBlock,
  restMinutesLeft,
  restOf,
  setReps,
  sizeAllowsReps,
  totalMinutes,
} from '../src/core/reps.ts'
import type { Item } from '../src/core/types.ts'

const card = (reps: number, m: number, extra: Partial<Item> = {}): Item =>
  ({ id: 'r', k: 'c', t: 'Reading', m, w: 'major', status: 'todo', reps, repsDone: 0, ...extra }) as Item

test('3 × 25 min with 5 min rest is 85 minutes: rests only between reps', () => {
  assert.equal(totalMinutes(card(3, 25), 5), 25 + 5 + 25 + 5 + 25)
  assert.equal(minutesLeft(card(3, 25), 5), 85)
})

test('one rep has no rest at all', () => {
  assert.equal(totalMinutes(card(1, 25), 5), 25)
  assert.equal(minutesLeft(card(1, 25), 5), 25)
})

test('no rest after the last rep', () => {
  for (let n = 1; n <= 12; n++) assert.equal(totalMinutes(card(n, 10), 4), n * 10 + (n - 1) * 4)
})

test('a card without reps is just its length', () => {
  const it = { id: 'w', k: 'walk', t: 'Walk', m: 30, w: 'mid', status: 'todo' } as Item
  assert.equal(totalMinutes(it, 5), 30)
  assert.equal(minutesLeft(it, 5), 30)
})

test("a card's own rest overrides the default; 0 means no rest", () => {
  assert.equal(restOf(card(3, 25), 5), 5)
  assert.equal(restOf(card(3, 25, { rest: 10 }), 5), 10)
  assert.equal(restOf(card(3, 25, { rest: 0 }), 5), 0)
  assert.equal(totalMinutes(card(3, 25, { rest: 0 }), 0), 75)
})

test('partly done: the rest before the next rep counts until that rep begins', () => {
  const it = card(3, 25, { repsDone: 1 })
  // rest, 25, rest, 25
  assert.equal(minutesLeft(it, 5), 5 + 25 + 5 + 25)
  // the next rep's timer is running: its rest is over
  assert.equal(minutesLeft(it, 5, true), 25 + 5 + 25)
  // on the last rep, after a rest: just the rest and the rep
  assert.equal(minutesLeft(card(3, 25, { repsDone: 2 }), 5), 5 + 25)
  assert.equal(minutesLeft(card(3, 25, { repsDone: 2 }), 5, true), 25)
})

test('a done card needs nothing more', () => {
  assert.equal(minutesLeft(card(3, 25, { repsDone: 3, status: 'done' }), 5), 0)
  assert.equal(restMinutesLeft(card(3, 25, { repsDone: 3, status: 'done' }), 5), 0)
})

test('restMinutesLeft tracks remaining rests accurately across progress and inRep states', () => {
  // untouched 3-rep card: 2 rests between reps
  assert.equal(restMinutesLeft(card(3, 25), 5), 10)
  // 1 done, not yet in rep 2: rest before rep 2 + rest before rep 3
  assert.equal(restMinutesLeft(card(3, 25, { repsDone: 1 }), 5, false), 10)
  // 1 done, rep 2 timer running: only rest before rep 3
  assert.equal(restMinutesLeft(card(3, 25, { repsDone: 1 }), 5, true), 5)
  // last rep pending: rest before last rep until started
  assert.equal(restMinutesLeft(card(3, 25, { repsDone: 2 }), 5, false), 5)
  assert.equal(restMinutesLeft(card(3, 25, { repsDone: 2 }), 5, true), 0)
  // 11-rep card with 2 done and 2m rest: 8 between undone + 1 before rep 3 = 18m (16m once in rep 3)
  assert.equal(restMinutesLeft(card(11, 10, { repsDone: 2 }), 2, false), 18)
  assert.equal(restMinutesLeft(card(11, 10, { repsDone: 2 }), 2, true), 16)
  // zero rest, single rep, and non-rep card
  assert.equal(restMinutesLeft(card(3, 25), 0), 0)
  assert.equal(restMinutesLeft(card(1, 25), 5), 0)
  assert.equal(
    restMinutesLeft({ id: 'w', k: 'walk', t: 'Walk', m: 30, w: 'mid', status: 'todo' } as Item, 5),
    0,
  )
})

test('each rep starts after the reps and rests before it', () => {
  const it = card(3, 25)
  assert.deepEqual(
    [0, 1, 2].map(k => repStartOffset(it, k, 5)),
    [0, 30, 60],
  )
  const part = card(3, 25, { repsDone: 1 })
  assert.equal(repStartOffset(part, 1, 5), 5) // after the rest
  assert.equal(repStartOffset(part, 2, 5), 35)
  assert.equal(repStartOffset(part, 1, 5, true), 0) // already begun
})

test('the spine finish moves by the rests: the last of three cards ends at 85 + break + 30', () => {
  // Reading 3×25 (5 min rests), a 5 min break, then a 30 min walk: the same sum plan.ts makes
  const reading = card(3, 25),
    walk = { id: 'w', k: 'walk', t: 'Walk', m: 30, w: 'mid', status: 'todo' } as Item
  const end = minutesLeft(reading, restOf(reading, 5)) + 5 + minutesLeft(walk, 5)
  assert.equal(end, 85 + 5 + 30)
})

test('rep rows: up to three a row, the rest share the last row', () => {
  assert.deepEqual(repRows(1), [1])
  assert.deepEqual(repRows(2), [2])
  assert.deepEqual(repRows(3), [3])
  assert.deepEqual(repRows(4), [3, 1])
  assert.deepEqual(repRows(5), [3, 2])
  assert.deepEqual(repRows(6), [3, 3])
  assert.deepEqual(repRows(7), [3, 3, 1])
  assert.deepEqual(repRows(9), [3, 3, 3])
  // every row fills the full width of a 6-column grid
  for (let n = 1; n <= 9; n++) for (const c of repRows(n)) assert.equal((6 / c) * c, 6)
})

test('sizes: small has no reps, a big card with reps cannot shrink until its reps are gone', () => {
  const big = card(3, 25, { w: 'major' })
  assert.ok(resizeBlock(big, 'mid'))
  assert.ok(resizeBlock(big, 'minor'))
  assert.equal(resize(big, 'minor'), 'locked')
  assert.equal(big.w, 'major')
  assert.equal(big.reps, 3) // reps are never dropped by a resize
  // remove the reps (edit sheet: 0 = off), then it can shrink
  const gym = card(3, 25, { w: 'major', k: 'gym' })
  assert.equal(setReps(gym, 0), 'changed')
  assert.equal(resize(gym, 'minor'), 'changed')
  assert.equal(gym.w, 'minor')
  // a small card can't get reps; growing it is always fine
  assert.equal(addRep(gym), 'locked')
  assert.equal(setReps(gym, 2), 'locked')
  assert.equal(resize(gym, 'major'), 'changed')
  assert.equal(addRep(gym), 'changed')
  // medium keeps its reps as before, and can grow to big
  const mid = card(2, 20, { w: 'mid' })
  assert.equal(addRep(mid), 'changed')
  assert.equal(resize(mid, 'minor'), 'locked')
  assert.equal(resize(mid, 'major'), 'changed')
  assert.equal(sizeAllowsReps('minor'), false)
  assert.equal(sizeAllowsReps('mid'), true)
})

test('reps: the last rep can go (back to a plain task), 20 is the most', () => {
  const big = card(1, 25, { w: 'major' })
  assert.equal(canRemoveRep(big), true)
  assert.equal(removeRep(big), 'changed')
  assert.equal(big.reps, 0)
  assert.equal(resize(big, 'minor'), 'changed') // never trapped: no reps, so it can shrink
  // once a rep is ticked, the last rep still to do stays
  const t = card(2, 25, { w: 'major', repsDone: 1 })
  assert.equal(removeRep(t), 'locked')
  // Reading is no exception
  const rd = card(1, 25, { w: 'major', k: 'read' })
  assert.equal(removeRep(rd), 'changed')
  assert.equal(rd.reps, 0)
  // the cap
  const many = card(19, 5, { w: 'major' })
  assert.equal(addRep(many), 'changed')
  assert.equal(many.reps, MAX_REPS)
  assert.equal(addRep(many), 'locked')
  assert.equal(setReps(many, 21), 'locked')
  assert.equal(many.reps, 20)
})

test('for every count and rest: n reps have n − 1 rests, and the last rep ends at the total', () => {
  for (let n = 1; n <= MAX_REPS; n++)
    for (const rs of [0, 2, 5, 10]) {
      const c = card(n, 25)
      assert.equal(totalMinutes(c, rs), n * 25 + (n - 1) * rs)
      assert.equal(minutesLeft(c, rs), totalMinutes(c, rs))
      assert.equal(repStartOffset(c, n - 1, rs) + 25, totalMinutes(c, rs))
    }
})

test('removing every rep leaves a plain task with its length, and no rest counted', () => {
  const c = card(3, 20, { k: 'c', rest: 5 })
  while (canRemoveRep(c)) removeRep(c)
  assert.equal(c.reps, 0)
  assert.equal(c.m, 20)
  assert.equal(totalMinutes(c, restOf(c, 5)), 20)
  assert.equal(minutesLeft(c, restOf(c, 5)), 20)
})

test('changing the rest never changes reps done', () => {
  const c = card(4, 25, { repsDone: 2 })
  c.rest = 10
  assert.equal(c.repsDone, 2)
  assert.equal(minutesLeft(c, restOf(c, 5)), 2 * 25 + 2 * 10)
})
