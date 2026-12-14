// Phase 6 pure onboarding state machine tests (src/core/onboarding.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Item } from '../src/core/types.ts'
import {
  JOURNEY_STEPS,
  REPLAY_HINT,
  SETUP_KEY,
  SETUP_MINUTES,
  SETUP_TITLE,
  SKIP_SETUP_REASON,
  canAdvanceJourneyStep,
  completeSetupActivity,
  createSimTimer,
  findSetupActivity,
  finishJourney,
  firstRealTask,
  hasPlayablePlan,
  isJourneyDone,
  isSetupActivity,
  journeyStepById,
  journeyStepByIndex,
  makeSetupActivity,
  nextJourneyStep,
  normalizeQuestStep,
  pauseSimTimer,
  resumeSimTimer,
  shouldAutoStartFirstTask,
  simTimerElapsed,
  simTimerProgress,
  simTimerRemaining,
  skipJourney,
  skipSetupActivity,
} from '../src/core/onboarding.ts'

const MIN = 60_000
const T0 = Date.UTC(2026, 0, 1, 9, 0, 0)

const mkItem = (id: string, extra: Partial<Item> = {}): Item => ({
  id,
  k: 'c',
  t: 'Task ' + id,
  m: 25,
  w: 'mid',
  ic: '📖',
  status: 'todo',
  ...extra,
})

test('JOURNEY_STEPS defines the exact 9-step sequence and nextJourneyStep walks 1 through 9 cleanly', () => {
  assert.equal(JOURNEY_STEPS.length, 9)
  assert.deepEqual(
    JOURNEY_STEPS.map(s => s.id),
    [
      'landing',
      'preferences',
      'create-setup',
      'guided-edit',
      'build-today',
      'show-finish',
      'to-tomorrow',
      'add-tomorrow',
      'finish-play',
    ],
  )
  assert.deepEqual(
    JOURNEY_STEPS.map(s => s.index),
    [1, 2, 3, 4, 5, 6, 7, 8, 9],
  )

  // Walk every transition from step 1 to step 9 -> null
  let cur = journeyStepByIndex(1)
  const visited: string[] = [cur.id]
  while (true) {
    const next = nextJourneyStep(cur.id)
    if (!next) break
    visited.push(next.id)
    cur = next
  }
  assert.equal(visited.length, 9)
  assert.equal(visited[8], 'finish-play')
  assert.equal(nextJourneyStep(9), null)
  assert.equal(journeyStepById('guided-edit').simTimerActive, true)
  assert.equal(journeyStepById('finish-play').simTimerActive, false)
})

test('canAdvanceJourneyStep validates preconditions across all 9 steps', () => {
  const setup = makeSetupActivity()
  const real = mkItem('read', { k: 'read', t: 'Reading' })
  const tomorrow = mkItem('walk', { k: 'walk', t: 'Morning walk' })

  assert.equal(canAdvanceJourneyStep('landing', {}), false)
  assert.equal(canAdvanceJourneyStep('landing', { landed: true }), true)

  assert.equal(canAdvanceJourneyStep('preferences', {}), false)
  assert.equal(canAdvanceJourneyStep('preferences', { preferencesDone: true }), true)

  assert.equal(canAdvanceJourneyStep('create-setup', { todayItems: [real] }), false)
  assert.equal(canAdvanceJourneyStep('create-setup', { todayItems: [setup] }), true)

  assert.equal(canAdvanceJourneyStep('guided-edit', {}), false)
  assert.equal(canAdvanceJourneyStep('guided-edit', { editedLeaf: true }), true)

  // Step 5 requires at least one real non-setup activity on today
  assert.equal(canAdvanceJourneyStep('build-today', { todayItems: [setup] }), false)
  assert.equal(canAdvanceJourneyStep('build-today', { todayItems: [setup, real] }), true)

  assert.equal(canAdvanceJourneyStep('show-finish', {}), false)
  assert.equal(canAdvanceJourneyStep('show-finish', { viewedFinish: true }), true)

  assert.equal(canAdvanceJourneyStep('to-tomorrow', {}), false)
  assert.equal(canAdvanceJourneyStep('to-tomorrow', { viewingTomorrow: true }), true)

  assert.equal(canAdvanceJourneyStep('add-tomorrow', { tomorrowItems: [] }), false)
  assert.equal(
    canAdvanceJourneyStep('add-tomorrow', { tomorrowItems: [mkItem('d1', { draft: true })] }),
    false,
  )
  assert.equal(canAdvanceJourneyStep('add-tomorrow', { tomorrowItems: [tomorrow] }), true)

  // Step 9 requires being back on today with a playable plan
  assert.equal(
    canAdvanceJourneyStep('finish-play', { viewingToday: false, todayItems: [setup, real] }),
    false,
  )
  assert.equal(canAdvanceJourneyStep('finish-play', { viewingToday: true, todayItems: [setup] }), false)
  assert.equal(canAdvanceJourneyStep('finish-play', { viewingToday: true, todayItems: [setup, real] }), true)
})

