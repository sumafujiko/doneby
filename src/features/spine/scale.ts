// The spine to scale (Overview by default, plus true-to-time 1 hour and 24 hours):
// - Overview (`fit`, default): scales the user's ACTUAL planned span (from NOW / first active task through
//   finish/bedtime, hiding unnecessary empty hours) to fit comfortably on screen while keeping every leaf readable.
// - 1 hour (`hour`): true to time (96px/hr) with quiet hours before and after.
// - 24 hours (`day`): full 24h day fitted to the screen height.
// Also anchors NOW (`#nowRoot`) at the top of the viewport by default (with gentle scroll-up into earlier hours)
// and paints the continuous real-hour daylight/sunset/night `#skyWash` overlay driven by `core/sun.ts`.
import { D, bedOf, cur, dur, isPlay, project } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { cityById, skyGradientStops } from '../../core/sun'
import { hm } from '../../core/time'
import { computeOverviewLayout } from '../../core/timeline'
import { $ } from '../../core/util'
import { render } from '../render'
import { type Lens, lensPx, pieces } from '../../core/lens'
import { ADD_EARLIER, openAdd, setAddAt } from '../sheets/add'

/** px per minute on the plan (96px an hour), inside a zoom lens (192px an hour), and in the quieter hours */
export const PPM = 1.6,
  LENS_PPM = 3.2,
  EDGE_PPM = 0.4

/** The clock time drawn at this page y (to scale), or null off the timeline. */
export const timeAt = (yPage: number) => tIn(page, yPage)

/**
 * Three ways to see the day (Settings.zoom), the same in edit and play mode:
 * fit (the default): the overview, everything fitted in; hour: true to time (96px an hour);
 * day: 24 hours fitted to the screen's height.
 */
export const LEVELS = ['fit', 'hour', 'day'] as const
export type Level = (typeof LEVELS)[number]
export const level = (): Level => S.set.zoom || 'fit'
export const scaled = () => level() !== 'fit'

interface Seg {
  t0: number
  t1: number
  y0: number
  y1: number
}

const HOUR = 36e5

/** The zoom lens: null = the plan to scale. Not saved; it is a way of looking, not part of the plan. */
let lens: Lens | null = null
/** every stretch drawn, in page coordinates, so a time can be found from a y and back */
let page: Seg[] = []

const yIn = (segs: Seg[], t: number) => {
  const s = segs.find(g => t >= g.t0 && t <= g.t1)
  return s ? s.y0 + ((t - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0) : null
}
const tIn = (segs: Seg[], y: number) => {
  const s = segs.find(g => y >= g.y0 && y <= g.y1)
  return s ? s.t0 + ((y - s.y0) / Math.max(1, s.y1 - s.y0)) * (s.t1 - s.t0) : null
}

function ticks(segs: Seg[], from: number, to: number) {
  let h = '',
    lastY = -999
  for (let t = Math.ceil(from / HOUR) * HOUR; t <= to; t += HOUR) {
    const y = yIn(segs, t)
    if (y !== null && y - lastY >= 20) {
      h += '<i style="top:' + Math.round(y) + 'px"><b>' + hm(t) + '</b></i>'
      lastY = y
    }
  }
  return h
}

/** An empty stretch of the day (before the plan or after it), drawn smaller, that adds a task where tapped. */
function edge(id: string, t0: number, t1: number, before: boolean, ppm: number, extra = ''): Seg[] {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('div')
    el.id = id
    el.className = 'dayEdge'
    el.setAttribute('role', 'button')
    el.tabIndex = 0
    const list = $('list')
    if (before) list.before(el)
    else list.after(el)
  }
  if (t1 <= t0 || ppm <= 0) {
    el.style.height = '0px'
    el.hidden = true
    el.innerHTML = ''
    return []
  }
  let y = 0
  const segs: Seg[] = pieces(t0, t1, lens, lens ? LENS_PPM : ppm, ppm).map(p => {
    const h = ((p.t1 - p.t0) / 6e4) * p.ppm,
      s = { t0: p.t0, t1: p.t1, y0: y, y1: y + h }
    y += h
    return s
  })
  const h = Math.round(y)
  el.style.height = h + 'px'
  el.hidden = h < 8
  el.setAttribute('aria-label', before ? 'Add a task earlier in the day' : 'Add a task later in the day')
  el.innerHTML =
    extra +
    '<span class="hrs">' +
    ticks(segs, t0, t1) +
    '</span><span class="tapAdd" aria-hidden="true">+ add</span>'
  // snap to the quarter hour
  const at = (yy: number) => Math.round((tIn(segs, yy) ?? t0) / 9e5) * 9e5
  el.onpointermove = e => {
    const r = el!.getBoundingClientRect(),
      yy = e.clientY - r.top
    const tag = el!.querySelector<HTMLElement>('.tapAdd')!
    tag.style.top = Math.round(yy) + 'px'
    tag.textContent = '+ add at ' + hm(at(yy))
  }
  el.onclick = e => {
    const r = el!.getBoundingClientRect()
    if (before) {
      setAddAt(at(e.clientY - r.top))
      openAdd(ADD_EARLIER)
    } else openAdd()
  }
  el.onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (before) openAdd(ADD_EARLIER)
      else openAdd()
    }
  }
  return segs
}

