// Makes the app icons in public/icons/: the red slash of done/by on black, in the square dots the logo is set in.
// It is steeper and three dots wide, so that it still reads as a slash at 16 pixels and inside a round mask.
// Run with: node scripts/make-icons.mjs
// No dependencies: the PNGs are written by hand with Node's zlib.
import { writeFileSync, mkdirSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const RED = [0xe5, 0x22, 0x2b]
const BLACK = [0, 0, 0]

// From the top: in which column each row of dots begins. Every row is WIDE dots long.
const SLASH = [4, 4, 3, 3, 2, 2, 1, 1, 0, 0]
const WIDE = 3

// dots = how many of them fit along the icon. More of them: a smaller slash, with room around it for a mask.
function cells(size, dots) {
  const cell = size / dots,
    gap = cell * 0.05,
    left = (dots - SLASH[0] - WIDE) / 2,
    top = (dots - SLASH.length) / 2
  return SLASH.flatMap((from, row) =>
    Array.from({ length: WIDE }, (_, i) => ({
      x: (left + from + i) * cell + gap,
      y: (top + row) * cell + gap,
      w: cell - 2 * gap,
    })),
  )
}

const hex = c => '#' + c.map(n => n.toString(16).padStart(2, '0')).join('')
function svg(size, dots) {
  const rects = cells(size, dots)
    .map(
      b =>
        `<rect x="${b.x.toFixed(1)}" y="${b.y.toFixed(1)}" width="${b.w.toFixed(1)}" height="${b.w.toFixed(1)}"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" fill="${hex(BLACK)}"/><g fill="${hex(RED)}">${rects}</g></svg>\n`
}

// Rasterise the same shapes, with 4x4 supersampling for smooth edges.
function png(size, dots) {
  const blocks = cells(size, dots)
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
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BLACK[i] + (RED[i] - BLACK[i]) * t)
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
  ['icon-192.png', 192, 13],
  ['icon-512.png', 512, 13],
  ['icon-maskable-512.png', 512, 16],
  ['apple-touch-icon.png', 180, 14],
]
for (const [name, size, dots] of out) writeFileSync(new URL(name, dir), png(size, dots))
writeFileSync(new URL('icon.svg', dir), svg(512, 12.5))
console.log('icons written to public/icons/')
