// Putting a "doneby change" card on a day (core/changeCard.ts): what it names is added, changed or taken off, and
// everything else stays as it was. What is finished is never touched. No storage and no DOM.
import type { Note, Plan, PlanItem } from './format'
import type { Change } from './apply'
import { finishInside } from './inside'
import { isOptional } from './kind'
import { title } from './plan'
import type { Day, Item } from './types'

export const CHANGE_NOTES = {
  stays: '{task} is finished, so it stays as it is',
  gone: '{task} isn’t on this day, so there is nothing to remove',
  added: '{task} wasn’t on this day yet, so it is new',
  where: '{task}: {name} isn’t on this day, so check where it goes',
} as const

/** How apply.ts builds and updates one task. */
export interface Tools {
  make: (pi: PlanItem) => Item
  update: (was: Item, pi: PlanItem) => Item
  /** has something of it been done already? */
  begun: (it: Item) => boolean
  /** is it the same activity, whatever it is called? */
  alike: (name: string, it: Item) => boolean
  running?: string
  now: number
}

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
const key = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^(?:the|my) /, '')
const isOpen = (i: Item) => i.status === 'todo' && !i.draft

/** The task a name means: the very name first, else the only one it can be. */
function find(name: string, pool: Item[], t: Tools): { it: Item; sure: boolean } | null {
  const k = key(name)
  if (!k) return null
  const exact = pool.filter(i => key(title(i)) === k)
  if (exact.length) return { it: exact[0], sure: exact.length === 1 }
  const words = (s: string) => ' ' + s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ',
    spaced = /^[\p{Script=Latin}\p{N}\p{P}\s]+$/u.test(k),
    holds = (a: string, b: string) => (spaced ? words(a).includes(words(b)) : b.length > 1 && a.includes(b)),
    near = pool.filter(i => {
      const n = key(title(i))
      return !!n && (holds(n, k) || holds(k, n))
    })
  if (near.length === 1) return { it: near[0], sure: false }
  const same = near.length ? [] : pool.filter(i => t.alike(name, i))
  return same.length === 1 ? { it: same[0], sure: false } : null
}

