// The NOW card: current activity, timer ring, Done / Skip.
import type { Day, Item } from '../../core/types'
import { breakDef } from '../../core/breaks'
import { KIT } from '../../core/content'
import {
  D,
  bedOf,
  cur,
  elapsed,
  inRep,
  info,
  isPlay,
  isRep,
  isViewingToday,
  project,
  restDef,
  tid,
  todo,
  viewDate,
} from '../../core/plan'
import { isRestOver, restRemaining, spontaneousAfterId, type RestState } from '../../core/play'
import { simTimerProgress, simTimerRemaining } from '../../core/onboarding'
import { S } from '../../core/state'
import { save, saveSet, writeRest } from '../../core/store'
import { hm, pad, parseLocalDate } from '../../core/time'
import { $, esc } from '../../core/util'
import { ding, unlockAudio } from '../../fx/sound'
import { PX_CHECK } from '../../fx/icons'
import { dismissRest, markDone, repDone, stopRest, toggleTimer } from '../spine/actions'
import { repsDoneOf } from '../../core/reps'
import { checksDone, hasChecks, toggleCheck } from '../../core/checklist'
import { autoTimer, render } from '../render'
import { openAdd } from '../sheets/add'
import { openStarter } from '../sheets/starter'
import { openSkip } from '../sheets/sheet'
import { curLang, t } from '../settings/lang'
import { openWake } from '../spine/caps'
import { getSimTimerState } from '../onboarding/quest'
import { setMode } from '../spine/mode'
import { goToToday } from '../spine/scale'
import { repSegs, start } from '../spine/tree'
import { moduleIdOf, sizeName, userModule, valueText } from '../../core/modules'
import { pips } from '../modules/modules'
import { classifyPlayState, summarizeCompletedDay } from './playStates'

/**
 * The scan band moves in whole 4px steps: its travel (the card's height rounded up to 4px, plus the band) and the
 * number of steps follow the card's size. Set on #now, so every NOW card drawn into it inherits them.
 */
let scanRO: ResizeObserver | null = null
function fitScan(el: HTMLElement) {
  if (scanRO || typeof ResizeObserver === 'undefined') return
  scanRO = new ResizeObserver(() => {
    const c = el.querySelector<HTMLElement>('.nowc')
    if (!c) return
    const b = parseFloat(getComputedStyle(c).getPropertyValue('--scan-b')) || 104,
      d = Math.ceil(c.offsetHeight / 4) * 4 + b
    el.style.setProperty('--scan-d', d + 'px')
    el.style.setProperty('--scan-n', String(d / 4))
  })
  scanRO.observe(el)
}
const i0 = (c: Item) => info(c).t + '|' + valueText(c)
const restPct = (r: RestState, rem: number) =>
  Math.max(0, Math.min(100, (1 - Math.max(0, rem) / (r.minutes * 60000 || 1)) * 100))

function nowRenderKey(d: Day, c: Item | null, resting: boolean) {
  const vd = viewDate()
  if (!isViewingToday()) {
    const td = todo()
    return 'future|' + vd + '|' + td.length + '|' + (td.length ? hm(project().end) : '') + '|' + curLang()
  }
  const play = isPlay()
  if (play) {
    const playState = classifyPlayState({ items: d.items, startedAt: d.startedAt, hasRest: resting })
    if (playState === 'empty') return 'play-empty|' + vd + '|' + curLang()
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
        curLang()
      )
    }
  }
  if (!d.startedAt) {
    const td = todo(),
      first = td[0],
      sim = getSimTimerState()
    return (
      'pre|' +
      vd +
      '|' +
      (play ? 'play' : 'edit') +
      '|' +
      (sim ? 'sim:' + sim.item.id : 'nosim') +
      '|' +
      td.length +
      '|' +
      (first ? first.id + ':' + i0(first) + ':' + first.m : '') +
      '|' +
      (td.length ? hm(project().end) : '') +
      '|' +
      (S.set.wake === false ? 'nw' : 'w') +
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
    (c.checks || []).map(x => (x.ok ? '1' : '0') + x.t).join(',') +
    '|' +
    c.m +
    '|' +
    (c.shrunk ? 1 : 0) +
    '|' +
    i0(c) +
    '|' +
    (S.timer && S.timer.id === tid(c) ? (S.timer.run ? 'r' : 'p') : '-') +
    '|' +
    (resting ? 'rest:' + S.rest!.kind + ':' + S.rest!.minutes + ':' + (S.rest!.rang ? 1 : 0) : 'act') +
    (play ? '|play' : '|edit') +
    '|' +
    curLang() +
    (full() ? '|open' : '|mini')
  )
}

