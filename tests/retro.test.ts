import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyRetro, retroStart } from '../src/core/retro.ts'
import { rarityOf } from '../src/core/themes.ts'
import type { Item } from '../src/core/types.ts'

const MIN = 6e4
const done = (over: Partial<Item> = {}): Item => ({
  id: 'a',
  k: 'c',
  t: 'Gym',
  m: 60,
  w: 'mid',
  ic: '',
  status: 'done',
  startAt: 1000 * MIN,
  doneAt: 1060 * MIN,
  ...over,
})

test('retro: a new length keeps the start and moves the end', () => {
  const it = applyRetro(done(), { m: 45 })
  assert.equal(it.startAt, 1000 * MIN)
  assert.equal(it.doneAt, 1045 * MIN)
  assert.equal(it.m, 45)
})

test('retro: a new start keeps the length and moves the end', () => {
  const it = applyRetro(done(), { start: 900 * MIN })
  assert.equal(it.doneAt, 960 * MIN)
  assert.equal(it.m, 60)
})

test('retro: a new end keeps the start and changes the length', () => {
  const it = applyRetro(done(), { end: 1090 * MIN })
  assert.equal(it.m, 90)
  assert.equal(it.startAt, 1000 * MIN)
})

test('retro: an end before the start never leaves doneAt before startAt', () => {
  const it = applyRetro(done(), { end: 990 * MIN })
  assert.ok(it.doneAt! >= it.startAt!)
  assert.ok(it.m >= 1)
})

test('retro: a done leaf with no recorded start is worked out from its end', () => {
  assert.equal(retroStart({ m: 30, doneAt: 600 * MIN, startAt: null }), 570 * MIN)
})

test('rarityOf: the leaf choice wins over the module and the size', () => {
  assert.equal(rarityOf('minor', 'keystone', 'anchor'), 'anchor')
  assert.equal(rarityOf('minor', 'keystone'), 'keystone')
  assert.equal(rarityOf('minor', undefined, 'nonsense'), 'routine')
})