/** Lay the rows out for the active timeline view (Overview by default, 1 hour, or 24 hours), after every render. */
export function applyScale() {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  // nothing planned yet: no ruler, sky wash, or empty hours — just the way to add the first task
  const on = !S.preview && !!list.querySelector(':scope > .row[data-id]')
  const lv = level()
  const fit = lv === 'fit'
  const day = lv === 'day'
  document.body.classList.toggle('scaled', on)
  document.body.classList.toggle('lensed', on && !!lens)
  document.body.classList.toggle('zoomFit', on && fit)
  document.body.classList.toggle('zoomDay', on && day)
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')]
  let hrs = document.getElementById('hours')
  if (!on) {
    rows.forEach(r => {
      r.style.minHeight = ''
      r.style.removeProperty('--dh')
    })
    hrs?.remove()
    document.querySelectorAll('.dayEdge, #zoomBar, .lensBar, #skyWash').forEach(e => e.remove())
    page = []
    if (!S.preview) markPast(rows)
    chip()
    requestAnimationFrame(wallAt)
    return
  }
  document.getElementById('zoomBar')?.remove()
  // where every leaf is on screen before the change, to slide them to their new places (zoom animation)
  const was = flip ? new Map(rows.map(r => [r.dataset.id!, r.getBoundingClientRect().top])) : null
  const d = D(),
    p = project(),
    byId = new Map(d.items.map(i => [i.id, i])),
    planned = rows.filter(r => p.map[r.dataset.id!] !== undefined),
    now = Date.now(),
    fold = markPast(rows)
  const timed = planned.filter(r => !r.classList.contains('pastFold')),
    span = (i: number) => {
      const it = byId.get(timed[i].dataset.id!)!,
        s0 = p.map[it.id],
        t1 = i + 1 < timed.length ? p.map[timed[i + 1].dataset.id!] : s0 + dur(it) * 6e4
      // folded, the running task is drawn from now: the spine starts at now
      return [fold && i === 0 ? Math.max(s0, Math.min(now, t1 - 6e4)) : s0, t1]
    }
  const first = timed.length ? span(0)[0] : now,
    last = timed.length ? span(timed.length - 1)[1] : first
  // First active/upcoming task start (for Overview span sizing when earlier past tasks sit above NOW)
  const firstActiveRow = timed.find(r => !r.classList.contains('pastWash'))
  const firstActiveStart = firstActiveRow ? p.map[firstActiveRow.dataset.id!] : null
  const bed = bedtime(last, fit)
  const availH = Math.max(260, innerHeight - headH() - 120)
  const ov = fit
    ? computeOverviewLayout({ firstStart: first, lastEnd: last, now, bed, availPx: availH, firstActiveStart })
    : null
  // Overview: proportional to actual planned span; 24 hours: full 24h fitted; 1 hour: true to time (96px/hr)
  const dayP = Math.max(0.15, (innerHeight - headH() - 90) / 1440),
    rowP = fit ? ov!.ppm : day ? dayP : PPM,
    beforeP = fit ? ov!.beforePpm : day ? dayP : EDGE_PPM,
    afterP = fit ? ov!.afterPpm : day ? dayP : EDGE_PPM

  // Each row spans from its task's start to the next task's start (last one to finish).
  // In Overview (`fit`) and `hour`, minHeight preserves every leaf's readable card height (never crushing it).
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      px = lens ? lensPx(t0, t1, lens, LENS_PPM, 0) : ((t1 - t0) / 6e4) * rowP
    r.style.minHeight = px > 0 ? Math.round(px) + 'px' : ''
    // 24 hours: the leaf itself compresses within limits so 24h fits on one screen
    if (day) r.style.setProperty('--dh', Math.round(px) + 'px')
    else r.style.removeProperty('--dh')
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)

  const b0 = fit
      ? ov!.beforeStart
      : fold
        ? Math.min(now, first)
        : day
          ? new Date(Math.min(now, first)).setMinutes(0, 0, 0)
          : Math.min(first - 6 * HOUR, now - HOUR),
    afterEnd = fit
      ? ov!.afterEnd
      : day
        ? Math.max(b0 + 24 * HOUR, bed ?? last)
        : Math.max(bed ?? last, now + HOUR, last + HOUR),
    before = edge('dayBefore', b0, first, true, beforeP),
    after = edge('dayAfter', last, afterEnd, false, afterP, bed && bed > last + 60_000 ? cut(last, bed) : '')
  // with a lens on, leaves outside it shrink toward the spine: zoom in there to see them full size
  timed.forEach((r, i) => {
    const [t0, t1] = span(i)
    r.classList.toggle('far', !!lens && (t1 <= lens.t0 || t0 >= lens.t1))
  })
  // NOW leads the spine above #dayBefore when folded (play) or when all tasks are pinned in the future
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore')
  const leadBefore =
    !!nr &&
    !!db &&
    (fold || (!db.hidden && first > now + 5 * 60_000 && !rows.some(r => r.classList.contains('pastWash'))))
  if (leadBefore && nr!.nextElementSibling !== db) db!.before(nr!)
  else if (!leadBefore && nr && nr.parentElement !== list) {
    const firstRow = list.querySelector(':scope > .row')
    if (firstRow) list.insertBefore(nr, firstRow)
    else list.prepend(nr)
  }
  // where the spine is, so the ruler sits on it
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const lr = list.getBoundingClientRect(),
      nRect = node.getBoundingClientRect()
    const x = Math.round(nRect.left + nRect.width / 2 - lr.left) + 'px'
    hrs.style.setProperty('--sx', x)
    document.querySelectorAll<HTMLElement>('.dayEdge').forEach(e => e.style.setProperty('--sx', x))
  }
  const pw = document.getElementById('preWake')
  if (pw && !fit) pw.hidden = true
  // measure once the rows have settled (they glide to their new height)
  const measure = () => {
    const segs: Seg[] = timed.map((r, i) => {
      const [t0, t1] = span(i)
      return { t0, t1, y0: r.offsetTop, y1: r.offsetTop + r.offsetHeight }
    })
    hrs!.innerHTML = ticks(segs, first, last)
    const at = (el: HTMLElement | null, ss: Seg[]) => {
      if (!el || el.hidden || !ss.length) return []
      const top = el.getBoundingClientRect().top + scrollY
      return ss.map(s => ({ ...s, y0: s.y0 + top, y1: s.y1 + top }))
    }
    page = [
      ...at(document.getElementById('dayBefore'), before),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
    ]
    renderSkyWash(list)
    bars()
    wallAt()
    chip()
    // after a wheel zoom, keep the time that was under the pointer under it
    if (anchor) {
      const y2 = yIn(page, anchor.t)
      if (y2 !== null) jumpTo(y2 - anchor.cy)
    }
  }
  measure()
  if (was) slide(rows, was)
  flip = 0
  clearTimeout(settle)
  settle = window.setTimeout(
    () => {
      measure()
      anchor = null
    },
    S.RM ? 0 : 380,
  )
}

