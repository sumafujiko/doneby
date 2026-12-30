// The account button at the top right: the person's Google photo when signed in, a person icon when not. Its menu leads
// to everything that is about them: settings, their data, and signing in or out.
import { avatarSVG, effectiveAvatarId } from '../../core/avatars'
import { S } from '../../core/state'
import { effectiveRankTitle } from '../../core/xp'
import { $, esc } from '../../core/util'
import { closePopover, popoverBox, isPopoverOpen, togglePopover } from '../sheets/popover'
import { openData } from '../data/data'
import { openSettings } from '../settings/settings'
import { tx } from '../settings/lang'
import { onSyncChange, signInSync, signOutSync, syncInfo, warmSignIn } from '../sync/sync'
import { currentXP, isUnlockAll } from '../xp/xp'

const px = (cells: [x: number, y: number, w: number, h: number][]) =>
  '<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">' +
  cells.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('') +
  '</svg>'
const ICON = {
  person: px([
    [5, 2, 6, 6],
    [2, 10, 12, 4],
    [4, 9, 8, 1],
  ]),
  settings: px([
    [2, 3, 12, 2],
    [2, 7, 12, 2],
    [2, 11, 12, 2],
  ]),
  export: px([
    [7, 2, 2, 7],
    [5, 7, 6, 1],
    [6, 8, 4, 1],
    [2, 12, 12, 2],
  ]),
  data: px([
    [2, 2, 12, 3],
    [2, 7, 12, 3],
    [2, 12, 12, 2],
  ]),
  door: px([
    [2, 2, 6, 2],
    [2, 2, 2, 12],
    [2, 12, 6, 2],
    [6, 7, 7, 2],
    [10, 5, 2, 6],
  ]),
}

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
  face.innerHTML = ICON.person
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

const item = (act: string, icon: string, name: string, what: string) =>
  '<button type="button" class="bmItem" data-act="' +
  act +
  '"><span class="bmIco" aria-hidden="true">' +
  icon +
  '</span><span class="bmTxt"><b>' +
  esc(name) +
  '</b><small>' +
  esc(what) +
  '</small></span></button>'

function menuHTML() {
  const { user, phase, message, status } = syncInfo()
  const xp = currentXP()
  const rTitle = effectiveRankTitle(S.set.rankTitle, xp.level, isUnlockAll())
  return (
    '<div class="bmList">' +
    '<p class="acWho"><b>' +
    (user ? esc(user.label) : 'LV ' + xp.level + ' · ' + esc(tx(rTitle))) +
    '</b><small>' +
    (user ? 'LV ' + xp.level + ' · ' + esc(tx(rTitle)) + ' · ' + esc(status) : xp.xp + ' XP') +
    '</small></p>' +
    item('settings', ICON.settings, tx('Settings'), tx('look, day, plans and activities')) +
    item('export', ICON.export, tx('Export'), tx('save a copy of your data')) +
    item('data', ICON.data, tx('My data'), tx('see it, fix tags, delete things')) +
    (user
      ? item('out', ICON.door, tx('Sign out'), tx('your data stays on this device'))
      : item(
          'in',
          ICON.door,
          tx(phase === 'signing-in' ? 'Signing in…' : 'Sign in with Google'),
          tx('the same days on your phone and PC'),
        )) +
    (message ? '<p class="acMsg" role="status">' + esc(message) + '</p>' : '') +
    '</div>'
  )
}

const ACTS: Record<string, () => void> = {
  settings: () => openSettings($('menuBtn')),
  export: () => openData('export'),
  data: () => openData(),
}

function paintMenu(body: HTMLElement) {
  body.innerHTML = menuHTML()
  body.querySelectorAll<HTMLButtonElement>('.bmItem').forEach(b => {
    b.onclick = () => {
      const act = b.dataset.act!
      // the menu stays open while signing in or out, and shows how it went
      if (act === 'in') return void signInSync()
      if (act === 'out') return void signOutSync()
      closePopover(false)
      ACTS[act]()
    }
  })
}

export function openAccount() {
  const body = togglePopover($('menuBtn'), {
    id: 'account',
    label: tx('Your account'),
    width: 288,
    className: 'brandMenu acctMenu',
  })
  if (!body) return
  // Google's sign-in window only opens straight from a tap, so its code has to be here already
  if (!syncInfo().user) warmSignIn()
  paintMenu(body)
}

export function bindAccount() {
  $('menuBtn').onclick = openAccount
  paintAccountFace()
  onSyncChange(() => {
    paintAccountFace()
    const body = isPopoverOpen('account') ? popoverBox() : null
    if (body) paintMenu(body)
  })
}
