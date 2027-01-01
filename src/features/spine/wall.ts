// Initial NOW scroll anchoring, sticky header measurement (headH), past-row folding/washing,
// the "earlier today" button that unfolds them in Play, and day-nav scroll hookup.
import { D, cur, dur, isPlay, isViewingToday, project, viewDate } from '../../core/plan'
import { S, isListTab } from '../../core/state'
import { render } from '../render'
import { t } from '../settings/lang'
import { bindDayNav } from './dayNav'
import { level, scaleState, yIn } from './scaleState'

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

/** Play opens at its top. After a long morning the finished tasks fill Focus's tree: then now is a little above the middle. */
const playWall = (y: number) =>
  scaleState.viewOnly && y > innerHeight * 0.75 ? Math.round(y - innerHeight * 0.4) : 0
/** Show Focus's tree from there (it was just opened, or drawn in another scale). */
export function toPlayWall(): void {
  const y = nowY()
  jumpTo(y === null ? 0 : playWall(y))
}

/** Open Today in Play at the top of the page (done by, the NOW card, then the tree); in Edit with NOW just below the
 * sticky header; other days at the top. */
export function wallAt(): void {
  if (isListTab() || S.screen === 'inventory' || S.screen === 'stats') return
  const play = isPlay(),
    key = viewDate() + (play ? 'p' : 'e')
  document.body.classList.remove('pastView')
  if (placed !== key) headCache = null // another page has another header
  if (!isViewingToday()) {
    wall = null
    open = false
    if (placed !== key) {
      placed = key
      placedAt = Date.now()
      userScrolled = false
      jumpTo(0)
    }
    return
  }
  const y = nowY()
  wall = y === null ? null : play ? playWall(y) : Math.max(0, Math.round(y - headH() - 8))
  // once per day and mode, and again while the first layout settles, unless the person has already scrolled
  if (wall !== null && (placed !== key || (!userScrolled && !open && Date.now() - placedAt < 1500))) {
    if (placed !== key) {
      placedAt = Date.now()
      userScrolled = false
    }
    placed = key
    jumpTo(wall)
  }
}

const showSwitch = (on: boolean) => document.documentElement.classList.toggle('rowAway', !on)

/** Bind full-width weighted day navigation, and note when the person scrolls (so the page is never re-anchored). */
export function bindWall(opts: {
  navigateDay: (targetDate: string, dir: 'up' | 'down', pulled?: boolean) => void
  prevDay: () => string | null
  nextDay: () => string | null
}): void {
  bindDayNav({
    navigateDay: opts.navigateDay,
    prevDay: opts.prevDay,
    nextDay: opts.nextDay,
    isBlocked: () => scaleState.pinching || S.dragging || S.preview,
  })
  let from = 0
  addEventListener(
    'scroll',
    () => {
      const byHand = Date.now() - lastProgScroll > 120
      if (byHand) userScrolled = true
      // on a phone the switch under Edit's header makes room while reading on; a scroll up or a jump brings it back
      if (!byHand || scrollY < 40) showSwitch(true)
      else if (Math.abs(scrollY - from) < 12) return
      else showSwitch(scrollY < from)
      from = scrollY
    },
    { passive: true },
  )
}

/** Show or hide what is already over (Play). The button that was pressed stays where it is on screen. */
export function setOpen(v: boolean): void {
  if (open === v) return
  const at = () => document.getElementById('pastMore')?.getBoundingClientRect().top ?? null
  const before = at()
  open = v
  userScrolled = true
  render()
  const after = at()
  if (before !== null && after !== null) jumpTo(scrollY + after - before)
}

/**
 * Play folds finished and passed leaves away. This button between wake up and NOW says so and brings them back:
 * they only ever appear when asked for, never from scrolling.
 */
export function syncPastMore(list: HTMLElement, rows: HTMLElement[]): void {
  let b = document.getElementById('pastMore') as HTMLButtonElement | null
  const folded = open || rows.some(r => r.classList.contains('pastFold')),
    n =
      isPlay() && !isListTab() && !scaleState.viewOnly && level() !== 'day' && folded
        ? rows.filter(r => r.dataset.gone).length
        : 0
  if (!n) {
    b?.remove()
    return
  }
  if (!b) {
    b = document.createElement('button')
    b.id = 'pastMore'
    b.type = 'button'
    b.className = 'pastMore'
    b.onclick = () => setOpen(!open)
  }
  b.setAttribute('aria-expanded', String(open))
  b.textContent = open ? t('hideEarlier') : t('showEarlier').replace('{n}', String(n))
  if (b.nextElementSibling !== list) list.before(b)
}

/** What can stay stuck at the top over the whole width. Named, so that not every element of the page is asked. */
const BARS = '.top, #subBar, #editBar, .planSec > .sh, .planSec > .planRow'
/** The height of what stays stuck at the top of the screen once scrolled (header, plan bar). */
export function headH(): number {
  if (headCache && Date.now() - headCache[1] < 2000) return headCache[0]
  const bars: [number, number][] = []
  document.querySelectorAll<HTMLElement>(BARS).forEach(e => {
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
 * The past: leaves done, or over before now (not the running one). In play mode they are folded away until asked
 * for (focus is on what's ahead); in edit mode they stay, under a gradient wash. Returns whether it is folded.
 */
export function markPast(rows: HTMLElement[]): boolean {
  if (!isViewingToday()) {
    rows.forEach(r => {
      delete r.dataset.gone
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
    // 24h shows the whole day, always, and so does the tree of Focus: there finished tasks only get smaller
    fold = play && !open && !scaleState.viewOnly && level() !== 'day'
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
    if (gone) r.dataset.gone = '1'
    else delete r.dataset.gone
    // a fixed time that went by isn't finished: it stays in view, at full strength
    const missed = gone && it!.status !== 'done' && typeof it!.at === 'number'
    r.classList.toggle('pastFold', fold && gone && !missed)
    r.classList.toggle('pastWash', !play && gone && !missed)
  })
  return fold
}
