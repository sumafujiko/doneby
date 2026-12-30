// Unit tests for the three original pixel companions (Koma, Tomo, Pip).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COMPANIONS,
  DEFAULT_COMPANION,
  companionById,
  companionSVG,
  effectiveCompanionId,
  isCompanionUnlocked,
  type CompanionMood,
} from '../src/core/companions.ts'

test('exactly three original companions exist with unique ids and valid unlock levels', () => {
  assert.equal(COMPANIONS.length, 3)
  assert.deepEqual(
    COMPANIONS.map(c => c.id),
    ['koma', 'tomo', 'pip'],
  )
  assert.equal(DEFAULT_COMPANION, 'koma')
  for (const c of COMPANIONS) {
    assert.equal(companionById(c.id), c)
    assert.ok(c.name.trim().length > 0)
    assert.ok(c.blurb.trim().length > 0)
    assert.ok(c.unlockLevel >= 1)
  }
  assert.equal(companionById('rooster'), undefined)
  assert.equal(companionById(undefined), undefined)
})

test('companion unlock gating and fallback work cleanly without resetting starter access', () => {
  assert.equal(isCompanionUnlocked('koma', 1, false), true)
  assert.equal(isCompanionUnlocked('tomo', 2, false), false)
  assert.equal(isCompanionUnlocked('tomo', 3, false), true)
  assert.equal(isCompanionUnlocked('pip', 5, false), false)
  assert.equal(isCompanionUnlocked('pip', 6, false), true)
  assert.equal(isCompanionUnlocked('pip', 1, true), true)
  assert.equal(isCompanionUnlocked('unknown', 50, true), false)

  // Unknown, unset, or locked selections fall back cleanly to Lv 1 starter Koma
  assert.equal(effectiveCompanionId(undefined, 1, false), 'koma')
  assert.equal(effectiveCompanionId('rooster', 10, false), 'koma')
  assert.equal(effectiveCompanionId('tomo', 2, false), 'koma')
  assert.equal(effectiveCompanionId('tomo', 3, false), 'tomo')
  assert.equal(effectiveCompanionId('pip', 1, true), 'pip')
})

test('companionSVG outputs crisp square-pixel 16x16 SVGs for every companion and mood', () => {
  const moods: CompanionMood[] = ['idle', 'focus', 'rest', 'done']
  for (const c of COMPANIONS) {
    const svgs = new Set<string>()
    for (const mood of moods) {
      const svg = companionSVG(c.id, mood)
      assert.ok(svg.startsWith('<svg '), `${c.id}/${mood} should start with <svg`)
      assert.ok(svg.includes('viewBox="0 0 16 16"'), `${c.id}/${mood} should use 16x16 grid`)
      assert.ok(svg.includes('shape-rendering="crispEdges"'), `${c.id}/${mood} should use crispEdges`)
      assert.ok(svg.includes('<rect '), `${c.id}/${mood} should draw pixel rects`)
      svgs.add(svg)
    }
    // Each mood renders a distinct pose
    assert.equal(svgs.size, moods.length, `${c.id} should have distinct poses per mood`)
  }
})
