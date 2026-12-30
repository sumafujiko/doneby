// Reusable anchored pixel "thinking box" popover engine.
// Modeled on the .bub thinking-bubble aesthetic: 2px accent border, stepped pixel tail (--tx)
// pointing at the clicked trigger, hard pixel shadow, zero rounded corners, and a fast smooth
// spring pop (no choppy steps, respects S.RM).
import { tx } from '../settings/lang'
import { S } from '../../core/state'
import { esc } from '../../core/util'
import { dropNote } from '../../fx/place'
import { render } from '../render'

export interface PopoverOpts {
  /** Optional identifier so togglePopover / isPopoverOpen can recognize this popover. */
  id?: string
  /** Accessible dialog label and terminal header title. */
  label: string
  /** Preferred width in px (clamped to viewport width - 24px). */
  width?: number
  /** Optional max height cap in px (also clamped to available viewport space). */
  maxHeight?: number
  /** Optional initial HTML placed into .tpop-body. */
  html?: string
  /** Optional space-separated class name(s) added to the .tpop root element. */
  className?: string
  /** Optional callback fired when this popover closes. */
  onClose?: () => void
}

interface ActivePopover {
  id: string
  el: HTMLElement
  body: HTMLElement
  scrim: HTMLElement | null
  anchor: HTMLElement | null
  opts: PopoverOpts
  ro: ResizeObserver | null
  up: boolean
  mobile: boolean
}

const MARGIN = 12
const SHADOW_PAD = 6
const TAIL_GAP = 12
const MOBILE_MAX = 719

let active: ActivePopover | null = null
let exiting: HTMLElement | null = null
let exitingScrim: HTMLElement | null = null
let seq = 0
let rafId = 0

function flushPendingRender() {
  if (!S.pendingRender) return
  S.pendingRender = false
  S.scanNext = true
  render()
}

function scheduleReposition() {
  if (!active || rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    repositionPopover()
  })
}

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !active) return
  e.preventDefault()
  e.stopImmediatePropagation()
  const back = active.anchor
  closePopover(true)
  if (back?.isConnected) back.focus({ preventScroll: true })
}

function onPointerDown(e: PointerEvent) {
  if (!active) return
  const target = e.target as Node | null
  if (!target) return
  if (active.el.contains(target)) return
  // Let clicking the anchor itself run its own click/toggle handler cleanly.
  if (active.anchor && active.anchor.contains(target)) return
  closePopover(true)
}

function onScroll(e: Event) {
  if (!active) return
  const target = e.target as Node | null
  if (target && active.el.contains(target)) return
  scheduleReposition()
}

function attachListeners() {
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('resize', scheduleReposition, { passive: true })
  window.addEventListener('scroll', onScroll, { capture: true, passive: true })
}

function detachListeners() {
  document.removeEventListener('keydown', onKeyDown, true)
  document.removeEventListener('pointerdown', onPointerDown, true)
  window.removeEventListener('resize', scheduleReposition)
  window.removeEventListener('scroll', onScroll, true)
  if (rafId) {
    cancelAnimationFrame(rafId)
    rafId = 0
  }
}

/** Top safe boundary: always clears the sticky top bar, and on desktop also clears a visible hero/NOW strip. */
function topClearance(anchor: HTMLElement | null, vw: number, vh: number) {
  const topBar = document.querySelector<HTMLElement>('.top')
  const topBarBottom = topBar ? Math.max(0, Math.round(topBar.getBoundingClientRect().bottom)) : 0
  const safeTop = Math.max(MARGIN, topBarBottom + 8)
  const anchorInHeader = !!(anchor && anchor.closest('.top, .hero, #now'))
  let clearTop = safeTop
  if (vw >= 720 && !anchorInHeader) {
    for (const sel of ['.hero', '#now']) {
      const block = document.querySelector<HTMLElement>(sel)
      if (!block) continue
      const r = block.getBoundingClientRect()
      if (r.height > 0 && r.bottom > clearTop && r.bottom <= vh * 0.45) {
        clearTop = Math.max(clearTop, Math.round(r.bottom) + 10)
      }
    }
  }
  return { safeTop, clearTop }
}

