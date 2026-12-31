// What the person deleted (My data), and what that means for every copy of their data. Pure: no storage, no DOM.
//
// Deleting leaves a mark behind: "this day, at this time". A device that was offline then still has the old copy, so
// the mark goes to the cloud too and every device cleans its own copy with it. What was added again after the mark
// stays: it carries `since` (or a `planned` event), later than the mark. The app never makes a mark by itself.
import type { DayEvent } from './events'
import { moduleIdOf } from './modules'
import { entryId, eventTagIds, itemTagId } from './tags'
import type { Cup, Day, Item, NameRef, Settings, TagEntry, Tap } from './types'

/**
 * What is deleted → when (UTC ms). The keys: `all`, `day:2026-05-01`, `item:2026-05-01|<task id>`,
 * `act:<activity id>`, `coffee` (every cup) and `tag:<tag id>`.
 */
export type Marks = Record<string, number>
export const DELETED_KEY = 'dp-deleted'

const isKey = (k: string) => k === 'all' || k === 'coffee' || /^(day|item|act|tag):./.test(k)

/** Two devices' marks as one: the later time counts. What "everything" already covers is left out. */
export function mergeMarks(...lists: (Marks | null | undefined)[]): Marks {
  const out: Marks = {}
  for (const m of lists)
    for (const [k, t] of Object.entries(m || {}))
      if (isKey(k) && typeof t === 'number' && isFinite(t) && t > (out[k] || 0)) out[k] = t
  if (out.all) for (const k of Object.keys(out)) if (k !== 'all' && out[k] <= out.all) delete out[k]
  return out
}

type Data = { days: (Day | null)[]; events: DayEvent[] }
type Live = { date?: string; id?: string } | null
const max = (...n: (number | undefined)[]) => Math.max(0, ...n.map(x => x || 0))
const taskKey = (date: string, id: string) => date + '|' + id
const sinceOf = (e: DayEvent) => Number(e.data?.since) || 0

export interface Cleaner {
  /** nothing is marked: everything stays as it is */
  idle: boolean
  /** The same object when nothing in it is deleted; null when nothing is left. */
  day(d: Day | null): Day | null
  events(list: DayEvent[]): DayEvent[]
  settings(s: Settings | null): Settings | null
  draft(d: Day | null): Day | null
  /** a running timer or rest; `at` is when it was saved, for one that belongs to no task */
  live<T>(v: T | null, at?: number): T | null
}

