// Coffee module and legacy Day.coffee compatibility tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Day } from '../src/core/types.ts'
import { COFFEE_FIELDS, coffeeValuesFromCups, isCoffeeItem, syncCoffeeLeaf } from '../src/core/coffee.ts'

test('coffee module fields include cups count, where, drink and spend', () => {
  assert.deepEqual(
    COFFEE_FIELDS.map(f => f.key),
    ['cups', 'where', 'drink', 'spend'],
  )
  assert.equal(COFFEE_FIELDS[0].type, 'number')
  assert.equal(COFFEE_FIELDS[0].unit, 'cups')
})

test('isCoffeeItem recognises both built-in extra cards and coffee-keyed module cards', () => {
  assert.equal(
    isCoffeeItem({ id: '1', k: 'c', t: 'Coffee', m: 15, w: 'minor', ic: '☕', status: 'todo' }),
    true,
  )
  assert.equal(
    isCoffeeItem({ id: '2', k: 'coffee', t: 'Morning brew', m: 15, w: 'minor', ic: '☕', status: 'todo' }),
    true,
  )
  assert.equal(
    isCoffeeItem({ id: '3', k: 'walk', t: 'Morning walk', m: 30, w: 'mid', ic: '🚶', status: 'todo' }),
    false,
  )
})

test('coffeeValuesFromCups summarises legacy Day.coffee cups without losing detail', () => {
  assert.equal(coffeeValuesFromCups([]), undefined)
  assert.deepEqual(coffeeValuesFromCups([{ t: 1, w: 'Home', dr: 'Home coffee', p: 0 }]), {
    cups: 1,
    where: 'Home',
  })
  assert.deepEqual(
    coffeeValuesFromCups([
      { t: 1, w: 'Home', p: 0 },
      { t: 2, w: 'Roastery', dr: 'Flat white', p: 3.8 },
      { t: 3, w: 'Roastery', dr: 'Espresso', p: 2.5 },
    ]),
    {
      cups: 3,
      where: 'Home, Roastery',
      spend: 6.3,
    },
  )
})

test('syncCoffeeLeaf keeps legacy Day.coffee intact and populates an existing coffee leaf', () => {
  const day: Day = {
    date: '2026-12-13',
    items: [
      { id: 'c1', k: 'c', t: 'Coffee', m: 15, w: 'minor', ic: '☕', status: 'todo' },
      { id: 'w1', k: 'walk', t: 'Morning walk', m: 30, w: 'mid', ic: '🚶', status: 'todo' },
    ],
    coffee: [
      { t: 1000, w: 'Home', p: 0 },
      { t: 2000, w: 'Corner', dr: 'Latte', p: 4.2 },
    ],
  }
  assert.equal(syncCoffeeLeaf(day, false), true)
  assert.equal(day.coffee.length, 2)
  assert.deepEqual(day.items[0].values, { cups: 2, where: 'Home, Corner', spend: 4.2 })
})

test('syncCoffeeLeaf does not overwrite manual cups when force=false and never injects unasked leaves', () => {
  const dayWithManual: Day = {
    date: '2026-12-13',
    items: [
      { id: 'c1', k: 'c', t: 'Coffee', m: 15, w: 'minor', ic: '☕', status: 'todo', values: { cups: 4 } },
    ],
    coffee: [{ t: 1000, w: 'Home', p: 0 }],
  }
  assert.equal(syncCoffeeLeaf(dayWithManual, false), false)
  assert.equal(dayWithManual.items[0].values?.cups, 4)

  const dayWithoutLeaf: Day = {
    date: '2026-12-13',
    items: [{ id: 'w1', k: 'walk', t: 'Morning walk', m: 30, w: 'mid', ic: '🚶', status: 'todo' }],
    coffee: [{ t: 1000, w: 'Home', p: 0 }],
  }
  assert.equal(syncCoffeeLeaf(dayWithoutLeaf, false), false)
  assert.equal(dayWithoutLeaf.items.length, 1)
  assert.equal(dayWithoutLeaf.coffee.length, 1)
})

test('syncCoffeeLeaf with force updates and clears synced values when legacy cups change', () => {
  const day: Day = {
    date: '2026-12-13',
    items: [{ id: 'c1', k: 'coffee', t: 'Coffee', m: 15, w: 'minor', ic: '☕', status: 'todo' }],
    coffee: [{ t: 1000, w: 'Home', p: 0 }],
  }
  assert.equal(syncCoffeeLeaf(day, true), true)
  assert.deepEqual(day.items[0].values, { cups: 1, where: 'Home' })
  day.coffee = []
  assert.equal(syncCoffeeLeaf(day, true), true)
  assert.equal(day.items[0].values, undefined)
})
