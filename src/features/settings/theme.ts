// Accent theme, light/dark, baked-in rarity, progression-gated style/skin, and motion setting.
import { THEMES } from '../../core/content'
import { S } from '../../core/state'
import { treeStyleId, treeThemeId } from '../../core/themes'
import { $ } from '../../core/util'
import { isAccentUnlocked, isStyleUnlocked, isThemeUnlocked } from '../../core/xp'
import { paintAccountFace } from '../account/account'
import { currentXP, isUnlockAll } from '../xp/xp'
import { applyLang } from './lang'
import { isBlack, paintBackdrop } from '../themes/backdrop'
import { syncSides } from '../spine/dom'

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
  r.setProperty('--acc', t[1])
  r.setProperty('--on', t[2])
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
  const savedStyle = treeStyleId(S.set.treeStyle)
  const savedTheme = treeThemeId(S.set.treeTheme)
  root.dataset.style = isStyleUnlocked(savedStyle, xp.level, unlockAll) ? savedStyle : 'default'
  root.dataset.tree = isThemeUnlocked(savedTheme, xp.level, unlockAll) ? savedTheme : 'terminal'
  // Rarity frames & tiers are baked into doneby (no longer gated on a toggle)
  root.classList.add('rarityOn')
  syncSides()
  const w = S.set.widgets || {}
  $('cofSec').hidden = w.coffee !== true && !(S.day && S.day.coffee && S.day.coffee.length > 0)
  applyLang()
  paintAccountFace()
  window.dispatchEvent(new Event('themechange'))
}
