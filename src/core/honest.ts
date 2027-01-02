// Where a time comes from: said by the person, worked out from what they said, guessed, or not known. Measured times are
// in the history record (events.ts) and need no mark. A mark holds only as long as the time it is about stays the same,
// so a time put right by hand is never still called a guess. Pure, no DOM.
import type { Day, Item } from './types'

export type KnownBy = 'told' | 'worked' | 'guess' | 'unknown'
export const KNOWN_BY: KnownBy[] = ['told', 'worked', 'guess', 'unknown']
/** The length (m, minutes), the start and the end (ms) of a task, each with the value the mark is about. */
export type Known = Partial<Record<'m' | 's' | 'e', [KnownBy, number]>>

const VALUE = { m: 'm', s: 'startAt', e: 'doneAt' } as const
/** How a time of a task is known; undefined when it was measured, planned or set by hand. */
export function knownBy(it: Pick<Item, 'm' | 'startAt' | 'doneAt' | 'known'>, k: keyof Known) {
  const x = it.known?.[k]
  return x && x[1] === it[VALUE[k]] ? x[0] : undefined
}
const vague = (by?: KnownBy) => by === 'guess' || by === 'unknown'
/** Nobody said this time, so it must not be counted as if they had. */
export const isGuess = (it: Item, k: keyof Known) => vague(knownBy(it, k))
/** What a time is worth: set or measured, only estimated, or not known at all. `begun`: what is over was measured. */
export function timeState(it: Item, k: 's' | 'e', begun: boolean): 'sure' | 'rough' | 'none' {
  if (it.status !== 'done') return k === 's' && it.at ? 'sure' : 'rough'
  const by = knownBy(it, k)
  return by === 'unknown' ? 'none' : by === 'told' || (by !== 'guess' && begun) ? 'sure' : 'rough'
}
/** One of a finished task's times is a guess or missing. */
export const unsureTimes = (it: Item) => isGuess(it, 's') || isGuess(it, 'e') || isGuess(it, 'm')
/** "~" in front of a guess. */
export const about = (it: Item, k: keyof Known) => (knownBy(it, k) === 'guess' ? '~' : '')
export const wokeGuess = (d: Pick<Day, 'wokeAt' | 'wokeBy'> | null | undefined) =>
  !!d?.wokeBy && d.wokeBy[1] === d.wokeAt && d.wokeBy[0] === 'guess'

/** A soft time only the app gave it (core/sense.ts), and nobody said. */
export const isLaid = (it: Pick<Item, 'around' | 'laid'>) => it.laid !== undefined && it.laid === it.around

/** When the last finished task ended, and whether that is only a guess. */
export function lastEnd(items: readonly Item[]): { t: number; guess: boolean } | null {
  let last: { t: number; guess: boolean } | null = null
  for (const it of items) {
    if (it.status !== 'done' || !it.doneAt) continue
    const guess = isGuess(it, 'e') || !!it.doneAbout
    if (!last || it.doneAt > last.t || (it.doneAt === last.t && !guess)) last = { t: it.doneAt, guess }
  }
  return last
}
/** Did the day begin at a time nobody said? A day that was only logged began with the first thing on it. */
export const startGuess = (d: Pick<Day, 'startedAt' | 'wokeAt' | 'wokeBy' | 'items'>) =>
  !!d.startedAt &&
  ((d.startedAt === d.wokeAt && wokeGuess(d)) ||
    d.items.some(i => i.status === 'done' && i.startAt === d.startedAt && isGuess(i, 's')))

/** Only what has the right shape. */
export function cleanKnown(x: unknown): Known | undefined {
  if (!x || typeof x !== 'object') return undefined
  const out: Known = {}
  for (const k of ['m', 's', 'e'] as const) {
    const v = (x as Record<string, unknown>)[k]
    if (Array.isArray(v) && KNOWN_BY.includes(v[0]) && typeof v[1] === 'number' && isFinite(v[1]))
      out[k] = [v[0], v[1]]
  }
  return Object.keys(out).length ? out : undefined
}

// ---- working out what follows from what was said ----
export interface Fact {
  /** ms, or minutes for a length */
  v: number
  by: KnownBy
}
/** A finished task as it was told. */
export interface Past {
  start?: Fact
  end?: Fact
  /** minutes */
  len?: Fact
  /** it began when that one (its place in the list) ended */
  since?: number
  /** how long such a thing usually takes: only to split a time between two, as a guess */
  usual: number
  /** it was on the day already: its times are not touched */
  fixed?: boolean
}
const MIN = 60_000
const from = (...f: Fact[]): KnownBy => (f.some(x => x.by === 'guess') ? 'guess' : 'worked')

/**
 * Fill in what follows: the third of start, end and length, and "since then". What is left between two known times is
 * split by how long things usually take, and that is a guess. Everything else stays unknown.
 */
