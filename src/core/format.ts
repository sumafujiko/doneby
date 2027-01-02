// The doneby file format, version 2: what AIs write, what import reads and export writes. SCHEMA.md explains it.
// checkFile() takes whatever was parsed (core/repair.ts), fixes what it safely can, leaves out what it can't use and
// says so, one note each. Kept free of app imports so scripts can run it with plain Node.
// schema/doneby.schema.json describes the same thing for other tools; keep the three in step.
import { cleanBlocks } from './kind.ts'
import { parseClock } from './time.ts'
import type { DayPart } from './types.ts'

export const FORMAT = 2

export type SizeName = 'small' | 'medium' | 'big' | 'anchor'
export type RarityName = 'routine' | 'steady' | 'keystone' | 'anchor'
export type TaskType = 'tick' | 'timer' | 'sets' | 'counter'
/** How a task's time works: a fixed length, no known length, or whatever is left until the next thing. */
export type TimeKind = 'clock' | 'open' | 'fill'
export type BreakName = 'break' | 'stretch' | 'water' | 'air' | 'eyes'
export type FieldType = 'text' | 'number' | 'choice' | 'tags'
export type Value = string | number | string[]

/** A setting or tag a module asks for, e.g. the book for Reading. */
export interface Field {
  key: string
  label: string
  type: FieldType
  options?: string[]
  unit?: string
}

/** A leaf on the spine: what an activity is and how it is tracked. */
export interface Module {
  id: string
  name: string
  icon?: string
  size?: SizeName
  /** the priority its new tasks start with; unset is steady (must-do) */
  rarity?: RarityName
  type?: TaskType
  /** how its time works: clock (fixed), open (unknown) or fill (what is left) */
  kind?: TimeKind
  minutes: number // per rep for rep modules
  reps?: number
  goal?: number
  unit?: string
  description?: string
  smaller?: { name: string; minutes: number } // offered when skipping
  links?: { name: string; url: string }[]
  fields?: Field[]
  /** it is counted wherever one of these is mentioned (core/counters.ts); an empty list turns that off */
  words?: string[]
  /** keep its + button on the day */
  button?: boolean
  /** written by exports for activities that ship with the app: read, but never saved */
  builtin?: boolean
}

export interface Check {
  text: string
  done?: boolean
}

/**
 * One task in a plan. Either `module` (an id) or `name` is needed; anything given overrides the module.
 * When a plan changes a day that has tasks, a field left out keeps its value and null clears it.
 */
export interface PlanItem {
  id?: string
  module?: string
  name?: string
  icon?: string | null
  size?: SizeName
  type?: TaskType
  /** how its time works: clock (fixed), open (unknown) or fill (what is left) */
  kind?: TimeKind | null
  /** the part of the day it is in: a name from the plan's `blocks` */
  block?: string | null
  /** id of the task it was done inside of */
  parent?: string | null
  /** on a "doneby change" plan: what happens to this task. Without it, a task that is there changes, another is new */
  change?: 'new' | 'changed' | 'removed'
  /** on a "doneby change" plan: the name of the task it goes after or before; `*` is all of them */
  after?: string
  before?: string
  /** the name of the task it is done during, where there is no id to give */
  during?: string | null
  minutes?: number
  start?: string | null // HH:MM, 24+ after midnight
  /** a soft start, "around 19:00": HH:MM. Never late */
  around?: string | null
  /** a soft end, "until about 14:00": HH:MM */
  until?: string | null
  reps?: number | null
  rest?: number | null // minutes of rest between this card's reps (none after the last); overrides the default
  goal?: number | null
  unit?: string | null
  side?: 'left' | 'right'
  breakBefore?: number | null // minutes; overrides the day's break before this card
  breakKind?: BreakName | null
  description?: string | null
  values?: Record<string, Value | null> | null
  checks?: Check[] | null
  tag?: string | null
  link?: string | null
  /** how a meal comes about, and how long the cooking before it takes (minutes) */
  made?: 'cooked' | 'takeaway' | 'out'
  cook?: number
  /** who it is done with: names. On a change, everybody who comes along */
  with?: string[] | null
  /** where it is done */
  place?: string | null
  /** what goes with it and counts, such as a coffee: activity id → how many, or with details ({ n, drink, where }) */
  counts?: Record<string, number | null | ({ n?: number } & Record<string, Value>)> | null
  group?: string | null
  groupId?: string
  /** how big a deal it is: anchor (the big one today), keystone (bigger), steady (normal), routine (everyday). Without a
   *  word about `optional`, routine means optional too, as it always did in files */
  priority?: RarityName
  /** nobody misses it when it is left. Says it whatever the colour is */
  optional?: boolean
  /** only a look, from before colours meant priority; read as the priority when there is none */
  rarity?: RarityName | null
  /** names of the fields the AI guessed: shown in the preview, never saved */
  guessed?: string[]
  status?: 'todo' | 'done' | 'dropped'
  /** HH:MM, roughly when a done task was finished. `start` on a done task is then when it began. */
  doneAt?: string
  /** a done task: it began right when that one ended (its name, or "previous"), or when I got up ("wake") */
  since?: string
  /** done, but only the part of the day is known ("finished this morning") */
  doneAbout?: DayPart
  setsDone?: number
  count?: number
  /** the app's own fields, exactly as saved, where the ones above can't say it (core/apply.ts) */
  app?: Record<string, unknown>
}

