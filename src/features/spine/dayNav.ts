// Full-width weighted overscroll / swipe day navigation & per-day live-state consistency helpers.
// Keeps previous-day (top) and next-day (bottom) full-width banners hidden off-screen by default,
// reveals them progressively with tactile non-linear friction on boundary overscroll (wheel + touch),
// smoothly springs back on early release, and preserves keyboard/a11y navigation.
import type { Day } from '../../core/types'
import { isFreeTime } from '../../core/freetime'
import { LIVE_DATE, isOpenTask, liveDay, title, tomorrowDate } from '../../core/plan'
import { S } from '../../core/state'
import { loadDay } from '../../core/store'
import { hm, hmin, parseLocalDate } from '../../core/time'
import { asElement } from './dom'
import { shortDay, t, tx } from '../settings/lang'

export type DayNavDir = 'up' | 'down'

export interface DayNavOptions {
  /** Navigate to a target YYYY-MM-DD date in direction 'up' (prev day) or 'down' (next day). */
  navigateDay: (targetDate: string, dir: DayNavDir, pulled?: boolean) => void
  /** Return the previous navigable date (YYYY-MM-DD) or null if at oldest saved day. */
  prevDay: () => string | null
  /** Return the next navigable date (YYYY-MM-DD) or null if at tomorrow. */
  nextDay: () => string | null
  /** Optional predicate returning true when vertical overscroll should be ignored (e.g. pinch/drag). */
  isBlocked?: () => boolean
}

export interface PullMetrics {
  raw: number
  /** Non-linear rubber-band progress in [0, 1] driving the full-width progress bar. */
  progress: number
  /** Banner reveal fraction in [0, 1] controlling off-screen slide translation. */
  reveal: number
  /** True once tactile friction passes the armed threshold (touch release commits; visual highlight). */
  armed: boolean
  /** True once raw pull reaches full commit threshold (wheel commits immediately). */
  ready: boolean
}

export interface NowMarkerGuardInput {
  viewDate: string
  liveDate: string
  hasVisibleItems: boolean
  isPlayMode: boolean
  isStarted: boolean
  hasCurrentTask: boolean
}

export interface DayCapStateInput {
  day: Pick<Day, 'date' | 'items' | 'startedAt' | 'wokeAt' | 'planStart' | 'plannedEnd'>
  viewDate: string
  liveDate: string
  projectedEndMs: number
  bedMs?: number
  freeTotalMin: number
  hasCurrentTask: boolean
}

export interface DayCapState {
  kind: 'past' | 'today' | 'future'
  isToday: boolean
  /** Wake breathing pulse is strictly Today-only (when unstarted). */
  animateWake: boolean
  /** Bedtime sleeping z-z-Z animation is strictly Today-only (when bedtime is set). */
  animateSleep: boolean
  /** Charged energy root glow is strictly Today-only (when started and all tasks done). */
  charged: boolean
  /** Resolved finish timestamp for this day, or null when no tasks / no historical finish recorded. */
  finishMs: number | null
  /** Clean cap finish label — never "--:--". */
  finishText: string
  /** Optional wake subtitle override for past/future days (empty string on Today to keep localized head text). */
  wakeSubText: string
  /** Whether this day has a bedtime configured. */
  bedHas: boolean
  /** Bedtime label (HH:MM, "+ bedtime", or "no bedtime" on past days). */
  bedText: string
  /** Free/over/before-bed comparison label, isolated to this day's own finish & bedtime. */
  bedSubText: string
  /** True only when this day's own finish exceeds this day's own bedtime. */
  bedOver: boolean
}

/** Edit mode stays on the viewed day by default: no edge scroll or swipe into other days (past days belong to History). */
export const EDIT_EDGE_DAY_NAV_DEFAULT = false

