// My day: the day tapped together from tiles. Which tiles there are, where a tap puts something, and what the main
// button does. The times come from core/start.ts. Pure: the days and the moment come from the caller.
import { CATS } from './content'
import { kindOf } from './filter'
import { isFreeTime } from './freetime'
import { plainTpl, template, type FirstThing } from './handover'
import { topLevel } from './inside'
import { mkAll, title } from './plan'
import { fitIn, type LayDay } from './sense'
import { setDone, tidyStart } from './start'
import type { CardTpl, Day, Item } from './types'

/** Where the next tap lands: above the now line (done) or below it (to come). */
export type Side = 'done' | 'next'

/** What nearly everybody does, in the order of a day; the minute says where one stands among a person's own things. */
export const EVERYBODY: readonly [id: string, minute: number][] = [
  ['shower', 450],
  ['teeth', 465],
  ['brk', 480],
  ['work', 540],
  ['lunch', 750],
  ['walk', 900],
  ['gym', 1050],
  ['groceries', 1080],
  ['cooking', 1110],
  ['dinner', 1140],
  ['clean', 1200],
  ['read', 1290],
]
/** How many tiles the first group has, and after how many days it is the person's own. */
export const TILES = 12
const DAYS = 3

/** The groups of activities in simple words. Each has its activities in CATS. */
export const GROUP_WORDS: Record<string, { name: string; ic: string }> = {
  Hygiene: { name: 'Wash', ic: '🚿' },
  Home: { name: 'Home', ic: '🏠' },
  'Food & cooking': { name: 'Food', ic: '🍎' },
  Movement: { name: 'Move', ic: '🏃' },
  Mind: { name: 'Mind', ic: '🧘' },
  Study: { name: 'Learn', ic: '📚' },
  Work: { name: 'Work', ic: '💼' },
  Creative: { name: 'Make', ic: '🎨' },
  Social: { name: 'People', ic: '💬' },
  Errands: { name: 'Errands', ic: '🛍️' },
  Rest: { name: 'Rest', ic: '🛋️' },
  Screens: { name: 'Screens', ic: '📺' },
}
export const groupIds = (group: string) => CATS.find(([g]) => g === group)?.[1] ?? []

/** One plain thing: reading is one sitting here, not three rounds. */
export const plainThing = (t: CardTpl): CardTpl => (t.k === 'read' && t.reps == null ? { ...t, reps: 0 } : t)
export const thingOf = (id: string): FirstThing | null => {
  const tpl = template(id)
  return tpl && { id, name: tpl.t, tpl: plainThing(tpl) }
}

const minuteOf = (t: number) => {
  const d = new Date(t),
    m = d.getHours() * 60 + d.getMinutes()
  // past midnight is late, not early
  return m < 240 ? m + 1440 : m
}
/**
 * The first group of tiles: what this person finished on two days at least, the most usual ones, topped up with what
 * nearly everybody does, in the order of their day. Until there are a few days it is the same for everybody.
 */
export function usualTiles(days: Day[], max = TILES): FirstThing[] {
  const seen = new Map<string, { n: number; at: number[]; it: Item; date: string }>()
  let whole = 0
  for (const d of days) {
    const here = new Set<string>()
    for (const it of d.items) {
      if (it.status !== 'done' || it.draft || it.kind === 'fill' || isFreeTime(it)) continue
      const k = kindOf(it),
        was = seen.get(k) ?? { n: 0, at: [], it, date: '' }
      seen.set(k, was)
      if (d.date >= was.date) Object.assign(was, { it, date: d.date })
      if (!here.has(k)) was.n++
      here.add(k)
      const at = it.startAt || (it.early ? 0 : it.doneAt)
      if (at) was.at.push(minuteOf(at))
    }
    if (here.size) whole++
  }
  const mine =
      whole < DAYS
        ? []
        : [...seen]
            .filter(([, s]) => s.n > 1)
            .sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1))
            .slice(0, max),
    usual = new Map(EVERYBODY),
    at = (id: string, l: number[]) => {
      const v = l.slice().sort((a, b) => a - b)
      return v.length ? v[v.length >> 1] : (usual.get(id) ?? 720)
    },
    out = mine.map(([id, s]) => ({
      min: at(id, s.at),
      f: { id, name: title(s.it), tpl: plainThing(plainTpl(s.it)) },
    }))
  for (const [id, min] of EVERYBODY) {
    if (out.length >= max) break
    const f = out.some(o => o.f.id === id) ? null : thingOf(id)
    if (f) out.push({ min, f })
  }
  return out.sort((a, b) => a.min - b.min).map(o => o.f)
}

/** One of these a day is enough: a second tap shows where it is. Everything else may be there twice. */
const ONCE = new Set(['brk', 'lunch', 'dinner'])
/** What is on the day already, when another one of it makes no sense. */
export const alreadyThere = (d: Day, id: string) =>
  ONCE.has(id) ? d.items.find(i => !i.draft && i.status !== 'dropped' && kindOf(i) === id) : undefined

/** In the morning the day is still to come; later it begins with what was done so far, unless something is planned. */
export const firstSide = (d: Day, now: number): Side =>
  new Date(now).getHours() < 12 || topLevel(d.items).some(i => i.status === 'todo' && !i.draft)
    ? 'next'
    : 'done'

/** Is it an optional thing anyway, without anybody saying so? */
export const freeByName = (it: Item) => {
  const t = template(kindOf(it))
  return !!t && mkAll(t, new Set())[0].prio === 'routine'
}
/** Puts a thing on the day: the last of what is done, or the last of what is to come. Returns the task. */
export function addThing(d: Day, t: CardTpl, side: Side, now: number, lay?: LayDay): Item {
  const add = mkAll(plainThing(t), new Set(d.items.map(i => i.id)), d.date),
    last = topLevel(d.items)
      .filter(i => i.status === 'todo' && !i.draft)
      .at(-1)
  // somebody put the done/ mark further up: what comes after it is free time
  if (side === 'next' && last?.prio === 'routine' && !last.prioGuess && !freeByName(last))
    add[0].prio = 'routine'
  d.items.push(...add)
  if (side === 'done') {
    setDone(d.items, add[0], true, now)
    for (const it of add) it.logged = true
  }
  // in an order of their own it goes where it belongs; a day nobody has put in order is laid out as a whole
  else if (lay && !d.tapped) fitIn(d, add[0].id, lay)
  tidyStart(d, now)
  return add[0]
}

/** What the main button does: nothing yet, start the day, or keep a day on which everything is done. */
export function mainStep(d: Day): 'none' | 'start' | 'save' {
  const items = topLevel(d.items).filter(i => !i.draft && i.status !== 'dropped')
  return items.some(i => i.status === 'todo') ? 'start' : items.length ? 'save' : 'none'
}
