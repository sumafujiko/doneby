// The spine to scale (edit mode, and play mode when switched on): each leaf's row is as tall as the time from its
// start to the next one's, at a fixed scale, with an hour ruler along the spine. Above the first task and below
// the finish, the rest of the day (from midnight to midnight) is drawn smaller; tap an empty spot there to add a
// task at that time. Play mode keeps the compact overview unless Settings.playScale is on.
// A zoom lens (the zoom bar's quarters, or ctrl + mouse wheel) draws one stretch of the day large between a top and
// a bottom bar; the rest keeps its overview size.
// Leaves keep their grid size, so a short task's row can't be shorter than its leaf: there the scale stretches.
import { D, bedOf, cur, dur, isPlay, project } from '../../core/plan'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { hm } from '../../core/time'
import { $ } from '../../core/util'
import { render } from '../render'
import { type Lens, lensPx, pieces, quarters, zoomAt } from '../../core/lens'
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
/** px per minute in the empty hours (set for each layout: smaller than the plan's, or the day's own) */
let edgeP = EDGE_PPM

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
  let h = ''
  for (let t = Math.ceil(from / HOUR) * HOUR; t <= to; t += HOUR) {
    const y = yIn(segs, t)
    if (y !== null) h += '<i style="top:' + Math.round(y) + 'px"><b>' + hm(t) + '</b></i>'
  }
  return h
}

