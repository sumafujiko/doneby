// Universal smooth unfold / fold-back motion for every <details> in the app (including features outside our files).
// Uses doneby's own reduced-motion setting (S.RM / html.calm), never the OS setting. Rapid-tap safe.
import { S } from '../core/state'
import { SETTLE, SPEED } from './move'

const OPEN_MS = SPEED.move
const CLOSE_MS = SPEED.quick
const EASE = SETTLE

interface ActiveFold {
  closing: boolean
  anims: Animation[]
  finish: () => void
}

const active = new WeakMap<HTMLDetailsElement, ActiveFold>()
let installed = false

/** True when doneby's own reduced-motion setting is active (ignores OS prefers-reduced-motion). */
export const isReducedMotion = () =>
  !!S.RM || (typeof document !== 'undefined' && document.documentElement.classList.contains('calm'))

function cleanup(det: HTMLDetailsElement) {
  det.style.height = ''
  det.style.overflow = ''
  delete det.dataset.fold
}

function measureClosedHeight(det: HTMLDetailsElement, sum: HTMLElement): number {
  const cs = getComputedStyle(det)
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom)
  const bdrY = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth)
  const sumCs = getComputedStyle(sum)
  const sumMarY = parseFloat(sumCs.marginTop) + parseFloat(sumCs.marginBottom)
  return Math.max(0, sum.getBoundingClientRect().height + sumMarY + padY + bdrY)
}

function bodyEls(det: HTMLDetailsElement): HTMLElement[] {
  return [...det.children].filter((el): el is HTMLElement => el.tagName !== 'SUMMARY')
}

/** Toggle a <details> element with smooth height + content unfold/fold, cancelling cleanly on rapid taps. */
export function toggleDetails(det: HTMLDetailsElement, sum: HTMLElement) {
  const cur = active.get(det)
  const wantClose = cur ? !cur.closing : det.open
  const startH = det.getBoundingClientRect().height

  if (cur) {
    for (const a of cur.anims) a.cancel()
    active.delete(det)
  }

  if (isReducedMotion() || typeof det.animate !== 'function') {
    cleanup(det)
    det.open = !wantClose
    return
  }

  const kids = bodyEls(det)

  if (!wantClose) {
    // Opening (or reversing a close mid-flight)
    det.open = true
    det.dataset.fold = 'opening'
    det.style.height = ''
    det.style.overflow = ''
    const endH = det.getBoundingClientRect().height
    if (Math.abs(endH - startH) < 1) {
      cleanup(det)
      return
    }
    det.style.overflow = 'hidden'
    det.style.height = startH + 'px'

    const anims: Animation[] = []
    const main = det.animate([{ height: startH + 'px' }, { height: endH + 'px' }], {
      duration: OPEN_MS,
      easing: EASE,
    })
    anims.push(main)
    for (const k of kids) {
      anims.push(
        k.animate(
          [
            { opacity: 0, transform: 'translateY(-6px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: OPEN_MS, easing: EASE },
        ),
      )
    }
    const finish = () => {
      if (active.get(det)?.anims[0] !== main) return
      active.delete(det)
      cleanup(det)
    }
    active.set(det, { closing: false, anims, finish })
    main.onfinish = finish
    main.oncancel = () => {
      if (active.get(det)?.anims[0] === main) {
        active.delete(det)
        cleanup(det)
      }
    }
  } else {
    // Closing (or reversing an open mid-flight)
    const closedH = measureClosedHeight(det, sum)
    det.dataset.fold = 'closing'
    if (Math.abs(startH - closedH) < 1) {
      det.open = false
      cleanup(det)
      return
    }
    det.style.overflow = 'hidden'
    det.style.height = startH + 'px'

    const anims: Animation[] = []
    const main = det.animate([{ height: startH + 'px' }, { height: closedH + 'px' }], {
      duration: CLOSE_MS,
      easing: EASE,
    })
    anims.push(main)
    for (const k of kids) {
      anims.push(
        k.animate(
          [
            { opacity: 1, transform: 'none' },
            { opacity: 0, transform: 'translateY(-4px)' },
          ],
          { duration: Math.round(CLOSE_MS * 0.85), easing: EASE },
        ),
      )
    }
    const finish = () => {
      if (active.get(det)?.anims[0] !== main) return
      active.delete(det)
      det.open = false
      cleanup(det)
    }
    active.set(det, { closing: true, anims, finish })
    main.onfinish = finish
    main.oncancel = () => {
      if (active.get(det)?.anims[0] === main) {
        active.delete(det)
        cleanup(det)
      }
    }
  }
}

/** Attach one global delegated listener on `document` so every <details> in the app folds smoothly. */
export function installFoldMotion() {
  if (installed || typeof document === 'undefined') return
  installed = true
  document.addEventListener('click', e => {
    const target = e.target as HTMLElement | null
    if (!target) return
    const sum = target.closest('summary')
    if (!sum) return
    // Ignore clicks on interactive controls placed inside a <summary>
    if (target.closest('a, button, input, select, textarea') && target !== sum) return
    const det = sum.parentElement
    if (!det || det.tagName !== 'DETAILS') return
    if (isReducedMotion()) return
    e.preventDefault()
    toggleDetails(det as HTMLDetailsElement, sum)
  })
}

installFoldMotion()

/** What a tap adds below it unfolds, like a <details>, and folds away again: the returned promise says when it is gone. */
export function unfold(el: HTMLElement | null) {
  if (!el || isReducedMotion() || typeof el.animate !== 'function') return
  el.style.overflow = 'hidden'
  const a = el.animate(
    [
      { height: '0px', opacity: 0 },
      { height: el.offsetHeight + 'px', opacity: 1 },
    ],
    { duration: OPEN_MS, easing: EASE },
  )
  a.onfinish = a.oncancel = () => (el.style.overflow = '')
}
const turning = new WeakMap<HTMLElement, number>()
/** `hidden` with movement: what comes unfolds, what goes folds away. The last call wins. */
export function show(el: HTMLElement | null, on: boolean) {
  if (!el) return
  const turn = (turning.get(el) || 0) + 1,
    there = !el.hidden
  turning.set(el, turn)
  for (const a of el.getAnimations?.() || []) a.cancel()
  if (on) {
    el.hidden = false
    if (!there) unfold(el)
  } else if (there)
    void foldAway(el).then(() => {
      if (turning.get(el) !== turn) return
      el.hidden = true
      el.style.overflow = ''
      for (const a of el.getAnimations?.() || []) a.cancel()
    })
}
export async function foldAway(el: HTMLElement | null) {
  if (!el || isReducedMotion() || typeof el.animate !== 'function') return
  el.style.overflow = 'hidden'
  await el
    .animate(
      [
        { height: el.offsetHeight + 'px', opacity: 1 },
        { height: '0px', opacity: 0 },
      ],
      { duration: CLOSE_MS, easing: EASE, fill: 'forwards' },
    )
    .finished.catch(() => {})
}
