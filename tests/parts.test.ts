// Adding and removing a task's parts. Run: node --test tests/parts.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import { EXTRAS } from '../src/core/content.ts'
import { addPart, hasPart, removePart, restoreParts, saveParts } from '../src/core/parts.ts'
import { typeOf } from '../src/core/taskType.ts'

const mk = (p: Partial<Item> = {}): Item => ({
  id: 'a',
  k: 'c',
  t: 'Anki',
  m: 20,
  w: 'mid',
  ic: '',
  status: 'todo',
  ...p,
})

test('a counter goes on and off in one step, and nothing of it stays behind', () => {
  const it = mk()
  assert.equal(addPart(it, 'counter', { goal: 50, unit: 'cards' }), 'changed')
  assert.ok(hasPart(it, 'counter'))
  it.count = 12
  assert.equal(removePart(it, 'counter'), 'changed')
  assert.deepEqual(it, mk())
})

test('sets take the place of a counter, and a small task grows to hold them', () => {
  const it = mk({ w: 'minor', goal: 50, unit: 'cards', count: 3 })
  assert.equal(addPart(it, 'sets'), 'changed')
  assert.equal(it.reps, 2)
  assert.equal(it.w, 'mid')
  assert.ok(hasPart(it, 'sets') && !hasPart(it, 'counter'))
})

test('undo puts back exactly what was there', () => {
  const it = mk({ w: 'minor', goal: 50, unit: 'cards', count: 3, values: { book: 'Example' } }),
    before = JSON.parse(JSON.stringify(it)),
    was = saveParts(it)
  addPart(it, 'sets')
  removePart(it, 'details')
  restoreParts(it, was)
  assert.deepEqual(it, before)
})

test('ticked sets and finished tasks are left alone', () => {
  const it = mk({ reps: 3, repsDone: 1, repLog: [1] })
  assert.equal(removePart(it, 'sets'), 'ticked')
  assert.equal(addPart(it, 'counter'), 'ticked')
  assert.equal(it.reps, 3)
  assert.equal(it.goal, undefined)
  assert.equal(removePart(mk({ goal: 5, status: 'done' }), 'counter'), 'finished')
})

test('Anki has no default 0/50 card counter, stays optional, and preserves saved counter days', () => {
  const anki = EXTRAS.find(x => x.id === 'anki')!
  assert.ok(anki)
  assert.equal(anki.type, undefined)
  assert.equal(anki.goal, undefined)
  assert.equal(anki.unit, undefined)

  // Adding a counter optionally when customising still works
  const fresh = mk({ k: 'anki', t: 'Anki' })
  assert.equal(hasPart(fresh, 'counter'), false)
  assert.equal(addPart(fresh, 'counter', { goal: 50, unit: 'cards' }), 'changed')
  assert.equal(hasPart(fresh, 'counter'), true)
  assert.equal(fresh.goal, 50)

  // Existing saved days that already stored a counter keep working unchanged
  const saved = mk({ k: 'anki', t: 'Anki', type: 'counter', goal: 50, unit: 'cards', count: 12 })
  assert.equal(typeOf(saved), 'counter')
  assert.equal(hasPart(saved, 'counter'), true)
})
