// The six themes: level gates, a safe fallback, an icon each, and colours that can be read.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { AVATARS } from '../src/core/avatars.ts'
import { THEMES } from '../src/core/content.ts'
import { LOOKS, accentInk, contrast, effectiveLook, isLookUnlocked, lookById } from '../src/core/looks.ts'
import { LEVEL_UNLOCKS } from '../src/core/xp.ts'
import { TILE_ART } from '../src/fx/tileArt.ts'

const css = readFileSync('src/features/themes/looks.css', 'utf8').replace(/\r\n/g, '\n')
/** [by day, by night] of one token of a theme. */
const token = (id: string, name: string): [string, string] => {
  const block = css.split("[data-look='" + id + "'] {\n").find(b => b.trimStart().startsWith('--bg'))!
  const m = block.match(new RegExp(name + ': light-dark\\((#\\w+), (#\\w+)\\)'))!
  const long = (c: string) => (c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c)
  return [long(m[1]), long(m[2])]
}

test('six themes open by level; an unknown or closed one falls back to the original', () => {
  assert.deepEqual(
    LOOKS.map(l => [l.id, l.unlockLevel]),
    [
      ['doneby', 1],
      ['contour', 3],
      ['stitch', 7],
      ['draft', 12],
      ['rain', 20],
      ['dawn', 30],
    ],
  )
  assert.equal(isLookUnlocked('dawn', 29), false)
  assert.equal(isLookUnlocked('dawn', 30), true)
  assert.equal(isLookUnlocked('dawn', 1, true), true)
  assert.equal(isLookUnlocked('nope', 50, true), false)
  assert.equal(effectiveLook(undefined, 50).id, 'doneby')
  assert.equal(effectiveLook('rain', 19).id, 'doneby')
  assert.equal(effectiveLook('rain', 20).id, 'rain')
  assert.equal(lookById('oak'), undefined)
})

test('each theme has its own icon at the same level, and is listed among the unlocks', () => {
  for (const l of LOOKS) {
    assert.equal(AVATARS.find(a => a.id === l.avatar)?.unlockLevel, l.unlockLevel, l.id)
    if (l.unlockLevel > 1)
      assert.ok(LEVEL_UNLOCKS.find(u => u.level === l.unlockLevel)!.items.includes(l.name), l.name)
  }
})

test('picking a theme leaves the profile icon alone', () => {
  const src = readFileSync('src/features/themes/themes.ts', 'utf8')
  const pick = src.slice(src.indexOf('function pickLook'), src.indexOf('function redraw('))
  assert.match(pick, /S\.set\.look = /)
  assert.doesNotMatch(pick, /avatar/)
})

test('text, quiet text and every accent can be read on every theme by day and by night', () => {
  for (const l of LOOKS)
    for (const k of [0, 1] as const) {
      const bg = token(l.id, '--bg')[k]
      assert.equal(bg, l.bg[k], l.id + ' --bg')
      for (const on of ['--bg', '--sf', '--sf2'])
        assert.ok(contrast(token(l.id, '--ink')[k], token(l.id, on)[k]) >= 10, l.id + ' ink on ' + on)
      for (const on of ['--bg', '--sf'])
        assert.ok(contrast(token(l.id, '--mut')[k], token(l.id, on)[k]) >= 4.5, l.id + ' mut on ' + on)
      for (const [name, acc] of THEMES)
        if (acc[0] === '#') assert.ok(contrast(accentInk(acc, bg), bg) >= 4.5, l.id + ' ' + name)
    }
  assert.equal(accentInk('var(--ink)', '#000000'), 'var(--ink)')
})

test('every tile picture is 12 by 12 squares', () => {
  for (const [id, art] of Object.entries(TILE_ART)) {
    const rows = art.split('|')
    assert.equal(rows.length, 12, id)
    for (const r of rows) assert.match(r, /^[#+.]{12}$/, id)
  }
})

test('the top bar of every theme stands apart from its background, and can be read', () => {
  for (const l of LOOKS) {
    const hd = css.match(new RegExp("data-look='" + l.id + "'\\] \\{[^}]*--hd: (#\\w{6});"))![1]
    assert.equal(hd, l.head, l.id + ' --hd')
    for (const bg of l.bg) assert.ok(contrast(hd, bg) >= 1.45, l.id + ' on ' + bg)
    // quiet words up there are 74% ink
    const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16),
      ink = token(l.id, '--ink')[1],
      mix = [1, 3, 5].map(i => Math.round(part(ink, i) * 0.74 + part(hd, i) * 0.26))
    assert.ok(contrast('#' + mix.map(v => v.toString(16).padStart(2, '0')).join(''), hd) >= 4.5, l.id)
    for (const [name, acc] of THEMES)
      if (acc[0] === '#') assert.ok(contrast(accentInk(acc, hd, 5), hd) >= 5, l.id + ' ' + name)
  }
  assert.equal(new Set(LOOKS.map(l => l.head)).size, LOOKS.length)
})
