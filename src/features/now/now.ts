// The NOW card: current activity, timer ring, Done / Skip.
import { litPixels } from '../spine/row'
import { syncTips } from '../onboarding/tips'
import { insideOf } from '../../core/inside'
import { bindInside, insideHTML } from '../spine/insideRows'
import type { Day, Item } from '../../core/types'
import { breakDef } from '../../core/breaks'
import { breakWord } from './breakNow'
import { doneBySpan } from '../head/head'
import { KIT } from '../../core/content'
import {
  D,
  bedOf,
  cur,
  freeUntil,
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
import { freshness } from '../../core/fresh'
import { S } from '../../core/state'
import { quickTagsFor, tagKey, tagOf } from '../../core/tags'
import { putTag } from '../../core/useTags'
import { editDirty, save, saveSet } from '../../core/store'
import { hm, hmin, pad } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { unlockAudio } from '../../fx/sound'
import { PX_CHECK } from '../../fx/icons'
import { dismissRest, stopRest, toggleTimer } from '../spine/actions'
import { repsDoneOf } from '../../core/reps'
import { checksDone, hasChecks, toggleCheck } from '../../core/checklist'
import { autoTimer, render } from '../render'
import { openAdd } from '../sheets/add'
import { box, closeSheet, openRestartClock, openSheet } from '../sheets/sheet'
import { bindOpen, openHTML, openKey } from '../appOpen'
import { openPomodoro } from '../pomodoro/pomodoro'
import { bindRounds, roundsHTML } from './rounds'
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
  skipWord,
} from './adjust'
import { deepOn } from './deepFocus'
import { notifyOn, toggleNotify } from './notify'
import {
  asksWake,
  bindWake,
  firstEmpty,
  isNewHere,
  onlyBegun,
  planMyself,
  renderBeginDay,
  shouldShowBeginDay,
  wakeLine,
} from './beginDay'
import { waitsForPlan } from '../io/talk'
import { bindWays, pasteLink, waysHtml } from '../io/ways'
import { openTalk } from '../io/talk'
import { openClear } from '../clearDay/clearDay'
import { bindWaitActs, waitActs } from '../edit/playLine'
import { classifyPlayState } from './playStates'
import { summaryOf } from './summary'
import { finishWithUndo, tickStep } from './undoDone'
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
const PX_MORE_ICO =
  '<svg viewBox="0 0 14 14" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><rect x="1" y="6" width="2" height="2"/><rect x="6" y="6" width="2" height="2"/><rect x="11" y="6" width="2" height="2"/></svg>'

/** ⋯ beside + Add and Log: everything else that can be done with the task going on (drawn by plusNow.ts). */
export const focusMoreHTML = () =>
  todo().length
    ? '<button type="button" class="pnBtn focusMoreBtn" id="focusMore" aria-haspopup="dialog" aria-label="' +
      esc(tx('More')) +
      '" title="' +
      esc(tx('More')) +
      '">' +
      PX_MORE_ICO +
      '</button>'
    : ''
