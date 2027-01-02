// How everything in the app moves: three speeds and one way to settle, the same in the styles (styles/tokens.css).
// Only `transform` and `opacity` move, every movement can be cut short by the next touch, and nothing waits for one.
import { S } from '../core/state'
import { fillNow } from './fill'

export const SPEED = {
  /** an answer to a touch, and everything that goes away */
  quick: 120,
  /** something comes, goes to another place or changes */
  move: 200,
  /** a whole row of things, or something worth looking at */
  long: 320,
}
/** Fast at first, then it settles: no bounce. */
export const SETTLE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

/** How long something let go at `speed` (px/ms) takes for the rest of its way, so that it goes on as fast as it was. */
export const carry = (rest: number, speed: number) =>
  // the curve starts four times as fast as its average
  Math.round(Math.max(140, Math.min(280, (4 * Math.abs(rest)) / Math.max(0.01, Math.abs(speed)))))

/* ----- a sheet grows out of what was tapped, and goes back into it ----- */
const FROM = '.row > .it, #plo li[data-id], .kid, .subs .set, .invRow, .stCard'
let tapped: { el: HTMLElement; at: number } | null = null
export function watchTaps() {
  document.addEventListener(
    'pointerdown',
    e => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(FROM)
      tapped = el ? { el, at: performance.now() } : null
    },
    { capture: true, passive: true },
  )
}
const home = new WeakMap<HTMLElement, HTMLElement>()

/** The way from where `el` stands to where `to` stands. Null when that is not on the screen. */
function between(el: HTMLElement, to: HTMLElement) {
  const a = el.getBoundingClientRect(),
    b = to.getBoundingClientRect()
  if (!a.width || !b.width || !b.height || a.bottom < 0 || a.top > innerHeight) return null
  return {
    transformOrigin: '0 0',
    transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`,
    opacity: 0.35,
  }
}
/** True when it grew out of a task that was just tapped; otherwise it comes in its usual way. */
export function growIn(panel: HTMLElement): boolean {
  home.delete(panel)
  const from = tapped
  tapped = null
  if (S.RM || !from || !from.el.isConnected || performance.now() - from.at > 900) return false
  fillNow(panel)
  const k = between(from.el, panel)
  if (!k) return false
  home.set(panel, from.el)
  panel.animate([k, { transformOrigin: '0 0', transform: 'none', opacity: 1 }], {
    duration: SPEED.move,
    easing: SETTLE,
  })
  return true
}
/** Back into the task it came from, if that is still there. The animation, or null. */
export function shrinkOut(panel: HTMLElement): Animation | null {
  const to = home.get(panel)
  home.delete(panel)
  if (S.RM || !to?.isConnected) return null
  const k = between(to, panel)
  return k
    ? panel.animate(
        [
          { transformOrigin: '0 0', transform: 'none', opacity: 1 },
          { ...k, opacity: 0 },
        ],
        {
          duration: SPEED.quick,
          easing: SETTLE,
          fill: 'forwards',
        },
      )
    : null
}

/* ----- things in a list go to their new place ----- */
/** Call before a list is drawn again; what it returns, after. Rows are known by their `data-id`. */
export function keepPlaces(list: HTMLElement, sel = '[data-id]') {
  if (S.RM) return () => {}
  const key = (e: HTMLElement) =>
      e.dataset.id || e.dataset.add || e.className + (e.matches('.tlGap') ? e.textContent : ''),
    at = (e: HTMLElement) => {
      const r = e.getBoundingClientRect()
      return [r.left, r.top]
    },
    was = new Map([...list.querySelectorAll<HTMLElement>(sel)].map(e => [key(e), at(e)]))
  return () => {
    if (!was.size) return
    for (const e of list.querySelectorAll<HTMLElement>(sel)) {
      const old = was.get(key(e)),
        now = at(e),
        [x, y] = old ? [old[0] - now[0], old[1] - now[1]] : [0, 0]
      if (!old) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SPEED.move, easing: SETTLE })
      else if (Math.abs(x) > 1 || Math.abs(y) > 1)
        e.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
          duration: SPEED.move,
          easing: SETTLE,
        })
    }
  }
}

/* ----- a page follows the finger and goes on at its speed ----- */
type Slide = { ready: Promise<void>; finished: Promise<void>; skipTransition(): void }
const doc = () => document as unknown as { startViewTransition?: (change: () => void) => Slide } & Document
let sliding: Slide | null = null
/**
 * Only the two pages move, the bars stay. These styles are on the page for the length of a slide and no longer: as soon
 * as a stylesheet names a view transition, Chrome takes about twice as long for every other change on the page.
 */
const LOOK = `
html { view-transition-name: none }
#hero { view-transition-name: hero }
main { view-transition-name: page }
.top { view-transition-name: bar }
#scrNav { view-transition-name: tabs }
#editBar { view-transition-name: editbar }
::view-transition { pointer-events: none }
::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation: none }
::view-transition-old(*), ::view-transition-new(*) { width: auto; height: auto; mix-blend-mode: normal }
::view-transition-old(bar), ::view-transition-old(tabs), ::view-transition-old(editbar) { display: none }`
let look: CSSStyleSheet | undefined
function dress(on: boolean) {
  if (!look) (look = new CSSStyleSheet()).replaceSync(LOOK)
  const all = document.adoptedStyleSheets.filter(s => s !== look)
  document.adoptedStyleSheets = on ? [...all, look] : all
}
/** The next touch counts at once: the page is where it is going. */
export const endSlide = () => sliding?.skipTransition()
/** True while the next page is drawn for a slide: it comes in with that, and in no other way. */
export const isSliding = () => !!sliding

/**
 * `change` shows another page. The old one leaves to the side and the new one comes right behind it, from where the
 * finger let go (`dx`) and as fast as it was (`speed`, px/ms). `dir`: 1 when the next one comes from the right.
 */
export function slidePage(change: () => void, dx: number, dir: -1 | 1, speed: number) {
  const d = doc()
  if (S.RM || typeof d.startViewTransition !== 'function') return change()
  const root = document.documentElement,
    parts = ['hero', 'page'] as const,
    el = {
      hero: document.getElementById('hero')!,
      page: document.querySelector('main')!,
    },
    top = () => parts.map(p => el[p].getBoundingClientRect().top),
    before = top(),
    W = innerWidth,
    how = { duration: carry(W - Math.abs(dx), speed), easing: SETTLE, fill: 'both' as const }
  let after = before
  dress(true)
  const t = d.startViewTransition(() => {
    change()
    after = top()
  })
  sliding = t
  const move = (part: string, from: string, to: string) =>
    root.animate([{ transform: from }, { transform: to }], { ...how, pseudoElement: part })
  t.ready.then(
    () =>
      parts.forEach((p, i) => {
        // what is hidden on the next page keeps its own place
        const y = el[p].offsetHeight ? before[i] - after[i] : 0
        move(`::view-transition-old(${p})`, `translate(${dx}px, ${y}px)`, `translate(${-dir * W}px, ${y}px)`)
        move(`::view-transition-new(${p})`, `translateX(${dx + dir * W}px)`, 'none')
      }),
    () => {},
  )
  const end = () => {
    if (sliding !== t) return
    sliding = null
    dress(false)
  }
  t.finished.then(end, end)
}
