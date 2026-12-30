// Coffee module rules: field definitions and backward-compatible sync from legacy Day.coffee cups.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Field, Value } from './format'
import type { Cup, Day, Item } from './types'

/** Tracking fields of the built-in Coffee module (cups count, where, spend). */
export const COFFEE_FIELDS: Field[] = [
  { key: 'cups', label: 'Cups', type: 'number', unit: 'cups' },
  { key: 'where', label: 'Where', type: 'text' },
  {
    key: 'drink',
    label: 'Drink',
    type: 'choice',
    options: ['Cappuccino', 'Flat white', 'Latte', 'Americano', 'Espresso', 'Mocha'],
  },
  { key: 'spend', label: 'Spent', type: 'number', unit: '€' },
]

/** What counts as a coffee when it is mentioned (core/counters.ts). */
export const COFFEE_WORDS = [
  ...['coffee', 'kaffee', 'コーヒー', '珈琲'],
  ...['cappuccino', 'flat white', 'latte', 'americano', 'espresso', 'mocha', 'macchiato', 'cortado'],
]
const DRINK_WORDS: [RegExp, string][] = [
  [/(?:カフェ)?ラテ|カフェオレ|milchkaffee/gi, 'Latte'],
  [/カプチーノ/g, 'Cappuccino'],
  [/エスプレッソ/g, 'Espresso'],
  [/アメリカーノ/g, 'Americano'],
  [/フラットホワイト/g, 'Flat white'],
  [/カフェモカ/g, 'Mocha'],
]
/** The drinks in a text under the names the app keeps them by. */
export const drinkNames = (s: string) =>
  DRINK_WORDS.reduce((t, [word, name]) => t.replace(word, ' ' + name + ' '), s)

/** True when a card belongs to the Coffee module (built-in id 'coffee' or custom titled 'Coffee' in one of the app's languages). */
export const isCoffeeItem = (it: Item) =>
  it.k === 'coffee' || (it.k === 'c' && ['coffee', 'kaffee', 'コーヒー'].includes(it.t.trim().toLowerCase()))

/** Summarise legacy `Day.coffee` cups into Coffee-module detail values (cups, where, spend). */
export function coffeeValuesFromCups(cups?: Cup[]): Record<string, Value> | undefined {
  if (!cups || !cups.length) return undefined
  const out: Record<string, Value> = { cups: cups.length }
  const places = [...new Set(cups.map(c => c.w).filter(Boolean))]
  if (places.length) out.where = places.join(', ')
  const spend = Math.round(cups.reduce((a, c) => a + (c.p || 0), 0) * 100) / 100
  if (spend > 0) out.spend = spend
  return out
}

/**
 * Keep a Coffee leaf's module details in sync with legacy `Day.coffee` cups without deleting `Day.coffee`
 * or injecting unasked leaves into the plan. When `force` is false, manually entered `cups` stay untouched.
 */
export function syncCoffeeLeaf(d: Day, force = false): boolean {
  const leaf = d.items.find(i => i.status !== 'dropped' && isCoffeeItem(i))
  if (!leaf) return false
  const fromCups = coffeeValuesFromCups(d.coffee)
  if (!fromCups) {
    if (!force || !leaf.values) return false
    delete leaf.values.cups
    delete leaf.values.where
    delete leaf.values.spend
    if (!Object.keys(leaf.values).length) delete leaf.values
    return true
  }
  if (!force && leaf.values && leaf.values.cups != null) return false
  leaf.values = Object.assign({}, leaf.values || {}, fromCups)
  if (!fromCups.spend) delete leaf.values.spend
  return true
}
