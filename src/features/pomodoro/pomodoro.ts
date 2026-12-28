// The Pomodoro timer: the button in the top bar (it shows the countdown while one runs) and its panel. Works with no
// plan and no started day; any task can start one. The rules are in core/pomodoro.ts, the background-safe wake-ups and
// the tab title in features/now/alerts.ts.
import { isRep, liveDay, title } from '../../core/plan'
import {
  POMO_LIMITS,
  newPomo,
  pausePomo,
  pomoDelays,
  pomoLeft,
  pomoLens,
  pomoPaused,
  pomoRunning,
  readPomo,
  relengthPomo,
  skipPomo,
  startPomo,
  tickPomo,
  type Pomo,
  type PomoEvent,
  type PomoLens,
} from '../../core/pomodoro'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { POMO, loadPomo, saveSet, writePomo } from '../../core/store'
import type { Item } from '../../core/types'
import { $, esc, q } from '../../core/util'
import { beep, unlockAudio, warnChime } from '../../fx/sound'
import {
  checkAlertsAndTitle,
  fmtClock,
  requestNotificationPermissionOnce,
  sendNotification,
} from '../now/alerts'
import { tx } from '../settings/lang'
import { isPopoverOpen, popoverBox, togglePopover } from '../sheets/popover'

const PANEL = 'pomodoro'
/** Nobody needs to hear about a round that ended this long ago (the app was closed). */
const STALE = 5 * 60_000
/** Back after this long: the rounds start again from the first. */
const FORGET = 2 * 3_600_000

const lens = () => pomoLens(S.set.pomo)
const phaseName = (p: Pomo) =>
  tx(p.phase === 'focus' ? 'Focus time' : p.phase === 'long' ? 'Long break' : 'Short break')

// ---- for the tab title and the wake-ups (now/alerts.ts) ----
export const pomoTitle = () =>
  S.pomo && pomoRunning(S.pomo)
    ? {
        remMs: pomoLeft(S.pomo, Date.now()),
        taskTitle: (S.pomo.phase === 'focus' && S.pomo.task?.name) || phaseName(S.pomo),
      }
    : null
export const pomoSchedule = () => ({
  delays: pomoDelays(S.pomo, Date.now()),
  sig: S.pomo?.endAt ? S.pomo.phase + S.pomo.endAt + !!S.pomo.warned : '',
})

function announce(e: PomoEvent, p: Pomo) {
  const name = p.task?.name || ''
  const tag = 'doneby-pomo-' + (p.endAt ?? 'ready')
  if (e === 'warn') {
    warnChime()
    if (p.phase === 'focus')
      sendNotification(tx('1 min of focus left'), name || tx('Then a break, by itself'), tag + '-w')
    else sendNotification(tx('1 min of break left'), name || tx('Focus is up next'), tag + '-w')
  } else if (e === 'focusEnd') {
    beep(2)
    sendNotification(
      tx(p.phase === 'long' ? 'Long break: {n} min' : 'Break: {n} min', { n: p.total / 60_000 }),
      tx('Focus round done. The break is already running.'),
      tag,
    )
  } else {
    beep(3)
    sendNotification(tx('Break is over'), tx('Tap Start when you’re ready to focus'), tag)
  }
}

/** Once a second, and from the background wake-ups: move on when a phase is over, warn, repaint. */
export function tickPomodoro() {
  if (S.pomo) {
    const now = Date.now(),
      r = tickPomo(S.pomo, lens(), now)
    if (r.events.length) {
      S.pomo = r.pomo
      if (now - r.at > FORGET && !pomoRunning(r.pomo)) S.pomo = null
      writePomo()
      if (now - r.at < STALE) announce(r.events.at(-1)!, r.pomo)
      paintPanel()
    }
  }
  paintClock()
}

function set(p: Pomo | null) {
  S.pomo = p
  writePomo()
  checkAlertsAndTitle()
  paintPanel()
}
function go(p: Pomo) {
  unlockAudio()
  requestNotificationPermissionOnce()
  set(startPomo(p, Date.now()))
}

/**
 * Start one for this task and show it. A focus round already running carries on, now for this task; a break ends, as
 * asking for a task means getting back to it.
 */
export function pomodoroFor(it: Item) {
  const task = { id: it.id, name: title(it) },
    p = S.pomo
  if (!p) go(newPomo(lens(), task))
  else if (p.phase === 'focus') go({ ...p, task })
  else go({ ...skipPomo(p, lens(), Date.now()), task })
  if (!isPopoverOpen(PANEL)) openPomodoro()
}
/** The button that does that, for sheets and editors: put it in, then bind it by its id. */
export const pomoForLabel = () => tx('Pomodoro for this task')

// ---- the button in the top bar ----
function paintClock() {
  const p = S.pomo,
    b = document.getElementById('pomoBtn')
  if (!b) return
  const on = !!p && (pomoRunning(p) || pomoPaused(p)),
    left = p ? fmtClock(pomoLeft(p, Date.now())) : '',
    txt = on ? left : tx('Pomodoro'),
    n = q('.hdName', b)
  if (n.textContent !== txt) n.textContent = txt
  b.classList.toggle('on', !!p && pomoRunning(p))
  b.classList.toggle('rest', !!p && p.phase !== 'focus')
  const label = on ? tx('Pomodoro') + ': ' + phaseName(p!) : tx('Pomodoro timer')
  if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label)
  const c = isPopoverOpen(PANEL) ? document.getElementById('pmClk') : null
  if (!c || !p) return
  c.textContent = left
  $('pmBar').style.width = ((1 - pomoLeft(p, Date.now()) / p.total) * 100).toFixed(1) + '%'
}