/** Reposition the active thinking-box popover within the viewport and aim its pixel tail. */
export function repositionPopover() {
  if (!active) return
  const { el, anchor, opts } = active
  const vw = document.documentElement.clientWidth || window.innerWidth
  const vh = document.documentElement.clientHeight || window.innerHeight
  const mobile = vw <= MOBILE_MAX
  active.mobile = mobile
  el.classList.toggle('tpop-mobile', mobile)
  if (active.scrim) active.scrim.hidden = !mobile

  if (mobile) {
    active.up = false
    el.classList.remove('up')
    el.classList.add('no-tail')
    el.style.left = ''
    el.style.top = ''
    el.style.bottom = ''
    el.style.width = ''
    el.style.maxHeight = ''
    el.style.transformOrigin = '50% 100%'
    return
  }

  const w = Math.max(200, Math.min(opts.width ?? 320, vw - MARGIN * 2 - SHADOW_PAD))
  el.style.width = Math.round(w) + 'px'

  const { safeTop, clearTop } = topClearance(anchor, vw, vh)
  const maxCap = Math.max(160, Math.min(opts.maxHeight ?? 540, vh - safeTop - MARGIN))

  if (!anchor || !anchor.isConnected) {
    active.up = false
    el.classList.remove('up')
    el.classList.add('no-tail')
    const x = Math.max(MARGIN, Math.round((vw - w) / 2))
    const top = vh - clearTop - MARGIN >= 320 ? clearTop : safeTop
    const avail = Math.max(160, Math.min(maxCap, vh - top - MARGIN))
    el.style.left = x + 'px'
    el.style.top = top + 'px'
    el.style.bottom = ''
    el.style.maxHeight = Math.round(avail) + 'px'
    el.style.transformOrigin = '50% 0%'
    return
  }

  const ar = anchor.getBoundingClientRect()
  const anchorCx = ar.left + ar.width / 2
  const x = Math.max(MARGIN, Math.min(vw - MARGIN - SHADOW_PAD - w, anchorCx - w / 2))

  const headH = el.querySelector<HTMLElement>('.tpop-head')?.offsetHeight ?? 40
  const naturalH = Math.min(maxCap, headH + active.body.scrollHeight + 4)

  const ceiling = ar.top - TAIL_GAP - clearTop >= 260 ? clearTop : safeTop
  const below = Math.max(0, vh - ar.bottom - TAIL_GAP - MARGIN)
  const above = Math.max(0, ar.top - TAIL_GAP - ceiling)
  const up = below < naturalH && above > below
  active.up = up

  const avail = Math.max(140, Math.min(maxCap, up ? above : below))
  el.classList.toggle('up', up)
  el.classList.remove('no-tail')
  el.style.left = Math.round(x) + 'px'
  el.style.maxHeight = Math.round(avail) + 'px'

  if (up) {
    el.style.top = ''
    el.style.bottom = Math.round(vh - ar.top + TAIL_GAP) + 'px'
  } else {
    el.style.bottom = ''
    el.style.top = Math.round(ar.bottom + TAIL_GAP) + 'px'
  }

  const tx = Math.max(16, Math.min(w - 16, anchorCx - x))
  el.style.setProperty('--tx', Math.round(tx) + 'px')
  el.style.transformOrigin = Math.round(tx) + 'px ' + (up ? '100%' : '0%')
}

/** Close the active popover (if any). Runs pending render if a mutation set S.pendingRender. */
export function closePopover(anim = true) {
  if (!active) return
  const cur = active
  active = null
  detachListeners()
  cur.ro?.disconnect()
  if (cur.anchor?.isConnected) cur.anchor.setAttribute('aria-expanded', 'false')
  cur.opts.onClose?.()

  const finish = () => {
    if (exiting === cur.el) exiting = null
    if (exitingScrim === cur.scrim) exitingScrim = null
    cur.el.remove()
    cur.scrim?.remove()
    flushPendingRender()
  }

  if (!anim || S.RM) {
    finish()
    return
  }

  if (exiting && exiting !== cur.el) exiting.remove()
  if (exitingScrim && exitingScrim !== cur.scrim) exitingScrim.remove()
  exiting = cur.el
  exitingScrim = cur.scrim
  cur.el.style.pointerEvents = 'none'
  if (cur.scrim) {
    cur.scrim.style.pointerEvents = 'none'
    cur.scrim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
  }
  const frames = cur.mobile
    ? [
        { transform: 'translateY(0)', opacity: 1 },
        { transform: 'translateY(32px)', opacity: 0 },
      ]
    : [
        { transform: 'scale(1) translateY(0)', opacity: 1 },
        { transform: 'scale(0.92) translateY(' + (cur.up ? '4px' : '-4px') + ')', opacity: 0 },
      ]
  const a = cur.el.animate(frames, {
    duration: cur.mobile ? 180 : 130,
    easing: 'cubic-bezier(0.4, 0, 1, 1)',
    fill: 'forwards',
  })
  a.onfinish = finish
  a.oncancel = () => {
    if (exiting === cur.el) exiting = null
    if (exitingScrim === cur.scrim) exitingScrim = null
    cur.el.remove()
    cur.scrim?.remove()
  }
}

/**
 * Open (or replace) an anchored pixel thinking-box popover and return its `.tpop-body` container.
 * On phones (< 720px), renders as a full-width bottom sheet with backdrop scrim and drag-to-close header.
 */
