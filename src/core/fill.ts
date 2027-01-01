// No holes: how a group of things fills its width, and how sections fill two columns. Every row reaches the right edge,
// with equal columns; when the number doesn't divide evenly, another number of columns is taken or the last ones get
// wider. Pure: fx/fill.ts measures and puts it on the page (.fg and .cols in styles/fill.css).

/** How wide each of `n` things is, in columns, when there are `cols` of them: all 1, and the last row fills up. */
export function spans(n: number, cols: number): number[] {
  const out = Array<number>(n).fill(1),
    left = n % cols
  if (!left || n < 1) return out
  // the last row shares all columns, the wider ones last
  const each = Math.floor(cols / left),
    more = cols % left
  for (let i = 0; i < left; i++) out[n - left + i] = each + (i >= left - more ? 1 : 0)
  return out
}

/** A row more weighs about as much as a last thing twice as wide as the others. */
const ROW = 1.1
const cost = (n: number, cols: number, tall: number) => {
  const left = n % cols
  return Math.ceil(n / cols) * ROW * tall + (left ? cols / left - 1 : 0)
}
/**
 * The number of columns for groups of `ns` things (more than one: parts of it between things as wide as the whole).
 * `fit` says how many fit beside each other; `two` how many when their words may take two lines.
 */
export function columnsFor(ns: number[], fit: number, two = fit): number {
  const most = Math.max(1, ...ns)
  let best = 1,
    least = Infinity
  for (let c = Math.min(most, Math.max(fit, two, 1)); c >= 1; c--) {
    const k = ns.reduce((a, n) => a + cost(n, c, c > fit ? 1.35 : 1), 0)
    if (k < least - 1e-9) {
      least = k
      best = c
    }
  }
  return best
}

export interface Columns {
  /** the column of each section; -1: as wide as all of them, under the others */
  at: number[]
  /** how much higher each section becomes, so that the columns end together */
  grow: number[]
  /** how far apart they still end */
  apart: number
}
/** Up to this much (px) a section may be higher than what is in it. More would be hollow. */
export const GROW = 64

/** Which section goes into which column, so that they end at about the same height. The first stays at the top left. */
export function balance(heights: number[], cols: number, gap: number): Columns {
  const n = heights.length
  if (cols < 2 || n < 2) return { at: heights.map(() => 0), grow: heights.map(() => 0), apart: 0 }
  const ends = (at: number[]) => {
      const e = Array<number>(cols).fill(0)
      at.forEach((c, i) => c >= 0 && (e[c] += heights[i] + gap))
      return e
    },
    apart = (at: number[]) => {
      const e = ends(at)
      return Math.max(...e) - Math.min(...e)
    },
    /** The best way to share out the first `m`. */
    share = (m: number) => {
      let best: number[] = [],
        least = Infinity
      if (cols ** (m - 1) <= 20_000) {
        for (let k = 0; k < cols ** (m - 1); k++) {
          const at = [0]
          for (let i = 1, r = k; i < m; i++, r = Math.floor(r / cols)) at.push(r % cols)
          // as little jumping about as possible: what is close enough counts as the same
          const jumps = at.reduce((a, c, i) => a + (i && c < at[i - 1] ? 1 : 0), 0),
            d = Math.round(apart(at) / 24) * 24 + jumps
          if (d < least) {
            least = d
            best = at
          }
        }
        return best
      }
      const e = Array<number>(cols).fill(0)
      return heights.slice(0, m).map(h => {
        const c = e.indexOf(Math.min(...e))
        e[c] += h + gap
        return c
      })
    }
  let at = share(n)
  if (apart(at) > GROW && n > cols) {
    // the last one as wide as all of them, when the others come out more even without it
    const less = share(n - 1)
    if (apart(less) < apart(at)) at = [...less, -1]
  }
  const e = ends(at),
    most = Math.max(...e),
    grow = heights.map(() => 0)
  e.forEach((end, c) => {
    // the last one takes it, or the last few of them when it is more than one can hide
    const own = at.flatMap((x, i) => (x === c ? [i] : [])),
      need = Math.ceil((most - end) / GROW)
    if (!need || need > own.length) return
    for (const i of own.slice(-need)) grow[i] = (most - end) / need
    e[c] = most
  })
  return { at, grow, apart: most - Math.min(...e) }
}
