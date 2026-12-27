// The first visit: the landing page, one setup screen (wake-up and bedtime), then two short hints on the real plan:
// add a first task, and read the finish time. Nothing is made up along the way: no practice task, no pretend timer.
// Pure, zero-DOM and zero runtime imports so `node --test` runs directly on it.
import type { Item } from './types'

/** The practice task older versions put on the first day. It is never made any more; only cleaned up. */
export const SETUP_KEY = 'onboard'
export const SKIP_SETUP_REASON = 'Skipped onboarding'

export type JourneyStepId = 'landing' | 'times' | 'first-task' | 'finish'

/** The steps in order. `Settings.quest` saves the 1-based step, or 'done'. */
export const JOURNEY_STEPS: readonly JourneyStepId[] = ['landing', 'times', 'first-task', 'finish']
export const JOURNEY_STEP_COUNT = JOURNEY_STEPS.length

/** The first step that happens on the plan itself, and is picked up again after a reload. */
export const FIRST_HINT_STEP = 3

/**
 * A saved `Settings.quest` as a step of today's journey. Older versions had 9 and 12 steps: anything past the
 * last one lands on the last, and what is not a number starts again.
 */
export function normalizeQuestStep(raw: number | 'done' | undefined | null): number | 'done' {
  if (raw === 'done') return 'done'
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1
  return Math.min(JOURNEY_STEP_COUNT, Math.max(1, Math.floor(raw)))
}

/** True when a workspace has finished or skipped the first visit. */
export function isJourneyDone(quest: number | 'done' | undefined | null, onboarded?: boolean): boolean {
  return quest === 'done' || !!onboarded
}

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

/** Is there a real task on the day (not a draft, not dropped, not the old practice task)? */
export function hasPlayablePlan(items: readonly Item[]): boolean {
  return items.some(i => i.status !== 'dropped' && !i.draft && !isSetupActivity(i))
}

/** The hint that fits the plan: add something first; once something is there, its finish time. */
export function hintFor(items: readonly Item[]): JourneyStepId {
  return hasPlayablePlan(items) ? 'finish' : 'first-task'
}
