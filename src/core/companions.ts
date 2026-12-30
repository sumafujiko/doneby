// Three original square-pixel companions for doneby: Koma, Tomo, and Pip.
// Pure, zero-DOM and zero runtime imports so `node --test tests/` can run it directly.
// They appear only in Play Focus (right side on desktop, small on phone) and quietly once in History.

export type CompanionId = 'koma' | 'tomo' | 'pip'
export type CompanionMood = 'idle' | 'focus' | 'rest' | 'done'

export interface CompanionDef {
  id: CompanionId
  name: string
  unlockLevel: number
  blurb: string
}

export const COMPANIONS: readonly CompanionDef[] = [
  {
    id: 'koma',
    name: 'Koma',
    unlockLevel: 1,
    blurb: 'Quiet pixel cat sitting beside your timer',
  },
  {
    id: 'tomo',
    name: 'Tomo',
    unlockLevel: 3,
    blurb: 'Small square lantern-bot keeping steady time',
  },
  {
    id: 'pip',
    name: 'Pip',
    unlockLevel: 6,
    blurb: 'Perky pixel sparrow perched on the edge of the day',
  },
]

export const DEFAULT_COMPANION: CompanionId = 'koma'

export function companionById(id?: string): CompanionDef | undefined {
  if (!id) return undefined
  return COMPANIONS.find(c => c.id === id)
}

export function isCompanionUnlocked(id: string, level: number, unlockAll = false): boolean {
  const def = companionById(id)
  if (!def) return false
  if (unlockAll || def.unlockLevel <= 1) return true
  return level >= def.unlockLevel
}

/** Resolve the equipped companion id, falling back to Lv 1 starter Koma if unset, unknown, or locked. */
export function effectiveCompanionId(
  savedId: string | undefined,
  level: number,
  unlockAll = false,
): CompanionId {
  const def = companionById(savedId)
  if (!def) return DEFAULT_COMPANION
  return isCompanionUnlocked(def.id, level, unlockAll) ? def.id : DEFAULT_COMPANION
}

