// The plan as a list: the right-hand panel, with tick, move, remove and edit.
import { sizeName } from '../../core/modules'
import { pips } from '../modules/modules'
import type { Item } from '../../core/types'
import { D, cur, isRep, lastDone, project, tOf, title } from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { hm } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { markDone, stopTimer, undo } from '../spine/actions'
import { render } from '../render'
import { openDur } from '../sheets/sheet'
import { commit } from '../spine/tree'
import { valueText } from '../../core/modules'

// ---- Build B: plan as a list (read + tick) ----
export const wideL = () => matchMedia('(min-width:1200px)').matches
export let plHTML = ''
const plv = (it: Item) => (valueText(it) ? '<i class="plv"> · ' + esc(valueText(it)) + '</i>' : '')
export function renderPlist() {
  const pl = $('plist')
  if (pl.hidden) return
  const d = D(),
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
          '"><button class="plk" aria-label="' +
          (dn ? 'Untick ' : 'Mark done: ') +
          esc(title(it)) +
          '">&#10003;</button><span class="pltm">' +
          (cu && d.startedAt ? 'now' : t) +
          '</span>' +
          (dn
            ? '<span class="plt">' + esc(title(it)) + plv(it) + '</span>'
            : '<button class="plt" aria-label="Edit ' +
              esc(title(it)) +
              '">' +
              esc(title(it)) +
              plv(it) +
              '</button>') +
          '<span class="pll">' +
          ln +
          pips(sizeName(it.w)) +
          '</span>' +
          (dn
            ? '<span class="pla"></span>'
            : '<span class="pla"><button class="plu" aria-label="Move ' +
              esc(title(it)) +
              ' up">&#8593;</button><button class="pld" aria-label="Move ' +
              esc(title(it)) +
              ' down">&#8595;</button><button class="plr" aria-label="Remove ' +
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
    (d.bed ? '<span>bed <b>' + hm(d.bed) + '</b></span>' : '')
  if (h + ft === plHTML) return
  plHTML = h + ft
  $('plo').innerHTML = h
  $('plf').innerHTML = ft
  $('plo')
    .querySelectorAll<HTMLElement>('li[data-id]')
    .forEach(li => {
      const it = D().items.find(i => i.id === li.dataset.id)
      if (!it) return
      q('.plk', li).onclick = () => {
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
      if (it.status === 'done') return
      q('.plt', li).onclick = () => openDur(it)
      q('.plu', li).onclick = () => plMove(it, -1)
      q('.pld', li).onclick = () => plMove(it, 1)
      q('.plr', li).onclick = () => plRemove(it)
    })
  $('plAdd').onclick = () => $('addBtn').click()
}
// move a card one place up or down among the cards still to do (finished cards stay on top)
export function plMove(it: Item, dir: number) {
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
    const b = $('plo').querySelector<HTMLElement>(
      'li[data-id="' + CSS.escape(it.id) + '"] .' + (dir < 0 ? 'plu' : 'pld'),
    )
    if (b) b.focus()
  })
}
// remove a card from today, with a few seconds to undo
export let plUndo: { t: number } | null = null
export function plRemove(it: Item) {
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
