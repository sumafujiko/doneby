// Break & recovery node rules (Phase 8).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  BREAK_IDS,
  BREAK_KINDS,
  breakChipLabel,
  breakDef,
  effectiveBreakMinutes,
  isBreakSnipped,
  setBreakNode,
  snipBreak,
} from '../src/core/breaks.ts'

const mk = (p: Partial<Item> = {}): Item => ({
  id: 'w1',
  k: 'walk',
  t: 'Morning walk',
  m: 30,
  w: 'mid',
  ic: '🚶',
  status: 'todo',
  ...p,
})

test('five break/recovery kinds exist with pixel SVG icons and safe fallback', () => {
  assert.deepEqual(BREAK_IDS, ['break', 'stretch', 'water', 'air', 'eyes'])
  assert.ok(BREAK_KINDS.every(b => b.icon.includes('<svg') && b.icon.includes('crispEdges')))
  assert.equal(breakDef('stretch').name, 'Stretch')
  assert.equal(breakDef('unknown').id, 'break')
})

test('snipBreak removes a break cleanly and sets it to 0 minutes', () => {
  const it = mk({ gb: 10, gbt: 'water' })
  assert.equal(effectiveBreakMinutes(it, 5), 10)
  assert.equal(isBreakSnipped(it, 5), false)
  snipBreak(it)
  assert.equal(it.gb, 0)
  assert.equal(it.gbt, undefined)
  assert.equal(isBreakSnipped(it, 5), true)
  assert.equal(breakChipLabel(it, 5), 'no break')
})

test('setBreakNode updates length and recovery type, and clears gb when matching day default', () => {
  const it = mk({ gb: 0 })
  setBreakNode(it, 5, 5, 'stretch')
  assert.equal(it.gb, undefined)
  assert.equal(it.gbt, 'stretch')
  assert.equal(breakChipLabel(it, 5), '5m · stretch')

  setBreakNode(it, 10, 5, 'break')
  assert.equal(it.gb, 10)
  assert.equal(it.gbt, undefined)
  assert.equal(breakChipLabel(it, 5), '10 min')

  setBreakNode(it, 0, 5, 'water')
  assert.equal(it.gb, 0)
  assert.equal(it.gbt, undefined)
})
