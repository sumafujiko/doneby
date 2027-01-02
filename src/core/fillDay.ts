// An AI's answer to a day that was tapped together in My day: it fills in details and adds what was forgotten. What is
// on the day stays on it, whatever the answer left out, renamed or wrote twice. Only a line that says so takes something
// off ("✗ Gym"). What is done gets details too. No storage and no DOM.
import type { Change } from './apply'
import { changeWord } from './changeCard'
import type { Plan, PlanItem } from './format'
import { title } from './plan'
import { clockOn } from './time'
import type { Day, Item } from './types'

/** How apply.ts builds and updates one task. */
export interface FillTools {
  make: (pi: PlanItem) => Item
  /** the task with what the line adds; nothing it already has is lost */
  update: (was: Item, pi: PlanItem) => Item
  /** is it the same activity, whatever it is called? */
  alike: (name: string, it: Item) => boolean
  same: (a: Item, b: Item) => boolean
  /** a name that says nothing much, like Appointment: the answer may have said which one */
  vague: (it: Item) => boolean
  /** the name of some activity */
  known: (name: string) => boolean
  date: string
  /** HH:MM, when it is that day */
  now?: string
}

const key = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(?:the|my|a) /, '')
const holds = (a: string, b: string) =>
  /^[\p{Script=Latin}\p{N} ]+$/u.test(b)
    ? (' ' + a + ' ').includes(' ' + b + ' ')
    : b.length > 1 && a.includes(b)
/** What the line says it is called, and whether it goes off the day. */
function said(pi: PlanItem) {
  const w = changeWord(pi.name || ''),
    off = pi.change === 'removed' || pi.status === 'dropped' || w?.op === 'removed'
  return { off, pi: w ? { ...pi, name: w.rest } : pi }
}

/** Which task of the day each line is about: each of them once, the surest first. */
function match(
  day: Day,
  lines: PlanItem[],
  t: FillTools,
  change = false,
): { found: (Item | undefined)[]; named?: number } {
  const free = new Set(day.items.filter(i => !i.draft && i.status !== 'dropped')),
    out: (Item | undefined)[] = lines.map(() => undefined),
    // all the ticks are gone: the answer forgot them, they say nothing
    noTicks = !lines.some(p => p.status === 'done'),
    name = (p: PlanItem) => key(p.name || p.module || ''),
    clock = (i: Item) => {
      const at = i.status === 'done' ? i.startAt : (i.at ?? i.around)
      return at ? clockOn(at, t.date) : null
    }
  const side = (p: PlanItem, i: Item) => noTicks || (p.status === 'done') === (i.status === 'done'),
    when = (p: PlanItem, i: Item) => !!clock(i) && (p.start || p.around) === clock(i),
    // "Walk · at 17:00" can't be the one from this morning
    again = (p: PlanItem, i: Item) =>
      i.status === 'done' && p.status !== 'done' && !!t.now && (p.start || p.around || '') > t.now,
    called = (p: PlanItem, i: Item) => name(p) === key(title(i)),
    near = (p: PlanItem, i: Item) => {
      const [a, b] = [name(p), key(title(i))]
      return !!a && !!b && (holds(a, b) || holds(b, a) || t.alike(p.name || '', i))
    }
  const take = (test: (p: PlanItem, i: Item) => boolean) =>
    lines.forEach((p, n) => {
      if (out[n]) return
      for (const i of free)
        if (test(p, i) && !again(p, i)) {
          out[n] = i
          free.delete(i)
          return
        }
    })
  take((p, i) => called(p, i) && side(p, i) && when(p, i))
  take((p, i) => called(p, i) && side(p, i))
  take(called)
  // a name the answer changed: the same activity, or the same words and more
  take((p, i) => near(p, i) && side(p, i) && when(p, i))
  take((p, i) => near(p, i) && side(p, i))
  take(near)
  // "Dentist" stands where the Appointment was: that one has a name now, it isn't a second one
  const left = [...free].filter(i => i.status === 'todo' && !i.parent && t.vague(i)),
    extra = lines.flatMap((p, n) =>
      out[n] || p.during || p.parent || p.change || (p.status && p.status !== 'todo') ? [] : [n],
    ),
    n = extra[0]
  if (!change && left.length === 1 && extra.length === 1 && lines[n].name && !t.known(lines[n].name!)) {
    out[n] = left[0]
    return { found: out, named: n }
  }
  return { found: out }
}

