// Small square-pixel ⓘ info icon that reveals hidden explanation prose on hover, focus, or tap.
// Uses a <span role="button" tabindex="0"> so it works safely both standalone beside headings and inside <button> tiles.
import { esc } from '../core/util'
import { tx } from './settings/lang'

let bound = false
let pop: HTMLDivElement | null = null
let activeEl: HTMLElement | null = null
let pinned = false

/** Render a compact ⓘ trigger that reveals `text` on hover or tap. Returns '' when `text` is empty. */
export function infoIcon(text: string): string {
  const clean = text.trim()
  if (!clean) return ''
  return (
    '<span class="infoI" role="button" tabindex="0" aria-label="' +
    esc(tx('More info')) +
    '" aria-expanded="false" data-info="' +
    esc(clean) +
    '">i</span>'
  )
}

function ensurePop(): HTMLDivElement {
  if (!pop || !pop.isConnected) {
    pop = document.createElement('div')
    pop.id = 'infoTipPop'
    pop.className = 'infoTipPop'
    pop.setAttribute('role', 'tooltip')
    pop.hidden = true
    document.body.appendChild(pop)
  }
  return pop
}

function positionPop(trigger: HTMLElement, box: HTMLDivElement) {
  const r = trigger.getBoundingClientRect()
  box.style.left = '8px'
  box.style.top = '8px'
  const br = box.getBoundingClientRect()
  const vw = window.innerWidth
  const vh = window.innerHeight
  const left = Math.max(8, Math.min(vw - br.width - 8, r.left + r.width / 2 - br.width / 2))
  let top = r.top - br.height - 8
  if (top < 8) top = Math.min(vh - br.height - 8, r.bottom + 8)
  box.style.left = Math.round(left) + 'px'
  box.style.top = Math.round(Math.max(8, top)) + 'px'
}

function showInfo(trigger: HTMLElement, pin: boolean) {
  const text = trigger.dataset.info
  if (!text) return
  if (activeEl && activeEl !== trigger) activeEl.setAttribute('aria-expanded', 'false')
  activeEl = trigger
  pinned = pin
  const box = ensurePop()
  box.textContent = text
  box.hidden = false
  trigger.setAttribute('aria-expanded', 'true')
  positionPop(trigger, box)
}

export function hideInfo() {
  if (activeEl) {
    activeEl.setAttribute('aria-expanded', 'false')
    activeEl = null
  }
  pinned = false
  if (pop) pop.hidden = true
}

/** Attach one global delegated listener for all `.infoI` triggers across the app. */
export function initInfoTips() {
  if (bound) return
  bound = true

  const infoOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('.infoI[data-info]') : null

  // Tap/click toggles (and stops propagation so clicking ⓘ inside a tile does not fire the tile action)
  document.addEventListener(
    'click',
    e => {
      const trig = infoOf(e.target)
      if (trig) {
        e.preventDefault()
        e.stopPropagation()
        if (activeEl === trig && pinned) hideInfo()
        else showInfo(trig, true)
        return
      }
      if (activeEl && !(e.target instanceof Element && e.target.closest('#infoTipPop'))) {
        hideInfo()
      }
    },
    true,
  )

  // Keyboard activation (Enter / Space) & Escape dismiss
  document.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape' && activeEl) {
        hideInfo()
        return
      }
      if (e.key !== 'Enter' && e.key !== ' ') return
      const trig = infoOf(e.target)
      if (!trig) return
      e.preventDefault()
      e.stopPropagation()
      if (activeEl === trig && pinned) hideInfo()
      else showInfo(trig, true)
    },
    true,
  )

  // Hover on fine pointers (mouse/pen)
  document.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return
    const trig = infoOf(e.target)
    if (!trig || (pinned && activeEl === trig)) return
    showInfo(trig, false)
  })
  document.addEventListener('pointerout', e => {
    if (e.pointerType === 'touch' || pinned) return
    const trig = infoOf(e.target)
    if (!trig) return
    const rel = infoOf(e.relatedTarget)
    if (rel === trig) return
    if (activeEl === trig) hideInfo()
  })

  // Keyboard focus preview
  document.addEventListener('focusin', e => {
    const trig = infoOf(e.target)
    if (trig) showInfo(trig, false)
  })
  document.addEventListener('focusout', e => {
    const trig = infoOf(e.target)
    if (trig && activeEl === trig && !pinned) hideInfo()
  })

  window.addEventListener('scroll', () => activeEl && hideInfo(), { passive: true, capture: true })
  window.addEventListener('resize', () => {
    if (activeEl && pop && !pop.hidden) positionPop(activeEl, pop)
  })
}