/** An empty stretch of the day (before the plan or after it), drawn smaller, that adds a task where tapped. */
function edge(id: string, t0: number, t1: number, before: boolean, extra = ''): Seg[] {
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
  let y = 0
  const segs: Seg[] = pieces(t0, t1, lens, lens ? LENS_PPM : edgeP, edgeP).map(p => {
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

/** Lay the rows out to scale (or back to the overview), after every render. */
export function applyScale() {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  // nothing planned yet: no ruler or empty hours, just the way to add the first task
  const on = scaled() && !S.preview && !!list.querySelector(':scope > .row[data-id]')
  document.body.classList.toggle('scaled', on)
  document.body.classList.toggle('lensed', on && !!lens)
  document.body.classList.toggle('zoomDay', on && level() === 'day')
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')]
  let hrs = document.getElementById('hours')
  if (!on) {
    rows.forEach(r => (r.style.minHeight = ''))
    hrs?.remove()
    document.querySelectorAll('.dayEdge, #zoomBar, .lensBar').forEach(e => e.remove())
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
    fold = markPast(rows),
    day = level() === 'day'
  // 24 hours fitted to the screen, or true to time; the empty hours smaller (to time), or the same (24 hours)
  const dayP = Math.max(0.15, (innerHeight - headH() - 90) / 1440),
    rowP = day ? dayP : PPM
  edgeP = day ? dayP : EDGE_PPM
  const timed = planned.filter(r => !r.classList.contains('pastFold')),
    span = (i: number) => {
      const it = byId.get(timed[i].dataset.id!)!,
        s0 = p.map[it.id],
        t1 = i + 1 < timed.length ? p.map[timed[i + 1].dataset.id!] : s0 + dur(it) * 6e4
      // folded, the running task is drawn from now: the spine starts at now
      return [fold && i === 0 ? Math.max(s0, Math.min(now, t1 - 6e4)) : s0, t1]
    }
  // each row runs from its task's start to the next task's start (the last one to the finish); with a lens, rows
  // inside it are large and the rest keep their overview height
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      px = lens ? lensPx(t0, t1, lens, LENS_PPM, 0) : ((t1 - t0) / 6e4) * rowP
    r.style.minHeight = px > 0 ? Math.round(px) + 'px' : ''
    // 24 hours: the leaf itself is as tall as its time (within limits), so the whole day fits the screen
    if (day) r.style.setProperty('--dh', Math.round(px) + 'px')
    else r.style.removeProperty('--dh')
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)
  const first = timed.length ? span(0)[0] : Date.now(),
    last = timed.length ? span(timed.length - 1)[1] : first
  // the quarters are of the day the plan starts on; the quieter hours run 6 hours either side of the plan, not
  // midnight to midnight, so a plan that runs through the night is drawn in one piece
  // play: the past folded away, so the spine starts at now; 24 hours: the day from the hour of the start; to time:
  // 6 quiet hours before the plan
  const b0 = fold
      ? Math.min(now, first)
      : day
        ? new Date(Math.min(now, first)).setMinutes(0, 0, 0)
        : Math.min(first - 6 * HOUR, now - HOUR),
    bed = bedtime(last),
    before = edge('dayBefore', b0, first, true),
    after = edge(
      'dayAfter',
      last,
      day ? Math.max(b0 + 24 * HOUR, bed) : Math.max(bed, now + HOUR, last + HOUR),
      false,
      cut(last, bed),
    )
  // with a lens on, leaves outside it shrink toward the spine: zoom in there to see them full size
  timed.forEach((r, i) => {
    const [t0, t1] = span(i)
    r.classList.toggle('far', !!lens && (t1 <= lens.t0 || t0 >= lens.t1))
  })
  // folded (play), NOW leads the spine, above everything still to come
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore')
  if (nr && db && fold && nr.nextElementSibling !== db) db.before(nr)
  // where the spine is, so the ruler sits on it
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const lr = list.getBoundingClientRect(),
      nr = node.getBoundingClientRect()
    const x = Math.round(nr.left + nr.width / 2 - lr.left) + 'px'
    hrs.style.setProperty('--sx', x)
    document.querySelectorAll<HTMLElement>('.dayEdge').forEach(e => e.style.setProperty('--sx', x))
  }
  const pw = document.getElementById('preWake')
  if (pw) pw.hidden = true
  // measure once the rows have settled (they glide to their new height)
  const measure = () => {
    const segs: Seg[] = timed.map((r, i) => {
      const [t0, t1] = span(i)
      return { t0, t1, y0: r.offsetTop, y1: r.offsetTop + r.offsetHeight }
    })
    hrs!.innerHTML = ticks(segs, first, last)
    const at = (el: HTMLElement | null, ss: Seg[]) => {
      const top = el ? el.getBoundingClientRect().top + scrollY : 0
      return ss.map(s => ({ ...s, y0: s.y0 + top, y1: s.y1 + top }))
    }
    page = [
      ...at(document.getElementById('dayBefore'), before),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
    ]
    bars()
    wallAt()
    chip()
    // after a wheel zoom, keep the time that was under the pointer under it
    if (anchor) {
      const y2 = yIn(page, anchor.t)
      if (y2 !== null) scrollTo({ top: y2 - anchor.cy, behavior: 'instant' as ScrollBehavior })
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
/** a zoom is under way: 1 in, -1 out, 0 none (the leaves slide to their new places) */
let flip = 0
let settle = 0,
  zoomEnd = 0,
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
  flip = LEVELS.indexOf(l) > LEVELS.indexOf(level()) ? -1 : 1
  S.set.zoom = l
  saveSet()
  paintSw()
  applyScale()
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
// The page opens with the current time near the top. Scrolling up stops there, at a wall: keep pulling (wheel or
// finger), like flicking a leaf, and a pixel gradient fills in until the earlier hours open. Scrolling well below
// now closes them again.
let wall: number | null = null,
  open = false,
  pull = 0,
  placed = '',
  placedAt = 0
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
/** how far to pull past now: play is a real checkpoint (the past is folded away), edit only a little friction */
const pullMax = () => (isPlay() ? 620 : 160)

/** Where now is on the page: the NOW marker, or its time on the scale. */
function nowY() {
  const nr = document.getElementById('nowRoot')
  if (nr && (!nr.closest('#list') || !page.length)) return nr.getBoundingClientRect().top + scrollY
  return yIn(page, Date.now())
}

function wallAt() {
  // NOW at the top of the screen, just under the sticky header and plan bar
  const y = nowY()
  wall = y !== null ? Math.max(0, Math.round(y - headH() - 8)) : null
  // once per day and mode: open at now
  const key = D().date + (isPlay() ? 'p' : 'e')
  // (and again while the layout settles in the first moments, and over the browser's own scroll restore)
  if (wall !== null && (placed !== key || Date.now() - placedAt < 1500)) {
    if (placed !== key) placedAt = Date.now()
    placed = key
    open = false
    document.body.classList.remove('inPast', 'pastView')
    scrollTo({ top: wall, behavior: 'instant' as ScrollBehavior })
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
      if (e.defaultPrevented || e.ctrlKey || !blocked(e.deltaY)) return
      e.preventDefault()
      if (scrollY > wall!) scrollTo({ top: wall!, behavior: 'instant' as ScrollBehavior })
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
      if (!blocked(dy)) return
      e.preventDefault()
      tug(-dy * 0.5)
    },
    { passive: false },
  )
  // well below now again: the earlier hours fold away
  addEventListener('scroll', () => {
    const ny = nowY()
    if (open && ny !== null && scrollY > ny + 300) {
      setOpen(false)
      document.body.classList.remove('inPast')
    }
    document.body.classList.toggle('pastView', open && isPlay() && wall !== null && scrollY < wall)
    chip()
  })
}

/** Bedtime for the free stretch after the finish: the day's own, or 23:00 (the next one, past the finish). */
function bedtime(after: number) {
  const b = bedOf(D())
  if (b && b > after) return b
  const t = new Date(after)
  t.setHours(23, 0, 0, 0)
  return +t > after ? +t : +t + 24 * HOUR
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
  const before = yIn(page, Date.now())
  open = v
  // the NOW marker goes back between the leaves (render), or up to the top
  render()
  const after = yIn(page, Date.now())
  if (before !== null && after !== null)
    scrollBy({ top: after - before, behavior: 'instant' as ScrollBehavior })
  if (v) scrollBy({ top: -120, behavior: S.RM ? 'auto' : 'smooth' })
}

let headCache: [number, number] | null = null
/** The height of what stays stuck at the top of the screen once scrolled (header, plan bar). */
function headH() {
  if (headCache && Date.now() - headCache[1] < 2000) return headCache[0]
  const bars: [number, number][] = []
  document.querySelectorAll<HTMLElement>('body *').forEach(e => {
    if (e.closest('#scaleChip, #pastVeil, #quest, .lensBar, .zoomPulse, #list, .dayEdge')) return
    const cs = getComputedStyle(e)
    if (cs.position !== 'sticky' && cs.position !== 'fixed') return
    const r = e.getBoundingClientRect(),
      top = parseFloat(cs.top)
    if (isNaN(top) || r.height > innerHeight / 3 || r.width < innerWidth / 3) return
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
