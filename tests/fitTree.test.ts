// Today's tree on one screen (src/core/fitTree.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitTree } from '../src/core/fitTree.ts'

const m = (n: number) => n * 60_000
const row = (t0: number, t1: number) => ({ t0: m(t0), t1: m(t1), low: 24 })

test('a day fits the height, to scale', () => {
  const f = fitTree([row(0, 60), row(60, 180), row(240, 300)], m(300), 600)
  assert.ok(f.total <= 601)
  assert.ok(Math.abs(f.y[1].h / f.y[0].h - 2) < 0.01)
  assert.ok(f.y[2].top - (f.y[1].top + f.y[1].h) > f.y[0].h * 0.9)
  assert.ok(Math.abs(f.at(m(120)) - (f.y[1].top + f.y[1].h / 2)) < 0.01)
})

test('short tasks stay readable and nothing overlaps', () => {
  const f = fitTree([row(0, 2), row(2, 4), row(4, 400)], m(400), 400)
  assert.equal(f.y[0].h, 24)
  for (let i = 1; i < 3; i++) assert.ok(f.y[i].top >= f.y[i - 1].top + f.y[i - 1].h)
})

test('too many tasks: it grows instead of squashing them; an empty day is no crash', () => {
  const f = fitTree(
    Array.from({ length: 40 }, (_, i) => row(i * 10, i * 10 + 10)),
    m(400),
    500,
  )
  assert.ok(f.total >= 40 * 24)
  assert.equal(fitTree([], 0, 500).total, 500)
})
