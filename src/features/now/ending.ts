// "What next?": the choices when a task, a set, a round or a break ends. The NOW card shows them on Play, a bar at the
// bottom on the other screens (and for the Pomodoro timer), and the notification has the same ones (notify.ts).
import { keepClear, lowEdge } from '../../fx/place'
import { setDoneAt, softDue } from '../../core/inside'
import { hm } from '../../core/time'
import { choicesAt, longer, type Choice, type Moment } from '../../core/ending'
import {
  LIVE_DATE,
  D,
  cur,
  elapsed,
  freeUntil,
  gap,
  isRep,
  isViewingToday,
  rounds,
  roundsDone,
  tid,
  title,
} from '../../core/plan'
import { isRestOver } from '../../core/play'
import { repsDoneOf } from '../../core/reps'
import { S } from '../../core/state'
import { asLive, save, writeTimer } from '../../core/store'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { pomoAsk } from '../pomodoro/pomodoro'
import { render } from '../render'
import { t, tx } from '../settings/lang'
import { dismissRest, markDone, repDone, startRest, stopTimer } from '../spine/actions'
import { moreTime } from './adjust'
import { goalMs, rearmRestAfterAdjust } from './alerts'
import { showPlayDoneUndo, snapshotForUndo } from './undoDone'

/** The break or the question that belongs to the task going on. */
const restOf = (c: Item) => (S.rest && S.rest.date === LIVE_DATE && S.rest.itemId === c.id ? S.rest : null)
const begun = (c: Item) => !!S.timer && S.timer.id === tid(c)
/** How long a break before (or in) this task is; one that was planned without gets 5 minutes. */
export const breakMin = (c: Item) => (c.gb ?? gap()) || 5

/** Where the day stands right now, or null when nothing runs today. */
export function momentNow(): Moment | null {
  const c = cur()
  if (!c || !isViewingToday() || !D().startedAt) return null
  const r = restOf(c)
  if (r) return r.waiting ? 'choose' : isRestOver(r) ? 'over' : 'rest'
  if (!begun(c)) return 'choose'
  const goal = goalMs(c)
  return goal !== null && c.kind !== 'open' && elapsed() >= goal ? 'up' : 'run'
}
export const choicesNow = (m: Moment, c: Item): Choice[] =>
  choicesAt(m, { begun: begun(c), fixed: c.kind === 'fill' })

export function choiceLabel(a: Choice, c: Item): string {
  if (a === 'done') return isRep(c) && repsDoneOf(c) + 1 < (c.reps || 0) ? t('setDoneBtn') : t('doneBtn')
  if (a === 'more') return tx('+{n} min', { n: isRep(c) && !restOf(c) ? 5 : 10 })
  if (a === 'break') return tx('{n} min break', { n: restOf(c)?.minutes ?? breakMin(c) })
  const r = restOf(c)
  if (r?.kind === 'rep')
    return isRep(c)
      ? tx('Start set {n}', { n: repsDoneOf(c) + 1 })
      : tx('Start round {n}', { n: Math.min(roundsDone(c) + 1, rounds(c).n) })
  return begun(c) ? tx('Resume') : tx('Start next')
}

/** Do what was chosen. `at`: when (a tap on the notification can be older). */
export const choose = (a: Choice, at = Date.now()): void => asLive(() => doChoice(a, at))
function doChoice(a: Choice, at: number): void {
  const c = cur()
  if (!c) return
  const r = restOf(c)
  if (a === 'done') {
    const snap = snapshotForUndo(c)
    if (isRep(c)) repDone(c)
    else markDone(c)
    if ((c.status as string) === 'done' && at < Date.now() - 1000) setDoneAt(c, D().items, at)
    return showPlayDoneUndo(c, snap, true)
  }
  if (a === 'more') {
    if (!r || r.waiting) return moreTime(c)
    r.minutes = longer(r.minutes, isRestOver(r) ? Date.now() - r.startedAt : 0, 10)
    rearmRestAfterAdjust()
    return render()
  }
  if (a === 'break') {
    if (begun(c) && S.timer!.run) {
      S.timer!.acc = Math.max(0, elapsed() - (Date.now() - at))
      S.timer!.run = null
      writeTimer()
    }
    startRest({
      ...(r ?? { date: LIVE_DATE, kind: 'break', itemId: c.id, minutes: breakMin(c), breakKind: c.gbt }),
      startedAt: at,
      warned: false,
      rang: false,
      waiting: false,
    })
    // chosen on the notification a while ago, and over by now: no late sound
    if (isRestOver(S.rest!) && at < Date.now() - 60_000) S.rest!.warned = S.rest!.rang = true
    return render()
  }
  dismissRest(true)
  if (S.timer?.run && at < S.timer.run) {
    S.timer.run = at
    writeTimer()
  }
}

