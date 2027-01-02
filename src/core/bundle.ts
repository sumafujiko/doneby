// Putting something into a task and taking it out again: the same for a podcast, a coffee, a person or a place. What
// is done meanwhile stays a task inside it (Item.parent); a coffee, a person or a place becomes a detail (details.ts).
// Every change gives back how to undo exactly that change, whatever else happened since. No DOM.
import { reconcileGroups } from './groups'
import { hostOf, isInside, tickKid, topLevel } from './inside'
import { PLACE, cleanLinked, setThing, type NameKind } from './details'
import { isFreeTime } from './freetime'
import { isOptional, setOptional } from './kind'
import { counterOf, moduleIdOf } from './modules'
import { mkFrom } from './plan'
import { insideTask, refOf, rememberNames, thingsOn } from './useDetails'
import type { Day, Item } from './types'

export type Undo = (d: Day) => void
/** What a task has with it that a change here can touch. */
const FIELDS = [
  'with',
  'place',
  'linked',
  'counted',
  'parent',
  'prio',
  'free',
  'at',
  'around',
  'group',
  'groupId',
] as const
/** And when putting it in or taking it out makes it done, or no longer done. */
const STATE = ['status', 'startAt', 'doneAt', 'doneAbout', 'known', 'early', 'repsDone', 'logged'] as const

/** Remember these tasks as they stand; the result puts them, and what left the list, back. */
function remember(d: Day, items: Item[], state: Item[] = []): Undo {
  const was = items.map(i => ({ id: i.id, ref: i, all: structuredClone(i) })),
    order = d.items.map(i => i.id)
  return now => {
    for (const w of was) {
      const it = now.items.find(i => i.id === w.id),
        fields = state.includes(w.ref) ? [...FIELDS, ...STATE] : FIELDS
      if (!it) {
        now.items.push(structuredClone(w.all))
        continue
      }
      for (const f of fields) {
        delete it[f]
        if (w.all[f] !== undefined) Object.assign(it, { [f]: structuredClone(w.all[f]) })
      }
    }
    const at = (i: Item) => (order.includes(i.id) ? order.indexOf(i.id) : 1e6)
    now.items.sort((a, b) => at(a) - at(b))
  }
}

/** Can something go inside this one? One level deep, and not into free hours. */
export const canHold = (host: Item | undefined, items: Item[]): host is Item =>
  !!host && !host.draft && host.status !== 'dropped' && !isFreeTime(host) && !isInside(host, items)
/** Can this task go inside that one? */
export const canGoIn = (it: Item | undefined, host: Item | undefined, items: Item[]) =>
  !!it &&
  it !== host &&
  it.status !== 'dropped' &&
  !it.draft &&
  !isFreeTime(it) &&
  canHold(host, items) &&
  hostOf(it, items) !== host

/**
 * What it will be once it is in there. During something that is over it has happened too; during something nobody has
 * begun it is still to come. While the outer one is going on it stays what it is.
 */
export const statusIn = (it: Item, host: Item): Item['status'] =>
  host.status === 'done' ? 'done' : host.startAt || host.repsDone || host.held ? it.status : 'todo'

/** Put a task of the day into another one. A coffee becomes a coffee on it; anything else goes on during it. */
export function putInto(d: Day, id: string, hostId: string, now = Date.now()): Undo | null {
  const it = d.items.find(i => i.id === id),
    host = d.items.find(i => i.id === hostId)
  if (!it || !host || !canGoIn(it, host, d.items)) return null
  const kids = d.items.filter(i => i.parent === it.id),
    undo = remember(d, [it, host, ...kids], [it, ...kids]),
    thing = counterOf(moduleIdOf(it))
  // one level deep: what was inside it is inside the outer one now
  for (const k of kids) k.parent = host.id
  for (const f of ['at', 'around', 'group', 'groupId'] as const) delete it[f]
  if (thing && moduleIdOf(host) !== thing.id && !it.checks?.length) {
    const had = thingsOn(host).find(t => t.m.id === thing.id),
      own = it.linked?.[thing.id],
      n = Math.max(1, it.goal || own?.n || 1)
    setThing(host, thing, (had?.n || 0) + n, moduleIdOf(host), {
      ...had?.values,
      ...it.values,
      ...own?.values,
    })
    if (it.with?.length)
      host.with = [...(host.with || []), ...it.with.filter(p => !host.with?.some(x => x.id === p.id))]
    if (it.place && !host.place) host.place = it.place
    d.items = d.items.filter(i => i !== it)
  } else {
    it.parent = host.id
    if (isOptional(host, d.blocks)) setOptional(it, true, d.blocks)
    // it has no time of its own: it was done when the outer one was
    for (const k of [it, ...kids]) {
      const s = statusIn(k, host)
      delete k.known
      if (s === 'done') tickKid(k, true, host.status === 'done' ? (host.doneAt ?? now) : (k.doneAt ?? now))
      else if (k.status === 'done') tickKid(k, false, now)
    }
    d.items = d.items.filter(i => i !== it)
    d.items.splice(d.items.indexOf(host) + 1, 0, it)
  }
  reconcileGroups(topLevel(d.items))
  return undo
}

