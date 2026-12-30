// Free time is not a task. It never runs, is never late and never moves "done by": the tasks flow as if it weren't
// there, and it is laid over what is left. Pure, no DOM.
import { isFreeTimeTitle } from './timeline.ts'
import type { Item } from './types'

/** Is this free time (the built-in "Free time", in any language)? Once it has another name it is a task like any other. */
export const isFreeTime = (it: Partial<Pick<Item, 't' | 'k' | 'draft'>>) =>
  !it.draft && isFreeTimeTitle(it.t || (it.k === 'free' ? 'free time' : ''))

/** One open entry of the plan, in order. */
export interface PlanEntry {
  id: string
  min: number
  /** pinned to a clock time */
  at?: number
  /** it is free time */
  free?: boolean
  /** takes everything up to the next fixed task (or bedtime) */
  fill?: boolean
}
const pinned = (e: PlanEntry) => typeof e.at === 'number' && isFinite(e.at)
const MIN = 60_000

/**
 * When each free time is. `start` holds when the tasks start (worked out without free time).
 * - Pinned: at its own time, and tasks may run through it.
 * - Else: once the tasks before the next fixed one are done, cut short when that fixed task starts.
 */
export function placeFree(
  open: PlanEntry[],
  start: Record<string, number>,
  anchor: number,
  bed?: number,
): Record<string, { start: number; min: number }> {
  const out: Record<string, { start: number; min: number }> = {}
  // where the last loose free time of a stretch ended, by the fixed task that ends the stretch
  const used = new Map<string, number>()
  open.forEach((e, i) => {
    if (!e.free) return
    const next = open.find((x, j) => j > i && !x.free && pinned(x)),
      limit = next ? start[next.id] : e.fill && bed ? bed : Infinity
    let from: number
    if (pinned(e)) from = e.at!
    else {
      const end = next ? open.indexOf(next) : open.length
      from = Math.max(anchor, used.get(next?.id ?? '') ?? 0)
      for (const x of open.slice(0, end))
        if (!x.free && start[x.id] !== undefined) from = Math.max(from, start[x.id] + x.min * MIN)
    }
    const room = limit === Infinity ? Infinity : Math.max(0, Math.floor((limit - from) / MIN)),
      min = e.fill ? (room === Infinity ? e.min : room) : pinned(e) ? e.min : Math.min(e.min, room)
    out[e.id] = { start: from, min }
    if (!pinned(e)) used.set(next?.id ?? '', from + min * MIN)
  })
  return out
}

/**
 * The plan in time order with free time where it really is: a loose one after the tasks of its stretch (right before the
 * next fixed task, or at the end), a pinned one before the first task that starts later. `tasks`: the ids of the tasks
 * in their order. Doing it twice changes nothing.
 */
export function orderFree(open: PlanEntry[], tasks: string[], start: Record<string, number>): string[] {
  const at = new Map<string | null, string[]>()
  open.forEach((e, i) => {
    if (!e.free) return
    const before = pinned(e)
      ? tasks.find(id => start[id] >= e.at!)
      : open.find((x, j) => j > i && !x.free && pinned(x))?.id
    const k = before ?? null
    at.set(k, [...(at.get(k) || []), e.id])
  })
  return [...tasks.flatMap(id => [...(at.get(id) || []), id]), ...(at.get(null) || [])]
}

/**
 * What is left of a free time (`from` to `to`) once some of it was used: the part the person said something about is
 * taken off, at whichever end it lies. Null: nothing worth keeping (under five minutes).
 */
export function freeLeft(
  free: { at?: number; m: number },
  logged: { t0: number; t1: number },
): { at?: number; m: number } | null {
  const used = Math.round((logged.t1 - logged.t0) / MIN)
  if (typeof free.at !== 'number') return free.m - used >= 5 ? { m: free.m - used } : null
  const end = free.at + free.m * MIN
  if (logged.t1 <= free.at || logged.t0 >= end) return { at: free.at, m: free.m }
  const before = Math.round((logged.t0 - free.at) / MIN),
    after = Math.round((end - logged.t1) / MIN)
  if (Math.max(before, after) < 5) return null
  return after >= before ? { at: logged.t1, m: after } : { at: free.at, m: before }
}

/** The time to suggest for "what did you do": what has gone by of it, else the last half hour. */
export function suggestLog(free: { t0: number; t1: number }, now: number): { t0: number; min: number } {
  const t1 = now > free.t0 ? Math.min(now, free.t1) : now,
    gone = Math.round((t1 - free.t0) / MIN),
    min = Math.max(5, now > free.t0 ? gone : Math.min(30, Math.round((free.t1 - free.t0) / MIN) || 30))
  return { t0: t1 - min * MIN, min }
}
