// What belongs to a task without being a task of its own: who came along, where it was, and things like a coffee.
// "Walk, get coffee, with Sam" is one task called Walk. People and places are tags of their own kind: they live in
// Settings.tags under WHO and PLACE, so a rename, a merge or a deletion reaches old days, sync and backups the same way.
// Pure: no storage, no DOM.
import { countIn, mentionIn } from './counters'
import type { Module, Value } from './format'
import { tagIdFor, tagIndex, entryId, asEntry } from './tags'
import type { Item, Linked, NameRef, Settings } from './types'

export { joinSaid, meanwhile, readDetail, splitName, type Known, type Said } from './said'

export const WHO = '@who',
  PLACE = '@place'
export type NameKind = typeof WHO | typeof PLACE
export const isNameKey = (key: string) => key === WHO || key === PLACE
type Book = Settings['tags']

const MAX_NAME = 60,
  MAX_PEOPLE = 20
/**
 * The lasting reference for a name somebody typed or an AI wrote. A name that was changed since still finds its person;
 * one that was deleted starts anew. `marks`: what was deleted (core/deleted.ts).
 */
export function nameRef(
  kind: NameKind,
  name: string,
  book: Book,
  marks: Record<string, number> = {},
): NameRef {
  const t = name.trim().slice(0, MAX_NAME),
    known = (book?.[kind] || []).map(asEntry).find(e => e.t.toLowerCase() === t.toLowerCase())
  if (known) return { id: entryId(kind, known), t: known.t }
  let id = tagIdFor(kind, t)
  const now = tagIndex(book).get(id)
  if (now) return { id: entryId(kind, now.e), t: now.e.t }
  while (marks['tag:' + id]) id = id.split('~')[0] + '~' + marks['tag:' + id].toString(36)
  return { id, t }
}
/** How a saved reference reads now: renamed or merged since, old days follow. */
export function nameNow(book: Book, r: NameRef): NameRef {
  const now = tagIndex(book).get(r.id)
  return now ? { id: entryId(now.key, now.e), t: now.e.t } : r
}
/** Two people who became one are one. */
export const unique = (refs: NameRef[]) => refs.filter((r, i) => refs.findIndex(x => x.id === r.id) === i)
export const peopleOf = (book: Book, it: { with?: NameRef[] }) =>
  unique((it.with || []).map(r => nameNow(book, r)))
export const placeOf = (book: Book, it: { place?: NameRef | null }) =>
  it.place ? nameNow(book, it.place) : undefined

const isRef = (x: unknown): x is NameRef =>
  !!x &&
  typeof x === 'object' &&
  typeof (x as NameRef).id === 'string' &&
  !!(x as NameRef).id &&
  typeof (x as NameRef).t === 'string' &&
  !!(x as NameRef).t.trim()
/** Only what has the right shape, from a file or an older save. */
export const cleanRefs = (x: unknown): NameRef[] =>
  Array.isArray(x)
    ? x
        .filter(isRef)
        .map(r => ({ id: r.id.slice(0, 80), t: r.t.slice(0, MAX_NAME) }))
        .slice(0, MAX_PEOPLE)
    : []
const isValue = (v: unknown): v is Value =>
  typeof v === 'string' ||
  (typeof v === 'number' && isFinite(v)) ||
  (Array.isArray(v) && v.every(s => typeof s === 'string'))
/** Things that go with a task: activity id → how many, with details. */
export function cleanLinked(x: unknown): Linked | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined
  const out: Linked = {}
  for (const [id, v] of Object.entries(x)) {
    const n = Number((v as { n?: unknown } | null)?.n)
    if (id === '__proto__' || !(n > 0) || !isFinite(n)) continue
    const values = Object.fromEntries(
      Object.entries((v as { values?: object }).values || {}).filter(([, y]) => isValue(y)),
    ) as Record<string, Value>
    out[id] = { n: Math.min(n, 1000), ...(Object.keys(values).length ? { values } : {}) }
  }
  return Object.keys(out).length ? out : undefined
}

export interface Thing {
  m: Module
  n: number
  values: Record<string, Value>
}
/**
 * The things a task has with it: put there, said in its words, or put right by hand. Counted by core/counters.ts, so
 * a coffee shown here is the coffee that counts. `own`: the activity the task is of.
 */
export function thingsOf(it: Item, mods: Module[], own: string, name?: string): Thing[] {
  return mods.flatMap(m => {
    if (m.id === own) return []
    const c =
      it.status === 'done' || it.counted?.[m.id] ? countIn(it, m, own, name) : mentionIn(it, m, own, name)
    return c && c.n > 0 ? [{ m, n: c.n, values: c.values }] : []
  })
}
/** Put a thing on a task, or take it off (`n` 0). What its own words say about it no longer counts then. */
export function setThing(it: Item, m: Module, n: number, own: string, values: Record<string, Value> = {}) {
  const drop = (k: 'linked' | 'counted') => {
    if (!it[k]?.[m.id]) return
    const { [m.id]: _gone, ...rest } = it[k]!
    if (Object.keys(rest).length) it[k] = rest
    else delete it[k]
  }
  drop('counted')
  drop('linked')
  if (n > 0) it.linked = { ...it.linked, [m.id]: { n, ...(Object.keys(values).length ? { values } : {}) } }
  else if (mentionIn(it, m, own)) it.counted = { ...it.counted, [m.id]: { n: 0 } }
}
