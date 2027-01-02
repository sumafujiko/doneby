// What decides when the day is done: the big one (gold) and everything that stands before it; without one, the done/
// mark where somebody put it, else the last thing that is no meal and no leisure. What comes after it never moves the
// time. Every "done by" in the app asks here (plan.ts finish, exchange.ts). Pure.
import { ownColour } from './colours'
import { isFreeTime } from './freetime'
import { isOptional, setOptional } from './kind'
import { isLeisureName } from './leisure'
import { freeByNature, moduleIdOf } from './modules'
import { title } from './plan'
import type { Day, Item } from './types'

type Marked = Pick<Day, 'blocks' | 'doneAfter' | 'startedAt'>
/** A meal, a game, a film, or something that was said to be optional. */
export const isAside = (it: Item, d: Pick<Day, 'blocks'>) =>
  isOptional(it, d.blocks) || isLeisureName(title(it), moduleIdOf(it))

/**
 * Which open tasks the done-by time is about, in the order of the day; the last of them decides it. `items`: the day's
 * tasks in order, `open`: those that are still to do. `over`: what it was about is done, `at`: when.
 */
export function deciding(
  items: Item[],
  open: Item[],
  d: Marked,
): { open: Item[]; over: boolean; at?: number } {
  const all = items.filter(i => !i.draft && !i.parent && !isFreeTime(i)),
    isOpen = new Set(open),
    // logged afterwards, it was never what the day was for
    was = (i: Item) => i.status === 'done' && !i.logged,
    last = (test: (i: Item) => boolean) => all.reduce((n, i, k) => (test(i) ? k : n), -1),
    upTo = (k: number) => all.slice(0, k + 1).filter(i => isOpen.has(i)),
    mark = d.doneAfter ? last(i => i.id === d.doneAfter && (isOpen.has(i) || i.status !== 'todo')) : -1,
    big = mark >= 0 ? mark : last(i => i.prio === 'anchor' && (isOpen.has(i) || was(i)))
  if (big >= 0) {
    const l = upTo(big)
    return l.length
      ? { open: l, over: false }
      : { open: l, over: true, at: Math.max(0, ...all.slice(0, big + 1).map(i => i.doneAt || 0)) }
  }
  // cooking is a meal, but the kitchen that is cleaned meanwhile is not
  const inside = (i: Item) =>
      items.some(c => c.parent === i.id && c.status === 'todo' && !c.draft && !isAside(c, d)),
    real = last(i => isOpen.has(i) && (!isAside(i, d) || inside(i)))
  if (real >= 0) return { open: upTo(real), over: false }
  if (d.startedAt && all.some(i => was(i) && !isAside(i, d))) return { open: [], over: true }
  // nothing but meals: the last of them
  return { open: upTo(last(i => isOpen.has(i) && !isOptional(i, d.blocks))), over: false }
}

/** What a mark that was put by hand had made optional counts again. */
function unmark(d: Day) {
  const at = d.items.findIndex(i => i.id === d.doneAfter)
  if (at >= 0)
    for (const i of d.items.slice(at + 1))
      if (i.status === 'todo' && i.prio && !freeByNature(i)) setOptional(i, false, d.blocks)
  delete d.doneAfter
}
const decides = (d: Day, it: Item) =>
  d.doneAfter
    ? d.doneAfter === it.id
    : d.items.filter(i => i.prio === 'anchor' && !i.draft && i.status !== 'dropped' && !i.logged).at(-1) ===
      it
/** It is being finished: when it was what decides, and something that stood before it isn't done yet, that decides now. */
export function passMark(d: Day, it: Item) {
  if (!decides(d, it)) return
  const before = d.items
    .slice(0, d.items.indexOf(it))
    .filter(i => i.status === 'todo' && !i.draft && !i.parent && !isFreeTime(i))
  if (before.length) d.doneAfter = before.at(-1)!.id
}
/** It is still to do after all: a big one decides again. */
export const takeMark = (d: Day, it: Item) => {
  if (it.prio === 'anchor') delete d.doneAfter
}
/** The done/ mark, put after this task by hand: what comes after it is optional. `order`: the open ones, by the clock. */
export function markAfter(d: Day, id: string, order: string[]) {
  const it = d.items.find(i => i.id === id),
    from = order.indexOf(id)
  if (!it || from < 0) return
  unmark(d)
  d.doneAfter = id
  setOptional(it, false, d.blocks)
  for (const i of d.items)
    if (i.status === 'todo' && order.indexOf(i.id) > from) setOptional(i, true, d.blocks)
}
/** This is the big one today, or it isn't any more. There is one: another one gets its own colour back. */
export function setBig(d: Day, id: string, on: boolean, guess = false) {
  for (const i of d.items)
    if (i.prio === 'anchor' && i.status === 'todo' && (i.id !== id || !on)) setColour(i, ownColour(i))
  const it = d.items.find(i => i.id === id)
  if (!it || !on) return
  paint(d, it, 'anchor')
  if (guess) it.prioGuess = true
}
/** A colour says how big a deal a task is, and nothing else: whether it is optional stays as it was. */
function setColour(it: Item, prio: string, blocks?: Day['blocks']) {
  const free = isOptional(it, blocks)
  it.prio = prio
  delete it.prioGuess
  setOptional(it, free, blocks)
}
/** Gives a task a colour. The big one is never optional, and done by follows it. */
export function paint(d: Day, it: Item, prio: string) {
  setColour(it, prio, d.blocks)
  if (prio !== 'anchor') return
  unmark(d)
  setOptional(it, false, d.blocks)
}

const KNOWN = 3
/** What is usually this person's big one, when their days make it clear: on most days it was there, and a few times. */
export function usualBig(d: Day, days: Day[], kind: (i: Item) => string): Item | undefined {
  const there = new Map<string, number>(),
    gold = new Map<string, number>()
  for (const x of days) {
    const ids = new Set<string>(),
      big = new Set<string>()
    for (const i of x.items) {
      if (i.draft || i.status === 'dropped') continue
      ids.add(kind(i))
      if (i.prio === 'anchor') big.add(kind(i))
    }
    for (const id of ids) there.set(id, (there.get(id) ?? 0) + 1)
    for (const id of big) gold.set(id, (gold.get(id) ?? 0) + 1)
  }
  const sure = d.items
    .filter(i => i.status === 'todo' && !i.draft && !i.parent)
    .map(i => ({ i, n: gold.get(kind(i)) ?? 0, of: there.get(kind(i)) ?? 0 }))
    .filter(x => x.n >= KNOWN && x.n * 2 > x.of)
    .sort((a, b) => b.n - a.n)
  return sure[0] && sure[0].n > (sure[1]?.n ?? 0) ? sure[0].i : undefined
}
