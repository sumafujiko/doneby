// What each theme (core/looks.ts) looks like: its background and its header banner, drawn in square pixels on a canvas.
// All original, all made from a few numbers: nothing is loaded. Each function draws into a box of W × H css px, so the
// same code draws the whole app, the top bar and the small previews in Collection. `u` is the size of one pixel.
// Backgrounds move, headers never do. What stands still in a background is drawn once, on a layer of its own, so a
// frame costs a phone next to nothing.
import type { LookId } from '../core/looks'

/** The theme's pattern colours (--p1 to --p3 in looks.css), its background, text and the accent. */
export interface Ink {
  p1: string
  p2: string
  p3: string
  bg: string
  ink: string
  acc: string
}
export interface Scene {
  ctx: CanvasRenderingContext2D
  W: number
  H: number
  u: number
  ink: Ink
  dark: boolean
  /** seconds, for what moves; 0 in still pictures */
  t: number
  /** how far the day is, 0 at 5:00 to 1 at 23:00 */
  day: number
}

/** One pixel of the pattern: bigger on bigger screens, so it looks the same size to the eye. */
export const pixel = (w: number) => (w < 720 ? 2 : w < 2200 ? 3 : 4)

const hash = (x: number, y: number) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const smooth = (t: number) => t * t * (3 - 2 * t)
/** Soft hills between 0 and 1. */
function hills(x: number, y: number) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = smooth(x - xi),
    fy = smooth(y - yi),
    a = hash(xi, yi),
    b = hash(xi + 1, yi),
    c = hash(xi, yi + 1),
    d = hash(xi + 1, yi + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
const snap = (v: number, u: number) => Math.round(v / u) * u

/** What stands still in a background: drawn once, then laid down with every frame. */
function still(s: Scene, draw: (s: Scene) => void) {
  const cv = document.createElement('canvas'),
    ctx = cv.getContext('2d')!
  cv.width = s.ctx.canvas.width
  cv.height = s.ctx.canvas.height
  ctx.setTransform(s.ctx.getTransform())
  draw({ ...s, ctx })
  return () => {
    s.ctx.globalAlpha = 1
    s.ctx.drawImage(cv, 0, 0, s.W, s.H)
  }
}

/** A ring of pixels. `dash`: draw only this share of it, in dashes, `turn` steps further round. */
function ring(s: Scene, cx: number, cy: number, r: number, dash = 1, turn = 0) {
  const { ctx, u } = s,
    n = Math.ceil((Math.PI * 2 * r) / u)
  let last = ''
  for (let i = 0; i < n; i++) {
    if (dash < 1 && ((((i - turn) % 16) + 16) % 16) / 16 >= dash) continue
    const a = (i / n) * Math.PI * 2,
      x = snap(cx + Math.cos(a) * r, u),
      y = snap(cy + Math.sin(a) * r, u),
      k = x + ',' + y
    if (k !== last) ctx.fillRect(x, y, u, u)
    last = k
  }
}

/* ----- done/by: a wave of dots (the living one, with ripples, is in fx/dots.ts) ----- */
export function dotWave(x: number, y: number, phase: number) {
  const a = Math.sin(x * 0.017 - phase * 0.9 + y * 0.011),
    b = Math.cos(x * 0.011 + phase * 0.52 - y * 0.018)
  return (a * 0.65 + b * 0.35 + 1) * 0.5
}
function dotsBack(s: Scene) {
  const { ctx, W, H, ink, u } = s,
    g = 7 * u
  for (let y = g / 2; y < H; y += g)
    for (let x = g / 2; x < W; x += g) {
      const w = dotWave(x * (14 / g), y * (14 / g), s.t || 2),
        q = w > 0.72 ? u * 2 : u
      ctx.globalAlpha = 0.16 + w * 0.3
      ctx.fillStyle = w > 0.9 ? ink.acc : ink.p1
      ctx.fillRect(Math.round(x - q / 2), Math.round(y - q / 2), q, q)
    }
}
/** A dot-matrix board: slashes lit up on it, thinning out towards the text. */
function dotsBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    g = H < 80 ? 4 : 5,
    q = g - 2,
    rows = Math.floor(H / g),
    y0 = Math.floor((H - rows * g) / 2)
  for (let c = 0; c * g < W; c++)
    for (let r = 0; r < rows; r++) {
      const x = c * g,
        along = c + r, // a slash leans to the right
        lane = Math.floor(along / 9),
        on = along % 9 < 3 && hash(lane, 7) > 0.3,
        k = clear(x + g / 2)
      if (k <= 0) continue
      const red = on && hash(lane, 3) > 0.82
      ctx.globalAlpha = k * (on ? (red ? 0.95 : 0.5) : 0.14)
      ctx.fillStyle = red ? ink.acc : on ? ink.ink : ink.p1
      ctx.fillRect(x, y0 + r * g, q, q)
    }
}

