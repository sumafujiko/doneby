// Going back: closes what is open on top (a sheet, a popover), else goes up one level inside the screen (levels.ts),
// else, on a phone, home to Play instead of leaving the app. Two ways the browser tells us:
//  - CloseWatcher (Chrome on Android): the back button or gesture, for sheets and screens.
//  - The browser's history, everywhere: one entry per level, so Back, a mouse's back button and the iPhone's swipe from
//    the edge go up a level. Escape does the same.
import { S } from '../core/state'
import { depth, goUp } from './levels'
import { setScreen } from './screens/screens'
import { isOverlayOpen } from './spine/dayNav'
import { asElement } from './spine/dom'

type Watcher = EventTarget & { destroy(): void }

let onScreen = () => {}
/** The screen changed: back may mean something else now. */
export const syncBack = () => onScreen()

/** Back inside something open: its own Back button if it has one, else it closes (everything that opens does on Escape). */
function backInOverlay() {
  const b = [...document.querySelectorAll<HTMLElement>('#mdBack, #geBack, #suBack, #gdBack')].find(e =>
    e.checkVisibility(),
  )
  if (b) return b.click()
  ;(document.activeElement || document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  )
}

/** 1 when the user is on a non-home screen (so Back returns to Play before leaving the app). */
const homeDepth = () =>
  !S.preview && S.screen && S.screen !== 'play' && (S.screen !== 'edit' || !!S.set.onboarded) ? 1 : 0
/** The first visit asks one thing per screen: back is the question before. */
const guideDepth = () => Math.max(0, (Number(document.getElementById('guide')?.dataset.step) || 1) - 1)
/** Something lies over the page: back closes that first, and never the app under it. */
const overDepth = () => (isOverlayOpen() ? 1 : 0)
const wantDepth = () => homeDepth() + depth() + guideDepth() + overDepth()

/** Keeps as many history entries as there are levels; going back in the history goes up as many. */
function bindHistory() {
  const n = () => Number(history.state?.up) || 0
  let have = n(),
    /** our own history.go() is on its way: its popstate means nothing */
    going = false
  const sync = () => {
    if (going) return
    const want = wantDepth()
    for (; have < want; have++) history.pushState({ up: have + 1 }, '')
    if (have === want) return
    going = true
    history.go(want - have)
    have = want
  }
  addEventListener('popstate', () => {
    have = n()
    if (going) going = false
    else if (wantDepth() > have) {
      if (isOverlayOpen()) {
        backInOverlay()
        // closing takes a moment; if it only went a step back inside, it stays one level
        return void setTimeout(sync, 400)
      } else {
        while (wantDepth() > have && depth() > 0 && goUp());
        if (wantDepth() > have && homeDepth() > 0) setScreen('play')
      }
    }
    sync()
  })
  // the app decides where the page is after going up
  history.scrollRestoration = 'manual'
  return sync
}

function bindWatcher() {
  const CW = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher
  if (!CW || !matchMedia('(pointer: coarse)').matches) return () => {}
  let watcher: Watcher | null = null
  const sync = () => {
    const open = isOverlayOpen() || wantDepth() > 0
    if (!open) {
      watcher?.destroy()
      watcher = null
    } else if (!watcher) {
      watcher = new CW()
      watcher.addEventListener('close', () => {
        watcher = null
        if (isOverlayOpen()) backInOverlay()
        else if (!goUp()) return setScreen('play')
        syncBack()
        setTimeout(sync, 400)
      })
    }
  }
  return sync
}

export function bindBackGesture() {
  const hist = bindHistory(),
    watch = bindWatcher()
  onScreen = () => {
    hist()
    watch()
  }
  // whatever opens, closes or goes a level down is a tap (closing takes up to 320 ms)
  document.addEventListener(
    'click',
    () => {
      setTimeout(hist)
      setTimeout(() => {
        hist()
        watch()
      }, 400)
    },
    true,
  )
  addEventListener('resize', () => setTimeout(hist, 300))
  // Escape: up one level, unless it was for something open or for the field being typed in
  document.addEventListener(
    'keydown',
    e => {
      if (e.key !== 'Escape' || !e.isTrusted || !depth() || isOverlayOpen()) return
      if (asElement(e.target)?.closest('input, textarea, select, [contenteditable]')) return
      setTimeout(() => goUp() && syncBack())
    },
    true,
  )
}
