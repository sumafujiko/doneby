// A sense of time for a day that is tapped together: breakfast soon after waking up, dinner in the evening, and what
// fits into the free time before something with a fixed time. What a person usually does wins over what people usually
// do, and as soon as somebody moved a row or set a time their order stays: new things are only fitted in. Pure.
import { kindOf } from './filter'
import { isFreeTime } from './freetime'
import { isGuess, isLaid, wokeGuess } from './honest'
import { insideOf, spanOf, topLevel } from './inside'
import { chronoOrder, flowStarts } from './timeline'
import type { Day, Item } from './types'

const MIN = 60_000,
  /** the day the defaults are made for: up at 7:30, in bed at 23:30 */
  WAKE = 450,
  AWAKE = 960

/** The first thing in the morning, then a quiet start, then the day itself. What wants the same time keeps the order it was tapped in. */
const FIRST = 455,
  CALM = 490,
  DAY = 600
/** Which meal it is: they never swap places, and there are some hours between them. */
const MEALS: Record<string, 1 | 2 | 3> = { brk: 1, lunch: 2, dinner: 3 }
/** When people usually do it on such a day. What isn't here is a thing for the day. */
const FROM: Record<string, number> = {
  ...Object.fromEntries(['teeth', 'shower', 'skincare', 'grooming'].map(k => [k, FIRST])),
  brk: 480,
  ...Object.fromEntries(
    ['coffee', 'med', 'journal', 'stretch', 'yoga', 'plan-day', 'breathing'].map(k => [k, CALM]),
  ),
  commute: 530,
  work: 540,
}
/** These wait for their hour: real free time before them is fine. Minutes of the clock, and how long after waking up at least. */
const WAITS: Record<string, [clock: number, awake: number]> = {
  lunch: [750, 210],
  meal: [780, 180],
  nap: [840, 360],
  snack: [930, 300],
  'meal-prep': [1060, 420],
  cooking: [1095, 330],
  'catch-up': [1110, 360],
  hangout: [1110, 360],
  family: [1110, 360],
  dinner: [1140, 360],
  rest: [1200, 540],
  music: [1200, 540],
  podcast: [1200, 540],
  alcohol: [1200, 480],
  youtube: [1215, 540],
  games: [1215, 540],
  tv: [1215, 540],
  browsing: [1215, 540],
  doomscrolling: [1215, 540],
  bath: [1260, 600],
  'fun-reading': [1290, 600],
}
/** Done again before going to bed. */
const TWICE = new Set(['teeth', 'skincare'])

/* ----- what this person usually does ----- */
export interface Habit {
  /** minutes: after midnight, or after waking up when that is steadier */
  min: number
  awake: boolean
  /** on how many days */
  n: number
}
/** By activity; the second one of a day (the teeth in the evening) has its own. */
export type Habits = Map<string, Habit>
const KNOWN = 3,
  /** further apart than this (minutes from the middle one) it has no usual time */
  LOOSE = 75
const middle = (l: number[]) => l.slice().sort((a, b) => a - b)[l.length >> 1]
const apart = (l: number[], mid: number) => middle(l.map(x => Math.abs(x - mid)))
const midnight = (date: string) => new Date(date + 'T00:00').getTime()
const key = (id: string, nth: number) => (nth ? id + '#2' : id)

/** When somebody does what, from their finished days. Times nobody said or measured are not evidence. */
export function habitsOf(days: Day[]): Habits {
  const seen = new Map<string, { clock: number[]; awake: number[] }>()
  for (const d of days) {
    const count = new Map<string, number>(),
      done = d.items
        .filter(i => i.status === 'done' && !i.draft && !isFreeTime(i) && !i.early && !i.doneAbout)
        .map(i => ({ i, at: i.startAt || (i.doneAt ? i.doneAt - i.m * MIN : 0) }))
        .filter(x => x.at && !isGuess(x.i, 's'))
        .sort((a, b) => a.at - b.at)
    for (const { i, at } of done) {
      const id = kindOf(i),
        nth = count.get(id) ?? 0
      count.set(id, nth + 1)
      if (nth > 1) continue
      const k = key(id, nth),
        x = seen.get(k) ?? { clock: [], awake: [] }
      seen.set(k, x)
      x.clock.push((at - midnight(d.date)) / MIN)
      if (d.wokeAt && !wokeGuess(d) && at >= d.wokeAt) x.awake.push((at - d.wokeAt) / MIN)
    }
  }
  const out: Habits = new Map()
  for (const [k, { clock, awake }] of seen) {
    if (clock.length < KNOWN) continue
    const c = middle(clock),
      a = awake.length >= KNOWN ? middle(awake) : 0,
      byWake = awake.length >= KNOWN && awake.length * 2 > clock.length && apart(awake, a) < apart(clock, c)
    if (Math.min(apart(clock, c), byWake ? apart(awake, a) : Infinity) > LOOSE) continue
    out.set(k, { min: Math.round(byWake ? a : c), awake: byWake, n: clock.length })
  }
  return out
}

