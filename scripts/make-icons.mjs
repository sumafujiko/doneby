// Makes the app icons in public/icons/: a red square with a white tick
// drawn as blocky dots, to match the app's dot-matrix style.
// Run with: node scripts/make-icons.mjs
// No dependencies: the PNGs are written by hand with Node's zlib.
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const RED = [0xd7, 0x19, 0x21]
const WHITE = [0xff, 0xff, 0xff]

// The tick, as cells on a 7x7 grid (column, row), counted from the top left.
const TICK = [
  [0, 3],
  [1, 4],
  [2, 5], // short stroke, down to the bottom point
  [3, 4],
  [4, 3],
  [5, 2],
  [6, 1], // long stroke, up to the right
]
const GRID = 7

// pad = share of the icon left empty on each side around the 7x7 grid.
// Maskable icons get more padding so the tick stays inside the safe zone.
function cells(size, pad) {
  const area = size * (1 - 2 * pad)
  const cell = area / GRID
  const off = size * pad
  const gap = cell * 0.06
  return TICK.map(([c, r]) => ({
    x: off + c * cell + gap,
    y: off + r * cell + gap,
    w: cell - 2 * gap,
  }))
}

function svg(size, pad) {
  const rects = cells(size, pad)
    .map(
      b =>
        `<rect x="${b.x.toFixed(2)}" y="${b.y.toFixed(2)}" width="${b.w.toFixed(2)}" height="${b.w.toFixed(2)}"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="#d71921"/><g fill="#fff">${rects}</g></svg>\n`
}

// Rasterise the same shapes, with 4x4 supersampling for smooth edges.
function png(size, pad) {
  const blocks = cells(size, pad)
  const raw = Buffer.alloc(size * (size * 3 + 1))
  const S = 4
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0 // filter: none
    for (let x = 0; x < size; x++) {
      let hit = 0
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const px = x + (sx + 0.5) / S,
            py = y + (sy + 0.5) / S
          if (blocks.some(b => px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.w)) hit++
        }
      const t = hit / (S * S)
      const o = y * (size * 3 + 1) + 1 + x * 3
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(RED[i] + (WHITE[i] - RED[i]) * t)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2 // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(td))
  return Buffer.concat([len, td, crc])
}

const dir = new URL('../public/icons/', import.meta.url)
mkdirSync(dir, { recursive: true })
const out = [
  ['icon-192.png', 192, 0.1],
  ['icon-512.png', 512, 0.1],
  ['icon-maskable-512.png', 512, 0.2],
  ['apple-touch-icon.png', 180, 0.12],
]
for (const [name, size, pad] of out) writeFileSync(new URL(name, dir), png(size, pad))
writeFileSync(new URL('icon.svg', dir), svg(512, 0.1))
console.log('icons written to public/icons/')
