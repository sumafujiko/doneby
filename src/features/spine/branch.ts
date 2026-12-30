// The branch joining each leaf to its node on the spine (drawn in core/branch.ts). It lives inside the leaf, so it
// moves with it through every animation (reorder, drag, turn, resize) and never lags behind. One SVG per layout,
// wide screens and phones; CSS shows the one that fits.
import type { Size } from '../../core/types'
import { branchSVG } from '../../core/branch'

// [width, rise] in px: from the node's edge to the leaf, and how far the leaf sits above its node.
// Keep in step with --bw and --bdy in branch.css.
const MINOR = branchSVG(20, 10, 'bd') + branchSVG(12, 6, 'bm'),
  OTHER = branchSVG(18, 16, 'bd') + branchSVG(8, 8, 'bm')

/** The inside of a leaf's .lnk: both branch drawings for its size. */
export const branchHTML = (w: Size | undefined) => (w === 'minor' ? MINOR : OTHER)