/* ----- when a thing wants to be done ----- */
export interface SenseDay {
  date: string
  now: number
  wake?: number
  bed?: number
  habits?: Habits
  /** is it something for the evening anyway (a film, a game)? */
  leisure?: (it: Item) => boolean
}
export interface Want {
  at: number
  /** it waits for that time, and free time before it is fine */
  waits: boolean
  /** how much earlier than that is still fine, minutes */
  slack: number
  meal?: 1 | 2 | 3
  /** no later than this, however late the meal before it was */
  till?: number
}
/** When this person goes to bed on a day that began then. */
const bedFor = (o: SenseDay, wake: number) => {
  const usual = Math.max(midnight(o.date) + (WAKE + AWAKE) * MIN, wake + (AWAKE - 60) * MIN)
  return o.bed && o.bed > wake + 360 * MIN ? o.bed : usual
}
export function wantOf(id: string, nth: number, o: SenseDay, leisure = false): Want {
  const day = midnight(o.date),
    wake = o.wake ?? day + WAKE * MIN,
    bed = bedFor(o, wake),
    meal = MEALS[id],
    which = meal ? { meal, till: bed - 60 * MIN } : {},
    own = o.habits?.get(key(id, nth)),
    /** not in the middle of the night before */
    cap = (t: number) => Math.min(t, bed - 30 * MIN)
  if (own) {
    const at = own.awake ? wake + own.min * MIN : day + own.min * MIN,
      // somebody up much later than usual has breakfast later too
      least = wake + (meal === 3 ? 360 : meal === 2 ? 180 : 0) * MIN
    // breakfast is fine from getting up on: nothing that usually comes after it goes first
    return { at: cap(Math.max(at, least)), waits: true, slack: meal === 1 ? 120 : meal ? 15 : 150, ...which }
  }
  if (TWICE.has(id) && (nth || o.now > wake + 360 * MIN))
    return { at: bed - 20 * MIN, waits: true, slack: 10 }
  const w = WAITS[id] ?? (leisure ? WAITS.tv : undefined)
  if (w)
    return {
      at: cap(Math.max(day + w[0] * MIN, wake + w[1] * MIN)),
      waits: true,
      slack: 10,
      ...which,
    }
  return { at: wake + ((FROM[id] ?? DAY) - WAKE) * MIN, waits: false, slack: 0, ...which }
}

/* ----- laying it out ----- */
export interface Loose extends Want {
  id: string
  min: number
}
export interface Fixed {
  id: string
  min: number
  /** the time somebody set */
  fixed: number
}
/** Hours between two meals at least, by the later one. */
const SPACE = { 1: 0, 2: 150, 3: 210 }
/** A thing as long as this isn't put off for a meal. */
const LONG = 240,
  /** a time with this much room around it is a part of the day, not an hour */
  ROUGH = 60

/**
 * The order of a day, and the time each waiting thing waits for. Fixed times stay; what fits goes before and between
 * them; a meal waits for its hour and never comes before an earlier one. Nothing begins before now.
 */
