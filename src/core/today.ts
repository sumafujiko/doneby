// What puts tasks on today, other than typing them in: a saved plan, a plan without a date, yesterday's changes. They
// start now, like a pasted plan does (core/ahead.ts, core/exchange.ts).
import { comeAhead, hasCome, wakeDay, type Passed } from './ahead'
import { LIVE_DATE, dayEnds } from './plan'
import { S } from './state'
import type { Day } from './types'

/** Move what is not finished out of the past. `only`: just the tasks that came now. */
export function startsNow(day: Day, only?: Set<string>): Passed[] {
  const date = day.date || LIVE_DATE,
    now = Date.now()
  if (date < LIVE_DATE || !hasCome(date, now)) return []
  const running = date === LIVE_DATE && S.timer ? S.timer.id.split('#')[0] : undefined
  return comeAhead(day, { now, ends: dayEnds(date), only, running })
}

/** You woke up at `at`: today follows from it (core/ahead.ts). */
export const wokeToday = (day: Day, at: number) =>
  wakeDay(day, at, {
    now: Date.now(),
    ends: dayEnds(day.date || LIVE_DATE),
    running: S.timer ? S.timer.id.split('#')[0] : undefined,
  })
