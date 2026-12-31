// Event binding for spine rows: ticks, rep controls (with 4s grace box), resize handles, scissor snips,
// insert +, draft leaf controls, and drag/swipe gestures.
import { bindInside } from './insideRows'
import { topLevel } from '../../core/inside'
import type { Item } from '../../core/types'
import { isBreakSnipped } from '../../core/breaks'
import { isFreeTime } from '../../core/freetime'
import { D, gap, isPlay, isRep, isViewingPast, lastDone, project, title, tOf } from '../../core/plan'
import { bindPinWarning } from './fromNow'
import { S } from '../../core/state'
import { save } from '../../core/store'
import { $, q } from '../../core/util'
import { snipBreak } from '../../core/breaks'
import { snip as snipSound } from '../../fx/sound'
import { MAX_REPS, addRep, removeRep, setReps, type RepResult } from '../../core/reps'
import { tickStep } from '../now/undoDone'
import { render } from '../render'
import { tapPrio } from '../themes/rarity'
import { openDur, openGap, openLeaf } from '../sheets/sheet'
import { bindPlaySwipe } from '../now/swipeDone'
import {
  applyRep,
  markDone,
  noTick,
  nope,
  refuse,
  repDone,
  setRep,
  stopRest,
  stopTimer,
  undo,
} from './actions'
import { closeShell, openShell, removeDraft, toggleBubble } from './create'
import { asElement, isPhone, isPhoneTree, isWide, rowEl, vibrate } from './dom'
import { commit, startDrag } from './drag'
import { tapGap } from './gaps'
import { quick } from './motion'
import { startMove } from './move'
import { cleanScale } from './places'
import { sizeKey, startResize } from './resize'
import { showNote, showSnipUndo, snipSparks } from './rowfx'
import { bindLeafEdits } from './leafEdit'
import { openFree } from './freeTime'
import { startSwipe, turnTo } from './swipe'
import { addCount } from '../../core/taskType'
import { tx } from '../settings/lang'

/** Duration (ms) the padded rep-editing box stays open after hover, focus, or each +/− click. */
export const REP_GRACE_MS = 4000

const repGrace = new Map<string, number>()
let repOutsideBound = false

/** True while a leaf's rep +/− editing box is in its 4-second grace window. */
export const isRepEditing = (id: string) => repGrace.has(id)

function endRepGrace(id: string) {
  const t = repGrace.get(id)
  if (t !== undefined) clearTimeout(t)
  repGrace.delete(id)
  S.rowCache.delete(id)
  const r = rowEl(id)
  if (r) {
    r.classList.remove('repEdit')
    q('.rctl', r)?.classList.remove('active')
  }
  if (!repGrace.size && repOutsideBound) {
    document.removeEventListener('pointerdown', onRepOutside, true)
    repOutsideBound = false
  }
}

function clearAllRepGrace() {
  for (const id of [...repGrace.keys()]) endRepGrace(id)
}

function onRepOutside(e: PointerEvent) {
  const rctl = asElement(e.target)?.closest('.rctl')
  const insideId = rctl ? rctl.closest('.row')?.getAttribute('data-id') : null
  for (const id of [...repGrace.keys()]) {
    if (id !== insideId) endRepGrace(id)
  }
}

/** Open or refresh the 4-second padded active editing box around a leaf's rep +/− controls. */
function keepRepGrace(id: string, r: HTMLElement) {
  const prev = repGrace.get(id)
  if (prev !== undefined) clearTimeout(prev)
  else S.rowCache.delete(id)
  r.classList.add('repEdit')
  q('.rctl', r)?.classList.add('active')
  repGrace.set(
    id,
    window.setTimeout(() => endRepGrace(id), REP_GRACE_MS),
  )
  if (!repOutsideBound) {
    document.addEventListener('pointerdown', onRepOutside, true)
    repOutsideBound = true
  }
}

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

