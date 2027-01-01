// The bar at the bottom of Edit while today has changes that aren't saved: how many, what they do to the done-by time,
// one step back, throw away, and the way to the review. Nothing of it is on today before that (core/editDraft.ts).
import { startsNow } from '../../core/today'
import { D, LIVE_DATE, doneByAt, editing, mkFrom, onEditToday, todo } from '../../core/plan'
import { keepInside } from '../../core/inside'
import { S } from '../../core/state'
import { asLive, discardEdit, editCount, undoEdit } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { esc } from '../../core/util'
import { SPEED } from '../../fx/move'
import { slideIn } from '../../fx/slide'
import { render } from '../render'
import { shortDay, tx } from '../settings/lang'
import { showNote, showUndoToast } from '../spine/rowfx'
import { openReview, putOnToday } from './review'

/** When the day is done, or '–' when nothing is left to do. */
export const doneByText = () => (todo().length ? doneByAt() : '–')

/** It sinks away. */
function leave(el: HTMLElement | null) {
  if (!el || el.inert) return
  el.inert = true
  if (S.RM || typeof el.animate !== 'function') return el.remove()
  el.animate([{ opacity: 1 }, { transform: 'translateY(40px)', opacity: 0 }], {
    duration: SPEED.quick,
    easing: 'ease-in',
    fill: 'forwards',
  }).onfinish = () => el.remove()
}

const redraw = () => {
  S.rowCache.clear()
  render()
}
export const changesText = (n: number) => tx(n === 1 ? '1 change' : '{n} changes', { n })

/** A small mark on the Edit tab, so that changes that wait are not forgotten on another screen. */
function markTab(n: number) {
  const tab = document.querySelector<HTMLElement>('#scrTabs [data-s="edit"]')
  if (!tab) return
  tab.classList.toggle('unsaved', n > 0)
  if (n) tab.setAttribute('aria-label', tx('Edit') + ' · ' + tx('{n} not saved', { n }))
  else tab.removeAttribute('aria-label')
}

/** Show, change or take away the bar. Called whenever the tree is drawn. */
export function syncEditBar() {
  const n = editCount(),
    here = onEditToday() && !document.querySelector('#landing, #guide')
  markTab(n)
  document.body.classList.toggle('unsaved', here && n > 0)
  let el = document.getElementById('editBar'),
    came = false
  if (!here || !n) return leave(el)
  // it comes back while the old one still goes
  if (el?.inert) {
    el.remove()
    el = null
  }
  const now = editing() ? doneByText() : '',
    was = asLive(doneByText),
    html = n
      ? '<p><b>' +
        esc(changesText(n)) +
        '</b> <span>' +
        esc(tx('not saved yet')) +
        '</span><small>' +
        esc(tx('done by')) +
        ' ' +
        (was === now ? '' : '<s>' + esc(was) + '</s> → ') +
        '<b>' +
        esc(now) +
        '</b></small></p><div><button type="button" data-e="undo"' +
        (S.edit!.undo.length ? '' : ' disabled') +
        '>' +
        esc(tx('Undo')) +
        '</button><button type="button" data-e="drop">' +
        esc(tx('Discard')) +
        '</button><button type="button" class="p" data-e="go">' +
        // one change stands on the screen already: nothing to look over
        esc(tx(n === 1 ? 'Save' : 'Review and save')) +
        '</button></div>'
      : ''
  if (el?.dataset.html === html) return
  if (!el) {
    el = document.createElement('div')
    el.id = 'editBar'
    el.setAttribute('role', 'region')
    document.body.append(el)
    came = true
  }
  el.setAttribute('aria-label', tx('Changes that are not saved yet'))
  // a keyboard stays on the button it was on
  const on = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('#editBar [data-e]')
    ?.dataset.e
  el.dataset.html = html
  el.innerHTML = html
  if (on) el.querySelector<HTMLElement>('[data-e="' + on + '"]')?.focus()
  if (came) slideIn(el, 1, 40, undefined, 'Y')
  el.querySelectorAll<HTMLElement>('[data-e]').forEach(
    b => (b.onclick = ACT[b.dataset.e as keyof typeof ACT]),
  )
}

const ACT = {
  undo() {
    if (undoEdit()) redraw()
  },
  drop() {
    const back = discardEdit()
    redraw()
    showUndoToast(
      tx('Changes thrown away. Today is as it was.'),
      () => {
        back()
        redraw()
      },
      'editBack',
      15000,
    )
  },
  go: () => (editCount() === 1 ? putOnToday() : openReview()),
}
