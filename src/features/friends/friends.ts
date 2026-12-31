// Settings → Account: my username, my friends, the privacy page, and deleting my account.
import { avatarById, avatarSVG } from '../../core/avatars'
import { cleanName, nameProblem, otherName, otherOf, pairId, sortLinks, type Link } from '../../core/friends'
import { lookById } from '../../core/looks'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { infoIcon } from '../infoTip'
import { exportAll } from '../io/io'
import { curLang, tx } from '../settings/lang'
import { tile } from '../sheets/tile'
import { showNote } from '../spine/rowfx'
import { describeFirebaseError } from '../sync/firebase'
import { cloudUid, onSyncChange, syncWords } from '../sync/sync'
import { trophyLine } from '../trophies/trophies'
import { paintLooks } from '../themes/plate'
import { GONE_NOTE, deleteAccount } from './deleteAccount'
import {
  accept,
  ask,
  block,
  claim,
  end,
  initSocial,
  loadSocial,
  myName,
  requests,
  social,
  unblock,
} from './social'

/** What is open or half typed: kept here, because the page is drawn again whenever syncing says something. */
const ui = {
  editName: false,
  typed: '',
  nameSays: '',
  busy: '',
  add: '',
  addSays: '',
  /** it went well: said quietly, not as a problem */
  addOk: false,
  /** the person whose Remove and Block are open, and which of the two was tapped once */
  open: '',
  sure: '',
  showBlocked: false,
  deleting: false,
  word: '',
  deleteSays: '',
}
let host: HTMLElement | null = null
/** when the cloud was last asked for this page */
let asked = 0

const head = (name: string, tip = '') =>
  '<div class="lab">' + esc(name) + (tip ? infoIcon(tip) : '') + '</div>'
const says = (text: string) => (text ? '<p class="frSays" role="alert">' + esc(text) + '</p>' : '')
const off = (when: boolean) => (when ? ' disabled' : '')

function nameHTML() {
  const name = myName(),
    tip = tx(
      'Friends find you by it. It has nothing to do with your Google name, which nobody else ever sees.',
    )
  let body: string
  if (name && !ui.editName)
    body =
      '<div class="frMe"><b>@' +
      esc(name) +
      '</b><button type="button" class="frBtn" data-fr="edit">' +
      esc(tx('Change')) +
      '</button></div>'
  else if (social.state !== 'ready')
    body =
      '<p class="frHint">' +
      esc(
        social.state === 'closed'
          ? tx('Usernames and friends aren’t switched on in the cloud yet.')
          : social.state === 'offline'
            ? tx('You need to be online for this.')
            : tx('One moment…'),
      ) +
      '</p>'
  else
    body =
      '<form class="frForm" data-form="name"><span class="frAt" aria-hidden="true">@</span><input class="tin" id="frName" maxlength="24" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="' +
      esc(tx('Username')) +
      '" placeholder="' +
      esc(tx('your_name')) +
      '" value="' +
      esc(ui.typed) +
      '"><button type="submit" class="frBtn p"' +
      off(!ui.typed || ui.busy === 'name') +
      '>' +
      esc(tx('Take it')) +
      '</button>' +
      (name
        ? '<button type="button" class="frBtn" data-fr="noedit">' + esc(tx('Cancel')) + '</button>'
        : '') +
      '</form>' +
      (ui.nameSays
        ? says(ui.nameSays)
        : '<p class="frHint">' + esc(tx('3 to 20 characters: a to z, digits and _')) + '</p>')
  return '<section class="setGrp">' + head(tx('Username'), tip) + body + '</section>'
}

