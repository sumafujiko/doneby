// Every change to a card's reps goes through here, so the spine, the NOW card, the list and the sheets agree.
// Rules (a "rep card" is Reading, or any card with reps):
//   - a rep card has at least 1 rep, and 0 ≤ repsDone ≤ reps
//   - a done card has every rep ticked; a card that isn't done has at least one rep left
//   - the progress bar is repsDone / reps, so it is full only when the card is done
//   - planning never finishes or reopens a card: + and − and the rep count can't touch a ticked rep.
//     A done card is 'locked' until it is unticked; − never removes the last rep still to do.
//     (Finishing happens by ticking reps: the NOW card, or the plan with developer ticks on.)
// These functions only change the card's data. When one returns 'completed' the caller finishes the card
// (sound, times, moving on); 'reopened' means the card went back to not done; 'locked' means nothing
// changed because a ticked rep is in the way (the caller shakes the card: untick it first).
// Only type imports here, so `node --test` can run this file as it is.
import type { Item, Size } from './types'

export type RepResult = 'none' | 'changed' | 'completed' | 'reopened' | 'locked'

export const isRepCard = (x: Item | null | undefined) =>
  // Reading is a rep card by default; reps set to 0 turns them off like any other card
  !!x && ((x.k === 'read' && x.reps == null) || (x.reps || 0) > 0 || (x.repsDone || 0) > 0)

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
  delete it.reported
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

// ---- sizes ----
// Small is a standalone task: no reps. Medium and big can have reps. A card with reps can't become small,
// and a big card with reps can't shrink at all, until its reps are removed (they are never dropped silently).
const RANK: Record<Size, number> = { minor: 0, mid: 1, major: 2, xl: 3 }

/** Can a card of this size have reps? */
export const sizeAllowsReps = (w?: Size) => w !== 'minor'

/** Why a card can't take size w, or '' if it can. */
export function resizeBlock(it: Item, w: Size) {
  if (w === it.w || !isRepCard(it)) return ''
  if (it.w === 'major' && RANK[w] < RANK.major)
    return 'a big task with rounds can’t shrink: take its rounds off first'
  if (it.w === 'xl' && RANK[w] < RANK.major)
    return 'an anchor task with rounds can’t shrink below big: take its rounds off first'
  if (w === 'minor') return 'small tasks have no rounds: take its rounds off first'
  return ''
}

/** Change a card's size. 'locked' (nothing changes) when its reps are in the way. */
export function resize(it: Item, w: Size): RepResult {
  if (w === it.w) return 'none'
  if (resizeBlock(it, w)) return 'locked'
  it.w = w
  return 'changed'
}

/** The most reps one card can have. */
export const MAX_REPS = 20

/** + : one more rep. A done card is locked (untick it first), a small card has no reps, and 20 is the most. */
export function addRep(it: Item): RepResult {
  if (it.status === 'done' || !sizeAllowsReps(it.w) || (it.reps || 0) >= MAX_REPS) return 'locked'
  it.reps = (it.reps || 0) + 1
  return 'changed'
}

/** Can the last rep go, so the card is one plain task again? Not once a rep is ticked. */
const canDropLast = (it: Item) => (it.reps || 0) === 1 && repsDoneOf(it) === 0

/** Can − do anything? Not on a done card, never the last rep still to do once one is ticked. */
export const canRemoveRep = (it: Item) =>
  it.status !== 'done' && ((it.reps || 0) > Math.max(1, repsDoneOf(it) + 1) || canDropLast(it))

/**
 * − : one rep fewer. A done card is locked, and so is a card whose only rep left to do would go
 * (that would finish it from the plan). The last rep of a card with nothing ticked can go: the card is
 * then a plain task with no reps (so it can be made smaller), Reading included.
 */
