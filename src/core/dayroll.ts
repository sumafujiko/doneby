// Which day the app opens on. A day doesn't end at midnight: someone working nights, or up late, carries on with the
// plan they started. So after midnight the app stays on yesterday's plan while it is still under way: started, with
// tasks left, and touched in the last 12 hours. Otherwise it opens today. No DOM: tests in tests/dayroll.test.ts.

import { isFreeTime } from './freetime.ts'

export interface RollDay {
  startedAt?: number
  items?: { status: string; doneAt?: number; t?: string; k?: string }[]
}

/** how long a started plan stays open after it was last touched, ms */
export const CARRY_MS = 12 * 36e5

export function carryOver(yesterday: RollDay | null, now: number): boolean {
  if (!yesterday?.startedAt || !yesterday.items) return false
  if (!yesterday.items.some(i => i.status === 'todo' && !isFreeTime(i))) return false
  const last = Math.max(yesterday.startedAt, ...yesterday.items.map(i => i.doneAt || 0))
  return now - last < CARRY_MS
}
