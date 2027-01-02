// The timeline of a day, as rows from the top down: what was when, the gaps, now, done by and bedtime. History, Play and
// Edit draw the same rows (features/timeline/timeline.ts).
import { topLevel } from './inside'
import { dur as itemDur } from './plan'
import { totalMinutes } from './reps'
import type { Day, Item } from './types'

export interface DaySlot {
  it: Item
  t0: number
  t1: number
  min: number
  actual: boolean
}

/** Build chronological timed slots for one day (real sessions first, then startAt/doneAt/pinned, then flow). */
export function dayTimelineSlots(
  day: Day | undefined,
  items: Item[],
  sessByItem: Map<string, { minutes: number; start: number; end: number }>,
  rtByItem: Map<string, number>,
): { slots: DaySlot[]; untimed: Item[] } {
  const slots: DaySlot[] = []
  const untimed: Item[] = []
  const top = topLevel(items).filter(i => i.status !== 'dropped')
  const gapMs = (day?.gap ?? 5) * 60_000
  let cursor = day?.startedAt || day?.planStart || day?.wokeAt || 0

  for (const it of top) {
    const s = sessByItem.get(it.id)
    // done without its clock: what was said, else what was planned
    const plannedMin = Math.max(
      1,
      it.status === 'done' ? it.reported || totalMinutes(it, it.rest ?? 5) : itemDur(it),
    )
    const rtMin = rtByItem.get(it.id)
    if (s && s.end > s.start) {
      const m = Math.max(1, Math.round(s.minutes || (s.end - s.start) / 60_000))
      slots.push({ it, t0: s.start, t1: s.end, min: m, actual: true })
      cursor = Math.max(cursor, s.end + gapMs)
      continue
    }
    if (it.startAt && it.doneAt && it.doneAt > it.startAt) {
      const m = Math.max(1, Math.round((it.doneAt - it.startAt) / 60_000))
      slots.push({ it, t0: it.startAt, t1: it.doneAt, min: m, actual: true })
      cursor = Math.max(cursor, it.doneAt + gapMs)
      continue
    }
    if (it.doneAt && !it.early) {
      const m = Math.max(1, rtMin && rtMin > 0 ? Math.round(rtMin) : plannedMin)
      const t0 = it.doneAt - m * 60_000
      slots.push({ it, t0, t1: it.doneAt, min: m, actual: true })
      cursor = Math.max(cursor, it.doneAt + gapMs)
      continue
    }
    if (typeof it.at === 'number' && isFinite(it.at)) {
      const t1 = it.at + plannedMin * 60_000
      slots.push({ it, t0: it.at, t1, min: plannedMin, actual: false })
      cursor = Math.max(cursor, t1 + gapMs)
      continue
    }
    if (it.startAt) {
      const t1 = it.startAt + plannedMin * 60_000
      slots.push({ it, t0: it.startAt, t1, min: plannedMin, actual: false })
      cursor = Math.max(cursor, t1 + gapMs)
      continue
    }
    if (cursor > 0 && !it.doneAbout) {
      const t0 = cursor
      const t1 = t0 + plannedMin * 60_000
      slots.push({ it, t0, t1, min: plannedMin, actual: false })
      cursor = t1 + gapMs
      continue
    }
    untimed.push(it)
  }
  slots.sort((a, b) => a.t0 - b.t0)
  return { slots, untimed }
}

const MIN = 60_000
/** Shorter than this nobody misses it. */
const GAP = 5 * MIN

export type Entry =
  | { k: 'cap'; what: 'wake' | 'done' | 'bed'; t: number }
  | { k: 'now'; t: number }
  /** `next`: the task after it; `soon`: it is still to come; `brk`: it is no more than the planned break */
  /** `now`: it is now during it, and what is left of it is free */
  | { k: 'gap'; t0: number; t1: number; next?: Item; soon: boolean; brk: boolean; now?: number }
  /** `now`: how far into it we are, 0 to 1 */
  | { k: 'task'; slot: DaySlot; now?: number }

