// Two kinds of tasks. 'timed': the time is what counts (reading, gym, study). 'done': a tick is enough (shopping, a
// shower), and timing it is optional. Each activity has a sensible start; the person's own choice is in
// Settings.effort. Also what is known about how long a finished task took: measured by the clock, said by the person
// (Item.reported), or not at all. What was said is never mixed into what was measured. No DOM.
import { CATS } from './content'
import { kindOf } from './filter'
import { knownBy } from './honest'
import { daySessions } from './learn'
import { allModules, findModule, moduleIdOf, userModule } from './modules'
import { title } from './plan'
import { S } from './state'
import { typeOf } from './taskType'
import type { Item } from './types'

export type Effort = 'timed' | 'done'
const GROUPS = new Set(['Movement', 'Study', 'Creative'])
const TIMED = new Set([
  ...CATS.flatMap(([g, ids]) => (GROUPS.has(g) ? ids : [])),
  'med',
  'journal',
  'project-work',
  'job-search',
  'deep-work',
  'fun-reading',
])

/** How an activity starts out. One of my own is timed when it has sets, or a length of its own to keep to. */
export function defaultEffort(id: string): Effort {
  if (TIMED.has(id)) return 'timed'
  const m = userModule(id)
  return m && (m.type === 'sets' || m.reps || (m.type === 'timer' && m.kind !== 'open' && m.kind !== 'fill'))
    ? 'timed'
    : 'done'
}
const chosen = (id: string): Effort | undefined => {
  const v = S.set.effort?.[id]
  return v === 'timed' || v === 'done' ? v : undefined
}
export const effortFor = (id: string): Effort => chosen(id) ?? defaultEffort(id)
/** The activity of a task; one that was only typed, "Reading", counts as the activity of that name. */
const activityOf = (it: Item) => {
  const id = moduleIdOf(it)
  if (findModule(id)) return id
  const name = title(it).trim().toLowerCase()
  return allModules().find(m => m.name.toLowerCase() === name)?.id
}
/** A task without an activity is just done, unless it has sets. */
export const effortOf = (it: Item): Effort => {
  const id = activityOf(it)
  return chosen(id ?? kindOf(it)) ?? (typeOf(it) === 'sets' ? 'timed' : id ? defaultEffort(id) : 'done')
}
export const effortKey = (it: Item) => activityOf(it) ?? kindOf(it)
/** Choose it for this activity, on every day. Back to how it starts out: nothing is kept. */
export function setEffort(id: string, v: Effort) {
  const all = { ...S.set.effort }
  if (v === defaultEffort(id)) delete all[id]
  else all[id] = v
  if (Object.keys(all).length) S.set.effort = all
  else delete S.set.effort
}

/** Measured, said, worked out from what was said, or a guess; 'tick': nobody knows. */
export type Took = { how: 'timed' | 'said' | 'worked' | 'guess'; min: number } | { how: 'tick' }
/** What is known about how long a finished task took. */
export function tookOf(date: string, it: Item): Took {
  const rows = daySessions(date).filter(r => r.itemId === it.id)
  const by = knownBy(it, 'm')
  if (by && it.reported === undefined && !rows.some(r => r.trust === 'sure'))
    return by === 'unknown' ? { how: 'tick' } : { how: by === 'told' ? 'said' : by, min: it.m }
  // begun with the clock, and said afterwards to have been done: what was said is the whole of it
  if (rows.length && it.reported && it.early) return { how: 'said', min: it.reported }
  if (rows.length)
    return { how: 'timed', min: Math.max(1, Math.round(rows.reduce((s, r) => s + r.minutes, 0))) }
  if (it.reported) return { how: 'said', min: it.reported }
  return { how: 'tick' }
}
/** The minutes a finished task took, when that is known. */
export function minutesTaken(date: string, it: Item): number | undefined {
  const t = tookOf(date, it)
  return t.how === 'tick' ? undefined : t.min
}
/** Ask how long it took? Once, for a timed task that was finished without its clock. */
export const asksLength = (date: string, it: Item) =>
  it.status === 'done' &&
  !it.parent &&
  !it.draft &&
  it.reported === undefined &&
  effortOf(it) === 'timed' &&
  tookOf(date, it).how === 'tick'

const STEPS = [5, 10, 15, 20, 25, 30, 45, 60, 75, 90, 120, 150, 180, 240]
/** Five quick answers around how long it was meant to take. */
export function lengthChoices(planned: number): number[] {
  const near = STEPS.reduce((b, s, i) => (Math.abs(s - planned) < Math.abs(STEPS[b] - planned) ? i : b), 0),
    from = Math.max(0, Math.min(STEPS.length - 5, near - 2))
  return STEPS.slice(from, from + 5)
}
