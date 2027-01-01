// The four task colours: what they are called and which one a task has.
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Size } from './types'

export type RarityId = 'routine' | 'steady' | 'keystone' | 'anchor'

export interface RarityDef {
  id: RarityId
  name: string
  /** by night, and by day: --tier-… in styles/tokens.css */
  color: string
  day: string
  pips: 1 | 2 | 3
}

/** The four colours (the ids are older than the names and stay, they are saved). They say how much a task matters today, not how big it is. */
export const RARITIES: RarityDef[] = [
  {
    id: 'routine',
    name: 'Free or optional',
    color: '#8a96a3',
    day: '#6d7985',
    pips: 1,
  },
  {
    id: 'steady',
    name: 'Must-do',
    color: '#3b8eea',
    day: '#2276d2',
    pips: 2,
  },
  {
    id: 'keystone',
    name: 'Important',
    color: '#9f6eff',
    day: '#8247f0',
    pips: 3,
  },
  {
    id: 'anchor',
    name: 'Main thing today',
    color: '#e5a120',
    day: '#b87700',
    pips: 3,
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
