// Going on to the next day after midnight: a day lasts until you wake up or start a new one (core/dayroll.ts). One line
// in Play says that it is still the day before, with one tap to begin the new one; in the morning it asks.
import { goalMs } from './alerts'
import { readJSON, removeKey, writeJSON } from '../../core/backend'
import { DAY_CHOICE, maybeSlept, type DayChoice } from '../../core/dayroll'
import { LIVE_DATE, cur, elapsed, rollInfo, tid, title } from '../../core/plan'
import type { Item } from '../../core/types'
import { tookAsPlanned } from './overrun'
import { S } from '../../core/state'
import { asLive, save } from '../../core/store'
import { parseLocalDate, today } from '../../core/time'
import { esc } from '../../core/util'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { awakeNow } from './beginDay'
import { markDone, stopRest, stopTimer } from '../spine/actions'
import { showUndoToast } from '../spine/rowfx'

const NOTE = 'doneby.newday'
const weekday = (date: string) =>
  parseLocalDate(date).toLocaleDateString(
    curLang() === 'ja' ? 'ja-JP' : curLang() === 'de' ? 'de-DE' : 'en-GB',
    {
      weekday: 'long',
    },
  )

/** Is the app still on the day before the calendar's? */
export const isCarried = () => LIVE_DATE < today()

/**
 * Leave the day before and open the new one. `awake`: this is also when you got up. The page is loaded again, because
 * everything in it belongs to one day; the way back is offered there (tellNewDay).
 */
export function startNewDay(awake: boolean) {
  const date = today(),
    was = readJSON<DayChoice>(DAY_CHOICE)
  asLive(() => {
    stopTimer()
    stopRest()
    save()
  })
  writeJSON(DAY_CHOICE, { date, at: Date.now() })
  try {
    sessionStorage.setItem(NOTE, JSON.stringify({ date, was, awake }))
  } catch {}
  location.reload()
}

/** After the reload: say it, with the way back to the day before. */
export function tellNewDay() {
  let n: { date: string; was: DayChoice | null; awake: boolean } | null = null
  try {
    n = JSON.parse(sessionStorage.getItem(NOTE) || 'null')
    sessionStorage.removeItem(NOTE)
  } catch {}
  if (!n || n.date !== LIVE_DATE) return
  const { date, was } = n,
    back = () => {
      if (was) writeJSON(DAY_CHOICE, was)
      else removeKey(DAY_CHOICE)
      location.reload()
    }
  if (n.awake) awakeNow(back)
  else showUndoToast(tx('This is {day} now.', { day: weekday(date) }), back, 'newDayUndo', 15000)
}

const goalOf = (c: Item) => goalMs(c) ?? 0
/** The task whose clock ran on through the night, if one did: longer than three hours past its time. */
function leftRunning() {
  const c = S.timer?.run ? cur() : null
  return c && S.timer!.id === tid(c) && elapsed() - goalOf(c) > 3 * 3_600_000 ? c : null
}
/** Forgotten, but done: finished when its time was up, not this morning. */
function finishedThen(c: Item) {
  asLive(() => {
    const from = S.timer?.run ? Date.now() - elapsed() : c.startAt
    markDone(c)
    tookAsPlanned(c)
    if (from) c.doneAt = from + goalOf(c)
    save()
  })
}

/** The line above the card in Play, while the app is still on the day before. */
export function syncDayBar() {
  let el = document.getElementById('dayBar')
  if (!isCarried() || S.screen !== 'play' || S.preview || S.drafting || S.onboardingReplay)
    return void el?.remove()
  const asks = maybeSlept(rollInfo()),
    old = weekday(LIVE_DATE),
    fresh = weekday(today()),
    left = asks ? leftRunning() : null,
    html = left
      ? // one question, and its answer starts the new day too
        '<p>' +
        esc(tx('Good morning. “{name}” was still running. Did you finish it?', { name: title(left) })) +
        '</p><div><button type="button" data-d="no">' +
        esc(tx('No')) +
        '</button><button type="button" class="p" data-d="yes">' +
        esc(tx('Yes, finished')) +
        '</button></div>'
      : '<p>' +
        esc(
          asks
            ? tx('Good morning. This is still {day}.', { day: old })
            : tx('It’s past midnight. This is still {day}.', { day: old }),
        ) +
        '</p><div>' +
        (asks
          ? '<button type="button" data-d="stay">' + esc(tx('Still {day}', { day: old })) + '</button>'
          : '') +
        '<button type="button" class="' +
        (asks ? 'p' : '') +
        '" data-d="go">' +
        esc(tx('Start {day}', { day: fresh })) +
        '</button></div>'
  if (el?.dataset.html === html) return
  if (!el) {
    el = document.createElement('div')
    el.id = 'dayBar'
    document.getElementById('now')!.before(el)
  }
  el.dataset.html = html
  el.classList.toggle('asks', asks)
  el.innerHTML = html
  el.querySelectorAll<HTMLElement>('[data-d=go], [data-d=no], [data-d=yes]').forEach(
    b =>
      (b.onclick = () => {
        if (left && b.dataset.d === 'yes') finishedThen(left)
        startNewDay(asks)
      }),
  )
  const stay = el.querySelector<HTMLElement>('[data-d=stay]')
  if (stay)
    stay.onclick = () => {
      writeJSON(DAY_CHOICE, { date: LIVE_DATE, at: Date.now() })
      render()
    }
}
