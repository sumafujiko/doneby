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
/** How many are offered, and so how many things can be only "how it begins"; how many of a day count as its first. */
export const FIRSTS = 6
const FEW = 3
/** What nearly everybody begins with, until the days say something else. */
const COMMON = ['shower', 'teeth', 'brk', 'coffee', 'walk', 'stretch']

export const template = (id: string): CardTpl | null => {
  const d = DEF[id],
    x = d ? null : EXTRAS.find(e => e.id === id)
  if (d) return { k: id, t: d.t, m: d.m ?? 15, w: d.w ?? 'minor', ic: d.ic } as CardTpl
  return x ? { ...x } : null
}
/** The activity and how long it is; not that day's book, notes, people or ticks. */
export const plainTpl = (it: Item): CardTpl => ({
  k: it.k,
  t: it.t,
  m: it.m,
  w: it.w,
  ic: it.ic || findModule(moduleIdOf(it))?.icon || '',
  ...(it.kind ? { kind: it.kind } : {}),
  ...(it.type ? { type: it.type } : {}),
  ...(it.reps ? { reps: it.reps } : {}),
  ...(it.prio ? { prio: it.prio } : {}),
})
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
      return {
        id,
        name: title(it),
        tpl: plainTpl(it),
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
    // going on: something else than how it began
    begun = running || items.some(i => i.repsDone || (i.status !== 'done' && i.startAt))
  if (!begun && items.length <= FIRSTS && items.every(i => firsts.includes(kindOf(i)))) return 'fresh'
  return open.length ? 'change' : 'rest'
}

/** What nearly everybody does now and then, until the days say something else. */
const NOW_AND_THEN = ['walk', 'read', 'study', 'tidy', 'exercise', 'cooking', 'project', 'music']
/**
 * What this person finishes most often, as things to pick: twice at least, topped up with common ones. The length is
 * the one of the last time. What was inside something, free time and what fills a gap are not things to pick.
 */
export function oftenDone(days: Day[], max = 8): FirstThing[] {
  const seen = new Map<string, { n: number; it: Item; date: string }>()
  for (const d of days)
    for (const it of topLevel(d.items)) {
      if (it.status !== 'done' || it.draft || it.kind === 'fill' || isFreeTime(it)) continue
      const k = kindOf(it),
        was = seen.get(k)
      if (!was || d.date > was.date) seen.set(k, { n: (was?.n || 0) + 1, it, date: d.date })
      else was.n++
    }
  const out: FirstThing[] = [...seen]
    .filter(([, s]) => s.n > 1)
    .sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1))
    .slice(0, max)
    .map(([id, { it }]) => ({ id, name: title(it), tpl: plainTpl(it) }))
  for (const id of NOW_AND_THEN) {
    const tpl = out.length < max && !out.some(o => o.id === id) ? template(id) : null
    if (tpl) out.push({ id, name: findModule(id)?.name || tpl.t, tpl })
  }
  return out
}