/* ----- High Ground: contour lines that creep over the land, as if it rose very slowly ----- */
function contourBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    wide = Math.max(150, Math.min(300, W * 0.2 + 110)) * (u < 2 ? 0.45 : 1),
    nx = Math.ceil(W / u) + 1,
    ny = Math.ceil(H / u) + 1,
    // the height of the land under each pixel: worked out once
    land = new Float32Array(nx * ny),
    glow = new Float32Array(nx * ny),
    small = document.createElement('canvas'),
    sc = small.getContext('2d')!
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = (i * u) / wide,
        y = (j * u) / wide
      land[j * nx + i] =
        (hills(x + 3.1, y + 8.7) * 0.78 + hills(x * 2.3 + 40, y * 2.3 + 11) * 0.22) * CONTOURS
    }
  // one picture pixel for each square, enlarged when it is laid down
  small.width = nx - 1
  small.height = ny - 1
  const img = sc.createImageData(nx - 1, ny - 1),
    px = img.data,
    colour = (c: string) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number),
    minor = colour(ink.p1),
    major = colour(ink.p2),
    aMinor = dark ? 0.42 : 0.38,
    aMajor = dark ? 0.4 : 0.42
  let first = true
  return () => {
    const up = s.t * 0.07,
      ease = first ? 1 : 0.35
    first = false
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx - 1; i++) {
        const at = j * nx + i,
          v = Math.floor(land[at] + up),
          right = Math.floor(land[at + 1] + up),
          o = v !== right ? right : Math.floor(land[at - nx] + up),
          q = ((j - 1) * (nx - 1) + i) * 4
        let to = 0
        if (o !== v) {
          const main = Math.max(o, v) % 4 === 0,
            c = main ? major : minor
          to = main ? aMajor : aMinor
          px[q] = c[0]
          px[q + 1] = c[1]
          px[q + 2] = c[2]
        } else if (!glow[at]) continue
        // a line fades from one square to the next instead of jumping
        const g = glow[at] + (to - glow[at]) * ease
        glow[at] = g < 0.01 ? 0 : g
        px[q + 3] = glow[at] * 255
      }
    sc.putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = 1
    ctx.drawImage(small, 0, 0, (nx - 1) * u, (ny - 1) * u)
  }
}
const CONTOURS = 11
/** Three ridges, one behind the other, with a survey mark on the top. */
function contourBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    u = 2,
    rows = Math.floor(H / u)
  const ridge = (x: number, n: number) =>
    hills(x / (150 - n * 26) + n * 17, n * 5.3) * 0.7 + hills(x / 34, n) * 0.14
  for (let n = 0; n < 3; n++)
    for (let x = 0; x < W; x += u) {
      const k = clear(x)
      if (k <= 0) continue
      const top = Math.round(rows * (0.86 + n * 0.16 - ridge(x, n) * 1.02))
      ctx.fillStyle = [ink.p1, ink.p3, ink.p2][n]
      ctx.globalAlpha = k * [0.24, 0.32, 0.3][n]
      if (top < rows) ctx.fillRect(x, Math.max(0, top) * u, u, H - Math.max(0, top) * u)
      // the edge of the ridge, and hatching down its slope
      ctx.globalAlpha = k * [0.5, 0.65, 0.95][n]
      if (top < rows) ctx.fillRect(x, Math.max(0, top) * u, u, u)
      ctx.globalAlpha = k * 0.3
      for (let r = Math.max(0, top) + 3; r < rows; r += 1)
        if ((x / u + r) % 5 === 0 && n < 2) ctx.fillRect(x, r * u, u, u)
    }
}

/* ----- Notebook (id: stitch): A4 ruled page, red margin, and quiet pixel pen doodles that draw and fade ----- */
const DOODLES: readonly (readonly [number, number][])[] = [
  // steaming coffee cup
  [
    [1, 4],
    [1, 5],
    [1, 6],
    [1, 7],
    [1, 8],
    [2, 9],
    [3, 9],
    [4, 9],
    [5, 9],
    [6, 8],
    [6, 7],
    [6, 6],
    [6, 5],
    [6, 4],
    [5, 4],
    [4, 4],
    [3, 4],
    [2, 4],
    [7, 5],
    [8, 5],
    [8, 6],
    [8, 7],
    [7, 7],
    [3, 2],
    [3, 1],
    [5, 2],
    [5, 0],
  ],
  // 4-point sparkle star
  [
    [4, 0],
    [4, 1],
    [4, 2],
    [3, 3],
    [2, 4],
    [1, 4],
    [0, 4],
    [1, 4],
    [2, 4],
    [3, 5],
    [4, 6],
    [4, 7],
    [4, 8],
    [4, 7],
    [4, 6],
    [5, 5],
    [6, 4],
    [7, 4],
    [8, 4],
    [7, 4],
    [6, 4],
    [5, 3],
    [4, 2],
    [4, 4],
  ],
  // little margin arrow
  [
    [0, 6],
    [1, 5],
    [2, 4],
    [3, 4],
    [4, 4],
    [5, 4],
    [6, 4],
    [7, 4],
    [8, 4],
    [7, 3],
    [6, 2],
    [7, 5],
    [6, 6],
  ],
  // crisp check / tick mark
  [
    [0, 5],
    [1, 6],
    [2, 7],
    [3, 8],
    [4, 7],
    [5, 6],
    [6, 5],
    [7, 4],
    [8, 3],
    [9, 2],
  ],
  // tiny bookmark flag
  [
    [2, 1],
    [3, 1],
    [4, 1],
    [5, 1],
    [6, 1],
    [6, 2],
    [6, 3],
    [6, 4],
    [6, 5],
    [6, 6],
    [6, 7],
    [5, 6],
    [4, 5],
    [3, 6],
    [2, 7],
    [2, 6],
    [2, 5],
    [2, 4],
    [2, 3],
    [2, 2],
  ],
]

function drawDoodle(
  ctx: CanvasRenderingContext2D,
  path: readonly [number, number][],
  ox: number,
  oy: number,
  px: number,
  count: number,
  alpha: number,
  col: string,
  tipCol?: string,
) {
  ctx.fillStyle = col
  ctx.globalAlpha = alpha
  const n = Math.min(path.length, Math.max(0, count))
  for (let i = 0; i < n; i++) {
    const [dx, dy] = path[i]
    ctx.fillRect(ox + dx * px, oy + dy * px, px, px)
  }
  if (tipCol && n > 0 && n < path.length) {
    const [dx, dy] = path[n - 1]
    ctx.fillStyle = tipCol
    ctx.globalAlpha = Math.min(1, alpha * 1.45)
    ctx.fillRect(ox + dx * px, oy + dy * px, px, px)
  }
}

