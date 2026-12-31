// The first visit on a phone: what to do, how long, go. The choices and the task they make. Pure, zero-DOM.
import type { CardTpl } from './types'

export interface FirstPick {
  /** its built-in activity, so it counts there from the first day */
  k: string
  /** English name: put through tx() to show and to save */
  name: string
  ic: string
}
/** Things nearly everybody does, one of each sort. */
export const FIRST_PICKS: readonly FirstPick[] = [
  { k: 'tidy', name: 'Tidy up', ic: '🧹' },
  { k: 'walk', name: 'Walk', ic: '🚶' },
  { k: 'read', name: 'Reading', ic: '📖' },
  { k: 'study', name: 'Study', ic: '🎓' },
  { k: 'exercise', name: 'Exercise', ic: '💪' },
  { k: 'cooking', name: 'Cooking', ic: '🍳' },
]
export const FIRST_MINUTES: readonly number[] = [5, 10, 15, 25, 45, 60]

/**
 * One plain countdown of the chosen length. Sets, open ends and ticks, which some of these activities have by
 * themselves, are for later: the first clock should say exactly what was picked.
 */
export function firstTemplate(name: string, minutes: number, pick?: FirstPick): CardTpl {
  return {
    ...(pick ? { k: pick.k, ic: pick.ic } : {}),
    t: name.trim(),
    m: minutes,
    w: 'mid',
    reps: 0,
    kind: 'clock',
    type: 'timer',
  }
}
