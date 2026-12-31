// The NOW card: current activity, timer ring, Done / Skip.
import { insideOf } from '../../core/inside'
import { bindInside, insideHTML } from '../spine/insideRows'
import type { Day, Item } from '../../core/types'
import { breakDef } from '../../core/breaks'
import { doneBySpan } from '../head/head'
import { KIT } from '../../core/content'
import {
  D,
  bedOf,
  cur,
  elapsed,
  inRep,
  rounds,
  roundsDone,
  shownMs,
  info,
  isPlay,
  isRep,
  isViewingToday,
  project,
  restDef,
  tid,
  title,
  todo,
  viewDate,
  finish,
  onEditToday,
  hasPlan,
} from '../../core/plan'
import { isRestOver, restRemaining, spontaneousAfterId, type RestState } from '../../core/play'
import { countsUp, isOptional } from '../../core/kind'
import { gapsOf } from '../../core/events'
import { daySessions } from '../../core/learn'
import { S } from '../../core/state'
import { quickTagsFor, tagKey, tagOf } from '../../core/tags'
import { putTag } from '../../core/useTags'
import { editDirty, save, saveSet } from '../../core/store'
import { hm, hmin, pad } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { unlockAudio } from '../../fx/sound'
import { PX_CHECK } from '../../fx/icons'
import { dismissRest, markDone, repDone, stopRest, toggleTimer } from '../spine/actions'
import { repsDoneOf } from '../../core/reps'
import { checksDone, hasChecks, toggleCheck } from '../../core/checklist'
import { autoTimer, render } from '../render'
import { openAdd } from '../sheets/add'
import { box, closeSheet, openRestartClock, openSheet, openSkip } from '../sheets/sheet'
import { bindOpen, openHTML, openKey } from '../appOpen'
import { openPomodoro } from '../pomodoro/pomodoro'
import { curLang, t, tx } from '../settings/lang'
import { wakeTap } from '../times/times'
import { setMode } from '../spine/mode'
import { repSegs, start } from '../spine/tree'
import { moduleIdOf, sizeName, userModule, valueText } from '../../core/modules'
import { pips } from '../modules/modules'
import { addCount, typeOf } from '../../core/taskType'
import { TYPE_META, counterOf } from '../taskMeta'
import { DIAL_TICKS_SVG, bindRing, setTicks } from './dial'
import { rearmRestAfterAdjust, rearmTimerForDuration, syncTabTitle } from './alerts'
import { bindChoices, choicesHTML, momentNow, syncEndBar } from './ending'
import {
  adjustHTML,
  adjustKey,
  adjustable,
  bindAdjust,
  moreTime,
  openBehind,
  paintNext,
  runAdjust,
  type AdjustAction,
} from './adjust'
import { notifyOn, toggleNotify } from './notify'
import { asksWake, planMyself, renderBeginDay, shouldShowBeginDay } from './beginDay'
import { bindWays, pasteLink, waysHtml } from '../io/ways'
import { openTalk } from '../io/talk'
import { openReset } from '../settings/settings'
import { openReview } from '../edit/review'
import { classifyPlayState, summarizeCompletedDay } from './playStates'
import { bindNowSwipe, swipeHintSeen } from './swipeDone'
import { showPlayDoneUndo, snapshotForUndo, tickStep } from './undoDone'
import { emptyHTML } from '../../fx/empty'
import { companionSVG, effectiveCompanionId, type CompanionMood } from '../../core/companions'
import { currentXP, isUnlockAll } from '../xp/xp'

const activeCompanion = () => effectiveCompanionId(S.set.companion, currentXP().level, isUnlockAll())
const companionSlotHTML = (mood: CompanionMood) => {
  const id = activeCompanion()
  return (
    '<div class="compSlot" data-comp="' +
    id +
    '" data-mood="' +
    mood +
    '" aria-hidden="true">' +
    companionSVG(id, mood) +
    '</div>'
  )
}

export { setTicks }

/** Square-pixel icon SVGs for Focus Panel icon buttons & play/pause state indicator. */
const PX_PLAY_ICO =
  '<svg viewBox="0 0 10 10" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="2" height="8"/><rect x="4" y="2" width="2" height="6"/><rect x="6" y="3" width="2" height="4"/><rect x="8" y="4" width="1" height="2"/></svg>'
const PX_PAUSE_ICO =
  '<svg viewBox="0 0 10 10" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="2" y="1" width="2" height="8"/><rect x="6" y="1" width="2" height="8"/></svg>'
const PX_AI_ICO =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="6" y="1" width="2" height="4"/><rect x="6" y="9" width="2" height="4"/><rect x="1" y="6" width="4" height="2"/><rect x="9" y="6" width="4" height="2"/><rect x="5" y="5" width="4" height="4"/></svg>'
const PX_MORE_ICO =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="6" width="2" height="2"/><rect x="6" y="6" width="2" height="2"/><rect x="11" y="6" width="2" height="2"/></svg>'

const focusSubRowHTML = () =>
  '<div class="focusSubRow">' +
  '<button type="button" class="focusAiBtn focusIconBtn" id="focusAi" aria-haspopup="dialog" aria-label="' +
  esc(tx('Update my day')) +
  '" title="' +
  esc(tx('Update my day')) +
  '">' +
  PX_AI_ICO +
  '</button>' +
  '<button type="button" class="focusMoreBtn focusIconBtn" id="focusMore" aria-haspopup="dialog" aria-label="' +
  esc(tx('More')) +
  '" title="' +
  esc(tx('More')) +
  '">' +
  PX_MORE_ICO +
  '</button>' +
  '</div>'

/**
 * The scan band moves in whole 4px steps: its travel (the panel/card height rounded up to 4px, plus the band) and the
 * number of steps follow the container's size. Set on #now, so both #now and .nowc sweeps align to the 4px pixel grid.
 */
let scanRO: ResizeObserver | null = null
function fitScan(el: HTMLElement) {
  if (scanRO || typeof ResizeObserver === 'undefined') return
  scanRO = new ResizeObserver(() => {
    const c = el.querySelector<HTMLElement>('.nowc')
    if (!c) return
    const host = document.body.classList.contains('playDeskTree') ? el : c
    const b = parseFloat(getComputedStyle(host).getPropertyValue('--scan-b')) || 72,
      d = Math.ceil(host.offsetHeight / 4) * 4 + b
    el.style.setProperty('--scan-d', d + 'px')
    el.style.setProperty('--scan-n', String(Math.max(1, Math.round(d / 4))))
  })
  scanRO.observe(el)
}
const i0 = (c: Item) => info(c).t + '|' + valueText(c) + '|' + (tagOf(S.set.tags, c)?.t || '')
const restPct = (r: RestState, rem: number) =>
  Math.max(0, Math.min(100, (1 - Math.max(0, rem) / (r.minutes * 60000 || 1)) * 100))
const focusPct = (c: Item, own: boolean) =>
  own ? Math.max(0, Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100)) : 0

