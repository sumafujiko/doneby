// What a day's task is done for, and what only comes after it. "My main thing is reading, then dinner, YouTube and a
// game": done by is the end of Reading. An AI says so with FREE TIME on its card; when it forgot, the app makes the same
// guess from the names and says that it is one. An explicit word always wins. Pure.
import { activityFor } from './card.ts'
import type { Change } from './apply'
import type { PlanItem } from './format'
import { moduleIdOf } from './modules'
import { title } from './plan'
import type { Day, Item } from './types'

/** Built-in activities one lives or relaxes with. Chores, errands, sport, work and appointments are not in here. */
const MODULES = new Set([
  'brk',
  'lunch',
  'dinner',
  'meal',
  'cooking',
  'games',
  'snack',
  'bath',
  'rest',
  'tv',
  'youtube',
])
const TAIL =
  '(?: (?:videos?|time|night|evening|for a (?:bit|while)|in bed|on the (?:sofa|couch)|with .+|at .+|together|after that))*'
const NAMES = new RegExp(
  '^(?:' +
    [
      // meals
      '(?:have |eat |get |make |cook )?(?:some |a |my |late |quick )*(?:breakfast|brunch|lunch|dinner|supper|snacks?|dessert|food|takeaway|meal|something to eat|(?:burger|pizza|ramen|sushi|kebab)s?)',
      '(?:eat|eating|eat out|eating out|cook|cooking)',
      'order (?:food|pizza|in|takeaway)',
      // something to watch
      '(?:watch |look at |see )?(?:some |a |an |the |my )*(?:youtube|netflix|twitch|tv|telly|television|videos?|films?|movies?|series|shows?|anime|episodes?(?: of .+)?|cartoons?|sports|football|the (?:match|game))',
      'watch (?!.*\\b(?:lectures?|class|course|training|webinar|tutorials?|lessons?|recording|kids?|baby|dog|cat|children)\\b).+',
      // games
      '(?:play |some |a |video |board |computer |pc )*(?:gam(?:ing|es?)|videogames?)',
      'play (?!.*\\b(?:rehearsal|practi[cs]e|lesson|concert|tournament)\\b).+',
      // nothing much
      '(?:just |some )*(?:relax|relaxing|chill|chilling|chill out|rest|resting|nap|take a nap|do nothing|unwind|wind down|hang out|hanging out|me time|scroll|scrolling|social media|(?:take |have )?a? ?(?:hot )?bath)',
      // the same in German and Japanese
      '(?:frühstück|mittagessen|abendessen|essen|zocken|spielen|fernsehen|serie|film|videos?|ausruhen|entspannen|chillen|faulenzen)(?: (?:schauen|gucken|ansehen|machen|spielen))?',
      '(?:朝|昼|夕|晩|夜)?(?:ご飯|ごはん|食|飯)(?:を?食べる)?|食事|外食|料理|自炊|(?:ユーチューブ|動画|テレビ|映画|アニメ|ドラマ|ネトフリ)(?:を?見る|を?観る|鑑賞)?|ゲーム(?:を?する)?|のんびり|だらだら|休憩|昼寝|お?風呂|リラックス',
    ].join('|') +
    ')' +
    TAIL +
    '$',
  'i',
)
/** A meal, a film, a game, doing nothing: part of living, or fun. Unclear names are never guessed to be. */
export const isLeisureName = (name: string, module?: string) =>
  MODULES.has(module || '') ||
  MODULES.has(activityFor(name) || '') ||
  NAMES.test(name.trim().replace(/[.!]$/, ''))

/** Nobody said how much it matters, and not which part of the day it belongs to. */
const unsaid = (pi: PlanItem) =>
  !pi.priority && !pi.rarity && !pi.block && !pi.app && !pi.parent && !pi.during

/**
 * After a plan was put on a day: what came new with it, stands after the day's main thing and is for living or fun, is
 * free time, marked as a guess. Tasks that were there before are never touched. Returns the ids it guessed.
 */
export function guessFree(day: Day, plan: PlanItem[], changes: Change[]): string[] {
  const at = (test: (i: Item) => boolean) => day.items.reduce((n, i, k) => (test(i) ? k : n), -1),
    main = at(i => i.prio === 'anchor' && i.status !== 'dropped' && !i.draft)
  if (main < 0) return []
  const out: string[] = []
  for (const c of changes) {
    const pi = c.from === undefined ? undefined : plan[c.from],
      it = c.item
    if (c.kind !== 'new' || !pi || !unsaid(pi) || it.status !== 'todo' || it.prio !== 'steady') continue
    if (day.items.indexOf(it) < main || it.block || it.parent) continue
    if (!isLeisureName(title(it), moduleIdOf(it))) continue
    it.prio = 'routine'
    it.prioGuess = true
    c.guessed = [...(c.guessed || []), 'priority']
    out.push(it.id)
  }
  return out
}

/** The task that decides when the day is done is this one: it counts, and what comes after it is free time. */
export function endsWith(day: Day, id: string, order: string[]) {
  const it = day.items.find(i => i.id === id),
    from = order.indexOf(id)
  if (!it || from < 0) return
  for (const later of day.items)
    if (later.status === 'todo' && order.indexOf(later.id) > from) {
      later.prio = 'routine'
      delete later.prioGuess
    }
  if (it.prio === 'routine' || !it.prio) it.prio = 'steady'
  delete it.prioGuess
}