function notebookPage(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    mini = u < 2,
    row = mini ? 9 : W < 720 ? 24 : 30,
    line = 1,
    marginX = mini ? Math.round(W * 0.19) : W < 720 ? 26 : Math.round(Math.min(96, Math.max(64, W * 0.075)))

  // Faint horizontal ruled lines (always quiet so text on top stays effortless to read)
  ctx.fillStyle = ink.p1
  ctx.globalAlpha = dark ? 0.13 : 0.18
  for (let y = row; y < H; y += row) ctx.fillRect(0, y, W, line)

  // Very faint vertical squared guide marks in the far right margin on wide pages
  if (!mini && W >= 720) {
    ctx.globalAlpha = dark ? 0.06 : 0.08
    for (let x = marginX + row; x < W; x += row) ctx.fillRect(x, 0, 1, H)
  }

  // Classic red vertical margin rule (double line on full desktop page)
  ctx.fillStyle = ink.p2
  ctx.globalAlpha = dark ? 0.24 : 0.34
  ctx.fillRect(marginX, 0, line, H)
  if (!mini) {
    ctx.globalAlpha = dark ? 0.11 : 0.16
    ctx.fillRect(marginX + 3, 0, line, H)
  }

  // Quiet square binder punch holes along the far left edge on desktop/previews
  if (W >= 140) {
    const holeX = Math.max(4, Math.round(marginX * 0.36)),
      holeS = mini ? 3 : 8
    ctx.fillStyle = ink.p1
    ctx.globalAlpha = dark ? 0.22 : 0.26
    for (const frac of [0.22, 0.5, 0.78]) {
      const hy = snap(H * frac, u)
      ctx.fillRect(holeX, hy, holeS, 1)
      ctx.fillRect(holeX, hy + holeS - 1, holeS, 1)
      ctx.fillRect(holeX, hy, 1, holeS)
      ctx.fillRect(holeX + holeS - 1, hy, 1, holeS)
    }
  }
}

function stitchBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    mini = u < 2,
    px = mini ? 2 : Math.max(2, u),
    marginX = mini ? Math.round(W * 0.19) : W < 720 ? 28 : Math.round(Math.min(96, Math.max(64, W * 0.07))),
    page = still(s, notebookPage),
    slots = mini ? 2 : W < 720 ? 2 : 3,
    cycle = 12
  return () => {
    page()
    for (let k = 0; k < slots; k++) {
      const phase = s.t + k * (cycle / slots) + 2.4,
        round = Math.floor(phase / cycle),
        local = phase - round * cycle,
        dIdx = (k * 2 + round) % DOODLES.length,
        doodle = DOODLES[dIdx],
        drawT = 3.2,
        holdT = 8.8
      let count = doodle.length,
        alpha = dark ? 0.48 : 0.56
      if (local < drawT) {
        count = Math.max(1, Math.floor((local / drawT) * doodle.length))
      } else if (local > holdT) {
        alpha *= Math.max(0, 1 - (local - holdT) / (cycle - holdT))
      }
      if (alpha <= 0.01) continue
      let ox: number, oy: number
      if (mini) {
        // Mini preview card: place two crisp doodles cleanly beside the red margin
        ox = snap(k === 0 ? marginX + 10 : W - 26, px)
        oy = snap(k === 0 ? H * 0.24 : H * 0.54, px)
      } else if (W < 720) {
        // Phone: tidy left margin well clear of centered content
        ox = snap(Math.max(4, marginX - 10 * px), px)
        oy = snap(H * (k === 0 ? 0.17 : 0.72), px)
      } else if (k < 2) {
        // Desktop right margin: completely clear of the Focus panel and spine
        ox = snap(W - 44 - hash(round, k + 3) * 16, px)
        oy = snap(H * (k === 0 ? 0.22 + hash(round, 11) * 0.14 : 0.58 + hash(round, 17) * 0.18), px)
      } else {
        // Desktop lower-left margin: sits below the Focus panel
        ox = snap(Math.max(14, marginX * 0.48 - 4 * px), px)
        oy = snap(H * (0.72 + hash(round, 23) * 0.12), px)
      }
      drawDoodle(ctx, doodle, ox, oy, px, count, alpha, ink.p3, ink.p2)
    }
  }
}

function stitchBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    row = H < 44 ? 6 : 9
  // Faint ruled lines across the header
  ctx.fillStyle = ink.p1
  for (let y = row; y < H - 3; y += row) {
    for (let x = 0; x < W; x += 6) {
      const k = clear(x)
      if (k <= 0.08) continue
      ctx.globalAlpha = k * 0.34
      ctx.fillRect(x, y, 6, 1)
    }
  }
  // Red margin line on left & right clear areas + small margin doodles
  const mx = Math.round(W * 0.24)
  if (clear(mx) > 0.2) {
    ctx.fillStyle = ink.p2
    ctx.globalAlpha = clear(mx) * 0.75
    ctx.fillRect(mx, 0, 2, H)
  }
  const px = H < 44 ? 1 : 2,
    spots = [
      [Math.round(W * 0.28), Math.round(H * 0.22), 1],
      [Math.round(W * 0.74), Math.round(H * 0.2), 0],
      [Math.round(W * 0.84), Math.round(H * 0.24), 3],
    ] as const
  for (const [x, y, idx] of spots) {
    const k = clear(x + 8)
    if (k < 0.25) continue
    drawDoodle(ctx, DOODLES[idx], x, y, px, DOODLES[idx].length, k * 0.8, ink.p3)
  }
}