/** Shared scissor-snip animation runner (guard, reduced-motion shortcut, sound, pixel sparks, commit). */
function runSnip(
  animEl: HTMLElement,
  sparkHost: HTMLElement,
  offsets: readonly (readonly [number, number])[],
  duration: number,
  onCommit: () => void,
) {
  if (animEl.classList.contains('snipping')) return
  if (S.RM) return onCommit()
  snipSound()
  animEl.classList.add('snipping')
  snipSparks(sparkHost, offsets, quick(duration))
  setTimeout(onCommit, quick(duration))
}

/** How long a finger rests on a leaf before it picks it up. On phones a little longer, so resting a finger before
 *  scrolling moves nothing. */
const holdMs = () => (isPhone() ? 400 : 320)

/** The leaves under the last two presses, and whether the last press was a mouse. */
let pressed: string | undefined,
  pressedBefore: string | undefined,
  byMouse = true,
  pressAt = { x: 0, y: 0, t: 0 }
const pressWasTap = (e: MouseEvent) =>
  Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) < 10 &&
  (byMouse || Date.now() - pressAt.t < holdMs())
document.addEventListener(
  'pointerdown',
  e => {
    pressAt = { x: e.clientX, y: e.clientY, t: Date.now() }
    pressedBefore = pressed
    pressed = asElement(e.target)?.closest<HTMLElement>('.row')?.dataset.id
    byMouse = e.pointerType === 'mouse'
  },
  true,
)

/** Branch-snip scissors: snip a leaf cleanly off the tree (with 5-second Undo toast). */
function bindLeafSnip(r: HTMLElement, it: Item) {
  const lsn = q('.lsnip', r)
  if (!lsn) return
  lsn.onclick = e => {
    e.stopPropagation()
    if (r.classList.contains('snipping')) return
    // touch: the scissors are invisible until the leaf is tapped, so the first tap only shows them
    // (e.detail is 0 for a keyboard press)
    if (!byMouse && e.detail && pressedBefore !== it.id) return
    closeShell(false)
    runSnip(r, q('.it', r) || r, LEAF_SPARKS, 240, () => {
      it.status = 'dropped'
      if (tOf(it)) stopTimer()
      save()
      render()
      showSnipUndo(it)
    })
  }
}

/** Break-snip scissors: snip a break off the spine with pixel sparks. */
function bindBreakSnip(r: HTMLElement, it: Item) {
  const sn = q('.brk button.bsnip', r)
  if (!sn) return
  sn.onclick = e => {
    e.stopPropagation()
    const brkEl = q('.brk', r)
    if (!brkEl) return
    runSnip(brkEl, brkEl, BREAK_SPARKS, 260, () => {
      snipBreak(it)
      save()
      render()
    })
  }
}

