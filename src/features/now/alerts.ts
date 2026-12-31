// Browser tab title sync, Notification API alerts, and background-safe Web Worker wakeup scheduler.
import {
  BASE_TAB_TITLE,
  computeAlertTargets,
  evaluateAlertStep,
  formatTabTitle,
  rearmAfterAdjust,
} from '../../core/alerts'
import {
  LIVE_DATE,
  dur,
  elapsed,
  fillOf,
  info,
  isOpenTask,
  isViewingToday,
  liveDay,
  rounds,
  roundsDone,
  shownMs,
  tid,
} from '../../core/plan'
import { countsUp } from '../../core/kind'
import { usualOf } from '../../core/learn'
import { moduleIdOf } from '../../core/modules'
import { asked, isRestOver, makeRoundRest, restRemaining } from '../../core/play'
import { S } from '../../core/state'
import { asLive, writeRest, writeTimer } from '../../core/store'
import { hm, hmin, pad } from '../../core/time'
import type { Item } from '../../core/types'
import { beep, ding, warnChime } from '../../fx/sound'
import { pomoSchedule, pomoTitle, tickPomodoro } from '../pomodoro/pomodoro'
import { tx } from '../settings/lang'
import { showNote } from '../spine/rowfx'
import { alertNote, askNote, notifyOn, syncNote } from './notify'
import { softNow, syncEndBar } from './ending'

export const fmtClock = (ms: number) => {
  const neg = ms < 0,
    s = Math.ceil(Math.abs(ms) / 1000)
  return (neg ? '+' : '') + pad(Math.floor(s / 60)) + ':' + pad(s % 60)
}

let worker: Worker | null = null
let workerBroken = false
let lastSig = ''
let onRestEndRender: (() => void) | null = null

/** Register a render callback called when a background rest countdown finishes (avoids circular imports). */
export function setAlertRenderHook(fn: () => void) {
  onRestEndRender = fn
}

export function sendNotification(title: string, body: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (notifyOn()) return alertNote(title, body)
  plainNote(title, body, tag)
}
/** Something ended: the same, with the choices on it whether or not the lasting notification is on. */
function sendChoice(title: string, body: string, tag: string) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
  if (notifyOn()) return alertNote(title, body)
  void askNote(title, body).then(ok => ok || plainNote(title, body, tag))
}
export function plainNote(title: string, body: string, tag: string) {
  try {
    const n = new Notification(title, { body, tag })
    n.onclick = () => {
      try {
        window.focus()
        n.close()
      } catch {
        /* ignore */
      }
    }
  } catch {
    // phones only allow notifications through the service worker
    navigator.serviceWorker
      ?.getRegistration()
      .then(r => r?.showNotification(title, { body, tag }))
      .catch(() => {})
  }
}

// Browsers slow a hidden tab's own timers down to once a minute, but not a worker's: `tick` keeps the countdown in the
// tab title going every second.
const WORKER_SRC = `
let ids = [], beat = 0;
self.onmessage = function(e) {
  const d = e.data;
  if (!d || d.type !== 'schedule') return;
  for (const id of ids) clearTimeout(id);
  ids = [];
  clearInterval(beat);
  beat = d.tick ? setInterval(() => self.postMessage('tick'), 1000) : 0;
  for (const delay of (d.delays || [])) {
    ids.push(setTimeout(() => self.postMessage('wake'), Math.max(0, delay)));
  }
};
`

function getWorker(): Worker | null {
  if (worker || workerBroken || typeof Worker === 'undefined' || typeof Blob === 'undefined') return worker
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onmessage = e => {
      if (e.data !== 'tick' || document.hidden) checkAlertsAndTitle()
    }
    worker.onerror = () => {
      workerBroken = true
      worker = null
    }
  } catch {
    workerBroken = true
    worker = null
  }
  return worker
}

function activeLiveTask() {
  const ld = liveDay()
  return ld.startedAt ? ld.items.find(isOpenTask) || null : null
}

/** Update `document.title` to `"MM:SS · Task · doneby"` while a rep or rest timer runs, or restore `doneby`. */
export const syncTabTitle = () => asLive(paintTitle)
function paintTitle() {
  if (typeof document === 'undefined') return
  const lc = activeLiveTask()
  const pomo = pomoTitle()
  let next = BASE_TAB_TITLE
  if (pomo) next = formatTabTitle({ kind: 'timer', ...pomo, fmt: fmtClock })
  else if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc) && S.timer.run != null) {
    next = formatTabTitle({
      kind: 'timer',
      remMs: shownMs(lc),
      taskTitle: info(lc).t,
      fmt: fmtClock,
    })
  } else if (
    S.rest &&
    !S.rest.waiting &&
    S.rest.date === LIVE_DATE &&
    lc &&
    S.rest.itemId === lc.id &&
    !isRestOver(S.rest)
  ) {
    next = formatTabTitle({
      kind: 'rest',
      remMs: restRemaining(S.rest),
      taskTitle: info(lc).t,
      fmt: fmtClock,
    })
  }
  if (document.title !== next) document.title = next
}