/**
 * Paint the continuous real-hour daylight → golden sunset/twilight → night wash (`#skyWash`)
 * across `.planSec`, mapped to exact pixel Y coordinates of each clock hour on the timeline.
 * Layered at z-index 3: above spine trunk (#spineTrack / #prog) and finish roots (.capRoots),
 * below leaf cards, reps, hour labels, NOW root, and cap titles/sprites.
 */
function renderSkyWash(list: HTMLElement) {
  const sec = list.parentElement
  let wash = document.getElementById('skyWash')
  const city = S.set.sky === false ? undefined : cityById(S.set.city)
  if (!sec || !city || !page.length) {
    wash?.remove()
    return
  }
  const t0 = page[0].t0,
    t1 = page[page.length - 1].t1
  const stops = skyGradientStops(t0, t1, city)
  if (stops.every(s => s.phase === 'day')) {
    wash?.remove()
    return
  }
  if (!wash) {
    wash = document.createElement('div')
    wash.id = 'skyWash'
    wash.setAttribute('aria-hidden', 'true')
    const pg = document.getElementById('prog')
    if (pg && pg.parentElement === sec) pg.after(wash)
    else sec.prepend(wash)
  }
  const sr = sec.getBoundingClientRect()
  const secTopPage = sr.top + scrollY
  const capS = document.getElementById('capS')
  const db = document.getElementById('dayBefore')
  const da = document.getElementById('dayAfter')
  const capE = document.getElementById('capE')
  const topEl = capS && capS.getBoundingClientRect().height > 0 ? capS : db && !db.hidden ? db : list
  const botEl = capE || (da && !da.hidden ? da : list)
  const top = Math.max(0, Math.round(topEl.getBoundingClientRect().top - sr.top))
  const bot = Math.round(botEl.getBoundingClientRect().bottom - sr.top)
  const h = Math.max(0, bot - top)
  if (h < 16) {
    wash.remove()
    return
  }
  const parts = stops.map(s => {
    const yp = yIn(page, s.t)
    const yl = yp !== null ? yp - secTopPage - top : s.pos * h
    return s.color + ' ' + Math.round(Math.max(0, Math.min(h, yl))) + 'px'
  })
  wash.style.setProperty('--st', top + 'px')
  wash.style.setProperty('--sh', h + 'px')
  wash.style.setProperty('--sky-grad', 'linear-gradient(180deg,' + parts.join(',') + ')')
}
/** a zoom is under way: 1 in, -1 out, 0 none (the leaves slide to their new places) */
let flip = 0
let settle = 0,
  anchor: { t: number; cy: number } | null = null

