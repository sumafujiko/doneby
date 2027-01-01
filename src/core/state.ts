// The app's shared, changing state. Every module reads and writes it through S,
// so there is one source of truth for the day, the settings and the timer.
import type { RestState } from './play'
import type { Pomo } from './pomodoro'
import type { Day, Settings, Timer } from './types'
import type { ClaudeDb, ClaudeDictation, ClaudeDownloads, ClaudeSample } from './claudeRuntime'
import { CAFES } from './content'
import type { EditDraft } from './editDraft'

/** The settings of a new person. */
export const newSettings = (): Settings => ({
  reps: 3,
  cafes: CAFES.slice(),
  cafesV: 1,
  lastCafe: 'Home',
  theme: 'Red',
  scheme: 'system',
  widgets: { coffee: false, links: false },
  lib: [],
  libV: 1,
})

/** Which of the five screens is up (features/screens). */
export type Screen = 'edit' | 'play' | 'inventory' | 'stats' | 'settings'
/** How the plan is shown, in Play and in Edit: one choice for both (Settings.planView). */
export type PlanView = 'tree' | 'timeline' | 'list'
export const PLAN_VIEWS: readonly PlanView[] = ['timeline', 'list', 'tree']

export const S = {
  /** the screen on show; null until the app has started (and in tests: the day's own mode decides then) */
  screen: null as Screen | null,
  /** Play is My day: today hasn't begun (features/myday). */
  myDay: false,
  /** Play shows today's plan too: under Focus on a phone, beside it on a PC (features/now/todayTree.ts) */
  planUp: false,
  /** what the Stats screen should scroll to once it is there */
  focusStats: undefined as 'xp' | 'calendar' | undefined,
  /** the currently viewed day (see D() for the always-ready version and liveDay() for today) */
  day: null as Day | null,
  /** calendar date (YYYY-MM-DD) currently displayed on the spine; initialized to LIVE_DATE */
  viewDate: '' as string,
  /** in-memory cache of loaded/edited days keyed by YYYY-MM-DD */
  days: new Map<string, Day>(),
  /** Edit mode's plan creator is open: D() is the dateless draft plan (saved as dp-draft), not a real day */
  drafting: false,
  /** the draft plan (dates inside it are rebased to draftDate() whenever it is loaded) */
  draft: null as Day | null,
  /** Edit's own copy of today (core/editDraft.ts): D() hands it out there, and today changes once it is saved */
  edit: null as EditDraft | null,
  /** only the frame of the next screen is being drawn; what is in it follows right after (screens.ts) */
  frame: false,
  /** above 0: something is acting on the real today although Edit is open (asLive in store.ts) */
  live: 0,
  /** a preview of the day is playing (features/now/preview.ts): nothing is saved until it ends */
  preview: false,
  /** non-mutating onboarding replay sandbox: suppresses all storage writes while active */
  onboardingReplay: false,
  set: newSettings(),
  /** settings have arrived from the synced db (Claude artifact only) */
  setLoaded: false,
  timer: null as Timer | null,
  /** active rest countdown in Play mode (between reps or between cards) */
  rest: null as RestState | null,
  /** the Pomodoro timer; its own clock, not tied to a day (features/pomodoro) */
  /** the big time at the top shows when the next task alone is done, not all of them */
  solo: false,
  pomo: null as Pomo | null,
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
  db: null as ClaudeDb | null,
  dl: null as ClaudeDownloads | null,
  dict: null as ClaudeDictation | null,
  sample: null as ClaudeSample | null,
}

/** The way the plan is shown that was picked last, else the timeline (in Edit the tree, where tasks can be dragged). */
export const planView = (): PlanView => S.set.planView ?? (S.screen === 'edit' ? 'tree' : 'timeline')
/** Is the plan on the screen, in whatever way? */
const planShown = () => S.screen === 'edit' || (S.screen === 'play' && S.planUp)
export const isListTab = () => planShown() && planView() === 'list'
export const isTimeline = () => S.myDay || (planShown() && planView() === 'timeline')
/** Something else stands in the tree's place. */
export const noTree = () => isListTab() || isTimeline()
