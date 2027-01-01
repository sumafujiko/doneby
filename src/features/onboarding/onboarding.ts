// The first visit. On a phone: a first task in three taps (guide.ts), and it runs. On a wide screen one question: plan it
// yourself, or tell an AI. Either way you land on your own empty day; nothing is
// put on it for you. Wake-up and bedtime are folded away, and only saved when they were set.
import { dropSetupActivity, pastSetup } from '../../core/onboarding'
import { D, isViewingToday, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, save, saveSet } from '../../core/store'
import { hasPastHistory } from '../now/beginDay'
import { inAccount } from '../sync/sync'
import { cityById, guessCity } from '../../core/sun'
import { $, esc } from '../../core/util'
import { openTalk } from '../io/talk'
import { bindWays, waysHtml } from '../io/ways'
import { autoTimer, render } from '../render'
import { tx } from '../settings/lang'
import { markChangesRead } from '../settings/whatsNew'
import { unlockAudio } from '../../fx/sound'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { showNote } from '../spine/rowfx'
import { openShell } from '../spine/create'
import { isPhone } from '../spine/dom'
import { goToToday } from '../spine/scale'
import { start } from '../spine/tree'
import { addTemplate } from '../sheets/add'
import { firstTemplate } from '../../core/firstTask'
import { mountWakeBedClock } from './clock'
import { openGuide } from './guide'
import { openLanding } from './landing'
import { mountMascotDialogue } from './mascot'
import { tipFirst, tipsFromNow } from './tips'
import { enterOnboardingReplay, exitOnboardingReplay } from './replay'

function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

/** The first visit is over, whichever way it went. */
function visitDone() {
  tipsFromNow()
  S.set.onboarded = true
  S.set.quest = 'done'
  saveSet()
}

/** The phone's first visit: ends on Focus with the first task running, or on the empty day when it was skipped. */
function guideFirstTask(replay: boolean) {
  if (replay) enterOnboardingReplay()
  openGuide(
    a => {
      if (replay) {
        exitOnboardingReplay()
        if (a) showNote(tx('That was the first setup. Nothing was changed.'))
        return
      }
      S.set.tz ||= detectTimeZone()
      if (S.set.city === undefined) {
        const city = guessCity(S.set.tz)
        if (city) S.set.city = city.id
      }
      visitDone()
      liveDay().mode = 'edit'
      S.screen = 'play'
      // skipped: today, with the two ways to plan it and nothing else
      if (!a) {
        asLive(save)
        return render()
      }
      unlockAudio()
      const it = addTemplate(firstTemplate(a.name, a.minutes, a.pick))
      // the first clock counts down what was picked, without focus rounds and their breaks
      delete it.kind
      S.playTab = 'focus'
      start()
      autoTimer(false)
      render()
      tipFirst(it.id)
    },
    { replay },
  )
}

export function openOnboarding(opts?: { replay?: boolean }) {
  const replay = !!opts?.replay
  if (isPhone()) return guideFirstTask(replay)
  if (replay) enterOnboardingReplay()

  const tz = S.set.tz || detectTimeZone(),
    city = cityById(S.set.city ?? (guessCity(tz)?.id || ''))
  let wake = S.set.wakeTime || '07:00',
    bed = S.set.bedtime || '23:00',
    timesSet = false,
    left = false

  box.classList.add('obBox')
  box.innerHTML =
    '<div class="ob-stage"><aside class="ob-guide" id="obMascotHost"></aside><div class="ob">' +
    '<div class="ob-body"><h4>' +
    esc(tx('How do you want to plan your day?')) +
    '</h4>' +
    waysHtml('obSelf') +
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
    '</details></div>' +
    (replay
      ? '<div class="ob-foot"><span></span><button type="button" id="obClose">' +
        esc(tx('Close')) +
        '</button></div>'
      : '') +
    '</div></div>'

  const guide = mountMascotDialogue($<HTMLElement>('obMascotHost'), {
    badge: replay ? tx('replay · nothing is saved') : undefined,
    mood: 'cheer',
    text: tx('Both are fine, and you can use the other one any time.'),
    placement: 'side',
  })
  const clock = mountWakeBedClock($<HTMLElement>('obClockHost'), {
    wakeTime: wake,
    bedTime: bed,
    city: city ?? null,
    onChange(w, b) {
      timesSet ||= w !== wake || b !== bed
      wake = w
      bed = b
      const sum = document.getElementById('obClkSum')
      if (sum) sum.textContent = wake + ' → ' + bed
    },
  })

  /** Runs once, whichever way the screen is left: a choice, Escape, or a tap outside. */
  const leave = (how: 'self' | 'ai' | 'close') => {
    if (left) return
    left = true
    watch.disconnect()
    clock.dispose()
    guide.dispose()
    box.classList.remove('obBox')
    closeSheet()
    if (replay) {
      exitOnboardingReplay()
      if (how !== 'close') showNote(tx('That was the first setup. Nothing was changed.'))
      return
    }
    if (tz) S.set.tz = tz
    if (city) S.set.city = city.id
    if (timesSet) {
      S.set.wakeTime = wake
      S.set.bedtime = bed
    }
    liveDay().mode = 'edit'
    asLive(save)
    visitDone()
    // the sheet needs a moment to close before the next one opens in its place
    const next = (go: () => void) => setTimeout(go, S.RM ? 0 : 260)
    if (!isViewingToday()) goToToday()
    S.screen = 'edit'
    render()
    if (how === 'self') next(() => openShell())
    else if (how === 'ai') next(openTalk)
  }

  const watch = new MutationObserver(() => {
    if (sheet.hidden || sheet.classList.contains('out')) leave('close')
  })
  openSheet()
  watch.observe(sheet, { attributes: true, attributeFilter: ['hidden', 'class'] })
  bindWays(
    box,
    () => leave('self'),
    () => leave('ai'),
  )
  const x = document.getElementById('obClose')
  if (x) x.onclick = () => leave('close')
}

/** First visit: the landing page, then the setup screen. */
export function maybeOpenOnboarding() {
  if (pastSetup(S.set.quest, S.set.onboarded)) {
    // a first visit an older version left half way
    if (typeof S.set.quest === 'number' && !S.set.onboarded) {
      if (dropSetupActivity(liveDay().items)) asLive(save)
      visitDone()
    }
    return
  }
  // what's new counts from today on
  markChangesRead()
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
    (S.set.day && S.set.day.length > 0) ||
    (inAccount() && hasPastHistory())
  if (!hasAnything || pastSetup(S.set.quest, S.set.onboarded)) return
  S.set.landed = true
  S.set.quest = 'done'
  S.set.onboarded = true
  saveSet()
}