export function arrange(
  list: (Loose | Fixed)[],
  o: { now: number; gap: number },
): { order: string[]; waits: Map<string, number> } {
  const isFixed = (x: Loose | Fixed): x is Fixed => 'fixed' in x,
    fixed = list.filter(isFixed).sort((a, b) => a.fixed - b.fixed),
    rest = (list.filter(x => !isFixed(x)) as Loose[]).sort((a, b) => a.at - b.at),
    order: string[] = [],
    waits = new Map<string, number>(),
    gap = o.gap * MIN
  let t = o.now,
    meal = -Infinity
  /** the earliest it may begin */
  const next = () => (order.length ? t + gap : t),
    due = (x: Loose) =>
      x.meal ? Math.max(x.at, Math.min(meal + SPACE[x.meal] * MIN, x.till ?? Infinity)) : x.at,
    ready = (x: Loose) => !x.meal || !rest.some(y => y.meal && y.meal < x.meal!),
    put = (x: Loose | Fixed, at: number) => {
      order.push(x.id)
      if (isFixed(x)) fixed.splice(fixed.indexOf(x), 1)
      else {
        rest.splice(rest.indexOf(x), 1)
        if (x.meal) meal = at + x.min * MIN
      }
      t = Math.max(t, at + x.min * MIN)
    },
    wait = (x: Loose, at: number) => {
      if (at > next()) waits.set(x.id, at)
      put(x, Math.max(at, next()))
    }
  while (rest.length || fixed.length) {
    const from = next(),
      wall = fixed[0],
      end = wall ? wall.fixed : Infinity,
      fits = (x: Loose, at: number) => at + x.min * MIN <= end,
      later = rest.filter(x => x.waits && ready(x)).sort((a, b) => due(a) - due(b)),
      // its hour has come
      hour = later.find(x => x.slack < ROUGH && from >= due(x) - x.slack * MIN && fits(x, from))
    if (hour) {
      // an hour that is a few minutes ahead is kept
      wait(hour, due(hour) + hour.min * MIN <= end ? due(hour) : from)
      continue
    }
    const soon = later[0],
      at = soon ? due(soon) : Infinity,
      /** it may push a meal back a little, less than it would leave empty */
      room = (x: Loose) => {
        const over = from + x.min * MIN - at
        return over <= 10 * MIN || over <= at - from || x.min >= LONG
      },
      // for what is only usual around then, near enough is fine
      near = (x: Loose) => !x.waits || (x.slack >= ROUGH && from >= due(x) - x.slack * MIN),
      now = rest.find(x => near(x) && ready(x) && fits(x, from) && (x === soon || room(x)))
    if (now) {
      put(now, from)
      continue
    }
    if (soon && at + soon.min * MIN <= end) {
      wait(soon, at)
      continue
    }
    if (!wall) {
      // nothing is fixed any more, so whatever is left simply comes next
      put(rest.find(ready) ?? rest[0], from)
      continue
    }
    // the hour of something falls into what is fixed: before it or after it, whichever is nearer
    const mid = later.find(x => {
      const before = end - x.min * MIN
      return (
        due(x) < end + wall.min * MIN &&
        before >= from &&
        (!x.meal || before >= meal + 120 * MIN) &&
        due(x) - before <= end + wall.min * MIN - due(x)
      )
    })
    if (mid) wait(mid, end - mid.min * MIN)
    else put(wall, Math.max(end, t))
  }
  return { order, waits }
}

/* ----- the day itself ----- */
export interface LayDay extends Omit<SenseDay, 'date'> {
  gap: number
  /** minutes it still needs */
  len: (it: Item) => number
}
const told = (it: Item) => it.known?.s?.[0] === 'told' && it.known.s[1] === it.startAt
const setWait = (it: Item, at?: number) => {
  if (!isLaid(it) && it.around !== undefined) return
  if (at) it.around = it.laid = at
  else {
    delete it.around
    delete it.laid
  }
}
/** When everything on the day wants to be, by task. */
export function wantsOf(d: Day, o: Omit<LayDay, 'gap' | 'len'>): Map<string, Want> {
  const seen = new Map<string, number>()
  return new Map(
    topLevel(d.items)
      .filter(i => !i.draft && i.status !== 'dropped')
      .map(i => {
        const id = kindOf(i),
          nth = seen.get(id) ?? 0
        seen.set(id, nth + 1)
        const day = { ...o, date: d.date, ...(i.status === 'done' ? { now: 0 } : {}) }
        return [i.id, wantOf(id, Math.min(nth, 1), day, isFreeTime(i) || o.leisure?.(i))]
      }),
  )
}
/** The same tasks with the open ones in this order; what goes on inside one stays with it. */
function reorder(d: Day, ids: string[]) {
  const top = topLevel(d.items),
    open = new Map(top.filter(i => ids.includes(i.id)).map(i => [i.id, i])),
    list = top.map(i => (open.has(i.id) ? open.get(ids.shift()!)! : i)),
    kids = new Map(list.map(i => [i, insideOf(i, d.items)])),
    placed = new Set([...list, ...[...kids.values()].flat()])
  d.items = list.flatMap(i => [i, ...kids.get(i)!]).concat(d.items.filter(i => !placed.has(i)))
}
const openOf = (d: Day) => topLevel(d.items).filter(i => i.status === 'todo' && !i.draft)

