// The times of a day nobody said: asked once before it begins, one at a time, with three likely answers each.
import { knownBy, isGuess, tellEnd, tellLength, tellWake, unsureTimes, wokeGuess } from './honest'
import { topLevel } from './inside'
import type { Day, Item } from './types'

const MIN = 60_000
export interface Rough {
  /** `@up` is waking up */
  id: string
  /** up: when they got up; end: when it ended; len: how long it was, or will take */
  ask: 'up' | 'end' | 'len'
  /** ms, or minutes for a length; the one in the middle is what the day says now */
  answers: number[]
}
const told = (i: Item) => knownBy(i, 'm') === 'told' || knownBy(i, 'e') === 'told'
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)
/** Shorter, as it is, longer. */
const lengths = (m: number) => {
  const a = Math.min(round5(m * 0.6), m - 1),
    b = Math.max(round5(m * 1.5), m + 5)
  return a > 0 ? [a, m, b] : [m, m + 5, m + 10]
}
export function roughTimes(d: Day, now = Date.now()): Rough[] {
  const out: Rough[] = [],
    around = (t: number, by: number) =>
      t + by * MIN <= now ? [t - by * MIN, t, t + by * MIN] : [t - 2 * by * MIN, t - by * MIN, t]
  if (d.wokeAt && wokeGuess(d)) out.push({ id: '@up', ask: 'up', answers: around(d.wokeAt, 30) })
  for (const i of topLevel(d.items)) {
    if (i.draft || i.quick || told(i)) continue
    if (i.status === 'done' && unsureTimes(i)) {
      if (i.doneAt && isGuess(i, 'e')) out.push({ id: i.id, ask: 'end', answers: around(i.doneAt, 15) })
      else if (!i.reps) out.push({ id: i.id, ask: 'len', answers: lengths(i.m) })
    } else if (i.status === 'todo' && i.kind === 'open' && !i.until)
      out.push({ id: i.id, ask: 'len', answers: lengths(i.m) })
  }
  return out
}
/** The answer goes onto the day, and is no guess from then on. */
export function tellRough(d: Day, r: Rough, v: number) {
  if (r.ask === 'up') return tellWake(d, v)
  const i = d.items.find(x => x.id === r.id)
  if (!i) return
  if (r.ask === 'end') tellEnd(d.items, i, v)
  else if (i.status === 'done') tellLength(d.items, i, v)
  else {
    i.m = v
    i.known = { ...i.known, m: ['told', v] }
  }
}
