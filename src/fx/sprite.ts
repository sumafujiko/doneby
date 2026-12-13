// Pixel sprites written as ASCII art: one character per pixel, '.' is empty, any other character is a palette
// slot (drawn with the CSS class `p<char>`, so colours come from the theme). A frame is a stack of layers, each
// placed at x, y on the sprite's grid; later layers paint over earlier ones. Drawn as an SVG of square pixels.
import { S } from '../core/state'

export interface Layer {
  art: string[]
  x?: number
  y?: number
  /** rows at or below this one are not drawn (e.g. a sun behind the horizon) */
  clipY?: number
}
export type Frame = Layer[]
export interface Sprite {
  w: number
  h: number
  /** frame 0 is the resting pose; an animation plays the rest in order and ends back on frame 0 */
  frames: Frame[]
  /** milliseconds per frame */
  ms: number
}

/** The SVG for one frame: horizontal runs of the same colour are merged into one rect. */
export function drawFrame(s: Pick<Sprite, 'w' | 'h'>, f: Frame) {
  const g: string[][] = Array.from({ length: s.h }, () => Array(s.w).fill('.'))
  for (const l of f) {
    const x0 = l.x || 0,
      y0 = l.y || 0
    l.art.forEach((row, j) => {
      const y = y0 + j
      if (y < 0 || y >= s.h || (l.clipY != null && y >= l.clipY)) return
      for (let i = 0; i < row.length; i++) {
        const x = x0 + i
        if (row[i] !== '.' && x >= 0 && x < s.w) g[y][x] = row[i]
      }
    })
  }
  let r = ''
  g.forEach((row, y) => {
    for (let x = 0; x < s.w;) {
      const c = row[x]
      let e = x + 1
      while (e < s.w && row[e] === c) e++
      if (c !== '.')
        r += '<rect class="p' + c + '" x="' + x + '" y="' + y + '" width="' + (e - x) + '" height="1"/>'
      x = e
    }
  })
  return r
}

/** Put a sprite into el, showing its resting frame. */
export function mountSprite(el: Element, s: Sprite) {
  el.innerHTML =
    '<svg viewBox="0 0 ' +
    s.w +
    ' ' +
    s.h +
    '" width="' +
    s.w * 2 +
    '" height="' +
    s.h * 2 +
    '" shape-rendering="crispEdges" aria-hidden="true">' +
    drawFrame(s, s.frames[0]) +
    '</svg>'
}

const playing = new WeakSet<Element>()
/** Play the sprite's animation once (ignored while it is already playing, and with reduced motion), then rest. */
export function playSprite(el: Element, s: Sprite) {
  const svg = el.querySelector('svg')
  if (!svg || playing.has(el) || S.RM) return
  playing.add(el)
  let k = 1
  const step = () => {
    if (k >= s.frames.length) {
      svg.innerHTML = drawFrame(s, s.frames[0])
      playing.delete(el)
      return
    }
    svg.innerHTML = drawFrame(s, s.frames[k++])
    setTimeout(step, s.ms)
  }
  step()
}
