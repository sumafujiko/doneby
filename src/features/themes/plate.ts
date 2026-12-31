// The nameplate (your theme's banner, profile icon, title and level) and the pictures inside theme previews.
import { avatarSVG, effectiveAvatarId } from '../../core/avatars'
import { S } from '../../core/state'
import { esc } from '../../core/util'
import { MAX_LEVEL, effectiveRankTitle } from '../../core/xp'
import { lookAt, sceneOn } from '../../fx/dots'
import { backOf, paintBanner } from '../../fx/lookArt'
import { tx } from '../settings/lang'
import { myName } from '../friends/social'
import { syncInfo } from '../sync/sync'
import { currentXP, isUnlockAll } from '../xp/xp'

/** Your nameplate, in the colours of the theme that is on. `more`: something at its right end. */
export function plateHTML(more = '') {
  const { user } = syncInfo(),
    xp = currentXP(),
    avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll()),
    face = avId
      ? avatarSVG(avId)
      : user?.photo
        ? '<img src="' + esc(user.photo) + '" alt="" referrerpolicy="no-referrer"/>'
        : '<b>' + esc((user?.label || 'D').slice(0, 1).toUpperCase()) + '</b>'
  return (
    '<div class="plate lookHead"><canvas data-art="banner" aria-hidden="true"></canvas><span class="plFace">' +
    face +
    '</span><span class="plWho"><b>' +
    esc(!user ? tx('Not signed in') : myName() ? '@' + myName() : user.label) +
    '</b><small>' +
    esc(tx(effectiveRankTitle(S.set.rankTitle, xp.level, isUnlockAll()))) +
    '</small></span>' +
    more +
    '<span class="plLv"><b>LV ' +
    xp.level +
    '</b><small>' +
    (xp.level >= MAX_LEVEL ? esc(tx('MAX LEVEL')) : xp.xp + ' XP') +
    '</small></span><i class="plBar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' +
    xp.pct +
    '" aria-label="' +
    esc(tx('Level {n}', { n: xp.level })) +
    '"><i style="width:' +
    xp.pct +
    '%"></i></i></div>'
  )
}

/** Draw every banner and background inside `root` that can be seen. */
export function paintLooks(root: ParentNode) {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-art]').forEach(cv => {
    const W = cv.offsetWidth,
      H = cv.offsetHeight,
      s = W ? sceneOn(cv, W, H, 1) : null
    if (!s) return
    const look = lookAt(cv)
    // a moving one is shown as if it had been going for a while; the sun stands at mid-morning
    s.t = 3
    s.day = 0.35
    if (cv.dataset.art === 'back') return backOf(look, s)()
    const plate = cv.parentElement!.classList.contains('plate'),
      // the picture is quiet under the name, and full from there on
      from = plate ? Math.min(250, W * 0.5) : 34
    paintBanner(look, s, x => Math.min(1, Math.max(plate ? 0.14 : 0.3, (x - from + 40) / 60)))
  })
}
