// Pure zero-DOM demo state and finish-time projection helper for the landing page showcase.
// Zero runtime imports and zero localStorage access so node --test can run it directly and
// visitors can play with the demo without touching saved app data.

export type DemoPresetId = 'focus' | 'gym' | 'reset'
export type DemoLeafSize = 'minor' | 'mid' | 'major'
export type DemoSide = 'L' | 'R'

export interface DemoTaskTemplate {
  id: string
  title: string
  /** Duration per unit (or single activity) in minutes. */
  minutes: number
  /** Optional rep count (> 1 means repeated sets, e.g. 3×20m). */
  reps?: number
  /** Optional rest minutes between reps (applies reps - 1 times). */
  restMinutes?: number
  size: DemoLeafSize
  side: DemoSide
  /** Leaf icon (the same emoji style the app's built-in leaves use). */
  icon?: string
}

export interface DemoTask extends DemoTaskTemplate {
  done: boolean
  isBonus?: boolean
}

export interface DemoPreset {
  id: DemoPresetId
  label: string
  tagline: string
  /** Demo start anchor in minutes since midnight (e.g. 540 for 09:00). */
  startMin: number
  /** Break minutes between consecutive remaining activities. */
  gapMin: number
  tasks: readonly DemoTaskTemplate[]
  bonusTask: DemoTaskTemplate
}

export interface DemoState {
  presetId: DemoPresetId
  startMin: number
  gapMin: number
  tasks: DemoTask[]
  bonusAdded: boolean
}

export interface DemoTaskProjection {
  id: string
  startMin: number
  endMin: number
  totalMin: number
  startLabel: string
  endLabel: string
  durLabel: string
}

export interface DemoProjection {
  /** Projected finish time formatted as 5-character HH:MM (24h wrap). */
  doneBy: string
  /** Unwrapped projected finish time in minutes since midnight. */
  doneByMin: number
  /** Baseline finish time (minutes since midnight) for the active preset before edits. */
  baselineDoneByMin: number
  /** Difference in minutes from the preset baseline finish time. */
  deltaMin: number
  /** Total duration of all tasks in the demo (excluding inter-task breaks). */
  totalTaskMin: number
  /** Total duration of completed tasks. */
  doneTaskMin: number
  /** Remaining duration from startMin until doneByMin (includes remaining inter-task breaks). */
  remainingMin: number
  doneCount: number
  totalCount: number
  /** Completion percentage 0..100 (integer). */
  progressPct: number
  allDone: boolean
  tasks: Record<string, DemoTaskProjection>
}

export const DEMO_MIN_TASK_MIN = 5
export const DEMO_MAX_TASK_MIN = 240
export const DEMO_STEP_MIN = 15

export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: 'focus',
    label: 'Focus day',
    tagline: 'Deep work + steady breaks',
    startMin: 9 * 60,
    gapMin: 10,
    tasks: [
      { id: 'f-setup', title: 'Morning setup', icon: '☕', minutes: 20, size: 'minor', side: 'R' },
      {
        id: 'f-deep',
        title: 'Deep work',
        icon: '💻',
        minutes: 60,
        reps: 3,
        restMinutes: 10,
        size: 'major',
        side: 'L',
      },
      { id: 'f-lunch', title: 'Lunch & walk', icon: '🥪', minutes: 45, size: 'mid', side: 'R' },
      { id: 'f-ship', title: 'Review & ship', icon: '🚀', minutes: 90, size: 'major', side: 'L' },
    ],
    bonusTask: { id: 'f-stretch', title: 'Quick stretch', icon: '🤸', minutes: 15, size: 'minor', side: 'R' },
  },
  {
    id: 'gym',
    label: 'Gym & reading',
    tagline: 'Training sets + calm afternoon',
    startMin: 9 * 60 + 30,
    gapMin: 10,
    tasks: [
      { id: 'g-brk', title: 'Breakfast', icon: '🍳', minutes: 20, size: 'minor', side: 'R' },
      {
        id: 'g-gym',
        title: 'Gym session',
        icon: '🏋️',
        minutes: 20,
        reps: 3,
        restMinutes: 5,
        size: 'major',
        side: 'L',
      },
      { id: 'g-reset', title: 'Shower & meal', icon: '🚿', minutes: 45, size: 'mid', side: 'R' },
      { id: 'g-read', title: 'Reading', icon: '📖', minutes: 60, size: 'major', side: 'L' },
    ],
    bonusTask: { id: 'g-walk', title: 'Evening walk', icon: '🚶', minutes: 30, size: 'mid', side: 'R' },
  },
  {
    id: 'reset',
    label: 'Light reset',
    tagline: 'Errands + breathing room',
    startMin: 10 * 60,
    gapMin: 10,
    tasks: [
      { id: 'r-desk', title: 'Tidy desk', icon: '🧹', minutes: 20, size: 'minor', side: 'R' },
      { id: 'r-shop', title: 'Groceries', icon: '🛒', minutes: 45, size: 'mid', side: 'L' },
      { id: 'r-cook', title: 'Cook & eat', icon: '🍲', minutes: 50, size: 'mid', side: 'R' },
      { id: 'r-rest', title: 'Unwind', icon: '🛋️', minutes: 45, size: 'minor', side: 'L' },
    ],
    bonusTask: { id: 'r-journal', title: 'Journal', icon: '📝', minutes: 15, size: 'minor', side: 'R' },
  },
]

