// The second tap of an accidental double tap does nothing when the first one put something else there (core/ghostTap.ts).
import { isGhost, type Tap } from '../core/ghostTap'

/** Numbers count while somebody taps, the thing stays the same. */
const nameOf = (t: EventTarget | null) => {
  const el = t instanceof Element ? t : null,
    on = el?.closest<HTMLElement>(
      'button, a, summary, label, input, [role="button"], [role="tab"], [data-id]',
    )
  return on
    ? [on.tagName, on.id, on.dataset.id, on.ariaLabel, on.textContent?.trim().slice(0, 60)]
        .join('|')
        .replace(/\d+/g, '#')
    : 'page'
}

export function bindGhostTaps() {
  let last: Tap | null = null
  addEventListener(
    'click',
    e => {
      // pressed with a key or by the app itself
      if (!e.detail) return
      const now = { at: e.timeStamp, x: e.clientX, y: e.clientY, what: nameOf(e.target) }
      if (isGhost(last, now)) {
        e.preventDefault()
        e.stopImmediatePropagation()
        return
      }
      last = now
    },
    true,
  )
}
