// Entry point for doneby.
import './app'
import './features/sync/sync.css'
import './features/setup/setup.css'
import { initSync } from './features/sync/sync'
import { initFriends } from './features/friends/friends'
import { initTrophies } from './features/trophies/trophies'
import { initSetupHooks } from './features/setup/hook'
import { warmStats } from './features/stats/lazy'
import { warmLetters } from './fx/warm'

initFriends()
initSync()
initTrophies()
initSetupHooks()
warmStats()
warmLetters()

// Offline support for the installed app (built site only). Skipped in dev
// and inside the Claude artifact, which has its own runtime.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !('claude' in window)) {
  // Register as soon as the DOM is ready — never wait for external fonts in window.load
  // (and never miss load if the module ran after it).
  const registerSw = () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {})
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', registerSw, { once: true })
  else registerSw()
}
