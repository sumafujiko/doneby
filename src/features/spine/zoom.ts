// Timeline scale controls (#zoomSw / #freeSw), Ctrl/Cmd+wheel & 2-finger pinch zoom gestures,
// and the arrows where the wheel zooms (pulse). The new scale itself is drawn in one go (still.ts).
import { tx } from '../settings/lang'
import { showNote } from './rowfx'
import { quick } from './motion'
import { render } from '../render'
import { bindSides } from './dom'
import { setEditTab } from '../screens/screens'
import { D, freeShown, hasPlan, isViewingToday } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $ } from '../../core/util'
import { opensAtNow } from '../../core/timeline'
import { LEVELS, level, scaleState, tIn, type Level } from './scaleState'
import { getNowWall, headH, invalidateHeadCache, isNearNowWall, jumpTo } from './wall'

let stepAt = 0
let pinchD0 = 0
const PINCH_ZOOM_IN = 1.25
const PINCH_ZOOM_OUT = 0.8
const ZOOM_DEBOUNCE_MS = 400

function targetElement(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target
  if (target instanceof Node) return target.parentElement
  return null
}

function touchDist(a: Touch, b: Touch): number {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

/** Sync `#zoomSw` button pressed/disabled states and `#freeSw` pressed state. */
export function paintZoomSw(): void {
  const has = D().items.some(i => i.status !== 'dropped')
  // a day that hasn't begun and has no plan shows no scale at all: the switch keeps what was picked last
  const blank = !hasPlan() && !(isViewingToday() && !!D().startedAt)
  const curLv = blank ? (S.set.zoom ?? 'fit') : level()
  document.querySelectorAll<HTMLButtonElement>('#zoomSw button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.z === (S.editTab === 'list' ? 'list' : curLv)))
    // Activity spaces the day's activities: with none it has nothing to show
    if (b.dataset.z === 'fit') b.setAttribute('aria-disabled', String(!has && !blank))
  })
  document.getElementById('freeSw')?.setAttribute('aria-pressed', String(freeShown()))
  document.documentElement.classList.toggle('freeOn', freeShown())
}

/** Switch timeline scale: the tree is there at once in its new shape. */
export function setZoomLevel(l: Level, onApply: () => void): void {
  const prev = level()
  if (l === prev && l === S.set.zoom) return
  let toNow = isNearNowWall()
  // today opens at now, never on hours of empty past; what is still to come stays in the upper part of the screen
  if (!toNow && !scaleState.anchor && !scaleState.viewOnly && S.editTab !== 'list') {
    const cy = headH() + (innerHeight - headH()) / 3,
      at = tIn(scaleState.page, cy + scrollY)
    toNow = opensAtNow(isViewingToday(), at, Date.now())
    if (!toNow && at !== null) scaleState.anchor = { t: at, cy }
  }
  S.set.zoom = l
  saveSet()
  paintZoomSw()
  invalidateHeadCache()
  onApply()
  const w = getNowWall()
  if (!scaleState.anchor && toNow && w !== null) jumpTo(w)
}

let apply: () => void = () => {}
/** The scale and free time switches, once the ⋯ menu has drawn them (head/planMenu.ts). */
export function bindZoomSw(): void {
  document.querySelectorAll<HTMLButtonElement>('#zoomSw button').forEach(b => {
    b.onclick = () => {
      if (b.getAttribute('aria-disabled') === 'true')
        return showNote(tx('Add a task first: this view shows tasks by their size'))
      if (b.dataset.z === 'list') setEditTab('list')
      else {
        const other = S.editTab === 'list' && level() !== b.dataset.z
        setZoomLevel(b.dataset.z as Level, apply)
        setEditTab('tree')
        // from the list into another view: there is no place to go back to
        const w = getNowWall()
        if (other && isViewingToday() && w !== null) jumpTo(w)
      }
      paintZoomSw()
    }
  })
  const fSw = document.getElementById('freeSw')
  if (fSw)
    fSw.onclick = () => {
      const on = !freeShown()
      S.set.freeView = on
      S.set.freeOff = !on
      saveSet()
      paintZoomSw()
      apply()
    }
  paintZoomSw()
}