/** Edit-mode gestures on a leaf: keyboard turn/reorder on the grip, hover zone hints, sideways flick, and drag. */
function bindEditGestures(r: HTMLElement, h: HTMLElement, it: Item) {
  h.onkeydown = e => {
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && isWide()) {
      e.preventDefault()
      const ns = e.key === 'ArrowLeft' ? 'L' : 'R'
      if ((r.classList.contains('L') ? 'L' : 'R') === ns) return
      closeShell(false)
      turnTo(it, r, ns, () => q('.h', rowEl(it.id) || document)?.focus())
      return
    }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    const ids = topLevel(D().items)
        .filter(i => i.status === 'todo')
        .map(i => i.id),
      ix = ids.indexOf(it.id),
      j = ix + (e.key === 'ArrowUp' ? -1 : 1)
    if (j < 0 || j >= ids.length) return
    ;[ids[ix], ids[j]] = [ids[j], ids[ix]]
    closeShell(false)
    commit(ids)
    q('.h', rowEl(it.id) || document)?.focus()
  }
  h.onpointerdown = e => {
    // phones: only holding picks a leaf up (the card's own handler below)
    if (isPhone() && e.pointerType !== 'mouse') return
    closeShell(false)
    startDrag(e, r)
  }
  const card = q('.it', r)
  // Clean up any leftover Play-mode swipe state when transitioning Play -> Edit
  card.classList.remove('swpDone', 'swpReady', 'swpLeft', 'swpConfirm', 'press')
  card.style.removeProperty('--swp')
  card.style.removeProperty('--swx')
  if (!r.dataset.turning) {
    card.style.rotate = ''
    card.style.translate = ''
    card.style.transformOrigin = ''
    r.style.perspective = ''
  }
  card.oncontextmenu = e => {
    if (e.pointerType !== 'mouse') e.preventDefault()
  }
  // once a leaf is held, the page must not scroll under it: the browser only listens to a handler that was there when
  // the finger came down
  card.ontouchmove = e => {
    if (S.dragging && e.cancelable) e.preventDefault()
  }
  const canSwipe = () => isWide() && !r.classList.contains('done')
  // Inner 30% next to the spine starts a sideways flick immediately; clear horizontal cross-spine swipes
  // started from anywhere on the card body (dx toward spine > 28px and |dx| > |dy| * 1.4) also route into startSwipe.
  const inner = (x: number, touch = false) => {
    // a phone's leaves are small: holding anywhere picks one up, and a sideways swipe starts anywhere too
    if (!canSwipe() || (touch && isPhoneTree())) return false
    const b = card.getBoundingClientRect(),
      f = r.classList.contains('R') ? (x - b.left) / b.width : (b.right - x) / b.width
    return f <= 0.3
  }
  card.onpointermove = e => {
    if (S.dragging || e.buttons) return
    const onBtn = !!asElement(e.target)?.closest('button:not(.hd)'),
      z = inner(e.clientX)
    r.classList.toggle('zin', z && !onBtn)
    r.classList.toggle('zout', !z && !onBtn)
  }
  card.onpointerleave = () => r.classList.remove('zin', 'zout')
  card.onpointerdown = e => {
    const bt = asElement(e.target)?.closest('button')
    // buttons keep their click; the header (icon and title) may also start a drag/swipe (a click still opens it)
    if ((bt && bt !== h && !bt.classList.contains('hd')) || (e.pointerType === 'mouse' && e.button !== 0))
      return
    if (!e.isPrimary && e.pointerType !== 'mouse') return
    if (inner(e.clientX, e.pointerType !== 'mouse')) {
      closeShell(false)
      return startSwipe(e, it, r)
    }
    const y0 = e.clientY,
      x0 = e.clientX,
      pid = e.pointerId,
      swOk = canSwipe(),
      dir = r.classList.contains('R') ? -1 : 1
    let tmr = 0,
      last = e
    const off = () => {
      clearTimeout(tmr)
      tmr = 0
      document.removeEventListener('pointermove', mm)
      document.removeEventListener('pointerup', off)
      document.removeEventListener('pointercancel', off)
      document.removeEventListener('pointerdown', onSecondPointer)
      document.removeEventListener('touchstart', onMultiTouch)
      card.classList.remove('press')
    }
    const onSecondPointer = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) off()
    }
    const onMultiTouch = (ev: TouchEvent) => {
      if (ev.touches.length > 1) off()
    }
    const mm = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return
      last = ev
      const dx = ev.clientX - x0,
        dy = ev.clientY - y0,
        adx = Math.abs(dx),
        ady = Math.abs(dy),
        d = Math.hypot(dy, dx),
        toward = dx * dir
      // Clear horizontal cross-spine swipe started from anywhere on the card body
      if (swOk && toward > 28 && adx > ady * 1.4) {
        off()
        closeShell(false)
        return startSwipe(e, it, r, ev)
      }
      if (e.pointerType === 'mouse') {
        // While moving horizontally toward the spine, let the swipe reach 28px instead of hijacking into vertical drag
        if (swOk && toward > 0 && adx > ady * 1.4) return
        if (d > 5) {
          off()
          closeShell(false)
          startDrag(ev, r)
        }
      } else {
        if (d > 8 && tmr) {
          clearTimeout(tmr)
          tmr = 0
          card.classList.remove('press')
        }
        if (!swOk && d > 8 && (isWide() || it.status === 'done' || adx < ady * 1.4)) return off()
        // phones have one column: the sideways swipe is Play mode's "done", so say so
        if (!swOk && adx > 48) {
          off()
          return showNote(
            tx('Swiping finishes a task in play mode. Here, tap a task to change it, hold it to move it.'),
          )
        }
        if (swOk && ((ady > 16 && ady > adx) || toward < -16)) off()
      }
    }
    document.addEventListener('pointermove', mm)
    document.addEventListener('pointerup', off)
    document.addEventListener('pointercancel', off)
    document.addEventListener('pointerdown', onSecondPointer)
    document.addEventListener('touchstart', onMultiTouch, { passive: true })
    if (e.pointerType !== 'mouse') {
      card.classList.add('press')
      tmr = window.setTimeout(() => {
        off()
        closeShell(false)
        vibrate(15)
        if (cleanScale()) {
          if (it.status === 'done') return showNote(tx('It is done: its time stays where it was.'))
          return startMove(last, it, r)
        }
        startDrag({ clientY: last.clientY, clientX: last.clientX, preventDefault() {} }, r)
      }, holdMs())
    }
  }
}

