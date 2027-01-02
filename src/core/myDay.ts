// My day: the day tapped together from tiles. Which tiles there are, where a tap puts something, and what the main
// button does. The times come from core/start.ts. Pure: the days and the moment come from the caller.
import { CATS } from './content'
import { kindOf } from './filter'
import { isFreeTime } from './freetime'
import { plainTpl, template, type FirstThing } from './handover'
import { topLevel } from './inside'
import { isOptional, setOptional } from './kind'
import { joinNew, makeQuick } from './meal'
import { mkAll, title } from './plan'
import { fitDone, fitIn, type LayDay } from './sense'
import { setDone, tidyStart } from './start'
import type { CardTpl, Day, Item } from './types'

/** Where the next tap lands: above the now line (done) or below it (to come). */
export type Side = 'done' | 'next'

/** What nearly everybody does, the most usual first, each with the minute of the day it is usually done at. */
export const EVERYBODY: readonly [id: string, minute: number][] = [
  ['teeth', 465],
  ['shower', 450],
  ['brk', 480],
  ['lunch', 750],
  ['dinner', 1140],
  ['work', 540],
  ['walk', 900],
  ['read', 1290],
  ['groceries', 1080],
  ['tv', 1260],
  ['clean', 1110],
  ['gym', 1050],
  ['cooking', 1095],
  ['teeth', 1370],
  ['coffee', 510],
  ['shower', 1350],
  ['youtube', 1275],
  ['games', 1265],
]
/** What fits at any hour, when there is room for more tiles. */
const ANYTIME = [
  'vitamins',
  'med',
  'stretch',
  'tidy',
  'dishes',
  'laundry',
  'messages',
  'email',
  'anki',
  'study',
  'water',
  'trash',
  'journal',
  'skincare',
  'plants',
  'music',
  'call',
  'errands',
]
/** How many tiles there are at once, where nobody says otherwise. */
export const TILES = 12

/** The groups of tiles in simple words, in the order they are offered in, and what of CATS is in each. */
export const GROUPS: Record<string, { name: string; ic: string; of: string[] }> = {
  Morning: { name: 'Morning', ic: '☀️', of: ['Hygiene', 'Mind'] },
  Food: { name: 'Food', ic: '🍎', of: ['Food & cooking'] },
  Move: { name: 'Move', ic: '🏃', of: ['Movement'] },
  Learn: { name: 'Learn', ic: '📚', of: ['Study'] },
  Work: { name: 'Work', ic: '💼', of: ['Work'] },
  Home: { name: 'Home', ic: '🏠', of: ['Home', 'Errands'] },
  People: { name: 'People', ic: '💬', of: ['Social'] },
  Make: { name: 'Make', ic: '🎨', of: ['Creative'] },
  Free: { name: 'Free time', ic: '🎮', of: ['Rest', 'Screens'] },
}
export const groupIds = (group: string) =>
  CATS.flatMap(([g, ids]) => (GROUPS[group]?.of.includes(g) ? ids : []))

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
/** Getting up is at seven for the times in EVERYBODY. */
const WAKE = 420
export interface TileAsk {
  side: Side
  now: number
  wake?: number
  /** how often it is on the other half of the day already */
  there?: (id: string) => number
}
/** How far from now something may usually be done and still be offered: before it in what is to come, after it in what is over. */
const LATE = 90,
  EARLY = 30
/** Early in the day little was done: the first things of a morning are there all the same. */
const LEAST = 3
/** So many of the tiles are for what was only chosen last time. */
const NEW = 4
/**
 * The tiles of one step: what this person does most at this time of day, topped up with what nearly everybody does, in
 * the order of a day. Something chosen once from further down is among them the next time.
 */
