// The books, films and projects somebody had lately, for the tasks that are on the day now: an AI gets them, so that a
// title dictation made a mess of is recognised, and My day offers them where a title is not confirmed. Pure.
import { kindOf } from './filter'
import { fieldsFor } from './modules'
import { title } from './plan'
import { asEntry } from './tags'
import type { Day, Item, Settings } from './types'

/** Which detail an activity is about when it has no field for it. */
const ABOUT: Record<string, string> = {
  brk: 'dish',
  lunch: 'dish',
  dinner: 'dish',
  cooking: 'dish',
  tv: 'film',
  games: 'game',
  podcast: 'podcast',
}
/** "book" for reading, "film" for TV: the detail that has a title. */
export const titleField = (it: Item): string | undefined =>
  fieldsFor(it).find(f => f.type === 'text')?.key ?? ABOUT[kindOf(it)]
const key = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** The last few titles for this task, newest first: of the same detail, in whatever activity, and its saved tags. */
export function titlesFor(it: Item, days: Day[], tags?: Settings['tags'], max = 5): string[] {
  const field = titleField(it),
    kind = kindOf(it),
    out = new Map<string, string>(),
    add = (v: unknown) => {
      const t = typeof v === 'string' ? v.trim() : ''
      if (t && key(t) && !out.has(key(t))) out.set(key(t), t.slice(0, 80))
    }
  for (const d of [...days].sort((a, b) => (a.date < b.date ? 1 : -1))) {
    if (out.size >= max) break
    for (const i of d.items) {
      if (i.status === 'dropped' || i.draft) continue
      if (field) add(i.values?.[field])
      if (kindOf(i) === kind) add(i.tag)
    }
  }
  for (const t of tags?.[kind] || []) add(asEntry(t).t)
  return [...out.values()].slice(0, max)
}
/** For everything on the day that has one: "Reading · book: …". Each list once. */
export function titlesOn(items: Item[], days: Day[], tags?: Settings['tags']) {
  const seen = new Set<string>()
  return items.flatMap((it): { name: string; field: string; titles: string[] }[] => {
    const field = titleField(it) ?? '',
      on = kindOf(it)
    if (it.status === 'dropped' || it.draft || seen.has(on)) return []
    seen.add(on)
    const titles = titlesFor(it, days, tags)
    return titles.length ? [{ name: title(it), field, titles }] : []
  })
}

/** How much two titles sound alike, 0 to 1: by their pairs of letters. */
export function alike(a: string, b: string): number {
  const pairs = (s: string) => {
      const t = key(s).replace(/^(?:the|a|an|der|die|das) /, ''),
        l = [...t.replace(/ /g, '')]
      return l.length < 2 ? l : l.slice(1).map((c, i) => l[i] + c)
    },
    x = pairs(a),
    y = pairs(b),
    left = y.slice()
  if (!x.length || !y.length) return 0
  const same = x.filter(p => {
    const i = left.indexOf(p)
    return i >= 0 && left.splice(i, 1)
  }).length
  return (2 * same) / (x.length + y.length)
}
/** What was heard could be one of these: the most alike first, the rest as it was (newest first). */
export const closest = (heard: string, titles: string[]): string[] =>
  titles
    .filter(t => key(t) !== key(heard))
    .map((t, i) => ({ t, i, n: alike(heard, t) }))
    .sort((a, b) => b.n - a.n || a.i - b.i)
    .map(x => x.t)
