// Phase 6: Pure 9-step first-use onboarding state machine, setup-activity lifecycle,
// in-memory simulated timer math, and Play-Mode transition rules (Decision #8).
// Pure, zero-DOM and zero runtime imports so `node --test` runs directly on it.
import type { Item } from './types'

/** Library key reserved for the first-time onboarding setup activity. */
export const SETUP_KEY = 'onboard'
export const SETUP_TITLE = 'Set up done/by'
export const SETUP_MINUTES = 5
export const SKIP_SETUP_REASON = 'Skipped onboarding'
export const REPLAY_HINT = 'You can replay onboarding anytime from Settings or the done/by logo menu.'

/** Default threshold (5 min) for deciding whether a pinned first task starts later vs immediately. */
export const AUTO_START_FUTURE_MARGIN_MS = 5 * 60_000

/** Typed identifiers for the exact 9-step First-Use Journey. */
export type JourneyStepId =
  | 'landing'
  | 'preferences'
  | 'create-setup'
  | 'guided-edit'
  | 'build-today'
  | 'show-finish'
  | 'to-tomorrow'
  | 'add-tomorrow'
  | 'finish-play'

export interface JourneyStepDef {
  /** 1-based step number (1..9). */
  index: number
  id: JourneyStepId
  title: string
  mascotLine: string
  /** Every onboarding step can be skipped safely. */
  skippable: boolean
  /** True while the in-memory simulated timer should tick on the setup activity (steps 4..8). */
  simTimerActive: boolean
}

/** Exact ordered 9-step First-Use Journey definition. */
export const JOURNEY_STEPS: readonly JourneyStepDef[] = [
  {
    index: 1,
    id: 'landing',
    title: 'Welcome',
    mascotLine: 'Map your day, see when you finish, then press play.',
    skippable: true,
    simTimerActive: false,
  },
  {
    index: 2,
    id: 'preferences',
    title: 'Your clock & rhythm',
    mascotLine: 'Set your sky, wake-up and bedtime, plus any fixed commitments.',
    skippable: true,
    simTimerActive: false,
  },
  {
    index: 3,
    id: 'create-setup',
    title: 'First activity',
    mascotLine: 'Tap + to add your first leaf — this setup itself counts!',
    skippable: true,
    simTimerActive: false,
  },
  {
    index: 4,
    id: 'guided-edit',
    title: 'Shape your leaves',
    mascotLine: 'Drag to reorder, flip sides, resize corners, or snip a break.',
    skippable: true,
    simTimerActive: true,
  },
  {
    index: 5,
    id: 'build-today',
    title: "Build today's plan",
    mascotLine: 'Add at least one real activity you want done today.',
    skippable: true,
    simTimerActive: true,
  },
  {
    index: 6,
    id: 'show-finish',
    title: 'Check your finish time',
    mascotLine: 'Every edit updates your done-by clock and bedtime margin live.',
    skippable: true,
    simTimerActive: true,
  },
  {
    index: 7,
    id: 'to-tomorrow',
    title: 'Peek into tomorrow',
    mascotLine: 'Scroll past tonight to drop into tomorrow on the same spine.',
    skippable: true,
    simTimerActive: true,
  },
  {
    index: 8,
    id: 'add-tomorrow',
    title: 'Plant one for tomorrow',
    mascotLine: 'Add one activity for tomorrow so morning-you wakes up ready.',
    skippable: true,
    simTimerActive: true,
  },
  {
    index: 9,
    id: 'finish-play',
    title: 'Ready to play',
    mascotLine: "Back to today! Setup is done — let's get your day done.",
    skippable: true,
    simTimerActive: false,
  },
] as const

export const JOURNEY_STEP_COUNT = JOURNEY_STEPS.length

/** Look up a step definition by 1-based index (clamped safely into 1..9). */
export function journeyStepByIndex(index: number): JourneyStepDef {
  const clamped = Number.isFinite(index) ? Math.min(JOURNEY_STEP_COUNT, Math.max(1, Math.floor(index))) : 1
  return JOURNEY_STEPS[clamped - 1]
}

/** Look up a step definition by typed id. */
export function journeyStepById(id: JourneyStepId): JourneyStepDef {
  return JOURNEY_STEPS.find(s => s.id === id) || JOURNEY_STEPS[0]
}

/** Return the 1-based index (1..9) for a step id or clamped numeric index. */
export function journeyIndexOf(step: number | JourneyStepId): number {
  return typeof step === 'number' ? journeyStepByIndex(step).index : journeyStepById(step).index
}

/** Return the next step in the 9-step journey, or null once already at step 9 (`finish-play`). */
export function nextJourneyStep(cur: number | JourneyStepId): JourneyStepDef | null {
  const idx = journeyIndexOf(cur)
  if (idx >= JOURNEY_STEP_COUNT) return null
  return JOURNEY_STEPS[idx]
}

