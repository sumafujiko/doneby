// Phase 6: Mascot-led 9-step First-Use Journey runner with dimmed spotlight, first setup activity,
// in-memory simulated onboarding timer (never persisted to dp-timer), and Decision #8 Play-Mode finish.
import {
  JOURNEY_STEPS,
  JOURNEY_STEP_COUNT,
  REPLAY_HINT,
  SETUP_MINUTES,
  SETUP_TITLE,
  canAdvanceJourneyStep,
  createSimTimer,
  findSetupActivity,
  finishJourney,
  hasPlayablePlan,
  isJourneyDone,
  journeyStepByIndex,
  makeSetupActivity,
  normalizeQuestStep,
  simTimerProgress,
  simTimerRemaining,
  skipJourney,
  type JourneyContext,
  type JourneyStepId,
  type SimTimer,
} from '../../core/onboarding'
import {
  LIVE_DATE,
  isPlay,
  isViewingToday,
  isViewingTomorrow,
  keepChrono,
  liveDay,
  project,
  tid,
  tomorrowDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { loadDay, save, saveSet, writeTimer } from '../../core/store'
import { hm, pad } from '../../core/time'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { pop, unlockAudio } from '../../fx/sound'
import { render } from '../render'
import { openShell } from '../spine/create'
import { setMode } from '../spine/mode'
import { goToToday, goToTomorrow } from '../spine/scale'
import { popXP } from '../xp/xp'
import { mountMascotDialogue, type MascotDialogueHandle, type MascotMood } from './mascot'
import { enterOnboardingReplay, exitOnboardingReplay, isOnboardingReplay } from './replay'
import { hideSpotlight, showSpotlight } from './spotlight'

/** What doneby can be used for. Saved as Settings.purposes; used for suggestions. */
export const PURPOSES = [
  ['gym', 'Gym'],
  ['running', 'Running'],
  ['reading', 'Reading'],
  ['work', 'Work'],
  ['study', 'Study'],
  ['morning', 'Morning routine'],
  ['hobbies', 'Hobbies'],
  ['chores', 'Chores'],
] as const

export type QuestSignal =
  | 'create'
  | 'edit'
  | 'resize'
  | 'turn'
  | 'move'
  | 'snip'
  | 'list'
  | 'listEdit'
  | 'preview'
  | 'play'
  | 'tomorrow'
  | 'today'

let dockEl: HTMLElement | null = null
let dialogue: MascotDialogueHandle | null = null
let bannerCleanup: (() => void) | null = null
let pollTimer = 0
let activeStep = 0 // 0 = inactive; 3..9 = live spine journey steps
let simTimer: SimTimer | null = null
let editedLeaf = false
let viewedFinish = false
let emptyAddInterceptBound = false
let lastSpotKey = ''
let lastSpotEl: HTMLElement | null = null

function fmtClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000))
  return pad(Math.floor(sec / 60)) + ':' + pad(sec % 60)
}

function hasRealItems(items: readonly Item[]): boolean {
  return items.some(i => i.status !== 'dropped' && !i.draft)
}

function getTomorrowItems(): readonly Item[] {
  const tmr = tomorrowDate()
  const td = S.days.get(tmr) || loadDay(tmr)
  return td ? td.items : []
}

function currentContext(): JourneyContext {
  return {
    landed: true,
    preferencesDone: true,
    todayItems: liveDay().items,
    tomorrowItems: getTomorrowItems(),
    editedLeaf,
    viewedFinish,
    viewingTomorrow: isViewingTomorrow(),
    viewingToday: isViewingToday(),
  }
}

/** True while Steps 3..9 of the onboarding journey are actively running. */
export function isQuestActive(): boolean {
  return activeStep >= 3 && activeStep <= JOURNEY_STEP_COUNT
}

/** True during Step 3 (`create-setup`), when the real `+` creation flow highlights the setup activity. */
export function isCreatingSetupStep(): boolean {
  return activeStep === 3
}

/** Return the active in-memory simulated onboarding timer and its setup item, or null. */
export function getSimTimerState(): { timer: SimTimer; item: Item } | null {
  if (!simTimer || !isQuestActive()) return null
  const def = journeyStepByIndex(activeStep)
  if (!def.simTimerActive) return null
  const it = findSetupActivity(liveDay().items)
  if (!it || it.status !== 'todo') return null
  return { timer: simTimer, item: it }
}

