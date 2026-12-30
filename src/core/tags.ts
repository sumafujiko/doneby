// Tags on leaves: a short label per task instance (e.g. the book for Reading) with an optional link (a Goodreads
// page, a reader, a playlist). Labels used before are saved per activity so they can be picked again.
// This is also where Reading's old built-in quick links live now: they are its first saved tags.
// Pure: no storage, no DOM.
import type { DayEvent } from './events'
import type { Item, TagEntry } from './types'
import { KIT } from './content'

/** Saved tags are kept per activity: its built-in kind, or its own title for custom ones. */
export const tagKey = (it: Item, title: string) =>
  it.extra || !it.k ? 't:' + title.trim().toLowerCase() : it.k

const MAX_SAVED = 20

/** Older saves kept plain strings: read both. */
export const asEntry = (x: string | TagEntry): TagEntry => (typeof x === 'string' ? { t: x } : x)

/** An activity's saved tags; before any are saved, its built-in links (Reading: reader, lo-fi). */
export function savedTags(saved: (string | TagEntry)[] | undefined, k: string | undefined): TagEntry[] {
  if (saved) return saved.map(asEntry)
  return (k && KIT[k] ? KIT[k] : []).map(([t, u]) => ({ t, u }))
}

/** Only http(s) links are kept. */
export const cleanUrl = (u: string | undefined) => {
  const s = (u || '').trim()
  return /^https?:\/\/\S+$/i.test(s) ? s : undefined
}

/** `list` with `e` moved to the front (added if new), unique by label (case-insensitive), at most 20. */
export function rememberTag(list: TagEntry[], e: TagEntry): TagEntry[] {
  const t = e.t.trim()
  if (!t) return list
  const entry: TagEntry = e.u ? { t, u: e.u } : { t }
  return [entry, ...list.filter(x => x.t.toLowerCase() !== t.toLowerCase())].slice(0, MAX_SAVED)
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
/** The ids the tag of a history event may have: older events only know its label. */
export function eventTagIds(e: DayEvent): string[] {
  const d = e.data || {}
  if (d.tagId) return [String(d.tagId)]
  if (!d.tag) return []
  return [e.activity || '', 't:' + (e.name || '').trim().toLowerCase()].map(k => tagIdFor(k, String(d.tag)))
}
