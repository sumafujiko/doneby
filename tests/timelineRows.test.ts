// What a row of the timeline says about its times.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './load.ts'
import type { Entry } from '../src/core/daySlots.ts'
import type { Item } from '../src/core/types.ts'

const { timelineHTML } = await import('../src/features/timeline/timeline.ts')

const at = new Date(2026, 4, 5, 7, 0).getTime()
const row = (it: Partial<Item>) => {
  const item = { id: 'a', t: 'Shower', m: 10, status: 'done', startAt: at, ...it } as Item
  return timelineHTML([{ k: 'task', slot: { it: item, t0: at, t1: at + 600_000, min: 10 } } as Entry])
}

test('a finished task whose time was only guessed says so', () => {
  assert.match(row({ known: { s: ['guess', at] } }), /"soft">07:00/)
  assert.doesNotMatch(row({ known: { s: ['told', at] } }), /soft">07:00/)
  // set by hand afterwards: the guess no longer counts
  assert.doesNotMatch(row({ known: { s: ['guess', at - 60_000] } }), /soft">07:00/)
  // the plan only estimates when something will begin
  assert.match(row({ status: 'todo' }), /soft">07:00/)
})

test('so does a wake-up nobody set', () => {
  const wake = [{ k: 'cap', what: 'wake', t: at } as Entry]
  assert.match(timelineHTML(wake, { wokeGuess: true }), /"soft">07:00/)
  assert.doesNotMatch(timelineHTML(wake, {}), /~/)
})