/** Live 1-second tick for the in-memory simulated onboarding timer (never writes to dp-timer). */
export function tickSimTimer(): void {
  const st = getSimTimerState()
  if (!st) return
  const now = Date.now()
  const rem = simTimerRemaining(st.timer, now)
  const pct = (simTimerProgress(st.timer, now) * 100).toFixed(1) + '%'
  const txt = fmtClock(rem)

  const simClock = document.getElementById('simClock')
  if (simClock) simClock.textContent = txt
  const simBar = document.getElementById('simBar')
  if (simBar) simBar.style.width = pct

  const qClock = document.getElementById('qSimClock')
  if (qClock) qClock.textContent = txt
}

function ensureSimTimerRunning() {
  const setup = findSetupActivity(liveDay().items)
  if (!setup || setup.status !== 'todo') {
    simTimer = null
    return
  }
  if (!simTimer || simTimer.itemId !== setup.id) {
    simTimer = createSimTimer(setup.id, setup.m || SETUP_MINUTES, Date.now())
  }
}

/**
 * Create the real first setup activity ("Set up done/by") through the real `+` UI (replacing `draftId`
 * in-place when chosen from the draft picker bubble, or inserting at the top of today's plan),
 * start the in-memory simulated onboarding timer, and advance Step 3 -> Step 4.
 */
export function createSetupActivityFromUI(draftId?: string): Item {
  if (!isViewingToday()) goToToday()
  const d = liveDay()
  const existing = findSetupActivity(d.items)
  if (existing && existing.status !== 'dropped') {
    if (draftId) {
      const di = d.items.findIndex(i => i.id === draftId && i.draft)
      if (di >= 0) d.items.splice(di, 1)
    }
    ensureSimTimerRunning()
    save()
    S.rowCache.clear()
    render()
    if (activeStep === 3) advanceStep()
    return existing
  }

  const used = new Set(d.items.map(i => i.id))
  const item = makeSetupActivity(used)

  if (draftId) {
    const idx = d.items.findIndex(i => i.id === draftId)
    if (idx >= 0) {
      const draft = d.items[idx]
      if (draft.side) item.side = draft.side
      d.items[idx] = item
    } else {
      d.items.unshift(item)
    }
  } else {
    d.items.unshift(item)
  }

  simTimer = createSimTimer(item.id, item.m, Date.now())
  save()
  S.rowCache.clear()
  render()

  if (activeStep === 3) {
    advanceStep()
  }
  return item
}

function bindEmptyAddIntercept() {
  if (emptyAddInterceptBound) return
  emptyAddInterceptBound = true
  document.addEventListener(
    'click',
    e => {
      if (!isCreatingSetupStep() || !isViewingToday()) return
      const btn = (e.target as HTMLElement | null)?.closest?.('#emptyAdd')
      if (!btn) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (isPlay()) setMode('edit')
      openShell()
    },
    true,
  )
}

function hasBlockingModal(): boolean {
  const sheet = document.getElementById('sheet')
  if (sheet && !sheet.hidden && !sheet.classList.contains('out')) return true
  if (document.querySelector('.tpop')) return true
  if (document.querySelector('.bub')) return true
  return false
}

function pickSpotlightTarget(stepId: JourneyStepId): { el: HTMLElement | null; label?: string } {
  const visible = (sel: string): HTMLElement | null => {
    const el = document.querySelector<HTMLElement>(sel)
    if (!el || !el.isConnected) return null
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 ? el : null
  }

  switch (stepId) {
    case 'create-setup':
      return {
        el: visible('#emptyAdd') || visible('#addBtn') || visible('.row .ins'),
        label: 'TAP + TO CREATE',
      }
    case 'guided-edit':
      return {
        el: visible('#list > .row:not(.draft) > .it'),
        label: 'EDIT LEAF',
      }
    case 'build-today':
      return {
        el: visible('.row .ins') || visible('#addBtn') || visible('#emptyAdd'),
        label: 'ADD ACTIVITY',
      }
    case 'show-finish':
      return {
        el: visible('#fin'),
        label: 'DONE BY',
      }
    case 'to-tomorrow':
      return {
        el: visible('#nextDaySeam'),
        label: 'SCROLL OR TAP',
      }
    case 'add-tomorrow':
      return {
        el: visible('#emptyAdd') || visible('#addBtn') || visible('.row .ins'),
        label: 'PLAN TOMORROW',
      }
    case 'finish-play':
      if (!isViewingToday()) {
        return {
          el: visible('#prevDaySeam') || visible('#backTodayTop') || visible('#backTodayBtn'),
          label: 'BACK TO TODAY',
        }
      }
      return {
        el: visible('#modeSw [data-m="play"]') || visible('#now'),
        label: 'READY TO PLAY',
      }
    default:
      return { el: null }
  }
}

