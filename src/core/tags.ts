// Tags on leaves: a short label per task instance (e.g. the book for Reading) with an optional link (a Goodreads
// page, a reader, a playlist). Labels used before are saved per activity so they can be picked again.
// This is also where Reading's old built-in quick links live now: they are its first saved tags.
// Pure: no storage, no DOM.
import type { DayEvent } from './events'
import type { Item, TagEntry } from './types'
import { KIT, SUGGESTED_TAGS } from './content'

/** Saved tags are kept per activity: its built-in kind, or its own title for custom ones. */
export const tagKey = (it: Item, title: string) =>
  it.extra || !it.k ? 't:' + title.trim().toLowerCase() : it.k

const MAX_SAVED = 300

/** Older saves kept plain strings: read both. */
export const asEntry = (x: string | TagEntry): TagEntry => (typeof x === 'string' ? { t: x } : x)

/** Suggested quick tags and links shipped with an activity. */
export function suggestedTags(k: string | undefined): TagEntry[] {
  if (!k) return []
  if (SUGGESTED_TAGS[k]) return SUGGESTED_TAGS[k].map(x => (x.u ? { t: x.t, u: x.u } : { t: x.t }))
  return (KIT[k] || []).map(([t, u]) => ({ t, u }))
}

/** An activity's saved tags; before any are saved, its suggested quick tags & links (e.g. Reading: reader, lo-fi). */
export function savedTags(saved: (string | TagEntry)[] | undefined, k: string | undefined): TagEntry[] {
  if (saved) return saved.map(asEntry)
  return suggestedTags(k)
}

/** Saved tags first, followed by any suggested quick tags/links not already saved (case-insensitive dedup). */
export function quickTagsFor(saved: (string | TagEntry)[] | undefined, k: string | undefined): TagEntry[] {
  const mine = saved ? saved.map(asEntry) : []
  const seen = new Set(mine.map(x => x.t.trim().toLowerCase()))
  const extra = suggestedTags(k).filter(x => !seen.has(x.t.trim().toLowerCase()))
  return mine.concat(extra)
}

/** Only http(s) links are kept. */
export const cleanUrl = (u: string | undefined) => {
  const s = (u || '').trim()
  return /^https?:\/\/\S+$/i.test(s) ? s : undefined
}

// ---- ids: a tag keeps its id when it is renamed, so old days follow ----
/** The id a tag has from its activity and first name alone. The same on every device, also for tags saved before ids. */
export function tagIdFor(key: string, label: string): string {
  const s = key + '|' + label.trim().toLowerCase()
  let a = 0xdeadbeef,
    b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return 'g' + (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
/** The id of a saved tag. */
export const entryId = (key: string, e: string | TagEntry) =>
  (typeof e !== 'string' && e.id) || tagIdFor(key, asEntry(e).t)
/** The id of the tag on a task, or undefined. */
export const itemTagId = (it: Item) => (it.tag ? it.tagId || tagIdFor(tagKey(it, it.t), it.tag) : undefined)
/** The ids a tag in the history may have: older events only know its label. */
export function historyTagIds(s: {
  tag?: string
  tagId?: string
  activity?: string
  name?: string
}): string[] {
  if (s.tagId) return [s.tagId]
  if (!s.tag) return []
  return [s.activity || '', 't:' + (s.name || '').trim().toLowerCase()].map(k => tagIdFor(k, s.tag!))
}
export const eventTagIds = (e: DayEvent) =>
  historyTagIds({ tag: e.data?.tag, tagId: e.data?.tagId, activity: e.activity, name: e.name })

type Book = Record<string, (string | TagEntry)[]> | undefined
const indexes = new WeakMap<object, Map<string, { key: string; e: TagEntry }>>()
/** Every saved tag by id, also by the ids of tags merged into it. */
export function tagIndex(book: Book) {
  if (!book) return new Map<string, { key: string; e: TagEntry }>()
  let m = indexes.get(book)
  if (m) return m
  m = new Map()
  const all = Object.entries(book).flatMap(([key, list]) => list.map(x => ({ key, e: asEntry(x) })))
  for (const x of all) if (!m.has(entryId(x.key, x.e))) m.set(entryId(x.key, x.e), x)
  for (const x of all) for (const id of x.e.ids || []) m.set(id, x)
  indexes.set(book, m)
  return m
}
/** How the tag of a task reads now: renamed or merged since, old days follow. Null without a tag. */
export function tagOf(book: Book, it: Item): TagEntry | null {
  if (!it.tag) return null
  const id = itemTagId(it)!,
    now = tagIndex(book).get(id)
  if (!now) return { t: it.tag, u: it.tagUrl, id }
  return { t: now.e.t, u: now.e.u || it.tagUrl, id: entryId(now.key, now.e) }
}
/** The same for what the history says about a task. */
export function tagInHistory(
  book: Book,
  s: { tag?: string; tagId?: string; activity?: string; name?: string },
) {
  if (!s.tag) return null
  const ids = historyTagIds(s),
    now = ids.map(id => tagIndex(book).get(id)).find(Boolean)
  return now
    ? { t: now.e.t, u: now.e.u, id: entryId(now.key, now.e) }
    : { t: s.tag, u: undefined, id: ids[0] }
}

/** An activity's tags with `e` used last: a new one, or a known one with its new link. Known tags keep their id. */
export function useTag(
  list: TagEntry[],
  key: string,
  e: TagEntry,
  taken: (id: string) => boolean,
): { list: TagEntry[]; entry: TagEntry } {
  const t = e.t.trim(),
    same = (x: TagEntry) => x.t.toLowerCase() === t.toLowerCase(),
    known = list.find(same)
  let id = known ? entryId(key, known) : tagIdFor(key, t)
  // the id its name gives belongs to a tag that was renamed, merged or deleted: this one is new
  if (!known && taken(id)) id += '~' + Date.now().toString(36)
  const entry: TagEntry = { t, ...(e.u ? { u: e.u } : {}), id, ...(known?.ids ? { ids: known.ids } : {}) }
  return { list: [entry, ...list.filter(x => !same(x))].slice(0, MAX_SAVED), entry }
}

/** Rename a tag everywhere. To a name another tag of the activity has: the two become one. */
export function renameTag(list: (string | TagEntry)[], key: string, id: string, name: string): TagEntry[] {
  const t = name.trim(),
    all = list.map(asEntry),
    e = all.find(x => entryId(key, x) === id)
  if (!t || !e) return all
  const other = all.find(x => x !== e && x.t.toLowerCase() === t.toLowerCase())
  if (other) return mergeTag(all, key, id, entryId(key, other))
  return all.map(x => (x === e ? { ...x, id, t } : x))
}
/** Make `from` part of `into`: tasks with either read as `into`. */
export function mergeTag(list: (string | TagEntry)[], key: string, from: string, into: string): TagEntry[] {
  const all = list.map(asEntry),
    a = all.find(x => entryId(key, x) === from),
    b = all.find(x => entryId(key, x) === into)
  if (!a || !b || a === b) return all
  const ids = [...new Set([...(b.ids || []), from, ...(a.ids || [])])]
  const u = b.u || a.u
  return all.filter(x => x !== a).map(x => (x === b ? { ...b, id: into, ids, ...(u ? { u } : {}) } : x))
}
/** Every id a tag answers to: what has to go when it is deleted. */
export const allIds = (key: string, e: TagEntry) => [entryId(key, e), ...(e.ids || [])]
