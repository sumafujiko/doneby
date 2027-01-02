// My day: is it on show, where the next tap lands, and the steps back. What can be done on it: myDay.ts.
import { wokeGuess } from '../../core/honest'
import { markLogged } from '../../core/logged'
import type { News } from '../../core/news'
import { freeByName, isBare, stepFor, type Side, type Step } from '../../core/myDay'
import {
  D,
  LIVE_DATE,
  bedOf,
  clockAtForDay,
  dur,
  gap,
  isNight,
  isPlay,
  isViewingToday,
  liveDay,
} from '../../core/plan'
import { fitTime, habitsOf, layOut, type Habits, type LayDay } from '../../core/sense'
import { setRests } from '../../core/rests'
import { tidyStart } from '../../core/start'
import { S } from '../../core/state'
import { listDays, save } from '../../core/store'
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

/* ----- the four steps ----- */
export type { Step }
const KEY = 'doneby.step'
/** Kept on the device: leaving or reloading comes back to the same step. `big`: the big one was suggested once. */
/** `news`: what the answer of an AI did, until the day begins. */
let at: { date: string; n: Step; big?: boolean; news?: News; full?: boolean } | null = null
const load = () => {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) || 'null')
    return x && typeof x.date === 'string' && [0, 1, 2, 3, 4].includes(x.n) ? x : null
  } catch {
    return null
  }
}
const keep = (x: typeof at) => {
  at = x
  try {
    localStorage.setItem(KEY, JSON.stringify(x))
  } catch {}
}
const now = () => {
  at ??= load()
  const d = liveDay(),
    was = at?.date === LIVE_DATE ? at : null,
    n = stepFor(d, was),
    full = !isBare(d)
  if (!was || was.n !== n || (full && !was.full))
    // a day that begins again has nothing of the one before
    keep({ ...(was && (n || !was.n) ? was : {}), date: LIVE_DATE, n, full })
  return at!
}
/** Taken off one by one, in the steps themselves: that is no day that was cleared. */
const stillHere = () => keep({ ...at!, full: !isBare(D()) })
export const step = (): Step => now().n
export const setStep = (n: Step) => keep({ ...now(), n })
/** True the first time on a day. */
export const suggestOnce = () => !now().big && (keep({ ...now(), big: true }), true)
export const news = () => now().news
export function setNews(x: News | undefined) {
  const { news: _, ...rest } = now()
  keep(x ? { ...rest, news: x } : rest)
}
/** Where the next tap goes: what was done in the first step, what is to come after it. */
export const side = (): Side => (step() === 1 ? 'done' : 'next')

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

/* ----- where things go by themselves (core/sense.ts) ----- */
/** How far back the days are looked at for what this person usually does when. */
const BACK = 28
let usual: { on: string; habits: Habits } | null = null
const habits = () =>
  (usual?.on === LIVE_DATE
    ? usual
    : (usual = {
        on: LIVE_DATE,
        habits: habitsOf(
          listDays()
            .filter(d => d.date < LIVE_DATE)
            .slice(-BACK),
        ),
      })
  ).habits
export const layDay = (d = D()): LayDay => ({
  now: Date.now(),
  wake: d.wokeAt ?? wake()?.at,
  bed: bedOf(d),
  habits: habits(),
  gap: gap(),
  len: it => (it.kind === 'fill' ? it.m : dur(it)),
  leisure: freeByName,
})
/** A time was set for it. The day is laid out around that one last time; from then on the order is the person's own. */
export function settle(d: Day, id: string, key: string) {
  const s = steps.at(-1)
  // the steps of one time belong together
  if (d.tapped || (s?.key === key && (JSON.parse(s.was) as Day).tapped)) layOut(d, layDay(d))
  else fitTime(d, id, layDay(d))
  delete d.tapped
}

/* ----- every change can be taken back ----- */
/** What was on the day before this sitting: done, it was planned first. Everything else that is done was only logged. */
let had: { date: string; ids: Set<string> } | null = null
let steps: { date: string; was: string; key: string; news?: News; back?: () => void }[] = []
const KEEP = [
  'items',
  'wokeAt',
  'wokeBy',
  'blocks',
  'tapped',
  'doneAfter',
  'gap',
  'bed',
  'planStart',
] as const
export const canUndo = () => steps.some(s => s.date === LIVE_DATE)
/**
 * Changes the day and lays its times out again. `key`: taps that belong together are one step back. `back`: what else is
 * taken back with it.
 */
export function change(fn: (d: Day) => void, key = '', back?: () => void) {
  const d = D(),
    was = JSON.stringify(Object.fromEntries(KEEP.map(k => [k, d[k]])))
  if (!key || steps.at(-1)?.key !== key)
    steps = [...steps, { date: LIVE_DATE, was, key, news: news(), back }].slice(-40)
  const w = wake()
  if (w && !d.wokeAt) {
    d.wokeAt = w.at
    d.wokeBy = ['guess', w.at]
  }
  if (had?.date !== LIVE_DATE)
    had = { date: LIVE_DATE, ids: new Set(d.items.filter(i => !i.logged).map(i => i.id)) }
  // nothing is on it yet: whatever comes now has no order of its own
  if (!d.items.some(i => !i.draft && i.status !== 'dropped')) d.tapped = true
  now()
  fn(d)
  stillHere()
  if (d.tapped) layOut(d, layDay(d))
  setRests(d, S.set.gap)
  markLogged(d.items, had.ids)
  tidyStart(d, Date.now())
  save()
  S.rowCache.clear()
  render()
}
/** Time has gone by since it was laid out: again, from now. */
export function layAgain() {
  const d = D()
  if (!d.tapped) return
  layOut(d, layDay(d))
  setRests(d, S.set.gap)
  tidyStart(d, Date.now())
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
  stillHere()
  s.back?.()
  setNews(s.news)
  save()
  S.rowCache.clear()
  render()
}
/** The day has begun, or another one is here: nothing to take back any more. */
export function begun() {
  steps = []
  setNews(undefined)
  had = null
}
