// The account button at the top right: the person's chosen profile icon, Google photo, or default person icon.
// Tapping it swishes straight to Settings -> Account & sync (nothing opens as a floating menu or modal underneath).
import { avatarSVG, effectiveAvatarId } from '../../core/avatars'
import { S } from '../../core/state'
import { $ } from '../../core/util'
import { openSettings } from '../settings/settings'
import { tx } from '../settings/lang'
import { onSyncChange, syncInfo, warmSignIn } from '../sync/sync'
import { currentXP, isUnlockAll } from '../xp/xp'

const px = (cells: [x: number, y: number, w: number, h: number][]) =>
  '<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">' +
  cells.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('') +
  '</svg>'
const PERSON_ICON = px([
  [5, 2, 6, 6],
  [2, 10, 12, 4],
  [4, 9, 8, 1],
])

let shown = ''
/** The chosen profile icon, Google photo, or default person icon on the button. */
export function paintAccountFace() {
  const { user } = syncInfo()
  const xp = currentXP()
  const avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll())
  const key = (avId || '') + '|' + (user ? user.label + '|' + (user.photo || '') : '-')
  if (key === shown) return
  shown = key
  const face = $('acctFace')
  $('menuBtn').setAttribute(
    'aria-label',
    user ? tx('Your account: {name}', { name: user.label }) : tx('Your account'),
  )
  if (avId) {
    face.classList.add('avFill')
    face.innerHTML = avatarSVG(avId)
    return
  }
  face.classList.remove('avFill')
  face.innerHTML = PERSON_ICON
  if (!user?.photo) return
  const img = new Image()
  img.alt = ''
  img.referrerPolicy = 'no-referrer'
  // offline, or the photo is gone: the icon stays
  img.onload = () => {
    if (shown !== key) return
    face.classList.add('avFill')
    face.replaceChildren(img)
  }
  img.src = user.photo
}

export function openAccount() {
  if (!syncInfo().user) warmSignIn()
  openSettings(undefined, 'account')
}

export function bindAccount() {
  $('menuBtn').onclick = openAccount
  paintAccountFace()
  onSyncChange(() => {
    paintAccountFace()
  })
}
