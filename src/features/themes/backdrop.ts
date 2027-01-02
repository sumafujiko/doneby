// Colour, one tap away: the mark in the logo steps through the unlocked accents.
import { THEMES } from '../../core/content'
import { effectiveLook } from '../../core/looks'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { $ } from '../../core/util'
import { isAccentUnlocked } from '../../core/xp'
import { tx } from '../settings/lang'
import { SPEED } from '../../fx/move'
import { applyTheme } from '../settings/theme'
import { showNote } from '../spine/rowfx'
import { currentXP, isUnlockAll } from '../xp/xp'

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
