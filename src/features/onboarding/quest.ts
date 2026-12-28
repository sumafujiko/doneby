// The two short hints on the real plan after setup: add a first task, then what the finish time is. They follow the
// plan by themselves (render() calls syncHints), never dim or block the page, and go away with one tap.
import {
  FIRST_HINT_STEP,
  JOURNEY_STEPS,
  dropSetupActivity,
  hintFor,
  isJourneyDone,
  normalizeQuestStep,
  type JourneyStepId,
} from '../../core/onboarding'
import { isPlay, isViewingToday, liveDay, project } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { hm } from '../../core/time'
import { esc } from '../../core/util'
import { render } from '../render'
import { tx } from '../settings/lang'
import { openAdd } from '../sheets/add'
import { openImport } from '../io/io'
import { goToToday } from '../spine/scale'
import { mountMascotDialogue, type MascotDialogueHandle } from './mascot'
import { exitOnboardingReplay, isOnboardingReplay } from './replay'

let running = false
let dock: HTMLElement | null = null
let dialogue: MascotDialogueHandle | null = null
let shown = ''

const lineFor = (hint: JourneyStepId) =>
  hint === 'first-task'
    ? tx('What do you want to get done today? Add one thing.')
    : tx(
        'You’ll be done by {t}. That time is always at the top, and moves with every change. Press play mode to begin.',
        { t: hm(project().end) },
      )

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
  if (isOnboardingReplay()) {
    exitOnboardingReplay()
    return
  }
  if (isJourneyDone(S.set.quest, S.set.onboarded)) return
  S.set.onboarded = true
  S.set.quest = 'done'
  saveSet()
}

/** Keep the hint in step with the plan. Called after every render; does nothing once the hints are over. */
export function syncHints(): void {
  if (!running) return
  if (!isViewingToday() || S.preview) return closeDock()
  // pressing Play is the end of the first visit, with or without the hint read
  if (isPlay() && !isOnboardingReplay()) return endHints()
  const hint = hintFor(liveDay().items),
    line = lineFor(hint)
  if (shown === hint + line) return
  const same = shown.startsWith(hint)
  shown = hint + line
  if (same && dialogue) return dialogue.say(line, 'cheer')
  if (!isOnboardingReplay()) {
    S.set.quest = JOURNEY_STEPS.indexOf(hint) + 1
    saveSet()
  }
  dialogue?.dispose()
  if (!dock) {
    dock = document.createElement('aside')
    dock.id = 'quest'
    dock.setAttribute('aria-live', 'polite')
    document.body.appendChild(dock)
  }
  document.body.dataset.hint = hint
  const first = hint === 'first-task'
  dock.innerHTML =
    '<div class="q-mascot"></div><div class="q-b"><button type="button" class="q-go">' +
    esc(first ? tx('+ Add a task') : tx('Got it')) +
    '</button>' +
    (first
      ? '<button type="button" class="q-imp">' +
        esc(tx('Paste AI plan')) +
        '</button><button type="button" class="q-end">' +
        esc(tx('no hints, thanks')) +
        '</button>'
      : '') +
    '</div>'
  dialogue = mountMascotDialogue(dock.querySelector<HTMLElement>('.q-mascot')!, {
    badge: isOnboardingReplay() ? tx('replay · nothing is saved') : undefined,
    mood: first ? 'talk' : 'cheer',
    text: line,
    placement: 'corner',
  })
  dock.querySelector<HTMLButtonElement>('.q-go')!.onclick = () => (first ? openAdd() : endHints())
  const imp = dock.querySelector<HTMLButtonElement>('.q-imp')
  if (imp) imp.onclick = () => openImport()
  const end = dock.querySelector<HTMLButtonElement>('.q-end')
  if (end) end.onclick = endHints
}

/** Start the hints on today, right after setup. */
export function startHints(): void {
  running = true
  if (!isViewingToday()) goToToday()
  const d = liveDay()
  if (d.mode !== 'edit') d.mode = 'edit'
  render()
}

/** Pick the hints up again after a reload. Someone who is past the first visit never sees them. */
export function resumeQuest(): void {
  if (isJourneyDone(S.set.quest, S.set.onboarded) || typeof S.set.quest !== 'number') return
  const step = normalizeQuestStep(S.set.quest)
  if (step === 'done' || step < FIRST_HINT_STEP) return
  if (dropSetupActivity(liveDay().items)) save()
  startHints()
}
