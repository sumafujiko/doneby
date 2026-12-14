// The wake-up and finish characters (original pixel art, drawn as ASCII in fx/sprite.ts terms). Each rests on one
// frame and plays a short animation when its node is pressed. Palette slots (colours in caps.css):
// k ink · m muted · a accent · y warm yellow · o sun · p pale moon · e page background · s star
import type { SpriteSlot } from '../../core/sprites'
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

// ---- 1. rooster (wake, Lv 1 starter): a rooster in front of the rising sun; it lifts its head and crows ----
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

// ---- 2. moon (finish, Lv 1 starter): a sleepy moon in a nightcap, stars, the sun going down ----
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

// ---- 3. beacon (Destiny wake, Lv 2): geometric signal tower pulsing telemetry sunrise beams ----
const BEACON_TOWER = (lamp: string, tip: string): Layer => ({
  art: [
    '...' + tip + '....',
    '..kkkk..',
    '.k' + lamp + lamp + 'k.',
    '.k' + lamp + lamp + 'k.',
    '.kkkkkk.',
    '..kmmk..',
    '..kmmk..',
    '..kaak..',
    '.kmmmmk.',
    '.kmmmmk.',
    '.kmaamk.',
    'kmmmmmmk',
    'kkkkkkkk',
  ],
  x: 7,
  y: 2,
})
const BEACON_BEAM_S: Layer = {
  art: ['..o........o..', '.oo........oo.'],
  x: 4,
  y: 4,
}
const BEACON_BEAM_M: Layer = {
  art: ['..yy..........yy..', 'ooyy..........yyoo', '..oo..........oo..'],
  x: 2,
  y: 3,
}
const BEACON_BEAM_L: Layer = {
  art: ['s..yy............yy..s', 'oooyy............yyooo', '..ooo............ooo..'],
  x: 0,
  y: 3,
}
const BEACON_PULSE_TOP: Layer = { art: ['.s..s.', 's....s'], x: 8, y: 0 }
const BEACON_FADE: Layer = { art: ['m....m..........m....m', '.s..................s.'], x: 0, y: 4 }

export const BEACON: Sprite = {
  w: W,
  h: H,
  ms: 120,
  frames: [
    [GROUND, DOT(2, 2), DOT(19, 3), BEACON_TOWER('oo', 'm')],
    [GROUND, DOT(2, 2), DOT(19, 3), BEACON_BEAM_S, BEACON_TOWER('yy', 'a')],
    [GROUND, BEACON_BEAM_M, BEACON_TOWER('ss', 'a')],
    [GROUND, BEACON_PULSE_TOP, BEACON_BEAM_L, BEACON_TOWER('ss', 'y')],
    [GROUND, BEACON_BEAM_M, BEACON_TOWER('yy', 'a')],
    [GROUND, BEACON_FADE, BEACON_TOWER('oo', 'm')],
    [GROUND, DOT(2, 2), DOT(19, 3), BEACON_TOWER('oo', 'm')],
  ],
}

// ---- 4. satellite (Destiny finish, Lv 2): twin-panel orbital relay sweeping a calm radar scan ----
const SAT_BODY = (y: number, led: string): Layer => ({
  art: [
    'kkkk..kkkk..kkkk',
    'kmmk..kppk..kmmk',
    'kaakmmkp' + led + 'kmmkaak',
    'kkkk..kkkk..kkkk',
    '.......kk.......',
    '.......m........',
  ],
  x: 3,
  y,
})
const SAT_SCAN_1: Layer = { art: ['..p..', '.p.p.'], x: 8, y: 9 }
const SAT_SCAN_2: Layer = { art: ['...p...', '..p.p..', '.s...s.'], x: 7, y: 9 }
const SAT_SCAN_3: Layer = { art: ['....p....', '...p.p...', '..m...m..', '.s..s..s.'], x: 6, y: 9 }
const SAT_SCAN_4: Layer = { art: ['..m...m..', '.m.....m.'], x: 6, y: 11 }
const satStars = (a: boolean, b: boolean): Layer[] => [
  DOT(1, 1, a),
  DOT(20, 1, b),
  DOT(2, 12, b),
  DOT(19, 11, a),
  DOT(1, 7, a),
  DOT(20, 7, b),
]