/** One of my friends: their icon, username, level, in the colours of their theme. */
function friendHTML(l: Link) {
  const uid = otherOf(l, social.uid),
    c = social.cards.get(uid),
    name = c?.name || otherName(l, social.uid),
    id = pairId(l.from, l.to),
    look = lookById(c?.theme)?.id || 'doneby'
  return (
    '<li><div class="plate lookHead frCard" data-look="' +
    look +
    '"><canvas data-art="banner" aria-hidden="true"></canvas><span class="plFace">' +
    (c && avatarById(c.icon) ? avatarSVG(c.icon) : '<b>' + esc(name.slice(0, 1).toUpperCase()) + '</b>') +
    '</span><span class="plWho"><b>@' +
    esc(name) +
    '</b>' +
    (c ? trophyLine(c) : '') +
    '</span><span class="plLv"><b>LV ' +
    (c?.level ?? '–') +
    '</b></span><button type="button" class="frMore" data-fr="open" data-id="' +
    id +
    '" aria-expanded="' +
    (ui.open === id) +
    '" aria-label="' +
    esc(tx('Remove or block {name}', { name: '@' + name })) +
    '"><i></i><i></i><i></i></button></div>' +
    (ui.open === id ? endsHTML(id) : '') +
    '</li>'
  )
}
/** Remove and Block, each asking once more. */
const endsHTML = (id: string) =>
  '<div class="frActs">' +
  (['end', 'block'] as const)
    .map(
      k =>
        '<button type="button" class="frBtn' +
        (ui.sure === k ? ' p' : '') +
        '" data-fr="' +
        k +
        '" data-id="' +
        id +
        '"' +
        off(!!ui.busy) +
        '>' +
        esc(
          k === 'end'
            ? ui.sure === k
              ? tx('Tap again to remove')
              : tx('Remove')
            : ui.sure === k
              ? tx('Tap again to block')
              : tx('Block'),
        ) +
        '</button>',
    )
    .join('') +
  '<p class="frHint">' +
  esc(tx('They aren’t told. A blocked person can’t ask you again.')) +
  '</p></div>'
/** Somebody who asks me, or whom I asked. */
function askHTML(l: Link, mine: boolean) {
  const id = pairId(l.from, l.to),
    name = otherName(l, social.uid),
    btn = (k: string, text: string, cls = '') =>
      '<button type="button" class="frBtn ' +
      cls +
      '" data-fr="' +
      k +
      '" data-id="' +
      id +
      '"' +
      off(!!ui.busy) +
      '>' +
      esc(text) +
      '</button>'
  return (
    '<li class="frAsk"><span><b>@' +
    esc(name) +
    '</b><small>' +
    esc(mine ? tx('asked, no answer yet') : tx('wants to be friends')) +
    '</small></span><span class="frActs">' +
    (mine
      ? btn('undo', tx('Withdraw'))
      : btn('yes', tx('Accept'), 'p') +
        btn('undo', tx('Decline')) +
        btn('block', ui.sure === 'block' && ui.open === id ? tx('Tap again to block') : tx('Block'))) +
    '</span></li>'
  )
}
function friendsHTML() {
  if (social.state !== 'ready') return ''
  const s = sortLinks(social.links, social.uid),
    tip = tx(
      'Friends see your username, icon, theme, level and trophies. Never your tasks, notes, times or history.',
    )
  if (!social.card)
    return (
      '<section class="setGrp">' +
      head(tx('Friends'), tip) +
      '<p class="frHint">' +
      esc(tx('Pick a username first. Then you can add friends.')) +
      '</p></section>'
    )
  return (
    '<section class="setGrp">' +
    head(tx('Friends'), tip) +
    '<form class="frForm" data-form="add"><span class="frAt" aria-hidden="true">@</span><input class="tin" id="frAdd" maxlength="24" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="' +
    esc(tx('A friend’s exact username')) +
    '" placeholder="' +
    esc(tx('exact username')) +
    '" value="' +
    esc(ui.add) +
    '"><button type="submit" class="frBtn p"' +
    off(!ui.add.trim() || !!ui.busy) +
    '>' +
    esc(tx('Ask')) +
    '</button></form>' +
    (ui.addSays
      ? ui.addOk
        ? '<p class="frHint" role="status">' + esc(ui.addSays) + '</p>'
        : says(ui.addSays)
      : '') +
    (s.asking.length + s.asked.length + s.friends.length
      ? '<ul class="frList">' +
        s.asking.map(l => askHTML(l, false)).join('') +
        s.friends.map(friendHTML).join('') +
        s.asked.map(l => askHTML(l, true)).join('') +
        '</ul>'
      : '<p class="frHint">' + esc(tx('Nobody yet. Ask a friend for their username.')) + '</p>') +
    (social.blocked.length
      ? '<button type="button" class="frQuiet" data-fr="blocked" aria-expanded="' +
        ui.showBlocked +
        '">' +
        esc(tx('Blocked ({n})', { n: social.blocked.length })) +
        '</button>' +
        (ui.showBlocked
          ? '<ul class="frList">' +
            social.blocked
              .map(
                ([uid, name]) =>
                  '<li class="frAsk"><span><b>@' +
                  esc(name) +
                  '</b></span><span class="frActs"><button type="button" class="frBtn" data-fr="unblock" data-id="' +
                  esc(uid) +
                  '"' +
                  off(!!ui.busy) +
                  '>' +
                  esc(tx('Unblock')) +
                  '</button></span></li>',
              )
              .join('') +
            '</ul>'
          : '')
      : '') +
    '</section>'
  )
}

