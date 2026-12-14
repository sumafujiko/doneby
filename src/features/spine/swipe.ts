// Changing a leaf's side is a gesture, not a carry: press on the part of the leaf next to the spine and flick
// towards the other side. Once the flick is clear (40px), the leaf turns over the spine by itself like a page
// (a 3D half-turn hinged on the spine line), so the point held stays mirrored at the spine, and lands on the
// other side. A small move first only leans the leaf (and lights the other half); letting go before that, or
// moving mostly up or down, springs it back. Up/down (time order) is the vertical drag in tree.ts.
import type { Item } from '../../core/types'
import { D, isPlay } from '../../core/plan'
import { S } from '../../core/state'
import { questSignal } from '../onboarding/quest'
import { save, saveSet } from '../../core/store'
import { autoSideId, sideForItem } from '../../core/timeline'
import { $, q } from '../../core/util'
import { render } from '../render'

const COMMIT = 40

/**
 * Air moving past a leaf going sideways, in pixels like the dust of a vertical drag: white streaks built from 3px
 * blocks on a 3px grid, brighter at the front, that jump along in steps the way the leaf moves and fade. n streaks;
 * force scales their length and travel.
 */
export function gust(r: HTMLElement, dir: number, n: number, force = 1) {
  if (S.RM) return
  const P = 3,
    snap = (v: number) => Math.round(v / P) * P,
    list = $('list'),
    lr = list.getBoundingClientRect(),
    cr = q('.it', r).getBoundingClientRect()
  for (let k = 0; k < n; k++) {
    const w = document.createElement('i'),
      len = snap((12 + Math.random() * 24) * force) || P * 3,
      edge = Math.random(),
      // most streaks skim the top and bottom edges, some pass across the face
      y =
        edge < 0.4
          ? cr.top - 9 + Math.random() * 6
          : edge < 0.8
            ? cr.bottom + Math.random() * 6
            : cr.top + Math.random() * cr.height,
      x = cr.left + Math.random() * cr.width - (dir > 0 ? len : 0),
      a = (0.55 + Math.random() * 0.4).toFixed(2)
    w.className = 'wind'
    // three hard bands (tail, body, head), cut into 3px blocks with a 1px gap
    w.style.cssText =
      'left:' +
      snap(x - lr.left) +
      'px;top:' +
      snap(y - lr.top) +
      'px;width:' +
      len +
      'px;background:linear-gradient(' +
      (dir > 0 ? 90 : 270) +
      'deg,rgba(255,255,255,' +
      (+a * 0.3).toFixed(2) +
      ') 0 34%,rgba(255,255,255,' +
      (+a * 0.6).toFixed(2) +
      ') 0 67%,rgba(255,255,255,' +
      a +
      ') 0)'
    list.appendChild(w)
    const go = snap(dir * (45 + Math.random() * 60) * force)
    w.animate(
      [
        { translate: '0 0', opacity: 0 },
        { translate: snap(go * 0.3) + 'px 0', opacity: 1, offset: 0.3 },
        { translate: go + 'px 0', opacity: 0 },
      ],
      { duration: 360 + Math.random() * 240, easing: 'steps(6, end)' },
    ).onfinish = () => w.remove()
  }
}

