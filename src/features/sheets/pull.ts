// A sheet at the bottom of a phone follows the finger down and closes: from anywhere on it, once what scrolls in it is at
// its top. A panel at the right follows it to the right. A slow short pull springs back.
import { S } from '../../core/state'
import { SETTLE, SPEED, carry } from '../../fx/move'
import { syncBack } from '../backGesture'
import { isPhone } from '../spine/dom'
import { closePopover } from './popover'
import { box, dropSheet, sheet } from './sheet'

/** Far enough to close, or a quick flick. */
const FAR = 90,
  FLICK = 0.5
const KEEPS = 'input[type="range"], textarea, [contenteditable], canvas, .ringbox, [data-nopull]'

export function bindPull() {
  let el: HTMLElement | null = null,
    x = 0,
    y = 0,
    dy = 0,
    at = 0,
    side = false,
    pulling = false
  const way = (px: number | string) =>
    (side ? 'translateX(' : 'translateY(') + (typeof px === 'number' ? Math.round(px) + 'px' : px) + ')'
  const free = (from: Element, top: HTMLElement) => {
    for (let e: Element | null = from; e; e = e.parentElement) {
      if (e.scrollTop > 0) return false
      if (e === top) return true
    }
    return false
  }
  const end = (e: TouchEvent) => {
    const it = el
    el = null
    if (!it || !pulling) return
    pulling = false
    const go = e.type === 'touchend' && (dy > FAR || (dy > 24 && dy / Math.max(1, e.timeStamp - at) > FLICK))
    const from = way(dy)
    it.style.transform = ''
    it.style.animation = ''
    const shut = () => {
      if (it === box) dropSheet()
      else closePopover(false)
      syncBack()
    }
    if (S.RM) return go ? shut() : undefined
    const a = it.animate([{ transform: from }, { transform: go ? way('100%') : 'none' }], {
      // it goes on as fast as the finger was
      duration: go
        ? carry((side ? it.offsetWidth : it.offsetHeight) - dy, dy / Math.max(1, e.timeStamp - at))
        : SPEED.move,
      easing: SETTLE,
      fill: go ? 'forwards' : 'none',
    })
    if (go)
      a.onfinish = () => {
        shut()
        a.cancel()
      }
  }
  document.addEventListener(
    'touchstart',
    e => {
      el = null
      pulling = false
      if (e.touches.length !== 1 || !isPhone()) return
      const t = e.target as Element,
        it =
          t.closest<HTMLElement>('.tpop-mobile, .tpop-side') ||
          (sheet.contains(t) ? t.closest<HTMLElement>('#box') : null)
      // the first visit has its own way back; a slider and a text being written keep their finger
      if (!it || it.classList.contains('obBox') || t.closest(KEEPS)) return
      side = it.classList.contains('tpop-side') || (it === box && sheet.classList.contains('side'))
      if (!side && !free(t, it)) return
      el = it
      x = e.touches[0].clientX
      y = e.touches[0].clientY
      at = e.timeStamp
      dy = 0
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      if (!el) return
      const mx = e.touches[0].clientX - x,
        my = e.touches[0].clientY - y
      if (!pulling) {
        if (Math.hypot(mx, my) < 8) return
        // another way than the one it closes: it scrolls
        if ((side ? mx <= Math.abs(my) * 1.2 : my <= Math.abs(mx)) || !e.cancelable) return void (el = null)
        pulling = true
        el.style.animation = 'none'
      }
      e.preventDefault()
      dy = Math.max(0, side ? mx : my)
      el.style.transform = way(dy)
    },
    { passive: false },
  )
  document.addEventListener('touchend', end)
  document.addEventListener('touchcancel', end)
}