export const SATELLITE: Sprite = {
  w: W,
  h: H,
  ms: 145,
  frames: [
    [...satStars(true, true), GROUND, SAT_BODY(3, 'a')],
    [...satStars(true, false), GROUND, SAT_SCAN_1, SAT_BODY(3, 'o')],
    [...satStars(false, true), GROUND, SAT_SCAN_2, SAT_BODY(2, 's')],
    [...satStars(true, true), GROUND, SAT_SCAN_3, SAT_BODY(2, 'o')],
    [...satStars(false, true), GROUND, SAT_SCAN_4, SAT_BODY(3, 'a')],
    [...satStars(true, false), GROUND, SAT_BODY(3, 'p')],
  ],
}

// ---- 5. songbird (Organic wake, Lv 3): woodland bird on a leafy twig singing pixel notes ----
const TWIG: Layer = {
  art: ['..aa..........aa..', '.a..a........a..a.', 'mm..mmmmmmmmmm..mm', '....mm......mm....'],
  x: 2,
  y: 12,
}
const BIRD_REST: Layer = {
  art: [
    '.....kkk..',
    '....kkekk.',
    '...kkkkkky',
    'k..kkkaak.',
    'kk.kkppak.',
    '.kkkkppkk.',
    '..kkkkkk..',
    '....y..y..',
  ],
  x: 5,
  y: 5,
}
const BIRD_SING: Layer = {
  art: [
    '.....kkky.',
    '....kkek..',
    '...kkkkkky',
    'k..kkkaak.',
    'kk.kkppak.',
    '.kkkkppkk.',
    '..kkkkkk..',
    '....y..y..',
  ],
  x: 5,
  y: 4,
}
const NOTE_A = (x: number, y: number, c = 'a'): Layer => ({
  art: ['.' + c + c, '.' + c + '.', c + c + '.', c + c + '.'],
  x,
  y,
})
const NOTE_S = (x: number, y: number): Layer => ({
  art: ['.s', 'ss'],
  x,
  y,
})

export const SONGBIRD: Sprite = {
  w: W,
  h: H,
  ms: 130,
  frames: [
    [TWIG, BIRD_REST],
    [TWIG, BIRD_SING],
    [TWIG, BIRD_SING, NOTE_A(15, 5, 'a')],
    [TWIG, BIRD_SING, NOTE_A(16, 3, 'a'), NOTE_S(14, 7)],
    [TWIG, BIRD_REST, NOTE_A(17, 1, 's'), NOTE_A(15, 5, 'a')],
    [TWIG, BIRD_REST, NOTE_S(18, 2), NOTE_A(17, 3, 's')],
    [TWIG, BIRD_REST],
  ],
}

// ---- 6. firefly (Organic finish, Lv 4): pair of glowing fireflies drifting above evening grass ----
const GRASS: Layer = {
  art: ['..k.......m......k..', '.k.m..k..m.k..m.k.m.', 'k.m.k.m.k.m.k.m.k.m.', 'kkkkkkkkkkkkkkkkkkkk'],
  x: 1,
  y: 12,
}
const BUG_DIM = (x: number, y: number): Layer => ({
  art: ['.k.', 'kpk', '.y.'],
  x,
  y,
})
const BUG_GLOW = (x: number, y: number): Layer => ({
  art: ['..p..', '.pkp.', 'pkskp', '.pyp.', '..o..'],
  x,
  y,
})
const BUG_PEAK = (x: number, y: number): Layer => ({
  art: ['..s..', '.pyp.', 'syksy', '.oyo.', '..s..'],
  x,
  y,
})

export const FIREFLY: Sprite = {
  w: W,
  h: H,
  ms: 145,
  frames: [
    [GRASS, DOT(2, 2), DOT(19, 1), BUG_DIM(8, 6), BUG_DIM(15, 8)],
    [GRASS, DOT(2, 2), BUG_GLOW(8, 4), BUG_DIM(15, 8)],
    [GRASS, DOT(19, 1), BUG_PEAK(9, 3), BUG_GLOW(14, 6)],
    [GRASS, DOT(2, 2), BUG_GLOW(8, 3), BUG_PEAK(13, 5)],
    [GRASS, DOT(19, 1), BUG_DIM(7, 4), BUG_GLOW(14, 6)],
    [GRASS, DOT(2, 2), BUG_GLOW(7, 5), BUG_DIM(15, 7)],
    [GRASS, DOT(2, 2), DOT(19, 1), BUG_DIM(8, 6), BUG_DIM(15, 8)],
  ],
}

