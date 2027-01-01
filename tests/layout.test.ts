// What the page promises about its layout, read from the styles. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = (f: string) => readFileSync('src/' + f, 'utf8').replace(/\r\n/g, '\n')

test('the room for the scrollbar is the same on every tab', () => {
  assert.match(css('styles/base.css'), /\n {2}html \{[^}]*scrollbar-gutter: stable/)
  assert.doesNotMatch(css('features/inventory/inventory.css'), /html[^{]*\{[^}]*scrollbar-gutter/)
})
test('a message with two buttons stays one row, so it never reaches up to + Add', () => {
  const two = css('features/now/play.css').match(/\.snipToast:has\(\.more\)[^{]*\{[^}]*\}/g) || []
  assert.ok(two.length)
  for (const rule of two) assert.doesNotMatch(rule, /wrap|min-height/)
})
test('the NOW card and the big time are never in Edit, except while a day is previewed', () => {
  assert.match(
    css('features/screens/screens.css'),
    /body\[data-scr='edit'\]:not\(\.previewing\) :is\(#hero, #now, \.playTools\)/,
  )
})
