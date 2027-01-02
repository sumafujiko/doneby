// Edit works on a copy of today, not on today itself. This file is the thinking behind it, without storage or DOM:
// putting what happened live since the copy was made into it (ticks, timers, extra time are never lost), and saying what
// is different, for the review before it is saved. The copy itself is S.edit; D() hands it out while Edit is open.
import { knownBy } from './honest'
import { canonical, deepEqual, mergeKeyedList3Way, mergeObject3Way, type MergeMeta } from './syncMerge.ts'
import type { CheckItem, Day, Item } from './types'

export interface EditDraft {
  date: string
  /** today as it was when the copy was last brought up to date */
  base: Day
  /** the copy that is being changed */
  day: Day
  /** the copy before each step, oldest first (JSON) */
  undo: string[]
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
/** The copy's own changes win, except where a rule below says that what happened does. */
const META: MergeMeta = { localAt: 1, remoteAt: 0, localDev: 'draft', remoteDev: 'live' }

/** What happened, not what was planned: on these the live day is always right. */
const HAPPENED = [
  'status',
  'doneAt',
  'doneAbout',
  'reported',
  'startAt',
  'held',
  'early',
  'repsDone',
  'repLog',
  'count',
  'reason',
  'droppedAt',
  'stoppedEarly',
  'pushed',
  'shrunk',
  'orig',
  'nudged',
  'logged',
] as const
/** What is only written down on a day, never planned: it goes to the live day at once (store.ts save). */
export const RECORDS = ['coffee', 'taps', 'wrap', 'brief'] as const

const isOpen = (i: Item) => i.status === 'todo'
/** What happened live since wins; what only the copy says (a pasted plan can tell what was done) stays. */
const live1 = (b: unknown, l: unknown, r: unknown) => (deepEqual(b ?? null, r ?? null) ? l : r)

/** The copy's steps, with every tick that was made or taken back live. */
function mergeSteps(b?: CheckItem[], l?: CheckItem[], r?: CheckItem[]): CheckItem[] | undefined {
  if (!l) return r?.some(c => c.ok) ? r : l
  const was = new Map((b || []).map(c => [c.t, !!c.ok])),
    now = new Map((r || []).map(c => [c.t, !!c.ok]))
  return l.map(c => {
    const on = now.get(c.t)
    return on !== undefined && on !== was.get(c.t) ? { ...c, ok: on } : c
  })
}

function mergeTask(b: Item | null, l: Item, r: Item): Item {
  // finished, skipped or opened again meanwhile: that is how it is, whatever was planned for it
  if (b && b.status !== r.status) return copy(r)
  const custom: Record<string, (b: unknown, l: unknown, r: unknown) => unknown> = {
    checks: (x, y, z) =>
      mergeSteps(x as CheckItem[] | undefined, y as CheckItem[] | undefined, z as CheckItem[] | undefined),
  }
  for (const k of HAPPENED) custom[k] = live1
  const out = mergeObject3Way(
    b as unknown as Record<string, unknown> | null,
    l as unknown as Record<string, unknown>,
    r as unknown as Record<string, unknown>,
    META,
    custom,
  ) as unknown as Item
  // sets that are done stay done: at least one is left to do, as everywhere
  const n = out.repsDone || 0
  if (isOpen(out) && n > 0 && (out.reps || 0) <= n) out.reps = n + 1
  return out
}

/** The copy `mine` of the day `base`, with everything that happened on the live day since. */
export function mergeEdit(base: Day, mine: Day, live: Day): Day {
  if (deepEqual(base, live)) return copy(mine)
  if (deepEqual(base, mine)) return copy(live)
  const had = new Map(base.items.map(i => [i.id, i])),
    has = new Set(mine.items.map(i => i.id)),
    // taken off the copy: gone, unless it was finished meanwhile
    liveItems = live.items.filter(i => {
      const b = had.get(i.id)
      return !b || has.has(i.id) || (i.status === 'done' && b.status !== 'done')
    })
  const out = mergeObject3Way(
    { ...base, items: undefined },
    { ...mine, items: undefined },
    { ...live, items: undefined },
    META,
    Object.fromEntries(
      [...RECORDS, 'startedAt', 'plannedEnd', 'endedAt', 'mode', 'wokeAt'].map(k => [k, live1]),
    ),
  ) as unknown as Day
  out.items = mergeKeyedList3Way(base.items, mine.items, liveItems, i => i.id, mergeTask, META)
  out.coffee ||= []
  return out
}

/** Has something of it been done, or timed? Then it stays in the day's history when it is taken off. */
export const isBegun = (i: Item, running?: string) =>
  i.id === running ||
  !!i.startAt ||
  (i.repsDone || 0) > 0 ||
  (i.count || 0) > 0 ||
  !!i.checks?.some(c => c.ok)

/** The task whose timer runs is the one going on: it stays before every other open one. Returns true if it moved. */
export function keepRunningFirst(items: Item[], running?: string): boolean {
  const at = running ? items.findIndex(i => i.id === running && isOpen(i) && !i.parent) : -1,
    first = items.findIndex(i => isOpen(i) && !i.draft && !i.parent)
  if (at < 0 || first < 0 || first >= at) return false
  items.splice(first, 0, ...items.splice(at, 1))
  return true
}

/** The day as it is once the copy is saved. `running`: the task whose timer is going. */
export function finalDay(e: EditDraft, live: Day, o: { now: number; running?: string }): Day {
  const out = mergeEdit(e.base, e.day, live)
  // something added here and taken off again was never planned
  const real = new Set(live.items.map(i => i.id))
  out.items = out.items.filter(i => !i.draft && !(i.status === 'dropped' && i.droppedAt && !real.has(i.id)))
  const has = new Set(out.items.map(i => i.id))
  live.items.forEach((i, at) => {
    if (has.has(i.id) || i.draft || !(i.status === 'done' || (isOpen(i) && isBegun(i, o.running)))) return
    // what was done and timed stays: a finished task as it is, and one that was begun counts as skipped from here
    const before = live.items
      .slice(0, at)
      .filter(x => has.has(x.id))
      .at(-1)
    out.items.splice(before ? out.items.findIndex(x => x.id === before.id) + 1 : 0, 0, {
      ...copy(i),
      ...(isOpen(i) ? { status: 'dropped' as const, droppedAt: o.now } : {}),
    })
    has.add(i.id)
  })
  // what went on during a task that is gone is a task of its own now
  const on = new Set(out.items.filter(i => i.status !== 'dropped').map(i => i.id))
  for (const i of out.items) if (isOpen(i) && i.parent && !on.has(i.parent)) delete i.parent
  keepRunningFirst(out.items, o.running)
  return out
}

// ---- what is different ----
export interface EditChange {
  kind: 'added' | 'removed' | 'changed' | 'moved'
  item: Item
  was?: Item
  /** the names of its fields that are different */
  fields: string[]
  /** it stands somewhere else among the other tasks */
  moved?: boolean
}
/** Kept up by the app itself: no change anybody made. */
const QUIET = new Set([
  'est',
  'startAt',
  'held',
  'repLog',
  'nudged',
  'laid',
  'gbl',
  'aft',
  'since',
  'groupId',
  'early',
  'droppedAt',
])

/** The fewest tasks that have to move to get from one order to the other. */
export function movedIds(from: string[], to: string[]): Set<string> {
  const at = new Map(from.map((id, i) => [id, i])),
    list = to.filter(id => at.has(id)),
    best: number[] = [],
    prev: number[] = []
  let end = -1
  list.forEach((id, i) => {
    best[i] = 1
    prev[i] = -1
    for (let j = 0; j < i; j++)
      if (at.get(list[j])! < at.get(id)! && best[j] + 1 > best[i]) {
        best[i] = best[j] + 1
        prev[i] = j
      }
    if (end < 0 || best[i] > best[end]) end = i
  })
  const stay = new Set<string>()
  for (let i = end; i >= 0; i = prev[i]) stay.add(list[i])
  return new Set(list.filter(id => !stay.has(id)))
}

/** Which side of the tree each task stands on: the one given to it, else left and right in turn (timeline.ts). */
const sides = (d: Day) =>
  new Map(
    shown(d)
      .filter(i => !i.parent)
      .map((i, n) => [i.id, i.side || (n % 2 ? 'R' : 'L')]),
  )
const shown = (d: Day) => d.items.filter(i => !i.draft && i.status !== 'dropped')
/** What is different about the tasks, in the order of the new day; what was taken off comes where it stood. */
export function dayChanges(was: Day, now: Day): EditChange[] {
  const old = new Map(shown(was).map(i => [i.id, i])),
    next = shown(now),
    has = new Set(next.map(i => i.id)),
    ids = (d: Day) =>
      shown(d)
        .filter(i => isOpen(i) && !i.parent)
        .map(i => i.id),
    moved = movedIds(ids(was), ids(now)),
    sideWas = sides(was),
    sideNow = sides(now),
    out: EditChange[] = []
  for (const i of next) {
    const b = old.get(i.id)
    if (!b) {
      out.push({ kind: 'added', item: i, fields: [] })
      continue
    }
    const x = b as unknown as Record<string, unknown>,
      y = i as unknown as Record<string, unknown>,
      // worked out again around another one: nobody changed that time
      guessed = [b, i].every(t => t.status === 'done' && knownBy(t, 's') === 'guess'),
      fields = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(
        k =>
          !QUIET.has(k) &&
          !(guessed && (k === 'doneAt' || k === 'known')) &&
          // a side that is only written down now is the one it had already
          (k === 'side'
            ? !!i.side && sideWas.get(i.id) !== sideNow.get(i.id)
            : canonical(x[k] ?? null) !== canonical(y[k] ?? null)),
      ),
      mv = moved.has(i.id)
    if (!fields.length && !mv) continue
    const onlyWhen = fields.every(k => k === 'at' || k === 'around')
    out.push({
      kind: onlyWhen ? 'moved' : 'changed',
      item: i,
      was: b,
      fields,
      ...(mv ? { moved: true } : {}),
    })
  }
  const all = shown(was)
  all.forEach((b, at) => {
    if (has.has(b.id)) return
    const before = all
        .slice(0, at)
        .filter(x => has.has(x.id))
        .at(-1),
      pos = before ? next.findIndex(x => x.id === before.id) : -1
    // after every change that stands before that place
    let k = out.length
    while (k > 0 && out[k - 1].kind !== 'removed' && next.indexOf(out[k - 1].item) > pos) k--
    out.splice(k, 0, { kind: 'removed', item: b, was: b, fields: [] })
  })
  return out
}

/** The things about the day itself that Edit can change. */
export const DAY_FIELDS = ['wokeAt', 'planStart', 'bed', 'gap', 'blocks'] as const
export const dayFieldChanges = (was: Day, now: Day) =>
  DAY_FIELDS.filter(k => canonical(was[k] ?? null) !== canonical(now[k] ?? null))

/** How many things are different: tasks, and the times of the day. */
export const countChanges = (was: Day, now: Day) =>
  dayChanges(was, now).length + dayFieldChanges(was, now).length

/** Put `from` into the object `to` that others hold on to: the same day and tasks stay the same objects. */
export function pourDay(to: Day, from: Day) {
  const mine = new Map(to.items.map(i => [i.id, i])),
    put = (a: object, b: object) => {
      for (const k of Object.keys(a)) if (!(k in b)) delete (a as Record<string, unknown>)[k]
      return Object.assign(a, b)
    }
  const items = from.items.map(i => {
    const old = mine.get(i.id)
    return old ? (put(old, i) as Item) : i
  })
  put(to, { ...from, items })
}
