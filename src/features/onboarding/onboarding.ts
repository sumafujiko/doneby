// The one setup screen of a first visit: when the day runs, from wake-up to bedtime. The city (for sunrise and
// sunset) is guessed from the time zone; everything else has a sensible default and lives in Settings. Replaying it
// ({ replay: true }) runs in a sandbox that saves nothing.
import { D } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { cityById, guessCity } from '../../core/sun'
import { $, esc } from '../../core/util'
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
    esc(tx('When does your day run?')) +
    '</h4><div id="obClockHost"></div>' +
    (city
      ? '<p class="ob-city">' +
        esc(tx('Sunrise and sunset for {city}, from your time zone.', { city: city.name })) +
        '</p>'
      : '') +
    '</div><div class="opts"><button type="button" class="p ob-next" id="obNext">' +
    esc(tx('Plan my day')) +
    ' →</button><div class="ob-foot"><span></span><button type="button" id="obSkip">' +
    esc(replay ? tx('Close') : tx('Skip')) +
    '</button></div></div></div></div>'
  const guide = mountMascotDialogue($<HTMLElement>('obMascotHost'), {
    badge: replay ? tx('replay · nothing is saved') : undefined,
    mood: 'cheer',
    text: tx('Drag the sun and the moon, or type the times. You can change this any day.'),
    placement: 'side',
  })
  const clock = mountWakeBedClock($<HTMLElement>('obClockHost'), {
    wakeTime: wake,
    bedTime: bed,
    city: city ?? null,
    onChange(w, b) {
      wake = w
      bed = b
    },
  })

  /** Runs once, whichever way the screen is left: its buttons, Escape, or a tap outside. */
  const leave = (go: boolean) => {
    if (left) return
    left = true
    watch.disconnect()
    clock.dispose()
    guide.dispose()
    box.classList.remove('obBox')
    if (tz) S.set.tz = tz
    if (city) S.set.city = city.id
    if (go) {
      S.set.wakeTime = wake
      S.set.bedtime = bed
      if (!replay) S.set.quest = 3
    }
    saveSet()
    closeSheet()
    if (go) return startHints()
    if (replay) return void exitOnboardingReplay()
    endHints()
    render()
  }
  const watch = new MutationObserver(() => {
    if (sheet.hidden || sheet.classList.contains('out')) leave(false)
  })
  openSheet()
  watch.observe(sheet, { attributes: true, attributeFilter: ['hidden', 'class'] })
  $<HTMLButtonElement>('obNext').onclick = () => leave(true)
  $<HTMLButtonElement>('obSkip').onclick = () => leave(false)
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
