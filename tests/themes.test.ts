// Tree theme and rarity tier rules (Phase 5 + progression unlocks).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RARITIES,
  RARITY_IDS,
  TREE_STYLES,
  TREE_STYLE_IDS,
  TREE_THEMES,
  TREE_THEME_IDS,
  defaultRarityForSize,
  isRarityId,
  rarityDef,
  rarityOf,
  treeStyleId,
  treeThemeId,
} from '../src/core/themes.ts'

test('default, organic and mechanical structural styles exist with unlock levels and safe fallback to default', () => {
  assert.deepEqual(TREE_STYLE_IDS, ['default', 'organic', 'mechanical'])
  assert.equal(TREE_STYLES.length, 3)
  assert.equal(treeStyleId('default'), 'default')
  assert.equal(treeStyleId('mechanical'), 'mechanical')
  assert.equal(treeStyleId('organic'), 'organic')
  assert.equal(treeStyleId('bogus'), 'default')
  assert.equal(treeStyleId(undefined), 'default')

  const styleById = new Map(TREE_STYLES.map(s => [s.id, s]))
  assert.equal(styleById.get('default')?.unlockLevel, 1)
  assert.equal(styleById.get('organic')?.unlockLevel, 3)
  assert.equal(styleById.get('mechanical')?.unlockLevel, 5)
})

test('ten original tree themes exist with progression unlock levels and safe fallback to terminal', () => {
  assert.deepEqual(TREE_THEME_IDS, [
    'terminal',
    'oak',
    'sakura',
    'glitch',
    'cedar',
    'signal',
    'nightfall',
    'solaris',
    'biolum',
    'obsidian',
  ])
  assert.equal(TREE_THEMES.length, 10)
  assert.equal(treeThemeId('oak'), 'oak')
  assert.equal(treeThemeId('sakura'), 'sakura')
  assert.equal(treeThemeId('glitch'), 'glitch')
  assert.equal(treeThemeId('cedar'), 'cedar')
  assert.equal(treeThemeId('nightfall'), 'nightfall')
  assert.equal(treeThemeId('solaris'), 'solaris')
  assert.equal(treeThemeId('biolum'), 'biolum')
  assert.equal(treeThemeId('obsidian'), 'obsidian')
  assert.equal(treeThemeId('unknown'), 'terminal')
  assert.equal(treeThemeId(undefined), 'terminal')

  const byId = new Map(TREE_THEMES.map(t => [t.id, t]))
  assert.equal(byId.get('terminal')?.unlockLevel, 1)
  assert.equal(byId.get('oak')?.unlockLevel, 2)
  assert.equal(byId.get('cedar')?.unlockLevel, 2)
  assert.equal(byId.get('signal')?.unlockLevel, 3)
  assert.equal(byId.get('nightfall')?.unlockLevel, 4)
  assert.equal(byId.get('sakura')?.unlockLevel, 5)
  assert.equal(byId.get('solaris')?.unlockLevel, 6)
  assert.equal(byId.get('glitch')?.unlockLevel, 7)
  assert.equal(byId.get('biolum')?.unlockLevel, 8)
  assert.equal(byId.get('obsidian')?.unlockLevel, 10)
})

test('four original rarity tiers exist with unique colours and names', () => {
  assert.deepEqual(RARITY_IDS, ['routine', 'steady', 'keystone', 'anchor'])
  assert.equal(new Set(RARITIES.map(r => r.color)).size, 4)
  assert.equal(isRarityId('anchor'), true)
  assert.equal(isRarityId('legendary'), false)
  assert.equal(rarityDef('anchor').name, 'Anchor')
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