/** Raw overscroll units needed to reach 100% commit threshold (noticeable tactile weight). */
export const DAY_NAV_THRESHOLD = 260
/** Progress ratio [0..1] at which the banner enters clear armed state and touch-release commits. */
export const DAY_NAV_ARM_RATIO = 0.84
/** Concave rubber-band resistance curve factor (higher = stronger resistance near commit). */
const DAY_NAV_CURVE_K = 2.6
const WHEEL_STEP_MAX = 46
const WHEEL_GAIN = 0.62
const TOUCH_GAIN = 0.92
const WHEEL_SPRING_MS = 340
const COMMIT_COOLDOWN_MS = 520
/** A pause this long between wheel events ends one push of the wheel or trackpad (its glide included). */
const WHEEL_PUSH_GAP_MS = 200

/**
 * May this wheel event pull towards another day? Only when the push it belongs to began at the edge of the page, so
 * gliding into the edge never changes the day; and once a push has changed the day it is spent.
 */
export function wheelPush(
  prev: { at: number; edge: DayNavDir | null },
  now: number,
  edge: DayNavDir | null,
): { at: number; edge: DayNavDir | null } {
  return now - prev.at > WHEEL_PUSH_GAP_MS ? { at: now, edge } : { at: now, edge: prev.edge }
}

/**
 * Non-linear rubber-band progress curve in [0, 1].
 * Early pull responds immediately so the off-screen banner peeks in; resistance increases
 * smoothly as pull nears `threshold` so accidental day switches are prevented.
 */
export function weightedPullProgress(rawPull: number, threshold = DAY_NAV_THRESHOLD): number {
  if (!isFinite(rawPull) || rawPull <= 0 || !isFinite(threshold) || threshold <= 0) return 0
  const u = Math.min(1, rawPull / threshold)
  return Math.log1p(u * DAY_NAV_CURVE_K) / Math.log1p(DAY_NAV_CURVE_K)
}

/** Compute full weighted pull metrics (progress bar, banner slide reveal, armed & ready states). */
export function weightedPullMetrics(rawPull: number, threshold = DAY_NAV_THRESHOLD): PullMetrics {
  const raw = isFinite(rawPull) && rawPull > 0 ? rawPull : 0
  const progress = weightedPullProgress(raw, threshold)
  const reveal = progress > 0 ? Math.min(1, progress * 1.12) : 0
  return {
    raw,
    progress,
    reveal,
    armed: progress >= DAY_NAV_ARM_RATIO,
    ready: raw >= threshold,
  }
}

/**
 * Strict visibility guard for `#nowRoot`:
 * ONLY renders when viewing Today (`viewDate === liveDate`). Past and future days never show NOW.
 */
export function shouldShowNowMarker(input: NowMarkerGuardInput): boolean {
  if (input.viewDate !== input.liveDate) return false
  if (!input.hasVisibleItems) return false
  // once the day has been played to the end there is nothing left to run: the finished card takes over
  if (input.isPlayMode && input.isStarted && !input.hasCurrentTask) return false
  return true
}

/**
 * Pure per-day cap state for Wake, Finish, and Bedtime nodes:
 * - Restricts wake breathing pulse, bedtime sleeping animation, and charged roots strictly to Today.
 * - Isolates finish & bedtime comparisons per day (never leaks Today's clock onto past/future days).
 * - Never emits empty "--:--" placeholders in caps.
 */
