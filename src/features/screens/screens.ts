// The five screens side by side: Edit, Play, History, Stats, Settings. Play is home.
// Play and Edit show the plan as a timeline, a list or a tree: one switch, one choice, remembered (setPlanView).
// A swipe on a phone, the tabs, Q and E, or a controller's shoulder buttons go one to the side.
import { treeStep } from '../../core/treeStep'
import { paintNotify } from '../now/notify'
import { readKey, writeKey } from '../../core/backend'
import { LIVE_DATE, hasPlan, isPlay, isViewingToday, viewDate } from '../../core/plan'
import {
  PLAN_VIEWS,
  S,
  isListTab,
  isTimeline,
  noTree,
  planView,
  type PlanView,
  type Screen,
} from '../../core/state'
import { saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { slideIn } from '../../fx/slide'
import { SETTLE, SPEED, endSlide, slidePage } from '../../fx/move'
import { calmDots } from '../../fx/dots'
import { syncBack } from '../backGesture'
import { countTab } from '../onboarding/tips'
import { isTreeOpen, paintTree, setTree, toNow, treeSwipeTo } from '../now/todayTree'
import { hideInventory, showInventory } from '../inventory/inventory'
import { depth, goUp, upName } from '../levels'
import { drawFrame, render } from '../render'
import { tx } from '../settings/lang'
import { closePopover } from '../sheets/popover'
import { box, closeSheet } from '../sheets/sheet'
import { hideStats, showStats } from '../stats/lazy'
import { hideSettings, showSettings } from '../settings/settings'
import { isOverlayOpen, wheelPush } from '../spine/dayNav'
import { asElement } from '../spine/dom'
import { exitDraft, openPlayPick, todayHasPlan } from '../spine/draft'
import { draws, isKept } from '../timeline/live'
import { closePick } from '../timeline/pick'
import { jumpTo, keepWall } from '../spine/wall'
import { morph } from '../timeline/morph'
import { hasPastHistory } from '../now/beginDay'
import { isMyDay } from '../myday/state'
import { planPane, planY, scrollPlan } from '../spine/pane'
import { goToToday } from '../spine/scale'
import { bindZoomSw } from '../spine/zoom'
import { showNote } from '../spine/rowfx'

const KB_HINT_KEY = 'dp-kb-hint-seen'
let kbTimer = 0
function bindInputHints() {
  const root = document.documentElement
  const showKb = () => {
    root.classList.add('kb')
    clearTimeout(kbTimer)
    kbTimer = window.setTimeout(() => root.classList.remove('kb'), 4500)
  }
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (
      e.key === 'Tab' ||
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'q' ||
      e.key === 'Q' ||
      e.key === 'e' ||
      e.key === 'E'
    ) {
      showKb()
    }
  })
  document.addEventListener(
    'pointerdown',
    () => {
      root.classList.remove('kb', 'kbHint')
      clearTimeout(kbTimer)
    },
    { passive: true },
  )
  // Show Q/E hint once for new desktop users, then stay quiet unless keyboard or controller is active.
  if (
    typeof matchMedia === 'function' &&
    matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').matches &&
    readKey(KB_HINT_KEY) !== '1' &&
    hasPastHistory() &&
    S.set.onboarded
  ) {
    writeKey(KB_HINT_KEY, '1')
    root.classList.add('kbHint')
    showNote(tx('Tip: press Q / E or use a controller to switch tabs'))
    setTimeout(() => root.classList.remove('kbHint'), 5500)
  }
}

export const SCREENS: readonly Screen[] = ['edit', 'play', 'inventory', 'stats', 'settings']
const NAMES: Record<Screen, string> = {
  edit: 'Edit',
  play: 'Play',
  inventory: 'History',
  stats: 'Stats',
  settings: 'Settings',
}
const slab = () => [$('hero'), document.querySelector<HTMLElement>('main')!]
const at = () => Math.max(0, SCREENS.indexOf(S.screen || 'play'))
/** How far the list was scrolled, to come back to the same place. */
/** where each page was left: it is there again when you come back to it */
const places = new Map<string, number>()
const page = () => (S.screen || 'play') + '/' + (S.screen === 'edit' || S.planUp ? planView() : '')
const leave = () => void places.set(page(), planY())
const comeBack = () => {
  const y = places.get(page())
  if (y === undefined && (isTimeline() || planPane())) toNow()
  else scrollPlan(y ?? 0)
}

