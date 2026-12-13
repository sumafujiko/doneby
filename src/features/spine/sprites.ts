// The wake-up and finish characters (original pixel art, drawn as ASCII in fx/sprite.ts terms). Each rests on one
// frame and plays a short animation when its node is pressed. Palette slots (colours in caps.css):
// k ink · m muted · a accent · y warm yellow · o sun · p pale moon · e page background · s star
import type { Frame, Layer, Sprite } from '../../fx/sprite'

const W = 22,
  H = 16
/** a dashed horizon, like a terminal rule */
const GROUND: Layer = { art: ['m.m.m.m.m.m.m.m.m.m.m.'], y: 15 }
const SUN = (x: number, y: number): Layer => ({
  art: ['..ooo..', '.ooooo.', 'ooooooo', 'ooooooo', 'ooooooo', '.ooooo.', '..ooo..'],
  x,
  y,
  clipY: 15,
})

// ---- wake: a rooster in front of the rising sun; it lifts its head and crows ----
const HEAD: Layer = { art: ['..aa...', '.aaa...', '.kkkk..', '.kekky.', '.kkkkyy', '..kak..'], x: 12, y: 1 }
const CROW: Layer = { art: ['..aa...', '.aaa..y', '.kkkkyy', '.kek...', '.kkkkyy', '..kak..'], x: 12, y: 0 }
const BODY: Layer = {
  art: [
    'a.......kkk.',
    'kk.....kkkk.',
    'kak..kkkkkk.',
    'kkkkkmmmkkk.',
    '.kkkkkmmkkk.',
    '..kkkkkkkk..',
    '...kkkkkk...',
    '....y..y....',
    '...yy.yy....',
  ],
  x: 5,
  y: 6,
}
const RAYS = (y: number): Layer => ({ art: ['o..o..o'], x: 0, y: y - 2 })
/** the crow: a small then a big pixel ">" */
const C1: Layer = { art: ['m.', '.m', 'm.'], x: 19, y: 1 }
const C2: Layer = { art: ['m..', '.m.', '..m', '.m.', 'm..'], x: 19, y: 0 }
const wakeAt = (sunY: number, head: Layer, ...more: Layer[]): Frame => [
  SUN(0, sunY),
  BODY,
  head,
  GROUND,
  ...more,
]

export const WAKE: Sprite = {
  w: W,
  h: H,
  ms: 130,
  frames: [
    wakeAt(11, HEAD),
    wakeAt(10, HEAD),
    wakeAt(9, CROW),
    wakeAt(8, CROW, RAYS(8), C1),
    wakeAt(8, CROW, RAYS(8), C2),
    wakeAt(8, CROW, RAYS(8), C1),
    wakeAt(9, HEAD),
    wakeAt(10, HEAD),
  ],
}

// ---- finish: a sleepy moon in a nightcap, stars, the sun going down; it yawns, the stars blink, a z drifts up ----
const MOON = (yawn: boolean): Layer => ({
  art: [
    '...ppp...',
    '.pppp....',
    '.ppp.....',
    'pkk......',
    'ppp......',
    yawn ? 'pkk......' : 'ppk......',
    yawn ? '.kk......' : '.ppp.....',
    '.pppp....',
    '...ppp...',
  ],
  x: 4,
  y: 3,
})
const CAP: Layer = { art: ['..aaa...', '.aaaaaa.', 'aaaaa..p'], x: 6, y: 0 }
const BIG = (on: boolean): Layer => ({ art: on ? ['.s.', 'sss', '.s.'] : ['...', '.s.', '...'], x: 15, y: 2 })
const DOT = (x: number, y: number, on = true): Layer => ({ art: [on ? 's' : '.'], x, y })
const Z = (x: number, y: number): Layer => ({ art: ['mmm', '.m.', 'mmm'], x, y })
const night = (
  o: { big?: boolean; a?: boolean; b?: boolean; yawn?: boolean; sunY?: number },
  ...more: Layer[]
) => [
  SUN(13, o.sunY ?? 12),
  GROUND,
  BIG(o.big ?? true),
  DOT(1, 1, o.a ?? true),
  DOT(20, 1),
  DOT(19, 7, o.b ?? true),
  DOT(12, 9),
  CAP,
  MOON(!!o.yawn),
  ...more,
]

export const FINISH: Sprite = {
  w: W,
  h: H,
  ms: 150,
  frames: [
    night({}),
    night({ big: false }, Z(9, 7)),
    night({ a: false, yawn: true }, Z(10, 5)),
    night({ b: false, yawn: true, sunY: 13 }, Z(11, 3)),
    night({ big: false, sunY: 13 }),
    night({ sunY: 13 }),
  ],
}
