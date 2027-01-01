// Cards and rows that look the same are not drawn again, and their buttons hold the task they were drawn for. When a plan
// was pasted, saved in Edit or came from another device, the day has new task objects: a button of an old card would
// tick a task nobody sees any more. Every render asks here first. Pure, no DOM.
import type { Item } from './types'

let last = new Map<string, Item>(),
  n = 0
/** Is a task that was drawn another object now? Then everything is drawn again. */
export function replaced(items: readonly Item[]): boolean {
  const was = last
  last = new Map(items.map(i => [i.id, i]))
  const yes = items.some(i => was.has(i.id) && was.get(i.id) !== i)
  if (yes) n++
  return yes
}
/** Part of what a card is compared by. */
export const freshness = () => n
