// The bar at the bottom of Edit while today has changes that aren't saved: how many, what they do to the done-by time,
// one step back, throw away, and the way to the review. Nothing of it is on today before that (core/editDraft.ts).
import { startsNow } from '../../core/today'
import { D, LIVE_DATE, doneByAt, editing, mkFrom, onEditToday, todo } from '../../core/plan'
import { keepInside } from '../../core/inside'
import { S } from '../../core/state'
import { asLive, discardEdit, dropOldEdit, editCount, oldEdit, save, undoEdit } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { esc } from '../../core/util'
import { render } from '../render'
import { shortDay, tx } from '../settings/lang'
import { showNote, showUndoToast } from '../spine/rowfx'
import { openReview, putOnToday } from './review'

/** When the day is done, or '–' when nothing is left to do. */
export const doneByText = () => (todo().length ? doneByAt() : '–')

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
    here = onEditToday() && !document.querySelector('#landing, #guide'),
    old = here && !n ? oldEdit() : null
  markTab(n)
  document.body.classList.toggle('unsaved', here && (n > 0 || !!old))
  let el = document.getElementById('editBar')
  if (!here || (!n && !old)) return el?.remove()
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
      : '<p><b>' +
        esc(tx('Changes from {day} were never saved', { day: shortDay(parseLocalDate(old!.date)) })) +
        '</b></p><div><button type="button" data-e="dropOld">' +
        esc(tx('Throw them away')) +
        '</button><button type="button" class="p" data-e="bring">' +
        esc(tx('Bring its tasks to today')) +
        '</button></div>'
  if (el?.dataset.html === html) return
  if (!el) {
    el = document.createElement('div')
    el.id = 'editBar'
    el.setAttribute('role', 'region')
    document.body.append(el)
  }
  el.setAttribute('aria-label', tx('Changes that are not saved yet'))
  // a keyboard stays on the button it was on
  const on = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('#editBar [data-e]')
    ?.dataset.e
  el.dataset.html = html
  el.innerHTML = html
  if (on) el.querySelector<HTMLElement>('[data-e="' + on + '"]')?.focus()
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
  dropOld() {
    dropOldEdit()
    redraw()
  },
  /** Yesterday's open tasks, as they were planned, after today's: in the copy, to be looked over like every change. */
  bring() {
    const old = oldEdit()
    if (!old) return
    const d = D(),
      used = new Set(d.items.map(i => i.id))
    const idOf = new Map<string, string>()
    const fresh = old.items.map(i => {
      const id = used.has(i.id) ? mkFrom({ t: i.t, m: i.m }, used, LIVE_DATE).id : i.id
      used.add(id)
      idOf.set(i.id, id)
      const { startAt: _s, repLog: _l, ...rest } = i
      return { ...rest, id, ...(i.reps ? { repsDone: 0 } : {}) }
    })
    keepInside(fresh, idOf)
    d.items.push(...fresh)
    // a fixed time that has gone by today is no use any more
    startsNow(d)
    dropOldEdit()
    save()
    redraw()
    showNote(tx('They are at the end of today, not saved yet.'))
  },
}