export interface PlanBlock {
  name: string
  role?: 'must' | 'free' | 'work'
  by?: string // HH:MM
}

/** What a stretch of the day is like: ill, travelling, visitors. Never a task (core/states.ts) */
export interface PlanState {
  name: string
  icon?: string
  start?: string // HH:MM, 24+ after midnight; without one it is the whole day
  end?: string // HH:MM
  /** the must-dos should be done before it begins */
  before?: boolean
  /** on a "doneby change" plan: it is taken off the day */
  change?: 'removed'
}

export interface Plan {
  /** a small change: `items` has only what is new, different or gone, and everything else stays */
  change?: boolean
  date?: string // YYYY-MM-DD
  start?: string | null
  wake?: string | null
  gap?: number | null // default break between cards, minutes
  bed?: string | null
  guessed?: string[]
  /** named parts of the day, each with its own done-by */
  blocks?: PlanBlock[] | null
  /** states of the day, beside the tasks */
  states?: PlanState[]
  items: PlanItem[]
  app?: Record<string, unknown>
}

/** What happened to one card on one day. */
export interface LogEntry {
  date: string
  module: string
  name: string
  status: 'done' | 'dropped' | 'not reached'
  plannedMinutes: number
  actualMinutes?: number
  /** nobody measured it; the person said it was about this long */
  reportedMinutes?: number
  /** can the real time be believed: sure, unsure or outlier (docs/DATA.md) */
  trust?: 'sure' | 'unsure' | 'outlier'
  kind?: TimeKind
  block?: string
  reps?: number
  repsDone?: number
  start?: string // ISO time
  end?: string // ISO time
  values?: Record<string, Value>
  smaller?: boolean
  reason?: string
}

export interface DonebyFile {
  doneby: 1 | 2
  kind?: 'plan' | 'day' | 'modules' | 'all'
  created?: string
  note?: string
  modules?: Module[]
  plan?: Plan
  log?: LogEntry[]
  [extra: string]: unknown // e.g. a full backup carries `settings`, `days` and `extra`
}

/** Something the check did or found. `text` is an English text with {placeholders}, translated when shown. */
export interface Note {
  kind: 'fix' | 'skip' | 'warn'
  text: string
  vars?: Record<string, string | number>
}

export interface Checked {
  ok: boolean
  /** why nothing could be used, in English */
  errors: string[]
  problems: Note[]
  /** what was repaired, left out or looks odd in a file that can be used */
  notes: Note[]
  file?: DonebyFile
}

/** Every text a note can have (tests check that each one is translated). */
export const NOTES = {
  notAFile: 'There is no plan in this text',
  newer: 'This file was made by a newer version of done/by: update the app first',
  noItems: 'The plan has no tasks',
  changed: '{task}: {field} “{from}” was read as {to}',
  unused: '{task}: {field} “{from}” can’t be used, so it was left out',
  noName: 'Task {n} has no name, so it was left out',
  notUsed: '{task}: done/by has no use for {fields}',
  unknown: '{task}: there is no activity called “{from}”, so it is a one-off task',
  smallSets: '{task}: a small task can’t have rounds, so it is medium now',
  checksSets: '{task}: a task with rounds can’t have steps too, so the steps were left out',
  noGoal: '{task}: a counter needs a goal, so it is a normal task now',
  nextDay: '{task}: {t} was read as the next morning',
  badTime: '{task}: invalid time “{raw}” was ignored',
  zeroLen: '{task}: zero length “{raw}” was ignored',
  oldExport: 'This is an older export: only its tasks, times and tags can be brought back',
} as const

export const noteText = (n: Note) =>
  n.text.replace(/\{(\w+)\}/g, (all, k: string) => String(n.vars?.[k] ?? all))

