// How the task types (tick, timer, sets, counter) and the core activities look on screen. What they are and how they
// behave is in core/taskType.ts and core/content.ts.
import type { Module, TaskType } from '../core/format'
import type { Item } from '../core/types'
import { CORE_IDS } from '../core/content'
import { findModule } from '../core/modules'
import { countOf } from '../core/taskType'
import { tx } from './settings/lang'

export const CORE_ID_SET = new Set<string>(CORE_IDS)

/** The core activities in their own order, with the user's changes to them. */
export const coreModules = (): Module[] => CORE_IDS.map(id => findModule(id)!)

/** Task-type visual badges, short descriptions, and sensible defaults for new blocks. */
export const TYPE_META: Record<
  TaskType,
  {
    label: string
    mark: string
    hint: string
    defMin: number
    defSize: 'small' | 'medium' | 'big'
    defReps?: number
    defGoal?: number
    defUnit?: string
  }
> = {
  tick: {
    label: 'Tick',
    mark: '☑',
    hint: 'Do it, tick it off',
    defMin: 10,
    defSize: 'small',
  },
  timer: {
    label: 'Timer',
    mark: '◷',
    hint: 'One stretch of time',
    defMin: 30,
    defSize: 'medium',
  },
  sets: {
    label: 'Rounds',
    mark: '▤',
    hint: 'Rounds with rests between',
    defMin: 25,
    defSize: 'big',
    defReps: 3,
  },
  counter: {
    label: 'Counter',
    mark: '#',
    hint: 'Count up to a goal',
    defMin: 20,
    defSize: 'medium',
    defGoal: 50,
    defUnit: 'cards',
  },
}

/** What kind of task an activity makes. */
export function moduleType(m: Module): TaskType {
  if (m.reps) return 'sets'
  if (m.goal) return 'counter'
  return m.type === 'tick' ? 'tick' : 'timer'
}

/** How far a counter is, for its bar and its label. */
export function counterOf(it: Item): { count: number; goal: number; unit: string; pct: number } {
  const goal = it.goal || 1,
    count = countOf(it)
  return {
    count,
    goal,
    unit: it.unit ? tx(it.unit.trim()) : '',
    pct: Math.min(100, Math.round((count / goal) * 100)),
  }
}
