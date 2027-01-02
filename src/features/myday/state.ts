// My day: is it on show, where the next tap lands, and the steps back. What can be done on it: myDay.ts.
import { wokeGuess } from '../../core/honest'
import { markLogged } from '../../core/logged'
import { firstSide, type Side } from '../../core/myDay'
import { D, LIVE_DATE, clockAtForDay, isNight, isPlay, isViewingToday } from '../../core/plan'
import { tidyStart } from '../../core/start'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { atDate, minOfDay, today } from '../../core/time'
import type { Day } from '../../core/types'
import { usualWake } from '../../core/usual'
import { render } from '../render'

/** In Play until today has begun, however much is on it. */
export const isMyDay = () =>
  S.screen === 'play' &&
  isPlay() &&
  isViewingToday() &&
  !S.preview &&
  !S.drafting &&
  !S.onboardingReplay &&
  !D().startedAt

/** What was chosen, for this day; until then the hour and the day say it. */
let chosen: { date: string; side: Side } | null = null
export const side = (): Side => (chosen?.date === LIVE_DATE ? chosen.side : firstSide(D(), Date.now()))
export const setSide = (s: Side) => void (chosen = { date: LIVE_DATE, side: s })

/* ----- waking up ----- */
/** Is waking up on it? Not when it is switched off, and not in the middle of the night, before anybody slept. */
export const hasWake = () =>
  S.set.wake !== false && (!!D().wokeAt || (!isNight() && minOfDay(Date.now()) >= 240))
/** In the morning you have just woken up; later it was most likely at the usual time. */
function wakeGuess(): number {
  const now = Math.floor(Date.now() / 60_000) * 60_000,
    u = usualWake(LIVE_DATE)
  if (minOfDay(now) < 720 && LIVE_DATE === today()) return now
  const at = atDate('00:00', LIVE_DATE) + (u?.enough ? u.min : 420) * 60_000
  return Math.min(at, now)
}
/** When this day began, said or guessed. */
export const wake = (): { at: number; guess: boolean } | null =>
  hasWake() ? { at: D().wokeAt ?? wakeGuess(), guess: !D().wokeAt || wokeGuess(D()) } : null
/** A clock time of today as a moment that isn't ahead: nobody woke up in the future, that was last night. */
export const wakeMoment = (clock: string) => {
  const at = atDate(clock, LIVE_DATE)
  return at > Date.now() + 60_000 ? at - 864e5 : at
}
export const momentOf = (clock: string, id?: string) => clockAtForDay(clock, id)

/* ----- every change can be taken back ----- */
/** What was on the day before this sitting: done, it was planned first. Everything else that is done was only logged. */
let had: { date: string; ids: Set<string> } | null = null
let steps: { date: string; was: string; key: string }[] = []
const KEEP = ['items', 'wokeAt', 'wokeBy', 'blocks'] as const
export const canUndo = () => steps.some(s => s.date === LIVE_DATE)
/** Changes the day and lays its times out again. `key`: taps that belong together are one step back. */
export function change(fn: (d: Day) => void, key = '') {
  const d = D(),
    was = JSON.stringify(Object.fromEntries(KEEP.map(k => [k, d[k]])))
  if (!key || steps.at(-1)?.key !== key) steps = [...steps, { date: LIVE_DATE, was, key }].slice(-40)
  const w = wake()
  if (w && !d.wokeAt) {
    d.wokeAt = w.at
    d.wokeBy = ['guess', w.at]
  }
  if (had?.date !== LIVE_DATE)
    had = { date: LIVE_DATE, ids: new Set(d.items.filter(i => !i.logged).map(i => i.id)) }
  fn(d)
  markLogged(d.items, had.ids)
  tidyStart(d, Date.now())
  save()
  S.rowCache.clear()
  render()
}
export function undo() {
  const s = steps.pop()
  if (!s || s.date !== LIVE_DATE) return
  const d = D(),
    was = JSON.parse(s.was) as Partial<Day>
  for (const k of KEEP) {
    if (was[k] === undefined) delete d[k]
    else Object.assign(d, { [k]: was[k] })
  }
  save()
  S.rowCache.clear()
  render()
}
/** The day has begun, or another one is here: nothing to take back any more. */
export function begun() {
  steps = []
  chosen = had = null
}
