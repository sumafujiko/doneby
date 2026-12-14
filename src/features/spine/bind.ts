// Event binding for spine rows: ticks, rep controls, resize handles, scissor snips, insert +, and drag/swipe gestures.
import type { Item } from '../../core/types'
import { D, isPlay, isRep, lastDone, tOf, todo } from '../../core/plan'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { q } from '../../core/util'
import { snipBreak } from '../../core/breaks'
import { snip as snipSound } from '../../fx/sound'
import { MAX_REPS, addRep, removeRep, setReps, type RepResult } from '../../core/reps'
import { toggleCheck } from '../../core/checklist'
import { autoSideId } from '../../core/timeline'
import { questSignal } from '../onboarding/quest'
import { render } from '../render'
import { openDur, openGap } from '../sheets/sheet'
import { bindPlaySwipe } from '../now/swipeDone'
import { applyRep, markDone, nope, refuse, repDone, setRep, stopRest, stopTimer, undo } from './actions'
import { closeShell, openShell, shellAfter } from './create'
import { commit, startDrag } from './drag'
import { sizeKey, startResize } from './resize'
import { showSnipUndo, snipSparks } from './rowfx'
import { startSwipe, turnTo } from './swipe'

const LEAF_SPARKS = [
  [-18, -12],
  [18, -10],
  [-14, 12],
  [16, 10],
] as const

const BREAK_SPARKS = [
  [-26, -12],
  [26, -10],
  [-18, 12],
  [20, 10],
] as const

/** Branch-snip scissors: snip a leaf cleanly off the tree (with 5-second Undo toast). */
function bindLeafSnip(r: HTMLElement, it: Item) {
  const lsn = q('.lsnip', r)
  if (!lsn) return
  lsn.onclick = e => {
    e.stopPropagation()
    if (r.classList.contains('snipping')) return
    questSignal('snip')
    const commitLeafSnip = () => {
      it.status = 'dropped'
      if (tOf(it)) stopTimer()
      save()
      render()
      showSnipUndo(it)
    }
    if (S.RM) return commitLeafSnip()
    snipSound()
    r.classList.add('snipping')
    snipSparks(q('.it', r) || r, LEAF_SPARKS, 240)
    setTimeout(commitLeafSnip, 240)
  }
}

/** Break-snip scissors: snip a break off the spine with pixel sparks. */
function bindBreakSnip(r: HTMLElement, it: Item) {
  const sn = q('.brk button.bsnip', r)
  if (!sn) return
  sn.onclick = e => {
    e.stopPropagation()
    const brkEl = q('.brk', r)
    if (!brkEl || brkEl.classList.contains('snipping')) return
    const commitSnip = () => {
      snipBreak(it)
      save()
      render()
    }
    if (S.RM) return commitSnip()
    snipSound()
    brkEl.classList.add('snipping')
    // tiny square pixel sparks flying out from the cut
    snipSparks(brkEl, BREAK_SPARKS, 260)
    setTimeout(commitSnip, 260)
  }
}

/** Edit-mode gestures on a leaf: keyboard turn/reorder on the grip, hover zone hints, sideways flick, and drag. */
function bindEditGestures(r: HTMLElement, h: HTMLElement, it: Item) {
  h.onkeydown = e => {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && matchMedia('(min-width:720px)').matches) {
      e.preventDefault()
      const ns = e.key === 'ArrowLeft' ? 'L' : 'R'
      if ((r.classList.contains('L') ? 'L' : 'R') === ns) return
      turnTo(it, r, ns, () => q('.row[data-id="' + CSS.escape(it.id) + '"] .h')?.focus())
      return
    }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const ids = todo().map(i => i.id),
      ix = ids.indexOf(it.id),
      j = ix + (e.key === 'ArrowUp' ? -1 : 1)
    if (j < 0 || j >= ids.length) return
    ;[ids[ix], ids[j]] = [ids[j], ids[ix]]
    commit(ids)
    const nh = q('.row[data-id="' + CSS.escape(it.id) + '"] .h')
    nh && nh.focus()
  }
  h.onpointerdown = e => startDrag(e, r)
  const card = q('.it', r)
  card.onpointerdown = null
  card.oncontextmenu = e => {
    if (e.pointerType !== 'mouse') e.preventDefault()
  }
  // Two zones, normal cursor: the part of a leaf next to the spine (its inner 30%) is for a sideways flick,
  // which turns the leaf over the spine to the other side (spine/swipe.ts); the rest, out to the grip on the
  // outer edge, drags it up or down. Hovering a zone lights its hint (zin: the arrows, zout: the grip).
  const inner = (x: number) => {
    if (
      !matchMedia('(min-width:720px)').matches ||
      r.classList.contains('done') ||
      autoSideId(S.set.autoSide) !== 'alt'
    )
      return false
    const b = card.getBoundingClientRect(),
      f = r.classList.contains('R') ? (x - b.left) / b.width : (b.right - x) / b.width
    return f <= 0.3
  }
  card.onpointermove = e => {
    if (S.dragging || e.buttons) return
    const onBtn = !!(e.target as HTMLElement).closest('button:not(.hd)'),
      z = inner(e.clientX)
    r.classList.toggle('zin', z && !onBtn)
    r.classList.toggle('zout', !z && !onBtn)
  }
  card.onpointerleave = () => r.classList.remove('zin', 'zout')
  card.onpointerdown = e => {
    const bt = (e.target as HTMLElement).closest('button')
    // buttons keep their click; the header (icon and title) may also start a drag (a click still opens it)
    if ((bt && !bt.classList.contains('hd')) || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (inner(e.clientX)) return startSwipe(e, it, r)
    const y0 = e.clientY,
      x0 = e.clientX
    let tmr = 0,
      last = e
    const off = () => {
      clearTimeout(tmr)
      document.removeEventListener('pointermove', mm)
      document.removeEventListener('pointerup', off)
      document.removeEventListener('pointercancel', off)
      card.classList.remove('press')
    }
    const mm = (ev: PointerEvent) => {
      last = ev
      const d = Math.hypot(ev.clientY - y0, ev.clientX - x0)
      if (e.pointerType === 'mouse') {
        if (d > 4) {
          off()
          startDrag(ev, r)
        }
      } else if (d > 8) off()
    }
    document.addEventListener('pointermove', mm)
    document.addEventListener('pointerup', off)
    document.addEventListener('pointercancel', off)
    if (e.pointerType !== 'mouse') {
      card.classList.add('press')
      tmr = setTimeout(() => {
        off()
        try {
          navigator.vibrate && navigator.vibrate(15)
        } catch (_) {}
        startDrag({ clientY: last.clientY, clientX: last.clientX, preventDefault() {} }, r)
      }, 320)
    }
  }
}

