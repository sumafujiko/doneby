// Shared quick directional slide for sub-view and screen transitions.
// Respects doneby's own reduced-motion setting (S.RM), never the OS setting. Cancels prior animations on rapid taps.
import { S } from '../core/state'
import { SETTLE, SPEED, isSliding } from './move'
import './fold'

const running = new WeakMap<HTMLElement, Animation>()

/** Slide `el` in from the direction of travel (1 = forward/right-to-left, -1 = back/left-to-right; Y: from below, above). */
export function slideIn(
  el: HTMLElement | null | undefined,
  dir: -1 | 0 | 1,
  distance = 22,
  duration = SPEED.move,
  axis: 'X' | 'Y' = 'X',
) {
  if (!el || !dir || S.RM || isSliding() || typeof el.animate !== 'function') return
  const prev = running.get(el)
  if (prev) prev.cancel()
  const anim = el.animate(
    [
      { transform: `translate${axis}(${dir > 0 ? distance : -distance}px)`, opacity: 0.25 },
      { transform: 'none', opacity: 1 },
    ],
    { duration, easing: SETTLE },
  )
  running.set(el, anim)
  anim.onfinish = () => {
    if (running.get(el) === anim) running.delete(el)
  }
  anim.oncancel = () => {
    if (running.get(el) === anim) running.delete(el)
  }
}