const VIEW_NAMES: Record<PlanView, string> = { tree: 'Tree', timeline: 'Timeline', list: 'List' }
/** Timeline, List or Tree: the head of the plan, in Edit and in Play. */
function paintViews() {
  const at = planView(),
    el = $('viewSw'),
    key = PLAN_VIEWS.map(v => tx(VIEW_NAMES[v])).join()
  if (el.dataset.key !== key) {
    el.dataset.key = key
    el.setAttribute('aria-label', tx('How the plan is shown'))
    el.innerHTML =
      PLAN_VIEWS.map(
        v => '<button type="button" data-view="' + v + '">' + esc(tx(VIEW_NAMES[v])) + '</button>',
      ).join('') + '<i aria-hidden="true"></i>'
    el.querySelectorAll<HTMLButtonElement>('button').forEach(
      b => (b.onclick = () => setPlanView(b.dataset.view as PlanView)),
    )
  }
  el.style.setProperty('--sub', String(PLAN_VIEWS.indexOf(at)))
  el.querySelectorAll<HTMLButtonElement>('button').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.view === at)),
  )
  bindZoomSw()
}

/** Dismiss any non-onboarding bottom sheet when navigating between tabs or views. */
const dismissSheet = () => {
  if (!box.classList.contains('obBox')) closeSheet()
}

const planEl = () =>
  isListTab() ? $('plist') : isTimeline() ? $('tline') : document.querySelector<HTMLElement>('.planSec')

/** Another view changes only what is under the switch: the page stays where it is, also when what comes is shorter. */
function stay(change: () => void) {
  const y = scrollY,
    sec = document.querySelector<HTMLElement>('.planSec')!,
    back = () => {
      if (Math.abs(scrollY - y) > 0.5) jumpTo(y)
    }
  sec.style.minHeight = ''
  const top = sec.getBoundingClientRect().top + y
  if (y > 0) sec.style.minHeight = Math.ceil(y + innerHeight - top) + 'px'
  held = true
  keepWall()
  change()
  back()
  requestAnimationFrame(back)
}
/** The plan is held as high as the window for as long as its view was only just changed. */
let held = false
function letGo() {
  if (held) document.querySelector<HTMLElement>('.planSec')!.style.minHeight = ''
  held = false
}

/** Shows the plan in another way, in Play and in Edit, and remembers it. */
export function setPlanView(v: PlanView) {
  const was = planView()
  // on a phone the plan is one step below Focus
  const below = S.screen === 'play' && !S.planUp
  if (v === was && !below) return
  leave()
  closePick()
  closePopover(false)
  dismissSheet()
  S.set.planView = v
  saveSet()
  if (below) return setTree(true, 1)
  // Timeline and List have the same rows: one turns into the other, in the same place
  if (was !== 'tree' && v !== 'tree') {
    stay(() => morph(render))
    return syncBack()
  }
  stay(render)
  slideIn(planEl(), PLAN_VIEWS.indexOf(v) > PLAN_VIEWS.indexOf(was) ? 1 : -1)
  syncBack()
}

/** Show what belongs to the screen (called on every render). */
export function paintScreen() {
  paintNotify()
  const scr = S.screen || 'play',
    b = document.body
  if (b.dataset.scr !== scr) b.dataset.scr = scr
  S.myDay = isMyDay()
  paintTree()
  const listOn = !S.preview && isListTab()
  b.classList.toggle('play', S.preview || (isPlay() && scr === 'play'))
  b.classList.toggle('noTree', !S.preview && noTree())
  $('plist').hidden = !listOn
  document.querySelectorAll<HTMLElement>('#scrTabs [data-s]').forEach(t => {
    const on = t.dataset.s === scr
    t.setAttribute('aria-selected', String(on))
    t.tabIndex = on ? 0 : -1
    const name = tx(NAMES[t.dataset.s as Screen])
    const word = t.querySelector('span')!
    if (word.textContent !== name) word.textContent = name
  })
  $('scrTabs').setAttribute('aria-label', tx('Edit, Play, History, Stats, Settings'))
  ink(at())
  paintViews()
  if (scr === 'inventory' && !S.preview) showInventory()
  else hideInventory()
  if (scr === 'stats' && !S.preview) showStats()
  else hideStats()
  if (scr === 'settings' && !S.preview) showSettings()
  else hideSettings()
}
const ink = (n: number) => $('scrTabs').style.setProperty('--tab', String(n))

/** A page of its own that was never left further down, opened from the top of another one: it stands right already. */
const standsRight = () => !fromDown && !places.get(page()) && S.screen !== 'edit' && S.screen !== 'play'
let editSeen = false
/** The screen before this one was scrolled down. */
let fromDown = false

