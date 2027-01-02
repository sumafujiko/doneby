// Writing a value down, from wherever a tracker is met: Log in Play, the Add sheet, the shelf and Stats. It is always for
// today, whatever day is on screen, and Undo takes it back. The first value of a tracker that was off switches it on.
import { LIVE_DATE, isViewingToday, liveDay } from '../../core/plan'
import { changeToday, saveSet } from '../../core/store'
import {
  byDay,
  entriesOf,
  inUnit,
  log,
  starters,
  switchTracker,
  takeBack,
  tidyNumber,
  trackers,
} from '../../core/trackers'
import type { Logged } from '../../core/card'
import type { Tracker } from '../../core/types'
import { esc, q } from '../../core/util'
import { dropLastCup, openCafePick } from '../coffee/coffee'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showUndoToast } from '../spine/rowfx'

export const valueWords = (t: Tracker, v: number) =>
  t.type === 'yes' ? tx(v ? 'Yes' : 'No') : v + (t.unit ? ' ' + tx(t.unit) : t.type === 'count' ? '×' : '')
export const todayOf = (t: Tracker) => {
  const d = byDay(t, undefined, t.counter ? [liveDay()] : []).find(x => x.date === LIVE_DATE)
  return d ? valueWords(t, d.value) : ''
}
/** The last value there is, in the unit used now: a good start for the next one. */
export const lastOf = (t: Tracker) => {
  const e = entriesOf(t).at(-1)
  return e && typeof e.value === 'number' ? tidyNumber(inUnit(e.value, e.unit, t.unit)) : undefined
}

const said = (t: Tracker, words: string, undo: () => void, after?: () => void) =>
  showUndoToast(tx('Logged: {what}', { what: tx(t.name) + words }), () => {
    undo()
    // it was only switched on by this
    if (!t.on) turn(t, false)
    after?.()
  })
const turn = (t: Tracker, on: boolean) => {
  switchTracker(t, on)
  saveSet()
}

/** Write it down, and offer to take it back. */
export function putValue(t: Tracker, v: number | boolean, after?: () => void) {
  const e = log(t, v, LIVE_DATE)
  if (!e) return
  if (!t.on) turn(t, true)
  after?.()
  said(
    t,
    t.type === 'count' && v === 1 ? '' : ' ' + valueWords(t, Number(v)),
    () => void takeBack(t, e),
    after,
  )
}

/**
 * Values an AI's answer had for trackers. One that is off is switched on by it. The same card pasted again changes
 * nothing. Returns what takes it back.
 */
export function writeValues(list: Logged[]): () => void {
  const back: (() => void)[] = [],
    names: string[] = []
  for (const { id, value } of list) {
    const t = trackers().find(x => x.id === id),
      had = t ? entriesOf(t).filter(e => e.date === LIVE_DATE) : []
    if (!t || (t.per === 'many' ? had : had.slice(-1)).some(e => e.value === value)) continue
    const e = log(t, value, LIVE_DATE, { from: 'card' })
    if (!e) continue
    if (!t.on) turn(t, true)
    names.push(tx(t.name) + ' ' + valueWords(t, Number(value)))
    back.push(() => {
      takeBack(t, e)
      if (!t.on) turn(t, false)
    })
  }
  let over = false
  const undo = () => {
    if (over) return
    over = true
    for (const b of back) b()
  }
  if (names.length) showUndoToast(tx('Logged: {what}', { what: names.join(', ') }), undo)
  return undo
}

/** What needs no question is written down at once: true. A number or a yes/no needs its little form: false. */
export function logNow(t: Tracker, after?: () => void): boolean {
  if (t.counter === 'coffee') {
    if (!t.on) turn(t, true)
    openCafePick()
    return true
  }
  if (t.counter) {
    const id = t.counter
    let at = Date.now()
    while (liveDay().taps?.some(x => x.t === at && x.id === id)) at++
    changeToday(d => void (d.taps = (d.taps || []).concat({ t: at, id })))
    if (!t.on) turn(t, true)
    after?.()
    said(
      t,
      '',
      () =>
        changeToday(d => {
          d.taps = d.taps?.filter(x => x.t !== at || x.id !== id)
          if (!d.taps?.length) delete d.taps
        }),
      after,
    )
    return true
  }
  if (t.type !== 'count') return false
  // a count goes up by one; once a day, that is the day's own number
  putValue(t, t.per === 'many' ? 1 : (byDay(t).find(d => d.date === LIVE_DATE)?.value || 0) + 1, after)
  return true
}

