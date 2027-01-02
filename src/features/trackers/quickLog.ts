// Logging under Focus in Play. Every tracker that is on has its line under the card: what is counted has a minus and a
// plus, what is written down once is a line to tap that unfolds its little form, and folds small with its value after
// that. "More" opens the choice: which trackers are on, and the states.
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
import { bindForm, canLess, formHTML, isCounted, logNow, oneLess, putValue, todayOf } from './logIt'

let open = false,
  /** the tracker whose value is being entered */
  entering = '',
  drawn = '',
  /** what was open folds away first */
  closing = false,
  hooked = false

const $id = (id: string) => document.getElementById(id)
const icon = (t: Tracker) => (t.icon ? '<span aria-hidden="true">' + esc(t.icon) + '</span>' : '')

const nameHTML = (x: Tracker, ask = false) =>
  icon(x) + '<i>' + esc(ask ? tx('{name} today?', { name: tx(x.name) }) : tx(x.name)) + '</i>'
const formOf = (x: Tracker) => '<div class="trForm" id="qlRow">' + formHTML(x) + '</div>'
/** Counted during the day: its name, a minus, the number of today, a plus. */
const countHTML = (x: Tracker) => {
  const step = (d: number, label: string, off = false) =>
    '<button type="button" data-step="' +
    d +
    '" data-of="' +
    esc(x.id) +
    '" aria-label="' +
    esc(tx(label) + ': ' + tx(x.name)) +
    '"' +
    (off ? ' disabled' : '') +
    '>' +
    (d < 0 ? '−' : '+') +
    '</button>'
  return (
    '<div class="qlLine qlCount"><span class="qlName">' +
    nameHTML(x) +
    '</span>' +
    step(-1, 'One less', !canLess(x)) +
    '<b aria-live="polite">' +
    esc(todayOf(x).replace('×', '') || '0') +
    '</b>' +
    step(1, 'One more') +
    '</div>'
  )
}
/** Written down: a line to tap, and the small one it becomes. */
const lineHTML = (x: Tracker, small: boolean, t?: Tracker) => {
  const v = todayOf(x)
  return (
    '<button type="button" class="' +
    (small ? 'qlOk' : 'qlLine qlTap') +
    '" data-tr="' +
    esc(x.id) +
    '" aria-expanded="' +
    (x === t) +
    '">' +
    (small ? '<em aria-hidden="true">✓</em>' : '') +
    '<span class="qlName">' +
    nameHTML(x, S.myDay && !v) +
    '</span><b>' +
    esc(v || (small ? '' : tx('Log'))) +
    '</b></button>'
  )
}
const stripHTML = (on: Tracker[], t?: Tracker) => {
  const small = (x: Tracker) => !isCounted(x) && x.per !== 'many' && !!todayOf(x),
    done = on.filter(small)
  return (
    '<div class="qlLines" role="group" aria-label="' +
    esc(tx('Trackers')) +
    '">' +
    on
      .filter(x => !small(x))
      .map(x => (isCounted(x) ? countHTML(x) : lineHTML(x, false, t) + (x === t ? formOf(x) : '')))
      .join('') +
    (done.length ? '<div class="qlDone">' + done.map(x => lineHTML(x, true, t)).join('') + '</div>' : '') +
    (t && small(t) ? formOf(t) : '') +
    (S.myDay
      ? ''
      : '<button type="button" class="qlLine qlOpen" id="qlBtn" aria-controls="qlRow" aria-expanded="' +
        open +
        '">' +
        esc(tx('More trackers')) +
        '</button>') +
    '</div>'
  )
}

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
  document.querySelector<HTMLElement>('.qlLines [data-tr="' + CSS.escape(id) + '"]')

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
  host.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(b => {
    b.onclick = () => {
      const x = on.find(y => y.id === b.dataset.of)
      if (!x) return
      // the line is drawn again: the same button keeps the focus, or the plus when there is nothing left to take off
      const after = () => {
        const had = host.contains(document.activeElement) || document.activeElement === document.body
        renderQuickLog()
        if (!had) return
        const all = [...host.querySelectorAll<HTMLButtonElement>('[data-of="' + CSS.escape(x.id) + '"]')]
        ;(all.find(y => y.dataset.step === b.dataset.step && !y.disabled) || all.at(-1))?.focus({
          preventScroll: true,
        })
      }
      if (b.dataset.step === '1') logNow(x, after)
      else oneLess(x, after)
    }
  })
  host.querySelectorAll<HTMLButtonElement>('[data-tr]').forEach(b => {
    b.onclick = () => {
      const x = on.find(y => y.id === b.dataset.tr)
      if (!x) return
      if (entering === x.id) return logged(x.id)()
      const was = entering
      open = false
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