/** What is in the screen, once its frame has been seen. */
function fill(whole: boolean) {
  // asking where it stands makes the browser lay out the whole page one more time
  if (standsRight()) return render()
  if (whole) {
    const before = draws
    render()
    // something was done meanwhile, so now is at another place
    if (draws !== before) comeBack()
    return
  }
  const y = scrollY
  render()
  if (Math.abs(scrollY - y) < 2) comeBack()
}
const afterPaint = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn))

function swap(to: Screen) {
  letGo()
  closePick()
  calmDots(500)
  leave()
  fromDown = scrollY > 0
  closePopover(false)
  dismissSheet()
  S.screen = to
  if (to === 'play') {
    if (S.drafting) exitDraft()
    if (!isViewingToday()) goToToday()
  }
  // rows are quick, but not the very first time; those that were kept are in the first picture already
  const soon =
      to === 'inventory' ||
      to === 'stats' ||
      (to === 'edit' && (planView() === 'tree' || !editSeen || isKept())),
    whole = soon && drawFrame()
  if (to === 'edit') editSeen = true
  if (!soon) render()
  // without its rows there is nothing to come back to yet (fill)
  if ((whole || to !== 'edit') && !standsRight()) comeBack()
  if (soon) afterPaint(() => S.screen === to && fill(whole))
  syncBack()
}

/** Go to a screen. `from`: how far the page is already pulled (px), after a swipe. */
export function setScreen(to: Screen, from = 0) {
  if (S.preview) return
  if (S.screen === to) {
    // the tab you are on: back to its start, out of whatever is open in it
    if (!from) while (depth() > 0 && goUp());
    if (!from) scrollTo({ top: 0, behavior: S.RM ? 'auto' : 'smooth' })
    return
  }
  // a plan without a date can't be played: pick what to play, unless today has its own
  if (to === 'play' && S.drafting && !todayHasPlan() && hasPlan()) return openPlayPick()
  // wherever a finger had pulled the page to: the next screen is there at once, complete
  slab().forEach(e => (e.style.transform = ''))
  ghost(null)
  const dir = SCREENS.indexOf(to) > at() ? 1 : -1
  swap(to)
  // the whole page comes from the side of its tab, as one piece (after a swipe it follows the finger: slidePage)
  const far = Math.min(160, Math.round(innerWidth * 0.25))
  for (const e of slab()) slideIn(e, dir, far, SPEED.move)
}
/** The screen to the left (-1) or right (1). */
export function stepScreen(dir: -1 | 1) {
  const to = SCREENS[at() + dir]
  if (to) setScreen(to)
}

/** The neighbour's name, waiting at the side while the finger pulls. */
function ghost(name: string | null, dx = 0, dy = 0) {
  let g = document.getElementById('scrGhost')
  if (name === null) return g?.remove()
  if (!g) {
    g = document.createElement('div')
    g.id = 'scrGhost'
    g.setAttribute('aria-hidden', 'true')
    document.body.append(g)
  }
  g.textContent = name
  // up and down it stands in the strip that opens at the edge
  g.classList.toggle('v', !!dy)
  g.style.setProperty('--gap', Math.abs(dy) + 'px')
  g.classList.toggle('low', dy < 0)
  g.style.transform = dy ? '' : `translateX(${dx + (dx < 0 ? innerWidth : -innerWidth)}px)`
}

/**
 * A sideways finger changes the page wherever it starts, tasks included. Only what is itself moved sideways keeps it:
 * sliders, a grip (on a tablet), what lies over the page, and rows that scroll sideways (below).
 */
const OWN =
  'input[type="range"], .ringbox, .sheet, .tpop, .pop, .bub, [data-noswipe], html:not(.phone) .h, html:not(.phone) .rsz'
function ownsSwipe(target: EventTarget | null) {
  const el = asElement(target)
  if (!el) return true
  if (el.closest(OWN)) return true
  // a field somebody is typing in keeps its finger: it moves the cursor
  if (el.closest('input, textarea, [contenteditable]') === document.activeElement) return true
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
    if (e.scrollWidth <= e.clientWidth + 2) continue
    const o = getComputedStyle(e).overflowX
    if (o === 'auto' || o === 'scroll') return true
  }
  return false
}
/** Android's own back gesture starts this close to the edge of the screen. */
const EDGE = 24

