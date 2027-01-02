// What was written down after it was done. It is part of the day, of History and of Stats, but it was never planned: no
// trophy and no streak comes from it, and a day that was only logged goes on until the person ends it or it is over. Pure.
import type { Day, Item } from './types'

/**
 * Marks what is done and wasn't on the day before (`had`: the ids that were). What is open again loses the mark: it is
 * planned now.
 */
export function markLogged(items: Item[], had: ReadonlySet<string>) {
  for (const it of items)
    if (it.status === 'todo') delete it.logged
    else if (it.status === 'done' && !had.has(it.id)) it.logged = true
}

/**
 * Does the day go on although nothing on it is open? Yes when it was begun by logging: there is no plan that could be
 * finished. It ends when the person says so, or when it is over (bedtime, or the next day).
 */
export const goesOn = (
  d: Pick<Day, 'items' | 'startedAt' | 'plannedEnd' | 'endedAt'>,
  over = false,
): boolean =>
  !over && !!d.startedAt && !d.endedAt && !d.plannedEnd && d.items.some(i => i.status === 'done' && i.logged)