function syncSpotlight(forceScroll = false) {
  if (!isQuestActive()) {
    lastSpotKey = ''
    hideSpotlight()
    return
  }
  if (hasBlockingModal()) {
    lastSpotKey = ''
    hideSpotlight()
    return
  }
  const def = journeyStepByIndex(activeStep)
  const { el, label } = pickSpotlightTarget(def.id)
  if (!el) {
    lastSpotKey = ''
    hideSpotlight()
    return
  }
  const key = `${def.id}|${el.id || el.className}|${label || ''}`
  const placeDockAwayFromTarget = () => {
    if (!dockEl) return
    const tr = el.getBoundingClientRect()
    const dr = dockEl.getBoundingClientRect()
    const vh = window.innerHeight
    const dh = dockEl.offsetHeight || 220
    const bottomDockTop = vh - 72 - dh
    // If the spotlighted target overlaps the bottom dock (e.g. empty day + on 390px phone),
    // flip the dock up near the header so the whole target stays clear and tappable.
    const hitsX = tr.right > dr.left && tr.left < dr.right
    const hitsBottom = hitsX && tr.bottom + 12 > bottomDockTop && tr.top < vh - 72
    const hitsTop = hitsX && tr.top - 12 < 68 + dh
    const wantTop = hitsBottom && (!hitsTop || tr.top > vh - tr.bottom)
    dockEl.classList.toggle('q-top', wantTop)
  }
  // a re-render can replace the target (same id, new element): point the spotlight at the new one
  if (key === lastSpotKey && el === lastSpotEl && !forceScroll) {
    placeDockAwayFromTarget()
    return
  }
  lastSpotKey = key
  lastSpotEl = el
  showSpotlight(el, {
    pad: 8,
    label,
    scroll: forceScroll,
  })
  placeDockAwayFromTarget()
  if (!S.RM && forceScroll) setTimeout(placeDockAwayFromTarget, 280)
}

function levelPop(stepNum: number, line: string) {
  if (!dockEl) return
  const p = document.createElement('div')
  p.className = 'q-lv'
  p.setAttribute('role', 'status')
  p.innerHTML = '<b>STEP ' + stepNum + ' ✓</b><span>' + esc(line) + '</span>'
  dockEl.appendChild(p)
  if (!S.RM) pop()
  setTimeout(() => p.remove(), 1700)
}

function clearDock() {
  if (bannerCleanup) {
    const fn = bannerCleanup
    bannerCleanup = null
    fn()
  }
  dialogue?.dispose()
  dialogue = null
  if (dockEl) {
    dockEl.remove()
    dockEl = null
  }
}

