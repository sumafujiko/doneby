// Is this spot the bare background? Only a click or tap there makes a wave (fx/dots.ts): never one on something that lies
// on it, and never one that closes something. Empty boxes, however big, count as background where nothing is drawn.

/** What can be tapped, whatever it looks like. */
const TAPPED =
  'a, button, input, select, textarea, label, summary, video, img, svg, canvas, [role=button], [role=dialog], [role=menu], [contenteditable], [draggable=true], .top, .it, .tlItem'
/** What the next click anywhere puts away. */
const OPEN =
  '.m-sheet, .m-pop, .m-popm, .m-bub, .repEdit, #infoTipPop:not([hidden]), [role=menu]:not([hidden])'
/** The same spot, still: a finger is never quite quiet. */
const NEAR = 10
const LONG_MS = 600

const clear = (c: string) => c === 'transparent' || /(?:,|\/)\s*0\)$/.test(c)
const painted = (s: CSSStyleDeclaration) => !clear(s.backgroundColor) || s.backgroundImage !== 'none'
type Box = { left: number; top: number; right: number; bottom: number }
/** A finger beside a thin line or a word means it. */
const BY = 6
const inBox = (b: Box, x: number, y: number) =>
  x >= b.left - BY && x <= b.right + BY && y >= b.top - BY && y <= b.bottom + BY

/** Words of its own under the finger. */
function onWords(el: Element, x: number, y: number) {
  for (const n of el.childNodes) {
    if (n.nodeType !== 3 || !n.textContent!.trim()) continue
    const r = document.createRange()
    r.selectNodeContents(n)
    for (const b of r.getClientRects()) if (inBox(b, x, y)) return true
  }
  return false
}
/** Lines and marks that only the styles draw. */
function onMark(el: Element, box: Box, x: number, y: number) {
  for (const which of ['::before', '::after']) {
    const s = getComputedStyle(el, which)
    if (s.content === 'none' || s.content === 'normal' || s.display === 'none' || s.opacity === '0') continue
    const words = s.content !== '""',
      edge = ['Top', 'Right', 'Bottom', 'Left'].some(
        k => parseFloat(s.getPropertyValue(`border-${k.toLowerCase()}-width`)) > 0,
      )
    if (!words && !edge && !painted(s)) continue
    // where it is can only be worked out for one that is placed; any other is taken to be everywhere in its box
    if (s.position !== 'absolute') return true
    const left = box.left + parseFloat(s.left),
      top = box.top + parseFloat(s.top)
    if (inBox({ left, top, right: left + parseFloat(s.width), bottom: top + parseFloat(s.height) }, x, y))
      return true
  }
  return false
}

export function onGround(x: number, y: number): boolean {
  for (const el of document.elementsFromPoint(x, y)) {
    if (el === document.body || el === document.documentElement) return true
    if (el.matches(TAPPED)) return false
    if (el.checkVisibility?.({ checkOpacity: true }) === false) continue
    const s = getComputedStyle(el),
      r = el.getBoundingClientRect()
    if (painted(s) || s.cursor === 'pointer') return false
    const side = (k: string, d: number) =>
      d < parseFloat(s.getPropertyValue(`border-${k}-width`)) &&
      !clear(s.getPropertyValue(`border-${k}-color`))
    if (
      side('top', y - r.top) ||
      side('bottom', r.bottom - y) ||
      side('left', x - r.left) ||
      side('right', r.right - x)
    )
      return false
    if (onWords(el, x, y) || onMark(el, r, x, y)) return false
  }
  return true
}

/** `go` for every deliberate click or tap on the bare background, when it is let go: no swipe, scroll, drag or hold. */
export function watchGround(go: (x: number, y: number) => void) {
  let down: { id: number; x: number; y: number; at: number } | null = null
  const drop = () => (down = null)
  // before anything else hears of it: a menu that this click closes is still open here
  addEventListener(
    'pointerdown',
    e => {
      // a second finger is a pinch
      down =
        down || !e.isPrimary || e.button || document.querySelector(OPEN)
          ? null
          : { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp }
    },
    { capture: true, passive: true },
  )
  addEventListener(
    'pointermove',
    e => {
      if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > NEAR) drop()
    },
    { capture: true, passive: true },
  )
  addEventListener('pointercancel', drop, { capture: true, passive: true })
  addEventListener('scroll', drop, { capture: true, passive: true })
  addEventListener(
    'pointerup',
    e => {
      const d = down
      drop()
      if (!d || e.pointerId !== d.id || e.timeStamp - d.at > LONG_MS) return
      // where the finger came down counts, and where it is let go
      if (onGround(d.x, d.y) && onGround(e.clientX, e.clientY)) go(e.clientX, e.clientY)
    },
    { capture: true, passive: true },
  )
}