/* ----- Tree Shade (id: draft): handcrafted square-pixel tree swaying at one side, sunlight by day, moonlight & stars at night ----- */
interface CanopyClump {
  dx: number
  dy: number
  rx: number
  ry: number
  seed: number
  phase: number
  layer: 0 | 1 | 2
}
const CANOPY: readonly CanopyClump[] = [
  // Deep shadow crown clusters behind the boughs
  { dx: -0.62, dy: -0.18, rx: 0.46, ry: 0.28, seed: 3, phase: 0.3, layer: 0 },
  { dx: -0.18, dy: -0.34, rx: 0.52, ry: 0.32, seed: 7, phase: 1.0, layer: 0 },
  { dx: 0.24, dy: -0.22, rx: 0.44, ry: 0.3, seed: 11, phase: 1.8, layer: 0 },
  { dx: -0.88, dy: 0.04, rx: 0.34, ry: 0.2, seed: 15, phase: 0.6, layer: 0 },
  // Mid foliage leaf clusters
  { dx: -0.78, dy: -0.02, rx: 0.38, ry: 0.22, seed: 21, phase: 0.5, layer: 1 },
  { dx: -0.42, dy: -0.24, rx: 0.44, ry: 0.26, seed: 29, phase: 1.2, layer: 1 },
  { dx: -0.04, dy: -0.38, rx: 0.42, ry: 0.24, seed: 37, phase: 1.9, layer: 1 },
  { dx: 0.16, dy: -0.06, rx: 0.4, ry: 0.24, seed: 43, phase: 2.5, layer: 1 },
  { dx: -0.32, dy: 0.06, rx: 0.36, ry: 0.2, seed: 51, phase: 1.5, layer: 1 },
  // Outer sunlit / moonlit crown tufts
  { dx: -0.96, dy: -0.08, rx: 0.24, ry: 0.14, seed: 61, phase: 0.9, layer: 2 },
  { dx: -0.56, dy: -0.36, rx: 0.28, ry: 0.16, seed: 67, phase: 1.4, layer: 2 },
  { dx: -0.14, dy: -0.46, rx: 0.3, ry: 0.16, seed: 73, phase: 2.2, layer: 2 },
  { dx: 0.22, dy: -0.28, rx: 0.26, ry: 0.16, seed: 79, phase: 2.8, layer: 2 },
]

/** Draw a crisp notched square-pixel leaf clump (solid organic silhouette + sky-peek flecks + rim highlights). */
function drawLeafClump(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  u: number,
  seed: number,
  bodyCol: string,
  bodyAlpha: number,
  rimCol?: string,
  rimAlpha = 0,
  dappled = false,
) {
  const gx0 = snap(cx, u),
    gy0 = snap(cy, u),
    cols = Math.max(2, Math.round(rx / u)),
    rows = Math.max(2, Math.round(ry / u))
  for (let iy = -rows; iy <= rows; iy++) {
    const ny = iy / rows
    for (let ix = -cols; ix <= cols; ix++) {
      const nx = ix / cols
      // Organic ruffled leaf edge using angle harmonics + deterministic pixel jitter
      const ang = Math.atan2(ny, nx),
        ruffle = 0.86 + 0.14 * Math.sin(ang * 5 + seed) + 0.08 * Math.cos(ang * 3 - seed * 0.7),
        d = Math.hypot(nx, ny) / ruffle
      if (d > 1.0) continue
      const h = hash(ix + seed * 17, iy + seed * 31)
      // Jagged leaf edge pixels at the perimeter
      if (d > 0.82 && h < (d - 0.82) * 5.2) continue
      // Tiny dappled sky-peek pores inside mid canopy
      if (dappled && d < 0.72 && h > 0.91) continue
      // Sunlit / moonlit leaf tips along upper-left rim of the cluster
      const isRim = rimCol && rimAlpha > 0 && d > 0.56 && nx * 0.75 + ny < -0.25 && h > 0.34
      ctx.fillStyle = isRim ? rimCol : bodyCol
      ctx.globalAlpha = isRim ? rimAlpha : bodyAlpha
      ctx.fillRect(gx0 + ix * u, gy0 + iy * u, u, u)
    }
  }
}

/** Tapered pixel-art branch between two points with gentle upward curve. */
function drawBranch(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  arch: number,
  w0: number,
  w1: number,
  u: number,
  col: string,
  hiCol: string,
  alpha: number,
  hiAlpha: number,
) {
  const steps = Math.max(4, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / u))
  for (let i = 0; i <= steps; i++) {
    const f = i / steps,
      bx = snap(x0 + (x1 - x0) * f, u),
      by = snap(y0 + (y1 - y0) * f - Math.sin(f * Math.PI) * arch, u),
      w = snap(Math.max(u, w0 + (w1 - w0) * f), u)
    ctx.fillStyle = col
    ctx.globalAlpha = alpha
    ctx.fillRect(bx, by, w, w)
    if (i % 2 === 0 && w >= u * 2) {
      ctx.fillStyle = hiCol
      ctx.globalAlpha = hiAlpha
      ctx.fillRect(bx, by, u, u)
    }
  }
}

