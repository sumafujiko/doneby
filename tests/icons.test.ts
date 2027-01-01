// The app icons are what scripts/make-icons.mjs draws, and the slash stays inside what a round mask leaves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// the types of Node aren't part of this project
interface Bytes extends Uint8Array {
  readUInt32BE(at: number): number
  indexOf(s: never): number
}
const { inflateSync } = (await import('node:zlib' as string)) as {
  inflateSync: (b: Uint8Array) => Uint8Array
}

/** An RGB image without filters, as the script writes it. */
function read(name: string) {
  const b = (readFileSync as unknown as (p: string) => Bytes)('public/icons/' + name),
    size = b.readUInt32BE(16),
    at = b.indexOf('IDAT' as never),
    raw = inflateSync(b.subarray(at + 4, at + 4 + b.readUInt32BE(at - 4)))
  return { size, red: (x: number, y: number) => raw[y * (size * 3 + 1) + 1 + x * 3] > 120 }
}

for (const [name, size, round] of [
  ['icon-192.png', 192, 0.5],
  ['icon-512.png', 512, 0.5],
  ['apple-touch-icon.png', 180, 0.5],
  // the safe zone of a maskable icon
  ['icon-maskable-512.png', 512, 0.4],
] as const)
  test(name + ' is the slash, whole inside a round mask', () => {
    const img = read(name)
    assert.equal(img.size, size)
    let n = 0
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        if (img.red(x, y)) {
          n++
          assert.ok(Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) <= size * round, `${x},${y}`)
        }
    assert.ok(n > size * size * 0.08)
    // it leans to the right: red at the top right and the bottom left, black in the other two corners
    const q = Math.round(size * 0.37),
      low = size - q
    assert.ok(img.red(low, q) && img.red(q, low))
    assert.ok(!img.red(q, q) && !img.red(low, low))
  })