function showBanner(opts: {
  tag: string
  mood: MascotMood
  text: string
  actionLabel?: string
  /** What the button does besides closing the note. */
  onAction?: () => void
  autoHideMs?: number
}) {
  clearDock()
  const b = document.createElement('aside')
  b.id = 'quest'
  b.className = 'q-farewell'
  b.setAttribute('aria-live', 'polite')
  b.innerHTML =
    '<p class="q-tag">' +
    esc(opts.tag) +
    '</p>' +
    '<div class="q-mascot" id="qMascotHost"></div>' +
    '<div class="q-b"><button type="button" class="q-go" id="qClose">' +
    esc(opts.actionLabel || 'Got it') +
    '</button></div>'
  document.body.appendChild(b)
  dockEl = b

  dialogue = mountMascotDialogue(b.querySelector<HTMLElement>('#qMascotHost')!, {
    speaker: 'done/by // guide',
    mood: opts.mood,
    text: opts.text,
  })

  const close = () => {
    if (dockEl === b) clearDock()
  }
  const onOutside = (e: PointerEvent) => {
    const target = e.target as Node | null
    if (target && b.contains(target)) return
    close()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close()
  }
  let hideTimer = 0
  const armTimer = window.setTimeout(() => {
    if (dockEl !== b) return
    document.addEventListener('pointerdown', onOutside, true)
    document.addEventListener('keydown', onKey, true)
  }, 0)
  if (opts.autoHideMs) {
    hideTimer = window.setTimeout(close, opts.autoHideMs)
  }
  bannerCleanup = () => {
    clearTimeout(armTimer)
    if (hideTimer) clearTimeout(hideTimer)
    document.removeEventListener('pointerdown', onOutside, true)
    document.removeEventListener('keydown', onKey, true)
  }
  b.querySelector<HTMLButtonElement>('#qClose')!.onclick = () => {
    close()
    opts.onAction?.()
  }
}

function stopRunner() {
  clearInterval(pollTimer)
  pollTimer = 0
  activeStep = 0
  simTimer = null
  lastSpotKey = ''
  hideSpotlight()
}

/** Complete Step 9: mark setup activity done, enter Play Mode on today, and auto-start first real task per Decision #8. */
function completeOnboardingJourney() {
  const replaying = isOnboardingReplay()
  stopRunner()

  if (replaying) {
    exitOnboardingReplay()
    showBanner({
      tag: 'REPLAY COMPLETE',
      mood: 'cheer',
      text: 'Replay finished! Your live plans and settings were not modified.',
      actionLabel: 'Back to my day',
      autoHideMs: 4200,
    })
    return
  }

  if (!isViewingToday()) goToToday()
  const now = Date.now()
  const today = liveDay()
  const outcome = finishJourney(today.items, now)

  S.set.onboarded = true
  S.set.quest = outcome.nextQuest
  saveSet()

  // with nothing left to do, Play would open on "Done for today": stay in Edit, where the next task is added
  today.mode = outcome.nextTask ? 'play' : 'edit'
  if (outcome.nextTask) {
    today.startedAt = today.startedAt || now
    today.plannedEnd = today.plannedEnd || project().end
    outcome.nextTask.startAt = outcome.nextTask.startAt || now
    if (outcome.autoStartTimer) {
      unlockAudio()
      S.timer = { date: LIVE_DATE, id: tid(outcome.nextTask), acc: 0, run: now, rang: false }
      writeTimer()
    }
  }
  keepChrono()
  save()
  S.rowCache.clear()
  render()

  if (!S.RM) {
    pop()
    popXP(15, false)
  }

  const nr = document.getElementById('nowRoot')
  nr?.scrollIntoView({ block: 'center', behavior: S.RM ? 'auto' : 'smooth' })

  const nextMsg = outcome.nextTask
    ? outcome.autoStartTimer
      ? `Setup complete! "${outcome.nextTask.t}" is running now in Play Mode.`
      : `Setup complete! "${outcome.nextTask.t}" is queued and ready in Play Mode.`
    : 'Setup complete! Now add your first real task. When your plan is ready, press Play mode.'

  showBanner({
    tag: 'ONBOARDING COMPLETE · 9/9',
    mood: 'cheer',
    text: nextMsg,
    actionLabel: outcome.nextTask ? 'Let’s go' : '+ Add a task',
    onAction: outcome.nextTask ? undefined : () => openShell(),
    autoHideMs: outcome.nextTask ? 5200 : 12000,
  })
}

/** Skip onboarding from any step: mark unfinished setup activity dropped, stop sim timer, and show replay hint. */
export function skipOnboardingJourney() {
  const replaying = isOnboardingReplay()
  stopRunner()

  if (replaying) {
    exitOnboardingReplay()
    showBanner({
      tag: 'REPLAY EXITED',
      mood: 'shrug',
      text: 'Exited replay sandbox — your real plans and settings stayed untouched.',
      actionLabel: 'Close',
      autoHideMs: 4000,
    })
    return
  }

  if (!isViewingToday()) goToToday()
  const today = liveDay()
  const outcome = skipJourney(today.items, Date.now())

  S.set.onboarded = outcome.onboarded
  S.set.quest = outcome.nextQuest
  save()
  saveSet()
  S.rowCache.clear()
  render()

  showBanner({
    tag: 'ONBOARDING SKIPPED',
    mood: 'shrug',
    text: outcome.replayHint || REPLAY_HINT,
    actionLabel: 'Got it',
    autoHideMs: 4000,
  })
}

