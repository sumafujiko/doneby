// How the day started, tapped together in a few seconds: waking up, a shower, breakfast. What was done has a time the
// person set, or one worked out from the order and how long such a thing takes, which is a guess. Pure.
import { takeOut } from './bundle'
import { knownBy, wokeGuess } from './honest'
import { isOptional, setOptional } from './kind'
import { freeByNature } from './modules'
import {
  doneWith,
  finishInside,
  hostOf,
  insideOf,
  layCook,
  setDoneAt,
  spanOf,
  tickKid,
  topLevel,
} from './inside'
import type { Day, Item } from './types'

const MIN = 60_000
/** A start that was set by hand; everything else here is laid out again after each change. */
const told = (it: Item) => knownBy(it, 's') === 'told'

/**
 * Times for what is done, in its order: after waking up (or what was done before), or back from now when nothing says
 * when it began. Never past now: when there is less time than the things take, they share it. Changes the tasks.
 */
export function layStart(items: Item[], o: { wake?: number; now: number }, all: Item[] = items) {
  const done = items.filter(i => i.status === 'done'),
    len = (i: Item) => spanOf(i, all)
  let prev = o.wake !== undefined && o.wake <= o.now ? o.wake : undefined
  for (let i = 0; i < done.length;) {
    if (told(done[i])) {
      const it = done[i++],
        next = done[i] && told(done[i]) ? done[i].startAt! : o.now
      it.doneAt = Math.max(it.startAt!, Math.min(it.startAt! + len(it) * MIN, next, o.now))
      it.known = { s: ['told', it.startAt!], e: ['guess', it.doneAt] }
      prev = it.doneAt
      continue
    }
    let j = i
    while (j < done.length && !told(done[j])) j++
    const run = done.slice(i, j),
      need = run.reduce((a, x) => a + len(x) * MIN, 0),
      end = j < done.length ? done[j].startAt! : o.now,
      from = prev !== undefined && prev <= end ? prev : end - need,
      share = need ? Math.min(1, (end - from) / need) : 1
    let t = from,
      // what still has to fit in after it
      rest = need
    for (const it of run) {
      // at its usual time when nothing else is known, and early enough for the rest
      if (share === 1 && it.laid) t = Math.max(t, Math.min(it.laid, end - rest))
      rest -= len(it) * MIN
      it.startAt = Math.round(t / MIN) * MIN
      it.doneAt = Math.round((t += len(it) * MIN * share) / MIN) * MIN
      it.known = { s: ['guess', it.startAt], e: ['guess', it.doneAt] }
    }
    prev = t
    i = j
  }
  for (const it of done) layCook(it, all)
}

const clear = (it: Item) => {
  for (const k of ['startAt', 'doneAt', 'doneAbout', 'known', 'at'] as const) delete it[k]
}
/** Done, or still to come, with what goes on during it. A start that was set and has gone by is when it began. */
export function setDone(items: Item[], it: Item, on: boolean, now: number) {
  const began = on && it.at && it.at <= now ? it.at : 0,
    with_ = on ? [] : doneWith(it, items)
  clear(it)
  it.status = on ? 'done' : 'todo'
  if (it.reps) it.repsDone = on ? it.reps : 0
  if (began) {
    it.startAt = began
    it.known = { s: ['told', began] }
  }
  if (on) finishInside(it, items, now)
  else for (const k of with_) tickKid(k, false, now)
}
/** "At 08:10": that was it, or that is when it is planned. It goes to its place among the others. */
export function setStart(d: Day, it: Item, at: number, now: number) {
  const over = at <= now
  if ((it.status === 'done') !== over) setDone(d.items, it, over, now)
  clear(it)
  if (over) {
    it.startAt = at
    it.known = { s: ['told', at] }
  } else it.at = at
  // it stays where it is, unless another time that was set says otherwise
  const when = (x: Item) => (x.status === 'done' ? (told(x) ? x.startAt! : undefined) : x.at),
    i = d.items.indexOf(it),
    rest = d.items.filter(x => x !== it),
    later = rest.findIndex((x, n) => n < i && (when(x) ?? at) > at),
    earlier = rest.reduce((a, x, n) => (n >= i && (when(x) ?? at) < at ? n : a), -1)
  rest.splice(later >= 0 ? later : earlier >= 0 ? earlier + 1 : i, 0, it)
  d.items = rest
}
/** Put down above or under the done/ mark: it counts, or it doesn't. The mark stays where it was seen. */
function putBy(d: Day, it: Item, to: Spot) {
  const top = topLevel(d.items).filter(i => i.status === 'todo' && !i.draft)
  if (to.under) {
    if (d.doneAfter === it.id) delete d.doneAfter
    if (it.prio !== 'anchor') setOptional(it, true, d.blocks)
  } else {
    if (isOptional(it, d.blocks) && !freeByNature(it)) setOptional(it, false, d.blocks)
    // between the one that decided and the mark: now it is this one
    const was = top.findIndex(i => i.id === to.mark)
    if (to.mark && was >= 0 && top.indexOf(it) > was) d.doneAfter = it.id
  }
}
/** Where something is put down: above or below now, before which other one (null: as the last one there), and whether
 *  that is under the done/ mark. */
