// UI-side adapter for SCHEMA.md v2 core activities and task types (tick, timer, sets, counter).
// Keeps src/core/ data-layer files untouched on antigravity/work; after merging claude/work,
// itemType / bumpCounter / CORE_ACTIVITY_IDS can delegate directly to core/taskType.ts and core/content.ts.
import type { Module } from '../core/format'
import type { CardTpl, Item, Size } from '../core/types'
import { allModules } from '../core/modules'

export type TaskType = 'tick' | 'timer' | 'sets' | 'counter'

/** Extra v2 fields carried on Item / Module / CardTpl per SCHEMA.md (without modifying core/types.ts). */
export interface TaskTypeFields {
  type?: TaskType
  goal?: number
  unit?: string
  count?: number
}

export type ItemV2 = Item & TaskTypeFields
export type ModuleV2 = Module & TaskTypeFields
export type CardTplV2 = CardTpl &
  TaskTypeFields & {
    tag?: string
    tagUrl?: string
    atHm?: string
  }

/** Core activity IDs in SCHEMA.md order (custom is always shown last in pickers). */
export const CORE_ACTIVITY_IDS = [
  'walk',
  'shower',
  'meal',
  'med',
  'read',
  'fun-reading',
  'anki',
  'language-output',
  'project-work',
  'job-search',
  'exercise',
] as const

export interface CorePreset {
  id: string
  name: string
  icon: string
  type: TaskType
  minutes: number
  size: 'small' | 'medium' | 'big' | 'anchor'
  reps?: number
  goal?: number
  unit?: string
  description?: string
  fields?: Module['fields']
}

/** Sensible defaults for every core activity from SCHEMA.md §Core activities. */
export const CORE_PRESETS: CorePreset[] = [
  { id: 'walk', name: 'Walk', icon: '🚶', type: 'timer', minutes: 30, size: 'medium' },
  { id: 'shower', name: 'Shower', icon: '🚿', type: 'tick', minutes: 10, size: 'small' },
  {
    id: 'meal',
    name: 'Meal or cooking',
    icon: '🍳',
    type: 'timer',
    minutes: 30,
    size: 'small',
    fields: [{ key: 'dish', label: 'Dish', type: 'text' }],
  },
  { id: 'med', name: 'Meditation', icon: '🧘', type: 'timer', minutes: 15, size: 'small' },
  {
    id: 'read',
    name: 'Reading',
    icon: '📖',
    type: 'sets',
    minutes: 25,
    reps: 3,
    size: 'big',
    fields: [{ key: 'book', label: 'Book', type: 'text' }],
  },
  {
    id: 'fun-reading',
    name: 'Fun reading',
    icon: '📚',
    type: 'timer',
    minutes: 30,
    size: 'big',
    fields: [{ key: 'book', label: 'Book', type: 'text' }],
  },
  {
    id: 'anki',
    name: 'Anki',
    icon: '🗂️',
    type: 'counter',
    minutes: 20,
    goal: 50,
    unit: 'cards',
    size: 'medium',
    fields: [{ key: 'deck', label: 'Deck', type: 'text' }],
  },
  {
    id: 'language-output',
    name: 'Language output',
    icon: '🗣️',
    type: 'timer',
    minutes: 25,
    size: 'medium',
    fields: [
      { key: 'language', label: 'Language', type: 'text' },
      { key: 'topic', label: 'Topic', type: 'text' },
    ],
  },
  {
    id: 'project-work',
    name: 'Project work',
    icon: '💻',
    type: 'sets',
    minutes: 45,
    reps: 2,
    size: 'big',
    fields: [{ key: 'project', label: 'Project', type: 'text' }],
  },
  {
    id: 'job-search',
    name: 'Job search',
    icon: '💼',
    type: 'timer',
    minutes: 45,
    size: 'big',
    fields: [{ key: 'applications', label: 'Applications', type: 'number' }],
  },
  {
    id: 'exercise',
    name: 'Exercise',
    icon: '🏋️',
    type: 'sets',
    minutes: 15,
    reps: 3,
    size: 'big',
    fields: [{ key: 'focus', label: 'Focus', type: 'text' }],
  },
]

export const CORE_ID_SET = new Set<string>(CORE_ACTIVITY_IDS)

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
    label: 'Sets',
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

const VALID_TYPES = new Set<TaskType>(['tick', 'timer', 'sets', 'counter'])