test('setup activity helpers create, locate, complete, and skip cleanly without mutating completed setup', () => {
  const s1 = makeSetupActivity()
  assert.equal(s1.id, SETUP_KEY)
  assert.equal(s1.k, SETUP_KEY)
  assert.equal(s1.t, SETUP_TITLE)
  assert.equal(s1.m, SETUP_MINUTES)
  assert.equal(s1.w, 'minor')
  assert.equal(s1.ic, '✦')
  assert.equal(s1.status, 'todo')
  assert.equal(isSetupActivity(s1), true)
  assert.equal(isSetupActivity(mkItem('walk')), false)

  // Collision-free id when SETUP_KEY is already used
  const s2 = makeSetupActivity(new Set([SETUP_KEY, SETUP_KEY + '-2']))
  assert.equal(s2.id, SETUP_KEY + '-3')

  // Complete path
  const items = [s1, mkItem('a')]
  assert.equal(findSetupActivity(items), s1)
  const doneItem = completeSetupActivity(items, T0 + 2 * MIN)
  assert.equal(doneItem, s1)
  assert.equal(s1.status, 'done')
  assert.equal(s1.doneAt, T0 + 2 * MIN)

  // Skipping after setup was already completed must not downgrade it to dropped
  const noSkip = skipSetupActivity(items, T0 + 5 * MIN)
  assert.equal(noSkip, null)
  assert.equal(s1.status, 'done')

  // Skip path on unfinished setup
  const fresh = makeSetupActivity()
  const items2 = [fresh, mkItem('b')]
  const skipped = skipSetupActivity(items2, T0 + 3 * MIN)
  assert.equal(skipped, fresh)
  assert.equal(fresh.status, 'dropped')
  assert.equal(fresh.droppedAt, T0 + 3 * MIN)
  assert.equal(fresh.reason, SKIP_SETUP_REASON)
})

test('finishJourney and skipJourney enforce Step 9 completion vs early/mid/late skip invariants', () => {
  // Early skip (Step 2, no setup leaf yet)
  const emptyDay: Item[] = []
  const early = skipJourney(emptyDay, T0)
  assert.equal(early.status, 'skipped')
  assert.equal(early.setupItem, null)
  assert.equal(early.autoStartTimer, false)
  assert.equal(early.nextQuest, 'done')
  assert.equal(early.onboarded, true)
  assert.equal(early.replayHint, REPLAY_HINT)

  // Mid skip (Step 5, setup leaf exists alongside a real task)
  const setupMid = makeSetupActivity()
  const realMid = mkItem('r1', { t: 'Focus work' })
  const mid = skipJourney([setupMid, realMid], T0 + MIN)
  assert.equal(mid.status, 'skipped')
  assert.equal(mid.setupItem, setupMid)
  assert.equal(setupMid.status, 'dropped')
  assert.equal(setupMid.reason, SKIP_SETUP_REASON)
  assert.equal(mid.nextTask, realMid)
  assert.equal(mid.autoStartTimer, false)
  assert.equal(mid.replayHint, REPLAY_HINT)

  // Happy Step 9 completion (setup -> done, unpinned real task -> autoStartTimer true)
  const setupOk = makeSetupActivity()
  const realOk = mkItem('r2', { t: 'Reading' })
  const done = finishJourney([setupOk, realOk], T0 + 4 * MIN)
  assert.equal(done.status, 'completed')
  assert.equal(done.setupItem, setupOk)
  assert.equal(setupOk.status, 'done')
  assert.equal(setupOk.doneAt, T0 + 4 * MIN)
  assert.equal(done.nextTask, realOk)
  assert.equal(done.autoStartTimer, true)
  assert.equal(done.nextQuest, 'done')
  assert.equal(done.onboarded, true)
  assert.equal(done.replayHint, undefined)
})

