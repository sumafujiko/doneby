// Colour, one tap away: the mark in the logo steps through unlocked accents, and Play has a background of its own.
import { cityById, sunTimes } from '../../core/sun'
import { THEMES } from '../../core/content'
import { effectiveLook } from '../../core/looks'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { backUnlockLevel, isAccentUnlocked, isBackUnlocked } from '../../core/xp'
import { tx } from '../settings/lang'
import { SPEED } from '../../fx/move'
import { applyTheme } from '../settings/theme'
import { bindPressGroup, withLocked } from '../sheets/sheet'
import { showNote } from '../spine/rowfx'
import { currentXP, isUnlockAll } from '../xp/xp'

/** Top, middle and bottom of each. First 7 are Lv 1 starters; rest unlock across Levels 13-49. */
export const BACKS: [string, string, [string, string, string] | null][] = [
  ['plain', 'From the theme', null],
  ['sky', 'Time of day', ['#2f8cff', '#ff9a5c', '#7a4dff']],
  ['aurora', 'Aurora', ['#00c2a8', '#3ddc6b', '#6a4dff']],
  ['ember', 'Ember', ['#ff3b2f', '#ff8a1f', '#d6189a']],
  ['ocean', 'Ocean', ['#00c8e8', '#1f7bff', '#3a2fd6']],
  ['bloom', 'Bloom', ['#ff4fa3', '#b45cff', '#ff9d6b']],
  ['black', 'True black', ['#000', '#000', '#000']],
  ['dusk', 'Twilight', ['#241b52', '#7a3b7c', '#e66e6e']],
  ['forest', 'Pine Mist', ['#0f2d24', '#1d5c42', '#4fa874']],
  ['cyber', 'Neon Grid', ['#140c38', '#3e1a78', '#00b4d8']],
  ['desert', 'Dune Glow', ['#4d2612', '#c26d2d', '#f2be6b']],
  ['arctic', 'Frostline', ['#0c2238', '#25638a', '#7dd3fc']],
  ['volcanic', 'Magma Veil', ['#1c0909', '#7f1d1d', '#f97316']],
  ['nebula', 'Starfield', ['#0c0a24', '#4c1d95', '#ec4899']],
  ['prism', 'Chromatic', ['#0ea5e9', '#a855f7', '#f43f5e']],
]
/** The sky through the day, by the hour (a day with sunrise at 6 and sunset at 18). */
const SKY: [number, string, string, string][] = [
  [0, '#1b1f7a', '#2a1a6e', '#0d2a66'],
  [4.5, '#2b2f9e', '#6a3bb0', '#c04b8a'],
  [6.5, '#5b7dff', '#ff8fb0', '#ffb35c'],
  [9, '#2f9bff', '#6fd0ff', '#ffe08a'],
  [13, '#0f8cff', '#39c2ff', '#7fe3d0'],
  [16.5, '#3f8cff', '#ffc25c', '#ff9a4d'],
  [18.2, '#7a4dff', '#ff5c7a', '#ff9a3d'],
  [20, '#3a2fb0', '#8a3bb0', '#d6457a'],
  [24, '#1b1f7a', '#2a1a6e', '#0d2a66'],
]

function backOf() {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const found = BACKS.find(b => b[0] === S.set.playBg)
  return found && isBackUnlocked(found[0], xp.level, unlockAll) ? found : BACKS[0]
}
export const isBlack = () => S.set.playBg === 'black'

/** The clock hour, moved so that the real sunrise and sunset fall at 6 and 18. */
function sunHour(now: number) {
  const d = new Date(now),
    h = d.getHours() + d.getMinutes() / 60,
    city = cityById(S.set.city)
  if (!city) return h
  const at = (t: number) => new Date(t).getHours() + new Date(t).getMinutes() / 60,
    s = sunTimes(now, city.lat, city.lon)
  if (s.rise === null || s.set === null) return h
  const r = at(s.rise),
    e = at(s.set)
  if (r >= e) return h
  if (h < r) return (h / r) * 6
  if (h > e) return 18 + ((h - e) / (24 - e)) * 6
  return 6 + ((h - r) / (e - r)) * 12
}
function skyNow(now = Date.now()) {
  const h = sunHour(now),
    i = Math.max(
      1,
      SKY.findIndex(k => k[0] >= h),
    ),
    a = SKY[i - 1],
    b = SKY[i],
    k = Math.round(((h - a[0]) / (b[0] - a[0])) * 100)
  return [1, 2, 3].map(n => 'color-mix(in oklab, ' + b[n] + ' ' + k + '%, ' + a[n] + ')')
}

