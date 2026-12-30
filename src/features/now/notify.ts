// The one notification: when you are done, what is now and what is next, with "Done" and "+10 min" on it. Opt-in, per
// device. The service worker (public/sw.js) shows the taps: it writes each one down first, then tells an open doneby.
// If none answers, it updates the notification by itself, and what was written down is applied here at the next open,
// at the time of the tap.
import { takeTapped } from '../../core/noteQueue'
import {
  cur,
  finishIf,
  isPlay,
  isRep,
  isViewingToday,
  liveDay,
  LIVE_DATE,
  project,
  title,
  todo,
} from '../../core/plan'
import { isRestOver } from '../../core/play'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { loadDay, writeDay, writeRest, writeTimer } from '../../core/store'
import { hm } from '../../core/time'
import type { Item } from '../../core/types'
import { render } from '../render'
import { tx } from '../settings/lang'
import { dismissRest, markDone, repDone, stopRest } from '../spine/actions'
import { showNote } from '../spine/rowfx'
import { moreTime } from './adjust'
import { showPlayDoneUndo, snapshotForUndo } from './undoDone'

const KEY = 'dp-notify',
  TAG = 'doneby-now'
/** How many tasks ahead the notification knows, for taps while doneby is closed. */
const AHEAD = 8

interface Tap {
  a: 'done' | 'more' | 'go'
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
export const notifyLimit = () => tx('Alerts may not arrive if the phone has put doneby to sleep.')

const reg = async () => (await navigator.serviceWorker?.getRegistration()) ?? null

/** Switch it on or off, from a tap. Says why when it can't work. */
export async function toggleNotify(): Promise<void> {
  if (notifyOn()) {
    localStorage.setItem(KEY, '0')
    sig = ''
    await close()
    paintNotify()
    return
  }
  if (typeof Notification === 'undefined' || !(await reg())?.showNotification)
    return showNote(tx('This browser can’t show it. Install doneby from Chrome’s menu first.'))
  const p =
    Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
  if (p !== 'granted')
    return showNote(tx('Notifications are blocked. Allow them for doneby in the browser’s site settings.'))
  localStorage.setItem(KEY, '1')
  sig = hushed = ''
  syncNote()
  paintNotify()
  showNote((liveDay().startedAt ? '' : tx('It appears once you start the day.') + ' ') + notifyLimit())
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
function content() {
  const c = cur()
  if (!liveDay().startedAt || !c) return null
  const p = project(),
    resting = !!S.rest && S.rest.date === LIVE_DATE && S.rest.itemId === c.id && !isRestOver(S.rest),
    name = (it: Item) =>
      title(it) + (isRep(it) ? ' ' + Math.min(it.reps!, repsDoneOf(it) + 1) + '/' + it.reps : '')
  return {
    date: LIVE_DATE,
    fin: finishIf().tasks,
    rest: resting ? S.rest!.startedAt + S.rest!.minutes * 60_000 : 0,
    tasks: todo()
      .slice(0, AHEAD)
      .map(it => ({
        id: it.id,
        t: name(it),
        at: p.map[it.id],
        n: isRep(it) ? 5 : 10,
        left: isRep(it) ? it.reps! - repsDoneOf(it) : 1,
        name: title(it),
        of: isRep(it) ? it.reps! : 0,
      })),
    // the words, so that the service worker speaks the same language
    w: {
      by: tx('done by {t}'),
      now: tx('now'),
      next: tx('next'),
      rest: tx('Break until {t}'),
      done: tx('Done'),
      go: tx('Start'),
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
  try {
    for (const x of (await takeTapped()) as Tap[]) apply({ ...x, at: Math.min(x.at, Date.now()) })
  } finally {
    busy = false
  }
  sig = ''
  syncNote()
}

function apply(x: Tap) {
  const today = x.date === LIVE_DATE
  // doneby shows another day: change only what was tapped, in its own day
  if (!today || !isViewingToday()) {
    const d = today ? liveDay() : loadDay(x.date),
      it = d?.items.find(i => i.id === x.id)
    if (!d || !it || it.status !== 'todo' || x.a === 'go') return
    if (x.a === 'more') it.m += isRep(it) ? 5 : 10
    else {
      if (isRep(it)) it.repsDone = repsDoneOf(it) + 1
      if (!isRep(it) || it.repsDone! >= it.reps!) {
        it.status = 'done'
        it.doneAt = x.at
      }
      if (S.timer?.id.startsWith(it.id)) S.timer = null
      if (today) stopRest()
    }
    return writeDay(x.date, d)
  }
  const it = liveDay().items.find(i => i.id === x.id)
  if (!it || it.status !== 'todo') return
  if (x.a === 'more') return moreTime(it)
  if (x.a === 'go') {
    if (cur()?.id !== it.id) return
    dismissRest(true)
    if (S.timer?.run) {
      S.timer.run = x.at
      writeTimer()
    }
    return render()
  }
  const snap = snapshotForUndo(it)
  if (isRep(it)) repDone(it)
  else markDone(it)
  // tapped a while ago: everything counts from then
  const done = (it.status as string) === 'done'
  if (done) it.doneAt = x.at
  if (S.rest) {
    S.rest.startedAt = x.at
    if (isRestOver(S.rest)) stopRest()
    else writeRest()
  }
  writeDay(LIVE_DATE, liveDay())
  S.rowCache.clear()
  render()
  if (done) showPlayDoneUndo(it, snap, true)
}

export function initNotify() {
  document
    .querySelectorAll<HTMLElement>('[data-notify]')
    .forEach(b => (b.onclick = () => void toggleNotify()))
  paintNotify()
  const sw = navigator.serviceWorker
  sw?.addEventListener('message', e => {
    if (e.data?.type === 'doneby-tap') void takeTaps()
    if (e.data?.type === 'doneby-hush') hushed = isPlay() || isViewingToday() ? (cur()?.id ?? '') : ''
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void takeTaps()
  })
  void takeTaps()
}
