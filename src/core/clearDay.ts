// Clearing the plan of a day: what is done stays, all that was only planned goes. Erasing a whole day is erase.ts. No DOM.
import type { Day, Item } from './types'

/** What of a task stays: all of it once it is finished or skipped, the sets that are done, or nothing. */
export function keptOf(it: Item, now: number): Item | null {
  if (it.draft) return null
  if (it.status !== 'todo') return it
  const done = it.repsDone || 0
  if (!done) return null
  // two of three sets: those two happened. When the last one ended wasn't written on the task, so it isn't claimed
  const at = Math.max(it.startAt || 0, now)
  return {
    ...it,
    status: 'done',
    reps: done,
    orig: { ...it.orig, reps: it.orig?.reps || it.reps },
    stoppedEarly: true,
    doneAt: at,
    known: { ...it.known, e: ['unknown', at] },
  }
}

/** The day without its plan. The same object when there is no plan to clear. */
export function withoutPlan(d: Day, now = Date.now()): Day {
  const items = d.items.flatMap(it => keptOf(it, now) || []),
    has = new Set(items.map(i => i.id))
  if (items.length === d.items.length && items.every((it, i) => it === d.items[i])) return d
  const out: Day = {
    ...d,
    // done inside of something that was only planned: it stands on its own
    items: items.map(it => (it.parent && !has.has(it.parent) ? { ...it, parent: undefined } : it)),
  }
  delete out.plannedEnd
  delete out.endedAt
  if (!items.length) {
    // nothing happened yet, so the day hasn't begun
    delete out.startedAt
    delete out.blocks
  }
  return out
}

/** Undo: the day as it was, with what was added since. */
export function planBack(was: Day, cleared: Day, now: Day): Day {
  const had = new Set([...was.items, ...cleared.items].map(i => i.id))
  return {
    ...now,
    ...Object.fromEntries((['startedAt', 'plannedEnd', 'blocks'] as const).map(k => [k, now[k] ?? was[k]])),
    items: [...was.items, ...now.items.filter(i => !had.has(i.id))],
  }
}