/** Everything in the order of the clock. `done`: the sign that says when the day is done, after the task it ends with. */
export function timelineEntries(
  slots: DaySlot[],
  o: {
    wokeAt?: number | null
    bed?: number | null
    done?: { after: string; t: number }
    now?: number
    /** the planned break before a task, minutes */
    breakOf?: (it: Item) => number
    /** now always has a line of its own between what is done and what is to come */
    split?: boolean
    /** now has a row of its own in a gap too: a break runs there */
    apart?: boolean
  } = {},
): Entry[] {
  const out: Entry[] = []
  let at = o.wokeAt || 0,
    bed = o.bed || 0,
    now = o.now || 0
  if (o.wokeAt) out.push({ k: 'cap', what: 'wake', t: o.wokeAt })
  const gap = (t0: number, t1: number, next?: Item) => {
    if (now && now < t1) {
      const t = now
      now = 0
      // one stretch of free time stays one, and now is a mark in it
      if (!o.apart && t1 - (t0 || t) >= GAP)
        return void out.push({ k: 'gap', t0: t0 || t, t1, next, soon: true, brk: false, now: t })
      // a break runs: what is over above it, what is to come below
      if (t0) gap(t0, t)
      out.push({ k: 'now', t })
      return gap(t, t1, next)
    }
    if (!t0 || t1 - t0 < GAP) return
    const soon = !!o.now && t1 > o.now,
      brk = !!next && soon && t1 - t0 <= ((o.breakOf?.(next) ?? 0) + 1) * MIN
    out.push({ k: 'gap', t0, t1, next, soon, brk })
  }
  const sleep = () => {
    gap(Math.max(at, 0), bed)
    out.push({ k: 'cap', what: 'bed', t: bed })
    at = Math.max(at, bed)
    bed = 0
  }
  for (const slot of slots) {
    if (bed && slot.t0 >= bed) sleep()
    if (o.split && now && slot.it.status !== 'done' && slot.t0 <= now) {
      gap(at, now)
      out.push({ k: 'now', t: now })
      at = Math.max(at, now)
      now = 0
    }
    const inIt = !o.split && now >= slot.t0 && now < slot.t1
    if (!inIt) gap(at, slot.t0, slot.it)
    else if (at && slot.t0 - at >= GAP) out.push({ k: 'gap', t0: at, t1: slot.t0, soon: false, brk: false })
    out.push({ k: 'task', slot, ...(inIt ? { now: (now - slot.t0) / (slot.t1 - slot.t0) } : {}) })
    if (inIt) now = 0
    at = Math.max(at, slot.t1)
    if (o.done?.after === slot.it.id) out.push({ k: 'cap', what: 'done', t: o.done.t })
  }
  if (bed && slots.length) sleep()
  if (now) out.push({ k: 'now', t: now })
  return out
}

/** A row of the timeline drawn true to scale. */
export interface RowPlace {
  e: Entry
  /** where it stands, px from the top */
  top: number
  h: number
  /** the stretch of time it really is, in the same px */
  y0: number
  y1: number
}
const CAP = 26
/**
 * The same rows at their true place between `from` and `to`. An hour is the same height everywhere and a gap as big as it
 * was. What is shorter than a line can be still gets one (`line`): it keeps its place as long as the row before it leaves
 * room, and moves down a little where it doesn't, so that no row ever covers another. `pad`: room above `from`.
 */
export function rowsToScale(
  entries: Entry[],
  o: { from: number; to: number; ppm: number; line: number | ((s: DaySlot) => number); pad?: number },
): { rows: RowPlace[]; height: number; y: (t: number) => number } {
  const y = (t: number) => (o.pad ?? 0) + ((t - o.from) / MIN) * o.ppm,
    rows: RowPlace[] = []
  let end = 0
  const add = (e: Entry, t0: number, t1: number, top: number, least: number) => {
    const y0 = y(Math.max(t0, o.from)),
      y1 = y(Math.min(t1, o.to)),
      at = Math.max(top, end),
      h = Math.max(least, y1 - at)
    end = at + h
    rows.push({ e, top: at, h, y0, y1 })
  }
  for (const e of entries) {
    if (e.k === 'now') continue
    const t0 = e.k === 'task' ? e.slot.t0 : e.k === 'gap' ? e.t0 : e.t,
      t1 = e.k === 'task' ? e.slot.t1 : e.k === 'gap' ? e.t1 : e.t
    // what lies wholly outside the day
    if (t1 < o.from || t0 > o.to || (e.k !== 'cap' && (t1 === o.from || t0 === o.to))) continue
    if (e.k === 'task')
      add(e, t0, t1, y(Math.max(t0, o.from)), typeof o.line === 'number' ? o.line : o.line(e.slot))
    // waking up stands over its time, the others under it
    else if (e.k === 'cap') add(e, t0, t0, y(t0) - (e.what === 'wake' ? CAP : 0), CAP)
    else {
      const top = Math.max(end, y(Math.max(t0, o.from))),
        h = y(Math.min(t1, o.to)) - top
      if (h > 0) rows.push({ e, top, h, y0: y(Math.max(t0, o.from)), y1: y(Math.min(t1, o.to)) })
    }
  }
  return { rows, height: Math.max(end, y(o.to)), y }
}
