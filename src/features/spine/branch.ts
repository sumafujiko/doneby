// The branch joining each leaf to its node on the spine (shapes and pixels: core/branch.ts). The leaf sits a little
// higher than its node, so the branch climbs from the node to the leaf's inner edge. It lives inside the leaf, so it
// moves with it through every animation (reorder, drag, turn, resize) and never lags behind. One SVG per layout:
// wide screens (seeded organic curve or 90° mechanical pipe elbow) and phones (hook/elbow); CSS shows the one that fits.
import type { TreeStyleId } from '../../core/themes'
import type { Size } from '../../core/types'
import { branchSeed, branchSVG } from '../../core/branch'

// [width, rise] in px: from the node's edge to the leaf, and how far the leaf sits above its node.
// Keep in step with --bw and --bdy in branch.css.
const WIDE: Record<'minor' | 'other', [number, number]> = { minor: [20, 10], other: [18, 16] }
const PHONE: Record<'minor' | 'other', [number, number]> = { minor: [12, 6], other: [8, 8] }
const memo = new Map<string, string>()

/** The inside of a leaf's .lnk: both branch drawings for its size, seeded per leaf & structural style. */
export function branchHTML(w: Size | undefined, id = '', style: TreeStyleId = 'default') {
  const k = w === 'minor' ? 'minor' : 'other'
  const seed = style === 'default' || !id ? 0 : branchSeed(id)
  const bucket = seed % 24
  const key = style + ':' + k + ':' + bucket
  let h = memo.get(key)
  if (!h) {
    h =
      // Destiny (the default style) is strictly straight: set, predictable lines, never a curve
      branchSVG(WIDE[k][0], WIDE[k][1], 2, style === 'default' ? 'straight' : undefined, 'bd', seed, style) +
      branchSVG(PHONE[k][0], PHONE[k][1], 2, style === 'default' ? 'straight' : undefined, 'bm', seed, style)
    memo.set(key, h)
  }
  return h
}