let painted = ''
/** Put the chosen background behind Play. Called on every change of screen and as the minutes pass. */
export function paintBackdrop() {
  const b = backOf(),
    c = b[0] === 'sky' ? skyNow() : b[2],
    key = b[0] + (c ?? '')
  if (key === painted) return
  painted = key
  const root = document.documentElement
  if (c) root.dataset.back = b[0]
  else delete root.dataset.back
  c?.forEach((v, i) => root.style.setProperty('--back' + (i + 1), v))
}

export const backRow = (id: string) => {
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const active = backOf()[0]
  return (
    '<div class="fg sw backs" id="' +
    id +
    '">' +
    withLocked(
      BACKS.map(([k, name, c]) => {
        const p = k === 'sky' ? skyNow() : c
        const req = backUnlockLevel(k)
        const unlocked = isBackUnlocked(k, xp.level, unlockAll)
        return {
          open: unlocked,
          lv: req,
          html:
            '<button type="button" data-b="' +
            k +
            '"' +
            (unlocked ? '' : ' class="locked" data-lv="' + req + '" aria-disabled="true"') +
            ' aria-pressed="' +
            (k === active) +
            '" aria-label="' +
            esc(tx(name)) +
            '"><i style="background:' +
            (p
              ? 'linear-gradient(' + p.join(',') + ')'
              : // the dots of the page itself, so it can't be taken for the black one
                'conic-gradient(at 2px 2px, transparent 75%, var(--mut) 0) 0 0 / 8px 8px') +
            '"></i>' +
            (unlocked ? '' : '<span class="swLv">LV ' + req + '</span>') +
            '</button>',
        }
      }),
    ) +
    '</div>'
  )
}
export function bindBackRow(id: string, root: ParentNode) {
  bindPressGroup(
    '#' + id + ' button',
    b => {
      if (b.hasAttribute('disabled') || b.classList.contains('locked')) return false
      S.set.playBg = b.dataset.b
      applyTheme()
      saveSet()
    },
    root,
  )
}

/** One heartbeat of the slash: a little bigger and quickly back, while its new colour leaves it once. */
function beat() {
  const mark = $('mark')
  // a fast second click starts it again
  for (const a of mark.getAnimations({ subtree: true })) a.cancel()
  mark.querySelector('.pulse')?.remove()
  if (S.RM) return
  mark.animate([{ scale: '1' }, { scale: '1.28', offset: 0.3 }, { scale: '1' }], {
    duration: SPEED.move,
    easing: 'ease-out',
  })
  const p = document.createElement('i')
  p.className = 'pulse'
  p.setAttribute('aria-hidden', 'true')
  mark.append(p)
  p.animate(
    [
      { scale: '0.2', opacity: 1 },
      { scale: '1', opacity: 0 },
    ],
    { duration: SPEED.long + 80, easing: 'ease-out' },
  ).onfinish = () => p.remove()
}

/** The next unlocked accent. */
function nextAccent() {
  const look = effectiveLook(S.set.look, currentXP().level, isUnlockAll())
  if (look.id !== 'doneby')
    return showNote(tx('{theme} has its own colours. With done/by you choose one.', { theme: tx(look.name) }))
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const pool = THEMES.filter(t => isAccentUnlocked(t[0], xp.level, unlockAll))
  if (!pool.length) return
  const i = pool.findIndex(t => t[0] === S.set.theme)
  S.set.theme = pool[(i + 1) % pool.length][0]
  applyTheme()
  saveSet()
  beat()
}

export function initColours() {
  $('mark').setAttribute('aria-label', tx('Next colour'))
  $('mark').onclick = nextAccent
}
