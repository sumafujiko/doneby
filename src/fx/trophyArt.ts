// The four trophies, drawn for doneby on 12 × 12 squares. Each has its own shape, so they can be told apart without
// colour: a plain cup, a cup with handles, a crowned cup, a gem on a stand. The line is the text colour of the place it
// stands in, so the shape is as clear as the words beside it in every theme, on a solid day too; the fills are middle
// tones that show against both (tests/trophies.test.ts measures them).
import type { Tier } from '../core/trophies'

/** # line, + fill, o the light on it */
export const TROPHY_ART: Record<Tier, string> = {
  bronze:
    '............|..########..|..#oo++++#..|..#o+++++#..|..#o+++++#..|...#o+++#...|....####....|.....##.....|.....##.....|....####....|...######...|............',
  silver:
    '..########..|###o++++####|#.#o++++#.#.|#.#o++++#.#.|###o++++###.|...#++++#...|....#++#....|.....##.....|.....##.....|...######...|..#o++++#...|..########..',
  gold: '#....##....#|##..#oo#..##|#o##oooo##+#|#oooo++++++#|#oo++++++++#|.#oo+++++++#|..#o+++++#..|...######...|.....##.....|...######...|..#o+++++#..|..########..',
  platinum:
    '...######...|..#oo++++#..|.#oo++++++#.|############|.#oo++++++#.|..#oo++++#..|...#o+++#...|....#++#....|.....##.....|...######...|..#o++++#...|..########..',
}
export const TROPHY_FILL: Record<Tier, [fill: string, light: string]> = {
  bronze: ['#c26a2c', '#e8a873'],
  silver: ['#8996a3', '#c9d3dc'],
  gold: ['#d99a00', '#ffd95a'],
  platinum: ['#1fa3c4', '#9be8f7'],
}

const made = new Map<Tier, string>()
export function trophySVG(tier: Tier): string {
  const have = made.get(tier)
  if (have) return have
  const [fill, light] = TROPHY_FILL[tier],
    rows = TROPHY_ART[tier].split('|')
  const path = (ch: string, color: string) => {
    let d = ''
    rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== ch) continue
        let n = 1
        while (row[x + n] === ch) n++
        d += 'M' + x + ' ' + y + 'h' + n + 'v1h-' + n + 'z'
        x += n
      }
    })
    return '<path fill="' + color + '" d="' + d + '"/>'
  }
  const svg =
    '<svg class="trSvg" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">' +
    path('#', 'currentColor') +
    path('+', fill) +
    path('o', light) +
    '</svg>'
  made.set(tier, svg)
  return svg
}
