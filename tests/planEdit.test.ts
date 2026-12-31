// The steps of the editable tree: snip, put back, reorder, length, undo. Nothing touches the day itself.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day, Item } from '../src/core/types'

const load = <T>(p: string) => import(p) as Promise<T>
const E = await load<typeof import('../src/core/planEdit')>('../src/core/planEdit.ts')
const it = (id: string, o: object = {}) =>
  ({ id, t: id, k: 'c', m: 30, status: 'todo', ...o }) as unknown as Item
const day = (items: Item[]) => ({ date: '2026-01-05', items, coffee: [], brief: {} }) as unknown as Day
const ids = (d: Day) =>
  d.items
    .filter(i => i.status !== 'dropped')
    .map(i => i.id)
    .join(' ')

test('snip takes a task off with what is inside it, and undo brings both back', () => {
  const base = day([it('a'), it('w'), it('p', { parent: 'w' }), it('b')]),
    e = E.planEdit(base)
  assert.equal(
    E.step(e, d => E.snip(d, 'w', 1)),
    true,
  )
  assert.equal(ids(e.day), 'a b')
  assert.equal(ids(e.base), 'a w p b')
  E.stepBack(e)
  assert.equal(ids(e.day), 'a w p b')
  assert.equal(E.stepBack(e), false)
})
test('what a new plan left out can be put back where it stood', () => {
  const base = day([it('a'), it('w'), it('p', { parent: 'w' }), it('b')]),
    e = E.planEdit(base, day([it('b'), it('n')]))
  E.step(e, d => E.putBack(d, e.base, 'w'))
  assert.equal(ids(e.day), 'w p b n')
  assert.equal(e.day.items[1].parent, 'w')
})
test('reorder goes only among what is still to do; finished and inner tasks keep their places', () => {
  const e = E.planEdit(
    day([it('x', { status: 'done' }), it('a'), it('p', { parent: 'a' }), it('b'), it('c')]),
  )
  E.step(e, d => E.moveTo(d, 'c', 0))
  assert.equal(ids(e.day), 'x c p a b')
  assert.equal(
    E.step(e, d => E.moveTo(d, 'x', 2)),
    false,
  )
  assert.equal(
    E.step(e, d => E.moveTo(d, 'b', 99)),
    false,
  )
})
test('length moves along the fives, within its limits', () => {
  const e = E.planEdit(day([it('a', { m: 33 }), it('f', { kind: 'fill' })]))
  E.step(e, d => E.lengthen(d, 'a', 1))
  assert.equal(e.day.items[0].m, 35)
  E.step(e, d => E.setLength(d, 'a', 2))
  assert.equal(e.day.items[0].m, 5)
  assert.equal(
    E.step(e, d => E.lengthen(d, 'f', 1)),
    false,
  )
})
test('a day that is over: done after all, without a made-up time', () => {
  const e = E.planEdit(day([it('a')]))
  E.step(e, d => E.wasDone(d, 'a', true))
  assert.deepEqual(
    [e.day.items[0].status, e.day.items[0].early, e.day.items[0].doneAt],
    ['done', true, undefined],
  )
  E.step(e, d => E.wasDone(d, 'a', false))
  assert.equal(e.day.items[0].status, 'todo')
})
