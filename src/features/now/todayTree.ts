// Play Focus: today's real Activity-view tree, strictly view-only.
// - On desktop (>=900px): the main view across the page, with Focus floating on its left as a panel (todayTree.css).
// - On phones (<900px): Focus is one screen that can't scroll (focusFit.css). The tree is one step below it: a finger
//   going up opens it, a finger going down at its top comes back. Never the other way round, so it can't go in circles.
import { topLevel } from '../../core/inside'
import { D } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $, esc, q } from '../../core/util'
import { syncMarks } from '../../fx/marks'
import { slideIn } from '../../fx/slide'
import { syncBack } from '../backGesture'
import { addInside } from '../levels'
import { drawTree, render } from '../render'
import { tx } from '../settings/lang'
import { syncSides } from '../spine/dom'
import { showNote } from '../spine/rowfx'
import { scaleState } from '../spine/scaleState'
import { toPlayWall } from '../spine/wall'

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

/** The box that finishes a leaf, and the leaf itself (a tap shows what can be done with it), work in this tree too. */
const works = (e: Event) => !!(e.target as Element | null)?.closest('#focusScale, .row > .it')

/** Nothing can be moved or changed inside `.planSec` while Play Focus's own tree is on show. */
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
      if (works(e)) return
      e.preventDefault()
      e.stopPropagation()
      if ((e.target as Element | null)?.closest('.cap, .brk, .freeW, .subs')) {
        showNote(tx('Only to look at. Change it in Edit.'))
      }
    },
    true,
  )
  planSec.addEventListener(
    'keydown',
    e => {
      if (!isViewOnly()) return
      if (works(e)) return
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

/** Activity or Hours, over the tree. The choice is kept (Settings.focusZoom); Edit keeps its own scale. */
function paintScale(on: boolean) {
  let el = document.getElementById('focusScale')
  if (!on) return el?.remove()
  if (!el) {
    el = document.createElement('div')
    el.id = 'focusScale'
    el.className = 'zoomSw'
    el.setAttribute('role', 'group')
    document.querySelector('.planSec')!.prepend(el)
  }
  const at = S.set.focusZoom === 'hour' ? 'hour' : 'fit',
    html = (
      [
        ['fit', 'Activity'],
        ['hour', 'Hours'],
      ] as const
    )
      .map(
        ([v, l]) =>
          `<button type="button" data-fz="${v}" aria-pressed="${v === at}">` + esc(tx(l)) + '</button>',
      )
      .join('')
  if (el.innerHTML === html) return
  el.setAttribute('aria-label', tx('Scale'))
  el.innerHTML = html
  el.querySelectorAll<HTMLButtonElement>('button').forEach(b => {
    b.onclick = () => {
      const v = b.dataset.fz as 'fit' | 'hour'
      if (v === (S.set.focusZoom ?? 'fit')) return
      S.set.focusZoom = v
      saveSet()
      render()
      if (open) toPlayWall()
      document.querySelector<HTMLElement>('#focusScale [data-fz=' + v + ']')?.focus({ preventScroll: true })
    }
  })
}

/** `dir`: the side it comes in from: 1 from below, -1 from above (phone swipe-down tree). */
export function setTree(on: boolean, dir: -1 | 1) {
  if (desktopTreeOn()) return
  if (on === open || (on && !treeSwipeTo())) return
  open = on
  scaleState.viewOnly = isViewOnly()
  paintTree()
  if (on) {
    syncSides()
    drawTree()
  }
  if (on) toPlayWall()
  else scrollTo(0, 0)
  const planSec = document.querySelector<HTMLElement>('.planSec')
  for (const e of on ? [planSec] : [$('hero'), $('now')]) slideIn(e, dir, 40, 170, 'Y')
  syncBack()
}
addInside('play', { depth: () => (open ? 1 : 0), up: () => setTree(false, -1), name: () => tx('Focus') })

/** Called on every render: keeps Focus and today's real view-only Activity tree in sync on phone and desktop. */
export function paintTree() {
  const desk = desktopTreeOn()
  if (!inFocus() || !shown().length || desk) open = false
  scaleState.viewOnly = open || desk
  document.body.classList.toggle('treeOpen', open)
  document.body.classList.toggle('playDeskTree', desk)
  const fit = inFocus() && !open && fits(),
    was = document.body.classList.contains('focusFit')
  document.body.classList.toggle('focusFit', fit)
  syncMarks()
  if (fit && !was) scrollTo(0, 0)
  bindViewOnlyGuard()
  bindDesktopMedia()
  paintScale(open || desk)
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
