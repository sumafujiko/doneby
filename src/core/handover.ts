// Which text the AI gets, and what a day usually begins with. One button, three handovers: a day that hasn't begun
// ('fresh'), the rest of a day that is under way with nothing left on it ('rest'), and a plan to change ('change').
// The app picks; nobody is asked. Pure: the days and "today" come from the caller.
import { DEF, EXTRAS } from './content'
import { kindOf } from './filter'
import { isFreeTime } from './freetime'
import { isInside, topLevel } from './inside'
import { findModule, moduleIdOf } from './modules'
import { title } from './plan'
import type { CardTpl, Day, Item } from './types'

export type Handover = 'fresh' | 'rest' | 'change'
export interface FirstThing {
  id: string
  name: string
  tpl: CardTpl
}
/** How many are offered, and how many of them still count as "only how it begins". */
export const FIRSTS = 6
const FEW = 3
/** What nearly everybody begins with, until the days say something else. */
const COMMON = ['shower', 'teeth', 'brk', 'coffee', 'walk', 'stretch']

const template = (id: string): CardTpl | null => {
  const d = DEF[id],
    x = d ? null : EXTRAS.find(e => e.id === id)
  if (d) return { k: id, t: d.t, m: d.m ?? 15, w: d.w ?? 'minor', ic: d.ic } as CardTpl
  return x ? { ...x } : null
}
const began = (i: Item) => i.startAt || i.doneAt || Infinity

/**
 * What this person's days begin with: the first things finished on each day, the usual ones first. Topped up with what
 * nearly everybody does. `days`: any order; only finished tasks count.
 */
export function firstThings(days: Day[], max = FIRSTS): FirstThing[] {
  const seen = new Map<string, { n: number; score: number; it: Item; date: string }>()
  for (const d of days)
    topLevel(d.items)
      .filter(i => i.status === 'done' && !i.draft && !i.at && i.kind !== 'fill' && !isFreeTime(i))
      .sort((a, b) => began(a) - began(b))
      .slice(0, FEW)
      .forEach((it, ix) => {
        const k = kindOf(it),
          was = seen.get(k),
          newer = !was || d.date > was.date
        seen.set(k, {
          n: (was?.n || 0) + 1,
          score: (was?.score || 0) + FEW - ix,
          it: newer ? it : was.it,
          date: newer ? d.date : was.date,
        })
      })
  const out: FirstThing[] = [...seen]
    // once is no habit
    .filter(([, s]) => s.n > 1)
    .sort((a, b) => b[1].score - a[1].score || (a[0] < b[0] ? -1 : 1))
    .slice(0, max)
    .map(([id, { it }]) => {
      const m = findModule(moduleIdOf(it))
      return {
        id,
        name: title(it),
        // the activity and how long it is; not that day's book, notes, people or ticks
        tpl: {
          k: it.k,
          t: it.t,
          m: it.m,
          w: it.w,
          ic: it.ic || m?.icon || '',
          ...(it.kind ? { kind: it.kind } : {}),
          ...(it.type ? { type: it.type } : {}),
          ...(it.reps ? { reps: it.reps } : {}),
          ...(it.prio ? { prio: it.prio } : {}),
        },
      }
    })
  for (const id of COMMON) {
    if (out.length >= max) break
    const tpl = template(id)
    if (tpl && !out.some(o => o.id === id)) out.push({ id, name: tpl.t, tpl })
  }
  return out
}

/** Which of the three this day needs. `running`: a clock is on, or was. */
export function handoverFor(d: Day, firsts: string[], running = false): Handover {
  const items = d.items.filter(i => !i.draft && i.status !== 'dropped'),
    open = items.filter(i => i.status === 'todo' && !isInside(i, d.items)),
    begun = running || items.some(i => i.status === 'done' || i.repsDone || i.startAt)
  if (!begun && open.length <= FEW && open.every(i => firsts.includes(kindOf(i)))) return 'fresh'
  return open.length ? 'change' : 'rest'
}