test('simulated onboarding timer computes elapsed, remaining, progress, and pause/resume in memory', () => {
  const st = createSimTimer(SETUP_KEY, 5, T0)
  assert.equal(st.durationMs, 5 * MIN)
  assert.equal(simTimerElapsed(st, T0), 0)
  assert.equal(simTimerRemaining(st, T0), 5 * MIN)
  assert.equal(simTimerProgress(st, T0), 0)

  // Halfway through
  assert.equal(simTimerElapsed(st, T0 + 2.5 * MIN), 2.5 * MIN)
  assert.equal(simTimerRemaining(st, T0 + 2.5 * MIN), 2.5 * MIN)
  assert.equal(simTimerProgress(st, T0 + 2.5 * MIN), 0.5)

  // Pause at 2m, advance clock by 10m -> frozen at 2m
  const paused = pauseSimTimer(st, T0 + 2 * MIN)
  assert.equal(paused.paused, true)
  assert.equal(simTimerElapsed(paused, T0 + 12 * MIN), 2 * MIN)
  assert.equal(simTimerRemaining(paused, T0 + 12 * MIN), 3 * MIN)

  // Resume at T0 + 12m, run 1m -> 3m elapsed, 2m remaining
  const resumed = resumeSimTimer(paused, T0 + 12 * MIN)
  assert.equal(resumed.paused, false)
  assert.equal(simTimerElapsed(resumed, T0 + 13 * MIN), 3 * MIN)
  assert.equal(simTimerRemaining(resumed, T0 + 13 * MIN), 2 * MIN)

  // Clamps cleanly past completion
  assert.equal(simTimerElapsed(resumed, T0 + 60 * MIN), 5 * MIN)
  assert.equal(simTimerRemaining(resumed, T0 + 60 * MIN), 0)
  assert.equal(simTimerProgress(resumed, T0 + 60 * MIN), 1)

  // Zero-duration safety
  const zero = createSimTimer(SETUP_KEY, 0, T0)
  assert.equal(simTimerProgress(zero, T0), 1)
  assert.equal(simTimerRemaining(zero, T0), 0)
})

test('normalizeQuestStep safely clamps legacy Settings.quest values and preserves done', () => {
  assert.equal(normalizeQuestStep('done'), 'done')
  assert.equal(normalizeQuestStep(undefined), 1)
  assert.equal(normalizeQuestStep(null), 1)
  assert.equal(normalizeQuestStep(Number.NaN), 1)
  assert.equal(normalizeQuestStep(0), 1)
  assert.equal(normalizeQuestStep(-3), 1)
  assert.equal(normalizeQuestStep(3), 3)
  assert.equal(normalizeQuestStep(4.9), 4)
  // Legacy 12-step quest values clamp cleanly to 9
  assert.equal(normalizeQuestStep(10), 9)
  assert.equal(normalizeQuestStep(12), 9)

  assert.equal(isJourneyDone('done', false), true)
  assert.equal(isJourneyDone(3, true), true)
  assert.equal(isJourneyDone(3, false), false)
})

test('hasPlayablePlan and firstRealTask ignore setup, drafts, and dropped items', () => {
  const setup = makeSetupActivity()
  const draft = mkItem('d1', { draft: true })
  const dropped = mkItem('x1', { status: 'dropped' })
  const real = mkItem('real1', { t: 'Write notes' })

  assert.equal(hasPlayablePlan([]), false)
  assert.equal(hasPlayablePlan([setup, draft, dropped]), false)
  assert.equal(firstRealTask([setup, draft, dropped]), null)

  assert.equal(hasPlayablePlan([setup, draft, dropped, real]), true)
  assert.equal(firstRealTask([setup, draft, dropped, real]), real)
})

test('shouldAutoStartFirstTask honors Decision #8 for unpinned, imminent, and future-pinned tasks', () => {
  // Unpinned todo task -> auto-start
  assert.equal(shouldAutoStartFirstTask(mkItem('a'), T0), true)

  // Pinned in the past, now, or within 5 minutes -> auto-start
  assert.equal(shouldAutoStartFirstTask(mkItem('b', { at: T0 - 10 * MIN }), T0), true)
  assert.equal(shouldAutoStartFirstTask(mkItem('c', { at: T0 + 5 * MIN }), T0), true)

  // Pinned noticeably in the future (> 5 min from now) -> open ready/paused instead
  assert.equal(shouldAutoStartFirstTask(mkItem('d', { at: T0 + 6 * MIN }), T0), false)
  assert.equal(shouldAutoStartFirstTask(mkItem('e', { at: T0 + 60 * MIN }), T0), false)

  // Non-todo, draft, setup, or null -> never auto-start
  assert.equal(shouldAutoStartFirstTask(mkItem('f', { status: 'done' }), T0), false)
  assert.equal(shouldAutoStartFirstTask(mkItem('g', { draft: true }), T0), false)
  assert.equal(shouldAutoStartFirstTask(makeSetupActivity(), T0), false)
  assert.equal(shouldAutoStartFirstTask(null, T0), false)
})
