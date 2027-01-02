// Live XP & Level tracking, Unlock-All preference, and square-pixel floating XP badge.
import { keepClear } from '../../fx/place'
import { findModule, moduleIdOf } from '../../core/modules'
import { DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { listDays, readKey, removeKey, writeKey } from '../../core/store'
import type { Day, Item } from '../../core/types'
import { levelFromXP, totalXP, unlockForLevel, xpForItem, type LevelInfo } from '../../core/xp'
import { esc } from '../../core/util'
import { isPhone } from '../spine/dom'
import { tx } from '../settings/lang'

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

/** For XP: as long as a day is only being put together, nothing on it was earned. It counts once it has begun. */
export const earnedDays = (): Day[] =>
  allDaysWithToday().map(d => (d.date === DATE && !d.startedAt && d.items.length ? { ...d, items: [] } : d))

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
  return levelFromXP(totalXP(earnedDays(), moduleRarityFor))
}

/** Whether the user has toggled "Unlock all skins" to preview/use locked bonus skins & sprites. */
export function isUnlockAll(): boolean {
  return readKey(UNLOCK_KEY) === '1'
}

/** Persist the "Unlock all skins" toggle via the storage backend. */
export function setUnlockAll(on: boolean): void {
  if (on) writeKey(UNLOCK_KEY, '1')
  else removeKey(UNLOCK_KEY)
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
  const unlock = isLvl ? unlockForLevel(lvNum) : undefined
  const isMilestone = !!unlock?.milestone
  const el = document.createElement('div')
  el.className = 'xpPop' + (isLvl ? ' lvl' : '') + (isMilestone ? ' mile' : '') + (S.RM ? ' calm' : '')
  el.setAttribute('role', 'status')
  el.setAttribute('aria-live', 'polite')
  if (isLvl) {
    const itemsTxt = unlock ? unlock.items.map(x => tx(x)).join(' · ') : ''
    el.innerHTML =
      '<div class="xpPopTop">' +
      (isMilestone ? '★ ' : '') +
      esc(tx('LEVEL UP')) +
      ' · LV ' +
      lvNum +
      (xp > 0 ? '  +' + xp + ' XP' : '') +
      '</div>' +
      (itemsTxt ? '<div class="xpPopSub">' + esc(tx('Unlocked')) + ': ' + esc(itemsTxt) + '</div>' : '')
  } else {
    el.textContent = '+' + xp + ' XP'
  }
  document.body.appendChild(el)
  // on a phone it lies on the header, off everything that is tapped next (xp.css)
  if (!isPhone()) keepClear(el)
  const ttl = isMilestone ? 3000 : isLvl ? 2400 : 1400
  setTimeout(() => el.remove(), ttl)
}