/** One-tap bottom sheet holding all secondary Play Focus actions so the main stage stays calm. */
function openFocusMenu(c: Item | null, opts?: { resting?: boolean }) {
  const d = D(),
    started = !!d.startedAt,
    resting = !!opts?.resting && !!S.rest,
    isR = !!(c && isRep(c)),
    tp = c ? typeOf(c) : 'timer',
    isTimed = !!c && tp !== 'counter' && !(tp === 'tick' && !countsUp(c)),
    own = !!(c && S.timer && S.timer.id === tid(c)),
    running = own && !!S.timer!.run,
    next = started ? adjustable()[1] : undefined,
    optNow = !!(c && isOptional(c, d.blocks)),
    optNext = !!(next && isOptional(next, d.blocks)),
    notOn = notifyOn()

  const head = c ? (c.ic ? esc(c.ic) + ' ' : '') + esc(info(c).t) : esc(tx('More actions'))

  const timerBtns = resting
    ? '<button type="button" id="fmRestPlus">+' +
      esc(tx('{n} min', { n: 1 })) +
      ' · ' +
      esc(tx('Rest')) +
      '</button><button type="button" id="fmRestSkip">' +
      esc(tx('End rest, start later')) +
      '</button><button type="button" id="fmDial">' +
      esc(tx(full() ? 'Compact focus' : 'Full timer dial')) +
      '</button><button type="button" id="fmPomo">' +
      esc(tx('Pomodoro')) +
      '</button>'
    : started && c
      ? (isTimed
          ? '<button type="button" id="fmTimer">' +
            (running ? '❚❚ ' + esc(t('pauseTimer')) : '▶ ' + esc(own ? t('resumeTimer') : t('startTimer'))) +
            '</button><button type="button" id="fmMore">' +
            esc(tx('+{n} min', { n: isR ? 5 : 10 })) +
            '</button>'
          : '') +
        '<button type="button" id="fmDial">' +
        esc(tx(full() ? 'Compact focus' : 'Full timer dial')) +
        '</button><button type="button" id="fmPomo">' +
        esc(tx('Pomodoro')) +
        '</button>'
      : '<button type="button" id="fmPomo">' + esc(tx('Pomodoro')) + '</button>'

  const taskBtns =
    started && c
      ? '<div class="fmSec"><div class="lab">' +
        esc(tx('Task')) +
        '</div><div class="fmGrid">' +
        '<button type="button" id="fmSkip">' +
        esc(isR && c.repsDone ? t('stopHere') : t('skipBtn')) +
        '</button><button type="button" id="fmLater">' +
        esc(tx('Later')) +
        '</button><button type="button" id="fmOpt">' +
        esc(optNow ? tx('Must-do') : tx('Optional')) +
        '</button><button type="button" id="fmBehind">' +
        esc(tx('I’m behind')) +
        '</button><button type="button" id="fmAdd">' +
        esc(t('addNext')) +
        '</button></div></div>'
      : ''

  const nextSec = next
    ? '<div class="fmSec"><div class="lab">' +
      esc(tx('next')) +
      ' · ' +
      (next.ic ? esc(next.ic) + ' ' : '') +
      esc(title(next)) +
      '</div><div class="fmGrid">' +
      '<button type="button" data-na="more">' +
      esc(tx('+{n} min', { n: isRep(next) ? 5 : 10 })) +
      '</button><button type="button" data-na="later">' +
      esc(tx('Later')) +
      '</button><button type="button" data-na="skip">' +
      esc(tx('Skip today')) +
      '</button><button type="button" data-na="opt">' +
      esc(optNext ? tx('Must-do') : tx('Optional')) +
      '</button></div></div>'
    : ''

  const onToday = isViewingToday(),
    tdLen = todo().length,
    canSolo = onToday && !S.drafting && tdLen > 1
  const planBtns =
    '<div class="fmSec"><div class="lab">' +
    esc(tx('Plan')) +
    '</div><div class="fmGrid">' +
    '<button type="button" id="fmNotify" aria-pressed="' +
    notOn +
    '">' +
    esc(tx('Notification')) +
    ' · <b>' +
    esc(tx(notOn ? 'On' : 'Off')) +
    '</b></button>' +
    (canSolo
      ? '<button type="button" id="fmSolo" aria-pressed="' +
        S.solo +
        '">' +
        esc(tx('just this one')) +
        ' · <b>' +
        esc(tx(S.solo ? 'On' : 'Off')) +
        '</b></button>'
      : '') +
    (onToday && started
      ? '<button type="button" id="fmRestart">' + esc(tx('Restart clock')) + '</button>'
      : '') +
    (onToday && !S.drafting && hasPlan()
      ? '<button type="button" id="fmReset">' + esc(tx('Reset today')) + '</button>'
      : '') +
    (!started && S.set.wake !== false
      ? '<button type="button" id="fmWake">' + esc(tx('Wake-up time')) + '</button>'
      : '') +
    '<button type="button" id="fmAi">✦ ' +
    esc(tx('Update my day')) +
    '</button>' +
    '<button type="button" id="fmEdit">' +
    esc(t('editPlan')) +
    '</button></div><p class="hint" id="fmNotifyNote" role="status" hidden></p></div>'

  box.innerHTML =
    '<div class="focusSheet">' +
    '<div class="fmHead"><h4>' +
    head +
    '</h4><button type="button" class="x" id="fmClose" aria-label="' +
    esc(tx('Close')) +
    '">×</button></div>' +
    (c ? kit(c) : '') +
    '<div class="fmSec"><div class="lab">' +
    esc(tx('Timer')) +
    '</div><div class="fmGrid">' +
    timerBtns +
    '</div></div>' +
    taskBtns +
    nextSec +
    planBtns +
    '</div>'

  openSheet()
  if (c) bindKit(box, c)
  $('fmClose').onclick = closeSheet
  const runAfter = (fn: () => void) => () => {
    closeSheet()
    fn()
  }
  const restPlus = document.getElementById('fmRestPlus')
  if (restPlus) restPlus.onclick = runAfter(longerRest)
  const restSkip = document.getElementById('fmRestSkip')
  if (restSkip) restSkip.onclick = runAfter(() => dismissRest(false))
  const tBtn = document.getElementById('fmTimer')
  if (tBtn) tBtn.onclick = runAfter(toggleTimer)
  const mBtn = document.getElementById('fmMore')
  if (mBtn && c) mBtn.onclick = runAfter(() => moreTime(c))
  const dBtn = document.getElementById('fmDial')
  if (dBtn) dBtn.onclick = runAfter(toggleNow)
  const pBtn = document.getElementById('fmPomo')
  if (pBtn) pBtn.onclick = runAfter(openPomodoro)
  const sBtn = document.getElementById('fmSkip')
  if (sBtn) sBtn.onclick = runAfter(openSkip)
  const lBtn = document.getElementById('fmLater')
  if (lBtn && c) lBtn.onclick = runAfter(() => runAdjust('later', c))
  const oBtn = document.getElementById('fmOpt')
  if (oBtn && c) oBtn.onclick = runAfter(() => runAdjust('opt', c))
  const bBtn = document.getElementById('fmBehind')
  if (bBtn) bBtn.onclick = openBehind
  const aBtn = document.getElementById('fmAdd')
  if (aBtn && c) aBtn.onclick = runAfter(() => openAdd(spontaneousAfterId(D().items, c.id)))
  const nBtn = document.getElementById('fmNotify')
  if (nBtn)
    nBtn.onclick = () => {
      void toggleNotify().then(msg => {
        const on = notifyOn()
        nBtn.setAttribute('aria-pressed', String(on))
        const b = nBtn.querySelector('b')
        if (b) b.textContent = tx(on ? 'On' : 'Off')
        const note = document.getElementById('fmNotifyNote')
        if (note) {
          note.textContent = msg || ''
          note.hidden = !msg
        }
      })
    }
  const wBtn = document.getElementById('fmWake')
  if (wBtn) wBtn.onclick = runAfter(wakeTap)
  const soloBtn = document.getElementById('fmSolo')
  if (soloBtn)
    soloBtn.onclick = runAfter(() => {
      S.solo = !S.solo
      render()
    })
  const rstBtn = document.getElementById('fmRestart')
  if (rstBtn) rstBtn.onclick = runAfter(openRestartClock)
  const clrBtn = document.getElementById('fmReset')
  if (clrBtn) clrBtn.onclick = runAfter(() => openReset($('focusAi')))
  const aiBtn = document.getElementById('fmAi')
  if (aiBtn) aiBtn.onclick = () => openTalk('change')
  const eBtn = document.getElementById('fmEdit')
  if (eBtn) eBtn.onclick = runAfter(() => setMode('edit'))
  if (next) {
    box.querySelectorAll<HTMLButtonElement>('[data-na]').forEach(btn => {
      btn.onclick = runAfter(() => runAdjust(btn.dataset.na as AdjustAction, next))
    })
  }
}

