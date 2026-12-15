// Tags on leaves: a short label per task instance (e.g. the book for Reading) with an optional link (a Goodreads
// page, a reader, a playlist). Labels used before are saved per activity so they can be picked again.
// This is also where Reading's old built-in quick links live now: they are its first saved tags.
// Pure: no storage, no DOM.
import type { Item, TagEntry } from './types'
import { KIT } from './content'

/** Saved tags are kept per activity: its built-in kind, or its own title for custom ones. */
export const tagKey = (it: Item, title: string) => (it.extra || !it.k ? 't:' + title.trim().toLowerCase() : it.k)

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
