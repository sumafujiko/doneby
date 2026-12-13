// Every change to a card's reps goes through here, so the spine, the NOW card, the list and the sheets agree.
// Rules (a "rep card" is Reading, or any card with reps):
//   - a rep card has at least 1 rep, and 0 ≤ repsDone ≤ reps
//   - a done card has every rep ticked; a card that isn't done has at least one rep left
//   - the progress bar is repsDone / reps, so it is full only when the card is done
// These functions only change the card's data. When one returns 'completed' the caller finishes the card
// (sound, times, moving on); 'reopened' means the card went back to not done.
// Only type imports here, so `node --test` can run this file as it is.
import type { Item } from './types'

export type RepResult = 'none' | 'changed' | 'completed' | 'reopened'

export const isRepCard = (x: Item | null | undefined) =>
  !!x && (x.k === 'read' || (x.reps || 0) > 0 || (x.repsDone || 0) > 0)

/** Reps ticked so far, never more than the reps planned. */
export const repsDoneOf = (it: Item) =>
  it.status === 'done' ? it.reps || 0 : Math.min(it.repsDone || 0, it.reps || 0)

/** 0 to 1. Reaches 1 only when the card is done. */
export function repProgress(it: Item) {
  if (it.status === 'done') return 1
  const n = it.reps || 0
  return n ? Math.min(repsDoneOf(it), n - 1) / n : 0
}

function reopen(it: Item) {
  it.status = 'todo'
  delete it.doneAt
  delete it.early
  it.startAt = null
}
function trimLog(it: Item) {
  if (it.repLog && it.repLog.length > (it.repsDone || 0)) it.repLog = it.repLog.slice(0, it.repsDone || 0)
}

/** Put a card that breaks the rules back in order (old data, or an edit elsewhere). */
export function normalizeReps(it: Item): RepResult {
  if (!isRepCard(it)) return 'none'
  const n0 = it.reps,
    d0 = it.repsDone
  it.reps = Math.max(1, Math.round(it.reps || 0))
  it.repsDone = Math.max(0, Math.min(it.reps, Math.round(it.repsDone || 0)))
  if (it.status === 'done') it.repsDone = it.reps
  trimLog(it)
  if (it.status === 'todo' && it.repsDone >= it.reps) return 'completed'
  return n0 !== it.reps || d0 !== it.repsDone ? 'changed' : 'none'
}

/** Tap rep k (0-based): tick up to and including it, or untick the last ticked one. */
export function tapRep(it: Item, k: number, now = Date.now()): RepResult {
  const rd = repsDoneOf(it),
    n = it.reps || 0
  if (k < 0 || k >= n) return 'none'
  if (k < rd) {
    if (k !== rd - 1) return 'none' // only the last ticked rep can be unticked
    const was = it.status === 'done'
    it.repsDone = k
    trimLog(it)
    if (was) {
      reopen(it)
      return 'reopened'
    }
    return 'changed'
  }
  it.repsDone = k + 1
  it.repLog = it.repLog || []
  while (it.repLog.length < it.repsDone) it.repLog.push(now)
  return it.repsDone >= n ? 'completed' : 'changed'
}

/** The next rep is done (the NOW card's button). */
export const nextRep = (it: Item, now = Date.now()) => tapRep(it, repsDoneOf(it), now)

/** + : one more rep. A done card opens again with the new rep to do. */
export function addRep(it: Item): RepResult {
  const was = it.status === 'done'
  if (was) it.repsDone = it.reps || 0
  it.reps = (it.reps || 0) + 1
  if (was) {
    reopen(it)
    return 'reopened'
  }
  return 'changed'
}

/** Can − do anything? */
export const canRemoveRep = (it: Item) => (it.status === 'done' ? (it.reps || 0) > 0 : (it.reps || 0) > 1)

/**
 * − : on a done card, untick the last rep (it opens again).
 * Otherwise one rep fewer; if that leaves every rep ticked, the card is complete.
 */
export function removeRep(it: Item): RepResult {
  if (!canRemoveRep(it)) return 'none'
  if (it.status === 'done') {
    it.repsDone = Math.max(0, (it.reps || 0) - 1)
    trimLog(it)
    reopen(it)
    return 'reopened'
  }
  it.reps = (it.reps || 0) - 1
  it.repsDone = Math.min(it.repsDone || 0, it.reps)
  trimLog(it)
  return it.repsDone >= it.reps && it.repsDone > 0 ? 'completed' : 'changed'
}

/**
 * Set the number of reps (edit sheet). 0 turns reps off, except for Reading, which always has at least one.
 * Never below the reps already ticked. A done card with more reps opens again.
 */
export function setReps(it: Item, n: number): RepResult {
  const rd = repsDoneOf(it)
  n = Math.max(0, Math.round(n))
  if (it.k === 'read') n = Math.max(1, n)
  if (n === 0 && rd === 0) {
    const had = (it.reps || 0) > 0
    it.reps = 0
    it.repsDone = 0
    it.repLog = []
    return had ? 'changed' : 'none'
  }
  n = Math.max(n, rd, 1)
  if (n === it.reps) return 'none'
  const was = it.status === 'done'
  it.reps = n
  it.repsDone = rd
  if (was && rd < n) {
    reopen(it)
    return 'reopened'
  }
  return !was && rd >= n ? 'completed' : 'changed'
}
