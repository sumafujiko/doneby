// Tags on leaves: a short label per task instance (e.g. the book for Reading), with the labels used before saved
// per activity so they can be picked again. Pure: no storage, no DOM.
import type { Item } from './types'

/** Saved tags are kept per activity: its built-in kind, or its own title for custom ones. */
export const tagKey = (it: Item, title: string) => (it.extra || !it.k ? 't:' + title.trim().toLowerCase() : it.k)

const MAX_SAVED = 20

/** `list` with `tag` moved to the front (added if new), case-insensitively unique, at most 20. */
export function rememberTag(list: string[] | undefined, tag: string): string[] {
  const t = tag.trim()
  if (!t) return list || []
  return [t, ...(list || []).filter(x => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX_SAVED)
}
