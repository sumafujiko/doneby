// XP, Levels & Unlockable Theme rules for doneby.
// Pure, zero-DOM and zero runtime imports so `node --test tests/` can run it directly.
import type { TreeThemeId } from './themes'
import type { Day, Item, Size } from './types'

/** Base XP awarded per completed leaf by size / rarity tier. */
export const BASE_XP: Record<Size, number> = {
  minor: 10,
  mid: 20,
  major: 35,
  xl: 50,
}

/** Bonus XP per completed rep on a finished leaf. */
export const REP_XP = 5

/** Bonus XP for completing every non-dropped leaf in a day. */
export const FULL_DAY_BONUS = 15

/** Level required to unlock each colour skin (existing 7 skins are always unlocked at Lv 1). */
export const THEME_UNLOCK_LEVEL: Record<TreeThemeId, number> = {
  terminal: 1,
  oak: 1,
  sakura: 1,
  glitch: 1,
  cedar: 1,
  signal: 1,
  nightfall: 1,
  solaris: 2,
  biolum: 4,
  obsidian: 6,
}

export const LEVEL_TITLES: readonly string[] = [
  'Sprout',
  'Seedling',
  'Sapling',
  'Wayfarer',
  'Brancher',
  'Canopy',
  'Steward',
  'Heartwood',
  'Luminary',
  'Evergreen',
]

export interface LevelInfo {
  level: number
  title: string
  xp: number
  curLevelXp: number
  nextLevelXp: number
  pct: number
}

/** XP awarded for a single leaf: base by size + 5 XP per completed rep (0 if not done). */
export function xpForItem(it: Pick<Item, 'status' | 'w' | 'repsDone'>): number {
  if (it.status !== 'done') return 0
  const base = BASE_XP[it.w] ?? BASE_XP.mid
  const reps = it.repsDone && it.repsDone > 0 ? Math.floor(it.repsDone) : 0
  return base + reps * REP_XP
}

/** True when a day has at least one non-dropped leaf and all non-dropped leaves are done. */
export function isFullDayComplete(day?: Pick<Day, 'items'> | null): boolean {
  if (!day || !Array.isArray(day.items)) return false
  const active = day.items.filter(it => it.status !== 'dropped')
  return active.length > 0 && active.every(it => it.status === 'done')
}

/** Total XP earned in a single day, including the +15 full-day completion bonus. */
export function xpForDay(day?: Pick<Day, 'items'> | null): number {
  if (!day || !Array.isArray(day.items)) return 0
  let sum = 0
  for (const it of day.items) sum += xpForItem(it)
  if (isFullDayComplete(day)) sum += FULL_DAY_BONUS
  return sum
}

/** Total deterministic XP across a collection of saved days. */
export function totalXP(days: Iterable<Pick<Day, 'items'> | null | undefined>): number {
  let sum = 0
  for (const d of days) sum += xpForDay(d)
  return sum
}

/** Cumulative XP threshold required to reach `level` (Lv 1 = 0, Lv 2 = 100, Lv 3 = 250, Lv 4 = 450, Lv 5 = 700, Lv 6 = 1000...). */
export function xpForLevel(level: number): number {
  const lv = Math.floor(level)
  if (lv <= 1) return 0
  return 25 * (lv - 1) * (lv + 2)
}

/** Level title for a given level number. */
export function titleForLevel(level: number): string {
  const idx = Math.max(0, Math.min(Math.floor(level) - 1, LEVEL_TITLES.length - 1))
  return LEVEL_TITLES[idx]
}

/** Compute level, title, threshold bounds, and progress percentage from total XP. */
export function levelFromXP(rawXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0))
  let level = 1
  while (xp >= xpForLevel(level + 1)) level++
  const curLevelXp = xpForLevel(level)
  const nextLevelXp = xpForLevel(level + 1)
  const span = nextLevelXp - curLevelXp
  const pct = span > 0 ? Math.min(100, Math.max(0, Math.round(((xp - curLevelXp) / span) * 100))) : 100
  return {
    level,
    title: titleForLevel(level),
    xp,
    curLevelXp,
    nextLevelXp,
    pct,
  }
}

/** Level required to unlock a colour skin (1 for all base skins). */
export function themeUnlockLevel(themeId: TreeThemeId): number {
  return THEME_UNLOCK_LEVEL[themeId] ?? 1
}

/** True when a colour skin is unlocked at `level` (or when `unlockAll` is enabled). */
export function isThemeUnlocked(themeId: TreeThemeId, level: number, unlockAll = false): boolean {
  if (unlockAll) return true
  const req = themeUnlockLevel(themeId)
  if (req <= 1) return true
  return level >= req
}
