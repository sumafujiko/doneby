// Vertical drag-to-reorder on the spine: uproot pop, ghost slot, dust trail, cancel zone, drop graft, and commit.
import { doneWith, tickKid, topLevel } from '../../core/inside'
import type { Item } from '../../core/types'
import { groupByDrop, reconcileGroups } from '../../core/groups'
import { D, cur, isViewingPast, tOf, tid, startIf, title, validPin } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { $, esc, q } from '../../core/util'
import { hm } from '../../core/time'
import { render } from '../render'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { nope, resetToTodo, stopTimer } from './actions'
import { ease, quick } from './motion'
import { rowEl, suppressNextClick, trackPointerDrag, vibrate, wasCancelled } from './dom'
import { dust, showUndoToast } from './rowfx'
import { chimeBond } from '../../fx/sound'
import { timeAt } from './scale'
import { joinOn, snapOff } from './snap'
import { tx } from '../settings/lang'

/** Create the open-socket ghost slot where the dragged leaf will land. */
function makeGhost(r: HTMLElement, itH: number, side0: 'L' | 'R') {
  const ghost = document.createElement('div')
  ghost.className = 'slot'
  ghost.style.height = r.offsetHeight + 'px'
  ghost.style.setProperty('--cy', r.offsetHeight - itH / 2 + 'px')
  ghost.style.setProperty('--ih', itH + 'px')
  // the open root where the leaf would land: a branch stub grows out of the spine toward the leaf's side, and
  // grows again each time the slot moves (moving it restarts the animation)
  ghost.classList.add(side0)
  ghost.innerHTML = '<i class="stub" aria-hidden="true"></i>'
  return ghost
}

/** Fold rep blocks into the leaf before dragging (like closing a book). */
function foldSubs(kids: HTMLElement | null) {
  if (!kids) return
  if (S.RM) {
    kids.style.display = 'none'
    return
  }
  const h = kids.offsetHeight
  kids.style.overflow = 'hidden'
  kids.style.transformOrigin = '50% 0'
  kids.animate(
    [
      { height: h + 'px', opacity: 1, transform: 'perspective(500px) rotateX(0deg)' },
      { height: '0px', opacity: 0, marginTop: '0px', transform: 'perspective(500px) rotateX(-85deg)' },
    ],
    { duration: quick(220), easing: ease('cubic-bezier(.4,0,.2,1)') },
  ).onfinish = () => {
    kids.style.display = 'none'
  }
}

/** Re-open rep blocks once the leaf is dropped or cancelled. */
function unfoldSubs(kids: HTMLElement | null) {
  if (!kids) return
  kids.getAnimations().forEach(a => a.cancel())
  kids.removeAttribute('style')
  if (S.RM) return
  const h = kids.offsetHeight
  kids.style.transformOrigin = '50% 0'
  kids.animate(
    [
      { height: '0px', opacity: 0, overflow: 'hidden', transform: 'perspective(500px) rotateX(-85deg)' },
      { height: h + 'px', opacity: 1, overflow: 'hidden', transform: 'perspective(500px) rotateX(0deg)' },
    ],
    { duration: quick(300), easing: ease('cubic-bezier(.2,.8,.2,1)') },
  ).onfinish = () => (kids.style.transformOrigin = '')
}

/** Uproot/detach pop: pixel sparks at the vacated node socket + quick elastic lift. */
function uprootPop(list: HTMLElement, r: HTMLElement, lifted: HTMLElement) {
  if (S.RM) return
  const nd = q<HTMLElement>(':scope > .node', r)
  if (nd) {
    const lr = list.getBoundingClientRect(),
      nb = nd.getBoundingClientRect()
    for (let k = 0; k < 6; k++)
      dust(list, nb.left + nb.width / 2 - lr.left, nb.top + nb.height / 2 - lr.top, 0, k)
  }
  lifted.animate([{ scale: '1 1' }, { scale: '0.95 1.1' }, { scale: '1.02 0.98' }, { scale: '1 1' }], {
    duration: quick(320),
    easing: ease('cubic-bezier(.34,1.56,.64,1)'),
  })
}

/** Confirmation sheet when a finished leaf is dragged back down into the open plan. */
function showUntickSheet(it: Item, ids: string[]) {
  box.innerHTML =
    '<h4>' +
    tx('Undo {name}', { name: esc(title(it)) }) +
    '?</h4><p>' +
    tx('it moves back into your plan') +
    '</p><div class="opts"><button class="p" id="uY">' +
    tx('Untick') +
    '</button><button id="uN">' +
    tx('Keep it done') +
    '</button></div>'
  openSheet()
  $('uY').onclick = () => {
    for (const k of doneWith(it, D().items)) tickKid(k, false, 0)
    resetToTodo(it)
    if (tOf(it)) stopTimer()
    commit(ids)
    closeSheet()
  }
  $('uN').onclick = () => {
    S.rowCache.clear()
    S.pendingRender = true
    closeSheet()
  }
}

