// "I'm behind": what could be left out or moved so the day still ends when it should. Grey tasks go first, then blue
// ones, purple only when nothing else is left, gold never. It only suggests: the caller applies what the person accepts.
// Pure: the caller says when a list of tasks would be done.
import { hasProgress } from './apply'
import { isFreeTime } from './freetime'
import { isOptional } from './kind'
import type { Block, Item } from './types'

export interface Step {
  id: string
  /** later: after everything that has to be done. skip: not today. */
  how: 'later' | 'skip'
  /** suggested to begin with; the rest is there to pick */
  on: boolean
  /** minutes earlier the day is done with this step alone */
  saves: number
}
export interface BehindOpts {
  blocks?: Block[]
  /** when the last task that isn't optional would end, ms */
  doneBy: (items: Item[]) => number
  /** when everything would be over, ms */
  over: (items: Item[]) => number
  /** when the day should be done, ms */
  goal?: number
  bed?: number
  /** the task being done right now stays */
  busy?: string
}

const open = (i: Item) => i.status === 'todo' && !i.draft && !isFreeTime(i)

/** Put a task right after the last one that has to be done. */
export function toLater(items: Item[], id: string, blocks?: Block[]): Item[] {
  const it = items.find(i => i.id === id)
  if (!it) return items
  const rest = items.filter(i => i !== it),
    last = Math.max(-1, ...rest.flatMap((i, k) => (open(i) && !isOptional(i, blocks) ? [k] : [])))
  // optional ones moved there before stay in front, so the order they had is kept
  let at = last + 1
  while (at < rest.length && open(rest[at]) && items.indexOf(rest[at]) < items.indexOf(it)) at++
  return [...rest.slice(0, at), it, ...rest.slice(at)]
}

/** The tasks as they would be after these steps. The given ones are never changed. */
export function withSteps(items: Item[], steps: Pick<Step, 'id' | 'how'>[], blocks?: Block[]): Item[] {
  let out = items.map(i =>
    steps.some(s => s.id === i.id && s.how === 'skip') ? { ...i, status: 'dropped' as const } : i,
  )
  // the last one first, so that those moved together keep their order
  const place = (id: string) => items.findIndex(i => i.id === id),
    later = steps.filter(s => s.how === 'later').sort((a, b) => place(b.id) - place(a.id))
  for (const s of later) out = toLater(out, s.id, blocks)
  return out
}

/** How much a task matters: 0 grey, 1 blue, 2 purple, 3 gold. */
const weight = (i: Item, blocks?: Block[]) =>
  isOptional(i, blocks) ? 0 : i.prio === 'keystone' ? 2 : i.prio === 'anchor' ? 3 : 1

export function suggest(items: Item[], o: BehindOpts): Step[] {
  const now = o.doneBy(items),
    steps: Step[] = []
  const can = items.filter(i => open(i) && i.id !== o.busy && !hasProgress(i) && weight(i, o.blocks) < 3)
  // the last planned goes first among equals
  can.sort((a, b) => weight(a, o.blocks) - weight(b, o.blocks) || items.indexOf(b) - items.indexOf(a))
  for (const i of can) {
    const w = weight(i, o.blocks),
      fixed = typeof i.at === 'number'
    // something at a fixed time is an appointment: only an optional one may go
    if (w && fixed) continue
    let how: Step['how'] = w || fixed ? 'skip' : 'later'
    if (how === 'later' && o.bed && o.over(withSteps(items, [{ id: i.id, how }], o.blocks)) > o.bed)
      how = 'skip'
    const saves = Math.round((now - o.doneBy(withSteps(items, [{ id: i.id, how }], o.blocks))) / 60000)
    if (saves > 0) steps.push({ id: i.id, how, on: false, saves })
  }
  // tick as many as it takes to be on time again; when it isn't late by the plan, every grey one
  const by = (l: Step[]) => o.doneBy(withSteps(items, l, o.blocks)),
    isLate = !!o.goal && now - o.goal > 60000
  for (const s of steps)
    s.on = isLate
      ? by(steps.filter(x => x.on)) - o.goal! > 60000
      : !weight(
          items.find(i => i.id === s.id)!,
          o.blocks,
        )
  return steps
}
