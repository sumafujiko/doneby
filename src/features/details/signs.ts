// The details of a task as small signs in its row, without a word, and as words when it is open: what goes on during it,
// what goes along with it, with whom, where, which book.
import { ownNote } from '../../core/content'
import { insideOf } from '../../core/inside'
import { S } from '../../core/state'
import { tagOf } from '../../core/tags'
import { fieldsFor, findModule, moduleIdOf } from '../../core/modules'
import { title } from '../../core/plan'
import type { Item } from '../../core/types'
import { esc } from '../../core/util'
import { tx } from '../settings/lang'
import { signsOf } from './details'

const FIELD: Record<string, string> = {
  book: '📖',
  dish: '🍲',
  project: '📁',
  film: '🎬',
  movie: '🎬',
  series: '📺',
  show: '📺',
  game: '🎮',
  language: '🗣️',
  deck: '🃏',
  distance: '📏',
}
const wordOf = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v))
const valuesOf = (it: Item) =>
  Object.entries(it.values || {})
    .filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length))
    .map(([k, v]) => ({
      ic: FIELD[k.toLowerCase()] ?? '✏️',
      t: wordOf(v),
      name: fieldsFor(it).find(f => f.key === k)?.label ?? k,
    }))

/** What somebody wrote about it: the activity's own line, "Check the fridge first.", is no news. */
const noteOf = (it: Item) => {
  const own = findModule(moduleIdOf(it))?.description
  return ownNote(it.d)
    .split(' · ')
    .filter(x => x !== own)
    .join(' · ')
}
/** Small signs for its row, or ''. `tags`: what is inside stands there already, with its name. */
export function signsHTML(it: Item, all: Item[], tags = false): string {
  const l = [
    ...insideOf(it, all)
      .filter(k => !tags && k.status !== 'dropped' && !k.draft)
      .map(k => ({ ic: esc(k.ic || '▪️'), t: title(k) })),
    ...signsOf(it, !tags),
    ...valuesOf(it).map(v => ({ ic: esc(v.ic), t: v.t })),
    ...(noteOf(it) ? [{ ic: '✏️', t: noteOf(it) }] : []),
    ...[tagOf(S.set.tags, it)?.t].flatMap(t => (t ? [{ ic: '🔖', t }] : [])),
  ]
  const seen = new Set<string>()
  return l.length
    ? '<span class="tlSigns" role="img" aria-label="' +
        esc(l.map(x => x.t).join(', ')) +
        '">' +
        l
          .filter(x => !seen.has(x.ic) && seen.add(x.ic))
          .slice(0, 4)
          .map(x => '<i>' + x.ic + '</i>')
          .join('') +
        '</span>'
    : ''
}
/** What it says about itself, in words; a tap opens its fields. */
export const wordsHTML = (it: Item): string =>
  valuesOf(it)
    .map(
      v =>
        '<button type="button" class="tlWord" data-do="more" aria-label="' +
        esc(tx('{name}: {value}. Change it', { name: tx(v.name), value: v.t })) +
        '"><span aria-hidden="true">' +
        v.ic +
        '</span> ' +
        esc(v.t) +
        '</button>',
    )
    .concat(tagOf(S.set.tags, it)?.t ? '<p class="tlNote">🔖 ' + esc(tagOf(S.set.tags, it)!.t) + '</p>' : [])
    .concat(noteOf(it) ? '<p class="tlNote">' + esc(noteOf(it)) + '</p>' : [])
    .join('')
