// Per-leaf rarity in the doneby file: it is allowed, checked, and old files without it still load.
// (The export/import round trip in core/exchange.ts needs the app's module graph; it is checked in the browser.)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkFile } from '../src/core/format.ts'

const file = (items: unknown[]) => ({ doneby: 1, plan: { items } })

test('format: a plan item may carry a rarity', () => {
  const r = checkFile(file([{ name: 'Gym', minutes: 45, rarity: 'anchor' }]))
  assert.equal(r.ok, true, r.errors.join('; '))
})

test('format: an unknown rarity is refused with a plain message', () => {
  const r = checkFile(file([{ name: 'Gym', rarity: 'legendary' }]))
  assert.equal(r.ok, false)
  assert.ok(/rarity must be one of/.test(r.errors.join(' ')))
})

test('format: old files without rarity are unchanged', () => {
  const r = checkFile(file([{ name: 'Gym', minutes: 45, size: 'big' }]))
  assert.equal(r.ok, true)
  assert.equal((r.file!.plan!.items[0] as { rarity?: string }).rarity, undefined)
})
