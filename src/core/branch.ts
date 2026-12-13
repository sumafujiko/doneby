// The branch from a spine node to its leaf, drawn in square pixels. No DOM here: features/spine/branch.ts turns
// the cells into an SVG. A branch lives in a box `w` px wide and `h` px tall (plus one pixel row): it starts at the
// node, bottom-left (0, h), and ends at the leaf's inner edge, top-right (w, 0). Drawn for a right-hand leaf; a
// left-hand leaf mirrors it in CSS.
//
// Three shapes:
// - organic: a gentle curve, rising from the node and levelling out into the leaf, thicker at the spine;
// - hook: straight out, a 45° pixel stair, straight in (when a curve would be too short or too steep: phones);
// - straight: when the leaf is level with its node.

export type BranchShape = 'organic' | 'hook' | 'straight'
export type Cell = [x: number, y: number]

/** Which shape suits a box of w × h px (px = pixel size). */
export function branchShape(w: number, h: number, px = 2): BranchShape {
  if (h < px) return 'straight'
  const r = w / h
  if (w < 6 * px || h < 3 * px || r < 0.6 || r > 3) return 'hook'
  return 'organic'
}

/** Step from a to b one cell at a time, diagonals allowed (no gaps, no doubled corners). */
function walk(a: Cell, b: Cell, out: Cell[]) {
  let [x, y] = a
  while (x !== b[0] || y !== b[1]) {
    x += Math.sign(b[0] - x)
    y += Math.sign(b[1] - y)
    out.push([x, y])
  }
}

/**
 * The cells of a branch, in pixel units (multiply by px for CSS px). Columns 0…cw−1, rows 0…ch, where
 * cw = w/px and ch = h/px; the first cell is the node end (0, ch), the last the leaf end (cw−1, 0).
 * Organic branches have a second row of cells under their first third (thicker at the spine).
 */
export function branchCells(w: number, h: number, px = 2, shape = branchShape(w, h, px)): Cell[] {
  const cw = Math.max(1, Math.round(w / px)),
    ch = Math.max(0, Math.round(h / px)),
    end: Cell = [cw - 1, 0],
    path: Cell[] = [[0, ch]]
  if (shape === 'straight' || ch === 0) {
    walk([0, ch], [cw - 1, ch], path)
    return path
  }
  if (shape === 'hook') {
    const run = cw - 1,
      diag = Math.min(run, ch),
      rise = ch - diag, // too steep: straight up first
      flat = run - diag, // too wide: straight out and in
      out = Math.floor(flat / 2)
    let at: Cell = [0, ch]
    const to = (c: Cell) => {
      walk(at, c, path)
      at = c
    }
    to([0, ch - rise])
    to([out, ch - rise])
    to([out + diag, 0])
    to(end)
    return path
  }
  // organic: a quadratic curve from the node, pulled up towards the leaf's height, then level into the leaf
  const c1: Cell = [cw * 0.45, 0]
  let at: Cell = [0, ch]
  for (let i = 1; i <= 24; i++) {
    const t = i / 24,
      x = Math.round((1 - t) * (1 - t) * 0 + 2 * (1 - t) * t * c1[0] + t * t * end[0]),
      y = Math.round((1 - t) * (1 - t) * ch + 2 * (1 - t) * t * c1[1] + t * t * end[1])
    if (x !== at[0] || y !== at[1]) {
      walk(at, [x, y], path)
      at = [x, y]
    }
  }
  if (at[0] !== end[0] || at[1] !== end[1]) walk(at, end, path)
  // thicker at the spine: a second row under the first third
  const third = Math.ceil(path.length / 3),
    thick: Cell[] = []
  for (let i = 0; i < third; i++) {
    const [x, y] = path[i]
    if (y + 1 <= ch && !path.some(c => c[0] === x && c[1] === y + 1)) thick.push([x, y + 1])
  }
  return path.concat(thick)
}

/** An SVG of square pixels for a branch (fill: currentColor), its rects merged per row. */
export function branchSVG(w: number, h: number, px = 2, shape = branchShape(w, h, px), cls = '') {
  const cells = branchCells(w, h, px, shape),
    rows = new Map<number, number[]>()
  for (const [x, y] of cells) rows.set(y, (rows.get(y) || []).concat(x))
  let r = ''
  rows.forEach((xs, y) => {
    xs = [...new Set(xs)].sort((a, b) => a - b)
    for (let i = 0; i < xs.length;) {
      let j = i
      while (j + 1 < xs.length && xs[j + 1] === xs[j] + 1) j++
      r +=
        '<rect x="' +
        xs[i] * px +
        '" y="' +
        y * px +
        '" width="' +
        (j - i + 1) * px +
        '" height="' +
        px +
        '"/>'
      i = j + 1
    }
  })
  const H = (Math.round(h / px) + 1) * px
  return (
    '<svg class="' +
    cls +
    '" width="' +
    w +
    '" height="' +
    H +
    '" viewBox="0 0 ' +
    w +
    ' ' +
    H +
    '" shape-rendering="crispEdges" aria-hidden="true" data-shape="' +
    shape +
    '">' +
    r +
    '</svg>'
  )
}