export function openFocusMore() {
  const c = cur() ?? todo()[0] ?? null
  openFocusMenu(c, { resting: !!S.rest && S.rest.itemId === c?.id })
}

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
/** How long a bar is: it is scaled, not made wider, so the page isn't laid out again every second. */
const barAt = (pct: number) => (pct / 100).toFixed(3)
const setScale = (bar: HTMLElement, pct: number) => {
  const v = barAt(pct) + ' 1'
  if (bar.style.scale !== v) bar.style.scale = v
}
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
    optNow = !!(c && isOptional(c, d.blocks)),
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
        '</div>' +
        roundsHTML(c, '') +
        '<div class="fmGrid">' +
        '<button type="button" id="fmSkip">' +
        esc(skipWord(c)) +
        '</button><button type="button" id="fmLater">' +
        esc(tx('Later')) +
        '</button><button type="button" id="fmOpt">' +
        esc(optNow ? tx('Must-do') : tx('Optional')) +
        '</button><button type="button" id="fmBehind">' +
        esc(tx('I’m behind')) +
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
      ? '<button type="button" id="fmReset">' + esc(tx('Clear day')) + '</button>'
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
    '<h4>' +
    head +
    '</h4>' +
    (c ? kit(c) : '') +
    '<div class="fmSec"><div class="lab">' +
    esc(tx('Timer')) +
    '</div><div class="fmGrid">' +
    timerBtns +
    '<button type="button" id="fmDeep" aria-pressed="' +
    deepOn() +
    '">' +
    esc(tx('Deep focus')) +
    ' · <b>' +
    esc(tx(deepOn() ? 'On' : 'Off')) +
    '</b></button></div></div>' +
    taskBtns +
    planBtns +
    '</div>'

  openSheet()
  if (c) bindKit(box, c)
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
  const deepBtn = $('fmDeep')
  deepBtn.onclick = () => {
    S.set.deep = !deepOn()
    saveSet()
    deepBtn.setAttribute('aria-pressed', String(deepOn()))
    deepBtn.querySelector('b')!.textContent = tx(deepOn() ? 'On' : 'Off')
  }
  const fm = document.getElementById('fmSkip')?.closest('.fmSec')
  if (c && fm) bindRounds(c, fm)
  const sBtn = document.getElementById('fmSkip')
  if (sBtn) sBtn.onclick = runAfter(() => runAdjust('skip', c!))
  const lBtn = document.getElementById('fmLater')
  if (lBtn && c) lBtn.onclick = runAfter(() => runAdjust('later', c))
  const oBtn = document.getElementById('fmOpt')
  if (oBtn && c) oBtn.onclick = runAfter(() => runAdjust('opt', c))
  const bBtn = document.getElementById('fmBehind')
  if (bBtn) bBtn.onclick = openBehind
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
  if (clrBtn) clrBtn.onclick = runAfter(() => openClear())
  const aiBtn = document.getElementById('fmAi')
  if (aiBtn) aiBtn.onclick = () => openTalk('change')
  const eBtn = document.getElementById('fmEdit')
  if (eBtn) eBtn.onclick = runAfter(() => setMode('edit'))
}

