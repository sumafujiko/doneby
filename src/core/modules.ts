// Modules: the leaves on the spine, in the doneby format.
// Layers: built-in (content.ts) → user (settings.mods, from imports or "save as module"). A user module with the
// same id as a built-in one overrides its definition (name, fields…); the card key `k` of built-ins never changes.
import type { Field, Module, RarityName, SizeName, Value } from './format'
import type { CardTpl, Day, Item, Size } from './types'
import { COFFEE_FIELDS, COFFEE_WORDS } from './coffee'
import { ownNote, CATS, DEF, EXTRAS, FREE_TIME_CATS, KIT, OLD_NAMES } from './content'
import { countDay, tally } from './counters'
import { isFreeTime } from './freetime'
import { S } from './state'
import { NAMES } from './names'
import { title } from './plan'

export const sizeName = (w?: Size): SizeName =>
  w === 'minor' ? 'small' : w === 'mid' ? 'medium' : w === 'xl' ? 'anchor' : 'big'
export const sizeOf = (s?: SizeName): Size | undefined =>
  s === 'small' ? 'minor' : s === 'medium' ? 'mid' : s === 'big' ? 'major' : s === 'anchor' ? 'xl' : undefined

/** A module id from a name: "Fun reading" → "fun-reading". */
export const slug = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\ufe00-\ufe0f]/g, '') // é and ü become e and u; other marks (ガ) belong to their letter
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '') || 'activity'

// fields (settings/tags) of the built-in modules
const book: Field = { key: 'book', label: 'Book', type: 'text' }
export const FIELDS: Record<string, Field[]> = {
  read: [book],
  'fun-reading': [book],
  gym: [{ key: 'focus', label: 'Focus', type: 'text' }],
  run: [{ key: 'distance', label: 'Distance', type: 'number', unit: 'km' }],
  coffee: COFFEE_FIELDS,
  water: [{ key: 'amount', label: 'Amount', type: 'number', unit: 'ml' }],
  alcohol: [
    { key: 'where', label: 'Where', type: 'text' },
    { key: 'spend', label: 'Spent', type: 'number', unit: '€' },
  ],
  meal: [{ key: 'dish', label: 'Dish', type: 'text' }],
  anki: [{ key: 'deck', label: 'Deck', type: 'text' }],
  'language-output': [
    { key: 'language', label: 'Language', type: 'text' },
    { key: 'topic', label: 'Topic', type: 'text' },
  ],
  'project-work': [{ key: 'project', label: 'Project', type: 'text' }],
  'job-search': [{ key: 'applications', label: 'Applications', type: 'number' }],
  exercise: [{ key: 'focus', label: 'Focus', type: 'text' }],
}

let builtins: Module[] | null = null
/** Build them again (their names follow the app's language). */
export const resetBuiltins = () => void (builtins = null)
export function builtinModules(): Module[] {
  if (builtins) return builtins
  const fromDef = Object.entries(DEF).map(([id, d]): Module =>
    clean({
      id,
      name: d.t,
      icon: d.ic,
      size: sizeName(d.w),
      minutes: d.m,
      type: d.type,
      kind: d.kind,
      rarity: (d.rar as RarityName | undefined) || 'steady',
      reps: d.reps,
      description: d.d || undefined,
      smaller: d.s ? { name: d.s[0], minutes: d.s[1] } : undefined,
      links: KIT[id] ? KIT[id].map(([name, url]) => ({ name, url })) : undefined,
      fields: FIELDS[id],
    }),
  )
  const fromExtras = EXTRAS.map((x): Module =>
    clean({
      id: x.id || slug(x.t),
      name: x.t,
      icon: x.ic,
      size: sizeName(x.w),
      minutes: x.m,
      type: x.type,
      kind: x.kind,
      rarity: (x.rar as RarityName | undefined) || (x.kind === 'fill' ? 'routine' : 'steady'),
      reps: x.reps,
      goal: x.goal,
      unit: x.unit,
      description: x.d || undefined,
      fields: FIELDS[x.id || slug(x.t)],
      words: x.id === 'coffee' ? COFFEE_WORDS : undefined,
    }),
  )
  return (builtins = fromDef.concat(fromExtras))
}

export const userModules = (): Module[] => S.set.mods || []

/** All modules, user ones overriding built-ins with the same id. */
export function allModules(): Module[] {
  const u = userModules(),
    ids = new Set(u.map(m => m.id))
  return builtinModules()
    .filter(m => !ids.has(m.id))
    .concat(u)
}
export const findModule = (id?: string) =>
  id ? userModules().find(m => m.id === id) || builtinModules().find(m => m.id === id) : undefined
export const isBuiltinExtra = (id: string) => EXTRAS.some(x => x.id === id)
/** A user module's own entry (an override of a built-in, or a new one). */
export const userModule = (id?: string) => (id ? userModules().find(m => m.id === id) : undefined)

/**
 * The activities that count themselves wherever they are mentioned (core/counters.ts). A coffee activity changed before
 * it had words, or details, keeps its changes and gets the built-in ones.
 */
