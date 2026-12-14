// Tree themes and original rarity tiers for doneby (Phase 5).
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Size } from './types'

export type TreeStyleId = 'default' | 'organic' | 'mechanical'
export type TreeThemeId =
  | 'terminal'
  | 'oak'
  | 'sakura'
  | 'glitch'
  | 'cedar'
  | 'signal'
  | 'nightfall'
  | 'solaris'
  | 'biolum'
  | 'obsidian'
export type RarityId = 'routine' | 'steady' | 'keystone' | 'anchor'

export interface TreeStyleDef {
  id: TreeStyleId
  name: string
  blurb: string
  /** Level required to unlock this structural architecture (1 = starter). */
  unlockLevel: number
}

export interface TreeThemeDef {
  id: TreeThemeId
  name: string
  blurb: string
  /** Three preview swatch colours (trunk, bark, accent/stem) for the Theme Editor. */
  swatches: [string, string, string]
  /** Level required to unlock this colour skin (1 = starter). */
  unlockLevel: number
}

export interface RarityDef {
  id: RarityId
  name: string
  color: string
  pips: 1 | 2 | 3
  hint: string
}

export const TREE_STYLES: TreeStyleDef[] = [
  {
    id: 'default',
    name: 'Destiny',
    blurb: 'Set and predictable: straight dashed spine, every line connects, no random curves',
    unlockLevel: 1,
  },
  {
    id: 'organic',
    name: 'Organic',
    blurb: 'Curved living trunk, varied natural branches & deep spreading pixel roots',
    unlockLevel: 3,
  },
  {
    id: 'mechanical',
    name: 'Mechanical',
    blurb: 'Industrial pipe spine, 90° elbow branches, hex-bolt valves & manifold base',
    unlockLevel: 5,
  },
]

export const TREE_STYLE_IDS: TreeStyleId[] = TREE_STYLES.map(s => s.id)

/** Safe structural style id with fallback to 'default' (shown as Destiny; the saved id stays 'default'). */
export function treeStyleId(id?: string): TreeStyleId {
  return TREE_STYLE_IDS.includes(id as TreeStyleId) ? (id as TreeStyleId) : 'default'
}

export const TREE_THEMES: TreeThemeDef[] = [
  {
    id: 'terminal',
    name: 'Terminal',
    blurb: 'Crisp stone trunk & clean monochrome frames',
    swatches: ['#d8d3ca', '#958c7e', '#707070'],
    unlockLevel: 1,
  },
  {
    id: 'oak',
    name: 'Oak',
    blurb: 'Warm oak trunk & branches with lush woodland leaves',
    swatches: ['#7b5332', '#52341d', '#4ea854'],
    unlockLevel: 2,
  },
  {
    id: 'sakura',
    name: 'Sakura',
    blurb: 'Dark cherry bark & branches with blossom-pink leaves',
    swatches: ['#54343c', '#3b2229', '#f28eb2'],
    unlockLevel: 5,
  },
  {
    id: 'glitch',
    name: 'Glitch',
    blurb: 'Wacky neon-circuit trunk with cyber cyan & magenta leaves',
    swatches: ['#2a1b47', '#ff2ea6', '#21f5e3'],
    unlockLevel: 7,
  },
  {
    id: 'cedar',
    name: 'Cedar',
    blurb: 'Redwood timber bark & warm parchment-moss leaves',
    swatches: ['#8b6343', '#5c3f28', '#6ca466'],
    unlockLevel: 2,
  },
  {
    id: 'signal',
    name: 'Signal',
    blurb: 'High-contrast carbon trunk & telemetry accents',
    swatches: ['#2b2e35', '#525866', '#e0522b'],
    unlockLevel: 3,
  },
  {
    id: 'nightfall',
    name: 'Nightfall',
    blurb: 'Cool twilight-indigo trunk & moonlit silver-blue leaves',
    swatches: ['#3d4a6b', '#273049', '#7594d9'],
    unlockLevel: 4,
  },
  {
    id: 'solaris',
    name: 'Solaris',
    blurb: 'Warm solar-amber trunk & radiant gold-coral leaves',
    swatches: ['#b86e2a', '#7a3f18', '#ff9b42'],
    unlockLevel: 6,
  },
  {
    id: 'biolum',
    name: 'Biolum',
    blurb: 'Deep abyssal-teal trunk & glowing bioluminescent cyan-mint leaves',
    swatches: ['#164a52', '#0b2b33', '#2ef2d6'],
    unlockLevel: 8,
  },
  {
    id: 'obsidian',
    name: 'Obsidian',
    blurb: 'Matte volcanic-black trunk & molten gold-crimson leaves',
    swatches: ['#231f22', '#4a1c1c', '#f5a623'],
    unlockLevel: 10,
  },
]

export const TREE_THEME_IDS: TreeThemeId[] = TREE_THEMES.map(t => t.id)

/** Original doneby rarity tiers (not copied from any game). */
export const RARITIES: RarityDef[] = [
  {
    id: 'routine',
    name: 'Routine',
    color: '#8a96a3',
    pips: 1,
    hint: 'Small daily essentials',
  },
  {
    id: 'steady',
    name: 'Steady',
    color: '#3b8eea',
    pips: 2,
    hint: 'Core medium blocks',
  },
  {
    id: 'keystone',
    name: 'Keystone',
    color: '#9f6eff',
    pips: 3,
    hint: 'Big focus sessions',
  },
  {
    id: 'anchor',
    name: 'Anchor',
    color: '#e5a120',
    pips: 3,
    hint: 'Defining pillar of the day (module override)',
  },
]

export const RARITY_IDS: RarityId[] = RARITIES.map(r => r.id)

/** Safe tree theme id with fallback to 'terminal'. */
export function treeThemeId(id?: string): TreeThemeId {
  return TREE_THEME_IDS.includes(id as TreeThemeId) ? (id as TreeThemeId) : 'terminal'
}

/** True when a string is a valid doneby rarity tier. */
export function isRarityId(id?: unknown): id is RarityId {
  return typeof id === 'string' && RARITY_IDS.includes(id as RarityId)
}

/** Default rarity tier derived from a leaf's size (1-to-1 across all 4 sizes & tiers). */
export function defaultRarityForSize(w?: Size): RarityId {
  if (w === 'minor') return 'routine'
  if (w === 'major') return 'keystone'
  if (w === 'xl') return 'anchor'
  return 'steady'
}

/** Effective rarity tier for a leaf: an explicit module override wins, otherwise its size default. */
/** A leaf's rarity: its own choice first (Item.rar), then its module's, then what its size gives. */
export function rarityOf(w?: Size, moduleRarity?: string, itemRarity?: string): RarityId {
  if (isRarityId(itemRarity)) return itemRarity
  return isRarityId(moduleRarity) ? moduleRarity : defaultRarityForSize(w)
}

export function rarityDef(id: RarityId): RarityDef {
  return RARITIES.find(r => r.id === id) || RARITIES[1]
}