/** The lens's top and bottom bars across the tree, with their times. */
function bars() {
  document.querySelectorAll('.lensBar').forEach(e => e.remove())
  if (!lens) return
  const list = $('list').getBoundingClientRect()
  for (const [t, cls] of [
    [lens.t0, 'top'],
    [lens.t1, 'bot'],
  ] as const) {
    const y = yIn(page, t)
    if (y === null) continue
    const b = document.createElement('div')
    b.className = 'lensBar ' + cls
    b.setAttribute('aria-hidden', 'true')
    b.style.cssText =
      'top:' +
      Math.round(y) +
      'px;left:' +
      Math.round(list.left + scrollX) +
      'px;width:' +
      Math.round(list.width) +
      'px'
    b.innerHTML = '<b>' + hm(t) + '</b>'
    document.body.appendChild(b)
  }
}

/** half the width of the band around the spine where the wheel zooms, px */
const BAND = 36
function onSpine(x: number) {
  const n = document.querySelector<HTMLElement>('.capE i')
  if (!n) return false
  const r = n.getBoundingClientRect()
  return Math.abs(x - (r.left + r.width / 2)) <= BAND
}

/** Ctrl + mouse wheel (or a trackpad pinch) over the tree zooms the day around the pointer. */
let stepAt = 0
function onWheel(e: WheelEvent) {
  if (!(e.target as HTMLElement).closest?.('#list, .dayEdge')) return
  // the mouse wheel over the spine (a band either side of it) steps between the three views: down zooms out
  // (overview → true to time → 24 hours), up zooms back in. Anywhere else it scrolls the page as usual.
  // ctrl + wheel (or a trackpad pinch) does the same anywhere on the tree.
  if (!e.ctrlKey && !onSpine(e.clientX)) return
  e.preventDefault()
  if (Date.now() - stepAt < 450) return // one view per flick of the wheel
  const i = LEVELS.indexOf(level()) + (e.deltaY > 0 ? 1 : -1)
  if (i < 0 || i >= LEVELS.length) return
  stepAt = Date.now()
  const t = tIn(page, e.clientY + scrollY)
  if (t !== null) anchor = { t, cy: e.clientY }
  pulse(e.clientX, e.clientY, e.deltaY < 0)
  setLevel(LEVELS[i])
}

