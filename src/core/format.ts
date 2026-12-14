// The doneby file format, version 1: what agents write, what import reads and export writes.
// Kept free of app imports (types only) so scripts can run it with plain Node.
// The JSON Schema in schema/doneby.schema.json describes the same thing for other tools; keep them in step.
// Docs for agents: docs/FOR-AGENTS.md.

export const FORMAT = 1

export type SizeName = 'small' | 'medium' | 'big' | 'anchor'
export type RarityName = 'routine' | 'steady' | 'keystone' | 'anchor'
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
  /** optional rarity override; unset follows leaf size (routine / steady / keystone) */
  rarity?: RarityName
  minutes: number // per rep for rep modules
  reps?: number
  description?: string
  smaller?: { name: string; minutes: number } // offered when skipping
  links?: { name: string; url: string }[]
  fields?: Field[]
}

/** One card in a plan. Either `module` (an id) or `name` is needed; anything given overrides the module. */
export interface PlanItem {
  module?: string
  name?: string
  icon?: string
  size?: SizeName
  minutes?: number
  reps?: number
  side?: 'left' | 'right'
  breakBefore?: number // minutes; overrides the day's break before this card
  rest?: number // minutes of rest between this card's reps (none after the last); overrides the default
  description?: string
  values?: Record<string, Value>
  checks?: string[]
  group?: string
  groupId?: string
  /** optional rarity for this leaf (routine / steady / keystone / anchor); unset follows its size */
  rarity?: RarityName
}

export interface Plan {
  date?: string // YYYY-MM-DD; informational, an import always goes into today
  gap?: number // default break between cards, minutes
  bed?: string // HH:MM
  items: PlanItem[]
}

/** What happened to one card on one day. */
export interface LogEntry {
  date: string
  module: string
  name: string
  status: 'done' | 'dropped' | 'not reached'
  plannedMinutes: number
  actualMinutes?: number
  reps?: number
  repsDone?: number
  start?: string // ISO time
  end?: string // ISO time
  values?: Record<string, Value>
  smaller?: boolean
  reason?: string
}

export interface DonebyFile {
  doneby: 1
  kind?: 'plan' | 'day' | 'modules' | 'all'
  created?: string
  note?: string
  modules?: Module[]
  plan?: Plan
  log?: LogEntry[]
  [extra: string]: unknown // e.g. a full backup carries `settings` and `days`
}

export interface Checked {
  ok: boolean
  errors: string[]
  file?: DonebyFile
}

const SIZES = ['small', 'medium', 'big', 'anchor'],
  RARITY_NAMES = ['routine', 'steady', 'keystone', 'anchor'],
  TYPES = ['text', 'number', 'choice', 'tags']
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const isStr = (x: unknown) => typeof x === 'string' && x.trim() !== ''
const isNum = (x: unknown, min: number, max: number) =>
  typeof x === 'number' && isFinite(x) && x >= min && x <= max

