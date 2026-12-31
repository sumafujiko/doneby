// Retrospective fixes to a finished leaf (from the list): its name, start, length and size can be corrected after the
// fact. Pure: keeps the times consistent so the tree, the finish time and the stats all agree.
//   end = start + length; doneAt is never before startAt.
// Only that day's item changes (history stays independent of templates and modules).
import type { Item } from './types'

const MIN = 6e4

export interface RetroFix {
  /** new start, ms */
  start?: number
  /** new length, minutes */
  m?: number
  /** new end (done time), ms */
  end?: number
}

/** When a done leaf started: its recorded start, else its end minus its length. */
export function retroStart(it: Pick<Item, 'startAt' | 'doneAt' | 'm'>): number | undefined {
  if (typeof it.startAt === 'number') return it.startAt
  if (typeof it.doneAt === 'number') return it.doneAt - it.m * MIN
  return undefined
}

/**
 * Apply a fix to a done leaf, in place, and return it.
 * - start only: the leaf keeps its length and moves (end follows).
 * - length only: the leaf keeps its start and the end follows.
 * - end only: the leaf keeps its start and the length follows (at least 1 minute).
 */
export function applyRetro(it: Item, fix: RetroFix): Item {
  const start0 = retroStart(it) ?? fix.start ?? fix.end ?? Date.now()
  let start = typeof fix.start === 'number' ? fix.start : start0
  let m = it.m
  if (typeof fix.m === 'number' && fix.m >= 1) m = Math.round(fix.m)
  if (typeof fix.end === 'number' && typeof fix.m !== 'number') {
    m = Math.max(1, Math.round((fix.end - start) / MIN))
    if (fix.end < start) start = fix.end - m * MIN
  }
  it.m = Math.min(1440, m)
  it.startAt = start
  it.doneAt = start + it.m * MIN
  delete it.early
  delete it.reported
  delete it.known
  return it
}
