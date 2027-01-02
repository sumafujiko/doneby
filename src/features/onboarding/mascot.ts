// Original cheeky done/by pixel companion sprite (via fx/sprite.ts) and JRPG/Balatro-inspired
// dialogue presenter with stepped text reveal honoring S.RM.
import { S } from '../../core/state'
import { esc } from '../../core/util'
import { mountSprite, playSprite } from '../../fx/sprite'
import { MASCOT_SPRITES, type MascotMood } from './mascotArt'
import { tx } from '../settings/lang'

export { MASCOT_SPRITES, type MascotMood }

/** Mount the pixel mascot sprite into `el`; stays static on resting frame when S.RM is true. */
export function mountMascot(el: Element, mood: MascotMood = 'rest', autoPlay = true) {
  const sprite = S.RM ? MASCOT_SPRITES.rest : MASCOT_SPRITES[mood]
  mountSprite(el, sprite)
  if (autoPlay && !S.RM && mood !== 'rest') {
    playSprite(el, sprite)
  }
}

export interface MascotDialogueOptions {
  speaker?: string
  badge?: string
  mood?: MascotMood
  text: string
  /**
   * Where the guide sits relative to what it talks about: 'side' (a column beside a panel: portrait above a speech
   * bubble pointing at the panel), 'corner' (a small portrait + one-line bubble), or 'top' (the classic wide box).
   */
  placement?: 'side' | 'corner' | 'top'
}

export interface MascotDialogueHandle {
  setMood(mood: MascotMood, play?: boolean): void
  say(text: string, mood?: MascotMood): void
  finishReveal(): void
  dispose(): void
}

/**
 * Mount a JRPG/Balatro-inspired square-pixel dialogue box with animated mascot portrait
 * and stepped text reveal (instant full text when S.RM is true; click to complete reveal).
 */
export function mountMascotDialogue(host: HTMLElement, opts: MascotDialogueOptions): MascotDialogueHandle {
  const speaker = opts.speaker ?? tx('done/by // guide')
  let curMood: MascotMood = opts.mood ?? 'talk'
  let fullText = opts.text
  let revealTimer = 0
  let talkLoop = 0
  let disposed = false

  host.innerHTML =
    '<div class="ob-dlg ob-dlg--' +
    (opts.placement ?? 'top') +
    '" role="region" aria-label="' +
    tx('Onboarding guide') +
    '">' +
    '<button type="button" class="ob-port" aria-label="' +
    tx('Poke done/by companion') +
    '">' +
    '<span class="ob-portSpr"></span>' +
    '</button>' +
    '<div class="ob-dtxt">' +
    '<div class="ob-dhead">' +
    '<span class="ob-spk">' +
    esc(speaker) +
    '</span>' +
    (opts.badge ? '<span class="ob-badge">' + esc(opts.badge) + '</span>' : '') +
    '</div>' +
    '<p class="ob-line" aria-live="polite"></p>' +
    '</div>' +
    '</div>'

  const dlgEl = host.querySelector<HTMLElement>('.ob-dlg')!
  const portBtn = host.querySelector<HTMLButtonElement>('.ob-port')!
  const sprEl = host.querySelector<HTMLElement>('.ob-portSpr')!
  const lineEl = host.querySelector<HTMLElement>('.ob-line')!

  const stopTimers = () => {
    if (revealTimer) {
      clearInterval(revealTimer)
      revealTimer = 0
    }
    if (talkLoop) {
      clearInterval(talkLoop)
      talkLoop = 0
    }
  }

  const setMood = (mood: MascotMood, play = true) => {
    curMood = mood
    mountMascot(sprEl, mood, play)
  }

  const finishReveal = () => {
    stopTimers()
    lineEl.textContent = fullText
    dlgEl.classList.remove('typing')
  }

  const say = (text: string, mood?: MascotMood) => {
    if (disposed) return
    stopTimers()
    fullText = text
    if (mood) curMood = mood
    mountMascot(sprEl, curMood, true)
    if (S.RM || !text) {
      lineEl.textContent = text
      dlgEl.classList.remove('typing')
      return
    }
    let idx = 0
    lineEl.textContent = ''
    dlgEl.classList.add('typing')
    if (curMood === 'talk') {
      talkLoop = window.setInterval(() => {
        if (!disposed) playSprite(sprEl, MASCOT_SPRITES.talk)
      }, 620)
    }
    revealTimer = window.setInterval(() => {
      if (disposed) return stopTimers()
      idx = Math.min(fullText.length, idx + 2)
      lineEl.textContent = fullText.slice(0, idx)
      if (idx >= fullText.length) finishReveal()
    }, 22)
  }

  portBtn.onclick = e => {
    e.stopPropagation()
    if (!S.RM) playSprite(sprEl, MASCOT_SPRITES[curMood === 'rest' ? 'cheer' : curMood])
  }

  dlgEl.onclick = () => {
    if (revealTimer) finishReveal()
  }

  say(opts.text, curMood)

  return {
    setMood,
    say,
    finishReveal,
    dispose() {
      disposed = true
      stopTimers()
    },
  }
}
