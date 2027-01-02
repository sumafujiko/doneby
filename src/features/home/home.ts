// doneby on the home screen: the browser's own prompt where there is one, else a few pictures of what to tap. Asked once,
// after the first finished day (core/tips.ts), and always to be found in Settings.
import { homeWay } from '../../core/home'
import { S } from '../../core/state'
import { saveSet } from '../../core/store'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { box, closeSheet, openSheet } from '../sheets/sheet'
import { showNote } from '../spine/rowfx'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let waiting: InstallPrompt | null = null
/** put there in this visit: the page is still open in the browser */
let done = false

const installed = () =>
  done ||
  matchMedia('(display-mode: standalone)').matches ||
  (navigator as { standalone?: boolean }).standalone === true

const never = () => {
  S.set.asked = { ...S.set.asked, home: S.set.asked?.home || Date.now() }
  saveSet()
}

export function watchHome() {
  addEventListener('beforeinstallprompt', e => {
    // kept for the right moment, instead of the browser's own bar
    e.preventDefault()
    waiting = e as InstallPrompt
  })
  addEventListener('appinstalled', () => {
    done = true
    waiting = null
    never()
    showNote(tx('done/by is on your home screen now.'))
  })
}

export const wayHome = () =>
  homeWay({
    installed: installed(),
    ua: navigator.userAgent,
    touch: navigator.maxTouchPoints > 1,
    prompt: !!waiting,
  })

export function addHome() {
  const way = wayHome()
  if (way === 'prompt') {
    const p = waiting!
    // each prompt can be shown once; the browser sends another one later
    waiting = null
    never()
    return void p.prompt().catch(() => {})
  }
  if (way) guide(way)
}

const px = (d: string) =>
  '<svg viewBox="0 0 16 16" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true"><path d="' +
  d +
  '"/></svg>'
/** the signs as the phone draws them: a square with an arrow up, a square with a plus, three dots */
const SHARE = px('M7 1h2v1h1v1h1v1h1v1h-2V4H9v6H7V4H6v1H4V4h1V3h1V2h1zM2 6h3v1H3v7h10V7h-2V6h3v9H2z'),
  PLUS = px('M2 2h12v12H2zM3 3v10h10V3zM7 5h2v2h2v2H9v2H7V9H5V7h2z'),
  DOTS = px('M7 2h2v2H7zM7 7h2v2H7zM7 12h2v2H7z')

function guide(way: 'iphone' | 'menu') {
  const steps: [string, string, string][] =
    way === 'iphone'
      ? [
          [SHARE, tx('Tap Share'), tx('At the bottom or the top of the screen. Maybe behind •••')],
          [PLUS, tx('Tap Add to Home Screen'), tx('You may have to scroll down a little')],
          ['<b>' + esc(tx('Add')) + '</b>', tx('Tap Add'), tx('Then open done/by from your home screen')],
        ]
      : [
          [DOTS, tx('Open the browser’s menu'), tx('Three dots, at the top or the bottom')],
          [PLUS, tx('Tap Add to Home screen'), tx('Some browsers call it Install')],
        ]
  box.innerHTML =
    '<div class="homeUp"><h4>' +
    esc(tx('done/by on your home screen')) +
    '</h4><ol>' +
    steps
      .map(
        ([art, what, where]) =>
          '<li><span class="homeArt">' +
          art +
          '</span><span><b>' +
          esc(what) +
          '</b><small>' +
          esc(where) +
          '</small></span></li>',
      )
      .join('') +
    '</ol><div class="fg opts"><button type="button" class="p" id="homeOk">' +
    esc(tx('Got it')) +
    '</button></div></div>'
  openSheet()
  box.querySelector<HTMLElement>('#homeOk')!.onclick = () => closeSheet()
}
