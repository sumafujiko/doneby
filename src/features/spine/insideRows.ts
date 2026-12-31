// What is done during a task ("Podcast" during "Walk") shows inside it: a box to tick and its name, in the tree, the
// list, the NOW card and the task's sheet. Its name opens a small sheet of its own.
import { hostOf, insideOf, tickKid } from '../../core/inside'
import { D, editing, isViewingPast, isViewingToday, title } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { render } from '../render'
import { tx } from '../settings/lang'
import { box, closeSheet, openDur, openSheet } from '../sheets/sheet'
import { showUndoToast } from './rowfx'

/** Ticking is for today, in Play; in Edit and on another day the box only shows how it stands. */
const canTick = () => isViewingToday() && !S.drafting && !editing()

/** One line per task inside `host`, or ''. */
export function insideHTML(host: Item): string {
  const kids = insideOf(host, D().items)
  if (!kids.length) return ''
  const tick = canTick()
  return (
    '<div class="kids" role="group" aria-label="' +
    esc(tx('During {name}', { name: title(host) })) +
    '">' +
    kids
      .map(k => {
        const ok = k.status === 'done',
          mark = '<span class="cbox">' + (ok ? PX_CHECK : '') + '</span>'
        return (
          '<div class="kid' +
          (ok ? ' ok' : '') +
          '">' +
          (tick
            ? '<button type="button" class="kidK" data-kt="' +
              esc(k.id) +
              '" aria-pressed="' +
              ok +
              '" aria-label="' +
              esc(tx(ok ? 'Undo {name}' : 'Tick {name}', { name: title(k) })) +
              '">' +
              mark +
              '</button>'
            : ok
              ? '<span class="kidK" aria-hidden="true">' + mark + '</span>'
              : '') +
          '<button type="button" class="kidN" data-kn="' +
          esc(k.id) +
          '">' +
          (k.ic ? '<span aria-hidden="true">' + esc(k.ic) + '</span> ' : '') +
          '<span>' +
          esc(title(k)) +
          '</span></button></div>'
        )
      })
      .join('') +
    '</div>'
  )
}

const find = (id?: string) => D().items.find(i => i.id === id)

export function bindInside(root: ParentNode, after: () => void = () => {}) {
  root.querySelectorAll<HTMLElement>('[data-kt]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const k = find(b.dataset.kt)
      if (!k) return
      tickKid(k, k.status !== 'done', Date.now())
      save()
      render()
      after()
    }
  })
  root.querySelectorAll<HTMLElement>('[data-kn]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const k = find(b.dataset.kn)
      if (k) openInside(k)
    }
  })
}

/** A task inside another one: what it is, and taking it out again. */
function openInside(k: Item) {
  const host = hostOf(k, D().items),
    done = k.status === 'done',
    past = isViewingPast()
  box.innerHTML =
    '<h4>' +
    (k.ic ? '<span aria-hidden="true">' + esc(k.ic) + '</span> ' : '') +
    esc(title(k)) +
    '</h4><p class="hint">' +
    esc(host ? tx('During {name}', { name: title(host) }) : '') +
    (done ? ' · ' + esc(tx('done')) : '') +
    '<br>' +
    esc(tx('It counts as a task of its own and takes no extra time.')) +
    '</p><div class="opts">' +
    (canTick()
      ? '<button class="p" id="kiD">' + esc(tx(done ? 'Not done after all' : 'Mark as done')) + '</button>'
      : '') +
    (!done && !past
      ? '<button id="kiO">' +
        esc(tx('Do it at its own time')) +
        '</button><button id="kiE">' +
        esc(tx('Change this task')) +
        '</button>'
      : '') +
    '<button id="cx">' +
    esc(tx('Close')) +
    '</button></div>'
  openSheet()
  const on = (id: string, fn: () => void) => {
    const b = document.getElementById(id)
    if (b) b.onclick = fn
  }
  on('kiD', () => {
    tickKid(k, !done, Date.now())
    save()
    S.pendingRender = true
    closeSheet()
  })
  on('kiO', () => {
    const was = k.parent
    delete k.parent
    // right after the task it was in
    const items = D().items,
      from = items.indexOf(k)
    if (host) {
      items.splice(from, 1)
      items.splice(items.indexOf(host) + 1, 0, k)
    }
    save()
    S.pendingRender = true
    closeSheet()
    showUndoToast(tx('{name} has its own time now', { name: title(k) }), () => {
      k.parent = was
      save()
      render()
    })
  })
  on('kiE', () => openDur(k))
  $('cx').onclick = closeSheet
}