/** Elastic landing + branch join-on + dust burst when a leaf settles into its new slot. */
function animateDrop(list: HTMLElement, r: HTMLElement, card: HTMLElement, from: DOMRect, fin: () => void) {
  if (S.RM) return fin()
  const to = card.getBoundingClientRect()
  card.animate(
    [
      { transform: 'translate(' + (from.left - to.left) + 'px,' + (from.top - to.top) + 'px) scale(1.04)' },
      { transform: 'translate(0,0) scale(1.03,.94)', offset: 0.72 },
      { transform: 'scale(.99,1.02)', offset: 0.88 },
      { transform: 'none' },
    ],
    { duration: quick(520), easing: ease('cubic-bezier(.34,1.3,.64,1)') },
  )
  setTimeout(
    () => {
      joinOn(r)
      const nd = q(':scope > .node', r)
      if (!nd || !r.isConnected) return
      const lr = list.getBoundingClientRect(),
        nb = nd.getBoundingClientRect()
      for (let k = 0; k < 8; k++)
        dust(list, nb.left + nb.width / 2 - lr.left, nb.top + nb.height / 2 - lr.top, 0, k)
    },
    quick(330, 90),
  )
  r.classList.add('connect')
  setTimeout(() => r.classList.remove('connect'), quick(700, 200))
  vibrate([6, 40, 12])
  setTimeout(fin, quick(560))
}

/** Highlight the closest neighboring leaves around the open drop socket so valid re-graft spots glow clearly. */
function markNearestToGhost(list: HTMLElement, ghost: HTMLElement, dragged: HTMLElement) {
  list.querySelectorAll<HTMLElement>(':scope > .row.near').forEach(el => el.classList.remove('near'))
  let prev: Element | null = ghost.previousElementSibling
  while (prev && (!prev.classList.contains('row') || prev === dragged)) prev = prev.previousElementSibling
  let next: Element | null = ghost.nextElementSibling
  while (next && (!next.classList.contains('row') || next === dragged)) next = next.nextElementSibling
  if (prev) prev.classList.add('near')
  if (next) next.classList.add('near')
}

/** Find the open leaf whose card's middle half sits under `y` (list coordinates), if any. */
function openLeafAtY(y: number, rows: HTMLElement[]) {
  return (
    rows.find(x => {
      if (x.classList.contains('done') || !x.dataset.id) return false
      const c = x.querySelector<HTMLElement>(':scope > .it')
      if (!c) return false
      const t = x.offsetTop + c.offsetTop,
        h = c.offsetHeight
      return y > t + h * 0.25 && y < t + h * 0.75
    }) || null
  )
}

/** Hold over the middle half of another open leaf for ~300ms to arm a drop-to-group bond. */
function createBondTracker(r: HTMLElement, enabled: boolean) {
  let target: HTMLElement | null = null
  let cand: HTMLElement | null = null
  let timer = 0
  const clear = () => {
    clearTimeout(timer)
    cand = null
    if (target) target.classList.remove('bondT')
    target = null
    r.classList.remove('bonding')
  }
  const update = (y: number, rows: HTMLElement[]) => {
    if (!enabled) return false
    const hit = openLeafAtY(y, rows)
    if (hit !== cand) {
      clear()
      if (hit) {
        cand = hit
        timer = window.setTimeout(() => {
          target = hit
          hit.classList.add('bondT')
          r.classList.add('bonding')
          vibrate([10, 30, 10])
        }, 300)
      }
    }
    return !!target
  }
  return { update, clear, getTarget: () => target }
}

/** The clock time a leaf dropped at `y` (screen) is pinned to, or null where a drop only changes the order. */
function pinAt(list: HTMLElement, r: HTMLElement, it: Item, y: number): number | null {
  if (!document.body.classList.contains('scaled')) return null
  const lr = list.getBoundingClientRect(),
    above = y < lr.top,
    // past done, into the free hours below the plan: pinned there too, and done moves with it
    below = y > lr.bottom,
    t = timeAt(y + scrollY)
  if (t === null || !(above || below || typeof it.at === 'number')) return null
  return Math.round(t / 9e5) * 9e5
}

