// The intro: 3 steps that explain doneby, then quick questions (what it's for, nearest city, wake-up
// tracking), then the guided first quest (quest.ts). Opens after the landing page on a first visit, and can
// be replayed from Settings -> Quick tour. Every answer can be skipped and changed later in Settings.
import { CITIES, guessCity } from '../../core/sun'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { D } from '../../core/plan'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { openLanding } from './landing'
import { PURPOSES, startQuest } from './quest'

interface TourStep {
  tag: string
  title: string
  art: string
  body: string
}

const STEPS: TourStep[] = [
  {
    tag: '01 · ONE QUESTION',
    title: 'What time will you be done?',
    art: '<div class="ob-clock dot">18:45</div><span class="ob-sub">done by · updates live</span>',
    body: 'done/by is built around one number at the top of the page. Every activity, rep, rest, or break you add updates your finish time immediately.',
  },
  {
    tag: '02 · THE PIXEL TREE',
    title: 'Shape your day with leaves',
    art: '<div class="ob-tree"><span class="ob-l sm">Breakfast · 15m</span><span class="ob-b">✂ 5m stretch</span><span class="ob-l lg">Reading · 3×25m</span></div>',
    body: 'Each task is a leaf on the tree, in four sizes. Drag to reorder, flick across the spine to flip sides, pull a corner to resize, or snip a leaf or break off with the scissors.',
  },
  {
    tag: '03 · EDIT, THEN PLAY',
    title: 'Build your plan, then live it',
    art: '<div class="ob-modes"><span class="ob-m">■ EDIT</span><span class="ob-arr">→</span><span class="ob-m live">■ PLAY</span></div>',
    body: 'Arrange your leaves in Edit mode, preview how the day plays out, then press Play to live it with a NOW timer and rest countdowns.',
  },
]

function markSeen() {
  if (!S.set.onboarded) {
    S.set.onboarded = true
    saveSet()
  }
}

const Q_STEPS = 4

