// Per-theme unlockable wake & finish pixel sprite metadata and unlock rules for doneby.
// Pure, zero-DOM and zero runtime imports so `node --test tests/` can run it directly.

export type SpriteSlot = 'wake' | 'finish'

export interface SpriteDef {
  id: string
  name: string
  slot: SpriteSlot
  /** Associated architecture or colour skin id ('terminal', 'default', 'organic', 'mechanical', 'sakura', 'biolum', 'obsidian'). */
  theme: string
  unlockLevel: number
  animated: boolean
  blurb: string
}

export const SPRITES: readonly SpriteDef[] = [
  // ---- Lv 1 starters ----
  {
    id: 'rooster',
    name: 'Dawn Rooster',
    slot: 'wake',
    theme: 'terminal',
    unlockLevel: 1,
    animated: true,
    blurb: 'Classic morning rooster crowing in front of the rising pixel sun',
  },
  {
    id: 'moon',
    name: 'Sleepy Moon',
    slot: 'finish',
    theme: 'terminal',
    unlockLevel: 1,
    animated: true,
    blurb: 'Crescent moon in a nightcap yawning beneath blinking pixel stars',
  },

  // ---- Destiny architecture ----
  {
    id: 'beacon',
    name: 'Signal Beacon',
    slot: 'wake',
    theme: 'default',
    unlockLevel: 2,
    animated: true,
    blurb: 'Crisp destiny tower pulsing warm sunrise telemetry beams across the horizon',
  },
  {
    id: 'satellite',
    name: 'Orbital Satellite',
    slot: 'finish',
    theme: 'default',
    unlockLevel: 2,
    animated: true,
    blurb: 'Twin-panel orbital relay sweeping a calm end-of-day scan across the stars',
  },

  // ---- Organic architecture ----
  {
    id: 'songbird',
    name: 'Morning Songbird',
    slot: 'wake',
    theme: 'organic',
    unlockLevel: 3,
    animated: true,
    blurb: 'Woodland songbird perched on a leafy twig singing crisp pixel notes',
  },
  {
    id: 'firefly',
    name: 'Meadow Fireflies',
    slot: 'finish',
    theme: 'organic',
    unlockLevel: 4,
    animated: true,
    blurb: 'Pair of warm glowing fireflies drifting gently above evening grass',
  },

  // ---- Mechanical architecture ----
  {
    id: 'gauge',
    name: 'Steam Gauge',
    slot: 'wake',
    theme: 'mechanical',
    unlockLevel: 5,
    animated: true,
    blurb: 'Brass pipe pressure dial building morning steam with a lively needle sweep',
  },
  {
    id: 'fan',
    name: 'Exhaust Turbine',
    slot: 'finish',
    theme: 'mechanical',
    unlockLevel: 6,
    animated: true,
    blurb: 'Boxed industrial cooling fan spinning down at the end of a shift',
  },

  // ---- Colour skin specials ----
  {
    id: 'sakura-gust',
    name: 'Sakura Gust',
    slot: 'wake',
    theme: 'sakura',
    unlockLevel: 5,
    animated: true,
    blurb: 'Blossoming cherry branch releasing a fresh morning breeze of pink petals',
  },
  {
    id: 'jellyfish',
    name: 'Abyssal Jellyfish',
    slot: 'finish',
    theme: 'biolum',
    unlockLevel: 8,
    animated: true,
    blurb: 'Bioluminescent deep-sea jellyfish pulsing softly through calm night water',
  },
  {
    id: 'ember-core',
    name: 'Ember Core',
    slot: 'finish',
    theme: 'obsidian',
    unlockLevel: 10,
    animated: true,
    blurb: 'Levitating volcanic obsidian relic crackling with molten sparks',
  },
]

/** Find a sprite definition by id. */
export function spriteById(id?: string): SpriteDef | undefined {
  if (!id) return undefined
  return SPRITES.find(s => s.id === id)
}

/** All sprites belonging to a given slot ('wake' or 'finish'). */
export function spritesForSlot(slot: SpriteSlot): SpriteDef[] {
  return SPRITES.filter(s => s.slot === slot)
}

/** Default Lv 1 starter sprite id for a slot. */
export function defaultSpriteFor(slot: SpriteSlot): string {
  return slot === 'finish' ? 'moon' : 'rooster'
}

/** True when `id` names a known sprite that is unlocked at `level` (or when `unlockAll` is enabled). */
export function isSpriteUnlocked(id: string, level: number, unlockAll = false): boolean {
  const def = spriteById(id)
  if (!def) return false
  if (unlockAll) return true
  if (def.unlockLevel <= 1) return true
  return level >= def.unlockLevel
}

/**
 * Resolve the sprite id to actually mount for `slot`, falling back to the Lv 1 starter
 * if `savedId` is missing, unknown, belongs to the other slot, or is locked at `level`.
 */
export function effectiveSpriteId(
  slot: SpriteSlot,
  savedId: string | undefined,
  level: number,
  unlockAll = false,
): string {
  const def = spriteById(savedId)
  if (!def || def.slot !== slot) return defaultSpriteFor(slot)
  return isSpriteUnlocked(def.id, level, unlockAll) ? def.id : defaultSpriteFor(slot)
}
