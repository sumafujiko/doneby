// Pure tab-title formatting and timer/rest alert evaluation helpers.
// Zero-DOM so node --test can run it directly.

export const BASE_TAB_TITLE = 'done/by'
export const WARN_MS = 60_000

export interface TabTitleInput {
  kind: 'timer' | 'rest' | 'idle'
  remMs?: number
  taskTitle?: string
  fmt: (ms: number) => string
}

export interface AlertInput {
  running: boolean
  totalMs: number
  remMs: number
  warned: boolean
  rang: boolean
}

export interface AlertTargets {
  warnInMs: number | null
  endInMs: number | null
}

export interface AlertStep {
  fireWarn: boolean
  fireEnd: boolean
  nextWarned: boolean
  nextRang: boolean
}

/** Format the browser tab title while a rep or rest timer is running, or restore `doneby`. */
export function formatTabTitle(input: TabTitleInput): string {
  if ((input.kind === 'timer' || input.kind === 'rest') && typeof input.remMs === 'number') {
    const label = (input.taskTitle || '').trim() || 'Activity'
    return input.fmt(input.remMs) + ' · ' + label + ' · ' + BASE_TAB_TITLE
  }
  return BASE_TAB_TITLE
}

/** Delays (ms from now) for scheduling background worker wakeups for warning and end alerts. */
export function computeAlertTargets(input: AlertInput): AlertTargets {
  if (!input.running) return { warnInMs: null, endInMs: null }
  const warnInMs =
    !input.warned && !input.rang && input.totalMs > WARN_MS && input.remMs > 0
      ? Math.max(0, input.remMs - WARN_MS)
      : null
  const endInMs = !input.rang ? Math.max(0, input.remMs) : null
  return { warnInMs, endInMs }
}

/** Evaluate whether the 1-minute warning or end alert should fire right now (never fires twice or while paused). */
export function evaluateAlertStep(input: AlertInput): AlertStep {
  if (!input.running) {
    return { fireWarn: false, fireEnd: false, nextWarned: input.warned, nextRang: input.rang }
  }
  if (input.remMs <= 0) {
    if (!input.rang) {
      return { fireWarn: false, fireEnd: true, nextWarned: true, nextRang: true }
    }
    return { fireWarn: false, fireEnd: false, nextWarned: true, nextRang: true }
  }
  if (input.totalMs > WARN_MS && input.remMs <= WARN_MS && !input.warned) {
    return { fireWarn: true, fireEnd: false, nextWarned: true, nextRang: input.rang }
  }
  return { fireWarn: false, fireEnd: false, nextWarned: input.warned, nextRang: input.rang }
}

/** Update warning/end flags after adjusting duration (±5 min, dial scrub, or +1 min rest). */
export function rearmAfterAdjust(input: { remMs: number; warned: boolean; rang: boolean }): {
  warned: boolean
  rang: boolean
} {
  if (input.remMs > WARN_MS) return { warned: false, rang: false }
  if (input.remMs > 0) return { warned: input.warned, rang: false }
  return { warned: true, rang: input.rang }
}
