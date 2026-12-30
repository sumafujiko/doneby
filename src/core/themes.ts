// The four task colours: what they are called and which one a task has.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Size } from './types'

export type RarityId = 'routine' | 'steady' | 'keystone' | 'anchor'

export interface RarityDef {
  id: RarityId
  name: string
  color: string
  pips: 1 | 2 | 3
  hint: string
}

/** The four colours (names not copied from any game). They say how much a task matters today, not how big it is. */
export const RARITIES: RarityDef[] = [
  {
    id: 'routine',
    name: 'Routine',
    color: '#8a96a3',
    pips: 1,
    hint: 'Free or optional',
  },
  {
    id: 'steady',
    name: 'Steady',
    color: '#3b8eea',
    pips: 2,
    hint: 'Must-do',
  },
  {
    id: 'keystone',
    name: 'Keystone',
    color: '#9f6eff',
    pips: 3,
    hint: 'Important',
  },
  {
    id: 'anchor',
    name: 'Anchor',
    color: '#e5a120',
    pips: 3,
    hint: 'Main thing today',
  },
]

export const RARITY_IDS: RarityId[] = RARITIES.map(r => r.id)

/** True when a string is a valid doneby rarity tier. */
export function isRarityId(id?: unknown): id is RarityId {
  return typeof id === 'string' && RARITY_IDS.includes(id as RarityId)
}

/** What a leaf's size gave before colours meant priority: still so for tasks without a priority (old days). */
export function defaultRarityForSize(w?: Size): RarityId {
  if (w === 'minor') return 'routine'
  if (w === 'major') return 'keystone'
  if (w === 'xl') return 'anchor'
  return 'steady'
}

/** The colour of a task without a priority: its own choice (Item.rar), then its module's, then its size's. */
export function rarityOf(w?: Size, moduleRarity?: string, itemRarity?: string): RarityId {
  if (isRarityId(itemRarity)) return itemRarity
  return isRarityId(moduleRarity) ? moduleRarity : defaultRarityForSize(w)
}

/** A task's priority, if it has one (tasks from before colours meant priority have none). */
export const prioOf = (it: { prio?: string }): RarityId | undefined =>
  isRarityId(it.prio) ? it.prio : undefined

/** A task's colour: its priority, or on an old task what it always looked like. */
export const tierOf = (it: { prio?: string; rar?: string; w?: Size }, moduleRarity?: string): RarityId =>
  prioOf(it) ?? rarityOf(it.w, moduleRarity, it.rar)

/** The next colour when a task's colour is tapped: must-do, important, main thing, optional, and round again. */
export const nextPrio = (now: RarityId): RarityId =>
  RARITY_IDS[(RARITY_IDS.indexOf(now) + 1) % RARITY_IDS.length]

export function rarityDef(id: RarityId): RarityDef {
  return RARITIES.find(r => r.id === id) || RARITIES[1]
}
