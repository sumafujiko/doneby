// Branches, curved/piped spine geometry, and finish base pixel art — all pure, zero-DOM on a 2px pixel grid.
// Structural styles:
// - organic: gently swaying curved pixel trunk, seeded varied natural branches with trunk shoulder flare, spreading roots;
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
 * - Organic branches vary subtly by `seed`, flare naturally at the trunk shoulder, and thicken near the spine.
 * - Mechanical branches form crisp 90° flanged industrial pipe elbows with collared end joints.
 */
export function branchCells(
  w: number,
  h: number,
  px = 2,
  shape = branchShape(w, h, px),
  seed = 0,
  style: TreeStyleId = 'organic',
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
    // Add flanged pipe collars at spine joint and leaf socket (strictly inside box)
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

  // Organic: quadratic curve from the node, subtly varied by `seed` so every branch has natural character
  const vX = seed ? ((seed % 7) - 3) * 0.06 : 0 // -0.18 .. +0.18
  const vY = seed ? ((seed >>> 3) % 5) * 0.08 : 0 // 0 .. 0.32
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

  // Natural trunk shoulder flare + thicker first third near the spine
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
  // Natural root/trunk collar pixel above the start cell so the branch merges smoothly into the trunk
  if (ch >= 2) addThick(0, ch - 1)
  // Subtle deterministic pixel bark bud on ~half of seeded organic branches (kept strictly inside box)
  if (seed && (seed & 1) === 1 && path.length > 4) {
    const mid = path[Math.floor(path.length * 0.55)]
    addThick(mid[0], mid[1] + (seed & 2 ? -1 : 1))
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
  style: TreeStyleId = 'organic',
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
 * Gives the spine natural organic sway (biological) or stepped industrial pipe jogs (mechanical)
 * instead of a rigid straight line, while staying anchored at `0` near the top and bottom caps.
 */
export function spineOffsetAt(y: number, totalH: number, style: TreeStyleId = 'organic', amp = 6): number {
  if (totalH <= 40 || amp <= 0) return 0
  // Smoothly taper back to 0 near top (wake) and bottom (finish) so caps connect dead-center
  const edge = Math.min(1, y / 44, Math.max(0, (totalH - y) / 44))
  if (edge <= 0) return 0
  if (style === 'mechanical') {
    // Crisp stepped industrial pipe jogs (square-wave segments with straight vertical runs)
    const phase = Math.floor(y / 130) % 4
    const raw = phase === 1 ? amp : phase === 3 ? -amp : 0
    return Math.round((raw * edge) / 2) * 2
  }
  // Organic: gentle multi-harmonic living tree sway quantized to the 2px pixel grid
  const wave = Math.sin(y / 95) * 0.78 + Math.sin(y / 215 + 0.9) * 0.22
  return Math.round((wave * amp * edge) / 2) * 2
}

/**
 * Full-height pixel-art spine SVG (strict 2px grid) containing both the curved/piped trunk
 * and an embedded energy-flow layer clipped via CSS `--ef` so energy follows the exact curve!
 */
export function spineSVG(totalH: number, style: TreeStyleId = 'organic', amp = 6, trunkW = 8): string {
  const h = Math.max(24, Math.ceil(totalH / 2) * 2)
  const pad = Math.max(10, amp + 8)
  const W = pad * 2 + trunkW + 4
  const cx = Math.floor(W / 2 / 2) * 2
  const half = Math.floor(trunkW / 2 / 2) * 2
  const step = style === 'mechanical' ? 6 : 6
  const baseRects: string[] = []
  const energyRects: string[] = []

  let prevX = cx
  for (let y = 0; y < h; y += step) {
    const sh = Math.min(step, h - y)
    const ox = spineOffsetAt(y + sh / 2, h, style, amp)
    const x = cx + ox
    const left = x - half
    // Horizontal connector elbow whenever the spine steps sideways so there are zero pixel gaps
    if (x !== prevX && y > 0) {
      const ex = Math.min(x, prevX) - half
      const ew = Math.abs(x - prevX) + trunkW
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

    // Outer pixel outline + core trunk/pipe fill
    baseRects.push(
      '<rect class="sp-edge" x="' + (left - 2) + '" y="' + y + '" width="2" height="' + sh + '"/>',
    )
    baseRects.push(
      '<rect class="sp-edge" x="' + (left + trunkW) + '" y="' + y + '" width="2" height="' + sh + '"/>',
    )
    baseRects.push(
      '<rect class="sp-core" x="' + left + '" y="' + y + '" width="' + trunkW + '" height="' + sh + '"/>',
    )

    if (style === 'mechanical') {
      // Metallic highlight stripe along left inner wall + periodic riveted pipe flange rings
      baseRects.push('<rect class="sp-hi" x="' + left + '" y="' + y + '" width="2" height="' + sh + '"/>')
      if (y > 8 && y % 48 < step) {
        baseRects.push(
          '<rect class="sp-edge" x="' +
            (left - 4) +
            '" y="' +
            y +
            '" width="' +
            (trunkW + 8) +
            '" height="4"/>',
        )
        baseRects.push(
          '<rect class="sp-hi" x="' +
            (left - 2) +
            '" y="' +
            y +
            '" width="' +
            (trunkW + 4) +
            '" height="2"/>',
        )
        baseRects.push(
          '<rect class="sp-bark" x="' + (left - 2) + '" y="' + (y + 2) + '" width="2" height="2"/>',
        )
        baseRects.push(
          '<rect class="sp-bark" x="' + (left + trunkW) + '" y="' + (y + 2) + '" width="2" height="2"/>',
        )
      }
    } else {
      // Organic pixel bark knots & subtle sunlight highlight grain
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
            (left + Math.max(2, trunkW - 2)) +
            '" y="' +
            (y + 2) +
            '" width="2" height="2"/>',
        )
    }

    // Stepped pixel energy core running inside the exact spine curve
    const eW = Math.max(2, trunkW - 4)
    energyRects.push(
      '<rect class="sp-efill" x="' + (left + 2) + '" y="' + y + '" width="' + eW + '" height="' + sh + '"/>',
    )
    if (((y / step) | 0) % 2 === 0)
      energyRects.push('<rect class="sp-espk" x="' + (left + 2) + '" y="' + y + '" width="2" height="2"/>')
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
 * Pixel-art spreading tree root system (organic) or industrial pipe manifold drain (mechanical)
 * for the finish cap (120 × 28 on a strict 2px pixel grid).
 */
export function finishBaseSVG(style: TreeStyleId = 'organic', cls = 'rootSvg'): string {
  // All coordinates are exact multiples of 2px for crisp square-pixel rendering.
  const rects: [x: number, y: number, w: number, h: number, c: string, op?: string][] =
    style === 'mechanical'
      ? [
          // Top flanged collar connecting straight into the pipe spine
          [52, 0, 16, 4, 'rt-edge'],
          [54, 0, 12, 2, 'rt-core'],
          [58, 0, 4, 8, 'rt-vein'],
          [54, 2, 2, 2, 'rt-bark'],
          [64, 2, 2, 2, 'rt-bark'],
          // Central pressurized manifold block
          [38, 4, 44, 8, 'rt-edge'],
          [40, 6, 40, 4, 'rt-core'],
          [44, 6, 4, 4, 'rt-bark'],
          [52, 6, 16, 4, 'rt-vein'],
          [72, 6, 4, 4, 'rt-bark'],
          // Left & right 90° exhaust pipes with bolted flanges
          [22, 6, 16, 6, 'rt-edge'],
          [82, 6, 16, 6, 'rt-edge'],
          [24, 8, 14, 2, 'rt-core'],
          [82, 8, 14, 2, 'rt-core'],
          [20, 6, 2, 10, 'rt-edge', '0.85'],
          [98, 6, 2, 10, 'rt-edge', '0.85'],
          [22, 12, 6, 6, 'rt-core', '0.8'],
          [92, 12, 6, 6, 'rt-core', '0.8'],
          // Lower grate vents & coolant steam pixels fading down
          [34, 12, 52, 4, 'rt-bark', '0.85'],
          [42, 12, 4, 4, 'rt-vein', '0.75'],
          [50, 12, 4, 4, 'rt-vein', '0.75'],
          [58, 12, 4, 6, 'rt-vein', '0.85'],
          [66, 12, 4, 4, 'rt-vein', '0.75'],
          [74, 12, 4, 4, 'rt-vein', '0.75'],
          [28, 16, 64, 2, 'rt-edge', '0.65'],
          // Stepped industrial drain fade-out pixels
          [12, 12, 6, 2, 'rt-edge', '0.5'],
          [102, 12, 6, 2, 'rt-edge', '0.5'],
          [20, 18, 8, 2, 'rt-bark', '0.5'],
          [92, 18, 8, 2, 'rt-bark', '0.5'],
          [38, 18, 8, 2, 'rt-edge', '0.5'],
          [54, 18, 12, 2, 'rt-vein', '0.55'],
          [74, 18, 8, 2, 'rt-edge', '0.5'],
          [14, 20, 4, 2, 'rt-edge', '0.32'],
          [102, 20, 4, 2, 'rt-edge', '0.32'],
          [30, 22, 6, 2, 'rt-bark', '0.32'],
          [84, 22, 6, 2, 'rt-bark', '0.32'],
          [48, 22, 4, 2, 'rt-edge', '0.3'],
          [68, 22, 4, 2, 'rt-edge', '0.3'],
          [58, 24, 4, 2, 'rt-vein', '0.3'],
        ]
      : [
          // Trunk neck joining the finish node
          [54, 0, 2, 6, 'rt-edge'],
          [64, 0, 2, 6, 'rt-edge'],
          [56, 0, 8, 6, 'rt-core'],
          [58, 0, 4, 8, 'rt-vein'],
          [56, 2, 2, 2, 'rt-bark'],
          [62, 4, 2, 2, 'rt-bark'],
          // Upper crown flare spreading left & right
          [48, 4, 6, 2, 'rt-edge'],
          [66, 4, 6, 2, 'rt-edge'],
          [46, 6, 28, 4, 'rt-core'],
          [42, 6, 4, 2, 'rt-edge'],
          [74, 6, 4, 2, 'rt-edge'],
          [50, 6, 4, 2, 'rt-bark'],
          [66, 6, 4, 2, 'rt-bark'],
          [54, 8, 12, 2, 'rt-vein'],
          // Primary left, center, and right roots stepping down
          [34, 8, 12, 4, 'rt-core'],
          [74, 8, 12, 4, 'rt-core'],
          [32, 8, 2, 4, 'rt-edge'],
          [86, 8, 2, 4, 'rt-edge'],
          [38, 10, 4, 2, 'rt-bark'],
          [78, 10, 4, 2, 'rt-bark'],
          [48, 10, 8, 4, 'rt-core'],
          [64, 10, 8, 4, 'rt-core'],
          [56, 10, 8, 6, 'rt-bark'],
          [58, 10, 4, 6, 'rt-vein'],
          // Secondary root forks (mid fade)
          [22, 12, 14, 2, 'rt-edge', '0.85'],
          [84, 12, 14, 2, 'rt-edge', '0.85'],
          [26, 14, 10, 2, 'rt-core', '0.8'],
          [84, 14, 10, 2, 'rt-core', '0.8'],
          [40, 12, 8, 4, 'rt-bark', '0.85'],
          [72, 12, 8, 4, 'rt-bark', '0.85'],
          [50, 14, 6, 4, 'rt-edge', '0.75'],
          [64, 14, 6, 4, 'rt-edge', '0.75'],
          [58, 16, 4, 4, 'rt-vein', '0.75'],
          // Outer tendrils & pixel-dissolve soil speckles (fading down)
          [14, 14, 8, 2, 'rt-edge', '0.6'],
          [98, 14, 8, 2, 'rt-edge', '0.6'],
          [18, 16, 6, 2, 'rt-bark', '0.5'],
          [96, 16, 6, 2, 'rt-bark', '0.5'],
          [34, 16, 6, 2, 'rt-edge', '0.6'],
          [80, 16, 6, 2, 'rt-edge', '0.6'],
          [44, 18, 6, 2, 'rt-bark', '0.55'],
          [70, 18, 6, 2, 'rt-bark', '0.55'],
          [56, 20, 8, 2, 'rt-edge', '0.5'],
          // Distant fading pixel tips
          [6, 16, 4, 2, 'rt-edge', '0.35'],
          [110, 16, 4, 2, 'rt-edge', '0.35'],
          [12, 20, 4, 2, 'rt-bark', '0.3'],
          [104, 20, 4, 2, 'rt-bark', '0.3'],
          [28, 20, 4, 2, 'rt-edge', '0.35'],
          [88, 20, 4, 2, 'rt-edge', '0.35'],
          [42, 22, 4, 2, 'rt-edge', '0.3'],
          [74, 22, 4, 2, 'rt-edge', '0.3'],
          [54, 24, 4, 2, 'rt-bark', '0.28'],
          [62, 24, 4, 2, 'rt-bark', '0.28'],
          [58, 26, 4, 2, 'rt-vein', '0.25'],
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
    '" width="120" height="28" viewBox="0 0 120 28" shape-rendering="crispEdges" aria-hidden="true" data-style="' +
    style +
    '">' +
    body +
    '</svg>'
  )
}

/** Back-compat alias for the organic spreading root SVG. */
export const finishRootSVG = (cls = 'rootSvg') => finishBaseSVG('organic', cls)
