// What is usual for this person, from their own days: when they wake up and go to bed, and how long things take
// (core/learn.ts). It fills in what nobody said and never replaces what somebody typed. Below ENOUGH it only says that
// it doesn't know yet. The days are read, nothing is saved.
import { wokeGuess } from './honest'
import { dayKey, readJSON } from './backend'
import { ENOUGH, usualOf, type Learned } from './learn'
import { shiftDate } from './history'
import { builtinModules, isBuiltinExtra, moduleIdOf, userModule } from './modules'
import { S } from './state'
import { today } from './time'
import type { CardTpl, Day, Item } from './types'

export { ENOUGH }

export interface UsualTime {
  /** minutes after midnight, 0 to 1439 */
  min: number
  /** how many days it is from */
  n: number
  enough: boolean
  /** only from weekends, or only from the other days */
  kind?: 'weekend' | 'week'
}
const DAY = 1440
/** How many days back are looked at. */
const BACK = 42
const weekend = (date: string) => [0, 6].includes(new Date(date + 'T12:00').getDay())

/** The average without the odd ones out: the middle half of the values, or all of them while there are few. */
export function middle(values: number[]): number {
  const v = values.slice().sort((a, b) => a - b),
    off = v.length < 5 ? 0 : Math.floor(v.length / 4),
    mid = v.slice(off, v.length - off)
  return mid.reduce((a, b) => a + b, 0) / mid.length
}

/**
 * A usual time of day from what is known, newest first. Weekends and the other days are kept apart once there are
 * enough of the kind asked for. `from`: where the day is cut, so 23:50 and 00:10 are close to each other.
 */
export function usualTime(all: { date: string; min: number }[], date: string, from = 0): UsualTime | null {
  const same = all.filter(x => weekend(x.date) === weekend(date)),
    own = same.length > ENOUGH && same.length < all.length,
    list = own ? same.slice(0, 10) : all.slice(0, 14)
  if (!list.length) return null
  const m = middle(list.map(x => (x.min - from + DAY) % DAY)) + from
  return {
    min: (Math.round(m / 5) * 5) % DAY,
    n: list.length,
    enough: list.length >= ENOUGH,
    ...(own ? { kind: weekend(date) ? ('weekend' as const) : ('week' as const) } : {}),
  }
}

type Known = { date: string; min: number }[]
let cache: { on: string; at: number; wake: Known; bed: Known } | null = null
export const forgetUsual = () => void (cache = null)
const minutes = (t: number) => {
  const d = new Date(t)
  return d.getHours() * 60 + d.getMinutes()
}
/** The wake-up times and bedtimes given on the days before today, newest first. Read again once a minute. */
function known() {
  const on = today()
  if (cache?.on === on && Math.abs(Date.now() - cache.at) < 60_000) return cache
  const wake: Known = [],
    bed: Known = []
  for (let i = 1; i <= BACK; i++) {
    const date = shiftDate(on, -i),
      d = readJSON<Day>(dayKey(date))
    if (typeof d?.wokeAt === 'number' && !wokeGuess(d)) wake.push({ date, min: minutes(d.wokeAt) })
    if (typeof d?.bed === 'number') bed.push({ date, min: minutes(d.bed) })
  }
  return (cache = { on, at: Date.now(), wake, bed })
}
export const usualWake = (date: string) => usualTime(known().wake, date)
/** Bedtimes are cut at noon: past midnight is late, not early. */
export const usualBed = (date: string) => usualTime(known().bed, date, 720)

const hhmm = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
/**
 * The usual wake-up and bedtime to plan with, "HH:MM": as typed in Settings, else what the days say (never for a
 * day that is over: that would be made up).
 */
export const wakeTimeFor = (date: string): string | undefined => {
  if (S.set.wakeTime || date < today()) return S.set.wakeTime
  const u = usualWake(date)
  return u?.enough ? hhmm(u.min) : undefined
}
export const bedTimeFor = (date: string): string | undefined => {
  if (S.set.bedtime || date < today()) return S.set.bedtime
  const u = usualBed(date)
  return u?.enough ? hhmm(u.min) : undefined
}

// ---- how long things take ----
/** What is known about how long this takes; for a task with sets, one set. */
export const lengthOf = (activity: string, sets: boolean): Learned | undefined =>
  usualOf(activity + (sets ? '|set' : ''))
/** Did somebody choose this template's length? An own activity's is theirs; a built-in one only once it was changed. */
function chosen(t: CardTpl, id: string): boolean {
  if (t.typed) return true
  const own = userModule(id)
  if (own) return builtinModules().find(m => m.id === id)?.minutes !== own.minutes
  // a quick task kept from before this was noted: anything but the 30 it starts with was chosen
  return !(t.k && t.k !== 'c') && !isBuiltinExtra(id) && t.m !== 30
}
/** The template with the length it usually takes, when nobody chose one and there is enough to go by. */
export function withUsual(t: CardTpl): CardTpl {
  if (t.kind === 'fill') return t
  const id = moduleIdOf({ k: t.k || 'c', t: t.t } as Item),
    u = lengthOf(id, !!t.reps)
  return u && u.times.length >= ENOUGH && !chosen(t, id) ? { ...t, m: u.usual, est: u.usual } : t
}
/** Is this length the usual one, filled in by the app? */
export const isUsual = (x: { m: number; est?: number }) => x.est !== undefined && x.est === x.m