export function counters(): Module[] {
  return allModules().flatMap(m => {
    const own = userModule(m.id) && builtinModules().find(b => b.id === m.id),
      words = m.words ?? own?.words
    return words?.length ? [{ ...m, words, fields: m.fields ?? own?.fields }] : []
  })
}
export const counterOf = (id: string) => counters().find(m => m.id === id)
const WHO = { id: moduleIdOf, name: (it: Item) => title(it) }
/** What an activity was counted as on a day. */
export const countedOn = (d: Day, m: Module) => tally(countDay(d, m, WHO), m)
/** How many coffees a day had, wherever they are written down. */
export function coffeesOn(d: Day | undefined | null): number {
  const m = d && counterOf('coffee')
  return m ? countedOn(d, m).n : d?.coffee?.length || 0
}

/** The card template a module makes: built-in card keys stay, other modules use their id as the key. */
export const moduleTemplate = (m: Module): CardTpl => ({
  k: isBuiltinExtra(m.id) ? EXTRAS.find(x => x.id === m.id)!.k : m.id,
  t: m.name,
  m: m.minutes,
  w: sizeOf(m.size) || 'mid',
  ic: m.icon || '',
  reps: m.reps,
  type: m.type,
  kind: m.kind ?? builtinKind(m.id),
  goal: m.goal,
  unit: m.unit,
  d: ownNote(m.description),
  extra: !DEF[m.id],
})

/** The kind of time a built-in activity has. */
export const builtinKind = (id: string) => builtinModules().find(m => m.id === id)?.kind

/** Something for the free time anyway: what fills a gap, resting, and everything on a screen. */
export const freeByNature = (it: Item) =>
  it.kind === 'fill' ||
  isFreeTime(it) ||
  CATS.some(([cat, ids]) => FREE_TIME_CATS.has(cat) && ids.includes(moduleIdOf(it)))

/** Remove a user module (a built-in it overrode comes back). */
export function removeUserModule(id: string) {
  S.set.mods = userModules().filter(m => m.id !== id)
}

/** The built-in extra with this name, in any of the app's languages (tasks keep the name they were added with). */
const LEGACY_EXTRA_NAMES: Record<string, string[]> = {
  games: ['Free time: games', '自由時間：ゲーム', 'Freizeit: Spielen'],
}
const EXTRA_NAMES = EXTRAS.filter(x => !x.k || LEGACY_EXTRA_NAMES[x.id || '']).map(x => ({
  id: x.id,
  names: [x.t, ...(LEGACY_EXTRA_NAMES[x.id || ''] || []), ...(OLD_NAMES[x.id || ''] || [])].flatMap(n => [
    n,
    ...(NAMES[n] || []),
  ]),
}))
const extraId = (name: string) => EXTRA_NAMES.find(x => x.names.includes(name))?.id

/** Which module a card belongs to. */
export function moduleIdOf(it: Item): string {
  if (DEF[it.k]) return it.k
  if (it.k && it.k !== 'c') return it.k
  return extraId(it.t) || userModules().find(m => m.name === title(it))?.id || slug(title(it))
}

/** The built-in activity that had this name before. */
export const oldNamed = (name: string) =>
  Object.entries(OLD_NAMES).find(([, l]) => l.some(n => slug(n) === slug(name)))?.[0]

const ANY_NAMES = [
  ...Object.entries(DEF).map(([id, d]) => ({ id, t: d.t })),
  ...EXTRAS.map(x => ({ id: x.k || x.id || '', t: x.t })),
]
/** The built-in activity with this name in any of the app's languages: an answer in English to a Japanese day. */
export function builtInNamed(name: string) {
  const s = slug(name)
  return ANY_NAMES.find(x => [x.t, ...(NAMES[x.t] || [])].some(n => slug(n) === s))?.id
}

/** The fields to show for a card: its module's, plus any values it has that no field describes. */
export function fieldsFor(it: Item): Field[] {
  const f = (findModule(moduleIdOf(it))?.fields || []).slice()
  for (const k of Object.keys(it.values || {}))
    if (!f.some(x => x.key === k))
      f.push({ key: k, label: k, type: Array.isArray(it.values![k]) ? 'tags' : 'text' })
  return f
}

/** A card's values as short text: "Example Book · 5 km". */
export function valueText(it: Item): string {
  const v = it.values || {},
    f = fieldsFor(it)
  return Object.keys(v)
    .map(k => {
      const x: Value = v[k],
        unit = f.find(y => y.key === k)?.unit
      const s = Array.isArray(x) ? x.join(', ') : String(x)
      return s && unit ? s + ' ' + unit : s
    })
    .filter(Boolean)
    .join(' · ')
}

/** Add or replace user modules (by id). */
export function saveUserModules(mods: Module[]) {
  // a colour that is chosen here counts, and not the one that was remembered before
  const was = (id: string) => userModules().find(m => m.id === id)?.rarity,
    chosen = mods.filter(m => m.rarity && m.rarity !== was(m.id)).map(m => m.id)
  if (S.set.colours && chosen.some(id => id in S.set.colours!))
    S.set.colours = Object.fromEntries(Object.entries(S.set.colours).filter(([id]) => !chosen.includes(id)))
  const have = userModules().filter(m => !mods.some(n => n.id === m.id))
  S.set.mods = have.concat(mods.map(m => JSON.parse(JSON.stringify(m))))
}

export { ensureGoodreadsLink } from './content'

/** Drop undefined keys so exported JSON stays tidy. */
function clean<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k]
  return o
}
