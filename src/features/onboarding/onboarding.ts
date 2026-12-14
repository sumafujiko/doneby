// Mascot-led onboarding core: JRPG/Balatro-inspired dialogue guide, skippable preferences
// (purposes, time zone / nearest city, interactive 24h wake/bed clock, optional fixed commitments),
// and safe non-mutating Replay Sandbox support ({ replay: true }).
import { D, keepChrono, tomorrowDate, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { loadDay, save, saveSet, writeDay } from '../../core/store'
import { CITIES, cityById, guessCity } from '../../core/sun'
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

const COMMITMENT_PRESETS: readonly Omit<FixedCommitmentDraft, 'id'>[] = [
  { title: 'Work', time: '09:00', minutes: 480 },
  { title: 'Class', time: '10:00', minutes: 90 },
  { title: 'Meeting', time: '14:00', minutes: 60 },
  { title: 'Dinner', time: '19:00', minutes: 60 },
]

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
    ic: '◆',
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

export function openOnboarding(opts?: { replay?: boolean }) {
  const replay = !!opts?.replay
  if (replay) enterOnboardingReplay()

  const browserTz = detectTimeZone()
  let step = 0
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
  const commitments: FixedCommitmentDraft[] = []

  const disposeStepWidgets = () => {
    dialogue?.dispose()
    dialogue = null
    clockHandle?.dispose()
    clockHandle = null
  }

  const cleanupSession = (restoreReplay: boolean) => {
    if (closed) return
    closed = true
    disposeStepWidgets()
    hideSpotlight()
    sheetObserver?.disconnect()
    sheetObserver = null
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

  const draw = () => {
    disposeStepWidgets()

    let tag = ''
    let title = ''
    let mood: MascotMood = 'talk'
    let line = ''
    let bodyHtml = ''
    let primaryLabel = 'Next →'
    let skipLabel = 'Skip step'

    if (step === 0) {
      tag = '01 · WELCOME'
      title = 'Get your day done.'
      mood = 'cheer'
      line =
        'Hey! I am your done/by timepiece guide. Give me 30 seconds of basics so your pixel tree fits your real day — or skip any step.'
      bodyHtml =
        '<div class="ob-pillars">' +
        '<div class="ob-pil"><b>01</b><span>One live finish time</span><small>Every leaf, rep &amp; break updates done by</small></div>' +
        '<div class="ob-pil"><b>02</b><span>Pixel tree spine</span><small>Shape leaves, snip breaks, group routines</small></div>' +
        '<div class="ob-pil"><b>03</b><span>Play first</span><small>Open directly at NOW with one-tap timers</small></div>' +
        '</div>'
      primaryLabel = 'Set up my day →'
      skipLabel = replay ? 'Exit replay' : 'Skip setup'
    } else if (step === 1) {
      tag = '02 · FOCUS'
      title = 'What are you using done/by for?'
      mood = 'talk'
      line = 'Pick whatever fits your days — totally optional. I will use it to suggest starter leaves.'
      bodyHtml =
        '<div class="ob-chips" role="group" aria-label="Uses">' +
        PURPOSES.map(
          ([id, name]) =>
            '<button type="button" class="ob-chip" data-p="' +
            esc(id) +
            '" aria-pressed="' +
            String(pickedPurposes.has(id)) +
            '">' +
            esc(name) +
            '</button>',
        ).join('') +
        '</div>'
    } else if (step === 2) {
      tag = '03 · DAYLIGHT & TIME ZONE'
      title = 'Sync sunrise and sunset'
      mood = 'talk'
      line =
        'Pick your nearest city so dawn, daylight, dusk, and night paint right onto your timeline clock — 100% offline, zero location permission.'
      bodyHtml =
        '<div class="ob-tzBox">' +
        (chosenTz
          ? '<div class="ob-tzPill"><span>Detected time zone</span><b>' + esc(chosenTz) + '</b></div>'
          : '') +
        '<label class="ob-fldLab" for="obCity">Nearest city</label>' +
        '<select class="tin ob-city" id="obCity" aria-label="Nearest city">' +
        '<option value="">No city (use gentle default sky)</option>' +
        CITIES.map(
          c =>
            '<option value="' +
            esc(c.id) +
            '"' +
            (c.id === chosenCity ? ' selected' : '') +
            '>' +
            esc(c.name) +
            ' (' +
            esc(c.tz.split('/').pop()!.replace(/_/g, ' ')) +
            ')</option>',
        ).join('') +
        '</select>' +
        '</div>'
    } else if (step === 3) {
      tag = '04 · WAKE & BED CLOCK'
      title = 'Dial your awake window'
      mood = 'talk'
      line =
        'Drag the sun and moon around the 24-hour ring — or type exact times below. That frames your Day scale and bedtime marker.'
      bodyHtml =
        '<div id="obClockHost"></div>' +
        '<button type="button" class="ob-toggle" id="obWakeTrack" aria-pressed="' +
        String(trackWake) +
        '"><span>Track wake-up time at the top of my tree</span><i></i></button>'
    } else {
      tag = '05 · FIXED COMMITMENTS'
      title = 'Any fixed blocks today?'
      mood = 'talk'
      line =
        'Optional: pin fixed blocks like work, class, or a meeting to their clock time. Everything else flows around them automatically.'
      bodyHtml =
        '<div class="ob-commit">' +
        '<div class="ob-cPresets" role="group" aria-label="Quick fixed commitments">' +
        COMMITMENT_PRESETS.map(
          (p, i) =>
            '<button type="button" class="ob-cPre" data-cp="' +
            i +
            '">+ ' +
            esc(p.title) +
            ' <small>' +
            esc(p.time) +
            ' · ' +
            esc(fmtMins(p.minutes)) +
            '</small></button>',
        ).join('') +
        '</div>' +
        '<div class="ob-cForm">' +
        '<input class="tin" id="obCTitle" type="text" placeholder="Custom block (e.g. Studio)" aria-label="Commitment title">' +
        '<input class="tin" id="obCTime" type="time" value="11:00" aria-label="Start time">' +
        '<input class="tin" id="obCMin" type="number" min="5" max="720" step="5" value="60" aria-label="Duration in minutes">' +
        '<button type="button" class="ob-cAdd" id="obCAdd">+ Pin</button>' +
        '</div>' +
        '<ul class="ob-cList" id="obCList"></ul>' +
        '<button type="button" class="ob-toggle" id="obMirrorTom" aria-pressed="' +
        String(mirrorTomorrow) +
        '"><span>Also pin these blocks to tomorrow</span><i></i></button>' +
        '</div>'
      primaryLabel = replay ? 'Continue tour →' : 'Continue to tree →'
      skipLabel = replay ? 'Exit replay' : 'Skip & finish'
    }

    box.innerHTML =
      '<div class="ob">' +
      '<div class="ob-top">' +
      '<span class="ob-tag">' +
      esc(tag) +
      '</span>' +
      '<div class="ob-pips" aria-label="Step ' +
      (step + 1) +
      ' of ' +
      TOTAL_STEPS +
      '">' +
      Array.from(
        { length: TOTAL_STEPS },
        (_, i) => '<i class="' + (i === step ? 'on' : i < step ? 'dn' : '') + '"></i>',
      ).join('') +
      '</div>' +
      '</div>' +
      '<div id="obMascotHost"></div>' +
      '<h4>' +
      esc(title) +
      '</h4>' +
      bodyHtml +
      '<div class="opts">' +
      '<button type="button" class="p" id="obNext">' +
      esc(primaryLabel) +
      '</button>' +
      '<div class="ob-foot">' +
      (step > 0 ? '<button type="button" id="obBack">← Back</button>' : '<span></span>') +
      '<div class="ob-footR">' +
      (replay && step > 0 && step < TOTAL_STEPS - 1
        ? '<button type="button" id="obExitReplay">Exit replay</button>'
        : '') +
      '<button type="button" id="obSkip">' +
      esc(skipLabel) +
      '</button>' +
      '</div>' +
      '</div>' +
      '</div>' +
      '</div>'

    dialogue = mountMascotDialogue($<HTMLElement>('obMascotHost'), {
      speaker: 'done/by // guide',
      badge: replay ? 'REPLAY SANDBOX · nothing saved' : undefined,
      mood,
      text: line,
    })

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
      const citySel = $<HTMLSelectElement>('obCity')
      citySel.onchange = () => {
        chosenCity = citySel.value
        const c = cityById(chosenCity)
        if (c) {
          chosenTz = c.tz
          dialogue?.say(`Synced solar curve to ${c.name}. Ready when you are!`, 'cheer')
        } else {
          dialogue?.say('No problem — I will use a gentle default sky curve.', 'shrug')
        }
      }
    }

    if (step === 3) {
      clockHandle = mountWakeBedClock($<HTMLElement>('obClockHost'), {
        wakeTime,
        bedTime,
        city: cityById(chosenCity) ?? null,
        onChange(w, b) {
          wakeTime = w
          bedTime = b
        },
      })
      const wakeBtn = $<HTMLButtonElement>('obWakeTrack')
      wakeBtn.onclick = () => {
        trackWake = !trackWake
        wakeBtn.setAttribute('aria-pressed', String(trackWake))
      }
    }

    if (step === 4) {
      const listEl = $<HTMLUListElement>('obCList')
      const renderCommitments = () => {
        if (!commitments.length) {
          listEl.innerHTML = '<li class="ob-cEmpty">No fixed blocks pinned yet — totally optional.</li>'
          return
        }
        listEl.innerHTML = commitments
          .map(
            c =>
              '<li class="ob-cItem"><b>' +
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
      }
      renderCommitments()

      box.querySelectorAll<HTMLButtonElement>('.ob-cPre').forEach(btn => {
        btn.onclick = () => {
          const preset = COMMITMENT_PRESETS[Number(btn.dataset.cp)]
          if (!preset) return
          commitments.push({ id: uid(), ...preset })
          renderCommitments()
          dialogue?.say(`Pinned ${preset.title} at ${preset.time}.`, 'cheer')
        }
      })

      $<HTMLButtonElement>('obCAdd').onclick = () => {
        const titleIn = $<HTMLInputElement>('obCTitle')
        const timeIn = $<HTMLInputElement>('obCTime')
        const minIn = $<HTMLInputElement>('obCMin')
        const t = titleIn.value.trim()
        const tm = timeIn.value || '11:00'
        const m = Math.max(5, Math.min(720, Math.round(Number(minIn.value) || 60)))
        if (!t) {
          titleIn.focus()
          dialogue?.say('Give your block a quick name first!', 'shrug')
          return
        }
        commitments.push({ id: uid(), title: t, time: tm, minutes: m })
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
      } else if (step === 3) {
        if (wakeTime) S.set.wakeTime = wakeTime
        if (bedTime) S.set.bedtime = bedTime
        S.set.wake = trackWake
        saveSet()
        S.pendingRender = true
      } else if (step === 4) {
        commitCommitments()
      }
    }

    const advance = () => {
      if (step >= TOTAL_STEPS - 1) return finish()
      step++
      draw()
    }

    $<HTMLButtonElement>('obNext').onclick = () => {
      persistStep()
      advance()
    }

    const backBtn = document.getElementById('obBack') as HTMLButtonElement | null
    if (backBtn) {
      backBtn.onclick = () => {
        step--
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
        advance()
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