/** Resolve the task type of a live Item (honors SCHEMA.md `type`, with clean fallback for v1 items). */
export function itemType(it: Item): TaskType {
  const v = it as ItemV2
  if (v.type && VALID_TYPES.has(v.type)) return v.type
  if (typeof v.goal === 'number' && v.goal > 0) return 'counter'
  if (typeof it.reps === 'number' && it.reps > 0) return 'sets'
  const preset = CORE_PRESETS.find(p => p.id === it.k)
  if (preset && preset.type === 'tick') return 'tick'
  return 'timer'
}

/** Resolve the task type of a Module. */
export function moduleType(m: Module): TaskType {
  const v = m as ModuleV2
  if (v.type && VALID_TYPES.has(v.type)) return v.type
  if (typeof v.goal === 'number' && v.goal > 0) return 'counter'
  if (typeof m.reps === 'number' && m.reps > 0) return 'sets'
  const preset = CORE_PRESETS.find(p => p.id === m.id)
  if (preset) return preset.type
  return 'timer'
}

/** Counter state for a counter item. */
export function counterOf(it: Item): { count: number; goal: number; unit: string; pct: number } {
  const v = it as ItemV2
  const goal = Math.max(1, Math.round(v.goal || 10))
  const count = Math.max(0, Math.round(v.count || 0))
  const unit = (v.unit || '').trim()
  const pct = Math.min(100, Math.round((count / goal) * 100))
  return { count, goal, unit, pct }
}

/** Increment or decrement a counter item's count. Returns 'completed' when reaching goal from below. */
export function bumpCounter(it: Item, delta: number): 'completed' | 'updated' {
  const v = it as ItemV2
  const goal = Math.max(1, Math.round(v.goal || 10))
  const prev = Math.max(0, Math.round(v.count || 0))
  const next = Math.max(0, prev + Math.round(delta))
  v.count = next
  return prev < goal && next >= goal && it.status !== 'done' ? 'completed' : 'updated'
}

const sizeToInternal = (s: CorePreset['size']): Size =>
  s === 'small' ? 'minor' : s === 'medium' ? 'mid' : s === 'anchor' ? 'xl' : 'major'

/** Convert a CorePreset into a ModuleV2. */
export function presetToModule(p: CorePreset): ModuleV2 {
  const m: ModuleV2 = {
    id: p.id,
    name: p.name,
    icon: p.icon,
    size: p.size,
    minutes: p.minutes,
    type: p.type,
  }
  if (p.reps) m.reps = p.reps
  if (p.goal) m.goal = p.goal
  if (p.unit) m.unit = p.unit
  if (p.description) m.description = p.description
  if (p.fields) m.fields = p.fields
  return m
}

/** Convert a CorePreset into a CardTplV2. */
export function presetToTemplate(p: CorePreset): CardTplV2 {
  const tpl: CardTplV2 = {
    k: p.id,
    t: p.name,
    m: p.minutes,
    w: sizeToInternal(p.size),
    ic: p.icon,
    d: p.description || '',
    type: p.type,
  }
  if (p.reps) tpl.reps = p.reps
  if (p.goal) tpl.goal = p.goal
  if (p.unit) tpl.unit = p.unit
  return tpl
}

/**
 * Core modules in SCHEMA.md order: uses the real module from allModules() when present
 * (including user overrides and Claude's core/content.ts additions), else the SCHEMA.md preset.
 */
export function coreModules(): ModuleV2[] {
  const byId = new Map(allModules().map(m => [m.id, m as ModuleV2]))
  return CORE_PRESETS.map(p => {
    const have = byId.get(p.id)
    if (!have) return presetToModule(p)
    return {
      ...presetToModule(p),
      ...have,
      type: (have as ModuleV2).type || p.type,
    }
  })
}

/** Apply extra v2 template fields (type, goal, unit, tag, tagUrl, atHm) onto an instantiated Item. */
export function applyTemplateExtras(it: Item, t: CardTplV2, resolveTime?: (hmStr: string) => number): Item {
  const v = it as ItemV2
  if (t.type) v.type = t.type
  if (typeof t.goal === 'number' && t.goal > 0) {
    v.goal = t.goal
    if (v.count == null) v.count = 0
  }
  if (t.unit) v.unit = t.unit
  if (t.tag) it.tag = t.tag
  if (t.tagUrl) it.tagUrl = t.tagUrl
  if (t.atHm && resolveTime) it.at = resolveTime(t.atHm)
  return it
}
