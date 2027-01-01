// What made every screen slow and the phone warm must not come back (reports/round-elm.md, item 1).
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const css = readdirSync('src', { recursive: true })
  .map(f => String(f))
  .filter(f => f.endsWith('.css'))
  .map(f => ({
    f,
    s: String(readFileSync('src/' + f, 'utf8'))
      .replace(/\r\n/g, '\n')
      .replace(/\/\*[\s\S]*?\*\//g, ''),
  }))

test('the page itself never asks for what is in it: body:has() restyles everything after every change', () => {
  for (const { f, s } of css) assert.doesNotMatch(s, /(^|[\s,(])(html|body|:root)[^\s,{]*:has\(/m, f)
})

test('an animation without an end only changes how see-through or where something is', () => {
  const frames = new Map<string, string>()
  for (const { s } of css)
    for (const m of s.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?\n {2,4}\})\n/g)) frames.set(m[1], m[2])
  // only while a finger drags something, a plan is being made or the first questions are asked
  const shortLived = new Set([
    'bondGlow',
    'veilHum',
    'vwzS',
    'hum',
    'wob',
    'insW',
    'pxcube',
    'stubHum',
    'clkZap',
    'workRun',
  ])
  for (const { f, s } of css)
    for (const m of s.matchAll(/animation:([^;]*\binfinite\b[^;]*);/g))
      for (const one of m[1].split(/,(?![^(]*\))/)) {
        const name = [...frames.keys()].find(n => new RegExp(`(^|\\s)${n}(\\s|$)`).test(one))
        if (!name || shortLived.has(name) || !/infinite/.test(one)) continue
        const used = [...frames.get(name)!.matchAll(/^\s+([\w-]+):/gm)].map(x => x[1])
        for (const p of used)
          assert.match(p, /^(opacity|transform|translate|scale|rotate)$/, `${f}: ${name} changes ${p}`)
      }
})

test('no stylesheet names a view transition: every other change on the page would take twice as long', () => {
  for (const { f, s } of css) assert.ok(!s.includes('view-transition'), f)
})

test('one set of speeds: the styles and the code say the same', () => {
  const move = String(readFileSync('src/fx/move.ts', 'utf8')),
    tokens = String(readFileSync('src/styles/tokens.css', 'utf8'))
  for (const k of ['quick', 'move', 'long']) {
    const ms = move.match(new RegExp(`\\n  ${k}: (\\d+)`))?.[1]
    assert.ok(ms && tokens.includes(`--${k}: ${ms}ms;`), k)
  }
  for (const { f, s } of css)
    for (const m of s.matchAll(/transition: ([^;]*);/g))
      for (const t of m[1].matchAll(/(?<![\w.-])(\d*\.?\d+)s\b/g))
        assert.ok(+t[1] <= 0.06 || /linear/.test(m[1]) || /var\(--/.test(m[1]), `${f}: ${m[1]}`)
})