/** Pulled far enough to go there: the same sideways, down into today's tree and back up. */
const FAR = 0.28
const farEnough = (px: number, ms: number) => {
  const d = Math.abs(px)
  return d > Math.min(innerWidth, 480) * FAR || (d / Math.max(1, ms) > 0.45 && d > 36)
}
/** A sideways swipe counts when it was pulled a third of the way, or let go while still moving: a short quick flick. */
const FLICK = 0.3
const flung = (dx: number, speed: number) =>
  Math.sign(speed) === Math.sign(dx) && Math.abs(speed) > FLICK && Math.abs(dx) > 20
const goesOn = (dx: number, speed: number) =>
  flung(dx, speed) ||
  // pulled far, and not on its way back
  (Math.abs(dx) > Math.min(innerWidth, 480) * 0.33 && !flung(dx, -speed))
const pullTo = (dx: number, dy = 0) =>
  slab().forEach(
    el => (el.style.transform = dx || dy ? `translate(${Math.round(dx)}px, ${Math.round(dy)}px)` : ''),
  )
const springBack = () => {
  slab().forEach(e => {
    const was = e.style.transform
    e.style.transform = ''
    if (!S.RM && was)
      e.animate([{ transform: was }, { transform: 'none' }], { duration: SPEED.move, easing: SETTLE })
  })
  ghost(null)
}

const atTop = () => scrollY <= 2
const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 2
/** Can the part of the page under this finger still move that way? */
function roomFor(target: EventTarget | null, dy: number) {
  for (let e = asElement(target); e && e !== document.body; e = e.parentElement) {
    if (e.scrollHeight <= e.clientHeight + 1) continue
    const o = getComputedStyle(e).overflowY
    if (o !== 'auto' && o !== 'scroll') continue
    if (dy < 0 ? e.scrollTop + e.clientHeight < e.scrollHeight - 1 : e.scrollTop > 0) return true
  }
  return false
}
const canPullV = (dy: number, target: EventTarget | null) =>
  !!treeSwipeTo() &&
  !!treeStep(isTreeOpen(), dy, { top: atTop(), bottom: atBottom() }) &&
  !roomFor(target, dy)
/** Focus on a phone is one screen: nothing in it follows a finger up or down, not even for a moment. */
const stopped = (target: EventTarget | null, dy: number) =>
  document.body.classList.contains('focusFit') && !isOverlayOpen() && !roomFor(target, dy)
function goV(dy: number) {
  pullTo(0)
  ghost(null)
  setTree(!isTreeOpen(), dy < 0 ? 1 : -1)
}