function treeBackdropStill(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    mini = u < 2,
    tx = snap(W * (mini ? 0.82 : W < 720 ? 0.94 : 0.89), u),
    crownY = snap(H * (mini ? 0.36 : 0.27), u),
    span = snap(Math.min(W * (mini ? 0.36 : 0.25), H * (mini ? 0.42 : 0.32)), u)

  if (dark) {
    // Crisp square-pixel crescent moon placed cleanly in open sky (never colliding with 18:14, tabs, or the tree)
    const mx = snap(W * (mini ? 0.38 : W < 720 ? 0.14 : 0.46), u),
      my = snap(H * (mini ? 0.15 : W < 720 ? 0.21 : 0.15), u),
      mr = snap(Math.max(u * 4, Math.min(W, H) * (mini ? 0.1 : 0.028)), u)
    // Soft pixel-dithered moonlight halo (no flat concentric rings)
    ctx.fillStyle = ink.p2
    const haloR = mr * 2.2
    for (let y = -haloR; y <= haloR; y += u) {
      for (let x = -haloR; x <= haloR; x += u) {
        const d = Math.hypot(x, y) / haloR
        if (d > 1 || d < 0.42) continue
        if (hash((mx + x) / u, (my + y) / u) < (1 - d) * 0.42) {
          ctx.globalAlpha = (1 - d) * 0.2
          ctx.fillRect(mx + x, my + y, u, u)
        }
      }
    }
    // Crisp pixel crescent body
    ctx.globalAlpha = 0.88
    for (let y = -mr; y <= mr; y += u) {
      for (let x = -mr; x <= mr; x += u) {
        const d1 = x * x + y * y,
          d2 = (x - mr * 0.46) * (x - mr * 0.46) + (y + mr * 0.18) * (y + mr * 0.18)
        if (d1 <= mr * mr && d2 > mr * mr * 0.74) {
          ctx.fillRect(mx + x, my + y, u, u)
        }
      }
    }
    // Quiet distant stars in the open sky
    const starCount = mini ? 8 : 22
    for (let i = 0; i < starCount; i++) {
      const sx = snap(hash(i, 31) * W * 0.72, u),
        sy = snap(hash(i, 47) * H * 0.58, u)
      if (Math.hypot(sx - mx, sy - my) < mr * 2.4) continue
      ctx.globalAlpha = 0.18 + hash(i, 53) * 0.34
      ctx.fillRect(sx, sy, u, u)
    }
  } else {
    // Sunny day: delicate pixel-dithered diagonal sunbeams filtering through the canopy
    ctx.fillStyle = ink.p2
    const beams = mini ? 2 : 4
    for (let b = 0; b < beams; b++) {
      const xStart = W * (0.64 + b * 0.085),
        beamW = snap(W * (0.036 + (b % 2) * 0.018), u)
      for (let y = 0; y < H * 0.74; y += u * 2) {
        const x = snap(xStart - y * 0.46, u),
          fade = Math.max(0, 1 - y / (H * 0.74))
        ctx.globalAlpha = (mini ? 0.09 : 0.065) * fade
        ctx.fillRect(x, y, beamW, u * 2)
      }
    }
  }

  // Organic tapering tree trunk with root flare at bottom-right
  const trunkW = snap(Math.max(u * 4, Math.min(W * 0.04, 34)), u),
    trunkTop = crownY - u * 2,
    trunkAlpha = dark ? 0.84 : 0.58,
    rimAlpha = dark ? 0.24 : 0.3
  for (let y = trunkTop; y < H; y += u) {
    const f = (y - trunkTop) / Math.max(1, H - trunkTop),
      curve = Math.sin(f * Math.PI * 0.85) * trunkW * 0.42 - f * trunkW * 0.15,
      flare = f > 0.82 ? Math.pow((f - 0.82) / 0.18, 2) * trunkW * 1.15 : 0,
      w = snap(trunkW * (0.56 + f * 0.55) + flare, u),
      x = snap(tx + curve - w * 0.5, u)
    ctx.fillStyle = ink.p3
    ctx.globalAlpha = trunkAlpha
    ctx.fillRect(x, y, w, u)
    // Bark texture notches
    if (!mini && hash(Math.round(y / u), 91) > 0.62 && w > u * 3) {
      ctx.fillStyle = ink.bg
      ctx.globalAlpha = dark ? 0.22 : 0.14
      ctx.fillRect(x + snap(w * 0.58, u), y, u, u)
    }
    // Sunlit / moonlit left rim along the trunk
    ctx.fillStyle = ink.p2
    ctx.globalAlpha = rimAlpha
    ctx.fillRect(x, y, u, u)
  }

  // Two angled organic boughs forking upward-left into the canopy + a small right branch
  drawBranch(
    ctx,
    tx - trunkW * 0.2,
    crownY + span * 0.18,
    tx - span * 0.84,
    crownY - span * 0.06,
    u * 3,
    trunkW * 0.48,
    u,
    u,
    ink.p3,
    ink.p2,
    trunkAlpha,
    rimAlpha,
  )
  drawBranch(
    ctx,
    tx - trunkW * 0.1,
    crownY + span * 0.02,
    tx - span * 0.46,
    crownY - span * 0.34,
    u * 2,
    trunkW * 0.36,
    u,
    u,
    ink.p3,
    ink.p2,
    trunkAlpha,
    rimAlpha,
  )
  drawBranch(
    ctx,
    tx - span * 0.46,
    crownY + span * 0.05,
    tx - span * 0.66,
    crownY - span * 0.2,
    u,
    trunkW * 0.22,
    u,
    u,
    ink.p3,
    ink.p2,
    trunkAlpha * 0.9,
    rimAlpha,
  )

  // Quiet mossy hill edge tucked under the roots at bottom-right
  ctx.fillStyle = ink.p1
  ctx.globalAlpha = dark ? 0.28 : 0.22
  for (let x = Math.round(W * 0.56); x < W; x += u) {
    const f = (x - W * 0.56) / (W * 0.44),
      h = snap(u * (1 + Math.sin(f * Math.PI * 0.6) * (mini ? 3 : 7)), u)
    ctx.fillRect(x, H - h, u, h)
  }
}

function draftBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    mini = u < 2,
    tx = snap(W * (mini ? 0.82 : W < 720 ? 0.94 : 0.89), u),
    crownY = snap(H * (mini ? 0.34 : 0.25), u),
    span = snap(Math.min(W * (mini ? 0.36 : 0.25), H * (mini ? 0.42 : 0.32)), u),
    base = still(s, treeBackdropStill),
    leafCount = mini ? 3 : W < 720 ? 4 : 6

  return () => {
    base()
    // Slow organic breeze gusts
    const gust = Math.sin(s.t * 0.52) * 0.65 + Math.sin(s.t * 1.12 + 1.1) * 0.35

    // Gently twinkling cross-stars in dark mode
    if (dark) {
      ctx.fillStyle = ink.p2
      const twink = mini ? 3 : 7
      for (let i = 0; i < twink; i++) {
        const sx = snap(hash(i + 40, 11) * W * 0.66, u),
          sy = snap(hash(i + 40, 29) * H * 0.52, u),
          tw = 0.25 + 0.62 * Math.pow((Math.sin(s.t * 1.25 + i * 2.1) + 1) * 0.5, 2)
        ctx.globalAlpha = tw
        ctx.fillRect(sx, sy, u, u)
        if (!mini && tw > 0.62) {
          ctx.globalAlpha = tw * 0.42
          ctx.fillRect(sx - u, sy, u * 3, u)
          ctx.fillRect(sx, sy - u, u, u * 3)
        }
      }
    }

    // Layered handcrafted square-pixel foliage canopy (back shade -> mid leafy body -> lit crown tips)
    for (const c of CANOPY) {
      const swayScale = c.layer === 0 ? 0.55 : c.layer === 1 ? 1.0 : 1.35,
        swayX = snap((Math.sin(s.t * 0.8 + c.phase) * 0.85 + gust * 1.15) * swayScale * u, u),
        swayY = snap(Math.cos(s.t * 0.6 + c.phase) * 0.4 * swayScale * u, u),
        cx = snap(tx + c.dx * span, u) + swayX,
        cy = snap(crownY + c.dy * span, u) + swayY,
        rx = snap(c.rx * span, u),
        ry = snap(c.ry * span, u)

      if (c.layer === 0) {
        drawLeafClump(ctx, cx, cy, rx, ry, u, c.seed, ink.p3, dark ? 0.72 : 0.32)
      } else if (c.layer === 1) {
        drawLeafClump(
          ctx,
          cx,
          cy,
          rx,
          ry,
          u,
          c.seed,
          ink.p1,
          dark ? 0.68 : 0.56,
          ink.p2,
          dark ? 0.28 : 0.44,
          true,
        )
      } else {
        drawLeafClump(
          ctx,
          cx,
          cy,
          rx,
          ry,
          u,
          c.seed,
          ink.p1,
          dark ? 0.76 : 0.64,
          ink.p2,
          dark ? 0.46 : 0.62,
          false,
        )
      }
    }

    // Hanging leafy twigs swaying softly below the left bough
    const sprigs = mini ? 2 : 4
    for (let i = 0; i < sprigs; i++) {
      const bx = snap(tx - span * (0.34 + i * 0.2), u),
        by = snap(crownY + span * (0.1 + (i % 2) * 0.08), u),
        len = mini ? 3 : 5 + (i % 2) * 2
      for (let k = 0; k < len; k++) {
        const bend = snap(Math.sin(s.t * 1.1 + i * 1.4 - k * 0.35) * (k * 0.45) * u + gust * k * 0.35 * u, u)
        ctx.fillStyle = k === len - 1 ? ink.p2 : ink.p1
        ctx.globalAlpha = (dark ? 0.58 : 0.52) * (1 - k * 0.08)
        ctx.fillRect(bx + bend, by + k * u, u, u)
        if (k % 2 === 1) ctx.fillRect(bx + bend - u, by + k * u, u, u)
      }
    }

    // A few loose square-pixel leaves drifting quietly on the breeze
    for (let i = 0; i < leafCount; i++) {
      const dur = 10 + hash(i, 7) * 5,
        prog = ((s.t + hash(i, 13) * dur) % dur) / dur,
        x0 = tx - span * (0.2 + hash(i, 19) * 0.72),
        y0 = crownY + span * (hash(i, 23) * 0.22),
        lx = snap(x0 - prog * W * (mini ? 0.56 : 0.48) - Math.sin(prog * 7 + i) * u * 4, u),
        ly = snap(y0 + prog * H * 0.56 + Math.cos(prog * 5 + i) * u * 3, u),
        fade = Math.sin(prog * Math.PI)
      ctx.fillStyle = i % 3 === 0 ? ink.p2 : ink.p1
      ctx.globalAlpha = (dark ? 0.68 : 0.64) * fade
      ctx.fillRect(lx, ly, u * 2, u)
      ctx.fillRect(lx + u, ly - u, u, u)
    }
  }
}

function draftBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    u = 2
  // Crisp pixel-art leafy bough hanging from upper-right + 4 drifting leaves
  const clumps = [
    [W - 18, H * 0.26, 30, 14, 11],
    [W - 58, H * 0.16, 26, 12, 23],
    [W - 96, H * 0.1, 20, 10, 37],
    [W - 38, H * 0.54, 18, 9, 49],
  ] as const
  for (const [cx, cy, rx, ry, seed] of clumps) {
    const k = clear(cx)
    if (k <= 0.1) continue
    drawLeafClump(ctx, cx, cy, rx, ry, u, seed, ink.p1, k * 0.85, ink.p2, k * 0.75, true)
  }
  const leaves = [0.28, 0.36, 0.68, 0.77]
  for (let i = 0; i < leaves.length; i++) {
    const lx = snap(W * leaves[i], u),
      ly = snap(H * (0.26 + (i % 2) * 0.34), u),
      k = clear(lx)
    if (k < 0.22) continue
    ctx.fillStyle = i % 2 === 0 ? ink.p1 : ink.p2
    ctx.globalAlpha = k * 0.9
    ctx.fillRect(lx, ly, u * 2, u)
    ctx.fillRect(lx + u, ly - u, u, u)
  }
}

