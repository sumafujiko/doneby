// "Begin your day" for returning signed-in users who have history and no plan today: the two ways to make a plan.
import { eventsNow } from '../../core/events'
import { LIVE_DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { listDays } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { esc } from '../../core/util'
import { bindWays, pasteLink, waysHtml } from '../io/ways'
import { shortDay, tx } from '../settings/lang'
import { openShell } from '../spine/create'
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

/** True when today has no scheduled tasks and has not been started yet. */
export function todayIsEmpty(): boolean {
  const d = liveDay()
  return !d.startedAt && !d.items.some(i => !i.draft && i.status !== 'dropped')
}

/** True when Play should show the clean "Begin your day" two-choice prompt. */
export function shouldShowBeginDay(): boolean {
  return inAccount() && hasPastHistory() && todayIsEmpty() && !S.preview && !S.onboardingReplay && !S.drafting
}

/** Planning is done in Edit: go there and ask for the first thing. */
export function planMyself() {
  setMode('edit')
  requestAnimationFrame(() => openShell())
}

/** The "Begin your day" card right inside Play's #now container. */
export function renderBeginDay(el: HTMLElement) {
  el.innerHTML =
    '<div class="card nowc playEmpty beginDay" role="region" aria-label="' +
    esc(tx('Begin your day')) +
    '"><div class="bdHead">' +
    '<div class="bdWord" aria-hidden="true">done<span class="sl">/</span>by</div>' +
    '<div class="kind">' +
    esc(shortDay(parseLocalDate(LIVE_DATE))) +
    '</div><h2>' +
    esc(tx('Begin your day')) +
    '</h2></div>' +
    waysHtml('peSelf') +
    pasteLink() +
    '</div>'
  bindWays(el, planMyself)
}
