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

/* ----- Running Stitch: one-stitch sashiko. Each thread is up on every other step; where it starts makes the figure ----- */
const FIGURE = [0, 1, 1, 0, 1, 0, 0, 1, 0, 1]
const figure = (n: number) => FIGURE[n % FIGURE.length]
function stitches(s: Scene, cell: number, th: number, alpha: (x: number, y: number) => number, col: string) {
  const { ctx, W, H } = s,
    gap = Math.max(th, Math.round(cell * 0.2))
  ctx.fillStyle = col
  for (let i = 0; i * cell <= W; i++)
    for (let j = 0; j * cell <= H; j++) {
      const x = i * cell,
        y = j * cell,
        a = alpha(x, y)
      if (a <= 0) continue
      ctx.globalAlpha = a
      if ((i + figure(j)) % 2 === 0) ctx.fillRect(x + gap, y, cell - gap * 2 + th, th)
      if ((j + figure(i)) % 2 === 0) ctx.fillRect(x, y + gap, th, cell - gap * 2 + th)
    }
}
/** The cloth lies still; a coloured thread sews its way through it, one stitch after the other, and fades behind. */
function stitchBack(s: Scene) {
  const { ctx, u, dark, ink, W, H } = s,
    cell = u < 2 ? 9 : W < 720 ? 20 : W < 2200 ? 27 : 36,
    gap = Math.max(u, Math.round(cell * 0.2)),
    cloth = still(s, l => stitches(l, cell, u, () => (dark ? 0.17 : 0.2), ink.p1)),
    threads = W < 720 ? 3 : 5,
    tail = 18
  return () => {
    cloth()
    for (let n = 0; n < threads; n++) {
      const across = n % 2 === 0,
        steps = Math.ceil((across ? W : H) / cell),
        lines = Math.floor((across ? H : W) / cell),
        life = steps + tail,
        gone = s.t * 1.5 + (n / threads) * life + life * 0.35,
        round = Math.floor(gone / life),
        head = gone - round * life,
        line = 1 + Math.floor(hash(n + 1, round + 17) * (lines - 1))
      ctx.fillStyle = n % 3 === 0 ? ink.p2 : ink.p1
      for (let i = Math.max(0, Math.floor(head - tail)); i <= head && i < steps; i++) {
        if ((i + figure(line)) % 2) continue
        const age = head - i,
          long = (cell - gap * 2 + u) * Math.min(1, age)
        ctx.globalAlpha = (dark ? 0.55 : 0.6) * (1 - age / tail)
        if (across) ctx.fillRect(i * cell + gap, line * cell, long, u)
        else ctx.fillRect(line * cell, i * cell + gap, u, long)
      }
    }
  }
}
function stitchBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    cell = 10
  stitches(s, cell, 2, (x, y) => clear(x) * (y > H - 8 ? 0 : 0.62), ink.p1)
  // the hem: a running stitch along the edge
  ctx.fillStyle = ink.p2
  ctx.globalAlpha = 0.95
  for (let x = 4; x < W; x += 14) ctx.fillRect(x, H - 5, 8, 2)
}

