// "I went to a burger place and ate there" is one thing I did: Eat, at the burger place. An AI sometimes makes two tasks
// of it. When the card itself links them (the same place is named, or one is "during" the other), they are joined before
// the plan goes on the day, and the preview says so, with Undo. Standing next to each other is no link. Pure.
import type { PlanItem } from './format.ts'

export interface Joined {
  /** where the joined task stands in the new list */
  into: number
  name: string
  place: string
  /** where the outing and what was done there stood in the old list */
  was: [number, number]
}

const GOING =
  /^(?:i )?(?:(?:go|going|went|walk|drive|head(?:ed|ing)?|trip|get|out)(?: (?:out|over|back|down))?(?: to)|visit(?:ed|ing)?|at|stop(?:ped)? (?:at|by))\s+(?:the |an? |my )?(?=\S)/i
/** A name that says where, not what. A gym is left out: going there is the exercise. */
const PLACE =
  /(?:^|[\s-])(?:place|spot|joint|restaurant|diner|caf[eé]|coffee ?shop|bar|pub|bakery|canteen|food court|izakaya|mall|shopping cent(?:re|er)|market|supermarket|shop|store|library|park|beach|museum|cinema|theat(?:re|er)|station|centre|center|restaurante?|kneipe|kaufhaus|bücherei|bibliothek|kino)$|(?:店|屋|公園|図書館|カフェ|レストラン|モール|食堂|居酒屋|映画館)$/i
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(GOING, '')
    .replace(/^(?:the|an?|my)\s+/, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const same = (a: string, b: string) => !!key(a) && key(a) === key(b)
const bare = (s: string) => {
  const t = s.replace(GOING, '').replace(/^(?:the|an?|my)\s+/i, '')
  return t ? t[0].toUpperCase() + t.slice(1) : s
}
/** The place a task is, when going there is all it says. */
function outing(it: PlanItem): string | undefined {
  const name = it.name || ''
  if (!name || it.parent || it.during || it.app || it.reps || it.goal) return
  if (it.place)
    return same(name, it.place) || (GOING.test(name) && same(name, it.place)) ? it.place : undefined
  return GOING.test(name) || PLACE.test(name) ? bare(name) : undefined
}
const state = (it: PlanItem) => it.status || 'todo'

/** Join each outing with the one thing that was done there. */
export function joinOutings(items: PlanItem[]): { items: PlanItem[]; joined: Joined[] } {
  const pairs: { out: number; act: number; place: string }[] = []
  items.forEach((o, i) => {
    const place = outing(o)
    if (!place || o.change === 'changed' || o.change === 'removed') return
    const there = items.flatMap((x, k) =>
      k !== i &&
      ((x.during && (same(x.during, o.name!) || same(x.during, place))) ||
        (!!x.place && same(x.place, place)))
        ? [k]
        : [],
    )
    // two things done there: the outing holds them, or nobody knows which one it is
    if (there.length !== 1) return
    const x = items[there[0]]
    if (
      state(x) !== state(o) ||
      x.change !== o.change ||
      x.app ||
      x.module === 'podcast' ||
      x.module === 'music'
    )
      return
    if (pairs.some(p => p.act === there[0] || p.out === there[0])) return
    // at different times they are two things
    if (x.start && o.start && x.start !== o.start && !x.during) return
    pairs.push({ out: i, act: there[0], place })
  })
  if (!pairs.length) return { items, joined: [] }
  const gone = new Set(pairs.map(p => p.out)),
    made = new Map<number, { it: PlanItem; place: string; was: [number, number] }>()
  for (const p of pairs) {
    const o = items[p.out],
      x = items[p.act]
    made.set(p.act, { it: join(o, x, p.place), place: p.place, was: [p.out, p.act] })
  }
  const rename = new Map(pairs.map(p => [(items[p.out].name || '').toLowerCase(), items[p.act].name!])),
    to = (s: string | undefined) => (s && rename.get(s.toLowerCase())) ?? s
  const out: PlanItem[] = [],
    joined: Joined[] = []
  // it stands where the first of the two stood
  const spot = new Map(pairs.map(p => [Math.min(p.out, p.act), p.act]))
  items.forEach((it, i) => {
    const act = spot.get(i)
    if (act !== undefined) {
      const m = made.get(act)!
      joined.push({ into: out.length, name: m.it.name!, place: m.place, was: m.was })
      out.push(m.it)
    } else if (!gone.has(i) && !made.has(i))
      out.push({
        ...it,
        ...(it.since ? { since: to(it.since) } : {}),
        ...(it.after ? { after: to(it.after) } : {}),
        ...(it.before ? { before: to(it.before) } : {}),
        ...(it.during ? { during: to(it.during) } : {}),
      })
  })
  return { items: out, joined }
}

/** The activity keeps its name; the outing gives the place and every detail only it has. */
function join(o: PlanItem, x: PlanItem, place: string): PlanItem {
  const { during: _d, ...act } = x,
    { name: _n, module: _m, icon: _i, place: _p, size: _s, id: _id, ...trip } = o,
    it: PlanItem = { ...trip, ...act, place: x.place || place }
  // the whole stay: from when I got there to when I left
  const first = o.start || x.start,
    last = o.doneAt || x.doneAt
  if (first) it.start = first
  if (last) it.doneAt = last
  if (o.minutes && x.minutes) it.minutes = Math.max(o.minutes, x.minutes)
  if (o.with || x.with) it.with = [...new Set([...(o.with || []), ...(x.with || [])])]
  if (o.counts && x.counts) it.counts = { ...o.counts, ...x.counts }
  if (o.values && x.values) it.values = { ...o.values, ...x.values }
  if (o.checks && x.checks) it.checks = [...o.checks, ...x.checks]
  const note = [o.description, x.description].filter(Boolean).join(' · ')
  if (note) it.description = note
  const guessed = [...new Set([...(o.guessed || []), ...(x.guessed || [])])]
  if (guessed.length) it.guessed = guessed
  // open or a length, never both: what is said about the doing counts
  if (x.kind === undefined && x.minutes) delete it.kind
  return it
}