function setStep(stepNum: number) {
  const clamped = Math.min(JOURNEY_STEP_COUNT, Math.max(3, Math.floor(stepNum)))
  activeStep = clamped
  if (!isOnboardingReplay()) {
    S.set.quest = clamped
    saveSet()
  }

  const def = journeyStepByIndex(clamped)
  if (def.simTimerActive) ensureSimTimerRunning()
  else if (clamped === 9) simTimer = null

  // Keep spine mode and day aligned to the step
  if (
    def.id === 'create-setup' ||
    def.id === 'guided-edit' ||
    def.id === 'build-today' ||
    def.id === 'show-finish'
  ) {
    if (!isViewingToday()) goToToday()
    if (isPlay()) setMode('edit')
  } else if (def.id === 'add-tomorrow' && !isViewingTomorrow()) {
    goToTomorrow()
  }

  render()
  drawDock()
  if (dockEl) {
    if (def.id === 'build-today') {
      dockEl.dataset.hadTodayOnEnter = hasPlayablePlan(liveDay().items) ? '1' : ''
    }
    if (def.id === 'add-tomorrow') {
      dockEl.dataset.hadTomorrowOnEnter = hasRealItems(getTomorrowItems()) ? '1' : ''
    }
  }
  lastSpotKey = ''
  setTimeout(() => syncSpotlight(true), 60)
}

function advanceStep() {
  const was = activeStep
  if (was >= JOURNEY_STEP_COUNT) {
    completeOnboardingJourney()
    return
  }
  const cheerMap: Record<number, string> = {
    3: 'First leaf planted! Timer is rolling.',
    4: 'You’ve got the feel for shaping leaves.',
    5: 'Today’s tree is taking shape!',
    6: 'One live number — no guesswork.',
    7: 'Welcome to tomorrow on the same spine.',
    8: 'Future-you will thank you!',
  }
  setStep(was + 1)
  if (cheerMap[was]) levelPop(was, cheerMap[was])
}

function stepMeta(stepId: JourneyStepId): {
  mood: MascotMood
  line: string
  actions: [string, () => void][]
} {
  const ctx = currentContext()
  const hasToday = hasPlayablePlan(liveDay().items)
  const hasTomorrow = hasRealItems(ctx.tomorrowItems || [])

  switch (stepId) {
    case 'create-setup':
      return {
        mood: 'talk',
        line: `Tap the glowing + button to add your first real leaf ("${SETUP_TITLE}", ${SETUP_MINUTES}m) — setting up counts as part of your day!`,
        actions: [['+ Create setup leaf', () => createSetupActivityFromUI()]],
      }
    case 'guided-edit':
      return {
        mood: 'talk',
        line: 'Your simulated setup timer is ticking! Try editing a leaf — tap its title, drag, flip across the spine, resize a corner, or snip a break.',
        actions: [
          [
            'Got it →',
            () => {
              editedLeaf = true
              advanceStep()
            },
          ],
        ],
      }
    case 'build-today':
      return hasToday
        ? {
            mood: 'cheer',
            line: 'Nice — you already have real activities on today’s tree! Add another with + or continue when ready.',
            actions: [['Continue →', () => advanceStep()]],
          }
        : {
            mood: 'talk',
            line: 'Add at least one real activity you want done today. Tap + to drop a leaf onto your tree.',
            actions: [
              [
                '+ Add leaf',
                () => {
                  if (isPlay()) setMode('edit')
                  openShell()
                },
              ],
            ],
          }
    case 'show-finish': {
      const endStr = hm(project().end)
      return {
        mood: 'cheer',
        line: `Look up top: done by ${endStr}. Every leaf, rep, and break updates that number live — and shows your evening margin until bedtime.`,
        actions: [
          [
            'Next: Tomorrow →',
            () => {
              viewedFinish = true
              advanceStep()
            },
          ],
        ],
      }
    }
    case 'to-tomorrow':
      return {
        mood: 'talk',
        line: 'Tomorrow is one step below today. Press the button, or go to the bottom of today and pull down.',
        actions: [['↓ Go to tomorrow', () => goToTomorrow()]],
      }
    case 'add-tomorrow':
      return hasTomorrow
        ? {
            mood: 'cheer',
            line: 'Tomorrow already has an activity waiting! Add another leaf if you like, or head back to today.',
            actions: [['Next: Back to today →', () => advanceStep()]],
          }
        : {
            mood: 'talk',
            line: 'Plant at least one activity for tomorrow so morning-you opens straight into a ready plan.',
            actions: [
              [
                '+ Add for tomorrow',
                () => {
                  if (!isViewingTomorrow()) goToTomorrow()
                  openShell()
                },
              ],
            ],
          }
    case 'finish-play':
      if (!isViewingToday()) {
        return {
          mood: 'cheer',
          line: 'Awesome! Jump back up to today so we can mark setup done and launch Play Mode.',
          actions: [
            [
              '↑ Back to today & Play',
              () => {
                goToToday()
                completeOnboardingJourney()
              },
            ],
          ],
        }
      }
      return {
        mood: 'cheer',
        line: isOnboardingReplay()
          ? 'That’s the full loop! Press Finish replay to restore your real workspace untouched.'
          : 'Back on today! Press Play to mark setup done and start your day for real.',
        actions: [
          [isOnboardingReplay() ? 'Finish replay ✓' : '▶ Finish & Play', () => completeOnboardingJourney()],
        ],
      }
    default:
      return {
        mood: 'talk',
        line: journeyStepByIndex(activeStep).mascotLine,
        actions: [['Continue →', () => advanceStep()]],
      }
  }
}