export function openOnboarding() {
  let step = 0
  const total = STEPS.length + Q_STEPS,
    picked = new Set<string>(S.set.purposes || [])
  const finish = () => {
    markSeen()
    closeSheet()
    if (S.set.quest === undefined) startQuest()
  }
  const draw = () => {
    const q = step - STEPS.length,
      s = STEPS[step]
    let tag = '',
      title = '',
      art = '',
      body = '',
      opts = ''
    if (s) {
      tag = s.tag
      title = s.title
      art = '<div class="ob-art">' + s.art + '</div>'
      body = '<p class="ob-body">' + esc(s.body) + '</p>'
      opts = '<button class="p" id="obNext">Next</button>'
    } else if (q === 0) {
      tag = '04 · QUICK QUESTIONS'
      title = 'What are you using doneby for?'
      body = '<p class="ob-body">Pick any. We’ll suggest tasks to start with.</p>'
      art =
        '<div class="ob-chips" role="group" aria-label="Uses">' +
        PURPOSES.map(
          ([id, name]) =>
            '<button class="ob-chip" data-p="' +
            id +
            '" aria-pressed="' +
            picked.has(id) +
            '">' +
            name +
            '</button>',
        ).join('') +
        '</div>'
      opts = '<button class="p" id="obNext">Next</button>'
    } else if (q === 1) {
      const g = S.set.city || guessCity(Intl.DateTimeFormat().resolvedOptions().timeZone)?.id || ''
      tag = '05 · QUICK QUESTIONS'
      title = 'Where are you?'
      body =
        '<p class="ob-body">Pick the nearest city so sunrise and sunset sync directly to your timeline clock — ' +
        'showing daylight, golden dusk, and night hours across your schedule. Nothing leaves your device.</p>'
      art =
        '<select class="tin ob-city" id="obCity" aria-label="Nearest city"><option value="">Don’t show day and night</option>' +
        CITIES.map(
          c =>
            '<option value="' +
            c.id +
            '"' +
            (c.id === g ? ' selected' : '') +
            '>' +
            esc(c.name) +
            '</option>',
        ).join('') +
        '</select>'
      opts = '<button class="p" id="obNext">Next</button>'
    } else if (q === 2) {
      tag = '06 · QUICK QUESTIONS'
      title = 'When do you expect to go to bed?'
      body =
        '<p class="ob-body">Your bedtime is where the day ends. Below your last task the tree shows the free time ' +
        'left until then. You can change it any day, and in Settings.</p>'
      art =
        '<input class="tin ob-city" id="obBed" type="time" value="' +
        (S.set.bedtime || '23:00') +
        '" aria-label="Bedtime (24h)">'
      opts = '<button class="p" id="obNext">Next</button>'
    } else {
      tag = '07 · QUICK QUESTIONS'
      title = 'Track your wake-up time?'
      body =
        '<p class="ob-body">Optional, for people who track their sleep. It adds a wake-up point at the top of ' +
        'the tree and an average over the week. You can change this in Settings.</p>'
      opts =
        '<button class="p" id="obWakeY">Yes, track my wake-up</button>' +
        '<button id="obWakeN">No, just plan my day</button>'
    }
    box.innerHTML =
      '<div class="ob">' +
      '<div class="ob-top"><span class="ob-tag">' +
      esc(tag) +
      '</span><div class="ob-pips" aria-label="Step ' +
      (step + 1) +
      ' of ' +
      total +
      '">' +
      Array.from(
        { length: total },
        (_, i) => '<i class="' + (i === step ? 'on' : i < step ? 'dn' : '') + '"></i>',
      ).join('') +
      '</div></div>' +
      '<h4>' +
      esc(title) +
      '</h4>' +
      art +
      body +
      '<div class="opts">' +
      opts +
      '<div class="ob-foot">' +
      (step > 0 ? '<button id="obBack">Back</button>' : '<span></span>') +
      '<button id="obSkip">' +
      (s ? 'Skip intro' : 'Skip question') +
      '</button></div>' +
      '</div></div>'

    const keep = () => {
      if (q === 0) {
        S.set.purposes = [...picked]
        saveSet()
      }
      if (q === 2) {
        const v = ($('obBed') as HTMLInputElement).value
        if (v) S.set.bedtime = v
        saveSet()
        S.pendingRender = true
      }
      if (q === 1) {
        const v = ($('obCity') as HTMLSelectElement).value
        if (v) S.set.city = v
        else delete S.set.city
        saveSet()
        S.pendingRender = true
      }
    }
    const next = () => {
      if (step >= total - 1) return finish()
      step++
      draw()
    }
    box.querySelectorAll<HTMLButtonElement>('.ob-chip').forEach(
      b =>
        (b.onclick = () => {
          const id = b.dataset.p!
          if (picked.has(id)) picked.delete(id)
          else picked.add(id)
          b.setAttribute('aria-pressed', String(picked.has(id)))
        }),
    )
    if ($('obNext'))
      $('obNext').onclick = () => {
        keep()
        next()
      }
    if ($('obBack'))
      $('obBack').onclick = () => {
        step--
        draw()
      }
    // skipping the intro jumps to the questions; skipping a question moves on without saving it
    $('obSkip').onclick = () => {
      if (s) {
        step = STEPS.length
        draw()
      } else next()
    }
    const wake = (on: boolean) => {
      S.set.wake = on
      saveSet()
      S.pendingRender = true
      next()
    }
    if ($('obWakeY')) $('obWakeY').onclick = () => wake(true)
    if ($('obWakeN')) $('obWakeN').onclick = () => wake(false)
  }
  draw()
  openSheet()
}

/** First visit: the landing page, then the intro. A returning user who never saw the landing skips it. */
export function maybeOpenOnboarding() {
  if (S.set.onboarded) return
  if (!S.set.landed) return openLanding(openOnboarding)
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