export function resolveDayCapState(input: DayCapStateInput): DayCapState {
  const { day, viewDate, liveDate, projectedEndMs, bedMs, freeTotalMin, hasCurrentTask } = input
  const kind: 'past' | 'today' | 'future' =
    viewDate < liveDate ? 'past' : viewDate > liveDate ? 'future' : 'today'
  const isToday = kind === 'today'
  const items = (day.items || []).filter(i => i.status !== 'dropped' && !i.draft)
  const openItems = items.filter(i => i.status === 'todo' && !isFreeTime(i))
  const doneItems = items.filter(i => i.status === 'done')
  const doneAts = doneItems
    .map(i => i.doneAt)
    .filter((n): n is number => typeof n === 'number' && isFinite(n))

  let finishMs: number | null = null
  if (kind === 'past') {
    if (doneAts.length > 0) finishMs = Math.max(day.startedAt || 0, ...doneAts)
    else if (typeof day.plannedEnd === 'number' && isFinite(day.plannedEnd)) finishMs = day.plannedEnd
  } else if (kind === 'future') {
    if (openItems.length > 0 && isFinite(projectedEndMs)) finishMs = projectedEndMs
  } else {
    if (day.startedAt && !hasCurrentTask) {
      finishMs = doneAts.length > 0 ? Math.max(day.startedAt, ...doneAts) : day.startedAt
    } else if (items.length > 0 && isFinite(projectedEndMs)) {
      finishMs = projectedEndMs
    }
  }

  let finishText: string
  if (finishMs !== null) {
    finishText = hm(finishMs)
  } else if (kind === 'past') {
    finishText = items.length ? t('doneCount', { n: doneItems.length, m: items.length }) : tx('no record')
  } else if (kind === 'future') {
    finishText = tx('no tasks')
  } else {
    finishText = tx('no tasks')
  }

  let wakeSubText = ''
  if (kind === 'past') {
    wakeSubText = day.startedAt
      ? t('startedAt', { t: hm(day.startedAt) })
      : day.wokeAt
        ? tx('woke {t}', { t: hm(day.wokeAt) })
        : day.planStart
          ? t('planAt', { t: hm(day.planStart) })
          : tx('past day')
  } else if (kind === 'future') {
    wakeSubText = day.planStart
      ? tx('starts {t}', { t: hm(day.planStart) })
      : day.wokeAt
        ? tx('wake up {t}', { t: hm(day.wokeAt) })
        : tx('starts {t}', { t: '09:00' })
  }

  const bedHas = typeof bedMs === 'number' && isFinite(bedMs)
  const bedText = bedHas ? hm(bedMs!) : kind === 'past' ? tx('no bedtime') : t('addBedtime')
  let bedSubText = ''
  let bedOver = false

  if (bedHas) {
    if (kind === 'past') {
      if (finishMs !== null) {
        const overMin = Math.floor(finishMs / 60000) - Math.floor(bedMs! / 60000)
        if (overMin > 0) {
          bedOver = true
          bedSubText = tx('{t} over', { t: hmin(overMin) })
        } else if (overMin < 0) {
          bedSubText = tx('{t} before bed', { t: hmin(-overMin) })
        } else {
          bedSubText = tx('on time')
        }
      }
    } else if (kind === 'future') {
      if (finishMs !== null) {
        const overMin = Math.floor(finishMs / 60000) - Math.floor(bedMs! / 60000)
        bedOver = overMin > 0
        bedSubText =
          overMin > 0
            ? tx('{t} over', { t: hmin(overMin) })
            : freeTotalMin > 0
              ? tx('{t} free', { t: hmin(freeTotalMin) })
              : overMin < 0
                ? tx('{t} before bed', { t: hmin(-overMin) })
                : tx('on time')
      } else if (freeTotalMin > 0) {
        bedSubText = tx('{t} free', { t: hmin(Math.max(0, freeTotalMin)) })
      }
    } else {
      if (finishMs !== null) {
        const overMin = Math.floor(finishMs / 60000) - Math.floor(bedMs! / 60000)
        bedOver = overMin > 0
        bedSubText =
          overMin > 0
            ? tx('{t} over', { t: hmin(overMin) })
            : freeTotalMin > 0
              ? tx('{t} free', { t: hmin(freeTotalMin) })
              : overMin < 0
                ? tx('{t} before bed', { t: hmin(-overMin) })
                : tx('on time')
      } else if (freeTotalMin > 0) {
        bedSubText = tx('{t} free', { t: hmin(Math.max(0, freeTotalMin)) })
      }
    }
  }

  return {
    kind,
    isToday,
    animateWake: isToday && !day.startedAt,
    animateSleep: isToday && bedHas,
    charged: isToday && !!day.startedAt && !hasCurrentTask,
    finishMs,
    finishText,
    wakeSubText,
    bedHas,
    bedText,
    bedSubText,
    bedOver,
  }
}

