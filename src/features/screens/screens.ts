// The four screens side by side: Edit, Play, List, Stats. Play is home. A swipe on a phone, the tabs, Q and E, or a
// controller's shoulder buttons go one to the side. Everything that shows or hides with a screen follows S.screen.
import { paintNotify } from '../now/notify'
import { LIVE_DATE, hasPlan, isPlay, isViewingToday, viewDate } from '../../core/plan'
import { S, type Screen } from '../../core/state'
import { $ } from '../../core/util'
import { syncBack } from '../backGesture'
import { render } from '../render'
import { tx } from '../settings/lang'
import { closePopover } from '../sheets/popover'
import { hideStats, showStats } from '../stats/stats'
import { isOverlayOpen } from '../spine/dayNav'
import { asElement } from '../spine/dom'
import { exitDraft, openPlayPick, todayHasPlan } from '../spine/draft'
import { goToToday } from '../spine/scale'

export const SCREENS: readonly Screen[] = ['edit', 'play', 'list', 'stats']
const NAMES: Record<Screen, string> = { edit: 'Edit', play: 'Play', list: 'List', stats: 'Stats' }
const OUT_MS = 110,
  IN_MS = 210
const slab = () => [$('hero'), document.querySelector<HTMLElement>('main')!]
const at = () => Math.max(0, SCREENS.indexOf(S.screen || 'play'))
/** How far the list was scrolled, to come back to the same place. */
let listY = 0
let moving = false

/** Show what belongs to the screen (called on every render). */
export function paintScreen() {
  paintNotify()
  const scr = S.screen || 'play',
    b = document.body
  if (b.dataset.scr !== scr) b.dataset.scr = scr
  b.classList.toggle('play', S.preview || (isPlay() && scr === 'play'))
  b.classList.toggle('listView', scr === 'list' && !S.preview)
  $('plist').hidden = scr !== 'list' || S.preview
  document.querySelectorAll<HTMLElement>('#scrTabs [data-s]').forEach(t => {
    const on = t.dataset.s === scr
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
    const name = tx(NAMES[t.dataset.s as Screen])
    if (t.textContent !== name) t.textContent = name
  })
  $('scrTabs').setAttribute('aria-label', tx('Edit, Play, List, Stats'))
  ink(at())
  if (scr === 'stats' && !S.preview) showStats()
  else hideStats()
}
const ink = (n: number) => $('scrTabs').style.setProperty('--tab', String(n))

function swap(to: Screen) {
  if (S.screen === 'list') listY = scrollY
  closePopover(false)
  S.screen = to
  S.rowCache.clear()
  if (to === 'play') {
    if (S.drafting) exitDraft()
    if (!isViewingToday()) goToToday()
  }
  render()
  if (to === 'play' || to === 'stats') scrollTo(0, 0)
  if (to === 'list') scrollTo(0, listY)
  syncBack()
}

