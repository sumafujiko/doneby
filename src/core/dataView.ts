// What My data shows: every day, activity and tag there is something saved about, also where only the history knows it.
// Pure.
import { unsureTimes } from './honest'
import { aboutTasks, sessionsFrom, type DayEvent, type Session } from './events'
import { PLACE, WHO, peopleOf, placeOf, type NameKind } from './details'
import { findModule, moduleIdOf } from './modules'
import { title } from './plan'
import { entryId, tagInHistory, tagIndex, tagOf } from './tags'
import { statesFrom, type DayState } from './states'
import { entriesOf, trackerIdOf, trackerOf } from './trackers'
import type { Day, Item, Settings, Status } from './types'

export interface TaskRow {
  id: string
  name: string
  activity: string
  /** measured minutes; undefined when it was never timed */
  minutes?: number
  /** not measured: what the person said */
  said?: number
  status: Status
  /** taken off the day in the app; the history still has its times */
  offDay?: boolean
  tagId?: string
  tag?: string
  /** who came along and where it was */
  names?: { key: NameKind; id: string; t: string }[]
}
export interface DayRow {
  date: string
  tasks: TaskRow[]
  cups: number
  /** values of optional trackers: tracker id, its name and the value */
  logged: { id: string; name: string; value: number | boolean; unit?: string }[]
  states: DayState[]
}
export interface ActivityRow {
  id: string
  name: string
  tasks: number
  days: number
  minutes: number
}
export interface TagRow {
  key: string
  id: string
  name: string
  url?: string
  /** tasks that have it */
  tasks: number
  minutes: number
}

const namesOf = (tags: Settings['tags'], x: Pick<Item, 'with' | 'place'>): Pick<TaskRow, 'names'> => {
  const place = placeOf(tags, x),
    names = [
      ...peopleOf(tags, x).map(r => ({ key: WHO as NameKind, ...r })),
      ...(place ? [{ key: PLACE as NameKind, ...place }] : []),
    ]
  return names.length ? { names } : {}
}
/** Newest day first. */
export function dayRows(days: Day[], events: DayEvent[], tags: Settings['tags']): DayRow[] {
  const timed = new Map<string, Session[]>()
  const recordedDates = new Set<string>()
  for (const e of events) if (aboutTasks(e)) recordedDates.add(e.date)
  for (const s of sessionsFrom(events)) {
    const k = s.date + '|' + s.itemId
    timed.set(k, [...(timed.get(k) || []), s])
  }
  const sum = (l: Session[]) => Math.round(l.reduce((a, s) => a + s.minutes, 0))
  const by = new Map<string, DayRow>()
  const row = (date: string) => {
    let r = by.get(date)
    if (!r) by.set(date, (r = { date, tasks: [], cups: 0, logged: [], states: [] }))
    return r
  }
  for (const d of days) {
    const r = row(d.date)
    r.cups = d.coffee?.length || 0
    const preRecord = !recordedDates.has(d.date)
    for (const it of d.items) {
      if (it.draft) continue
      const k = d.date + '|' + it.id,
        s = timed.get(k),
        t = tagOf(tags, it)
      timed.delete(k)
      const legacyMin =
        it.status === 'done' &&
        it.startAt &&
        it.doneAt &&
        !it.early &&
        !unsureTimes(it) &&
        it.doneAt > it.startAt
          ? Math.round((it.doneAt - it.startAt) / 60000)
          : preRecord && it.status === 'done'
            ? it.reps
              ? it.m * it.reps
              : it.m
            : undefined
      r.tasks.push({
        id: it.id,
        name: title(it),
        activity: moduleIdOf(it),
        minutes: s ? sum(s) : legacyMin,
        ...(it.reported && !s && legacyMin === undefined ? { said: it.reported } : {}),
        status: it.status,
        tag: t?.t,
        tagId: t?.id,
        ...namesOf(tags, it),
      })
    }
  }
  for (const s of timed.values()) {
    const { date, itemId, name, activity } = s[0],
      t = tagInHistory(tags, s[0])
    row(date).tasks.push({
      id: itemId,
      name: name || findModule(activity)?.name || activity || itemId,
      activity: activity || '',
      minutes: sum(s),
      status: s[0].status === 'done' ? 'done' : 'todo',
      offDay: true,
      tag: t?.t,
      tagId: t?.id,
      ...namesOf(tags, { with: s[0].with, place: s[0].place || undefined }),
    })
  }
  for (const id of new Set(events.flatMap(e => trackerIdOf(e) || []))) {
    const t = trackerOf(id)
    for (const e of entriesOf({ id, per: t?.per || 'day' }, events))
      row(e.date).logged.push({
        id,
        name: t?.name || e.name,
        value: e.value,
        ...(e.unit ? { unit: e.unit } : {}),
      })
  }
  for (const s of statesFrom(events)) row(s.date).states.push(s)
  return [...by.values()]
    .filter(r => r.tasks.length || r.cups || r.logged.length || r.states.length)
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}

/** Most used first. */
export function activityRows(rows: DayRow[]): ActivityRow[] {
  const by = new Map<string, ActivityRow & { on: Set<string> }>()
  for (const d of rows)
    for (const t of d.tasks) {
      if (!t.activity) continue
      let a = by.get(t.activity)
      if (!a)
        by.set(
          t.activity,
          (a = {
            id: t.activity,
            name: findModule(t.activity)?.name || t.name,
            tasks: 0,
            days: 0,
            minutes: 0,
            on: new Set(),
          }),
        )
      a.tasks++
      a.minutes += t.minutes || 0
      a.on.add(d.date)
    }
  return [...by.values()]
    .map(({ on, ...a }) => ({ ...a, days: on.size }))
    .sort((a, b) => b.tasks - a.tasks || a.name.localeCompare(b.name))
}

/** By activity (its key), in the order they were used last; tags that only a task has come after the saved ones. */
export function tagRows(rows: DayRow[], days: Day[], tags: Settings['tags']): TagRow[] {
  const out = new Map<string, TagRow>()
  for (const [key, list] of Object.entries(tags || {}))
    for (const e of list) {
      const x = typeof e === 'string' ? { t: e } : e,
        id = entryId(key, x)
      // merged into another tag on one device, still in the list on another
      if (tagIndex(tags).get(id)?.e.t !== x.t) continue
      out.set(id, { key, id, name: x.t, url: x.u, tasks: 0, minutes: 0 })
    }
  const keyOf = new Map(
    days.flatMap(d =>
      d.items.map(it => [d.date + '|' + it.id, it.extra || !it.k ? 't:' + title(it).toLowerCase() : it.k]),
    ),
  )
  for (const d of rows)
    for (const t of d.tasks) {
      for (const n of t.names || []) {
        const r = out.get(n.id) || { key: n.key, id: n.id, name: n.t, tasks: 0, minutes: 0 }
        out.set(n.id, r)
        r.tasks++
        r.minutes += t.minutes || 0
      }
      if (!t.tagId || !t.tag) continue
      let r = out.get(t.tagId)
      if (!r)
        out.set(
          t.tagId,
          (r = {
            key: keyOf.get(d.date + '|' + t.id) || t.activity,
            id: t.tagId,
            name: t.tag,
            tasks: 0,
            minutes: 0,
          }),
        )
      r.tasks++
      r.minutes += t.minutes || 0
    }
  return [...out.values()]
}