/** Play mode Empty Plan State: zero tasks scheduled for today, with direct paths to add tasks or return to Edit mode. */
function renderPlayEmpty(el: HTMLElement) {
  el.innerHTML =
    '<div class="card nowc playEmpty" role="region" aria-label="Empty plan in Play mode">' +
    '<span class="crn"></span>' +
    '<div class="peHead">' +
    '<div class="kind">&gt; PLAY · EMPTY PLAN</div>' +
    '<div class="peHero dot" aria-hidden="true">0 TASKS</div>' +
    '<h2>Nothing scheduled for today</h2>' +
    '<p class="det">Add your first task to start the clock, or switch to Edit mode to shape the day.</p>' +
    '</div>' +
    '<div class="peActs">' +
    '<button type="button" class="p" id="peAdd">+ Add tasks</button>' +
    '<button type="button" class="peSubBtn" id="pePick">+ Pick activity</button>' +
    '<button type="button" class="peSubBtn" id="peEdit">' +
    esc(t('editMode')) +
    '</button>' +
    '</div>' +
    '</div>'
  $('peAdd').onclick = () => openStarter()
  $('pePick').onclick = () => openAdd()
  $('peEdit').onclick = () => setMode('edit')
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
  const taskWord = sum.doneCount === 1 ? 'task' : 'tasks'
  const subline =
    'All ' +
    sum.doneCount +
    ' planned ' +
    taskWord +
    ' finished' +
    (sum.droppedCount > 0 ? ' · ' + sum.droppedCount + ' skipped' : '')
  const targetLabel =
    sum.targetKind === 'bedtime' ? 'bedtime' : sum.targetKind === 'planned' ? 'target' : 'progress'
  const targetVal = sum.targetMs != null ? hm(sum.targetMs) : '100%'
  const targetUnit = sum.shortDelta

  el.innerHTML =
    '<div class="card nowc playDone status-' +
    sum.status +
    '" role="region" aria-label="All tasks completed">' +
    '<span class="crn"></span>' +
    '<div class="pdTop">' +
    '<div class="kind"><span class="pdChk" aria-hidden="true">' +
    PX_CHECK +
    '</span><span>&gt; PLAY · ' +
    esc(sum.badge) +
    '</span></div>' +
    '<div class="pdHeroRow">' +
    '<div class="pdTime dot" aria-label="Finished at ' +
    esc(finishTime) +
    '">' +
    esc(finishTime) +
    '</div>' +
    '<span class="pdDelta ' +
    sum.status +
    '">' +
    esc(sum.statusLabel) +
    '</span>' +
    '</div>' +
    '<h2>' +
    esc(t('doneForToday')) +
    '</h2>' +
    '<p class="det">' +
    esc(subline) +
    '</p>' +
    '</div>' +
    '<div class="pdStats" aria-label="Completed day summary">' +
    '<div class="pdStat">' +
    '<span class="pdLbl">completed</span>' +
    '<b class="pdVal dot">' +
    sum.doneCount +
    '</b>' +
    '<span class="pdUnit">' +
    taskWord +
    '</span>' +
    '</div>' +
    '<div class="pdStat">' +
    '<span class="pdLbl">total time</span>' +
    '<b class="pdVal dot">' +
    esc(sum.durationLabel) +
    '</b>' +
    '<span class="pdUnit">logged</span>' +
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
    '<button type="button" class="p" id="pdAdd">+ Add spontaneous task</button>' +
    '<button type="button" class="pdSubBtn" id="pdEdit">' +
    esc(t('editPlan')) +
    '</button>' +
    '</div>' +
    '</div>'
  $('pdAdd').onclick = () => openAdd(undefined)
  $('pdEdit').onclick = () => setMode('edit')
}

