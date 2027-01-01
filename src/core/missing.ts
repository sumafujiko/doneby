// Which details of a task are still worth saying: the book, the film, the dish, who came along and where it was. For the
// text an AI gets (core/prompt.ts), which asks for them when nothing was said. Pure.
import { topLevel } from './inside'
import { fieldsFor, moduleIdOf } from './modules'
import { title } from './plan'
import type { Item } from './types'
import { whereOf, whoOf } from './useDetails'

/** Things people do with others, or somewhere. */
const WHO = new Set(
    'walk,lunch,dinner,meal,call,catch-up,family,hangout,meeting,games,tv,swim,cycling'.split(','),
  ),
  WHERE = new Set('walk,lunch,dinner,meal,catch-up,hangout,appointment,groceries'.split(',')),
  /** details an activity has no field for */
  MORE: Record<string, string> = { brk: 'dish', lunch: 'dish', dinner: 'dish', cooking: 'dish', tv: 'film' }

export function missingOf(items: Item[]): [task: string, what: string[]][] {
  return topLevel(items)
    .filter(i => i.status !== 'dropped' && !i.draft)
    .flatMap((it): [string, string[]][] => {
      const id = moduleIdOf(it),
        has = (k: string) => !!it.tag || !!it.d || it.values?.[k] !== undefined,
        field = fieldsFor(it).find(f => f.type === 'text')?.key ?? MORE[id],
        what = [
          ...(field && id !== 'coffee' && !has(field) ? [field] : []),
          ...(WHO.has(id) && !whoOf(it).length ? ['with whom'] : []),
          ...(WHERE.has(id) && !whereOf(it) ? ['place'] : []),
        ]
      return what.length ? [[title(it), what]] : []
    })
    .slice(0, 8)
}
