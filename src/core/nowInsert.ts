// "+ Add" in Play: one thing put into today while it runs, with no plan at all if need be. It starts now, comes next or
// comes later; the
// rest stays as it is and only moves later. What it would do is worked out on a copy first (`foresee`), so the line on
// the screen and what happens afterwards are the same sum. Fixed times never move; what they clash with is named.
import {
  clockFor,
  dur,
  elapsed,
  endOf,
  finish,
  inRep,
  keepChrono,
  keepClock,
  liveDay,
  pinIssues,
  project,
  tid,
  todo,
  unsureBy,
} from './plan'
import { addAtEnd, roomBefore } from './addPlace'
import { isInside } from './inside'
import { S } from './state'
import type { Day, Item } from './types'

export type NowHow = 'now' | 'next' | 'later'

/** Is this one under way: its clock runs or ran, or a part of it is done? */
const begun = (it: Item) => inRep(it) || !!it.startAt || !!it.held || !!it.repsDone || !!it.count

/** Put it in its place on this day. Changes `d` and the item that has to wait. */
function place(d: Day, items: Item[], how: NowHow, first: Item | undefined) {
  // later: at the end, before what is optional; a fixed time finds its own place
  if (how === 'later') {
    const running = S.timer?.id.split('#')[0],
      at = items[0] ? roomBefore(d, items[0], { now: Date.now(), gap: d.gap ?? 5, mins: dur, running }) : -1
    return at < 0 ? addAtEnd(d, items, running) : void d.items.splice(at, 0, ...items)
  }
  if (!first) return void d.items.push(...items)
  let at = d.items.indexOf(first)
  // next: after what is under way, and after what is inside that; before it when it hasn't begun
  if (how === 'next' && begun(first)) {
    at++
    while (at < d.items.length && isInside(d.items[at], d.items)) at++
  }
  d.items.splice(at, 0, ...items)
}
/** The clock that ran is put aside, on its task: it goes on from there. */
function putAside(it: Item | undefined) {
  if (it && inRep(it) && elapsed() > 0)
    it.held = {
      ms: elapsed(),
      set: it.repsDone || 0,
      ...(S.timer!.rounds ? { rounds: S.timer!.rounds } : {}),
    }
}

export interface Foresight {
  /** when the new thing ends; none when it takes as long as it takes */
  ends?: number
  starts: number
  /** done by, before and after; none before when nothing was left to do */
  was?: number
  then: number
  /** "~" while a length is uncertain, else nothing */
  guess: string
  /** a fixed time that can't be kept any more: something is still going then */
  clash?: { it: Item; at: number; until: number }
}
/** What would happen. Nothing is changed. */
export function foresee(items: Item[], how: NowHow): Foresight {
  const d = liveDay(),
    first = todo()[0],
    old = { items: d.items, startedAt: d.startedAt, timer: S.timer, rest: S.rest },
    p0 = project(),
    was = first ? finish(p0).tasks : undefined,
    before = pinIssues(p0),
    // copies: what is put aside and re-ordered here is only for looking
    copies = d.items.map(i => ({ ...i })),
    mine = items.map(i => ({ ...i }))
  try {
    const c = first && copies.find(i => i.id === first.id)
    if (how === 'now') putAside(c)
    d.items = copies
    place(d, mine, how, c)
    if (how === 'now') {
      d.startedAt ||= Date.now()
      S.rest = null
      S.timer = clockFor(mine[0])
    }
    keepChrono()
    const p = project(),
      issues = pinIssues(p),
      hit = d.items.find(i => issues[i.id]?.kind === 'clash' && before[i.id]?.kind !== 'clash'),
      w = hit && issues[hit.id]
    return {
      starts: p.map[mine[0].id],
      ...(mine[0].kind === 'open' ? {} : { ends: endOf(mine[0], p) }),
      was,
      then: finish(p).tasks,
      guess: unsureBy(p) ? '~' : '',
      ...(w && w.kind === 'clash' ? { clash: { it: hit, at: w.at, until: w.until } } : {}),
    }
  } finally {
    d.items = old.items
    if (old.startedAt === undefined) delete d.startedAt
    else d.startedAt = old.startedAt
    S.timer = old.timer
    S.rest = old.rest
    project()
  }
}

/** Do it. The caller saves the day, the clock and the break, and draws; `undo` works the same way. */
export function putIn(items: Item[], how: NowHow): { undo: () => void } {
  const d = liveDay(),
    first = todo()[0],
    it = items[0],
    ids = new Set(items.map(i => i.id)),
    clock = keepClock(),
    clockOf = S.timer?.id,
    rest = S.rest && { ...S.rest },
    held = first?.held,
    began = d.startedAt,
    end = d.plannedEnd
  if (how === 'now') putAside(first)
  place(d, items, how, first)
  if (how === 'now') {
    d.startedAt ||= Date.now()
    S.rest = null
    S.timer = clockFor(it)
  }
  // the break before what came first is now the one before this
  else if (S.rest && first && todo()[0]?.id === it.id && S.rest.itemId === first.id)
    S.rest = { ...S.rest, itemId: it.id }
  if (!began && d.startedAt) d.plannedEnd = finish().end
  return {
    undo() {
      const day = liveDay()
      // finished since: that happened, and stays
      if (day.items.some(i => ids.has(i.id) && i.status === 'done')) return
      day.items = day.items.filter(i => !ids.has(i.id))
      const back = day.items.find(i => i.id === first?.id)
      if (S.timer && ids.has(S.timer.id.split('#')[0])) S.timer = null
      if (S.rest && ids.has(S.rest.itemId)) S.rest = null
      if (back) {
        if (held) back.held = held
        else delete back.held
      }
      if (back?.status === 'todo' && todo()[0]?.id === back.id) {
        if (clock && !S.timer && tid(back) === clockOf) S.timer = clock()
        if (rest && !S.rest && !S.timer?.run) S.rest = rest
      }
      if (!began && !day.items.some(i => i.status === 'done' || i.startAt)) {
        delete day.startedAt
        if (end === undefined) delete day.plannedEnd
        else day.plannedEnd = end
      }
    },
  }
}