/** What was done without a word about when was most likely at its usual time (layStart in core/start.ts). */
const layDone = (i: Item, w?: Want) => {
  if (w && !told(i)) i.laid = w.at
}
/** One thing that was done, added to a day somebody put in order. */
export const fitDone = (d: Day, id: string, o: LayDay) => {
  const i = d.items.find(x => x.id === id)
  if (i) layDone(i, wantsOf(d, o).get(id))
}

/** Lunch on a long day of work is had during it. The app put it there, and can take it out again. */
export const isPutIn = (it: Item) => !!it.parent && it.laid !== undefined
function takeOut(d: Day) {
  for (const i of d.items)
    if (isPutIn(i)) {
      delete i.parent
      delete i.laid
      delete i.early
    }
}
/** `from`: when each begins, as far as it is known. More than an hour late or not at all: then rather during it. */
function putIn(list: Item[], want: Map<string, Want>, from: (i: Item) => number, len: (i: Item) => number) {
  const meal = list.find(
      i => want.get(i.id)?.meal === 2 && typeof i.at !== 'number' && (!i.around || isLaid(i)),
    ),
    due = meal && want.get(meal.id)!.at,
    host =
      due &&
      list.find(
        i =>
          i !== meal &&
          !isFreeTime(i) &&
          len(i) >= LONG &&
          from(i) < due &&
          from(i) + len(i) * MIN > due + 60 * MIN,
      )
  if (!host || (meal.status === 'done' && told(meal))) return
  delete meal.around
  meal.parent = host.id
  meal.laid = due
  if (meal.status !== 'done') return
  meal.early = true
  meal.startAt = null
}

/** Lays out a day nobody has put in order yet. Changes the tasks' order and the times the app gave them. */
export function layOut(d: Day, o: LayDay) {
  takeOut(d)
  const want = wantsOf(d, o),
    isDone = (i: Item) => i.status === 'done' && !i.draft
  putIn(
    topLevel(d.items).filter(isDone),
    want,
    i => (told(i) ? i.startAt! : want.get(i.id)!.at),
    i => i.m,
  )
  // what is over, in the order people do such things
  const done = topLevel(d.items).filter(isDone)
  if (done.length > 1 && !done.some(told))
    reorder(
      d,
      arrange(
        done.map(i => ({ id: i.id, min: spanOf(i, d.items), ...want.get(i.id)! })),
        { now: Math.min(o.wake ?? o.now, o.now), gap: 0 },
      ).order,
    )
  for (const i of done) layDone(i, want.get(i.id))
  layOpen(d, o, want)
  const at = flow(d, openOf(d), o)
  putIn(openOf(d), want, i => at[i.id], o.len)
  if (d.items.some(i => i.status === 'todo' && isPutIn(i))) layOpen(d, o, want)
}
function layOpen(d: Day, o: LayDay, want: Map<string, Want>) {
  const open = openOf(d),
    { order, waits } = arrange(
      open.map(i =>
        typeof i.at === 'number'
          ? { id: i.id, min: o.len(i), fixed: i.at }
          : i.around && !isLaid(i)
            ? { id: i.id, min: o.len(i), at: i.around, waits: true, slack: 0 }
            : { id: i.id, min: o.len(i), ...want.get(i.id)! },
      ),
      o,
    )
  for (const i of open) setWait(i, waits.get(i.id))
  reorder(d, order)
}

