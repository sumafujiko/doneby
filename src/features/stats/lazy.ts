// Stats is a large page that is rarely opened first, so it loads on its own: right after the start, once the app has
// nothing else to do, or at once when somebody opens it. The service worker keeps it for use without a connection.
import { workingHTML } from '../../fx/feel'
import { S } from '../../core/state'
import { tx } from '../settings/lang'
import { setScreen } from '../screens/screens'
import { showNote } from '../spine/rowfx'
import type { StatsFocus } from './stats'

type Page = typeof import('./stats')
let page: Page | null = null
let loading: Promise<Page> | null = null

const load = () =>
  (loading ||= import('./stats').then(
    m => (page = m),
    err => {
      loading = null // the next try asks again
      throw err
    },
  ))

/** Fetch it when the app is quiet, so a tap on Stats finds it here. */
export function warmStats() {
  const go = () => void load().catch(() => {})
  if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 })
  else setTimeout(go, 1500)
}
const wanted = () => S.screen === 'stats' && !S.preview

/** Put the stats on the page (features/screens calls this while Stats is the screen). */
export function showStats() {
  if (page) return page.showStats(S.frame)
  if (S.frame) return
  const el = document.getElementById('stats'),
    slow = window.setTimeout(() => {
      if (!el || page || !wanted()) return
      el.hidden = false
      el.innerHTML = workingHTML()
    }, 400)
  load()
    .finally(() => clearTimeout(slow))
    .then(
      m => wanted() && m.showStats(),
      () => wanted() && showNote(tx('Stats didn’t load. Check your connection and tap Stats again.')),
    )
}
export const hideStats = () => page?.hideStats()
/** Open the Stats screen (or History if calendar was asked). */
export function openStats(focus?: StatsFocus) {
  if (page) return page.openStats(focus)
  if (focus === 'calendar') return setScreen('inventory')
  S.focusStats = focus
  setScreen('stats')
}