export function getDemoPreset(id: DemoPresetId): DemoPreset {
  return DEMO_PRESETS.find(p => p.id === id) ?? DEMO_PRESETS[0]
}

/** Format minutes since midnight as a 5-character 24h HH:MM string (wrapping cleanly across midnight). */
export function formatDemoMin(minSinceMidnight: number): string {
  const norm = ((Math.round(minSinceMidnight) % 1440) + 1440) % 1440
  const h = Math.floor(norm / 60)
  const m = norm % 60
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')
}

/** Total duration of a task in minutes, including between-rep rests when reps > 1. */
export function taskTotalMin(task: Pick<DemoTask, 'minutes' | 'reps' | 'restMinutes'>): number {
  const reps = task.reps && task.reps > 1 ? task.reps : 1
  const rest = reps > 1 ? (reps - 1) * (task.restMinutes ?? 0) : 0
  return reps * task.minutes + rest
}

/** Compact display label for a task's duration (e.g. "3×20m", "1h 30m", "45m"). */
export function formatTaskDur(task: Pick<DemoTask, 'minutes' | 'reps'>): string {
  if (task.reps && task.reps > 1) return `${task.reps}×${task.minutes}m`
  if (task.minutes >= 60) {
    const h = Math.floor(task.minutes / 60)
    const r = task.minutes % 60
    return r ? `${h}h ${r}m` : `${h}h`
  }
  return `${task.minutes}m`
}

/** Compact display label for a total duration in minutes (e.g. "6h 25m", "45m", "0m"). */
export function formatSpanMin(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m >= 60) {
    const h = Math.floor(m / 60)
    const r = m % 60
    return r ? `${h}h ${r}m` : `${h}h`
  }
  return `${m}m`
}

/** Create a fresh interactive demo state for a preset. */
export function createDemoState(presetId: DemoPresetId = 'focus'): DemoState {
  const preset = getDemoPreset(presetId)
  return {
    presetId: preset.id,
    startMin: preset.startMin,
    gapMin: preset.gapMin,
    tasks: preset.tasks.map(t => ({ ...t, done: false })),
    bonusAdded: false,
  }
}

/** Switch to another example preset, resetting edits cleanly. */
export function switchDemoPreset(presetId: DemoPresetId): DemoState {
  return createDemoState(presetId)
}

/** Adjust one task's per-unit duration by deltaMin (clamped to [5, 240]), returning a new state. */
export function adjustTaskDuration(state: DemoState, taskId: string, deltaMin: number): DemoState {
  let changed = false
  const tasks = state.tasks.map(t => {
    if (t.id !== taskId) return t
    const next = Math.max(DEMO_MIN_TASK_MIN, Math.min(DEMO_MAX_TASK_MIN, t.minutes + deltaMin))
    if (next === t.minutes) return t
    changed = true
    return { ...t, minutes: next }
  })
  return changed ? { ...state, tasks } : state
}

/** Toggle a specific task between todo and done, returning a new state. */
export function toggleTaskDone(state: DemoState, taskId: string): DemoState {
  let changed = false
  const tasks = state.tasks.map(t => {
    if (t.id !== taskId) return t
    changed = true
    return { ...t, done: !t.done }
  })
  return changed ? { ...state, tasks } : state
}

/** Mark the first remaining unticked task as done, returning a new state. */
export function tickFirstTodo(state: DemoState): DemoState {
  const first = state.tasks.find(t => !t.done)
  if (!first) return state
  return toggleTaskDone(state, first.id)
}

/** Add or remove the active preset's sample bonus activity while keeping other task edits intact. */
export function toggleBonusTask(state: DemoState): DemoState {
  const preset = getDemoPreset(state.presetId)
  if (state.bonusAdded) {
    return {
      ...state,
      bonusAdded: false,
      tasks: state.tasks.filter(t => t.id !== preset.bonusTask.id),
    }
  }
  return {
    ...state,
    bonusAdded: true,
    tasks: [...state.tasks, { ...preset.bonusTask, done: false, isBonus: true }],
  }
}

/** First unticked task id, or null when every task is done. */
export function activeDemoTaskId(state: DemoState): string | null {
  return state.tasks.find(t => !t.done)?.id ?? null
}

/** 0-based slot index where the live `.nowRoot` marker sits (right above the active task, or at end when all done). */
export function demoNowIndex(state: DemoState): number {
  const idx = state.tasks.findIndex(t => !t.done)
  return idx >= 0 ? idx : state.tasks.length
}

/** Live Play-mode status for the landing demo timeline. */
export function demoPlayStatus(state: DemoState): 'empty' | 'active' | 'all-done' {
  if (!state.tasks.length) return 'empty'
  return state.tasks.every(t => t.done) ? 'all-done' : 'active'
}

