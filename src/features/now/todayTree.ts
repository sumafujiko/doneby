// Play Focus: today's real Activity-view tree, strictly view-only. A swipe or scroll down from Focus reveals
// the real `.planSec` tree forced to Activity ('fit') scale without touching Settings.zoom, and back again the same way.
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
  guardBound = false

const inFocus = () => S.screen === 'play' && S.playTab === 'focus' && !S.preview && !S.drafting
const shown = () => topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
export const isTreeOpen = () => open
/** Where a swipe up or down goes from here (its name), or '': there is nothing that way. */
export const treeSwipeTo = () => (!inFocus() || !shown().length ? '' : tx(open ? 'Focus' : 'Today'))

/** Intercept all editing/ticking/dragging interactions inside `.planSec` while Play Focus's view-only tree is open. */
function bindViewOnlyGuard() {
  if (guardBound) return
  const planSec = document.querySelector<HTMLElement>('.planSec')
  if (!planSec) return
  guardBound = true
  const stop = (e: Event) => {
    if (!open) return
    e.stopPropagation()
  }
  planSec.addEventListener('pointerdown', stop, true)
  planSec.addEventListener('mousedown', stop, true)
  planSec.addEventListener(
    'dragstart',
    e => {
      if (!open) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'contextmenu',
    e => {
      if (!open) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'click',
    e => {
      if (!open) return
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
      if (!open) return
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        showNote(tx('Only to look at. Change it in Edit.'))
      }
    },
    true,
  )
}

/** `dir`: the side it comes in from: 1 from below, -1 from above. */
export function setTree(on: boolean, dir: -1 | 1) {
  if (on === open || (on && !treeSwipeTo())) return
  open = on
  scaleState.viewOnlyFit = on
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

/** Called on every render: what belongs to Focus is there, and the real Activity tree stays view-only when open. */
export function paintTree() {
  if (!inFocus() || !shown().length) open = false
  scaleState.viewOnlyFit = open
  document.body.classList.toggle('treeOpen', open)
  bindViewOnlyGuard()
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
