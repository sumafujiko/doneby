// Which day the app is on. A day doesn't end at midnight: it goes on until you wake up or start a new one.
//  - At night (midnight until a while before you usually get up) the app stays on the day before, unless the new one
//    was begun already.
//  - After that it moves on, except while a plan started the day before is still under way (night shifts, late
//    evenings): started, with tasks left, and touched in the last 12 hours.
//  - What was chosen in the app ("start the new day", "still the old one") counts before all of this.
// No DOM: tests in tests/dayroll.test.ts.

import { isFreeTime } from './freetime.ts'

export interface RollDay {
  startedAt?: number
  wokeAt?: number
  items?: { status: string; doneAt?: number; t?: string; k?: string }[]
}
/** What the person said about the day (key `dp-day`, this device only). */
export interface DayChoice {
  date: string
  at: number
}
export const DAY_CHOICE = 'dp-day'

/** how long a started plan stays open after it was last touched, ms */
export const CARRY_MS = 12 * 36e5
/** as long as this without a touch in the morning, and one may have slept in between, ms */
const SLEPT_MS = 4 * 36e5

const lastTouch = (d: RollDay) => Math.max(d.startedAt || 0, ...(d.items || []).map(i => i.doneAt || 0))

/** `running`: a clock started on that day still runs. Then the day stays open, so that Play can ask about it. */
export function carryOver(yesterday: RollDay | null, now: number, running = false): boolean {
  if (!yesterday?.startedAt || !yesterday.items) return false
  if (!yesterday.items.some(i => i.status === 'todo' && !isFreeTime(i))) return false
  return running || now - lastTouch(yesterday) < CARRY_MS
}

/** When the night is over, minutes after midnight: two hours before the usual wake-up, between 4:00 and 10:00. */
export function nightEnds(wake?: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(wake || '')
  return Math.max(240, Math.min(600, (m ? +m[1] * 60 + +m[2] : 420) - 120))
}

export interface RollInfo {
  /** the calendar's date now, and the one before */
  today: string
  yesterday: string
  /** those two days as they are saved */
  newDay: RollDay | null
  oldDay: RollDay | null
  /** was doneby used on any day before this one? */
  used: boolean
  now: number
  /** minutes after midnight, now */
  clock: number
  /** the usual wake-up time, HH:MM */
  wake?: string
  choice?: DayChoice | null
  /** the clock of a task of the day before still runs, since then (ms) */
  running?: number
}
const begun = (d: RollDay | null) => !!d && !!(d.startedAt || d.wokeAt)

/** The day the app is on. */
export function dayNow(o: RollInfo): string {
  if (o.choice?.date === o.today || begun(o.newDay)) return o.today
  if (o.clock < nightEnds(o.wake) && o.used) return o.yesterday
  if (o.choice?.date === o.yesterday && o.now - o.choice.at < CARRY_MS) return o.yesterday
  return carryOver(o.oldDay, o.now, !!o.running) ? o.yesterday : o.today
}

/** In the morning on the day before, after a long time without a touch: was that a night's sleep? Then it asks. */
export const maybeSlept = (o: RollInfo): boolean =>
  dayNow(o) === o.yesterday &&
  o.clock >= nightEnds(o.wake) &&
  o.choice?.date !== o.yesterday &&
  !!o.oldDay &&
  o.now - Math.max(lastTouch(o.oldDay), o.running || 0) >= SLEPT_MS
