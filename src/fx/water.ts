// The wave that a click on the background sends through the dots. It is real water, drawn with dots: each of them is
// pulled along by its neighbours, a little faster here and slower there, so the crest gets an uneven edge, a trough and
// weaker waves follow it, and two waves pass through each other. No DOM.

/** How far it gets in a second (px), how long one swing takes (s), and how uneven the water is. */
const SPEED = 480
const SWING = 0.3
const UNEVEN = 0.2
/** What is left of it after each step. */
const LAST = 0.9975
const STEP = 1 / 120
/** Water outside the picture, where the waves run out instead of coming back. */
const SHORE = 8
/** Lower than this nothing can be seen any more. */
const STILL = 0.03
/** So long after the last stone (s) the water calms down for good. */
const CALM = 2

const rough = (x: number, y: number, r: number) =>
  Math.sin(x * 0.013 + y * 0.007 + r) +
  0.7 * Math.sin(x * -0.009 + y * 0.017 + r * 1.7) +
  0.5 * Math.sin(x * 0.027 + y * 0.021 + r * 2.3)

export interface Water {
  /** A stone falls in at column, row (may lie between two dots). */
  drop(col: number, row: number): void
  /** `s` seconds later. False when it is still again. */
  run(s: number): boolean
  /** How high the dot stands (-1 to 1), and which way it leans. */
  at(col: number, row: number): number
  lean(col: number, row: number): [x: number, y: number]
}

/** `gap`: px between two dots. `seed` makes the water uneven in another way each time. */
export function water(cols: number, rows: number, gap: number, seed = 0): Water {
  const nx = cols + 2 * SHORE,
    ny = rows + 2 * SHORE,
    high = new Float32Array(nx * ny),
    fast = new Float32Array(nx * ny),
    pull = new Float32Array(nx * ny),
    keep = new Float32Array(nx * ny),
    base = ((SPEED * STEP) / gap) ** 2
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        edge = Math.min(i, j, nx - 1 - i, ny - 1 - j)
      pull[k] = base * (1 + UNEVEN * rough((i - SHORE) * gap, (j - SHORE) * gap, seed))
      keep[k] = edge < SHORE ? 1 - 0.13 * ((SHORE - edge) / SHORE) ** 2 : LAST
    }
  let stones: { i: number; j: number; t: number }[] = [],
    rest = 0,
    quiet = 0
  const step = () => {
    const slow = (quiet += STEP) > CALM ? 0.985 : 1
    for (const s of stones) {
      // it goes down and up a few times, less and less
      const f = Math.sin((s.t / SWING) * 2 * Math.PI) * Math.exp((-s.t / SWING) * 0.95) * 0.055,
        j1 = Math.min(ny - 1, s.j + 7),
        i1 = Math.min(nx - 1, s.i + 7)
      for (let j = Math.max(1, Math.floor(s.j - 6)); j < j1; j++)
        for (let i = Math.max(1, Math.floor(s.i - 6)); i < i1; i++)
          fast[j * nx + i] += f * Math.exp(-((i - s.i) ** 2 + (j - s.j) ** 2) / 4)
      s.t += STEP
    }
    stones = stones.filter(s => s.t < SWING * 3.2)
    for (let j = 1; j < ny - 1; j++)
      for (let k = j * nx + 1, end = (j + 1) * nx - 1; k < end; k++) {
        const near = high[k - 1] + high[k + 1] + high[k - nx] + high[k + nx],
          far = high[k - nx - 1] + high[k - nx + 1] + high[k + nx - 1] + high[k + nx + 1]
        fast[k] = (fast[k] + pull[k] * ((near * 4 + far) / 6 - (high[k] * 10) / 3)) * keep[k]
      }
    for (let k = 0; k < high.length; k++) high[k] = (high[k] + fast[k]) * slow
  }
  const spot = (c: number, r: number) => (r + SHORE) * nx + c + SHORE
  return {
    drop(c, r) {
      stones.push({ i: c + SHORE, j: r + SHORE, t: 0 })
      quiet = 0
    },
    run(s) {
      // a slow phone gets a slower wave, not more work
      rest = Math.min(rest + s, 0.06)
      for (; rest >= STEP; rest -= STEP) step()
      if (stones.length) return true
      for (let k = 0; k < high.length; k++) if (Math.abs(high[k]) > STILL) return true
      return false
    },
    at: (c, r) => Math.max(-1, Math.min(1, high[spot(c, r)])),
    lean(c, r) {
      const k = spot(c, r)
      return [high[k - 1] - high[k + 1], high[k - nx] - high[k + nx]]
    },
  }
}
