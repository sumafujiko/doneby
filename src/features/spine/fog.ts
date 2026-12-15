// Localized pixel-stepped fog clearing mask for #skyWash.
// Replaces the old full-height vertical --lane cutout with tight halos strictly around
// active elements (scheduled task cards, branch bridges, reps, breaks, and interactive
// wake/finish/bedtime/NOW markers) so bare empty stretches of the spine stay recessed in fog.

export interface FogRect {
  x: number
  y: number
  w: number
  h: number
  /** Extra core padding around the element before stepped halo rings (px). */
  pad?: number
}

const DEFAULT_PAD = 4
const MID_HALO = 4
const OUTER_HALO = 10
const GRID_STEP = 4

const snapDown = (n: number, step: number) => Math.floor(n / step) * step
const snapUp = (n: number, step: number) => Math.ceil(n / step) * step

/** Snap a rect to the square-pixel grid and clamp to the wash bounds; returns null if empty/outside. */
export function quantizeFogRect(r: FogRect, maxW: number, maxH: number, step = GRID_STEP): FogRect | null {
  if (!(maxW > 0) || !(maxH > 0) || !(r.w > 0) || !(r.h > 0)) return null
  const pad = Math.max(0, Math.round(r.pad ?? DEFAULT_PAD))
  const x0 = Math.max(0, snapDown(r.x - pad, step))
  const y0 = Math.max(0, snapDown(r.y - pad, step))
  const x1 = Math.min(maxW, snapUp(r.x + r.w + pad, step))
  const y1 = Math.min(maxH, snapUp(r.y + r.h + pad, step))
  if (x1 <= x0 || y1 <= y0) return null
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, pad: 0 }
}

/** Expand a quantized core rect by `delta` px on all sides, snapped to `step` and clamped. */
function expandRect(r: FogRect, delta: number, maxW: number, maxH: number, step = GRID_STEP): FogRect {
  const x0 = Math.max(0, snapDown(r.x - delta, step))
  const y0 = Math.max(0, snapDown(r.y - delta, step))
  const x1 = Math.min(maxW, snapUp(r.x + r.w + delta, step))
  const y1 = Math.min(maxH, snapUp(r.y + r.h + delta, step))
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
}

const rectTag = (r: FogRect) =>
  '<rect x="' + r.x + '" y="' + r.y + '" width="' + r.w + '" height="' + r.h + '"/>'

/**
 * Build an SVG alpha mask where the full wash stays opaque (fog visible, including across bare
 * spine stretches) and only localized stepped square-pixel windows around `rects` clear out.
 */
export function buildFogMaskSVG(width: number, height: number, rects: readonly FogRect[]): string {
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  const cores: FogRect[] = []
  for (const r of rects) {
    const q = quantizeFogRect(r, w, h)
    if (q) cores.push(q)
  }
  const outer = cores.map(r => rectTag(expandRect(r, OUTER_HALO, w, h))).join('')
  const mid = cores.map(r => rectTag(expandRect(r, MID_HALO, w, h))).join('')
  const core = cores.map(rectTag).join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    w +
    ' ' +
    h +
    '" preserveAspectRatio="none">' +
    '<defs><mask id="m">' +
    '<rect width="' +
    w +
    '" height="' +
    h +
    '" fill="#fff"/>' +
    (outer ? '<g fill="#000" fill-opacity="0.3">' + outer + '</g>' : '') +
    (mid ? '<g fill="#000" fill-opacity="0.66">' + mid + '</g>' : '') +
    (core ? '<g fill="#000">' + core + '</g>' : '') +
    '</mask></defs>' +
    '<rect width="' +
    w +
    '" height="' +
    h +
    '" fill="#000" mask="url(#m)"/>' +
    '</svg>'
  )
}

/** Encode the SVG mask as a CSS `url("data:image/svg+xml,...")` value for `--fog-mask`. */
export function fogMaskCSSValue(width: number, height: number, rects: readonly FogRect[]): string {
  if (!rects.length) return 'linear-gradient(#000,#000)'
  const svg = buildFogMaskSVG(width, height, rects)
  const encoded = svg
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/"/g, "'")
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
  return 'url("data:image/svg+xml,' + encoded + '")'
}

/** Convert a viewport DOMRect into wash-local coordinates, returning null if invisible. */
function localRect(dr: DOMRect, originX: number, originY: number, pad: number): FogRect | null {
  if (dr.width < 2 || dr.height < 2) return null
  return {
    x: dr.left - originX,
    y: dr.top - originY,
    w: dr.width,
    h: dr.height,
    pad,
  }
}

/** Compute the tight union box of visible child elements (avoids clearing full-width flex rows). */
function unionChildrenRect(
  parent: Element | null,
  selector: string,
  originX: number,
  originY: number,
  pad: number,
): FogRect | null {
  if (!parent) return null
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  parent.querySelectorAll<HTMLElement>(selector).forEach(el => {
    if (el.hidden) return
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return
    if (r.left < minX) minX = r.left
    if (r.top < minY) minY = r.top
    if (r.right > maxX) maxX = r.right
    if (r.bottom > maxY) maxY = r.bottom
  })
  if (!Number.isFinite(minX)) return null
  return {
    x: minX - originX,
    y: minY - originY,
    w: maxX - minX,
    h: maxY - minY,
    pad,
  }
}

/**
 * Read all active elements inside `sec` in a single DOM-read batch (zero interleaved writes)
 * and return their wash-local cutout rects.
 */