const SIZES = ['small', 'medium', 'big', 'anchor'],
  RARITY_NAMES = ['routine', 'steady', 'keystone', 'anchor'],
  TASK_TYPES = ['tick', 'timer', 'sets', 'counter'],
  BREAKS = ['break', 'stretch', 'water', 'air', 'eyes'],
  TYPES = ['text', 'number', 'choice', 'tags'],
  TIME_KINDS = ['clock', 'open', 'fill'],
  DAY_PARTS: DayPart[] = ['morning', 'midday', 'afternoon', 'evening', 'night'],
  KIND_WORDS: Record<string, string> = {
    fixed: 'clock',
    timed: 'clock',
    unknown: 'open',
    flexible: 'open',
    fills: 'fill',
    gap: 'fill',
  },
  /** other words an AI may use for a size */
  SIZE_WORDS: Record<string, string> = {
    low: 'small',
    minor: 'small',
    mid: 'medium',
    normal: 'medium',
    large: 'big',
    high: 'big',
    major: 'big',
  },
  /** other words for how much a task matters */
  PRIORITY_WORDS: Record<string, string> = {
    main: 'anchor',
    'main thing': 'anchor',
    highest: 'anchor',
    top: 'anchor',
    critical: 'anchor',
    important: 'keystone',
    high: 'keystone',
    big: 'keystone',
    must: 'steady',
    'must-do': 'steady',
    medium: 'steady',
    normal: 'steady',
    optional: 'routine',
    free: 'routine',
    low: 'routine',
    small: 'routine',
  }

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)

/** An activity id: lowercase letters of any language, numbers and dashes. */
export const isModuleId = (s: string) =>
  s.length <= 80 && /^[\p{L}\p{N}][\p{L}\p{M}\p{N}-]*$/u.test(s) && s === s.toLowerCase()
/** A task's id: safe to use in the page and as a timer id. */
export const isItemId = (s: unknown): s is string =>
  typeof s === 'string' && /^[\p{L}\p{M}\p{N}_-]{1,80}$/u.test(s)
const isKey = (s: string) =>
  !!s.trim() && s.length <= 60 && !/["<>\u0000-\u001f]/.test(s) && s !== '__proto__'
export const isWebLink = (s: unknown): s is string =>
  typeof s === 'string' && /^https?:\/\/\S+$/i.test(s.trim())

/** A real calendar date as YYYY-MM-DD, or null. Takes 2026-1-5 and a full timestamp too. */
export function cleanDate(x: unknown): string | null {
  const m = typeof x === 'string' ? /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(x.trim()) : null
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null
  return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0')
}

/** A clock time as HH:MM, 24 and up for after midnight, or null: "9:30", "2pm", "25:30", "2026-12-28T14:00". */
export function cleanClock(x: unknown): string | null {
  let s = typeof x === 'number' ? String(x) : typeof x === 'string' ? x.trim() : ''
  const iso = /^\d{4}-\d{2}-\d{2}[T ](\d{2}:\d{2})(.*)$/.exec(s)
  if (iso) {
    if (/(z|[+-]\d{2}:?\d{2})$/i.test(iso[2])) {
      const d = new Date(s)
      if (isNaN(+d)) return null
      return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    }
    s = iso[1]
  }
  s = s.replace(/^(\d{1,2}[:.]\d{2})[:.]\d{2}$/, '$1')
  const late = /^(2[4-9]|3\d|4[0-7])[:.]([0-5]\d)$/.exec(s)
  if (late) return late[1] + ':' + late[2]
  if (/^noon$/i.test(s)) return '12:00'
  if (/^midnight$/i.test(s)) return '24:00'
  return parseClock(s)
}

/** A length in whole minutes from a number or words like "30 min", "1h 30m", "1:30", or null. */
export function cleanMinutes(x: unknown): number | null {
  if (typeof x === 'number') return isFinite(x) ? Math.round(x) : null
  if (typeof x !== 'string') return null
  const s = x
    .trim()
    .toLowerCase()
    .replace(/^(~|about|ca\.?|approx\.?)\s*/, '')
    .replace(',', '.')
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(+s)
  const hm = /^(\d{1,2}):(\d{2})$/.exec(s)
  if (hm) return +hm[1] * 60 + +hm[2]
  const m =
    /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?|r)?)?\s*(?:and\s*)?(?:(\d+(?:\.\d+)?)\s*(?:m(?:in(?:ute)?s?)?\.?)?)?$/.exec(
      s,
    )
  return m && (m[1] || m[2]) ? Math.round(+(m[1] || 0) * 60 + +(m[2] || 0)) : null
}