/** Switch view, with the leaves sliding to their new places. */
export function setLevel(l: Level) {
  if (l === level()) return
  const wasAtNow = !open && wall !== null && Math.abs(scrollY - wall) < 80
  flip = LEVELS.indexOf(l) > LEVELS.indexOf(level()) ? -1 : 1
  S.set.zoom = l
  saveSet()
  paintSw()
  headCache = null
  applyScale()
  if (!anchor && wasAtNow && wall !== null) jumpTo(wall)
}

function paintSw() {
  document
    .querySelectorAll<HTMLButtonElement>('#zoomSw button')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.z === level())))
}

/** Play mode: switch between the compact overview and the spine to scale. */
export function bindScaleBtn() {
  document
    .querySelectorAll<HTMLButtonElement>('#zoomSw button')
    .forEach(b => (b.onclick = () => setLevel(b.dataset.z as Level)))
  paintSw()
  // the spine moves between phone and wide layouts: measure the ruler again
  let raf = 0
  addEventListener('resize', () => {
    headCache = null
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(applyScale)
  })
  // ...and when the tree itself gets narrower or wider (the list panel opening or closing beside it)
  let lastW = 0
  new ResizeObserver(([e]) => {
    const w = Math.round(e.contentRect.width)
    if (w === lastW) return
    lastW = w
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(applyScale)
  }).observe($('list'))
  document.addEventListener('wheel', onWheel, { passive: false })
  bindWall()
  // over the spine the cursor shows that the wheel zooms there
  document.addEventListener('pointermove', e => {
    const on = !!(e.target as HTMLElement).closest?.('#list, .dayEdge') && onSpine(e.clientX)
    document.body.classList.toggle('spineHover', on)
  })
}

/**
 * The zoom animation: every leaf slides from where it was to where it is now, so zooming in visibly pushes the leaves
 * north and south away from the pointer (and zooming out pulls them back), with a little squash as they move.
 */