/** Check a parsed file. Messages are written for a person (or an AI) to fix the file. */
export function checkFile(x: unknown): Checked {
  const e: string[] = []
  if (!isObj(x)) return { ok: false, errors: ['The file must be a JSON object, starting with {'] }
  if (x.doneby !== 1) e.push('"doneby": 1 is missing (it says which version of the format this is)')
  if (!x.plan && !x.modules && !x.log && !x.days)
    e.push('Nothing to import: add a "plan", "modules" or "log"')

  if (x.modules !== undefined) {
    if (!Array.isArray(x.modules)) e.push('"modules" must be a list')
    else
      x.modules.forEach((m, i) => {
        const at = 'modules[' + i + ']'
        if (!isObj(m)) {
          e.push(at + ' must be an object')
          return
        }
        if (!isStr(m.id) || !/^[a-z0-9][a-z0-9-]*$/.test(m.id as string))
          e.push(at + '.id must be lowercase letters, numbers and dashes, e.g. "reading"')
        if (!isStr(m.name)) e.push(at + '.name is missing')
        if (!isNum(m.minutes, 1, 600)) e.push(at + '.minutes must be a number from 1 to 600')
        if (m.rarity !== undefined && !RARITY_NAMES.includes(String(m.rarity)))
          e.push(at + '.rarity must be one of ' + RARITY_NAMES.join(', '))
        checkCommon(m, at, e)
        if (m.fields !== undefined) {
          if (!Array.isArray(m.fields)) e.push(at + '.fields must be a list')
          else
            m.fields.forEach((f, j) => {
              const fa = at + '.fields[' + j + ']'
              if (!isObj(f)) {
                e.push(fa + ' must be an object')
                return
              }
              if (!isStr(f.key) || !/^[a-z][a-zA-Z0-9_]*$/.test(f.key as string))
                e.push(fa + '.key must be a short name like "book"')
              if (!isStr(f.label)) e.push(fa + '.label is missing')
              if (!TYPES.includes(f.type as string)) e.push(fa + '.type must be one of ' + TYPES.join(', '))
              if (f.type === 'choice' && !(Array.isArray(f.options) && f.options.length))
                e.push(fa + '.options is needed for a choice field')
            })
        }
      })
  }

  if (x.plan !== undefined) {
    const p = x.plan
    if (!isObj(p)) e.push('"plan" must be an object')
    else {
      if (p.date !== undefined && !(typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)))
        e.push('plan.date must look like 2026-12-31')
      if (p.gap !== undefined && !isNum(p.gap, 0, 120)) e.push('plan.gap must be minutes from 0 to 120')
      if (p.bed !== undefined && !(typeof p.bed === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.bed)))
        e.push('plan.bed must be a time like 23:30')
      if (!Array.isArray(p.items) || !p.items.length)
        e.push('plan.items must be a list with at least one card')
      else
        p.items.forEach((it, i) => {
          const at = 'plan.items[' + i + ']'
          if (!isObj(it)) {
            e.push(at + ' must be an object')
            return
          }
          if (!isStr(it.module) && !isStr(it.name)) e.push(at + ' needs a "module" id or a "name"')
          if (it.minutes !== undefined && !isNum(it.minutes, 1, 600))
            e.push(at + '.minutes must be a number from 1 to 600')
          if (it.side !== undefined && it.side !== 'left' && it.side !== 'right')
            e.push(at + '.side must be "left" or "right"')
          if (it.breakBefore !== undefined && !isNum(it.breakBefore, 0, 120))
            e.push(at + '.breakBefore must be minutes from 0 to 120')
          if (it.rest !== undefined && !isNum(it.rest, 0, 120))
            e.push(at + '.rest must be minutes from 0 to 120')
          if (it.group !== undefined && typeof it.group !== 'string') e.push(at + '.group must be text')
          if (it.groupId !== undefined && typeof it.groupId !== 'string') e.push(at + '.groupId must be text')
          if (it.rarity !== undefined && !RARITY_NAMES.includes(String(it.rarity)))
            e.push(at + '.rarity must be one of ' + RARITY_NAMES.join(', '))
          checkCommon(it, at, e)
        })
    }
  }

  if (x.log !== undefined && !Array.isArray(x.log)) e.push('"log" must be a list')
  return e.length ? { ok: false, errors: e } : { ok: true, errors: [], file: x as unknown as DonebyFile }
}

function checkCommon(o: Record<string, unknown>, at: string, e: string[]) {
  if (o.size !== undefined && !SIZES.includes(o.size as string))
    e.push(at + '.size must be small, medium, big or anchor')
  if (o.reps !== undefined && !(Number.isInteger(o.reps) && isNum(o.reps, 0, 20)))
    e.push(at + '.reps must be a whole number from 0 to 20')
  if (o.icon !== undefined && typeof o.icon !== 'string') e.push(at + '.icon must be text (an emoji)')
  if (o.checks !== undefined && !(Array.isArray(o.checks) && o.checks.every(s => typeof s === 'string')))
    e.push(at + '.checks must be a list of text')
  if (o.values !== undefined) {
    if (!isObj(o.values)) e.push(at + '.values must be an object like {"book": "..."}')
    else
      for (const [k, v] of Object.entries(o.values))
        if (!(
          typeof v === 'string' ||
          typeof v === 'number' ||
          (Array.isArray(v) && v.every(s => typeof s === 'string'))
        ))
          e.push(at + '.values.' + k + ' must be text, a number or a list of text')
  }
}

/** Parse text that may be wrapped in a Markdown code fence or have text around it (as AIs often send). */
export function parseLoose(text: string): unknown {
  const t = text.trim()
  try {
    return JSON.parse(t)
  } catch (_) {
    /* try harder */
  }
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/)
  if (fence) {
    try {
      return JSON.parse(fence[1])
    } catch (_) {
      /* fall through */
    }
  }
  const a = t.indexOf('{'),
    b = t.lastIndexOf('}')
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1)) // throws with the JSON error if still broken
  throw new Error('No JSON found. Paste the whole file, starting with {')
}