/** An open task is asked about once: at twice its usual time, or after an hour when nobody knows it yet. */
const nudgeAt = (it: Item) => {
  const u = usualOf(moduleIdOf(it))
  return u ? u.usual * 2 : 60
}
/** When the running task's sound comes, ms on its timer, or null for none (free time until bed). */
export function goalMs(it: Item): number | null {
  if (it.kind === 'open' && countsUp(it)) return nudgeAt(it) * 60000
  if (it.kind === 'fill' && countsUp(it)) {
    const f = fillOf(it)
    return f && (f.end === 'fixed' || f.end === 'by') ? dur(it) * 60000 : null
  }
  return it.m * 60000
}
/** A focus round is over: its clock stops, and the person chooses the break or the next round. */
function roundTurn(it: Item) {
  const r = rounds(it),
    done = roundsDone(it)
  if (r.n < 2 || done + 1 >= r.n || !S.timer?.run || elapsed() < (done + 1) * r.focus * 60000) return
  S.timer.acc = elapsed()
  S.timer.run = null
  S.timer.rounds = Math.min(r.n - 1, Math.floor(S.timer.acc / (r.focus * 60000)))
  writeTimer()
  const min = r.breakAfter(S.timer.rounds)
  S.rest = asked(makeRoundRest(LIVE_DATE, it, min))
  writeRest()
  beep(2)
  sendChoice(
    tx('Round {n} of {m} done', { n: S.timer.rounds, m: r.n }),
    tx('What next?') + ' ' + info(it).t,
    'doneby-round-' + S.timer.id + S.timer.rounds,
  )
  if (isViewingToday()) onRestEndRender?.()
}

let toldSoft = ''
/** The soft times ("around 19:00") nobody was asked about yet. */
const softTimes = () => {
  const d = liveDay()
  return d.startedAt
    ? d.items.filter(i => i.around && !i.at && !i.nudged && i.status === 'todo').map(i => i.around!)
    : []
}

/** Re-compute exact alert delays and send them to the background Web Worker when changed. */
export const syncAlertSchedule = () => asLive(schedule)
function schedule() {
  const lc = activeLiveTask()
  const delays: number[] = []
  let sig = 'idle'
  if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc) && S.timer.run != null) {
    const goal = goalMs(lc)
    const totalMs = goal ?? 0
    const remMs = totalMs - elapsed()
    const r = rounds(lc)
    if (r.n > 1 && roundsDone(lc) + 1 < r.n)
      delays.push(Math.max(0, (roundsDone(lc) + 1) * r.focus * 60000 - elapsed()))
    const targets = computeAlertTargets({
      running: goal !== null,
      totalMs,
      remMs,
      warned: !!S.timer.warned || countsUp(lc),
      rang: !!S.timer.rang,
    })
    if (targets.warnInMs != null) delays.push(targets.warnInMs)
    if (targets.endInMs != null) delays.push(targets.endInMs)
    sig =
      't|' +
      S.timer.id +
      '|' +
      S.timer.run +
      '|' +
      totalMs +
      '|' +
      S.timer.acc +
      '|' +
      !!S.timer.warned +
      '|' +
      !!S.timer.rang
  } else if (S.rest && !S.rest.waiting && S.rest.date === LIVE_DATE && lc && S.rest.itemId === lc.id) {
    const totalMs = S.rest.minutes * 60000
    const remMs = restRemaining(S.rest)
    const targets = computeAlertTargets({
      running: true,
      totalMs,
      remMs,
      warned: !!S.rest.warned,
      rang: !!S.rest.rang,
    })
    if (targets.warnInMs != null) delays.push(targets.warnInMs)
    if (targets.endInMs != null) delays.push(targets.endInMs)
    sig =
      'r|' +
      S.rest.itemId +
      '|' +
      S.rest.startedAt +
      '|' +
      totalMs +
      '|' +
      !!S.rest.warned +
      '|' +
      !!S.rest.rang
  }
  // a soft time today: the one question comes on time in a hidden tab too
  const next = Math.min(...softTimes().filter(t => t > Date.now()))
  if (isFinite(next)) {
    delays.push(next - Date.now())
    sig += '|s' + next
  }
  const pomo = pomoSchedule()
  delays.push(...pomo.delays)
  sig += '|' + pomo.sig
  if (sig === lastSig) return
  lastSig = sig
  const w = getWorker()
  if (w) w.postMessage({ type: 'schedule', delays, tick: delays.length > 0 })
}