/** The flow of the open tasks as it is. */
const flow = (d: Day, list: Item[], o: LayDay) =>
  flowStarts(
    list.map(i => ({ id: i.id, min: o.len(i), at: i.at, around: i.around, gb: i.gb })),
    o.now,
    o.gap,
    true,
  ).map

/** Somebody's own order: one new thing goes where it belongs, and nothing else changes places. */
export function fitIn(d: Day, id: string, o: LayDay) {
  const it = d.items.find(i => i.id === id)
  if (!it || it.status !== 'todo' || typeof it.at === 'number') return
  const want = wantsOf(d, o),
    w = want.get(id)!,
    rest = openOf(d).filter(i => i !== it),
    len = o.len(it) * MIN,
    at = flow(d, rest, o),
    // a fixed thing stands at its time, everything else where such a thing belongs
    hour = (i: Item) => i.at ?? want.get(i.id)!.at
  setWait(it, w.waits && w.at > o.now ? w.at : undefined)
  let p = rest.findIndex(i => hour(i) > w.at)
  if (p < 0) p = rest.length
  // what belongs to no hour takes the first free stretch that is long enough
  if (!w.waits) {
    let end = o.now
    for (const [i, x] of rest.slice(0, p).entries()) {
      if (at[x.id] - end >= len + (i ? 2 : 1) * o.gap * MIN) {
        p = i
        break
      }
      end = at[x.id] + o.len(x) * MIN
    }
  }
  // never in front of something it would push off its fixed time
  for (; p < rest.length; p++) {
    const wall = rest.slice(p).find(i => typeof i.at === 'number')
    if (!wall) break
    const before = rest[p - 1],
      from = Math.max(before ? at[before.id] + o.len(before) * MIN + o.gap * MIN : o.now, it.around ?? 0),
      between = rest.slice(p, rest.indexOf(wall)).reduce((a, i) => a + (o.len(i) + o.gap) * MIN, 0)
    if (from + len + between <= wall.at!) break
    p = rest.indexOf(wall)
  }
  const ids = rest.map(i => i.id)
  ids.splice(p, 0, id)
  reorder(d, ids)
}

/**
 * The order of an answer stays, except where it would make something with a fixed time late: what doesn't fit before it
 * comes right after it. Fixed times among themselves go by the clock.
 */
export function unblock(d: Day, o: LayDay) {
  const pin = (i: Item) => typeof i.at === 'number',
    byClock = openOf(d)
      .filter(pin)
      .sort((a, b) => a.at! - b.at!),
    list = openOf(d).map(i => (pin(i) ? byClock.shift()! : i))
  for (let n = list.length * list.length; n > 0; n--) {
    const at = flow(d, list, o),
      late = list.findIndex(
        (i, k) => k > 0 && pin(i) && !pin(list[k - 1]) && i.at! >= o.now && at[i.id] > i.at! + MIN,
      ),
      // two fixed times that clash are nobody's fault but their own
      from = late - 1
    if (late < 0) break
    // behind the one that is late, and in front of what was behind it already
    list.splice(late, 0, ...list.splice(from, 1))
  }
  reorder(
    d,
    list.map(i => i.id),
  )
}

/** A time was set: it goes where that time is, and what fits stays before it. */
export function fitTime(d: Day, id: string, o: LayDay) {
  const open = openOf(d),
    it = open.find(i => i.id === id)
  if (!it || typeof it.at !== 'number') return
  const list = [...open.filter(i => i !== it && !(typeof i.at === 'number' && i.at > it.at!)), it].concat(
    open.filter(i => i !== it && typeof i.at === 'number' && i.at > it.at!),
  )
  // the others keep the order they had
  const late = list.filter(i => i !== it && typeof i.at !== 'number'),
    pins = list.filter(i => typeof i.at === 'number').sort((a, b) => a.at! - b.at!),
    all = [...late, ...pins]
  reorder(
    d,
    chronoOrder(
      all.map(i => ({ id: i.id, min: o.len(i), at: i.at, around: i.around, gb: i.gb })),
      o.now,
      o.gap,
      false,
      true,
    ),
  )
}
