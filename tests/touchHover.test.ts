import { test } from 'node:test'
import assert from 'node:assert/strict'
import { withoutHover } from '../scripts/touch-hover.mjs'

test('what is left of a selector where nothing can hover', () => {
  assert.equal(withoutHover('.a:focus-visible'), '.a:focus-visible')
  assert.equal(withoutHover('.a:hover'), null)
  assert.equal(withoutHover('.a:is(:hover, :focus-visible)'), '.a:is(:focus-visible)')
  assert.equal(withoutHover('.a:is(:focus-visible, :hover) b'), '.a:is(:focus-visible) b')
  assert.equal(
    withoutHover('.a:not(:hover) b'),
    '.a:not(:hover) b',
    'not hovering is always true for a finger',
  )
})
