// Non-mutating onboarding replay sandbox: snapshots live S state in memory before replaying
// onboarding from Settings or the done/by brand menu, and restores it byte-for-byte on exit.
// Storage writes are suppressed by store.ts whenever S.onboardingReplay is true.
import { createReplaySnapshot, restoreReplaySnapshot, type ReplaySnapshot } from '../../core/clockMath'
import { S } from '../../core/state'
import { render } from '../render'
import { applyTheme } from '../settings/theme'

let activeSnapshot: ReplaySnapshot | null = null

/** True while the non-mutating onboarding replay sandbox is active. */
export function isOnboardingReplay(): boolean {
  return Boolean(S.onboardingReplay && activeSnapshot)
}

/**
 * Enter safe onboarding replay mode: deep-clone live in-memory state and turn on S.onboardingReplay
 * so store.ts suppresses every storage write until exitOnboardingReplay() runs.
 */
export function enterOnboardingReplay(): boolean {
  if (S.onboardingReplay && activeSnapshot) return false
  activeSnapshot = createReplaySnapshot(S)
  S.onboardingReplay = true
  if (typeof document !== 'undefined') document.body.classList.add('ob-replay')
  return true
}

/**
 * Exit safe onboarding replay mode and restore live in-memory state byte-for-byte.
 * Leaves localStorage completely untouched.
 */
export function exitOnboardingReplay(opts?: { render?: boolean }): boolean {
  if (!activeSnapshot && !S.onboardingReplay) return false
  if (activeSnapshot) {
    restoreReplaySnapshot(S, activeSnapshot)
    activeSnapshot = null
  } else {
    S.onboardingReplay = false
  }
  if (typeof document !== 'undefined') {
    document.body.classList.remove('ob-replay')
    S.pendingRender = false
    S.rowCache.clear()
    applyTheme()
    if (opts?.render !== false) render()
  }
  return true
}