export function tilesFor(days: Day[], o: TileAsk, max = TILES): FirstThing[] {
  type Seen = { id: string; min: number; n: number; f: () => FirstThing | null; last: boolean }
  const seen = new Map<string, { n: number; at: number[]; it: Item; date: string; nth: number }>()
  let lastDay = ''
  for (const d of days) {
    const times = new Map<string, number>()
    for (const it of d.items) {
      if (it.draft || it.kind === 'fill' || isFreeTime(it)) continue
      const id = kindOf(it),
        nth = (times.get(id) ?? 0) + 1
      if (nth > 2) continue
      times.set(id, nth)
      const k = id + '#' + nth,
        was = seen.get(k) ?? { n: 0, at: [], it, date: '', nth }
      seen.set(k, was)
      if (d.date >= was.date) Object.assign(was, { it, date: d.date })
      was.n++
      const at = it.startAt || it.at || (it.early ? 0 : it.doneAt)
      if (at) was.at.push(minuteOf(at))
    }
    if (times.size && d.date > lastDay) lastDay = d.date
  }
  const clock = minuteOf(o.now),
    // somebody who got up late is still at the beginning of their day
    since = o.wake ? Math.min(clock, WAKE + Math.round((o.now - o.wake) / 60_000)) : clock,
    fits = (min: number, now: number) =>
      o.side === 'done' ? min <= now + EARLY : now < 720 || min >= now - LATE,
    usual = (id: string) => EVERYBODY.find(([x]) => x === id)?.[1],
    mid = (l: number[], id: string) => l.sort((a, b) => a - b)[l.length >> 1] ?? usual(id) ?? 720,
    mine: Seen[] = [...seen]
      .map(([k, s]) => {
        const id = k.slice(0, k.lastIndexOf('#'))
        return {
          id,
          nth: s.nth,
          min: mid(s.at, id),
          n: s.n,
          last: s.date === lastDay,
          f: () => ({ id, name: title(s.it), tpl: plainThing(plainTpl(s.it)) }),
        }
      })
      .filter(
        x => (o.there?.(x.id) ?? 0) < x.nth && (fits(x.min, clock) || (since < clock && fits(x.min, since))),
      )
      .sort((a, b) => b.n - a.n || +b.last - +a.last || (a.id < b.id ? -1 : 1)),
    out = new Map<string, Seen>()
  for (const x of mine) if (!out.has(x.id)) out.set(x.id, x)
  // the most usual ones, and a few places for what was new last time
  const all = [...out.values()],
    top = all.slice(0, max),
    fresh = all
      .slice(max)
      .filter(x => x.last)
      .slice(0, NEW)
  const list: { id: string; min: number; f: FirstThing }[] = []
  for (const x of top.slice(0, max - fresh.length).concat(fresh)) {
    const f = x.f()
    if (f) list.push({ id: x.id, min: x.min, f })
  }
  const nth = new Map<string, number>()
  for (const [id, min] of EVERYBODY) {
    nth.set(id, (nth.get(id) ?? 0) + 1)
    if (list.length >= max) break
    if (list.some(x => x.id === id) || (o.there?.(id) ?? 0) >= nth.get(id)! || !fits(min, since)) continue
    const f = thingOf(id)
    if (f) list.push({ id, min, f })
  }
  for (const [id, min] of EVERYBODY) {
    if (list.length >= LEAST) break
    const f = list.some(x => x.id === id) || o.there?.(id) ? null : thingOf(id)
    if (f) list.push({ id, min, f })
  }
  list.sort((a, b) => a.min - b.min)
  for (const id of ANYTIME) {
    if (list.length >= max) break
    const f = list.some(x => x.id === id) || o.there?.(id) ? null : thingOf(id)
    if (f) list.push({ id, min: 0, f })
  }
  return list.map(x => x.f)
}

/** One of these a day is enough: a second tap shows where it is. Everything else may be there twice. */
const ONCE = new Set(['brk', 'lunch', 'dinner'])
/** What is on the day already, when another one of it makes no sense. */
export const alreadyThere = (d: Day, id: string) =>
  ONCE.has(id) ? d.items.find(i => !i.draft && i.status !== 'dropped' && kindOf(i) === id) : undefined

/** Is it an optional thing anyway, without anybody saying so? */
export const freeByName = (it: Item) => {
  const t = template(kindOf(it))
  return !!t && isOptional(mkAll(t, new Set())[0])
}
/** Puts a thing on the day: the last of what is done, or the last of what is to come. Returns the task. */
export function addThing(d: Day, t: CardTpl, side: Side, now: number, lay?: LayDay): Item {
  const add = mkAll(plainThing(t), new Set(d.items.map(i => i.id)), d.date)
  d.items.push(...add)
  makeQuick(add[0])
  if (side === 'done') {
    setDone(d.items, add[0], true, now)
    for (const it of add) it.logged = true
    if (lay && !d.tapped) fitDone(d, add[0].id, lay)
  }
  // in an order of their own it goes where it belongs; a day nobody has put in order is laid out as a whole
  else if (lay && !d.tapped) fitIn(d, add[0].id, lay)
  // somebody put the done/ mark further up: what comes after it is optional
  const mark = d.items.findIndex(i => i.id === d.doneAfter)
  if (side === 'next' && mark >= 0 && d.items.indexOf(add[0]) > mark) setOptional(add[0], true)
  joinNew(d, add[0])
  tidyStart(d, now)
  return add[0]
}

/** Nothing is on it, neither done nor to come. */
export const isBare = (d: Pick<Day, 'items'>) => !d.items.some(i => !i.draft && i.status !== 'dropped')
/** 0 is the start screen, before the four steps. */
export type Step = 0 | 1 | 2 | 3 | 4
/** The step the day opens with: a plan made elsewhere only has to be looked at. */
export const firstStep = (d: Day): 0 | 1 | 4 =>
  isBare(d) ? 0 : !d.tapped && topLevel(d.items).some(i => i.status === 'todo' && !i.draft) ? 4 : 1
/**
 * The step this device was on, if it still fits the day. `full`: there was something on the day then. A day that was
 * emptied since, here or on another device, begins again.
 */
export const stepFor = (d: Day, was?: { n: Step; full?: boolean } | null): Step =>
  !was ? firstStep(d) : isBare(d) && (was.full || was.n > 2) ? 0 : was.n || (isBare(d) ? 0 : firstStep(d))

/** What the main button does: nothing yet, start the day, or keep a day on which everything is done. */
export function mainStep(d: Day): 'none' | 'start' | 'save' {
  const items = topLevel(d.items).filter(i => !i.draft && i.status !== 'dropped')
  return items.some(i => i.status === 'todo') ? 'start' : items.length ? 'save' : 'none'
}
