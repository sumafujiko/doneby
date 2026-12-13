// The branch joining each leaf to its node on the spine (shapes and pixels: core/branch.ts). The leaf sits a little
// higher than its node, so the branch climbs from the node to the leaf's inner edge. It lives inside the leaf, so it
// moves with it through every animation (reorder, drag, turn, resize) and never lags behind. One SVG per layout:
// wide screens (an organic curve) and phones (a hook); CSS shows the one that fits. Box sizes: branch.css.
import type { Size } from '../../core/types'
import { branchSVG } from '../../core/branch'

// [width, rise] in px: from the node's edge to the leaf, and how far the leaf sits above its node.
// Keep in step with --bw and --bdy in branch.css.
const WIDE: Record<'minor' | 'other', [number, number]> = { minor: [20, 10], other: [18, 16] }
const PHONE: Record<'minor' | 'other', [number, number]> = { minor: [12, 6], other: [8, 8] }
const memo = new Map<string, string>()

/** The inside of a leaf's .lnk: both branch drawings for its size. */
export function branchHTML(w: Size | undefined) {
  const k = w === 'minor' ? 'minor' : 'other'
  let h = memo.get(k)
  if (!h) {
    h =
      branchSVG(WIDE[k][0], WIDE[k][1], 2, undefined, 'bd') +
      branchSVG(PHONE[k][0], PHONE[k][1], 2, undefined, 'bm')
    memo.set(k, h)
  }
  return h
}
