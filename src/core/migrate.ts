// Brings a saved day up to date with the current data model. Runs on every load; safe to run twice.
import { syncCoffeeLeaf } from './coffee'
import { normalizeReps } from './reps'
import type { Day, Item, Side } from './types'
import { DEF, EXTRAS, OLD_NAMES } from './content'
import { uid } from './util'

export function migrate(d: Day) {
  // v3: walk 20 → 30 min, old breakfast name
  if (!d.v3) {
    d.v3 = 1
    const w = d.items.find(i => i.k === 'walk' && i.status === 'todo' && i.m === 20)
    if (w) w.m = 30
    const b = d.items.find(i => i.k === 'brk')
    if (b && /Porridge/.test(b.t)) b.t = 'Breakfast'
  }
  // three separate reading cards (r1, r2, r3) become one card with 3 reps
  const rs = d.items.filter(i => /^r[123]$/.test(i.k))
  if (rs.length) {
    const at = d.items.indexOf(rs[0]),
      done = rs.filter(i => i.status === 'done')
    const it: Item = {
      id: 'read',
      k: 'read',
      t: DEF.read.t,
      m: rs[0].m,
      w: DEF.read.w,
      ic: DEF.read.ic,
      reps: 3,
      repsDone: done.length,
      status: 'todo',
    }
    if (done.length === 3) {
      it.status = 'done'
      it.doneAt = Math.max(...done.map(i => i.doneAt || 0))
    }
    d.items = d.items.filter(i => !rs.includes(i))
    d.items.splice(at, 0, it)
  }
  // no duplicate items, no duplicate ids
  {
    const so = new Set<Item>(),
      si = new Set<string>()
    d.items = d.items.filter(i => {
      if (!i || so.has(i)) return false
      so.add(i)
      return true
    })
    d.items.forEach(i => {
      if (si.has(i.id)) i.id = uid()
      si.add(i.id)
    })
  }
  d.items.forEach(i => {
    if (i.k === 'read' && i.t === 'Japanese reading') i.t = 'Reading'
  })
  // v4: built-in cards take their library size
  if (!d.v4) {
    d.v4 = 1
    d.items.forEach(i => {
      if (DEF[i.k]) i.w = DEF[i.k].w
    })
  }
  // rep cards keep the rep rules (core/reps.ts); all reps ticked but not done → done
  d.items.forEach(i => {
    if (i.status === 'dropped') return
    if (normalizeReps(i) === 'completed') {
      i.status = 'done'
      i.doneAt = i.doneAt || (i.repLog && i.repLog[i.repLog.length - 1]) || Date.now()
    }
  })
  // every card gets a side of the spine, alternating
  {
    let prev: Side | null = null
    d.items.forEach((i, ix) => {
      if (!i.side) i.side = prev ? (prev === 'L' ? 'R' : 'L') : ix % 2 ? 'R' : 'L'
      prev = i.side
    })
  }
  // fill in size, icon and title from the library
  d.items.forEach(i => {
    const df: { w?: Item['w']; ic?: string; t?: string } =
      DEF[i.k] || EXTRAS.find(x => x.t === i.t || OLD_NAMES[x.id || '']?.includes(i.t)) || {}
    if (!i.w) i.w = df.w || 'major'
    if (i.ic == null) i.ic = df.ic || ''
    if (!i.t && !i.draft) i.t = df.t || 'Activity'
  })
  // legacy Day.coffee stays readable and populates a Coffee module leaf's count detail when present
  if (d.coffee && d.coffee.length) syncCoffeeLeaf(d, false)
  // time moves forward: finished activities sit at the top, in the order they were finished
  const dn = d.items.filter(i => i.status === 'done').sort((a, b) => (a.doneAt || 0) - (b.doneAt || 0))
  if (dn.length) {
    const rest = d.items.filter(i => i.status !== 'done')
    const nx = dn.concat(rest)
    if (nx.some((x, i) => x !== d.items[i])) d.items = nx
  }
}
