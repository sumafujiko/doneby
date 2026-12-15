// The spine at three scales (24h default in Edit & across days, Day wake->bed, and Activity in Play/preview):
// - 24h (`day`, default in Edit & day navigation): complete 00:00-24:00 timeline fitted cleanly to the screen height.
// - Day (`hour`): proportional wake-up through bedtime (`wokeAt`/`wakeTime` -> `bedOf`/`bedtime`, fallback 07:00 -> 23:00).
// - Activity (`fit`, default in Play & preview): NOW anchored at top, active/upcoming leaves spaced through the centre, FINISH at bottom.
// Also paints the continuous looping `#skyWash` (city solar times or synthetic wake/bed fallback unless sky === false),
// localized fog clearing (`fog.ts`), desktop Ctrl/Cmd+wheel + mobile 2-finger pinch zoom, and full-width weighted day navigation (`dayNav.ts`).
import {
  D,
  LIVE_DATE,
  bedOf,
  cur,
  dayAnchor,
  dayFree,
  dur,
  isPlay,
  isViewingToday,
  project,
  tomorrowDate,
  viewDate,
} from '../../core/plan'
import { S } from '../../core/state'
import { firstDayDate, saveSet, switchViewDate } from '../../core/store'
import { neighbourDays, shiftDate } from '../../core/history'
import { cityById, skyGradientStops, syntheticSkyStops } from '../../core/sun'
import { atDate, hm } from '../../core/time'
import { buildClockTicks, type TickAnchor } from '../../core/ticks'
import {
  afterRange,
  computeDayScaleLayout,
  computeOverviewLayout,
  dayWakeBedBounds,
  dayWindowBounds,
  resolveScaleLevel,
  type TimeSpan,
} from '../../core/timeline'
import { $, esc } from '../../core/util'
import { leafSpanPx } from '../../core/size'
import { effectiveSpriteId } from '../../core/sprites'
import { mountSprite } from '../../fx/sprite'
import { currentXP, isUnlockAll } from '../xp/xp'
import { bindDayNav, resetDayNavPull, shouldShowNowMarker, syncDayNav } from './dayNav'
import { clearSkyFogMask, updateSkyFogMask } from './fog'
import { getSpriteArt } from './sprites'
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
 * Three ways to see the day (Settings.zoom):
 * - day (24h): default in Edit mode and across past/future day navigation.
 * - hour (Day): proportional wake-up through bedtime.
 * - fit (Activity): default in Play mode and active plan preview/playback (manual switch always available).
 */
export const LEVELS = ['fit', 'hour', 'day'] as const
export type Level = (typeof LEVELS)[number]

/** Manual scale override chosen via #zoomSw or zoom gesture for the current viewDate + mode context. */
let manualZoom: Level | null = null
let manualCtx = ''
/** True after crossing days via navigateDay so day navigation lands cleanly on the default 24h scale. */
let navigatedDay = false

const scaleCtxKey = () => viewDate() + ':' + (S.preview ? 'preview' : isPlay() ? 'play' : 'edit')

/** Active timeline scale for the current mode and viewed day. */
export const level = (): Level =>
  resolveScaleLevel({
    saved: S.set.zoom,
    manual: manualCtx === scaleCtxKey() ? manualZoom : null,
    isPlay: isPlay(),
    isPreview: S.preview,
    isToday: isViewingToday(),
    hasItems: D().items.some(i => i.status !== 'dropped'),
    navigated: navigatedDay,
  })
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

interface TickRenderOpts {
  dayStartMs: number
  dayEndMs: number
  anchors: TickAnchor[]
  excludeStart?: boolean
  excludeEnd?: boolean
  hasBefore?: boolean
  hasAfter?: boolean
}

function ticks(segs: Seg[], from: number, to: number, opts: TickRenderOpts) {
  const list = buildClockTicks({
    segs,
    from,
    to,
    dayStartMs: opts.dayStartMs,
    dayEndMs: opts.dayEndMs,
    anchors: opts.anchors,
    excludeStart: opts.excludeStart,
    excludeEnd: opts.excludeEnd,
    hasBefore: opts.hasBefore,
    hasAfter: opts.hasAfter,
  })
  let h = ''
  for (const tk of list) {
    const y = Math.round(tk.y)
    if (tk.kind === 'major') {
      h += '<i class="tk tk-major" style="top:' + y + 'px"><b>' + tk.label + '</b></i>'
    } else if (tk.kind === 'minor') {
      h += '<i class="tk tk-minor" style="top:' + y + 'px"></i>'
    } else {
      const src = tk.source ? ' tk-src-' + tk.source : ''
      h += '<i class="tk tk-dyn' + src + '" style="top:' + y + 'px"><b>' + tk.label + '</b></i>'
    }
  }
  return h
}