function nowRenderKey(d: Day, c: Item | null, resting: boolean) {
  const vd = viewDate()
  if (!isViewingToday()) return 'other-day'
  const play = isPlay()
  if (play) {
    const playState = classifyPlayState({ items: d.items, startedAt: d.startedAt, hasRest: resting })
    if (playState === 'empty')
      return (
        'play-empty|' + vd + '|' + shouldShowBeginDay() + asksWake() + '|' + editDirty() + '|' + curLang()
      )
    if (playState === 'completed') {
      const sum = summarizeCompletedDay({
        items: d.items,
        defaultRestMin: restDef(),
        bedMs: bedOf(d),
        plannedEndMs: d.plannedEnd,
      })
      return (
        'play-done|' +
        vd +
        '|' +
        sum.doneCount +
        '|' +
        sum.droppedCount +
        '|' +
        sum.totalMinutes +
        '|' +
        sum.finishMs +
        '|' +
        (sum.targetMs ?? '') +
        '|' +
        activeCompanion() +
        '|' +
        curLang()
      )
    }
  }
  if (!d.startedAt) {
    const td = todo(),
      first = td[0]
    return (
      'pre|' +
      vd +
      '|' +
      (play ? 'play' : 'edit' + editDirty()) +
      '|' +
      td.length +
      '|' +
      (first ? first.id + ':' + i0(first) + ':' + first.m + ':' + openKey(first) : '') +
      '|' +
      (td.length ? hm(finish().tasks) : '') +
      '|' +
      (S.set.wake === false ? 'nw' : 'w') +
      (play && asksWake()) +
      '|' +
      activeCompanion() +
      '|' +
      curLang()
    )
  }
  if (!c) {
    const state = classifyPlayState({ items: d.items, startedAt: d.startedAt })
    return 'end|' + state + '|' + vd + '|' + curLang()
  }
  return (
    vd +
    '|' +
    c.id +
    '|' +
    (c.repsDone || 0) +
    '|' +
    typeOf(c) +
    ':' +
    (typeOf(c) === 'counter' ? counterOf(c).count + '/' + counterOf(c).goal : '') +
    '|' +
    (c.checks || []).map(x => (x.ok ? '1' : '0') + x.t).join(',') +
    '|' +
    insideOf(c, d.items)
      .map(x => x.status + x.id + title(x))
      .join(',') +
    '|' +
    c.m +
    '|' +
    (c.kind || '') +
    ':' +
    roundsDone(c) +
    '|' +
    (c.shrunk ? 1 : 0) +
    '|' +
    i0(c) +
    ':' +
    openKey(c) +
    '|' +
    (S.timer && S.timer.id === tid(c) ? (S.timer.run ? 'r' : 'p') : '-') +
    '|' +
    (resting ? 'rest:' + S.rest!.kind + ':' + S.rest!.minutes + ':' : 'act:') +
    momentNow() +
    (play ? '|play|' + adjustKey() : '|edit') +
    '|' +
    curLang() +
    '|' +
    activeCompanion() +
    (swipeHintSeen() ? '|sh1' : '|sh0') +
    (full() ? '|open' : '|mini')
  )
}

/** Play mode Empty Plan State: zero tasks scheduled for today, with direct paths to add tasks or return to Edit mode. */
function renderPlayEmpty(el: HTMLElement) {
  if (shouldShowBeginDay() && (asksWake() || !editDirty())) {
    renderBeginDay(el)
    return
  }
  // planned in Edit and not saved: that is why nothing is here
  const waits = editDirty()
  el.innerHTML =
    '<div class="card nowc playEmpty" role="region" aria-label="' +
    tx('Empty plan in Play mode') +
    '">' +
    '<span class="crn"></span>' +
    '<div class="peHead">' +
    emptyHTML('tree', tx(waits ? 'Your plan in Edit is not saved yet' : 'Nothing planned today')) +
    '</div>' +
    (waits
      ? '<button type="button" class="goPlay" id="peReview">' + esc(tx('Review and save')) + ' →</button>'
      : '') +
    waysHtml('peSelf') +
    pasteLink() +
    '</div>'
  bindWays(el, planMyself)
  if (waits)
    $('peReview').onclick = () => {
      setMode('edit')
      openReview()
    }
}

