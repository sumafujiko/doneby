// A plan that comes onto today starts now: nothing that isn't finished stays at a time that has gone by, and what no
// longer fits before bed is named. Pure: works on the day it is given.
import { isRepCard } from './reps'
import { isOpenCounter } from './taskType'
import { atDate, today } from './time'
import type { Day, Item } from './types'

export interface AheadOpts {
  now: number
  /** when this day is over, ms: the end of the night after it */
  ends: number
  /** only these tasks (those the plan brought); all of them without it */
  only?: Set<string>
  /** the task whose timer is running */
  running?: string
}
/** `over`: its time has gone by, it comes when it is its turn. `left`: it is under way, `min` minutes are left. */
export interface Passed {
  item: Item
  kind: 'over' | 'left'
  /** the time it had */
  at: number
  min?: number
}
const DAY = 864e5,
  GRACE = 60_000

/** Has this day come, so that a time on it can have gone by? */
export const hasCome = (date: string, now: number) => atDate('00:00', date) <= now && date <= today()

/** Move what isn't finished out of the past. Changes `day`; returns which tasks lost a fixed time. */
export function comeAhead(day: Day, o: AheadOpts): Passed[] {
  const out: Passed[] = [],
    ends = Math.max(o.ends, o.now)
  for (const it of [...day.items]) {
    if (it.status !== 'todo' || it.draft || it.id === o.running || (o.only && !o.only.has(it.id))) continue
    for (const k of ['at', 'around', 'until'] as const) {
      const t = it[k]
      if (typeof t !== 'number') continue
      // "01:30" said in the evening is tonight, and said after midnight it is this same night
      if (t < o.now - GRACE && t + DAY <= ends) it[k] = t + DAY
      else if (t - DAY >= o.now - GRACE && t > ends) it[k] = t - DAY
    }
    if (it.until && it.until < o.now) delete it.until
    const at = it.at
    // one that was begun keeps its time: it says when it really started
    if (typeof at !== 'number' || at >= o.now - GRACE || it.startAt || it.repsDone || it.count) continue
    delete it.at
    const min = Math.ceil((at + it.m * 60_000 - o.now) / 60_000)
    if (min < 5 || isRepCard(it) || (it.kind && it.kind !== 'clock')) {
      out.push({ item: it, kind: 'over', at })
      continue
    }
    // under way at this moment: what is left of it, and it is what comes first
    it.m = min
    out.push({ item: it, kind: 'left', at, min })
    const rest = day.items.filter(i => i !== it),
      first = rest.findIndex(i => i.status === 'todo' && i.id !== o.running)
    rest.splice(first < 0 ? rest.length : first, 0, it)
    day.items = rest
  }
  if (!day.startedAt && typeof day.planStart === 'number' && day.planStart < o.now) delete day.planStart
  return out
}

/**
 * You woke up at `at`. A day that hasn't been started begins with it: what had a time that has gone by comes in its
 * turn, and the rest of the plan follows from now. Changes `day`; `undo` puts back only what this changed.
 */
export function wakeDay(day: Day, at: number, o: AheadOpts): { passed: Passed[]; undo: (d: Day) => void } {
  const woke = day.wokeAt,
    start = day.planStart,
    had = day.items.map(i => ({ id: i.id, m: i.m, at: i.at, around: i.around, until: i.until }))
  day.wokeAt = at
  let passed: Passed[] = []
  if (!day.startedAt) {
    delete day.planStart
    passed = comeAhead(day, o)
  }
  const back = <T extends object, K extends keyof T>(x: T, k: K, v: T[K] | undefined) => {
    if (v === undefined) delete x[k]
    else x[k] = v
  }
  return {
    passed,
    undo: d => {
      back(d, 'wokeAt', woke)
      if (day.startedAt || d.startedAt) return
      back(d, 'planStart', start)
      const place = new Map(had.map((h, i) => [h.id, i]))
      for (const it of d.items) {
        const h = had[place.get(it.id) ?? -1]
        if (!h || it.status !== 'todo') continue
        it.m = h.m
        for (const k of ['at', 'around', 'until'] as const) back(it, k, h[k])
      }
      // only the order that waking up changed; what was added since stays behind the task it follows
      if (passed.some(p => p.kind === 'left')) {
        let last = -1
        const rank = new Map(d.items.map(i => [i.id, (last = place.get(i.id) ?? last)]))
        d.items = [...d.items].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
      }
    },
  }
}

/** The tasks that end after bedtime, in the order they run (a counter goes on all day, it never has to fit). `ends`: when each one ends. */
export const pastBed = (items: Item[], ends: Record<string, number>, bed: number | undefined): Item[] =>
  bed
    ? items
        .filter(i => i.status === 'todo' && !i.draft && !isOpenCounter(i) && ends[i.id] > bed + GRACE)
        .sort((a, b) => ends[a.id] - ends[b.id])
    : []
