// Play: today's plan with Focus, as a tree, a timeline or a list (planView in core/state.ts). The tree is the real one,
// strictly view-only.
// - On desktop (>=900px): done by across the top, under it Focus and the plan side by side (todayTree.css).
// - On phones (<900px): Focus is one screen that can't scroll (focusFit.css). The plan is one step below it: a finger
//   going up opens it, a finger going down at its top comes back. Never the other way round, so it can't go in circles.
import { topLevel } from '../../core/inside'
import { D } from '../../core/plan'
import { S, planView } from '../../core/state'
import { $, esc, q } from '../../core/util'
import { syncMarks } from '../../fx/marks'
import { slideIn } from '../../fx/slide'
import { syncBack } from '../backGesture'
import { addInside } from '../levels'
import { render } from '../render'
import { tx } from '../settings/lang'
import { syncSides } from '../spine/dom'
import { showNote } from '../spine/rowfx'
import { scrollPlan } from '../spine/pane'
import { scaleState } from '../spine/scaleState'
import { toPlayWall } from '../spine/wall'
import { toTimelineNow } from '../timeline/live'

let open = false,
  peek: HTMLButtonElement | null = null,
  guardBound = false,
  mqBound = false

const desktopWide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 900px)').matches
/** A phone held sideways is too low for one screen; there the page scrolls as usual. */
const FIT = '(max-width: 899px) and (min-height: 480px)'
const fits = () => typeof matchMedia === 'function' && matchMedia(FIT).matches
const inFocus = () => S.screen === 'play' && !S.preview && !S.drafting
const shown = () => topLevel(D().items).filter(i => i.status !== 'dropped' && !i.draft)
const desktopTreeOn = () => !S.myDay && inFocus() && shown().length > 0 && desktopWide()
/** The head of the plan is no part of the tree: it can be used. */
const inHead = (e: Event) => !!(e.target as Element | null)?.closest('.planRow')
const isViewOnly = () => planView() === 'tree' && (open || desktopTreeOn())

export const isTreeOpen = () => open
/** Where a swipe up or down goes from here (its name), or '': there is nothing that way. */
export const treeSwipeTo = () =>
  S.myDay || desktopTreeOn() || !inFocus() || !shown().length ? '' : tx(open ? 'Focus' : 'Today')

/** The box that finishes a leaf, and the leaf itself (a tap shows what can be done with it), work in this tree too. */
const works = (e: Event) => !!(e.target as Element | null)?.closest('.row > .it')

/** Nothing can be moved or changed inside `.planSec` while Play Focus's own tree is on show. */
function bindViewOnlyGuard() {
  if (guardBound) return
  const planSec = document.querySelector<HTMLElement>('.planSec')
  if (!planSec) return
  guardBound = true
  const stop = (e: Event) => {
    if (!isViewOnly() || inHead(e)) return
    e.stopPropagation()
  }
  planSec.addEventListener('pointerdown', stop, true)
  planSec.addEventListener('mousedown', stop, true)
  planSec.addEventListener(
    'dragstart',
    e => {
      if (!isViewOnly() || inHead(e)) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'contextmenu',
    e => {
      if (!isViewOnly() || inHead(e)) return
      e.preventDefault()
      e.stopPropagation()
    },
    true,
  )
  planSec.addEventListener(
    'click',
    e => {
      if (!isViewOnly() || inHead(e)) return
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
      if (!isViewOnly() || inHead(e)) return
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
    syncSides()
    render()
  })
}

/** From where the plan is looked at: now in view, in whatever way it is shown. */
export function toNow() {
  if (S.myDay) return
  const v = planView()
  if (v === 'tree') toPlayWall()
  else if (v === 'timeline') toTimelineNow()
  else scrollPlan(0)
}
/** `dir`: the side it comes in from: 1 from below, -1 from above (phone swipe-down tree). */
export function setTree(on: boolean, dir: -1 | 1) {
  if (desktopTreeOn()) return
  if (on === open || (on && !treeSwipeTo())) return
  open = on
  if (on) syncSides()
  render()
  if (on) toNow()
  else scrollTo(0, 0)
  const planSec = document.querySelector<HTMLElement>('.planSec')
  for (const e of on ? [planSec] : [$('hero'), $('now')]) slideIn(e, dir, 40, 170, 'Y')
  syncBack()
}
addInside('play', { depth: () => (open ? 1 : 0), up: () => setTree(false, -1), name: () => tx('Focus') })

/** Called on every render: keeps Focus and today's plan in sync on phone and desktop. */
export function paintTree() {
  const desk = desktopTreeOn()
  if (S.myDay || !inFocus() || !shown().length || desk) open = false
  S.planUp = open || desk
  scaleState.viewOnly = isViewOnly()
  document.body.classList.toggle('treeOpen', open)
  document.body.classList.toggle('playDeskTree', desk)
  if (desk) keepRail()
  document.body.classList.toggle('myDay', S.myDay)
  const fit = inFocus() && !S.myDay && !open && fits(),
    was = document.body.classList.contains('focusFit')
  document.body.classList.toggle('focusFit', fit)
  syncMarks()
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
  peek.setAttribute('aria-label', open ? tx('Back to Focus') : tx('See today’s plan'))
}

let railSeen: ResizeObserver | null = null
/** Focus stays under the header. When it is higher than the window it stops where its end is seen, so nothing of it is out of reach. */
function keepRail() {
  if (railSeen) return
  const rail = $('focusRail'),
    fit = () => {
      const top = document.querySelector<HTMLElement>('.top')!.offsetHeight + 12
      rail.style.setProperty('--rail-top', Math.min(top, innerHeight - rail.offsetHeight) + 'px')
    }
  railSeen = new ResizeObserver(() => requestAnimationFrame(fit))
  railSeen.observe(rail)
  addEventListener('resize', fit)
  fit()
}
