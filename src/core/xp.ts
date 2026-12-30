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

/** Maximum progression rank level (about one year of steady daily use). */
export const MAX_LEVEL = 50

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

/** Level required to unlock each app accent colour (all 8 original accents remain Lv 1). */
export const ACCENT_UNLOCK_LEVEL: Record<string, number> = {
  Red: 1,
  Mono: 1,
  Blue: 1,
  Violet: 1,
  Green: 1,
  Amber: 1,
  Pink: 1,
  Cyan: 1,
  Coral: 11,
  Lime: 14,
  Indigo: 17,
  Gold: 22,
  Teal: 27,
  Crimson: 31,
  Mint: 34,
  Orchid: 38,
  Cobalt: 42,
  Infrared: 47,
}

/** Level required to unlock each Play background (all 7 original backgrounds remain Lv 1). */
export const BACK_UNLOCK_LEVEL: Record<string, number> = {
  plain: 1,
  sky: 1,
  aurora: 1,
  ember: 1,
  ocean: 1,
  bloom: 1,
  black: 1,
  dusk: 13,
  forest: 19,
  cyber: 25,
  desert: 29,
  arctic: 35,
  volcanic: 41,
  nebula: 45,
  prism: 49,
}

export interface RankTitleDef {
  id: string
  name: string
  unlockLevel: number
}

/** Equippable original rank titles earned across Levels 1-50. */
export const RANK_TITLES: readonly RankTitleDef[] = [
  { id: 'starter', name: 'Day Starter', unlockLevel: 1 },
  { id: 'clockmaker', name: 'Clockmaker', unlockLevel: 5 },
  { id: 'vanguard', name: 'Vanguard', unlockLevel: 10 },
  { id: 'pathfinder', name: 'Pathfinder', unlockLevel: 15 },
  { id: 'dawnbreaker', name: 'Dawnbreaker', unlockLevel: 16 },
  { id: 'architect', name: 'Architect', unlockLevel: 20 },
  { id: 'steady-hand', name: 'Steady Hand', unlockLevel: 21 },
  { id: 'night-owl', name: 'Night Owl', unlockLevel: 24 },
  { id: 'chronomancer', name: 'Chronomancer', unlockLevel: 25 },
  { id: 'ironclad', name: 'Ironclad', unlockLevel: 28 },
  { id: 'apex-runner', name: 'Apex Runner', unlockLevel: 30 },
  { id: 'momentum', name: 'Momentum', unlockLevel: 32 },
  { id: 'starweaver', name: 'Starweaver', unlockLevel: 35 },
  { id: 'relentless', name: 'Relentless', unlockLevel: 37 },
  { id: 'horizon', name: 'Horizon', unlockLevel: 39 },
  { id: 'sovereign', name: 'Sovereign', unlockLevel: 40 },
  { id: 'timeless', name: 'Timeless', unlockLevel: 44 },
  { id: 'ascendant', name: 'Ascendant', unlockLevel: 45 },
  { id: 'unbroken', name: 'Unbroken', unlockLevel: 48 },
  { id: 'doneby-master', name: 'Doneby Master', unlockLevel: 50 },
]

export type UnlockKind =
  'starter' | 'theme' | 'style' | 'sprite' | 'avatar' | 'colour' | 'background' | 'title'

export interface LevelUnlock {
  level: number
  milestone: boolean
  kind: UnlockKind
  /** English display name(s) of what unlocks at this level. */
  items: readonly string[]
}