/** An empty stretch of the day (before the plan or after it), drawn smaller, that adds a task where tapped. */
function edge(
  id: string,
  t0: number,
  t1: number,
  before: boolean,
  ppm: number,
  tickOpts: TickRenderOpts,
  extra = '',
  /** for a stretch below the plan: the node it hangs under (finish for the free tail, bedtime for the night) */
  under: Element | null = null,
): Seg[] {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('div')
    el.id = id
    el.className = 'dayEdge'
    el.setAttribute('role', 'button')
    el.tabIndex = 0
    const list = $('list')
    if (before) list.before(el)
    else (under ?? list).after(el)
  } else if (!before && under && under.nextElementSibling !== el) under.after(el)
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
    ticks(segs, t0, t1, tickOpts) +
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

/** The day after the one on the spine, while that is no later than tomorrow; else null. */
export const nextDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).next
/** The day before the one on the spine, back to the oldest saved day; else null. */
export const prevDayOf = (date = viewDate()) => neighbourDays(date, LIVE_DATE, firstDayDate()).prev

/**
 * Move the spine to another day: any saved day back to the first one, today, or tomorrow.
 * Going down lands at the top of the next day; going up lands at the bottom of the day before,
 * so the scroll feels continuous. Past days are view-only on the tree.
 */
