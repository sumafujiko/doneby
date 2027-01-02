// The few things a new user is told, each once, at the moment it first matters, and never more than one per visit.
// Which one fits is worked out here; showing it is features/onboarding/tips.ts. Pure, zero-DOM.

export type TipId = 'run' | 'doneby' | 'tree' | 'swipe' | 'log' | 'history'

/** One short line each. `{t}` is the done-by time. */
export const TIPS: Record<TipId, string> = {
  run: 'Your time is running. Press Done when you’re finished.',
  doneby: '{t} is when you’ll be done with everything. It moves with every change.',
  tree: 'Each box is a task, from top to bottom. Tap one to change it. Hold it to move it.',
  swipe: 'You can also swipe sideways to change the page.',
  log: 'Had a coffee, or weighed yourself? One tap under the card writes it down.',
  history: 'Your days are kept. History, at the bottom, shows them.',
}

export interface TipNow {
  screen: string
  /** the plan is drawn as boxes, not as a list */
  tree: boolean
  /** tasks of today that are still open */
  open: number
  /** a task's clock runs */
  running: boolean
  /** days before today with something finished */
  daysBefore: number
  /** how often the page was changed with a tap in this visit */
  tabs: number
}

/** `seen`: what was said already (Settings.tips). Without it the person was here before tips existed: nothing is said. */
export function tipFor(now: TipNow, seen: Record<string, number> | undefined): TipId | null {
  if (!seen) return null
  const fits: [TipId, boolean][] = [
    ['history', now.daysBefore >= 1 && now.screen === 'play' && !now.running],
    ['log', now.daysBefore >= 1 && now.screen === 'play'],
    ['tree', now.screen === 'edit' && now.tree && now.open >= 3],
    ['doneby', now.screen === 'play' && now.open >= 2],
    ['swipe', now.tabs >= 4],
  ]
  return fits.find(([id, ok]) => ok && !seen[id])?.[0] ?? null
}

/** What is asked once in the same place, of everybody: a yes or a no, and never again. */
export type AskId = 'home' | 'think'
export const ASKS: Record<AskId, { text: string; yes: string }> = {
  home: { text: 'Put done/by on your home screen? It opens like an app.', yes: 'Show me' },
  think: { text: 'You have used done/by for a few days. What do you think?', yes: 'Tell us' },
}
/** After this many days on which something was finished. */
const THINK_AFTER = 3

/** `asked`: what was asked already (Settings.asked). Not in the middle of a task. */
export function askFor(
  now: Pick<TipNow, 'screen' | 'running' | 'daysBefore'> & {
    /** everything planned for today is done */
    dayDone?: boolean
    /** a phone where doneby is not on the home screen yet, and can be */
    canHome?: boolean
  },
  asked: Record<string, number> = {},
): AskId | null {
  if (now.running) return null
  // it lies over the foot of the page, and that is never the plan
  if (now.screen === 'stats') return now.daysBefore >= THINK_AFTER && !asked.think ? 'think' : null
  if (now.screen !== 'play') return null
  if (now.canHome && (now.dayDone || now.daysBefore >= 1) && !asked.home) return 'home'
  return null
}