function drawDock() {
  if (!isQuestActive()) return
  const def = journeyStepByIndex(activeStep)
  const meta = stepMeta(def.id)
  const replaying = isOnboardingReplay()
  const sim = getSimTimerState()

  dialogue?.dispose()
  dialogue = null

  if (!dockEl) {
    dockEl = document.createElement('aside')
    dockEl.id = 'quest'
    dockEl.setAttribute('aria-live', 'polite')
    document.body.appendChild(dockEl)
  } else {
    dockEl.classList.remove('q-farewell')
  }

  dockEl.innerHTML =
    '<div class="q-head">' +
    '<p class="q-tag">step ' +
    def.index +
    ' / ' +
    JOURNEY_STEP_COUNT +
    ' · ' +
    esc(def.title) +
    '</p>' +
    (sim
      ? '<span class="q-simPill" title="Simulated onboarding timer (in-memory only)">⏱ <b id="qSimClock">' +
        esc(fmtClock(simTimerRemaining(sim.timer, Date.now()))) +
        '</b></span>'
      : '') +
    '</div>' +
    '<div class="q-bar" aria-hidden="true">' +
    JOURNEY_STEPS.map(
      s => '<i class="' + (s.index < def.index ? 'dn' : s.index === def.index ? 'on' : '') + '"></i>',
    ).join('') +
    '</div>' +
    '<div class="q-mascot" id="qMascotHost"></div>' +
    '<div class="q-b">' +
    meta.actions
      .map(
        (a, i) =>
          '<button type="button" class="' +
          (i === 0 ? 'q-go' : '') +
          '" data-qa="' +
          i +
          '">' +
          esc(a[0]) +
          '</button>',
      )
      .join('') +
    (def.index < JOURNEY_STEP_COUNT ? '<button type="button" id="qSkipStep">skip step</button>' : '') +
    '<button type="button" id="qEnd">' +
    (replaying ? 'exit replay' : 'skip onboarding') +
    '</button>' +
    '</div>'

  dialogue = mountMascotDialogue(dockEl.querySelector<HTMLElement>('#qMascotHost')!, {
    speaker: 'done/by // guide',
    badge: replaying ? 'REPLAY SANDBOX' : undefined,
    mood: meta.mood,
    text: meta.line,
  })

  dockEl.querySelectorAll<HTMLButtonElement>('[data-qa]').forEach(btn => {
    btn.onclick = () => meta.actions[Number(btn.dataset.qa)]?.[1]()
  })
  const skBtn = dockEl.querySelector<HTMLButtonElement>('#qSkipStep')
  if (skBtn) skBtn.onclick = () => advanceStep()
  dockEl.querySelector<HTMLButtonElement>('#qEnd')!.onclick = () => skipOnboardingJourney()
}

