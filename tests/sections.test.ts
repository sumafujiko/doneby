// Section goal computation (src/core/sections.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { computeSections } from '../src/core/sections.ts'
import type { Item } from '../src/core/types.ts'

const MIN = 60_000
const T0 = Date.UTC(2026, 0, 1, 9, 0, 0)

const item = (id: string, m: number, extra: Partial<Item> = {}): Item =>
  ({ id, k: 'c', t: id, m, w: 'mid', ic: '', status: 'todo', ...extra }) as Item

const durOf = (it: Item) => it.m

test('returns empty array when no items have a group', () => {
  const items = [item('a', 15), item('b', 30)]
  const proj = { a: T0, b: T0 + 20 * MIN }
  assert.deepEqual(computeSections(items, proj, durOf), [])
})

test('ignores empty and whitespace-only group labels', () => {
  const items = [item('a', 10, { group: '' }), item('b', 10, { group: '   ' })]
  assert.deepEqual(computeSections(items, { a: T0, b: T0 + 15 * MIN }, durOf), [])
})

test('groups a single contiguous section and computes doneByMs from last remaining leaf', () => {
  const items = [
    item('a', 15, { group: 'Morning routine' }),
    item('b', 20, { group: 'Morning routine' }),
    item('c', 30, { group: 'Morning routine' }),
  ]
  const proj = { a: T0, b: T0 + 20 * MIN, c: T0 + 45 * MIN }
  const res = computeSections(items, proj, durOf)
  assert.equal(res.length, 1)
  assert.deepEqual(res[0], {
    name: 'Morning routine',
    firstId: 'a',
    lastId: 'c',
    count: 3,
    doneCount: 0,
    doneByMs: T0 + 75 * MIN,
    allDone: false,
  })
})

test('handles multiple sections separated by ungrouped items', () => {
  const items = [
    item('m1', 10, { group: 'Morning' }),
    item('m2', 15, { group: 'Morning' }),
    item('solo', 20),
    item('w1', 45, { group: 'Focus block' }),
    item('w2', 30, { group: 'Focus block' }),
  ]
  const proj = {
    m1: T0,
    m2: T0 + 15 * MIN,
    solo: T0 + 35 * MIN,
    w1: T0 + 60 * MIN,
    w2: T0 + 110 * MIN,
  }
  const res = computeSections(items, proj, durOf)
  assert.equal(res.length, 2)
  assert.equal(res[0].name, 'Morning')
  assert.equal(res[0].firstId, 'm1')
  assert.equal(res[0].lastId, 'm2')
  assert.equal(res[0].doneByMs, T0 + 30 * MIN)
  assert.equal(res[1].name, 'Focus block')
  assert.equal(res[1].firstId, 'w1')
  assert.equal(res[1].lastId, 'w2')
  assert.equal(res[1].doneByMs, T0 + 140 * MIN)
})

test('gives two separate runs of the same group name their own milestones', () => {
  const items = [
    item('f1', 25, { group: 'Focus' }),
    item('brk', 15),
    item('f2', 30, { group: 'Focus' }),
    item('f3', 20, { group: 'Focus' }),
  ]
  const proj = {
    f1: T0,
    brk: T0 + 30 * MIN,
    f2: T0 + 50 * MIN,
    f3: T0 + 85 * MIN,
  }
  const res = computeSections(items, proj, durOf)
  assert.equal(res.length, 2)
  assert.deepEqual(res[0], {
    name: 'Focus',
    firstId: 'f1',
    lastId: 'f1',
    count: 1,
    doneCount: 0,
    doneByMs: T0 + 25 * MIN,
    allDone: false,
  })
  assert.deepEqual(res[1], {
    name: 'Focus',
    firstId: 'f2',
    lastId: 'f3',
    count: 2,
    doneCount: 0,
    doneByMs: T0 + 105 * MIN,
    allDone: false,
  })
})

test('skips dropped items without breaking a contiguous section or counting them', () => {
  const items = [
    item('a', 15, { group: 'Work' }),
    item('d1', 10, { status: 'dropped' }),
    item('d2', 10, { group: 'Other', status: 'dropped' }),
    item('b', 25, { group: 'Work' }),
    item('d3', 10, { group: 'Work', status: 'dropped' }),
  ]
  const proj = { a: T0, b: T0 + 20 * MIN }
  const res = computeSections(items, proj, durOf)
  assert.equal(res.length, 1)
  assert.deepEqual(res[0], {
    name: 'Work',
    firstId: 'a',
    lastId: 'b',
    count: 2,
    doneCount: 0,
    doneByMs: T0 + 45 * MIN,
    allDone: false,
  })
})

test('uses latest doneAt when allDone is true', () => {
  const items = [
    item('a', 10, { group: 'Morning', status: 'done', doneAt: T0 + 12 * MIN }),
    item('b', 20, { group: 'Morning', status: 'done', doneAt: T0 + 35 * MIN }),
    item('c', 15, { group: 'Morning', status: 'done', doneAt: T0 + 25 * MIN }),
  ]
  const res = computeSections(items, {}, durOf)
  assert.equal(res.length, 1)
  assert.deepEqual(res[0], {
    name: 'Morning',
    firstId: 'a',
    lastId: 'c',
    count: 3,
    doneCount: 3,
    doneByMs: T0 + 35 * MIN,
    allDone: true,
  })
})

test('returns null doneByMs when allDone has no doneAt timestamps', () => {
  const items = [item('a', 10, { group: 'Morning', status: 'done' })]
  const res = computeSections(items, {}, durOf)
  assert.equal(res.length, 1)
  assert.equal(res[0].allDone, true)
  assert.equal(res[0].doneByMs, null)
})

test('uses last remaining todo leaf when later leaf in section was ticked early', () => {
  const items = [
    item('a', 20, { group: 'Evening', status: 'todo' }),
    item('b', 15, { group: 'Evening', status: 'done', doneAt: T0 + 5 * MIN }),
  ]
  const proj = { a: T0 + 60 * MIN }
  const res = computeSections(items, proj, durOf)
  assert.equal(res.length, 1)
  assert.deepEqual(res[0], {
    name: 'Evening',
    firstId: 'a',
    lastId: 'b',
    count: 2,
    doneCount: 1,
    doneByMs: T0 + 80 * MIN,
    allDone: false,
  })
})

test('respects custom durOf function (e.g. multi-rep cards with rests)', () => {
  const items = [item('r', 25, { group: 'Study', reps: 3, repsDone: 1 })]
  const customDur = (it: Item) => (it.reps ? (it.reps - (it.repsDone || 0)) * it.m + 5 : it.m)
  const res = computeSections(items, { r: T0 }, customDur)
  assert.equal(res[0].doneByMs, T0 + 55 * MIN)
})

test('trims whitespace around group names so matching names stay in one run', () => {
  const items = [item('a', 10, { group: '  Wind-down ' }), item('b', 15, { group: 'Wind-down' })]
  const res = computeSections(items, { a: T0, b: T0 + 15 * MIN }, durOf)
  assert.equal(res.length, 1)
  assert.equal(res[0].name, 'Wind-down')
  assert.equal(res[0].count, 2)
})