export function removeRep(it: Item): RepResult {
  if (it.status === 'done') return 'locked'
  if (!canRemoveRep(it)) return repsDoneOf(it) > 0 ? 'locked' : 'none'
  if (canDropLast(it)) {
    it.reps = 0
    it.repsDone = 0
    it.repLog = []
    return 'changed'
  }
  it.reps = (it.reps || 0) - 1
  trimLog(it)
  return 'changed'
}

/**
 * Set the number of reps (edit sheet). 0 turns reps off, on every card.
 * A done card is locked. Otherwise never at or below the reps already ticked: one rep is always left to do.
 */
export function setReps(it: Item, n: number): RepResult {
  n = Math.max(0, Math.round(n))
  if (n > MAX_REPS) return 'locked'
  if (it.status === 'done') return n === (it.reps || 0) ? 'none' : 'locked'
  if (!sizeAllowsReps(it.w) && n > (it.reps || 0)) return 'locked' // small: no reps (fewer is fine)
  const rd = repsDoneOf(it)
  if (n === 0 && rd === 0) {
    const had = (it.reps || 0) > 0
    it.reps = 0
    it.repsDone = 0
    it.repLog = []
    return had ? 'changed' : 'none'
  }
  const floor = rd > 0 ? rd + 1 : 1
  if (n < floor) {
    if ((it.reps || 0) === floor) return 'locked'
    n = floor
  }
  if (n === it.reps) return 'none'
  it.reps = n
  it.repsDone = rd
  return 'changed'
}

// ---- rest between reps ----
// A rep card rests between its reps, never after the last one: 3 × 25 min with 5 min rest = 85 min.
// The rest is the card's own `rest`, or the default (Settings → rest between reps). Breaks between
// cards (the spine's break chips) are separate and are not counted here.

/** Minutes of rest between this card's reps. */
export const restOf = (it: Item, def: number) => Math.max(0, Math.round(it.rest ?? def))

/** The whole length of a card, in minutes, including rests between its reps. */
export function totalMinutes(it: Item, rest: number) {
  if (!isRepCard(it)) return it.m
  const n = Math.max(1, it.reps || 0)
  return n * it.m + (n - 1) * rest
}

/** Remaining rest minutes between this card's undone reps (and before the next rep unless `inRep`). */
export function restMinutesLeft(it: Item, rest: number, inRep = false) {
  if (!isRepCard(it) || rest <= 0) return 0
  const rd = repsDoneOf(it),
    n = (it.reps || 0) - rd
  if (n <= 0) return 0
  return (n - 1 + (rd > 0 && !inRep ? 1 : 0)) * rest
}

/**
 * Minutes a card still needs. Reps not done yet, plus the rests between them; once a rep is ticked,
 * also the rest before the next one, unless that rep has already begun (`inRep`, its timer runs).
 */
export function minutesLeft(it: Item, rest: number, inRep = false) {
  if (!isRepCard(it)) return it.status === 'done' ? 0 : it.m
  const rd = repsDoneOf(it),
    n = (it.reps || 0) - rd
  if (n <= 0) return 0
  return n * it.m + restMinutesLeft(it, rest, inRep)
}

/** Minutes from a card's start to the start of rep k (0-based), counting reps already done as past. */
export function repStartOffset(it: Item, k: number, rest: number, inRep = false) {
  const rd = repsDoneOf(it)
  if (k < rd) return 0
  return (rd > 0 && !inRep ? rest : 0) + (k - rd) * (it.m + rest)
}

/** How many rounds it is, one for a plain task. */
export const roundsShown = (it: Item) => (isRepCard(it) ? Math.max(1, it.reps || 0) : 1)
/** One round more or fewer, from a plain task on. A small one becomes a normal one: small tasks have no rounds. */
export function stepRounds(it: Item, by: 1 | -1): RepResult {
  const n = roundsShown(it) + by
  if (n < 1 || it.status === 'done') return 'none'
  if (n > 1 && !sizeAllowsReps(it.w)) {
    it.w = 'mid'
    delete it.grid
    delete it.dim
  }
  return setReps(it, n)
}
