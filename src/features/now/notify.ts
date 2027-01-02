// The one notification: when you are done, what is now and what is next, with the choices that make sense right now
// (core/ending.ts). Opt-in, per device; when a task or a break ends the choices come without it too. The service worker (public/sw.js) shows the taps: it writes each one down first, then tells an open doneby.
// If none answers, it updates the notification by itself, and what was written down is applied here at the next open,
// at the time of the tap.
import { passMark } from '../../core/doneBy'
import { finishInside } from '../../core/inside'
import { takeTapped } from '../../core/noteQueue'
import { CHOICES, type Choice, type Moment } from '../../core/ending'
import {
  cur,
  finishIf,
  isPlay,
  isRep,
  isViewingToday,
  liveDay,
  LIVE_DATE,
  project,
  rest,
  title,
  todo,
  unsureBy,
} from '../../core/plan'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { asLive, loadDay, writeDay } from '../../core/store'
import type { Item } from '../../core/types'
import { pomoTap, type pomoAsk } from '../pomodoro/pomodoro'
import { tx } from '../settings/lang'
import { stopRest } from '../spine/actions'
import { showNote } from '../spine/rowfx'
import { goToToday } from '../spine/scale'
import { breakMin, choiceLabel, choicesNow, choose, momentNow } from './ending'

const KEY = 'dp-notify',
  TAG = 'doneby-now'
/** How many tasks ahead the notification knows, for taps while doneby is closed. */
const AHEAD = 8

interface Tap {
  a: Choice | 'p-go' | 'p-more'
  id: string
  date: string
  at: number
}

export const notifyOn = () => {
  try {
    return (
      localStorage.getItem(KEY) === '1' &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    )
  } catch {
    return false
  }
}
/** Said wherever it can be switched on: a web app can promise no more than this. */
export const notifyLimit = () => tx('Alerts may not arrive if the phone has put done/by to sleep.')

const reg = async () => {
  try {
    return (await navigator.serviceWorker?.getRegistration()) ?? null
  } catch {
    return null
  }
}

/** Switch it on or off, from a tap. Says why when it can't work, and returns that note if shown. */
export async function toggleNotify(): Promise<string | null> {
  if (notifyOn()) {
    localStorage.setItem(KEY, '0')
    sig = ''
    await close()
    paintNotify()
    return null
  }
  if (typeof Notification === 'undefined' || !(await reg())?.showNotification) {
    const msg = tx('This browser can’t show it. Install done/by from Chrome’s menu first.')
    showNote(msg)
    return msg
  }
  let p: NotificationPermission = Notification.permission
  if (p === 'default') {
    try {
      p = await Notification.requestPermission()
    } catch {
      p = 'denied'
    }
  }
  if (p !== 'granted') {
    const msg = tx('Notifications are blocked. Allow them for done/by in the browser’s site settings.')
    showNote(msg)
    return msg
  }
  localStorage.setItem(KEY, '1')
  sig = hushed = ''
  syncNote()
  paintNotify()
  const msg = (liveDay().startedAt ? '' : tx('It appears once you start the day.') + ' ') + notifyLimit()
  showNote(msg)
  return msg
}
/** Every switch for it shows the same state. */
export function paintNotify() {
  const on = String(notifyOn())
  document.querySelectorAll('[data-notify]').forEach(b => b.setAttribute('aria-pressed', on))
  const b = document.querySelector('#notifyBtn .hdName')
  if (b) b.textContent = tx('Notification')
}

async function close() {
  for (const n of (await (await reg())?.getNotifications({ tag: TAG })) ?? []) n.close()
}

/** What it says now, or null when there is nothing to say. */
const content = () => asLive(noteNow)
function noteNow() {
  const c = cur(),
    m = momentNow()
  if (!m || !c) return null
  const p = project(),
    name = (it: Item) =>
      title(it) + (isRep(it) ? ' ' + Math.min(it.reps!, repsDoneOf(it) + 1) + '/' + it.reps : '')
  return {
    date: LIVE_DATE,
    fin: finishIf().tasks,
    /** a length is uncertain: the time gets a "~" */
    soft: unsureBy(p) > 0,
    m,
    rest: m === 'rest' ? S.rest!.startedAt + S.rest!.minutes * 60_000 : 0,
    /** what can be chosen: now, and at the moments a tap may lead to while doneby is closed */
    acts: { ...CHOICES, [m]: choicesNow(m, c) } as Record<Moment, Choice[]>,
    tasks: todo()
      .slice(0, AHEAD)
      .map(it => ({
        id: it.id,
        t: name(it),
        at: p.map[it.id],
        n: isRep(it) ? 5 : 10,
        left: isRep(it) ? it.reps! - repsDoneOf(it) : 1,
        name: title(it),
        dl: choiceLabel('done', it),
        brk: it === c && S.rest?.waiting ? S.rest.minutes : breakMin(it),
        srest: isRep(it) ? rest(it) : 0,
        of: isRep(it) ? it.reps! : 0,
      })),
    // the words, so that the service worker speaks the same language
    w: {
      by: tx('done by {t}'),
      now: tx('now'),
      next: tx('next'),
      rest: tx('Break until {t}'),
      go: choiceLabel('go', c),
      goNext: tx('Start next'),
      goSet: tx('Start next round'),
      brk: tx('Start break'),
      what: tx('What next?'),
      more: tx('+{n} min'),
    },
  }
}

