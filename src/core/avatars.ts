// 20 original 16x16 pixel-art profile icons for doneby (Levels 1-50 progression).
// Pure, zero-DOM and zero runtime imports so `node --test` can run it directly.

export interface AvatarDef {
  id: string
  name: string
  unlockLevel: number
  bg: string
  /** SVG inner markup on a 16x16 pixel grid (drawn on top of the full-bleed background). */
  art: string
}

const r = (x: number, y: number, w: number, h: number, f: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}"/>`

export const AVATARS: readonly AvatarDef[] = [
  // ---- Lv 1 starters (4) ----
  {
    id: 'fox',
    name: 'Red Fox',
    unlockLevel: 1,
    bg: '#1c2433',
    art:
      r(2, 2, 3, 4, '#e85d2a') +
      r(11, 2, 3, 4, '#e85d2a') +
      r(3, 3, 1, 2, '#ffd6b0') +
      r(12, 3, 1, 2, '#ffd6b0') +
      r(2, 5, 12, 6, '#e85d2a') +
      r(3, 11, 10, 2, '#e85d2a') +
      r(5, 13, 6, 1, '#e85d2a') +
      r(2, 9, 4, 3, '#fff3e6') +
      r(10, 9, 4, 3, '#fff3e6') +
      r(5, 11, 6, 3, '#fff3e6') +
      r(4, 7, 2, 2, '#11161f') +
      r(10, 7, 2, 2, '#11161f') +
      r(7, 10, 2, 2, '#11161f'),
  },
  {
    id: 'cat',
    name: 'Night Cat',
    unlockLevel: 1,
    bg: '#231942',
    art:
      r(2, 2, 3, 4, '#111118') +
      r(11, 2, 3, 4, '#111118') +
      r(3, 3, 1, 2, '#f28eb2') +
      r(12, 3, 1, 2, '#f28eb2') +
      r(2, 5, 12, 8, '#111118') +
      r(4, 13, 8, 1, '#111118') +
      r(4, 7, 3, 2, '#ffe066') +
      r(9, 7, 3, 2, '#ffe066') +
      r(5, 7, 1, 2, '#111118') +
      r(10, 7, 1, 2, '#111118') +
      r(7, 10, 2, 1, '#f28eb2') +
      r(1, 9, 2, 1, '#7c6fa0') +
      r(13, 9, 2, 1, '#7c6fa0'),
  },
  {
    id: 'owl',
    name: 'Watch Owl',
    unlockLevel: 1,
    bg: '#14261c',
    art:
      r(3, 2, 2, 2, '#8b6343') +
      r(11, 2, 2, 2, '#8b6343') +
      r(2, 4, 12, 9, '#8b6343') +
      r(4, 13, 8, 1, '#6b4a30') +
      r(3, 5, 4, 4, '#f5ebd6') +
      r(9, 5, 4, 4, '#f5ebd6') +
      r(4, 6, 2, 2, '#111') +
      r(10, 6, 2, 2, '#111') +
      r(5, 6, 1, 1, '#fff') +
      r(11, 6, 1, 1, '#fff') +
      r(7, 8, 2, 2, '#f5a623') +
      r(5, 11, 6, 2, '#d8c3a5'),
  },
  {
    id: 'ghost',
    name: 'Pixel Wisp',
    unlockLevel: 1,
    bg: '#13162b',
    art:
      r(5, 2, 6, 2, '#e2f1ff') +
      r(3, 4, 10, 8, '#e2f1ff') +
      r(3, 12, 2, 2, '#e2f1ff') +
      r(7, 12, 2, 2, '#e2f1ff') +
      r(11, 12, 2, 2, '#e2f1ff') +
      r(5, 6, 2, 3, '#1f7bff') +
      r(9, 6, 2, 3, '#1f7bff') +
      r(6, 7, 1, 1, '#0b1021') +
      r(10, 7, 1, 1, '#0b1021'),
  },

  // ---- Progression unlocks (16 more -> 20 total) ----
  {
    id: 'bonsai',
    name: 'Tiny Bonsai',
    unlockLevel: 4,
    bg: '#1b2620',
    art:
      r(4, 12, 8, 3, '#a45a3d') +
      r(3, 11, 10, 1, '#c97b5d') +
      r(7, 8, 2, 3, '#6b4226') +
      r(6, 7, 2, 2, '#6b4226') +
      r(8, 6, 2, 2, '#6b4226') +
      r(3, 4, 6, 3, '#38a169') +
      r(7, 2, 6, 4, '#48bb78') +
      r(9, 5, 5, 2, '#2f855a'),
  },
  {
    id: 'cup',
    name: 'Steam Cup',
    unlockLevel: 6,
    bg: '#2b1d14',
    art:
      r(5, 2, 1, 2, '#f5d7b0') +
      r(8, 1, 1, 3, '#f5d7b0') +
      r(11, 2, 1, 2, '#f5d7b0') +
      r(3, 5, 8, 8, '#f4efe6') +
      r(11, 6, 2, 1, '#f4efe6') +
      r(12, 7, 1, 3, '#f4efe6') +
      r(11, 10, 2, 1, '#f4efe6') +
      r(4, 6, 6, 2, '#6f4e37') +
      r(2, 13, 10, 1, '#d9c6b0'),
  },
  {
    id: 'bolt',
    name: 'Spark Bolt',
    unlockLevel: 9,
    bg: '#141824',
    art:
      r(8, 1, 4, 2, '#ffe066') +
      r(7, 3, 4, 2, '#ffd43b') +
      r(5, 5, 5, 2, '#fcc419') +
      r(4, 7, 8, 2, '#ffe066') +
      r(7, 9, 4, 2, '#fab005') +
      r(6, 11, 3, 2, '#f59f00') +
      r(5, 13, 2, 2, '#ffd43b'),
  },
  {
    id: 'prism',
    name: 'Glass Prism',
    unlockLevel: 12,
    bg: '#12131f',
    art:
      r(7, 2, 2, 2, '#ffffff') +
      r(6, 4, 4, 2, '#c5f6fa') +
      r(5, 6, 6, 2, '#99e9f2') +
      r(4, 8, 8, 2, '#66d9e8') +
      r(3, 10, 10, 2, '#3bc9db') +
      r(2, 12, 12, 2, '#15aabf') +
      r(1, 7, 3, 1, '#ffffff') +
      r(11, 8, 4, 1, '#ff4d6d') +
      r(11, 9, 4, 1, '#ffd43b') +
      r(11, 10, 4, 1, '#40c057') +
      r(11, 11, 4, 1, '#4dabf7'),
  },
  {
    id: 'comet',
    name: 'Ice Comet',
    unlockLevel: 15,
    bg: '#0c1630',
    art:
      r(1, 1, 2, 1, '#4dabf7') +
      r(2, 2, 3, 2, '#74c0fc') +
      r(4, 4, 3, 2, '#a5d8ff') +
      r(6, 6, 5, 5, '#e7f5ff') +
      r(8, 8, 5, 5, '#ffffff') +
      r(10, 10, 3, 3, '#74c0fc') +
      r(12, 3, 1, 1, '#ffd43b') +
      r(3, 12, 1, 1, '#ffd43b'),
  },
  {
    id: 'mask',
    name: 'Ronin Visor',
    unlockLevel: 18,
    bg: '#1c1218',
    art:
      r(2, 3, 12, 3, '#2b2d38') +
      r(3, 6, 10, 3, '#111217') +
      r(4, 7, 3, 1, '#ff3b30') +
      r(9, 7, 3, 1, '#ff3b30') +
      r(3, 9, 10, 4, '#3a3d4d') +
      r(5, 11, 6, 1, '#d71921') +
      r(5, 13, 6, 1, '#2b2d38') +
      r(6, 1, 4, 2, '#e5a120'),
  },
  {
    id: 'bot',
    name: 'Clockwork Bot',
    unlockLevel: 20,
    bg: '#182229',
    art:
      r(7, 1, 2, 2, '#00e5ff') +
      r(3, 3, 10, 10, '#8d99ae') +
      r(4, 4, 8, 8, '#edf2f4') +
      r(5, 6, 2, 2, '#00b4d8') +
      r(9, 6, 2, 2, '#00b4d8') +
      r(5, 10, 6, 1, '#2b2d42') +
      r(1, 6, 2, 4, '#ef233c') +
      r(13, 6, 2, 4, '#ef233c') +
      r(5, 13, 6, 2, '#2b2d42'),
  },
  {
    id: 'compass',
    name: 'North Star',
    unlockLevel: 23,
    bg: '#0f1c2e',
    art:
      r(7, 1, 2, 14, '#f8f9fa') +
      r(1, 7, 14, 2, '#f8f9fa') +
      r(5, 5, 6, 6, '#38bdf8') +
      r(6, 6, 4, 4, '#0f1c2e') +
      r(7, 7, 2, 2, '#fbbf24') +
      r(7, 1, 2, 5, '#ef4444'),
  },
  {
    id: 'whale',
    name: 'Deep Whale',
    unlockLevel: 26,
    bg: '#071e3d',
    art:
      r(7, 2, 1, 3, '#7dd3fc') +
      r(5, 2, 2, 1, '#bae6fd') +
      r(8, 2, 2, 1, '#bae6fd') +
      r(2, 6, 9, 6, '#2563eb') +
      r(11, 8, 2, 3, '#2563eb') +
      r(12, 6, 3, 2, '#3b82f6') +
      r(3, 10, 7, 2, '#bfdbfe') +
      r(4, 8, 1, 1, '#ffffff'),
  },
  {
    id: 'skull',
    name: 'Neon Skull',
    unlockLevel: 30,
    bg: '#160b29',
    art:
      r(4, 2, 8, 2, '#f8f9fa') +
      r(3, 4, 10, 6, '#f8f9fa') +
      r(4, 10, 8, 3, '#e9ecef') +
      r(4, 6, 3, 3, '#ff2ea6') +
      r(9, 6, 3, 3, '#21f5e3') +
      r(7, 9, 2, 1, '#160b29') +
      r(5, 12, 1, 2, '#160b29') +
      r(7, 12, 2, 2, '#160b29') +
      r(10, 12, 1, 2, '#160b29'),
  },
  {
    id: 'crane',
    name: 'Paper Crane',
    unlockLevel: 33,
    bg: '#2b1320',
    art:
      r(2, 4, 4, 2, '#fff0f6') +
      r(5, 6, 6, 4, '#ffdeeb') +
      r(7, 3, 5, 3, '#ffffff') +
      r(11, 2, 3, 2, '#f783ac') +
      r(4, 10, 5, 2, '#fcc2d7') +
      r(10, 9, 4, 2, '#ffffff') +
      r(13, 8, 2, 1, '#e64980'),
  },
  {
    id: 'mooncat',
    name: 'Lunar Lynx',
    unlockLevel: 36,
    bg: '#0c1026',
    art:
      r(3, 2, 2, 3, '#cbd5e1') +
      r(11, 2, 2, 3, '#cbd5e1') +
      r(2, 5, 12, 7, '#94a3b8') +
      r(4, 12, 8, 2, '#cbd5e1') +
      r(4, 7, 3, 2, '#38bdf8') +
      r(9, 7, 3, 2, '#38bdf8') +
      r(7, 4, 2, 2, '#fde047') +
      r(7, 10, 2, 1, '#0f172a'),
  },
  {
    id: 'knight',
    name: 'Iron Helm',
    unlockLevel: 40,
    bg: '#1c1d21',
    art:
      r(6, 1, 4, 2, '#e03131') +
      r(3, 3, 10, 10, '#adb5bd') +
      r(4, 4, 8, 8, '#dee2e6') +
      r(4, 7, 8, 2, '#111') +
      r(7, 6, 2, 6, '#111') +
      r(5, 7, 2, 1, '#ffd43b') +
      r(9, 7, 2, 1, '#ffd43b') +
      r(4, 13, 8, 2, '#868e96'),
  },
  {
    id: 'phoenix',
    name: 'Ember Wing',
    unlockLevel: 43,
    bg: '#240b0b',
    art:
      r(2, 3, 3, 4, '#ff6b35') +
      r(11, 3, 3, 4, '#ff6b35') +
      r(3, 5, 10, 4, '#ff922b') +
      r(5, 3, 6, 3, '#ffd43b') +
      r(6, 2, 4, 1, '#fff3bf') +
      r(6, 9, 4, 4, '#f03e3e') +
      r(5, 12, 2, 2, '#ff922b') +
      r(9, 12, 2, 2, '#ff922b') +
      r(6, 5, 1, 1, '#1c0909') +
      r(9, 5, 1, 1, '#1c0909'),
  },
  {
    id: 'terminal',
    name: 'Core Matrix',
    unlockLevel: 46,
    bg: '#061710',
    art:
      r(2, 2, 12, 12, '#0b2e1e') +
      r(3, 3, 10, 10, '#04120c') +
      r(4, 5, 2, 1, '#2ef2d6') +
      r(5, 6, 2, 1, '#2ef2d6') +
      r(4, 7, 2, 1, '#2ef2d6') +
      r(8, 8, 4, 1, '#2ef2d6') +
      r(4, 10, 8, 1, '#19c37d') +
      r(4, 4, 1, 1, '#19c37d') +
      r(11, 4, 1, 1, '#ff3b30'),
  },
  {
    id: 'crown',
    name: 'Solar Crown',
    unlockLevel: 50,
    bg: '#1c1406',
    art:
      r(2, 4, 2, 7, '#fbbf24') +
      r(7, 2, 2, 9, '#fde047') +
      r(12, 4, 2, 7, '#fbbf24') +
      r(4, 6, 3, 5, '#f59e0b') +
      r(9, 6, 3, 5, '#f59e0b') +
      r(2, 11, 12, 2, '#d97706') +
      r(7, 7, 2, 2, '#ef4444') +
      r(4, 8, 1, 1, '#38bdf8') +
      r(11, 8, 1, 1, '#38bdf8'),
  },
]

export function avatarById(id?: string): AvatarDef | undefined {
  if (!id) return undefined
  return AVATARS.find(a => a.id === id)
}

export function isAvatarUnlocked(id: string, level: number, unlockAll = false): boolean {
  const def = avatarById(id)
  if (!def) return false
  if (unlockAll || def.unlockLevel <= 1) return true
  return level >= def.unlockLevel
}

/** Resolve an equipped custom avatar id, or undefined when using the Google photo / default icon. */
export function effectiveAvatarId(
  saved: string | undefined,
  level: number,
  unlockAll = false,
): string | undefined {
  if (!saved || saved === 'google') return undefined
  return isAvatarUnlocked(saved, level, unlockAll) ? saved : undefined
}

/** Full-bleed 16x16 pixel SVG filling the circular avatar frame. */
export function avatarSVG(id: string): string {
  const a = avatarById(id)
  if (!a) return ''
  return (
    `<svg viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges">` +
    `<rect width="16" height="16" fill="${a.bg}"/>` +
    a.art +
    `</svg>`
  )
}
