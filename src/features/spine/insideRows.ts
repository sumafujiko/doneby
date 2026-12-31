// What is done during a task ("Podcast" during "Walk") shows inside it: a box to tick and its name, in the tree, the
// list, the NOW card and the task's sheet. Its name opens a small sheet of its own.
import { putInto, takeOut } from '../../core/bundle'
import { hostOf, insideOf, tickKid } from '../../core/inside'
import { D, editing, isViewingPast, isViewingToday, title } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import type { Item } from '../../core/types'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { render } from '../render'
import { addInButton, bindDets, canAddInside, detsHTML, saidUndo } from '../details/details'
import { dragOut } from '../details/dropInto'
import { tx } from '../settings/lang'
import { box, closeSheet, openDur, openSheet } from '../sheets/sheet'

/** Ticking is for today, in Play; in Edit and on another day the box only shows how it stands. */
const canTick = () => isViewingToday() && !S.drafting && !editing()

/**
 * What is inside `host`, or '': one line per task, then its details as small icons (features/details). In Edit it ends
 * with a + to put more in. `things` off: the coffee has a row of its own there.
 */
export function insideHTML(host: Item, things = true): string {
  const kids = insideOf(host, D().items),
    dets = detsHTML(host, things),
    // a sheet has a button of its own for it
    more = things && editing() && canAddInside(host)
  if (!kids.length && !dets) return ''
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
    (dets || more ? '<div class="dets">' + dets + (more ? addInButton(host) : '') + '</div>' : '') +
    '</div>'
  )
}

const find = (id?: string) => D().items.find(i => i.id === id)

export function bindInside(root: ParentNode, after: () => void = () => {}) {
  bindDets(root, after)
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
    const k = find(b.dataset.kn),
      host = k && hostOf(k, D().items)
    if (!k || !host || k.status !== 'todo' || !editing() || !b.closest('#list, #plo')) return
    dragOut(b, {
      host: host.id,
      label: title(k),
      alone: true,
      id: k.id,
      drop: at => {
        const to = at.into && find(at.into),
          undo = to ? putInto(D(), k.id, to.id) : takeOut(D(), k.id, at.before)
        if (!undo) return
        S.rowCache.clear()
        save()
        render()
        saidUndo(
          to
            ? tx('{what} is inside {name}', { what: title(k), name: title(to) })
            : tx('{name} has its own time now', { name: title(k) }),
          undo,
        )
      },
    })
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
    const undo = takeOut(D(), k.id)
    save()
    S.pendingRender = true
    closeSheet()
    if (undo) saidUndo(tx('{name} has its own time now', { name: title(k) }), undo)
  })
  on('kiE', () => openDur(k))
  $('cx').onclick = closeSheet
}
