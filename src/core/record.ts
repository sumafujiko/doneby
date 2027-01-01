// Writes the history record (events.ts) from what the app saves: every save of a day is compared with the day as it was
// saved before, and every change of the timer with the timer before. So no button can forget to write its event.
import { addEvent, eventsNow, sessionsFrom, type EventData, type NewEvent, type Session } from './events'
import { cleanLinked, thingsOf } from './details'
import { isGuess, unsureTimes } from './honest'
import { counters, moduleIdOf } from './modules'
import { title } from './plan'
import { isRepCard, totalMinutes } from './reps'
import { S } from './state'
import type { Day, Item, Timer } from './types'

/** Where a change comes from, when it isn't a tap in the app ("import"). */
let source = ''
export function withSource<T>(why: string, fn: () => T): T {
  const was = source
  source = why
  try {
    return fn()
  } finally {
    source = was
  }
}

const restOf = (it: Item) => it.rest ?? S.set.rest ?? 5
/** What an event says about its task. */
export function facts(it: Item): EventData {
  const d: EventData = {}
  if (it.kind) d.kind = it.kind
  if (it.block) d.block = it.block
  if (it.parent) d.parent = it.parent
  if (it.tag) d.tag = it.tag
  if (it.tag && it.tagId) d.tagId = it.tagId
  if (it.values && Object.keys(it.values).length) d.details = it.values
  if (it.with?.length) d.with = it.with
  if (it.place) d.place = it.place
  const linked = cleanLinked(it.linked)
  if (linked) d.linked = linked
  return d
}
/**
 * Who, where and what else, said outright, also when it is nobody and nothing: that is how a day on which it was never
 * asked is told apart from one without. A finished task says everything that counts with it, however it was put down.
 */
export function company(it: Item): EventData {
  const linked =
    it.status === 'done'
      ? Object.fromEntries(
          thingsOf(it, counters(), moduleIdOf(it), title(it)).map(x => [
            x.m.id,
            { n: x.n, ...(Object.keys(x.values).length ? { values: x.values } : {}) },
          ]),
        )
      : it.linked || {}
  return { with: it.with || [], place: it.place || null, linked }
}
const about = (date: string, type: NewEvent['type'], it: Item, data: EventData = {}): NewEvent => ({
  type,
  date,
  itemId: it.id,
  activity: moduleIdOf(it),
  name: it.t,
  data: { ...facts(it), ...data, ...(source ? { source } : {}) },
})

const WATCH = [
  't',
  'm',
  'reps',
  'rest',
  'gb',
  'w',
  'kind',
  'block',
  'parent',
  'around',
  'until',
  'type',
  'goal',
  'count',
] as const
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** The events between two saves of one day. Pure. */
export function dayEvents(was: Day | null, now: Day): NewEvent[] {
  const out: NewEvent[] = [],
    date = now.date,
    before = new Map((was?.items || []).filter(i => !i.draft).map(i => [i.id, i])),
    items = (now.items || []).filter(i => !i.draft)
  for (const it of items) {
    const old = before.get(it.id)
    before.delete(it.id)
    if (!old)
      out.push(
        about(date, 'planned', it, {
          planned: totalMinutes(it, restOf(it)),
          ...company(it),
          ...(isRepCard(it) ? { sets: it.reps } : {}),
          ...(it.at ? { fixed: it.at } : {}),
        }),
      )
    else {
      const diff: Record<string, unknown> = {}
      for (const k of WATCH) if (!same(old[k], it[k])) diff[k] = [old[k] ?? null, it[k] ?? null]
      if (!same(old.values, it.values) || !same(old.tag, it.tag)) diff.detailsWere = old.values ?? null
      const others = (['with', 'place', 'linked', 'counted'] as const).filter(k => !same(old[k], it[k]))
      // names are not repeated here: a person who is deleted has to go from everywhere
      if (others.length) diff.company = others
      if (Object.keys(diff).length)
        // the facts of the event keep their plain form; what changed is under `changes`
        out.push(about(date, 'changed', it, { changes: diff, ...(others.length ? company(it) : {}) }))
      if (!same(old.at, it.at))
        out.push(about(date, 'moved', it, { from: old.at ?? null, to: it.at ?? null }))
      else if (Number(it.pushed || 0) > Number(old.pushed || 0))
        out.push(about(date, 'moved', it, { later: true }))
    }
    const s0 = old?.status ?? 'todo'
    if (s0 !== it.status) {
      if (it.status === 'done')
        out.push(
          about(date, 'finished', it, {
            planned: totalMinutes(it, restOf(it)),
            ...company(it),
            ...(it.doneAt && !isGuess(it, 'e') ? { doneAt: it.doneAt } : {}),
          }),
        )
      else if (it.status === 'dropped')
        out.push(about(date, 'skipped', it, it.reason ? { reason: it.reason } : {}))
      else out.push(about(date, 'reopened', it))
    }
    if (it.reported !== undefined && it.status === 'done' && !same(old?.reported, it.reported))
      out.push(about(date, 'reported', it, { minutes: it.reported || undefined }))
    // the times of a finished task were put right by hand, or a plan says when it was
    const told =
      it.status === 'done' &&
      !it.early &&
      !unsureTimes(it) &&
      it.startAt &&
      it.doneAt &&
      it.doneAt > it.startAt
    if (
      told &&
      s0 === 'done' &&
      (old!.startAt !== it.startAt || old!.doneAt !== it.doneAt || unsureTimes(old!))
    )
      out.push(about(date, 'corrected', it, { start: it.startAt!, end: it.doneAt, trust: 'sure' }))
    else if (told && s0 !== 'done' && source === 'import')
      out.push(about(date, 'corrected', it, { start: it.startAt!, end: it.doneAt, trust: 'unsure' }))
  }
  for (const it of before.values()) out.push(about(date, 'changed', it, { removed: true }))
  const cups = now.coffee || [],
    had = was?.coffee || []
  const key = (c: unknown) => JSON.stringify(c)
  const left = had.map(key)
  for (const c of cups) {
    const k = left.indexOf(key(c))
    if (k >= 0) left.splice(k, 1)
    else out.push({ type: 'coffee', date, name: c.dr, data: { where: c.w, price: c.p, time: c.t } })
  }
  for (const k of left) out.push({ type: 'corrected', date, data: { of: 'coffee', removed: JSON.parse(k) } })
  return out
}

