// "Nothing here yet", the same everywhere: one small pixel icon and a few words, never a paragraph.
import { esc } from '../core/util'

/** 11 × 11, one letter per square pixel */
const ART = {
  chart: [
    '...........',
    '........##.',
    '........##.',
    '........##.',
    '....##..##.',
    '....##..##.',
    '....##..##.',
    '##..##..##.',
    '##..##..##.',
    '...........',
    '###########',
  ],
  day: [
    '..#.....#..',
    '###########',
    '#.........#',
    '###########',
    '#.........#',
    '#.........#',
    '#.........#',
    '#.........#',
    '#.........#',
    '#.........#',
    '###########',
  ],
  tree: [
    '.....#.....',
    '.....#.....',
    '.....#####.',
    '.....#...#.',
    '.....#####.',
    '.#####.....',
    '.#...#.....',
    '.#####.....',
    '.....#.....',
    '.....#.....',
    '.....#.....',
  ],
  tag: [
    '...........',
    '######.....',
    '#.....#....',
    '#.##...#...',
    '#.##....#..',
    '#........#.',
    '#.......#..',
    '.#.....#...',
    '..#...#....',
    '...#.#.....',
    '....#......',
  ],
  find: [
    '..####.....',
    '.#....#....',
    '#......#...',
    '#......#...',
    '#......#...',
    '#......#...',
    '.#....#....',
    '..######...',
    '.......##..',
    '........##.',
    '.........##',
  ],
  box: [
    '...........',
    '.#########.',
    '#.........#',
    '###########',
    '#.........#',
    '#...###...#',
    '#.........#',
    '#.........#',
    '#.........#',
    '###########',
    '...........',
  ],
} as const
export type EmptyArt = keyof typeof ART

const icon = (art: EmptyArt) =>
  '<svg class="pxEmpty" viewBox="0 0 11 11" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
  ART[art]
    .map((row, y) =>
      [...row.matchAll(/#+/g)]
        .map(m => '<rect x="' + m.index + '" y="' + y + '" width="' + m[0].length + '" height="1"/>')
        .join(''),
    )
    .join('') +
  '</svg>'

/** A screen that fills with time: what will be here, in one line, and the one thing that gets it going. */
export const soonHTML = (art: EmptyArt, words: string, go: string) =>
  '<div class="soon">' +
  icon(art) +
  '<p>' +
  esc(words) +
  '</p><button type="button" class="p" data-today>' +
  esc(go) +
  '</button></div>'

/** `words` is plain text, already in the reader's language. `line`: icon and words beside each other, for a small place. */
export const emptyHTML = (art: EmptyArt, words: string, line = false) =>
  '<p class="nothing' + (line ? ' line' : '') + '">' + icon(art) + '<span>' + esc(words) + '</span></p>'
