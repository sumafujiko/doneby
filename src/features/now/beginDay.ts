// "Begin your day": the first thing in Play on a new day. The ways to make a plan, and one small line to say that you
// are awake. With a plan already, that line stands on the card of its first task.
import { eventsNow } from '../../core/events'
import { LIVE_DATE, isViewingToday, liveDay, title } from '../../core/plan'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import { hm, parseClock, parseLocalDate, today } from '../../core/time'
import { wakeTimeFor } from '../../core/usual'
import { $, esc } from '../../core/util'
import { openReview } from '../edit/review'
import { render } from '../render'
import { wakeTap, wakeUp } from '../times/times'
import { handover } from '../io/io'
import { bindWays, pasteLink, waysHtml } from '../io/ways'
import { shortDay, tx } from '../settings/lang'
import { openAdd } from '../sheets/add'
import { openShell } from '../spine/create'
import { isPhone } from '../spine/dom'
import { setMode } from '../spine/mode'
import { inAccount } from '../sync/sync'

/** True when this device holds at least one past day with recorded tasks or events. */
export function hasPastHistory(): boolean {
  if (
    listDays().some(
      d => d.date < LIVE_DATE && (!!d.startedAt || d.items.some(i => !i.draft && i.status !== 'dropped')),
    )
  ) {
    return true
  }
  return eventsNow().some(e => e.date < LIVE_DATE)
}

const SUN =
  '<svg viewBox="0 0 9 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path d="M4 0h1v1H4zM1 1h1v1H1zM7 1h1v1H7zM3 2h3v1h1v3H6v1H3V6H2V3h1zM0 4h1v1H0zM8 4h1v1H8zM1 7h1v1H1zM7 7h1v1H7zM4 8h1v1H4z"/></svg>'

let old = false
/** Nothing from before today: this is somebody's first day here. */
export const isNewHere = () => !(old ||= hasPastHistory())

/** The first day and nothing on it yet: the two ways to plan, and nothing else on the page (body.firstDay). */
export const firstEmpty = () =>
  (S.screen === 'play' || S.screen === 'edit') &&
  isViewingToday() &&
  !S.drafting &&
  !S.preview &&
  todayIsEmpty() &&
  !editDirty() &&
  isNewHere()

/** True when today has no scheduled tasks and has not been started yet. */
export function todayIsEmpty(): boolean {
  const d = liveDay()
  return !d.startedAt && !d.items.some(i => !i.draft && i.status !== 'dropped')
}

/** A plan that waits asks for your wake-up only in the morning: this long after the usual one, minutes. */
const MORNING = 5 * 60
/** Should Play ask when you woke up? Not once it is known, the day is under way or it is still the day before. */
export function asksWake(): boolean {
  const d = liveDay()
  if (S.set.wake === false || d.wokeAt || d.startedAt || LIVE_DATE < today() || !hasPastHistory())
    return false
  if (todayIsEmpty()) return true
  const usual = parseClock(wakeTimeFor(LIVE_DATE) || '') || '07:00',
    now = new Date()
  return now.getHours() * 60 + now.getMinutes() < +usual.slice(0, 2) * 60 + +usual.slice(3) + MORNING
}

/** Only how the day started is on it (a shower that is done), and nothing is planned: it still wants a plan. */
export const onlyBegun = () => {
  const d = liveDay()
  return (
    !d.startedAt &&
    !todayIsEmpty() &&
    !d.items.some(i => !i.draft && i.status === 'todo') &&
    handover() === 'fresh'
  )
}

/** True when Play should show "Begin your day": nothing is planned yet. */
export function shouldShowBeginDay(): boolean {
  if (S.preview || S.onboardingReplay || S.drafting) return false
  return todayIsEmpty() && hasPastHistory() && (inAccount() || asksWake())
}

/** You are awake: this moment is your wake-up, and the day follows from it. */
export function awakeNow(back?: () => void) {
  wakeUp(Date.now(), back)
  save()
  S.rowCache.clear()
  render()
}

/** One thing after the other: on a phone right here, in one sheet; on a PC in the tree of Edit. */
export function planMyself() {
  if (isPhone()) return openAdd(undefined, null, true)
  setMode('edit')
  requestAnimationFrame(() => openShell())
}

/** One small line: you are awake now, or since when. Nothing when it isn't asked. */
export function wakeLine(): string {
  const at = liveDay().wokeAt
  if (at && !liveDay().startedAt)
    return (
      '<div class="bdWake"><button type="button" id="bdOther">' +
      esc(tx('Up at {t}', { t: hm(at) })) +
      '</button></div>'
    )
  if (!asksWake()) return ''
  return (
    '<div class="bdWake"><button type="button" id="bdAwake">' +
    SUN +
    esc(tx('I’m awake now')) +
    ' <b data-now>' +
    hm(Date.now()) +
    '</b></button><button type="button" id="bdOther">' +
    esc(tx('another time')) +
    '</button></div>'
  )
}
export function bindWake(el: HTMLElement) {
  const now = el.querySelector<HTMLElement>('#bdAwake'),
    other = el.querySelector<HTMLElement>('#bdOther')
  if (now) now.onclick = () => awakeNow()
  if (other) other.onclick = wakeTap
}
/** The time on it follows the clock. */
export function tickWake() {
  const b = document.querySelector('#bdAwake [data-now]'),
    t = hm(Date.now())
  if (b && b.textContent !== t) b.textContent = t
}

/** The "Begin your day" card right inside Play's #now container: the ways to a plan, and the small line under them. */
export function renderBeginDay(el: HTMLElement) {
  const waits = editDirty(),
    did = liveDay().items.filter(i => i.status === 'done' && !i.draft)
  el.innerHTML =
    '<div class="card nowc playEmpty beginDay" role="region" aria-label="' +
    esc(tx('Begin your day')) +
    '"><div class="bdHead"><div class="kind">' +
    esc(shortDay(parseLocalDate(LIVE_DATE))) +
    '</div><h2>' +
    esc(
      tx(waits ? 'Your plan in Edit is not saved yet' : did.length ? 'What comes next?' : 'Begin your day'),
    ) +
    '</h2>' +
    (did.length
      ? '<p class="bdDid">' + did.map(i => '<span>✓ ' + esc(title(i)) + '</span>').join(' ') + '</p>'
      : '') +
    '</div>' +
    (waits
      ? '<button type="button" class="p" id="peReview">' + esc(tx('Review and save')) + '</button>'
      : waysHtml('peSelf') + pasteLink()) +
    wakeLine() +
    '</div>'
  bindWake(el)
  const review = el.querySelector<HTMLElement>('#peReview')
  if (review)
    review.onclick = () => {
      setMode('edit')
      openReview()
    }
  else bindWays(el, planMyself)
}
