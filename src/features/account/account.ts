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
/** The chosen profile icon, Google photo, or default person icon on the button, plus a quiet state mark only while syncing, offline, or failed. */
export function paintAccountFace() {
  const { user, phase, hasError } = syncInfo()
  const xp = currentXP()
  const avId = effectiveAvatarId(S.set.avatar, xp.level, isUnlockAll())
  const mark =
    hasError || phase === 'error'
      ? 'error'
      : phase === 'offline'
        ? 'offline'
        : phase === 'syncing' || phase === 'signing-in'
          ? 'syncing'
          : ''
  const btn = $('menuBtn')
  if (mark) btn.dataset.sync = mark
  else delete btn.dataset.sync

  const stateNote =
    mark === 'error'
      ? tx('Sync issue')
      : mark === 'offline'
        ? tx('Offline')
        : mark === 'syncing'
          ? tx('Syncing…')
          : ''
  const baseLabel = user ? tx('Your account: {name}', { name: user.label }) : tx('Your account')
  btn.setAttribute('aria-label', stateNote ? baseLabel + ' · ' + stateNote : baseLabel)
  if (stateNote) btn.title = stateNote
  else btn.removeAttribute('title')

  const key = (avId || '') + '|' + (user ? user.label + '|' + (user.photo || '') : '-')
  if (key === shown) return
  shown = key
  const face = $('acctFace')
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