// ---- 7. gauge (Mechanical wake, Lv 5): industrial pipe pressure dial with needle sweep & steam puff ----
const PIPE_BASE: Layer = {
  art: ['........kk........', 'mmmmmmmmkkmmmmmmmm', 'kmmkmmmmmmmmmmkmmk'],
  x: 2,
  y: 13,
}
const DIAL_SHELL: Layer = {
  art: [
    '....kk....',
    '..kkkkkk..',
    '.kmeeeemk.',
    'kmeeeeeeak',
    'kmeeeeeeak',
    'kmeeeeeeok',
    'kmeeeeeeok',
    '.kmeeeemk.',
    '..kkkkkk..',
  ],
  x: 6,
  y: 4,
}
const NEEDLE_LOW: Layer = { art: ['...k', '..k.', '.k..'], x: 8, y: 8 }
const NEEDLE_MID: Layer = { art: ['k...', '.k..', '..k.'], x: 8, y: 6 }
const NEEDLE_TOP: Layer = { art: ['a', 'a', 'k'], x: 11, y: 6 }
const NEEDLE_HIGH: Layer = { art: ['..a', '.a.', 'k..'], x: 11, y: 6 }
const NEEDLE_RED: Layer = { art: ['..o', '.o.', 'k..'], x: 11, y: 7 }
const STEAM_1: Layer = { art: ['.p.', 'pp.'], x: 10, y: 2 }
const STEAM_2: Layer = { art: ['..pp.', '.p.pp', 'm....'], x: 10, y: 0 }
const STEAM_3: Layer = { art: ['..m.p', '.m...'], x: 12, y: 0 }

export const GAUGE: Sprite = {
  w: W,
  h: H,
  ms: 120,
  frames: [
    [PIPE_BASE, DIAL_SHELL, NEEDLE_LOW],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_MID],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_TOP],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_HIGH, STEAM_1],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_RED, STEAM_2],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_TOP, STEAM_3],
    [PIPE_BASE, DIAL_SHELL, NEEDLE_MID],
  ],
}

// ---- 8. fan (Mechanical finish, Lv 6): boxed industrial exhaust turbine spinning down ----
const FAN_BOX: Layer = {
  art: [
    'kkkkkkkkkkkk',
    'kmeeeeeeeemk',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'keeeeeeeeeek',
    'kmeeeeeeeemk',
    'kkkkkkkkkkkk',
  ],
  x: 2,
  y: 2,
}
const BLADES_PLUS: Layer = {
  art: ['...pp...', '...mm...', '...mm...', 'pmmkkmmp', 'pmmkkmmp', '...mm...', '...mm...', '...pp...'],
  x: 4,
  y: 4,
}
const BLADES_X: Layer = {
  art: ['p......p', '.a....a.', '..a..a..', '...kk...', '...kk...', '..a..a..', '.a....a.', 'p......p'],
  x: 4,
  y: 4,
}
const BLADES_SPIN1: Layer = {
  art: ['..p..a..', '..m.a...', '.m..a.p.', 'm..kk..m', 'p..kk..m', '.a..m.p.', '...a.m..', '..a..p..'],
  x: 4,
  y: 4,
}
const BLADES_SPIN2: Layer = {
  art: ['.a....p.', '..m..p..', '.p.mm.a.', '..akkm..', '..mkka..', '.a.mm.p.', '..p..m..', '.p....a.'],
  x: 4,
  y: 4,
}
const WIND_1: Layer = { art: ['mm....', '......', '.pp...', '......', 'mm....'], x: 15, y: 5 }
const WIND_2: Layer = { art: ['.mmm..', '....s.', '..ppp.', '......', '.mmm..'], x: 15, y: 5 }
const WIND_3: Layer = { art: ['..mmms', '......', '...pps', '..m...', '...mm.'], x: 15, y: 5 }
const WIND_4: Layer = { art: ['....ms', '......', '.....p', '......', '....m.'], x: 15, y: 5 }

