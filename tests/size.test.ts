// Leaf sizes on the tree and the resize maths (src/core/size.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  DIM_MAX,
  DIM_MIN,
  GRID_H,
  GRID_W,
  leafGrid,
  SIZES,
  SIZE_H,
  SIZE_W,
  dimToSave,
  fitSize,
  gridForSize,
  gridFromPointer,
  nearestSize,
  sizeFromGridCells,
} from '../src/core/size.ts'

test('the size table matches the CSS (spine.css --cw and --ch per size)', () => {
  const css = readFileSync('src/features/spine/spine.css', 'utf8')
  const rule = (sel: string) => {
    const m = css.match(new RegExp(sel.replace(/\./g, '\\.') + ' \\{\\s*--cw: ([\\d.]+);\\s*--ch: (\\d+)px;'))
    assert.ok(m, 'no size rule for ' + sel)
    return { w: +m![1], h: +m![2] }
  }
  assert.deepEqual(rule('.row'), { w: SIZE_W.mid, h: SIZE_H.mid })
  assert.deepEqual(rule('.row.minor'), { w: SIZE_W.minor, h: SIZE_H.minor })
  assert.deepEqual(rule('.row.big'), { w: SIZE_W.major, h: SIZE_H.major })
  assert.deepEqual(rule('.row.xl'), { w: SIZE_W.xl, h: SIZE_H.xl })
})

test("each size's own width and height picks that size", () => {
  for (const s of SIZES) assert.equal(nearestSize(SIZE_W[s], SIZE_H[s]), s)
})

test('fine-tuning stays within ﾂｱ10%, whatever the pointer does', () => {
  for (let wr = 0.2; wr < 1.4; wr += 0.03)
    for (let h = 20; h < 150; h += 7) {
      const f = fitSize(wr, h)
      assert.ok(f.fw >= DIM_MIN && f.fw <= DIM_MAX && f.fh >= DIM_MIN && f.fh <= DIM_MAX)
    }
})

test('sizes that are not allowed are never picked (reps in the way)', () => {
  assert.equal(fitSize(SIZE_W.minor, SIZE_H.minor, ['mid', 'major', 'xl']).w, 'mid')
  assert.equal(fitSize(SIZE_W.minor, SIZE_H.minor, ['major', 'xl']).w, 'major')
})

test('all four sizes stay apart even at ﾂｱ10% fine-tune', () => {
  assert.ok(SIZE_H.minor * DIM_MAX < SIZE_H.mid * DIM_MIN)
  assert.ok(SIZE_H.mid * DIM_MAX < SIZE_H.major * DIM_MIN)
  assert.ok(SIZE_H.major * DIM_MAX < SIZE_H.xl * DIM_MIN)
})

test('4x4 grid maps 1-4 small, 5-8 medium, 9-12 big, 13-16 anchor with smooth ﾂｱ10% fine-tune', () => {
  assert.equal(sizeFromGridCells(1), 'minor')
  assert.equal(sizeFromGridCells(4), 'minor')
  assert.equal(sizeFromGridCells(5), 'mid')
  assert.equal(sizeFromGridCells(8), 'mid')
  assert.equal(sizeFromGridCells(9), 'major')
  assert.equal(sizeFromGridCells(12), 'major')
  assert.equal(sizeFromGridCells(13), 'xl')
  assert.equal(sizeFromGridCells(16), 'xl')
  assert.deepEqual(gridForSize('xl'), [4, 4])

  const sm = gridFromPointer(SIZE_W.minor, SIZE_H.minor)
  assert.equal(sm.w, 'minor')
  assert.ok(sm.cells >= 1 && sm.cells <= 4)

  const anchor = gridFromPointer(SIZE_W.xl, SIZE_H.xl)
  assert.equal(anchor.w, 'xl')
  assert.ok(anchor.cells >= 13 && anchor.cells <= 16)
  assert.ok(anchor.fw >= DIM_MIN && anchor.fw <= DIM_MAX)
  assert.ok(anchor.fh >= DIM_MIN && anchor.fh <= DIM_MAX)

  // Respects allowed sizes when reps block shrinking
  const blocked = gridFromPointer(SIZE_W.minor, SIZE_H.minor, ['major', 'xl'])
  assert.equal(blocked.wanted, 'minor')
  assert.equal(blocked.w, 'major')
})

test('a fine-tuning within 1.5% of the size is not saved; others are rounded and clamped', () => {
  assert.equal(dimToSave(1.01, 0.99), undefined)
  assert.deepEqual(dimToSave(1.0567, 1), { w: 1.06, h: 1 })
  assert.deepEqual(dimToSave(1.3, 0.5), { w: 1.1, h: 0.9 })
})

test('the leaf takes exactly the shape lit on the 4x4 grid', () => {
  for (let c = 1; c <= 4; c++)
    for (let r = 1; r <= 4; r++) {
      const g = gridFromPointer(GRID_W[c - 1], GRID_H[r - 1])
      assert.deepEqual([g.cols, g.rows], [c, r])
      assert.deepEqual(leafGrid(g.wanted, [c, r]), [c, r])
    }
  for (const s of SIZES) {
    const [c, r] = gridForSize(s)
    assert.equal(sizeFromGridCells(c * r), s)
    assert.deepEqual([SIZE_W[s], SIZE_H[s]], [GRID_W[c - 1], GRID_H[r - 1]])
  }
  // a saved shape that no longer fits its size falls back to the size's own
  assert.deepEqual(leafGrid('minor', [4, 4]), gridForSize('minor'))
})

test('leaves to scale: 1h, 3h and 7h leaves are drawn in proportion in Day and 24h', async () => {
  const { leafSpanPx } = await import('../src/core/size.ts')
  for (const ppm of [0.5, 0.9, 1.6]) {
    const px = (h: number) => h * 60 * ppm
    for (const lv of ['hour', 'day'] as const) {
      const a = leafSpanPx(px(1), lv),
        b = leafSpanPx(px(3), lv),
        c = leafSpanPx(px(7), lv)
      assert.ok(b > a && c > b, lv + ' grows with time')
      assert.ok(Math.abs(c / a - 7) < 1.5 || a <= 30, lv + ' 7h ~ 7x 1h at ' + ppm)
    }
  }
  assert.equal(leafSpanPx(0, 'day'), 20)
  assert.equal(leafSpanPx(10, 'day'), 20)
  assert.equal(leafSpanPx(10, 'hour'), 30)
  // above the floor, the height is exactly the time (less the 2px seam): 2h at 1px/min is 118px
  assert.equal(leafSpanPx(120, 'hour'), 118)
  assert.equal(leafSpanPx(120, 'day'), 118)
})
