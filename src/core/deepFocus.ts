// Deep focus, the rules alone (features/now/deepFocus.ts draws it). A task that was just started goes quiet once nobody
// has touched anything for a moment. A touch brings the buttons back, leaving is for good until the next start.
export const DEEP_AFTER_MS = 4000

export interface Deep {
  /** off: the page as it is. quiet: only task and time. awake: the buttons are back for a moment */
  on: 'off' | 'quiet' | 'awake'
  /** the task whose timer runs; undefined before the first look, null when nothing runs */
  run?: string | null
  /** the person left it, so it stays away until something is started again */
  left: boolean
  /** the last start or touch */
  at: number
}
export const deepStart = (): Deep => ({ on: 'off', left: false, at: 0 })

/** Time went by. `run` is the task that is running, `free` is false while Focus isn't on screen or something lies over it. */
export function deepTick(d: Deep, now: number, run: string | null, free: boolean): Deep {
  // what already ran when the app was opened was not started now
  if (d.run === undefined) return { on: 'off', run, left: run !== null, at: now }
  if (run !== d.run) return { on: 'off', run, left: false, at: now }
  if (run === null) return d.on === 'off' ? d : { ...d, on: 'off' }
  if (!free) return { ...d, on: 'off', at: now }
  if (d.on === 'quiet' || d.left || now - d.at < DEEP_AFTER_MS) return d
  return { ...d, on: 'quiet' }
}

/** Somebody touched something: `leave` is Esc or a tap outside. */
export function deepInput(d: Deep, now: number, leave = false): Deep {
  if (d.on === 'off') return { ...d, at: now }
  return leave ? { ...d, on: 'off', left: true, at: now } : { ...d, on: 'awake', at: now }
}
