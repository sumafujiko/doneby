// Puts the settings of the look on the page: theme, accent, light or dark, motion.
import { THEMES } from '../../core/content'
import { LOOKS, accentInk, effectiveLook } from '../../core/looks'
import { S } from '../../core/state'
import { $ } from '../../core/util'
import { isAccentUnlocked } from '../../core/xp'
import { paintAccountFace } from '../account/account'
import { currentXP, isUnlockAll } from '../xp/xp'
import { applyLang } from './lang'
import { syncSettingsUnreadDot } from './whatsNew'
import { isBlack, paintBackdrop } from '../themes/backdrop'
import { syncSides } from '../spine/dom'

// the phone went from day to night, or back, while the app is open
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme())

export let RETRO = false
export function applyTheme() {
  if (!S.set.motion || S.set.motion === 'full' || S.set.motion === 'retro') S.set.motion = 'smooth'
  S.RM = S.set.motion === 'reduced'
  RETRO = false
  document.documentElement.classList.toggle('calm', S.RM)
  document.documentElement.classList.remove('retro')
  const xp = currentXP()
  const unlockAll = isUnlockAll()
  const picked = THEMES.find(x => x[0] === S.set.theme)
  const t = picked && isAccentUnlocked(picked[0], xp.level, unlockAll) ? picked : THEMES[0],
    root = document.documentElement,
    r = root.style
  // the person's own accent colours done/by; the other themes bring theirs (themes/looks.css)
  r.setProperty('--own-acc', t[1])
  r.setProperty('--own-on', t[2])
  const look = effectiveLook(S.set.look, xp.level, unlockAll)
  root.dataset.look = look.id
  // the accent as text: a little lighter or darker where the plain one is hard to read on this background
  const own = LOOKS[0]
  r.setProperty('--own-ink', 'light-dark(' + own.bg.map(b => accentInk(t[1], b, 5.4)).join(',') + ')')
  r.setProperty('--own-head', accentInk(t[1], own.head, 5))
  paintBackdrop()
  // true black is a dark look, whatever the time or the system says
  const scheme = isBlack() ? 'dark' : S.set.scheme
  if (scheme === 'light' || scheme === 'dark') {
    root.dataset.theme = scheme
    r.colorScheme = scheme
  } else {
    delete root.dataset.theme
    r.colorScheme = ''
  }
  // the first frame of the next start, before anything has loaded (index.html)
  const first = JSON.stringify([
    look.bg[0],
    isBlack() ? '#000000' : look.bg[1],
    scheme === 'system' ? '' : scheme,
  ])
  try {
    if (localStorage.getItem('doneby.start') !== first) localStorage.setItem('doneby.start', first)
  } catch {}
  // the phone's own status bar takes the colour of the top bar
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(m => {
    m.content = getComputedStyle(document.querySelector('.top')!).backgroundColor
    m.removeAttribute('media')
  })
  // Rarity frames & tiers are baked into doneby (no longer gated on a toggle)
  root.classList.add('rarityOn')
  syncSides()
  applyLang()
  paintAccountFace()
  syncSettingsUnreadDot()
  window.dispatchEvent(new Event('themechange'))
}
