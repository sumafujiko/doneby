// Where a passing message goes. On a phone: right above the tabs, or the bar that stands there. On a PC: the lowest
// place on the screen where it covers nothing you could tap. It looks again
// while it is up, because the page under it scrolls and changes.

const TAP = 'button,a[href],input,select,textarea,summary,[role="button"],[role="tab"]'
const BARS = '.syncErrBar,#endBar,#editBar,#quest,.suOffer,#padHints,#snipToast,.xpPop'
/** Better not on these either, when there is a choice: tasks, and what the NOW card says. */
const SOFT = '.it,.clock,.nowc h2,.nowc .mt'
const GAP = 6

interface Box {
  l: number
  t: number
  r: number
  b: number
  cost: number
}

/** Pure: the best top-left corner for a box of `w` × `h`, from the bottom up, the middle first. */
export function clearSpot(w: number, h: number, screen: { w: number; h: number }, taken: Box[], low = 20) {
  const xs = [(screen.w - w) / 2, 12, screen.w - w - 12].map(x => Math.max(4, x))
  let best = { x: xs[0], y: screen.h - h - low, cost: Infinity }
  for (let y = screen.h - h - low; y >= 8; y -= 8)
    for (const x of xs) {
      let cost = 0
      for (const o of taken) {
        const ox = Math.min(x + w + GAP, o.r) - Math.max(x - GAP, o.l),
          oy = Math.min(y + h + GAP, o.b) - Math.max(y - GAP, o.t)
        if (ox > 0 && oy > 0) cost += o.cost * (1 + (ox * oy) / 1000)
      }
      if (!cost) return { x, y, cost }
      if (cost < best.cost) best = { x, y, cost }
    }
  return best
}

function takenBy(el: HTMLElement): Box[] {
  const out: Box[] = []
  /** Behind an open sheet or menu: nobody can tap it there, so it is no reason to go elsewhere. */
  const behind = (o: HTMLElement, r: DOMRect) => {
    const mid = (a: number, b: number, max: number) => (Math.max(a, 0) + Math.min(b, max)) / 2,
      top = document.elementFromPoint(mid(r.left, r.right, innerWidth), mid(r.top, r.bottom, innerHeight))
    return !!top && !o.contains(top) && !top.contains(o) && !el.contains(top)
  }
  const add = (sel: string, cost: number, always = false) =>
    document.querySelectorAll<HTMLElement>(sel).forEach(o => {
      if (el.contains(o)) return
      const r = o.getBoundingClientRect()
      if (!r.width || r.bottom < 0 || r.top > innerHeight || !o.checkVisibility()) return
      if (!always && behind(o, r)) return
      out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom, cost })
    })
  add(BARS, 100, true)
  // on a phone a message always comes at the same place, right above the tabs, and is gone in a few seconds
  if (lowEdge() < innerHeight) return out
  add(TAP, 100)
  add(SOFT, 1)
  return out
}

/** Where the page ends at the bottom of the screen: at the tabs on a phone, else at the edge. */
export const lowEdge = () => {
  const top = document.getElementById('scrNav')?.getBoundingClientRect().top ?? 0
  return top > innerHeight / 2 ? top : innerHeight
}

/** Put a message (centred with translateX(-50%)) where it is in nobody's way, and keep it there while it is up. */
export function keepClear(el: HTMLElement) {
  let at = ''
  const place = () => {
    // not under a finger or the pointer that is about to press Undo
    if (el.matches(':hover, :focus-within')) return
    // hidden for a moment, under an open sheet
    if (!el.offsetWidth) return
    const w = el.offsetWidth,
      h = el.offsetHeight,
      s = clearSpot(
        w,
        h,
        { w: document.documentElement.clientWidth, h: lowEdge() },
        takenBy(el),
        lowEdge() < innerHeight ? 8 : 20,
      )
    // its width counts too: it grows when the font arrives
    const key = [s.x, s.y, w].join(' ')
    if (key === at) return
    at = key
    el.style.bottom = 'auto'
    el.style.top = s.y + 'px'
    el.style.left = s.x + w / 2 + 'px'
  }
  place()
  requestAnimationFrame(place)
  // a new bar or message at once, everything else within a moment
  const seen = new MutationObserver(place)
  seen.observe(document.body, { childList: true })
  const again = setInterval(() => {
    if (el.isConnected) return place()
    clearInterval(again)
    seen.disconnect()
  }, 300)
}

/** A sheet opens: a note about the last tap goes (it would lie over the sheet). One with an Undo waits behind it. */
export function dropNote() {
  const note = document.getElementById('snipToast')
  if (note?.querySelector('.undo')) note.classList.add('behind')
  else note?.remove()
}
