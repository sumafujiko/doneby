// The tree's lines (src/core/branch.ts): square pixels on a 2px grid, straight and inside their box. Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { branchSVG, finishBaseSVG, spineSVG } from '../src/core/branch.ts'

const rects = (svg: string) =>
  [...svg.matchAll(/ x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)].map(m => m.slice(1, 5).map(Number))
const box = (svg: string) =>
  svg
    .match(/viewBox="0 0 (\d+) (\d+)"/)!
    .slice(1, 3)
    .map(Number)

test('every line is made of whole pixels on the 2px grid, inside its box', () => {
  const all = [
    // every box the tree uses: desktop and phone, small and other leaves
    ...(
      [
        [18, 16],
        [20, 10],
        [8, 8],
        [12, 6],
      ] as const
    ).map(([w, h]) => branchSVG(w, h)),
    ...[10, 41, 300, 1777].map(h => spineSVG(h)),
    finishBaseSVG(),
  ]
  for (const svg of all) {
    const [W, H] = box(svg),
      rs = rects(svg)
    assert.ok(rs.length && svg.includes('crispEdges'))
    for (const r of rs) {
      assert.ok(
        r.every(v => v % 2 === 0),
        'on the grid: ' + r,
      )
      assert.ok(r[0] + r[2] <= W && r[1] + r[3] <= H, 'inside: ' + r)
    }
  }
})

test('a branch is one level line from the node to the leaf, at the node’s height', () => {
  assert.deepEqual(rects(branchSVG(18, 16)), [[0, 16, 18, 2]])
  assert.deepEqual(rects(branchSVG(12, 6)), [[0, 6, 12, 2]])
})

test('the spine runs the whole height, with the energy layer over it', () => {
  const svg = spineSVG(301)
  assert.equal(box(svg)[1], 302)
  assert.ok(svg.includes('sp-energy') && svg.includes('class="sp-efill" x="14" y="0" width="4" height="302"'))
})
