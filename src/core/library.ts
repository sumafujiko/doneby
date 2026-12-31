// Activity library helpers: grouping, search, favourites, and recents. Pure, zero DOM.
import { CATS, DEF, EXTRAS, FREE_TIME_CATS, OLD_NAMES } from './content'
import { moduleIdOf } from './modules'
import { NAMES } from './names'
import type { CardTpl, Day } from './types'

const MAX_RECENT = 8

/** The stable activity id for a template (built-in key/id, user module id, or title-based fallback). */
export function templateId(t: CardTpl): string {
  if (t.k && t.k !== 'c') return t.k
  if (t.id) return t.id
  const extra = EXTRAS.find(x => x.t === t.t || OLD_NAMES[x.id || '']?.includes(t.t))
  if (extra?.id) return extra.id
  return 't:' + t.t.trim().toLowerCase()
}

/** Category group name for a built-in activity id, or 'Other' if ungrouped / custom. */
export function activityGroup(id: string): string {
  for (const [group, ids] of CATS) {
    if (ids.includes(id)) return group
  }
  return 'Other'
}

/** True when a built-in activity belongs to a free-time group (Rest, Screens). */
export function isFreeTimeActivity(id: string): boolean {
  return FREE_TIME_CATS.has(activityGroup(id))
}

/** Toggle an activity id in the favourites list (returns a new deduplicated array). */
export function toggleFavourite(favs: string[] | undefined, id: string): string[] {
  const cur = (favs || []).filter(Boolean)
  if (cur.includes(id)) return cur.filter(x => x !== id)
  return [id, ...cur]
}

/** Record an activity id as most recently used (front of list, unique, capped). */
export function recordRecent(recent: string[] | undefined, id: string, max = MAX_RECENT): string[] {
  if (!id) return recent || []
  const cur = (recent || []).filter(x => x && x !== id)
  return [id, ...cur].slice(0, max)
}

/**
 * Derive recent activity ids: explicit `settingsRecent` first, topped up from saved days
 * (newest day first) so users with existing history see recent activities right away.
 */
export function deriveRecent(settingsRecent: string[] | undefined, days: Day[], max = MAX_RECENT): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const push = (id: string) => {
    if (!id || seen.has(id) || out.length >= max) return
    seen.add(id)
    out.push(id)
  }
  for (const id of settingsRecent || []) push(id)
  if (out.length < max) {
    const sorted = [...days].sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0))
    for (const d of sorted) {
      for (let i = (d.items?.length || 0) - 1; i >= 0; i--) {
        const it = d.items[i]
        if (!it || it.draft) continue
        push(moduleIdOf(it))
        if (out.length >= max) break
      }
      if (out.length >= max) break
    }
  }
  return out
}

/** Searchable text for an activity: current title, id, English/Japanese/German names, group name, and note. */
function searchBlob(id: string, title: string, desc?: string): string {
  const group = activityGroup(id)
  const parts: string[] = [title, id, group, ...(NAMES[group] || []), desc || '']
  const def = DEF[id]
  if (def) parts.push(def.t, ...(NAMES[def.t] || []))
  const ex = EXTRAS.find(x => x.id === id)
  if (ex) parts.push(ex.t, ...(NAMES[ex.t] || []))
  return parts.join(' ').toLowerCase()
}

/** Case-insensitive search & optional category filter over any list of activities. */
export function filterActivities<T>(
  list: T[],
  getId: (x: T) => string,
  getTitle: (x: T) => string,
  query: string,
  groupFilter?: string,
  getDesc?: (x: T) => string | undefined,
): T[] {
  const q = query.trim().toLowerCase()
  const terms = q ? q.split(/\s+/).filter(Boolean) : []
  return list.filter(item => {
    const id = getId(item)
    if (groupFilter && groupFilter !== 'all' && activityGroup(id) !== groupFilter) return false
    if (!terms.length) return true
    const blob = searchBlob(id, getTitle(item), getDesc?.(item))
    return terms.every(term => blob.includes(term))
  })
}

/** Group activities in canonical `CATS` order (omitting empty groups; ungrouped items go into 'Other'). */
export function groupActivities<T>(list: T[], getId: (x: T) => string): { group: string; items: T[] }[] {
  const byGroup = new Map<string, T[]>()
  for (const [g] of CATS) byGroup.set(g, [])
  const other: T[] = []
  for (const item of list) {
    const g = activityGroup(getId(item))
    const bucket = byGroup.get(g)
    if (bucket) bucket.push(item)
    else other.push(item)
  }
  const out: { group: string; items: T[] }[] = []
  for (const [g, items] of byGroup) {
    if (items.length) out.push({ group: g, items })
  }
  if (other.length) out.push({ group: 'Other', items: other })
  return out
}