/** Apply clock pinning (scaled view) or flow unpinning (overview) after a vertical drag lands. */
function applyDropPin(
  list: HTMLElement,
  r: HTMLElement,
  it: Item | undefined,
  ev: PointerEvent | undefined,
  moved: boolean,
) {
  if (!moved || !it) return
  if (ev && document.body.classList.contains('scaled')) {
    const want = pinAt(list, r, it, ev.clientY)
    if (want !== null) {
      // never under the leaf above it: a drop inside another leaf's time snaps to just after it ends
      const order = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')].map(x => x.dataset.id!)
      const ok = validPin(it.id, want, order)
      it.at = ok
      if (ok !== want) nope(r)
    }
    return
  }
  // in the overview a pinned leaf that is moved takes the time of the place it is dropped into (unpinned)
  delete it.at
  delete it.around
}

/**
 * Drag a leaf up or down the plan (its time order). Changing sides is a separate gesture near the spine
 * (spine/swipe.ts), so a vertical drag never moves a leaf across.
 */
export function startDrag(e: Pick<PointerEvent, 'clientX' | 'clientY' | 'preventDefault'>, r: HTMLElement) {
  // a day that is over is view-only on the tree (fix it in the list)
  if (isViewingPast()) return
  e.preventDefault()
  r.classList.remove('zin', 'zout')
  const list = $('list'),
    rb = r.getBoundingClientRect(),
    grab = e.clientY - rb.top,
    wasDone = r.classList.contains('done')
  S.dragging = true
  list.classList.add('dragging')
  document.body.classList.add('dragging-now')
  try {
    getSelection()?.removeAllRanges()
  } catch (_) {}
  const block = (ev: Event) => ev.preventDefault()
  document.addEventListener('touchmove', block, { passive: false })
  const itH = q('.it', r).offsetHeight
  const side0: 'L' | 'R' = r.classList.contains('L') ? 'L' : 'R'
  const ghost = makeGhost(r, itH, side0)
  // the card may only travel between the wake-up node and the awake/by node, and the page only scrolls that far
  const capS = $('capS'),
    capB = $('capB'),
    stick = q('.planSec > .sh'),
    cardOff = q('.it', r).offsetTop
  const clampTop = (top: number) => {
    const lt = list.getBoundingClientRect().top,
      lo = capS.getBoundingClientRect().bottom - lt - cardOff,
      // bedtime is hidden in Activity view: the plan ends at done there
      end = capB.offsetParent ? capB : $('capE'),
      hi = end.getBoundingClientRect().bottom - lt - cardOff - itH
    return Math.max(lo, Math.min(hi, top))
  }
  const autoScroll = (cy: number) => {
    const head = stick ? stick.getBoundingClientRect().bottom : 0
    // to scale, the earlier hours above the plan are a place to drop too: scroll on up into them
    if (
      cy < 90 &&
      (document.body.classList.contains('scaled') ? scrollY > 0 : capS.getBoundingClientRect().top < head + 8)
    )
      scrollBy(0, -10)
    else if (cy > innerHeight - 130 && capB.getBoundingClientRect().bottom > innerHeight - 70) scrollBy(0, 10)
  }
  const home = r.nextElementSibling
  list.insertBefore(ghost, r)
  const cz = document.createElement('div')
  cz.className = 'cancelz'
  cz.innerHTML = '<span>' + tx('✕ drop here to put it back') + '</span>'
  document.body.appendChild(cz)
  // the time on the leaf follows the drag: what it says is where it lands
  const dragged = D().items.find(i => i.id === r.dataset.id),
    clock = wasDone ? null : q<HTMLElement>(':scope > .it > .tm b', r),
    clock0 = clock?.innerHTML ?? ''
  const showTime = (y: number) => {
    if (!clock || !dragged) return
    const order = [...list.children]
      .filter(x => x !== r && (x === ghost || (x as HTMLElement).dataset.id))
      .map(x => (x === ghost ? dragged.id : (x as HTMLElement).dataset.id!))
    const want = pinAt(list, r, dragged, y),
      start = startIf(order, dragged.id, want === null ? undefined : validPin(dragged.id, want, order))
    if (start !== undefined && clock.textContent !== hm(start)) clock.textContent = hm(start)
  }
  let cancelled = false
  markNearestToGhost(list, ghost, r)
  const escK = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      // Esc only cancels the drag; it must not also close the list panel
      ev.preventDefault()
      ev.stopImmediatePropagation()
      cancelled = true
      up()
    }
  }
  document.addEventListener('keydown', escK, true)
  const kids = q(':scope>.subs', r)
  foldSubs(kids)
  // the slot now sits where the row was (the row itself is pushed below it until it is lifted out)
  const top0 = ghost.offsetTop
  snapOff(r)
  r.classList.add('drag', 'detached')
  const lifted = q('.it', r)
  uprootPop(list, r, lifted)
  let dustAt = 0
  Object.assign(r.style, { position: 'absolute', left: 0, right: 0, top: top0 + 'px' })
  let lastY = e.clientY,
    moved = false
  const bond = createBondTracker(r, !wasDone && !document.body.classList.contains('play'))
  let detachPointer = () => {}

  // a corner, not the whole bottom edge: that is where you drag to go further down
  const onCancel = (ev: PointerEvent) => {
    const b = cz.getBoundingClientRect()
    return ev.clientY > b.top && ev.clientX < b.right
  }
  const mv = (ev: PointerEvent) => {
    cz.classList.toggle('hot', onCancel(ev))
    const vel = ev.clientY - lastY
    lastY = ev.clientY
    r.style.transform = 'rotate(' + Math.max(-0.8, Math.min(0.8, vel * 0.12)) + 'deg)'
    if (!S.RM) {
      const sideSign = r.classList.contains('L') ? -1 : 1
      const skew = Math.max(-18, Math.min(18, vel * 0.85)) * sideSign
      const stretch = 1 + Math.min(0.28, Math.abs(vel) * 0.014)
      r.style.setProperty('--bskew', skew.toFixed(1) + 'deg')
      r.style.setProperty('--bstretch', stretch.toFixed(3))
    }
    // which way it moves: the stream and chevron follow; it stretches a little with speed; dust trails behind
    if (Math.abs(vel) > 1) {
      r.classList.toggle('gu', vel < 0)
      r.classList.toggle('gd', vel > 0)
    }
    lifted.style.scale = '1 ' + (1 + Math.min(Math.abs(vel), 30) * 0.002).toFixed(3)
    if (!S.RM && Math.abs(vel) > 3 && performance.now() - dustAt > 35) {
      dustAt = performance.now()
      const lr = list.getBoundingClientRect(),
        cr = lifted.getBoundingClientRect()
      dust(
        list,
        cr.left - lr.left + 8 + Math.random() * (cr.width - 16),
        (vel < 0 ? cr.bottom : cr.top) - lr.top,
        vel < 0 ? 1 : -1,
      )
    }
    const top = clampTop(ev.clientY - list.getBoundingClientRect().top - grab),
      y = top + grab
    r.style.top = top + 'px'
    const rows = [...list.querySelectorAll<HTMLElement>('.row')].filter(x => x !== r),
      open = rows.filter(x => !x.classList.contains('done'))
    if (bond.update(y, rows)) {
      autoScroll(ev.clientY)
      return
    }
    let before = null
    if (wasDone) {
      const dn = rows.filter(x => x.classList.contains('done'))
      const lastD = dn[dn.length - 1]
      if (lastD && y < lastD.offsetTop + lastD.offsetHeight + 10) {
        autoScroll(ev.clientY)
        return
      }
    }
    for (const x of open) {
      if (y < x.offsetTop + x.offsetHeight / 2) {
        before = x
        break
      }
    }
    if (!(wasDone && !before && !open.length) && before !== ghost.nextElementSibling && before !== ghost) {
      const pos = new Map(rows.map(x => [x, x.getBoundingClientRect().top]))
      if (before) list.insertBefore(ghost, before)
      else list.appendChild(ghost)
      moved = true
      markNearestToGhost(list, ghost, r)
      vibrate(8)
      if (!S.RM)
        rows.forEach(x => {
          const d = pos.get(x)! - x.getBoundingClientRect().top
          if (Math.abs(d) > 1)
            x.animate([{ transform: 'translateY(' + d + 'px)' }, { transform: 'none' }], {
              duration: quick(420),
              easing: ease('cubic-bezier(.34,1.4,.64,1)'),
            })
        })
    }
    if (moved) showTime(ev.clientY)
    autoScroll(ev.clientY)
  }

  const up = (ev?: PointerEvent) => {
    if (ev && (wasCancelled(ev) || onCancel(ev))) cancelled = true
    if (clock && (cancelled || !moved)) clock.innerHTML = clock0
    suppressNextClick()
    detachPointer()
    document.removeEventListener('touchmove', block)
    document.removeEventListener('keydown', escK, true)
    const bondTo = cancelled ? null : bond.getTarget()
    bond.clear()
    list.querySelectorAll<HTMLElement>(':scope > .row.near').forEach(el => el.classList.remove('near'))
    r.classList.remove('detached')
    cz.classList.add('out')
    setTimeout(() => cz.remove(), 250)
    if (cancelled) {
      unfoldSubs(kids)
      list.classList.remove('dragging')
      document.body.classList.remove('dragging-now')
      // the leaf takes its room back before the slot goes: a shorter page would jump
      r.removeAttribute('style')
      ghost.remove()
      lifted.style.scale = ''
      r.classList.remove('drag', 'L', 'R', 'gu', 'gd')
      r.classList.add(side0)
      list.insertBefore(r, home && home.parentNode === list ? home : null)
      S.dragging = false
      S.rowCache.clear()
      render()
      return
    }
    lifted.style.scale = ''
    r.classList.remove('gu', 'gd')
    if (bondTo && bondTo.dataset.id && r.dataset.id) return bondDrop(r, bondTo, kids, ghost, side0)
    const it = D().items.find(i => i.id === r.dataset.id),
      card = q('.it', r),
      from = card.getBoundingClientRect()
    document.body.classList.remove('dragging-now')
    list.insertBefore(r, ghost)
    // the leaf takes its room back before the slot goes: a shorter page would jump
    r.removeAttribute('style')
    r.classList.remove('drag')
    ghost.remove()
    applyDropPin(list, r, it, ev, moved)
    unfoldSubs(kids)
    r.classList.remove('drag')
    list.classList.remove('dragging')
    const changed = moved,
      ids = [...list.querySelectorAll<HTMLElement>('.row')].map(x => x.dataset.id!)
    const fin = () => {
      S.dragging = false
      if (!changed) return render()
      if (wasDone && moved && it) return showUntickSheet(it, ids)
      commit(ids)
    }
    animateDrop(list, r, card, from, fin)
  }
  detachPointer = trackPointerDrag(mv, up)
}

