// The spine at three scales (Activity by default, Day wake->bed, and full 24h):
// - Activity (`fit`, default): NOW anchored at top, active/upcoming leaves spaced through the centre, FINISH at bottom.
// - Day (`hour`): proportional wake-up through bedtime (`wokeAt`/`wakeTime` -> `bedOf`/`bedtime`, fallback 07:00 -> 23:00).
// - 24h (`day`): complete 00:00-24:00 timeline fitted cleanly to the screen height.
// Also paints the continuous looping `#skyWash` (city solar times or synthetic wake/bed fallback unless sky === false),
// handles desktop Ctrl/Cmd+wheel + mobile 2-finger pinch zoom, and vertical Today <-> Tomorrow day seams.
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayAnchor,
  dur,
  isPlay,
  isViewingToday,
  liveDay,
  project,
  title,
  tomorrowDate,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { firstDayDate, loadDay, saveSet, switchViewDate } from '../../core/store'
import { neighbourDays } from '../../core/history'
import { cityById, skyGradientStops, syntheticSkyStops } from '../../core/sun'
import { atDate, hm, parseLocalDate } from '../../core/time'
import { computeDayScaleLayout, computeOverviewLayout, dayWakeBedBounds } from '../../core/timeline'
import { $, esc } from '../../core/util'
import { leafSpanPx } from '../../core/size'
import { effectiveSpriteId } from '../../core/sprites'
import { mountSprite } from '../../fx/sprite'
import { currentXP, isUnlockAll } from '../xp/xp'
import { getSpriteArt } from './sprites'
import { placeNowRoot } from './prog'
import { render } from '../render'
import { type Lens, lensPx, pieces } from '../../core/lens'
import { ADD_EARLIER, openAdd, setAddAt } from '../sheets/add'
import { t } from '../settings/lang'
import { questSignal } from '../onboarding/quest'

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
    // the stretch after the plan starts at the finish: below the finish node, not above it
    else (document.getElementById('capE') || list).after(el)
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

/** Format a YYYY-MM-DD local date cleanly for seam & banner cues. */
const shortDateLabel = (dateStr: string) =>
  parseLocalDate(dateStr).toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })

/** The day after the one on the spine, while that is no later than tomorrow; else null. */
export const nextDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).next
/** The day before the one on the spine, back to the oldest saved day; else null. */
export const prevDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).prev

/**
 * Move the spine to another day, keeping `S.set.zoom`: any saved day back to the first one, today, or tomorrow.
 * Going down lands at the top of the next day (its dawn); going up lands at the bottom of the day before (its night),
 * so the scroll feels continuous. Past days are view-only on the tree.
 */
