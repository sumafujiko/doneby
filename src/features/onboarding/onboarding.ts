// Mascot-led onboarding core: JRPG/Balatro-inspired dialogue guide, skippable preferences
// (purposes, time zone / nearest city, interactive 24h wake/bed clock, optional fixed commitments),
// and safe non-mutating Replay Sandbox support ({ replay: true }).
import { D, keepChrono, tomorrowDate, viewDate } from '../../core/plan'
import { isFreeTimeTitle } from '../../core/timeline'
import { S } from '../../core/state'
import { loadDay, save, saveSet, writeDay } from '../../core/store'
import { CITIES, cityById, guessCity } from '../../core/sun'
import { parse24h } from '../../core/clockMath'
import { atDate } from '../../core/time'
import type { Day, Item } from '../../core/types'
import { $, esc, uid } from '../../core/util'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { mountWakeBedClock, type WakeBedClockHandle } from './clock'
import { openLanding } from './landing'
import { mountMascotDialogue, type MascotDialogueHandle, type MascotMood } from './mascot'
import { PURPOSES, skipOnboardingJourney, startQuest } from './quest'
import { enterOnboardingReplay, exitOnboardingReplay, isOnboardingReplay } from './replay'
import { hideSpotlight } from './spotlight'

interface FixedCommitmentDraft {
  id: string
  title: string
  time: string
  minutes: number
}

const COMMITMENT_PRESETS: readonly (Omit<FixedCommitmentDraft, 'id'> & { icon: string })[] = [
  { title: 'Work', icon: '💼', time: '09:00', minutes: 480 },
  { title: 'Class', icon: '📚', time: '10:00', minutes: 90 },
  { title: 'Gym', icon: '🏋️', time: '18:00', minutes: 60 },
  { title: 'Free time', icon: '🌿', time: '19:00', minutes: 120 },
]

/** A "Free time" block (any custom leaf with that title) counts as free time on the timeline. */
const isFreeTitle = (t: string) => isFreeTimeTitle(t)

function detectTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    return ''
  }
}

function fmtMins(m: number): string {
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h && r) return `${h}h ${r}m`
  if (h) return `${h}h`
  return `${r}m`
}

function makePinnedItem(c: FixedCommitmentDraft, dateStr: string): Item {
  return {
    id: uid(),
    k: 'c',
    t: c.title,
    m: c.minutes,
    w: c.minutes >= 90 ? 'major' : c.minutes >= 40 ? 'mid' : 'minor',
    ic: isFreeTimeTitle(c.title) ? '🌿' : '◆',
    at: atDate(c.time, dateStr),
    status: 'todo',
  }
}

function markSeen() {
  if (!S.set.onboarded) {
    S.set.onboarded = true
    saveSet()
  }
}

const TOTAL_STEPS = 5

/** Icons beside each purpose, in the same emoji style the app's built-in leaves use. */
const PURPOSE_ICONS: Record<string, string> = {
  gym: '🏋️',
  running: '🏃',
  reading: '📖',
  work: '💼',
  study: '📚',
  morning: '🌅',
  hobbies: '🎨',
  chores: '🧺',
}

/** Slide the panel's content to new HTML in place: the panel eases to its new height while the new content fades
 *  in from the side it is coming from (dir 1 = forward, -1 = back), so the board is never visibly swapped. */
function swapBody(body: HTMLElement, html: string, dir: number) {
  const panel = body.parentElement as HTMLElement
  const h0 = panel.offsetHeight
  body.innerHTML = html
  if (S.RM || !h0) return
  const h1 = panel.offsetHeight
  if (Math.abs(h1 - h0) > 2) {
    panel.classList.add('sizing')
    const a = panel.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], {
      duration: 280,
      easing: 'cubic-bezier(.2,.8,.2,1)',
    })
    a.onfinish = a.oncancel = () => panel.classList.remove('sizing')
  }
  ;[...body.children].forEach((c, i) =>
    (c as HTMLElement).animate(
      [
        { opacity: 0, translate: dir * 14 + 'px 0' },
        { opacity: 1, translate: '0 0' },
      ],
      { duration: 240, delay: 30 + i * 45, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    ),
  )
}