/** Takes what is deleted out of any copy of the data. `known`: every copy there is, to see what was added again. */
export function cleaner(marks: Marks, known: Data): Cleaner {
  if (!Object.keys(marks).length) {
    const same = <T>(x: T) => x
    return { idle: true, day: same, events: same, settings: same, draft: same, live: same }
  }
  const acts = new Map<string, Set<string>>(),
    itemSince = new Map<string, number>(),
    again = new Map<string, number>()
  const raise = (m: Map<string, number>, k: string, t?: number) => {
    if (t && t > (m.get(k) || 0)) m.set(k, t)
  }
  const act = (k: string, id?: string) => {
    if (id) acts.set(k, (acts.get(k) || new Set()).add(id))
  }
  for (const d of known.days)
    for (const it of d?.items || []) {
      const k = taskKey(d!.date, it.id)
      act(k, moduleIdOf(it))
      raise(itemSince, k, it.since)
    }
  for (const e of known.events) {
    if (!e.itemId) continue
    const k = taskKey(e.date, e.itemId)
    act(k, e.activity)
    raise(again, k, sinceOf(e))
    if (e.type === 'planned') raise(again, k, e.at)
  }
  /** when this task was deleted last, or 0 */
  const taskMark = (date: string, id: string) =>
    max(
      marks.all,
      marks['day:' + date],
      marks['item:' + taskKey(date, id)],
      ...[...(acts.get(taskKey(date, id)) || [])].map(a => marks['act:' + a]),
    )
  const back = (k: string) => max(itemSince.get(k), again.get(k))

  const itemStays = (date: string, it: Item) => {
    const t = taskMark(date, it.id),
      k = taskKey(date, it.id)
    if (!t || (it.since || 0) > t) return true
    // it was added again: this is the old copy of it
    if ((itemSince.get(k) || 0) > t) return false
    return (again.get(k) || 0) > t
  }
  const cupStays = (date: string, c: Cup) => {
    const t = max(marks.all, marks['day:' + date], marks.coffee)
    return !t || (c.since || 0) > t || c.t > t
  }
  const tapStays = (date: string, x: Tap) => {
    const t = max(marks.all, marks['day:' + date], marks['act:' + x.id])
    return !t || (x.since || 0) > t || x.t > t
  }
  const eventStays = (e: DayEvent) => {
    const t = e.itemId
      ? taskMark(e.date, e.itemId)
      : max(
          marks.all,
          marks['day:' + e.date],
          e.type === 'coffee' || e.data?.of === 'coffee' ? marks.coffee : 0,
          e.type === 'tracked' || e.type === 'state' ? marks['act:' + e.activity] : 0,
        )
    if (!t || sinceOf(e) > t) return true
    return e.at > t && (!e.itemId || back(taskKey(e.date, e.itemId)) > t)
  }
  const tagGone = (id: string | undefined) => !!id && !!marks['tag:' + id]
  const untag = (it: Item): Item => {
    if (it.with?.some(r => tagGone(r.id)) || tagGone(it.place?.id)) it = forget(it)
    if (!it.tag || !tagGone(itemTagId(it))) return it
    const { tag: _t, tagUrl: _u, tagId: _i, ...rest } = it
    return rest
  }
  /** a person or a place that was deleted goes from every task and event */
  const forget = <T extends { with?: NameRef[]; place?: NameRef | null }>(x: T): T => {
    const out = { ...x }
    if (x.with) out.with = x.with.filter(r => !tagGone(r.id))
    if (x.with?.length && !out.with!.length) delete out.with
    if (tagGone(x.place?.id)) delete out.place
    return out
  }
  const each = <T>(list: T[], f: (x: T) => T): T[] => {
    const out = list.map(f)
    return out.some((x, i) => x !== list[i]) ? out : list
  }
  const only = <T>(list: T[], f: (x: T) => boolean): T[] => (list.every(f) ? list : list.filter(f))

  const day = (d: Day | null): Day | null => {
    if (!d) return null
    const old = d.items || [],
      items = each(
        only(old, it => itemStays(d.date, it)),
        untag,
      ),
      cups = only(d.coffee || [], c => cupStays(d.date, c)),
      taps = d.taps && only(d.taps, x => tapStays(d.date, x)),
      t = max(marks.all, marks['day:' + d.date])
    if (t && !((d.since || 0) > t))
      // the day itself is gone; what was put on it afterwards is kept
      return items.length || cups.length || taps?.length
        ? {
            date: d.date,
            items,
            coffee: cups,
            ...(taps?.length ? { taps } : {}),
            since: t + 1,
            ...((d.startedAt || 0) > t ? { startedAt: d.startedAt } : {}),
          }
        : null
    if (items === old && cups === (d.coffee || cups) && taps === d.taps) return d
    const has = new Set(items.map(i => i.id)),
      had = new Set(old.map(i => i.id))
    return {
      ...d,
      // done inside of something that is gone now: it stands on its own
      items: each(items, it =>
        it.parent && had.has(it.parent) && !has.has(it.parent) ? { ...it, parent: undefined } : it,
      ),
      coffee: cups,
      ...(taps ? { taps } : {}),
    }
  }
  const tags = (s: Settings): Settings => {
    if (!s.tags) return s
    let changed = false
    const out: Settings['tags'] = {}
    for (const [k, list] of Object.entries(s.tags)) {
      const kept = only(list, e => !tagGone(entryId(k, e)))
      if (kept !== list) changed = true
      // an empty list stays: without one, the built-in links would come back
      out[k] = kept
    }
    return changed ? { ...s, tags: out } : s
  }
  return {
    idle: false,
    day,
    events: list =>
      each(only(list, eventStays), e => {
        if (e.data?.with?.some(r => tagGone(r.id)) || tagGone(e.data?.place?.id))
          e = { ...e, data: { ...forget(e.data!), with: e.data!.with?.filter(r => !tagGone(r.id)) } }
        if (!e.data?.tag || !eventTagIds(e).some(tagGone)) return e
        const { tag: _t, tagId: _i, ...data } = e.data
        return { ...e, data }
      }),
    settings: s => (!s || (marks.all && !((s.since || 0) > marks.all)) ? null : tags(s)),
    draft: d => {
      if (!d || (marks.all && !((d.since || 0) > marks.all))) return null
      const items = each(d.items || [], untag)
      return items === d.items ? d : { ...d, items }
    },
    live: <T>(v: T | null, at = 0): T | null => {
      const x = v as Live
      if (!x) return null
      if (!x.date || !x.id) return marks.all && at <= marks.all ? null : v
      const id = String(x.id).split('#')[0],
        t = taskMark(x.date, id)
      return !t || back(taskKey(x.date, id)) > t ? v : null
    },
  }
}