export interface Spot {
  side: 'done' | 'next'
  before: string | null
  under?: boolean
  /** the task the mark stood after */
  mark?: string
}
/**
 * Puts a task somewhere else on the day, out of another one too. Above now it is done, below it is to come, and its time
 * follows from its new place. Under the done/ mark it is optional.
 */
export function place(d: Day, id: string, to: Spot, now: number) {
  const it = d.items.find(x => x.id === id)
  if (!it) return
  delete d.tapped
  if (hostOf(it, d.items)) takeOut(d, id, undefined, now)
  // its new place says when
  delete it.laid
  const done = to.side === 'done'
  if (d.startedAt && done && it.status === 'done') return relay(d.items, id, to.before)
  const kids = insideOf(it, d.items)
  d.items = d.items.filter(x => x !== it && !kids.includes(x))
  const at = to.before
    ? d.items.findIndex(x => x.id === to.before)
    : done
      ? topLevel(d.items).reduce((n, x) => (x.status === 'done' ? d.items.indexOf(x) + 1 : n), 0)
      : d.items.length
  d.items.splice(at < 0 ? d.items.length : at, 0, it, ...kids)
  if ((it.status === 'done') !== done) setDone(d.items, it, done, now)
  else clear(it)
  delete it.around
  if (!done && to.under !== undefined) putBy(d, it, to)
}
/**
 * Another order for what is over on a day that is under way, where the times were measured: the ones between its old and
 * its new place are laid out again over the same stretch. Each keeps its length, and nothing around them moves.
 */
function relay(items: Item[], id: string, before: string | null) {
  const was = topLevel(items)
      .filter(i => i.status === 'done' && i.startAt && i.doneAt)
      .sort((a, b) => a.startAt! - b.startAt!),
    from = was.findIndex(i => i.id === id)
  if (from < 0) return
  const spans = was.map(i => [i.startAt!, i.doneAt!] as const),
    order = was.filter((_, i) => i !== from),
    i = before ? order.findIndex(x => x.id === before) : -1,
    to = i < 0 ? order.length : i
  order.splice(to, 0, was[from])
  let t = spans[Math.min(from, to)][0]
  for (let k = Math.min(from, to); k <= Math.max(from, to); k++) {
    const it = order[k],
      len = it.doneAt! - it.startAt!
    it.startAt = t
    setDoneAt(it, items, t + len)
    delete it.doneAbout
    it.known = { s: ['guess', t], e: ['guess', t + len] }
    t += len + (spans[k + 1] ? Math.max(0, spans[k + 1][0] - spans[k][1]) : 0)
  }
}
/** How long it takes, or took. What is over keeps when it began, and never ends after now. */
export function setLen(d: Day, it: Item, min: number, now: number) {
  min = Math.max(1, Math.min(960, Math.round(min)))
  delete it.est
  // who gives it a time wants it to have one
  delete it.quick
  if (it.status === 'done' && d.startedAt && it.startAt) {
    setDoneAt(it, d.items, Math.min(now, it.startAt + min * MIN))
    it.known = { ...it.known, e: ['told', it.doneAt!] }
  } else it.m = min
}
/** What is over on a day under way began at another time: its length stays. */
export function setBegan(d: Day, it: Item, at: number, now: number) {
  const len = (it.doneAt || at) - (it.startAt || at)
  it.startAt = Math.min(at, now)
  setDoneAt(it, d.items, Math.min(now, it.startAt + len))
  delete it.doneAbout
  it.known = { s: ['told', it.startAt], e: ['guess', it.doneAt!] }
}
/** Put back together: what is done first, each with a time. */
export function tidyStart(d: Day, now: number) {
  // what goes on during a task stays with it, and has no time of its own
  const top = topLevel(d.items),
    kids = new Map(top.map(i => [i, insideOf(i, d.items)])),
    placed = new Set([...top, ...[...kids.values()].flat()]),
    rest = d.items.filter(i => !placed.has(i)),
    all = top.filter(i => i.status === 'done')
  d.items = [...all, ...top.filter(i => i.status !== 'done')].flatMap(i => [i, ...kids.get(i)!]).concat(rest)
  // a wake-up nobody set the time of was early enough for what came after it
  if (d.wokeAt && wokeGuess(d)) {
    const done = all,
      n = done.findIndex(told),
      need = (n < 0 ? done : done.slice(0, n)).reduce((a, x) => a + spanOf(x, d.items) * MIN, 0),
      at = (n < 0 ? now : done[n].startAt!) - need
    if (at < d.wokeAt) {
      d.wokeAt = Math.round(at / MIN) * MIN
      d.wokeBy = ['guess', d.wokeAt]
    }
  }
  layStart(all, { wake: d.wokeAt, now }, d.items)
  for (const i of all) for (const k of kids.get(i)!) if (k.early) k.doneAt = i.doneAt
}
