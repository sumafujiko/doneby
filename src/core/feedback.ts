// What somebody thinks of doneby, as a short text they send themselves. There is no server. It holds only what they typed
// and four facts about the app, never anything of their day or account. Pure, zero-DOM.

export type Mood = 'good' | 'confusing' | 'broken'
export const MOODS: readonly Mood[] = ['good', 'confusing', 'broken']

export interface AboutApp {
  /** "0.4 Cedar" */
  version: string
  /** the tab that was open */
  screen: string
  phone: boolean
  browser: string
}

const BROWSERS: [string, RegExp][] = [
  ['Edge', /Edg(?:A|iOS)?\/(\d+)/],
  ['Samsung Internet', /SamsungBrowser\/(\d+)/],
  ['Opera', /OPR\/(\d+)/],
  ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
  ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
  ['Safari', /Version\/(\d+)[\d.]* (?:Mobile\/\S+ )?Safari/],
]
const SYSTEMS: [string, RegExp][] = [
  ['Android', /Android/],
  ['iPhone', /iPhone|iPod/],
  ['iPad', /iPad/],
  ['Windows', /Windows/],
  ['Mac', /Mac OS X/],
  ['Linux', /Linux|CrOS/],
]
/** "Chrome 143, Android": the name and number of the browser, and nothing that tells two people apart. */
export function browserName(ua: string): string {
  const b = BROWSERS.map(([n, re]) => [n, re.exec(ua)?.[1]] as const).find(x => x[1]),
    s = SYSTEMS.find(([, re]) => re.test(ua))?.[0]
  return [b ? b[0] + ' ' + b[1] : 'another browser', s].filter(Boolean).join(', ')
}

export function feedbackText(mood: Mood, words: string, app: AboutApp, label = (s: string) => s): string {
  return [
    label('done/by feedback') + ': ' + label(mood),
    words.trim(),
    '(' + [app.version, app.screen, app.phone ? label('phone') : 'PC', app.browser].join(' · ') + ')',
  ]
    .filter(Boolean)
    .join('\n\n')
}
