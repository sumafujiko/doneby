// The one short hint on the real plan after the first task is in: what the finish time is. It follows the plan by itself
// (render() calls syncHints), never dims or blocks the page, and goes away with one tap. The empty day needs no hint:
// it shows the two ways to plan (io/ways.ts).
import {
  FIRST_HINT_STEP,
  JOURNEY_STEPS,
  dropSetupActivity,
  hintFor,
  isJourneyDone,
  normalizeQuestStep,
} from '../../core/onboarding'
import { D, cur, isPlay, isViewingToday, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, save, saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { goToToday } from '../spine/scale'
import { mountMascotDialogue, type MascotDialogueHandle } from './mascot'

let running = false
let dock: HTMLElement | null = null
let dialogue: MascotDialogueHandle | null = null
let shown = ''
/** the first task, while the one line about it shows (coachFirst) */
let first = ''

function closeDock() {
  dialogue?.dispose()
  dialogue = null
  dock?.remove()
  dock = null
  shown = ''
  delete document.body.dataset.hint
}

/** The hints are over (read, skipped, or Play was pressed): say nothing more about it. */
export function endHints(): void {
  running = false
  closeDock()
  if (isJourneyDone(S.set.quest, S.set.onboarded)) return
  S.set.onboarded = true
  S.set.quest = 'done'
  saveSet()
}

/** Keep the hint in step with the plan. Called after every render; does nothing once the hints are over. */
export function syncHints(): void {
  if (first && (!isPlay() || cur()?.id !== first)) {
    first = ''
    closeDock()
  }
  if (!running) return
  if (!isViewingToday() || S.preview) return closeDock()
  // pressing Play is the end of the first visit, with or without the hint read
  if (isPlay()) return endHints()
  const hint = hintFor(D().items),
    step = JOURNEY_STEPS.indexOf(hint) + 1
  if (S.set.quest !== step) {
    S.set.quest = step
    saveSet()
  }
  if (hint !== 'finish') return closeDock()
  const line = tx(
    'The time at the top is when you’ll be done. It moves with every change. When it looks right, tap Review and save, then Play.',
  )
  show(line, hint, endHints)
}

/** The first task is running: say what comes next, once. Gone with a tap, with Done, or when you go elsewhere. */
export function coachFirst(id: string) {
  endHints()
  first = id
  show(tx('Your time is running. Press Done when you’re finished.'), 'first', () => {
    first = ''
    closeDock()
  })
}

function show(line: string, hint: string, ok: () => void) {
  if (shown === line) return
  shown = line
  if (dialogue) return dialogue.say(line, 'cheer')
  dock = document.createElement('aside')
  dock.id = 'quest'
  dock.setAttribute('aria-live', 'polite')
  document.body.appendChild(dock)
  document.body.dataset.hint = hint
  dock.innerHTML =
    '<div class="q-mascot"></div><div class="q-b"><button type="button" class="q-go">' +
    esc(tx('Got it')) +
    '</button></div>'
  dialogue = mountMascotDialogue(dock.querySelector<HTMLElement>('.q-mascot')!, {
    mood: 'cheer',
    text: line,
    placement: 'corner',
  })
  dock.querySelector<HTMLButtonElement>('.q-go')!.onclick = ok
}

/** Start the hints on today, right after setup. */
export function startHints(): void {
  running = true
  if (!isViewingToday()) goToToday()
  S.screen = 'edit'
  render()
}

/** Pick the hints up again after a reload. Someone who is past the first visit never sees them. */
export function resumeQuest(): void {
  if (isJourneyDone(S.set.quest, S.set.onboarded) || typeof S.set.quest !== 'number') return
  const step = normalizeQuestStep(S.set.quest)
  if (step === 'done' || step < FIRST_HINT_STEP) return
  if (dropSetupActivity(liveDay().items)) asLive(save)
  startHints()
}