// ---- the panel ----
const LENS_LABEL: [keyof PomoLens, string][] = [
  ['focus', 'focus'],
  ['short', 'break'],
  ['long', 'long break'],
  ['every', 'rounds'],
]
const openItems = () =>
  liveDay().items.filter(
    i => i.status === 'todo' && !i.draft && !(isRep(i) && repsDoneOf(i) >= (i.reps || 0)),
  )

function paintPanel() {
  const body = isPopoverOpen(PANEL) ? popoverBox() : null
  if (!body) return
  // the panel shows a round ready to go even before there is one
  const p = S.pomo || newPomo(lens()),
    l = lens(),
    run = pomoRunning(p),
    paused = pomoPaused(p),
    focus = p.phase === 'focus',
    tasks = openItems().map(i => ({ id: i.id, name: title(i) }))
  if (p.task && !tasks.some(t => t.id === p.task!.id)) tasks.unshift(p.task)
  const now = Date.now()
  const had = body.contains(document.activeElement) ? document.activeElement!.id : ''
  body.innerHTML =
    '<div class="pmTop"><b>' +
    esc(phaseName(p)) +
    (paused ? ' · ' + esc(tx('paused')) : '') +
    '</b><span class="pmDots" role="img" aria-label="' +
    esc(tx('{n} of {m} rounds done', { n: p.round, m: l.every })) +
    '">' +
    Array.from(
      { length: l.every },
      (_, i) => '<i class="' + (i < p.round ? 'ok' : focus && i === p.round ? 'at' : '') + '"></i>',
    ).join('') +
    '</span></div><div class="pmClk" id="pmClk">' +
    fmtClock(pomoLeft(p, now)) +
    '</div><div class="rtrack"><i id="pmBar" style="width:' +
    ((1 - pomoLeft(p, now) / p.total) * 100).toFixed(1) +
    '%"></i></div><div class="pmActs"><button type="button" class="p" id="pmGo">' +
    (run
      ? '❚❚ ' + esc(tx('Pause'))
      : '▶ ' + esc(paused ? tx('Resume') : focus ? tx('Start focus') : tx('Start break'))) +
    '</button>' +
    (S.pomo
      ? '<button type="button" id="pmSkip">' +
        esc(tx(focus ? 'To the break' : 'Skip the break')) +
        '</button><button type="button" id="pmStop">' +
        esc(tx('Stop')) +
        '</button>'
      : '') +
    '</div><label class="pmFor"><span>' +
    esc(tx('for')) +
    '</span><select class="tin" id="pmTask"><option value="">' +
    esc(tx('nothing in particular')) +
    '</option>' +
    tasks
      .map(
        t =>
          '<option value="' +
          esc(t.id) +
          '"' +
          (t.id === p.task?.id ? ' selected' : '') +
          '>' +
          esc(t.name) +
          '</option>',
      )
      .join('') +
    '</select></label><div class="lab">' +
    esc(tx('minutes, and rounds before the long break')) +
    '</div><div class="pmLens">' +
    LENS_LABEL.map(
      ([k, text]) =>
        '<label><input class="tin" type="number" inputmode="numeric" id="pmL-' +
        k +
        '" min="' +
        POMO_LIMITS[k][0] +
        '" max="' +
        POMO_LIMITS[k][1] +
        '" value="' +
        l[k] +
        '"><span>' +
        esc(tx(text)) +
        '</span></label>',
    ).join('') +
    '</div>' +
    (typeof Notification !== 'undefined' && Notification.permission === 'denied'
      ? '<p class="pmNote">' +
        esc(tx('Notifications are blocked in the browser, so you only get the sound.')) +
        '</p>'
      : '')
  $('pmGo').onclick = () => (run ? set(pausePomo(p, Date.now())) : go(p))
  if (S.pomo) {
    $('pmSkip').onclick = () => set(skipPomo(p, lens(), Date.now()))
    $('pmStop').onclick = () => set(null)
  }
  $('pmTask').onchange = () => {
    const task = tasks.find(t => t.id === $('pmTask').value)
    const { task: _was, ...rest } = S.pomo || newPomo(lens())
    set(task ? { ...rest, task } : rest)
  }
  for (const [k] of LENS_LABEL) {
    const inp = $('pmL-' + k) as HTMLInputElement
    inp.onchange = () => {
      S.set.pomo = pomoLens({ ...lens(), [k]: inp.value ? +inp.value : undefined })
      saveSet()
      // a round that hasn't begun takes the new length at once
      set(S.pomo && relengthPomo(S.pomo, lens()))
    }
  }
  if (had) document.getElementById(had)?.focus({ preventScroll: true })
}

export function openPomodoro() {
  const body = togglePopover($('pomoBtn'), {
    id: PANEL,
    label: 'Pomodoro',
    width: 320,
    className: 'tpop-pomo',
  })
  if (body) paintPanel()
}

export function initPomodoro() {
  loadPomo()
  $('pomoBtn').onclick = openPomodoro
  // another tab of doneby started, paused or stopped it
  window.addEventListener('storage', e => {
    if (e.key !== POMO) return
    try {
      S.pomo = readPomo(JSON.parse(e.newValue || 'null'))
    } catch {
      return
    }
    paintPanel()
    checkAlertsAndTitle()
  })
}