/** Well past its length: did it really take that long? Nobody knows until the person says so. */
export const RAN_OVER = (real: number, plan: number) => real - plan >= 5 && real > plan * 1.4
/** The measured and planned minutes of a task, or null when it was never timed. */
export function measured(date: string, itemId: string) {
  const rows = sessionsFrom(eventsNow(date, date)).filter(r => r.itemId === itemId)
  if (!rows.length) return null
  const sum = (f: (r: Session) => number) => Math.round(rows.reduce((s, r) => s + f(r), 0))
  return { real: sum(r => r.minutes), plan: sum(r => r.planned || 0) }
}
function overran(e: NewEvent) {
  if (e.data?.kind === 'open' || e.data?.kind === 'fill') return false
  const m = measured(e.date, e.itemId!)
  return !!m && m.plan > 0 && RAN_OVER(m.real, m.plan)
}

export function recordDay(was: Day | null, now: Day) {
  const list = dayEvents(was, now)
  if (!list.length) return
  // a time from a plan never replaces one that was really measured
  const timed = new Set(
    eventsNow(now.date, now.date)
      .filter(e => e.type === 'started')
      .map(e => e.itemId),
  )
  for (const e of list)
    if (e.type === 'finished' && overran(e)) addEvent({ ...e, data: { ...e.data, trust: 'unsure' } })
    else if (!(e.type === 'corrected' && e.data?.source === 'import' && timed.has(e.itemId))) addEvent(e)
}

// ---- the timer ----
let last: Timer | null = null
/** The timer as it was when the page opened: nothing happened yet. */
export const timerLoaded = (t: Timer | null) => {
  last = t && { ...t }
}
const itemOf = (t: Timer, day: Day | undefined) => day?.items.find(i => i.id === t.id.split('#')[0])

/** Compare the timer with what it was and write down what happened. */
export function recordTimer(now: Timer | null, day: Day | undefined) {
  const was = last
  last = now && { ...now }
  // the same stretch goes on, unless its clock was set back to nothing
  const same =
    !!was &&
    !!now &&
    was.id === now.id &&
    was.date === now.date &&
    !(was.run && now.run && was.run !== now.run && !now.acc)
  if (was?.run && !(same && now!.run)) {
    const it = itemOf(was, day)
    // what goes on now began a moment ago: this one stopped just before it, or the log reads the pause as the new one's
    const at = now?.run && Date.now() - now.run < 1000 ? Math.max(was.run, now.run - 1) : Date.now()
    addEvent({
      type: 'paused',
      date: was.date,
      itemId: was.id.split('#')[0],
      ...(it ? { name: it.t } : {}),
      at,
    })
  }
  if (!now?.run || (same && was!.run)) return
  const it = itemOf(now, day)
  if (!it) return
  if (!it.startAt) it.startAt = now.run
  const set = isRepCard(it) ? Number(now.id.split('#')[1]) || 0 : undefined
  if (same) return void addEvent(about(now.date, 'resumed', it, set === undefined ? {} : { set }))
  addEvent({
    ...about(now.date, 'started', it, {
      planned: it.m,
      brk: set ? restOf(it) : typeof it.at === 'number' ? 0 : (it.gb ?? day!.gap ?? 5),
      ...(set === undefined ? {} : { set, sets: it.reps }),
    }),
    at: now.run,
  })
}
