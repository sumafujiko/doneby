// Leaf sizes on the tree: 4 tiers (small / medium / big / anchor) mapping 1-to-1 to the 4 rarity tiers,
// driven by a floaty 4×4 pixel grid (1–4 small, 5–8 medium, 9–12 big, 13–16 anchor) with ±10% fine-tuning
// (saved as Item.dim). No DOM here: features/spine/resize.ts asks these functions what a pointer position means.
// The CSS (spine.css, --cw and --ch per size) uses the same numbers; tests/size.test.ts checks that they agree.
import type { Size } from './types'

export const SIZES: Size[] = ['minor', 'mid', 'major', 'xl']
/** width as a share of the leaf's side of the tree */
export const SIZE_W: Record<Size, number> = { minor: 0.64, mid: 0.82, major: 0.82, xl: 1 }
/** height in px (a leaf may grow taller to fit its content) */
export const SIZE_H: Record<Size, number> = { minor: 46, mid: 66, major: 86, xl: 106 }

/** The leaf's real shape on the 4×4 grid: width share per column count and height per row count.
 *  A leaf that is c columns × r rows is exactly GRID_W[c-1] wide and GRID_H[r-1] tall, so the grid you
 *  see while dragging is the shape you get. */
export const GRID_W = [0.46, 0.64, 0.82, 1] as const
export const GRID_H = [46, 66, 86, 106] as const
export type Grid = [cols: number, rows: number]

/** A saved grid shape, if it is valid and still agrees with the leaf's size (else the size's own shape). */
export function leafGrid(w: Size, g?: unknown): Grid {
  if (Array.isArray(g) && g.length === 2) {
    const [c, r] = g.map(n => Math.round(Number(n)))
    if (c >= 1 && c <= 4 && r >= 1 && r <= 4 && sizeFromGridCells(c * r) === w) return [c, r]
  }
  return gridForSize(w)
}
/** fine-tuning range within a size (±10%) */
export const DIM_MIN = 0.9,
  DIM_MAX = 1.1

export const clampDim = (x: number) => Math.max(DIM_MIN, Math.min(DIM_MAX, x))

/** How far a width share and height are from a size's own (relative, squared). */
const dist = (s: Size, wr: number, h: number) =>
  ((wr - SIZE_W[s]) / SIZE_W[s]) ** 2 + ((h - SIZE_H[s]) / SIZE_H[s]) ** 2

/** The size nearest to a width share and height, among those allowed. */
export function nearestSize(wr: number, h: number, allowed: Size[] = SIZES): Size {
  const from = allowed.length ? allowed : SIZES
  return from.reduce((a, b) => (dist(b, wr, h) < dist(a, wr, h) ? b : a))
}

/** A pointer position as a size and its fine-tuning (each factor kept within ±10%). */
export function fitSize(wr: number, h: number, allowed: Size[] = SIZES) {
  const w = nearestSize(wr, h, allowed)
  return { w, fw: clampDim(wr / SIZE_W[w]), fh: clampDim(h / SIZE_H[w]) }
}

/** Map total highlighted squares (1..16) on the 4×4 resize grid to one of the 4 leaf sizes / rarities. */
export function sizeFromGridCells(cells: number): Size {
  const n = Math.max(1, Math.min(16, Math.round(cells)))
  if (n <= 4) return 'minor'
  if (n <= 8) return 'mid'
  if (n <= 12) return 'major'
  return 'xl'
}

/** Default representative (cols, rows) on the 4×4 grid for each leaf size. */
export function gridForSize(w: Size): [cols: 1 | 2 | 3 | 4, rows: 1 | 2 | 3 | 4] {
  if (w === 'minor') return [2, 1]
  if (w === 'mid') return [3, 2]
  if (w === 'major') return [3, 3]
  return [4, 4]
}

export interface GridFit {
  cols: 1 | 2 | 3 | 4
  rows: 1 | 2 | 3 | 4
  cells: number
  wanted: Size
  w: Size
  fw: number
  fh: number
}

/**
 * Floaty 4×4 grid resize: turns continuous pointer width-share `wr` and height `h` into a 4×4 cell rectangle
 * (`cols × rows`), derives the tier from total squares (1–4 small, 5–8 medium, 9–12 big, 13–16 anchor),
 * respects `allowed` sizes (e.g. when reps block shrinking), and keeps smooth ±10% fine-tuning under the pointer.
 */
export function gridFromPointer(wr: number, h: number, allowed: Size[] = SIZES): GridFit {
  const near = (xs: readonly number[], x: number) =>
    (xs.reduce((a, _, i) => (Math.abs(xs[i] - x) < Math.abs(xs[a] - x) ? i : a), 0) + 1) as 1 | 2 | 3 | 4
  const cols = near(GRID_W, wr)
  const rows = near(GRID_H, h)
  const cells = cols * rows
  const wanted = sizeFromGridCells(cells)
  const from = allowed.length ? allowed : SIZES
  const w = from.includes(wanted) ? wanted : nearestSize(wr, h, from)
  return {
    cols,
    rows,
    cells,
    wanted,
    w,
    fw: clampDim(wr / SIZE_W[w]),
    fh: clampDim(h / SIZE_H[w]),
  }
}

/** The fine-tuning to save: none when it is within 1.5% of the size's own, else rounded to 2 decimals. */
export function dimToSave(fw: number, fh: number): { w: number; h: number } | undefined {
  if (Math.abs(fw - 1) < 0.015 && Math.abs(fh - 1) < 0.015) return undefined
  const r2 = (x: number) => Math.round(x * 100) / 100
  return { w: r2(clampDim(fw)), h: r2(clampDim(fh)) }
}

/** The shortest a leaf drawn to scale can be: one readable line (24h), or a compact title row (Day). */
export const LEAF_MIN_PX = { day: 20, hour: 30 } as const

/**
 * How tall a leaf is drawn to scale (Day and 24h views), from the pixels its own length takes on the spine
 * (`durPx` = its minutes × the scale's px per minute). The leaf fills its time (less a 2px seam so neighbours never
 * touch), never shorter than one readable line: a 7h leaf is 7× a 1h leaf whenever both are above that floor.
 */
export function leafSpanPx(durPx: number, level: 'hour' | 'day'): number {
  const min = LEAF_MIN_PX[level]
  if (!(durPx > 0)) return min
  return Math.max(min, Math.round(durPx - 2))
}
