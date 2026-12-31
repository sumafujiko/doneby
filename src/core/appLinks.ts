// The app or page a task belongs to, and how a web page can really open it. Pure, zero-DOM.
//
// What a page may launch (read in the sources, December 2026):
// - An ordinary https link opens the app when the site and the app vouch for each other, else the site. That holds on
//   Android and iPhone, so it never does nothing. Every site below was looked up in Google's asset-links service; the
//   ones marked `site` have no app of their own there and open as a page.
// - AnkiDroid takes one link from a browser: anki://x-callback-url/browser, its list of cards. Its start screen is not
//   open to browsers (no BROWSABLE category, which Chrome always asks for). Chrome opens the fallback without the app.
// - AnkiMobile (iPhone) takes anki://x-callback-url/sync. iOS has no fallback for such a link, so the page offers one.
// - Anki on a computer takes no link at all: AnkiWeb instead.
import type { TagEntry } from './types'

export type Platform = 'android' | 'ios' | 'pc'
export interface Target {
  /** what the button says: "Open {name}" */
  name: string
  url: string
  app?: 'anki'
}
interface Known extends Target {
  /** how it is written in a task; whole words only */
  says: string
  /** hosts whose links get this name */
  hosts?: string[]
  site?: true
}

const ANKIWEB = 'https://ankiweb.net/decks'
const KNOWN: Known[] = [
  { name: 'Anki', says: 'anki|ankidroid|ankimobile|アンキ', url: ANKIWEB, app: 'anki' },
  { name: 'AnkiWeb', says: 'ankiweb', url: ANKIWEB, hosts: ['ankiweb.net'], site: true },
  {
    name: 'YouTube Music',
    says: 'youtube music',
    url: 'https://music.youtube.com/',
    hosts: ['music.youtube.com'],
  },
  {
    name: 'YouTube',
    says: 'youtube|ユーチューブ',
    url: 'https://www.youtube.com/',
    hosts: ['youtube.com', 'youtu.be', 'm.youtube.com'],
  },
  {
    name: 'Duolingo',
    says: 'duolingo|デュオリンゴ',
    url: 'https://www.duolingo.com/learn',
    hosts: ['duolingo.com'],
  },
  { name: 'Bunpro', says: 'bunpro', url: 'https://bunpro.jp/', hosts: ['bunpro.jp'] },
  {
    name: 'WaniKani',
    says: 'wanikani',
    url: 'https://www.wanikani.com/',
    hosts: ['wanikani.com'],
    site: true,
  },
  { name: 'Memrise', says: 'memrise', url: 'https://app.memrise.com/', hosts: ['memrise.com'] },
  { name: 'Quizlet', says: 'quizlet', url: 'https://quizlet.com/', hosts: ['quizlet.com'] },
  { name: 'Busuu', says: 'busuu', url: 'https://www.busuu.com/', hosts: ['busuu.com'] },
  { name: 'Coursera', says: 'coursera', url: 'https://www.coursera.org/', hosts: ['coursera.org'] },
  { name: 'Udemy', says: 'udemy', url: 'https://www.udemy.com/', hosts: ['udemy.com'] },
  {
    name: 'Khan Academy',
    says: 'khan academy',
    url: 'https://www.khanacademy.org/',
    hosts: ['khanacademy.org'],
  },
  {
    name: 'Spotify',
    says: 'spotify|スポティファイ',
    url: 'https://open.spotify.com/',
    hosts: ['open.spotify.com'],
  },
  {
    name: 'Netflix',
    says: 'netflix|ネットフリックス|ネトフリ',
    url: 'https://www.netflix.com/',
    hosts: ['netflix.com'],
  },
  {
    name: 'Prime Video',
    says: 'prime video|プライムビデオ',
    url: 'https://www.primevideo.com/',
    hosts: ['primevideo.com'],
  },
  { name: 'Disney+', says: 'disney\\+|disney plus', url: 'https://www.disneyplus.com/' },
  {
    name: 'Crunchyroll',
    says: 'crunchyroll',
    url: 'https://www.crunchyroll.com/',
    hosts: ['crunchyroll.com'],
  },
  { name: 'Twitch', says: 'twitch', url: 'https://www.twitch.tv/', hosts: ['twitch.tv'] },
  { name: 'Kindle', says: 'kindle|キンドル', url: 'https://read.amazon.com/', hosts: ['read.amazon.com'] },
  { name: 'Goodreads', says: 'goodreads', url: 'https://www.goodreads.com/', hosts: ['goodreads.com'] },
  { name: 'Audible', says: 'audible', url: 'https://www.audible.com/', hosts: ['audible.com'] },
  { name: 'Strava', says: 'strava', url: 'https://www.strava.com/dashboard', hosts: ['strava.com'] },
  {
    name: 'Headspace',
    says: 'headspace',
    url: 'https://www.headspace.com/',
    hosts: ['headspace.com'],
  },
  {
    name: 'Gmail',
    says: 'gmail',
    url: 'https://mail.google.com/',
    hosts: ['mail.google.com'],
  },
  {
    name: 'Google Calendar',
    says: 'google calendar|googleカレンダー',
    url: 'https://calendar.google.com/',
    hosts: ['calendar.google.com'],
  },
  {
    name: 'Google Maps',
    says: 'google maps|googleマップ',
    url: 'https://maps.google.com/',
    hosts: ['maps.google.com', 'maps.app.goo.gl'],
  },
  {
    name: 'Google Docs',
    says: 'google docs|googleドキュメント',
    url: 'https://docs.google.com/',
    hosts: ['docs.google.com'],
  },
  { name: 'ChatGPT', says: 'chatgpt', url: 'https://chatgpt.com/', hosts: ['chatgpt.com'] },
  { name: 'GitHub', says: 'github', url: 'https://github.com/', hosts: ['github.com'] },
  { name: 'LinkedIn', says: 'linkedin', url: 'https://www.linkedin.com/', hosts: ['linkedin.com'] },
  { name: 'Todoist', says: 'todoist', url: 'https://app.todoist.com/', hosts: ['todoist.com'], site: true },
  { name: 'Notion', says: 'notion app|notion\\.so', url: 'https://www.notion.so/', hosts: ['notion.so'] },
]
// whole words in our letters; Japanese runs on without spaces, so "YouTubeを見る" counts
const wordOf = (says: string) => new RegExp('(^|[^a-z0-9])(?:' + says + ')(?![a-z0-9])', 'i')
const WORDS = KNOWN.map(k => ({ k, re: wordOf(k.says) }))
const NOT = /(?:^|\s)(?:no|not|without|avoid|quit|less|kein|keine|ohne|nicht)\s+(?:\S+\s+)?$/i

