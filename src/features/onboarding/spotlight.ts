// Dimmed 4-pane spotlight overlay with live-measured glowing square-pixel cutout.
// Keeps the highlighted real target 100% natively clickable, hoverable, and tappable.
import { S } from '../../core/state'

export interface SpotlightOptions {
  /** Padding around target rect in px (default 8). */
  pad?: number
  /** Optional short terminal badge anchored to the spotlight frame. */
  label?: string
  /** Auto-scroll target into view when spotlight mounts (default true). */
  scroll?: boolean
  /** Optional callback when the dimmed backdrop outside the target is clicked. */
  onBackdropClick?: () => void
}

let rootEl: HTMLDivElement | null = null
let topPane: HTMLDivElement | null = null
let rightPane: HTMLDivElement | null = null
let bottomPane: HTMLDivElement | null = null
let leftPane: HTMLDivElement | null = null
let ringEl: HTMLDivElement | null = null
let labelEl: HTMLSpanElement | null = null

let targetEl: HTMLElement | null = null
let activeOpts: SpotlightOptions = {}
let ro: ResizeObserver | null = null
let rafId = 0

function resolveTarget(target: HTMLElement | string | null): HTMLElement | null {
  if (!target) return null
  if (typeof target === 'string') return document.querySelector<HTMLElement>(target)
  return target
}

function ensureDom() {
  if (rootEl && rootEl.isConnected) return
  rootEl = document.createElement('div')
  rootEl.id = 'obSpotlight'
  rootEl.className = 'ob-spot'
  rootEl.setAttribute('aria-hidden', 'true')

  // no side names as classes: `.top` is the sticky header's, and its blur covered the whole page
  topPane = document.createElement('div')
  topPane.className = 'ob-scrim'
  rightPane = document.createElement('div')
  rightPane.className = 'ob-scrim'
  bottomPane = document.createElement('div')
  bottomPane.className = 'ob-scrim'
  leftPane = document.createElement('div')
  leftPane.className = 'ob-scrim'

  ringEl = document.createElement('div')
  ringEl.className = 'ob-ring'
  labelEl = document.createElement('span')
  labelEl.className = 'ob-spotLbl'
  labelEl.hidden = true
  ringEl.appendChild(labelEl)

  const onBackdrop = (e: MouseEvent) => {
    e.stopPropagation()
    activeOpts.onBackdropClick?.()
  }
  ;[topPane, rightPane, bottomPane, leftPane].forEach(p => {
    p.addEventListener('click', onBackdrop)
    rootEl!.appendChild(p)
  })
  rootEl.appendChild(ringEl)
  document.body.appendChild(rootEl)
}

function layoutNow() {
  if (!rootEl || !topPane || !rightPane || !bottomPane || !leftPane || !ringEl || !labelEl) return
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (!targetEl || !targetEl.isConnected) {
    // Full dim fallback when target is temporarily detached
    topPane.style.cssText = `top:0;left:0;width:${vw}px;height:${vh}px`
    rightPane.style.cssText = 'top:0;left:0;width:0;height:0'
    bottomPane.style.cssText = 'top:0;left:0;width:0;height:0'
    leftPane.style.cssText = 'top:0;left:0;width:0;height:0'
    ringEl.hidden = true
    return
  }

  const r = targetEl.getBoundingClientRect()
  const pad = activeOpts.pad ?? 8
  const x1 = Math.max(0, Math.floor(r.left - pad))
  const y1 = Math.max(0, Math.floor(r.top - pad))
  const x2 = Math.min(vw, Math.ceil(r.right + pad))
  const y2 = Math.min(vh, Math.ceil(r.bottom + pad))
  const w = Math.max(0, x2 - x1)
  const h = Math.max(0, y2 - y1)

  // 4 non-overlapping scrim panes leave [x1..x2, y1..y2] 100% open and natively clickable
  topPane.style.cssText = `top:0;left:0;width:${vw}px;height:${y1}px`
  bottomPane.style.cssText = `top:${y2}px;left:0;width:${vw}px;height:${Math.max(0, vh - y2)}px`
  leftPane.style.cssText = `top:${y1}px;left:0;width:${x1}px;height:${h}px`
  rightPane.style.cssText = `top:${y1}px;left:${x2}px;width:${Math.max(0, vw - x2)}px;height:${h}px`

  ringEl.hidden = w === 0 || h === 0
  ringEl.style.left = x1 + 'px'
  ringEl.style.top = y1 + 'px'
  ringEl.style.width = w + 'px'
  ringEl.style.height = h + 'px'

  if (activeOpts.label) {
    labelEl.hidden = false
    labelEl.textContent = activeOpts.label
    labelEl.classList.toggle('below', y1 < 34)
  } else {
    labelEl.hidden = true
  }
}

function scheduleLayout() {
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    layoutNow()
  })
}

/** True while a spotlight cutout is mounted. */
export function isSpotlightActive(): boolean {
  return Boolean(rootEl && rootEl.isConnected)
}

/** Force an immediate geometry refresh of the active spotlight cutout. */
export function updateSpotlight(): void {
  if (!isSpotlightActive()) return
  layoutNow()
}

/**
 * Dim everything except `target` (element or CSS selector) and frame it with a glowing square-pixel border.
 * Returns false if `target` could not be found in the DOM.
 */
export function showSpotlight(target: HTMLElement | string | null, opts: SpotlightOptions = {}): boolean {
  const el = resolveTarget(target)
  if (!el) return false

  hideSpotlight()
  targetEl = el
  activeOpts = opts
  ensureDom()

  if (opts.scroll !== false) {
    const r = el.getBoundingClientRect()
    const offscreen = r.top < 16 || r.bottom > window.innerHeight - 16
    if (offscreen) {
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: S.RM ? 'auto' : 'smooth' })
    }
  }

  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(scheduleLayout)
    ro.observe(el)
    ro.observe(document.documentElement)
  }
  window.addEventListener('resize', scheduleLayout, { passive: true })
  window.addEventListener('scroll', scheduleLayout, { capture: true, passive: true })

  layoutNow()
  // Re-measure once after smooth scroll settles
  if (!S.RM && opts.scroll !== false) setTimeout(scheduleLayout, 260)
  return true
}

/** Remove the spotlight overlay and tear down all observers/listeners. */
export function hideSpotlight(): void {
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
  if (ro) {
    ro.disconnect()
    ro = null
  }
  window.removeEventListener('resize', scheduleLayout)
  window.removeEventListener('scroll', scheduleLayout, { capture: true })
  if (rootEl) {
    rootEl.remove()
    rootEl = null
    topPane = null
    rightPane = null
    bottomPane = null
    leftPane = null
    ringEl = null
    labelEl = null
  }
  targetEl = null
  activeOpts = {}
}
