import { test } from 'node:test'
import assert from 'node:assert/strict'
import { treeStep } from '../src/core/treeStep.ts'

const both = { top: true, bottom: true },
  middle = { top: false, bottom: false }

test('Focus and today’s tree are one step apart, and pushing on in one direction never comes round again', () => {
  for (const dy of [-200, 200]) {
    let open = false,
      steps = 0
    for (let i = 0; i < 10; i++) {
      const to = treeStep(open, dy, both)
      if (to) steps++
      if (to) open = to === 'tree'
    }
    assert.equal(steps, dy < 0 ? 1 : 0)
    assert.equal(open, dy < 0)
  }
  assert.equal(treeStep(true, 200, both), 'focus')
})

test('in the middle of the tree a finger only scrolls', () => {
  assert.equal(treeStep(true, 200, middle), null)
  assert.equal(treeStep(true, -200, { top: false, bottom: true }), null)
})