function slide(rows: HTMLElement[], was: Map<string, number>) {
  if (S.RM) return
  for (const r of rows) {
    const a = was.get(r.dataset.id!)
    if (a === undefined) continue
    const dy = a - r.getBoundingClientRect().top
    if (Math.abs(dy) < 2) continue
    const it = r.querySelector<HTMLElement>(':scope > .it')
    r.animate([{ translate: '0 ' + Math.round(dy) + 'px' }, { translate: '0 0' }], {
      duration: 320,
      easing: 'cubic-bezier(.2,.8,.2,1)',
    })
    it?.animate([{ scale: '1 ' + (dy > 0 ? 0.94 : 1.04) }, { scale: '1 1' }], {
      duration: 320,
      easing: 'ease-out',
    })
  }
  const h = document.getElementById('hours')
  h?.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 320 })
}

/** Where the wheel zooms: pixel arrows burst north and south (zoom in) or close together (zoom out). */
function pulse(x: number, y: number, inward: boolean) {
  if (S.RM) return
  const n = document.querySelector<HTMLElement>('.capE i')
  const cx = n ? n.getBoundingClientRect().left + n.getBoundingClientRect().width / 2 : x
  const el = document.createElement('div')
  el.className = 'zoomPulse ' + (inward ? 'in' : 'out')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'left:' + Math.round(cx) + 'px;top:' + Math.round(y) + 'px'
  el.innerHTML = '<i class="n">▲</i><b></b><i class="s">▼</i>'
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 420)
}

// ---- The top of the plan sits at now ----
// The page opens with NOW (`#nowRoot`) anchored cleanly below the sticky top bar + plan header in both
// Overview and scaled views. Scrolling up meets a gentle checkpoint at NOW: keep pulling (wheel or finger)
// and the earlier hours open smoothly without fighting the user. Scrolling well below NOW arms it again.
let wall: number | null = null,
  open = false,
  pull = 0,
  placed = '',
  placedAt = 0,
  userScrolled = false,
  lastProgScroll = 0
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
/** Gentle pull threshold past NOW: light friction in edit mode, deliberate checkpoint in play mode. */
const pullMax = () => (isPlay() ? 220 : 80)

function jumpTo(top: number) {
  lastProgScroll = Date.now()
  scrollTo({ top, behavior: 'instant' as ScrollBehavior })
}

/** Where NOW is on the page: `#nowRoot` itself whenever visible, else its projected time on the scale. */
function nowY() {
  const nr = document.getElementById('nowRoot')
  if (nr) {
    const r = nr.getBoundingClientRect()
    if (r.height > 0) return r.top + scrollY
  }
  return yIn(page, Date.now())
}

function wallAt() {
  // NOW at the top of the screen, just under the sticky header and plan bar
  const y = nowY()
  wall = y !== null ? Math.max(0, Math.round(y - headH() - 8)) : null
  // once per day and mode: open with NOW anchored at the top
  const key = D().date + (isPlay() ? 'p' : 'e')
  // re-anchor while initial layout settles, unless the user has already scrolled or opened earlier hours
  if (wall !== null && (placed !== key || (!userScrolled && !open && Date.now() - placedAt < 1500))) {
    if (placed !== key) {
      placedAt = Date.now()
      userScrolled = false
    }
    placed = key
    open = false
    document.body.classList.remove('inPast', 'pastView')
    jumpTo(wall)
  }
}

function veil() {
  let v = document.getElementById('pastVeil')
  if (!v) {
    v = document.createElement('div')
    v.id = 'pastVeil'
    v.setAttribute('aria-hidden', 'true')
    v.innerHTML = '<span></span>'
    document.body.appendChild(v)
  }
  return v
}

function drawPull() {
  const v = veil(),
    k = Math.min(1, pull / pullMax())
  // it hangs from the bottom of the plan bar, right above NOW, not from the top of the app
  v.style.top = headH() + 'px'
  // the gradient grows in whole pixel rows (8px), like the leaves' swipe outline
  v.style.setProperty('--rows', String(Math.round(k * 14)))
  v.style.setProperty('--k', String(k))
  v.classList.toggle('on', pull > 0)
  v.querySelector('span')!.textContent = !isPlay()
    ? '↑ earlier'
    : k >= 1
      ? '↑ into the past'
      : '■ NOW ' + hm(Date.now()) + ' · checkpoint · keep pulling to go into the past'
}

