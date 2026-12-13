// Leaf sizes on the tree: small, medium and big each have their own width (a share of their side of the tree)
// and height. Within a size a leaf can be fine-tuned ±10% (saved as Item.dim). No DOM here: the resize gesture
// (features/spine/resize.ts) asks these functions which size a pointer position means. The CSS (spine.css,
// --cw and --ch per size) uses the same numbers; tests/size.test.ts checks that they agree.
import type { Size } from './types'

export const SIZES: Size[] = ['minor', 'mid', 'major']
/** width as a share of the leaf's side of the tree */
export const SIZE_W: Record<Size, number> = { minor: 0.56, mid: 0.74, major: 0.91 }
/** height in px (a leaf may grow taller to fit its content) */
export const SIZE_H: Record<Size, number> = { minor: 46, mid: 70, major: 90 }
/** fine-tuning range within a size */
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

/** The fine-tuning to save: none when it is within 1.5% of the size's own, else rounded to 2 decimals. */
export function dimToSave(fw: number, fh: number): { w: number; h: number } | undefined {
  if (Math.abs(fw - 1) < 0.015 && Math.abs(fh - 1) < 0.015) return undefined
  const r2 = (x: number) => Math.round(x * 100) / 100
  return { w: r2(clampDim(fw)), h: r2(clampDim(fh)) }
}
