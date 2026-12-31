// Going on to the next day after midnight: a day lasts until you wake up or start a new one (core/dayroll.ts). One line
// in Play says that it is still the day before, with one tap to begin the new one; in the morning it asks.
import { readJSON, removeKey, writeJSON } from '../../core/backend'
import { DAY_CHOICE, maybeSlept, type DayChoice } from '../../core/dayroll'
import { LIVE_DATE, rollInfo } from '../../core/plan'
import { S } from '../../core/state'
import { asLive, loadDay, save, writeDay } from '../../core/store'
import { hm, parseLocalDate, today } from '../../core/time'
import type { Day } from '../../core/types'
import { esc } from '../../core/util'
import { render } from '../render'
import { curLang, tx } from '../settings/lang'
import { stopRest, stopTimer } from '../spine/actions'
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
  const day = loadDay(date) || ({ date, items: [], coffee: [], brief: {}, v3: 1, v4: 1 } as unknown as Day),
    woke = day.wokeAt
  if (awake) writeDay(date, { ...day, date, wokeAt: Date.now() })
  writeJSON(DAY_CHOICE, { date, at: Date.now() })
  try {
    sessionStorage.setItem(NOTE, JSON.stringify({ date, was, awake, woke }))
  } catch {}
  location.reload()
}

/** After the reload: say it, with the way back to the day before. */
export function tellNewDay() {
  let n: { date: string; was: DayChoice | null; awake: boolean; woke?: number } | null = null
  try {
    n = JSON.parse(sessionStorage.getItem(NOTE) || 'null')
    sessionStorage.removeItem(NOTE)
  } catch {}
  if (!n || n.date !== LIVE_DATE) return
  const day = loadDay(n.date)
  showUndoToast(
    n.awake && day?.wokeAt
      ? tx('Good morning! You woke up at {t}.', { t: hm(day.wokeAt) })
      : tx('This is {day} now.', { day: weekday(n.date) }),
    () => {
      const d = loadDay(n.date)
      if (n.awake && d) {
        if (n.woke) d.wokeAt = n.woke
        else delete d.wokeAt
        writeDay(n.date, d)
      }
      if (n.was) writeJSON(DAY_CHOICE, n.was)
      else removeKey(DAY_CHOICE)
      location.reload()
    },
    'newDayUndo',
    15000,
  )
}

/** The line above the card in Play, while the app is still on the day before. */
export function syncDayBar() {
  let el = document.getElementById('dayBar')
  if (!isCarried() || S.screen !== 'play' || S.preview || S.drafting || S.onboardingReplay)
    return void el?.remove()
  const asks = maybeSlept(rollInfo()),
    old = weekday(LIVE_DATE),
    fresh = weekday(today()),
    html =
      '<p>' +
      esc(
        asks
          ? tx('Did you sleep? This is still {day}.', { day: old })
          : tx('It’s past midnight. This is still {day}.', { day: old }),
      ) +
      '</p><div>' +
      (asks
        ? '<button type="button" data-d="stay">' + esc(tx('Still {day}', { day: old })) + '</button>'
        : '') +
      '<button type="button" class="' +
      (asks ? 'p' : '') +
      '" data-d="go">' +
      esc(asks ? tx('I’m awake: start {day}', { day: fresh }) : tx('Start {day}', { day: fresh })) +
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
  el.querySelector<HTMLElement>('[data-d=go]')!.onclick = () => startNewDay(asks)
  const stay = el.querySelector<HTMLElement>('[data-d=stay]')
  if (stay)
    stay.onclick = () => {
      writeJSON(DAY_CHOICE, { date: LIVE_DATE, at: Date.now() })
      render()
    }
}
