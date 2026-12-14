// Live XP & Level tracking, Unlock-All preference, and square-pixel floating XP badge.
import { D, DATE } from '../../core/plan'
import { S } from '../../core/state'
import { listDays } from '../../core/store'
import type { Day } from '../../core/types'
import { levelFromXP, totalXP, type LevelInfo } from '../../core/xp'

const UNLOCK_KEY = 'dp-xp-unlock'

/** All saved days merged with today's live in-memory day (deduplicated by date). */
export function allDaysWithToday(): Day[] {
  const map = new Map<string, Day>()
  for (const d of listDays()) map.set(d.date, d)
  map.set(DATE, D())
  return [...map.values()]
}

/** Live XP & Level info across all saved days plus today. */
export function currentXP(): LevelInfo {
  return levelFromXP(totalXP(allDaysWithToday()))
}

/** Whether the user has toggled "Unlock all skins" to preview/use locked bonus skins. */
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