/**
 * Safely normalize persisted `Settings.quest` values:
 * - `'done'` stays `'done'`.
 * - `undefined`, `null`, non-finite, or `<= 0` resets to step `1`.
 * - Legacy numeric values from the older 12-step quest (e.g. `10`, `11`, `12`) clamp cleanly to `9`.
 */
export function normalizeQuestStep(raw: number | 'done' | undefined | null): number | 'done' {
  if (raw === 'done') return 'done'
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1
  return Math.min(JOURNEY_STEP_COUNT, Math.max(1, Math.floor(raw)))
}

/** True when a workspace has finished or skipped onboarding. */
export function isJourneyDone(quest: number | 'done' | undefined | null, onboarded?: boolean): boolean {
  return quest === 'done' || !!onboarded
}

/** True when `it` is the first-time onboarding setup activity (`k === 'onboard'`). */
export function isSetupActivity(it: Pick<Item, 'k'> | null | undefined): boolean {
  return !!it && it.k === SETUP_KEY
}

/** Find the setup activity in `items` (preferring an active non-dropped instance). */
export function findSetupActivity(items: readonly Item[]): Item | undefined {
  return items.find(i => isSetupActivity(i) && i.status !== 'dropped') || items.find(i => isSetupActivity(i))
}

/** Create the real first setup activity ("Set up done/by", 5 min, minor) with a collision-free id. */
export function makeSetupActivity(usedIds?: ReadonlySet<string>): Item {
  let id = SETUP_KEY
  if (usedIds && usedIds.has(id)) {
    let n = 2
    while (usedIds.has(SETUP_KEY + '-' + n)) n++
    id = SETUP_KEY + '-' + n
  }
  return {
    id,
    k: SETUP_KEY,
    t: SETUP_TITLE,
    m: SETUP_MINUTES,
    w: 'minor',
    ic: '✦',
    d: 'First-time setup walkthrough.',
    status: 'todo',
    extra: true,
  }
}

/**
 * Mark the setup activity `done` with `doneAt: now` (idempotent if already done).
 * Returns the updated setup item, or `null` if no non-dropped setup activity exists.
 */
export function completeSetupActivity(items: Item[], now = Date.now()): Item | null {
  const it = items.find(i => isSetupActivity(i) && i.status !== 'dropped')
  if (!it) return null
  if (it.status !== 'done') {
    it.status = 'done'
    it.doneAt = now
  } else if (typeof it.doneAt !== 'number') {
    it.doneAt = now
  }
  delete it.droppedAt
  delete it.reason
  return it
}

/**
 * Mark an unfinished (`todo`) setup activity skipped (`dropped` with `reason: 'Skipped onboarding'`).
 * Never downgrades a setup activity that was already marked `done`.
 */
export function skipSetupActivity(items: Item[], now = Date.now()): Item | null {
  const it = items.find(i => isSetupActivity(i) && i.status === 'todo')
  if (!it) return null
  it.status = 'dropped'
  it.droppedAt = now
  it.reason = SKIP_SETUP_REASON
  return it
}

/** In-memory simulated onboarding timer state (NEVER persisted to `dp-timer`). */
export interface SimTimer {
  itemId: string
  startedAt: number
  durationMs: number
  paused: boolean
  /** Accumulated ms carried across pause/resume intervals. */
  accMs?: number
}

/** Create a running in-memory simulated timer for the setup activity. */
export function createSimTimer(itemId: string, durationMin = SETUP_MINUTES, now = Date.now()): SimTimer {
  return {
    itemId,
    startedAt: now,
    durationMs: Math.max(0, Math.round(durationMin * 60_000)),
    paused: false,
    accMs: 0,
  }
}

/** Elapsed milliseconds on the simulated timer, clamped to `[0, durationMs]`. */
export function simTimerElapsed(st: SimTimer, now = Date.now()): number {
  const base = Math.max(0, st.accMs ?? 0)
  const live = st.paused ? 0 : Math.max(0, now - st.startedAt)
  return Math.min(st.durationMs, Math.max(0, base + live))
}

/** Remaining milliseconds on the simulated timer, clamped to `[0, durationMs]`. */
export function simTimerRemaining(st: SimTimer, now = Date.now()): number {
  return Math.max(0, st.durationMs - simTimerElapsed(st, now))
}

/** Normalized progress (`0..1`) of the simulated timer. */
export function simTimerProgress(st: SimTimer, now = Date.now()): number {
  if (st.durationMs <= 0) return 1
  return Math.min(1, Math.max(0, simTimerElapsed(st, now) / st.durationMs))
}