/**
 * Put `since` on what is new since the day was saved last, where a mark would take it away again. `was` is the day as
 * it was saved; what already had a `since` there keeps it.
 */
export function stampNew(marks: Marks, was: Day | null, now: Day, at: number): Day {
  if (!Object.keys(marks).length) return now
  const cups = new Map((was?.coffee || []).map(c => [cupKey(c), c])),
    taps = new Map((was?.taps || []).map(x => [tapKey(x), x])),
    items = new Map((was?.items || []).map(i => [i.id, i])),
    dayMark = max(marks.all, marks['day:' + now.date])
  const stamp = <T extends { since?: number }>(x: T, old: T | undefined | null, mark: number): T => {
    const since = max(x.since, old?.since)
    if (since > mark || (old && !since)) return since && since !== x.since ? { ...x, since } : x
    return mark ? { ...x, since: Math.max(at, mark + 1) } : x
  }
  return stamp(
    {
      ...now,
      items: now.items.map(it =>
        stamp(
          it,
          items.get(it.id),
          max(dayMark, marks['item:' + taskKey(now.date, it.id)], marks['act:' + moduleIdOf(it)]),
        ),
      ),
      ...(now.coffee
        ? { coffee: now.coffee.map(c => stamp(c, cups.get(cupKey(c)), max(dayMark, marks.coffee))) }
        : {}),
      ...(now.taps
        ? { taps: now.taps.map(x => stamp(x, taps.get(tapKey(x)), max(dayMark, marks['act:' + x.id]))) }
        : {}),
    },
    was,
    dayMark,
  )
}
export const cupKey = (c: Cup) => `${c.t}|${c.w}|${c.dr || ''}|${c.p || 0}`

export const tapKey = (x: Tap) => `${x.t}|${x.id}`

export interface Pieces {
  days: Day[]
  events: DayEvent[]
  settings?: Settings | null
  draft?: Day | null
}
/**
 * The person wants these pieces here after all (undo, a backup, their own data joining an account): copies that no
 * mark up to `at` takes away. A deleted tag comes back as a new tag, because its old id stays deleted.
 */
export function keepAnyway(marks: Marks, p: Pieces, at: number): Pieces {
  const now = Math.max(at, ...Object.values(marks).map(t => t + 1)),
    since = <T>(x: T): T => ({ ...x, since: now })
  const fresh = (id: string) => (marks['tag:' + id] ? id.split('~')[0] + '~' + now.toString(36) : id)
  const item = (it: Item): Item => {
    const id = itemTagId(it),
      to = id && fresh(id)
    return since(refs(to && to !== id ? { ...it, tagId: to } : it))
  }
  const refs = <T extends { with?: NameRef[]; place?: NameRef | null }>(x: T): T => ({
    ...x,
    ...(x.with ? { with: x.with.map(r => ({ ...r, id: fresh(r.id) })) } : {}),
    ...(x.place ? { place: { ...x.place, id: fresh(x.place.id) } } : {}),
  })
  const event = (e: DayEvent): DayEvent => {
    const gone = eventTagIds(e).find(id => marks['tag:' + id])
    return { ...e, data: { ...refs(e.data || {}), ...(gone ? { tagId: fresh(gone) } : {}), since: now } }
  }
  const set = p.settings && since(p.settings)
  if (set?.tags)
    set.tags = Object.fromEntries(
      Object.entries(set.tags).map(([k, list]) => [
        k,
        list.map((e): string | TagEntry => {
          const id = entryId(k, e),
            to = fresh(id)
          return to === id ? e : { ...(typeof e === 'string' ? { t: e } : e), id: to }
        }),
      ]),
    )
  const day = (d: Day): Day =>
    since({
      ...d,
      items: d.items.map(item),
      ...(d.coffee ? { coffee: d.coffee.map(since) } : {}),
      ...(d.taps ? { taps: d.taps.map(since) } : {}),
    })
  return {
    days: p.days.map(day),
    events: p.events.map(event),
    settings: set,
    draft: p.draft && day(p.draft),
  }
}
