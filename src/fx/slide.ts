// Shared quick directional horizontal slide for sub-view and screen transitions.
// Respects doneby's own reduced-motion setting (S.RM), never the OS setting.
import { S } from '../core/state'

/** Slide `el` in from the direction of travel (1 = forward/right-to-left, -1 = back/left-to-right; Y: from below, above). */
export function slideIn(
  el: HTMLElement | null | undefined,
  dir: -1 | 0 | 1,
  distance = 30,
  duration = 150,
  axis: 'X' | 'Y' = 'X',
) {
  if (!el || !dir || S.RM || typeof el.animate !== 'function') return
  el.animate(
    [
      { transform: `translate${axis}(${dir > 0 ? distance : -distance}px)`, opacity: 0.35 },
      { transform: 'none', opacity: 1 },
    ],
    { duration, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)' },
  )
}
