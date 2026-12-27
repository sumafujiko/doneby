// Shared DOM, viewport, haptic, and pointer-drag helpers for spine interactions.
// Keeps repeated pointer listener cleanup, row lookup, and click suppression in one place.

/** True on two-sided desktop/tablet spine layout (>= 720px). */
export const isWide = () => matchMedia('(min-width:720px)').matches

/** Look up a rendered top-level spine row by item id. */
export const rowEl = (id: string) =>
  document.querySelector<HTMLElement>('#list > .row[data-id="' + CSS.escape(id) + '"]')

/** Normalize an EventTarget (including Text nodes, document, or window) to an Element or null. */
export function asElement(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target
  if (target instanceof Node) return target.parentElement
  return null
}

/** Trigger subtle haptic feedback when supported, silently ignoring unsupported or blocked environments. */
export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate && navigator.vibrate(pattern)
  } catch {
    /* ignore unsupported/blocked vibration */
  }
}

/**
 * Absorb the synthetic click fired immediately after a pointer drag or swipe commits so the release
 * never activates a button sitting under the pointer.
 * Pass `waitForPointerUp = true` when committing mid-drag (e.g. horizontal flick threshold reached).
 */
export function suppressNextClick(waitForPointerUp = false) {
  const eat = (c: Event) => {
    c.stopPropagation()
    c.preventDefault()
  }
  document.addEventListener('click', eat, true)
  const release = () => setTimeout(() => document.removeEventListener('click', eat, true), 0)
  if (waitForPointerUp) addEventListener('pointerup', release, { once: true })
  else release()
}

/** The phone took the finger away (a call, a system swipe), rather than the user letting go. */
export const wasCancelled = (ev?: Event) => ev?.type === 'pointercancel'

/**
 * Attach document-level pointermove / pointerup / pointercancel listeners for a drag/resize/swipe gesture
 * and return a cleanup function that detaches all three. `onEnd` checks `wasCancelled`: then
 * nothing may change.
 */
export function trackPointerDrag(
  onMove: (ev: PointerEvent) => void,
  onEnd: (ev?: PointerEvent) => void,
): () => void {
  const end = (ev: PointerEvent) => onEnd(ev)
  document.addEventListener('pointermove', onMove)
  document.addEventListener('pointerup', end)
  document.addEventListener('pointercancel', end)
  return () => {
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerup', end)
    document.removeEventListener('pointercancel', end)
  }
}
