// Leaf sizes on the tree and the resize maths (src/core/size.ts). Run: npm test
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DIM_MAX, DIM_MIN, SIZES, SIZE_H, SIZE_W, dimToSave, fitSize, nearestSize } from '../src/core/size.ts'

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
})

test("each size's own width and height picks that size", () => {
  for (const s of SIZES) assert.equal(nearestSize(SIZE_W[s], SIZE_H[s]), s)
})

test('fine-tuning stays within ±10%, whatever the pointer does', () => {
  for (let wr = 0.2; wr < 1.4; wr += 0.03)
    for (let h = 20; h < 140; h += 7) {
      const f = fitSize(wr, h)
      assert.ok(f.fw >= DIM_MIN && f.fw <= DIM_MAX && f.fh >= DIM_MIN && f.fh <= DIM_MAX)
    }
})

test('sizes that are not allowed are never picked (reps in the way)', () => {
  assert.equal(fitSize(SIZE_W.minor, SIZE_H.minor, ['mid', 'major']).w, 'mid')
  assert.equal(fitSize(SIZE_W.minor, SIZE_H.minor, ['major']).w, 'major')
})

test('the three sizes stay apart: the biggest medium is still smaller than the smallest big', () => {
  assert.ok(SIZE_W.minor * DIM_MAX < SIZE_W.mid * DIM_MIN || SIZE_H.minor * DIM_MAX < SIZE_H.mid * DIM_MIN)
  assert.ok(SIZE_H.mid * DIM_MAX < SIZE_H.major * DIM_MIN)
})

test('a fine-tuning within 1.5% of the size is not saved; others are rounded and clamped', () => {
  assert.equal(dimToSave(1.01, 0.99), undefined)
  assert.deepEqual(dimToSave(1.0567, 1), { w: 1.06, h: 1 })
  assert.deepEqual(dimToSave(1.3, 0.5), { w: 1.1, h: 0.9 })
})
