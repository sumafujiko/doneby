// The phone's back gesture (or back button) closes what is open on top (a sheet, a popover), or goes home to Play
// from another screen, instead of leaving the app. Only where the browser offers CloseWatcher (Chrome on Android); elsewhere nothing changes.
import { S } from '../core/state'
import { setScreen } from './screens/screens'
import { isOverlayOpen } from './spine/dayNav'

type Watcher = EventTarget & { destroy(): void }

let onScreen = () => {}
/** The screen changed: back may mean something else now. */
export const syncBack = () => onScreen()

export function bindBackGesture() {
  const CW = (window as { CloseWatcher?: new () => Watcher }).CloseWatcher
  if (!CW || !matchMedia('(pointer: coarse)').matches) return
  let watcher: Watcher | null = null
  const sync = () => {
    const open = isOverlayOpen() || (S.screen !== 'play' && !!S.set.onboarded)
    if (!open) {
      watcher?.destroy()
      watcher = null
    } else if (!watcher) {
      watcher = new CW()
      watcher.addEventListener('close', () => {
        watcher = null
        if (!isOverlayOpen()) return setScreen('play')
        // everything that opens already closes on Escape
        ;(document.activeElement || document.body).dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
        )
        setTimeout(sync, 400)
      })
    }
  }
  onScreen = sync
  // whatever opens or closes one of them is a tap (closing takes up to 320 ms)
  document.addEventListener('click', () => setTimeout(sync, 400), true)
}