let fade = 0
function tug(dy: number) {
  pull = Math.max(0, pull + dy)
  drawPull()
  clearTimeout(fade)
  if (pull >= pullMax()) {
    pull = 0
    setOpen(true)
    if (isPlay()) document.body.classList.add('inPast')
    veil().classList.add('open')
    setTimeout(() => veil().classList.remove('open', 'on'), 420)
    return
  }
  // let go: the pull springs back
  fade = window.setTimeout(() => {
    pull = 0
    drawPull()
  }, 350)
}

/** Would this scroll go above the wall? */
const blocked = (dy: number) => wall !== null && !open && !S.dragging && dy < 0 && scrollY + dy < wall

function bindWall() {
  document.addEventListener(
    'wheel',
    e => {
      if (e.defaultPrevented || e.ctrlKey) return
      if (!blocked(e.deltaY)) {
        if (Math.abs(e.deltaY) > 2) userScrolled = true
        return
      }
      e.preventDefault()
      if (scrollY > wall!) jumpTo(wall!)
      tug(Math.min(60, Math.abs(e.deltaY)) * 0.5)
    },
    { passive: false },
  )
  let ty = 0
  document.addEventListener('touchstart', e => (ty = e.touches[0].clientY), { passive: true })
  document.addEventListener(
    'touchmove',
    e => {
      const y = e.touches[0].clientY,
        dy = ty - y
      ty = y
      if (!blocked(dy)) {
        if (Math.abs(dy) > 2) userScrolled = true
        return
      }
      e.preventDefault()
      tug(-dy * 0.5)
    },
    { passive: false },
  )
  // well below now again: the earlier hours fold away; manual scroll above NOW opens smoothly without fighting
  addEventListener('scroll', () => {
    if (Date.now() - lastProgScroll > 120) userScrolled = true
    if (userScrolled && !open && wall !== null && scrollY < wall - 16) {
      open = true
      if (isPlay()) document.body.classList.add('inPast')
    }
    const ny = nowY()
    if (open && ny !== null && scrollY > ny + 300) {
      setOpen(false)
      document.body.classList.remove('inPast')
    }
    document.body.classList.toggle('pastView', open && isPlay() && wall !== null && scrollY < wall)
    chip()
  })
}

/** Bedtime for the free stretch after the finish: the day's own, or 23:00 today (or null in Overview if already past). */
function bedtime(after: number, overview = false): number | null {
  const b = bedOf(D())
  if (b && b > after) return b
  const t = new Date(after)
  t.setHours(23, 0, 0, 0)
  if (+t > after) return +t
  return overview ? null : after + 2 * HOUR
}

const span2 = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 6e4))
  return (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + (m % 60) + 'm'
}

/** The finish: a cut across the tree where the plan ends, then free time down to bed. */
function cut(last: number, bed: number) {
  return (
    '<span class="finCut"><b>✂ finish ' +
    hm(last) +
    '</b><span>free · ' +
    span2(bed - last) +
    ' until bed ' +
    hm(bed) +
    '</span></span><span class="finWash" aria-hidden="true"></span>'
  )
}

