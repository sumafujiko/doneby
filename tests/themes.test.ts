// The four task colours.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RARITIES,
  RARITY_IDS,
  defaultRarityForSize,
  isRarityId,
  rarityDef,
  rarityOf,
} from '../src/core/themes.ts'

test('four original rarity tiers exist with unique colours and names', () => {
  assert.deepEqual(RARITY_IDS, ['routine', 'steady', 'keystone', 'anchor'])
  assert.equal(new Set(RARITIES.map(r => r.color)).size, 4)
  assert.equal(isRarityId('anchor'), true)
  assert.equal(isRarityId('legendary'), false)
  assert.deepEqual(
    RARITIES.map(r => r.name),
    ['Free or optional', 'Must-do', 'Important', 'Main thing today'],
  )
})

test('rarity defaults by leaf size and respects valid per-module overrides', () => {
  assert.equal(defaultRarityForSize('minor'), 'routine')
  assert.equal(defaultRarityForSize('mid'), 'steady')
  assert.equal(defaultRarityForSize('major'), 'keystone')
  assert.equal(defaultRarityForSize('xl'), 'anchor')
  assert.equal(defaultRarityForSize(undefined), 'steady')

  // per-module override wins over size
  assert.equal(rarityOf('minor', 'anchor'), 'anchor')
  assert.equal(rarityOf('mid', 'keystone'), 'keystone')
  // invalid or absent override falls back to size
  assert.equal(rarityOf('major', undefined), 'keystone')
  assert.equal(rarityOf('minor', 'bogus'), 'routine')
})
