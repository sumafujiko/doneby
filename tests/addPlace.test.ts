import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addAtEnd, roomBefore } from '../src/core/addPlace.ts'
import type { Item } from '../src/core/types.ts'

const it = (id: string, x: Partial<Item> = {}) =>
  ({ id, k: 'c', t: id, m: 30, w: 'mid', ic: '', status: 'todo', ...x }) as Item
const free = { prio: 'routine' } as const
const after = (items: Item[], add: Item[], running?: string) => {
  const d = { items }
  addAtEnd(d, add, running)
  return d.items.map(i => i.id).join(' ')
}

test('a new must-do goes before the optional tasks that close the day', () => {
  assert.equal(after([it('a'), it('game', free)], [it('new')]), 'a new game')
  assert.equal(after([it('a'), it('game', free), it('film', free)], [it('x'), it('y')]), 'a x y game film')
})

test('an optional one in the middle stays where it is, and a new optional one goes last', () => {
  assert.equal(after([it('walk', free), it('a')], [it('new')]), 'walk a new')
  assert.equal(after([it('a'), it('game', free)], [it('new', free)]), 'a game new')
})

test('what is under way stays first, with what is inside it', () => {
  const game = it('game', free)
  assert.equal(after([game, it('music', { parent: 'game' })], [it('new')], 'game'), 'game music new')
  assert.equal(after([it('game', { ...free, startAt: 1 }), it('film', free)], [it('new')]), 'game new film')
})

test('finished and empty days take it at the end', () => {
  assert.equal(after([it('a', { status: 'done' })], [it('new')]), 'a new')
  assert.equal(after([], [it('new')]), 'new')
})

test('what fits before a fixed time goes there, and only then', () => {
  const H = 3_600_000,
    now = 9.5 * H,
    o = { now, gap: 5, mins: (t: Item) => t.m },
    lunch = it('lunch', { at: 12 * H })
  assert.equal(roomBefore({ items: [lunch] }, it('bank'), o), 0)
  assert.equal(roomBefore({ items: [it('a'), lunch] }, it('bank'), o), 1)
  // no room any more: after it
  assert.equal(roomBefore({ items: [it('a', { m: 120 }), lunch] }, it('bank'), o), -1)
  assert.equal(roomBefore({ items: [lunch] }, it('long', { m: 180 }), o), -1)
  // between two fixed times
  const dentist = it('dentist', { m: 45, at: 15 * H })
  assert.equal(roomBefore({ items: [it('b', { m: 130 }), lunch, dentist] }, it('bank'), o), 2)
  // it runs already, or the new one has a time of its own
  assert.equal(roomBefore({ items: [lunch] }, it('bank'), { ...o, running: 'lunch' }), -1)
  assert.equal(roomBefore({ items: [lunch] }, it('tea', { at: 10 * H }), o), -1)
})
