// Play Focus: today's real Activity-view tree, strictly view-only.
// - On desktop (>=900px): the main view across the page, with Focus floating on its left as a panel (todayTree.css).
// - On phones (<900px): Focus is one screen that can't scroll (focusFit.css). The tree is one step below it: a finger
//   going up opens it, a finger going down at its top comes back. Never the other way round, so it can't go in circles.
import { topLevel } from '../../core/inside'
import { D } from '../../core/plan'
import { S } from '../../core/state'
import { $, esc, q } from '../../core/util'
import { slideIn } from '../../fx/slide'
import { syncBack } from '../backGesture'
import { addInside } from '../levels'
import { drawTree } from '../render'
import { tx } from '../settings/lang'
import { syncSides } from '../spine/dom'
import { showNote } from '../spine/rowfx'
import { scaleState } from '../spine/scaleState'

let open = false,
  peek: HTMLButtonElement | null = null,
  guardBound = false,
  mqBound = false

const desktopWide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches
/** A phone held sideways is too low for one screen; there the page scrolls as usual. */
const FIT = '(max-width: 899px) and (min-height: 480px)'
const fits = () => typeof matchMedia === 'function' && matchMedia(FIT).matches
const inFocus = () => S.screen === 'play' && S.playTab === 'focus' && !S.preview && !S.drafting
const shown = () => topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
const desktopTreeOn = () => inFocus() && shown().length > 0 && desktopWide()
const isViewOnly = () => open || desktopTreeOn()

export const isTreeOpen = () => open
/** Where a swipe up or down goes from here (its name), or '': there is nothing that way. */
export const treeSwipeTo = () =>
  desktopTreeOn() || !inFocus() || !shown().length ? '' : tx(open ? 'Focus' : 'Today')

/** Intercept all editing/ticking/dragging interactions inside `.planSec` while Play Focus's view-only tree is active. */
function bindViewOnlyGuard() {
  if (guardBound) return
  const planSec = document.querySelector<HTMLElement>('.planSec')
  if (!planSec) return
  guardBound = true
  const stop = (e: Event) => {
    if (!isViewOnly()) return
    e.stopPropagation()
  }
  planSec.addEventListener('pointerdown', stop, true)
  planSec.addEventListener('mousedown', stop, true)
  planSec.addEventListener(
    'dragstart',
    e => {
      if (!isViewOnly()) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'contextmenu',
    e => {
      if (!isViewOnly()) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'click',
    e => {
      if (!isViewOnly()) return
      if ((e.target as Element | null)?.closest('#pastMore')) return
      e.preventDefault()
      e.stopPropagation()
      if ((e.target as Element | null)?.closest('.it, .cap, .brk, .freeW')) {
        showNote(tx('Only to look at. Change it in Edit.'))
      }
    },
    true,
  )
  planSec.addEventListener(
    'keydown',
    e => {
      if (!isViewOnly()) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        showNote(tx('Only to look at. Change it in Edit.'))
      }
    },
    true,
  )
}

function bindDesktopMedia() {
  if (mqBound || typeof matchMedia !== 'function') return
  mqBound = true
  matchMedia(FIT).addEventListener('change', () => paintTree())
  matchMedia('(min-width: 900px)').addEventListener('change', () => {
    if (!inFocus()) return
    paintTree()
    syncSides()
    drawTree()
  })
}

/** `dir`: the side it comes in from: 1 from below, -1 from above (phone swipe-down tree). */
export function setTree(on: boolean, dir: -1 | 1) {
  if (desktopTreeOn()) return
  if (on === open || (on && !treeSwipeTo())) return
  open = on
  scaleState.viewOnlyFit = isViewOnly()
  paintTree()
  if (on) {
    syncSides()
    drawTree()
  }
  scrollTo(0, 0)
  const planSec = document.querySelector<HTMLElement>('.planSec')
  for (const e of on ? [planSec] : [$('hero'), $('now')]) slideIn(e, dir, 40, 170, 'Y')
  syncBack()
}
addInside('play', { depth: () => (open ? 1 : 0), up: () => setTree(false, -1), name: () => tx('Focus') })

/** Called on every render: keeps Focus and today's real view-only Activity tree in sync on phone and desktop. */
export function paintTree() {
  const desk = desktopTreeOn()
  if (!inFocus() || !shown().length || desk) open = false
  scaleState.viewOnlyFit = open || desk
  document.body.classList.toggle('treeOpen', open)
  document.body.classList.toggle('playDeskTree', desk)
  const fit = inFocus() && !open && fits(),
    was = document.body.classList.contains('focusFit')
  document.body.classList.toggle('focusFit', fit)
  if (fit && !was) scrollTo(0, 0)
  bindViewOnlyGuard()
  bindDesktopMedia()
  if (!peek) {
    peek = document.createElement('button')
    peek.type = 'button'
    peek.id = 'treePeek'
    peek.onclick = () => setTree(!open, open ? -1 : 1)
    const main = q('main')
    main.insertBefore(peek, main.querySelector('.foot'))
  }
  peek.hidden = !treeSwipeTo()
  const label = '<i aria-hidden="true"></i>' + esc(tx(open ? 'Focus' : 'Today'))
  if (peek.innerHTML !== label) peek.innerHTML = label
  peek.setAttribute('aria-label', open ? tx('Back to Focus') : tx('See today as a tree'))
}
