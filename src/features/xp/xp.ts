// Live XP & Level tracking, Unlock-All preference, and square-pixel floating XP badge.
import { findModule, moduleIdOf } from '../../core/modules'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { listDays } from '../../core/store'
import type { Day, Item } from '../../core/types'
import { levelFromXP, totalXP, xpForItem, type LevelInfo } from '../../core/xp'

const UNLOCK_KEY = 'dp-xp-unlock'

/** All saved days up to today merged with today's live in-memory day (deduplicated by date). */
export function allDaysWithToday(): Day[] {
  const map = new Map<string, Day>()
  for (const d of listDays()) if (d.date && d.date <= DATE) map.set(d.date, d)
  for (const [dt, day] of S.days.entries()) {
    if (dt && dt <= DATE) map.set(dt, day)
  }
  map.set(DATE, liveDay())
  return [...map.values()]
}

/** Resolve a leaf's explicit module rarity override (e.g. 'anchor') from `S.set.mods`. */
export function moduleRarityFor(it: Item): string | undefined {
  return findModule(moduleIdOf(it))?.rarity
}

/** XP awarded for a single leaf using live module rarity overrides from `S.set.mods`. */
export function xpForTodayItem(it: Item): number {
  return xpForItem(it, moduleRarityFor(it))
}

/** Live XP & Level info across all saved days plus today (including module rarity overrides & streaks). */
export function currentXP(): LevelInfo {
  return levelFromXP(totalXP(allDaysWithToday(), moduleRarityFor))
}

/** Whether the user has toggled "Unlock all skins" to preview/use locked bonus skins & sprites. */
export function isUnlockAll(): boolean {
  try {
    return localStorage.getItem(UNLOCK_KEY) === '1'
  } catch {
    return false
  }
}

/** Persist the "Unlock all skins" toggle in localStorage. */
export function setUnlockAll(on: boolean): void {
  try {
    if (on) localStorage.setItem(UNLOCK_KEY, '1')
    else localStorage.removeItem(UNLOCK_KEY)
  } catch {
    /* storage blocked */
  }
}

/**
 * Show a crisp square-pixel `+20 XP` (or `LEVEL UP · LV 2`) floating badge
 * when a leaf is completed. Skips motion animation when `S.RM` is enabled.
 */
export function popXP(xp: number, leveledUp?: boolean | number): void {
  if (xp <= 0 && !leveledUp) return
  if (typeof document === 'undefined' || !document.body) return
  const lvNum = typeof leveledUp === 'number' ? leveledUp : leveledUp ? currentXP().level : 0
  const isLvl = lvNum > 0
  const el = document.createElement('div')
  el.className = 'xpPop' + (isLvl ? ' lvl' : '') + (S.RM ? ' calm' : '')
  el.setAttribute('role', 'status')
  el.setAttribute('aria-live', 'polite')
  el.textContent = isLvl ? 'LEVEL UP · LV ' + lvNum + (xp > 0 ? '  +' + xp + ' XP' : '') : '+' + xp + ' XP'
  document.body.appendChild(el)
  const ttl = isLvl ? 2300 : 1500
  setTimeout(() => el.remove(), ttl)
}
