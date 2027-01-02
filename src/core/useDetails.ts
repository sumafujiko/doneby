// People, places and things on a task, as the person uses them. The rules are in details.ts; here they meet the saved
// settings and the activities that count themselves.
import { readJSON } from './backend'
import { readMention } from './counters'
import { DELETED_KEY, type Marks } from './deleted'
import {
  PLACE,
  WHO,
  meanwhile,
  nameRef,
  peopleOf,
  placeOf,
  setThing,
  thingsOf,
  type Known,
  type NameKind,
  type Said,
  type Thing,
} from './details'
import { setOptional } from './kind'
import { counterOf, counters, findModule, moduleIdOf } from './modules'
import { mkFrom, title } from './plan'
import { S } from './state'
import { saveSet } from './store'
import { asEntry, entryId } from './tags'
import type { Day, Item, NameRef } from './types'

export const refOf = (kind: NameKind, name: string): NameRef =>
  nameRef(kind, name, S.set.tags, readJSON<Marks>(DELETED_KEY) || {})

const GET =
  /^(?:(?:and|then|und|dann) )?(?:(?:get|getting|grab|grabbing|have|having|drink|drinking|pick(?:ing)? up|hol(?:en|e)?|trink(?:en|e)?) )?(?:(?:an?|some|the|einen?|etwas) )?/i
/** "coffee", "get a coffee", "2 x water": one of the things that count themselves, and nothing else besides. */
export function thingIn(text: string) {
  const s = text.trim().replace(GET, '')
  if (!s || s.length > 60) return null
  for (const m of counters()) {
    const said = readMention(s, m)
    if (!said) continue
    // the thing comes first, maybe after how many: "coffee machine" or "Lunch, then coffee" is something else
    const first = s.replace(
        /^(?:\d{1,3}|one|two|three|four|five|six)\s*(?:[x×]\s*)?(?:cups? of |tassen? )?/i,
        '',
      ),
      w = [m.name, ...(m.words || [])].map(x => x.toLowerCase()).find(x => first.toLowerCase().startsWith(x))
    if (!w) continue
    const rest = first.slice(w.length).replace(/^(?:e?s)?/i, '')
    if (
      rest &&
      !/^\s*(?:[,:：(（]|(?:at|bei|im|in|from|@)\s|[x×]?\s*\d|\d*\s*(?:杯|本|個)|を?(?:飲|買)?)/iu.test(rest)
    )
      continue
    if (/\s(?:with|and|mit|und)\s/i.test(rest)) continue
    return { id: m.id, n: said.n, ...(Object.keys(said.values).length ? { values: said.values } : {}) }
  }
  return null
}
const inList = (kind: NameKind, n: string) =>
  (S.set.tags?.[kind] || []).some(e => asEntry(e).t.toLowerCase() === n.trim().toLowerCase())
/** What the words of a line are checked against. */
export const known = (): Known => ({
  who: n => inList(WHO, n),
  place: n => inList(PLACE, n),
  thing: thingIn,
})

/** Remember names as used last, for the next time. */
export function rememberNames(kind: NameKind, refs: NameRef[]) {
  if (!refs.length) return
  const ids = new Set(refs.map(r => r.id)),
    old = (S.set.tags?.[kind] || []).map(asEntry),
    top = refs.map(r => old.find(e => entryId(kind, e) === r.id) || { t: r.t, id: r.id })
  S.set.tags = {
    ...(S.set.tags || {}),
    [kind]: [...top, ...old.filter(e => !ids.has(entryId(kind, e)))].slice(0, 300),
  }
  saveSet()
}

export const whoOf = (it: Item) => peopleOf(S.set.tags, it)
export const whereOf = (it: Item) => placeOf(S.set.tags, it)
export const thingsOn = (it: Item): Thing[] => thingsOf(it, counters(), moduleIdOf(it), title(it))
export const hasDetails = (it: Item) => !!it.with?.length || !!it.place || thingsOn(it).length > 0

/** Is this activity a detail when it is put into another one (coffee), or something done meanwhile (a podcast)? */
export const isThing = (id: string) => !!counterOf(id)

/** A task inside `host` for something done meanwhile. */
export function insideTask(
  host: Item,
  name: string,
  used: Set<string>,
  tpl: { k?: string; ic?: string; m?: number } = {},
): Item {
  const id = tpl.k
      ? tpl.k
      : meanwhile(name) && /music|musik|音楽|playlist|プレイリスト/i.test(name)
        ? 'music'
        : meanwhile(name)
          ? 'podcast'
          : '',
    m = findModule(id)
  const it = mkFrom(
    {
      k: m?.id,
      t: name,
      m: Math.min(host.m, 60),
      w: 'minor',
      ic: tpl.ic || m?.icon || '',
      extra: true,
      kind: 'clock',
    },
    used,
  )
  it.parent = host.id
  if (host.prio) setOptional(it, true)
  return it
}
/** Put what was said on a task. Things done meanwhile become tasks inside it; the caller adds them to the day. */
export function putSaid(it: Item, said: Said, d: Day): Item[] {
  if (said.with) {
    const refs = said.with.map(n => refOf(WHO, n))
    it.with = [...(it.with || []), ...refs.filter(r => !it.with?.some(x => x.id === r.id))]
    if (!it.with.length) delete it.with
  }
  if (said.place) it.place = refOf(PLACE, said.place)
  for (const [id, x] of Object.entries(said.things || {})) {
    const m = counterOf(id)
    if (m) setThing(it, m, x.n, moduleIdOf(it), x.values)
  }
  const used = new Set(d.items.map(i => i.id))
  return (said.inside || []).map(n => insideTask(it, n, used))
}
