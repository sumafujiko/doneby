// XP, Levels & Unlockable Progression rules for doneby.
// Pure, zero-DOM and zero runtime imports so `node --test tests/` can run it directly.
import { isFreeTime } from './freetime.ts'
import type { RarityId, TreeStyleId, TreeThemeId } from './themes'
import type { Day, Item, Size } from './types'

/** Weighted base XP awarded per completed leaf by rarity tier. */
export const RARITY_XP: Record<RarityId, number> = {
  routine: 10,
  steady: 20,
  keystone: 35,
  anchor: 60,
}

/** Backwards-compatible base XP by leaf size (aligned to RARITY_XP). */
export const BASE_XP: Record<Size, number> = {
  minor: RARITY_XP.routine,
  mid: RARITY_XP.steady,
  major: RARITY_XP.keystone,
  xl: RARITY_XP.anchor,
}

/** Bonus XP per completed rep on a finished leaf. */
export const REP_XP = 5

/** Bonus XP per completed checklist step on a finished leaf. */
export const CHECK_XP = 3

/** Maximum checklist bonus XP per finished leaf. */
export const CHECK_XP_CAP = 15

/** Bonus XP for completing every non-dropped, non-draft leaf in a day. */
export const FULL_DAY_BONUS = 25

/** Streak bonus XP step per consecutive completed day beyond day 1. */
export const STREAK_DAY_XP = 15

/** Maximum streak bonus XP awarded for any single consecutive day in a streak. */
export const STREAK_DAY_CAP = 60

/** Level required to unlock each structural architecture. */
export const STYLE_UNLOCK_LEVEL: Record<TreeStyleId, number> = {
  default: 1,
  organic: 3,
  mechanical: 5,
}

/** Level required to unlock each colour skin. */
export const THEME_UNLOCK_LEVEL: Record<TreeThemeId, number> = {
  terminal: 1,
  oak: 2,
  cedar: 2,
  signal: 3,
  nightfall: 4,
  sakura: 5,
  solaris: 6,
  glitch: 7,
  biolum: 8,
  obsidian: 10,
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

/** Optional callback resolving a leaf's module rarity override (e.g. 'anchor'). */
export type ModRarityLookup = (it: Item) => string | undefined

const VALID_RARITIES: readonly RarityId[] = ['routine', 'steady', 'keystone', 'anchor']

/** Resolve effective rarity tier (mirrors `rarityOf` in core/themes.ts with zero runtime imports). */
function resolveRarity(w?: Size, moduleRarity?: string): RarityId {
  if (typeof moduleRarity === 'string' && VALID_RARITIES.includes(moduleRarity as RarityId)) {
    return moduleRarity as RarityId
  }
  if (w === 'minor') return 'routine'
  if (w === 'major') return 'keystone'
  if (w === 'xl') return 'anchor'
  return 'steady'
}

/**
 * Weighted XP awarded for a single leaf:
 * - 0 if not done or unfinished draft
 * - Rarity base (routine 10, steady 20, keystone 35, anchor 60)
 * - +5 XP per completed rep
 * - +3 XP per completed checklist step (capped at +15 per leaf)
 */
export function xpForItem(
  it: Pick<Item, 'status' | 'w'> & Partial<Pick<Item, 'repsDone' | 'checks' | 'draft' | 'rar' | 'prio'>>,
  moduleRarity?: string,
): number {
  if (it.status !== 'done' || it.draft) return 0
  const own = [it.prio, it.rar].find(r => VALID_RARITIES.includes(r as RarityId)),
    rarity = resolveRarity(it.w, own ?? moduleRarity)
  const base = RARITY_XP[rarity] ?? RARITY_XP.steady
  const reps = it.repsDone && it.repsDone > 0 ? Math.floor(it.repsDone) : 0
  const checksDone = Array.isArray(it.checks) ? it.checks.filter(c => !!c.ok).length : 0
  const checkBonus = Math.min(CHECK_XP_CAP, checksDone * CHECK_XP)
  return base + reps * REP_XP + checkBonus
}

/** True when a day has at least one active (non-dropped, non-draft) leaf and all active leaves are done. */
export function isFullDayComplete(day?: Pick<Day, 'items'> | null): boolean {
  if (!day || !Array.isArray(day.items)) return false
  const active = day.items.filter(
    it => it.status !== 'dropped' && !it.draft && (it.status === 'done' || !isFreeTime(it)),
  )
  return active.length > 0 && active.every(it => it.status === 'done')
}

/** Total XP earned in a single day, including the +25 full-day completion bonus. */
export function xpForDay(day?: Pick<Day, 'items'> | null, modRarityLookup?: ModRarityLookup): number {
  if (!day || !Array.isArray(day.items)) return 0
  let sum = 0
  for (const it of day.items) {
    sum += xpForItem(it, modRarityLookup ? modRarityLookup(it) : undefined)
  }
  if (isFullDayComplete(day)) sum += FULL_DAY_BONUS
  return sum
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

function isoDayNumber(date?: string): number | null {
  if (typeof date !== 'string') return null
  const m = ISO_DATE.exec(date)
  if (!m) return null
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return Math.floor(dt.getTime() / 86400000)
}

/**
 * Deterministic streak bonus XP across saved days.
 * Consecutive full-day completions (sorted by `day.date`) award +15 XP per streak day beyond day 1,
 * capped at 60 XP per streak day (day 1: +0, day 2: +15, day 3: +30, day 4: +45, day 5+: +60).
 */
export function streakBonus(
  days: Iterable<(Pick<Day, 'items'> & { date?: string }) | null | undefined>,
): number {
  const completedDayNums = new Set<number>()
  for (const d of days) {
    if (!d || !isFullDayComplete(d)) continue
    const num = isoDayNumber(d.date)
    if (num !== null) completedDayNums.add(num)
  }
  const sorted = [...completedDayNums].sort((a, b) => a - b)
  let bonus = 0
  let run = 0
  let prev: number | null = null
  for (const n of sorted) {
    if (prev !== null && n === prev + 1) {
      run++
      bonus += Math.min(STREAK_DAY_CAP, (run - 1) * STREAK_DAY_XP)
    } else {
      run = 1
    }
    prev = n
  }
  return bonus
}

/** Total deterministic XP across a collection of saved days (including streak bonuses). */
export function totalXP(
  days: Iterable<(Pick<Day, 'items'> & { date?: string }) | null | undefined>,
  modRarityLookup?: ModRarityLookup,
): number {
  const list: (Pick<Day, 'items'> & { date?: string })[] = []
  let sum = 0
  for (const d of days) {
    if (!d) continue
    list.push(d)
    sum += xpForDay(d, modRarityLookup)
  }
  return sum + streakBonus(list)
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

/** Level required to unlock a structural architecture (1 for starter 'default'). */
export function styleUnlockLevel(styleId: TreeStyleId): number {
  return STYLE_UNLOCK_LEVEL[styleId] ?? 1
}

/** True when a structural architecture is unlocked at `level` (or when `unlockAll` is enabled). */
export function isStyleUnlocked(styleId: TreeStyleId, level: number, unlockAll = false): boolean {
  if (unlockAll) return true
  const req = styleUnlockLevel(styleId)
  if (req <= 1) return true
  return level >= req
}

/** Level required to unlock a colour skin (1 for starter 'terminal'). */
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