// ---- names of fields, and the other names AIs give them ----
export const PLAN_KEYS = [
  'change',
  'date',
  'start',
  'wake',
  'gap',
  'bed',
  'guessed',
  'blocks',
  'states',
  'items',
  'app',
]
const PLAN_ALIAS: Record<string, string> = {
  tasks: 'items',
  activities: 'items',
  schedule: 'items',
  day: 'date',
  starttime: 'start',
  planstart: 'start',
  begin: 'start',
  waketime: 'wake',
  wakeup: 'wake',
  wakeuptime: 'wake',
  bedtime: 'bed',
  sleep: 'bed',
  break: 'gap',
  breaks: 'gap',
  breakminutes: 'gap',
  guesses: 'guessed',
  guess: 'guessed',
  assumptions: 'guessed',
}
export const ITEM_KEYS = [
  'id',
  'module',
  'name',
  'icon',
  'size',
  'priority',
  'optional',
  'made',
  'cook',
  'type',
  'kind',
  'block',
  'parent',
  'change',
  'after',
  'before',
  'during',
  'minutes',
  'start',
  'around',
  'until',
  'reps',
  'rest',
  'goal',
  'unit',
  'side',
  'breakBefore',
  'breakKind',
  'description',
  'values',
  'checks',
  'tag',
  'link',
  'with',
  'place',
  'counts',
  'group',
  'groupId',
  'rarity',
  'guessed',
  'status',
  'doneAt',
  'since',
  'doneAbout',
  'setsDone',
  'count',
  'app',
]
const ITEM_ALIAS: Record<string, string> = {
  t: 'name',
  title: 'name',
  task: 'name',
  activity: 'name',
  label: 'name',
  ic: 'icon',
  emoji: 'icon',
  m: 'minutes',
  duration: 'minutes',
  durationminutes: 'minutes',
  durationmin: 'minutes',
  mins: 'minutes',
  min: 'minutes',
  length: 'minutes',
  w: 'size',
  d: 'description',
  gb: 'breakBefore',
  gbt: 'breakKind',
  prio: 'priority',
  time: 'start',
  starttime: 'start',
  at: 'start',
  begin: 'start',
  end: 'end',
  endtime: 'end',
  sets: 'reps',
  restminutes: 'rest',
  importance: 'priority',
  target: 'goal',
  break: 'breakBefore',
  breakminutes: 'breakBefore',
  gap: 'breakBefore',
  note: 'description',
  notes: 'description',
  details: 'values',
  checklist: 'checks',
  steps: 'checks',
  subtasks: 'checks',
  url: 'link',
  tagurl: 'link',
  guesses: 'guessed',
  guess: 'guessed',
  assumptions: 'guessed',
  done: 'status',
  completed: 'status',
  people: 'with',
  who: 'with',
  company: 'with',
  location: 'place',
  where: 'place',
  repsdone: 'setsDone',
  donetime: 'doneAt',
  finishedat: 'doneAt',
  finished: 'doneAt',
  completedat: 'doneAt',
  endedat: 'doneAt',
  moduleid: 'module',
}
export const MODULE_KEYS = [
  'id',
  'name',
  'icon',
  'size',
  'rarity',
  'type',
  'kind',
  'minutes',
  'reps',
  'goal',
  'unit',
  'description',
  'smaller',
  'links',
  'fields',
  'words',
  'button',
  'builtin',
]
const MODULE_ALIAS: Record<string, string> = {
  title: 'name',
  emoji: 'icon',
  duration: 'minutes',
  mins: 'minutes',
  sets: 'reps',
  target: 'goal',
  note: 'description',
}

const plainKey = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '')
/** `o` with its fields under the names the format uses, and the names it has no use for. */
function named(o: Obj, keys: string[], alias: Record<string, string>) {
  const out: Obj = {},
    unused: string[] = [],
    byPlain = new Map(keys.map(k => [plainKey(k), k]))
  for (const k of keys) if (o[k] !== undefined) out[k] = o[k]
  for (const k of Object.keys(o)) {
    if (keys.includes(k)) continue
    const to = byPlain.get(plainKey(k)) || alias[plainKey(k)]
    if (to && out[to] === undefined) out[to] = o[k]
    else if (!to) unused.push(k)
  }
  return { out, unused }
}

const show = (x: unknown) => {
  const s = typeof x === 'string' ? x : JSON.stringify(x) || ''
  return s.length > 40 ? s.slice(0, 40) + '…' : s
}
const text = (x: unknown, max: number): string | undefined => {
  if (typeof x === 'number' || typeof x === 'boolean') x = String(x)
  return typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined
}

/** Reads one object's fields and notes what had to change. `task` names it in the notes. */
function reader(src: Obj, out: Obj, task: string, notes: Note[]) {
  const drop = (field: string) =>
    notes.push({ kind: 'skip', text: NOTES.unused, vars: { task, field, from: show(src[field]) } })
  const fixed = (field: string, to: unknown) =>
    notes.push({
      kind: 'fix',
      text: NOTES.changed,
      vars: { task, field, from: show(src[field]), to: String(to) },
    })
  /** null clears a field, where that means something */
  const given = (f: string, clears: boolean) => {
    if (src[f] === undefined) return false
    if (src[f] !== null) return true
    if (clears) out[f] = null
    return false
  }
  return {
    drop,
    text(f: string, max: number, clears = false) {
      if (!given(f, clears)) return
      const t = text(src[f], max)
      if (t !== undefined) out[f] = t
      else if (src[f] === '') out[f] = clears ? null : undefined
      else drop(f)
      if (out[f] === undefined) delete out[f]
    },
    /** a whole number between min and max; a value outside is moved to the nearest */
    num(f: string, min: number, max: number, clears = false, read = cleanMinutes) {
      if (!given(f, clears)) return
      const n = read(src[f])
      if (n === null || (n < min && min > 0)) return drop(f)
      const v = Math.min(max, Math.max(min, n))
      out[f] = v
      if (v !== src[f] && String(v) !== String(src[f]).trim()) fixed(f, v)
    },
    pick(f: string, list: string[], clears = false, words: Record<string, string> = {}) {
      if (!given(f, clears)) return
      const s = String(src[f]).trim().toLowerCase(),
        v = list.includes(s) ? s : words[s]
      if (!v) return drop(f)
      out[f] = v
      if (v !== s) fixed(f, v)
    },
    clock(f: string, clears = false) {
      if (!given(f, clears)) return
      const v = cleanClock(src[f])
      if (!v) return drop(f)
      out[f] = v
      if (v !== src[f] && !(typeof src[f] === 'string' && '0' + src[f] === v)) fixed(f, v)
    },
    guessed() {
      const g = src.guessed
      if (g === true) out.guessed = ['']
      else if (typeof g === 'string' && g.trim()) out.guessed = g.split(',').map(x => x.trim())
      else if (Array.isArray(g)) out.guessed = g.filter(x => typeof x === 'string' && x.trim())
      if (Array.isArray(out.guessed) && !out.guessed.length) delete out.guessed
    },
  }
}

