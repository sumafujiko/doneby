// Entry point for doneby.
import './app'
import './features/sync/sync.css'
import './features/setup/setup.css'
import { initSync } from './features/sync/sync'
import { initSetupHooks } from './features/setup/hook'

initSync()
initSetupHooks()

// Offline support for the installed app (built site only). Skipped in dev
// and inside the Claude artifact, which has its own runtime.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !('claude' in window)) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}