export function workOut(list: Past[], wake?: Fact): Past[] {
  const l = list.map(p => ({ ...p }))
  const put = (p: Past, k: 'start' | 'end' | 'len', f: Fact) => {
    if (p.fixed || p[k] || (k === 'len' && f.v < 1)) return false
    p[k] = f
    return true
  }
  const settle = () => {
    for (let more = true; more;) {
      more = false
      for (const p of l) {
        const { start: s, end: e, len: n } = p
        if (s && e && !n) more = put(p, 'len', { v: Math.round((e.v - s.v) / MIN), by: from(s, e) }) || more
        else if (s && n && !e) more = put(p, 'end', { v: s.v + n.v * MIN, by: from(s, n) }) || more
        else if (e && n && !s) more = put(p, 'start', { v: e.v - n.v * MIN, by: from(e, n) }) || more
        const o = p.since === undefined ? undefined : l[p.since]
        if (!o || o === p) continue
        if (o.end && !p.start && !(p.end && p.end.v <= o.end.v))
          more = put(p, 'start', { v: o.end.v, by: o.end.by === 'guess' ? 'guess' : 'worked' }) || more
        else if (p.start && !o.end && !(o.start && o.start.v >= p.start.v))
          more = put(o, 'end', { v: p.start.v, by: p.start.by === 'guess' ? 'guess' : 'worked' }) || more
      }
    }
  }
  settle()
  // the first thing of the day began soon after getting up
  const first = l[0]
  if (wake && first && !first.start && !(first.end && first.end.v <= wake.v)) {
    put(first, 'start', { v: wake.v, by: 'guess' })
    settle()
  }
  // a chain with a known start and a known end, and nothing known in between
  l.forEach((p, i) => {
    if (!p.start || p.end) return
    const chain = [p]
    for (let at = i; ;) {
      const next = l.findIndex((x, j) => x.since === at && j !== at && !chain.includes(x))
      if (next < 0) return
      chain.push(l[next])
      if (l[next].end) break
      at = next
    }
    const all = (chain.at(-1)!.end!.v - p.start.v) / MIN
    if (all < chain.length) return
    // the last one takes what the others leave, as long as they leave it as much as it usually takes
    const before = chain.slice(0, -1),
      sum = before.reduce((s, x) => s + x.usual, 0),
      total = sum + chain.at(-1)!.usual,
      scale = total <= all ? 1 : all / total
    for (const x of before) put(x, 'len', { v: Math.max(1, Math.round(x.usual * scale)), by: 'guess' })
    settle()
  })
  return l
}

/** The person says how long a finished task was. A guessed end moves with it, and what followed it begins then. */
export function tellLength(items: Item[], it: Item, min: number) {
  const known = it.known
  it.reported = min
  if (!known || it.reps) return
  if (min < 1) {
    it.known = { ...known, m: ['unknown', it.m] }
    return
  }
  const s = knownBy(it, 's'),
    e = knownBy(it, 'e'),
    was = it.doneAt!
  it.m = min
  const next: Known = { ...known, m: ['told', min] }
  if (e && !vague(e)) {
    // its end is sure, so it began that long before; what went before it ends there, if that was only a guess
    const began = it.startAt
    it.startAt = was - min * MIN
    next.s = ['worked', it.startAt]
    const before = items.find(x => x !== it && x.known && x.doneAt === began && isGuess(x, 'e'))
    if (before) meet(before, 'e', it.startAt)
  } else if (s && it.startAt) {
    it.doneAt = it.startAt + min * MIN
    next.e = [s === 'guess' ? 'guess' : 'worked', it.doneAt]
    delete it.early
    const after = items.find(x => x !== it && x.known && x.startAt === was && isGuess(x, 's'))
    if (after) meet(after, 's', it.doneAt)
  }
  it.known = next
}
/** One end of a neighbour moves to `t`; the other stays, and its length follows. */
function meet(x: Item, k: 's' | 'e', t: number) {
  const other = k === 's' ? x.doneAt : x.startAt
  if (!other || (k === 's' ? other <= t : other >= t)) return
  const o = knownBy(x, k === 's' ? 'e' : 's')
  if (k === 's') x.startAt = t
  else x.doneAt = t
  const by: KnownBy = o === 'guess' ? 'guess' : 'worked'
  if (!x.reps) x.m = Math.max(1, Math.round((x.doneAt! - x.startAt!) / MIN))
  x.known = { ...x.known, [k]: ['worked', t], ...(x.reps ? {} : { m: [by, x.m] }) }
}

/** The person says when a finished task ended. */
export function tellEnd(items: Item[], it: Item, t: number) {
  const was = it.doneAt
  it.doneAt = t
  delete it.early
  const known: Known = { ...it.known, e: ['told', t] }
  if (it.startAt && it.startAt < t && !it.reps) {
    it.m = Math.max(1, Math.round((t - it.startAt) / MIN))
    known.m = [knownBy(it, 's') === 'guess' ? 'guess' : 'worked', it.m]
  }
  it.known = known
  const after = items.find(x => x !== it && x.known && x.startAt === was && isGuess(x, 's'))
  if (after) meet(after, 's', t)
}
/** The person says when they got up. What began soon after moves along, and stays a guess. */
export function tellWake(d: Day, t: number) {
  const was = d.wokeAt
  d.wokeAt = t
  d.wokeBy = ['told', t]
  const first = d.items.find(x => x.known && x.status === 'done' && x.startAt === was && knownBy(x, 's'))
  if (!first || !first.doneAt) return
  const said = knownBy(first, 'm') === 'told',
    end = first.doneAt
  if (!said && end <= t) return
  first.startAt = t
  const known: Known = { ...first.known, s: ['guess', t] }
  if (said && isGuess(first, 'e')) {
    first.doneAt = t + first.m * MIN
    known.e = ['guess', first.doneAt]
    const after = d.items.find(x => x !== first && x.known && x.startAt === end && x.known.s?.[1] === end)
    if (after) meet(after, 's', first.doneAt)
  } else if (!said && !first.reps) {
    first.m = Math.max(1, Math.round((end - t) / MIN))
    known.m = ['guess', first.m]
  }
  first.known = known
}