/** Check whether any 1-minute warning, rep end, or rest end alert is due; fire once each, reschedule, sync title. */
export const checkAlertsAndTitle = () => asLive(checkAlerts)
function checkAlerts() {
  tickPomodoro()
  const lc = activeLiveTask()
  if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc)) roundTurn(lc)
  if (lc && S.timer && S.timer.date === LIVE_DATE && S.timer.id === tid(lc)) {
    const goal = goalMs(lc)
    const running = S.timer.run != null && goal !== null
    const totalMs = goal ?? 0
    const remMs = totalMs - elapsed()
    const step = evaluateAlertStep({
      running,
      totalMs,
      remMs,
      warned: !!S.timer.warned || countsUp(lc),
      rang: !!S.timer.rang,
    })
    if (step.fireWarn || step.fireEnd) {
      S.timer.warned = step.nextWarned
      S.timer.rang = step.nextRang
      writeTimer()
      const tName = info(lc).t
      if (step.fireWarn) {
        warnChime()
        sendNotification(
          tx('1 min left · {name}', { name: tName }),
          tx('Almost done with {name}', { name: tName }),
          'doneby-warn-' + S.timer.id,
        )
      }
      if (step.fireEnd && lc.kind === 'open' && countsUp(lc)) {
        ding(false)
        const ask = tx('Still on {name}? It has been {t}.', { name: tName, t: hmin(goal! / 60000) })
        showNote(ask)
        sendNotification(ask, tx('Tap Done when you finish. Nothing is late.'), 'doneby-nudge-' + S.timer.id)
      } else if (step.fireEnd) {
        beep(3)
        sendChoice(tx('Time’s up: {name}', { name: tName }), tx('What next?'), 'doneby-end-' + S.timer.id)
        if (isViewingToday()) onRestEndRender?.()
      }
    }
  }
  if (S.rest && !S.rest.waiting && S.rest.date === LIVE_DATE && lc && S.rest.itemId === lc.id) {
    const totalMs = S.rest.minutes * 60000
    const remMs = restRemaining(S.rest)
    const step = evaluateAlertStep({
      running: true,
      totalMs,
      remMs,
      warned: !!S.rest.warned,
      rang: !!S.rest.rang,
    })
    if (step.fireWarn || step.fireEnd) {
      S.rest.warned = step.nextWarned
      S.rest.rang = step.nextRang
      writeRest()
      const tName = info(lc).t
      if (step.fireWarn) {
        warnChime()
        sendNotification(
          tx('1 min of rest left'),
          tx('{name} is up next', { name: tName }),
          'doneby-rest-warn-' + S.rest.itemId,
        )
      }
      if (step.fireEnd) {
        ding(false)
        sendChoice(tx('Break is over'), tx('What next?') + ' ' + tName, 'doneby-rest-end-' + S.rest.itemId)
        if (isViewingToday() && onRestEndRender) onRestEndRender()
      }
    }
  }
  const soft = softNow()
  if (soft && soft.id !== toldSoft) {
    toldSoft = soft.id
    // opened long after: the bar asks, without a sound
    if (Date.now() - soft.around! < 120_000) {
      ding(false)
      sendNotification(
        tx('Around {t}: {name}', { t: hm(soft.around!), name: info(soft).t }),
        tx('Start it now or later. It is never late.'),
        'doneby-soft-' + soft.id,
      )
    }
  }
  syncAlertSchedule()
  syncTabTitle()
  syncNote()
  syncEndBar()
}

/** Re-arm active timer flags after changing task duration (±5 min or dial scrub). */
export function rearmTimerForDuration(minutes: number) {
  if (!S.timer) return
  const remMs = minutes * 60000 - elapsed()
  const next = rearmAfterAdjust({ remMs, warned: !!S.timer.warned, rang: !!S.timer.rang })
  S.timer.warned = next.warned
  S.timer.rang = next.rang
  writeTimer()
  syncAlertSchedule()
  syncTabTitle()
}

/** Re-arm active rest flags after adding rest time (+1 min rest). */
export function rearmRestAfterAdjust() {
  if (!S.rest) return
  const remMs = restRemaining(S.rest)
  const next = rearmAfterAdjust({ remMs, warned: !!S.rest.warned, rang: !!S.rest.rang })
  S.rest.warned = next.warned
  S.rest.rang = next.rang
  writeRest()
  syncAlertSchedule()
  syncTabTitle()
}

/** Start background visibility listeners and schedule any restored timer/rest on page load. */
export function initAlerts() {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      checkAlertsAndTitle()
    })
  }
  checkAlertsAndTitle()
}
