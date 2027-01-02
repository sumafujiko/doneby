// What an AI's answer did to a day: which tasks changed places, which are new, and how many details came. For the one line
// over the calm list of My day, and the marks in its rows. Pure.
import { ownNote } from './content'
import { isLaid, knownBy } from './honest'
import { topLevel } from './inside'
import type { Day, Item } from './types'

/** The fewest things that changed places, from one order to another: what isn't part of the longest run that stayed. */
export function movedIn(was: string[], now: string[]): string[] {
  const a = was.filter(x => now.includes(x)),
    b = now.filter(x => was.includes(x)),
    /** the longest run that is in both, from i and j on */
    best = a.map(() => b.map(() => 0)),
    at = (i: number, j: number) => best[i]?.[j] ?? 0
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i][j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1))
  const stayed = new Set<string>()
  for (let i = 0, j = 0; i < a.length && j < b.length;)
    if (a[i] === b[j]) {
      stayed.add(a[i])
      i++
      j++
    } else if (at(i + 1, j) > at(i, j + 1)) i++
    else j++
  return b.filter(x => !stayed.has(x))
}

export interface News {
  /** in another place, or at a time that was said */
  moved: string[]
  /** new tasks */
  fresh: string[]
  /** tasks that say more than before */
  more: string[]
  /** how many details came */
  details: number
  /** names of what went off the day */
  off: string[]
  /** tasks with another length, colour or state */
  other: string[]
  /** what nobody is sure of: the task and which detail of it ('' for its name) */
  unsure: [id: string, key: string][]
}
const details = (it: Item) =>
  [
    ...(it.with || []).map(r => 'with ' + r.id),
    it.place && 'at ' + it.place.id,
    ...Object.entries(it.linked || {}).map(([k, v]) => k + JSON.stringify(v)),
    ...Object.entries(it.values || {})
      .filter(([, v]) => v !== '' && v != null)
      .map(([k, v]) => k + ':' + v),
    ...(it.checks || []).map(c => '- ' + c.t),
    it.tag && '#' + it.tag,
    ownNote(it.d),
  ].filter((x): x is string => !!x)
const clock = (it: Item) =>
  it.status === 'done'
    ? knownBy(it, 's') === 'told'
      ? it.startAt
      : undefined
    : (it.at ?? (isLaid(it) ? undefined : it.around))

export function newsOf(was: Day, now: Day, guessed: Map<string, string[]> = new Map()): News {
  const here = (d: Day) => d.items.filter(i => !i.draft && i.status !== 'dropped'),
    old = new Map(here(was).map(i => [i.id, i])),
    ids = (d: Day) =>
      topLevel(d.items)
        .filter(i => !i.draft && i.status === 'todo')
        .map(i => i.id),
    n: News = {
      moved: movedIn(ids(was), ids(now)),
      fresh: [],
      more: [],
      details: 0,
      off: [],
      other: [],
      unsure: [],
    }
  for (const it of here(now)) {
    const o = old.get(it.id),
      // what goes on during another task shows in the row of that one
      row = (d: Day, i: Item): string => (i.parent && d.items.some(x => x.id === i.parent) ? i.parent : i.id)
    for (const g of guessed.get(it.id) || [])
      // its name is only asked about when the answer gave it that name
      if (g.startsWith('unconfirmed') && (g.includes(':') || !o || o.t !== it.t))
        n.unsure.push([it.id, g.split(':')[1] ?? ''])
    if (!o) {
      if (row(now, it) !== it.id) {
        n.details++
        if (!n.more.includes(it.parent!)) n.more.push(it.parent!)
      } else n.fresh.push(it.id)
      continue
    }
    old.delete(it.id)
    const had = details(o),
      more = details(it).filter(x => !had.includes(x)).length
    if (more) n.more.push(it.id)
    n.details += more
    if (n.moved.includes(it.id)) continue
    if (clock(it) !== clock(o) || (o.parent || '') !== (it.parent || '')) {
      const at = row(now, it)
      if (!n.moved.includes(at)) n.moved.push(at)
    } else if (!more && (o.m !== it.m || (o.prio ?? '') !== (it.prio ?? '') || o.status !== it.status))
      n.other.push(it.id)
  }
  n.off = [...old.values()].map(i => i.t)
  n.more = [...new Set(n.more)]
  return n
}