/* ----- Blueprint: grid, arcs, measures; a pencil goes round the big circle and two guide lines follow it ----- */
function draftBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    g = u < 2 ? 8 : W < 720 ? 18 : W < 2200 ? 24 : 32,
    line = u < 2 ? 0.5 : 1,
    // one large part, drawn half off the sheet
    R = snap(Math.min(W * 0.62, H * 0.44), g),
    cx = snap(W * (W < 720 ? 0.92 : 0.86), g * 5),
    cy = snap(H * 0.7, g * 5),
    sheet = still(s, l => draftSheet(l, g, line, R, cx, cy)),
    round = Math.PI * 2,
    dots = Math.ceil((round * R) / u),
    tail = Math.round(dots * 0.3)
  return () => {
    sheet()
    ctx.fillStyle = ink.p1
    ctx.globalAlpha = dark ? 0.5 : 0.42
    ring(s, cx, cy, R * 0.72, 0.55, -s.t * 0.8)
    // it starts at the upper left, the part of the circle every screen shows
    const turn = 0.62 + s.t / 80,
      a = turn * round,
      x = cx + Math.cos(a) * R,
      y = cy + Math.sin(a) * R
    ctx.globalAlpha = dark ? 0.4 : 0.34
    ctx.fillRect(x, 0, line, H)
    ctx.fillRect(0, y, W, line)
    ctx.fillStyle = ink.p2
    const head = Math.floor(turn * dots)
    for (let i = 0; i < tail; i++) {
      const b = ((head - i) / dots) * round
      ctx.globalAlpha = 0.75 * (1 - i / tail)
      ctx.fillRect(snap(cx + Math.cos(b) * R, u), snap(cy + Math.sin(b) * R, u), u, u)
    }
    ctx.globalAlpha = 0.85
    ctx.fillStyle = ink.p3
    ctx.fillRect(x - u, y - u, u * 2 + line, u * 2 + line)
  }
}
function draftSheet(s: Scene, g: number, line: number, R: number, cx: number, cy: number) {
  const { ctx, W, H, u, ink, dark } = s
  for (let i = 0; i * g < Math.max(W, H); i++) {
    const main = i % 5 === 0
    ctx.fillStyle = ink.p1
    ctx.globalAlpha = main ? (dark ? 0.36 : 0.34) : dark ? 0.17 : 0.18
    if (i * g < W) ctx.fillRect(i * g, 0, line, H)
    if (i * g < H) ctx.fillRect(0, i * g, W, line)
  }
  // where the main lines meet
  ctx.fillStyle = ink.p2
  ctx.globalAlpha = 0.42
  for (let x = 0; x < W; x += g * 5)
    for (let y = 0; y < H; y += g * 5) {
      ctx.fillRect(x - u * 2, y, u * 4 + line, line)
      ctx.fillRect(x, y - u * 2, line, u * 4 + line)
    }
  // the large part, with its centre lines
  ctx.fillStyle = ink.p1
  ctx.globalAlpha = dark ? 0.5 : 0.42
  ring(s, cx, cy, R)
  ring(s, cx, cy, R * 0.3)
  ctx.globalAlpha = 0.32
  for (let d = -R * 1.12; d < R * 1.12; d += u * 12) {
    ctx.fillRect(cx + d, cy, u * 7, line)
    ctx.fillRect(cx, cy + d, line, u * 7)
    ctx.fillRect(cx + d + u * 9, cy, u, line)
    ctx.fillRect(cx, cy + d + u * 9, line, u)
  }
}
/** A ruler along the edge, and a part being measured. */
function draftBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s
  for (let i = 0; i * 6 < W; i++) {
    const h = i % 10 === 0 ? 14 : i % 5 === 0 ? 9 : 5
    ctx.fillStyle = i % 10 === 0 ? ink.p2 : ink.p1
    ctx.globalAlpha = i % 10 === 0 ? 0.9 : 0.75
    ctx.fillRect(i * 6, H - h, i % 10 === 0 ? 2 : 1, h)
  }
  const mid = Math.round(H * 0.42),
    step = 132
  for (let x0 = 24; x0 < W; x0 += step) {
    const n = Math.round(x0 / step),
      w = 60 + Math.round(hash(n, 5) * 36),
      k = Math.min(clear(x0), clear(x0 + w))
    if (k <= 0) continue
    ctx.fillStyle = ink.p1
    ctx.globalAlpha = k * 0.85
    if (n % 3 === 1) {
      const r = Math.min(mid - 4, 20)
      ring({ ...s, u: 2 }, x0 + w / 2, mid, r)
      ring({ ...s, u: 2 }, x0 + w / 2, mid, r * 0.45)
      ctx.fillStyle = ink.p3
      ctx.fillRect(x0 + w / 2 - r - 8, mid, r * 2 + 18, 1)
      ctx.fillRect(x0 + w / 2 + 1, mid - r - 5, 1, r * 2 + 12)
    } else {
      // <--- 40 --->
      ctx.fillStyle = ink.p3
      ctx.fillRect(x0, mid, w, 1)
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(x0 + i * 2, mid - i, 2, i * 2 + 1)
        ctx.fillRect(x0 + w - 2 - i * 2, mid - i, 2, i * 2 + 1)
      }
      ctx.fillStyle = ink.p1
      ctx.fillRect(x0 - 1, mid - 10, 1, 21)
      ctx.fillRect(x0 + w, mid - 10, 1, 21)
      ctx.fillRect(x0, mid + 7, w, 2)
    }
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

/* ----- First Light: a low sun cut into slats that slide down it; it stands where the day is ----- */
function sun(s: Scene, cx: number, cy: number, r: number, alpha: number) {
  const { ctx, u, t } = s,
    band = u * 7
  ctx.fillStyle = s.ink.p1
  for (let y = -r; y < r; y += u) {
    // the lower, the wider the gaps
    const f = (y + r) / (2 * r),
      gap = f < 0.42 ? 0 : u * (1 + (f - 0.42) * 7),
      p = (((y + r - t * 1.6) % band) + band) % band,
      // how much of this row a gap takes: rows fade in and out, so the slats glide
      open = Math.max(0, Math.min(p + u, gap) - p) + Math.max(0, p + u - band)
    if (gap && open >= u) continue
    ctx.globalAlpha = alpha * (gap ? 1 - open / u : 1)
    const half = snap(Math.sqrt(Math.max(0, r * r - y * y)), u)
    ctx.fillRect(snap(cx, u) - half, snap(cy + y, u), half * 2, u)
  }
}
function dawnBack(s: Scene) {
  const { ctx, W, H, u, ink, dark } = s,
    R = snap(Math.min(W * 0.46, H * 0.36), u),
    land = snap(H * 0.78, u)
  return () => {
    const arc = Math.sin(Math.min(1, Math.max(0, s.day)) * Math.PI)
    // the sky: bands that get wider and warmer towards the ground, and a slow light that comes up through them
    ctx.fillStyle = ink.p3
    let y = 0
    for (let i = 0; y < H; i++) {
      const f = Math.min(1, y / land)
      ctx.globalAlpha =
        (dark ? 0.75 : 0.5) * (0.15 + f * 0.85) * (0.78 + 0.32 * Math.sin((y / H) * 7 + s.t * 0.3))
      ctx.fillRect(0, y, W, u * Math.min(3, 1 + Math.floor(i / 8)))
      y += Math.max(u * 2, u * (22 - i))
    }
    sun(s, W * (W < 720 ? 0.5 : 0.66), land - R * 0.1 - arc * H * 0.28, R, dark ? 0.3 : 0.27)
  }
}
function dawnBanner(s: Scene, clear: (x: number) => number) {
  const { ctx, W, H, ink } = s,
    u = 2
  // the horizon: three bands, dissolving upwards
  for (let x = 0; x < W; x += u) {
    const k = clear(x)
    if (k <= 0) continue
    for (let r = 0; r < H / u; r++) {
      const f = r / (H / u),
        d = hash(x / u, r)
      if (d > f * f * 1.15) continue
      ctx.globalAlpha = k * (0.35 + f * 0.55)
      ctx.fillStyle = f > 0.72 ? ink.p2 : ink.p1
      ctx.fillRect(x, r * u, u, u)
    }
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