function nowRenderKey(d: Day, c: Item | null, resting: boolean) {
  const vd = viewDate()
  if (!isViewingToday()) return 'other-day'
  const play = isPlay()
  if (play) {
    const playState = classifyPlayState({ items: d.items, startedAt: d.startedAt, hasRest: resting })
    if (playState === 'empty' || (playState === 'completed' && onlyBegun()))
      return [
        'play-empty',
        vd,
        shouldShowBeginDay(),
        asksWake(),
        d.wokeAt,
        d.items.length,
        waitsForPlan(),
        editDirty(),
        curLang(),
      ].join('|')
    if (playState === 'completed') {
      const sum = summaryOf(d)
      return (
        'play-done|' +
        asksMore(d) +
        '|' +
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
    (full() ? '|open' : '|mini')
  )
}

/** Play mode Empty Plan State: zero tasks scheduled for today, with direct paths to add tasks or return to Edit mode. */
function renderPlayEmpty(el: HTMLElement) {
  if (shouldShowBeginDay() || onlyBegun()) {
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
    (firstEmpty()
      ? '<h2>' + esc(tx('What is on today?')) + '</h2>'
      : emptyHTML('tree', tx(waits ? 'Your plan in Edit is not saved yet' : 'Nothing planned today'))) +
    '</div>' +
    (waits ? '<div class="peWait">' + waitActs() + '</div>' : waysHtml('peSelf') + pasteLink()) +
    '</div>'
  if (waits) bindWaitActs(el)
  else bindWays(el, planMyself)
}

/** The very first task is done and nothing else is planned: a warm word, and what comes next. Asked until it is answered. */
const asksMore = (d: Day) =>
  isNewHere() && !S.set.tips?.more && d.items.filter(i => i.status !== 'dropped' && !i.draft).length === 1

function renderFirstDone(el: HTMLElement, d: Day) {
  const it = d.items.find(i => i.status === 'done')!
  el.innerHTML =
    '<div class="card nowc playEmpty firstDone" role="region" aria-label="' +
    esc(tx('What else is on today?')) +
    '"><div class="fdTop"><span class="pdChk" aria-hidden="true">' +
    PX_CHECK +
    '</span><p><b>' +
    esc(tx('That’s your first one done.')) +
    '</b><span>' +
    esc([it.ic, title(it)].filter(Boolean).join(' ')) +
    '</span></p></div><h2>' +
    esc(tx('What else is on today?')) +
    '</h2>' +
    waysHtml('fdSelf') +
    '<button type="button" class="wayPaste" id="fdEnd">' +
    esc(tx('That’s all')) +
    '</button></div>'
  bindWays(el, planMyself)
  $('fdEnd').onclick = () => {
    S.set.tips = { ...S.set.tips, more: Date.now() }
    saveSet()
    render()
  }
}

/** Everything is done: when, how it fits the evening, and what the day was, in one line. + Add stands under it. */
function renderPlayCompleted(el: HTMLElement, d: Day) {
  if (asksMore(d)) return renderFirstDone(el, d)
  const sum = summaryOf(d),
    side = gapsOf(daySessions(d.date)).sidetracked,
    time = hm(sum.finishMs),
    line = [
      tx(sum.doneCount === 1 ? '{n} task' : '{n} tasks', { n: sum.doneCount }),
      sum.durationLabel,
      side >= 5 ? tx('{t} for other things', { t: hmin(side) }) : '',
      sum.droppedCount > 0 ? tx('{n} skipped', { n: sum.droppedCount }) : '',
    ]
  el.innerHTML =
    '<div class="card nowc playDone status-' +
    sum.status +
    '" role="region" aria-label="' +
    tx('All tasks completed') +
    '"><span class="crn"></span>' +
    companionSlotHTML('done') +
    '<div class="pdTop"><span class="pdChk" aria-hidden="true">' +
    PX_CHECK +
    '</span><div class="pdTime dot" aria-label="' +
    tx('Finished at {t}', { t: esc(time) }) +
    '">' +
    esc(time) +
    '</div><h2>' +
    esc(t('doneForToday')) +
    '</h2><p class="saying">' +
    esc(line.filter(Boolean).join(' · ')) +
    '</p>' +
    (sum.targetMs != null
      ? '<span class="pdDelta ' + sum.status + '">' + esc(tx(sum.statusLabel, { t: sum.span })) + '</span>'
      : '') +
    '</div></div>'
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
    // the next thing has a fixed time hours away: the time until then is the person's own
    free = r.waiting ? freeUntil(c) : undefined,
    asks = free ? tx('Free until {t}', { t: hm(free) }) : tx('What next?'),
    acts = free
      ? '<button type="button" data-ch="go" data-free>' + esc(tx('Start early')) + '</button>'
      : choicesHTML(over ? 'over' : 'choose', c),
    pct = restPct(r, rRem),
    rn = c.reps || rounds(c).n,
    rd = c.reps ? repsDoneOf(c) : roundsDone(c)
  const bDef = r.kind === 'break' ? breakDef(r.breakKind) : null
  const nextLbl =
    r.kind === 'rep' ? tx('NEXT: ROUND {n}/{m}', { n: Math.min(rd + 1, rn), m: rn }) : tx('NEXT UP')
  const goLbl =
    '▶ ' +
    (r.kind === 'rep'
      ? tx('Start round {n}', { n: Math.min(rd + 1, rn) })
      : tx('Start {name}', { name: esc(i.t) }))
  const restTitle = tx(r.kind === 'rep' ? 'Rest' : bDef?.name || 'Break').toUpperCase()
  const nextName =
    (c.ic ? esc(c.ic) + ' ' : '') +
    esc(i.t) +
    (r.kind === 'rep' ? ' · ' + tx('round {n}/{m}', { n: Math.min(rd + 1, rn), m: rn }) : '')
  // the rest is one compact line too, like the NOW line: kind, what's next, countdown, Go and Skip
  if (!full()) {
    const play = isPlay()
    if (play) {
      el.innerHTML =
        '<div class="card nowc mini resting focusStage' +
        (over ? ' over' : '') +
        (r.waiting ? '' : ' onbrk') +
        '"><span class="crn"></span>' +
        companionSlotHTML('rest') +
        // while it runs the break is what is going on, and the task is what comes after it
        (r.waiting
          ? '<span class="kind">' + asks + '</span><b class="mt">' + nextName + '</b>'
          : '<b class="mt restWord">' +
            breakDef(r.breakKind).icon +
            esc(over ? tx('Break is over') : breakWord(r)) +
            '</b>') +
        // while it asks, no break is running: nothing to count down
        (r.waiting
          ? ''
          : '<div class="focusClkWrap"><span class="clock focusClk" id="rclock">' +
            fmt(rRem) +
            '</span><div class="ftrack"><i id="rbar" style="scale:' +
            barAt(pct) +
            ' 1"></i></div></div><p class="restNext">' +
            tx('then {name}', { name: '<b>' + nextName + '</b>' }) +
            '</p>') +
        (ask
          ? '<div class="acts endActs">' + acts + '</div>'
          : '<button class="p focusMain" id="rGo" aria-label="' +
            goLbl.replace('▶ ', '') +
            '">▶ ' +
            (r.kind === 'rep'
              ? tx('Start round {n}', { n: Math.min(rd + 1, rn) })
              : tx('Start {name}', { name: esc(i.t) })) +
            '</button>') +
        '</div>'
      bindChoices(el)
      if ($('rGo')) $('rGo').onclick = () => dismissRest(true)
      return
    }
    el.innerHTML =
      '<div class="card nowc mini resting' +
      (over ? ' over' : '') +
      '"><span class="crn"></span><span class="kind">&gt; ' +
      (r.waiting ? asks : over ? tx('READY') : restTitle) +
      '</span><b class="mt">' +
      (r.kind === 'rep' ? tx('round {n}/{m}', { n: Math.min(rd + 1, rn), m: rn }) : tx('next:') + ' ') +
      (r.kind === 'rep' ? '' : (c.ic ? esc(c.ic) + ' ' : '') + esc(i.t)) +
      '</b>' +
      (r.waiting ? '' : '<span class="clock" id="rclock">' + fmt(rRem) + '</span>') +
      (ask
        ? acts
        : '<button class="p" id="rGo" aria-label="' +
          goLbl.replace('▶ ', '') +
          '">▶ ' +
          (r.kind === 'rep' ? tx('Start round {n}', { n: Math.min(rd + 1, rn) }) : tx('Start')) +
          '</button>' +
          '<button class="w" id="rPlus" aria-label="' +
          tx('Add 1 minute of rest') +
          '">+' +
          tx('{n} min', { n: 1 }) +
          '</button>') +
      '<button class="nowT" id="nowT" aria-expanded="false" aria-label="' +
      tx('Show the full card') +
      '">▾</button>' +
      '<i class="mbar"><i id="rbar" style="scale:' +
      barAt(pct) +
      ' 1"></i></i></div>'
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
    // while it asks, no break is running
    (r.waiting ? '' : restTitle + ' · ') +
    nextLbl +
    '</div><div class="setHero dot">' +
    (r.waiting
      ? asks
      : over
        ? tx('READY')
        : r.kind === 'rep'
          ? restTitle + ' · ' + Math.min(rd + 1, rn) + '/' + rn
          : restTitle) +
    '</div><h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2><p class="saying">' +
    (r.waiting
      ? ''
      : over
        ? tx('Break is over')
        : r.kind === 'rep'
          ? tx(c.reps ? '{n} min rest between rounds' : '{n} min break between rounds', { n: r.minutes })
          : (bDef && r.breakKind && r.breakKind !== 'break' ? tx(bDef.prompt) + ' · ' : '') +
            tx('{n} min break before this task', { n: r.minutes })) +
    '</p></div>' +
    '<div class="restDial">' +
    (r.waiting
      ? ''
      : '<div class="clock" id="rclock">' +
        fmt(rRem) +
        '</div><div class="rtrack"><i id="rbar" style="scale:' +
        barAt(pct) +
        ' 1"></i></div>') +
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
    '<div class="playFoot fg"><button id="pEdit">' +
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
  const finish = () => finishWithUndo(c)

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
          '<div class="ftrack"><i id="fbar" style="scale:' +
          barAt(pct) +
          ' 1"></i></div>' +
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
            // a fixed time that is still to come: it is not its turn yet
            (!own && c.at && c.at > Date.now() + 60_000
              ? '<div class="focusMeta">' + esc(tx('starts at {t}', { t: hm(c.at) })) + '</div>'
              : '') +
            '<div class="ftrack"><i id="fbar" style="scale:' +
            barAt(pct) +
            ' 1"></i></div>' +
            '</div>'

    const actionsHTML =
      isCnt || isTick
        ? '<div class="focusActs single"><button type="button" class="p focusMain" id="done">' +
          (isTick ? '✓ ' + tx('Done') : doneLbl) +
          '</button></div>'
        : '<div class="focusActs">' +
          '<button type="button" class="p focusMain focusPlayBtn" id="tbtn" aria-pressed="' +
          running +
          '"><span class="fIco" aria-hidden="true">' +
          (running ? PX_PAUSE_ICO : PX_PLAY_ICO) +
          '</span><span>' +
          esc(tx(running ? 'Pause' : own ? 'Resume' : 'Start')) +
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
      '</div>'

    $('done').onclick = finish
    const playBtn = document.getElementById('tbtn')
    if (playBtn) playBtn.onclick = toggleTimer
    bindOpen(el, () => beginNow(c))
    const clk = document.getElementById('clockBtn') ?? document.getElementById('clock')
    if (clk && clk.tagName === 'BUTTON') clk.onclick = toggleTimer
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
    (isTick ? '✓ ' + tx('Done') : doneLbl) +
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
    tx('Rounds done') +
    '" aria-valuemin="0" aria-valuemax="' +
    rn +
    '" aria-valuenow="' +
    rd +
    '" aria-valuetext="' +
    tx('{n} of {m} rounds done', { n: rd, m: rn }) +
    '">' +
    repSegs(rn, rd, rd, inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0) +
    '</div><div class="rprogl"><span>' +
    tx('round {n} of {m}', { n: Math.min(rd + 1, rn), m: rn }) +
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
    (tp === 'tick'
      ? ' '
      : ' <span class="tbadge tb-' +
        tp +
        '">' +
        TYPE_META[tp].mark +
        ' ' +
        esc(tx(TYPE_META[tp].label)) +
        '</span> ') +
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
        tx('round {n} of {m}', { n: Math.min(rd + 1, rn), m: rn }) +
        '">' +
        tx('ROUND') +
        ' ' +
        Math.min(rd + 1, rn) +
        '/' +
        rn +
        '</div>'
      : '') +
    (valueText(c) ? '<p class="tv">' + esc(valueText(c)) + '</p>' : '') +
    '<p class="saying">' +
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
    (isTick ? '✓ ' + tx('Done') : doneLbl) +
    '</button><button id="skip">' +
    esc(skipWord(c)) +
    '</button></div>' +
    (play
      ? '<div class="playFoot fg"><button id="pEdit">' +
        esc(t('editPlan')) +
        '</button><button id="pAdd">' +
        esc(t('addNext')) +
        '</button></div>'
      : '') +
    '</div>'
  const finish = () => finishWithUndo(c)
  $('done').onclick = finish
  bindKit(el, c)
  bindOpen(el, () => beginNow(c))
  bindInside(el)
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
  $('skip').onclick = () => runAdjust('skip', c)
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
  const key = nowRenderKey(d, c, resting) + '|' + freshness()
  syncEndBar()
  syncTips()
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
    if (playState === 'empty' || (playState === 'completed' && onlyBegun())) {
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
        '</div>' +
        wakeLine() +
        '</div>'
      bindWake(el)
      $('startDayBtn').onclick = () => {
        unlockAudio()
        start()
        autoTimer()
        render()
      }
      bindOpen(el, () => $('startDayBtn')?.click())
      return
    }
    el.innerHTML = ''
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
    '<div class="fg kit">' +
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
  setScale(bar, focusPct(c, own))
  const px = own ? document.querySelector<HTMLElement>('#list > .row.cur > .it > .lfPx') : null,
    lit = String(litPixels(c))
  if (px && px.style.getPropertyValue('--lit') !== lit) px.style.setProperty('--lit', lit)
}

/** Live 1-second update for an active Play-mode rest countdown. Plays one soft chime at 00:00, never auto-starts. */
export function tickRest() {
  if (!isViewingToday() || !isPlay() || !S.rest) return
  const r = S.rest,
    rem = restRemaining(r),
    ck = $('rclock'),
    bar = $('rbar')
  if (ck) ck.textContent = fmt(rem)
  if (bar) setScale(bar, restPct(r, rem))
}

export const fmt = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  // left running for hours: "+491:06" says nothing
  if (neg && s >= 3600) return '+' + Math.floor(s / 3600) + 'h' + pad(Math.floor((s % 3600) / 60)) + 'm'
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}