/** Pause a running simulated timer, freezing accumulated elapsed ms at `now`. */
export function pauseSimTimer(st: SimTimer, now = Date.now()): SimTimer {
  if (st.paused) return st
  return {
    ...st,
    paused: true,
    accMs: simTimerElapsed(st, now),
  }
}

/** Resume a paused simulated timer from `now`. */
export function resumeSimTimer(st: SimTimer, now = Date.now()): SimTimer {
  if (!st.paused) return st
  return {
    ...st,
    paused: false,
    startedAt: now,
  }
}

/**
 * Logical consistency check: true when today has at least one active, non-draft,
 * non-setup activity so Play Mode has a real plan to run.
 */
export function hasPlayablePlan(todayItems: readonly Item[]): boolean {
  return todayItems.some(i => i.status !== 'dropped' && !i.draft && !isSetupActivity(i))
}

/** Return the first real pending (`todo`, non-draft, non-setup) activity on today's plan. */
export function firstRealTask(todayItems: readonly Item[]): Item | null {
  return todayItems.find(i => i.status === 'todo' && !i.draft && !isSetupActivity(i)) || null
}

/**
 * Decision #8: Once onboarding finishes Step 9, auto-start the first real task's timer in Play Mode
 * UNLESS it is pinned noticeably in the future (> 5 min from `now`), in which case open ready/paused.
 */
export function shouldAutoStartFirstTask(
  firstRealItem: Item | null | undefined,
  now = Date.now(),
  futureMarginMs = AUTO_START_FUTURE_MARGIN_MS,
): boolean {
  if (!firstRealItem) return false
  if (firstRealItem.status !== 'todo' || firstRealItem.draft || isSetupActivity(firstRealItem)) {
    return false
  }
  if (typeof firstRealItem.at === 'number' && Number.isFinite(firstRealItem.at)) {
    return firstRealItem.at <= now + futureMarginMs
  }
  return true
}

export interface JourneyContext {
  landed?: boolean
  preferencesDone?: boolean
  todayItems?: readonly Item[]
  tomorrowItems?: readonly Item[]
  editedLeaf?: boolean
  viewedFinish?: boolean
  viewingTomorrow?: boolean
  viewingToday?: boolean
}

/** Check whether the required condition for advancing past `step` is satisfied. */
export function canAdvanceJourneyStep(step: number | JourneyStepId, ctx: JourneyContext): boolean {
  const def = typeof step === 'number' ? journeyStepByIndex(step) : journeyStepById(step)
  const todayItems = ctx.todayItems || []
  const tomorrowItems = ctx.tomorrowItems || []

  switch (def.id) {
    case 'landing':
      return !!ctx.landed
    case 'preferences':
      return !!ctx.preferencesDone
    case 'create-setup':
      return todayItems.some(i => isSetupActivity(i) && i.status !== 'dropped')
    case 'guided-edit':
      return !!ctx.editedLeaf
    case 'build-today':
      return hasPlayablePlan(todayItems)
    case 'show-finish':
      return !!ctx.viewedFinish
    case 'to-tomorrow':
      return !!ctx.viewingTomorrow
    case 'add-tomorrow':
      return tomorrowItems.some(i => i.status !== 'dropped' && !i.draft)
    case 'finish-play':
      return ctx.viewingToday !== false && hasPlayablePlan(todayItems)
  }
}

export interface JourneyOutcome {
  status: 'completed' | 'skipped'
  setupItem: Item | null
  nextTask: Item | null
  autoStartTimer: boolean
  nextQuest: 'done'
  onboarded: true
  replayHint?: string
}

/**
 * Pure Step 9 completion transition: marks setup activity `done`, finds the first real task,
 * and computes Decision #8 `autoStartTimer` without touching any storage.
 */
export function finishJourney(todayItems: Item[], now = Date.now()): JourneyOutcome {
  const setupItem = completeSetupActivity(todayItems, now)
  const nextTask = firstRealTask(todayItems)
  return {
    status: 'completed',
    setupItem,
    nextTask,
    autoStartTimer: shouldAutoStartFirstTask(nextTask, now),
    nextQuest: 'done',
    onboarded: true,
  }
}

/**
 * Pure early/mid/late skip transition: marks any unfinished setup activity `dropped` with
 * `SKIP_SETUP_REASON`, never auto-starts a timer, and returns the Settings replay hint.
 */
export function skipJourney(todayItems: Item[], now = Date.now()): JourneyOutcome {
  const setupItem = skipSetupActivity(todayItems, now)
  const nextTask = firstRealTask(todayItems)
  return {
    status: 'skipped',
    setupItem,
    nextTask,
    autoStartTimer: false,
    nextQuest: 'done',
    onboarded: true,
    replayHint: REPLAY_HINT,
  }
}