export const FAN: Sprite = {
  w: W,
  h: H,
  ms: 110,
  frames: [
    [GROUND, FAN_BOX, BLADES_PLUS],
    [GROUND, FAN_BOX, BLADES_X, WIND_1],
    [GROUND, FAN_BOX, BLADES_SPIN1, WIND_2],
    [GROUND, FAN_BOX, BLADES_SPIN2, WIND_3],
    [GROUND, FAN_BOX, BLADES_X, WIND_2],
    [GROUND, FAN_BOX, BLADES_SPIN1, WIND_4],
    [GROUND, FAN_BOX, BLADES_PLUS],
  ],
}

// ---- 9. sakura-gust (Sakura wake, Lv 5): cherry branch releasing a crisp breeze of pink petals ----
const CHERRY_BRANCH: Layer = {
  art: [
    '......aa.pp..',
    '.....aapaap..',
    '....aaakpaa..',
    '..pp..kk.a...',
    '.paapkk......',
    '..aakk.......',
    '.kkk.........',
    'kk...........',
  ],
  x: 0,
  y: 3,
}
const PETAL = (x: number, y: number, c = 'a'): Layer => ({ art: [c + 'p', '.' + c], x, y })
const PETAL_S = (x: number, y: number, c = 'p'): Layer => ({ art: [c], x, y })
const BREEZE_LINE: Layer = { art: ['...mmm...', '.........', '.mm...ss.'], x: 11, y: 6 }

export const SAKURA_GUST: Sprite = {
  w: W,
  h: H,
  ms: 130,
  frames: [
    [GROUND, CHERRY_BRANCH, PETAL(12, 7, 'a'), PETAL_S(16, 11, 'p')],
    [GROUND, CHERRY_BRANCH, PETAL(11, 5, 'p'), PETAL(14, 8, 'a'), PETAL_S(18, 12, 's')],
    [GROUND, CHERRY_BRANCH, BREEZE_LINE, PETAL(13, 4, 'a'), PETAL(16, 7, 'p'), PETAL_S(12, 10, 'a')],
    [
      GROUND,
      CHERRY_BRANCH,
      BREEZE_LINE,
      PETAL(15, 3, 'p'),
      PETAL(18, 6, 'a'),
      PETAL(14, 10, 'p'),
      PETAL_S(19, 12, 's'),
    ],
    [GROUND, CHERRY_BRANCH, PETAL(17, 5, 'a'), PETAL(19, 8, 'p'), PETAL(16, 11, 'a')],
    [GROUND, CHERRY_BRANCH, PETAL(19, 7, 'p'), PETAL_S(18, 12, 'a'), PETAL_S(13, 8, 'p')],
    [GROUND, CHERRY_BRANCH, PETAL(12, 7, 'a'), PETAL_S(16, 11, 'p')],
  ],
}

// ---- 10. jellyfish (Biolum finish, Lv 8): glowing abyssal jellyfish pulsing gently through deep water ----
const JELLY_WIDE = (y: number, core: string, rim: string): Layer => ({
  art: [
    '..kkkkkk..',
    '.k' + rim + core + core + core + core + rim + 'k.',
    'k' + rim + core + 'ssss' + core + rim + 'k',
    'k' + rim + rim + core + core + core + core + rim + rim + 'k',
    '.k.a..a.k.',
    '..a.p..p..',
    '.a..p.a...',
    '..p..a.p..',
    '...p..a...',
  ],
  x: 6,
  y,
})
const JELLY_PULSE = (y: number, core: string, trail: string): Layer => ({
  art: [
    '...kkkk...',
    '..k' + core + core + core + core + 'k..',
    '.k' + core + 'ssss' + core + 'k.',
    '.k' + core + 'ssss' + core + 'k.',
    '.k' + trail + core + core + core + core + trail + 'k.',
    '..k.s..s.k',
    '..s..a..s.',
    '...a..s...',
    '..a..s..a.',
  ],
  x: 6,
  y,
})
const BUB = (x: number, y: number, c = 's'): Layer => ({ art: [c], x, y })