export function navigateDay(targetDate: string, dir?: 'down' | 'up') {
  const tmr = tomorrowDate(),
    first = firstDayDate()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate) || targetDate > tmr) return
  if (targetDate < LIVE_DATE && (!first || targetDate < first)) return
  if (targetDate === viewDate() || S.preview) return
  const direction = dir ?? (targetDate > viewDate() ? 'down' : 'up')
  switchViewDate(targetDate)
  manualZoom = null
  manualCtx = ''
  navigatedDay = true
  S.rowCache.clear()
  placed = ''
  open = false
  userScrolled = false
  headCache = null
  resetDayNavPull(true)
  render()
  syncDayNav()
  if (targetDate === LIVE_DATE) questSignal('today')
  else if (targetDate === tmr) questSignal('tomorrow')
  // going up lands at the bottom of the earlier day, going down at its top;
  // today going up opens its earlier hours instead of snapping back to NOW
  if (direction === 'up')
    requestAnimationFrame(() => {
      if (isViewingToday()) {
        open = true
        userScrolled = true
        if (isPlay()) document.body.classList.add('inPast')
      }
      jumpTo(document.documentElement.scrollHeight)
    })
  else if (!isViewingToday()) jumpTo(0)
  // the new day slides in cleanly from the direction crossed
  const sec = document.querySelector<HTMLElement>('.planSec')
  if (sec && !S.RM) {
    const from = direction === 'down' ? '72px' : '-72px'
    sec.animate(
      [
        { translate: '0 ' + from, opacity: 0, filter: 'brightness(0.55)' },
        { offset: 0.4, opacity: 0.75, filter: 'brightness(0.8)' },
        { translate: '0 0', opacity: 1, filter: 'none' },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }
}

export const goToTomorrow = () => navigateDay(tomorrowDate(), 'down')
export const goToToday = () => navigateDay(LIVE_DATE, LIVE_DATE > viewDate() ? 'down' : 'up')

/** Strictly guard `#nowRoot` to Today only (including Play-first unstarted Today); remove immediately on past/future days. */
function syncNowRootForView(list: HTMLElement, rows: HTMLElement[]) {
  const onToday = isViewingToday()
  const d = D()
  const play = isPlay()
  const playReady = onToday && play && !d.startedAt && rows.length > 0
  const allow =
    playReady ||
    shouldShowNowMarker({
      viewDate: viewDate(),
      liveDate: LIVE_DATE,
      hasVisibleItems: rows.length > 0,
      isPlayMode: play,
      isStarted: !!d.startedAt,
      hasCurrentTask: !!cur(),
    })
  if (!allow) {
    document.getElementById('nowRoot')?.remove()
    return
  }
  if (playReady && !document.getElementById('nowRoot')) {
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
    const firstTodo = rows.find(r => !r.classList.contains('done')) || rows[0]
    list.insertBefore(nr, firstTodo)
  }
}

/** Read optional wakeTime preference safely without coupling to Phase 5 Settings additions. */
const wakeTimePref = () => (S.set as { wakeTime?: string }).wakeTime

/** Lay the rows out for the active timeline scale (Activity, Day wake->bed, or 24h), after every render. */
export function applyScale() {
  const list = document.getElementById('list')
  if (!list || S.dragging) return
  syncDayNav()
  // nothing planned yet: no ruler, sky wash, or empty hours — just the way to add the first task
  const on = !S.preview && !!list.querySelector(':scope > .row[data-id]')
  paintSw()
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
    document.querySelectorAll('.dayEdge, #zoomBar, .lensBar, #skyWash, #freeBands').forEach(e => e.remove())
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
  const dayDate = d.date || viewDate()
  const dayStart = atDate('00:00', dayDate)
  const dayEnd = atDate('00:00', shiftDate(dayDate, 1))
  const fallbackAnchor = onToday ? now : dayAnchor(d, now)
  const first = timed.length ? span(0)[0] : fallbackAnchor,
    last = timed.length ? span(timed.length - 1)[1] : first
  const refNow = onToday ? now : Math.min(first, fallbackAnchor)
  // First active/upcoming task start (for Activity scale framing when earlier past tasks sit above NOW)
  const firstActiveRow = timed.find(r => !r.classList.contains('pastWash'))
  const firstActiveStart = firstActiveRow ? p.map[firstActiveRow.dataset.id!] : null
  // bedtime only where it really is after the finish (a plan running past bedtime has no free tail)
  const bed = bedtime(last, true)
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
        clampStart: onToday ? undefined : dayStart,
        clampEnd: onToday ? undefined : dayEnd,
      })
    : null
  const win = dayWindowBounds({
    dayStartMs: dayStart,
    dayEndMs: dayEnd,
    firstStart: first,
    lastEnd: last,
    bedMs: bed,
    isToday: onToday,
    level: lv,
    overviewBefore: ov?.beforeStart,
    overviewAfter: ov?.afterEnd,
    dayScaleBefore: ds?.beforeStart,
    dayScaleAfter: ds?.afterEnd,
    folded: fold,
    refNow,
  })
  // Activity (`fit`): planned span; Day (`hour`): wake->bed awake span; 24h (`day`): bounded 00:00-24:00 (or past-midnight bed on today)
  const daySpanMin = Math.max(1440, (win.viewEnd - dayStart) / 60_000),
    dayP = Math.max(0.15, (innerHeight - headH() - 90) / daySpanMin),
    rowP = fit ? ov!.ppm : hr ? ds!.ppm : dayP,
    beforeP = fit ? ov!.beforePpm : hr ? ds!.ppm : dayP,
    afterP = fit ? ov!.afterPpm : hr ? ds!.ppm : dayP

  // Collect off-interval clock anchors for dynamic timestamps (markers > tasks > breaks)
  const tickAnchors: TickAnchor[] = []
  if (onToday) tickAnchors.push({ t: now, source: 'marker' })
  if (timed.length) tickAnchors.push({ t: last, source: 'marker' })
  if (bed !== null) tickAnchors.push({ t: bed, source: 'marker' })
  if (typeof d.wokeAt === 'number' && isFinite(d.wokeAt)) tickAnchors.push({ t: d.wokeAt, source: 'marker' })
  const dayGap = d.gap ?? 5
  timed.forEach((r, i) => {
    const it = byId.get(r.dataset.id!)!
    const [s0, slotEnd] = span(i)
    const taskEnd = Math.min(slotEnd, s0 + dur(it) * 6e4)
    tickAnchors.push({ t: s0, source: 'task' })
    if (i + 1 < timed.length && slotEnd - taskEnd >= 10 * 60_000) {
      tickAnchors.push({ t: taskEnd, source: 'task' })
    }
    if (i > 0 && !(typeof it.at === 'number' && isFinite(it.at))) {
      const brkMin = it.gb ?? dayGap
      if (brkMin > 0) tickAnchors.push({ t: s0 - brkMin * 60_000, source: 'break' })
    }
  })

  // Each row spans from its task's start to the next task's start (last one to finish).
  // In Activity (`fit`) and Day (`hour`), minHeight preserves every leaf's readable card height (never crushing it).
  timed.forEach((r, i) => {
    const [t0, t1] = span(i),
      px = lens ? lensPx(t0, t1, lens, LENS_PPM, 0) : ((t1 - t0) / 6e4) * rowP
    r.style.minHeight = px > 0 ? Math.round(px) + 'px' : ''
    // Day and 24h: the leaf is as tall as its OWN length (a 7h leaf is 7x a 1h leaf), not the time until the next
    // leaf: the rest of the row is the free gap. Activity keeps size heights.
    if (day || hr) {
      const it = byId.get(r.dataset.id!)!,
        e = Math.min(t1, t0 + dur(it) * 6e4),
        own = lens ? lensPx(t0, e, lens, LENS_PPM, 0) : ((e - t0) / 6e4) * rowP
      r.style.setProperty('--dh', leafSpanPx(own, day ? 'day' : 'hour') + 'px')
      r.classList.toggle('slim', own < 40)
    } else {
      r.style.removeProperty('--dh')
      r.classList.remove('slim')
    }
  })
  if (!hrs) {
    hrs = document.createElement('div')
    hrs.id = 'hours'
    hrs.setAttribute('aria-hidden', 'true')
  }
  if (hrs.parentElement !== list) list.appendChild(hrs)

  // finish → bed hangs under the finish node and ends at bedtime (bounded to 24:00 on past/future days);
  // the rest of the view (24h: to midnight) runs on under the bedtime node as night
  const ar = afterRange(win.afterStart, bed, win.viewEnd, win.boundEnd),
    free = dayFree(),
    hasBeforeEdge = win.beforeEnd > win.viewStart && beforeP > 0,
    hasPlanSegs = timed.length > 0,
    hasAfterEdge = ar.toBed.t1 > ar.toBed.t0 && afterP > 0,
    hasNightEdge = ar.night.t1 > ar.night.t0 && afterP > 0,
    baseTickOpts = { dayStartMs: dayStart, dayEndMs: dayEnd, anchors: tickAnchors },
    before = edge('dayBefore', win.viewStart, win.beforeEnd, true, beforeP, {
      ...baseTickOpts,
      excludeStart: false,
      excludeEnd: hasPlanSegs,
      hasBefore: false,
      hasAfter: hasPlanSegs || hasAfterEdge || hasNightEdge,
    }),
    after = edge(
      'dayAfter',
      ar.toBed.t0,
      ar.toBed.t1,
      false,
      afterP,
      {
        ...baseTickOpts,
        excludeStart: hasPlanSegs || hasBeforeEdge,
        excludeEnd: false,
        hasBefore: hasPlanSegs || hasBeforeEdge,
        hasAfter: hasNightEdge,
      },
      bed && bed > last + 60_000 ? cut(last, bed, free.totalMin) : '',
      document.getElementById('capE'),
    ),
    night = edge(
      'dayNight',
      ar.night.t0,
      ar.night.t1,
      false,
      afterP,
      {
        ...baseTickOpts,
        excludeStart: hasPlanSegs || hasAfterEdge || hasBeforeEdge,
        excludeEnd: false,
        hasBefore: hasPlanSegs || hasAfterEdge || hasBeforeEdge,
        hasAfter: false,
      },
      '',
      document.getElementById('capB'),
    )
  // with a lens on, leaves outside it shrink toward the spine: zoom in there to see them full size
  timed.forEach((r, i) => {
    const [t0, t1] = span(i)
    r.classList.toggle('far', !!lens && (t1 <= lens.t0 || t0 >= lens.t1))
  })
  // NOW leads the spine above #dayBefore when folded (play) or when all tasks are pinned in the future (today only)
  const nr = document.getElementById('nowRoot'),
    db = document.getElementById('dayBefore')
  const leadBefore =
    onToday &&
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
    hrs!.innerHTML = ticks(segs, first, last, {
      ...baseTickOpts,
      excludeStart: false,
      excludeEnd: false,
      hasBefore: hasBeforeEdge,
      hasAfter: hasAfterEdge || hasNightEdge,
    })
    const at = (el: HTMLElement | null, ss: Seg[]) => {
      if (!el || el.hidden || !ss.length) return []
      const top = el.getBoundingClientRect().top + scrollY
      return ss.map(s => ({ ...s, y0: s.y0 + top, y1: s.y1 + top }))
    }
    page = [
      ...at(document.getElementById('dayBefore'), before),
      ...at(list, segs),
      ...at(document.getElementById('dayAfter'), after),
      ...at(document.getElementById('dayNight'), night),
    ]
    renderFreeBands(list, free.windows)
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
    clearSkyFogMask(wash)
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
  const capS = document.getElementById('capS')
  const db = document.getElementById('dayBefore')
  const da = document.getElementById('dayAfter')
  const capE = document.getElementById('capE')
  const capB = document.getElementById('capB')
  const topEl = capS && capS.getBoundingClientRect().height > 0 ? capS : db && !db.hidden ? db : list
  const dn = document.getElementById('dayNight')
  const botEl = (dn && !dn.hidden ? dn : null) || capB || capE || (da && !da.hidden ? da : list)
  const top = Math.max(0, Math.round(topEl.getBoundingClientRect().top - sr.top))
  const bot = Math.round(botEl.getBoundingClientRect().bottom - sr.top)
  const h = Math.max(0, bot - top)
  if (h < 16) {
    clearSkyFogMask(wash)
    wash.remove()
    return
  }
  const parts = stops.map(s => {
    const yp = yIn(page, s.t)
    const yl = yp !== null ? yp - secTopPage - top : s.pos * h
    return s.color + ' ' + Math.round(Math.max(0, Math.min(h, yl))) + 'px'
  })
  // the trunk's x inside the full-bleed sky wash (also at 390px and when the side list panel shifts the tree left)
  const wr = wash.getBoundingClientRect()
  const node = document.querySelector<HTMLElement>('.capE i')
  if (node) {
    const nr = node.getBoundingClientRect()
    wash.style.setProperty('--sx', Math.round(nr.left + nr.width / 2 - wr.left) + 'px')
  }
  const orbR = Math.max(16, Math.round(wr.right - sr.right + 16))
  wash.style.setProperty('--orb-r', orbR + 'px')
  wash.style.setProperty('--st', top + 'px')
  wash.style.setProperty('--sh', h + 'px')
  wash.style.setProperty('--sky-grad', 'linear-gradient(180deg,' + parts.join(',') + ')')
  // the sky is alive strictly on Today: a light band and the sun/moon ride at NOW; past & future days stay static
  const now = Date.now()
  const onToday = isViewingToday()
  const yNow = onToday ? yIn(page, now) : null
  const phase = (
    city ? skyGradientStops(now, now, city) : syntheticSkyStops(now, now, bounds.wakeMin, bounds.bedMin)
  )[0].phase
  paintOrb(wash, yNow === null ? null : yNow - secTopPage - top, h, phase)
  updateSkyFogMask(wash, sec)
}