/** Short human date label for navigation banners (e.g. "Mon 14 Dec"). */
export function shortDayNavDate(dateStr: string): string {
  return shortDay(parseLocalDate(dateStr))
}

/** Concise banner summary for a target day. */
export function formatDayBannerMeta(date: string): string {
  const d = S.days.get(date) || loadDay(date)
  const items = d ? d.items.filter(i => i.status !== 'dropped' && !i.draft) : []
  if (date === LIVE_DATE) {
    const ld = liveDay()
    const liveTask = ld.startedAt ? ld.items.find(isOpenTask) : null
    return liveTask ? t('nowRoot') + ' · ' + title(liveTask) : tx('today')
  }
  if (date > LIVE_DATE) return items.length ? tx('{n} planned', { n: items.length }) : tx('nothing planned')
  const done = items.filter(i => i.status === 'done').length
  return items.length ? t('doneCount', { n: done, m: items.length }) : tx('no record')
}

// ---- DOM controller state ----
let navOpts: DayNavOptions | null = null
let boundCleanup: (() => void) | null = null
let activeDir: DayNavDir | null = null
let activeSource: 'wheel' | 'touch' | null = null
let rawPull = 0
let springTimer = 0
let cooldownUntil = 0
let push: { at: number; edge: DayNavDir | null } = { at: 0, edge: null }

function bannerEl(dir: DayNavDir): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.getElementById(dir === 'up' ? 'dayNavPrev' : 'dayNavNext')
}

function ensureBanner(dir: DayNavDir): HTMLElement {
  const id = dir === 'up' ? 'dayNavPrev' : 'dayNavNext'
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('div')
    el.id = id
    el.className = 'dayNavBanner ' + (dir === 'up' ? 'top' : 'bot')
    el.dataset.dir = dir
    const track = '<span class="dnTrack" aria-hidden="true"><i class="dnFill"></i></span>'
    const inner =
      '<span class="dnInner">' +
      '<span class="dnArrow" aria-hidden="true">' +
      (dir === 'up' ? '↑' : '↓') +
      '</span>' +
      '<span class="dnTag"></span>' +
      '<span class="dnDate"></span>' +
      '<span class="dnMeta"></span>' +
      '<span class="dnHint"></span>' +
      '</span>'
    el.innerHTML =
      '<button type="button" class="dnBtn">' + (dir === 'up' ? inner + track : track + inner) + '</button>'
    const btn = el.querySelector<HTMLButtonElement>('.dnBtn')!
    btn.addEventListener('click', () => {
      if (!navOpts) return
      const target = dir === 'up' ? navOpts.prevDay() : navOpts.nextDay()
      if (!target) return
      btn.blur()
      commitNav(target, dir)
    })
    document.body.appendChild(el)
  }
  return el
}

function removeLegacyOverscroll() {
  if (typeof document === 'undefined') return
  document.getElementById('pastVeil')?.remove()
  document.getElementById('nextDaySeam')?.remove()
  document.getElementById('prevDaySeam')?.remove()
  document.body.classList.remove('pastView')
}

function tagForDate(date: string, dir: DayNavDir): string {
  if (date === LIVE_DATE) return tx('TODAY')
  if (date === tomorrowDate()) return tx('TOMORROW')
  return tx(dir === 'up' ? 'PREVIOUS DAY' : 'NEXT DAY')
}

