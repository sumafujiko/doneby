// Timeline scale controls (#zoomSw / #freeSw), Ctrl/Cmd+wheel & 2-finger pinch zoom gestures,
// and zoom transition animations (slide, zoomFeel, pulse).
import { tx } from '../settings/lang'
import { showNote } from './rowfx'
import { ease, quick } from './motion'
import { render } from '../render'
import { bindSides } from './dom'
import { D, freeShown } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $ } from '../../core/util'
import { LEVELS, level, scaleState, tIn, type Level } from './scaleState'
import { getNowWall, invalidateHeadCache, isNearNowWall, jumpTo, nowY } from './wall'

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
  const curLv = level()
  document.querySelectorAll<HTMLButtonElement>('#zoomSw button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.z === curLv))
    // Activity spaces the day's activities: with none it has nothing to show
    if (b.dataset.z === 'fit') b.setAttribute('aria-disabled', String(!has))
  })
  document.getElementById('freeSw')?.setAttribute('aria-pressed', String(freeShown()))
}

/** Switch timeline scale, sliding leaves cleanly to their new positions. */
export function setZoomLevel(l: Level, onApply: () => void): void {
  const prev = level()
  if (l === prev && l === S.set.zoom) return
  const wasAtNow = isNearNowWall()
  scaleState.flip = LEVELS.indexOf(l) > LEVELS.indexOf(prev) ? -1 : 1
  S.set.zoom = l
  saveSet()
  paintZoomSw()
  invalidateHeadCache()
  onApply()
  const w = getNowWall()
  if (!scaleState.anchor && wasAtNow && w !== null) jumpTo(w)
}

/** Bind `#zoomSw`, `#freeSw`, resize/ResizeObserver, Ctrl/Cmd+wheel, and mobile 2-finger pinch zoom. */
export function bindZoomControls(onApply: () => void): void {
  const stepZoom = (deltaDir: 1 | -1, cx: number, cy: number) => {
    if (Date.now() - stepAt < ZOOM_DEBOUNCE_MS) return
    const i = LEVELS.indexOf(level()) + deltaDir
    if (i < 0 || i >= LEVELS.length) return
    stepAt = Date.now()
    const t = tIn(scaleState.page, cy + scrollY)
    if (t !== null) scaleState.anchor = { t, cy }
    pulse(cx, cy, deltaDir < 0)
    setZoomLevel(LEVELS[i], onApply)
  }

  document.querySelectorAll<HTMLButtonElement>('#zoomSw button').forEach(b => {
    b.onclick = () =>
      b.getAttribute('aria-disabled') === 'true'
        ? showNote(tx('Add a task first: this view shows tasks by their size'))
        : setZoomLevel(b.dataset.z as Level, onApply)
  })
  const fSw = document.getElementById('freeSw')
  if (fSw)
    fSw.onclick = () => {
      const on = !freeShown()
      S.set.freeView = on
      S.set.freeOff = !on
      saveSet()
      paintZoomSw()
      onApply()
    }
  paintZoomSw()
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
    if (w === lastW) return
    lastW = w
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

/**
 * The zoom animation: every leaf slides from where it was to where it is now, so zooming in visibly pushes the leaves
 * north and south away from the pointer (and zooming out pulls them back), with a little squash as they move.
 */
export function slide(rows: HTMLElement[], was: Map<string, number>): void {
  if (S.RM) return
  for (const r of rows) {
    const a = was.get(r.dataset.id!)
    if (a === undefined) continue
    const dy = a - r.getBoundingClientRect().top
    if (Math.abs(dy) < 2) continue
    const it = r.querySelector<HTMLElement>(':scope > .it')
    r.animate([{ translate: '0 ' + Math.round(dy) + 'px' }, { translate: '0 0' }], {
      duration: quick(320),
      easing: ease('cubic-bezier(.2,.8,.2,1)'),
    })
    it?.animate([{ scale: '1 ' + (dy > 0 ? 0.94 : 1.04) }, { scale: '1 1' }], {
      duration: quick(320),
      easing: ease('ease-out'),
    })
  }
  const h = document.getElementById('hours')
  h?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: quick(320) })
}

/**
 * Switching scale reads as a zoom: the whole tree eases in from slightly smaller (zooming in) or larger (zooming
 * out), centred on the pointer (wheel / pinch) or on NOW, while the leaves slide to their new places (slide()).
 */
export function zoomFeel(dir: number, pointerY: number | null): void {
  if (S.RM || !dir) return
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (!sec) return
  const r = sec.getBoundingClientRect()
  const ny = nowY()
  const y =
    pointerY !== null ? pointerY - r.top : ny !== null ? ny - scrollY - r.top : innerHeight / 2 - r.top
  const oy = Math.round(Math.max(0, Math.min(r.height, y)))
  sec.style.transformOrigin = '50% ' + oy + 'px'
  const a = sec.animate(
    [
      { scale: dir > 0 ? '0.94' : '1.06', opacity: 0.55 },
      { scale: '1', opacity: 1 },
    ],
    { duration: quick(360), easing: ease('cubic-bezier(.2,.8,.2,1)') },
  )
  a.onfinish = a.oncancel = () => (sec.style.transformOrigin = '')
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
