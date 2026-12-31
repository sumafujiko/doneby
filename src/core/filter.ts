// "Walks with coffee", "walks without coffee", "walks with Sam": finished tasks of an activity, with or without
// something, and how long they took. What was never written down is neither: it is counted as not recorded. Pure.
import { unsureTimes } from './honest'
import { PLACE, WHO, peopleOf, placeOf, thingsOf } from './details'
import { sessionsFrom, type DayEvent } from './events'
import type { Module } from './format'
import { findModule, moduleIdOf } from './modules'
import { title } from './plan'
import type { Day, Item, Settings } from './types'

export type DetailKind = 'who' | 'place' | 'thing' | 'inside'
export interface Query {
  /** activity id; every activity when empty */
  activity?: string
  detail?: { kind: DetailKind; id: string }
  without?: boolean
  /** YYYY-MM-DD, both included */
  from?: string
  to?: string
}
export interface Data {
  days: Day[]
  events: DayEvent[]
  tags: Settings['tags']
  /** the activities that count themselves */
  counters: Module[]
}
export interface Hit {
  date: string
  id: string
  name: string
  /** measured minutes; undefined when it was only ticked */
  minutes?: number
  /** nobody measured it; this is what the person said */
  said?: number
}
export interface Found {
  hits: Hit[]
  days: number
  /** measured minutes in all, and on average over the ones that were timed */
  total: number
  average: number | null
  timed: number
  /** the ones only the person knows the length of: how many, and minutes in all */
  said: { n: number; total: number }
  /** finished tasks of it nobody wrote this down for */
  unknown: number
}

const keyOf = (date: string, id: string) => date + '|' + id
/** What a task was called in the filter: its activity, or its own name. */
export const kindOf = (it: Item) => {
  const id = moduleIdOf(it)
  return findModule(id) ? id : 't:' + title(it).trim().toLowerCase()
}

/** What the filter can ask for, from what is really there: the most used first. */
export function choices(x: Data) {
  const acts = new Map<string, { id: string; name: string; n: number }>(),
    dets = new Map<string, { kind: DetailKind; id: string; name: string; n: number }>()
  const add = <T extends { n: number }>(m: Map<string, T>, k: string, v: T) => {
    const was = m.get(k)
    if (was) was.n++
    else m.set(k, v)
  }
  for (const d of x.days)
    for (const it of d.items) {
      if (it.status !== 'done' || it.draft) continue
      const id = kindOf(it)
      if (!it.parent) add(acts, id, { id, name: findModule(id)?.name || title(it), n: 1 })
      else add(dets, 'inside|' + id, { kind: 'inside', id, name: findModule(id)?.name || title(it), n: 1 })
      for (const t of thingsOf(it, x.counters, moduleIdOf(it), title(it)))
        add(dets, 'thing|' + t.m.id, { kind: 'thing', id: t.m.id, name: t.m.name, n: 1 })
      for (const r of peopleOf(x.tags, it))
        add(dets, 'who|' + r.id, { kind: 'who', id: r.id, name: r.t, n: 1 })
      const p = placeOf(x.tags, it)
      if (p) add(dets, 'place|' + p.id, { kind: 'place', id: p.id, name: p.t, n: 1 })
    }
  // a thing that is asked for before it ever happened says "none yet" instead of being missing
  for (const m of x.counters)
    if (!dets.has('thing|' + m.id)) dets.set('thing|' + m.id, { kind: 'thing', id: m.id, name: m.name, n: 0 })
  for (const [key, kind] of [
    [WHO, 'who'],
    [PLACE, 'place'],
  ] as const)
    for (const e of x.tags?.[key] || []) {
      const r = typeof e === 'string' ? null : e
      if (
        r?.id &&
        !dets.has(kind + '|' + r.id) &&
        peopleOf(x.tags, { with: [{ id: r.id, t: r.t }] })[0].id === r.id
      )
        dets.set(kind + '|' + r.id, { kind, id: r.id, name: r.t, n: 0 })
    }
  const sort = <T extends { n: number; name: string }>(m: Map<string, T>) =>
    [...m.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  return { activities: sort(acts), details: sort(dets) }
}

/** Does it have the thing? null: nobody wrote it down. */
function has(
  it: Item,
  d: Day,
  q: NonNullable<Query['detail']>,
  x: Data,
  written: Set<string>,
): boolean | null {
  const yes = (() => {
    switch (q.kind) {
      case 'who':
        return peopleOf(x.tags, it).some(r => r.id === q.id)
      case 'place':
        return placeOf(x.tags, it)?.id === q.id
      case 'inside':
        return d.items.some(i => i.parent === it.id && i.status === 'done' && kindOf(i) === q.id)
      case 'thing': {
        if (moduleIdOf(it) === q.id) return true
        if (thingsOf(it, x.counters, moduleIdOf(it), title(it)).some(t => t.m.id === q.id)) return true
        if (d.items.some(i => i.parent === it.id && i.status === 'done' && moduleIdOf(i) === q.id))
          return true
        // logged with the + button while it was going on
        const at =
          q.id === 'coffee'
            ? (d.coffee || []).map(c => c.t)
            : (d.taps || []).filter(c => c.id === q.id).map(c => c.t)
        return (
          !!it.startAt && !!it.doneAt && !it.early && at.some(t => !!t && t >= it.startAt! && t <= it.doneAt!)
        )
      }
    }
  })()
  return yes || (written.has(keyOf(d.date, it.id)) ? false : null)
}

export function findTasks(q: Query, x: Data): Found {
  const real = new Map<string, number>(),
    written = new Set<string>()
  for (const s of sessionsFrom(x.events)) {
    const k = keyOf(s.date, s.itemId)
    real.set(k, (real.get(k) || 0) + s.minutes)
  }
  for (const e of x.events) if (e.itemId && Array.isArray(e.data?.with)) written.add(keyOf(e.date, e.itemId))
  const hits: Hit[] = []
  let unknown = 0
  for (const d of x.days) {
    if ((q.from && d.date < q.from) || (q.to && d.date > q.to)) continue
    for (const it of d.items) {
      if (it.status !== 'done' || it.draft || (q.activity && kindOf(it) !== q.activity)) continue
      if (q.detail) {
        const h = has(it, d, q.detail, x, written)
        if (h === null) {
          unknown++
          continue
        }
        if (h === !!q.without) continue
      }
      const m =
        real.get(keyOf(d.date, it.id)) ??
        (it.startAt && it.doneAt && !it.early && !unsureTimes(it) && !it.doneAbout && it.doneAt > it.startAt
          ? (it.doneAt - it.startAt) / 6e4
          : undefined)
      hits.push({
        date: d.date,
        id: it.id,
        name: title(it),
        ...(m !== undefined ? { minutes: Math.round(m) } : it.reported ? { said: it.reported } : {}),
      })
    }
  }
  hits.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const timed = hits.filter(h => h.minutes !== undefined),
    told = hits.filter(h => h.said),
    total = timed.reduce((a, h) => a + h.minutes!, 0)
  return {
    hits,
    days: new Set(hits.map(h => h.date)).size,
    total,
    average: timed.length ? Math.round(total / timed.length) : null,
    timed: timed.length,
    said: { n: told.length, total: told.reduce((a, h) => a + h.said!, 0) },
    unknown,
  }
}
