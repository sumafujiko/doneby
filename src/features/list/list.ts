// The plan as a list: the right-hand panel, with tick, move, remove and edit.
import { questSignal } from '../onboarding/quest'
import { sizeName, valueText } from '../../core/modules'
import { pips } from '../modules/modules'
import type { Item } from '../../core/types'
import {
  D,
  bedOf,
  cur,
  isPlay,
  isRep,
  isViewingToday,
  lastDone,
  project,
  tOf,
  title,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { atDate, hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { markDone, stopTimer, undo } from '../spine/actions'
import { render } from '../render'
import { dial, openListEditor, syncListEditor } from './editor'
import { GRIP, commit } from '../spine/tree'

// ---- Build B: plan as a list (read + tick) ----
export const wideL = () => matchMedia('(min-width:1200px)').matches
let plHTML = ''
const plv = (it: Item) => (valueText(it) ? '<i class="plv"> · ' + esc(valueText(it)) + '</i>' : '')
let plDragging = false
export function renderPlist() {
  const pl = $('plist')
  if (pl.hidden || plDragging) return
  // never redraw under the user's typing (a name or time being edited in a row)
  if ((document.activeElement as HTMLElement | null)?.matches?.('#plo input:not(.plTi)')) return
  const play = isPlay(),
    d = D(),
    p = project(),
    c = cur(),
    vis = d.items.filter(i => i.status !== 'dropped')
  const h =
    vis
      .map(it => {
        const dn = it.status === 'done',
          cu = c && c.id === it.id,
          t = dn
            ? it.doneAt
              ? hm(it.doneAt)
              : ''
            : cu && !d.startedAt
              ? ''
              : p.map[it.id]
                ? hm(p.map[it.id])
                : '',
          ln = isRep(it)
            ? (!dn && it.repsDone ? it.repsDone + '/' + it.reps : it.reps) + '×' + it.m + 'm'
            : it.m + 'm'
        return (
          '<li data-id="' +
          it.id +
          '" class="' +
          (dn ? 'dn' : '') +
          (cu ? ' cur' : '') +
          (it.w === 'minor' ? ' mn' : '') +
          '">' +
          // ticking is a play action (the NOW card); the list only unticks, unless developer ticks are on
          (dn || S.set.dev
            ? '<button class="plk" aria-label="' +
              (dn ? 'Untick ' : 'Mark done (developer): ') +
              esc(title(it)) +
              '">' +
              PX_CHECK +
              '</button>'
            : '<span class="plk off" aria-hidden="true"></span>') +
          // edit mode: the start time and the name are edited right in the row (the time also by mouse wheel)
          (dn || play || (cu && d.startedAt)
            ? '<span class="pltm">' + (cu && d.startedAt ? 'now' : t) + '</span>'
            : '<input class="pltm plTi" type="time" value="' +
              t +
              '" aria-label="Start time of ' +
              esc(title(it)) +
              ' (24h; scroll to change)">') +
          (dn || play
            ? '<span class="plt">' + esc(title(it)) + plv(it) + '</span>'
            : '<input class="plt plN" value="' + esc(title(it)) + '" aria-label="Name">') +
          '<span class="pll">' +
          ln +
          pips(sizeName(it.w)) +
          '</span>' +
          (dn || play // play mode: the plan is locked
            ? '<span class="pla"></span>'
            : '<span class="pla"><button class="pld" aria-label="Details for ' +
              esc(title(it)) +
              '">⋯</button><button class="plg" aria-label="Reorder ' +
              esc(title(it)) +
              ' (drag, or use the up and down arrow keys)">' +
              GRIP +
              '</button><button class="plr" aria-label="Remove ' +
              esc(title(it)) +
              ' from today">&#215;</button></span>') +
          '</li>'
        )
      })
      .join('') ||
    '<li><span></span><span></span><span class="plt" style="color:var(--mut)">Nothing on the plan.</span></li>'
  const ft =
    (d.wokeAt ? '<span>woke <b>' + hm(d.wokeAt) + '</b></span>' : '') +
    '<span>start <b>' +
    (d.startedAt ? hm(d.startedAt) : '--:--') +
    '</b></span><span>done by <b>' +
    $('capEt').textContent +
    '</b></span>' +
    (bedOf(d) ? '<span>bed <b>' + hm(bedOf(d)) + '</b></span>' : '')
  if (h + ft === plHTML) return syncListEditor()
  plHTML = h + ft
  $('plo').innerHTML = h
  $('plf').innerHTML = ft
  queueMicrotask(syncListEditor)
  $('plo')
    .querySelectorAll<HTMLElement>('li[data-id]')
    .forEach(li => {
      const it = D().items.find(i => i.id === li.dataset.id)
      if (!it) return
      const tk = q('button.plk', li)
      if (tk)
        tk.onclick = () => {
          if (it.status !== 'done') return markDone(it)
          const ld = lastDone()
          if (ld && ld.id !== it.id) {
            if (!S.RM)
              li.animate(
                [
                  { transform: 'translateX(0)' },
                  { transform: 'translateX(-6px)' },
                  { transform: 'translateX(5px)' },
                  { transform: 'none' },
                ],
                { duration: 300 },
              )
            return
          }
          undo(it)
        }
      if (it.status === 'done' || play) return
      q('.pld', li).onclick = () => openListEditor(it.id)
      const nm = q<HTMLInputElement>('.plN', li)
      nm.onkeydown = e => {
        if (e.key === 'Enter') nm.blur()
        if (e.key === 'Escape') {
          nm.value = title(it)
          nm.blur()
        }
      }
      nm.onchange = () => {
        const v = nm.value.trim()
        if (!v || v === title(it)) return
        it.t = v
        save()
        render()
      }
      const ti = li.querySelector<HTMLInputElement>('.plTi')
      if (ti) {
        ti.onchange = () => {
          if (ti.value) it.at = atDate(ti.value, viewDate())
          else delete it.at
          save()
          render()
        }
        // the wheel steps it 15 minutes (and pins it there)
        dial(ti, up => {
          const fallback = isViewingToday() ? Date.now() : atDate('09:00', viewDate())
          const base = typeof it.at === 'number' ? it.at : (project().map[it.id] ?? fallback)
          it.at = Math.round(base / 9e5) * 9e5 + (up ? 9e5 : -9e5)
          save()
          render()
          // the time rolls like a dial: the new value slides in from below (later) or above (earlier) in pixel
          // steps, and the row flashes where it lands (it may have moved, keeping time order: follow it)
          requestAnimationFrame(() => {
            const nt = q<HTMLElement>('#plo li[data-id="' + CSS.escape(it.id) + '"] .plTi')
            if (!nt) return
            nt.classList.add('dial')
            nt.closest('li')?.scrollIntoView({ block: 'nearest' })
            if (S.RM) return
            const dy = up ? 10 : -10
            nt.animate(
              [
                { translate: '0 ' + dy + 'px', opacity: 0 },
                { translate: '0 ' + -dy * 0.2 + 'px', opacity: 1, offset: 0.7 },
                { translate: '0 0', opacity: 1 },
              ],
              { duration: 200, easing: 'steps(5, end)' },
            )
            nt.closest('li')?.animate(
              [
                { background: 'color-mix(in srgb, var(--acc) 16%, transparent)' },
                { background: 'transparent' },
              ],
              { duration: 420, easing: 'steps(4, end)' },
            )
          })
        })
      }
      const g = q('.plg', li)
      g.onkeydown = e => {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
        e.preventDefault()
        plMove(it, e.key === 'ArrowUp' ? -1 : 1)
      }
      g.onpointerdown = e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        plDrag(e, li)
      }
      q('.plr', li).onclick = () => plRemove(it)
    })
}
// move a card one place up or down among the cards still to do (finished cards stay on top)
function plMove(it: Item, dir: number) {
  const d = D(),
    open = d.items.filter(i => i.status !== 'done'),
    i = open.indexOf(it),
    j = i + dir
  if (i < 0 || j < 0 || j >= open.length) return
  ;[open[i], open[j]] = [open[j], open[i]]
  commit(
    d.items
      .filter(x => x.status === 'done')
      .concat(open)
      .map(x => x.id),
  )
  requestAnimationFrame(() => {
    const b = $('plo').querySelector<HTMLElement>('li[data-id="' + CSS.escape(it.id) + '"] .plg')
    if (b) b.focus()
  })
}
/** Drag a row by its grip to a new place among the cards still to do. Esc cancels. */
function plDrag(e: PointerEvent, li: HTMLElement) {
  e.preventDefault()
  const ol = $('plo'),
    rb = li.getBoundingClientRect(),
    grab = e.clientY - rb.top,
    home = li.nextElementSibling
  plDragging = true
  const slot = document.createElement('li')
  slot.className = 'plslot'
  slot.style.height = rb.height + 'px'
  ol.insertBefore(slot, li)
  li.classList.add('pldrag')
  Object.assign(li.style, {
    position: 'fixed',
    left: rb.left + 'px',
    width: rb.width + 'px',
    top: rb.top + 'px',
  })
  let moved = false,
    cancelled = false
  const mv = (ev: PointerEvent) => {
    li.style.top = ev.clientY - grab + 'px'
    const rows = [...ol.querySelectorAll<HTMLElement>('li[data-id]:not(.dn)')].filter(x => x !== li)
    let before: HTMLElement | null = null
    for (const x of rows) {
      const r = x.getBoundingClientRect()
      if (ev.clientY < r.top + r.height / 2) {
        before = x
        break
      }
    }
    let next = slot.nextElementSibling
    if (next === li) next = li.nextElementSibling
    if (before !== next) {
      const pos = new Map(rows.map(x => [x, x.getBoundingClientRect().top]))
      if (before) ol.insertBefore(slot, before)
      else ol.appendChild(slot)
      moved = true
      if (!S.RM)
        rows.forEach(x => {
          const d = pos.get(x)! - x.getBoundingClientRect().top
          if (Math.abs(d) > 1)
            x.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], {
              duration: 220,
              easing: 'cubic-bezier(.2,.8,.2,1)',
            })
        })
    }
    const or = ol.getBoundingClientRect()
    if (ev.clientY < or.top + 30) ol.scrollTop -= 8
    else if (ev.clientY > or.bottom - 30) ol.scrollTop += 8
  }
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return
    // Esc only cancels the drag; it must not also close the list panel
    ev.preventDefault()
    ev.stopImmediatePropagation()
    cancelled = true
    up()
  }
  const up = () => {
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    document.removeEventListener('keydown', key, true)
    li.removeAttribute('style')
    li.classList.remove('pldrag')
    if (cancelled) ol.insertBefore(li, home && home.parentNode === ol ? home : null)
    else ol.insertBefore(li, slot)
    slot.remove()
    plDragging = false
    if (!cancelled && moved)
      commit([...ol.querySelectorAll<HTMLElement>('li[data-id]')].map(x => x.dataset.id!))
    q('.plg', li)?.focus({ preventScroll: true })
  }
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
  document.addEventListener('keydown', key, true)
}
// remove a card from today, with a few seconds to undo
let plUndo: { t: number } | null = null
function plRemove(it: Item) {
  const d = D(),
    at = d.items.indexOf(it)
  if (at < 0) return
  d.items.splice(at, 1)
  if (tOf(it)) stopTimer()
  save()
  render()
  clearTimeout(plUndo?.t)
  const el = $('plToast')
  el.innerHTML = 'Removed <b>' + esc(title(it)) + '</b> <button id="plUn">Undo</button>'
  el.hidden = false
  plUndo = {
    t: setTimeout(() => {
      el.hidden = true
      plUndo = null
    }, 5000),
  }
  $('plUn').onclick = () => {
    clearTimeout(plUndo!.t)
    plUndo = null
    el.hidden = true
    const dd = D()
    if (!dd.items.includes(it)) {
      dd.items.splice(Math.min(at, dd.items.length), 0, it)
      save()
      render()
    }
  }
}
export function openPlist() {
  setTimeout(() => questSignal('list'), 0)
  const pl = $('plist'),
    sc = $('pscrim')
  if (!pl.hidden && !pl.classList.contains('out')) return
  plHTML = ''
  pl.hidden = false
  sc.hidden = wideL()
  document.documentElement.classList.add('lvOn')
  $('lvB').setAttribute('aria-expanded', 'true')
  pl.classList.add('out')
  sc.classList.add('out')
  renderPlist()
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      pl.classList.remove('out')
      sc.classList.remove('out')
    }),
  )
  if (wideL()) {
    S.set.listOpen = true
    saveSet()
  } else $('plX').focus()
}
export function closePlist() {
  const pl = $('plist'),
    sc = $('pscrim')
  if (pl.hidden) return
  document.documentElement.classList.remove('lvOn')
  $('lvB').setAttribute('aria-expanded', 'false')
  if (wideL()) {
    S.set.listOpen = false
    saveSet()
  }
  const fin = () => {
    pl.hidden = true
    sc.hidden = true
    pl.classList.remove('out')
    sc.classList.remove('out')
  }
  if (S.RM) return fin()
  pl.classList.add('out')
  sc.classList.add('out')
  setTimeout(fin, 320)
}