export function changeDay(
  next: Day,
  plan: Plan,
  t: Tools,
): { changes: Change[]; mine: (Item | undefined)[]; notes: Note[] } {
  const before = new Map(next.items.map(i => [i.id, copy(i)])),
    touched = new Map<string, Change>(),
    mine: (Item | undefined)[] = plan.items.map(() => undefined),
    notes: Note[] = [],
    note = (text: string, vars: Record<string, string>) => notes.push({ kind: 'warn', text, vars })
  const open = () => next.items.filter(isOpen),
    finished = () => next.items.filter(i => !i.draft && i.status !== 'todo' && !touched.has(i.id)),
    swap = (it: Item) => (next.items = next.items.map(i => (i.id === it.id ? it : i)))
  const mark = (it: Item, c: Omit<Change, 'kind' | 'item'> = {}) => {
    const was = before.get(it.id),
      old = touched.get(it.id)
    if (old?.kind === 'new') return
    touched.set(it.id, { ...old, ...c, kind: 'changed', item: it, was })
  }
  const queue: { pi: PlanItem; from: number; it?: Item }[] = []

  const remove = (name: string, from: number): boolean => {
    const hit = find(name, open(), t)
    if (!hit) return false
    const it = hit.it
    // what was begun stays in the day's history, as skipped
    if (t.begun(it) || it.id === t.running) Object.assign(it, { status: 'dropped', droppedAt: t.now })
    else next.items = next.items.filter(i => i !== it)
    touched.set(it.id, { kind: 'removed', item: it, from, ...(hit.sure ? {} : { guessed: ['name'] }) })
    // what went on during it is a task of its own now
    for (const k of next.items)
      if (k.parent === it.id && k.status === 'todo') {
        delete k.parent
        mark(k)
      }
    return true
  }
  const says = (list: string[]) => list.map(n => '“' + n + '”').join(', ')

  plan.items.forEach((pi, from) => {
    const name = pi.name || pi.module || ''
    if (pi.change === 'removed' || pi.status === 'dropped') {
      if (remove(name, from)) return
      // "Removed: Gym, Laundry"
      const parts = name.split(/\s*[,、;]\s*/).filter(Boolean),
        left = parts.length > 1 ? parts.filter(p => !remove(p, from)) : [name]
      const over = left.filter(p => find(p, finished(), t)),
        gone = left.filter(p => !over.includes(p))
      if (over.length) note(CHANGE_NOTES.stays, { task: says(over) })
      if (gone.length) note(CHANGE_NOTES.gone, { task: says(gone) })
      return
    }
    const byId = pi.id ? next.items.find(i => i.id === pi.id && !i.draft) : undefined,
      hit = pi.change === 'new' ? null : byId ? { it: byId, sure: true } : find(name, open(), t),
      was = hit?.it
    if (was && isOpen(was)) {
      const it = t.update(was, pi)
      swap(it)
      mine[from] = it
      mark(it, {
        from,
        guessed: [...(pi.guessed || []), ...(hit!.sure ? [] : ['name'])],
      })
      if (it.status === 'done') for (const k of finishInside(it, next.items, it.doneAt || t.now)) mark(k)
      if (pi.after || pi.before) queue.push({ pi, from, it })
      return
    }
    const over = pi.change !== 'new' && (was || find(name, finished(), t)?.it)
    if (over && (pi.change === 'changed' || pi.status === 'done')) {
      mine[from] = over
      if (pi.change === 'changed') note(CHANGE_NOTES.stays, { task: says([title(over)]) })
      return
    }
    if (pi.change === 'changed') note(CHANGE_NOTES.added, { task: says([name]) })
    queue.push({ pi, from })
  })

  // one after the other, those that go next to another new task after that one
  const target = (pi: PlanItem) => pi.after || pi.before || ''
  while (queue.length) {
    const waits = (q: (typeof queue)[number]) =>
      queue.some(o => o !== q && key(o.pi.name || '') === key(target(q.pi)) && key(target(q.pi)))
    const [q] = queue.splice(
      Math.max(
        0,
        queue.findIndex(x => !waits(x)),
      ),
      1,
    )
    if (q.it) next.items = next.items.filter(i => i !== q.it)
    const spot = place(q.pi, q.it)
    const it = q.it || t.make({ ...q.pi, id: undefined, block: q.pi.block ?? spot.block })
    if (q.it && spot.block !== undefined && q.pi.block === undefined && isOpen(it)) it.block = spot.block
    next.items.splice(spot.at, 0, it)
    mine[q.from] = it
    if (!q.it) touched.set(it.id, { kind: 'new', item: it, guessed: q.pi.guessed, from: q.from })
  }

  /** Where a task goes: where the card says, else by its time, else after the last must-do. */
  function place(pi: PlanItem, it?: Item): { at: number; block?: string } {
    const items = next.items,
      first = items.findIndex(isOpen),
      start = first < 0 ? items.length : first,
      name = target(pi)
    if (name === '*') return { at: pi.before ? start : items.length }
    const next1 = (i: Item, after: boolean) => {
      const host = items.find(x => x.id === i.parent) || i
      return {
        at: Math.max(start, items.indexOf(host) + (after ? 1 : 0)),
        block: isOpen(host) ? host.block : undefined,
      }
    }
    if (name) {
      const hit = find(name, open(), t) || find(name, finished(), t)
      if (hit) return next1(hit.it, !!pi.after)
      note(CHANGE_NOTES.where, { task: says([pi.name || '']), name: says([name]) })
    }
    const host = pi.during && find(pi.during, open(), t)
    if (host) return next1(host.it, true)
    const clock = (ms: number) => new Date(ms).getHours() * 60 + new Date(ms).getMinutes(),
      mins = (s: string) => +s.split(':')[0] * 60 + +s.split(':')[1],
      when = pi.start || pi.around
    if (when) {
      const later = items.findIndex(
        i => isOpen(i) && (i.at || i.around) && (clock(i.at || i.around!) || 1440) > mins(when),
      )
      if (later >= 0) return { at: later, block: items[later].block }
    }
    const last = (test: (i: Item) => boolean) =>
      items.reduce((n, i, at) => (isOpen(i) && test(i) ? at : n), -1)
    if (pi.block) {
      const at = last(i => i.block === pi.block)
      return { at: at < 0 ? items.length : at + 1 }
    }
    if (it ? isOptional(it, next.blocks) : (pi.optional ?? pi.priority === 'routine') || pi.kind === 'fill')
      return { at: items.length }
    const must = last(i => !isOptional(i, next.blocks))
    return must < 0 ? { at: start } : { at: must + 1, block: items[must].block }
  }

  // all of the day, so that the preview can show it whole: what the card doesn't name is just there
  const changes: Change[] = next.items
    .filter(i => !i.draft && !touched.has(i.id))
    .map(i => ({ kind: i.status === 'todo' ? 'same' : 'kept', item: i }))
  return { changes: [...changes, ...touched.values()], mine, notes }
}
