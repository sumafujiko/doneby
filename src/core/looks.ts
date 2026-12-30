// The themes: each is a palette, a background and a header banner, opened by level. done/by takes the accent the person
// picks; the others have their own. A profile icon in its
// style opens at the same level, but is picked on its own.
// Pure and without the DOM (node --test runs it). The pictures are drawn in fx/lookArt.ts, the colours are in
// features/themes/looks.css, and the icons are in core/avatars.ts.
export type LookId = 'doneby' | 'contour' | 'stitch' | 'draft' | 'rain' | 'dawn'

export interface LookDef {
  id: LookId
  name: string
  blurb: string
  unlockLevel: number
  /** the profile icon in its style, which opens with it (core/avatars.ts); picking the theme never sets it */
  avatar: string
  /** its background by day and by night: --bg in looks.css, here so the accent can be made readable on it */
  bg: readonly [string, string]
  /** its top bar, day and night: --hd in looks.css */
  head: string
}

export const LOOKS: readonly LookDef[] = [
  {
    id: 'doneby',
    name: 'done/by',
    blurb: 'The original: a slow wave of dots',
    unlockLevel: 1,
    avatar: 'lk-doneby',
    bg: ['#efefef', '#000000'],
    head: '#2a2a2a',
  },
  {
    id: 'contour',
    name: 'High Ground',
    blurb: 'A walking map: contour lines and a ridge',
    unlockLevel: 3,
    avatar: 'lk-contour',
    bg: ['#dfe8cd', '#0a140c'],
    head: '#1f4a24',
  },
  {
    id: 'stitch',
    name: 'Running Stitch',
    blurb: 'Indigo cloth, mended by hand',
    unlockLevel: 7,
    avatar: 'lk-stitch',
    bg: ['#efe7d3', '#0d1236'],
    head: '#2a3a8c',
  },
  {
    id: 'draft',
    name: 'Blueprint',
    blurb: 'A drawing board: grid, arcs and measures',
    unlockLevel: 12,
    avatar: 'lk-draft',
    bg: ['#d5e6f6', '#051b38'],
    head: '#0b4a8f',
  },
  {
    id: 'rain',
    name: 'Late Rain',
    blurb: 'Rain over a city with its lights on',
    unlockLevel: 20,
    avatar: 'lk-rain',
    bg: ['#ded9ee', '#0f0a20'],
    head: '#3d2a7c',
  },
  {
    id: 'dawn',
    name: 'First Light',
    blurb: 'A low sun that climbs with your day',
    unlockLevel: 30,
    avatar: 'lk-dawn',
    bg: ['#fadfd9', '#1d0a18'],
    head: '#6d1f48',
  },
]

export const lookById = (id?: string): LookDef | undefined => LOOKS.find(l => l.id === id)

export function isLookUnlocked(id: string, level: number, unlockAll = false): boolean {
  const def = lookById(id)
  return !!def && (unlockAll || level >= def.unlockLevel)
}

/** The theme to show: the saved one if it is open at this level, else the original. */
export function effectiveLook(saved: string | undefined, level: number, unlockAll = false): LookDef {
  const def = lookById(saved)
  return def && isLookUnlocked(def.id, level, unlockAll) ? def : LOOKS[0]
}

const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex).map(v =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** The WCAG contrast between two #rrggbb colours: 1 (the same) to 21. */
export const contrast = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** The accent as a text colour: itself where it can be read on `bg`, else moved towards black or white until it can. */
export function accentInk(acc: string, bg: string, need = 4.5): string {
  if (!/^#[0-9a-f]{6}$/i.test(acc)) return acc
  const end = lum(bg) > 0.3 ? 0 : 255
  for (let k = 0; k <= 1; k += 0.05) {
    const c =
      '#' +
      rgb(acc)
        .map(v =>
          Math.round(v + (end - v) * k)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    if (contrast(c, bg) >= need) return c
  }
  return end ? '#ffffff' : '#000000'
}
