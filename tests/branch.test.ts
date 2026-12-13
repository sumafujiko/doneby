// The branch from a spine node to its leaf (src/core/branch.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  branchCells,
  branchSeed,
  branchShape,
  branchSVG,
  finishBaseSVG,
  finishRootSVG,
  spineOffsetAt,
  spineSVG,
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

test('the finish base SVG stays on the 2px pixel grid inside 144×46 for all 3 styles', () => {
  for (const style of ['default', 'organic', 'mechanical'] as const) {
    const svg = style === 'organic' ? finishRootSVG() : finishBaseSVG(style)
    assert.ok(svg.includes('crispEdges'))
    let count = 0
    for (const m of svg.matchAll(/x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
      const [x, y, w, h] = [1, 2, 3, 4].map(i => +m[i])
      assert.ok(
        [x, y, w, h].every(v => v % 2 === 0),
        style + ' 2px grid: ' + m[0],
      )
      assert.ok(x >= 0 && y >= 0 && x + w <= 144 && y + h <= 46, style + ' inside bounds: ' + m[0])
      count++
    }
    assert.ok(count >= 12, style + ' detailed pixel base has crisp stepped geometry')
  }
})

test('default branches are uniform (non-random), organic branches vary by seed, and mechanical branches use 90° elbows', () => {
  const s1 = branchSeed('breakfast')
  const s2 = branchSeed('reading')
  assert.ok(s1 !== s2)
  assert.equal(s1, branchSeed('breakfast'))
  assert.deepEqual(
    branchCells(18, 16, 2, 'organic', s1, 'default'),
    branchCells(18, 16, 2, 'organic', s2, 'default'),
  )
  const org1 = branchCells(18, 16, 2, 'organic', s1, 'organic')
  const org2 = branchCells(18, 16, 2, 'organic', s2, 'organic')
  for (const cells of [org1, org2]) for (const [x, y] of cells) assert.ok(x >= 0 && x < 9 && y >= 0 && y <= 8)

  const mech = branchCells(18, 16, 2, 'organic', s1, 'mechanical')
  for (const [x, y] of mech) assert.ok(x >= 0 && x < 9 && y >= 0 && y <= 8)
  const mainEnd = mech.findIndex((c, i) => i > 0 && c[0] === 8 && c[1] === 0)
  assert.ok(mainEnd > 0)
  for (let i = 1; i <= mainEnd; i++) {
    const dx = Math.abs(mech[i][0] - mech[i - 1][0])
    const dy = Math.abs(mech[i][1] - mech[i - 1][1])
    assert.equal(dx + dy, 1, 'mechanical pipe step is strictly 90° orthogonal at ' + i)
  }
})

test('default spine is straight; organic/mechanical spines curve/jog cleanly on the 2px pixel grid', () => {
  assert.equal(spineOffsetAt(160, 400, 'default'), 0)
  assert.equal(spineOffsetAt(0, 400, 'organic'), 0)
  assert.equal(spineOffsetAt(400, 400, 'organic'), 0)
  assert.equal(spineOffsetAt(0, 400, 'mechanical'), 0)
  assert.equal(spineOffsetAt(400, 400, 'mechanical'), 0)
  const midOffsets = [80, 140, 200, 260].map(y => spineOffsetAt(y, 400, 'organic'))
  assert.ok(
    midOffsets.some(v => v !== 0),
    'organic spine curves gently in the middle',
  )
  const mechOffsets = [80, 150, 200, 320].map(y => spineOffsetAt(y, 400, 'mechanical'))
  assert.ok(
    mechOffsets.some(v => v !== 0),
    'mechanical spine jogs in the middle',
  )
  for (const style of ['default', 'organic', 'mechanical'] as const) {
    const svg = spineSVG(300, style)
    assert.ok(svg.includes('crispEdges'))
    assert.ok(svg.includes('sp-energy'))
    for (const m of svg.matchAll(/x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/g)) {
      assert.ok(
        [1, 2, 3, 4].every(i => +m[i] % 2 === 0),
        style + ' spine 2px grid: ' + m[0],
      )
    }
  }
})