export function openOnboarding(opts?: { replay?: boolean }) {
  const replay = !!opts?.replay
  if (replay) enterOnboardingReplay()

  const browserTz = detectTimeZone()
  let step = 0
  /** step 3 has a follow-up screen (1): the wake-tracking question */
  let sub = 0
  let lastPos = 0
  let closed = false
  let dialogue: MascotDialogueHandle | null = null
  let clockHandle: WakeBedClockHandle | null = null
  let sheetObserver: MutationObserver | null = null

  const pickedPurposes = new Set<string>(S.set.purposes || [])
  let chosenCity = S.set.city ?? (guessCity(browserTz)?.id || '')
  let chosenTz = S.set.tz || browserTz
  let wakeTime = S.set.wakeTime || '07:00'
  let bedTime = S.set.bedtime || '23:00'
  let trackWake = S.set.wake !== false
  let mirrorTomorrow = false
  let customOpen = false
  const commitments: FixedCommitmentDraft[] = []

  const disposeStepWidgets = () => {
    clockHandle?.dispose()
    clockHandle = null
  }

  const cleanupSession = (restoreReplay: boolean) => {
    if (closed) return
    closed = true
    disposeStepWidgets()
    dialogue?.dispose()
    dialogue = null
    hideSpotlight()
    sheetObserver?.disconnect()
    sheetObserver = null
    box.classList.remove('obBox')
    if (restoreReplay && (replay || isOnboardingReplay())) {
      exitOnboardingReplay()
    }
  }

  const commitCommitments = () => {
    if (!commitments.length) return
    const activeDate = viewDate()
    const d = D()
    for (const c of commitments) {
      d.items.push(makePinnedItem(c, activeDate))
    }
    keepChrono()
    save()
    S.pendingRender = true

    if (mirrorTomorrow) {
      const tomDate = tomorrowDate()
      const existing = S.days.get(tomDate) || loadDay(tomDate)
      const tomDay: Day = existing
        ? { ...existing, items: [...existing.items] }
        : { date: tomDate, items: [], coffee: [] }
      for (const c of commitments) {
        tomDay.items.push(makePinnedItem(c, tomDate))
      }
      S.days.set(tomDate, tomDay)
      writeDay(tomDate, tomDay)
    }
  }

  const finish = (skipAll = false) => {
    if (skipAll) {
      if (replay) {
        cleanupSession(true)
        closeSheet()
        return
      }
      S.pendingRender = true
      cleanupSession(false)
      closeSheet()
      skipOnboardingJourney()
      return
    }
    if (!replay) {
      S.set.quest = 3
      saveSet()
    }
    S.pendingRender = true
    // Keep replay sandbox active across the handoff into Steps 3..9; quest.ts exits replay on finish/skip.
    cleanupSession(false)
    closeSheet()
    startQuest({ startStep: 3, replay })
  }

  // The shell is built once: the guide beside the panel, and the panel's top, body and footer.
  box.classList.add('obBox')
  box.innerHTML =
    '<div class="ob-stage">' +
    '<aside class="ob-guide" id="obMascotHost"></aside>' +
    '<div class="ob">' +
    '<div class="ob-top"><span class="ob-tag" id="obTag"></span><div class="ob-pips" id="obPips"></div></div>' +
    '<div class="ob-body" id="obBody"></div>' +
    '<div class="opts">' +
    '<button type="button" class="p ob-next" id="obNext"></button>' +
    '<div class="ob-foot"><span id="obBackSlot"></span><div class="ob-footR" id="obFootR"></div></div>' +
    '</div>' +
    '</div>' +
    '</div>'
  dialogue = mountMascotDialogue($<HTMLElement>('obMascotHost'), {
    speaker: 'done/by // guide',
    badge: replay ? 'REPLAY · nothing saved' : undefined,
    mood: 'cheer',
    text: '',
    placement: 'side',
  })

  const commitmentsHTML = () =>
    !commitments.length
      ? '<li class="ob-cEmpty">Nothing pinned yet — that’s fine.</li>'
      : commitments
          .map(
            c =>
              '<li class="ob-cItem' +
              (isFreeTitle(c.title) ? ' free' : '') +
              '"><b>' +
              esc(c.time) +
              '</b><span>' +
              esc(c.title) +
              '</span><i>' +
              esc(fmtMins(c.minutes)) +
              '</i><button type="button" class="ob-cDel" data-del="' +
              esc(c.id) +
              '" aria-label="Remove ' +
              esc(c.title) +
              '">×</button></li>',
          )
          .join('')

  const cityListHTML = (q: string) => {
    const needle = q.trim().toLowerCase()
    const rows = CITIES.filter(
      c => !needle || c.name.toLowerCase().includes(needle) || c.tz.toLowerCase().includes(needle),
    )
    const opt = (id: string, name: string, tz: string) =>
      '<button type="button" class="ob-cityOpt" data-city="' +
      esc(id) +
      '" aria-pressed="' +
      String(id === chosenCity) +
      '"><span>' +
      esc(name) +
      '</span>' +
      (tz ? '<small>' + esc(tz) + '</small>' : '') +
      '</button>'
    return (
      (needle ? '' : opt('', 'No city · gentle default sky', '')) +
      rows.map(c => opt(c.id, c.name, c.tz.split('/').pop()!.replace(/_/g, ' '))).join('') +
      (rows.length ? '' : '<p class="ob-cEmpty">No match — try a nearby big city.</p>')
    )
  }

  const draw = () => {
    disposeStepWidgets()
    const pos = step * 2 + sub
    const dir = pos === lastPos ? 0 : pos > lastPos ? 1 : -1
    lastPos = pos

    let tag = ''
    let title = ''
    let mood: MascotMood = 'talk'
    let line = ''
    let bodyHtml = ''
    let primaryLabel = 'Next →'
    let skipLabel = 'Skip'

    if (step === 0) {
      tag = '01 · WELCOME'
      mood = 'cheer'
      line = 'Hi! 30 seconds of basics and your tree fits your real day. Skip anything.'
      bodyHtml =
        '<ul class="ob-feats">' +
        '<li><b>01</b><span>One live finish time</span><small>every leaf, rep &amp; break counts</small></li>' +
        '<li><b>02</b><span>A pixel tree of your day</span><small>drag, resize, snip breaks</small></li>' +
        '<li><b>03</b><span>Play it through</span><small>one-tap timers from NOW</small></li>' +
        '</ul>'
      primaryLabel = 'Set up my day →'
      skipLabel = replay ? 'Exit replay' : 'Skip setup'
    } else if (step === 1) {
      tag = '02 · FOCUS'
      title = 'What’s done/by for?'
      line = 'Pick any that fit — I’ll suggest starter leaves from them.'
      bodyHtml =
        '<div class="ob-chips" role="group" aria-label="Uses">' +
        PURPOSES.map(
          ([id, name]) =>
            '<button type="button" class="ob-chip" data-p="' +
            esc(id) +
            '" aria-pressed="' +
            String(pickedPurposes.has(id)) +
            '"><i aria-hidden="true">' +
            (PURPOSE_ICONS[id] || '•') +
            '</i><span>' +
            esc(name) +
            '</span></button>',
        ).join('') +
        '</div>'
    } else if (step === 2) {
      tag = '03 · DAYLIGHT'
      title = 'Your nearest city'
      line = 'Sunrise and sunset get painted onto your timeline. Offline, no location permission.'
      const cur = cityById(chosenCity)
      bodyHtml =
        '<div class="ob-tzBox">' +
        '<div class="ob-tzPill"><span>Now</span><b id="obCityNow">' +
        esc(cur ? cur.name : 'Default sky') +
        (chosenTz ? ' · ' + esc(chosenTz) : '') +
        '</b></div>' +
        '<input class="tin ob-citySearch" id="obCityQ" type="search" placeholder="Search cities" aria-label="Search cities" autocomplete="off">' +
        '<div class="ob-cityList" id="obCityList" role="group" aria-label="Nearest city">' +
        cityListHTML('') +
        '</div>' +
        '</div>'
    } else if (step === 3 && sub === 0) {
      tag = '04 · WAKE & BED'
      title = 'Your awake window'
      line = 'Drag the sun and moon round the 24-hour ring, or type the times.'
      bodyHtml = '<div id="obClockHost"></div>'
    } else if (step === 3) {
      tag = '04 · WAKE & BED'
      title = 'Track your wake-up time?'
      mood = 'cheer'
      line = 'One tap each morning, and your plan starts when you really did.'
      bodyHtml =
        '<div class="ob-why">' +
        '<p>Logging when you get up lets done/by:</p>' +
        '<ul><li>start each day’s plan from your real wake-up</li>' +
        '<li>use your 7-day average to frame tomorrow</li>' +
        '<li>keep the Day scale fitted to your mornings</li></ul>' +
        '</div>' +
        '<div class="ob-yn" role="group" aria-label="Track wake-up time">' +
        '<button type="button" class="ob-chip" id="obTrackYes" aria-pressed="' +
        String(trackWake) +
        '"><i aria-hidden="true">☀</i><span>Yes, track it</span></button>' +
        '<button type="button" class="ob-chip" id="obTrackNo" aria-pressed="' +
        String(!trackWake) +
        '"><i aria-hidden="true">·</i><span>Not now</span></button>' +
        '</div>'
    } else {
      tag = '05 · FIXED BLOCKS'
      title = 'Anything fixed today?'
      line = 'Pin the blocks that can’t move. Everything else flows round them.'
      bodyHtml =
        '<div class="ob-commit">' +
        '<div class="ob-cPresets" role="group" aria-label="Quick fixed blocks">' +
        COMMITMENT_PRESETS.map(
          (p, i) =>
            '<button type="button" class="ob-cPre' +
            (isFreeTitle(p.title) ? ' free' : '') +
            '" data-cp="' +
            i +
            '"><i aria-hidden="true">' +
            p.icon +
            '</i>' +
            esc(p.title) +
            ' <small>' +
            esc(p.time) +
            '</small></button>',
        ).join('') +
        '<button type="button" class="ob-cPre ob-cCustom" id="obCCustom" aria-expanded="' +
        String(customOpen) +
        '">+ custom</button>' +
        '</div>' +
        '<div class="ob-cForm" id="obCForm"' +
        (customOpen ? '' : ' hidden') +
        '>' +
        '<input class="tin" id="obCTitle" type="text" placeholder="Name" aria-label="Block name">' +
        '<input class="tin" id="obCTime" type="text" inputmode="numeric" pattern="[0-2][0-9]:[0-5][0-9]" value="11:00" aria-label="Start time, 24-hour HH:MM">' +
        '<input class="tin" id="obCMin" type="number" min="5" max="720" step="5" value="60" aria-label="Length in minutes">' +
        '<button type="button" class="ob-cAdd" id="obCAdd">Pin</button>' +
        '</div>' +
        '<ul class="ob-cList" id="obCList">' +
        commitmentsHTML() +
        '</ul>' +
        '<button type="button" class="ob-toggle ob-small" id="obMirrorTom" aria-pressed="' +
        String(mirrorTomorrow) +
        '"><span>Pin these to tomorrow too</span><i></i></button>' +
        '</div>'
      primaryLabel = replay ? 'Continue tour →' : 'Continue to tree →'
      skipLabel = replay ? 'Exit replay' : 'Skip & finish'
    }
    if (step === 3 && sub === 1) primaryLabel = 'Next →'

    $('obTag').textContent = tag
    box.querySelector<HTMLElement>('.ob-stage')!.dataset.at = step + 1 + (sub ? 'b' : '')
    $('obPips').setAttribute('aria-label', 'Step ' + (step + 1) + ' of ' + TOTAL_STEPS)
    $('obPips').innerHTML = Array.from(
      { length: TOTAL_STEPS },
      (_, i) => '<i class="' + (i === step ? 'on' : i < step ? 'dn' : '') + '"></i>',
    ).join('')
    swapBody($('obBody'), (title ? '<h4>' + esc(title) + '</h4>' : '') + bodyHtml, dir)
    $('obNext').textContent = primaryLabel
    $('obBackSlot').innerHTML = step > 0 || sub > 0 ? '<button type="button" id="obBack">← Back</button>' : ''
    $('obFootR').innerHTML =
      (replay && step > 0 && step < TOTAL_STEPS - 1
        ? '<button type="button" id="obExitReplay">Exit replay</button>'
        : '') +
      '<button type="button" id="obSkip">' +
      esc(skipLabel) +
      '</button>'
    dialogue?.say(line, mood)

    if (step === 1) {
      box.querySelectorAll<HTMLButtonElement>('.ob-chip').forEach(btn => {
        btn.onclick = () => {
          const id = btn.dataset.p!
          if (pickedPurposes.has(id)) pickedPurposes.delete(id)
          else pickedPurposes.add(id)
          btn.setAttribute('aria-pressed', String(pickedPurposes.has(id)))
        }
      })
    }

    if (step === 2) {
      const q = $<HTMLInputElement>('obCityQ')
      const list = $<HTMLElement>('obCityList')
      q.oninput = () => (list.innerHTML = cityListHTML(q.value))
      q.onkeydown = e => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        list.querySelector<HTMLButtonElement>('.ob-cityOpt')?.click()
      }
      list.onclick = e => {
        const opt = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-city]')
        if (!opt) return
        chosenCity = opt.dataset.city || ''
        list
          .querySelectorAll<HTMLButtonElement>('[data-city]')
          .forEach(b => b.setAttribute('aria-pressed', String(b === opt)))
        const c = cityById(chosenCity)
        if (c) chosenTz = c.tz
        $('obCityNow').textContent = (c ? c.name : 'Default sky') + (chosenTz ? ' · ' + chosenTz : '')
        if (c) dialogue?.say(`Synced the sun to ${c.name}.`, 'cheer')
        else dialogue?.say('No problem — a gentle default sky it is.', 'shrug')
      }
      // keep the chosen city in view inside its short list
      list.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
    }

    if (step === 3 && sub === 0) {
      clockHandle = mountWakeBedClock($<HTMLElement>('obClockHost'), {
        wakeTime,
        bedTime,
        city: cityById(chosenCity) ?? null,
        onChange(w, b) {
          wakeTime = w
          bedTime = b
        },
      })
    }

    if (step === 3 && sub === 1) {
      const yes = $<HTMLButtonElement>('obTrackYes'),
        no = $<HTMLButtonElement>('obTrackNo')
      const pick = (v: boolean) => {
        trackWake = v
        yes.setAttribute('aria-pressed', String(v))
        no.setAttribute('aria-pressed', String(!v))
      }
      yes.onclick = () => pick(true)
      no.onclick = () => pick(false)
    }

    if (step === 4) {
      const listEl = $<HTMLUListElement>('obCList')
      const renderCommitments = () => (listEl.innerHTML = commitmentsHTML())

      box.querySelectorAll<HTMLButtonElement>('[data-cp]').forEach(btn => {
        btn.onclick = () => {
          const preset = COMMITMENT_PRESETS[Number(btn.dataset.cp)]
          if (!preset) return
          commitments.push({ id: uid(), title: preset.title, time: preset.time, minutes: preset.minutes })
          commitments.sort((a, b) => a.time.localeCompare(b.time))
          renderCommitments()
          dialogue?.say(`Pinned ${preset.title} at ${preset.time}.`, 'cheer')
        }
      })

      const form = $<HTMLElement>('obCForm'),
        customBtn = $<HTMLButtonElement>('obCCustom')
      customBtn.onclick = () => {
        customOpen = !customOpen
        form.hidden = !customOpen
        customBtn.setAttribute('aria-expanded', String(customOpen))
        if (customOpen) $<HTMLInputElement>('obCTitle').focus()
      }

      $<HTMLButtonElement>('obCAdd').onclick = () => {
        const titleIn = $<HTMLInputElement>('obCTitle')
        const timeIn = $<HTMLInputElement>('obCTime')
        const minIn = $<HTMLInputElement>('obCMin')
        const t = titleIn.value.trim()
        const tm = parse24h(timeIn.value)
        const m = Math.max(5, Math.min(720, Math.round(Number(minIn.value) || 60)))
        if (!t) {
          titleIn.focus()
          dialogue?.say('Give it a quick name first!', 'shrug')
          return
        }
        if (!tm) {
          timeIn.focus()
          dialogue?.say('Use a 24-hour time, like 14:30.', 'shrug')
          return
        }
        commitments.push({ id: uid(), title: t, time: tm, minutes: m })
        commitments.sort((a, b) => a.time.localeCompare(b.time))
        titleIn.value = ''
        renderCommitments()
        dialogue?.say(`Pinned ${t} at ${tm} (${fmtMins(m)}).`, 'cheer')
      }

      listEl.onclick = e => {
        const del = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-del]')
        if (!del) return
        const idx = commitments.findIndex(c => c.id === del.dataset.del)
        if (idx >= 0) {
          commitments.splice(idx, 1)
          renderCommitments()
        }
      }

      const mirBtn = $<HTMLButtonElement>('obMirrorTom')
      mirBtn.onclick = () => {
        mirrorTomorrow = !mirrorTomorrow
        mirBtn.setAttribute('aria-pressed', String(mirrorTomorrow))
      }
    }

    const persistStep = () => {
      if (step === 1) {
        S.set.purposes = [...pickedPurposes]
        saveSet()
      } else if (step === 2) {
        if (chosenTz) S.set.tz = chosenTz
        if (chosenCity) S.set.city = chosenCity
        else delete S.set.city
        saveSet()
        S.pendingRender = true
      } else if (step === 3 && sub === 0) {
        if (wakeTime) S.set.wakeTime = wakeTime
        if (bedTime) S.set.bedtime = bedTime
        saveSet()
        S.pendingRender = true
      } else if (step === 3) {
        S.set.wake = trackWake
        saveSet()
        S.pendingRender = true
      } else if (step === 4) {
        commitCommitments()
      }
    }

    const advance = () => {
      if (step === 3 && sub === 0) {
        sub = 1
        return draw()
      }
      if (step >= TOTAL_STEPS - 1) return finish()
      step++
      sub = 0
      draw()
    }

    $<HTMLButtonElement>('obNext').onclick = () => {
      persistStep()
      advance()
    }

    const backBtn = document.getElementById('obBack') as HTMLButtonElement | null
    if (backBtn) {
      backBtn.onclick = () => {
        if (sub > 0) sub = 0
        else {
          step--
          sub = step === 3 ? 1 : 0
        }
        draw()
      }
    }

    const exitReplayBtn = document.getElementById('obExitReplay') as HTMLButtonElement | null
    if (exitReplayBtn) {
      exitReplayBtn.onclick = () => {
        cleanupSession(true)
        closeSheet()
      }
    }

    $<HTMLButtonElement>('obSkip').onclick = () => {
      if (step === 0) {
        finish(true)
      } else if (step >= TOTAL_STEPS - 1) {
        finish(replay)
      } else {
        // skipping the clock also skips its follow-up question (nothing is saved for either)
        step++
        sub = 0
        draw()
      }
    }
  }

  openSheet()
  draw()

  // Guarantee cleanup and replay restore even if closed externally via Escape or backdrop click.
  if (typeof MutationObserver !== 'undefined') {
    sheetObserver = new MutationObserver(() => {
      if (sheet.hidden || sheet.classList.contains('out')) {
        cleanupSession(true)
      }
    })
    sheetObserver.observe(sheet, { attributes: true, attributeFilter: ['hidden', 'class'] })
  }
}

/** First visit: the landing page, then the intro. A returning user who never saw the landing skips it. */
export function maybeOpenOnboarding() {
  if (S.set.onboarded || S.set.quest === 'done') return
  // Mid-journey resume (Steps 3..9) is handled directly on the spine by resumeQuest().
  if (typeof S.set.quest === 'number' && S.set.quest >= 3) return
  if (!S.set.landed) return openLanding(() => openOnboarding())
  openOnboarding()
}

/** The old start check, kept for existing users: anyone with a plan already counts as onboarded. */
export function markOldUsersSeen() {
  const d = D()
  const hasAnything =
    !!d.startedAt ||
    d.items.some(i => i.status !== 'dropped') ||
    (S.set.plans && S.set.plans.length > 0) ||
    (S.set.day && S.set.day.length > 0)
  if (hasAnything && !S.set.onboarded) {
    S.set.landed = true
    S.set.quest = 'done'
    markSeen()
  }
}
