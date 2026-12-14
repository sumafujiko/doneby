// Unit tests for Per-Theme Unlockable Sprite Registry & 22x16 ASCII Pixel Art definitions.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  SPRITES,
  defaultSpriteFor,
  effectiveSpriteId,
  isSpriteUnlocked,
  spriteById,
  spritesForSlot,
} from '../src/core/sprites.ts'
import { FINISH, SPRITE_ART, WAKE, getSpriteArt } from '../src/features/spine/sprites.ts'

const VALID_PALETTE = new Set(['.', 'k', 'm', 'a', 'y', 'o', 'p', 'e', 's'])

test('all 11 starter and per-theme unlockable sprites exist with unique ids and valid metadata', () => {
  assert.equal(SPRITES.length, 11)
  const ids = SPRITES.map(s => s.id)
  assert.equal(new Set(ids).size, 11)

  assert.deepEqual(
    spritesForSlot('wake').map(s => [s.id, s.theme, s.unlockLevel]),
    [
      ['rooster', 'terminal', 1],
      ['beacon', 'default', 2],
      ['songbird', 'organic', 3],
      ['gauge', 'mechanical', 5],
      ['sakura-gust', 'sakura', 5],
    ],
  )
  assert.deepEqual(
    spritesForSlot('finish').map(s => [s.id, s.theme, s.unlockLevel]),
    [
      ['moon', 'terminal', 1],
      ['satellite', 'default', 2],
      ['firefly', 'organic', 4],
      ['fan', 'mechanical', 6],
      ['jellyfish', 'biolum', 8],
      ['ember-core', 'obsidian', 10],
    ],
  )

  for (const s of SPRITES) {
    assert.equal(spriteById(s.id), s)
    assert.equal(s.animated, true)
    assert.ok(s.name.length > 0)
    assert.ok(s.blurb.length > 0)
  }
  assert.equal(spriteById('missing'), undefined)
  assert.equal(defaultSpriteFor('wake'), 'rooster')
  assert.equal(defaultSpriteFor('finish'), 'moon')
})

test('sprite unlock gating and effectiveSpriteId fallback work cleanly', () => {
  // Starters always unlocked
  assert.equal(isSpriteUnlocked('rooster', 1, false), true)
  assert.equal(isSpriteUnlocked('moon', 1, false), true)

  // Unknown sprite is never unlocked
  assert.equal(isSpriteUnlocked('unknown-sprite', 99, true), false)

  // Level-gated sprites
  assert.equal(isSpriteUnlocked('beacon', 1, false), false)
  assert.equal(isSpriteUnlocked('beacon', 2, false), true)
  assert.equal(isSpriteUnlocked('beacon', 1, true), true)

  assert.equal(isSpriteUnlocked('ember-core', 9, false), false)
  assert.equal(isSpriteUnlocked('ember-core', 10, false), true)
  assert.equal(isSpriteUnlocked('ember-core', 1, true), true)

  // effectiveSpriteId falls back on missing, unknown, wrong slot, or locked
  assert.equal(effectiveSpriteId('wake', undefined, 1), 'rooster')
  assert.equal(effectiveSpriteId('finish', undefined, 1), 'moon')
  assert.equal(effectiveSpriteId('wake', 'bogus', 10), 'rooster')
  assert.equal(effectiveSpriteId('wake', 'moon', 10), 'rooster') // wrong slot
  assert.equal(effectiveSpriteId('finish', 'rooster', 10), 'moon') // wrong slot
  assert.equal(effectiveSpriteId('wake', 'gauge', 4, false), 'rooster') // locked
  assert.equal(effectiveSpriteId('wake', 'gauge', 5, false), 'gauge') // unlocked
  assert.equal(effectiveSpriteId('wake', 'gauge', 1, true), 'gauge') // unlockAll
  assert.equal(effectiveSpriteId('finish', 'jellyfish', 7, false), 'moon') // locked
  assert.equal(effectiveSpriteId('finish', 'jellyfish', 8, false), 'jellyfish') // unlocked
  assert.equal(effectiveSpriteId('finish', 'ember-core', 1, true), 'ember-core') // unlockAll
})

test('all 11 sprites have valid 22x16 multi-frame pixel art using only supported palette slots', () => {
  assert.equal(SPRITE_ART.rooster, WAKE)
  assert.equal(SPRITE_ART.moon, FINISH)
  assert.equal(Object.keys(SPRITE_ART).length, 11)

  for (const def of SPRITES) {
    const art = SPRITE_ART[def.id]
    assert.ok(art, `Missing SPRITE_ART for ${def.id}`)
    assert.equal(art.w, 22, `${def.id} width should be 22`)
    assert.equal(art.h, 16, `${def.id} height should be 16`)
    assert.ok(art.ms >= 60 && art.ms <= 300, `${def.id} ms should be reasonable`)
    assert.ok(art.frames.length >= 4, `${def.id} should have multi-frame animation`)

    for (let fi = 0; fi < art.frames.length; fi++) {
      const frame = art.frames[fi]
      assert.ok(frame.length > 0, `${def.id} frame ${fi} should not be empty`)
      let hasInk = false
      for (const layer of frame) {
        for (const row of layer.art) {
          for (const ch of row) {
            assert.ok(VALID_PALETTE.has(ch), `${def.id} frame ${fi} has unknown palette char "${ch}"`)
            if (ch !== '.') hasInk = true
          }
        }
      }
      assert.ok(hasInk, `${def.id} frame ${fi} should draw at least one pixel`)
    }
  }

  assert.equal(getSpriteArt('beacon', 'wake'), SPRITE_ART.beacon)
  assert.equal(getSpriteArt('missing', 'wake'), WAKE)
  assert.equal(getSpriteArt('missing', 'finish'), FINISH)
})
