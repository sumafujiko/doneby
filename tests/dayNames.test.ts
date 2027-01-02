import './load.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const { dayName, longDay, shortDay } = await import('../src/features/settings/lang.ts')

test('a date reads as the browser writes it, each time', () => {
  for (const d of [new Date(2027, 0, 2), new Date(2027, 11, 31), new Date(2027, 0, 2)]) {
    assert.equal(
      shortDay(d),
      d.toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' }),
    )
    assert.equal(
      longDay(d),
      d.toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' }),
    )
    for (const tag of ['ja-JP', 'de-DE', 'en-GB'])
      assert.equal(dayName(d, tag), d.toLocaleDateString(tag, { weekday: 'short' }))
  }
})

test('what is no date does not stop the page', () => {
  assert.equal(shortDay(new Date(NaN)), 'Invalid Date')
})