/** Things that use an upright finger themselves. */
const OWN_V = '.ringbox, .sheet, .tpop, .pop, input, textarea, select, .h, .rsz'
/** The same with the wheel or a trackpad: the page gives while it is pushed, and goes once it is far enough. */
function bindWheel() {
  let sum = 0,
    back = 0,
    push: Parameters<typeof wheelPush>[0] = { at: 0, edge: null },
    rest = 0
  addEventListener(
    'wheel',
    e => {
      if (e.ctrlKey || e.metaKey || !treeSwipeTo() || isOverlayOpen()) return
      if (Math.abs(e.deltaY) < 1 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      const now = Date.now(),
        dy = -e.deltaY,
        edge = canPullV(dy, e.target) ? (dy > 0 ? 'up' : 'down') : null
      push = wheelPush(push, now, edge)
      if (now < rest) return void (rest = Math.max(rest, now + 160)) // the glide of the push that got here
      // down into the tree, up out of it
      if (!edge || push.edge !== edge) return
      if (Math.sign(sum) !== Math.sign(dy)) sum = 0
      sum += Math.sign(dy) * Math.min(46, Math.abs(dy))
      clearTimeout(back)
      if (Math.abs(sum) > Math.min(innerWidth, 480) * FAR) {
        rest = now + 400
        sum = 0
        return goV(dy)
      }
      if (!S.RM) pullTo(0, sum * 0.5)
      back = window.setTimeout(() => {
        sum = 0
        springBack()
        pullTo(0)
      }, 220)
    },
    { passive: true },
  )
}

function bindSwipe() {
  let x0 = 0,
    y0 = 0,
    t0 = 0,
    dx = 0,
    dy = 0,
    side = false,
    up = false,
    upright = false,
    // where the finger was a moment ago: how fast it is when it lets go
    seen: { x: number; t: number }[] = [],
    axis: '' | 'h' | 'v' | 'off' = 'off'
  /** `then`: when the finger did it, not when the page got to it: a busy phone is late with both */
  const end = (commit: boolean, then = performance.now()) => {
    if (axis === 'v') {
      axis = 'off'
      if (commit && farEnough(dy, then - t0)) return goV(dy)
      springBack()
      return pullTo(0)
    }
    if (axis !== 'h') return
    axis = 'off'
    const dir = dx < 0 ? 1 : -1,
      to = SCREENS[at() + dir],
      late = seen.filter(s => then - s.t < 120),
      from = late[0],
      far = goesOn(dx, from ? (x0 + dx - from.x) / Math.max(16, then - from.t) : 0)
    if (commit && far && (depth() ? dir < 0 : to)) {
      if (!depth()) {
        const last = from ? (x0 + dx - from.x) / Math.max(16, then - from.t) : 0
        return slidePage(() => setScreen(to, dx), dx, dir, last)
      }
      slab().forEach(e => (e.style.transform = ''))
      ghost(null)
      goUp()
      return syncBack()
    }
    springBack()
    ink(at())
  }
  document.addEventListener(
    'touchstart',
    e => {
      endSlide()
      if (axis === 'h' || axis === 'v') end(false)
      const t = e.touches[0]
      const free = e.touches.length === 1 && !S.dragging && !S.preview && !isOverlayOpen()
      side = free && t.clientX >= EDGE && t.clientX <= innerWidth - EDGE && !ownsSwipe(e.target)
      upright = free && !!treeSwipeTo() && !asElement(e.target)?.closest(OWN_V)
      axis = side || upright ? '' : 'off'
      x0 = t.clientX
      y0 = t.clientY
      t0 = e.timeStamp
      seen = [{ x: x0, t: t0 }]
      dx = dy = 0
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      const t = e.touches[0]
      // before the phone scrolls, bounces or reloads the page
      if (
        e.touches.length === 1 &&
        e.cancelable &&
        Math.abs(t.clientY - y0) > Math.abs(t.clientX - x0) &&
        stopped(e.target, t.clientY - y0)
      )
        e.preventDefault()
      if (axis === 'off') return
      if (e.touches.length !== 1 || S.dragging) return end(false)
      dx = t.clientX - x0
      dy = t.clientY - y0
      if (!axis) {
        const ax = Math.abs(dx),
          ay = Math.abs(dy)
        if (upright && ay >= 4 && ay > ax * 1.4 && canPullV(dy, e.target)) {
          // taken at once, before the phone starts its own scroll or reload
          if (e.cancelable) e.preventDefault()
          if (ay < 10) return
          axis = 'v'
        } else if (Math.max(ax, ay) < 10) return
        // a thumb swings: a little up or down on the way is still sideways
        else if (!side || ax < ay * 1.15) return void (axis = 'off')
        else axis = 'h'
        up = dy > 0
      }
      if (e.cancelable) e.preventDefault()
      seen = [...seen.slice(-7), { x: t.clientX, t: e.timeStamp }]
      if (axis === 'v') {
        // back past where it began: nothing is pulled
        if (dy > 0 !== up) dy = 0
        if (S.RM) return
        pullTo(0, dy)
        return ghost(dy ? treeSwipeTo() : null, 0, dy)
      }
      // inside a section there is only the way back up, not the tab beside it
      const deep = depth() > 0,
        to = deep ? undefined : SCREENS[at() + (dx < 0 ? 1 : -1)],
        back = deep && dx > 0
      if (!to && !back) dx *= 0.2 // nothing there: it gives a little and comes back
      if (S.RM) return
      slab().forEach(el => (el.style.transform = `translateX(${Math.round(dx)}px)`))
      ghost(back ? upName() : to ? tx(NAMES[to]) : null, dx)
      ink(at() - (to ? dx / innerWidth : 0))
    },
    { passive: false },
  )
  document.addEventListener('touchend', e => end(true, e.timeStamp))
  document.addEventListener('touchcancel', () => end(false))
}

export function initScreens() {
  // Play is home
  S.screen = 'play'
  document.querySelectorAll<HTMLElement>('#scrTabs [data-s]').forEach(t => {
    t.onclick = () => {
      countTab()
      setScreen(t.dataset.s as Screen)
    }
  })
  // an empty screen offers the one thing that fills it (fx/empty.ts)
  document.addEventListener('click', e => {
    if ((e.target as Element).closest?.('[data-today]')) setScreen('play')
  })
  $('scrTabs').addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    stepScreen(e.key === 'ArrowLeft' ? -1 : 1)
    document.querySelector<HTMLElement>('#scrTabs [aria-selected=true]')?.focus()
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
  bindWheel()
  bindInputHints()
}
/** A day other than today is being opened: Play is today only, and Inventory/Stats have no plan day of their own. */
export function screenForDay(date: string) {
  if (date !== LIVE_DATE && date !== viewDate()) S.screen = 'edit'
}