/** One entry for every level from 1 to 50; every multiple of 5 is a bigger milestone. */
export const LEVEL_UNLOCKS: readonly LevelUnlock[] = [
  { level: 1, milestone: false, kind: 'starter', items: ['Starter kit & 4 profile icons'] },
  {
    level: 2,
    milestone: false,
    kind: 'theme',
    items: ['Oak', 'Cedar', 'Signal Beacon', 'Orbital Satellite'],
  },
  {
    level: 3,
    milestone: false,
    kind: 'theme',
    items: ['High Ground', 'Organic', 'Signal', 'Morning Songbird'],
  },
  { level: 4, milestone: false, kind: 'avatar', items: ['Nightfall', 'Meadow Fireflies', 'Tiny Bonsai'] },
  { level: 5, milestone: true, kind: 'style', items: ['Mechanical', 'Sakura', 'Sakura Gust', 'Clockmaker'] },
  { level: 6, milestone: false, kind: 'avatar', items: ['Solaris', 'Exhaust Turbine', 'Steam Cup'] },
  { level: 7, milestone: false, kind: 'theme', items: ['Running Stitch', 'Glitch'] },
  { level: 8, milestone: false, kind: 'sprite', items: ['Biolum', 'Abyssal Jellyfish'] },
  { level: 9, milestone: false, kind: 'avatar', items: ['Spark Bolt'] },
  { level: 10, milestone: true, kind: 'theme', items: ['Obsidian', 'Ember Core', 'Vanguard'] },
  { level: 11, milestone: false, kind: 'colour', items: ['Coral'] },
  { level: 12, milestone: false, kind: 'theme', items: ['Blueprint', 'Glass Prism'] },
  { level: 13, milestone: false, kind: 'background', items: ['Twilight'] },
  { level: 14, milestone: false, kind: 'colour', items: ['Lime'] },
  { level: 15, milestone: true, kind: 'avatar', items: ['Ice Comet', 'Pathfinder'] },
  { level: 16, milestone: false, kind: 'title', items: ['Dawnbreaker'] },
  { level: 17, milestone: false, kind: 'colour', items: ['Indigo'] },
  { level: 18, milestone: false, kind: 'avatar', items: ['Ronin Visor'] },
  { level: 19, milestone: false, kind: 'background', items: ['Pine Mist'] },
  { level: 20, milestone: true, kind: 'theme', items: ['Late Rain', 'Clockwork Bot', 'Architect'] },
  { level: 21, milestone: false, kind: 'title', items: ['Steady Hand'] },
  { level: 22, milestone: false, kind: 'colour', items: ['Gold'] },
  { level: 23, milestone: false, kind: 'avatar', items: ['North Star'] },
  { level: 24, milestone: false, kind: 'title', items: ['Night Owl'] },
  { level: 25, milestone: true, kind: 'background', items: ['Neon Grid', 'Chronomancer'] },
  { level: 26, milestone: false, kind: 'avatar', items: ['Deep Whale'] },
  { level: 27, milestone: false, kind: 'colour', items: ['Teal'] },
  { level: 28, milestone: false, kind: 'title', items: ['Ironclad'] },
  { level: 29, milestone: false, kind: 'background', items: ['Dune Glow'] },
  { level: 30, milestone: true, kind: 'theme', items: ['First Light', 'Neon Skull', 'Apex Runner'] },
  { level: 31, milestone: false, kind: 'colour', items: ['Crimson'] },
  { level: 32, milestone: false, kind: 'title', items: ['Momentum'] },
  { level: 33, milestone: false, kind: 'avatar', items: ['Paper Crane'] },
  { level: 34, milestone: false, kind: 'colour', items: ['Mint'] },
  { level: 35, milestone: true, kind: 'background', items: ['Frostline', 'Starweaver'] },
  { level: 36, milestone: false, kind: 'avatar', items: ['Lunar Lynx'] },
  { level: 37, milestone: false, kind: 'title', items: ['Relentless'] },
  { level: 38, milestone: false, kind: 'colour', items: ['Orchid'] },
  { level: 39, milestone: false, kind: 'title', items: ['Horizon'] },
  { level: 40, milestone: true, kind: 'avatar', items: ['Iron Helm', 'Sovereign'] },
  { level: 41, milestone: false, kind: 'background', items: ['Magma Veil'] },
  { level: 42, milestone: false, kind: 'colour', items: ['Cobalt'] },
  { level: 43, milestone: false, kind: 'avatar', items: ['Ember Wing'] },
  { level: 44, milestone: false, kind: 'title', items: ['Timeless'] },
  { level: 45, milestone: true, kind: 'background', items: ['Starfield', 'Ascendant'] },
  { level: 46, milestone: false, kind: 'avatar', items: ['Core Matrix'] },
  { level: 47, milestone: false, kind: 'colour', items: ['Infrared'] },
  { level: 48, milestone: false, kind: 'title', items: ['Unbroken'] },
  { level: 49, milestone: false, kind: 'background', items: ['Chromatic'] },
  { level: 50, milestone: true, kind: 'avatar', items: ['Solar Crown', 'Doneby Master'] },
]

