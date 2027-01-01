// The four screens side by side: Edit, Play, Inventory, Stats. Play is home.
// Edit shows the plan as a tree or a list (one switch, spine/zoom.ts); Play has the sub-tabs Focus and List.
// A swipe on a phone, the tabs, Q and E, or a controller's shoulder buttons go one to the side.
import { treeStep } from '../../core/treeStep'
import { paintNotify } from '../now/notify'
import { readKey, writeKey } from '../../core/backend'
import { LIVE_DATE, hasPlan, isPlay, isViewingToday, viewDate } from '../../core/plan'
import { S, isListTab, type EditTab, type PlayTab, type Screen } from '../../core/state'
import { $ } from '../../core/util'
import { slideIn } from '../../fx/slide'
import { SETTLE, SPEED, endSlide, slidePage } from '../../fx/move'
import { calmDots } from '../../fx/dots'
import { syncBack } from '../backGesture'
import { countTab } from '../onboarding/tips'
import { isTreeOpen, paintTree, setTree, treeSwipeTo } from '../now/todayTree'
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
import { goToToday } from '../spine/scale'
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
    S.set.onboarded
  ) {
    writeKey(KB_HINT_KEY, '1')
    root.classList.add('kbHint')
    showNote(tx('Tip: press Q / E or use a controller to switch tabs'))
    setTimeout(() => root.classList.remove('kbHint'), 5500)
  }
}

export const SCREENS: readonly Screen[] = ['edit', 'play', 'inventory', 'stats', 'settings']
export interface ViewStop {
  scr: Screen
  sub?: EditTab | PlayTab
}
/** Ordered 7-view sequence stepped through by Q/E, L1/R1, and swipe. */
export const VIEWS: readonly ViewStop[] = [
  { scr: 'edit', sub: 'tree' },
  { scr: 'edit', sub: 'list' },
  { scr: 'play', sub: 'focus' },
  { scr: 'play', sub: 'list' },
  { scr: 'inventory' },
  { scr: 'stats' },
  { scr: 'settings' },
]
const NAMES: Record<Screen, string> = {
  edit: 'Edit',
  play: 'Play',
  inventory: 'History',
  stats: 'Stats',
  settings: 'Settings',
}
const slab = () => [$('hero'), document.querySelector<HTMLElement>('main')!]
const at = () => Math.max(0, SCREENS.indexOf(S.screen || 'play'))
const viewAt = () => {
  const scr = S.screen || 'play'
  if (scr === 'edit') return S.editTab === 'list' ? 1 : 0
  if (scr === 'play') return S.playTab === 'list' ? 3 : 2
  if (scr === 'inventory') return 4
  if (scr === 'stats') return 5
  return 6
}
const viewLabel = (v: ViewStop) => {
  const base = tx(NAMES[v.scr])
  return v.sub === 'list' ? base + ' · ' + tx('List') : base
}
/** How far the list was scrolled, to come back to the same place. */
/** where each page was left: it is there again when you come back to it */
const places = new Map<string, number>()
const page = () =>
  (S.screen || 'play') + '/' + (S.screen === 'edit' ? S.editTab : S.screen === 'play' ? S.playTab : '')
const leave = () => void places.set(page(), scrollY)
const comeBack = () => scrollTo(0, places.get(page()) ?? 0)

function paintSubTabs(scr: Screen) {
  const bar = document.getElementById('subBar')
  const tabs = document.getElementById('subTabs')
  if (!bar || !tabs) return
  // Edit has its own switch, with the ways to show the plan (spine/zoom.ts)
  if (scr !== 'play' || S.preview) {
    bar.hidden = true
    return
  }
  bar.hidden = false
  const defs: [string, string][] = [
    ['focus', tx('Focus')],
    ['list', tx('List')],
  ]
  const activeSub = S.playTab
  const key = defs.map(d => d.join('=')).join('|')
  if (tabs.dataset.key !== key) {
    tabs.dataset.key = key
    tabs.innerHTML =
      defs
        .map(([id, label]) => '<button type="button" role="tab" data-sub="' + id + '">' + label + '</button>')
        .join('') + '<i class="subInk" aria-hidden="true"></i>'
    tabs.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach(btn => {
      btn.onclick = () => setPlayTab(btn.dataset.sub as PlayTab)
    })
  }
  let activeIdx = 0
  tabs.querySelectorAll<HTMLButtonElement>('[data-sub]').forEach((btn, i) => {
    const on = btn.dataset.sub === activeSub
    if (on) activeIdx = i
    btn.setAttribute('aria-selected', String(on))
    btn.tabIndex = on ? 0 : -1
  })
  tabs.style.setProperty('--sub', String(activeIdx))
}

/** Dismiss any non-onboarding bottom sheet when navigating between tabs or views. */
const dismissSheet = () => {
  if (!box.classList.contains('obBox')) closeSheet()
}

/** Switch sub-tab inside Edit (Tree or List). */
export function setEditTab(tab: EditTab) {
  if (S.screen === 'edit' && S.editTab === tab) return
  const dir: -1 | 1 = S.screen === 'edit' ? (tab === 'list' ? 1 : -1) : -1
  leave()
  closePopover(false)
  dismissSheet()
  S.screen = 'edit'
  S.editTab = tab
  render()
  comeBack()
  slideIn(tab === 'list' ? $('plist') : document.querySelector<HTMLElement>('.planSec'), dir)
  syncBack()
}

