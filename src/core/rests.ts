// Breaks between tasks. A new day has none by itself: only work, study or sport straight after another such thing gets
// five minutes. A length chosen in Settings holds for everything, and what a person or a plan set on a task stays. Pure.
import { CATS } from './content'
import { kindOf } from './filter'
import { topLevel } from './inside'
import { activityFor } from './card'
import type { Day, Item } from './types'

/** Minutes between two things that take effort. */
const REST = 5
const CALM = new Set(['walk', 'stretch', 'email'])
const HARD = new Set(
  CATS.flatMap(([g, ids]) => (['Study', 'Work', 'Movement'].includes(g) ? ids : [])).filter(
    x => !CALM.has(x),
  ),
)
export const takesEffort = (it: Item) =>
  it.kind !== 'fill' && (HARD.has(kindOf(it)) || HARD.has(activityFor(it.t) ?? ''))

/** What a new day saves: the length chosen in Settings, else none. */
export const newGap = (chosen?: number) => chosen ?? 0

/**
 * Puts the short breaks where they belong now, and takes them from where they no longer do. `gbl` says that the app set
 * it: another value on the task is the person's own. A day from before, or one with breaks of its own, stays as it is.
 */
export function setRests(d: Day, chosen?: number) {
  if (d.gap !== 0 || chosen !== undefined) {
    for (const it of d.items)
      if (it.gbl !== undefined) {
        if (it.gb === it.gbl) delete it.gb
        delete it.gbl
      }
    return
  }
  let was: Item | undefined
  for (const it of topLevel(d.items)) {
    if (it.draft || it.status === 'dropped') continue
    if (it.status === 'todo') {
      if (it.gbl !== undefined && it.gb !== it.gbl) delete it.gbl
      const own = it.gb !== undefined && it.gbl === undefined
      if (!own) {
        if (was && typeof it.at !== 'number' && takesEffort(was) && takesEffort(it)) it.gb = it.gbl = REST
        else {
          delete it.gb
          delete it.gbl
        }
      }
    }
    was = it
  }
}
