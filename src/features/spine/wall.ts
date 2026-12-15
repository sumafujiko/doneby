// Initial NOW scroll anchoring, sticky header measurement (headH), past-row folding/washing,
// passive Play-mode earlier-hours unfolding, and day-nav scroll hookup.
import { D, cur, dur, isPlay, isViewingToday, project, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { render } from '../render'
import { bindDayNav } from './dayNav'
import { scaleState, yIn } from './scaleState'

let wall: number | null = null,
  open = false,
  placed = '',
  placedAt = 0,
  userScrolled = false,
  lastProgScroll = 0

if ('scrollRestoration' in history) history.scrollRestoration = 'manual'

let headCache: [number, number] | null = null

/** Invalidate cached sticky header height (e.g. on resize, scale change, or day navigation). */
export function invalidateHeadCache(): void {
  headCache = null
}

/** True when the viewport is currently sitting near the initial NOW scroll anchor with past hours folded. */
export function isNearNowWall(): boolean {
  return !open && wall !== null && Math.abs(scrollY - wall) < 80
}

/** Current NOW scroll anchor target (px), or null when unavailable / off Today. */
export function getNowWall(): number | null {
  return wall
}

/** Reset scroll-anchoring flags when switching days. */
export function resetWallForDayNav(): void {
  placed = ''
  open = false
  userScrolled = false
  headCache = null
}

/** Mark today's earlier hours open when arriving at Today from below (scrolling up from tomorrow). */
export function openPastOnArrival(): void {
  open = true
  userScrolled = true
  if (isPlay()) document.body.classList.add('inPast')
}

export function jumpTo(top: number): void {
  lastProgScroll = Date.now()
  scrollTo({ top, behavior: 'instant' as ScrollBehavior })
}

/** Where NOW is on the page: `#nowRoot` itself whenever visible, else its projected time on the scale. */
export function nowY(): number | null {
  if (!isViewingToday()) return null
  const nr = document.getElementById('nowRoot')
  if (nr) {
    const r = nr.getBoundingClientRect()
    if (r.height > 0) return r.top + scrollY
  }
  return yIn(scaleState.page, Date.now())
}

/** Anchor Today with NOW cleanly below the sticky top bar + plan header; anchor other days at the top. */
export function wallAt(): void {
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

/** Bind full-width weighted day navigation and passive scroll listener for Play-mode earlier-hours folding. */
export function bindWall(opts: {
  navigateDay: (targetDate: string, dir: 'up' | 'down') => void
  prevDay: () => string | null
  nextDay: () => string | null
}): void {
  bindDayNav({
    navigateDay: opts.navigateDay,
    prevDay: opts.prevDay,
    nextDay: opts.nextDay,
    isBlocked: () => scaleState.pinching || S.dragging || S.preview,
  })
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

/** Unfold or fold the past, keeping now where it is on screen. */
export function setOpen(v: boolean): void {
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

/** The height of what stays stuck at the top of the screen once scrolled (header, plan bar). */
export function headH(): number {
  if (headCache && Date.now() - headCache[1] < 2000) return headCache[0]
  const bars: [number, number][] = []
  document.querySelectorAll<HTMLElement>('body *').forEach(e => {
    if (e.closest('.dayNavBanner, #pastVeil, #quest, .zoomPulse, #list, .dayEdge, #skyWash')) return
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
export function markPast(rows: HTMLElement[]): boolean {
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