/** Play mode All Tasks Completed State: final finish time vs. bedtime/target, completed totals, and quick actions. */
function renderPlayCompleted(el: HTMLElement, d: Day) {
  const sum = summarizeCompletedDay({
    items: d.items,
    defaultRestMin: restDef(),
    bedMs: bedOf(d),
    plannedEndMs: d.plannedEnd,
  })
  const finishTime = hm(sum.finishMs)
  const side = gapsOf(daySessions(d.date)).sidetracked
  const taskWord = tx(sum.doneCount === 1 ? 'task' : 'tasks')
  const subline =
    tx(sum.doneCount === 1 ? 'Your planned task is finished' : 'All {n} planned tasks finished', {
      n: sum.doneCount,
    }) +
    (side >= 5 ? ' · ' + tx('sidetracked {t}', { t: hmin(side) }) : '') +
    (sum.droppedCount > 0 ? ' · ' + tx('{n} skipped', { n: sum.droppedCount }) : '')
  const targetLabel = tx(
    sum.targetKind === 'bedtime' ? 'bedtime' : sum.targetKind === 'planned' ? 'planned' : 'progress',
  )
  const targetVal = sum.targetMs != null ? hm(sum.targetMs) : '100%'
  const targetUnit = tx(sum.shortDelta, { t: sum.span })

  el.innerHTML =
    '<div class="card nowc playDone status-' +
    sum.status +
    '" role="region" aria-label="' +
    tx('All tasks completed') +
    '">' +
    '<span class="crn"></span>' +
    companionSlotHTML('done') +
    '<div class="pdTop">' +
    '<div class="kind"><span class="pdChk" aria-hidden="true">' +
    PX_CHECK +
    '</span><span>&gt; ' +
    esc(tx(sum.badge)) +
    '</span></div>' +
    '<div class="pdHeroRow">' +
    '<div class="pdTime dot" aria-label="' +
    tx('Finished at {t}', { t: esc(finishTime) }) +
    '">' +
    esc(finishTime) +
    '</div>' +
    '<span class="pdDelta ' +
    sum.status +
    '">' +
    esc(tx(sum.statusLabel, { t: sum.span })) +
    '</span>' +
    '</div>' +
    '<h2>' +
    esc(t('doneForToday')) +
    '</h2>' +
    '<p class="det">' +
    esc(subline) +
    '</p>' +
    '</div>' +
    '<div class="pdStats" aria-label="' +
    tx('Completed day summary') +
    '">' +
    '<div class="pdStat">' +
    '<span class="pdLbl">' +
    tx('completed') +
    '</span>' +
    '<b class="pdVal dot">' +
    sum.doneCount +
    '</b>' +
    '<span class="pdUnit">' +
    taskWord +
    '</span>' +
    '</div>' +
    '<div class="pdStat">' +
    '<span class="pdLbl">' +
    tx('total time') +
    '</span>' +
    '<b class="pdVal dot">' +
    esc(sum.durationLabel) +
    '</b>' +
    '<span class="pdUnit">' +
    tx('logged') +
    '</span>' +
    '</div>' +
    '<div class="pdStat">' +
    '<span class="pdLbl">' +
    targetLabel +
    '</span>' +
    '<b class="pdVal dot">' +
    esc(targetVal) +
    '</b>' +
    '<span class="pdUnit">' +
    esc(targetUnit) +
    '</span>' +
    '</div>' +
    '</div>' +
    '<div class="pdActs">' +
    '<button type="button" class="p" id="pdAdd">' +
    tx('+ Add another task') +
    '</button>' +
    '<button type="button" class="pdSubBtn" id="pdEdit">' +
    esc(t('editPlan')) +
    '</button>' +
    '</div>' +
    '</div>'
  $('pdAdd').onclick = () => openAdd(undefined)
  $('pdEdit').onclick = () => setMode('edit')
}

/** One more minute of rest. */
function longerRest() {
  if (!S.rest) return
  S.rest.minutes += 1
  rearmRestAfterAdjust()
  renderNow()
}

/** Play mode rest countdown (between reps or between cards): counts down to 0, then waits for Go. */
function renderRestCard(el: HTMLElement, c: Item, r: RestState) {
  const i = info(c),
    rRem = restRemaining(r),
    over = isRestOver(r),
    // nothing runs: the person chooses what comes next
    ask = !!r.waiting || over,
    acts = choicesHTML(over ? 'over' : 'choose', c),
    pct = restPct(r, rRem),
    rn = c.reps || rounds(c).n,
    rd = c.reps ? repsDoneOf(c) : roundsDone(c)
  const bDef = r.kind === 'break' ? breakDef(r.breakKind) : null
  const nextLbl =
    r.kind === 'rep'
      ? tx(c.reps ? 'NEXT: SET {n}/{m}' : 'NEXT: ROUND {n}/{m}', { n: Math.min(rd + 1, rn), m: rn })
      : tx('NEXT UP')
  const goLbl =
    '▶ ' +
    (r.kind === 'rep'
      ? tx(c.reps ? 'Start set {n}' : 'Start round {n}', { n: Math.min(rd + 1, rn) })
      : tx('Start {name}', { name: esc(i.t) }))
  const restTitle = tx(r.kind === 'rep' ? 'Rest' : bDef?.name || 'Break').toUpperCase()
  // the rest is one compact line too, like the NOW line: kind, what's next, countdown, Go and Skip
  if (!full()) {
    const play = isPlay()
    if (play) {
      el.innerHTML =
        '<div class="card nowc mini resting focusStage' +
        (over ? ' over' : '') +
        '"><span class="crn"></span>' +
        companionSlotHTML('rest') +
        '<span class="kind">' +
        (r.waiting ? tx('What next?') : over ? tx('READY') : restTitle) +
        '</span><b class="mt">' +
        (r.kind === 'rep'
          ? tx(c.reps ? 'set {n}/{m}' : 'round {n}/{m}', { n: Math.min(rd + 1, rn), m: rn })
          : tx('next:') + ' ') +
        (r.kind === 'rep' ? '' : (c.ic ? esc(c.ic) + ' ' : '') + esc(i.t)) +
        '</b>' +
        // while it asks, no break is running: nothing to count down
        (r.waiting
          ? ''
          : '<div class="focusClkWrap"><span class="clock focusClk" id="rclock">' +
            fmt(rRem) +
            '</span><div class="ftrack"><i id="rbar" style="width:' +
            pct.toFixed(1) +
            '%"></i></div></div>') +
        (ask
          ? '<div class="acts endActs">' + acts + '</div>'
          : '<button class="p focusMain" id="rGo" aria-label="' +
            goLbl.replace('▶ ', '') +
            '">▶ ' +
            (r.kind === 'rep'
              ? tx(c.reps ? 'Start set {n}' : 'Start round {n}', { n: Math.min(rd + 1, rn) })
              : tx('Start {name}', { name: esc(i.t) })) +
            '</button>') +
        focusSubRowHTML() +
        '</div>'
      bindChoices(el)
      if ($('rGo')) $('rGo').onclick = () => dismissRest(true)
      $('focusAi').onclick = () => openTalk('change')
      $('focusMore').onclick = () => openFocusMenu(c, { resting: true })
      return
    }
    el.innerHTML =
      '<div class="card nowc mini resting' +
      (over ? ' over' : '') +
      '"><span class="crn"></span><span class="kind">&gt; ' +
      (r.waiting ? tx('What next?') : over ? tx('READY') : restTitle) +
      '</span><b class="mt">' +
      (r.kind === 'rep'
        ? tx(c.reps ? 'set {n}/{m}' : 'round {n}/{m}', { n: Math.min(rd + 1, rn), m: rn })
        : tx('next:') + ' ') +
      (r.kind === 'rep' ? '' : (c.ic ? esc(c.ic) + ' ' : '') + esc(i.t)) +
      '</b>' +
      (r.waiting ? '' : '<span class="clock" id="rclock">' + fmt(rRem) + '</span>') +
      (ask
        ? acts
        : '<button class="p" id="rGo" aria-label="' +
          goLbl.replace('▶ ', '') +
          '">▶ ' +
          (r.kind === 'rep'
            ? tx(c.reps ? 'Start set {n}' : 'Start round {n}', { n: Math.min(rd + 1, rn) })
            : tx('Start')) +
          '</button>' +
          '<button class="w" id="rPlus" aria-label="' +
          tx('Add 1 minute of rest') +
          '">+' +
          tx('{n} min', { n: 1 }) +
          '</button>') +
      '<button class="nowT" id="nowT" aria-expanded="false" aria-label="' +
      tx('Show the full card') +
      '">▾</button>' +
      '<i class="mbar"><i id="rbar" style="width:' +
      pct.toFixed(1) +
      '%"></i></i></div>'
    bindChoices(el)
    if ($('rGo')) $('rGo').onclick = () => dismissRest(true)
    if ($('rPlus')) $('rPlus').onclick = longerRest
    $('nowT').onclick = toggleNow
    return
  }
  el.innerHTML =
    '<div class="card nowc resting' +
    (over ? ' over' : '') +
    '"><span class="crn"></span>' +
    '<div class="restTop"><div class="kind">&gt; ' +
    restTitle +
    ' · ' +
    nextLbl +
    '</div><div class="setHero dot">' +
    (r.waiting
      ? tx('What next?')
      : over
        ? tx('READY')
        : r.kind === 'rep'
          ? restTitle + ' · ' + Math.min(rd + 1, rn) + '/' + rn
          : restTitle) +
    '</div><h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2><p class="det">' +
    (over
      ? tx('Break is over')
      : r.kind === 'rep'
        ? tx(c.reps ? '{n} min rest between sets' : '{n} min break between rounds', { n: r.minutes })
        : (bDef && r.breakKind && r.breakKind !== 'break' ? tx(bDef.prompt) + ' · ' : '') +
          tx('{n} min break before this task', { n: r.minutes })) +
    '</p></div>' +
    '<div class="restDial">' +
    (r.waiting
      ? ''
      : '<div class="clock" id="rclock">' +
        fmt(rRem) +
        '</div><div class="rtrack"><i id="rbar" style="width:' +
        pct.toFixed(1) +
        '%"></i></div>') +
    (ask
      ? '</div><div class="acts">' + acts
      : '<div class="adj"><button id="rPlus" aria-label="' +
        tx('Add 1 minute of rest') +
        '">+' +
        tx('{n} min', { n: 1 }) +
        '</button></div></div>' +
        '<div class="acts"><button class="p w" id="rGo">' +
        goLbl +
        '</button><button class="w" id="rSkip">' +
        tx('End rest, start later') +
        '</button>') +
    '</div>' +
    '<div class="playFoot"><button id="pEdit">' +
    tx('edit plan') +
    '</button><button id="pAdd">' +
    tx('+ Add next') +
    '</button></div></div>'
  bindChoices(el)
  if ($('rGo')) $('rGo').onclick = () => dismissRest(true)
  if ($('rSkip')) $('rSkip').onclick = () => dismissRest(false)
  if ($('rPlus')) $('rPlus').onclick = longerRest
  $('pEdit').onclick = () => setMode('edit')
  $('pAdd').onclick = () => openAdd(spontaneousAfterId(D().items, c.id))
}