/** Tier titles across Levels 1-50 (10 original rank tiers, 5 levels each). */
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

/**
 * Cumulative XP threshold required to reach `level` (1..50).
 * Early levels come fast (Lv 2 = 71, Lv 3 = 165, Lv 4 = 285 -> 2-3 levels on day 1);
 * Level 50 lands at ~71,418 XP (~320-360 full days, about a year).
 */
export function xpForLevel(level: number): number {
  const lv = Math.min(MAX_LEVEL, Math.floor(level))
  if (lv <= 1) return 0
  let total = 0
  for (let k = 1; k < lv; k++) {
    total += 50 + 20 * k + Math.round(1.1 * k * k)
  }
  return total
}

/** Rank tier title for a given level number (10 tiers across Levels 1-50). */
export function titleForLevel(level: number): string {
  const lv = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)))
  const idx = Math.min(LEVEL_TITLES.length - 1, Math.floor((lv - 1) / 5))
  return LEVEL_TITLES[idx]
}

/** Compute level (1..50), title, threshold bounds, and progress percentage from total XP. */
export function levelFromXP(rawXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(Number.isFinite(rawXp) ? rawXp : 0))
  let level = 1
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++
  const curLevelXp = xpForLevel(level)
  const nextLevelXp = level >= MAX_LEVEL ? curLevelXp : xpForLevel(level + 1)
  const span = nextLevelXp - curLevelXp
  const pct =
    level >= MAX_LEVEL
      ? 100
      : span > 0
        ? Math.min(100, Math.max(0, Math.round(((xp - curLevelXp) / span) * 100)))
        : 100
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

/** Level required to unlock an app accent colour (1 for all 8 original colours). */
export function accentUnlockLevel(name: string): number {
  return ACCENT_UNLOCK_LEVEL[name] ?? 1
}

export function isAccentUnlocked(name: string, level: number, unlockAll = false): boolean {
  if (unlockAll) return true
  const req = accentUnlockLevel(name)
  if (req <= 1) return true
  return level >= req
}

/** Level required to unlock a Play background (1 for all 7 original backgrounds). */
export function backUnlockLevel(id: string): number {
  return BACK_UNLOCK_LEVEL[id] ?? 1
}

export function isBackUnlocked(id: string, level: number, unlockAll = false): boolean {
  if (unlockAll) return true
  const req = backUnlockLevel(id)
  if (req <= 1) return true
  return level >= req
}

/** Equippable rank title helpers. */
export function rankTitleById(id?: string): RankTitleDef | undefined {
  if (!id) return undefined
  return RANK_TITLES.find(t => t.id === id)
}

export function isRankTitleUnlocked(id: string, level: number, unlockAll = false): boolean {
  const def = rankTitleById(id)
  if (!def) return false
  if (unlockAll || def.unlockLevel <= 1) return true
  return level >= def.unlockLevel
}

export function effectiveRankTitle(saved: string | undefined, level: number, unlockAll = false): string {
  const def = rankTitleById(saved)
  if (def && isRankTitleUnlocked(def.id, level, unlockAll)) return def.name
  return titleForLevel(level)
}

/** Unlock metadata for a specific level (1..50). */
export function unlockForLevel(level: number): LevelUnlock | undefined {
  const lv = Math.floor(level)
  return LEVEL_UNLOCKS.find(u => u.level === lv)
}

/** The next level's unlock above `level`, or undefined at MAX_LEVEL. */
export function nextUnlockAfter(level: number): LevelUnlock | undefined {
  return LEVEL_UNLOCKS.find(u => u.level > Math.floor(level))
}