export function navigateDay(targetDate: string, dir?: 'down' | 'up') {
  // the plan creator has no date: no scrolling on into other days
  if (S.drafting) return
  const tmr = tomorrowDate(),
    first = firstDayDate()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate > tmr) return
  if (targetDate < LIVE_DATE && (!first || targetDate < first)) return
  if (targetDate === viewDate() || S.preview) return
  const direction = dir ?? (targetDate > viewDate() ? 'down' : 'up')
  switchViewDate(targetDate)
  S.rowCache.clear()
  placed = ''
  open = false
  pull = 0
  seamPull = 0
  seamDir = null
  userScrolled = false
  headCache = null
  render()
  if (targetDate === LIVE_DATE) questSignal('today')
  else if (targetDate === tmr) questSignal('tomorrow')
  if (!isViewingToday()) {
    if (direction === 'up') requestAnimationFrame(() => jumpTo(document.documentElement.scrollHeight))
    else jumpTo(0)
  }
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (sec && !S.RM) {
    sec.animate(
      [
        { translate: '0 ' + (direction === 'down' ? '20px' : '-20px'), opacity: 0.65 },
        { translate: '0 0', opacity: 1 },
      ],
      { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }
}

export const goToTomorrow = () => navigateDay(tomorrowDate(), 'down')
export const goToToday = () => navigateDay(LIVE_DATE, LIVE_DATE > viewDate() ? 'down' : 'up')

/** A day's short summary for the seam notch: what is planned or what was done. */
function seamMeta(date: string): string {
  const d = S.days.get(date) || loadDay(date)
  const items = d ? d.items.filter(i => i.status !== 'dropped' && !i.draft) : []
  if (date === LIVE_DATE) {
    const ld = liveDay()
    const liveTask = ld.startedAt ? ld.items.find(i => i.status === 'todo' && !i.draft) : null
    return liveTask ? 'live · ' + title(liveTask) : 'today'
  }
  if (date > LIVE_DATE) return items.length ? items.length + ' planned' : 'plan tomorrow'
  const done = items.filter(i => i.status === 'done').length
  return items.length ? done + '/' + items.length + ' done' : 'no record'
}

/**
 * The night between two days, as a natural seam instead of a panel: the sky deepens to night, the trunk runs on
 * through it, and a small pixel date notch on the spine names the next day. Scrolling on past it (bindWall's pull)
 * carries on into that day. The notch is a real button, for keyboard and screen readers.
 */
function seamHTML(date: string, dir: 'down' | 'up') {
  const lbl = date === LIVE_DATE ? 'today' : date === tomorrowDate() ? 'tomorrow' : shortDateLabel(date)
  return (
    '<i class="nbSky" aria-hidden="true"><i class="nbStar s1"></i><i class="nbStar s2"></i><i class="nbStar s3"></i></i>' +
    '<i class="nbTrunk" aria-hidden="true"></i>' +
    '<button type="button" class="daySeamBtn" aria-label="' +
    (dir === 'down' ? 'Continue down to ' : 'Go back up to ') +
    esc(lbl + ' (' + shortDateLabel(date) + ')') +
    '"><span class="dsArrow" aria-hidden="true">' +
    (dir === 'down' ? '↓' : '↑') +
    '</span><span class="dsMain">' +
    esc(shortDateLabel(date).toUpperCase()) +
    '</span><span class="dsMeta">' +
    esc(seamMeta(date)) +
    '</span><i class="dsFill" aria-hidden="true"></i></button>'
  )
}

/** Night-band seams: `#nextDaySeam` below bedtime (to the next day), `#prevDaySeam` above the wake-up (to the day before). */
function renderDaySeams() {
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (!sec || S.preview || S.drafting) {
    document.getElementById('nextDaySeam')?.remove()
    document.getElementById('prevDaySeam')?.remove()
    return
  }
  const nx = nextDayOf(),
    pv = prevDayOf()
  const capB = document.getElementById('capB')
  if (nx && capB) {
    let el = document.getElementById('nextDaySeam')
    if (!el) {
      el = document.createElement('div')
      el.id = 'nextDaySeam'
      el.className = 'daySeam next'
    }
    if (capB.nextElementSibling !== el) capB.after(el)
    const key = nx + '|' + seamMeta(nx)
    if (el.dataset.key !== key) {
      el.dataset.key = key
      el.innerHTML = seamHTML(nx, 'down')
      el.querySelector<HTMLButtonElement>('.daySeamBtn')!.onclick = () => navigateDay(nx, 'down')
    }
  } else document.getElementById('nextDaySeam')?.remove()
  const anchorEl = document.getElementById('preWake') || document.getElementById('capS')
  if (pv && anchorEl) {
    let el = document.getElementById('prevDaySeam')
    if (!el) {
      el = document.createElement('div')
      el.id = 'prevDaySeam'
      el.className = 'daySeam prev'
    }
    if (el.nextElementSibling !== anchorEl) anchorEl.before(el)
    const key = pv + '|' + seamMeta(pv)
    if (el.dataset.key !== key) {
      el.dataset.key = key
      el.innerHTML = seamHTML(pv, 'up')
      el.querySelector<HTMLButtonElement>('.daySeamBtn')!.onclick = () => navigateDay(pv, 'up')
    }
  } else document.getElementById('prevDaySeam')?.remove()
}

/** Ensure Play-first unstarted today has `#nowRoot` in the spine, and tomorrow never shows a fake NOW divider. */
function syncNowRootForView(list: HTMLElement, rows: HTMLElement[]) {
  if (!isViewingToday()) {
    document.getElementById('nowRoot')?.remove()
    return
  }
  const d = D()
  if (rows.length && !document.getElementById('nowRoot')) {
    const nr = document.createElement('div')
    nr.id = 'nowRoot'
    nr.className = 'nowRoot'
    nr.setAttribute('aria-label', 'Current time on the tree')
    nr.innerHTML =
      '<div class="nrBar"><span class="nrPill"><i class="gem" aria-hidden="true"><b></b></i><span id="nrLbl">' +
      esc(t('nowRoot')) +
      '</span><b id="nrTime">' +
      hm(Date.now()) +
      '</b></span></div>'
    list.prepend(nr)
  }
  placeNowRoot(list, rows)
}

/** Read optional wakeTime preference safely without coupling to Phase 5 Settings additions. */
const wakeTimePref = () => (S.set as { wakeTime?: string }).wakeTime

/** Lay the rows out for the active timeline scale (Activity, Day wake->bed, or 24h), after every render. */
export function applyScale() {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  renderDaySeams()
  // nothing planned yet: no ruler, sky wash, or empty hours — just the way to add the first task
  const on = !S.preview && !!list.querySelector(':scope > .row[data-id]')
  const lv = level()
  const fit = lv === 'fit'
  const hr = lv === 'hour'
  const day = lv === 'day'
  document.body.classList.toggle('scaled', on)
  document.body.classList.toggle('lensed', on && !!lens)
  document.body.classList.toggle('zoomFit', on && fit)
  document.body.classList.toggle('zoomHour', on && hr)
  document.body.classList.toggle('zoomDay', on && day)
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > .row[data-id]')]
  syncNowRootForView(list, rows)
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
    requestAnimationFrame(wallAt)
    return
  }
  document.getElementById('zoomBar')?.remove()
  // where every leaf is on screen before the change, to slide them to their new places (zoom animation)
  const was = flip ? new Map(rows.map(r => [r.dataset.id!, r.getBoundingClientRect().top])) : null
  const d = D(),
    onToday = isViewingToday(),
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
  const dayStart = atDate('00:00', d.date || viewDate())
  const fallbackAnchor = onToday ? now : dayAnchor(d, now)
  const first = timed.length ? span(0)[0] : fallbackAnchor,
    last = timed.length ? span(timed.length - 1)[1] : first
  const refNow = onToday ? now : Math.min(first, fallbackAnchor)
  // First active/upcoming task start (for Activity scale framing when earlier past tasks sit above NOW)
  const firstActiveRow = timed.find(r => !r.classList.contains('pastWash'))
  const firstActiveStart = firstActiveRow ? p.map[firstActiveRow.dataset.id!] : null
  const bed = bedtime(last, fit)
  const availH = Math.max(260, innerHeight - headH() - 120)
  const bounds = dayWakeBedBounds({
    dayStartMs: dayStart,
    wokeAt: d.wokeAt,
    wakeTime: wakeTimePref(),
    bedMs: bedOf(d),
    bedtime: S.set.bedtime,
  })
  const ov = fit
    ? computeOverviewLayout({
        firstStart: first,
        lastEnd: last,
        now: refNow,
        bed,
        availPx: availH,
        firstActiveStart,
      })
    : null
  const ds = hr
    ? computeDayScaleLayout({
        wakeMs: bounds.wakeMs,
        bedMs: bounds.bedMs,
        firstStart: first,
        lastEnd: last,
        availPx: availH,
      })
    : null
  // Activity (`fit`): planned span; Day (`hour`): wake->bed awake span; 24h (`day`): full 00:00-24:00 fitted
  const dayP = Math.max(0.15, (innerHeight - headH() - 90) / 1440),
    rowP = fit ? ov!.ppm : hr ? ds!.ppm : dayP,
    beforeP = fit ? ov!.beforePpm : hr ? ds!.ppm : dayP,
    afterP = fit ? ov!.afterPpm : hr ? ds!.ppm : dayP

  // Each row spans from its task's start to the next task's start (last one to finish).
  // In Activity (`fit`) and Day (`hour`), minHeight preserves every leaf's readable card height (never crushing it).
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      px = lens ? lensPx(t0, t1, lens, LENS_PPM, 0) : ((t1 - t0) / 6e4) * rowP
    r.style.minHeight = px > 0 ? Math.round(px) + 'px' : ''
    // Day and 24h: the leaf itself is as tall as its time (a 7h leaf is 7x a 1h leaf); Activity keeps size heights
    if (day || hr) r.style.setProperty('--dh', leafSpanPx(px, day ? 'day' : 'hour') + 'px')
    else r.style.removeProperty('--dh')
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)

  const b0 = fit ? ov!.beforeStart : fold ? Math.min(refNow, first) : day ? dayStart : ds!.beforeStart,
    afterEnd = fit ? ov!.afterEnd : day ? Math.max(dayStart + 24 * HOUR, bed ?? last) : ds!.afterEnd,
    // day/24h: wake up stays on its own time; the stretch from wake to the first task sits between them, so moving
    // or pinning the first task (list or tree) never drags wake up along
    wk = (day || hr) && typeof D().planStart === 'number' ? D().planStart! : null,
    split = wk !== null && wk > b0 && wk < first,
    before = edge('dayBefore', b0, split ? wk! : first, true, beforeP),
    wakeGap = edge('wakeGap', split ? wk! : first, first, true, beforeP),
    after = edge('dayAfter', last, afterEnd, false, afterP, bed && bed > last + 60_000 ? cut(last, bed) : '')
  // with a lens on, leaves outside it shrink toward the spine: zoom in there to see them full size
  timed.forEach((r, i) => {
    const [t0, t1] = span(i)
    r.classList.toggle('far', !!lens && (t1 <= lens.t0 || t0 >= lens.t1))
  })
  // Day and 24h are true time scales: the hours before the first task sit above the wake-up node, so wake up is
  // at its own time on the scale instead of pinned to the top (Activity keeps its compressed layout)
  const capS = document.getElementById('capS'),
    dbEl = document.getElementById('dayBefore')
  if (capS && dbEl) {
    if (day || hr) {
      if (dbEl.nextElementSibling !== capS) capS.before(dbEl)
    } else if (dbEl.nextElementSibling !== list) list.before(dbEl)
  }
  // NOW at its true time on the spine: inside the empty stretch before the first task or after the finish (at its
  // exact height there), else between the leaves. When the past is folded away (play), it leads the spine.
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore'),
    da = document.getElementById('dayAfter')
  const yAt = (segs: Seg[]) => {
    const s = segs.find(g => now >= g.t0 && now <= g.t1)
    return s ? Math.round(s.y0 + ((now - s.t0) / Math.max(1, s.t1 - s.t0)) * (s.y1 - s.y0)) : null
  }
  if (nr && onToday) {
    const yb = db && !db.hidden && !fold ? yAt(before) : null,
      ya = da && !da.hidden && !fit && now >= last ? yAt(after) : null
    const band = yb !== null ? db! : ya !== null ? da! : null
    nr.classList.toggle('inBand', !!band)
    if (band) {
      if (nr.parentElement !== band) band.appendChild(nr)
      nr.style.top = (yb ?? ya) + 'px'
    } else {
      nr.style.removeProperty('top')
      if (fold && db) {
        if (nr.nextElementSibling !== db) db.before(nr)
      } else {
        if (nr.parentElement !== list) list.prepend(nr)
        placeNowRoot(list, rows)
      }
    }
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
      ...at(document.getElementById('wakeGap'), wakeGap),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
    ]
    renderSkyWash(list)
    bars()
    wallAt()
    // after a wheel zoom, keep the time that was under the pointer under it
    if (anchor) {
      const y2 = yIn(page, anchor.t)
      if (y2 !== null) jumpTo(y2 - anchor.cy)
    }
  }
  measure()
  if (was) {
    zoomFeel(flip, anchor ? anchor.cy : null)
    slide(rows, was)
  }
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
  if (!sec || S.set.sky === false || !page.length) {
    wash?.remove()
    return
  }
  const city = cityById(S.set.city)
  const t0 = page[0].t0,
    t1 = page[page.length - 1].t1
  const d = D()
  const dayStart = atDate('00:00', d.date || viewDate())
  const bounds = dayWakeBedBounds({
    dayStartMs: dayStart,
    wokeAt: d.wokeAt,
    wakeTime: wakeTimePref(),
    bedMs: bedOf(d),
    bedtime: S.set.bedtime,
  })
  const stops = city
    ? skyGradientStops(t0, t1, city)
    : syntheticSkyStops(t0, t1, bounds.wakeMin, bounds.bedMin)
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
  const prevSeam = document.getElementById('prevDaySeam')
  const capS = document.getElementById('capS')
  const db = document.getElementById('dayBefore')
  const da = document.getElementById('dayAfter')
  const capE = document.getElementById('capE')
  const capB = document.getElementById('capB')
  const nextSeam = document.getElementById('nextDaySeam')
  // the sky starts at whatever is highest: in day/24h the earlier hours sit above wake up now
  const topEl = [prevSeam, capS, db && !db.hidden ? db : null, list]
    .filter((e): e is HTMLElement => !!e && e.getBoundingClientRect().height > 0)
    .reduce((a, b) => (b.getBoundingClientRect().top < a.getBoundingClientRect().top ? b : a), list)
  const botEl = nextSeam || capB || capE || (da && !da.hidden ? da : list)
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
  // the trunk's x inside the section, so the sky leaves a clear lane down it
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const nr = node.getBoundingClientRect()
    wash.style.setProperty('--sx', Math.round(nr.left + nr.width / 2 - sr.left) + 'px')
  }
  wash.style.setProperty('--st', top + 'px')
  wash.style.setProperty('--sh', h + 'px')
  wash.style.setProperty('--sky-grad', 'linear-gradient(180deg,' + parts.join(',') + ')')
  // the sky is alive: a light band and the sun (or, after dark, the finish character as the moon) ride at NOW
  const now = Date.now()
  const yNow = isViewingToday() ? yIn(page, now) : null
  const phase = (
    city ? skyGradientStops(now, now, city) : syntheticSkyStops(now, now, bounds.wakeMin, bounds.bedMin)
  )[0].phase
  paintOrb(wash, yNow === null ? null : yNow - secTopPage - top, h, phase)
}