/** Bind resize/ResizeObserver, Ctrl/Cmd+wheel, and mobile 2-finger pinch zoom. */
export function bindZoomControls(onApply: () => void): void {
  const stepZoom = (deltaDir: 1 | -1, cx: number, cy: number) => {
    if (scaleState.viewOnly || Date.now() - stepAt < ZOOM_DEBOUNCE_MS) return
    const i = LEVELS.indexOf(level()) + deltaDir
    if (i < 0 || i >= LEVELS.length) return
    stepAt = Date.now()
    const t = tIn(scaleState.page, cy + scrollY)
    if (t !== null) scaleState.anchor = { t, cy }
    pulse(cx, cy, deltaDir < 0)
    setZoomLevel(LEVELS[i], onApply)
  }

  apply = onApply
  bindZoomSw()
  bindSides(() => {
    invalidateHeadCache()
    S.rowCache.clear()
    render()
    onApply()
  })

  // the spine moves between phone and wide layouts: measure the ruler again
  let raf = 0
  addEventListener('resize', () => {
    invalidateHeadCache()
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(onApply)
  })
  // ...and when the tree itself gets narrower or wider (the list panel opening or closing beside it)
  let lastW = 0
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width)
    // hidden and there again is not another width: it was drawn as it came up
    if (!w || w === lastW) return
    const first = !lastW
    lastW = w
    if (first) return
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(onApply)
  }).observe($('list'))

  // Plain scroll wheel always scrolls the page vertically; only Ctrl/Cmd + wheel (or trackpad pinch) steps scales.
  document.addEventListener(
    'wheel',
    e => {
      const el = targetElement(e.target)
      if (!el?.closest('#list, .dayEdge, .planSec')) return
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      if (Math.abs(e.deltaY) < 1) return
      stepZoom(e.deltaY > 0 ? 1 : -1, e.clientX, e.clientY)
    },
    { passive: false },
  )

  // Mobile 2-finger pinch zoom over `#list` / `.planSec` (ratio > 1.25 zooms in, < 0.80 zooms out)
  document.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length !== 2) return
      const el = targetElement(e.target)
      if (!el?.closest('#list, .planSec, .dayEdge')) return
      scaleState.pinching = true
      pinchD0 = touchDist(e.touches[0], e.touches[1])
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length !== 2 || !scaleState.pinching || pinchD0 <= 0) return
      e.preventDefault()
      const dist = touchDist(e.touches[0], e.touches[1])
      const ratio = dist / pinchD0
      if (ratio > PINCH_ZOOM_IN || ratio < PINCH_ZOOM_OUT) {
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2
        const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2
        // Spread fingers apart (> 1.25) -> zoom IN (-1: 24h -> day -> activity); pinch together (< 0.80) -> zoom OUT (+1)
        stepZoom(ratio > PINCH_ZOOM_IN ? -1 : 1, cx, cy)
        pinchD0 = dist
      }
    },
    { passive: false },
  )
  const endPinch = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      scaleState.pinching = false
      pinchD0 = 0
    }
  }
  document.addEventListener('touchend', endPinch, { passive: true })
  document.addEventListener('touchcancel', endPinch, { passive: true })
}

/** Where the wheel zooms: pixel arrows burst north and south (zoom in) or close together (zoom out). */
export function pulse(x: number, y: number, inward: boolean): void {
  if (S.RM) return
  const n = document.querySelector<HTMLElement>('.capE i')
  const cx = n ? n.getBoundingClientRect().left + n.getBoundingClientRect().width / 2 : x
  const el = document.createElement('div')
  el.className = 'zoomPulse ' + (inward ? 'in' : 'out')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'left:' + Math.round(cx) + 'px;top:' + Math.round(y) + 'px'
  el.innerHTML = '<i class="n">▲</i><b></b><i class="s">▼</i>'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), quick(420))
}
