// The Pomodoro timer: focus rounds with breaks, on its own clock. It needs no day plan and no started day.
// Everything is worked out from timestamps, so a tab the browser slowed down or froze is right again at once.
// Pure, zero-DOM.

export interface PomoLens {
  /** minutes of focus */
  focus: number
  /** minutes of the short break */
  short: number
  /** minutes of the long break */
  long: number
  /** focus rounds before the long break */
  every: number
}
export const POMO_DEFAULT: PomoLens = { focus: 25, short: 5, long: 15, every: 4 }
export const POMO_LIMITS: Record<keyof PomoLens, [number, number]> = {
  focus: [1, 180],
  short: [1, 60],
  long: [1, 120],
  every: [1, 12],
}

export type PomoPhase = 'focus' | 'short' | 'long'
export interface Pomo {
  phase: PomoPhase
  /** focus rounds finished since the last long break */
  round: number
  /** length of this phase, ms */
  total: number
  /** running: when this phase ends (epoch ms) */
  endAt: number | null
  /** not running: ms still to go (all of it: ready to start) */
  left: number
  /** the 1-minute warning was given */
  warned?: boolean
  /** what it is for, if anything */
  task?: { id: string; name: string }
  /** the phase that has just ended, while this one waits for a choice */
  ended?: { phase: PomoPhase; round: number }
}
export type PomoEvent = 'warn' | 'focusEnd' | 'breakEnd'

const MIN = 60_000
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

/** Saved lengths, with anything missing or out of range put right. */
export function pomoLens(raw?: Partial<PomoLens> | null): PomoLens {
  const out = { ...POMO_DEFAULT }
  for (const k of Object.keys(out) as (keyof PomoLens)[]) {
    const v = raw?.[k],
      [lo, hi] = POMO_LIMITS[k]
    if (isNum(v)) out[k] = Math.max(lo, Math.min(hi, Math.round(v)))
  }
  return out
}

/** A phase ready to start. */
const ready = (phase: PomoPhase, round: number, lens: PomoLens, task?: Pomo['task']): Pomo => {
  const total = lens[phase] * MIN
  return { phase, round, total, endAt: null, left: total, ...(task ? { task } : {}) }
}
export const newPomo = (lens: PomoLens, task?: Pomo['task']): Pomo => ready('focus', 0, lens, task)

/** Something saved earlier, or null when it can't be read. */
export function readPomo(raw: unknown): Pomo | null {
  const p = raw as Pomo | null
  if (!p || typeof p !== 'object' || !['focus', 'short', 'long'].includes(p.phase)) return null
  if (!isNum(p.total) || p.total <= 0 || !isNum(p.left) || !(p.endAt === null || isNum(p.endAt))) return null
  const task = p.task && typeof p.task.id === 'string' && typeof p.task.name === 'string' ? p.task : undefined
  return {
    phase: p.phase,
    round: isNum(p.round) ? Math.max(0, Math.round(p.round)) : 0,
    total: p.total,
    endAt: p.endAt,
    left: Math.max(0, Math.min(p.total, p.left)),
    ...(p.warned ? { warned: true } : {}),
    ...(task ? { task } : {}),
    ...(p.ended && ['focus', 'short', 'long'].includes(p.ended.phase) && isNum(p.ended.round)
      ? { ended: { phase: p.ended.phase, round: p.ended.round } }
      : {}),
  }
}

export const pomoRunning = (p: Pomo | null): boolean => !!p && p.endAt != null
export const pomoLeft = (p: Pomo, now: number) => (p.endAt == null ? p.left : Math.max(0, p.endAt - now))
/** Stopped in the middle, not just waiting to begin. */
export const pomoPaused = (p: Pomo) => p.endAt == null && p.left < p.total

export function startPomo(p: Pomo, now: number): Pomo {
  if (p.endAt != null) return p
  const { ended: _, ...rest } = p
  return { ...rest, endAt: now + p.left }
}
/** Some minutes more of the phase that has just ended, from now. It counts as one round when it is over. */
export const extendPomo = (p: Pomo, min: number, now: number): Pomo =>
  p.ended
    ? startPomo(
        { ...p.ended, total: min * MIN, left: min * MIN, endAt: null, ...(p.task ? { task: p.task } : {}) },
        now,
      )
    : p
export const pausePomo = (p: Pomo, now: number): Pomo =>
  p.endAt == null ? p : { ...p, endAt: null, left: Math.max(1, p.endAt - now) }

/** The phase after this one. `counted`: a finished focus round counts towards the long break. */
function next(p: Pomo, lens: PomoLens, counted: boolean): Pomo {
  if (p.phase !== 'focus') return ready('focus', p.phase === 'long' ? 0 : p.round, lens, p.task)
  const round = p.round + (counted ? 1 : 0)
  return ready(round > 0 && round >= lens.every ? 'long' : 'short', round, lens, p.task)
}

/** Go on to the next phase now. A skipped focus round goes to its break (running) but isn't counted. */
export function skipPomo(p: Pomo, lens: PomoLens, now: number): Pomo {
  const n = next(p, lens, false)
  return p.phase === 'focus' ? startPomo(n, now) : n
}

/**
 * Bring the timer up to now. When a phase is over the next one waits to be started: nothing goes on by itself. `at` is
 * when the last event was due.
 */
export function tickPomo(
  p: Pomo,
  lens: PomoLens,
  now: number,
): { pomo: Pomo; events: PomoEvent[]; at: number } {
  const events: PomoEvent[] = []
  let at = now
  let cur = p
  if (cur.endAt != null && cur.endAt <= now) {
    events.push(cur.phase === 'focus' ? 'focusEnd' : 'breakEnd')
    at = cur.endAt
    cur = { ...next(cur, lens, true), ended: { phase: cur.phase, round: cur.round } }
  }
  if (cur.endAt != null && !cur.warned && cur.total > MIN && cur.endAt - now <= MIN) {
    at = cur.endAt - MIN
    cur = { ...cur, warned: true }
    events.push('warn')
  }
  return { pomo: cur, events, at }
}

/** New lengths: a phase that hasn't begun takes them at once; one under way keeps the time it was given. */
export function relengthPomo(p: Pomo, lens: PomoLens): Pomo {
  return p.endAt != null || p.left < p.total ? p : ready(p.phase, p.round, lens, p.task)
}

/** Ms from now to the next warning and end, for a background-safe wake-up. */
export function pomoDelays(p: Pomo | null, now: number): number[] {
  if (!p || p.endAt == null) return []
  const end = Math.max(0, p.endAt - now)
  return !p.warned && p.total > MIN && end > MIN ? [end - MIN, end] : [end]
}
