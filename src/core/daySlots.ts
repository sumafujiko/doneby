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
  | { k: 'gap'; t0: number; t1: number; next?: Item; soon: boolean; brk: boolean }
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
  } = {},
): Entry[] {
  const out: Entry[] = []
  let at = o.wokeAt || 0,
    bed = o.bed || 0,
    now = o.now || 0
  if (o.wokeAt) out.push({ k: 'cap', what: 'wake', t: o.wokeAt })
  const gap = (t0: number, t1: number, next?: Item) => {
    if (now && now < t1) {
      // now stands in the gap: what is over above it, what is to come below
      const t = now
      now = 0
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
    const inIt = now >= slot.t0 && now < slot.t1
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