/** Sync top/bottom off-screen navigation banners with current prev/next days and remove legacy seams. */
export function syncDayNav(): void {
  if (typeof document === 'undefined' || !navOpts) return
  removeLegacyOverscroll()
  if (!EDIT_EDGE_DAY_NAV_DEFAULT) {
    for (const dir of ['up', 'down'] as const) {
      const el = bannerEl(dir)
      if (el) {
        el.hidden = true
        el.dataset.target = ''
      }
    }
    if (activeDir) resetDayNavPull(true)
    return
  }
  const dirs: [DayNavDir, string | null][] = [
    ['up', S.preview || S.screen !== 'edit' ? null : navOpts.prevDay()],
    ['down', S.preview || S.screen !== 'edit' ? null : navOpts.nextDay()],
  ]
  for (const [dir, date] of dirs) {
    const el = ensureBanner(dir)
    if (!date) {
      el.hidden = true
      el.dataset.target = ''
      if (activeDir === dir) resetDayNavPull(true)
      continue
    }
    el.hidden = false
    const meta = formatDayBannerMeta(date)
    const tag = tagForDate(date, dir)
    const dateLbl = shortDayNavDate(date)
    const key = date + '|' + tag + '|' + meta
    if (el.dataset.key !== key) {
      el.dataset.key = key
      el.dataset.target = date
      el.querySelector('.dnTag')!.textContent = tag
      el.querySelector('.dnDate')!.textContent = dateLbl.toUpperCase()
      el.querySelector('.dnMeta')!.textContent = meta
      const btn = el.querySelector<HTMLButtonElement>('.dnBtn')!
      btn.setAttribute(
        'aria-label',
        tx(dir === 'up' ? 'Day before: {day}' : 'Next day: {day}', { day: dateLbl }) +
          (meta ? ' (' + meta + ')' : ''),
      )
    }
    if (activeDir !== dir) {
      el.querySelector('.dnHint')!.textContent = restHint(dir)
    }
  }
}

/** At rest: the keys, where there is a keyboard. */
const restHint = (dir: DayNavDir) =>
  matchMedia('(pointer: coarse)').matches ? '' : dir === 'up' ? 'Alt+↑' : 'Alt+↓'

function paintBanner(
  dir: DayNavDir,
  pullAmount: number,
  source: 'wheel' | 'touch' | null,
  immediate = false,
) {
  const el = bannerEl(dir)
  if (!el) return
  const m = weightedPullMetrics(pullAmount)
  const pulling = pullAmount > 0
  el.classList.toggle('instant', immediate)
  el.classList.toggle('pulling', pulling)
  el.classList.toggle('armed', m.armed)
  el.style.setProperty('--dn-p', m.progress.toFixed(4))
  el.style.setProperty('--dn-reveal', m.reveal.toFixed(4))
  const hint = el.querySelector<HTMLElement>('.dnHint')
  if (hint) {
    if (!pulling) {
      hint.textContent = restHint(dir)
    } else if (m.armed) {
      hint.textContent = tx(source === 'touch' ? 'release to open' : 'keep scrolling')
    } else {
      hint.textContent = tx(source === 'touch' ? 'pull further' : 'keep scrolling')
    }
  }
  if (immediate) {
    void el.offsetWidth
    el.classList.remove('instant')
  }
}

/** Reset any active overscroll pull, smoothly springing banners off-screen (or snapping if `immediate`). */
export function resetDayNavPull(immediate = false): void {
  clearTimeout(springTimer)
  springTimer = 0
  activeDir = null
  activeSource = null
  rawPull = 0
  paintBanner('up', 0, null, immediate || S.RM)
  paintBanner('down', 0, null, immediate || S.RM)
}

function commitNav(target: string, dir: DayNavDir, pulled = false) {
  if (!navOpts) return
  cooldownUntil = Date.now() + COMMIT_COOLDOWN_MS
  push.edge = null
  resetDayNavPull(true)
  navOpts.navigateDay(target, dir, pulled)
  syncDayNav()
}

/** Something lies over the plan: a sheet, a popover, the choices bubble, stats, the first-visit pages. */
function isModalOrOverlayOpen(): boolean {
  const sheet = document.getElementById('sheet')
  if (sheet && !sheet.hidden) return true
  if (
    document.querySelector(
      '.pop:not([hidden]), .tpop, .bub, .ld-root, .ob-root, #landing:not([hidden]), #aiSetup:not([hidden])',
    )
  )
    return true
  return false
}

export const isOverlayOpen = isModalOrOverlayOpen