/** The reps under a leaf fold up into it, like closing a book before moving it (never waits for it). */
export function fold(r: HTMLElement) {
  const subs = q(':scope > .subs', r)
  if (!subs || subs.dataset.folded) return
  subs.dataset.folded = '1'
  subs.style.transformOrigin = '50% 0'
  if (S.RM) return void (subs.style.opacity = '0')
  subs.animate(
    [
      { transform: 'perspective(500px) rotateX(0deg)', opacity: 1 },
      { transform: 'perspective(500px) rotateX(-85deg) translateY(-6px)', opacity: 0 },
    ],
    { duration: 220, easing: 'cubic-bezier(.5,0,.75,.4)', fill: 'forwards' },
  )
}
/** ...and open again when the leaf is put down. */
export function unfold(r: HTMLElement, delay = 0) {
  const subs = q(':scope > .subs', r)
  if (!subs || !subs.dataset.folded) return
  delete subs.dataset.folded
  subs.getAnimations().forEach(a => a.cancel())
  subs.style.opacity = ''
  if (S.RM) return
  subs.animate(
    [
      { transform: 'perspective(500px) rotateX(-85deg)', opacity: 0 },
      { transform: 'perspective(500px) rotateX(8deg)', opacity: 1, offset: 0.7 },
      { transform: 'perspective(500px) rotateX(0deg)', opacity: 1 },
    ],
    { duration: 320, delay, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' },
  ).onfinish = () => (subs.style.transformOrigin = '')
}

const sideOf = (r: HTMLElement): 'L' | 'R' => (r.classList.contains('L') ? 'L' : 'R')
const spineX = () => {
  const lr = $('list').getBoundingClientRect()
  return lr.left + lr.width / 2
}

/** Save a manual Edit-mode side flip; if auto-side was locking sides, pin existing leaves and return to 'alt'. */
function commitSide(it: Item, to: 'L' | 'R') {
  const prevAuto = autoSideId(S.set.autoSide)
  if (prevAuto !== 'alt') {
    const vis = D().items.filter(i => i.status !== 'dropped')
    vis.forEach((v, ix) => {
      if (v.id !== it.id) v.side = sideForItem(v, ix, prevAuto)
    })
    S.set.autoSide = 'alt'
    saveSet()
  }
  it.side = to
  save()
}

/** Press near the spine (or swipe horizontally from the card body): lean with the pointer, and turn over once clear. */
export function startSwipe(e: PointerEvent, it: Item, r: HTMLElement, curEv?: PointerEvent) {
  if (r.dataset.turning) return
  e.preventDefault()
  try {
    getSelection()?.removeAllRanges()
  } catch (_) {}
  const card = q('.it', r),
    to = sideOf(r) === 'R' ? 'L' : 'R',
    dir = to === 'R' ? 1 : -1,
    x0 = e.clientX,
    y0 = e.clientY
  r.classList.remove('zin', 'zout')
  r.style.perspective = '1400px'
  card.style.transformOrigin = spineX() - card.getBoundingClientRect().left + 'px 50%'
  let lean = 0,
    lastX = x0,
    windAt = 0
  // edit mode only: an outline the size of this leaf, mirrored across the spine, where it will land
  let land: HTMLElement | null = null
  if (!isPlay()) {
    const cr = card.getBoundingClientRect(),
      rr = r.getBoundingClientRect(),
      mid = spineX()
    land = document.createElement('i')
    land.className = 'land'
    land.setAttribute('aria-hidden', 'true')
    land.style.cssText =
      'left:' +
      Math.round(2 * mid - cr.right - rr.left) +
      'px;top:' +
      Math.round(cr.top - rr.top) +
      'px;width:' +
      Math.round(cr.width) +
      'px;height:' +
      Math.round(cr.height) +
      'px'
    r.appendChild(land)
  }
  const show = (along: number) => {
    if (along > 4) fold(r)
    lean = Math.max(0, Math.min(14, along * 0.35))
    card.style.rotate = 'y ' + dir * lean + 'deg'
    card.style.translate = dir * Math.max(-4, Math.min(10, along * 0.25)) + 'px 0'
    r.style.setProperty('--bskew', (dir * lean * 0.7).toFixed(1) + 'deg')
    r.style.setProperty('--bstretch', (1 + Math.min(0.24, Math.max(0, along) * 0.006)).toFixed(3))
    land?.classList.toggle('on', along > 8)
  }
  const stop = () => {
    document.removeEventListener('pointermove', mv)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    land?.remove()
    r.style.removeProperty('--bskew')
    r.style.removeProperty('--bstretch')
  }
  const back = () => {
    stop()
    unfold(r)
    const a0 = card.style.rotate,
      t0 = card.style.translate
    card.style.rotate = card.style.translate = ''
    if (!S.RM && (a0 || t0))
      card.animate(
        [
          { rotate: a0 || '0deg', translate: t0 || '0 0' },
          { rotate: '0deg', translate: '0 0' },
        ],
        { duration: 340, easing: 'cubic-bezier(.34,1.5,.64,1)' },
      ).onfinish = () => {
        card.style.transformOrigin = ''
        r.style.perspective = ''
      }
    else {
      card.style.transformOrigin = ''
      r.style.perspective = ''
    }
  }
  const mv = (ev: PointerEvent) => {
    const along = (ev.clientX - x0) * dir,
      dy = Math.abs(ev.clientY - y0)
    if (dy > 28 && along < 12) return back() // mostly up or down: not a flick across
    if (along >= COMMIT) {
      stop()
      eatClick()
      return turnTo(it, r, to, undefined, dir * lean)
    }
    // the faster it moves, the more air rushes past
    const v = Math.abs(ev.clientX - lastX)
    lastX = ev.clientX
    if (v > 1 && along > 4 && performance.now() - windAt > 40) {
      windAt = performance.now()
      gust(
        r,
        Math.sign(ev.clientX - x0) || dir,
        Math.min(3, 1 + Math.floor(v / 6)),
        0.6 + Math.min(v, 20) / 25,
      )
    }
    show(along)
  }
  const up = () => back()
  document.addEventListener('pointermove', mv)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
  if (curEv) mv(curEv)
}

/** The release after a turn must not also count as a click on whatever is under the pointer. */
function eatClick() {
  const eat = (c: Event) => {
    c.stopPropagation()
    c.preventDefault()
  }
  document.addEventListener('click', eat, true)
  addEventListener('pointerup', () => setTimeout(() => document.removeEventListener('click', eat, true), 0), {
    once: true,
  })
}

/** Turn a leaf over the spine to side `to` (also ← → on its grip). a0: the angle it is already leaning at. */
export function turnTo(it: Item, r: HTMLElement, to: 'L' | 'R', after?: () => void, a0 = 0) {
  questSignal('turn')
  const card = q('.it', r)
  const done = () => {
    card.style.transformOrigin = card.style.rotate = card.style.translate = ''
    r.style.perspective = ''
    delete r.dataset.turning
    render()
    after?.()
  }
  if (S.RM || !matchMedia('(min-width:720px)').matches) {
    commitSide(it, to)
    unfold(r)
    return done()
  }
  if (r.dataset.turning) return
  r.dataset.turning = '1'
  const sg = to === 'R' ? 1 : -1
  fold(r)
  gust(r, sg, 6, 1.3)
  card.style.rotate = card.style.translate = ''
  r.style.perspective = '1400px'
  // hinge on the spine line: the leaf swings over it, towards the viewer
  card.style.transformOrigin = spineX() - card.getBoundingClientRect().left + 'px 50%'
  const a1 = card.animate(
    [
      { transform: 'rotateY(' + a0 + 'deg)', filter: 'brightness(1)' },
      { transform: 'rotateY(' + 90 * sg + 'deg)', filter: 'brightness(0.55)' },
    ],
    { duration: Math.round(240 * (1 - Math.abs(a0) / 90)), easing: 'cubic-bezier(.45,0,.8,.45)' },
  )
  a1.onfinish = () => {
    // edge-on: take the other side's mirrored layout, then finish the turn from the far side of the spine
    r.classList.remove('L', 'R')
    r.classList.add(to)
    commitSide(it, to)
    card.style.transformOrigin = spineX() - card.getBoundingClientRect().left + 'px 50%'
    const a2 = card.animate(
      [
        { transform: 'rotateY(' + -90 * sg + 'deg)', filter: 'brightness(1.35)' },
        { transform: 'rotateY(' + 6 * sg + 'deg)', filter: 'brightness(1.05)', offset: 0.7 },
        { transform: 'rotateY(0deg)', filter: 'brightness(1)' },
      ],
      { duration: 380, easing: 'cubic-bezier(.2,.75,.3,1)' },
    )
    gust(r, sg, 5, 1.1)
    unfold(r, 160)
    a2.onfinish = done
  }
}
