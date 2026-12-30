// "Begin your day" centerpiece for returning signed-in users who have history and no plan today.
// First-time users keep the tutorial; returning users get two direct choices with zero walls of text.
import { eventsNow } from '../../core/events'
import { LIVE_DATE, liveDay } from '../../core/plan'
import { S } from '../../core/state'
import { listDays } from '../../core/store'
import { parseLocalDate } from '../../core/time'
import { $, esc } from '../../core/util'
import { PX_CHECK } from '../../fx/icons'
import { pastePlan, promptText, readClip } from '../io/io'
import { shortDay, tx } from '../settings/lang'
import { setMode } from '../spine/mode'
import { inAccount } from '../sync/sync'

let aiStep = false
let promptSent = false

/** True when this device holds at least one past day with recorded tasks or events. */
export function hasPastHistory(): boolean {
  if (
    listDays().some(
      d => d.date < LIVE_DATE && (!!d.startedAt || d.items.some(i => !i.draft && i.status !== 'dropped')),
    )
  ) {
    return true
  }
  return eventsNow().some(e => e.date < LIVE_DATE)
}

/** True when today has no scheduled tasks and has not been started yet. */
export function todayIsEmpty(): boolean {
  const d = liveDay()
  return !d.startedAt && !d.items.some(i => !i.draft && i.status !== 'dropped')
}

/** True when Play should show the clean "Begin your day" two-choice prompt. */
export function shouldShowBeginDay(): boolean {
  return inAccount() && hasPastHistory() && todayIsEmpty() && !S.preview && !S.onboardingReplay && !S.drafting
}

/** Render-cache key suffix so toggling between the two choices and Paste reply always repaints. */
export function beginDayStateKey(): string {
  if (!shouldShowBeginDay()) return '0'
  return aiStep ? (promptSent ? '1:ai1' : '1:ai0') : '1:pick'
}

export function resetBeginDayStep() {
  aiStep = false
  promptSent = false
}

const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const isCoarsePointer = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

async function sharePrompt(text: string): Promise<boolean> {
  if (!canShare()) return false
  try {
    await navigator.share({ title: 'done/by', text })
    return true
  } catch {
    return false
  }
}

/** Render the calm, uncluttered "Begin your day" card right inside Play's #now container. */
export function renderBeginDay(el: HTMLElement, rerender: () => void) {
  const dateStr = shortDay(parseLocalDate(LIVE_DATE))
  if (aiStep) {
    el.innerHTML =
      '<div class="card nowc playEmpty beginDay" role="region" aria-label="' +
      esc(tx('Begin your day')) +
      '">' +
      '<span class="crn"></span>' +
      '<div class="bdHead">' +
      '<div class="kind">&gt; ' +
      esc(promptSent ? tx('Prompt copied') + ' ' + PX_CHECK : dateStr) +
      '</div>' +
      '<h2>' +
      esc(tx('Begin your day')) +
      '</h2>' +
      '</div>' +
      '<div class="bdChoices">' +
      '<button type="button" class="p bdMain" id="bdPaste">' +
      esc(tx('Paste reply')) +
      '</button>' +
      '<div class="bdSubRow">' +
      (canShare()
        ? '<button type="button" class="bdQuiet" id="bdShare">' + esc(tx('Share to AI')) + '</button>'
        : '') +
      '<button type="button" class="bdQuiet" id="bdCopy">' +
      esc(tx('Copy again')) +
      '</button>' +
      '<button type="button" class="bdQuiet" id="bdBack">‹ ' +
      esc(tx('Back')) +
      '</button>' +
      '</div>' +
      '</div>' +
      '</div>'

    $('bdPaste').onclick = () => {
      const clip = readClip()
      void pastePlan(clip)
    }
    const shareBtn = document.getElementById('bdShare')
    if (shareBtn) {
      shareBtn.onclick = () => {
        void sharePrompt(promptText())
      }
    }
    $('bdCopy').onclick = async () => {
      const ok = await copyText(promptText())
      if (ok) {
        promptSent = true
        rerender()
      }
    }
    $('bdBack').onclick = () => {
      aiStep = false
      rerender()
    }
    return
  }

  el.innerHTML =
    '<div class="card nowc playEmpty beginDay" role="region" aria-label="' +
    esc(tx('Begin your day')) +
    '">' +
    '<div class="bdHead">' +
    '<div class="bdWord" aria-hidden="true">done<span class="sl">/</span>by</div>' +
    '<div class="kind">' +
    esc(dateStr) +
    '</div>' +
    '<h2>' +
    esc(tx('Begin your day')) +
    '</h2>' +
    '</div>' +
    '<div class="bdChoices">' +
    '<button type="button" class="p bdMain" id="bdAI">✦ ' +
    esc(tx('Plan with AI')) +
    '</button>' +
    '<button type="button" class="bdAlt" id="bdEdit">' +
    esc(tx('Edit it myself')) +
    '</button>' +
    '</div>' +
    '</div>'

  $('bdAI').onclick = async () => {
    const prompt = promptText()
    const copied = await copyText(prompt)
    promptSent = copied
    aiStep = true
    rerender()
    // On phones with Web Share API, open the share sheet directly so the user can pick Claude in one tap.
    if (canShare() && isCoarsePointer()) {
      void sharePrompt(prompt)
    }
  }
  $('bdEdit').onclick = () => {
    aiStep = false
    setMode('edit')
  }
}
