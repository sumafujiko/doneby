// Where a new task goes when nobody says where: at the end of what has to be done, before the optional things that close
// the day. After them it would move "done by" by all of their time. No DOM.
import { isInside } from './inside.ts'
import { isOptional } from './kind.ts'
import type { Day, Item } from './types'

const begun = (i: Item) => !!i.startAt || !!i.held || !!i.repsDone || !!i.count

/** The place in the list for `add`. `running`: the task whose clock goes. */
export function endPlace(d: Pick<Day, 'items' | 'blocks'>, add: Item, running?: string): number {
  const end = d.items.length
  if (isOptional(add, d.blocks)) return end
  let at = end
  for (let n = end - 1; n >= 0; n--) {
    const i = d.items[n]
    if (i.status !== 'todo' || i.draft || isInside(i, d.items)) continue
    if (!isOptional(i, d.blocks) || i.id === running || begun(i)) break
    at = n
  }
  return at
}
/**
 * Before something with a fixed time there is often room: "call the bank" after "lunch at 12" belongs before lunch, when
 * it is 9 o'clock. The place of the first fixed time that `add` still fits in front of, or -1. `mins`: how long a task
 * still takes, breaks between its sets included.
 */
export function roomBefore(
  d: Pick<Day, 'items'>,
  add: Item,
  o: { now: number; gap: number; mins: (i: Item) => number; running?: string },
): number {
  if (add.at) return -1
  let t = o.now
  for (const [n, i] of d.items.entries()) {
    if (i.status !== 'todo' || i.draft || isInside(i, d.items)) continue
    if (i.at && i.id !== o.running && !begun(i) && t + (o.mins(add) + o.gap) * 60_000 <= i.at) return n
    t = Math.max(t, i.at || 0) + (o.mins(i) + o.gap) * 60_000
  }
  return -1
}
/** Put these on the day there, in their order. */
export function addAtEnd(d: Pick<Day, 'items' | 'blocks'>, items: Item[], running?: string) {
  if (items.length) d.items.splice(endPlace(d, items[0], running), 0, ...items)
}
