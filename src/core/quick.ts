// Quick add, for the list sidebar: one line of text becomes a leaf. "gym 45m 9:00 big" = Gym, 45 minutes, pinned
// at 09:00, big. Every part but the name is optional, in any order. No DOM: tests in tests/quick.test.ts.
import type { Size } from './types'

export interface Quick {
  t: string
  m?: number
  /** pinned start, "HH:MM" (24h) */
  at?: string
  w?: Size
  reps?: number
}

const SIZE_WORDS: Record<string, Size> = {
  small: 'minor',
  s: 'minor',
  medium: 'mid',
  med: 'mid',
  m: 'mid',
  big: 'major',
  b: 'major',
  anchor: 'xl',
  a: 'xl',
}

/** `sizes` off: "big" and "small" stay part of the name ("Big shop"). `parseTime` off: leave clock text in the name. */
export function parseQuick(text: string, sizes = true, parseTime = true): Quick | null {
  const out: Quick = { t: '' }
  const name: string[] = []
  // "10 min" and "2 hours" are one word here
  const words = text
    .trim()
    .replace(/(^|\s)(\d+)\s+(?:m|mins?|minutes?)(?=\s|$)/gi, '$1$2m')
    .replace(/(^|\s)(\d+(?:\.\d+)?)\s*(?:hrs?|hours?)(?=\s|$)/gi, '$1$2h')
  for (const raw of words.split(/\s+/)) {
    const w = raw.toLowerCase()
    let m: RegExpMatchArray | null
    if (parseTime && (m = w.match(/^@?(\d{1,2})[:.](\d{2})$/)) && +m[1] < 24 && +m[2] < 60)
      out.at = m[1].padStart(2, '0') + ':' + m[2]
    else if (parseTime && (m = w.match(/^@?(\d{1,2})(am|pm)$/))) {
      let h = +m[1] % 12
      if (m[2] === 'pm') h += 12
      out.at = String(h).padStart(2, '0') + ':00'
    } else if ((m = w.match(/^(\d+(?:\.\d+)?)h(?:(\d+)m?)?$/)))
      out.m = Math.round(+m[1] * 60 + (m[2] ? +m[2] : 0))
    else if ((m = w.match(/^(\d+)(?:m|min|mins)$/))) out.m = +m[1]
    else if ((m = w.match(/^(\d+)x$/))) out.reps = +m[1]
    else if (sizes && w.startsWith('#') && SIZE_WORDS[w.slice(1)]) out.w = SIZE_WORDS[w.slice(1)]
    else if (sizes && ['small', 'medium', 'big', 'anchor'].includes(w)) out.w = SIZE_WORDS[w]
    else name.push(raw)
  }
  out.t = name.join(' ')
  if (!out.t) return null
  out.t = out.t[0].toUpperCase() + out.t.slice(1)
  return out
}
