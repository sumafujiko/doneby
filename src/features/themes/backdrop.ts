// Colour, one tap away: the mark in the logo steps through the accents, and Play has a background of its own.
import { cityById, sunTimes } from '../../core/sun'
import { THEMES } from '../../core/content'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $, esc } from '../../core/util'
import { tx } from '../settings/lang'
import { applyTheme } from '../settings/theme'
import { togglePopover } from '../sheets/popover'
import { bindPressGroup, swatchRow } from '../sheets/sheet'

/** Top, middle and bottom of each. The page mixes them with white or black, so text reads on all of them. */
const BACKS: [string, string, [string, string, string] | null][] = [
  ['plain', 'Plain', null],
  ['sky', 'Time of day', ['#2f8cff', '#ff9a5c', '#7a4dff']],
  ['aurora', 'Aurora', ['#00c2a8', '#3ddc6b', '#6a4dff']],
  ['ember', 'Ember', ['#ff3b2f', '#ff8a1f', '#d6189a']],
  ['ocean', 'Ocean', ['#00c8e8', '#1f7bff', '#3a2fd6']],
  ['bloom', 'Bloom', ['#ff4fa3', '#b45cff', '#ff9d6b']],
  ['black', 'True black', ['#000', '#000', '#000']],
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

const backOf = () => BACKS.find(b => b[0] === S.set.playBg) ?? BACKS[0]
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

export const backRow = (id: string) =>
  '<div class="sw backs" id="' +
  id +
  '">' +
  BACKS.map(([k, name, c]) => {
    const p = k === 'sky' ? skyNow() : c
    return (
      '<button type="button" data-b="' +
      k +
      '" aria-pressed="' +
      (k === backOf()[0]) +
      '"><i style="background:' +
      (p ? 'linear-gradient(' + p.join(',') + ')' : 'var(--bg)') +
      '"></i>' +
      esc(tx(name)) +
      '</button>'
    )
  }).join('') +
  '</div>'
export function bindBackRow(id: string, root: ParentNode) {
  bindPressGroup(
    '#' + id + ' button',
    b => {
      S.set.playBg = b.dataset.b
      applyTheme()
      saveSet()
    },
    root,
  )
}

/** The next accent, with a short sweep in the new colour. */
function nextAccent() {
  const i = THEMES.findIndex(t => t[0] === S.set.theme)
  S.set.theme = THEMES[(i + 1) % THEMES.length][0]
  applyTheme()
  saveSet()
  if (S.RM) return
  $('mark').animate(
    [
      { transform: 'none' },
      { transform: 'scale(1.7) rotate(-90deg)', offset: 0.35 },
      { transform: 'scale(1.7) rotate(-180deg)', offset: 0.6 },
      { transform: 'rotate(-180deg)' },
    ],
    { duration: 420, easing: 'steps(9)' },
  )
  document.getElementById('accSweep')?.remove()
  const s = document.createElement('i')
  s.id = 'accSweep'
  document.querySelector('.top')!.append(s)
  s.animate(
    [
      { transform: 'scaleX(0)', opacity: 1 },
      { transform: 'scaleX(1)', opacity: 1, offset: 0.7 },
      { transform: 'scaleX(1)', opacity: 0 },
    ],
    { duration: 520, easing: 'ease-out' },
  ).onfinish = () => s.remove()
}

function openColours() {
  const body = togglePopover($('coloursBtn'), { id: 'colours', label: tx('Colours'), width: 340 })
  if (!body) return
  body.innerHTML =
    '<div class="lab">' +
    esc(tx('colour')) +
    '</div>' +
    swatchRow('coSw') +
    '<div class="lab">' +
    esc(tx('background of Play')) +
    '</div>' +
    backRow('coBk')
  bindPressGroup(
    '#coSw button',
    b => {
      S.set.theme = b.dataset.t!
      applyTheme()
      saveSet()
    },
    body,
  )
  bindBackRow('coBk', body)
}

export function initColours() {
  $('mark').setAttribute('aria-label', tx('Next colour'))
  $('mark').onclick = nextAccent
  $('coloursBtn').onclick = openColours
  document.querySelector('#coloursBtn .hdName')!.textContent = tx('Colours')
}