/** Switch sub-tab inside Play (Focus or List). */
export function setPlayTab(tab: PlayTab) {
  if (S.screen === 'play' && S.playTab === tab) return
  const prevIdx = viewAt()
  leave()
  closePopover(false)
  dismissSheet()
  if (S.drafting) exitDraft()
  if (!isViewingToday()) goToToday()
  S.screen = 'play'
  S.playTab = tab
  const dir: -1 | 1 = viewAt() >= prevIdx ? 1 : -1
  render()
  comeBack()
  slideIn(tab === 'list' ? $('plist') : $('now'), dir)
  syncBack()
}

/** Open the List sub-tab of the current mode (Edit → List if in Edit, else Play → List). */
export function openListSubTab() {
  if (S.screen === 'edit') setEditTab('list')
  else setPlayTab('list')
}

/** Show what belongs to the screen (called on every render). */
export function paintScreen() {
  paintNotify()
  const scr = S.screen || 'play',
    sub = scr === 'edit' ? S.editTab : scr === 'play' ? S.playTab : '',
    listOn = !S.preview && isListTab(),
    b = document.body
  if (b.dataset.scr !== scr) b.dataset.scr = scr
  if (b.dataset.sub !== sub) b.dataset.sub = sub
  b.classList.toggle('play', S.preview || (isPlay() && scr === 'play'))
  b.classList.toggle('listView', listOn)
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
  paintSubTabs(scr)
  paintTree()
  if (scr === 'inventory' && !S.preview) showInventory()
  else hideInventory()
  if (scr === 'stats' && !S.preview) showStats()
  else hideStats()
  if (scr === 'settings' && !S.preview) showSettings()
  else hideSettings()
}
const ink = (n: number) => $('scrTabs').style.setProperty('--tab', String(n))

/** What is in the screen, once its frame has been seen. */
function fill() {
  const y = scrollY
  render()
  if (Math.abs(scrollY - y) < 2) comeBack()
}
const afterPaint = (fn: () => void) => requestAnimationFrame(() => setTimeout(fn))

function swap(to: Screen) {
  calmDots(500)
  const prevIdx = at()
  leave()
  closePopover(false)
  dismissSheet()
  S.screen = to
  const nextIdx = at()
  const dir: -1 | 0 | 1 = nextIdx > prevIdx ? 1 : nextIdx < prevIdx ? -1 : 0
  if (to === 'play') {
    if (S.drafting) exitDraft()
    if (!isViewingToday()) goToToday()
  }
  const soon = to === 'inventory' || to === 'stats' || (to === 'edit' && S.editTab === 'tree')
  if (soon) drawFrame()
  else render()
  comeBack()
  if (soon) afterPaint(() => S.screen === to && fill())
  const target =
    to === 'inventory'
      ? document.getElementById('inventory')
      : to === 'stats'
        ? document.getElementById('stats')
        : to === 'settings'
          ? document.getElementById('settingsScreen')
          : isListTab()
            ? $('plist')
            : to === 'play'
              ? $('now')
              : document.querySelector<HTMLElement>('.planSec')
  slideIn(target, dir)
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
  // wherever a finger had pulled the page to: the next screen is there at once, complete (spine/still.ts fades it in)
  slab().forEach(e => (e.style.transform = ''))
  ghost(null)
  swap(to)
}
/** Jump directly to one of the 6 ordered views (Edit Tree/List, Play Focus/List, Inventory, Stats). */
export function setView(v: ViewStop) {
  if (S.preview) return
  if (v.scr === 'play' && S.drafting && !todayHasPlan() && hasPlan()) return openPlayPick()
  slab().forEach(e => (e.style.transform = ''))
  ghost(null)
  if (v.scr === 'edit' && v.sub) return setEditTab(v.sub as EditTab)
  if (v.scr === 'play' && v.sub) return setPlayTab(v.sub as PlayTab)
  setScreen(v.scr)
}
/** Step one view to the left (-1) or right (1) across Edit Tree, Edit List, Play Focus, Play List, Inventory, Stats. */
export function stepScreen(dir: -1 | 1) {
  const to = VIEWS[viewAt() + dir]
  if (to) setView(to)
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
      to = VIEWS[viewAt() + dir],
      late = seen.filter(s => then - s.t < 120),
      from = late[0],
      far = goesOn(dx, from ? (x0 + dx - from.x) / Math.max(16, then - from.t) : 0)
    if (commit && far && (depth() ? dir < 0 : to)) {
      if (!depth()) {
        const last = from ? (x0 + dx - from.x) / Math.max(16, then - from.t) : 0
        return slidePage(() => setView(to), dx, dir, last)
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
        to = deep ? undefined : VIEWS[viewAt() + (dx < 0 ? 1 : -1)],
        back = deep && dx > 0
      if (!to && !back) dx *= 0.2 // nothing there: it gives a little and comes back
      if (S.RM) return
      slab().forEach(el => (el.style.transform = `translateX(${Math.round(dx)}px)`))
      ghost(back ? upName() : to ? viewLabel(to) : null, dx)
      ink(at() - (to && to.scr !== S.screen ? dx / innerWidth : 0))
    },
    { passive: false },
  )
  document.addEventListener('touchend', e => end(true, e.timeStamp))
  document.addEventListener('touchcancel', () => end(false))
}

export function initScreens() {
  // Play is home
  S.screen = 'play'
  S.editTab = 'tree'
  S.playTab = 'focus'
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