/** Play mode rest countdown (between reps or between cards): counts down to 0, then waits for Go. */
function renderRestCard(el: HTMLElement, c: Item, r: RestState) {
  const i = info(c),
    rRem = restRemaining(r),
    over = isRestOver(r),
    pct = restPct(r, rRem),
    rn = c.reps || 0,
    rd = repsDoneOf(c)
  const bDef = r.kind === 'break' ? breakDef(r.breakKind) : null
  const nextLbl = r.kind === 'rep' ? 'SET ' + Math.min(rd + 1, rn) + '/' + rn + ' NEXT' : 'NEXT UP'
  const goLbl = r.kind === 'rep' ? '▶ Go · start set ' + Math.min(rd + 1, rn) : '▶ Go · start ' + esc(i.t)
  const restTitle = r.kind === 'rep' ? 'REST' : (bDef?.name || 'BREAK').toUpperCase()
  // the rest is one compact line too, like the NOW line: kind, what's next, countdown, Go and Skip
  if (!full()) {
    el.innerHTML =
      '<div class="card nowc mini resting' +
      (over ? ' over' : '') +
      '"><span class="crn"></span><span class="kind">&gt; ' +
      (over ? 'READY' : restTitle) +
      '</span><b class="mt">' +
      (r.kind === 'rep' ? 'set ' + Math.min(rd + 1, rn) + '/' + rn : 'next: ') +
      (r.kind === 'rep' ? '' : (c.ic ? esc(c.ic) + ' ' : '') + esc(i.t)) +
      '</b><span class="clock" id="rclock">' +
      fmt(rRem) +
      '</span><button class="w" id="rGo" aria-label="' +
      goLbl.replace('▶ ', '') +
      '">▶ Go</button>' +
      (over ? '' : '<button class="w" id="rSkip">skip</button>') +
      '<button class="nowT" id="nowT" aria-label="Open the full card">+</button>' +
      '<i class="mbar"><i id="rbar" style="width:' +
      pct.toFixed(1) +
      '%"></i></i></div>'
    $('rGo').onclick = () => dismissRest(true)
    if ($('rSkip')) $('rSkip').onclick = () => dismissRest(false)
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
    (over ? 'READY' : r.kind === 'rep' ? 'REST · ' + Math.min(rd + 1, rn) + '/' + rn : restTitle) +
    '</div><h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2><p class="det">' +
    (over
      ? 'Rest finished — tap Go when you’re ready.'
      : r.kind === 'rep'
        ? r.minutes + ' min rest between sets'
        : (bDef && r.breakKind && r.breakKind !== 'break' ? bDef.prompt + ' · ' : '') +
          r.minutes +
          ' min break before this activity') +
    '</p></div>' +
    '<div class="restDial"><div class="clock" id="rclock">' +
    fmt(rRem) +
    '</div><div class="rtrack"><i id="rbar" style="width:' +
    pct.toFixed(1) +
    '%"></i></div>' +
    '<div class="adj"><button id="rPlus" aria-label="Add 1 minute of rest">+1 min rest</button></div></div>' +
    '<div class="acts"><button class="p w" id="rGo">' +
    goLbl +
    '</button>' +
    (over ? '' : '<button class="w" id="rSkip">Skip rest</button>') +
    '</div>' +
    '<div class="playFoot"><button id="pEdit">edit plan</button><button id="pAdd">+ Add next</button></div></div>'
  $('rGo').onclick = () => dismissRest(true)
  if ($('rSkip')) $('rSkip').onclick = () => dismissRest(false)
  $('rPlus').onclick = () => {
    if (!S.rest) return
    S.rest.minutes += 1
    S.rest.rang = false
    writeRest()
    renderNow()
  }
  $('pEdit').onclick = () => setMode('edit')
  $('pAdd').onclick = () => openAdd(spontaneousAfterId(D().items, c.id))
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
    hasC = hasChecks(c)
  el.innerHTML =
    '<div class="card nowc mini' +
    (running ? ' running' : '') +
    '"><span class="crn"></span><span class="kind">&gt; NOW' +
    (isR
      ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps
      : hasC
        ? ' · ' + checksDone(c) + '/' + c.checks!.length
        : '') +
    '</span><b class="mt">' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</b><span class="clock" id="clock">' +
    fmt(rem) +
    '</span><button class="w" id="tbtn" aria-label="' +
    (running ? 'Pause the timer' : own ? 'Resume the timer' : 'Start the timer') +
    '">' +
    (running ? '❚❚' : '▶') +
    '</button><button class="p" id="done">' +
    doneLbl +
    '</button><button class="nowT" id="nowT" aria-expanded="false" aria-label="Show the full NOW card">▾</button></div>'
  $('done').onclick = () => (isR ? repDone(c) : markDone(c))
  el.querySelectorAll<HTMLElement>('.nchk').forEach(b => {
    b.onclick = () => {
      const r = toggleCheck(c, +b.dataset.ci!)
      if (r === 'none') return
      if (r === 'completed') {
        c.status = 'todo'
        markDone(c)
        return
      }
      save()
      render()
    }
  })
  $('tbtn').onclick = toggleTimer
  $('nowT').onclick = toggleNow
}

/** Reps as one segmented bar; hover a segment to see that rep and how far. */
function repBarHTML(c: Item) {
  const rn = c.reps || 0,
    rd = repsDoneOf(c)
  return (
    '<div class="rprog" role="progressbar" aria-label="Reps done" aria-valuemin="0" aria-valuemax="' +
    rn +
    '" aria-valuenow="' +
    rd +
    '" aria-valuetext="' +
    rd +
    ' of ' +
    rn +
    ' reps done">' +
    repSegs(rn, rd, rd, inRep(c) ? Math.min(100, (elapsed() / (c.m * 60000 || 1)) * 100) : 0) +
    '</div><div class="rprogl"><span>rep ' +
    Math.min(rd + 1, rn) +
    ' of ' +
    rn +
    '</span><span>' +
    rd +
    '/' +
    rn +
    ' done</span></div>'
  )
}

/** Interactive square-pixel checklist inside the full NOW card. */
function nowChecksHTML(c: Item) {
  const list = c.checks || [],
    dn = checksDone(c)
  return (
    '<div class="nchks" role="group" aria-label="Checklist">' +
    '<div class="nchkh"><span>checklist</span><span>' +
    dn +
    '/' +
    list.length +
    ' done</span></div>' +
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

/** Full NOW card: activity details, rep progress, scrubbable 60-tick dial, and Play controls. */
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
    play = isPlay(),
    rn = c.reps || 0,
    rd = repsDoneOf(c)
  el.innerHTML =
    '<div class="card nowc' +
    (running ? ' running' : '') +
    '"><span class="crn"></span>' +
    (play
      ? ''
      : '<button class="nowT" id="nowT" aria-expanded="true" aria-label="Fold the NOW card to one line">▴</button>') +
    '<div class="nl"><div class="kind">&gt; NOW' +
    (isR
      ? ' · ' + ((c.repsDone || 0) + 1) + '/' + c.reps
      : hasC
        ? ' · ' + checksDone(c) + '/' + c.checks!.length
        : '') +
    ' ' +
    pips(sizeName(c.w)) +
    (c.extra ? ' <span class="pill">bonus</span>' : '') +
    (c.shrunk ? ' <span class="pill">small</span>' : '') +
    '</div>' +
    '<h2>' +
    (c.ic ? '<span class="ic">' + esc(c.ic) + '</span> ' : '') +
    esc(i.t) +
    '</h2>' +
    (isR
      ? '<div class="setHero dot" aria-label="Set ' +
        Math.min(rd + 1, rn) +
        ' of ' +
        rn +
        '">SET ' +
        Math.min(rd + 1, rn) +
        '/' +
        rn +
        '</div>'
      : '') +
    (valueText(c) ? '<p class="tv">' + esc(valueText(c)) + '</p>' : '') +
    '<p class="det">' +
    esc(i.d) +
    '</p>' +
    (isR ? repBarHTML(c) : hasC ? nowChecksHTML(c) : '') +
    kit(c) +
    '</div><div class="nr">' +
    '<div class="ringbox" id="rb"><svg viewBox="0 0 220 220" id="ticks">' +
    TICKS +
    '<path class="hv" id="hv" d="M104 -2 L116 -2 L110 9 Z"/></svg><div class="tip" id="tip"></div>' +
    '<div class="c"><div><div class="clock" id="clock">' +
    fmt(rem) +
    '</div><div class="adj"><button id="minus" aria-label="5 minutes less">−5</button>' +
    c.m +
    ' min<button id="plus" aria-label="5 minutes more">+5</button></div></div></div></div>' +
    '</div><div class="acts"><button class="w" id="tbtn">' +
    (running ? '❚❚ ' + t('pauseTimer') : own ? '▶ ' + t('resumeTimer') : '▶ ' + t('startTimer')) +
    '</button><button class="p" id="done">' +
    doneLbl +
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
  $('done').onclick = () => (isR ? repDone(c) : markDone(c))
  el.querySelectorAll<HTMLElement>('.nchk').forEach(b => {
    b.onclick = () => {
      const r = toggleCheck(c, +b.dataset.ci!)
      if (r === 'none') return
      if (r === 'completed') {
        c.status = 'todo'
        markDone(c)
        return
      }
      save()
      render()
    }
  })
  if ($('nowT')) $('nowT').onclick = toggleNow
  if ($('pEdit')) $('pEdit').onclick = () => setMode('edit')
  if ($('pAdd')) $('pAdd').onclick = () => openAdd(spontaneousAfterId(D().items, c.id))
  bindRing(c)
  setTicks(rem)
  $('skip').onclick = openSkip
  $('tbtn').onclick = toggleTimer
  $('minus').onclick = () => {
    c.m = Math.max(5, c.m - 5)
    save()
    render()
  }
  $('plus').onclick = () => {
    c.m += 5
    save()
    render()
  }
}

export function renderNow() {
  const d = D(),
    el = $('now'),
    c = cur(),
    onToday = isViewingToday()
  if (onToday && S.rest && (!c || S.rest.itemId !== c.id || !d.startedAt)) stopRest()
  const resting = !!(onToday && isPlay() && S.rest && c && S.rest.itemId === c.id)
  const key = nowRenderKey(d, c, resting)
  if (el.dataset.key === key && !key.startsWith('pre|')) return
  el.dataset.key = key
  fitScan(el)
  if (!onToday) {
    const td = todo(),
      p = project(),
      dateLbl = parseLocalDate(viewDate()).toLocaleDateString('en-IE', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      })
    el.innerHTML =
      '<div class="card nowc futureBanner" role="region" aria-label="Planning tomorrow">' +
      '<span class="crn"></span>' +
      '<div class="fbMain"><div class="kind">&gt; TOMORROW · ' +
      esc(dateLbl) +
      '</div><p class="det">' +
      (td.length
        ? td.length + ' planned · finishes ' + hm(p.end) + ' · today’s live timer stays untouched.'
        : 'Plan tomorrow here — today’s live timer stays untouched.') +
      '</p></div>' +
      '<div class="fbActs"><button type="button" class="p" id="backTodayBtn">↑ Back to today</button></div>' +
      '</div>'
    $('backTodayBtn').onclick = goToToday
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
        '<div class="card nowc readyPlay" role="region" aria-label="Ready to start your day">' +
        '<span class="crn"></span>' +
        '<div class="rpMain"><div class="kind">&gt; NOW · READY</div>' +
        '<h2>' +
        (first.ic ? '<span class="ic">' + esc(first.ic) + '</span> ' : '') +
        esc(fi.t) +
        '</h2>' +
        '<p class="det">' +
        td.length +
        (td.length === 1 ? ' task' : ' tasks') +
        ' · done by ' +
        hm(p.end) +
        ' if you start now</p></div>' +
        '<div class="rpActs">' +
        '<button type="button" class="p" id="startDayBtn">▶ Start ' +
        esc(fi.t) +
        '</button>' +
        (S.set.wake === false
          ? ''
          : '<button type="button" class="rpSubBtn" id="startWakeBtn">Wake-up time</button>') +
        '<button type="button" class="rpSubBtn" id="pEdit">' +
        esc(t('editPlan')) +
        '</button>' +
        '</div></div>'
      $('startDayBtn').onclick = () => {
        unlockAudio()
        start()
        autoTimer()
        render()
      }
      const wb = document.getElementById('startWakeBtn')
      if (wb) wb.onclick = openWake
      $('pEdit').onclick = () => setMode('edit')
      return
    }
    const sim = getSimTimerState()
    if (sim) {
      const now = Date.now()
      const rem = simTimerRemaining(sim.timer, now)
      const pct = (simTimerProgress(sim.timer, now) * 100).toFixed(1)
      el.innerHTML =
        '<div class="card nowc mini simTimer" role="region" aria-label="Simulated onboarding timer">' +
        '<span class="crn"></span>' +
        '<span class="kind">&gt; SETUP · SIM</span>' +
        '<b class="mt"><span class="ic" aria-hidden="true">' +
        esc(sim.item.ic || '✦') +
        '</span> ' +
        esc(sim.item.t) +
        '</b>' +
        '<span class="clock" id="simClock">' +
        fmt(rem) +
        '</span>' +
        '<span class="simSub">preview timer · not logged</span>' +
        '<i class="mbar"><i id="simBar" style="width:' +
        pct +
        '%"></i></i>' +
        '</div>'
      return
    }
    el.innerHTML = td.length
      ? '<p class="hint pre">' + esc(t(S.set.wake === false ? 'tapPlayHint' : 'tapWakeHint')) + '</p>'
      : ''
    if ($('go')) $('go').onclick = start
    return
  }
  if (!c) {
    const state = classifyPlayState({ items: d.items, startedAt: d.startedAt })
    el.innerHTML =
      state === 'empty' ? '' : '<div class="card end"><h2>' + esc(t('doneForToday')) + '</h2></div>'
    return
  }
  if (resting && S.rest) return renderRestCard(el, c, S.rest)
  const own = !!(S.timer && S.timer.id === tid(c)),
    running = own && !!S.timer!.run,
    rem = c.m * 60000 - (own ? elapsed() : 0),
    doneLbl = isRep(c) && repsDoneOf(c) + 1 < (c.reps || 0) ? t('setDoneBtn') : t('doneBtn')
  if (!full()) renderMiniNow(el, c, rem, own, running, doneLbl)
  else renderFullNow(el, c, rem, own, running, doneLbl)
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
function bindRing(c: Item) {
  const rb = $('rb'),
    hv = $('hv'),
    tip = $('tip'),
    sv = $('ticks')
  if (!rb) return
  const at = (e: PointerEvent) => {
    const r = rb.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.height / 2
    let a = Math.atan2(x, -y)
    if (a < 0) a += 2 * Math.PI
    return { r, min: Math.max(1, Math.round((a / (2 * Math.PI)) * 60)) || 60 }
  }
  const mv = (e: PointerEvent) => {
    const { r, min } = at(e),
      aa = (min / 60) * 2 * Math.PI
    hv.setAttribute('transform', 'rotate(' + min * 6 + ' 110 110)')
    sv.querySelectorAll<HTMLElement>('.tk').forEach((t, i) => t.classList.toggle('pv', i < min))
    tip.innerHTML = '<b>' + min + ' min</b>set length'
    tip.style.left = r.width / 2 + Math.sin(aa) * r.width * 0.66 + 'px'
    tip.style.top = r.height / 2 - Math.cos(aa) * r.height * 0.66 + 'px'
    rb.classList.add('scrub')
  }
  rb.onpointermove = mv
  rb.onpointerleave = () => {
    rb.classList.remove('scrub')
    sv.querySelectorAll<HTMLElement>('.tk.pv').forEach(t => t.classList.remove('pv'))
  }
  rb.onclick = e => {
    if ((e.target as HTMLElement).closest('button')) return
    const { min } = at(e)
    c.m = min
    if (S.timer && S.timer.id === tid(c)) S.timer.rang = false
    rb.classList.remove('scrub')
    ding(true)
    save()
    render()
  }
}
/** Quick links on the card: from the user's module if they changed it, else the built-in ones. */
const linksOf = (c: Item): { links?: [string, string][]; custom: boolean } => {
  const um = userModule(moduleIdOf(c))
  if (um)
    return {
      links: um.links?.filter(l => /^https?:\/\//i.test(l.url)).map(l => [l.name, l.url]),
      custom: true,
    }
  return { links: KIT[c.k], custom: false }
}
const kit = (c: Item) => {
  const { links: L, custom } = linksOf(c)
  return L && L.length && !c.shrunk && (custom || (S.set.widgets || {}).links !== false)
    ? '<div class="kit">' +
        L.map(
          ([n, u]) => '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(n) + ' ↗</a>',
        ).join('') +
        '</div>'
    : ''
}
const TICKS =
  '<circle class="o1" cx="110" cy="110" r="106"/><circle class="o2" cx="110" cy="110" r="84"/>' +
  Array.from(
    { length: 60 },
    (_, i) =>
      '<rect class="tk' +
      (i % 5 ? '' : ' q') +
      '" x="' +
      (i % 5 ? 108.5 : 108) +
      '" y="' +
      (i % 5 ? 13 : 11) +
      '" width="' +
      (i % 5 ? 3 : 4) +
      '" height="' +
      (i % 5 ? 3 : 7) +
      '" transform="rotate(' +
      (i * 6 + 3) +
      ' 110 110)"/>',
  ).join('') +
  [0, 90, 180, 270]
    .map(a => '<line class="cx" x1="110" y1="0" x2="110" y2="8" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [45, 135, 225, 315]
    .map(a => '<path class="br" d="M102 3 L110 0 L118 3" transform="rotate(' + a + ' 110 110)"/>')
    .join('') +
  [
    ['00', 110, 30],
    ['15', 190, 113],
    ['30', 110, 196],
    ['45', 30, 113],
  ]
    .map(([t, x, y]) => '<text class="ql" x="' + x + '" y="' + y + '">' + t + '</text>')
    .join('') +
  '<circle class="arc" id="arc" cx="110" cy="110" r="98" pathLength="60" stroke-dasharray="0 60" transform="rotate(-90 110 110)"/>'
export function setTicks(rem: number) {
  const sv = $('ticks')
  if (!sv) return
  const lit = Math.max(0, Math.min(60, Math.ceil(rem / 60000)))
  const a = $('arc')
  if (a) a.setAttribute('stroke-dasharray', Math.max(0, Math.min(60, rem / 60000)) + ' 60')
  sv.querySelectorAll<HTMLElement>('.tk').forEach((t, i) => {
    t.classList.toggle('on', i < lit)
    t.classList.toggle('edge', i === lit - 1)
  })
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
  if (isRestOver(r) && !r.rang) {
    r.rang = true
    writeRest()
    ding(true)
    renderNow()
  }
}

export const fmt = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}
