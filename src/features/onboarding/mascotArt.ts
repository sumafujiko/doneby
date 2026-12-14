// The one done/by mascot: original pixel art as ASCII layers (fx/sprite.ts terms). A round 10 × 10 body on a
// 20 × 18 grid, used by onboarding, the quest dock and anywhere else the guide appears. Type-only imports, so
// node --test can load it (tests/mascot.test.ts).
import type { Frame, Layer, Sprite } from '../../fx/sprite'

export type MascotMood = 'rest' | 'talk' | 'cheer' | 'shrug'

/** Sprite grid: 20 × 18. The body is a round 10 × 10 blob, so the mascot reads round, not wide. */
export const MASCOT_W = 20
export const MASCOT_H = 18
const W = MASCOT_W
const H = MASCOT_H
/** body left edge and width on the grid (tests check every frame keeps this shape) */
export const MASCOT_BODY_X = 5
export const MASCOT_BODY_W = 10

// Palette slots styled in onboarding.css (.ob-port .p<char>):
// k ink · m muted · a accent · y warm gold · e surface cutout · s confirm green
const GROUND: Layer = { art: ['m.'.repeat(W / 2)], x: 0, y: 17 }

function bodyLayers(opts: {
  y: number
  eyes: 'open' | 'blink' | 'happy' | 'squint'
  mouth: 'smirk' | 'open' | 'wide' | 'flat'
  arms: 'rest' | 'wave' | 'up' | 'shrug'
  slashShift?: number
}): Layer[] {
  const { y, eyes, mouth, arms } = opts
  const bx = MASCOT_BODY_X
  const antenna: Layer = {
    art: ['...a', '..a.', '.a..', 'a...'],
    x: bx + 4 + (opts.slashShift ?? 0),
    y: y - 4,
  }
  const eyeRows: [string, string] =
    eyes === 'happy'
      ? ['keekeekeek', 'kekekkekek']
      : eyes === 'blink'
        ? ['keeeeeeeek', 'kekkeekkek']
        : eyes === 'squint'
          ? ['keekeeeeek', 'keekeekkek']
          : ['keekeekeek', 'keekeekeek']
  const mouthRow =
    mouth === 'open'
      ? 'keeakkaeek'
      : mouth === 'wide'
        ? 'keeaaaaeek'
        : mouth === 'flat'
          ? 'keeemmeeek'
          : 'keeeaaeeek'
  // stepped corners on every side: a round pixel body, not a box
  const chassis: Layer = {
    art: [
      '..kkkkkk..',
      '.keeeeeek.',
      eyeRows[0],
      eyeRows[1],
      'keeeeeeeek',
      mouthRow,
      'keeeeeeeek',
      '.keeeeeek.',
      '..kkkkkk..',
      '..kk..kk..',
    ],
    x: bx,
    y,
  }
  const L = bx - 2,
    R = bx + MASCOT_BODY_W
  const armLayers: Layer[] =
    arms === 'up'
      ? [
          { art: ['k.', 'kk', '.k'], x: L, y: y + 1 },
          { art: ['.k', 'kk', 'k.'], x: R, y: y + 1 },
        ]
      : arms === 'wave'
        ? [
            { art: ['kk', 'k.'], x: L, y: y + 4 },
            { art: ['.k', 'kk'], x: R, y: y + 2 },
          ]
        : arms === 'shrug'
          ? [
              { art: ['k..', 'kkk'], x: L - 1, y: y + 3 },
              { art: ['..k', 'kkk'], x: R, y: y + 3 },
            ]
          : [
              { art: ['kk', 'k.'], x: L, y: y + 4 },
              { art: ['kk', '.k'], x: R, y: y + 4 },
            ]
  return [GROUND, antenna, chassis, ...armLayers]
}

const SPARK_GOLD: Layer = { art: ['.y.', 'y.y', '.y.'], x: 15, y: 1 }
const SPARK_GREEN: Layer = { art: ['.s.', 'sys', '.s.'], x: 16, y: 0 }
const SPARK_LEFT: Layer = { art: ['a.', '.a'], x: 2, y: 2 }
const Q_MARK: Layer = { art: ['aa.', '..a', '.a.', '...', '.a.'], x: 16, y: 1 }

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