let sig = '',
  /** the task it was swiped away for: it stays away until the next one */
  hushed = ''

/** Keep it in step with the plan. Called every second and after each change; shows only what changed. */
export function syncNote(alert?: { title: string; body: string }) {
  if (!notifyOn() || S.preview || S.onboardingReplay || (!isViewingToday() && !alert)) return
  const c = isViewingToday() ? content() : null
  if (!c) {
    if (sig) void close()
    sig = ''
    if (alert) void show(null, alert)
    return
  }
  const minute = (t: number) => Math.floor(t / 60_000),
    next = [
      c.m,
      minute(c.fin),
      minute(c.rest),
      ...c.tasks.slice(0, 2).map(t => t.t + t.n),
      minute(c.tasks[1]?.at ?? 0),
    ]
  const s = next.join('|') + c.w.now
  if (!alert && (s === sig || hushed === c.tasks[0].id)) return
  sig = s
  if (alert) hushed = ''
  void show(c, alert)
}
/** A timer or a round is over: the same notification says so, once, with a sound. */
export const alertNote = (title: string, body: string) => syncNote({ title, body })

/** Something ended and the lasting notification is off: ask on one of its own, with the same choices. False: it can't. */
export async function askNote(title: string, body: string): Promise<boolean> {
  const r = await reg(),
    state = isViewingToday() ? content() : null
  if (!r?.active || !state) return false
  r.active.postMessage({ type: 'doneby-note', state: { ...state, once: true }, alert: { title, body } })
  return true
}
/** The Pomodoro timer's own question. False: this browser can't show buttons. */
export async function pomoNote(ask: NonNullable<ReturnType<typeof pomoAsk>>): Promise<boolean> {
  const r = await reg()
  if (!r?.active || typeof Notification === 'undefined' || Notification.permission !== 'granted') return false
  r.active.postMessage({
    type: 'doneby-pomo',
    title: ask.title,
    body: tx('What next?'),
    acts: ask.acts.map(x => ({ action: 'p-' + x.a, title: x.label })),
  })
  return true
}

async function show(state: ReturnType<typeof content>, alert?: { title: string; body: string }) {
  const r = await reg()
  // the service worker builds it, so that it looks the same with doneby open or closed
  r?.active?.postMessage({ type: 'doneby-note', state, alert })
}

/** Apply the taps written down by the service worker, oldest first. */
let busy = false
export async function takeTaps() {
  if (busy) return
  busy = true
  let n = 0
  try {
    for (const x of (await takeTapped()) as Tap[]) {
      asLive(() => apply({ ...x, at: Math.min(x.at, Date.now()) }))
      n++
    }
  } finally {
    busy = false
  }
  sig = ''
  if (notifyOn() || !n) return syncNote()
  // only asked because something ended: it stays while there is something to choose, and is gone once time runs again
  const m = asLive(momentNow),
    state = m && m !== 'run' && m !== 'rest' ? content() : null
  if (state) (await reg())?.active?.postMessage({ type: 'doneby-note', state: { ...state, once: true } })
  else await close()
}

function apply(x: Tap) {
  if (x.a === 'p-go' || x.a === 'p-more') return pomoTap(x.a.slice(2), x.at)
  const today = x.date === LIVE_DATE
  // it was about today, and what comes next shows there
  if (today && !isViewingToday()) goToToday()
  // doneby shows another day: change only what was tapped, in its own day
  if (!today || !isViewingToday()) {
    const d = today ? liveDay() : loadDay(x.date),
      it = d?.items.find(i => i.id === x.id)
    if (!d || !it || it.status !== 'todo' || x.a === 'go' || x.a === 'break') return
    if (x.a === 'more') it.m += isRep(it) ? 5 : 10
    else {
      if (isRep(it)) it.repsDone = repsDoneOf(it) + 1
      if (!isRep(it) || it.repsDone! >= it.reps!) {
        it.status = 'done'
        it.doneAt = x.at
        finishInside(it, d.items, x.at)
        passMark(d, it)
      }
      if (S.timer?.id.startsWith(it.id)) S.timer = null
      if (today) stopRest()
    }
    return writeDay(x.date, d)
  }
  // only for the task it was about: another one may be going on by now
  if (cur()?.id !== x.id) return
  choose(x.a, x.at)
  if (x.a === 'done' && S.rest?.waiting) S.rest.startedAt = x.at
}

export function initNotify() {
  document
    .querySelectorAll<HTMLElement>('[data-notify]')
    .forEach(b => (b.onclick = () => void toggleNotify()))
  paintNotify()
  const sw = navigator.serviceWorker
  sw?.addEventListener('message', e => {
    if (e.data?.type === 'doneby-tap') void takeTaps()
    if (e.data?.type === 'doneby-hush') hushed = isPlay() || isViewingToday() ? (asLive(cur)?.id ?? '') : ''
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void takeTaps()
  })
  void takeTaps()
}