export function openPopover(anchor: HTMLElement | null, opts: PopoverOpts): HTMLElement {
  if (exiting) {
    exiting.remove()
    exiting = null
  }
  if (exitingScrim) {
    exitingScrim.remove()
    exitingScrim = null
  }
  if (active) closePopover(false)
  dropNote()

  const id = opts.id || 'pop-' + ++seq
  const scrim = document.createElement('div')
  scrim.className = 'tpop-scrim'
  scrim.hidden = true
  scrim.onclick = () => closePopover(true)

  const el = document.createElement('div')
  el.className = 'tpop'
  if (opts.className) {
    opts.className
      .split(/\s+/)
      .filter(Boolean)
      .forEach(c => el.classList.add(c))
  }
  el.dataset.popId = id
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-label', opts.label)
  el.tabIndex = -1

  el.innerHTML =
    '<div class="tpop-tail" aria-hidden="true"></div>' +
    '<div class="tpop-grab" aria-hidden="true"></div>' +
    '<div class="tpop-head">' +
    '<span class="tpop-title">' +
    esc(opts.label) +
    '</span>' +
    '<button type="button" class="tpop-x" aria-label="' +
    tx('Close') +
    ': ' +
    esc(opts.label) +
    '">✕</button>' +
    '</div>' +
    '<div class="tpop-body"></div>'

  const body = el.querySelector<HTMLElement>('.tpop-body')!
  if (opts.html) body.innerHTML = opts.html

  el.querySelector<HTMLButtonElement>('.tpop-x')!.onclick = () => {
    const back = active?.anchor
    closePopover(true)
    if (back?.isConnected) back.focus({ preventScroll: true })
  }

  // Mobile bottom-sheet swipe down on the grab bar / header closes smoothly
  const head = el.querySelector<HTMLElement>('.tpop-head')!
  const grab = el.querySelector<HTMLElement>('.tpop-grab')!
  let sy = 0
  let dy = 0
  let swiping = false
  const onTouchStart = (e: TouchEvent) => {
    if (!active?.mobile || e.touches.length !== 1) return
    if ((e.target as Element | null)?.closest('button')) return
    sy = e.touches[0].clientY
    dy = 0
    swiping = true
  }
  const onTouchMove = (e: TouchEvent) => {
    if (!swiping) return
    dy = Math.max(0, e.touches[0].clientY - sy)
    if (dy > 4) {
      e.preventDefault()
      el.style.transform = 'translateY(' + Math.round(dy) + 'px)'
    }
  }
  const onTouchEnd = () => {
    if (!swiping) return
    swiping = false
    el.style.transform = ''
    if (dy > 72) closePopover(true)
  }
  for (const h of [grab, head]) {
    h.addEventListener('touchstart', onTouchStart, { passive: true })
    h.addEventListener('touchmove', onTouchMove, { passive: false })
    h.addEventListener('touchend', onTouchEnd)
    h.addEventListener('touchcancel', onTouchEnd)
  }

  document.body.appendChild(scrim)
  document.body.appendChild(el)

  let ro: ResizeObserver | null = null
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => scheduleReposition())
    ro.observe(body)
  }

  active = { id, el, body, scrim, anchor, opts, ro, up: false, mobile: false }
  if (anchor?.isConnected) anchor.setAttribute('aria-expanded', 'true')

  repositionPopover()
  attachListeners()

  if (!S.RM) {
    if (active.mobile) {
      scrim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 })
      el.animate(
        [
          { transform: 'translateY(36px)', opacity: 0 },
          { transform: 'translateY(0)', opacity: 1 },
        ],
        { duration: 240, easing: 'cubic-bezier(0.2, 0.85, 0.25, 1)' },
      )
    } else {
      const d = active.up ? '6px' : '-6px'
      el.animate(
        [
          { transform: 'scale(0.88) translateY(' + d + ')', opacity: 0 },
          { transform: 'scale(1) translateY(0)', opacity: 1 },
        ],
        { duration: 220, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
      )
    }
  }

  el.focus({ preventScroll: true })
  return body
}

/** Toggle a popover by id: closes and returns null if already open, else opens and returns `.tpop-body`. */
export function togglePopover(anchor: HTMLElement | null, opts: PopoverOpts): HTMLElement | null {
  if (opts.id && isPopoverOpen(opts.id)) {
    closePopover(true)
    return null
  }
  return openPopover(anchor, opts)
}

/** Whether a popover (or a specific popover id) is currently open. */
export function isPopoverOpen(id?: string): boolean {
  if (!active) return false
  return id === undefined ? true : active.id === id
}

/** Active popover's `.tpop-body` container, or null if none is open. */
export function popoverBox(): HTMLElement | null {
  return active ? active.body : null
}

/** Return `el` only when connected and visibly intersecting the viewport, else `null`. */
export function visibleAnchor(el: HTMLElement | null): HTMLElement | null {
  if (!el || !el.isConnected) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return null
  if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null
  return el
}

/** Resolve an optional element/event anchor, falling back to a laid-out element by DOM id. */
export function resolveAnchor(
  anchor: HTMLElement | Event | null | undefined,
  fallbackId: string,
): HTMLElement | null {
  const el =
    anchor instanceof HTMLElement ? anchor : anchor === null ? null : document.getElementById(fallbackId)
  if (!el || !el.isConnected) return null
  const r = el.getBoundingClientRect()
  return r.width > 0 || r.height > 0 ? el : null
}