export const JELLYFISH: Sprite = {
  w: W,
  h: H,
  ms: 145,
  frames: [
    [BUB(2, 11, 'm'), BUB(19, 9, 'p'), JELLY_WIDE(4, 'p', 'a')],
    [BUB(2, 9, 'p'), BUB(19, 7, 's'), BUB(4, 13, 'm'), JELLY_PULSE(4, 'a', 'p')],
    [BUB(2, 7, 's'), BUB(19, 5, 's'), BUB(4, 11, 'p'), JELLY_PULSE(3, 's', 'a')],
    [BUB(2, 5, 'p'), BUB(19, 3, 'p'), BUB(4, 9, 's'), BUB(17, 12, 'm'), JELLY_WIDE(2, 's', 'a')],
    [BUB(2, 3, 'm'), BUB(4, 7, 'p'), BUB(17, 10, 'p'), JELLY_WIDE(3, 'p', 'a')],
    [BUB(4, 5, 'm'), BUB(17, 8, 's'), JELLY_WIDE(4, 'p', 'a')],
    [BUB(2, 11, 'm'), BUB(19, 9, 'p'), JELLY_WIDE(4, 'p', 'a')],
  ],
}

// ---- 11. ember-core (Obsidian finish, Lv 10): levitating volcanic obsidian relic crackling with molten sparks ----
const PEDESTAL: Layer = {
  art: ['..mmmmmmmm..', '.kmmmmmmmmk.', 'kkkkkkkkkkkk'],
  x: 5,
  y: 13,
}
const RELIC = (y: number, core: string, vein: string): Layer => ({
  art: [
    '....kk....',
    '...k' + vein + vein + 'k...',
    '..k' + vein + core + core + vein + 'k..',
    '.k' + vein + core + core + core + core + vein + 'k.',
    '.k' + vein + core + core + core + core + vein + 'k.',
    '..k' + vein + core + core + vein + 'k..',
    '...k' + vein + vein + 'k...',
    '....kk....',
  ],
  x: 6,
  y,
})
const SPARK = (x: number, y: number, c: string): Layer => ({ art: [c], x, y })
const FLARE_AURA = (y: number): Layer => ({
  art: ['.....y.....', '..o.....o..', '...........', 's.........s', '...........', '..o.....o..'],
  x: 5,
  y,
})

export const EMBER_CORE: Sprite = {
  w: W,
  h: H,
  ms: 130,
  frames: [
    [PEDESTAL, RELIC(4, 'o', 'a')],
    [PEDESTAL, RELIC(3, 'y', 'o'), SPARK(4, 9, 'o'), SPARK(17, 8, 'y')],
    [PEDESTAL, FLARE_AURA(2), RELIC(3, 's', 'y'), SPARK(4, 7, 'y'), SPARK(17, 6, 'o'), SPARK(10, 1, 's')],
    [
      PEDESTAL,
      FLARE_AURA(1),
      RELIC(2, 's', 'y'),
      SPARK(3, 5, 'o'),
      SPARK(18, 4, 'y'),
      SPARK(7, 1, 's'),
      SPARK(14, 1, 'o'),
    ],
    [PEDESTAL, RELIC(3, 'y', 'o'), SPARK(4, 3, 'o'), SPARK(17, 2, 's'), SPARK(11, 0, 'y')],
    [PEDESTAL, RELIC(4, 'o', 'a'), SPARK(6, 1, 'm'), SPARK(16, 1, 'o')],
    [PEDESTAL, RELIC(4, 'o', 'a')],
  ],
}

/** Registry mapping every sprite id from `core/sprites.ts` to its 22x16 ASCII pixel art definition. */
export const SPRITE_ART: Record<string, Sprite> = {
  rooster: WAKE,
  moon: FINISH,
  beacon: BEACON,
  satellite: SATELLITE,
  songbird: SONGBIRD,
  firefly: FIREFLY,
  gauge: GAUGE,
  fan: FAN,
  'sakura-gust': SAKURA_GUST,
  jellyfish: JELLYFISH,
  'ember-core': EMBER_CORE,
}

/** Look up pixel art for a sprite id, falling back to the starter sprite for `fallbackSlot`. */
export function getSpriteArt(id?: string, fallbackSlot: SpriteSlot = 'wake'): Sprite {
  if (id && SPRITE_ART[id]) return SPRITE_ART[id]
  return fallbackSlot === 'finish' ? FINISH : WAKE
}