/* ----- Late Rain: streaks, and roofs along the bottom ----- */
function roofs(
  s: Scene,
  base: number,
  u: number,
  tall: number,
  seed: number,
  lit: number,
  clear = (_x: number) => 1,
) {
  const { ctx, W, ink } = s,
    body = ctx.fillStyle
  let x = -u * 3
  for (let n = 0; x < W; n++) {
    const w = u * (7 + Math.floor(hash(n, seed) * 9)),
      h = snap(tall * (0.35 + hash(n, seed + 1) * 0.65), u),
      k = clear(x + w / 2),
      a = ctx.globalAlpha
    if (k > 0) {
      ctx.globalAlpha = a * k
      ctx.fillStyle = body
      ctx.fillRect(x, base - h, w - u, h)
      // something on the roof: a tank, an aerial, or nothing
      const top = hash(n, seed + 2)
      if (top > 0.7) ctx.fillRect(x + u * 2, base - h - u * 2, u * 3, u * 2)
      else if (top > 0.45) ctx.fillRect(x + w - u * 4, base - h - u * 5, u, u * 5)
      if (lit > 0) {
        ctx.fillStyle = ink.p2
        for (let i = 1; i < w / u - 2; i += 2)
          for (let j = 2; j < h / u - 1; j += 3)
            if (hash(n * 31 + i, j + seed * 7) > 0.72) {
              ctx.globalAlpha = lit * k
              ctx.fillRect(x + i * u, base - h + j * u, u, u * (u < 2 ? 1 : 1))
            }
        ctx.fillStyle = body
      }
      ctx.globalAlpha = a
    }
    x += w
  }
}
function streaks(s: Scene, n: number, u: number, H: number, alpha: number, clear = (_x: number) => 1) {
  const { ctx, W, t, ink } = s
  ctx.fillStyle = ink.p1
  for (let i = 0; i < n; i++) {
    const len = 4 + Math.floor(hash(i, 1) * 9),
      fall = 90 + hash(i, 2) * 130,
      run = H + len * 3 * u,
      y0 = ((hash(i, 3) * run + t * fall) % run) - len * 3 * u,
      x0 = snap(hash(i, 4) * (W + H * 0.3), u) - snap(y0 * 0.3, u),
      k = clear(x0)
    if (k <= 0) continue
    ctx.globalAlpha = alpha * k * (0.45 + hash(i, 5) * 0.55)
    for (let c = 0; c < len; c++) ctx.fillRect(x0 - c * u, snap(y0, u) + c * u * 3, u, u * 3)
  }
}
function rainBack(s: Scene) {
  const { W, H, u, dark } = s,
    city = still(s, roofsBack)
  return () => {
    city()
    streaks(s, Math.round((W * H) / (u < 2 ? 900 : 9000 * (u / 2))), u, H, dark ? 0.6 : 0.42)
  }
}
function roofsBack(s: Scene) {
  const { ctx, H, u, ink, dark } = s
  // the far roofs, then the near ones with some windows still lit
  ctx.fillStyle = ink.p3
  ctx.globalAlpha = dark ? 0.55 : 0.1
  roofs(s, H, u * 2, H * 0.3, 11, 0)
  ctx.fillStyle = ink.p3
  ctx.globalAlpha = dark ? 0.95 : 0.16
  roofs(s, H, u * 2, H * 0.16, 23, dark ? 0.5 : 0.55)
}
function rainBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s
  streaks({ ...s, t: 0 }, Math.round(W / 9), 2, H, 0.8, clear)
  ctx.fillStyle = ink.p3
  ctx.globalAlpha = 1
  roofs(s, H, 3, H * 0.86, 5, 0.95, x => (clear(x) > 0.5 ? 1 : 0))
}

