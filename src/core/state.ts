// The app's shared, changing state. Every module reads and writes it through S,
// so there is one source of truth for the day, the settings and the timer.
import type { RestState } from './play'
import type { Day, Settings, Timer } from './types'
import { CAFES } from './content'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const S = {
  /** today, as loaded from storage (see D() for the always-ready version) */
  day: null as Day | null,
  /** a preview of the day is playing (features/now/preview.ts): nothing is saved until it ends */
  preview: false,
  set: {
    reps: 3,
    cafes: CAFES.slice(),
    cafesV: 1,
    lastCafe: 'Home',
    theme: 'Red',
    scheme: 'system',
    widgets: { coffee: false, links: false },
    lib: [],
    libV: 1,
  } as Settings,
  /** settings have arrived from the synced db (Claude artifact only) */
  setLoaded: false,
  timer: null as Timer | null,
  /** active rest countdown in Play mode (between reps or between cards) */
  rest: null as RestState | null,
  /** reduced motion (the app's own setting, not the OS one) */
  RM: false,
  dragging: false,
  /** a sheet changed the day while open: render when it closes */
  pendingRender: false,
  /** next render may play the number scramble */
  scanNext: false,
  /** rows ticked this render (play the tick animation once) */
  justDone: new Set<string>(),
  /** rep cards whose sets are expanded */
  openReps: new Set<string>(),
  /** last rendered HTML per row id, for keyed reconciliation */
  rowCache: new Map<string, string>(),
  // Claude artifact runtime capabilities; null outside Claude
  db: null as any,
  dl: null as any,
  dict: null as any,
  sample: null as any,
}
