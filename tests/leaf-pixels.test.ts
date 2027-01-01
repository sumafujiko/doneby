import './load.ts'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const { pixelCount, pixelsLit } = await (import('../src/core/leafPixels.ts') as Promise<
  typeof import('../src/core/leafPixels')
>)

test('one pixel stands for five minutes, with at least one and at most forty', () => {
  assert.equal(pixelCount(25), 5)
  assert.equal(pixelCount(90), 18)
  assert.equal(pixelCount(0), 1)
  assert.equal(pixelCount(600), 40)
})

test('they light up with the time that ran, and the last one waits for the tick', () => {
  assert.equal(pixelsLit(0, 25), 0)
  assert.equal(pixelsLit(11, 25), 2)
  assert.equal(pixelsLit(25, 25), 4)
  assert.equal(pixelsLit(300, 25), 4)
  // longer than forty pixels: they still fill evenly
  assert.equal(pixelsLit(300, 600), 20)
})