/** Re-paint the sky from the clock alone (no render): called every minute so it follows real time. */
export function refreshSky() {
  const list = document.getElementById('list')
  if (!list || S.dragging || !page.length) return
  renderSkyWash(list)
}

/** The sun / moon on the sky at NOW, and a faint band of light across the tree there. */
function paintOrb(wash: HTMLElement, y: number | null, h: number, phase: 'day' | 'dawn' | 'dusk' | 'night') {
  let orb = wash.querySelector<HTMLElement>(':scope > .skyOrb'),
    band = wash.querySelector<HTMLElement>(':scope > .skyNow')
  if (y === null || y < 0 || y > h) {
    orb?.remove()
    band?.remove()
    return
  }
  if (!band) {
    band = document.createElement('i')
    band.className = 'skyNow'
    wash.appendChild(band)
  }
  if (!orb) {
    orb = document.createElement('span')
    orb.className = 'skyOrb'
    wash.appendChild(orb)
  }
  const top = Math.round(y / 4) * 4 // whole pixel steps
  band.style.top = top + 'px'
  orb.style.top = top + 'px'
  const moon = phase === 'night' || phase === 'dusk'
  if (orb.dataset.phase !== phase) {
    orb.dataset.phase = phase
    orb.classList.toggle('moon', moon)
    orb.innerHTML = ''
    if (moon) {
      const id = effectiveSpriteId('finish', S.set.finishSprite, currentXP().level, isUnlockAll())
      const spr = document.createElement('span')
      spr.className = 'spr'
      orb.appendChild(spr)
      mountSprite(spr, getSpriteArt(id, 'finish'))
    } else orb.innerHTML = '<i class="sun" aria-hidden="true"></i>'
  }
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

/** Ctrl/Cmd + mouse wheel (or trackpad pinch) over the tree zooms between Activity / Day / 24h scales. */
let stepAt = 0
let pinching = false
let pinchD0 = 0
const PINCH_ZOOM_IN = 1.25
const PINCH_ZOOM_OUT = 0.8
const ZOOM_DEBOUNCE_MS = 400

function stepZoom(deltaDir: 1 | -1, cx: number, cy: number) {
  if (Date.now() - stepAt < ZOOM_DEBOUNCE_MS) return
  const i = LEVELS.indexOf(level()) + deltaDir
  if (i < 0 || i >= LEVELS.length) return
  stepAt = Date.now()
  const t = tIn(page, cy + scrollY)
  if (t !== null) anchor = { t, cy }
  pulse(cx, cy, deltaDir < 0)
  setLevel(LEVELS[i])
}

function onWheel(e: WheelEvent) {
  if (!(e.target as HTMLElement).closest?.('#list, .dayEdge, .planSec')) return
  // Plain scroll wheel always scrolls the page vertically (never trapped near the spine).
  // Only Ctrl/Cmd + wheel (and trackpad pinch, emitted with ctrlKey: true) steps between scales.
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  if (Math.abs(e.deltaY) < 1) return
  stepZoom(e.deltaY > 0 ? 1 : -1, e.clientX, e.clientY)
}

function touchDist(a: Touch, b: Touch) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

/** Mobile 2-finger pinch zoom over `#list` / `.planSec` (ratio > 1.25 zooms in, < 0.80 zooms out). */
function bindPinch() {
  document.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length !== 2) return
      const target = e.target as HTMLElement | null
      if (!target?.closest?.('#list, .planSec, .dayEdge')) return
      pinching = true
      pinchD0 = touchDist(e.touches[0], e.touches[1])
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length !== 2 || !pinching || pinchD0 <= 0) return
      e.preventDefault()
      const dist = touchDist(e.touches[0], e.touches[1])
      const ratio = dist / pinchD0
      if (ratio > PINCH_ZOOM_IN || ratio < PINCH_ZOOM_OUT) {
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2
        const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2
        // Spread fingers apart (> 1.25) -> zoom IN (-1: 24h -> day -> activity); pinch together (< 0.80) -> zoom OUT (+1)
        stepZoom(ratio > PINCH_ZOOM_IN ? -1 : 1, cx, cy)
        pinchD0 = dist
      }
    },
    { passive: false },
  )
  const endPinch = (e: TouchEvent) => {
    if (e.touches.length < 2) {
      pinching = false
      pinchD0 = 0
    }
  }
  document.addEventListener('touchend', endPinch, { passive: true })
  document.addEventListener('touchcancel', endPinch, { passive: true })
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
    .querySelectorAll<HTMLButtonElement>('#zoomSw button[data-z]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.z === level())))
}

