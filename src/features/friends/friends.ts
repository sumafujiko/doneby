// Settings → Account: my username, the privacy page, and deleting my account.
import { cleanName, nameProblem } from '../../core/friends'
import { esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { infoIcon } from '../infoTip'
import { exportAll } from '../io/io'
import { curLang, tx } from '../settings/lang'
import { tile } from '../sheets/tile'
import { showNote } from '../spine/rowfx'
import { describeFirebaseError } from '../sync/firebase'
import { cloudUid, onSyncChange, syncWords } from '../sync/sync'
import { GONE_NOTE, deleteAccount } from './deleteAccount'
import { claim, initSocial, loadSocial, myName, social } from './social'

/** What is open or half typed: kept here, because the page is drawn again whenever syncing says something. */
const ui = {
  editName: false,
  typed: '',
  nameSays: '',
  busy: '',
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
  host.innerHTML = (cloudUid() ? nameHTML() : '') + privacyHTML()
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
  switch (b?.dataset.fr) {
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
  if (x.id === 'frName') {
    ui.typed = x.value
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
    void takeIt()
  }
  draw()
  if (had === 'frName' || had === 'frWord') focus(had)
  // opened again after a while: something may have come in
  if (cloudUid() && Date.now() - asked > 20_000) {
    asked = Date.now()
    void loadSocial()
  }
}
export function initFriends() {
  initSocial()
  onSyncChange(() => {
    if (!cloudUid()) Object.assign(ui, { editName: false, typed: '', nameSays: '', deleting: false })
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
