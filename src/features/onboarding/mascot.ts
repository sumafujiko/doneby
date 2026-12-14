// Original cheeky done/by pixel companion sprite (via fx/sprite.ts) and JRPG/Balatro-inspired
// dialogue presenter with stepped text reveal honoring S.RM.
import { S } from '../../core/state'
import { esc } from '../../core/util'
import { mountSprite, playSprite, type Frame, type Layer, type Sprite } from '../../fx/sprite'

export type MascotMood = 'rest' | 'talk' | 'cheer' | 'shrug'

const W = 24
const H = 18

// Palette slots styled in onboarding.css (.ob-port .p<char>):
// k ink · m muted · a accent · y warm gold · e surface cutout · s confirm green
const GROUND: Layer = { art: ['m.m.m.m.m.m.m.m.m.m.m.m.'], x: 0, y: 17 }

function bodyLayers(opts: {
  y: number
  eyes: 'open' | 'blink' | 'happy' | 'squint'
  mouth: 'smirk' | 'open' | 'wide' | 'flat'
  arms: 'rest' | 'wave' | 'up' | 'shrug'
  slashShift?: number
}): Layer[] {
  const { y, eyes, mouth, arms } = opts
  const sx = 10 + (opts.slashShift ?? 0)
  const antenna: Layer = {
    art: ['...a', '..a.', '.a..', 'a...'],
    x: sx,
    y: y - 4,
  }
  const eyeRows: [string, string] =
    eyes === 'happy'
      ? ['keekeeeekeek', 'kekekeekekek']
      : eyes === 'blink'
        ? ['keeeeeeeeeek', 'keekkeekkeek']
        : eyes === 'squint'
          ? ['keekkeekeeek', 'keekkeekkkek']
          : ['keekkeekkeek', 'keekkeekkeek']
  const mouthRow =
    mouth === 'open'
      ? 'keeeakkaeeek'
      : mouth === 'wide'
        ? 'keeaaaaaaeeK'.toLowerCase()
        : mouth === 'flat'
          ? 'keeemmmmeeek'
          : 'keeeaaaaeeek'
  const chassis: Layer = {
    art: [
      '.kkkkkkkkkk.',
      'keeeeeeeeeek',
      eyeRows[0],
      eyeRows[1],
      'keeeeeeeeeek',
      mouthRow,
      'keeeeeeeeeek',
      '.kkkkkkkkkk.',
      '...kk..kk...',
      '..kkk..kkk..',
    ],
    x: 6,
    y,
  }
  const armLayers: Layer[] =
    arms === 'up'
      ? [
          { art: ['k.', 'kk', '.k'], x: 4, y: y + 1 },
          { art: ['.k', 'kk', 'k.'], x: 18, y: y + 1 },
        ]
      : arms === 'wave'
        ? [
            { art: ['kk', 'k.'], x: 4, y: y + 4 },
            { art: ['.k', 'kk'], x: 18, y: y + 2 },
          ]
        : arms === 'shrug'
          ? [
              { art: ['k..', 'kkk'], x: 3, y: y + 3 },
              { art: ['..k', 'kkk'], x: 18, y: y + 3 },
            ]
          : [
              { art: ['kk', 'k.'], x: 4, y: y + 4 },
              { art: ['kk', '.k'], x: 18, y: y + 4 },
            ]
  return [GROUND, antenna, chassis, ...armLayers]
}

const SPARK_GOLD: Layer = { art: ['.y.', 'y.y', '.y.'], x: 17, y: 1 }
const SPARK_GREEN: Layer = { art: ['.s.', 'sys', '.s.'], x: 18, y: 0 }
const SPARK_LEFT: Layer = { art: ['a.', '.a'], x: 3, y: 2 }
const Q_MARK: Layer = { art: ['aa.', '..a', '.a.', '...', '.a.'], x: 19, y: 1 }

const REST_POSE: Frame = bodyLayers({ y: 6, eyes: 'open', mouth: 'smirk', arms: 'rest' })

export const MASCOT_SPRITES: Record<MascotMood, Sprite> = {
  rest: {
    w: W,
    h: H,
    ms: 150,
    frames: [
      REST_POSE,
      bodyLayers({ y: 6, eyes: 'blink', mouth: 'smirk', arms: 'rest' }),
      [...REST_POSE, SPARK_GOLD],
      REST_POSE,
    ],
  },
  talk: {
    w: W,
    h: H,
    ms: 115,
    frames: [
      REST_POSE,
      bodyLayers({ y: 6, eyes: 'open', mouth: 'open', arms: 'wave' }),
      [...bodyLayers({ y: 5, eyes: 'open', mouth: 'wide', arms: 'wave', slashShift: 1 }), SPARK_GOLD],
      bodyLayers({ y: 6, eyes: 'open', mouth: 'open', arms: 'rest' }),
      bodyLayers({ y: 6, eyes: 'blink', mouth: 'smirk', arms: 'rest' }),
    ],
  },
  cheer: {
    w: W,
    h: H,
    ms: 120,
    frames: [
      REST_POSE,
      [...bodyLayers({ y: 5, eyes: 'happy', mouth: 'wide', arms: 'up' }), SPARK_GOLD, SPARK_LEFT],
      [
        ...bodyLayers({ y: 4, eyes: 'happy', mouth: 'wide', arms: 'up', slashShift: 1 }),
        SPARK_GREEN,
        SPARK_LEFT,
      ],
      [...bodyLayers({ y: 5, eyes: 'happy', mouth: 'wide', arms: 'up' }), SPARK_GOLD, SPARK_LEFT],
      bodyLayers({ y: 6, eyes: 'open', mouth: 'smirk', arms: 'wave' }),
    ],
  },
  shrug: {
    w: W,
    h: H,
    ms: 150,
    frames: [
      REST_POSE,
      [...bodyLayers({ y: 6, eyes: 'squint', mouth: 'flat', arms: 'shrug' }), Q_MARK],
      [...bodyLayers({ y: 5, eyes: 'squint', mouth: 'flat', arms: 'shrug' }), Q_MARK],
      [...bodyLayers({ y: 6, eyes: 'squint', mouth: 'flat', arms: 'shrug' }), Q_MARK],
    ],
  },
}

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
  const speaker = opts.speaker ?? 'done/by // guide'
  let curMood: MascotMood = opts.mood ?? 'talk'
  let fullText = opts.text
  let revealTimer = 0
  let talkLoop = 0
  let disposed = false

  host.innerHTML =
    '<div class="ob-dlg" role="region" aria-label="Onboarding guide">' +
    '<button type="button" class="ob-port" aria-label="Poke doneby companion">' +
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