/** Play mode: switch between the compact overview and the spine to scale. */
export function bindScaleBtn() {
  document
    .querySelectorAll<HTMLButtonElement>('#zoomSw button[data-z]')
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
  bindPinch()
  bindWall()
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

/**
 * Switching scale reads as a zoom: the whole tree eases in from slightly smaller (zooming in) or larger (zooming
 * out), centred on the pointer (wheel / pinch) or on NOW, while the leaves slide to their new places (slide()).
 */
function zoomFeel(dir: number, pointerY: number | null) {
  if (S.RM || !dir) return
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (!sec) return
  const r = sec.getBoundingClientRect()
  const ny = nowY()
  const y =
    pointerY !== null ? pointerY - r.top : ny !== null ? ny - scrollY - r.top : innerHeight / 2 - r.top
  const oy = Math.round(Math.max(0, Math.min(r.height, y)))
  sec.style.transformOrigin = '50% ' + oy + 'px'
  const a = sec.animate(
    [
      { scale: dir > 0 ? '0.94' : '1.06', opacity: 0.55 },
      { scale: '1', opacity: 1 },
    ],
    { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' },
  )
  a.onfinish = a.oncancel = () => (sec.style.transformOrigin = '')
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
  seamPull = 0,
  seamDir: 'down' | 'up' | null = null,
  seamFade = 0,
  placed = '',
  placedAt = 0,
  userScrolled = false,
  lastProgScroll = 0
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
/** Gentle pull threshold past NOW: light friction in edit mode, deliberate checkpoint in play mode. */
const pullMax = () => (isPlay() ? 220 : 80)
/** Pull threshold at the top/bottom day seam before crossing Today ↔ Tomorrow. */
const SEAM_PULL_MAX = 160

function jumpTo(top: number) {
  lastProgScroll = Date.now()
  scrollTo({ top, behavior: 'instant' as ScrollBehavior })
}

/** Where NOW is on the page: `#nowRoot` itself whenever visible, else its projected time on the scale. */
function nowY() {
  if (!isViewingToday()) return null
  const nr = document.getElementById('nowRoot')
  if (nr) {
    const r = nr.getBoundingClientRect()
    if (r.height > 0) return r.top + scrollY
  }
  return yIn(page, Date.now())
}

function wallAt() {
  const key = viewDate() + (isPlay() ? 'p' : 'e')
  if (!isViewingToday()) {
    wall = null
    open = false
    document.body.classList.remove('inPast', 'pastView')
    if (placed !== key) {
      placed = key
      placedAt = Date.now()
      userScrolled = false
      jumpTo(0)
    }
    return
  }
  // NOW at the top of the screen, just under the sticky header and plan bar
  const y = nowY()
  wall = y !== null ? Math.max(0, Math.round(y - headH() - 8)) : null
  // once per day and mode: open with NOW anchored at the top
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
const blocked = (dy: number) =>
  isViewingToday() && wall !== null && !open && !S.dragging && dy < 0 && scrollY + dy < wall

const atBottom = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 4

function drawSeamPull() {
  const next = document.getElementById('nextDaySeam')
  const prev = document.getElementById('prevDaySeam')
  const k = Math.min(1, seamPull / SEAM_PULL_MAX)
  if (next) {
    next.style.setProperty('--k', seamDir === 'down' ? String(k) : '0')
    next.classList.toggle('pulling', seamDir === 'down' && seamPull > 0)
  }
  if (prev) {
    prev.style.setProperty('--k', seamDir === 'up' ? String(k) : '0')
    prev.classList.toggle('pulling', seamDir === 'up' && seamPull > 0)
  }
}

function tugSeam(dir: 'down' | 'up', amount: number) {
  if (seamDir !== dir) {
    seamDir = dir
    seamPull = 0
  }
  seamPull = Math.max(0, seamPull + amount)
  drawSeamPull()
  clearTimeout(seamFade)
  if (seamPull >= SEAM_PULL_MAX) {
    seamPull = 0
    seamDir = null
    drawSeamPull()
    const to = dir === 'down' ? nextDayOf() : prevDayOf()
    if (to) navigateDay(to, dir)
    return
  }
  seamFade = window.setTimeout(() => {
    seamPull = 0
    seamDir = null
    drawSeamPull()
  }, 360)
}

function bindWall() {
  document.addEventListener(
    'wheel',
    e => {
      if (e.defaultPrevented || e.ctrlKey) return
      // vertical day-seam crossing at bottom of today or top of tomorrow
      if (!S.dragging && !S.preview) {
        if (e.deltaY > 0 && atBottom() && document.getElementById('nextDaySeam')) {
          tugSeam('down', Math.min(60, Math.abs(e.deltaY)) * 0.6)
          return
        }
        if (e.deltaY < 0 && scrollY <= 4 && !blocked(e.deltaY) && document.getElementById('prevDaySeam')) {
          tugSeam('up', Math.min(60, Math.abs(e.deltaY)) * 0.6)
          return
        }
      }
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
  document.addEventListener(
    'touchstart',
    e => {
      if (e.touches.length !== 1 || pinching) return
      ty = e.touches[0].clientY
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    e => {
      if (e.touches.length !== 1 || pinching) return
      const y = e.touches[0].clientY,
        dy = ty - y
      ty = y
      if (!S.dragging && !S.preview) {
        if (dy > 0 && atBottom() && document.getElementById('nextDaySeam')) {
          tugSeam('down', Math.min(60, Math.abs(dy)) * 0.8)
          return
        }
        if (dy < 0 && scrollY <= 4 && !blocked(dy) && document.getElementById('prevDaySeam')) {
          tugSeam('up', Math.min(60, Math.abs(dy)) * 0.8)
          return
        }
      }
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
  })
}

/**
 * Bedtime for the free stretch after the finish: the day's own (or the usual one), else 23:00 on the viewed day.
 * A plan that runs past bedtime (or past midnight) never borrows the next night's bedtime: there is no free stretch
 * (null in Overview), or a short one to scale.
 */
function bedtime(after: number, overview = false): number | null {
  const d = D()
  const b =
    bedOf(d) ??
    dayWakeBedBounds({
      dayStartMs: atDate('00:00', d.date || viewDate()),
      wokeAt: d.wokeAt,
      bedtime: '23:00',
    }).bedMs
  if (b > after) return b
  return overview ? null : after + 2 * HOUR
}

const span2 = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 6e4))
  return (m >= 60 ? Math.floor(m / 60) + 'h ' : '') + (m % 60) + 'm'
}

/** The finish: a cut across the tree where the plan ends, then free time down to bed. */
function cut(last: number, bed: number) {
  return (
    // the free stretch speaks through its green wash (toggle: "free" by the scale buttons), not a text label
    '<span class="finCut" data-free="' +
    span2(bed - last) +
    '" title="free until bed ' +
    hm(bed) +
    '"></span><span class="finWash" aria-hidden="true"></span>'
  )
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
    if (e.closest('#pastVeil, #quest, .lensBar, .zoomPulse, #list, .dayEdge, #skyWash')) return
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
  if (!isViewingToday()) {
    rows.forEach(r => {
      r.classList.remove('pastFold', 'pastWash')
    })
    return false
  }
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
