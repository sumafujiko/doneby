// The quick log under Focus in Play: one small button that is always there. It opens a short row with the trackers that
// are on (while none is: weight, coffee and drinks): tap, enter, done, and it closes again.
import { onEvent, eventsReady } from '../../core/events'
import { starters } from '../../core/trackers'
import type { Tracker } from '../../core/types'
import { esc, q } from '../../core/util'
import { openLibrary } from '../library/library'
import { tx } from '../settings/lang'
import { bindForm, formHTML, logNow, putValue, todayOf } from './logIt'

const NOTE =
  '<svg class="qlI" viewBox="0 0 9 9" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  '<path d="M0 0h7v1H1v7h6V6h1v3H0zM7 1h1v1H7zM6 2h1v1H6zM5 3h1v1H5zM4 4h1v1H4zM3 5h1v1H3zM8 2h1v1H8zM7 3h1v1H7zM6 4h1v1H6zM5 5h1v1H5z"/></svg>'

let open = false,
  /** the tracker whose value is being entered */
  entering = '',
  drawn = '',
  hooked = false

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
  const on = starters()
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
          '<button type="button" class="qlMore" id="qlMore">' +
          esc(tx('more…')) +
          '</button></div>' +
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
const logged = () => {
  shut()
  document.getElementById('qlBtn')?.focus({ preventScroll: true })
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
      if (x.counter === 'coffee') shut()
      if (logNow(x, logged)) return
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
  const more = host.querySelector<HTMLElement>('#qlMore')
  if (more)
    more.onclick = () => {
      shut()
      openLibrary('track')
    }
  if (t) bindForm(host, v => putValue(t, v, logged), t)
}