/** Wire counter +1/+5/-1 step buttons tucked under a counter leaf. */
function bindCounterControls(r: HTMLElement, it: Item) {
  r.querySelectorAll<HTMLButtonElement>('.subs.cnt button.cntBtn').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      if (isViewingPast() || it.status === 'done' || noTick()) return
      const res = addCount(it, Number(b.dataset.cd || 0))
      if (res === 'completed' && isPlay()) {
        markDone(it)
        return
      }
      save()
      render()
    }
  })
}

/** Wire checklist step toggles tucked under a leaf (read-only on past days). */
function bindChecklistControls(r: HTMLElement, it: Item) {
  bindInside(r)
  r.querySelectorAll<HTMLElement>('.subs.chks button.chk').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      if (isViewingPast()) return
      tickStep(it, +b.dataset.ci!)
    }
  })
}

/** Wire rep block buttons and the 4-second grace +/− rep-editing controls under a leaf. */
function bindRepControls(r: HTMLElement, it: Item) {
  // rep blocks are buttons only with developer ticks on (ticking is a play action)
  r.querySelectorAll<HTMLElement>('button.set:not(.rbar)').forEach(
    b => (b.onclick = () => setRep(it, +b.dataset.k!)),
  )
  const bar = q('button.set.rbar', r)
  if (bar)
    bar.onclick = () => {
      if (it.status !== 'done') setRep(it, +bar.dataset.k!)
    }
  // + and − below the leaf with 4-second grace period: ticked reps can't change; trying shakes the card
  const rctl = q('.rctl', r)
  if (rctl) {
    rctl.onpointerenter = () => keepRepGrace(it.id, r)
    const active = isRepEditing(it.id)
    r.classList.toggle('repEdit', active)
    rctl.classList.toggle('active', active)
  }
  const edit = (res: RepResult) =>
    res === 'locked'
      ? refuse(
          r,
          it.status === 'done'
            ? tx('finished: undo it first to change its sets')
            : (it.reps || 0) >= MAX_REPS
              ? tx('{n} sets is the most for one task', { n: MAX_REPS })
              : tx('finished sets stay'),
        )
      : applyRep(it, res)
  // + under a big leaf: starts reps (2, the default rest), or adds one more
  const ra = q('.radd', r)
  if (ra) {
    ra.onfocus = () => keepRepGrace(it.id, r)
    ra.onclick = e => {
      e.stopPropagation()
      keepRepGrace(it.id, r)
      isRep(it) ? edit(addRep(it)) : applyRep(it, setReps(it, 2))
    }
  }
  // − beside it: one rep fewer, down to none (back to one task); ticked reps stay
  const rr = q('.rrem', r)
  if (rr) {
    rr.onfocus = () => keepRepGrace(it.id, r)
    rr.onclick = e => {
      e.stopPropagation()
      keepRepGrace(it.id, r)
      isRep(it) && edit(removeRep(it))
    }
  }
}

