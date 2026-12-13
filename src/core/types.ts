// Data shapes stored in localStorage / the Claude db. Field names never change (see docs/SPEC.md §5).
import type { Module, Value } from './format'

export type Size = 'minor' | 'mid' | 'major' // small, medium, big
export type Side = 'L' | 'R'
export type Status = 'todo' | 'done' | 'dropped'

/** One card in a day. */
export interface Item {
  id: string
  k: string // library key, or 'c' for a custom item
  t: string
  m: number // minutes (per rep for rep cards)
  w: Size
  ic: string
  d?: string
  side?: Side
  reps?: number
  repsDone?: number
  repLog?: number[]
  status: Status
  doneAt?: number
  early?: boolean
  startAt?: number | null
  gb?: number // break before this card, overrides the day's gap
  shrunk?: boolean
  orig?: Partial<Item>
  pushed?: number | boolean // times moved to later today (true in old data)
  reason?: string
  stoppedEarly?: boolean // a rep card ended before all its reps
  droppedAt?: number
  extra?: boolean
  /** module field values, e.g. { book: 'To Kill a Mockingbird' } (doneby format) */
  values?: Record<string, Value>
}

export interface Cup {
  t: number
  w: string
  dr?: string
  p: number
}

export interface Day {
  date: string
  items: Item[]
  coffee: Cup[]
  wrap?: { raw?: string; tidy?: string; note?: string }
  brief?: { note?: string }
  gap?: number
  startedAt?: number
  plannedEnd?: number
  wokeAt?: number
  bed?: number
  v3?: number
  v4?: number
}

/** A built-in card in the library. `s` is the smaller version: [title, minutes]. */
export interface CardDef {
  t: string
  m: number
  w: Size
  ic: string
  d: string
  s?: [string, number]
  reps?: number
}

/** A card template (in the "yours" library, or the user's default day). */
export interface CardTpl {
  k?: string
  id?: string
  t: string
  m: number
  w?: Size
  ic?: string
  d?: string
  side?: Side
  reps?: number
  extra?: boolean
  values?: Record<string, Value>
  gb?: number
}

export interface Cafe {
  n: string
  p: number
}

export interface Settings {
  reps: number
  cafes: Cafe[]
  cafesV?: number
  lastCafe: string
  theme: string
  scheme: 'system' | 'light' | 'dark'
  motion?: 'smooth' | 'reduced' | 'full' | 'retro' // full/retro: old values, read as smooth
  widgets: { coffee?: boolean; links?: boolean }
  lib: CardTpl[]
  libV?: number
  day?: CardTpl[]
  desc?: Record<string, string>
  listOpen?: boolean
  /** user modules (imported or saved), doneby format */
  mods?: Module[]
  /** what the + on a leaf's corner does: a small menu, or one action straight away */
  leafPlus?: 'menu' | 'minutes' | 'rep' | 'after'
}

export interface Timer {
  date: string
  id: string
  acc: number
  run: number | null
  rang: boolean
}
