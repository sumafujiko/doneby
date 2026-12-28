// The optional parts of a task, each added or removed in one go: sets (3 × 25 min), a counter (0/50 cards) and details
// (Book: …). A task counts one way, so sets and a counter take each other's place. Pure data operations, zero DOM.
import type { Item, Size } from './types'
import { isRepCard, repsDoneOf, resize, setReps, sizeAllowsReps } from './reps.ts'

export type Part = 'sets' | 'counter' | 'details'
export type PartResult = 'changed' | 'none' | 'finished' | 'ticked'

export const hasPart = (it: Item, p: Part) =>
  p === 'sets'
    ? isRepCard(it)
    : p === 'counter'
      ? !isRepCard(it) && (it.goal || 0) > 0
      : Object.keys(it.values || {}).length > 0

/** Everything a part change can touch, to put it back with `restoreParts`. */
const KEYS = ['reps', 'repsDone', 'repLog', 'goal', 'unit', 'count', 'values', 'w', 'grid', 'dim'] as const
export const saveParts = (it: Item): Partial<Item> =>
  JSON.parse(JSON.stringify(Object.fromEntries(KEYS.filter(k => it[k] !== undefined).map(k => [k, it[k]]))))
export function restoreParts(it: Item, was: Partial<Item>) {
  for (const k of KEYS) delete it[k]
  Object.assign(it, was)
}

/** Take a part off. Sets already ticked stay ('ticked'), and a finished task keeps what it was ('finished'). */
export function removePart(it: Item, p: Part): PartResult {
  if (!hasPart(it, p)) return 'none'
  if (p === 'details') {
    delete it.values
    return 'changed'
  }
  if (it.status === 'done') return 'finished'
  if (p === 'sets') {
    if (repsDoneOf(it)) return 'ticked'
    setReps(it, 0)
  } else {
    delete it.goal
    delete it.unit
    delete it.count
  }
  return 'changed'
}

/** Put sets or a counter on, with the activity's own numbers when it has them. Details start with their first value. */
export function addPart(
  it: Item,
  p: 'sets' | 'counter',
  def: { reps?: number; goal?: number; unit?: string } = {},
): PartResult {
  if (hasPart(it, p)) return 'none'
  if (it.status === 'done') return 'finished'
  const other = removePart(it, p === 'sets' ? 'counter' : 'sets')
  if (other === 'ticked') return other
  if (p === 'sets') {
    if (!sizeAllowsReps(it.w)) {
      resize(it, 'mid' as Size)
      delete it.grid
    }
    setReps(it, def.reps || 2)
  } else {
    it.goal = def.goal || 20
    it.unit = def.unit || 'cards'
    delete it.count
  }
  return 'changed'
}
