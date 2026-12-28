// Short, skippable first-visit onboarding: copy prompt, talk to AI, paste, check, start.
// Also lets the user adjust wake & bedtime (defaults 07:00 -> 23:00), and seeds a fresh empty
// today with Breakfast (STARTER) so new users immediately see wake -> breakfast -> finish.
import { STARTER } from '../../core/content'
import { D, fromTpl, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { cityById, guessCity } from '../../core/sun'
import { $, esc } from '../../core/util'
import { copyPlanningPrompt, openImport } from '../io/io'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { mountWakeBedClock } from './clock'
import { openLanding } from './landing'
import { mountMascotDialogue } from './mascot'
import { endHints, startHints } from './quest'
import { enterOnboardingReplay, exitOnboardingReplay } from './replay'

function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

/** Seed a brand-new empty today with Breakfast so wake -> breakfast -> finish is ready on arrival. */
function seedStarterIfEmpty(replay: boolean) {
  if (replay) return
  const d = liveDay()
  if (!d.startedAt && !d.items.some(i => i.status !== 'dropped' && !i.draft)) {
    d.items = fromTpl(STARTER)
    d.mode = 'edit'
    save()
  }
}

export function openOnboarding(opts?: { replay?: boolean }) {
  const replay = !!opts?.replay
  if (replay) enterOnboardingReplay()

  const tz = S.set.tz || detectTimeZone(),
    city = cityById(S.set.city ?? (guessCity(tz)?.id || ''))
  let wake = S.set.wakeTime || '07:00',
    bed = S.set.bedtime || '23:00',
    left = false

  box.classList.add('obBox')
  box.innerHTML =
    '<div class="ob-stage"><aside class="ob-guide" id="obMascotHost"></aside><div class="ob">' +
    '<div class="ob-body"><h4>' +
    esc(tx('Plan your day in 5 quick steps')) +
    '</h4>' +
    '<ol class="ob-steps">' +
    '<li><b>01</b><div><strong>' +
    esc(tx('Copy prompt')) +
    '</strong><small>' +
    esc(tx('Hand your activities and rules to any AI.')) +
    '</small><button type="button" class="ob-act" id="obCopy">' +
    esc(tx('Copy a planning prompt')) +
    '</button></div></li>' +
    '<li><b>02</b><div><strong>' +
    esc(tx('Talk to any AI')) +
    '</strong><small>' +
    esc(tx('Describe your day loosely in ChatGPT, Claude, Gemini, or any AI.')) +
    '</small></div></li>' +
    '<li><b>03</b><div><strong>' +
    esc(tx('Paste the JSON')) +
    '</strong><small>' +
    esc(tx('Bring the AI’s reply back here.')) +
    '</small><button type="button" class="ob-act" id="obPaste">' +
    esc(tx('Paste a plan from an AI')) +
    '</button></div></li>' +
    '<li><b>04</b><div><strong>' +
    esc(tx('Check & edit')) +
    '</strong><small>' +
    esc(tx('Preview your finish time, then tweak tasks or times on the tree.')) +
    '</small></div></li>' +
    '<li><b>05</b><div><strong>' +
    esc(tx('Start')) +
    '</strong><small>' +
    esc(tx('Switch to play mode when you’re ready to go.')) +
    '</small></div></li>' +
    '</ol>' +
    '<details class="ob-clkDet"><summary>' +
    esc(tx('Wake & bedtime')) +
    ' <span id="obClkSum">' +
    esc(wake + ' → ' + bed) +
    '</span></summary>' +
    '<div id="obClockHost"></div>' +
    (city
      ? '<p class="ob-city">' +
        esc(tx('Sunrise and sunset for {city}, from your time zone.', { city: city.name })) +
        '</p>'
      : '') +
    '</details>' +
    '</div><div class="opts"><button type="button" class="p ob-next" id="obNext">' +
    esc(tx('Start my day')) +
    ' →</button><div class="ob-foot"><span></span><button type="button" id="obSkip">' +
    esc(replay ? tx('Close') : tx('Skip')) +
    '</button></div></div></div></div>'

  const guide = mountMascotDialogue($<HTMLElement>('obMascotHost'), {
    badge: replay ? tx('replay · nothing is saved') : undefined,
    mood: 'cheer',
    text: tx(
      'Copy the prompt, tell any AI your day, paste its JSON, check it, and start. You can skip anytime.',
    ),
    placement: 'side',
  })
  const clock = mountWakeBedClock($<HTMLElement>('obClockHost'), {
    wakeTime: wake,
    bedTime: bed,
    city: city ?? null,
    onChange(w, b) {
      wake = w
      bed = b
      const sum = document.getElementById('obClkSum')
      if (sum) sum.textContent = wake + ' → ' + bed
    },
  })

  /** Runs once, whichever way the screen is left: its buttons, Paste, Escape, or a tap outside. */
  const leave = (mode: 'start' | 'skip' | 'paste') => {
    if (left) return
    left = true
    watch.disconnect()
    clock.dispose()
    guide.dispose()
    box.classList.remove('obBox')
    if (tz) S.set.tz = tz
    if (city) S.set.city = city.id
    S.set.wakeTime = wake
    S.set.bedtime = bed
    if (mode === 'paste') {
      if (!replay) {
        S.set.onboarded = true
        S.set.quest = 'done'
        saveSet()
      } else {
        exitOnboardingReplay()
      }
      closeSheet()
      setTimeout(() => openImport(), S.RM ? 0 : 210)
      return
    }
    if (mode === 'start') {
      if (!replay) S.set.quest = 3
      seedStarterIfEmpty(replay)
      saveSet()
      closeSheet()
      return startHints()
    }
    // skip
    seedStarterIfEmpty(replay)
    saveSet()
    closeSheet()
    if (replay) return void exitOnboardingReplay()
    endHints()
    render()
  }

  const watch = new MutationObserver(() => {
    if (sheet.hidden || sheet.classList.contains('out')) leave('skip')
  })
  openSheet()
  watch.observe(sheet, { attributes: true, attributeFilter: ['hidden', 'class'] })
  $<HTMLButtonElement>('obCopy').onclick = () => copyPlanningPrompt($<HTMLElement>('obCopy'))
  $<HTMLButtonElement>('obPaste').onclick = () => leave('paste')
  $<HTMLButtonElement>('obNext').onclick = () => leave('start')
  $<HTMLButtonElement>('obSkip').onclick = () => leave('skip')
}

/** First visit: the landing page, then the setup screen. Hints already on the plan are picked up by resumeQuest(). */
export function maybeOpenOnboarding() {
  if (S.set.onboarded || S.set.quest === 'done') return
  if (typeof S.set.quest === 'number' && S.set.quest >= 3) return
  if (!S.set.landed) return openLanding(() => openOnboarding())
  openOnboarding()
}

/** Anyone who already has a plan counts as past the first visit. */
export function markOldUsersSeen() {
  const d = D()
  const hasAnything =
    !!d.startedAt ||
    d.items.some(i => i.status !== 'dropped') ||
    (S.set.plans && S.set.plans.length > 0) ||
    (S.set.day && S.set.day.length > 0)
  // hints that were interrupted by a reload carry on instead
  if (!hasAnything || S.set.onboarded || (typeof S.set.quest === 'number' && S.set.quest >= 3)) return
  S.set.landed = true
  S.set.quest = 'done'
  S.set.onboarded = true
  saveSet()
}