/** Secondary app link on its own line with icon and full name (never truncated). */
const focusOpenRow = (it: Item) => {
  const open = openHTML(it, 'focusAppBtn')
  if (!open) return ''
  const ic = it.ic ? '<span class="appIc" aria-hidden="true">' + esc(it.ic) + '</span>' : ''
  return '<div class="focusAppRow">' + (ic ? open.replace('>', '>' + ic) : open) + '</div>'
}
/** Opening the app of the task going on is beginning it: its timer runs. */
function beginNow(c: Item) {
  if (cur()?.id !== c.id || typeOf(c) !== 'timer' || (S.timer?.id === tid(c) && S.timer.run)) return
  toggleTimer()
}

/** Compact one-line NOW card; the full card (dial, details, skip) opens on request. */
function renderMiniNow(
  el: HTMLElement,
  c: Item,
  rem: number,
  own: boolean,
  running: boolean,
  doneLbl: string,
) {
  const i = info(c),
    isR = isRep(c),
    hasC = hasChecks(c),
    tp = typeOf(c),
    isCnt = tp === 'counter',
    isTick = tp === 'tick' && !countsUp(c),
    rn = rounds(c).n,
    cnt = isCnt ? counterOf(c) : null,
    play = isPlay()
  const finish = () => {
    const snap = snapshotForUndo(c)
    if (isR) repDone(c)
    else markDone(c)
    showPlayDoneUndo(c, snap)
  }

  if (play) {
    const over = own && !countsUp(c) && rem <= 0
    const pct = isCnt && cnt ? cnt.pct : focusPct(c, own)
    const progMeta = isR
      ? (c.repsDone || 0) + 1 + '/' + c.reps
      : rn > 1
        ? roundsDone(c) + 1 + '/' + rn
        : isCnt && cnt
          ? cnt.count + '/' + cnt.goal + (cnt.unit ? ' ' + esc(cnt.unit) : '')
          : hasC
            ? checksDone(c) + '/' + c.checks!.length
            : ''
    const centerBlock =
      isCnt && cnt
        ? '<div class="focusClkWrap">' +
          '<div class="clock focusClk" id="clock">' +
          cnt.count +
          ' / ' +
          cnt.goal +
          '</div>' +
          (cnt.unit ? '<div class="focusMeta">' + esc(cnt.unit) + '</div>' : '') +
          '<div class="ftrack"><i id="fbar" style="width:' +
          pct.toFixed(1) +
          '%"></i></div>' +
          '<div class="focusCntRow"><button type="button" id="nowCnt1" aria-label="' +
          tx('Plus 1') +
          '">+1</button><button type="button" id="nowCnt5" aria-label="' +
          tx('Plus 5') +
          '">+5</button></div>' +
          '</div>'
        : isTick
          ? '<div class="focusClkWrap"><div class="clock focusClk focusTick" id="clock">' +
            TYPE_META.tick.mark +
            '</div></div>'
          : '<div class="focusClkWrap">' +
            '<button type="button" class="clock focusClk" id="clockBtn" aria-label="' +
            esc(tx(running ? 'Pause the timer' : own ? 'Resume the timer' : 'Start the timer')) +
            '" aria-pressed="' +
            running +
            '"><span class="clkDigits" id="clock">' +
            fmt(rem) +
            '</span></button>' +
            (over ? '<div class="focusMeta focusOver">' + esc(tx('Overtime')) + '</div>' : '') +
            '<div class="ftrack"><i id="fbar" style="width:' +
            pct.toFixed(1) +
            '%"></i></div>' +
            '</div>'

    const actionsHTML =
      isCnt || isTick
        ? '<div class="focusActs single"><button type="button" class="p focusMain" id="done">' +
          (isTick ? '✓ ' + tx('Tick done') : doneLbl) +
          '</button></div>'
        : '<div class="focusActs">' +
          '<button type="button" class="p focusMain focusPlayBtn" id="tbtn" aria-pressed="' +
          running +
          '"><span class="fIco" aria-hidden="true">' +
          (running ? PX_PAUSE_ICO : PX_PLAY_ICO) +
          '</span><span>' +
          esc(tx(running ? 'Stop' : 'Start')) +
          '</span></button>' +
          '<button type="button" class="focusSec focusDoneBtn" id="done">' +
          doneLbl +
          '</button></div>'

    el.innerHTML =
      '<div class="card nowc mini focusStage' +
      (running ? ' running' : '') +
      (over ? ' over' : '') +
      '" data-type="' +
      tp +
      '"><span class="crn"></span>' +
      companionSlotHTML(running ? 'focus' : 'idle') +
      (progMeta ? '<span class="kind">' + progMeta + '</span>' : '') +
      '<b class="mt">' +
      (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
      esc(i.t) +
      '</b>' +
      centerBlock +
      (hasC ? nowChecksHTML(c) : '') +
      insideHTML(c) +
      actionsHTML +
      focusOpenRow(c) +
      focusSubRowHTML() +
      (swipeHintSeen()
        ? ''
        : '<div class="swipeHint" aria-hidden="true">← ' + esc(tx('Swipe task to finish')) + ' →</div>') +
      '</div>'

    $('done').onclick = finish
    const playBtn = document.getElementById('tbtn')
    if (playBtn) playBtn.onclick = toggleTimer
    bindOpen(el, () => beginNow(c))
    const clk = document.getElementById('clockBtn') ?? document.getElementById('clock')
    if (clk && clk.tagName === 'BUTTON') clk.onclick = toggleTimer
    $('focusAi').onclick = () => openTalk('change')
    $('focusMore').onclick = () => openFocusMenu(c)
    bindInside(el)
    el.querySelectorAll<HTMLElement>('.nchk').forEach(b => (b.onclick = () => tickStep(c, +b.dataset.ci!)))
    const stepCnt = (delta: number) => {
      const res = addCount(c, delta)
      if (res === 'completed') return finish()
      save()
      render()
    }
    const c1 = document.getElementById('nowCnt1')
    const c5 = document.getElementById('nowCnt5')
    if (c1) c1.onclick = () => stepCnt(1)
    if (c5) c5.onclick = () => stepCnt(5)
    bindNowSwipe(q('.nowc', el), c, finish)
    return
  }

  el.innerHTML =
    '<div class="card nowc mini' +
    (running ? ' running' : '') +
    '" data-type="' +
    tp +
    '"><span class="crn"></span><span class="kind">&gt; ' +
    t('nowRoot').toUpperCase() +
    (isR
      ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps
      : rn > 1
        ? ' · ' + (roundsDone(c) + 1) + '/' + rn
        : isCnt && cnt
          ? ' · ' + cnt.count + '/' + cnt.goal + (cnt.unit ? ' ' + esc(cnt.unit) : '')
          : hasC
            ? ' · ' + checksDone(c) + '/' + c.checks!.length
            : '') +
    '</span><b class="mt">' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</b>' +
    (isCnt && cnt
      ? '<button class="w" id="nowCnt1" aria-label="' +
        tx('Plus 1') +
        '">+1</button><button class="w" id="nowCnt5" aria-label="' +
        tx('Plus 5') +
        '">+5</button>'
      : isTick
        ? '<span class="clock" id="clock">' + TYPE_META.tick.mark + '</span>'
        : '<span class="clock" id="clock">' +
          fmt(rem) +
          '</span><button class="w" id="tbtn" aria-label="' +
          tx(running ? 'Pause the timer' : own ? 'Resume the timer' : 'Start the timer') +
          '">' +
          (running ? '❚❚' : '▶') +
          '</button>') +
    '<button class="p" id="done">' +
    (isTick ? '✓ ' + tx('Tick done') : doneLbl) +
    '</button>' +
    '<button class="nowT" id="nowT" aria-expanded="false" aria-label="' +
    tx('Show the full card') +
    '">▾</button></div>'
  $('done').onclick = finish
  bindKit(el, c)
  const tb = document.getElementById('tbtn')
  if (tb) tb.onclick = toggleTimer
  const stepCnt = (delta: number) => {
    const res = addCount(c, delta)
    if (res === 'completed') return finish()
    save()
    render()
  }
  const c1 = document.getElementById('nowCnt1')
  const c5 = document.getElementById('nowCnt5')
  if (c1) c1.onclick = () => stepCnt(1)
  if (c5) c5.onclick = () => stepCnt(5)
  $('nowT').onclick = toggleNow
}

/** Reps as one segmented bar; hover a segment to see that rep and how far. */
function repBarHTML(c: Item) {
  const rn = c.reps || 0,
    rd = repsDoneOf(c)
  return (
    '<div class="rprog" role="progressbar" aria-label="' +
    tx('Sets done') +
    '" aria-valuemin="0" aria-valuemax="' +
    rn +
    '" aria-valuenow="' +
    rd +
    '" aria-valuetext="' +
    tx('{n} of {m} sets done', { n: rd, m: rn }) +
    '">' +
    repSegs(rn, rd, rd, inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0) +
    '</div><div class="rprogl"><span>' +
    tx('set {n} of {m}', { n: Math.min(rd + 1, rn), m: rn }) +
    '</span><span>' +
    tx('{n}/{m} done', { n: rd, m: rn }) +
    '</span></div>'
  )
}

/** Interactive square-pixel checklist inside the full NOW card. */
function nowChecksHTML(c: Item) {
  const list = c.checks || [],
    dn = checksDone(c)
  return (
    '<div class="nchks" role="group" aria-label="' +
    tx('Checklist') +
    '">' +
    '<div class="nchkh"><span>' +
    tx('checklist') +
    '</span><span>' +
    dn +
    '/' +
    list.length +
    ' ' +
    tx('done') +
    '</span></div>' +
    list
      .map(
        (ch, idx) =>
          '<button type="button" class="nchk' +
          (ch.ok ? ' ok' : '') +
          '" data-ci="' +
          idx +
          '" aria-pressed="' +
          !!ch.ok +
          '"><span class="cbox">' +
          (ch.ok ? PX_CHECK : '') +
          '</span><span class="ctxt">' +
          esc(ch.t) +
          '</span></button>',
      )
      .join('') +
    '</div>'
  )
}

/** Interactive counter progress hero & step controls inside the full NOW card. */
function nowCounterHTML(c: Item) {
  const { count, goal, unit, pct } = counterOf(c)
  return (
    '<div class="ncnt" role="group" aria-label="' +
    esc(tx('Counter progress')) +
    '">' +
    '<div class="ncntTop"><b class="dot">' +
    count +
    ' / ' +
    goal +
    '</b>' +
    (unit ? '<span>' + esc(unit) + '</span>' : '') +
    '<em>' +
    pct +
    '%</em></div>' +
    '<div class="cntTrack" role="progressbar" aria-valuenow="' +
    count +
    '" aria-valuemin="0" aria-valuemax="' +
    goal +
    '"><i style="width:' +
    pct +
    '%"></i></div>' +
    '<div class="ncntBtns">' +
    '<button type="button" data-cd="-1"' +
    (count <= 0 ? ' disabled' : '') +
    '>−1</button>' +
    '<button type="button" class="p" data-cd="1">+1</button>' +
    '<button type="button" data-cd="5">+5</button>' +
    '<button type="button" data-cd="10">+10</button>' +
    '</div></div>'
  )
}

/** Full NOW card: activity details, rep/counter progress, scrubbable 60-tick dial, and Play controls. */
function renderFullNow(
  el: HTMLElement,
  c: Item,
  rem: number,
  own: boolean,
  running: boolean,
  doneLbl: string,
) {
  const i = info(c),
    isR = isRep(c),
    hasC = hasChecks(c),
    tp = typeOf(c),
    isCnt = tp === 'counter',
    isTick = tp === 'tick' && !countsUp(c),
    rounds_ = rounds(c).n,
    play = isPlay(),
    rn = c.reps || 0,
    rd = repsDoneOf(c)
  el.innerHTML =
    '<div class="card nowc' +
    (running ? ' running' : '') +
    '" data-type="' +
    tp +
    '"><span class="crn"></span>' +
    '<button class="nowT" id="nowT" aria-expanded="true" aria-label="' +
    tx('Fold to one line') +
    '">▴</button>' +
    '<div class="nl"><div class="kind">&gt; ' +
    t('nowRoot').toUpperCase() +
    (isR
      ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps
      : rounds_ > 1
        ? ' · ' + tx('round {n} of {m}', { n: roundsDone(c) + 1, m: rounds_ })
        : isCnt
          ? ' · ' + counterOf(c).count + '/' + counterOf(c).goal
          : hasC
            ? ' · ' + checksDone(c) + '/' + c.checks!.length
            : '') +
    ' <span class="tbadge tb-' +
    tp +
    '">' +
    TYPE_META[tp].mark +
    ' ' +
    esc(tx(TYPE_META[tp].label)) +
    '</span> ' +
    pips(sizeName(c.w)) +
    (c.extra ? ' <span class="pill">' + tx('bonus') + '</span>' : '') +
    (c.shrunk ? ' <span class="pill">' + tx('small') + '</span>' : '') +
    '</div>' +
    '<h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2>' +
    (isR
      ? '<div class="setHero dot" aria-label="' +
        tx('set {n} of {m}', { n: Math.min(rd + 1, rn), m: rn }) +
        '">' +
        tx('SET') +
        ' ' +
        Math.min(rd + 1, rn) +
        '/' +
        rn +
        '</div>'
      : '') +
    (valueText(c) ? '<p class="tv">' + esc(valueText(c)) + '</p>' : '') +
    '<p class="det">' +
    esc(i.d) +
    '</p>' +
    (isR ? repBarHTML(c) : isCnt ? nowCounterHTML(c) : hasC ? nowChecksHTML(c) : '') +
    insideHTML(c) +
    kit(c) +
    '</div><div class="nr">' +
    '<div class="ringbox" id="rb"><svg viewBox="0 0 220 220" id="ticks">' +
    DIAL_TICKS_SVG +
    '<path class="hv" id="hv" d="M104 -2 L116 -2 L110 9 Z"/></svg><div class="tip" id="tip"></div>' +
    '<div class="c"><div><div class="clock" id="clock">' +
    fmt(rem) +
    '</div><div class="adj"><button id="minus" aria-label="' +
    tx('5 minutes less') +
    '">−5</button>' +
    (countsUp(c) ? '~' : '') +
    tx('{n} min', { n: c.m }) +
    '<button id="plus" aria-label="' +
    tx('5 minutes more') +
    '">+5</button></div></div></div></div>' +
    '</div><div class="acts">' +
    openHTML(c) +
    '<button class="w" id="tbtn">' +
    (running ? '❚❚ ' + t('pauseTimer') : own ? '▶ ' + t('resumeTimer') : '▶ ' + t('startTimer')) +
    '</button><button class="p" id="done">' +
    (isTick ? '✓ ' + tx('Tick done') : doneLbl) +
    '</button><button id="skip">' +
    (isR && c.repsDone ? t('stopHere') : t('skipBtn')) +
    '</button></div>' +
    (play
      ? '<div class="playFoot"><button id="pEdit">' +
        esc(t('editPlan')) +
        '</button><button id="pAdd">' +
        esc(t('addNext')) +
        '</button></div>'
      : '') +
    '</div>'
  const finish = () => {
    const snap = snapshotForUndo(c)
    if (isR) repDone(c)
    else markDone(c)
    showPlayDoneUndo(c, snap)
  }
  $('done').onclick = finish
  bindKit(el, c)
  bindOpen(el, () => beginNow(c))
  bindInside(el)
  if (isPlay()) bindNowSwipe(q('.nowc', el), c, finish)
  el.querySelectorAll<HTMLButtonElement>('.ncntBtns button').forEach(b => {
    b.onclick = () => {
      const res = addCount(c, Number(b.dataset.cd || 0))
      if (res === 'completed') return finish()
      save()
      render()
    }
  })
  el.querySelectorAll<HTMLElement>('.nchk').forEach(b => {
    b.onclick = () => {
      tickStep(c, +b.dataset.ci!)
    }
  })
  if ($('nowT')) $('nowT').onclick = toggleNow
  if ($('pEdit')) $('pEdit').onclick = () => setMode('edit')
  if ($('pAdd')) $('pAdd').onclick = () => openAdd(spontaneousAfterId(D().items, c.id))
  bindRing(c)
  setTicks(countsUp(c) ? c.m * 60000 : rem)
  $('skip').onclick = openSkip
  $('tbtn').onclick = toggleTimer
  $('minus').onclick = () => {
    c.m = Math.max(5, c.m - 5)
    save()
    if (S.timer && S.timer.id === tid(c)) rearmTimerForDuration(c.m)
    else syncTabTitle()
    render()
  }
  $('plus').onclick = () => {
    c.m += 5
    save()
    if (S.timer && S.timer.id === tid(c)) rearmTimerForDuration(c.m)
    else syncTabTitle()
    render()
  }
}

export function renderNow() {
  syncTabTitle()
  const d = D(),
    el = $('now'),
    c = cur(),
    onToday = isViewingToday()
  if (onToday && S.rest && (!c || S.rest.itemId !== c.id || !d.startedAt)) stopRest()
  const resting = !!(onToday && isPlay() && S.rest && c && S.rest.itemId === c.id)
  const key = nowRenderKey(d, c, resting)
  syncEndBar()
  if (el.dataset.key === key && !key.startsWith('pre|')) return paintNext()
  el.dataset.key = key
  fitScan(el)
  // another day, or the plan creator: nothing runs there, and the banner under the plan header says where you are
  if (!onToday) {
    el.innerHTML = ''
    return
  }
  if (isPlay()) {
    const playState = classifyPlayState({ items: d.items, startedAt: d.startedAt, hasRest: resting })
    if (playState === 'empty') {
      renderPlayEmpty(el)
      return
    }
    if (playState === 'completed') {
      renderPlayCompleted(el, d)
      return
    }
  }
  // Edit plans: the task going on, its clock and its buttons are in Play
  if (onEditToday() && d.startedAt) return void (el.innerHTML = '')
  if (!d.startedAt) {
    const td = todo()
    if (isPlay()) {
      const first = td[0]
      if (first && shouldShowBeginDay()) return renderBeginDay(el)
      if (!first) {
        renderPlayEmpty(el)
        return
      }
      const fi = info(first),
        p = project()
      el.innerHTML =
        '<div class="card nowc readyPlay focusStage" role="region" aria-label="' +
        tx('Ready to start your day') +
        '">' +
        '<span class="crn"></span>' +
        companionSlotHTML('idle') +
        '<div class="rpMain">' +
        '<h2>' +
        (first.ic ? '<span class="ic">' + esc(first.ic) + '</span> ' : '') +
        esc(fi.t) +
        '</h2>' +
        '<div class="focusClkWrap"><div class="clock focusClk">' +
        fmt(first.m * 60000) +
        '</div><div class="focusMeta">' +
        tx(td.length === 1 ? '{n} task' : '{n} tasks', { n: td.length }) +
        ' · ' +
        tx('done by {t} if you start now', { t: doneBySpan(finish(p).tasks) }) +
        '</div></div></div>' +
        '<div class="rpActs">' +
        '<button type="button" class="p focusMain" id="startDayBtn"><span class="fIco" aria-hidden="true">' +
        PX_PLAY_ICO +
        '</span><span>' +
        tx('Start {name}', { name: esc(fi.t) }) +
        '</span></button>' +
        focusOpenRow(first) +
        focusSubRowHTML() +
        '</div>' +
        '</div>'
      $('startDayBtn').onclick = () => {
        unlockAudio()
        start()
        autoTimer()
        render()
      }
      bindOpen(el, () => $('startDayBtn')?.click())
      $('focusAi').onclick = () => openTalk('change')
      $('focusMore').onclick = () => openFocusMenu(first)
      return
    }
    // unsaved changes: saving them comes first (features/edit/editBar.ts)
    if (editDirty() && onEditToday()) return void (el.innerHTML = '')
    el.innerHTML = td.length
      ? '<button type="button" class="goPlay" id="goPlay">' + esc(tx('Start my day')) + ' →</button>'
      : ''
    if (td.length) $('goPlay').onclick = () => setMode('play')
    return
  }
  if (!c) {
    const state = classifyPlayState({ items: d.items, startedAt: d.startedAt })
    el.innerHTML =
      state === 'empty' ? '' : '<div class="card end"><h2>' + esc(t('doneForToday')) + '</h2></div>'
    return
  }
  if (resting && S.rest) {
    renderRestCard(el, c, S.rest)
    return addAdjust(el)
  }
  const own = !!(S.timer && S.timer.id === tid(c)),
    running = own && !!S.timer!.run,
    rem = shownMs(c),
    doneLbl = isRep(c) && repsDoneOf(c) + 1 < (c.reps || 0) ? t('setDoneBtn') : t('doneBtn')
  if (!full()) renderMiniNow(el, c, rem, own, running, doneLbl)
  else renderFullNow(el, c, rem, own, running, doneLbl)
  if (isPlay() && momentNow() === 'up') {
    // its time is over: the choices take the place of the usual buttons
    const card = q('.nowc', el)
    card.classList.add('ended')
    const html =
        '<div class="acts endActs" role="group" aria-label="' +
        esc(tx('What next?')) +
        '">' +
        choicesHTML('up', c) +
        '</div>',
      usual = card.querySelector('.acts')
    if (usual) usual.insertAdjacentHTML('beforebegin', html)
    else card.insertAdjacentHTML('beforeend', html)
    bindChoices(card)
  }
  if (isPlay()) addAdjust(el)
}
/** Under the card: changing the task going on and the next one, and "I'm behind". */
function addAdjust(el: HTMLElement) {
  el.insertAdjacentHTML('beforeend', adjustHTML())
  bindAdjust(el)
  paintNext()
}
/** The NOW card is one compact line in both modes; the ▾ opens the full card (remembered in settings). */
const full = () => !!S.set.nowOpen
/** Open the full NOW card, or fold it back to one line (edit mode; remembered in settings). */
function toggleNow() {
  S.set.nowOpen = !full()
  saveSet()
  renderNow()
  $('nowT')?.focus()
}
/** The links of the task's activity: as the user changed them, else the ones it ships with. */
const linksOf = (c: Item): [string, string][] => {
  const id = moduleIdOf(c),
    um = userModule(id)
  if (um) return (um.links || []).filter(l => /^https?:\/\//i.test(l.url)).map(l => [l.name, l.url])
  return KIT[c.k] || KIT[id] || []
}
const kitEntries = (c: Item): { t: string; u?: string; isTag?: boolean }[] => {
  const own = linksOf(c)
  const curTag = tagOf(S.set.tags, c)
  const modId = moduleIdOf(c)
  const key = tagKey(c, title(c))
  const qTags = quickTagsFor(S.set.tags && S.set.tags[key], key.startsWith('t:') ? modId : key)
  const out: { t: string; u?: string; isTag?: boolean }[] = []
  const seen = new Set<string>()
  const push = (t: string, u?: string, isTag = false) => {
    const sig = t.trim().toLowerCase()
    if (!sig || seen.has(sig)) return
    seen.add(sig)
    out.push({ t, u, isTag })
  }
  if (curTag?.u) push(curTag.t, curTag.u, true)
  for (const [n, u] of own) push(n, u, true)
  for (const q of qTags) {
    if (out.length >= 4) break
    push(q.t, q.u, true)
  }
  return out.slice(0, 4)
}
const kit = (c: Item) => {
  if (c.shrunk) return ''
  const L = kitEntries(c)
  if (!L.length) return ''
  return (
    '<div class="kit">' +
    L.map((x, i) =>
      x.u
        ? '<a href="' +
          esc(x.u) +
          '" target="_blank" rel="noopener" data-ki="' +
          i +
          '">' +
          esc(x.t) +
          ' ↗</a>'
        : '<button type="button" class="qkTag" data-ki="' + i + '">' + esc(x.t) + '</button>',
    ).join('') +
    '</div>'
  )
}
/** One-tap quick tag/link: opens any link, attaches the tag, and starts the task immediately. */
function bindKit(el: HTMLElement, c: Item) {
  const L = kitEntries(c)
  if (!L.length) return
  el.querySelectorAll<HTMLElement>('.kit [data-ki]').forEach(node => {
    node.onclick = () => {
      const entry = L[+node.dataset.ki!]
      if (!entry) return
      unlockAudio()
      if (!D().startedAt) start()
      const curTag = tagOf(S.set.tags, c)
      if (!curTag || curTag.t.toLowerCase() !== entry.t.toLowerCase()) {
        putTag(c, { t: entry.t, u: entry.u })
        save()
      }
      const isRunning = !!(S.timer && S.timer.id === tid(c) && S.timer.run)
      if (!isRunning) {
        if (S.timer && S.timer.id === tid(c)) toggleTimer()
        else autoTimer()
      }
      render()
    }
  })
}
/** Live 1-second update for the Play Focus progress bar. */
export function tickNow() {
  if (!isViewingToday() || !isPlay() || S.rest) return
  const c = cur()
  if (!c) return
  const bar = document.getElementById('fbar')
  if (!bar) return
  const own = !!(S.timer && S.timer.id === tid(c))
  if (typeOf(c) === 'counter') return
  bar.style.width = focusPct(c, own).toFixed(1) + '%'
}

/** Live 1-second update for an active Play-mode rest countdown. Plays one soft chime at 00:00, never auto-starts. */
export function tickRest() {
  if (!isViewingToday() || !isPlay() || !S.rest) return
  const r = S.rest,
    rem = restRemaining(r),
    ck = $('rclock'),
    bar = $('rbar')
  if (ck) ck.textContent = fmt(rem)
  if (bar) bar.style.width = restPct(r, rem).toFixed(1) + '%'
}

export const fmt = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}
