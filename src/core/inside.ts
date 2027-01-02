// A task done during another one ("Podcast, during Walk") sits inside it (`Item.parent`). It is ticked, counted and
// found on its own, but takes no time of its own: the time is the outer task's. Pure.
import { isLaid } from './honest.ts'
import type { Item } from './types'

/** The task this one is done during, if that one is on the day too. Only one level deep. */
export const hostOf = (it: Item, items: Item[]): Item | undefined =>
  it.parent
    ? items.find(
        i =>
          i.id === it.parent &&
          i !== it &&
          !i.draft &&
          i.status !== 'dropped' &&
          !(i.parent && i.parent !== it.id),
      )
    : undefined

/** Does it sit inside another task? One that is still to do when the outer one is over stands on its own again. */
export const isInside = (it: Item, items: Item[]): boolean => {
  const h = hostOf(it, items)
  return !!h && (it.status !== 'todo' || h.status === 'todo')
}
/** What sits inside a task, in the order of the day. */
export const insideOf = (host: Item, items: Item[]): Item[] =>
  items.some(i => i.parent === host.id)
    ? items.filter(i => i.parent === host.id && i.status !== 'dropped' && !i.draft && isInside(i, items))
    : []
/** The tasks that have a place of their own on the day. */
export const topLevel = (items: Item[]): Item[] =>
  items.some(i => i.parent) ? items.filter(i => !isInside(i, items)) : items

/** Copies of tasks that got new ids: what is inside what stays so. One whose outer task didn't come stands alone. */
export function keepInside(copies: Item[], idOf: Map<string, string>) {
  for (const c of copies) {
    const host = c.parent && idOf.get(c.parent)
    if (host) c.parent = host
    else delete c.parent
  }
}

/** The outer task is done, and so is what went on during it. Returns what this finished. */
export function finishInside(host: Item, items: Item[], now: number): Item[] {
  const kids = items.filter(i => i.parent === host.id && i.status === 'todo' && !i.draft)
  for (const k of kids) tickKid(k, true, now)
  return kids
}
/** Tick or untick something inside another task. Its time was never measured, and nothing pretends it was. */
export function tickKid(k: Item, on: boolean, now: number) {
  if (on) {
    k.status = 'done'
    k.doneAt = now
    k.early = true
    k.startAt = null
    if (k.reps) k.repsDone = k.reps
  } else {
    k.status = 'todo'
    delete k.doneAt
    delete k.early
    if (k.reps) k.repsDone = 0
  }
}
/** A task was finished at another moment than thought: what was finished along with it goes with it. */
export function setDoneAt(it: Item, items: Item[], at: number) {
  for (const k of items) if (k.parent === it.id && k.early && k.doneAt === it.doneAt) k.doneAt = at
  it.doneAt = at
}
/** What was finished along with a task, for when that is taken back. */
export const doneWith = (it: Item, items: Item[]): Item[] =>
  items.filter(
    k => k.parent === it.id && k.status === 'done' && k.early && !!k.doneAt && k.doneAt === it.doneAt,
  )

/** The task whose soft time ("around 19:00") has come and that nobody was asked about yet. Not the one going on. */
export const softDue = (items: Item[], now: number, goingId?: string): Item | undefined =>
  items.find(
    i =>
      !!i.around &&
      !i.at &&
      i.status === 'todo' &&
      !i.draft &&
      !i.nudged &&
      // a time nobody said is nothing to be reminded of
      !isLaid(i) &&
      i.id !== goingId &&
      i.around <= now &&
      !isInside(i, items),
  )
