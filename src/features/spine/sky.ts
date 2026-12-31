// Continuous real-hour daylight -> golden sunset/twilight -> night wash (`#skyWash`),
// localized fog mask (`fog.ts`), and on today a faint line of light at NOW.
import { bedTimeFor, wakeTimeFor } from '../../core/usual'
import { D, bedOf, isViewingToday, viewDate } from '../../core/plan'
import { S } from '../../core/state'
import { cityById, skyGradientStops, syntheticSkyStops } from '../../core/sun'
import { atDate } from '../../core/time'
import { dayWakeBedBounds } from '../../core/timeline'
import { clearSkyFogMask, updateSkyFogMask } from './fog'
import { scaleState, yIn } from './scaleState'

/**
 * Paint the continuous real-hour daylight -> golden sunset/twilight -> night wash (`#skyWash`)
 * across `.planSec`, mapped to exact pixel Y coordinates of each clock hour on the timeline.
 * Layered at z-index 3: above spine trunk (#spineTrack / #prog) and finish roots (.capRoots),
 * below leaf cards, reps, hour labels, NOW root, and cap titles/sprites.
 */
export function renderSkyWash(list: HTMLElement): void {
  const sec = list.parentElement
  let wash = document.getElementById('skyWash')
  const { page } = scaleState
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
    wakeTime: wakeTimeFor(d.date || viewDate()),
    bedMs: bedOf(d),
    bedtime: bedTimeFor(d.date || viewDate()),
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
  // the sky starts at whatever is highest: in day/24h the earlier hours sit above wake up
  const topEl = [capS, db && !db.hidden ? db : null, list]
    .filter((e): e is HTMLElement => !!e && e.getBoundingClientRect().height > 0)
    .reduce((a, b) => (b.getBoundingClientRect().top < a.getBoundingClientRect().top ? b : a), list)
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
  wash.style.setProperty('--st', top + 'px')
  wash.style.setProperty('--sh', h + 'px')
  wash.style.setProperty('--sky-grad', 'linear-gradient(180deg,' + parts.join(',') + ')')
  // a faint line of light at NOW, strictly on Today
  const yNow = isViewingToday() ? yIn(page, Date.now()) : null
  paintNowLine(wash, yNow === null ? null : yNow - secTopPage - top, h)
  updateSkyFogMask(wash, sec)
}

/** Re-paint the sky from the clock alone (no render): called every minute so it follows real time. */
export function refreshSky(): void {
  const list = document.getElementById('list')
  if (!list || S.dragging || !scaleState.page.length) return
  renderSkyWash(list)
}

/** A faint band of light across the tree at NOW (strictly Today only). */
function paintNowLine(wash: HTMLElement, y: number | null, h: number): void {
  let band = wash.querySelector<HTMLElement>(':scope > .skyNow')
  if (y === null || y < 0 || y > h) {
    band?.remove()
    return
  }
  if (!band) {
    band = document.createElement('i')
    band.className = 'skyNow'
    wash.appendChild(band)
  }
  band.style.top = Math.round(y / 4) * 4 + 'px' // whole pixel steps
}