/** Take a task out of the one it is in: it has its own time again, right after it, or where `before` says. */
export function takeOut(d: Day, id: string, before?: string | null, now = Date.now()): Undo | null {
  const it = d.items.find(i => i.id === id),
    host = it && hostOf(it, d.items)
  if (!it || !host) return null
  const undo = remember(d, [it], [it])
  delete it.parent
  if (it.status === 'done') {
    const from = host.status === 'done' && host.doneAt ? host.doneAt : now - it.m * 60_000
    delete it.early
    it.startAt = from
    it.doneAt = Math.max(from, Math.min(now, from + it.m * 60_000))
    it.known = { s: ['guess', it.startAt], e: ['guess', it.doneAt] }
  }
  d.items = d.items.filter(i => i !== it)
  const at =
    before === undefined ? d.items.indexOf(host) + 1 : before ? d.items.findIndex(i => i.id === before) : -1
  d.items.splice(at < 0 ? d.items.length : at, 0, it)
  return undo
}

/** Someone, a place or a thing on a task: put it there, or take it off. */
export function setName(d: Day, host: Item, kind: NameKind, name: string): Undo {
  const undo = remember(d, [host]),
    ref = refOf(kind, name)
  if (kind === PLACE) host.place = ref
  else if (!host.with?.some(x => x.id === ref.id)) host.with = [...(host.with || []), ref]
  rememberNames(kind, [ref])
  return undo
}
export function dropName(d: Day, host: Item, kind: NameKind, id: string): Undo {
  const undo = remember(d, [host])
  if (kind === PLACE) delete host.place
  else {
    const left = (host.with || []).filter(x => x.id !== id)
    if (left.length) host.with = left
    else delete host.with
  }
  return undo
}
export function setLinked(
  d: Day,
  host: Item,
  id: string,
  n: number,
  values?: Parameters<typeof setThing>[4],
): Undo | null {
  const m = counterOf(id)
  if (!m) return null
  const undo = remember(d, [host])
  setThing(host, m, n, moduleIdOf(host), values)
  return undo
}
/** A coffee taken out of a walk becomes a task of its own again. */
export function thingOut(d: Day, host: Item, id: string, before?: string | null): Undo | null {
  const m = counterOf(id),
    had = thingsOn(host).find(t => t.m.id === id)
  if (!m || !had) return null
  const undo = remember(d, [host]),
    used = new Set(d.items.map(i => i.id)),
    it = mkFrom({ k: m.id, t: m.name, m: m.minutes || 15, w: 'minor', ic: m.icon || '' }, used)
  if (Object.keys(had.values).length) it.values = { ...had.values }
  if (had.n > 1) it.linked = cleanLinked({ [id]: { n: had.n, values: had.values } })
  setThing(host, m, 0, moduleIdOf(host))
  const at =
    before === undefined ? d.items.indexOf(host) + 1 : before ? d.items.findIndex(i => i.id === before) : -1
  d.items.splice(at < 0 ? d.items.length : at, 0, it)
  return now => {
    now.items = now.items.filter(i => i.id !== it.id)
    undo(now)
  }
}
/** Something done meanwhile, by its name: a task inside. */
export function addInside(
  d: Day,
  host: Item,
  name: string,
  tpl?: { k?: string; ic?: string; m?: number },
): Undo {
  const it = insideTask(host, name, new Set(d.items.map(i => i.id)), tpl)
  d.items.splice(d.items.indexOf(host) + 1, 0, it)
  return now => {
    now.items = now.items.filter(i => i.id !== it.id)
  }
}
/** Is there anything in it, so it can be kept as a bundle? */
export const isBundle = (it: Item, items: Item[]) =>
  items.some(i => i.parent === it.id && i.status !== 'dropped') ||
  !!it.with?.length ||
  !!it.place ||
  !!Object.keys(it.linked || {}).length
