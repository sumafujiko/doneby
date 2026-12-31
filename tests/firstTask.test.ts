// The first visit on a phone: whatever is picked becomes one plain countdown (src/core/firstTask.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import './load.ts'
const { FIRST_MINUTES, FIRST_PICKS, firstTemplate } = await import('../src/core/firstTask.ts')
const { mkFrom, isRep } = await import('../src/core/plan.ts')
const { typeOf } = await import('../src/core/taskType.ts')
const { DEF, EXTRAS } = await import('../src/core/content.ts')

test('every choice is an activity the app knows', () => {
  for (const p of FIRST_PICKS) assert.ok(DEF[p.k] || EXTRAS.some(x => x.id === p.k || x.k === p.k), p.k)
  assert.equal(FIRST_PICKS.length, 6)
  assert.equal(FIRST_MINUTES.length, 6)
})

test('each makes one countdown of exactly the length picked, also those that have sets or an open end', () => {
  for (const p of FIRST_PICKS) {
    const it = mkFrom(firstTemplate(p.name, 25, p), new Set())
    assert.equal(typeOf(it), 'timer', p.k)
    assert.equal(isRep(it), false, p.k)
    assert.equal(it.kind, 'clock', p.k)
    assert.equal(it.m, 25, p.k)
    assert.equal(it.k, p.k)
    assert.equal(it.t, p.name)
  }
})

test('your own words work too', () => {
  const it = mkFrom(firstTemplate('  Water the plants ', 5), new Set())
  assert.equal(it.t, 'Water the plants')
  assert.equal(it.k, 'c')
  assert.equal(it.m, 5)
  assert.equal(typeOf(it), 'timer')
})
