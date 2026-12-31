// Shared DOM, viewport, haptic, and pointer-drag helpers for spine interactions.
// Keeps repeated pointer listener cleanup, row lookup, and click suppression in one place.

import { S } from '../../core/state'
import { saveSet } from '../../core/store'

/** A screen as wide as a tablet or more. */
const bigScreen = () => matchMedia('(min-width:720px)')
/** Leaves on both sides of the spine: always on big screens, and on phones unless Compact is picked (the welcome
 *  page's little example stays one-sided there). */
export const isWide = () =>
  bigScreen().matches || (S.set.phoneTree !== 'compact' && !document.body.classList.contains('landing'))
/** The two-sided tree on a phone: leaves show an icon, a name and a time, the rest is in the details. */
export const isPhoneTree = () => !bigScreen().matches && isWide()

/** A phone: under 720px wide, whichever tree is picked (not the welcome page's little example). */
export const isPhone = () => !bigScreen().matches && !document.body.classList.contains('landing')

/** Tell the CSS which tree it is: .duo (two-sided) or .solo (one-sided), and .phoneTree for small leaves; .phone on
 *  any phone. */
export function syncSides() {
  const c = document.documentElement.classList
  c.toggle('duo', isWide())
  c.toggle('solo', !isWide())
  c.toggle('phoneTree', isPhoneTree())
  c.toggle('phone', isPhone())
  document
    .querySelectorAll('#sideSw button')
    .forEach(b =>
      b.setAttribute('aria-pressed', String(((b as HTMLElement).dataset.v === 'tree') === isWide())),
    )
}
let onSides: () => void = () => {}
export function bindSides(onChange: () => void) {
  onSides = onChange
  bigScreen().addEventListener('change', () => {
    syncSides()
    onChange()
  })
}
/** The two-sided / one-sided switch, once the ⋯ menu has drawn it (head/planMenu.ts). */
export function bindSideSw() {
  document.querySelectorAll<HTMLElement>('#sideSw button').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.v as 'tree' | 'compact'
      if ((v === 'tree') === isWide()) return
      S.set.phoneTree = v
      saveSet()
      syncSides()
      onSides()
    }
  })
  syncSides()
}

/** Look up a rendered top-level spine row by item id. */
export const rowEl = (id: string) =>
  document.querySelector<HTMLElement>('#list > .row[data-id="' + CSS.escape(id) + '"]')

/** Normalize an EventTarget (including Text nodes, document, or window) to an Element or null. */
export function asElement(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target
  if (target instanceof Node) return target.parentElement
  return null
}

export { lowEdge } from '../../fx/place'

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