/** Finish a drag that was dropped onto a leaf: group the two (or join the target's group), with Undo. */
function bondDrop(
  r: HTMLElement,
  target: HTMLElement,
  kids: HTMLElement | null,
  ghost: HTMLElement,
  side0: 'L' | 'R',
) {
  const list = $('list'),
    d = D(),
    before = d.items.map(i => ({ id: i.id, group: i.group, groupId: i.groupId, at: i.at, around: i.around })),
    it = d.items.find(i => i.id === r.dataset.id)
  r.removeAttribute('style')
  r.classList.remove('drag', 'L', 'R')
  ghost.remove()
  unfoldSubs(kids)
  r.classList.add(side0)
  list.classList.remove('dragging')
  document.body.classList.remove('dragging-now')
  S.dragging = false
  const res = groupByDrop(d.items, r.dataset.id!, target.dataset.id!)
  if (!res.ok || !it) {
    nope(r)
    S.rowCache.clear()
    return render()
  }
  // a moved leaf flows into its new place (a pin would fight the group's order)
  delete it.at
  delete it.around
  chimeBond()
  save()
  render()
  // the join pop on both leaves of the new bond
  if (!S.RM)
    requestAnimationFrame(() =>
      [it.id, target.dataset.id!].forEach(id => {
        const rEl = rowEl(id)
        const c = rEl ? q<HTMLElement>(':scope > .it', rEl) : null
        c?.animate([{ scale: '1' }, { scale: '1.06' }, { scale: '0.98' }, { scale: '1' }], {
          duration: quick(360),
          easing: ease('steps(4, end)'),
        })
      }),
    )
  showUndoToast(tx(res.joined ? 'Joined {name}' : 'Grouped into {name}', { name: res.name }), () => {
    const dd = D(),
      byId = new Map(dd.items.map(i => [i.id, i]))
    dd.items = before.map(b => byId.get(b.id)!).filter(Boolean)
    for (const b of before) {
      const x = byId.get(b.id)
      if (!x) continue
      if (b.group) x.group = b.group
      else delete x.group
      if (b.groupId) x.groupId = b.groupId
      else delete x.groupId
      if (typeof b.at === 'number') x.at = b.at
      if (b.around) x.around = b.around
    }
    chimeBond(true)
    save()
    render()
  })
}

/** Save a new row ordering to today's day items and redraw. */
export function commit(ids: string[]) {
  const uniqueIds = [...new Set(ids)]
  const d = D(),
    byId = new Map(d.items.map(i => [i.id, i])),
    inList = uniqueIds.map(id => byId.get(id)).filter((i): i is Item => !!i)
  d.items = inList.concat(d.items.filter(i => !inList.includes(i)))
  reconcileGroups(topLevel(d.items))
  const c = cur()
  if (S.timer && c && S.timer.id !== tid(c)) stopTimer()
  save()
  render()
}
