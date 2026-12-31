// Changing a day by hand before it counts: the steps behind the editable tree of a pasted plan and of "Change my plan".
// Each step works on a copy; the day itself changes only when the person says so (features/edit/change.ts). Pure.
import { addAtEnd } from './addPlace.ts'
import { insideOf, topLevel } from './inside.ts'
import type { Day, Item } from './types'

export interface PlanEdit {
  /** the day as it is */
  base: Day
  /** the day as it would be */
  day: Day
  /** `day` before each step, oldest first (JSON) */
  undo: string[]
}
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
export const planEdit = (base: Day, day: Day = base): PlanEdit => ({
  base: copy(base),
  day: copy(day),
  undo: [],
})

/** Do one step. Returns false, with nothing to undo, when it changed nothing. */
export function step(e: PlanEdit, fn: (day: Day) => void): boolean {
  const was = JSON.stringify(e.day)
  fn(e.day)
  if (JSON.stringify(e.day) === was) return false
  e.undo = [...e.undo, was].slice(-50)
  return true
}
export function stepBack(e: PlanEdit): boolean {
  const was = e.undo.pop()
  if (was) e.day = JSON.parse(was) as Day
  return !!was
}

const find = (d: Day, id: string) => d.items.find(i => i.id === id)
/** The tasks that can be put in another order: still to do, with a place of their own. */
export const movable = (d: Day): Item[] => topLevel(d.items).filter(i => i.status === 'todo' && !i.draft)

/** Off the day, with what is inside it. */
export function snip(d: Day, id: string, now: number) {
  const it = find(d, id)
  if (!it) return
  for (const i of [it, ...insideOf(it, d.items)]) {
    i.status = 'dropped'
    i.droppedAt = now
  }
}
/** Something that was taken off is on the day again, where it stood, with what was inside it. */
export function putBack(d: Day, base: Day, id: string) {
  const was = find(base, id)
  if (!was) return
  for (const b of [was, ...insideOf(was, base.items)]) {
    const mine = find(d, b.id)
    if (mine) {
      if (mine.status !== 'dropped') continue
      d.items[d.items.indexOf(mine)] = copy(b)
      continue
    }
    const before = base.items
      .slice(0, base.items.indexOf(b))
      .filter(x => find(d, x.id))
      .at(-1)
    d.items.splice(before ? d.items.findIndex(x => x.id === before.id) + 1 : 0, 0, copy(b))
  }
}
/** To another place among the tasks still to do: `to` is its number there afterwards. */
export function moveTo(d: Day, id: string, to: number) {
  const open = movable(d),
    from = open.findIndex(i => i.id === id)
  if (from < 0) return
  const at = Math.max(0, Math.min(open.length - 1, to))
  if (at === from) return
  const slots = open.map(i => d.items.indexOf(i)),
    next = open.slice()
  next.splice(at, 0, ...next.splice(from, 1))
  slots.forEach((s, n) => (d.items[s] = next[n]))
}
/** Five minutes at a time, along the fives. */
export function lengthen(d: Day, id: string, dir: 1 | -1) {
  const it = find(d, id)
  if (!it || it.kind === 'fill') return
  const m = dir > 0 ? Math.floor(it.m / 5) * 5 + 5 : Math.ceil(it.m / 5) * 5 - 5
  setLength(d, id, m)
}
export function setLength(d: Day, id: string, m: number) {
  const it = find(d, id)
  if (!it || !Number.isFinite(m)) return
  it.m = Math.min(600, Math.max(5, Math.round(m)))
  delete it.est
}
/** A new task after another one, or as the last one still to do. */
export function insert(d: Day, items: Item[], after?: string) {
  const at = after ? d.items.findIndex(i => i.id === after) : -1
  if (at >= 0) d.items.splice(at + 1, 0, ...items)
  else addAtEnd(d, items)
}
/** On a day that is over: it was done after all, or it wasn't. When exactly isn't known, and nothing pretends it is. */
export function wasDone(d: Day, id: string, on: boolean) {
  const it = find(d, id)
  if (!it) return
  if (on) {
    it.status = 'done'
    delete it.doneAt
    it.early = true
    it.startAt = null
    if (it.reps) it.repsDone = it.reps
  } else {
    it.status = 'todo'
    delete it.doneAt
    delete it.doneAbout
    delete it.early
    delete it.reported
    if (it.reps) it.repsDone = 0
  }
}