function checkValues(x: unknown): { v: Record<string, Value | null>; bad: string[] } | null {
  if (!isObj(x)) return null
  const v: Record<string, Value | null> = {},
    bad: string[] = []
  for (const [k, y] of Object.entries(x)) {
    if (!isKey(k)) bad.push(show(k))
    else if (y === null || typeof y === 'string' || (typeof y === 'number' && isFinite(y))) v[k] = y
    else if (typeof y === 'boolean') v[k] = y ? 'yes' : 'no'
    else if (Array.isArray(y) && y.every(s => typeof s === 'string' || typeof s === 'number'))
      v[k] = y.map(String)
    else bad.push(k)
  }
  return { v, bad }
}

function checkItem(raw: unknown, n: number, notes: Note[]): PlanItem | null {
  if (typeof raw === 'string' && raw.trim()) raw = { name: raw }
  const { out: src, unused } = isObj(raw) ? named(raw, ITEM_KEYS, ITEM_ALIAS) : { out: {} as Obj, unused: [] }
  const out: Obj = {},
    module = text(src.module, 80),
    name = text(src.name, 200)
  if (!module && !name) {
    notes.push({ kind: 'skip', text: NOTES.noName, vars: { n } })
    return null
  }
  const task = name || module!,
    r = reader(src, out, task, notes)
  if (module && !(module.toLowerCase() === 'custom' && name)) out.module = module
  if (name) out.name = name
  if (isItemId(src.id)) out.id = src.id
  else if (typeof src.id === 'number') out.id = String(src.id)
  r.text('icon', 16, true)
  r.pick('size', SIZES, false, SIZE_WORDS)
  if (src.type !== undefined && TASK_TYPES.includes(String(src.type).toLowerCase()))
    r.pick('type', TASK_TYPES)
  else if (src.type != null) r.drop('type')
  r.pick('kind', TIME_KINDS, true, KIND_WORDS)
  r.text('block', 100, true)
  if (src.parent === null || isItemId(src.parent)) out.parent = src.parent
  r.pick('change', ['new', 'changed', 'removed'])
  r.text('after', 200)
  r.text('before', 200)
  r.text('during', 200, true)
  r.clock('around', true)
  r.clock('until', true)
  // "09:30 - 10:15" gives a start and an end
  const range = typeof src.start === 'string' ? /^(.+?)\s*(?:-|–|—|to|until)\s*(.+)$/i.exec(src.start) : null
  if (range && cleanClock(range[1]) && cleanClock(range[2])) {
    src.start = range[1]
    src.end ??= range[2]
  }
  r.clock('start', true)
  r.num('minutes', 1, 600)
  const from = cleanClock(src.start),
    to = cleanClock(src.end ?? (src.reps ? undefined : src.doneAt))
  if (out.minutes === undefined && from && to) {
    const mins = (s: string) => +s.split(':')[0] * 60 + +s.split(':')[1]
    const len = (mins(to) - mins(from) + 1440) % 1440
    if (len >= 1 && len <= 600) out.minutes = len
  }
  r.num('reps', 0, 20, true)
  r.num('rest', 0, 120, true)
  r.num('goal', 1, 1e6, true)
  r.text('unit', 30, true)
  r.pick('side', ['left', 'right'])
  r.num('breakBefore', 0, 120, true)
  r.pick('breakKind', BREAKS, true)
  r.text('description', 2000, true)
  r.text('tag', 100, true)
  if (src.link === null || src.link === '') out.link = null
  else if (isWebLink(src.link)) out.link = src.link.trim()
  else if (src.link !== undefined) r.drop('link')
  r.text('place', 60, true)
  if (src.with === null) out.with = null
  else if (src.with !== undefined) {
    const who = (Array.isArray(src.with) ? src.with : String(src.with).split(/\s*[,;、]\s*/))
      .flatMap(x => text(isObj(x) ? (x.name ?? x.t) : x, 60) ?? [])
      .slice(0, 20)
    if (who.length) out.with = who
    else if (!Array.isArray(src.with)) r.drop('with')
  }
  if (src.counts === null) out.counts = null
  else if (src.counts !== undefined) {
    const list = Array.isArray(src.counts)
      ? Object.fromEntries(
          src.counts.flatMap(x => (typeof x === 'string' && x.trim() ? [[x.trim(), 1]] : [])),
        )
      : src.counts
    if (!isObj(list)) r.drop('counts')
    else {
      const all: Obj = {}
      for (const [k, x] of Object.entries(list)) {
        if (!isKey(k)) unused.push('counts.' + show(k))
        else if (x === null || (typeof x === 'number' && x >= 0 && x <= 1000)) all[k] = x
        else if (typeof x === 'string' && x.trim() && isFinite(+x) && +x >= 0 && +x <= 1000) all[k] = +x
        else if (isObj(x)) {
          const v = checkValues(x)!.v,
            n = Number(x.n ?? 1)
          if (n >= 0 && n <= 1000)
            all[k] = { ...Object.fromEntries(Object.entries(v).filter(([, y]) => y !== null)), n }
        } else unused.push('counts.' + k)
      }
      if (Object.keys(all).length) out.counts = all
    }
  }
  r.text('group', 100, true)
  if (typeof src.groupId === 'string' && src.groupId.trim()) out.groupId = src.groupId.trim().slice(0, 100)
  r.pick('priority', RARITY_NAMES, false, PRIORITY_WORDS)
  if (typeof src.optional === 'boolean') out.optional = src.optional
  if (src.made === 'cooked' || src.made === 'takeaway' || src.made === 'out') out.made = src.made
  if (typeof src.cook === 'number' && src.cook > 0 && src.cook <= 600) out.cook = Math.round(src.cook)
  r.pick('rarity', RARITY_NAMES, true)
  if (src.values === null) out.values = null
  else if (src.values !== undefined) {
    const v = checkValues(src.values)
    if (!v) r.drop('values')
    else {
      out.values = v.v
      if (v.bad.length) unused.push(...v.bad.map(k => 'values.' + k))
    }
  }
  if (src.checks === null) out.checks = null
  else if (Array.isArray(src.checks)) {
    const list = src.checks.flatMap((c): Check[] => {
      if (!isObj(c)) return text(c, 300) ? [{ text: text(c, 300)! }] : []
      const t = text(c.text ?? c.name ?? c.title ?? c.t, 300)
      return t ? [c.done === true || c.ok === true ? { text: t, done: true } : { text: t }] : []
    })
    out.checks = list
  } else if (src.checks !== undefined) r.drop('checks')
  r.guessed()
  if (src.status != null) {
    const s = String(src.status).toLowerCase()
    if (/^(done|true|yes|completed?|finished)$/.test(s)) out.status = 'done'
    else if (/^(dropped|skipped|cancell?ed)$/.test(s)) out.status = 'dropped'
    else if (/^(todo|false|no|open|pending|planned|not (reached|done|started))$/.test(s)) out.status = 'todo'
    else if (!cleanClock(src.status)) r.drop('status')
  }
  // "done": "08:20" says both; so does an end time on a task that is done
  const when = src.doneAt ?? (typeof src.status === 'string' && cleanClock(src.status) ? src.status : null)
  if (when != null && when !== true) {
    src.doneAt = when
    if (/^(?:just )?now$/i.test(String(when).trim())) out.doneAt = 'now'
    else r.clock('doneAt')
  } else if (out.status === 'done' && to) out.doneAt = to
  if (out.doneAt && (when === src.status || out.status === undefined)) out.status = 'done'
  r.text('since', 200)
  r.pick('doneAbout', DAY_PARTS)
  if (out.doneAbout && out.status === undefined) out.status = 'done'
  if (out.status !== 'done' || out.doneAt) delete out.doneAbout
  if (out.status !== 'done') {
    delete out.doneAt
    delete out.since
  }
  r.num('setsDone', 0, 20)
  r.num('count', 0, 1e9)
  if (isObj(src.app)) out.app = src.app
  // rules between fields
  if (out.type === 'counter' && out.goal === undefined && !module) {
    delete out.type
    notes.push({ kind: 'warn', text: NOTES.noGoal, vars: { task } })
  }
  const reps = (out.reps as number) || 0
  if (reps > 0 && out.size === 'small' && !out.app) {
    out.size = 'medium'
    notes.push({ kind: 'fix', text: NOTES.smallSets, vars: { task } })
  }
  if (reps > 0 && Array.isArray(out.checks) && !out.app) {
    delete out.checks
    notes.push({ kind: 'skip', text: NOTES.checksSets, vars: { task } })
  }
  if (unused.length)
    notes.push({ kind: 'skip', text: NOTES.notUsed, vars: { task, fields: unused.map(show).join(', ') } })
  return out as PlanItem
}

