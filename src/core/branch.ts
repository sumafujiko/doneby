// Branches, straight/curved/piped spine geometry, and finish base pixel art — all pure, zero-DOM on a 2px pixel grid.
// Structural styles:
// - default: clean straight geometric constellation rail, uniform non-random branches, crisp minimal anchor base;
// - organic: gently swaying curved pixel trunk, seeded varied natural branches with trunk shoulder flare, deep curved roots;
// - mechanical: stepped 90° industrial pipe spine with flange collars, 90° flanged elbow pipe branches, manifold drain base.
import type { TreeStyleId } from './themes'

export type BranchShape = 'organic' | 'hook' | 'straight'
export type Cell = [x: number, y: number]

/** Deterministic positive integer hash from a leaf id so organic branch variation stays stable across re-renders. */
export function branchSeed(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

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

/** Orthogonal-only walk (horizontal then vertical) for crisp 90° mechanical pipe elbows. */
function walkOrtho(a: Cell, b: Cell, out: Cell[]) {
  let [x, y] = a
  while (x !== b[0]) {
    x += Math.sign(b[0] - x)
    out.push([x, y])
  }
  while (y !== b[1]) {
    y += Math.sign(b[1] - y)
    out.push([x, y])
  }
}

/**
 * The cells of a branch, in pixel units (multiply by px for CSS px). Columns 0…cw−1, rows 0…ch, where
 * cw = w/px and ch = h/px; the first cell is the node end (0, ch), the last the leaf end (cw−1, 0).
 * - Default: clean uniform geometric curve (zero randomness, ignores seed).
 * - Organic: subtly varied by `seed`, natural trunk shoulder flare, and optional bark nub.
 * - Mechanical: crisp 90° flanged industrial pipe elbow with collared end joints.
 */
export function branchCells(
  w: number,
  h: number,
  px = 2,
  shape = branchShape(w, h, px),
  seed = 0,
  style: TreeStyleId = 'default',
): Cell[] {
  const cw = Math.max(1, Math.round(w / px)),
    ch = Math.max(0, Math.round(h / px)),
    end: Cell = [cw - 1, 0],
    path: Cell[] = [[0, ch]]

  if (shape === 'straight' || ch === 0) {
    walk([0, ch], [cw - 1, ch], path)
    return path
  }

  // Mechanical style: crisp 90° flanged pipe elbow (out from spine -> straight up -> straight into leaf)
  if (style === 'mechanical') {
    const elbowX = Math.max(0, Math.min(cw - 1, Math.round((cw - 1) * (0.35 + (seed % 3) * 0.12))))
    walkOrtho([0, ch], [elbowX, ch], path)
    walkOrtho([elbowX, ch], [elbowX, 0], path)
    walkOrtho([elbowX, 0], end, path)
    const extras: Cell[] = []
    const addCell = (cx: number, cy: number) => {
      if (
        cx >= 0 &&
        cx < cw &&
        cy >= 0 &&
        cy <= ch &&
        !path.some(c => c[0] === cx && c[1] === cy) &&
        !extras.some(c => c[0] === cx && c[1] === cy)
      )
        extras.push([cx, cy])
    }
    if (ch >= 1) addCell(0, ch - 1) // spine T-flange
    if (cw >= 3 && ch >= 1) addCell(cw - 1, 1) // leaf flange collar
    return path.concat(extras)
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

  // Default uses clean uniform geometry (no random seed); Organic subtly varies curve per leaf seed
  const isOrg = style === 'organic'
  const vX = isOrg && seed ? ((seed % 7) - 3) * 0.06 : 0
  const vY = isOrg && seed ? ((seed >>> 3) % 5) * 0.08 : 0
  const c1: Cell = [Math.max(0, Math.min(cw - 1, cw * (0.45 + vX))), Math.min(ch, ch * vY)]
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

  const third = Math.ceil(path.length / 3),
    thick: Cell[] = []
  const addThick = (cx: number, cy: number) => {
    if (
      cx >= 0 &&
      cx < cw &&
      cy >= 0 &&
      cy <= ch &&
      !path.some(c => c[0] === cx && c[1] === cy) &&
      !thick.some(c => c[0] === cx && c[1] === cy)
    )
      thick.push([cx, cy])
  }
  for (let i = 0; i < third; i++) {
    const [x, y] = path[i]
    addThick(x, y + 1)
  }
  if (isOrg) {
    // Organic trunk shoulder flare + subtle deterministic bark bud
    if (ch >= 2) addThick(0, ch - 1)
    if (seed && (seed & 1) === 1 && path.length > 4) {
      const mid = path[Math.floor(path.length * 0.55)]
      addThick(mid[0], mid[1] + (seed & 2 ? -1 : 1))
    }
  }
  return path.concat(thick)
}

/** An SVG of square pixels for a branch (fill: currentColor), its rects merged per row. */
export function branchSVG(
  w: number,
  h: number,
  px = 2,
  shape = branchShape(w, h, px),
  cls = '',
  seed = 0,
  style: TreeStyleId = 'default',
) {
  const cells = branchCells(w, h, px, shape, seed, style),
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
    '" data-style="' +
    style +
    '">' +
    r +
    '</svg>'
  )
}

/**
 * Horizontal pixel offset (in px, snapped to 2px grid) of the spine centerline at vertical coordinate `y`.
 * - Default: 0 (clean straight constellation spine).
 * - Organic: gentle living tree sway quantized to the 2px pixel grid, tapering back to 0 at Wake/Finish.
 * - Mechanical: stepped industrial pipe jogs, tapering back to 0 at Wake/Finish.
 */
export function spineOffsetAt(y: number, totalH: number, style: TreeStyleId = 'default', amp = 6): number {
  if (style === 'default' || totalH <= 40 || amp <= 0) return 0
  const edge = Math.min(1, y / 44, Math.max(0, (totalH - y) / 44))
  if (edge <= 0) return 0
  if (style === 'mechanical') {
    const phase = Math.floor(y / 130) % 4
    const raw = phase === 1 ? amp : phase === 3 ? -amp : 0
    return Math.round((raw * edge) / 2) * 2
  }
  const wave = Math.sin(y / 95) * 0.78 + Math.sin(y / 215 + 0.9) * 0.22
  return Math.round((wave * amp * edge) / 2) * 2
}

/**
 * Full-height pixel-art spine SVG (strict 2px grid) containing both the spine body
 * and an embedded energy-flow layer clipped via CSS `--pf` so energy follows the exact geometry!
 */
export function spineSVG(totalH: number, style: TreeStyleId = 'default', amp = 6, trunkW = 8): string {
  const h = Math.max(24, Math.ceil(totalH / 2) * 2)
  const effW = style === 'default' ? 4 : trunkW
  const pad = Math.max(10, amp + 8)
  const W = pad * 2 + Math.max(trunkW, 8) + 4
  const cx = Math.floor(W / 2 / 2) * 2
  const half = Math.floor(effW / 2 / 2) * 2
  const step = 6
  const baseRects: string[] = []
  const energyRects: string[] = []

  if (style === 'default') {
    // Sleek straight Destiny/Nothing constellation rail: crisp 2px center line + subtle spaced tick pixels
    const left = cx - 2
    baseRects.push('<rect class="sp-edge" x="' + left + '" y="0" width="2" height="' + h + '"/>')
    baseRects.push('<rect class="sp-core" x="' + cx + '" y="0" width="2" height="' + h + '"/>')
    for (let y = 12; y < h - 8; y += 24) {
      baseRects.push('<rect class="sp-hi" x="' + (left - 2) + '" y="' + y + '" width="2" height="2"/>')
      baseRects.push('<rect class="sp-hi" x="' + (cx + 2) + '" y="' + y + '" width="2" height="2"/>')
    }
    energyRects.push('<rect class="sp-efill" x="' + left + '" y="0" width="4" height="' + h + '"/>')
    for (let y = 0; y < h; y += 12)
      energyRects.push('<rect class="sp-espk" x="' + cx + '" y="' + y + '" width="2" height="2"/>')
  } else {
    let prevX = cx
    for (let y = 0; y < h; y += step) {
      const sh = Math.min(step, h - y)
      const ox = spineOffsetAt(y + sh / 2, h, style, amp)
      const x = cx + ox
      const left = x - half
      if (x !== prevX && y > 0) {
        const ex = Math.min(x, prevX) - half
        const ew = Math.abs(x - prevX) + effW
        baseRects.push(
          '<rect class="sp-edge" x="' +
            (ex - 2) +
            '" y="' +
            (y - 2) +
            '" width="' +
            (ew + 4) +
            '" height="4"/>',
        )
        baseRects.push(
          '<rect class="sp-core" x="' + ex + '" y="' + (y - 2) + '" width="' + ew + '" height="2"/>',
        )
        energyRects.push(
          '<rect class="sp-efill" x="' +
            (ex + 2) +
            '" y="' +
            (y - 2) +
            '" width="' +
            Math.max(2, ew - 4) +
            '" height="2"/>',
        )
      }
      prevX = x

      baseRects.push(
        '<rect class="sp-edge" x="' + (left - 2) + '" y="' + y + '" width="2" height="' + sh + '"/>',
      )
      baseRects.push(
        '<rect class="sp-edge" x="' + (left + effW) + '" y="' + y + '" width="2" height="' + sh + '"/>',
      )
      baseRects.push(
        '<rect class="sp-core" x="' + left + '" y="' + y + '" width="' + effW + '" height="' + sh + '"/>',
      )

      if (style === 'mechanical') {
        baseRects.push('<rect class="sp-hi" x="' + left + '" y="' + y + '" width="2" height="' + sh + '"/>')
        if (y > 8 && y % 48 < step) {
          baseRects.push(
            '<rect class="sp-edge" x="' +
              (left - 4) +
              '" y="' +
              y +
              '" width="' +
              (effW + 8) +
              '" height="4"/>',
          )
          baseRects.push(
            '<rect class="sp-hi" x="' +
              (left - 2) +
              '" y="' +
              y +
              '" width="' +
              (effW + 4) +
              '" height="2"/>',
          )
          baseRects.push(
            '<rect class="sp-bark" x="' + (left - 2) + '" y="' + (y + 2) + '" width="2" height="2"/>',
          )
          baseRects.push(
            '<rect class="sp-bark" x="' + (left + effW) + '" y="' + (y + 2) + '" width="2" height="2"/>',
          )
        }
      } else {
        const knot = ((y / step) | 0) % 3
        if (knot === 0)
          baseRects.push(
            '<rect class="sp-hi" x="' + left + '" y="' + y + '" width="2" height="' + Math.min(4, sh) + '"/>',
          )
        else if (knot === 1)
          baseRects.push(
            '<rect class="sp-bark" x="' +
              (left + 2) +
              '" y="' +
              y +
              '" width="2" height="' +
              Math.min(4, sh) +
              '"/>',
          )
        else
          baseRects.push(
            '<rect class="sp-bark" x="' +
              (left + Math.max(2, effW - 2)) +
              '" y="' +
              (y + 2) +
              '" width="2" height="2"/>',
          )
      }

      const eW = Math.max(2, effW - 4)
      energyRects.push(
        '<rect class="sp-efill" x="' +
          (left + 2) +
          '" y="' +
          y +
          '" width="' +
          eW +
          '" height="' +
          sh +
          '"/>',
      )
      if (((y / step) | 0) % 2 === 0)
        energyRects.push('<rect class="sp-espk" x="' + (left + 2) + '" y="' + y + '" width="2" height="2"/>')
    }
  }

  return (
    '<svg class="spineSvg" width="' +
    W +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    h +
    '" shape-rendering="crispEdges" aria-hidden="true" data-style="' +
    style +
    '">' +
    '<g class="sp-base">' +
    baseRects.join('') +
    '</g>' +
    '<g class="sp-energy">' +
    energyRects.join('') +
    '</g>' +
    '</svg>'
  )
}

/**
 * Pixel-art finish base (144 × 46 on a strict 2px pixel grid):
 * - default: crisp minimal constellation anchor & stepped horizon ticks;
 * - organic: tall, deeply curved spreading tree roots starting higher from the trunk and branching deep;
 * - mechanical: industrial pipe manifold collar, twin exhaust pipes & fading drain grate.
 */
export function finishBaseSVG(style: TreeStyleId = 'default', cls = 'rootSvg'): string {
  const rects: [x: number, y: number, w: number, h: number, c: string, op?: string][] =
    style === 'default'
      ? [
          // Clean straight constellation anchor with stepped pixel wings
          [70, 0, 4, 14, 'rt-edge'],
          [70, 0, 4, 14, 'rt-vein'],
          [66, 12, 12, 2, 'rt-edge'],
          [62, 14, 20, 2, 'rt-core'],
          [68, 14, 8, 4, 'rt-vein'],
          [66, 18, 12, 2, 'rt-edge'],
          [70, 20, 4, 6, 'rt-vein', '0.75'],
          // Minimal constellation side ticks fading cleanly outward
          [52, 14, 6, 2, 'rt-edge', '0.75'],
          [86, 14, 6, 2, 'rt-edge', '0.75'],
          [40, 14, 6, 2, 'rt-edge', '0.5'],
          [98, 14, 6, 2, 'rt-edge', '0.5'],
          [28, 14, 4, 2, 'rt-edge', '0.3'],
          [112, 14, 4, 2, 'rt-edge', '0.3'],
          [70, 28, 4, 2, 'rt-edge', '0.45'],
          [70, 34, 4, 2, 'rt-edge', '0.25'],
        ]
      : style === 'mechanical'
        ? [
            // Tall flanged vertical intake neck from the pipe spine
            [64, 0, 16, 6, 'rt-edge'],
            [66, 0, 12, 4, 'rt-core'],
            [70, 0, 4, 12, 'rt-vein'],
            [66, 4, 2, 2, 'rt-bark'],
            [76, 4, 2, 2, 'rt-bark'],
            // Central pressurized manifold block
            [48, 6, 48, 10, 'rt-edge'],
            [50, 8, 44, 6, 'rt-core'],
            [54, 8, 4, 6, 'rt-bark'],
            [62, 8, 20, 6, 'rt-vein'],
            [86, 8, 4, 6, 'rt-bark'],
            // Left & right 90° stepped exhaust pipes with bolted flanges
            [30, 8, 18, 6, 'rt-edge'],
            [96, 8, 18, 6, 'rt-edge'],
            [32, 10, 16, 2, 'rt-core'],
            [96, 10, 16, 2, 'rt-core'],
            [28, 8, 2, 14, 'rt-edge', '0.88'],
            [114, 8, 2, 14, 'rt-edge', '0.88'],
            [30, 14, 6, 10, 'rt-core', '0.82'],
            [108, 14, 6, 10, 'rt-core', '0.82'],
            [22, 18, 8, 4, 'rt-edge', '0.68'],
            [114, 18, 8, 4, 'rt-edge', '0.68'],
            // Lower manifold grate & coolant steam vents
            [44, 16, 56, 6, 'rt-bark', '0.88'],
            [52, 16, 4, 6, 'rt-vein', '0.78'],
            [60, 16, 4, 6, 'rt-vein', '0.78'],
            [70, 16, 4, 10, 'rt-vein', '0.9'],
            [80, 16, 4, 6, 'rt-vein', '0.78'],
            [88, 16, 4, 6, 'rt-vein', '0.78'],
            [38, 22, 68, 2, 'rt-edge', '0.7'],
            // Deeper stepped drain fade-out
            [14, 22, 6, 2, 'rt-edge', '0.45'],
            [124, 22, 6, 2, 'rt-edge', '0.45'],
            [26, 26, 10, 2, 'rt-bark', '0.5'],
            [108, 26, 10, 2, 'rt-bark', '0.5'],
            [46, 26, 10, 2, 'rt-edge', '0.55'],
            [66, 26, 12, 2, 'rt-vein', '0.6'],
            [88, 26, 10, 2, 'rt-edge', '0.55'],
            [34, 32, 6, 2, 'rt-bark', '0.35'],
            [104, 32, 6, 2, 'rt-bark', '0.35'],
            [56, 32, 6, 2, 'rt-edge', '0.35'],
            [82, 32, 6, 2, 'rt-edge', '0.35'],
            [70, 34, 4, 4, 'rt-vein', '0.35'],
            [68, 40, 8, 2, 'rt-edge', '0.22'],
          ]
        : [
            // Organic: tall, sweeping curved trunk base flaring smoothly from y=0 and branching deep to y=46
            // High curved trunk neck entering smoothly from the spine
            [66, 0, 2, 8, 'rt-edge'],
            [76, 0, 2, 8, 'rt-edge'],
            [68, 0, 8, 10, 'rt-core'],
            [70, 0, 4, 16, 'rt-vein'],
            [68, 2, 2, 4, 'rt-bark'],
            [74, 4, 2, 4, 'rt-bark'],
            // Graceful upper flare curving smoothly outward left & right
            [62, 6, 4, 4, 'rt-edge'],
            [78, 6, 4, 4, 'rt-edge'],
            [64, 8, 16, 4, 'rt-core'],
            [58, 10, 6, 4, 'rt-edge'],
            [80, 10, 6, 4, 'rt-edge'],
            [60, 12, 24, 4, 'rt-core'],
            [62, 12, 4, 2, 'rt-bark'],
            [78, 12, 4, 2, 'rt-bark'],
            [66, 14, 12, 2, 'rt-vein'],
            // Sweeping primary left, center, and right curved roots
            [50, 14, 10, 4, 'rt-edge'],
            [84, 14, 10, 4, 'rt-edge'],
            [52, 16, 14, 4, 'rt-core'],
            [78, 16, 14, 4, 'rt-core'],
            [66, 16, 12, 6, 'rt-bark'],
            [70, 16, 4, 10, 'rt-vein'],
            [40, 18, 12, 4, 'rt-edge', '0.92'],
            [92, 18, 12, 4, 'rt-edge', '0.92'],
            [42, 20, 14, 4, 'rt-core', '0.88'],
            [88, 20, 14, 4, 'rt-core', '0.88'],
            [56, 20, 10, 6, 'rt-core', '0.9'],
            [78, 20, 10, 6, 'rt-core', '0.9'],
            [46, 20, 4, 2, 'rt-bark', '0.88'],
            [94, 20, 4, 2, 'rt-bark', '0.88'],
            // Deep curving secondary root arches branching outward & downward
            [28, 22, 14, 4, 'rt-edge', '0.82'],
            [102, 22, 14, 4, 'rt-edge', '0.82'],
            [30, 24, 12, 2, 'rt-core', '0.78'],
            [102, 24, 12, 2, 'rt-core', '0.78'],
            [48, 24, 10, 6, 'rt-bark', '0.82'],
            [86, 24, 10, 6, 'rt-bark', '0.82'],
            [62, 24, 8, 6, 'rt-edge', '0.8'],
            [74, 24, 8, 6, 'rt-edge', '0.8'],
            [70, 26, 4, 8, 'rt-vein', '0.78'],
            // Wide outer curved tendrils
            [18, 26, 12, 2, 'rt-edge', '0.65'],
            [114, 26, 12, 2, 'rt-edge', '0.65'],
            [22, 28, 10, 2, 'rt-bark', '0.58'],
            [112, 28, 10, 2, 'rt-bark', '0.58'],
            [38, 28, 10, 4, 'rt-edge', '0.68'],
            [96, 28, 10, 4, 'rt-edge', '0.68'],
            [54, 30, 8, 4, 'rt-bark', '0.65'],
            [82, 30, 8, 4, 'rt-bark', '0.65'],
            [66, 32, 12, 4, 'rt-edge', '0.6'],
            // Deepest rootlets & pixel-dissolve soil tips fading smoothly out
            [10, 30, 8, 2, 'rt-edge', '0.45'],
            [126, 30, 8, 2, 'rt-edge', '0.45'],
            [16, 34, 6, 2, 'rt-bark', '0.38'],
            [122, 34, 6, 2, 'rt-bark', '0.38'],
            [30, 34, 8, 2, 'rt-edge', '0.45'],
            [106, 34, 8, 2, 'rt-edge', '0.45'],
            [46, 36, 8, 2, 'rt-bark', '0.42'],
            [90, 36, 8, 2, 'rt-bark', '0.42'],
            [62, 36, 6, 4, 'rt-edge', '0.42'],
            [76, 36, 6, 4, 'rt-edge', '0.42'],
            [70, 36, 4, 6, 'rt-vein', '0.4'],
            [24, 38, 4, 2, 'rt-edge', '0.28'],
            [116, 38, 4, 2, 'rt-edge', '0.28'],
            [40, 40, 6, 2, 'rt-edge', '0.28'],
            [98, 40, 6, 2, 'rt-edge', '0.28'],
            [56, 42, 6, 2, 'rt-bark', '0.25'],
            [82, 42, 6, 2, 'rt-bark', '0.25'],
            [70, 44, 4, 2, 'rt-vein', '0.24'],
          ]
  const body = rects
    .map(
      ([x, y, w, h, c, op]) =>
        '<rect class="' +
        c +
        '" x="' +
        x +
        '" y="' +
        y +
        '" width="' +
        w +
        '" height="' +
        h +
        '"' +
        (op ? ' opacity="' + op + '"' : '') +
        '/>',
    )
    .join('')
  return (
    '<svg class="' +
    cls +
    '" width="144" height="46" viewBox="0 0 144 46" shape-rendering="crispEdges" aria-hidden="true" data-style="' +
    style +
    '">' +
    body +
    '</svg>'
  )
}

/** Back-compat alias for the organic spreading root SVG. */
export const finishRootSVG = (cls = 'rootSvg') => finishBaseSVG('organic', cls)
