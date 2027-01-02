// The three kinds of time a task can have, and the parts of a day (blocks).
//   clock: a fixed length (reading). Learning never changes it.
//   open:  no known length (a shower). Counts up, is never late, and learns how long it really takes.
//   fill:  takes what is left until the next fixed task or done-by. It shrinks when things run late.
// A task without a kind works as tasks always did. Pure, no DOM.
import type { TimeKind } from './format'
import type { PomoLens } from './pomodoro'
import { isRepCard } from './reps.ts'
import type { Block, Day, Item } from './types'

export const KINDS: TimeKind[] = ['clock', 'open', 'fill']
/** Minutes for an open task nobody knows anything about. */
export const OPEN_MINUTES = 15
/** The timer counts up, and running long is never "late". */
export const countsUp = (it: Pick<Item, 'kind' | 'reps'>) =>
  (it.kind === 'open' || it.kind === 'fill') && !it.reps

/** The focus rounds of a clock task: how many, how long, and the break after round k (from 1). */
export interface Rounds {
  n: number
  focus: number
  breakAfter: (k: number) => number
}
export function roundsOf(it: Pick<Item, 'kind' | 'reps' | 'k' | 'm'>, lens: PomoLens): Rounds {
  // a few minutes more than a round are not worth a break: the last round takes them along
  const over = Math.max(1, it.m - lens.short),
    n = it.kind === 'clock' && !isRepCard(it as Item) ? Math.max(1, Math.ceil(over / lens.focus)) : 1
  return { n, focus: lens.focus, breakAfter: k => (k % lens.every ? lens.short : lens.long) }
}
/** Minutes of break still to come once `done` rounds are over (the break after the last of them has begun). */
export function breaksLeft(r: Rounds, done: number) {
  let m = 0
  for (let k = done + 1; k < r.n; k++) m += r.breakAfter(k)
  return m
}

const MIN = 60000
export interface Flow {
  id: string
  min: number
  gb?: number
  at?: number
  around?: number
  kind?: TimeKind
  block?: string
}
/** What ends a filling task: a fixed task, a done-by, bedtime, or a loose task (it keeps its own length); 'open': nothing comes after. */
export type FillEnd = 'fixed' | 'by' | 'bed' | 'own' | 'open'
export interface FillOpts {
  gap: number
  bed?: number
  blocks?: Block[]
  /** a done-by ("17:00") as a time on this day */
  time: (by: string) => number
}
export const roleOf = (blocks: Block[] | undefined, name?: string) =>
  name === undefined ? undefined : blocks?.find(b => b.name === name)?.role

/** How long the filling task open[i] can take when it starts at `start`. */
export function fillLen(open: Flow[], i: number, start: number, o: FillOpts): { min: number; end: FillEnd } {
  let need = 0,
    fills = 1,
    limit = Infinity,
    end: FillEnd = 'own',
    after = false
  for (let j = i; j < open.length; j++) {
    const x = open[j]
    if (j > i) {
      const at = x.at ?? x.around
      if (typeof at === 'number') {
        const t = at - need * MIN
        if (t < limit) {
          limit = t
          end = 'fixed'
        }
        break
      }
      if (x.kind !== 'fill' && roleOf(o.blocks, x.block) !== 'free') after = true
      if (x.kind === 'fill') fills++
      need += (x.gb ?? o.gap) + (x.kind === 'fill' ? 0 : x.min)
    }
    // the last task of a part with a done-by has to be finished by then
    const b = x.block === undefined ? undefined : o.blocks?.find(y => y.name === x.block)
    if (b?.by && !open.slice(j + 1).some(y => y.block === x.block)) {
      const t = o.time(b.by) - need * MIN
      if (t < limit) {
        limit = t
        end = 'by'
      }
    }
  }
  if (limit === Infinity) {
    if (after || !o.bed) return { min: open[i].min, end: after ? 'own' : 'open' }
    limit = o.bed
    end = 'bed'
  }
  return { min: Math.max(0, Math.floor((limit - start) / MIN / fills)), end }
}

/** What the colour alone says: until colours meant how big a deal a task is, grey was free or optional. A task from
 *  before they meant anything is free when it fills a gap or sits in free time. */
const byColour = (it: Pick<Item, 'prio' | 'kind' | 'block'>, blocks?: Block[]) =>
  it.prio ? it.prio === 'routine' : it.kind === 'fill' || roleOf(blocks, it.block) === 'free'
/** Free or optional: nobody misses it when it is left. */
export const isOptional = (it: Pick<Item, 'prio' | 'free' | 'kind' | 'block'>, blocks?: Block[]) =>
  it.free && it.free[1] === (it.prio ?? '') ? it.free[0] : byColour(it, blocks)
/** Says so, whatever its colour. Where the colour says the same already nothing is kept. */
export function setOptional(it: Item, on: boolean, blocks?: Block[]) {
  if (byColour(it, blocks) === on) delete it.free
  else it.free = [on, it.prio ?? '']
}

/** On a day from before tasks had colours that mean something: the must-dos, or everything real when there are none. */
export function mustOf(items: Item[], blocks?: Block[]): Item[] {
  const real = items.filter(i => !isOptional(i, blocks)),
    must = real.filter(i => i.prio || roleOf(blocks, i.block) !== 'work')
  return must.length ? must : real
}

/** Tidy blocks from outside: known roles, one of each name. */
export function cleanBlocks(x: unknown): Block[] | undefined {
  if (!Array.isArray(x)) return undefined
  const out: Block[] = []
  for (const b of x) {
    if (!b || typeof b.name !== 'string' || !b.name.trim()) continue
    const name = b.name.trim().slice(0, 100)
    if (out.some(y => y.name === name)) continue
    const role = ['must', 'free', 'work'].includes(b.role) ? b.role : guessRole(name)
    out.push({ ...b, name, role, ...(/^\d{1,2}:\d{2}$/.test(b.by) ? { by: b.by } : { by: undefined }) })
  }
  for (const b of out) if (!b.by) delete b.by
  return out.length ? out : undefined
}
export function guessRole(name: string): Block['role'] {
  const s = name.toLowerCase()
  if (/free|frei|leisure|\bfun\b|\brelax|chill|wind ?down|entspann|自由|空き|余暇|リラックス|趣味/.test(s))
    return 'free'
  if (
    /^\W*(work|office|job|shift|school|class|uni|arbeit|büro|schule|schicht|仕事|勤務|学校|授業|バイト)/.test(
      s,
    )
  )
    return 'work'
  return 'must'
}
/** The parts a day really uses. */
export const blocksOf = (d: Pick<Day, 'blocks' | 'items'>) =>
  (d.blocks || []).filter(b => d.items.some(i => i.block === b.name && i.status !== 'dropped' && !i.draft))
