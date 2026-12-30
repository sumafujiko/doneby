// Built-in content: the card library, themes, coffee and skip options.
// core/modules.ts turns these into doneby-format modules; user modules live in settings (mods).
import type { CardDef, CardTpl, Cafe } from './types'

export const DEF: Record<string, CardDef> = {
  walk: {
    t: 'Walk',
    m: 30,
    w: 'mid',
    kind: 'open',
    ic: '🚶',
    d: 'Straight out the door.',
    s: ['10-minute walk round the block', 10],
  },
  brk: {
    t: 'Breakfast',
    m: 15,
    w: 'minor',
    kind: 'open',
    ic: '🍳',
    d: 'With a full glass of water.',
    s: ['Just a glass of water and something quick', 5],
  },
  shower: {
    t: 'Shower',
    type: 'tick',
    kind: 'open',
    m: 10,
    w: 'minor',
    ic: '🚿',
    d: '',
    s: ['2-minute rinse', 3],
  },
  med: {
    t: 'Meditation',
    m: 15,
    w: 'minor',
    kind: 'clock',
    ic: '🧘',
    d: 'Focus on your breathing.',
    s: ['5 minutes of breathing', 5],
  },
  read: {
    t: 'Reading',
    m: 25,
    reps: 3,
    w: 'major',
    kind: 'clock',
    ic: '📖',
    d: 'Phone away. One set at a time.',
    s: ['One 10-minute set', 10],
  },
}
export const GENERAL: string[] = ['brk', 'shower', 'med', 'walk', 'read']
export const STARTER: CardTpl[] = [{ k: 'brk', t: DEF.brk.t, m: DEF.brk.m, w: DEF.brk.w, ic: DEF.brk.ic }]
export const MINS = [15, 20, 30, 60],
  GAPS = [0, 5, 10, 15],
  /** rest between reps, minutes */
  RESTS = [0, 2, 5, 10]
export const EXTRAS: CardTpl[] = [
  { id: 'lunch', t: 'Lunch', kind: 'open', m: 30, w: 'minor', ic: '🥪', d: '' },
  { id: 'coffee', t: 'Coffee', kind: 'open', m: 15, w: 'minor', ic: '☕', d: '' },
  {
    id: 'cooking',
    t: 'Cooking & shopping',
    kind: 'open',
    m: 45,
    w: 'minor',
    ic: '🛒',
    d: 'Check the fridge first.',
  },
  { id: 'dinner', t: 'Dinner', kind: 'open', m: 30, w: 'minor', ic: '🍝', d: '' },
  { id: 'run', t: 'Run', kind: 'open', m: 30, w: 'major', ic: '🏃', d: '' },
  { id: 'gym', t: 'Gym', kind: 'open', m: 60, w: 'major', ic: '🏋️', d: '' },
  {
    id: 'games',
    t: 'Free time: games',
    kind: 'fill',
    m: 60,
    w: 'major',
    ic: '🎮',
    d: 'This is planned. Enjoy it without guilt.',
  },
  {
    id: 'fun-reading',
    t: 'Fun reading',
    kind: 'clock',
    m: 30,
    w: 'major',
    ic: '📚',
    d: 'Whatever you feel like reading.',
  },
  // these keep their id as the card key (k), so they stay themselves when renamed; the ones above are older
  { id: 'meal', k: 'meal', t: 'Meal or cooking', kind: 'open', m: 30, w: 'minor', ic: '🍽️', d: '' },
  {
    id: 'anki',
    k: 'anki',
    t: 'Anki',
    type: 'counter',
    goal: 50,
    unit: 'cards',
    kind: 'open',
    m: 20,
    w: 'mid',
    ic: '🃏',
    d: '',
  },
  {
    id: 'language-output',
    k: 'language-output',
    t: 'Language output',
    kind: 'clock',
    m: 25,
    w: 'mid',
    ic: '🗣️',
    d: '',
  },
  {
    id: 'project-work',
    k: 'project-work',
    t: 'Project work',
    kind: 'clock',
    m: 45,
    reps: 2,
    w: 'major',
    ic: '💻',
    d: '',
  },
  { id: 'job-search', k: 'job-search', t: 'Job search', kind: 'clock', m: 45, w: 'mid', ic: '💼', d: '' },
  {
    id: 'exercise',
    k: 'exercise',
    t: 'Exercise',
    kind: 'clock',
    m: 15,
    reps: 3,
    w: 'major',
    ic: '💪',
    d: '',
  },
]
/** The activities every user starts with, in the order to show them. "Your own" comes after these. */
export const CORE_IDS: string[] = [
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
]
/**
 * Groups for the new-leaf picker's General tab, by built-in key or id. Display only: never saved, and your own
 * modules are grouped as yours. A built-in not listed here shows under "Other".
 */
export const CATS: [string, string[]][] = [
  ['Body', ['walk', 'exercise', 'run', 'gym', 'shower']],
  ['Mind', ['med', 'read', 'fun-reading', 'anki', 'language-output']],
  ['Work', ['project-work', 'job-search']],
  ['Food', ['meal', 'brk', 'lunch', 'dinner', 'coffee', 'cooking']],
  ['Free time', ['games']],
]
export const REASONS: string[] = ['Tired', 'No time', 'Not feeling it', 'Something came up']
export const CAFES: Cafe[] = [{ n: 'Home', p: 0 }]
export const DRINKS: string[] = ['Cappuccino', 'Flat white', 'Latte', 'Americano', 'Espresso', 'Mocha']
/** [name, accent colour, text-on-accent colour] */
export const THEMES: [string, string, string][] = [
  ['Red', '#d71921', '#fff'],
  ['Mono', 'var(--ink)', 'var(--bg)'],
  ['Blue', '#2f6bff', '#fff'],
  ['Violet', '#7c5cff', '#fff'],
  ['Green', '#19c37d', '#04170d'],
  ['Amber', '#ffb020', '#1b1200'],
  ['Pink', '#ff3d8b', '#fff'],
  ['Cyan', '#00b8d9', '#00161b'],
]
/** Quick links shown on a card (the 'Reading links' widget). */
export const KIT: Record<string, [string, string][]> = {
  read: [
    ['ッツ Reader', 'https://reader.ttsu.app'],
    ['Lo-fi', 'https://www.youtube.com/watch?v=jfKfPfyJRdk'],
    ['Goodreads', 'https://www.goodreads.com/'],
  ],
}

/** Add Goodreads to any saved user Reading module override that doesn't already include it. Returns true if changed. */
export function ensureGoodreadsLink(
  mods?: { id: string; links?: { name: string; url: string }[] }[],
): boolean {
  if (!mods || !mods.length) return false
  let changed = false
  for (const m of mods) {
    const isRead =
      m.id === 'read' ||
      (m.links || []).some(l => /reader\.ttsu\.app/i.test(l.url) || /jfKfPfyJRdk/i.test(l.url))
    if (!isRead) continue
    m.links = m.links || []
    if (!m.links.some(l => /goodreads\.com/i.test(l.url))) {
      m.links.push({ name: 'Goodreads', url: 'https://www.goodreads.com/' })
      changed = true
    }
  }
  return changed
}
