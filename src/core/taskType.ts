// What kind of task a card is: tick (just do it), timer (one stretch of time), sets (rounds with rests) or counter
// (count up to a goal). Every kind has minutes, so the finish time always adds up. Saved days from before this have
// no type: sets come from their reps, everything else is a timer, exactly as it was.
import type { TaskType } from './format'
import type { Item } from './types'
import { isRepCard } from './reps.ts'

export type CountResult = 'none' | 'changed' | 'completed' | 'reopened'

export function typeOf(it: Item): TaskType {
  if (isRepCard(it)) return 'sets'
  if ((it.goal || 0) > 0) return 'counter'
  return it.type === 'tick' ? 'tick' : 'timer'
}

/** An unfinished counter item: it can be tapped all day without ever pushing done-by or blocking a finished day. */
export const isOpenCounter = (it: Item): boolean => it.status === 'todo' && typeOf(it) === 'counter'

/** How far a counter is. A finished counter is never short of its goal. */
export const countOf = (it: Item) =>
  it.status === 'done' ? Math.max(it.count || 0, it.goal || 0) : it.count || 0

/**
 * Count `n` more (or fewer). Reaching the goal returns 'completed' and going back under it 'reopened': as with sets
 * (core/reps.ts), the caller then finishes the card.
 */
export function addCount(it: Item, n: number): CountResult {
  if (typeOf(it) !== 'counter' || it.status === 'dropped') return 'none'
  const was = countOf(it),
    now = Math.max(0, Math.round(was + n)),
    goal = it.goal || 0
  if (now === was) return 'none'
  it.count = now
  if (it.status === 'done') {
    if (now >= goal) return 'changed'
    it.status = 'todo'
    delete it.doneAt
    delete it.early
    delete it.reported
    it.startAt = null
    return 'reopened'
  }
  return now >= goal ? 'completed' : 'changed'
}
