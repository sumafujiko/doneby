// How the day started, tapped together in a few seconds: waking up, a shower, breakfast. What was done has a time the
// person set, or one worked out from the order and how long such a thing takes, which is a guess. Pure.
import { knownBy, wokeGuess } from './honest'
import type { Day, Item } from './types'

const MIN = 60_000
/** A start that was set by hand; everything else here is laid out again after each change. */
const told = (it: Item) => knownBy(it, 's') === 'told'

/**
 * Times for what is done, in its order: after waking up (or what was done before), or back from now when nothing says
 * when it began. Never past now: when there is less time than the things take, they share it. Changes the tasks.
 */
export function layStart(items: Item[], o: { wake?: number; now: number }) {
  const done = items.filter(i => i.status === 'done')
  let prev = o.wake !== undefined && o.wake <= o.now ? o.wake : undefined
  for (let i = 0; i < done.length;) {
    if (told(done[i])) {
      const it = done[i++],
        next = done[i] && told(done[i]) ? done[i].startAt! : o.now
      it.doneAt = Math.max(it.startAt!, Math.min(it.startAt! + it.m * MIN, next, o.now))
      it.known = { s: ['told', it.startAt!], e: ['guess', it.doneAt] }
      prev = it.doneAt
      continue
    }
    let j = i
    while (j < done.length && !told(done[j])) j++
    const run = done.slice(i, j),
      need = run.reduce((a, x) => a + x.m * MIN, 0),
      end = j < done.length ? done[j].startAt! : o.now,
      from = prev !== undefined && prev <= end ? prev : end - need,
      share = Math.min(1, (end - from) / need)
    let t = from
    for (const it of run) {
      it.startAt = Math.round(t / MIN) * MIN
      it.doneAt = Math.round((t += it.m * MIN * share) / MIN) * MIN
      it.known = { s: ['guess', it.startAt], e: ['guess', it.doneAt] }
    }
    prev = t
    i = j
  }
}

const clear = (it: Item) => {
  for (const k of ['startAt', 'doneAt', 'doneAbout', 'known', 'at'] as const) delete it[k]
}
export function setDone(it: Item, on: boolean) {
  clear(it)
  it.status = on ? 'done' : 'todo'
}
/** "At 08:10": that was it, or that is when it is planned. It goes to its place among the others. */
export function setStart(d: Day, it: Item, at: number, now: number) {
  clear(it)
  it.status = at <= now ? 'done' : 'todo'
  if (at <= now) {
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
/** In another order. A time that no longer fits the order is worked out again. */
export function reorder(d: Day, id: string, to: number) {
  const from = d.items.findIndex(x => x.id === id)
  if (from < 0) return
  const [it] = d.items.splice(from, 1)
  d.items.splice(Math.max(0, Math.min(to, d.items.length)), 0, it)
  const i = d.items.indexOf(it),
    before = d.items[i - 1],
    after = d.items[i + 1]
  // what is done comes before what isn't
  if (it.status === 'todo' && after?.status === 'done') setDone(it, true)
  else if (it.status === 'done' && before?.status === 'todo') setDone(it, false)
  else clear(it)
}
/** Put back together: what is done first, each with a time. */
export function tidyStart(d: Day, now: number) {
  d.items = [...d.items.filter(i => i.status === 'done'), ...d.items.filter(i => i.status !== 'done')]
  // a wake-up nobody set the time of was early enough for what came after it
  if (d.wokeAt && wokeGuess(d)) {
    const done = d.items.filter(i => i.status === 'done'),
      n = done.findIndex(told),
      need = (n < 0 ? done : done.slice(0, n)).reduce((a, x) => a + x.m * MIN, 0),
      at = (n < 0 ? now : done[n].startAt!) - need
    if (at < d.wokeAt) {
      d.wokeAt = Math.round(at / MIN) * MIN
      d.wokeBy = ['guess', d.wokeAt]
    }
  }
  layStart(d.items, { wake: d.wokeAt, now })
}
