// Before the first thing with a fixed time nothing has to be begun. Somebody who begins it early may take what follows
// along, or leave it where it is. Both are worked out on copies first, so the times on the buttons are what happens.
import { clockFor, cur, finish, freeUntil, inRep, liveDay, project, todo } from './plan'
import { S } from './state'
import type { Item } from './types'

/** Until when there is nothing to do, to the very minute it begins. */
export const freeTill = (now = Date.now()) => freeUntil(cur(), now, 0)

export interface Early {
  it: Item
  /** what comes after it and could move up */
  next: Item
  /** when that begins if it stays */
  stays: number
  /** done by, with it moved up, and with it left where it is */
  up: number
  only: number
}
/** What there is to decide when the first one begins now. Nothing when all else has its own time anyway. */
export function earlyChoice(): Early | null {
  const it = cur(),
    next = todo()[1]
  if (!it || !next || inRep(it) || typeof next.at === 'number' || next.around) return null
  const d = liveDay(),
    old = { items: d.items, timer: S.timer, rest: S.rest },
    stays = project().map[next.id]
  try {
    S.timer = clockFor(it)
    S.rest = null
    const p = project(),
      up = finish(p).tasks
    if (!stays || stays - p.map[next.id] < 60_000) return null
    d.items = d.items.map(i => (i.id === next.id ? { ...i, around: stays } : i))
    return { it, next, stays, up, only: finish().tasks }
  } finally {
    d.items = old.items
    S.timer = old.timer
    S.rest = old.rest
    project()
  }
}
/** It stays where it is: the time it has now is the one it waits for. A time the app gave, so moving it drops it. */
export function keepPlace(c: Early) {
  const n = liveDay().items.find(i => i.id === c.next.id)
  if (n) n.around = n.laid = c.stays
}