function checkAutoAdvance() {
  if (!isQuestActive()) return
  const def = journeyStepByIndex(activeStep)
  const ctx = currentContext()

  // Steps with automatic completion triggers
  if (def.id === 'create-setup' && canAdvanceJourneyStep('create-setup', ctx)) {
    ensureSimTimerRunning()
    advanceStep()
    return
  }
  if (def.id === 'guided-edit' && editedLeaf) {
    advanceStep()
    return
  }
  if (def.id === 'build-today' && canAdvanceJourneyStep('build-today', ctx)) {
    // Only auto-advance if the user just added a leaf while on step 5 (avoid instant jump if pre-filled from step 2)
    if (dockEl && !dockEl.dataset.hadTodayOnEnter) {
      advanceStep()
      return
    }
  }
  if (def.id === 'to-tomorrow' && canAdvanceJourneyStep('to-tomorrow', ctx)) {
    advanceStep()
    return
  }
  if (def.id === 'add-tomorrow' && canAdvanceJourneyStep('add-tomorrow', ctx)) {
    if (dockEl && !dockEl.dataset.hadTomorrowOnEnter) {
      advanceStep()
      return
    }
  }
  syncSpotlight(false)
}

function startPolling() {
  clearInterval(pollTimer)
  pollTimer = window.setInterval(() => {
    if (!isQuestActive()) {
      clearInterval(pollTimer)
      pollTimer = 0
      return
    }
    checkAutoAdvance()
  }, 450)
}

/** Notify the active onboarding journey that a real user interaction occurred. */
export function questSignal(sig: QuestSignal): void {
  if (!isQuestActive()) return
  const def = journeyStepByIndex(activeStep)
  if (
    def.id === 'guided-edit' &&
    (sig === 'edit' ||
      sig === 'turn' ||
      sig === 'move' ||
      sig === 'resize' ||
      sig === 'snip' ||
      sig === 'listEdit')
  ) {
    editedLeaf = true
    advanceStep()
    return
  }
  if (def.id === 'build-today' && sig === 'create') {
    if (hasPlayablePlan(liveDay().items)) advanceStep()
    return
  }
  if (def.id === 'to-tomorrow' && sig === 'tomorrow') {
    advanceStep()
    return
  }
  if (def.id === 'add-tomorrow' && sig === 'create') {
    if (hasRealItems(getTomorrowItems())) advanceStep()
    return
  }
  if (def.id === 'finish-play' && sig === 'today') {
    drawDock()
    lastSpotKey = ''
    setTimeout(() => syncSpotlight(true), 60)
    return
  }
  if (def.id === 'finish-play' && sig === 'play' && isViewingToday()) {
    completeOnboardingJourney()
  }
}

/** Start the guided 9-step spine journey (from Step 3 after preferences, or a given step). */
export function startQuest(opts?: { startStep?: number; replay?: boolean }): void {
  if (opts?.replay) enterOnboardingReplay()
  editedLeaf = false
  viewedFinish = false
  bindEmptyAddIntercept()
  const stepNum = Math.min(JOURNEY_STEP_COUNT, Math.max(3, opts?.startStep ?? 3))
  setStep(stepNum)
  if (dockEl) {
    dockEl.dataset.hadTodayOnEnter = hasPlayablePlan(liveDay().items) ? '1' : ''
    dockEl.dataset.hadTomorrowOnEnter = hasRealItems(getTomorrowItems()) ? '1' : ''
  }
  startPolling()
}

/** Resume an interrupted onboarding journey after reload without disturbing existing onboarded users. */
export function resumeQuest(): void {
  if (isJourneyDone(S.set.quest, S.set.onboarded)) return
  if (typeof S.set.quest !== 'number') return
  const normalized = normalizeQuestStep(S.set.quest)
  if (normalized === 'done' || normalized < 3) return
  editedLeaf = false
  viewedFinish = false
  bindEmptyAddIntercept()
  setStep(normalized)
  startPolling()
}