/** A module id as the app writes them, from what an AI may write: "Fun Reading", "fun_reading". */
export const asModuleId = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')

function checkModule(raw: unknown, n: number, notes: Note[]): Module | null {
  const { out: src, unused } = isObj(raw)
    ? named(raw, MODULE_KEYS, MODULE_ALIAS)
    : { out: {} as Obj, unused: [] }
  const out: Obj = {},
    name = text(src.name, 200),
    id = asModuleId(text(src.id, 80) || name || '')
  if (!name || !isModuleId(id)) {
    notes.push({ kind: 'skip', text: NOTES.noName, vars: { n } })
    return null
  }
  const r = reader(src, out, name, notes)
  out.id = id
  out.name = name
  r.text('icon', 16)
  r.pick('size', SIZES, false, SIZE_WORDS)
  r.pick('rarity', RARITY_NAMES)
  r.pick('type', TASK_TYPES)
  r.pick('kind', TIME_KINDS, false, KIND_WORDS)
  r.num('minutes', 1, 600)
  out.minutes ??= 30
  r.num('reps', 0, 20)
  r.num('goal', 1, 1e6)
  r.text('unit', 30)
  r.text('description', 2000)
  if (isObj(src.smaller)) {
    const t = text(src.smaller.name, 200),
      m = cleanMinutes(src.smaller.minutes)
    if (t && m && m > 0) out.smaller = { name: t, minutes: Math.min(600, m) }
    else r.drop('smaller')
  } else if (src.smaller != null) r.drop('smaller')
  if (Array.isArray(src.links)) {
    const ok = src.links.filter((l): l is Obj => isObj(l) && isWebLink(l.url))
    if (ok.length < src.links.length) r.drop('links')
    if (ok.length)
      out.links = ok.map(l => ({ name: text(l.name, 100) || String(l.url), url: String(l.url).trim() }))
  }
  if (Array.isArray(src.fields)) {
    const seen = new Set<string>()
    const ok = src.fields.flatMap((f): Field[] => {
      if (!isObj(f)) return []
      const label = text(f.label, 100) || text(f.key, 60),
        key = text(f.key, 60) || label
      if (!label || !key || !isKey(key) || seen.has(key)) return []
      seen.add(key)
      const options = Array.isArray(f.options) ? f.options.flatMap(o => text(o, 100) ?? []) : []
      let type = TYPES.includes(String(f.type)) ? (f.type as FieldType) : 'text'
      if (type === 'choice' && !options.length) type = 'text'
      const unit = text(f.unit, 30)
      return [{ key, label, type, ...(options.length ? { options } : {}), ...(unit ? { unit } : {}) }]
    })
    if (ok.length < src.fields.length) r.drop('fields')
    if (ok.length) out.fields = ok
  }
  if (Array.isArray(src.words)) {
    const ok = [...new Set(src.words.flatMap(w => text(w, 60) ?? []))].slice(0, 60)
    if (ok.length || !src.words.length) out.words = ok
    else r.drop('words')
  } else if (src.words != null) r.drop('words')
  if (typeof src.button === 'boolean') out.button = src.button
  if (src.builtin === true) out.builtin = true
  if (unused.length)
    notes.push({
      kind: 'skip',
      text: NOTES.notUsed,
      vars: { task: name, fields: unused.map(show).join(', ') },
    })
  return out as unknown as Module
}

