// The plan as a list: the right-hand panel, with tick, move, remove and edit.
import { clockAttrs } from '../clock'
import { valueText } from '../../core/modules'
import { rarityDef } from '../../core/themes'
import { leafRarity, tapPrio } from '../themes/rarity'
import type { Item } from '../../core/types'
import {
  D,
  bedOf,
  cur,
  gap,
  isPlay,
  isRep,
  isViewingPast,
  isViewingToday,
  dayFree,
  finish,
  lastDone,
  pinIssues,
  project,
  tOf,
  title,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { save, saveSet } from '../../core/store'
import { lenText } from '../timing'
import { atDate, hm, hmin, parseClock } from '../../core/time'
import { $, esc, q } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { countOf, typeOf } from '../../core/taskType'
import { effectiveBreakMinutes, setBreakNode, snipBreak } from '../../core/breaks'
import { markDone, stopTimer, undo } from '../spine/actions'
import { render } from '../render'
import { dial, openListEditor, syncListEditor } from './editor'
import { breakText } from '../spine/row'
import { GRIP, commit } from '../spine/tree'
import { thenText } from '../head/head'
import { issueText } from '../spine/fromNow'
import { tx } from '../settings/lang'

// ---- Build B: plan as a list (read + tick) ----
export const wideL = () => matchMedia('(min-width:1200px)').matches
/** Edit mode on a phone or a small window: the list stands in the tree's place (body.listView). */
export const inlineList = () => document.body.classList.contains('listView')
let plHTML = ''
/** a counter's progress and the task's details, in short: "0/20 cards · Example Book" */
const extras = (it: Item) =>
  [
    typeOf(it) === 'counter' ? countOf(it) + '/' + it.goal + (it.unit ? ' ' + tx(it.unit) : '') : '',
    valueText(it),
  ]
    .filter(Boolean)
    .join(' · ')
const plv = (it: Item) => (extras(it) ? '<i class="plv"> · ' + esc(extras(it)) + '</i>' : '')
let plDragging = false
export function renderPlist() {
  const pl = $('plist')
  if (pl.hidden || plDragging) return
  // never redraw under the user's typing (a name or time being edited in a row)
  if ((document.activeElement as HTMLElement | null)?.matches?.('#plo input:not(.plTi)')) return
  const play = isPlay(),
    pastDay = isViewingPast(),
    lockedView = play || pastDay,
    d = D(),
    p = project(),
    c = cur(),
    vis = d.items.filter(i => i.status !== 'dropped'),
    lbl = S.set.listLabel || 'both',
    dayGap = gap(),
    warn = pinIssues(p),
    free = pastDay ? [] : dayFree().windows,
    fin = finish(p)
  const plQWrap = document.querySelector<HTMLElement>('.plQ')
  if (plQWrap) plQWrap.hidden = pastDay
  paintLabelBtn(lbl)
  const h =
    vis
      .map((it, ix) => {
        const dn = it.status === 'done',
          cu = c && c.id === it.id,
          t = dn
            ? it.doneAt
              ? hm(it.doneAt)
              : ''
            : cu && !d.startedAt
              ? ''
              : p.map[it.id]
                ? hm(it.at ?? p.map[it.id])
                : '',
          ln = lenText(it)
        const prev = vis[ix - 1]?.block,
          b = it.block && it.block !== prev ? d.blocks?.find(x => x.name === it.block) : undefined
        const part = b
          ? '<li class="plblk" data-b="' +
            esc(b.name) +
            '"><b>' +
            esc(b.name) +
            '</b>' +
            (b.role === 'free'
              ? '<span>' + tx('never late') + '</span>'
              : lockedView
                ? b.by
                  ? '<span>' + tx('done by') + ' ' + esc(b.by) + '</span>'
                  : ''
                : '<label>' +
                  tx('done by') +
                  ' <input class="plBy" ' +
                  clockAttrs() +
                  ' value="' +
                  esc(b.by || '') +
                  '"></label>') +
            '</li>'
          : ''
        // the break before an open leaf, as its own quiet row (as on the spine)
        const prevOpen = ix > 0 && vis[ix - 1].status !== 'done'
        // free time before this one: said in place of the break
        const fr = dn ? undefined : free.find(w => Math.abs(w.t1 - p.map[it.id]) < 60_000)
        const brk = fr
          ? '<li class="plfree"><span></span><span>' +
            esc(tx('free time')) +
            ' <b>' +
            hmin(Math.round((fr.t1 - fr.t0) / 60_000)) +
            '</b> · ' +
            hm(fr.t0) +
            '–' +
            hm(fr.t1) +
            '</span></li>'
          : !dn && prevOpen && effectiveBreakMinutes(it, dayGap) > 0
            ? '<li class="plbrk" data-bid="' +
              esc(it.id) +
              '" aria-label="' +
              tx('Break') +
              ': ' +
              esc(breakText(it, dayGap)) +
              '"><span></span><span class="plbt">' +
              esc(breakText(it, dayGap)) +
              '</span>' +
              // edit mode: hover (or focus) the break to type or scroll its minutes, or remove it
              (lockedView
                ? ''
                : '<span class="plbEd"><input class="plbIn" type="number" min="0" max="240" step="5" inputmode="numeric" value="' +
                  effectiveBreakMinutes(it, dayGap) +
                  '" aria-label="' +
                  tx('Break minutes') +
                  '"><span>' +
                  tx('min') +
                  '</span><button type="button" class="plbX" aria-label="' +
                  tx('Remove this break') +
                  '">✕</button></span>') +
              '</li>'
            : ''
        const ic =
          lbl === 'name' ? '' : '<span class="pli" aria-hidden="true">' + esc(it.ic || '•') + '</span>'
        return (
          part +
          brk +
          '<li data-id="' +
          it.id +
          '" data-tier="' +
          leafRarity(it) +
          '" class="' +
          (dn ? 'dn' : '') +
          (cu ? ' cur' : '') +
          (it.w === 'minor' ? ' mn' : '') +
          (!dn && typeof it.at === 'number' ? ' fx' : '') +
          '">' +
          // ticking is a play action (the NOW card); history is read-only
          (!pastDay && (dn || S.set.dev)
            ? '<button class="plk" aria-label="' +
              tx(dn ? 'Undo {name}' : 'Mark {name} done', { name: esc(title(it)) }) +
              '">' +
              PX_CHECK +
              '</button>'
            : '<span class="plk' +
              (dn ? ' ro' : ' off') +
              '" aria-hidden="true">' +
              (dn ? PX_CHECK : '') +
              '</span>') +
          // edit mode: the start time and the name are edited right in the row (read-only on past days)
          (dn || lockedView || (cu && d.startedAt)
            ? '<span class="pltm">' + (cu && d.startedAt ? 'now' : t) + '</span>'
            : '<input class="pltm plTi" ' +
              clockAttrs() +
              ' value="' +
              t +
              '" aria-label="' +
              tx('Start time of {name}', { name: esc(title(it)) }) +
              ' (' +
              tx('scroll to change') +
              ')">') +
          '<span class="pln' +
          (lbl === 'icon' ? ' icOnly' : '') +
          '" title="' +
          esc(title(it)) +
          '">' +
          ic +
          (dn || lockedView || lbl === 'icon'
            ? '<span class="plt">' + (lbl === 'icon' ? '' : esc(title(it)) + plv(it)) + '</span>'
            : '<input class="plt plN" value="' +
              esc(title(it)) +
              '" aria-label="' +
              tx('Name') +
              '">' +
              (extras(it) ? '<i class="plx">' + esc(extras(it)) + '</i>' : '')) +
          '</span>' +
          '<span class="pll"><span class="plm">' +
          ln +
          '</span>' +
          (pastDay
            ? '<i class="plp" title="' + esc(tx(rarityDef(leafRarity(it)).hint)) + '"></i>'
            : '<button type="button" class="plp" aria-label="' +
              esc(
                title(it) +
                  ' · ' +
                  tx('{name}: change the colour', { name: tx(rarityDef(leafRarity(it)).hint) }),
              ) +
              '" title="' +
              esc(tx(rarityDef(leafRarity(it)).hint)) +
              '"></button>') +
          '</span>' +
          (warn[it.id] ? '<span class="pinW">' + esc(issueText(warn[it.id])) + '</span>' : '') +
          (pastDay
            ? '<span class="pla"></span>'
            : dn // a finished leaf on today: fix it after the fact
              ? '<span class="pla fix"><button class="pld" aria-label="' +
                tx('Correct {name} (it is done)', { name: esc(title(it)) }) +
                '">✎</button></span>'
              : play // play mode: the plan is locked
                ? '<span class="pla"></span>'
                : '<span class="pla"><button class="pld" aria-label="' +
                  tx('Details for {name}', { name: esc(title(it)) }) +
                  '">⋯</button><button class="plg" aria-label="' +
                  tx('Reorder {name} (drag, or use the arrow keys)', { name: esc(title(it)) }) +
                  '">' +
                  GRIP +
                  '</button><button class="plr" aria-label="' +
                  tx('Remove {name}', { name: esc(title(it)) }) +
                  '">&#215;</button></span>') +
          '</li>'
        )
      })
      .join('') || '<li class="plNone">' + tx('Nothing on the plan yet.') + '</li>'
  const endTxt = ($('capEt').textContent || '').trim()
  const hasEnd = /^\d{2}:\d{2}$/.test(endTxt)
  const ft =
    (d.wokeAt ? '<span>' + tx('woke') + ' <b>' + hm(d.wokeAt) + '</b></span>' : '') +
    (d.startedAt ? '<span>' + tx('start') + ' <b>' + hm(d.startedAt) + '</b></span>' : '') +
    (hasEnd && fin.later.length
      ? '<span>' +
        tx('tasks done by') +
        ' <b>' +
        hm(fin.tasks) +
        '</b></span><span>' +
        esc(thenText(fin.later)) +
        '</span>'
      : hasEnd
        ? '<span>' +
          tx('done by') +
          ' <b>' +
          // the same number as the big one, which free time and filling tasks never move
          esc(d.blocks?.length || d.items.some(i => i.kind === 'fill' || i.prio) ? hm(fin.tasks) : endTxt) +
          '</b></span>'
        : '') +
    (bedOf(d) ? '<span>' + tx('bed') + ' <b>' + hm(bedOf(d)) + '</b></span>' : '')
  const plf = $('plf')
  plf.hidden = !ft
  plf.style.display = ft ? '' : 'none'
  if (h + ft === plHTML) return syncListEditor()
  plHTML = h + ft
  $('plo').innerHTML = h
  plf.innerHTML = ft
  queueMicrotask(syncListEditor)
  // breaks: type a number (Enter / leaving saves), scroll it in 5-minute steps, or ✕ to remove it
  $('plo')
    .querySelectorAll<HTMLElement>('li.plbrk[data-bid]')
    .forEach(li => {
      const it = D().items.find(i => i.id === li.dataset.bid)
      const inp = q<HTMLInputElement>('input.plbIn', li)
      if (!it || !inp) return
      const apply = () => {
        const m = Math.max(0, Math.min(240, Math.round(+inp.value || 0)))
        if (m === effectiveBreakMinutes(it, gap())) return
        if (m === 0) snipBreak(it)
        else setBreakNode(it, m, gap(), it.gbt)
        save()
        S.rowCache.clear()
        inp.blur()
        render()
      }
      inp.onkeydown = e => {
        if (e.key === 'Enter') apply()
        if (e.key === 'Escape') inp.blur()
      }
      inp.onchange = apply
      inp.addEventListener(
        'wheel',
        e => {
          e.preventDefault()
          inp.value = String(Math.max(0, Math.min(240, (+inp.value || 0) + (e.deltaY < 0 ? 5 : -5))))
          clearTimeout(+(inp.dataset.t || 0))
          inp.dataset.t = String(setTimeout(apply, 600))
        },
        { passive: false },
      )
      q<HTMLButtonElement>('button.plbX', li)!.onclick = () => {
        snipBreak(it)
        save()
        S.rowCache.clear()
        render()
      }
    })
  $('plo')
    .querySelectorAll<HTMLElement>('li.plblk')
    .forEach(li => {
      const b = D().blocks?.find(x => x.name === li.dataset.b),
        inp = li.querySelector<HTMLInputElement>('.plBy')
      if (!b || !inp) return
      inp.onchange = () => {
        const v = parseClock(inp.value)
        if (v) b.by = v
        else delete b.by
        save()
        render()
      }
    })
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
      if (pastDay) return
      const pp = q<HTMLButtonElement>('button.plp', li)
      if (pp) pp.onclick = () => tapPrio(pp, it)
      if (it.status === 'done') {
        q('.pld', li).onclick = () => openListEditor(it.id)
        return
      }
      if (play) return
      q('.pld', li).onclick = () => openListEditor(it.id)
      const nm = q<HTMLInputElement>('.plN', li)
      if (nm)
        nm.onkeydown = e => {
          if (e.key === 'Enter') nm.blur()
          if (e.key === 'Escape') {
            nm.value = title(it)
            nm.blur()
          }
        }
      if (nm)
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
    wrap = $('plW'),
    rb = li.getBoundingClientRect(),
    grab = e.clientY - rb.top,
    home = li.nextElementSibling
  plDragging = true
  wrap.classList.add('dragging')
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
    const or = wrap.getBoundingClientRect()
    if (inlineList()) {
      // the page scrolls here, under the sticky header
      if (ev.clientY < 190) scrollBy(0, -8)
      else if (ev.clientY > innerHeight - 40) scrollBy(0, 8)
    } else if (ev.clientY < or.top + 30) wrap.scrollTop -= 8
    else if (ev.clientY > or.bottom - 30) wrap.scrollTop += 8
  }
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return
    // Esc only cancels the drag; it must not also close the list panel
    ev.preventDefault()
    ev.stopImmediatePropagation()
    cancelled = true
    up()
  }
  const up = (ev?: Event) => {
    if (ev?.type === 'pointercancel') cancelled = true // the phone took the finger away: change nothing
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
    wrap.classList.remove('dragging')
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
  el.innerHTML =
    tx('Removed {name}', { name: '<b>' + esc(title(it)) + '</b>' }) +
    ' <button id="plUn">' +
    tx('Undo') +
    '</button>'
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
/**
 * Edit mode starts as the list, the easy way to change a plan: in the tree's place on small screens, beside the tree
 * on wide ones. The button by "plan" switches to the tree and back; the choice is remembered (Settings.editView, or
 * Settings.listOpen for the wide panel).
 */
export function syncEditView() {
  const pl = $('plist'),
    edit = !isPlay() && !S.preview,
    any = D().items.some(i => i.status !== 'dropped' && !i.draft),
    want = edit && any && !wideL() && S.set.editView !== 'tree',
    was = inlineList()
  if (want !== was) {
    if (want) {
      // a panel left open slides under no more: it is the page now
      document.documentElement.classList.remove('lvOn')
      pl.classList.remove('out')
      $('pscrim').hidden = true
      plHTML = ''
    }
    document.body.classList.toggle('listView', want)
    // inside the plan's own section, so its header (with + add) stays on screen above the list
    if (want) document.querySelector('.planSec')!.append(pl)
    else $('pscrim').after(pl)
    pl.hidden = !want
  }
  if (edit && any && wideL() && pl.hidden && S.set.listOpen !== false && !document.getElementById('quest'))
    openPlist()
  const b = $('lvB'),
    lbl = tx(want ? 'tree' : 'list')
  const i = b.querySelector('.lvI')
  if (i) i.textContent = (want ? '⋔ ' : '≡ ') + lbl
  b.title = tx(want ? 'Show the plan as a tree' : 'Open the plan as a list')
  if (want) b.setAttribute('aria-expanded', 'true')
  else if (was) b.setAttribute('aria-expanded', 'false')
}
/** The button by "plan": list or tree in Edit mode on small screens, else the list panel in and out. */
export function toggleList() {
  if (!isPlay() && !wideL() && D().items.some(i => i.status !== 'dropped' && !i.draft)) {
    S.set.editView = inlineList() ? 'tree' : 'list'
    saveSet()
    S.rowCache.clear()
    return render()
  }
  if ($('plist').hidden) openPlist()
  else closePlist()
}
export function openPlist() {
  const pl = $('plist'),
    sc = $('pscrim')
  if (inlineList() || (!pl.hidden && !pl.classList.contains('out'))) return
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
/** Phones: swipe down on the bottom-sheet list header (or sideways on tablets) to put the list away. */
export function bindPlistSwipe() {
  const pl = $('plist')
  let x0 = 0,
    y0 = 0,
    delta = 0,
    axis: '' | 'h' | 'v' | 'off' = 'off'
  const isPhoneSheet = () => matchMedia('(max-width: 719px)').matches
  const settle = (close: boolean) => {
    if (axis === 'h' || axis === 'v') {
      pl.style.transition = pl.style.transform = ''
      if (close) closePlist()
    }
    axis = 'off'
  }
  pl.addEventListener(
    'touchstart',
    e => {
      const el = e.target instanceof Element ? e.target : null
      if (
        wideL() ||
        inlineList() ||
        e.touches.length !== 1 ||
        el?.closest('input:focus, select, .plg, .chips')
      ) {
        axis = 'off'
      } else if (isPhoneSheet()) {
        axis = el?.closest('.plh') ? '' : 'off'
      } else {
        axis = ''
      }
      x0 = e.touches[0].clientX
      y0 = e.touches[0].clientY
      delta = 0
    },
    { passive: true },
  )
  pl.addEventListener(
    'touchmove',
    e => {
      if (axis === 'off' || plDragging) return
      const dx = Math.max(0, e.touches[0].clientX - x0)
      const dy = Math.max(0, e.touches[0].clientY - y0)
      if (!axis && Math.max(dx, dy) > 10) {
        if (isPhoneSheet()) axis = dy > dx * 1.2 ? 'v' : 'off'
        else axis = dx > dy * 1.4 ? 'h' : 'off'
      }
      if (axis === 'v') {
        delta = dy
        e.preventDefault()
        pl.style.transition = 'none'
        pl.style.transform = 'translateY(' + Math.round(dy) + 'px)'
      } else if (axis === 'h') {
        delta = dx
        e.preventDefault()
        pl.style.transition = 'none'
        pl.style.transform = 'translateX(' + Math.round(dx) + 'px)'
      }
    },
    { passive: false },
  )
  pl.addEventListener('touchend', () => settle(delta > 80))
  pl.addEventListener('touchcancel', () => settle(false))
}
export function closePlist() {
  const pl = $('plist'),
    sc = $('pscrim')
  if (pl.hidden || inlineList()) return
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

const LABELS = ['both', 'name', 'icon'] as const
const LABEL_TXT = { both: 'icon + name', name: 'name', icon: 'icon' }
const COLS = [
  ['time', 'time'],
  ['len', 'length'],
  ['size', 'size'],
] as const
/**
 * The list header's "view" button and its small panel: how leaves are labelled (icon + name, name, icon) and which
 * columns show. Saved in Settings.listLabel and Settings.listHide.
 */
function paintLabelBtn(lbl: (typeof LABELS)[number]) {
  const hide = S.set.listHide || []
  const ol = $('plo')
  COLS.forEach(([k]) => ol.classList.toggle('no-' + k, hide.includes(k)))
  let b = document.getElementById('plLbl')
  if (!b) {
    b = document.createElement('button')
    b.id = 'plLbl'
    b.className = 'plLbl'
    b.setAttribute('aria-expanded', 'false')
    b.setAttribute('aria-controls', 'plOpt')
    const panel = document.createElement('div')
    panel.id = 'plOpt'
    panel.className = 'plOpt'
    panel.hidden = true
    b.onclick = () => {
      panel.hidden = !panel.hidden
      b!.setAttribute('aria-expanded', String(!panel.hidden))
    }
    $('plX').before(b)
    $('plX').parentElement!.after(panel)
  }
  b.textContent = tx('view')
  b.setAttribute('aria-label', tx('List shows: {what}', { what: tx(LABEL_TXT[lbl]) }))
  const panel = $('plOpt')
  panel.innerHTML =
    '<div class="chips" role="group" aria-label="' +
    tx('Labels') +
    '">' +
    LABELS.map(
      v => '<button data-l="' + v + '" aria-pressed="' + (v === lbl) + '">' + tx(LABEL_TXT[v]) + '</button>',
    ).join('') +
    '</div><div class="chips" role="group" aria-label="' +
    tx('Columns') +
    '">' +
    COLS.map(
      ([k, t]) =>
        '<button data-c="' + k + '" aria-pressed="' + !hide.includes(k) + '">' + tx(t) + '</button>',
    ).join('') +
    '</div>'
  const redraw = () => {
    saveSet()
    plHTML = ''
    renderPlist()
  }
  panel.querySelectorAll<HTMLButtonElement>('[data-l]').forEach(
    x =>
      (x.onclick = () => {
        S.set.listLabel = x.dataset.l as (typeof LABELS)[number]
        redraw()
      }),
  )
  panel.querySelectorAll<HTMLButtonElement>('[data-c]').forEach(
    x =>
      (x.onclick = () => {
        const k = x.dataset.c as (typeof COLS)[number][0],
          h = new Set(S.set.listHide || [])
        if (h.has(k)) h.delete(k)
        else h.add(k)
        S.set.listHide = [...h]
        redraw()
      }),
  )
}
