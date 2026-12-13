// Phase 8: Skippable 3-step first-time onboarding welcome tour.
// Only opens automatically on a brand-new empty workspace; always replayable from Settings -> Quick tour.
import { STARTER_GROUPS, expandGroupTemplates } from '../../core/plans'
import { D, mkFrom } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { advance } from '../spine/actions'
import { box, closeSheet, openSheet } from '../sheets/sheet'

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
    body: 'Leaves sit left and right of the trunk in three sizes. Drag to reorder, flick across the spine to flip sides, pull a corner to resize, or snip any break with the scissors.',
  },
  {
    tag: '03 · EDIT, THEN PLAY',
    title: 'Build your plan, then live it',
    art: '<div class="ob-modes"><span class="ob-m">■ EDIT</span><span class="ob-arr">→</span><span class="ob-m live">■ PLAY</span></div>',
    body: 'Arrange leaves, tree themes, and saved plans in Edit mode. Tap Wake up → Start now to enter Play mode with a focused NOW timer and automatic rest countdowns.',
  },
]

function markSeen() {
  if (!S.set.onboarded) {
    S.set.onboarded = true
    saveSet()
  }
}

export function openOnboarding() {
  let step = 0
  const draw = () => {
    const s = STEPS[step],
      last = step === STEPS.length - 1
    box.innerHTML =
      '<div class="ob">' +
      '<div class="ob-top"><span class="ob-tag">' +
      esc(s.tag) +
      '</span><div class="ob-pips" aria-label="Step ' +
      (step + 1) +
      ' of ' +
      STEPS.length +
      '">' +
      STEPS.map((_, i) => '<i class="' + (i === step ? 'on' : i < step ? 'dn' : '') + '"></i>').join('') +
      '</div></div>' +
      '<h4>' +
      esc(s.title) +
      '</h4>' +
      '<div class="ob-art">' +
      s.art +
      '</div>' +
      '<p class="ob-body">' +
      esc(s.body) +
      '</p>' +
      '<div class="opts">' +
      (last
        ? '<button class="p" id="obDrop">Drop Morning routine<small>Breakfast · Shower · Morning walk</small></button>' +
          '<button id="obEmpty">Start with an empty day</button>'
        : '<button class="p" id="obNext">Next</button>') +
      '<div class="ob-foot">' +
      (step > 0 ? '<button id="obBack">Back</button>' : '<span></span>') +
      '<button id="obSkip">Skip tour</button></div>' +
      '</div></div>'

    if ($('obNext'))
      $('obNext').onclick = () => {
        step++
        draw()
      }
    if ($('obBack'))
      $('obBack').onclick = () => {
        step--
        draw()
      }
    if ($('obSkip'))
      $('obSkip').onclick = () => {
        markSeen()
        closeSheet()
      }
    if ($('obEmpty'))
      $('obEmpty').onclick = () => {
        markSeen()
        closeSheet()
      }
    if ($('obDrop'))
      $('obDrop').onclick = () => {
        markSeen()
        const d = D(),
          used = new Set(d.items.map(i => i.id)),
          tpls = expandGroupTemplates(STARTER_GROUPS[0])
        d.items.push(...tpls.map(t => mkFrom(t, used)))
        S.justDone.add('')
        advance()
        save()
        S.pendingRender = true
        closeSheet()
      }
  }
  draw()
  openSheet()
}

/** Open the welcome tour automatically only for a genuinely fresh, empty workspace. */
export function maybeOpenOnboarding() {
  if (S.set.onboarded) return
  const d = D()
  const hasAnything =
    !!d.startedAt ||
    d.items.some(i => i.status !== 'dropped') ||
    (S.set.plans && S.set.plans.length > 0) ||
    (S.set.day && S.set.day.length > 0)
  if (hasAnything) {
    markSeen()
    return
  }
  openOnboarding()
}
