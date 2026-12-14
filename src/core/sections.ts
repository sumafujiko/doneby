// Nested "Done By What?" section goals: group contiguous non-dropped items sharing the same Item.group.
// Pure core module: zero DOM and zero runtime imports so `node --test` runs directly on it.
import type { Item } from './types'

export interface SectionGoal {
  /** Trimmed group label shared by this contiguous run of leaves. */
  name: string
  /** Optional unique group instance id when present on the run's items. */
  groupId?: string
  /** First non-dropped item id in this section run. */
  firstId: string
  /** Last non-dropped item id in this section run (where the spine milestone attaches). */
  lastId: string
  /** Total non-dropped items in this section run. */
  count: number
  /** Number of done items in this section run. */
  doneCount: number
  /** Projected finish timestamp (ms) of the last remaining todo leaf, or latest doneAt when allDone. */
  doneByMs: number | null
  /** True when every non-dropped item in this section run is done. */
  allDone: boolean
}

/**
 * Compute per-section finish goals for contiguous runs of non-dropped items sharing `Item.groupId`
 * (when present) or falling back to `Item.group` name for legacy items.
 * Ungrouped items, draft placeholders, and dropped items are skipped; distinct runs each get their own goal.
 */
export function computeSections(
  items: readonly Item[],
  projectedStart: Readonly<Record<string, number>>,
  durOf: (item: Item) => number,
): SectionGoal[] {
  const out: SectionGoal[] = []
  let runKey = ''
  let runName = ''
  let runGroupId = ''
  let runItems: Item[] = []

  const flush = () => {
    if (!runItems.length) return
    const count = runItems.length
    let doneCount = 0
    let lastTodo: Item | null = null
    let latestDoneAt: number | null = null

    for (const it of runItems) {
      if (it.status === 'done') {
        doneCount++
        if (typeof it.doneAt === 'number' && Number.isFinite(it.doneAt)) {
          if (latestDoneAt === null || it.doneAt > latestDoneAt) latestDoneAt = it.doneAt
        }
      } else {
        lastTodo = it
      }
    }

    const allDone = doneCount === count
    let doneByMs: number | null = null
    if (allDone) {
      doneByMs = latestDoneAt
    } else if (lastTodo) {
      const start = projectedStart[lastTodo.id]
      if (typeof start === 'number' && Number.isFinite(start)) {
        doneByMs = start + durOf(lastTodo) * 60000
      }
    }

    const goal: SectionGoal = {
      name: runName,
      firstId: runItems[0].id,
      lastId: runItems[count - 1].id,
      count,
      doneCount,
      doneByMs,
      allDone,
    }
    if (runGroupId) goal.groupId = runGroupId
    out.push(goal)
    runKey = ''
    runName = ''
    runGroupId = ''
    runItems = []
  }

  for (const it of items) {
    if (it.status === 'dropped' || it.draft) continue
    const grp = typeof it.group === 'string' ? it.group.trim() : ''
    if (!grp) {
      flush()
      continue
    }
    const gid = typeof it.groupId === 'string' ? it.groupId.trim() : ''
    const key = gid ? 'id:' + gid : 'name:' + grp
    if (key !== runKey) {
      flush()
      runKey = key
      runName = grp
      runGroupId = gid
    }
    runItems.push(it)
  }
  flush()

  return out
}