/** Wire all controls and gestures on a single rendered row. */
function bindRow(r: HTMLElement) {
  const it = D().items.find(i => i.id === r.dataset.id)
  if (!it) return
  const fw = q('.freeW', r)
  if (fw) {
    fw.onclick = () => openFree(it)
    return
  }
  if (it.draft) {
    const pp = q('.pplus', r)
    if (pp)
      pp.onclick = e => {
        e.stopPropagation()
        toggleBubble(it.id)
      }
    const px = q('.px', r)
    if (px)
      px.onclick = e => {
        e.stopPropagation()
        removeDraft(it.id)
      }
  }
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
  // a tap anywhere on a leaf opens it: its settings while planning, else what can be done with it. The name is the
  // button (for keyboards); a press that moved or was held is a swipe or a drag, not a tap
  const hd = q('button.hd', r),
    leaf = q('.it', r)
  if (leaf)
    leaf.onclick = e => {
      if (!hd || S.dragging || (e.detail && !pressWasTap(e))) return
      if (asElement(e.target)?.closest('button:not(.hd), a, input, select, [role="button"], .lfEd')) return
      if (it.status === 'todo' && isFreeTime(it) && !isViewingPast()) return openFree(it)
      if (isPlay() || isViewingPast() || it.status === 'done') return openLeaf(it)
      openDur(it)
    }
  bindRepControls(r, it)
  bindCounterControls(r, it)
  bindChecklistControls(r, it)
  // size: drag the leaf's outer corners, or arrow keys on it (blocked, with the reason, while reps are in the way)
  r.querySelectorAll<HTMLElement>('.rsz').forEach(rz => {
    rz.onpointerdown = e => {
      closeShell(false)
      startResize(e, it, r, rz.classList.contains('rt'))
    }
    rz.onkeydown = e => {
      sizeKey(e, it, r)
    }
  })
  bindLeafSnip(r, it)
  bindPinWarning(r, it)
  if (!isPlay() && it.status !== 'done') bindLeafEdits(r, it, project().map[it.id])
  const rt = q('.rtag', r)
  if (rt)
    rt.onclick = e => {
      e.stopPropagation()
      tapPrio(rt, it)
    }
  // + under the leaf: create and save a new unfinished draft leaf right after it
  const ins = q('.ins', r)
  if (ins) ins.onclick = () => openShell(it.id)
  const gb = q('.brk button.bchip', r)
  // "+ break" sits under a leaf and adds the break between it and the next leaf (below it, not above)
  r.querySelector(':scope > .brk.below')?.remove()
  if (gb && gb.parentElement?.classList.contains('snipped')) gb.parentElement.hidden = true
  else if (gb) gb.onclick = () => openGap(it)
  if (!isPlay() && it.status !== 'done' && !it.draft) {
    const open = topLevel(D().items).filter(i => i.status !== 'done' && i.status !== 'dropped' && !i.draft),
      next = open[open.indexOf(it) + 1]
    if (next && isBreakSnipped(next, gap())) {
      const add = document.createElement('div')
      add.className = 'brk snipped below'
      add.innerHTML = '<button class="bchip"><b>' + tx('+ break') + '</b></button>'
      const btn = add.firstElementChild as HTMLButtonElement
      btn.setAttribute('aria-label', tx('Add a break after {name}', { name: title(it) }))
      btn.onclick = () => openGap(next)
      r.append(add)
    }
  }
  bindBreakSnip(r, it)
  const h = q('.h', r)
  // play mode: no reordering; open tree leaves get the green 3D flip-to-complete gesture
  if (!h || h.tagName !== 'BUTTON') {
    const cardEl = q<HTMLElement>('.it', r)
    if (cardEl) {
      cardEl.onpointermove = null
      cardEl.onpointerleave = null
      cardEl.oncontextmenu = null
      r.classList.remove('zin', 'zout')
    }
    if (isPlay() && it.status !== 'done' && !it.draft && !isFreeTime(it) && cardEl) {
      bindPlaySwipe(cardEl, r, it, () => (isRep(it) ? repDone(it) : markDone(it)))
    } else if (cardEl) {
      cardEl.onpointerdown = null
    }
    return
  }
  bindEditGestures(r, h, it)
}

export function bindRows() {
  if (isPlay() && repGrace.size) clearAllRepGrace()
  document.querySelectorAll<HTMLElement>('.row').forEach(bindRow)
  $('list').onclick = isPhone() ? tapGap : null
}
