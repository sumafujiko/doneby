// "Begin your day": the first thing in Play on a new day. One big button says that you are awake now, and the day
// follows from it; another time is the smaller choice. Under it the plan that waits, or the ways to make one.
import { eventsNow } from '../../core/events'
import { LIVE_DATE, isViewingToday, liveDay, title, todo } from '../../core/plan'
import { S } from '../../core/state'
import { editDirty, listDays, save } from '../../core/store'
import { parseClock, parseLocalDate, today } from '../../core/time'
import { wakeTimeFor } from '../../core/usual'
import { $, esc } from '../../core/util'
import { openReview } from '../edit/review'
import { render } from '../render'
import { wakeTap, wakeUp } from '../times/times'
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

/** True when Play should show "Begin your day": the wake-up button, and the ways to make a plan while there is none. */
export function shouldShowBeginDay(): boolean {
  if (S.preview || S.onboardingReplay || S.drafting) return false
  return asksWake() || (inAccount() && todayIsEmpty() && hasPastHistory())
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

/** What waits under the wake-up button: the plan of today, one that isn't saved yet, or the ways to make one. */
function restHtml(): string {
  if (editDirty())
    return (
      '<p class="bdPlan">' +
      esc(tx('Your plan in Edit is not saved yet')) +
      '</p><button type="button" class="bdOther" id="peReview">' +
      esc(tx('Review and save')) +
      ' →</button>'
    )
  if (todayIsEmpty()) return waysHtml('peSelf') + pasteLink()
  const td = todo()
  return (
    '<p class="bdPlan">' +
    esc(tx(td.length === 1 ? '{n} task' : '{n} tasks', { n: td.length })) +
    ' · ' +
    esc(tx('first: {name}', { name: title(td[0]) })) +
    '</p>'
  )
}

/** The "Begin your day" card right inside Play's #now container. */
export function renderBeginDay(el: HTMLElement) {
  const wake = asksWake()
  el.innerHTML =
    '<div class="card nowc playEmpty beginDay' +
    (wake ? ' asksWake' : '') +
    '" role="region" aria-label="' +
    esc(tx('Begin your day')) +
    '"><div class="bdHead">' +
    '<div class="bdWord" aria-hidden="true">done<span class="sl">/</span>by</div>' +
    '<div class="kind">' +
    esc(shortDay(parseLocalDate(LIVE_DATE))) +
    '</div><h2>' +
    esc(tx('Begin your day')) +
    '</h2></div>' +
    (wake
      ? '<div class="bdWake"><button type="button" class="p" id="bdAwake"><b>' +
        esc(tx('I’m awake now')) +
        '</b><small>' +
        esc(tx('Your day starts from this moment')) +
        '</small></button><button type="button" class="bdOther" id="bdOther">' +
        esc(tx('I woke up at another time')) +
        '</button></div>'
      : '') +
    restHtml() +
    '</div>'
  if (wake) {
    $('bdAwake').onclick = () => awakeNow()
    $('bdOther').onclick = wakeTap
  }
  const review = el.querySelector<HTMLElement>('#peReview')
  if (review)
    review.onclick = () => {
      setMode('edit')
      openReview()
    }
  if (el.querySelector('.ways')) bindWays(el, planMyself)
}