function isEditableTarget(target: EventTarget | null): boolean {
  const el = asElement(target)
  if (!el) return false
  if (el instanceof HTMLElement && el.isContentEditable) return true
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

function isInsideScrollableSubtree(target: EventTarget | null, deltaY: number): boolean {
  let el = asElement(target)
  while (el && el !== document.body && el !== document.documentElement) {
    if (el instanceof HTMLElement && (el.id === 'plist' || el.id === 'sheet') && !el.hidden) return true
    const cs = getComputedStyle(el)
    if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
      const canScrollDown = el.scrollTop + el.clientHeight < el.scrollHeight - 1
      const canScrollUp = el.scrollTop > 1
      if ((deltaY > 0 && canScrollDown) || (deltaY < 0 && canScrollUp)) return true
    }
    el = el.parentElement
  }
  return false
}

const atTop = () => window.scrollY <= 2
const atBottom = () => {
  const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)
  return window.scrollY + window.innerHeight >= docH - 2
}

function scheduleWheelSpringBack() {
  clearTimeout(springTimer)
  springTimer = window.setTimeout(() => {
    if (activeSource === 'wheel') resetDayNavPull(false)
  }, WHEEL_SPRING_MS)
}

function canPull(dir: DayNavDir): string | null {
  if (!EDIT_EDGE_DAY_NAV_DEFAULT) return null
  if (
    !navOpts ||
    S.screen !== 'edit' ||
    S.dragging ||
    S.preview ||
    navOpts.isBlocked?.() ||
    isModalOrOverlayOpen()
  )
    return null
  if (Date.now() < cooldownUntil) return null
  return dir === 'up' ? navOpts.prevDay() : navOpts.nextDay()
}

/**
 * Bind the full-width weighted overscroll / swipe day navigation controller.
 * Safe to call repeatedly (replaces options cleanly without duplicating listeners).
 */
