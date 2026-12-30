// The branch when a leaf is moved up or down: grabbing it snaps the branch in two (the leaf half flies off with the
// leaf, the spine half pulls back into the spine), and dropping it joins the two halves back together, meeting in
// the middle. Copies of the branch drawing do the animation; the real branch is hidden while they play. Pixel
// steps, like the rest of the tree. Works at any zoom, since it measures the branch where it is.
import { S } from '../../core/state'
import { ease, quick } from './motion'

const STEPS = 'steps(5, end)'

/** the two halves of a row's branch as fixed copies over the page, spine half first */
function halves(row: HTMLElement) {
  const lnk = row.querySelector<HTMLElement>(':scope > .it > .lnk')
  if (!lnk) return null
  const r = lnk.getBoundingClientRect()
  if (r.width < 4) return null
  const L = row.classList.contains('L'),
    color = getComputedStyle(lnk).color
  const make = (spineHalf: boolean) => {
    const c = lnk.cloneNode(true) as HTMLElement
    // the spine is at the branch's left end for a right-hand leaf, its right end for a left-hand one
    const leftHalf = spineHalf !== L
    c.removeAttribute('id')
    c.style.cssText =
      'position:fixed;z-index:60;pointer-events:none;margin:0;transform:none;transition:none;opacity:1;' +
      'left:' +
      r.left +
      'px;top:' +
      r.top +
      'px;width:' +
      r.width +
      'px;color:' +
      color +
      ';clip-path:' +
      (leftHalf ? 'inset(0 50% 0 0)' : 'inset(0 0 0 50%)')
    if (L) c.querySelector('svg')?.setAttribute('style', 'scale:-1 1')
    document.body.appendChild(c)
    return { el: c, out: (leftHalf ? -1 : 1) * Math.max(10, r.width * 0.35) }
  }
  return { spine: make(true), leaf: make(false), lnk }
}

/** Grab: the branch snaps in two and both halves pull away from the break. */
export function snapOff(row: HTMLElement) {
  if (S.RM) return
  const h = halves(row)
  if (!h) return
  for (const [p, fall] of [
    [h.spine, 0],
    [h.leaf, 10],
  ] as const) {
    p.el
      .animate(
        [
          { translate: '0 0', opacity: 1 },
          { translate: p.out * 0.25 + 'px -2px', opacity: 1, offset: 0.2 },
          { translate: p.out + 'px ' + fall + 'px', opacity: 0, scale: '0.4 1' },
        ],
        { duration: quick(300), easing: ease(STEPS), fill: 'forwards' },
      )
      .finished.then(() => p.el.remove())
  }
  // a white flash where it broke
  spark(h.lnk.getBoundingClientRect())
}

/** Drop: the halves come in from both ends and join in the middle; then the real branch shows again. */
export function joinOn(row: HTMLElement) {
  if (S.RM || !row.isConnected) return
  const h = halves(row)
  if (!h) return
  h.lnk.animate([{ opacity: 0 }, { opacity: 0 }], { duration: quick(260) })
  let n = 2
  for (const p of [h.spine, h.leaf])
    p.el
      .animate(
        [
          { translate: p.out + 'px 0', opacity: 0, scale: '0.4 1' },
          { translate: p.out * 0.2 + 'px 0', opacity: 1, scale: '1 1', offset: 0.7 },
          { translate: '0 0', opacity: 1 },
        ],
        { duration: quick(260), easing: ease(STEPS), fill: 'forwards' },
      )
      .finished.then(() => {
        p.el.remove()
        if (--n === 0) spark(h.lnk.getBoundingClientRect())
      })
}

function spark(r: DOMRect) {
  const s = document.createElement('i')
  s.className = 'snapSpark'
  s.style.cssText =
    'left:' + Math.round(r.left + r.width / 2) + 'px;top:' + Math.round(r.top + r.height / 2) + 'px'
  document.body.appendChild(s)
  s.animate(
    [
      { scale: '0.4', opacity: 1 },
      { scale: '1.6', opacity: 0 },
    ],
    { duration: quick(240), easing: ease('steps(4, end)'), fill: 'forwards' },
  ).finished.then(() => s.remove())
}
