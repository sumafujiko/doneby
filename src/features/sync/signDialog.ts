// Signing in and out, each a small sheet that says what happens to the data on this device and stays until it is done.
// What really moves is in sync.ts and aside.ts.
import { esc, $ } from '../../core/util'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet, sheet } from '../sheets/sheet'
import { showNote } from '../spine/rowfx'
import {
  hasOwnData,
  leaveDevice,
  onSyncChange,
  signInSync,
  signOutSync,
  syncInfo,
  syncLast,
  warmSignIn,
} from './sync'

interface Say {
  title: string
  text: string
  /** what went wrong, said first */
  bad?: string
  /** something is going on: a moving line instead of the first button */
  busy?: string
  buttons?: [label: string, run: () => void, main?: boolean][]
}
let shown = 0
/** Draws one state of the sheet. The returned check says whether it is still this sheet that is open. */
function say({ title, text, bad, busy, buttons = [] }: Say, again = false) {
  const me = again ? shown : ++shown
  box.classList.remove('obBox', 'iWide')
  box.innerHTML =
    '<h4>' +
    esc(title) +
    '</h4><div class="sgBox" aria-live="polite">' +
    (bad ? '<p class="sgBad">' + esc(bad) + '</p>' : '') +
    (text ? '<p>' + esc(text) + '</p>' : '') +
    (busy ? '<p>' + esc(busy) + '</p><div class="workingLine"><i></i></div>' : '') +
    '</div><div class="fg opts">' +
    buttons
      .map(
        (b, i) =>
          '<button type="button" id="sg' +
          i +
          '"' +
          (b[2] ? ' class="p"' : '') +
          '>' +
          esc(b[0]) +
          '</button>',
      )
      .join('') +
    '</div>'
  openSheet()
  buttons.forEach((b, i) => ($('sg' + i).onclick = b[1]))
  return () =>
    me === shown && !sheet.hidden && !sheet.classList.contains('out') && !!box.querySelector('.sgBox')
}

export function openSignIn() {
  warmSignIn()
  const title = tx('Sign in'),
    text = hasOwnData()
      ? tx('Your phone and PC stay the same. What is on this device joins your account. Only you can see it.')
      : tx('Your phone and PC stay the same. Only you can see your days.')
  const start = () => {
    const here = say({
      title,
      text: '',
      busy: tx('Waiting for Google…'),
      buttons: [[tx('Cancel'), closeSheet]],
    })
    const off = onSyncChange(() => {
      if (!here()) return
      if (syncInfo().phase === 'syncing')
        say(
          {
            title,
            text: '',
            busy: tx('Bringing your days…'),
            buttons: [[tx('Go on meanwhile'), closeSheet]],
          },
          true,
        )
    })
    void signInSync().finally(() => {
      off()
      const { user, message, phase } = syncInfo()
      if (!here()) return
      if (user && phase !== 'error') {
        closeSheet()
        return showNote(tx('Signed in'))
      }
      say({
        title,
        text: '',
        bad: message || tx('That did not work.'),
        buttons: user
          ? [[tx('Close'), closeSheet, true]]
          : [
              [tx('Try again'), start, true],
              [tx('Cancel'), closeSheet],
            ],
      })
    })
  }
  say({
    title,
    text,
    buttons: [
      [tx('Sign in with Google'), start, true],
      [tx('Not now'), closeSheet],
    ],
  })
}

export function openSignOut() {
  const title = tx('Sign out'),
    stay: [string, () => void] = [tx('Stay signed in'), closeSheet]
  const leave = async () => {
    say({ title, text: '', busy: tx('Signing out…') })
    if (await leaveDevice()) return
    // this browser has no room to put it away
    say({
      title,
      text: '',
      bad: tx('This browser can’t put your days away. If you sign out now, they stay visible here.'),
      buttons: [
        [tx('Stay signed in'), closeSheet, true],
        [tx('Sign out and leave them here'), () => void signOutSync().then(closeSheet)],
      ],
    })
  }
  const start = async () => {
    const here = say({ title, text: '', busy: tx('Saving the last changes…'), buttons: [stay] })
    const ok = await syncLast()
    if (!here()) return
    if (ok) return leave()
    say({
      title,
      bad: [tx('Not everything is in your account yet.'), syncInfo().message].filter(Boolean).join(' '),
      text: tx(
        'If you sign out now, the rest waits in this browser and is sent when you sign in here again.',
      ),
      buttons: [
        [tx('Try again'), () => void start(), true],
        [tx('Sign out anyway'), () => void leave()],
        stay,
      ],
    })
  }
  say({
    title,
    text: tx(
      'done/by starts empty on this device. Your days stay in your account, with a copy in this browser, and come back when you sign in again.',
    ),
    buttons: [[tx('Sign out'), () => void start(), true], stay],
  })
}