/** What is counted during the day: it has a minus and a plus. */
export const isCounted = (t: Tracker) => !!t.counter || (t.type === 'count' && t.per === 'many')
/** What a minus takes back: the last one logged by hand today. Null when there is none (a done task counts by itself). */
function lastOne(t: Tracker): (() => () => void) | null {
  if (t.counter === 'coffee') {
    const at = liveDay().coffee.length - 1
    return at < 0 ? null : () => dropLastCup()
  }
  if (t.counter) {
    const id = t.counter,
      tap = liveDay()
        .taps?.filter(x => x.id === id)
        .at(-1)
    return tap
      ? () => {
          changeToday(d => {
            d.taps = d.taps?.filter(x => x.t !== tap.t || x.id !== id)
            if (!d.taps?.length) delete d.taps
          })
          return () => changeToday(d => void (d.taps = (d.taps || []).concat(tap)))
        }
      : null
  }
  const e = entriesOf(t)
    .filter(x => x.date === LIVE_DATE)
    .at(-1)
  return e
    ? () => {
        takeBack(t, e)
        return () => void log(t, e.value, LIVE_DATE)
      }
    : null
}
export const canLess = (t: Tracker) => !!lastOne(t)
/** One fewer, with Undo. */
export function oneLess(t: Tracker, after: () => void) {
  const undo = lastOne(t)?.()
  if (!undo) return
  after()
  showUndoToast(tx('Taken off: {what}', { what: tx(t.name) }), () => {
    undo()
    after()
  })
}

export const formHTML = (t: Tracker) =>
  '<form class="qlF fgAll" id="qlF"><label for="qlV">' +
  esc(tx(t.name)) +
  '</label>' +
  (t.type === 'yes'
    ? '<div class="qlYN"><button type="button" data-yn="1">' +
      esc(tx('Yes')) +
      '</button><button type="button" data-yn="0">' +
      esc(tx('No')) +
      '</button></div>'
    : '<input class="tin" id="qlV" type="number" inputmode="decimal" step="any" autocomplete="off" value="' +
      (lastOf(t) ?? '') +
      '"><span class="qlU">' +
      esc(t.unit ? tx(t.unit) : '') +
      '</span><button class="p" type="submit">' +
      esc(tx('OK')) +
      '</button>') +
  '</form>'
export function bindForm(root: HTMLElement, done: (v: number | boolean) => void, t: Tracker) {
  root.querySelectorAll<HTMLButtonElement>('[data-yn]').forEach(b => {
    b.onclick = () => done(b.dataset.yn === '1')
  })
  q<HTMLFormElement>('#qlF', root).onsubmit = e => {
    e.preventDefault()
    const inp = root.querySelector<HTMLInputElement>('#qlV'),
      v = inp ? inp.valueAsNumber : NaN
    if (isFinite(v) && !(t.id === 'weight' && v <= 0)) done(v)
    else inp?.focus()
  }
}

/** Log it from anywhere: at once, or in a small sheet. */
export function logTracker(t: Tracker, after?: () => void) {
  if (logNow(t, after)) return
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<h4>' +
    (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span> ' : '') +
    esc(tx('{name} today', { name: tx(t.name) })) +
    '</h4>' +
    formHTML(t) +
    '<div class="fg opts"><button type="button" id="cx">' +
    esc(tx('Cancel')) +
    '</button></div>'
  q('#cx', box).onclick = closeSheet
  bindForm(
    box,
    v => {
      closeSheet()
      putValue(t, v, after)
    },
    t,
  )
  openSheet()
  const inp = box.querySelector<HTMLInputElement>('#qlV')
  inp?.focus({ preventScroll: true })
  inp?.select()
}

/** The trackers as tiles, for the lists of things to add. */
/** `more`: a last tile, for what is not among them. */
export const trackerTiles = (more = '') =>
  '<div class="fg stPick trPick">' +
  starters()
    .map(t => {
      const v = todayOf(t)
      return (
        '<button type="button" data-log="' +
        esc(t.id) +
        '">' +
        (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span> ' : '') +
        esc(tx(t.name)) +
        (v ? ' <small>' + esc(v) + '</small>' : '') +
        '</button>'
      )
    })
    .join('') +
  more +
  '</div>'
export const trackerLabel = () => tx(isViewingToday() ? 'Trackers' : 'Trackers · logged for today')
export function bindTrackerTiles(root: ParentNode, before: () => void = () => {}, after?: () => void) {
  root.querySelectorAll<HTMLElement>('[data-log]').forEach(b => {
    b.onclick = () => {
      const t = starters().find(x => x.id === b.dataset.log)
      if (!t) return
      before()
      logTracker(t, after)
    }
  })
}
