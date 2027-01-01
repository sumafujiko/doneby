// The six themes: level gates, a safe fallback, an icon each, and colours that can be read.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { AVATARS } from '../src/core/avatars.ts'
import { THEMES } from '../src/core/content.ts'
import { LOOKS, accentInk, contrast, effectiveLook, isLookUnlocked, lookById } from '../src/core/looks.ts'
import { RARITIES } from '../src/core/themes.ts'
import { LEVEL_UNLOCKS } from '../src/core/xp.ts'
import { TILE_ART } from '../src/fx/tileArt.ts'

const css = readFileSync('src/features/themes/looks.css', 'utf8').replace(/\r\n/g, '\n')
/** How far apart two colours look (OKLab distance): 0 the same, about 0.1 clearly another. */
const apart = (a: string, b: string) => {
  const lab = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
        .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
      l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b),
      m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
      s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b)
    return [
      0.2105 * l + 0.7936 * m - 0.0041 * s,
      1.978 * l - 2.4286 * m + 0.4506 * s,
      0.0259 * l + 0.7828 * m - 0.8087 * s,
    ]
  }
  const [x, y] = [lab(a), lab(b)]
  return Math.hypot(...x.map((v, i) => v - y[i]))
}
/** [by day, by night] of one token of a theme. */
const token = (id: string, name: string): [string, string] => {
  const block = css.split("[data-look='" + id + "'] {\n").find(b => b.trimStart().startsWith('--bg'))!
  const m = block.match(new RegExp(name + ': light-dark\\((#\\w+), (#\\w+)\\)'))!
  const long = (c: string) => (c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c)
  return [long(m[1]), long(m[2])]
}

/** The same for a token that done/by has too (its block starts with the pattern, not with --bg). */
const tokenIn = (id: string, name: string): [string, string] => {
  const block = css.slice(css.indexOf("[data-look='" + id + "'] {\n")),
    m = block.match(new RegExp(name + ': light-dark\\((#\\w{6}), (#\\w{6})\\)'))!
  return [m[1], m[2]]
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
  assert.ok(!pick.includes('avatar'))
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
      if (l.id === 'doneby') {
        for (const [name, acc] of THEMES)
          if (acc[0] === '#') assert.ok(contrast(accentInk(acc, bg), bg) >= 4.5, l.id + ' ' + name)
      } else {
        const acc = token(l.id, '--acc')[k]
        for (const on of ['--bg', '--sf', '--sf2'])
          assert.ok(contrast(acc, token(l.id, on)[k]) >= 4.5, l.id + ' acc on ' + on)
        assert.ok(contrast(acc, token(l.id, '--on')[k]) >= 4.5, l.id + ' on the accent')
      }
    }
  assert.equal(accentInk('var(--ink)', '#000000'), 'var(--ink)')
})

test('in History each step of done, today and a task colour can be told apart in every theme', () => {
  for (const l of LOOKS)
    for (const k of [0, 1] as const) {
      const sf = token(l.id, '--sf')[k],
        steps = [sf, ...['--h1', '--h2', '--h3', '--h4'].map(n => tokenIn(l.id, n)[k])],
        where = l.id + (k ? ' night ' : ' day ')
      for (let i = 1; i < 5; i++)
        assert.ok(contrast(steps[i], steps[i - 1]) >= 1.65, where + 'step ' + i + ' and the one before')
      // words on a step: ink on the first two, the surface on the others
      assert.ok(contrast(token(l.id, '--ink')[k], steps[2]) >= 4.5, where + 'ink on step 2')
      assert.ok(contrast(sf, steps[3]) >= 4.5, where + 'surface on step 3')
      for (const r of RARITIES) {
        const c = k ? r.color : r.day
        assert.ok(contrast(c, sf) >= 3, where + r.id + ' on a leaf ' + contrast(c, sf).toFixed(2))
        assert.ok(apart(c, l.bg[k]) >= 0.2, where + r.id + ' and the background')
      }
      if (l.id === 'doneby') continue
      const acc = token(l.id, '--acc')[k]
      for (const s of steps) assert.ok(apart(acc, s) >= 0.115, where + 'today on ' + s)
      for (const r of RARITIES)
        assert.ok(apart(acc, k ? r.color : r.day) >= 0.11, where + 'accent and ' + r.id)
    }
})

test('light and dark are equal: what is written in green, amber or grey can be read in every theme by day and by night', () => {
  const tokens = readFileSync('src/styles/tokens.css', 'utf8')
  const pair = (n: string) => {
    const m = new RegExp(n + ': light-dark\\((#\\w{6}), (#\\w{6})\\)').exec(tokens)
    return [m?.[1] || n, m?.[2] || n]
  }
  for (const r of RARITIES)
    assert.deepEqual(pair('--tier-' + r.id), [r.day, r.color], 'themes.ts and tokens.css')
  for (const l of LOOKS)
    for (const k of [0, 1] as const)
      for (const on of ['--bg', '--sf', '--sf2']) {
        const back = token(l.id, on)[k],
          where = l.id + (k ? ' night ' : ' day ') + on + ' '
        for (const n of ['--confirm-ink', '--warn-ink'])
          assert.ok(contrast(pair(n)[k], back) >= 4.5, where + n + contrast(pair(n)[k], back).toFixed(2))
        const mut = contrast(token(l.id, '--mut')[k], back)
        assert.ok(mut >= 4.5, where + 'quiet text ' + mut.toFixed(2))
      }
})

test('no stylesheet writes in a colour that is only right in one mode', () => {
  const files = readdirSync('src', { recursive: true }).map(String)
  for (const f of files.filter(f => f.endsWith('.css')))
    for (const m of readFileSync('src/' + f, 'utf8').matchAll(
      /^\s+color: (var\(--confirm\)|#\w+|white|black);/gm,
    ))
      assert.ok(false, f + ': ' + m[0].trim())
})

test('no two themes share an accent or a background', () => {
  const own = LOOKS.slice(1)
  for (const a of own)
    for (const b of own)
      if (a !== b)
        for (const k of [0, 1] as const)
          assert.ok(
            apart(token(a.id, '--acc')[k], token(b.id, '--acc')[k]) + apart(a.bg[k], b.bg[k]) * 2 >= 0.14,
            a.id + ' and ' + b.id,
          )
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
    if (l.id === 'doneby') {
      for (const [name, acc] of THEMES)
        if (acc[0] === '#') assert.ok(contrast(accentInk(acc, hd, 5), hd) >= 5, l.id + ' ' + name)
    } else assert.ok(contrast(token(l.id, '--acc')[1], hd) >= 4.5, l.id + ' accent up there')
  }
  assert.equal(new Set(LOOKS.map(l => l.head)).size, LOOKS.length)
})