/** The older "Export day" file (format doneby.dayPlan) as a plan. */
function fromDayPlan(x: Obj): Obj {
  const w = isObj(x.dayWindow) ? x.dayWindow : {}
  return {
    doneby: 1,
    kind: 'day',
    plan: {
      date: x.date ?? undefined,
      start: w.wakeUpTime ?? undefined,
      bed: w.targetBedtime ?? undefined,
      items: (Array.isArray(x.tasks) ? x.tasks : []).filter(isObj).map(t => ({
        id: t.id,
        name: t.title,
        minutes: t.plannedDurationMinutes || undefined,
        status: t.status,
        tag: t.tag ?? undefined,
        link: t.tagUrl ?? undefined,
      })),
    },
  }
}

/** The ways a file can be shaped, brought into one: a bare list, items without a plan, a plan that is a list. */
function shape(x: unknown): Obj | null {
  if (Array.isArray(x)) return { plan: { items: x } }
  if (!isObj(x)) return null
  if (x.format === 'doneby.dayPlan') return fromDayPlan(x)
  if (Array.isArray(x.plan)) return { ...x, plan: { items: x.plan } }
  if (x.plan !== undefined) return x
  const { out } = named(x, PLAN_KEYS, PLAN_ALIAS)
  if (!out.items && Array.isArray(out.blocks) && !Array.isArray(x.modules)) {
    out.items = out.blocks
    delete out.blocks
  }
  return Array.isArray(out.items) ? { ...x, plan: out } : x
}

