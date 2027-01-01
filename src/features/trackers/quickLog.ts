// Logging under Focus in Play. Trackers that are on hang under the card as one strip, each with today's value: a tap
// logs, and a number or a yes/no unfolds its little form below. While none is on, one small Log button opens a row with
// weight, coffee and drinks instead.
import { onEvent, eventsReady } from '../../core/events'
import { isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { starters, trackersOn } from '../../core/trackers'
import type { Tracker } from '../../core/types'
import { esc } from '../../core/util'
import { foldAway, unfold } from '../../fx/fold'
import { openLibrary } from '../library/library'
import { curLang, tx } from '../settings/lang'
import { bindForm, formHTML, logNow, putValue, todayOf } from './logIt'

const NOTE =
  '<svg class="qlI" viewBox="0 0 9 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path d="M0 0h7v1H1v7h6V6h1v3H0zM7 1h1v1H7zM6 2h1v1H6zM5 3h1v1H5zM4 4h1v1H4zM3 5h1v1H3zM8 2h1v1H8zM7 3h1v1H7zM6 4h1v1H6zM5 5h1v1H5z"/></svg>'

let open = false,
  /** the tracker whose value is being entered */
  entering = '',
  drawn = '',
  /** what was open folds away first */
  closing = false,
  hooked = false

const $id = (id: string) => document.getElementById(id)
const icon = (t: Tracker) => (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span>' : '')

/** One button for each tracker, its value of today large. */
const stripHTML = (on: Tracker[], t?: Tracker) =>
  '<div class="fg trStrip" role="group" aria-label="' +
  esc(tx('Trackers')) +
  '">' +
  on
    .map(x => {
      const v = todayOf(x)
      return (
        '<button type="button" class="trT' +
        (v ? ' on' : '') +
        '" data-tr="' +
        esc(x.id) +
        '" aria-pressed="' +
        (x === t) +
        '"><small>' +
        icon(x) +
        '<i>' +
        esc(S.myDay && !v ? tx('{name} today?', { name: tx(x.name) }) : tx(x.name)) +
        '</i></small><b>' +
        esc(v || '–') +
        '</b></button>'
      )
    })
    .join('') +
  '</div>' +
  (t ? '<div class="trForm" id="qlRow">' + formHTML(t) + '</div>' : '')

/** The small Log button, and the row it opens. */
const buttonHTML = (on: Tracker[], t?: Tracker) =>
  '<button type="button" class="qlBtn" id="qlBtn" aria-expanded="' +
  open +
  '" aria-controls="qlRow">' +
  NOTE +
  esc(tx('Log')) +
  '</button>' +
  (open
    ? '<div class="qlRow fg fgAll" id="qlRow">' +
      on
        .map(
          x =>
            '<button type="button" class="qlT" data-tr="' +
            esc(x.id) +
            '" aria-pressed="' +
            (x === t) +
            '">' +
            icon(x) +
            esc(tx(x.name)) +
            '</button>',
        )
        .join('') +
      '<button type="button" class="qlMore" id="qlMore">' +
      esc(tx('more…')) +
      '</button>' +
      (t ? formHTML(t) : '') +
      '</div>'
    : '')

export function renderQuickLog() {
  const small = $id('quickLog'),
    strip = $id('trackStrip')
  if (!small || !strip || closing) return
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
  // My day asks only for what the person switched on
  const mine = trackersOn(),
    on = mine.length || S.myDay ? mine : starters(),
    t = on.find(x => x.id === entering),
    host = mine.length ? strip : small,
    html = !isViewingToday() || !on.length ? '' : mine.length ? stripHTML(on, t) : buttonHTML(on, t),
    key = curLang() + html
  // only when something changed: a value that is being typed stays
  if (key === drawn && (host.childElementCount || !html)) return
  drawn = key
  ;(mine.length ? small : strip).innerHTML = ''
  host.innerHTML = html
  if (html) bind(host, on, t)
}

/** Fold away what is open, then draw it without. */
async function shut() {
  if (closing) return
  closing = true
  await foldAway($id('qlRow'))
  closing = open = false
  entering = ''
  renderQuickLog()
}
const logged = (id: string) => () =>
  void shut().then(() => (focusOn(id) || $id('qlBtn'))?.focus({ preventScroll: true }))
const focusOn = (id: string) =>
  document.querySelector<HTMLElement>('.trStrip [data-tr="' + CSS.escape(id) + '"]')

function bind(host: HTMLElement, on: Tracker[], t?: Tracker) {
  const btn = host.querySelector<HTMLButtonElement>('#qlBtn')
  if (btn)
    btn.onclick = () => {
      if (open) return logged('')()
      open = true
      renderQuickLog()
      unfold($id('qlRow'))
      host.querySelector<HTMLElement>('.qlT')?.focus({ preventScroll: true })
    }
  host.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach(b => {
    b.onclick = () => {
      const x = on.find(y => y.id === b.dataset.tr)
      if (!x) return
      if (entering === x.id) return logged(x.id)()
      const was = entering
      if (x.counter === 'coffee' && $id('qlRow')) void shut()
      if (logNow(x, logged(x.id))) return
      entering = x.id
      renderQuickLog()
      if (!was) unfold(host.querySelector<HTMLElement>('.trForm, .qlF'))
      const inp = host.querySelector<HTMLInputElement>('#qlV')
      if (inp) {
        inp.focus({ preventScroll: true })
        inp.select()
      } else host.querySelector<HTMLElement>('[data-yn]')?.focus({ preventScroll: true })
      if (S.myDay) host.querySelector('.trForm')?.scrollIntoView({ block: 'nearest' })
    }
  })
  host.onkeydown = e => {
    if (e.key !== 'Escape' || !$id('qlRow')) return
    e.stopPropagation()
    logged(entering)()
  }
  const more = host.querySelector<HTMLElement>('#qlMore')
  if (more)
    more.onclick = () => {
      void shut()
      openLibrary('track')
    }
  if (t) bindForm(host, v => putValue(t, v, logged(t.id)), t)
}
