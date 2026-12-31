// States: what a stretch of a day was like (ill, travelling, visitors), never something to tick off. A state is no task:
// it takes no time from the plan, never moves done-by, is never "next" and earns nothing. Each one is a `state` event in
// the history (events.ts), so sync, the backup and deleting a day cover it. The last event about a state counts; one
// with `takes` takes it back. No DOM.
import { addEvent, eventsNow, type DayEvent } from './events'
import type { PlanState } from './format'
import { clockOn, timeOn } from './time'

export interface DayState {
  id: string
  /** the doneby day it belongs to */
  date: string
  name: string
  icon?: string
  /** UTC ms; without a start it is the whole day */
  start?: number
  end?: number
  /** the must-dos should be done before it begins */
  before?: boolean
}
/** What people say most, with an icon. Anything else can be typed. */
export const STATES = [
  { name: 'Drinking', icon: '🍺' },
  { name: 'Ill', icon: '🤒' },
  { name: 'Travelling', icon: '🧳' },
  { name: 'Day off', icon: '🌴' },
  { name: 'Visitors', icon: '👋' },
] as const
export const MAX_STATES = 8
const PRE = 'state:'

const clean = (v: unknown, n: number) =>
  typeof v === 'string'
    ? v
        .replace(/[\p{Cc}<>]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, n)
        .trim()
    : ''
export const stateKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'state'
export const iconFor = (name: string) => STATES.find(s => stateKey(s.name) === stateKey(name))?.icon

/** Every state that counts, by day and then by when it begins (a whole day first). */
export function statesFrom(events: DayEvent[]): DayState[] {
  const last = new Map<string, DayEvent>()
  for (const e of events) {
    const id = e.type === 'state' && e.data?.state
    if (typeof id !== 'string') continue
    const was = last.get(e.date + '|' + id)
    if (!was || was.at < e.at || (was.at === e.at && was.id < e.id)) last.set(e.date + '|' + id, e)
  }
  const time = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : undefined)
  return [...last.values()]
    .flatMap((e): DayState[] => {
      const d = e.data!,
        name = clean(e.name, 40)
      if (d.takes || !name) return []
      const start = time(d.start),
        end = start === undefined ? undefined : time(d.end),
        icon = clean(d.icon, 8)
      return [
        {
          id: d.state as string,
          date: e.date,
          name,
          ...(icon ? { icon } : {}),
          ...(start !== undefined ? { start } : {}),
          ...(end !== undefined && end > start! ? { end } : {}),
          ...(d.before && start !== undefined ? { before: true } : {}),
        },
      ]
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.start ?? 0) - (b.start ?? 0)))
}
export const statesOn = (date: string, events: DayEvent[] = eventsNow(date, date)) =>
  statesFrom(events).filter(s => s.date === date)

const newId = () => 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
/** Write one down, or put one right (the same id). */
export function putState(s: Omit<DayState, 'id'> & { id?: string }): DayState | null {
  const name = clean(s.name, 40)
  if (!name) return null
  const id = s.id || newId(),
    icon = clean(s.icon, 8) || iconFor(name)
  addEvent({
    type: 'state',
    date: s.date,
    activity: PRE + stateKey(name),
    name,
    at: nextAt(s.date, id),
    data: {
      state: id,
      ...(icon ? { icon } : {}),
      ...(s.start !== undefined ? { start: s.start } : {}),
      ...(s.start !== undefined && s.end !== undefined && s.end > s.start ? { end: s.end } : {}),
      ...(s.before && s.start !== undefined ? { before: true } : {}),
    },
  })
  return statesOn(s.date).find(x => x.id === id) || null
}
/** Take one off its day. It stays in the record, but no longer counts; putState with the same id brings it back. */
export const takeState = (s: Pick<DayState, 'id' | 'date' | 'name'>) =>
  void addEvent({
    type: 'state',
    date: s.date,
    activity: PRE + stateKey(s.name),
    name: s.name,
    at: nextAt(s.date, s.id),
    data: { state: s.id, takes: true },
  })
/** Later than what is there about it, also when that came from a device whose clock runs ahead. */
const nextAt = (date: string, id: string) =>
  Math.max(
    Date.now(),
    ...eventsNow(date, date).flatMap(e => (e.type === 'state' && e.data?.state === id ? [e.at + 1] : [])),
  )

/** The state the must-dos have to be done before: the first one that asks for it. */
export const goalState = (list: DayState[]) =>
  list.filter(s => s.before && s.start !== undefined).sort((a, b) => a.start! - b.start!)[0] as
    (DayState & { start: number }) | undefined
/** How many minutes the must-dos run past it, or 0. */
export const pastGoal = (goal: { start: number } | undefined, doneBy: number) =>
  goal ? Math.max(0, Math.floor(doneBy / 60_000) - Math.floor(goal.start / 60_000)) : 0

// ---- on a plan card and in a file ----
export const stateToPlan = (s: DayState): PlanState => {
  const clock = (t?: number) => (t === undefined ? null : clockOn(t, s.date))
  return {
    name: s.name,
    ...(s.icon ? { icon: s.icon } : {}),
    ...(clock(s.start) ? { start: clock(s.start)! } : {}),
    ...(clock(s.end) ? { end: clock(s.end)! } : {}),
    ...(s.before ? { before: true } : {}),
  }
}
/**
 * What the states of a plan do to a day: which to write down and which to take off. The same name on the same day is
 * the same state. A state that is not mentioned stays.
 */
export function planStates(list: PlanState[] | undefined, date: string, have: DayState[]) {
  const put: (Omit<DayState, 'id'> & { id?: string })[] = [],
    take: DayState[] = []
  for (const p of (list || []).slice(0, MAX_STATES)) {
    const was = have.find(s => stateKey(s.name) === stateKey(p.name))
    if (p.change === 'removed') {
      if (was) take.push(was)
      continue
    }
    const start = p.start ? timeOn(p.start, date) : undefined
    let end = p.end ? timeOn(p.end, date) : undefined
    if (start !== undefined && end !== undefined && end <= start) end += 864e5 // "22:00 to 01:00"
    const next = {
      date,
      name: was?.name || p.name,
      icon: p.icon || was?.icon || iconFor(p.name),
      start,
      end: start === undefined ? undefined : end,
      before: !!p.before && start !== undefined,
    }
    if (was && was.start === next.start && was.end === next.end && !!was.before === next.before) continue
    put.push({ ...next, ...(was ? { id: was.id } : {}) })
  }
  return { put, take }
}
/** Do that. Returns a function that puts it back. */
export function applyStates(list: PlanState[] | undefined, date: string): () => void {
  const have = statesOn(date),
    { put, take } = planStates(list, date, have),
    made = put.flatMap(s => putState(s) || [])
  take.forEach(takeState)
  return () => {
    for (const s of made) {
      const was = have.find(x => x.id === s.id)
      if (was) putState(was)
      else takeState(s)
    }
    take.forEach(putState)
  }
}
