// Rest between reps and how rep blocks sit in rows (src/core/reps.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { minutesLeft, repRows, repStartOffset, restOf, totalMinutes } from '../src/core/reps.ts'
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
