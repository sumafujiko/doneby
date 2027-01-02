// Quick actions and meals. A quick action (brushing teeth, the bin) is ticked and takes no time in the plan. A meal is one
// row: what it took to cook it is a task inside it that comes before the eating (`Item.lead`), so that the record knows
// when somebody cooked and when they ate. Only tasks made since 0.12 have either; older days stay as they are. Pure.
import { kindOf } from './filter'
import { cookOf, hostOf, layCook, leadOf, topLevel } from './inside'
import { mkFrom } from './plan'
import { template } from './handover'
import { takeOut } from './bundle'
import type { Day, Item, Made } from './types'

const MIN = 60_000
/** What one only ticks, unless somebody gives it a time. */
export const QUICK = new Set(['teeth', 'trash', 'plants', 'vitamins', 'water'])
export const isQuick = (it: Pick<Item, 'quick'>) => it.quick === true
/** A new one of these takes no time. */
export function makeQuick(it: Item) {
  if (QUICK.has(kindOf(it)) && !it.reps) it.quick = true
}

export const MADE: Record<Made, string> = { cooked: 'cooked', takeaway: 'takeaway', out: 'eating out' }
const MEALS = new Set(['brk', 'lunch', 'dinner', 'meal'])
export const isMeal = (it: Item) => MEALS.has(kindOf(it))
export const madeOf = (it: Item, items: Item[]): Made | undefined => (cookOf(it, items) ? 'cooked' : it.made)
export const madeWord = (it: Item, items: Item[]) => {
  const m = madeOf(it, items)
  // cooked has its tag in the row
  return m && m !== 'cooked' ? MADE[m] : ''
}

/** Puts the cooking into the meal. */
export function cookInto(d: Day, cook: Item, meal: Item) {
  const was = cook.status === 'done' && cook.startAt
  cook.parent = meal.id
  cook.lead = Math.max(1, cook.m)
  for (const f of ['at', 'around', 'laid', 'group', 'groupId', 'gb', 'gbl', 'made'] as const) delete cook[f]
  delete meal.made
  if (was && meal.status === 'done' && meal.startAt && was < meal.startAt) {
    meal.startAt = was
    if (meal.known?.s) meal.known.s = [meal.known.s[0], was]
  }
  d.items = d.items.filter(i => i !== cook)
  d.items.splice(d.items.indexOf(meal) + 1, 0, cook)
  layCook(meal, d.items)
}
/** Out of what it is in; cooking is a task of its own again. */
export function outOf(d: Day, it: Item) {
  delete it.laid
  takeOut(d, it.id)
  delete it.lead
}
/** Says how a meal was made; nothing takes it back. */
export function setMade(d: Day, id: string, m?: Made, min?: number) {
  const meal = d.items.find(i => i.id === id)
  if (!meal) return
  const k = cookOf(meal, d.items)
  delete meal.made
  if (m !== 'cooked') {
    if (k) d.items = d.items.filter(i => i !== k)
    if (m) meal.made = m
    return
  }
  if (k) {
    if (min) k.m = k.lead = min
    return
  }
  const t = template('cooking')!,
    c = mkFrom(
      { ...t, k: 'cooking', m: min || (kindOf(meal) === 'brk' ? 10 : t.m) },
      new Set(d.items.map(i => i.id)),
    )
  c.status = meal.status
  if (meal.logged) c.logged = true
  d.items.push(c)
  cookInto(d, c, meal)
}
/** Cooking that was just added goes into the meal of the same side, and a new meal takes the cooking before it. */
export function joinNew(d: Day, it: Item) {
  const top = topLevel(d.items).filter(i => i !== it && i.status === it.status && !i.draft)
  if (kindOf(it) === 'cooking') {
    const meal = top.filter(i => isMeal(i) && !cookOf(i, d.items) && !i.made).at(-1)
    if (meal) cookInto(d, it, meal)
  } else if (isMeal(it)) {
    const cook = top.filter(i => kindOf(i) === 'cooking').at(-1)
    if (cook) cookInto(d, cook, it)
  }
}
/** A plan from elsewhere, for the tasks it brought: cooking right before a meal belongs to that meal. */
export function joinMeals(d: Day, fresh: ReadonlySet<Item>) {
  for (const it of [...d.items])
    if (it.made === 'cooked') {
      const min = it.lead
      delete it.lead
      setMade(d, it.id, 'cooked', min)
      // its time is when it is eaten: the cooking comes before that
      if (it.status === 'todo')
        for (const k of ['at', 'around'] as const) if (it[k]) it[k]! -= leadOf(it, d.items) * MIN
    }
  for (const cook of [...d.items]) {
    if (!fresh.has(cook) || kindOf(cook) !== 'cooking' || cook.lead) continue
    const in_ = hostOf(cook, d.items)
    if (in_) {
      if (isMeal(in_) && !cookOf(in_, d.items)) cookInto(d, cook, in_)
      continue
    }
    const top = topLevel(d.items).filter(i => !i.draft && i.status !== 'dropped'),
      next = top[top.indexOf(cook) + 1]
    if (!next || !fresh.has(next) || !isMeal(next) || next.status !== cook.status) continue
    // "cooked" was said of it as well: this is that cooking
    const had = cookOf(next, d.items)
    if (had) d.items = d.items.filter(i => i !== had)
    if (cook.at && next.status === 'todo') next.at = cook.at
    else if (next.at) next.at -= cook.m * MIN
    cookInto(d, cook, next)
  }
}