/** A line that says nothing the other one doesn't: the same thing, written twice by mistake. */
const twice = (a: PlanItem, b: PlanItem, sameName: boolean) => {
  const plain = ({ name: _n, module: _m, ...x }: PlanItem) => JSON.stringify(x)
  return a.status === b.status && !b.start && !b.around && (!sameName || plain(a) === plain(b))
}

export function fillDay(
  next: Day,
  plan: Plan,
  t: FillTools,
): { changes: Change[]; mine: (Item | undefined)[]; missing: Item[] } {
  const lines = plan.items.map(said),
    { found, named } = match(
      next,
      lines.map(l => l.pi),
      t,
      !!plan.change,
    ),
    mine: (Item | undefined)[] = plan.items.map(() => undefined),
    changes: Change[] = [],
    list: Item[] = [],
    gone = new Set<string>()
  lines.forEach(({ off, pi }, from) => {
    const was = found[from]
    if (off) {
      if (!was) return
      gone.add(was.id)
      changes.push({ kind: 'removed', item: was, was, from })
      return
    }
    // "Go to the gym" and "Gym": one of the two has no task of its own
    if (
      !was &&
      lines.some((l, n) => {
        const it = found[n],
          called = key(pi.name || '') === key(l.pi.name || '')
        return !!it && !l.off && (called || t.alike(pi.name || '', it)) && twice(l.pi, pi, called)
      })
    )
      return
    const it = was ? t.update(was, pi) : t.make({ ...pi, id: undefined })
    if (from === named) it.t = pi.name!
    mine[from] = it
    list.push(it)
    if (!was) changes.push({ kind: 'new', item: it, guessed: pi.guessed, from })
    else if (t.same(was, it)) changes.push({ kind: 'same', item: it, from })
    else changes.push({ kind: 'changed', item: it, was, from, guessed: unsure(pi) })
  })
  // what the answer forgot stays, right after what it came after
  const missing: Item[] = []
  // a short change card names only what is different: the order is the day's, and what is new goes where it says
  if (plan.change) {
    const fresh = list.filter(it => !next.items.some(i => i.id === it.id)),
      known = new Map(list.map(i => [i.id, i])),
      all = next.items.filter(i => !gone.has(i.id)).map(i => known.get(i.id) ?? i)
    for (const it of fresh) {
      const pi = lines[mine.indexOf(it)].pi,
        to = pi.after || pi.before || pi.during,
        at = to ? all.findIndex(i => key(title(i)) === key(to)) : -1
      all.splice(pi.before === '*' ? 0 : at < 0 ? all.length : at + (pi.before ? 0 : 1), 0, it)
    }
    list.splice(0, list.length, ...all)
  }
  next.items.forEach((it, n) => {
    if (gone.has(it.id) || list.some(x => x.id === it.id)) return
    const before = next.items
      .slice(0, n)
      .reverse()
      .find(x => list.some(l => l.id === x.id))
    list.splice(before ? list.findIndex(l => l.id === before.id) + 1 : 0, 0, it)
    if (it.draft || it.status === 'dropped' || it.lead) return
    missing.push(it)
    changes.push({ kind: 'same', item: it })
  })
  for (const it of list) if (it.parent && gone.has(it.parent)) delete it.parent
  next.items = list
  return { changes, mine, missing }
}
/** On a task that was there only the words nobody confirmed are worth a look: its times were guesses before. */
const unsure = (pi: PlanItem) => {
  const g = (pi.guessed || []).filter(k => /^(?:unconfirmed|unread)/.test(k))
  return g.length ? g : undefined
}