/** Map DemoLeafSize to the production timeline `.row` size class (`minor`, `big`, or none for `mid`). */
export function demoSizeClass(size: DemoLeafSize): '' | 'minor' | 'big' {
  return size === 'minor' ? 'minor' : size === 'major' ? 'big' : ''
}

/** Resolve which task the ±15m control should adjust: preferred unticked task if valid, else first unticked task. */
export function pickAdjustableTaskId(state: DemoState, preferredId?: string | null): string | null {
  if (preferredId) {
    const found = state.tasks.find(t => t.id === preferredId && !t.done)
    if (found) return found.id
  }
  return activeDemoTaskId(state)
}

/** True when the user has edited, ticked, reordered, or toggled anything away from the preset's initial state. */
export function isDemoModified(state: DemoState): boolean {
  if (state.bonusAdded) return true
  const preset = getDemoPreset(state.presetId)
  if (state.tasks.length !== preset.tasks.length) return true
  return state.tasks.some(
    (t, i) =>
      t.done ||
      t.id !== preset.tasks[i].id ||
      t.minutes !== preset.tasks[i].minutes ||
      t.side !== preset.tasks[i].side,
  )
}

/**
 * Move one task to a new position in the day (drag up/down on the landing tree), returning a new state.
 * The index is clamped to the list; leaves keep alternating sides by their new position, like the app's tree.
 */
export function moveDemoTask(state: DemoState, taskId: string, toIndex: number): DemoState {
  const from = state.tasks.findIndex(t => t.id === taskId)
  if (from < 0) return state
  const to = Math.max(0, Math.min(state.tasks.length - 1, Math.round(toIndex)))
  if (to === from) return state
  const tasks = state.tasks.slice()
  const [moved] = tasks.splice(from, 1)
  tasks.splice(to, 0, moved)
  return { ...state, tasks: tasks.map((t, i) => ({ ...t, side: i % 2 ? 'L' : 'R' })) }
}

/** Set one task's per-unit duration directly (clamped to [5, 240], snapped to 5 minutes), returning a new state. */
export function setTaskDuration(state: DemoState, taskId: string, minutes: number): DemoState {
  const t = state.tasks.find(x => x.id === taskId)
  if (!t || !Number.isFinite(minutes)) return state
  const snapped = Math.round(minutes / DEMO_MIN_TASK_MIN) * DEMO_MIN_TASK_MIN
  return adjustTaskDuration(state, taskId, snapped - t.minutes)
}

function projectEndMin(startMin: number, gapMin: number, tasks: readonly DemoTask[]): number {
  let cursor = startMin
  let placed = 0
  for (const t of tasks) {
    if (t.done) continue
    if (placed > 0) cursor += gapMin
    cursor += taskTotalMin(t)
    placed++
  }
  return cursor
}

/** Project start times, finish time, progress percentage, and baseline delta for the demo state. */
export function projectDemo(state: DemoState): DemoProjection {
  const preset = getDemoPreset(state.presetId)
  const baselineTasks: DemoTask[] = preset.tasks.map(t => ({ ...t, done: false }))
  const baselineDoneByMin = projectEndMin(preset.startMin, preset.gapMin, baselineTasks)

  let cursor = state.startMin
  let placed = 0
  let totalTaskMin = 0
  let doneTaskMin = 0
  let doneCount = 0
  const taskMap: Record<string, DemoTaskProjection> = {}

  for (const t of state.tasks) {
    const total = taskTotalMin(t)
    totalTaskMin += total
    if (t.done) {
      doneTaskMin += total
      doneCount++
      taskMap[t.id] = {
        id: t.id,
        startMin: state.startMin,
        endMin: state.startMin,
        totalMin: total,
        startLabel: 'done',
        endLabel: formatDemoMin(state.startMin),
        durLabel: formatTaskDur(t),
      }
      continue
    }
    if (placed > 0) cursor += state.gapMin
    const startMin = cursor
    const endMin = startMin + total
    cursor = endMin
    placed++
    taskMap[t.id] = {
      id: t.id,
      startMin,
      endMin,
      totalMin: total,
      startLabel: formatDemoMin(startMin),
      endLabel: formatDemoMin(endMin),
      durLabel: formatTaskDur(t),
    }
  }

  const doneByMin = cursor
  const remainingMin = Math.max(0, doneByMin - state.startMin)
  const totalCount = state.tasks.length
  const progressPct = totalTaskMin > 0 ? Math.round((doneTaskMin / totalTaskMin) * 100) : 0

  return {
    doneBy: formatDemoMin(doneByMin),
    doneByMin,
    baselineDoneByMin,
    deltaMin: doneByMin - baselineDoneByMin,
    totalTaskMin,
    doneTaskMin,
    remainingMin,
    doneCount,
    totalCount,
    progressPct,
    allDone: totalCount > 0 && doneCount === totalCount,
    tasks: taskMap,
  }
}