/** Re-paint the sky from the clock alone (no render): called every minute so it follows real time. */
export function refreshSky() {
  const list = document.getElementById('list')
  if (!list || S.dragging || !page.length) return
  renderSkyWash(list)
}

/** The sun / moon on the sky at NOW (strictly Today only), and a faint band of light across the tree there. */
function paintOrb(wash: HTMLElement, y: number | null, h: number, phase: 'day' | 'dawn' | 'dusk' | 'night') {
  let orb = wash.querySelector<HTMLElement>(':scope > .skyOrb'),
    band = wash.querySelector<HTMLElement>(':scope > .skyNow')
  if (!isViewingToday() || y === null || y < 0 || y > h) {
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
  const prev = level()
  manualZoom = l
  manualCtx = scaleCtxKey()
  navigatedDay = false
  if (l === prev && l === S.set.zoom) return
  const wasAtNow = !open && wall !== null && Math.abs(scrollY - wall) < 80
  flip = LEVELS.indexOf(l) > LEVELS.indexOf(prev) ? -1 : 1
  S.set.zoom = l
  saveSet()
  paintSw()
  headCache = null
  applyScale()
  if (!anchor && wasAtNow && wall !== null) jumpTo(wall)
}

function paintSw() {
  const has = D().items.some(i => i.status !== 'dropped')
  document.querySelectorAll<HTMLButtonElement>('#zoomSw button').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.z === level()))
    // Activity spaces the day's activities: with none it has nothing to show
    if (b.dataset.z === 'fit') b.disabled = !has
  })
  document.getElementById('freeSw')?.setAttribute('aria-pressed', String(!!S.set.freeView))
}