/** Check a parsed file and clean it up. See Checked for what comes back. */
export function checkFile(input: unknown): Checked {
  const notes: Note[] = [],
    fail = (...problems: Note[]): Checked => ({ ok: false, errors: problems.map(noteText), problems, notes })
  const x = shape(input)
  if (!x) return fail({ kind: 'warn', text: NOTES.notAFile })
  const version = Number(x.doneby)
  if (version > FORMAT) return fail({ kind: 'warn', text: NOTES.newer })
  if (!x.plan && !Array.isArray(x.modules) && !Array.isArray(x.days))
    return fail({ kind: 'warn', text: NOTES.notAFile })
  if (isObj(input) && input.format === 'doneby.dayPlan') notes.push({ kind: 'warn', text: NOTES.oldExport })

  // a file that doesn't say which version it is was written by hand or by an AI: read it as the current one
  const file: DonebyFile = { ...x, doneby: version === 1 ? 1 : 2 }
  if (typeof x.note === 'string' && x.note.trim()) file.note = x.note.trim().slice(0, 500)
  else delete file.note
  delete file.modules
  delete file.plan
  const start = notes.length
  if (Array.isArray(x.modules)) {
    const ids = new Set<string>()
    file.modules = x.modules.flatMap((m, i) => {
      const c = checkModule(m, i + 1, notes)
      if (!c || ids.has(c.id)) return []
      ids.add(c.id)
      return [c]
    })
    if (!file.modules.length) delete file.modules
  }
  if (isObj(x.plan)) {
    const { out: src } = named(x.plan, PLAN_KEYS, PLAN_ALIAS)
    const p: Obj = {},
      r = reader(src, p, 'plan', notes)
    const date = cleanDate(src.date)
    if (date) p.date = date
    else if (src.date != null) r.drop('date')
    r.clock('start', true)
    r.clock('wake', true)
    r.clock('bed', true)
    r.num('gap', 0, 120, true)
    r.guessed()
    if (src.blocks === null) p.blocks = null
    // older files (and some AIs) call the tasks themselves blocks
    else if (src.items === undefined && Array.isArray(src.blocks)) src.items = src.blocks
    else if (src.blocks !== undefined) p.blocks = cleanBlocks(src.blocks)
    if (!p.blocks && p.blocks !== null) delete p.blocks
    const states = cleanStates(src.states)
    if (states.length) p.states = states
    if (isObj(src.app)) p.app = src.app
    const raw = Array.isArray(src.items) ? src.items : []
    const items = raw.flatMap((it, i) => checkItem(it, i + 1, notes) ?? [])
    if (src.change === true) p.change = true
    // the tasks of a change are not in the order of the day
    else nextMorning(p as unknown as Plan, items, notes)
    p.items = items
    if (items.length || (p.change && Object.keys(p).some(k => !['change', 'items', 'date'].includes(k))))
      file.plan = p as unknown as Plan
    // an exported day may have no tasks, but still notes, coffee or a state
    else if ((p.app || p.states) && !raw.length) file.plan = p as unknown as Plan
  }
  if (!file.plan && !file.modules && !Array.isArray(file.days)) {
    const why = notes.slice(start)
    return fail(...(why.length ? why : [{ kind: 'warn', text: NOTES.noItems } as Note]))
  }
  return { ok: true, errors: [], problems: [], notes, file }
}

/** The states of a plan, as far as they can be used. */
export function cleanStates(x: unknown): PlanState[] {
  if (!Array.isArray(x)) return []
  const word = (v: unknown, n: number) =>
    typeof v === 'string'
      ? v
          .replace(/[\p{Cc}<>]/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, n)
      : ''
  return x.slice(0, 8).flatMap((raw): PlanState[] => {
    const o: Obj = typeof raw === 'string' ? { name: raw } : isObj(raw) ? raw : {},
      name = word(o.name, 40),
      start = cleanClock(o.start),
      end = cleanClock(o.end),
      icon = word(o.icon, 8)
    if (!name) return []
    return [
      {
        name,
        ...(icon ? { icon } : {}),
        ...(start ? { start } : {}),
        ...(start && end ? { end } : {}),
        ...(start && o.before === true ? { before: true } : {}),
        ...(o.change === 'removed' ? { change: 'removed' as const } : {}),
      },
    ]
  })
}

/** "01:00" after "23:00" in a plan written by an AI means the next morning: say so as 25:00. */
function nextMorning(p: Plan, items: PlanItem[], notes: Note[]) {
  const mins = (s: string) => +s.split(':')[0] * 60 + +s.split(':')[1]
  let last = p.start ? mins(p.start) : 0
  for (const it of items) {
    if (!it.start || it.app || it.id || it.status === 'done') continue
    let m = mins(it.start)
    if (last - m >= 12 * 60 && m < 12 * 60) {
      m += 1440
      it.start = Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0')
      notes.push({ kind: 'fix', text: NOTES.nextDay, vars: { task: it.name || it.module!, t: it.start } })
    }
    last = Math.max(last, m)
  }
}
