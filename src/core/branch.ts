// The tree's lines as pixels: the branch to a leaf, the spine and the ground under it. Pure, on a 2px grid.
// There is one tree: a straight rail, straight branches and a small anchor. The themes give it its colours.

/** A level branch of w px, sitting h px under the top of its box (fill: currentColor). */
export function branchSVG(w: number, h: number, cls = '') {
  const y = Math.round(h / 2) * 2,
    H = y + 2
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
    '" shape-rendering="crispEdges" aria-hidden="true"><rect x="0" y="' +
    y +
    '" width="' +
    w +
    '" height="2"/></svg>'
  )
}

const rect = (c: string, x: number, y: number, w: number, h: number, op = '') =>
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
  '/>'

/** The spine: a rail with small ticks, and over it the energy that CSS cuts off at --pf. */
export function spineSVG(totalH: number): string {
  const W = 32,
    h = Math.max(24, Math.ceil(totalH / 2) * 2),
    x = W / 2
  let base = rect('sp-edge', x - 2, 0, 2, h) + rect('sp-core', x, 0, 2, h),
    energy = rect('sp-efill', x - 2, 0, 4, h)
  for (let y = 12; y < h - 8; y += 24) base += rect('sp-hi', x - 4, y, 2, 2) + rect('sp-hi', x + 2, y, 2, 2)
  for (let y = 0; y < h; y += 12) energy += rect('sp-espk', x, y, 2, 2)
  return (
    '<svg class="spineSvg" width="' +
    W +
    '" height="' +
    h +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    h +
    '" shape-rendering="crispEdges" aria-hidden="true"><g class="sp-base">' +
    base +
    '</g><g class="sp-energy">' +
    energy +
    '</g></svg>'
  )
}

/** What the tree stands on at bedtime: an anchor, with ticks along the horizon that fade out (144 × 46). */
export function finishBaseSVG(): string {
  const rects: [string, number, number, number, number, string?][] = [
    ['rt-edge', 70, 0, 4, 14],
    ['rt-vein', 70, 0, 4, 14],
    ['rt-edge', 66, 12, 12, 2],
    ['rt-core', 62, 14, 20, 2],
    ['rt-vein', 68, 14, 8, 4],
    ['rt-edge', 66, 18, 12, 2],
    ['rt-vein', 70, 20, 4, 6, '0.75'],
    ['rt-edge', 52, 14, 6, 2, '0.75'],
    ['rt-edge', 86, 14, 6, 2, '0.75'],
    ['rt-edge', 40, 14, 6, 2, '0.5'],
    ['rt-edge', 98, 14, 6, 2, '0.5'],
    ['rt-edge', 28, 14, 4, 2, '0.3'],
    ['rt-edge', 112, 14, 4, 2, '0.3'],
    ['rt-edge', 70, 28, 4, 2, '0.45'],
    ['rt-edge', 70, 34, 4, 2, '0.25'],
  ]
  return (
    '<svg class="rootSvg" width="144" height="46" viewBox="0 0 144 46" shape-rendering="crispEdges" aria-hidden="true">' +
    rects.map(r => rect(...r)).join('') +
    '</svg>'
  )
}
