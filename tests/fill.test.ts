import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GROW, balance, columnsFor, spans } from '../src/core/fill.ts'

test('every row is full, for any number of things and any number of columns', () => {
  for (let n = 1; n <= 40; n++)
    for (let c = 1; c <= 12; c++) {
      const s = spans(n, Math.min(n, c))
      assert.equal(s.length, n)
      let row = 0
      for (const x of s) {
        row += x
        assert.ok(row <= Math.min(n, c), 'a thing never hangs over the edge')
        if (row === Math.min(n, c)) row = 0
      }
      assert.equal(row, 0, n + ' in ' + c)
    }
})
test('nothing is left over alone when another number of columns avoids it', () => {
  for (const [n, fit] of [
    [7, 6],
    [10, 9],
    [13, 6],
    [13, 12],
    [9, 8],
    [5, 4],
  ]) {
    const c = columnsFor([n], fit)
    assert.ok(n % c !== 1, n + ' things with room for ' + fit + ' stand in ' + c + ' columns')
    assert.ok(c <= fit)
  }
  assert.equal(columnsFor([4], 3), 2)
  assert.equal(columnsFor([6], 4), 3)
  assert.equal(columnsFor([3], 2), 2, 'one wide one under two is better than three rows')
})
test('words on two lines are taken when that saves rows, and not otherwise', () => {
  assert.equal(columnsFor([3], 3, 5), 3)
  assert.equal(columnsFor([3], 1, 3), 3)
  assert.equal(columnsFor([8], 2, 4), 4)
})
test('sections end together, the first one stays first, and nothing is hollow', () => {
  const b = balance([300, 200, 220, 310], 2, 24)
  assert.equal(b.at[0], 0)
  const end = [0, 0]
  ;[300, 200, 220, 310].forEach((h, i) => (end[b.at[i]] += h + 24))
  assert.ok(Math.abs(end[0] - end[1]) <= GROW)
  assert.ok(Math.max(...b.grow) <= GROW)
  b.grow.forEach((g, i) => (end[b.at[i]] += g))
  assert.ok(Math.abs(end[0] - end[1]) < 1)
  // more than one can hide is shared by several
  const c = balance([100, 100, 100, 100, 100, 190], 2, 10)
  assert.ok(Math.max(...c.grow) <= GROW)
})
test('what can’t be evened out goes under both', () => {
  const b = balance([400, 400, 260], 2, 24)
  assert.deepEqual(b.at, [0, 1, -1])
  assert.deepEqual(balance([100], 2, 24).at, [0])
  assert.deepEqual(balance([100, 200, 50], 1, 24).at, [0, 0, 0])
})