/* ----- First Light (id: dawn): big glistening low sun over a warm horizon, following real time of day ----- */
function dawnBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    mini = u < 2,
    horizon = snap(H * 0.78, u),
    R = snap(Math.min(W * (mini ? 0.3 : 0.23), H * (mini ? 0.32 : 0.27)), u),
    sunX = snap(W * (mini ? 0.62 : W < 720 ? 0.5 : 0.75), u)

  return () => {
    const day = Math.min(1, Math.max(0, s.day)),
      // 0 at sunrise (5:00), 1 at midday (14:00), 0 at sunset (23:00)
      arc = Math.sin(day * Math.PI),
      // Dark mode: the last warm glow just after sunset (sun half-dipped at horizon, warm twilight sky, never black)
      sunY = dark ? horizon + R * 0.26 : snap(horizon - R * 0.14 - arc * H * 0.38, u)

    // 1. Smoothly stepped warm sky glow spreading across the full width (gold -> orange -> pink/rose upward)
    const bandStep = Math.max(u * 2, snap(H / 34, u))
    for (let y = 0; y < horizon; y += bandStep) {
      const f = y / Math.max(1, horizon),
        shimmer = 0.94 + 0.06 * Math.sin(f * 10 - s.t * 0.55)
      if (dark) {
        ctx.fillStyle = f > 0.76 ? ink.p1 : f > 0.46 ? ink.p2 : ink.p3
        ctx.globalAlpha = (0.12 + f * f * 0.38) * shimmer
      } else {
        const warmth = 1 - arc * 0.28
        ctx.fillStyle = f > 0.74 ? ink.p3 : f > 0.44 ? ink.p1 : ink.p2
        ctx.globalAlpha = (0.06 + f * f * 0.32) * warmth * shimmer
      }
      ctx.fillRect(0, y, W, bandStep)
    }

    // 2. Soft pixel-dithered radial sunlight halo (avoids harsh concentric bullseye rings)
    const outerR = snap(R * 2.55, u),
      step = u * 2,
      pulse = 0.93 + 0.07 * Math.sin(s.t * 0.95)
    for (let y = -outerR; y <= outerR; y += step) {
      const py = snap(sunY + y, u)
      if (py >= horizon || py < 0) continue
      const t = y / (outerR || 1)
      if (t * t >= 1) continue
      const maxX = snap(outerR * Math.sqrt(1 - t * t), step)
      for (let x = -maxX; x <= maxX; x += step) {
        const dist = Math.hypot(x, y) / outerR
        if (dist <= R / outerR || dist >= 1) continue
        const falloff = Math.pow(1 - (dist - R / outerR) / (1 - R / outerR), 1.45)
        // Ordered pixel dither so outer halo dissolves naturally into the sky
        const h = hash((sunX + x) / step, py / step)
        if (h > falloff * 1.15) continue
        ctx.fillStyle = dist < 0.55 ? (dark ? ink.p1 : ink.p3) : dist < 0.78 ? ink.p1 : ink.p2
        ctx.globalAlpha = (dark ? 0.3 : 0.28) * falloff * pulse
        ctx.fillRect(sunX + x, py, step, step)
      }
    }

    // 3. The big glistening pixel sun (gold top -> orange mid -> coral-pink base)
    for (let y = -R; y <= R; y += u) {
      const py = snap(sunY + y, u)
      if (py >= horizon) continue
      const f = (y + R) / Math.max(1, 2 * R),
        half = snap(Math.sqrt(Math.max(0, R * R - y * y)), u)
      if (half <= 0) continue
      const slat = f > 0.64 && Math.floor((y + R - s.t * 2.2) / (u * 3)) % 3 === 0,
        baseAlpha = dark ? 0.68 * (1 - f * 0.32) : (0.82 - arc * 0.22) * (slat ? 0.74 : 1)
      ctx.fillStyle = f < 0.34 ? ink.p3 : f < 0.72 ? ink.p1 : ink.p2
      ctx.globalAlpha = baseAlpha
      ctx.fillRect(sunX - half, py, half * 2, u)
    }

    // 4. Flickering & glistening square-pixel sparkles along the sun rim and horizon
    const glintCount = mini ? 10 : 24
    for (let i = 0; i < glintCount; i++) {
      const ang = hash(i, 71) * Math.PI,
        rad = R * (0.58 + hash(i, 73) * 0.68),
        gx = snap(sunX + Math.cos(ang - Math.PI) * rad, u),
        gy = snap(sunY - Math.sin(ang) * rad, u)
      if (gy >= horizon) continue
      const flick = Math.pow((Math.sin(s.t * (1.8 + hash(i, 79) * 1.6) + i * 3.1) + 1) * 0.5, 3)
      if (flick < 0.22) continue
      ctx.fillStyle = i % 2 === 0 ? ink.p3 : ink.p1
      ctx.globalAlpha = (dark ? 0.72 : 0.8) * flick
      ctx.fillRect(gx, gy, u, u)
      if (!mini && flick > 0.72) {
        ctx.globalAlpha *= 0.45
        ctx.fillRect(gx - u, gy, u * 3, u)
      }
    }

    // 5. Crisp horizon line + warm shaded expanse beneath + shimmering reflection streaks
    ctx.fillStyle = dark ? ink.p3 : ink.p2
    ctx.globalAlpha = dark ? 0.46 : 0.24
    ctx.fillRect(0, horizon, W, u)
    ctx.globalAlpha = dark ? 0.36 : 0.12
    ctx.fillRect(0, horizon + u, W, H - horizon - u)

    const reflRows = mini ? 5 : 10
    for (let r = 0; r < reflRows; r++) {
      const ry = horizon + u * (1 + r * 2),
        taper = 1 - r / reflRows,
        rw = snap(R * (1.22 * taper + 0.16) * (0.82 + 0.18 * Math.sin(s.t * 2.0 + r * 1.7)), u),
        shift = snap(Math.sin(s.t * 1.35 + r * 2.3) * u * 2, u)
      if (ry >= H || rw <= 0) continue
      ctx.fillStyle = r < 3 ? ink.p3 : r < 7 ? ink.p1 : ink.p2
      ctx.globalAlpha = (dark ? 0.56 : 0.58) * taper * (0.72 + 0.28 * Math.sin(s.t * 2.4 + r))
      ctx.fillRect(sunX - rw + shift, ry, rw * 2, u)
    }
  }
}

function dawnBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    u = 2,
    cx = snap(W * 0.76, u),
    R = Math.min(Math.round(H * 0.68), 32)
  // Quiet warm horizon dither across clear areas of the header
  for (let x = 0; x < W; x += u) {
    const k = clear(x)
    if (k <= 0.12) continue
    for (let r = 0; r < H / u; r++) {
      const f = r / (H / u)
      if (hash(x / u, r) > f * f * 0.9) continue
      ctx.globalAlpha = k * (0.22 + f * 0.42)
      ctx.fillStyle = f > 0.74 ? ink.p3 : f > 0.42 ? ink.p1 : ink.p2
      ctx.fillRect(x, r * u, u, u)
    }
  }
  // Big glowing half-sun resting on the bottom of the top bar
  const kSun = clear(cx)
  if (kSun > 0.2) {
    for (let y = -R; y <= 0; y += u) {
      const f = (y + R) / Math.max(1, R),
        half = snap(Math.sqrt(Math.max(0, R * R - y * y)), u)
      ctx.fillStyle = f < 0.45 ? ink.p3 : ink.p1
      ctx.globalAlpha = kSun * 0.88
      ctx.fillRect(cx - half, H + y - u, half * 2, u)
    }
    ctx.fillStyle = ink.p3
    ctx.globalAlpha = kSun * 0.92
    ctx.fillRect(cx - R - 14, H - u, R * 2 + 28, u)
  }
}

/** The background of a theme, made ready for this box. Call the result to draw it as it is at `s.t` and `s.day`; the
    box must be empty then. */
export function backOf(id: LookId, s: Scene): () => void {
  const draw =
    id === 'contour'
      ? contourBack(s)
      : id === 'stitch'
        ? stitchBack(s)
        : id === 'draft'
          ? draftBack(s)
          : id === 'rain'
            ? rainBack(s)
            : id === 'dawn'
              ? dawnBack(s)
              : () => dotsBack(s)
  return () => {
    s.ctx.save()
    draw()
    s.ctx.restore()
  }
}
/** The header banner of a theme. `clear`: how strong it may be at x (0 to 1), so words on it stay readable. */
export function paintBanner(id: LookId, s: Scene, clear: (x: number) => number) {
  s.ctx.save()
  if (id === 'contour') contourBanner(s, clear)
  else if (id === 'stitch') stitchBanner(s, clear)
  else if (id === 'draft') draftBanner(s, clear)
  else if (id === 'rain') rainBanner(s, clear)
  else if (id === 'dawn') dawnBanner(s, clear)
  else dotsBanner(s, clear)
  s.ctx.restore()
}