/** The buttons for this moment, the first one filled. */
export const choicesHTML = (m: Moment, c: Item) =>
  choicesNow(m, c)
    .map(
      (a, i) =>
        '<button type="button"' +
        (i ? '' : ' class="p"') +
        ' data-ch="' +
        a +
        '">' +
        esc(choiceLabel(a, c)) +
        '</button>',
    )
    .join('')
export const bindChoices = (el: HTMLElement) =>
  el
    .querySelectorAll<HTMLElement>('[data-ch]')
    .forEach(b => (b.onclick = () => choose(b.dataset.ch as Choice)))

// ---- a soft time has come ----
/** "around 19:00", and it is: asked once, on today only. */
export const softNow = () =>
  isViewingToday() && !S.drafting && D().startedAt
    ? softDue(D().items, Date.now(), S.timer?.run ? cur()?.id : undefined)
    : undefined

/** Start it right now, before everything else, or leave it where it is. It is never late, and never asked about again. */
const answerSoft = (it: Item, start: boolean) => asLive(() => doSoft(it, start))
function doSoft(it: Item, start: boolean) {
  it.nudged = true
  if (start) {
    const d = D(),
      c = cur()
    if (c && c.id !== it.id) {
      stopTimer()
      d.items.splice(d.items.indexOf(it), 1)
      d.items.splice(d.items.indexOf(c), 0, it)
    }
    dismissRest(true)
  }
  save()
  render()
}

// ---- the bar, wherever the NOW card doesn't ask ----
let closed = '',
  wasFree = false
/** Show, change or take away the bar. Called every second and after each change. */
export const syncEndBar = (): void => asLive(drawEndBar)
function drawEndBar(): void {
  let el = document.getElementById('endBar')
  const c = cur(),
    m = momentNow(),
    free = m === 'choose' && !!freeUntil(c),
    pomo = pomoAsk(),
    soft = softNow(),
    hidden = S.preview || S.onboardingReplay || !!document.querySelector('#landing, #guide')
  // its time has come: the card, the list and the tree say so
  const came = wasFree && !free
  wasFree = free
  if (came) return render()
  let key = '',
    text = '',
    html = ''
  if (!hidden && pomo) {
    key = pomo.key
    text = pomo.title
    html = pomo.acts
      .map((x, i) => '<button type="button"' + (i ? '' : ' class="p"') + '>' + esc(x.label) + '</button>')
      .join('')
  } else if (!hidden && soft) {
    key = 'soft|' + soft.id
    text = tx('Around {t}: {name}', { t: hm(soft.around!), name: title(soft) })
    html =
      '<button type="button" class="p">' +
      esc(tx('Start')) +
      '</button><button type="button">' +
      esc(tx('Later')) +
      '</button>'
  } else if (
    !hidden &&
    c &&
    m &&
    !free &&
    S.screen !== 'play' &&
    (m === 'up' || (restOf(c) && m !== 'rest'))
  ) {
    key = [m, tid(c), S.rest?.startedAt, c.m].join('|')
    text =
      m === 'up'
        ? tx('Time’s up: {name}', { name: title(c) })
        : (m === 'over' ? tx('Break is over') : tx('What next?')) + ' · ' + title(c)
    html = choicesHTML(m, c)
  }
  document.body.classList.toggle('asking', !!key && key !== closed)
  if (!key || key === closed) return el?.remove()
  const sig = key + html
  if (el?.dataset.key === sig) return
  const fresh = !el
  if (!el) {
    el = document.createElement('div')
    el.id = 'endBar'
    el.setAttribute('role', 'alertdialog')
    document.body.append(el)
  }
  el.dataset.key = sig
  el.setAttribute('aria-label', text)
  el.innerHTML =
    '<b>' +
    esc(text) +
    '</b><button type="button" class="x" aria-label="' +
    esc(tx('Close')) +
    '">×</button><div class="ebActs">' +
    html +
    '</div>'
  el.querySelector<HTMLElement>('.x')!.onclick = () => {
    if (soft && !pomo) return answerSoft(soft, false)
    closed = key
    syncEndBar()
  }
  if (pomo)
    el.querySelectorAll<HTMLElement>('.ebActs button').forEach((b, i) => (b.onclick = pomo.acts[i].run))
  else if (soft)
    el.querySelectorAll<HTMLElement>('.ebActs button').forEach(
      (b, i) => (b.onclick = () => answerSoft(soft, !i)),
    )
  else bindChoices(el)
  // where it covers nothing that can be tapped; on a phone it is docked on the tabs (stage.css)
  if (fresh && lowEdge() === innerHeight) keepClear(el)
}
