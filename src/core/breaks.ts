// Interactive break & recovery nodes (Phase 8).
// Pure, zero-DOM and zero runtime imports so node --test can run it directly.
import type { Item } from './types'

export type BreakKind = 'break' | 'stretch' | 'water' | 'air' | 'eyes'

export interface BreakDef {
  id: BreakKind
  name: string
  prompt: string
  /** 7 × 7 square-pixel SVG icon markup. */
  icon: string
}

export const BREAK_KINDS: BreakDef[] = [
  {
    id: 'break',
    name: 'Break',
    prompt: 'Pause and reset before the next activity',
    icon:
      '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="1" y="1" width="2" height="5"/><rect x="4" y="1" width="2" height="5"/></svg>',
  },
  {
    id: 'stretch',
    name: 'Stretch',
    prompt: 'Stand up, roll your shoulders, loosen up',
    icon:
      '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="3" y="0" width="1" height="1"/><rect x="1" y="2" width="5" height="1"/>' +
      '<rect x="3" y="2" width="1" height="3"/><rect x="2" y="5" width="1" height="2"/><rect x="4" y="5" width="1" height="2"/></svg>',
  },
  {
    id: 'water',
    name: 'Water',
    prompt: 'Drink a glass of water and refill',
    icon:
      '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="3" y="0" width="1" height="1"/><rect x="2" y="1" width="3" height="2"/>' +
      '<rect x="1" y="3" width="5" height="2"/><rect x="2" y="5" width="3" height="1"/></svg>',
  },
  {
    id: 'air',
    name: 'Fresh air',
    prompt: 'Step outside or crack a window for a breath',
    icon:
      '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="0" y="1" width="5" height="1"/><rect x="5" y="0" width="1" height="1"/>' +
      '<rect x="1" y="3" width="6" height="1"/><rect x="0" y="5" width="4" height="1"/><rect x="4" y="6" width="1" height="1"/></svg>',
  },
  {
    id: 'eyes',
    name: 'Eyes off',
    prompt: 'Look away from the screen at something far away',
    icon:
      '<svg viewBox="0 0 7 7" fill="currentColor" shape-rendering="crispEdges" aria-hidden="true">' +
      '<rect x="2" y="1" width="3" height="1"/><rect x="1" y="2" width="1" height="1"/><rect x="5" y="2" width="1" height="1"/>' +
      '<rect x="0" y="3" width="1" height="1"/><rect x="3" y="3" width="1" height="1"/><rect x="6" y="3" width="1" height="1"/>' +
      '<rect x="1" y="4" width="1" height="1"/><rect x="5" y="4" width="1" height="1"/><rect x="2" y="5" width="3" height="1"/></svg>',
  },
]

export const BREAK_IDS: BreakKind[] = BREAK_KINDS.map(b => b.id)

export function breakDef(kind?: string): BreakDef {
  return BREAK_KINDS.find(b => b.id === kind) || BREAK_KINDS[0]
}

export function effectiveBreakMinutes(it: Item, dayGap: number): number {
  return Math.max(0, it.gb ?? dayGap)
}

export function isBreakSnipped(it: Item, dayGap: number): boolean {
  return effectiveBreakMinutes(it, dayGap) <= 0
}

/** Interactively snip a break off the spine (sets this card's break to 0 and clears recovery type). */
export function snipBreak(it: Item): void {
  it.gb = 0
  delete it.gbt
}

/** Set or restore a break node's length and optional recovery type. */
export function setBreakNode(it: Item, minutes: number, dayGap: number, kind?: BreakKind): void {
  const m = Math.max(0, Math.round(minutes))
  if (m === dayGap) delete it.gb
  else it.gb = m
  if (m <= 0 || !kind || kind === 'break') delete it.gbt
  else it.gbt = kind
}

/** Short label for the spine break chip (e.g. "5 min" or "5m · stretch"). */
export function breakChipLabel(it: Item, dayGap: number): string {
  const m = effectiveBreakMinutes(it, dayGap)
  if (m <= 0) return 'no break'
  if (it.gbt && it.gbt !== 'break') return m + 'm · ' + breakDef(it.gbt).name.toLowerCase()
  return m + ' min'
}
