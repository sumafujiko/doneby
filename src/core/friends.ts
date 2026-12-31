// Usernames and the card friends see: username, icon, theme, level and trophies by tier. Nothing else about a person
// is ever put in it. The same limits stand in firestore.rules, which is what holds; here they make good messages.
// Pure, zero-DOM.

export interface Card {
  name: string
  /** one of the app's own profile icons, or '' for none; never a photo */
  icon: string
  theme: string
  level: number
  bronze: number
  silver: number
  gold: number
  platinum: number
}

const RESERVED = ['admin', 'administrator', 'doneby', 'support', 'help', 'official', 'moderator', 'system']

/** What somebody typed, as a username: small letters, a full-width １ from a Japanese keyboard as 1, no @ in front. */
export const cleanName = (typed: string) => typed.normalize('NFKC').trim().replace(/^@/, '').toLowerCase()

/** What is wrong with a (clean) username, in words for `tx`; '' when it is fine. */
export function nameProblem(name: string): string {
  if (/[^a-z0-9_]/.test(name)) return 'Only letters a to z, digits and _.'
  if (name.length < 3) return 'At least 3 characters.'
  if (name.length > 20) return 'At most 20 characters.'
  if (RESERVED.includes(name)) return 'This name is taken.'
  return ''
}

const count = (n: unknown, max: number, min = 0) =>
  typeof n === 'number' && isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : min
const word = (s: unknown) => (typeof s === 'string' && /^[a-z0-9-]{1,24}$/.test(s) ? s : '')

/** A card from the cloud or for it: only the agreed fields, each within its limits. */
export function cardOf(x: unknown): Card {
  const c = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof Card, unknown>>
  return {
    name: typeof c.name === 'string' && !nameProblem(c.name) ? c.name : '',
    icon: word(c.icon),
    theme: word(c.theme) || 'doneby',
    level: count(c.level, 50, 1),
    bronze: count(c.bronze, 100000),
    silver: count(c.silver, 100000),
    gold: count(c.gold, 100000),
    platinum: count(c.platinum, 100000),
  }
}
export const sameCard = (a: Card, b: Card) => (Object.keys(a) as (keyof Card)[]).every(k => a[k] === b[k])

/** One pair of people. Each pair has one document, whoever asked. */
export interface Link {
  users: string[]
  from: string
  to: string
  fromName: string
  toName: string
  state: 'asked' | 'friends'
}
export const pairId = (a: string, b: string) => (a < b ? a + '_' + b : b + '_' + a)
export const newLink = (from: string, to: string, fromName: string, toName: string): Link => ({
  users: [from, to].sort(),
  from,
  to,
  fromName,
  toName,
  state: 'asked',
})
export const otherOf = (l: Link, me: string) => (l.from === me ? l.to : l.from)
export const otherName = (l: Link, me: string) => (l.from === me ? l.toName : l.fromName)

/** My people: who asks me, my friends, and whom I asked; each by name. */
export function sortLinks(links: Link[], me: string) {
  const by = (f: (l: Link) => boolean) =>
    links.filter(f).sort((a, b) => (otherName(a, me) < otherName(b, me) ? -1 : 1))
  return {
    asking: by(l => l.state === 'asked' && l.to === me),
    friends: by(l => l.state === 'friends'),
    asked: by(l => l.state === 'asked' && l.from === me),
  }
}