/** Wire all controls and gestures on a single rendered row. */
function bindRow(r: HTMLElement) {
  const it = D().items.find(i => i.id === r.dataset.id)
  if (!it) return
  const tk = q('.tick', r)
  if (tk)
    tk.onclick = () => {
      if (it.status !== 'done') return markDone(it)
      const ld = lastDone()
      if (ld && ld.id !== it.id) {
        nope(r)
        return
      }
      undo(it)
    }
  // the icon and title: the leaf's settings
  const hd = q('button.hd', r)
  if (hd) hd.onclick = () => openDur(it)
  // rep blocks are buttons only with developer ticks on (ticking is a play action)
  r.querySelectorAll<HTMLElement>('button.set:not(.rbar)').forEach(
    b => (b.onclick = () => setRep(it, +b.dataset.k!)),
  )
  const bar = q('button.set.rbar', r)
  if (bar)
    bar.onclick = () => {
      if (it.status !== 'done') setRep(it, +bar.dataset.k!)
    }
  // checklist steps tucked under a leaf: toggle in both Play and Edit modes
  r.querySelectorAll<HTMLElement>('.subs.chks button.chk').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const res = toggleCheck(it, +b.dataset.ci!)
      if (res === 'none') return
      if (res === 'completed') {
        it.status = 'todo'
        markDone(it)
        return
      }
      if (res === 'reopened') {
        if (S.timer) stopTimer()
        stopRest()
      }
      save()
      render()
    }
  })
  // + and −: ticked reps can't change; trying shakes the card (untick it first)
  const edit = (res: RepResult) =>
    res === 'locked'
      ? refuse(
          r,
          it.status === 'done'
            ? 'finished: untick it to change its reps'
            : (it.reps || 0) >= MAX_REPS
              ? MAX_REPS + ' reps is the most for one card'
              : 'ticked reps stay',
        )
      : applyRep(it, res)
  // + under a big leaf: starts reps (2, the default rest), or adds one more
  const ra = q('.radd', r)
  if (ra) ra.onclick = () => (isRep(it) ? edit(addRep(it)) : applyRep(it, setReps(it, 2)))
  // − beside it: one rep fewer, down to none (back to one task); ticked reps stay
  const rr = q('.rrem', r)
  if (rr) rr.onclick = () => isRep(it) && edit(removeRep(it))
  // size: drag the leaf's outer bottom corner, or arrow keys on it (blocked, with the reason, while reps are in the way)
  r.querySelectorAll<HTMLElement>('.rsz').forEach(rz => {
    rz.onpointerdown = e => startResize(e, it, r, rz.classList.contains('rt'))
    rz.onkeydown = e => sizeKey(e, it, r)
  })
  bindLeafSnip(r, it)
  // + under the leaf: add the next activity, right after it (it boops out of the spine)
  const ins = q('.ins', r)
  if (ins) ins.onclick = () => (shellAfter() === it.id ? closeShell() : openShell(it.id))
  const gb = q('.brk button.bchip', r)
  if (gb) gb.onclick = () => openGap(it)
  bindBreakSnip(r, it)
  const h = q('.h', r)
  // play mode: no reordering; open tree leaves get the green 3D flip-to-complete gesture
  if (!h || h.tagName !== 'BUTTON') {
    const cardEl = q<HTMLElement>('.it', r)
    if (isPlay() && it.status !== 'done' && cardEl) {
      bindPlaySwipe(cardEl, r, it, () => (isRep(it) ? repDone(it) : markDone(it)))
    } else if (cardEl) {
      cardEl.onpointerdown = null
    }
    return
  }
  bindEditGestures(r, h, it)
}

export function bindRows() {
  document.querySelectorAll<HTMLElement>('.row').forEach(bindRow)
}