const privacyPage = () => './privacy.html#' + curLang()
const wordOk = () => {
  const v = ui.word.trim().toLowerCase()
  return v === tx('DELETE').toLowerCase() || v === 'delete'
}
function privacyHTML() {
  return (
    '<section class="setGrp">' +
    head(tx('Privacy')) +
    '<a class="tlBtn frLink" href="' +
    privacyPage() +
    '" target="_blank" rel="noopener">' +
    tile('', 'text', tx('Privacy page'), tx('what doneby keeps, where, and who sees it'))
      .replace(/^<button[^>]*>/, '')
      .replace(/<\/button>$/, '') +
    '</a>' +
    (!cloudUid()
      ? ''
      : ui.deleting
        ? '<div class="mdAsk" role="alertdialog" aria-label="' +
          esc(tx('Delete my account and data')) +
          '"><p>' +
          esc(
            tx(
              'This deletes your account, your username, your friends and every day, plan and setting, in the cloud and on this device. It can’t be undone.',
            ),
          ) +
          '</p><p class="mdWhere">' +
          esc(
            tx(
              'Another device of yours keeps its own copy until you erase it there (My data, Everything). Google asks you to sign in once more.',
            ),
          ) +
          '</p><div class="mdBtns"><button type="button" data-fr="backup">' +
          esc(tx('Download a backup first')) +
          '</button></div><label class="mdConf">' +
          esc(tx('Type {word} to confirm', { word: tx('DELETE') })) +
          '<input class="tin" id="frWord" autocomplete="off" spellcheck="false" placeholder="' +
          esc(tx('DELETE')) +
          '" value="' +
          esc(ui.word) +
          '"></label>' +
          says(ui.deleteSays) +
          '<div class="mdBtns"><button type="button" class="mdDel" data-fr="delete"' +
          off(!wordOk() || ui.busy === 'delete') +
          '>' +
          esc(ui.busy === 'delete' ? tx('Deleting…') : tx('Delete my account and data')) +
          '</button><button type="button" data-fr="nodelete"' +
          off(ui.busy === 'delete') +
          '>' +
          esc(tx('Cancel')) +
          '</button></div></div>'
        : tile('', 'bin', tx('Delete my account and data'), '', '', ' data-fr="askdelete"')) +
    '</section>'
  )
}

function draw() {
  if (!host?.isConnected) return
  const at = document.activeElement as HTMLInputElement | null,
    id = at && host.contains(at) ? at.id : '',
    caret = id && 'selectionStart' in at! ? at.selectionStart : null
  host.innerHTML = (cloudUid() ? nameHTML() + friendsHTML() : '') + privacyHTML()
  const el = host
  requestAnimationFrame(() => paintLooks(el))
  if (id) focus(id, caret)
}
function focus(id: string, caret: number | null = null) {
  const x = host?.querySelector<HTMLInputElement>('#' + id)
  x?.focus({ preventScroll: true })
  if (caret !== null) x?.setSelectionRange?.(caret, caret)
}
const why = (e: unknown) => syncWords(describeFirebaseError(e).message)

async function takeIt() {
  const name = cleanName(ui.typed),
    problem = nameProblem(name)
  if (name === myName()) {
    ui.editName = false
    return draw()
  }
  if (problem) {
    ui.nameSays = tx(problem)
    return draw()
  }
  ui.busy = 'name'
  ui.nameSays = ''
  draw()
  try {
    if (await claim(name)) Object.assign(ui, { editName: false, typed: '' })
    else ui.nameSays = tx('This name is taken.')
  } catch (e) {
    ui.nameSays = why(e)
  }
  ui.busy = ''
  draw()
}
/** Do one thing with somebody; what goes wrong is said under the field. */
async function act(what: () => Promise<unknown>) {
  if (ui.busy) return
  Object.assign(ui, { busy: 'act', addSays: '', addOk: false })
  draw()
  try {
    await what()
    Object.assign(ui, { open: '', sure: '' })
  } catch (e) {
    ui.addSays = why(e)
  }
  ui.busy = ''
  draw()
}
const askThem = () =>
  act(async () => {
    const name = cleanName(ui.add),
      wrong = nameProblem(name) ? 'Nobody has this username. It has to be exact.' : await ask(name)
    ui.addOk = !wrong
    ui.addSays = wrong ? tx(wrong) : ''
    if (!wrong) ui.add = ''
  })