export function collectFogRects(
  wash: HTMLElement,
  sec: HTMLElement,
): { width: number; height: number; rects: FogRect[] } {
  const wr = wash.getBoundingClientRect()
  const sr = sec.getBoundingClientRect()
  const st = parseFloat(wash.style.getPropertyValue('--st'))
  const sh = parseFloat(wash.style.getPropertyValue('--sh'))
  const originX = wr.left
  const originY = Number.isFinite(st) ? sr.top + st : wr.top
  const width = Math.max(1, Math.round(wr.width || window.innerWidth))
  const height = Math.max(1, Math.round(Number.isFinite(sh) && sh > 0 ? sh : wr.height))
  const rects: FogRect[] = []

  const push = (r: FogRect | null) => {
    if (!r) return
    if (r.y + r.h + OUTER_HALO < 0 || r.y - OUTER_HALO > height) return
    rects.push(r)
  }

  // 1. Scheduled task cards, their junction nodes + branch bridges, rep/checklist subs, and visible breaks
  sec.querySelectorAll<HTMLElement>('#list > .row[data-id]:not(.pastFold)').forEach(row => {
    const itEl = row.querySelector<HTMLElement>(':scope > .it')
    const nodeEl = row.querySelector<HTMLElement>(':scope > .node')
    const subsEl = row.querySelector<HTMLElement>(':scope > .subs')
    const brkEl = row.querySelector<HTMLElement>(':scope > .brk:not(.sp):not(.snipped)')

    let itRect: DOMRect | null = null
    if (itEl) {
      itRect = itEl.getBoundingClientRect()
      push(localRect(itRect, originX, originY, 4))
    }
    if (nodeEl) {
      const nr = nodeEl.getBoundingClientRect()
      push(localRect(nr, originX, originY, 5))
      // Localized horizontal bridge covering the pixel branch (.lnk) between node and card
      if (itRect && nr.width >= 2 && itRect.width >= 2) {
        const bx0 = Math.min(nr.left, itRect.left)
        const bx1 = Math.max(nr.right, itRect.right)
        const isRight = itRect.left >= nr.left
        const spanX0 = isRight ? nr.left : itRect.right
        const spanX1 = isRight ? itRect.left : nr.right
        if (spanX1 > spanX0 && bx1 > bx0) {
          const midY = (nr.top + nr.bottom) / 2
          push({
            x: spanX0 - originX,
            y: midY - 8 - originY,
            w: spanX1 - spanX0,
            h: 16,
            pad: 2,
          })
        }
      }
    }
    if (subsEl) push(localRect(subsEl.getBoundingClientRect(), originX, originY, 4))
    if (brkEl) push(unionChildrenRect(brkEl, ':scope > .bchip, :scope > .bsnip', originX, originY, 4))
  })

  // 2. Section finish pills on the spine
  sec.querySelectorAll<HTMLElement>('#list > .secEnd > .sePill').forEach(el => {
    push(localRect(el.getBoundingClientRect(), originX, originY, 4))
  })

  // 3. Interactive spine markers: NOW pill, Wake / Finish / Bedtime caps, Pre-wake bar, Day seams
  const nowPill = sec.querySelector<HTMLElement>('#nowRoot .nrPill')
  if (nowPill) push(localRect(nowPill.getBoundingClientRect(), originX, originY, 6))

  for (const capId of ['capS', 'capE', 'capB']) {
    const cap = sec.querySelector<HTMLElement>('#' + capId)
    if (cap && !cap.classList.contains('gone') && !cap.hidden) {
      push(
        unionChildrenRect(
          cap,
          ':scope > i, :scope > b, :scope > small, :scope > em, :scope > .spr',
          originX,
          originY,
          6,
        ),
      )
    }
  }

  const preWake = sec.querySelector<HTMLElement>('#preWake:not([hidden]) .preWakeBar')
  if (preWake) push(localRect(preWake.getBoundingClientRect(), originX, originY, 4))

  sec.querySelectorAll<HTMLElement>('.daySeam .daySeamBtn').forEach(btn => {
    push(localRect(btn.getBoundingClientRect(), originX, originY, 6))
  })

  const emptyCta = sec.querySelector<HTMLElement>('#list .empty .first')
  if (emptyCta) push(localRect(emptyCta.getBoundingClientRect(), originX, originY, 6))

  return { width, height, rects }
}

/**
 * Synchronize `#skyWash`'s localized fog-clearing mask to currently visible active elements inside `sec`.
 * Single read pass + memoized key -> at most one style write and zero layout thrash.
 */
export function updateSkyFogMask(wash: HTMLElement, sec: HTMLElement): void {
  const { width, height, rects } = collectFogRects(wash, sec)
  const quantized: FogRect[] = []
  let key = width + 'x' + height
  for (const r of rects) {
    const q = quantizeFogRect(r, width, height)
    if (!q) continue
    quantized.push(q)
    key += '|' + q.x + ',' + q.y + ',' + q.w + ',' + q.h
  }
  if (wash.dataset.fogKey === key) return
  wash.dataset.fogKey = key
  wash.style.setProperty('--fog-mask', fogMaskCSSValue(width, height, quantized))
}

/** Clear cached fog mask state when `#skyWash` is removed or disabled. */
export function clearSkyFogMask(wash: HTMLElement | null): void {
  if (!wash) return
  delete wash.dataset.fogKey
  wash.style.removeProperty('--fog-mask')
}
