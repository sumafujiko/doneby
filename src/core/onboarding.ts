// What older versions left behind on a first visit: an unfinished practice task, and a saved step. Nothing is made up
// any more (features/onboarding/). Pure, zero-DOM and zero runtime imports so `node --test` runs directly on it.
import type { Item } from './types'

/** The practice task older versions put on the first day. It is never made any more; only cleaned up. */
export const SETUP_KEY = 'onboard'
export const SKIP_SETUP_REASON = 'Skipped onboarding'
/** From this saved step on, the person was on the real plan already. */
const ON_THE_PLAN = 3

/** True once the first visit is over: finished, skipped, or left on the plan in an older version. */
export const pastSetup = (quest: number | 'done' | undefined | null, onboarded?: boolean): boolean =>
  quest === 'done' || !!onboarded || (typeof quest === 'number' && quest >= ON_THE_PLAN)

export function isSetupActivity(it: Pick<Item, 'k'> | null | undefined): boolean {
  return !!it && it.k === SETUP_KEY
}

/** Take an older version's unfinished practice task off the day. Returns whether there was one. */
export function dropSetupActivity(items: Item[], now = Date.now()): boolean {
  const it = items.find(i => isSetupActivity(i) && i.status === 'todo')
  if (!it) return false
  it.status = 'dropped'
  it.droppedAt = now
  it.reason = SKIP_SETUP_REASON
  return true
}