async function doDelete() {
  if (!wordOk() || ui.busy) return
  ui.deleteSays = ''
  try {
    await deleteAccount(() => {
      ui.busy = 'delete'
      draw()
    })
    return
  } catch (e) {
    ui.deleteSays = (ui.busy ? tx('Not everything could be deleted yet. Try again.') + ' ' : '') + why(e)
  }
  ui.busy = ''
  draw()
}

function onClick(e: Event) {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-fr]')
  const id = b?.dataset.id || '',
    link = social.links.find(l => pairId(l.from, l.to) === id)
  switch (b?.dataset.fr) {
    case 'open':
      Object.assign(ui, { open: ui.open === id ? '' : id, sure: '' })
      return draw()
    case 'yes':
      return void (link && act(() => accept(link)))
    case 'undo':
      return void (link && act(() => end(link)))
    case 'end':
    case 'block': {
      const k = b!.dataset.fr as 'end' | 'block'
      if (!link) return
      if (ui.sure === k && ui.open === id) return void act(() => (k === 'end' ? end(link) : block(link)))
      Object.assign(ui, { open: id, sure: k })
      return draw()
    }
    case 'blocked':
      ui.showBlocked = !ui.showBlocked
      return draw()
    case 'unblock':
      return void act(() => unblock(id))
    case 'edit':
      Object.assign(ui, { editName: true, typed: myName(), nameSays: '' })
      draw()
      return focus('frName')
    case 'noedit':
      Object.assign(ui, { editName: false, typed: '', nameSays: '' })
      return draw()
    case 'askdelete':
      Object.assign(ui, { deleting: true, word: '', deleteSays: '' })
      draw()
      return focus('frWord')
    case 'nodelete':
      ui.deleting = false
      return draw()
    case 'backup':
      return void exportAll().then(ok => {
        if (ok) b.innerHTML = esc(tx('Saved')) + ' ' + PX_CHECK
      })
    case 'delete':
      return void doDelete()
  }
}
function onInput(e: Event) {
  const x = e.target as HTMLInputElement
  if (x.id === 'frName' || x.id === 'frAdd') {
    ui[x.id === 'frName' ? 'typed' : 'add'] = x.value
    x.form!.querySelector<HTMLButtonElement>('[type=submit]')!.disabled = !x.value.trim()
  }
  if (x.id === 'frWord') {
    ui.word = x.value
    host!.querySelector<HTMLButtonElement>('[data-fr=delete]')!.disabled = !wordOk()
  }
}

/** Where the account page draws all this (settings.ts). */
export const friendsHost = '<div id="friendsHost"></div>'
export function mountFriends(root: HTMLElement) {
  const fresh = root.querySelector<HTMLElement>('#friendsHost')
  if (!fresh) return
  const had = document.activeElement?.id || ''
  host = fresh
  host.onclick = onClick
  host.oninput = onInput
  host.onsubmit = e => {
    e.preventDefault()
    void ((e.target as HTMLElement).dataset.form === 'add' ? askThem() : takeIt())
  }
  draw()
  if (['frName', 'frAdd', 'frWord'].includes(had)) focus(had)
  // opened again after a while: something may have come in
  if (cloudUid() && Date.now() - asked > 20_000) {
    asked = Date.now()
    void loadSocial()
  }
}
/** For the list of settings: somebody is waiting for an answer. */
export const friendsHint = () => {
  const n = requests()
  return n ? tx(n === 1 ? '1 friend request' : '{n} friend requests', { n }) : ''
}

export function initFriends() {
  initSocial()
  onSyncChange(() => {
    if (!cloudUid())
      Object.assign(ui, { editName: false, typed: '', nameSays: '', deleting: false, add: '', addSays: '' })
  })
  const foot = document.getElementById('footPriv') as HTMLAnchorElement | null
  if (foot) {
    foot.textContent = tx('Privacy').toLowerCase()
    foot.addEventListener('click', () => (foot.href = privacyPage()))
  }
  if (sessionStorage.getItem(GONE_NOTE)) {
    sessionStorage.removeItem(GONE_NOTE)
    showNote(tx('Your account and your data are deleted.'))
  }
}