/** Go to a screen. `from`: how far the page is already pulled (px), after a swipe. */
export function setScreen(to: Screen, from = 0) {
  if (S.preview || moving) return
  if (S.screen === to) {
    if (!from) scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })
    return
  }
  // a plan without a date can't be played: pick what to play, unless today has its own
  if (to === 'play' && S.drafting && !todayHasPlan() && hasPlan()) return openPlayPick()
  const dir = SCREENS.indexOf(to) > at() ? 1 : -1,
    w = innerWidth,
    els = slab()
  const settle = () => {
    els.forEach(e => (e.style.transform = ''))
    ghost(null)
  }
  if (S.RM) {
    settle()
    return swap(to)
  }
  moving = true
  ink(SCREENS.indexOf(to))
  const out = els.map(e =>
    e.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${-dir * w}px)` }], {
      duration: OUT_MS,
      easing: 'ease-in',
      fill: 'forwards',
    }),
  )
  setTimeout(() => {
    try {
      settle()
      swap(to)
    } finally {
      out.forEach(a => a.cancel())
      moving = false
    }
    els.forEach(e =>
      e.animate(
        [{ transform: `translateX(${dir * Math.min(w, 420)}px)`, opacity: 0.3 }, { transform: 'none' }],
        {
          duration: IN_MS,
          easing: 'cubic-bezier(.2,.8,.2,1)',
        },
      ),
    )
  }, OUT_MS)
}
/** One screen to the left (-1) or right (1). */
export function stepScreen(dir: -1 | 1) {
  const to = SCREENS[at() + dir]
  if (to) setScreen(to)
}

/** The neighbour's name, waiting at the side while the finger pulls. */
function ghost(name: string | null, dx = 0) {
  let g = document.getElementById('scrGhost')
  if (name === null) return g?.remove()
  if (!g) {
    g = document.createElement('div')
    g.id = 'scrGhost'
    g.setAttribute('aria-hidden', 'true')
    document.body.append(g)
  }
  g.textContent = name
  g.style.transform = `translateX(${dx + (dx < 0 ? innerWidth : -innerWidth)}px)`
}

/** Things that use a sideways finger themselves. */
const OWN =
  '.it, .nowc, .ringbox, .sheet, .tpop, .pop, .bub, .dayNavBanner, .undoToast, input, textarea, select, [data-noswipe], .h, .rsz'
function ownsSwipe(target: EventTarget | null) {
  const el = asElement(target)
  if (!el || el.closest(OWN)) return true
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth + 2) continue
    const o = getComputedStyle(e).overflowX
    if (o === 'auto' || o === 'scroll') return true
  }
  return false
}
/** Android's own back gesture starts this close to the edge of the screen. */
const EDGE = 24

function bindSwipe() {
  let x0 = 0,
    y0 = 0,
    t0 = 0,
    dx = 0,
    axis: '' | 'h' | 'off' = 'off'
  const end = (commit: boolean) => {
    if (axis !== 'h') return
    axis = 'off'
    const dir = dx < 0 ? 1 : -1,
      to = SCREENS[at() + dir],
      fast = Math.abs(dx) / Math.max(1, performance.now() - t0) > 0.45
    if (commit && to && (Math.abs(dx) > innerWidth * 0.28 || (fast && Math.abs(dx) > 36))) {
      setScreen(to, dx)
      if (moving || S.screen === to) return
    }
    slab().forEach(e => {
      const was = e.style.transform
      e.style.transform = ''
      if (!S.RM && was)
        e.animate([{ transform: was }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
    })
    ghost(null)
    ink(at())
  }
  document.addEventListener(
    'touchstart',
    e => {
      if (axis === 'h') end(false)
      const t = e.touches[0]
      axis =
        e.touches.length !== 1 ||
        moving ||
        S.dragging ||
        S.preview ||
        t.clientX < EDGE ||
        t.clientX > innerWidth - EDGE ||
        isOverlayOpen() ||
        ownsSwipe(e.target)
          ? 'off'
          : ''
      x0 = t.clientX
      y0 = t.clientY
      t0 = performance.now()
      dx = 0
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      if (axis === 'off') return
      if (e.touches.length !== 1 || S.dragging) return end(false)
      const t = e.touches[0]
      dx = t.clientX - x0
      if (!axis) {
        const dy = Math.abs(t.clientY - y0)
        if (Math.max(Math.abs(dx), dy) < 10) return
        if (Math.abs(dx) < dy * 1.4) return void (axis = 'off')
        axis = 'h'
      }
      if (e.cancelable) e.preventDefault()
      const to = SCREENS[at() + (dx < 0 ? 1 : -1)]
      if (!to) dx *= 0.2 // nothing there: it gives a little and comes back
      if (S.RM) return
      slab().forEach(el => (el.style.transform = `translateX(${Math.round(dx)}px)`))
      ghost(to ? tx(NAMES[to]) : null, dx)
      ink(at() - (to ? dx / innerWidth : 0))
    },
    { passive: false },
  )
  document.addEventListener('touchend', () => end(true))
  document.addEventListener('touchcancel', () => end(false))
}

export function initScreens() {
  // Play is home; someone still being shown around starts in Edit, with the first task
  S.screen = S.set.onboarded ? 'play' : 'edit'
  document.querySelectorAll<HTMLElement>('#scrTabs [data-s]').forEach(t => {
    t.onclick = () => setScreen(t.dataset.s as Screen)
  })
  $('scrTabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    stepScreen(e.key === 'ArrowLeft' ? -1 : 1)
    setTimeout(
      () => document.querySelector<HTMLElement>('#scrTabs [aria-selected=true]')?.focus(),
      OUT_MS + 20,
    )
  })
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat) return
    const k = e.key.toLowerCase()
    if (k !== 'q' && k !== 'e') return
    if (asElement(e.target)?.closest('input, textarea, select, [contenteditable]') || isOverlayOpen()) return
    e.preventDefault()
    stepScreen(k === 'q' ? -1 : 1)
  })
  bindSwipe()
}
/** A day other than today is being opened: Play is today only, and Stats has no day of its own. */
export function screenForDay(date: string) {
  if (date !== LIVE_DATE && date !== viewDate() && S.screen !== 'list') S.screen = 'edit'
}