/** The scale chip (top right): how much time a short bar is worth where you are looking, and zoom out. */
function chip() {
  let c = document.getElementById('scaleChip')
  if (!document.body.classList.contains('scaled') || !page.length) return c?.remove()
  const lv = level()
  if (!c) {
    c = document.createElement('div')
    c.id = 'scaleChip'
    c.setAttribute('role', 'group')
    c.setAttribute('aria-label', 'Scale')
    document.body.appendChild(c)
  }
  const y = scrollY + innerHeight / 2,
    s = page.find(g => y >= g.y0 && y <= g.y1) || page[0]
  const ppm = (s.y1 - s.y0) / Math.max(1, (s.t1 - s.t0) / 6e4)
  // the bar shows the step that is about 24-60px long here
  const step = [5, 10, 15, 30, 60, 120, 240].find(m => m * ppm >= 24) || 240
  const where = document.body.classList.contains('pastView')
    ? 'past'
    : lv === 'fit'
      ? 'overview'
      : lv === 'day'
        ? '24 hours'
        : 'true to time'
  const key = step + '|' + Math.round(step * ppm) + '|' + where
  if (c.dataset.k === key) return
  c.dataset.k = key
  c.innerHTML =
    '<i class="sbar" style="height:' +
    Math.round(step * ppm) +
    'px"></i><span><b>' +
    (step < 60 ? step + ' min' : step / 60 + ' h') +
    '</b><small>' +
    (lv === 'hour' && ppm <= EDGE_PPM + 0.01 ? 'quiet hours · ' : '') +
    where +
    '</small></span>'
}

/** Unfold or fold the past, keeping now where it is on screen. */
function setOpen(v: boolean) {
  if (open === v) return
  if (!isPlay()) {
    open = v
    if (v) {
      lastProgScroll = Date.now()
      scrollBy({ top: -120, behavior: S.RM ? 'auto' : 'smooth' })
    }
    return
  }
  const before = nowY()
  open = v
  // the NOW marker goes back between the leaves (render), or up to the top
  render()
  const after = nowY()
  if (before !== null && after !== null) {
    lastProgScroll = Date.now()
    scrollBy({ top: after - before, behavior: 'instant' as ScrollBehavior })
  }
  if (v) {
    lastProgScroll = Date.now()
    scrollBy({ top: -120, behavior: S.RM ? 'auto' : 'smooth' })
  }
}

let headCache: [number, number] | null = null
/** The height of what stays stuck at the top of the screen once scrolled (header, plan bar). */
function headH() {
  if (headCache && Date.now() - headCache[1] < 2000) return headCache[0]
  const bars: [number, number][] = []
  document.querySelectorAll<HTMLElement>('body *').forEach(e => {
    if (e.closest('#scaleChip, #pastVeil, #quest, .lensBar, .zoomPulse, #list, .dayEdge, #skyWash')) return
    const cs = getComputedStyle(e)
    if (cs.position !== 'sticky' && cs.position !== 'fixed') return
    const r = e.getBoundingClientRect(),
      top = parseFloat(cs.top)
    if (isNaN(top) || r.height > innerHeight * 0.45 || r.width < innerWidth / 3) return
    bars.push([top, r.height])
  })
  // bars stack: each one that sticks at (or above) the bottom of the ones before it adds its height
  let h = 0
  for (const [top, ht] of bars.sort((a, b) => a[0] - b[0])) if (top <= h + 1) h = Math.max(h, top + ht)
  headCache = [h, Date.now()]
  return h
}

/**
 * The past: leaves done, or over before now (not the running one). In play mode they are folded away until pulled
 * open (focus is on what's ahead); in edit mode they stay, under a gradient wash. Returns whether it is folded.
 */
function markPast(rows: HTMLElement[]) {
  const p = project(),
    byId = new Map(D().items.map(i => [i.id, i])),
    planned = rows.filter(r => p.map[r.dataset.id!] !== undefined),
    now = Date.now(),
    curId = cur()?.id,
    play = isPlay(),
    fold = play && !open
  rows.forEach(r => {
    const it = byId.get(r.dataset.id!),
      i = planned.indexOf(r),
      end =
        i < 0
          ? 0
          : i + 1 < planned.length
            ? p.map[planned[i + 1].dataset.id!]
            : p.map[it!.id] + dur(it!) * 6e4
    const gone = !!it && it.id !== curId && (it.status === 'done' || (i >= 0 && end <= now))
    r.classList.toggle('pastFold', fold && gone)
    r.classList.toggle('pastWash', !play && gone)
  })
  return fold
}
