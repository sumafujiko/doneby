// The wave in the dots behind everything (fx/water.ts, fx/ground.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { water } = (await import('../src/fx/water.ts')) as typeof import('../src/fx/water')

test('a wave leaves from where it was clicked, with a trough behind it, and ends', () => {
  const w = water(100, 60, 14, 3)
  w.drop(50, 30)
  for (let i = 0; i < 24; i++) assert.ok(w.run(1 / 60))
  const row = Array.from({ length: 50 }, (_, i) => w.at(50 + i, 30)),
    crest = row.indexOf(Math.max(...row))
  assert.ok(crest > 5 && crest < 20, 'it is under way: ' + crest)
  assert.ok(Math.min(...row.slice(0, crest)) < -0.05, 'a trough comes after the crest')
  assert.equal(w.at(99, 59), 0)
  let s = 0.4
  while (w.run(1 / 60) && s < 20) s += 1 / 60
  assert.ok(s < 4, 'still again after ' + s.toFixed(1) + ' s')
})
test('the edge is uneven, and another one each time', () => {
  const edge = (seed: number) => {
    const w = water(100, 100, 14, seed)
    w.drop(50, 50)
    for (let i = 0; i < 36; i++) w.run(1 / 60)
    return [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].map(([x, y]) => {
      const l = Array.from({ length: 45 }, (_, i) => w.at(50 + x * i, 50 + y * i))
      return l.indexOf(Math.max(...l))
    })
  }
  const [a, b] = [edge(1), edge(9)]
  assert.ok(new Set(a).size > 1, a.join())
  assert.ok(a.join() !== b.join())
})
test('two waves pass through each other: together they are as high as both', () => {
  const run = (...at: number[]) => {
    const w = water(80, 40, 14, 5)
    for (const c of at) w.drop(c, 20)
    for (let i = 0; i < 30; i++) w.run(1 / 60)
    return Array.from({ length: 80 }, (_, c) => w.at(c, 20))
  }
  const [a, b, both] = [run(25), run(50), run(25, 50)]
  both.forEach((h, i) => assert.ok(Math.abs(h - a[i] - b[i]) < 1e-4))
})
test('only the background itself makes a wave', () => {
  const dots = readFileSync('src/fx/dots.ts', 'utf8')
  assert.ok(!/pointerdown/.test(dots), 'no press anywhere starts one')
  assert.match(dots, /watchGround\(/)
})