const r = (x: number, y: number, w: number, h: number, cls: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${cls}"/>`

/** Koma: calm seated pixel cat on a 16x16 grid. */
function komaArt(mood: CompanionMood): string {
  const body =
    // Ears
    r(3, 2, 2, 2, 'ck') +
    r(11, 2, 2, 2, 'ck') +
    r(4, 3, 1, 1, 'ca') +
    r(11, 3, 1, 1, 'ca') +
    // Head
    r(3, 4, 10, 5, 'ck') +
    r(4, 5, 8, 3, 'cb') +
    // Collar + accent bell
    r(4, 9, 8, 1, 'ca') +
    r(7, 9, 2, 1, 'ck') +
    // Seated body + tucked paws
    r(4, 10, 8, 4, 'ck') +
    r(5, 11, 6, 2, 'cb') +
    r(5, 13, 2, 1, 'cm') +
    r(9, 13, 2, 1, 'cm') +
    // Upright tail
    r(12, 11, 2, 1, 'ck') +
    r(13, 8, 1, 3, 'ck') +
    r(12, 7, 1, 1, 'ck')

  if (mood === 'rest') {
    return (
      body +
      // Closed sleepy eyes
      r(5, 6, 2, 1, 'ck') +
      r(9, 6, 2, 1, 'ck') +
      // Tiny z
      r(13, 1, 2, 1, 'cm') +
      r(13, 2, 1, 1, 'cm') +
      r(13, 3, 2, 1, 'cm')
    )
  }
  if (mood === 'focus') {
    return (
      body +
      // Alert focused eyes + accent glint
      r(5, 5, 2, 2, 'ck') +
      r(9, 5, 2, 2, 'ck') +
      r(6, 5, 1, 1, 'ca') +
      r(10, 5, 1, 1, 'ca') +
      // Little focus spark above ear
      r(7, 1, 2, 1, 'ca')
    )
  }
  if (mood === 'done') {
    return (
      body +
      // Happy ^ ^ eyes + accent sparkle
      r(5, 6, 1, 1, 'ck') +
      r(6, 5, 1, 1, 'ck') +
      r(9, 5, 1, 1, 'ck') +
      r(10, 6, 1, 1, 'ck') +
      r(7, 1, 2, 1, 'ca') +
      r(1, 3, 1, 1, 'ca') +
      r(14, 3, 1, 1, 'ca')
    )
  }
  // Idle: calm curious eyes
  return body + r(5, 6, 1, 2, 'ck') + r(10, 6, 1, 2, 'ck') + r(7, 7, 2, 1, 'cm')
}

/** Tomo: compact square pixel lantern-bot on a 16x16 grid. */
function tomoArt(mood: CompanionMood): string {
  const body =
    // Antenna
    r(7, 1, 2, 1, 'ca') +
    r(7, 2, 2, 2, 'cm') +
    // Square chassis
    r(3, 4, 10, 8, 'ck') +
    r(4, 5, 8, 6, 'cb') +
    // Side bolts
    r(2, 7, 1, 2, 'cm') +
    r(13, 7, 1, 2, 'cm') +
    // Little feet
    r(5, 12, 2, 2, 'ck') +
    r(9, 12, 2, 2, 'ck')

  if (mood === 'rest') {
    return body + r(5, 8, 6, 1, 'cm') + r(13, 2, 2, 1, 'cm') + r(13, 3, 1, 1, 'cm') + r(13, 4, 2, 1, 'cm')
  }
  if (mood === 'focus') {
    return (
      body +
      // Bright scanning visor + glowing antenna tip
      r(5, 7, 6, 2, 'ca') +
      r(6, 7, 2, 1, 'cb') +
      r(6, 1, 4, 1, 'ca')
    )
  }
  if (mood === 'done') {
    return (
      body +
      // Cheerful pixel smile + sparkles
      r(5, 6, 2, 2, 'ca') +
      r(9, 6, 2, 2, 'ca') +
      r(6, 9, 4, 1, 'ck') +
      r(1, 3, 1, 1, 'ca') +
      r(14, 3, 1, 1, 'ca')
    )
  }
  // Idle: calm two-pixel visor eyes
  return body + r(5, 7, 2, 2, 'ck') + r(9, 7, 2, 2, 'ck') + r(7, 9, 2, 1, 'ca')
}

/** Pip: perky pixel sparrow with a crisp accent scarf on a 16x16 grid. */
function pipArt(mood: CompanionMood): string {
  const body =
    // Head + crest
    r(6, 2, 2, 1, 'ca') +
    r(5, 3, 6, 5, 'ck') +
    r(6, 4, 4, 3, 'cb') +
    // Little beak
    r(11, 5, 2, 1, 'ca') +
    r(11, 6, 1, 1, 'ca') +
    // Accent scarf
    r(4, 8, 7, 1, 'ca') +
    r(4, 9, 2, 1, 'ca') +
    // Plump body + tail
    r(4, 9, 8, 4, 'ck') +
    r(6, 10, 4, 2, 'cb') +
    r(2, 10, 2, 2, 'ck') +
    r(1, 9, 2, 1, 'cm') +
    // Perched feet
    r(6, 13, 1, 2, 'cm') +
    r(9, 13, 1, 2, 'cm') +
    r(5, 14, 3, 1, 'cm') +
    r(8, 14, 3, 1, 'cm')

  if (mood === 'rest') {
    return body + r(8, 5, 2, 1, 'ck') + r(13, 1, 2, 1, 'cm') + r(13, 2, 1, 1, 'cm') + r(13, 3, 2, 1, 'cm')
  }
  if (mood === 'focus') {
    return (
      body +
      r(8, 5, 2, 2, 'ck') +
      r(9, 5, 1, 1, 'ca') +
      // Raised focus note
      r(12, 2, 1, 2, 'ca') +
      r(13, 2, 1, 1, 'ca')
    )
  }
  if (mood === 'done') {
    return (
      body +
      // Happy eye + lifted wing + sparkles
      r(8, 5, 1, 1, 'ck') +
      r(9, 4, 1, 1, 'ck') +
      r(3, 7, 2, 2, 'ck') +
      r(12, 2, 1, 1, 'ca') +
      r(2, 4, 1, 1, 'ca')
    )
  }
  // Idle: bright pixel eye
  return body + r(8, 5, 2, 2, 'ck') + r(8, 5, 1, 1, 'cb')
}

/** Crisp 16x16 square-pixel SVG for any companion in a given mood. */
export function companionSVG(id: CompanionId, mood: CompanionMood = 'idle'): string {
  const art = id === 'tomo' ? tomoArt(mood) : id === 'pip' ? pipArt(mood) : komaArt(mood)
  return (
    `<svg class="compSvg" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">` +
    art +
    `</svg>`
  )
}