/** Play mode: switch between the compact overview and the spine to scale. */
export function bindScaleBtn() {
  document
    .querySelectorAll<HTMLButtonElement>('#zoomSw button')
    .forEach(b => (b.onclick = () => setLevel(b.dataset.z as Level)))
  const fSw = document.getElementById('freeSw')
  if (fSw)
    fSw.onclick = () => {
      S.set.freeView = !S.set.freeView
      saveSet()
      paintSw()
      applyScale()
    }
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

// ---- Initial scroll anchoring & full-width weighted day navigation ----
// Today opens with NOW (`#nowRoot`) anchored cleanly below the sticky top bar + plan header without
// scroll-locking or red overscroll walls. Boundary overscroll (wheel + touch) is handled by `dayNav.ts`.
let wall: number | null = null,
  open = false,
  placed = '',
  placedAt = 0,
  userScrolled = false,
  lastProgScroll = 0
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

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
  document.body.classList.remove('pastView')
  if (!isViewingToday()) {
    wall = null
    open = false
    document.body.classList.remove('inPast')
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
    document.body.classList.remove('inPast')
    jumpTo(wall)
  }
}

function bindWall() {
  // Replace legacy #pastVeil / inline .daySeam overscroll with full-width weighted day navigation
  bindDayNav({
    navigateDay: (target, dir) => navigateDay(target, dir),
    prevDay: () => prevDayOf(),
    nextDay: () => nextDayOf(),
    isBlocked: () => pinching || S.dragging || S.preview,
  })
  // Passive scroll listener: unfold/refold Play mode's earlier hours smoothly without scroll locking
  addEventListener(
    'scroll',
    () => {
      if (Date.now() - lastProgScroll > 120) userScrolled = true
      if (!isViewingToday()) return
      if (userScrolled && !open && wall !== null && scrollY < wall - 16) {
        open = true
        if (isPlay()) document.body.classList.add('inPast')
      }
      const ny = nowY()
      if (open && ny !== null && scrollY > ny + 300) {
        setOpen(false)
        document.body.classList.remove('inPast')
      }
    },
    { passive: true },
  )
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
      wakeTime: wakeTimePref(),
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
function cut(last: number, bed: number, freeMin: number) {
  const total = Math.round(freeMin)
  const freeLbl = isViewingToday() ? ' free today' : ' free'
  return (
    '<span class="finCut"><span>' +
    span2(bed - last) +
    ' until bed' +
    (total > Math.round((bed - last) / 6e4) + 4 ? ' · <b>' + span2(total * 6e4) + freeLbl + '</b>' : '') +
    '</span></span>'
  )
}

/**
 * The optional free-time filter (Settings.freeView, the `free` toggle beside the scale switch): a light band over each
 * real free stretch of the day (core/timeline.ts freeWindows), at the same heights as the hour ruler. Off by default.
 */
function renderFreeBands(list: HTMLElement, windows: TimeSpan[]) {
  const sec = list.parentElement
  let host = document.getElementById('freeBands')
  if (!sec || !S.set.freeView || !windows.length || !page.length) {
    host?.remove()
    return
  }
  if (!host) {
    host = document.createElement('div')
    host.id = 'freeBands'
    host.setAttribute('aria-hidden', 'true')
    sec.appendChild(host)
  }
  const sr = sec.getBoundingClientRect()
  const hr = host.getBoundingClientRect()
  const top = sr.top + scrollY
  host.style.setProperty('--fb-x', Math.max(12, Math.round(sr.left - hr.left + 8)) + 'px')
  host.innerHTML = windows
    .map(w => {
      const y0 = yIn(page, w.t0),
        y1 = yIn(page, w.t1)
      if (y0 === null || y1 === null || y1 - y0 < 6) return ''
      return (
        '<i class="freeBand" style="top:' +
        Math.round(y0 - top) +
        'px;height:' +
        Math.round(y1 - y0) +
        'px"><span>free · ' +
        span2(w.t1 - w.t0) +
        '</span></i>'
      )
    })
    .join('')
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
    if (e.closest('.dayNavBanner, #pastVeil, #quest, .lensBar, .zoomPulse, #list, .dayEdge, #skyWash')) return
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
