// Accent theme, light/dark and the motion setting.
import { THEMES } from '../../core/content'
import { S } from '../../core/state'
import { treeStyleId, treeThemeId } from '../../core/themes'
import { $ } from '../../core/util'
import { applyLang } from './lang'

export let RETRO = false
export function applyTheme() {
  if (!S.set.motion || S.set.motion === 'full' || S.set.motion === 'retro') S.set.motion = 'smooth'
  S.RM = S.set.motion === 'reduced'
  RETRO = false
  document.documentElement.classList.toggle('calm', S.RM)
  document.documentElement.classList.remove('retro')
  const t = THEMES.find(x => x[0] === S.set.theme) || THEMES[0],
    root = document.documentElement,
    r = root.style
  r.setProperty('--acc', t[1])
  r.setProperty('--on', t[2])
  if (S.set.scheme === 'light' || S.set.scheme === 'dark') {
    root.dataset.theme = S.set.scheme
    r.colorScheme = S.set.scheme
  } else {
    delete root.dataset.theme
    r.colorScheme = ''
  }
  root.dataset.style = treeStyleId(S.set.treeStyle)
  root.dataset.tree = treeThemeId(S.set.treeTheme)
  root.classList.toggle('rarityOn', !!S.set.rarity)
  const w = S.set.widgets || {}
  $('cofSec').hidden = w.coffee !== true && !(S.day && S.day.coffee && S.day.coffee.length > 0)
  applyLang()
  window.dispatchEvent(new Event('themechange'))
}
