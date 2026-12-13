// The branch from a spine node to its leaf (src/core/branch.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  branchCells,
  branchShape,
  branchSVG,
  finishRootSVG,
  type BranchShape,
  type Cell,
} from '../src/core/branch.ts'

const SHAPES: BranchShape[] = ['organic', 'hook', 'straight']
// every box the tree uses (desktop and phone, small and other leaves), and some odd ones
const BOXES: [number, number][] = [
  [18, 16],
  [20, 10],
  [8, 8],
  [12, 6],
  [40, 4],
  [4, 30],
  [30, 30],
  [2, 2],
]

test('a branch runs from the node (bottom-left) to the leaf (top-right) without gaps', () => {
  for (const [w, h] of BOXES)
    for (const s of SHAPES) {
      const c = branchCells(w, h, 2, s),
        cw = w / 2,
        ch = s === 'straight' ? h / 2 : h / 2
      assert.deepEqual(c[0], [0, ch], s + ' ' + w + '×' + h + ' starts at the node')
      // the main path ends at the leaf (organic adds its thicker cells after it)
      const main =
        s === 'organic' ? c.slice(0, c.findIndex((x, i) => i > 0 && x[0] === cw - 1 && x[1] === 0) + 1) : c
      const last = main[main.length - 1]
      assert.deepEqual(
        last,
        s === 'straight' ? [cw - 1, ch] : [cw - 1, 0],
        s + ' ' + w + '×' + h + ' ends at the leaf',
      )
      for (let i = 1; i < main.length; i++) {
        const [a, b] = [main[i - 1], main[i]]
        assert.ok(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1, 'no gap at step ' + i)
      }
    }
})

test('every cell stays inside its box', () => {
  for (const [w, h] of BOXES)
    for (const s of SHAPES)
      for (const [x, y] of branchCells(w, h, 2, s) as Cell[]) {
        assert.ok(x >= 0 && x < w / 2 && y >= 0 && y <= h / 2, s + ' ' + w + '×' + h + ' cell ' + x + ',' + y)
      }
})

test('the shape: organic when there is room, a hook when short or steep, straight when level', () => {
  assert.equal(branchShape(18, 16), 'organic')
  assert.equal(branchShape(8, 8), 'hook')
  assert.equal(branchShape(4, 30), 'hook')
  assert.equal(branchShape(40, 4), 'hook')
  assert.equal(branchShape(20, 0), 'straight')
})

test('a hook is straight, 45°, straight: never more than one cell up per cell across', () => {
  const c = branchCells(30, 10, 2, 'hook')
  for (let i = 1; i < c.length; i++) assert.ok(c[i][1] - c[i - 1][1] >= -1 && c[i][0] - c[i - 1][0] <= 1)
})

test('the SVG is square pixels on the 2px grid', () => {
  const svg = branchSVG(18, 16)
  for (const m of svg.matchAll(/<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g))
    assert.ok([1, 2, 3, 4].every(i => +m[i] % 2 === 0))
  assert.ok(svg.includes('crispEdges'))
})

test('the finish root SVG stays on the 2px pixel grid inside 120×28', () => {
  const svg = finishRootSVG()
  assert.ok(svg.includes('crispEdges'))
  let count = 0
  for (const m of svg.matchAll(/x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
    const [x, y, w, h] = [1, 2, 3, 4].map(i => +m[i])
    assert.ok(
      [x, y, w, h].every(v => v % 2 === 0),
      '2px grid: ' + m[0],
    )
    assert.ok(x >= 0 && y >= 0 && x + w <= 120 && y + h <= 28, 'inside bounds: ' + m[0])
    count++
  }
  assert.ok(count >= 30, 'detailed pixel root has rich stepped geometry')
})
