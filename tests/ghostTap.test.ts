import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GHOST_MS, isGhost, type Tap } from '../src/core/ghostTap.ts'

const tap = (what: string, at = 0, x = 100, y = 100): Tap => ({ what, at, x, y })

test('the second half of a double tap does not press what came up under it', () => {
  assert.equal(isGhost(null, tap('Done')), false)
  assert.equal(isGhost(tap('Done'), tap('5 min break', 90, 104, 98)), true)
})

test('the same button twice, another place, or a slower tap all count', () => {
  assert.equal(isGhost(tap('+5'), tap('+5', 90)), false)
  assert.equal(isGhost(tap('Done'), tap('5 min break', 90, 160)), false)
  assert.equal(isGhost(tap('Done'), tap('5 min break', GHOST_MS)), false)
})
