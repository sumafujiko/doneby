// The shelf for planning another day: what is already there to use. The last plan (and today's, for a later day), saved
// days, what is done often, bundles. Only what was planned is taken over, never ticks, times or what was logged
// (core/plans.ts templatesOf). Pure: the days come from the caller.
import { addAtEnd } from './addPlace'
import { putInto } from './bundle'
import { oftenDone } from './handover'
import { mkAll } from './plan'
import { expandGroupTemplates, templatesOf, type SavedPlan, type TreeGroup } from './plans'
import type { CardTpl, Day, Item } from './types'

export interface ShelfThing {
  id: string
  name: string
  ic?: string
  /** what goes on the day; more than one for a whole plan */
  tpls: CardTpl[]
  /** a whole plan brings its named parts of the day, when the day has none */
  blocks?: Day['blocks']
}
export interface ShelfRow {
  id: 'plan' | 'saved' | 'often' | 'bundles'
  /** the day a plan is from */
  date?: string
  things: ShelfThing[]
}
export interface ShelfFrom {
  days: Day[]
  plans?: SavedPlan[]
  /** the usual day from Settings */
  usual?: CardTpl[] | null
  groups?: TreeGroup[]
  /** the day being planned, and today */
  on: string
  today: string
}

const planOf = (d: Day): ShelfRow | null => {
  const tpls = templatesOf(d.items, d.items, undefined, d.date)
  if (!tpls.length) return null
  return {
    id: 'plan',
    date: d.date,
    things: [
      { id: 'all:' + d.date, name: '', tpls, ...(d.blocks?.length ? { blocks: d.blocks } : {}) },
      ...tpls.map((t, i) => ({ id: d.date + ':' + i, name: t.t, ic: t.ic, tpls: [t] })),
    ],
  }
}

export function shelfOf(o: ShelfFrom): ShelfRow[] {
  const rows: ShelfRow[] = [],
    before = (end: string) =>
      o.days
        .filter(d => d.date < end && d.date < o.on)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .map(planOf)
        .find(r => r)
  const today = o.on > o.today ? o.days.find(d => d.date === o.today) : undefined,
    now = today && planOf(today),
    last = before(o.today)
  if (now) rows.push(now)
  if (last) rows.push(last)
  const saved: ShelfThing[] = (o.plans || [])
    .filter(p => p.items.length)
    .map(p => ({
      id: 'p:' + p.id,
      name: p.name,
      ic: p.icon,
      tpls: p.items,
      ...(p.blocks?.length ? { blocks: p.blocks } : {}),
    }))
  if (o.usual?.length) saved.unshift({ id: 'usual', name: '', tpls: o.usual })
  if (saved.length) rows.push({ id: 'saved', things: saved })
  rows.push({
    id: 'often',
    things: oftenDone(o.days.filter(d => d.date <= o.today)).map(x => ({
      id: 'o:' + x.id,
      name: x.name,
      ic: x.tpl.ic,
      tpls: [x.tpl],
    })),
  })
  const bundles = (o.groups || []).filter(g => g.bundle && g.items.length)
  if (bundles.length)
    rows.push({
      id: 'bundles',
      things: bundles.map(g => ({
        id: 'b:' + g.id,
        name: g.name,
        ic: g.icon || g.items[0].ic,
        tpls: expandGroupTemplates(g),
      })),
    })
  return rows
}

/** Could this go inside a task, rather than between two? One thing, with nothing in it. */
export const single = (x: ShelfThing) => x.tpls.length === 1 && !x.tpls[0].inside?.length

/**
 * Put it on the day: before a task, inside one, or at the end. The day keeps everything it had. `undo` takes off what
 * came, except what was finished since.
 */
export function putOn(
  d: Day,
  x: ShelfThing,
  at: { before?: string | null; into?: string } = {},
): { items: Item[]; undo: (day: Day) => void } {
  const used = new Set(d.items.map(i => i.id)),
    // the side is chosen again: next to the tasks that are here
    items = x.tpls.flatMap(t => mkAll({ ...t, side: undefined }, used, d.date)),
    ids = new Set(items.map(i => i.id)),
    ix = at.before ? d.items.findIndex(i => i.id === at.before) : -1,
    blocks =
      !d.blocks?.length && x.blocks?.length ? (JSON.parse(JSON.stringify(x.blocks)) as Day['blocks']) : null
  if (ix >= 0) d.items.splice(ix, 0, ...items)
  else addAtEnd(d, items)
  if (blocks) d.blocks = blocks
  const out = at.into && single(x) ? putInto(d, items[0].id, at.into) : null
  return {
    items,
    undo(day) {
      out?.(day)
      day.items = day.items.filter(i => !ids.has(i.id) || i.status === 'done')
      if (blocks && JSON.stringify(day.blocks) === JSON.stringify(blocks)) delete day.blocks
    },
  }
}
