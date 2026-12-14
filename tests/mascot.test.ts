// The one shared mascot: every pose stays on its grid and keeps the same round, narrow body.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MASCOT_BODY_W,
  MASCOT_BODY_X,
  MASCOT_H,
  MASCOT_SPRITES,
  MASCOT_W,
} from '../src/features/onboarding/mascotArt.ts'

const PALETTE = new Set(['.', 'k', 'm', 'a', 'y', 'e', 's'])

test('the mascot grid is narrower than before (no wider than it is tall + 2)', () => {
  assert.ok(MASCOT_W <= MASCOT_H + 2)
  assert.equal(MASCOT_BODY_W, 10)
})

test('every frame of every mood fits its grid and uses only palette slots', () => {
  for (const [mood, s] of Object.entries(MASCOT_SPRITES)) {
    assert.equal(s.w, MASCOT_W, mood)
    assert.equal(s.h, MASCOT_H, mood)
    for (const f of s.frames)
      for (const l of f) {
        const x = l.x ?? 0,
          y = l.y ?? 0
        assert.ok(x >= 0 && y >= 0, mood + ' layer starts on the grid')
        assert.ok(y + l.art.length <= s.h, mood + ' layer fits in height')
        for (const row of l.art) {
          assert.ok(x + row.length <= s.w, mood + ' layer fits in width')
          for (const ch of row) assert.ok(PALETTE.has(ch), mood + ' uses palette slot ' + ch)
        }
      }
  }
})

test('the body is the same round 10-wide chassis in every frame', () => {
  for (const s of Object.values(MASCOT_SPRITES))
    for (const f of s.frames) {
      const body = f.find(l => l.art.length === 10 && l.art[0] === '..kkkkkk..')
      assert.ok(body, 'frame has the round chassis')
      assert.equal(body!.x, MASCOT_BODY_X)
      for (const row of body!.art) assert.equal(row.length, MASCOT_BODY_W)
    }
})
