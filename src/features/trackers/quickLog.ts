// Logging under Focus in Play. Trackers that are on hang under the card as one strip, each with today's value: a tap
// logs, and a number or a yes/no unfolds its little form below. The last one opens the choice: which trackers are on, and
// the states. While none is on the strip is one line that opens it.
import { onEvent, eventsReady } from '../../core/events'
import { isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { switchTracker, trackers, trackersOn } from '../../core/trackers'
import type { Tracker } from '../../core/types'
import { esc } from '../../core/util'
import { feel } from '../../fx/feel'
import { foldAway, unfold } from '../../fx/fold'
import { openLibrary } from '../library/library'
import { curLang, tx } from '../settings/lang'
import { bindStateTiles, stateTiles } from '../states/states'
import { bindForm, formHTML, logNow, putValue, todayOf } from './logIt'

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
  (S.myDay
    ? ''
    : '<button type="button" class="trT trMore" id="qlBtn" aria-controls="qlRow" aria-expanded="' +
      open +
      '" aria-label="' +
      esc(tx('Trackers and states')) +
      '">⋯</button>') +
  '</div>' +
  (t ? '<div class="trForm" id="qlRow">' + formHTML(t) + '</div>' : '')

/** What can be switched on, right there, and the states, which are written down here too. */
const choiceHTML = () =>
  '<div class="trPick" id="qlRow"><div class="fg fgAll">' +
  trackers()
    .map(
      x =>
        '<button type="button" class="qlT" data-sw="' +
        esc(x.id) +
        '" aria-pressed="' +
        !!x.on +
        '">' +
        icon(x) +
        esc(tx(x.name)) +
        '</button>',
    )
    .join('') +
  '<button type="button" class="qlMore" id="qlMore">' +
  esc(tx('more…')) +
  '</button></div><p>' +
  esc(tx('How are you?')) +
  '</p>' +
  stateTiles() +
  '</div>'
/** None is on: one line that opens the choice. */
const offHTML = () =>
  '<button type="button" class="trOn" id="qlBtn" aria-controls="qlRow" aria-expanded="' +
  open +
  '">' +
  esc(tx('Turn on trackers')) +
  '</button>'

export function renderQuickLog() {
  const strip = $id('trackStrip')
  if (!strip || closing) return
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
  const on = trackersOn(),
    t = on.find(x => x.id === entering),
    html = !isViewingToday()
      ? ''
      : on.length
        ? stripHTML(on, t) + (open ? choiceHTML() : '')
        : S.myDay
          ? ''
          : offHTML() + (open ? choiceHTML() : ''),
    key = curLang() + html
  // only when something changed: a value that is being typed stays
  if (key === drawn && (strip.childElementCount || !html)) return
  drawn = key
  strip.innerHTML = html
  if (html) bind(strip, on, t)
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
      entering = ''
      renderQuickLog()
      unfold($id('qlRow'))
      host.querySelector<HTMLElement>('.qlT')?.focus({ preventScroll: true })
    }
  host.querySelectorAll<HTMLButtonElement>('[data-sw]').forEach(b => {
    b.onclick = () => {
      const x = trackers().find(y => y.id === b.dataset.sw)
      if (!x) return
      feel(x.on ? 'undone' : 'saved')
      switchTracker(x, !x.on)
      renderQuickLog()
      host.querySelector<HTMLElement>('[data-sw="' + CSS.escape(x.id) + '"]')?.focus({ preventScroll: true })
    }
  })
  bindStateTiles(host, () => void shut())
  host.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach(b => {
    b.onclick = () => {
      const x = on.find(y => y.id === b.dataset.tr)
      if (!x) return
      if (entering === x.id) return logged(x.id)()
      const was = entering
      open = false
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
