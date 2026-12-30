// Colour tiles (accent colours, backgrounds of Play) show the colour only. Its name is there on hover, on keyboard
// focus or while a finger is held on it. One listener for every row of tiles, wherever it is drawn.
import { tx } from '../settings/lang'
import { showNote } from '../spine/rowfx'

const HOLD_MS = 350
const TILE = '.sw button'
let tip: HTMLElement | null = null
let holdT = 0
let clearT = 0
/** the finger was held to read the name: lifting it picks nothing */
let held = false

const tileOf = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>(TILE) : null)

function show(b: HTMLElement) {
  clearTimeout(clearT)
  if (!tip) {
    tip = document.createElement('div')
    tip.className = 'swTip'
    tip.setAttribute('aria-hidden', 'true')
  }
  document.body.append(tip)
  tip.textContent = b.getAttribute('aria-label')
  const r = b.getBoundingClientRect(),
    w = tip.offsetWidth
  tip.style.left =
    Math.max(6, Math.min(document.documentElement.clientWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'
  tip.style.top = Math.max(6, r.top - tip.offsetHeight - 7) + 'px'
}
const hide = () => {
  clearTimeout(holdT)
  tip?.remove()
}

document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return
  const b = tileOf(e)
  if (b) show(b)
  else hide()
})
document.addEventListener('focusin', e => {
  const b = tileOf(e)
  if (b?.matches(':focus-visible')) show(b)
})
document.addEventListener('focusout', e => tileOf(e) && hide())
document.addEventListener('scroll', hide, { capture: true, passive: true })

document.addEventListener('pointerdown', e => {
  held = false
  const b = tileOf(e)
  if (!b || e.pointerType === 'mouse') return
  const { clientX: x, clientY: y } = e
  const stop = () => {
    clearTimeout(holdT)
    if (held) clearT = window.setTimeout(hide, 700)
    for (const k of ['pointerup', 'pointercancel']) document.removeEventListener(k, stop)
    document.removeEventListener('pointermove', move)
  }
  const move = (m: PointerEvent) => {
    if (!held && Math.hypot(m.clientX - x, m.clientY - y) > 8) stop()
  }
  clearTimeout(holdT)
  holdT = window.setTimeout(() => {
    held = true
    show(b)
  }, HOLD_MS)
  for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, stop)
  document.addEventListener('pointermove', move)
})
document.addEventListener('contextmenu', e => {
  if (tileOf(e) && (held || matchMedia('(pointer: coarse)').matches)) e.preventDefault()
})
document.addEventListener(
  'click',
  e => {
    const b = tileOf(e)
    if (!b) return
    const wasHeld = held
    held = false
    if (!wasHeld && !b.classList.contains('locked')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (!wasHeld) showNote(tx('Opens at level {n}', { n: b.dataset.lv || '' }))
  },
  true,
)
