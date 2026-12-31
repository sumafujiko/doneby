// The quick log under Focus in Play: one small closed button. It opens a short row with the trackers that are on: tap,
// enter, done, and it closes again. With no trackers on there is nothing here at all.
import { onEvent, eventsReady } from '../../core/events'
import { LIVE_DATE, liveDay } from '../../core/plan'
import { byDay, entriesOf, inUnit, log, takeBack, tidyNumber, trackersOn } from '../../core/trackers'
import type { Tracker } from '../../core/types'
import { esc, q } from '../../core/util'
import { openCafePick } from '../coffee/coffee'
import { tx } from '../settings/lang'
import { showUndoToast } from '../spine/rowfx'

const NOTE =
  '<svg class="qlI" viewBox="0 0 9 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path d="M0 0h7v1H1v7h6V6h1v3H0zM7 1h1v1H7zM6 2h1v1H6zM5 3h1v1H5zM4 4h1v1H4zM3 5h1v1H3zM8 2h1v1H8zM7 3h1v1H7zM6 4h1v1H6zM5 5h1v1H5z"/></svg>'

let open = false,
  /** the tracker whose value is being entered */
  entering = '',
  drawn = '',
  hooked = false

export const valueWords = (t: Tracker, v: number) =>
  t.type === 'yes' ? tx(v ? 'Yes' : 'No') : v + (t.unit ? ' ' + tx(t.unit) : t.type === 'count' ? '×' : '')
const todayOf = (t: Tracker) => {
  const d = byDay(t, undefined, t.counter ? [liveDay()] : []).find(x => x.date === LIVE_DATE)
  return d ? valueWords(t, d.value) : ''
}
/** The last value there is, in the unit used now: a good start for the next one. */
export const lastOf = (t: Tracker) => {
  const e = entriesOf(t).at(-1)
  return e && typeof e.value === 'number' ? tidyNumber(inUnit(e.value, e.unit, t.unit)) : undefined
}

const formHTML = (t: Tracker) =>
  '<form class="qlF" id="qlF"><label for="qlV">' +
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

export function renderQuickLog() {
  const host = document.getElementById('quickLog')
  if (!host) return
  if (!hooked) {
    hooked = true
    // a list of weights brings hundreds at once: drawn once for all of them
    let waiting = false
    onEvent(() => {
      if (waiting) return
      waiting = true
      requestAnimationFrame(() => {
        waiting = false
        renderQuickLog()
      })
    })
    void eventsReady.then(() => renderQuickLog())
  }
  const on = trackersOn()
  if (!on.length) {
    if (drawn) host.textContent = drawn = ''
    open = false
    return
  }
  const t = open ? on.find(x => x.id === entering) : undefined,
    html =
      '<button type="button" class="qlBtn" id="qlBtn" aria-expanded="' +
      open +
      '" aria-controls="qlRow">' +
      NOTE +
      esc(tx('Log')) +
      '</button>' +
      (open
        ? '<div class="qlRow" id="qlRow">' +
          on
            .map(x => {
              const v = todayOf(x)
              return (
                '<button type="button" class="qlT' +
                (v ? ' on' : '') +
                '" data-tr="' +
                esc(x.id) +
                '" aria-pressed="' +
                (x.id === entering) +
                '">' +
                (x.icon ? '<span aria-hidden="true">' + esc(x.icon) + '</span>' : '') +
                esc(tx(x.name)) +
                (v ? '<small>' + esc(v) + '</small>' : '') +
                '</button>'
              )
            })
            .join('') +
          '</div>' +
          (t ? formHTML(t) : '')
        : '')
  // only when something changed: a value that is being typed stays
  if (html === drawn && host.childElementCount) return
  host.innerHTML = drawn = html
  bind(host, on, t)
}

function shut() {
  open = false
  entering = ''
  renderQuickLog()
}
/** Write it down, close, and offer to take it back. */
function put(t: Tracker, v: number | boolean) {
  const e = log(t, v, LIVE_DATE)
  if (!e) return
  shut()
  document.getElementById('qlBtn')?.focus({ preventScroll: true })
  showUndoToast(
    tx('Logged: {what}', {
      what: tx(t.name) + (t.type === 'count' && v === 1 ? '' : ' ' + valueWords(t, Number(v))),
    }),
    () => {
      takeBack(t, e)
      renderQuickLog()
    },
  )
}

function bind(host: HTMLElement, on: Tracker[], t?: Tracker) {
  q<HTMLButtonElement>('#qlBtn', host).onclick = () => {
    open = !open
    entering = ''
    renderQuickLog()
    host.querySelector<HTMLElement>(open ? '.qlT' : '#qlBtn')?.focus({ preventScroll: true })
  }
  host.querySelectorAll<HTMLButtonElement>('.qlT').forEach(b => {
    b.onclick = () => {
      const x = on.find(y => y.id === b.dataset.tr)
      if (!x) return
      if (x.counter) {
        shut()
        return openCafePick()
      }
      // a count goes up by one; once a day, that is the day's own number
      if (x.type === 'count')
        return put(x, x.per === 'many' ? 1 : (byDay(x).find(d => d.date === LIVE_DATE)?.value || 0) + 1)
      entering = entering === x.id ? '' : x.id
      renderQuickLog()
      const inp = host.querySelector<HTMLInputElement>('#qlV')
      if (inp) {
        inp.focus({ preventScroll: true })
        inp.select()
      } else host.querySelector<HTMLElement>('[data-yn]')?.focus({ preventScroll: true })
    }
  })
  host.onkeydown = e => {
    if (e.key !== 'Escape' || !open) return
    e.stopPropagation()
    shut()
    document.getElementById('qlBtn')?.focus({ preventScroll: true })
  }
  if (!t) return
  host.querySelectorAll<HTMLButtonElement>('[data-yn]').forEach(b => {
    b.onclick = () => put(t, b.dataset.yn === '1')
  })
  q<HTMLFormElement>('#qlF', host).onsubmit = e => {
    e.preventDefault()
    const inp = host.querySelector<HTMLInputElement>('#qlV'),
      v = inp ? inp.valueAsNumber : NaN
    if (isFinite(v) && !(t.id === 'weight' && v <= 0)) put(t, v)
    else inp?.focus()
  }
}
