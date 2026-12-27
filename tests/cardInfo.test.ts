import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'

// Resolve extensionless relative imports inside src/core/* when running directly under Node.
const nodeMod: string = 'node:module'
const { registerHooks } = await import(nodeMod)
registerHooks({
  resolve(specifier: string, context: unknown, nextResolve: (s: string, c: unknown) => unknown) {
    try {
      return nextResolve(specifier, context)
    } catch (err) {
      if (specifier.startsWith('.') && !specifier.endsWith('.ts')) {
        return nextResolve(specifier + '.ts', context)
      }
      throw err
    }
  },
})

const { DEF } = (await import('../src/core/content.ts')) as typeof import('../src/core/content')
const { info } = (await import('../src/core/plan.ts')) as typeof import('../src/core/plan')

const card = (o: Partial<Item>): Item => ({
  id: 'x',
  k: 'brk',
  t: 'Breakfast',
  m: 15,
  w: 'minor',
  ic: '',
  status: 'todo',
  ...o,
})

test('a built-in card shows its own description when it has one, else the built-in text', () => {
  assert.equal(info(card({ d: 'Oats and fruit' })).d, 'Oats and fruit')
  assert.equal(info(card({ d: '' })).d, DEF.brk.d)
  assert.equal(info(card({})).d, DEF.brk.d)
  assert.equal(info(card({ d: DEF.brk.d })).d, DEF.brk.d)
})

test('a shrunk card still says what it is a smaller version of', () => {
  assert.equal(info(card({ d: 'Oats', shrunk: true, t: 'Quick bite' })).d, 'Smaller version of: Breakfast')
})