/** What somebody typed as a link, with https:// in front if it was left off. Undefined when it is none. */
export function toLink(typed: string): string | undefined {
  const s = typed.trim()
  if (!s || /\s/.test(s)) return undefined
  const full = /^https?:\/\//i.test(s) ? s : /^[a-z][a-z0-9+.-]*:/i.test(s) ? '' : 'https://' + s
  try {
    const u = new URL(full)
    return /^https?:$/.test(u.protocol) && /[^.]\.[^.]/.test(u.hostname) && !u.username ? full : undefined
  } catch {
    return undefined
  }
}
/** The page a link leads to, by its short name. */
export function nameOf(url: string): string {
  let host = ''
  try {
    host = new URL(url).hostname.replace(/^www\./, '')
  } catch {}
  return KNOWN.find(k => k.hosts?.includes(host))?.name || host
}
const linkTo = (url: string | undefined, name?: string): Target | null => {
  const u = url && toLink(url)
  return u ? { name: name || nameOf(u), url: u } : null
}
const linkIn = (text?: string) =>
  linkTo(text?.match(/https?:\/\/[^\s<>"'）」]+/i)?.[0].replace(/[.,;:!?)]+$/, ''))

/** The app a name mentions, the first one if there are more. "No YouTube" is none. */
export function appIn(text: string): Target | null {
  let best: { at: number; k: Known } | null = null
  for (const { k, re } of WORDS) {
    const m = re.exec(text),
      from = m ? m.index + m[1].length : 0
    if (
      !m ||
      NOT.test(text.slice(0, from)) ||
      /^\s*(?:を)?(?:見ない|しない|禁止|なし)/.test(text.slice(m.index + m[0].length))
    )
      continue
    if (!best || from < best.at) best = { at: from, k }
  }
  return best && { name: best.k.name, url: best.k.url, ...(best.k.app ? { app: best.k.app } : {}) }
}

export interface About {
  title: string
  note?: string
  /** id of its activity */
  activity?: string
  /** the link put on the task itself, or that of its tag (the book) */
  link?: string
  /** the name of that tag: "Open {the book}" says more than its address */
  linkName?: string
  /** a saved tag with the name of the book in its details */
  book?: TagEntry | null
  /** the links the person gave the activity */
  links?: { name: string; url: string }[]
}
/**
 * The one thing to open for a task, or null: its own link or its book's, then a link written in it, then the app its
 * name mentions, then its activity's.
 */
export function openFor(a: About): Target | null {
  return (
    linkTo(a.link, a.linkName) ||
    linkTo(a.book?.u, a.book?.t) ||
    linkIn(a.title) ||
    linkIn(a.note) ||
    appIn(a.title) ||
    (a.links?.length ? linkTo(a.links[0].url, a.links[0].name) : null) ||
    (a.activity === 'anki' || a.activity === 'youtube' ? appIn(a.activity) : null)
  )
}

export function platformOf(ua: string, touchPoints = 0): Platform {
  if (/android/i.test(ua)) return 'android'
  // an iPad says it is a Mac
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1)) return 'ios'
  return 'pc'
}
export interface Launch {
  name: string
  href: string
  /** set when the link goes straight to an app: where to go when nothing opens */
  web?: string
}
/** The link that works on this machine. */
export function launch(t: Target, on: Platform): Launch {
  if (t.app !== 'anki') return { name: t.name, href: t.url }
  if (on === 'android')
    return {
      name: 'Anki',
      href:
        'intent://x-callback-url/browser#Intent;scheme=anki;package=com.ichi2.anki;S.browser_fallback_url=' +
        encodeURIComponent(t.url) +
        ';end',
      web: t.url,
    }
  if (on === 'ios') return { name: 'Anki', href: 'anki://x-callback-url/sync', web: t.url }
  return { name: 'AnkiWeb', href: t.url }
}