export function bindDayNav(opts: DayNavOptions): () => void {
  navOpts = opts
  syncDayNav()
  if (boundCleanup) return boundCleanup

  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || Math.abs(e.deltaY) < 0.5) return
    if (isInsideScrollableSubtree(e.target, e.deltaY)) return

    // If a pull is active and the user scrolls the opposite way, smoothly unwind it first
    if (activeDir && activeSource === 'wheel') {
      const opposite = (activeDir === 'up' && e.deltaY > 0) || (activeDir === 'down' && e.deltaY < 0)
      if (opposite) {
        e.preventDefault()
        rawPull = Math.max(0, rawPull - Math.min(WHEEL_STEP_MAX, Math.abs(e.deltaY)) * 1.1)
        if (rawPull <= 0) resetDayNavPull(false)
        else {
          paintBanner(activeDir, rawPull, 'wheel')
          scheduleWheelSpringBack()
        }
        return
      }
    }

    const dir: DayNavDir | null = e.deltaY < 0 && atTop() ? 'up' : e.deltaY > 0 && atBottom() ? 'down' : null
    push = wheelPush(push, Date.now(), dir)
    if (!dir || push.edge !== dir) return
    const target = canPull(dir)
    if (!target) return

    e.preventDefault()
    if (activeDir && activeDir !== dir) paintBanner(activeDir, 0, null)
    activeDir = dir
    activeSource = 'wheel'
    rawPull = Math.min(
      DAY_NAV_THRESHOLD * 1.05,
      rawPull + Math.min(WHEEL_STEP_MAX, Math.abs(e.deltaY)) * WHEEL_GAIN,
    )
    const m = weightedPullMetrics(rawPull)
    paintBanner(dir, rawPull, 'wheel')
    if (m.ready) {
      commitNav(target, dir, true)
      return
    }
    scheduleWheelSpringBack()
  }

  let touchStartX = 0
  let touchStartY = 0
  let touchLastY = 0
  let touchAxis: 'v' | 'h' | null = null
  let touchActive = false
  // the edge the finger went down on: a pull has to start there, a scroll that runs into the edge is only a scroll
  let touchEdges = { up: false, down: false }

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length !== 1) {
      touchActive = false
      if (activeSource === 'touch') resetDayNavPull(false)
      return
    }
    if (isInsideScrollableSubtree(e.target, 0) || isEditableTarget(e.target)) {
      touchActive = false
      return
    }
    touchActive = true
    touchAxis = null
    touchEdges = { up: atTop(), down: atBottom() }
    touchStartX = e.touches[0].clientX
    touchStartY = e.touches[0].clientY
    touchLastY = touchStartY
  }

  const onTouchMove = (e: TouchEvent) => {
    if (!touchActive || e.touches.length !== 1) {
      if (activeSource === 'touch') resetDayNavPull(false)
      return
    }
    const x = e.touches[0].clientX
    const y = e.touches[0].clientY
    if (!touchAxis) {
      const dx = Math.abs(x - touchStartX)
      const dyAbs = Math.abs(y - touchStartY)
      if (dx > 6 || dyAbs > 6) touchAxis = dx > dyAbs * 1.15 ? 'h' : 'v'
    }
    const step = touchLastY - y // > 0 = finger dragging up (next day), < 0 = finger dragging down (prev day)
    touchLastY = y
    if (touchAxis === 'h') return

    // Continue or start pull at top/bottom boundary
    let dir: DayNavDir | null = activeSource === 'touch' ? activeDir : null
    if (!dir) {
      if (step < 0 && touchEdges.up && atTop()) dir = 'up'
      else if (step > 0 && touchEdges.down && atBottom()) dir = 'down'
    }
    if (!dir) return
    const target = canPull(dir)
    if (!target) {
      if (activeSource === 'touch') resetDayNavPull(false)
      return
    }

    const delta = dir === 'up' ? -step : step
    const nextRaw = rawPull + delta * TOUCH_GAIN
    if (nextRaw <= 0) {
      if (activeSource === 'touch') resetDayNavPull(false)
      return
    }
    e.preventDefault()
    activeDir = dir
    activeSource = 'touch'
    rawPull = Math.min(DAY_NAV_THRESHOLD * 1.18, nextRaw)
    paintBanner(dir, rawPull, 'touch')
  }

  const onTouchEnd = (e: TouchEvent) => {
    touchActive = false
    touchAxis = null
    if (activeSource !== 'touch' || !activeDir) return
    const dir = activeDir
    const m = weightedPullMetrics(rawPull)
    const target = e.type === 'touchend' ? canPull(dir) : null
    if (target && m.armed) {
      commitNav(target, dir, true)
    } else {
      resetDayNavPull(false)
    }
  }

  const onScroll = () => {
    if (!activeDir) return
    if ((activeDir === 'up' && !atTop()) || (activeDir === 'down' && !atBottom())) {
      resetDayNavPull(false)
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    if (isEditableTarget(e.target) || isModalOrOverlayOpen()) return
    if (e.key === 'ArrowUp') {
      const prev = canPull('up')
      if (!prev) return
      e.preventDefault()
      commitNav(prev, 'up')
    } else if (e.key === 'ArrowDown') {
      const next = canPull('down')
      if (!next) return
      e.preventDefault()
      commitNav(next, 'down')
    }
  }

  document.addEventListener('wheel', onWheel, { passive: false })
  document.addEventListener('touchstart', onTouchStart, { passive: true })
  document.addEventListener('touchmove', onTouchMove, { passive: false })
  document.addEventListener('touchend', onTouchEnd, { passive: true })
  document.addEventListener('touchcancel', onTouchEnd, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('keydown', onKeyDown)

  boundCleanup = () => {
    document.removeEventListener('wheel', onWheel)
    document.removeEventListener('touchstart', onTouchStart)
    document.removeEventListener('touchmove', onTouchMove)
    document.removeEventListener('touchend', onTouchEnd)
    document.removeEventListener('touchcancel', onTouchEnd)
    window.removeEventListener('scroll', onScroll)
    document.removeEventListener('keydown', onKeyDown)
    resetDayNavPull(true)
    boundCleanup = null
  }
  return boundCleanup
}
