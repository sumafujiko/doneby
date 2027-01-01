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

/**
 * "Lunch with Maria at 12", "dentist at 3", "call mum at 7 pm": the clock time as one word for parseQuick. Without am or
 * pm it is the next time the clock says so (`now`, minutes since midnight): at 9 in the morning "at 3" is 15:00. Only
 * where a time can stand: "look at 3 flats" stays as it is.
 */
export function spokenTime(text: string, now: number): string {
  return text.replace(
    /(^|\s)at\s+(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.|o[’']?clock)?(?=$|[,.!]|\s+(?:with|for|in|and|then|to|on|today|until|\d+\s*(?:m|h)))/gi,
    (all: string, gap: string, hour: string, min: string | undefined, half: string | undefined) => {
      let h = +hour
      const m = +(min || 0)
      if (h > 23 || m > 59) return all
      if (/^p/i.test(half || '') && h < 12) h += 12
      else if (/^a/i.test(half || '') && h === 12) h = 0
      else if (!/^[ap]/i.test(half || '') && h > 0 && h < 12 && h * 60 + m < now && !hour.startsWith('0'))
        h += 12
      return gap + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
    },
  )
}

/** `sizes` off: "big" and "small" stay part of the name ("Big shop"). `parseTime` off: leave clock text in the name. */
export function parseQuick(text: string, sizes = true, parseTime = true): Quick | null {
  const out: Quick = { t: '' }
  const name: string[] = []
  // "10 min" and "2 hours" are one word here
  const words = text
    .trim()
    .replace(/(^|\s)(\d+)\s+(?:m|mins?|minutes?)(?=\s|$)/gi, '$1$2m')
    .replace(/(^|\s)(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)(?=\s|$)/gi, '$1$2h')
    // "Write the report, 2 h"
    .replace(/[,;:]\s+(?=(?:\d+m|\d+(?:\.\d+)?h(?:\d+m?)?|\d{1,2}:\d{2})(?=\s|$))/gi, ' ')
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

const NUMBERS: Record<string, string> = { a: '1', an: '1', one: '1', two: '2', three: '3', four: '4' }
/**
 * A length the way people say it, put as "60m" for parseQuick: "read for an hour with music", "1時間半読書",
 * "eine halbe Stunde lesen". Everything else stays as it was typed.
 */
export function spokenLength(text: string): string {
  const m = (h: string | number, min: string | number = 0) =>
    ' ' + Math.round(Number(String(h).replace(',', '.')) * 60 + Number(min)) + 'm '
  return text
    .normalize('NFKC')
    .replace(/(\d+(?:\.\d+)?)\s*時間半(?:だけ|くらい|ぐらい|ほど)?/g, (_, h) => m(h, 30))
    .replace(/(\d+(?:\.\d+)?)\s*時間(?:\s*(\d+)\s*分)?(?:だけ|くらい|ぐらい|ほど)?/g, (_, h, n) =>
      m(h, n || 0),
    )
    .replace(/(\d+)\s*分(?:間)?(?:だけ|くらい|ぐらい|ほど)?/g, (_, n) => m(0, n))
    .replace(/\b(?:for\s+)?(?:half an hour|a half hour|half hour)\b/gi, m(0, 30))
    .replace(/\b(?:for\s+)?(?:a\s+)?quarter of an hour\b/gi, m(0, 15))
    .replace(
      /\b(?:for\s+)?(an|a|one|two|three|four)(\s+and\s+a\s+half)?\s+hours?(\s+and\s+a\s+half)?\b/gi,
      (_, n, a, b) => m(NUMBERS[n.toLowerCase()], a || b ? 30 : 0),
    )
    .replace(/(?:\bfür\s+)?\b(?:eine\s+)?halbe\s+stunde\b/gi, m(0, 30))
    .replace(/(?:\bfür\s+)?\banderthalb\s+stunden\b/gi, m(1, 30))
    .replace(/(?:\bfür\s+)?\beine\s+stunde\b/gi, m(1))
    .replace(/(?:\bfür\s+)?(\d+(?:[.,]\d+)?)\s*(?:stunden?|std)\b/gi, (_, h) => m(h))
    .replace(/(?:\bfür\s+)?(\d+)\s*minuten?\b/gi, (_, n) => m(0, n))
    .replace(/\bfor\s+(?=\d+(?:\.\d+)?\s*(?:h|m)\w*(?:\s|$))/gi, '')
    .replace(/(\d+)h\s+(\d+)\s*m(?:in\w*)?(?=\s|$)/gi, (_, h, n) => m(h, n))
    .replace(/(\d+m\s+)of\s+/i, '$1')
    .replace(/\s+(?:now|jetzt)\s*$/i, '')
    .replace(/^(?:今から|いまから)\s*/, '')
    .replace(/を\s*(?=\d+m\s*$)/, ' ')
    .replace(/^(\d+m)\s+(.+?)を?(?:聴き|聞き|流し|見|観)ながら\s*(.+)$/, '$3 $1 with $2')
    .replace(/^(.+?)を?(?:聴き|聞き|流し|見|観)ながら\s*(.+)$/, '$2 with $1')
    .replace(/^(.+?)と\s*(\d+m)\s+(.+)$/, '$3 $2 with $1')
    .replace(/\s+/g, ' ')
    .trim()
}
/** "read" is Reading and "run" is Running: the word without its ending. */
export const stemOf = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/(?:を?する|をやる)$/, '')
    .replace(/([a-z]{2,}?)([bdgmnprt])\2ing$/, '$1$2')
    .replace(/([a-z]{3,})ing$/, '$1')
    .replace(/([a-z]{3,})e$/, '$1')
