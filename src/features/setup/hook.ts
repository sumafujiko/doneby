// Connects the AI setup guide into the paste/import flow without editing io.ts:
// 1. Displays the skill version on the plan card preview, with a quiet "Update your AI helper" notice when stale.
// 2. Offers openSetup() once after the user's first pasted plan import.
import { readKey, writeKey } from '../../core/backend'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { SETUP_DONE_KEY, SETUP_OFFERED_KEY, openSetup } from './setup'
import { inspectSkillVersion } from './version'

export { inspectSkillVersion, type SkillVersionStatus } from './version'

let hooked = false
let sawPasteImport = false
let waitingToastGone = false

function decoratePlanCard() {
  const out = document.getElementById('iOut')
  const ta = document.getElementById('iT') as HTMLTextAreaElement | null
  if (!out || !ta || !ta.value.trim()) return
  // Only decorate valid parsed plan cards (not error messages)
  if (out.querySelector('.iErr') || !out.querySelector('.iList')) return
  if (out.querySelector('.suCardMeta')) return

  const info = inspectSkillVersion(ta.value)
  const bar = document.createElement('div')
  bar.className = 'suCardMeta' + (info.outdated ? ' stale' : '')
  if (info.outdated) {
    bar.innerHTML =
      '<span>' +
      esc(tx('AI helper v{from} → v{to}', { from: info.found!, to: info.current })) +
      '</span><button type="button" id="suUpd">' +
      esc(tx('Update your AI helper')) +
      '</button>'
  } else if (info.found) {
    bar.innerHTML = '<span>done/by planner v' + esc(info.found) + '</span>'
  } else {
    bar.innerHTML =
      '<span>done/by planner v' +
      esc(info.current) +
      '</span>' +
      (readKey(SETUP_DONE_KEY) !== '1'
        ? '<button type="button" id="suUpd">' + esc(tx('Set up your AI')) + '</button>'
        : '')
  }
  out.appendChild(bar)
  const btn = bar.querySelector<HTMLButtonElement>('#suUpd')
  if (btn) btn.onclick = () => openSetup()
}

function maybeOfferSetupOnce() {
  if (readKey(SETUP_OFFERED_KEY) === '1' || readKey(SETUP_DONE_KEY) === '1') return
  // Never stack on top of an active toast banner; show one at a time.
  if (document.getElementById('snipToast')) return
  writeKey(SETUP_OFFERED_KEY, '1')
  document.getElementById('suOffer')?.remove()

  const el = document.createElement('div')
  el.id = 'suOffer'
  el.className = 'suOffer'
  el.setAttribute('role', 'status')
  el.innerHTML =
    '<span>' +
    esc(tx('Set up your AI once so next time you just say “plan my day”.')) +
    '</span>' +
    '<div class="suOfferBtns"><button type="button" class="p" id="suOfferGo">' +
    esc(tx('Set up your AI')) +
    '</button><button type="button" id="suOfferNo">' +
    esc(tx('Not now')) +
    '</button></div>'
  document.body.appendChild(el)

  el.querySelector<HTMLButtonElement>('#suOfferGo')!.onclick = () => {
    el.remove()
    openSetup()
  }
  el.querySelector<HTMLButtonElement>('#suOfferNo')!.onclick = () => {
    el.remove()
  }
}

export function initSetupHooks(): void {
  if (hooked || typeof document === 'undefined') return
  hooked = true

  // Track when the user confirms a pasted plan import (#iRep or #iApp inside #iActs)
  document.addEventListener(
    'click',
    e => {
      const btn = (e.target as HTMLElement | null)?.closest?.('#iRep, #iApp')
      if (btn && document.getElementById('iT')) {
        sawPasteImport = true
        waitingToastGone = false
      }
    },
    true,
  )

  const observer = new MutationObserver(() => {
    decoratePlanCard()
    const toast = document.getElementById('snipToast')
    if (sawPasteImport && toast) {
      sawPasteImport = false
      waitingToastGone = true
    } else if (waitingToastGone && !toast) {
      waitingToastGone = false
      maybeOfferSetupOnce()
    }
    // If another toast appears while the setup offer is open, dismiss the offer so two banners never stack.
    if (toast && document.getElementById('suOffer')) {
      document.getElementById('suOffer')?.remove()
    }
  })

  observer.observe(document.body, { childList: true, subtree: true })
}
