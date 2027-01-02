// The answer of an AI in My day: it goes straight onto the day, and the last step shows what it did, in the same calm list.
// One line says what moved and what came, each row that changed has a mark, and a title nobody is sure of is put right
// with one tap. Undo takes all of it back.
import { PLACE, WHO } from '../../core/details'
import { newsOf } from '../../core/news'
import { D, title } from '../../core/plan'
import { unblock } from '../../core/sense'
import { S } from '../../core/state'
import { asEntry } from '../../core/tags'
import { closest, titlesFor } from '../../core/titles'
import type { Day, Item } from '../../core/types'
import { esc } from '../../core/util'
import { refOf } from '../../core/useDetails'
import { feel } from '../../fx/feel'
import { lately } from '../io/io'
import { render } from '../render'
import { tx } from '../settings/lang'
import { goStep } from './myDay'
import { change, layDay, news, setNews, step } from './state'

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T
/** `back`: what else is taken back with it. */
export function takeAnswer(day: Day, guessed: Map<string, string[]>, back: () => void) {
  const was = copy(D())
  feel('saved')
  change(
    d => {
      for (const k of [
        'items',
        'wokeAt',
        'wokeBy',
        'blocks',
        'doneAfter',
        'gap',
        'bed',
        'planStart',
      ] as const)
        if (day[k] === undefined) delete d[k]
        else Object.assign(d, { [k]: day[k] })
      delete d.tapped
      unblock(d, layDay(d))
    },
    '',
    back,
  )
  setNews(newsOf(was, D(), guessed))
  if (step() === 4) render()
  else goStep(4)
}

/** "3 moved, 4 details added". It always says something: the answer did arrive. */
export function newsHTML(): string {
  const n = step() === 4 && news()
  if (!n) return ''
  const say = (ic: string, k: number, one: string, more: string) =>
      k ? '<span>' + (ic && '<i>' + ic + '</i> ') + esc(tx(k === 1 ? one : more, { n: k })) + '</span>' : '',
    h =
      say('↕', n.moved.length, '1 moved', '{n} moved') +
      say('+', n.fresh.length, '1 new task', '{n} new tasks') +
      say('+', n.details, '1 detail added', '{n} details added') +
      say('', n.off.length, '1 taken off', '{n} taken off') +
      say('', n.other.length, '1 changed', '{n} changed')
  return (
    '<p class="myNews" role="status">' +
    (h || '<span>' + esc(tx('Nothing had to change')) + '</span>') +
    '</p>'
  )
}
/** In its row: moved, or something new. */
export const markHTML = (it: Item): string => {
  const n = news(),
    moved = n?.moved.includes(it.id),
    // on a day that was empty every row is new: no need to say it in each
    all = !!n?.fresh.length && D().items.every(i => i.parent || i.draft || n.fresh.includes(i.id)),
    more = !all && (n?.fresh.includes(it.id) || n?.more.includes(it.id))
  return moved || more
    ? '<i class="tlNews" role="img" aria-label="' +
        esc([moved && tx('moved'), more && tx('new')].filter(Boolean).join(', ')) +
        '">' +
        (moved ? '↕' : '') +
        (more ? '+' : '') +
        '</i>'
    : ''
}

/* ----- a title nobody is sure of ----- */
const people = (k: typeof WHO | typeof PLACE) => (S.set.tags?.[k] || []).map(x => asEntry(x).t)
/** What was heard, and what it could be. */
function asked(it: Item, k: string): { heard: string; other: string[] } | null {
  const v = it.values?.[k],
    who = it.with?.find(r => !people(WHO).includes(r.t))?.t ?? it.with?.at(-1)?.t,
    heard =
      k === 'with'
        ? who
        : k === 'place'
          ? it.place?.t
          : k === 'tag'
            ? it.tag
            : k
              ? String(v ?? '')
              : title(it)
  if (!heard) return null
  const from =
    k === 'with'
      ? people(WHO).filter(n => !it.with!.some(r => r.t === n))
      : k === 'place'
        ? people(PLACE)
        : k
          ? titlesFor(it, lately(), S.set.tags, 8)
          : []
  return { heard, other: closest(heard, from).slice(0, 3) }
}
const first = () => {
  for (const [id, k] of news()?.unsure || []) {
    const it = D().items.find(i => i.id === id),
      a = it && asked(it, k)
    if (it && a) return { it, k, ...a }
  }
  return null
}
/** One question at a time, under its row. */
export function askHTML(it: Item): string {
  const a = first()
  if (!a || (a.it.id !== it.id && a.it.parent !== it.id)) return ''
  const chip = (t: string, words = t, cls = '') =>
    '<button type="button" data-right="' + esc(t) + '"' + cls + '>' + esc(words) + '</button>'
  return (
    '<div class="tlAsk"><p>' +
    esc(tx('“{t}”?', { t: a.heard })) +
    '</p><div class="fg">' +
    a.other.map(t => chip(t)).join('') +
    chip(a.heard, tx('That’s right')) +
    '</div></div>'
  )
}
export function bindAsk(ol: HTMLElement) {
  ol.querySelectorAll<HTMLElement>('[data-right]').forEach(b => {
    b.onclick = e => {
      e.stopPropagation()
      const a = first(),
        t = b.dataset.right!,
        n = news()
      if (!a || !n) return
      feel('saved')
      const done = () => setNews({ ...n, unsure: n.unsure.filter(([id, k]) => id !== a.it.id || k !== a.k) })
      if (t === a.heard) {
        done()
        return render()
      }
      change(d => {
        const it = d.items.find(i => i.id === a.it.id)!
        if (a.k === 'with') it.with = it.with!.map(r => (r.t === a.heard ? refOf(WHO, t) : r))
        else if (a.k === 'place') it.place = refOf(PLACE, t)
        else if (a.k === 'tag') {
          it.tag = t
          delete it.tagId
        } else it.values = { ...it.values, [a.k]: t }
      })
      done()
      render()
    }
  })
}
