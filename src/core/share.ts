// One activity, bundle or tracker as a few plain lines another person can paste. It is only data: each known line is
// checked and limited, everything else is left out, links are http or https, and nothing is saved before the person
// saw it. The same lines are what an AI writes for "make me an activity" (prompt.ts MAKE_RULES). People, places, notes
// and history never go into it. No DOM.
import { PLACE, WHO } from './details'
import { defaultEffort, effortFor, setEffort, type Effort } from './effort'
import {
  FORMAT,
  checkFile,
  isWebLink,
  type Field,
  type FieldType,
  type Module,
  type SizeName,
} from './format'
import { allModules, builtinModules, counterOf, counters, saveUserModules, sizeOf, slug } from './modules'
import { STARTER_GROUPS, uniqueEntryId, type TreeGroup } from './plans'
import { S } from './state'
import { MAX_TRACKERS, cleanTracker, newTrackerId, saveTracker } from './trackers'
import type { CardTpl, Tracker } from './types'

export type Shared =
  | { kind: 'activity'; name: string; module: Module; counts?: Effort }
  | { kind: 'bundle'; name: string; icon?: string; tpl: CardTpl }
  | { kind: 'tracker'; name: string; tracker: Tracker }
export const HEAD = 'done/by share'
/** the reader takes the name without its slash too, for good */
const HEADS = 'done/?by share'
const MAX_TEXT = 20000,
  MAX_THINGS = 12,
  MAX_LINES = 40

// ---- writing ----
/** Names of people and places leave with the words around them: "Walk with Sam" is shared as "Walk". */
export function withoutNames(text: string): string {
  const names = [WHO, PLACE]
    .flatMap(k => S.set.tags?.[k] || [])
    .flatMap(e => (typeof e === 'string' ? [e] : [e.t, ...((e as { was?: string[] }).was || [])]))
    .concat((S.set.cafes || []).map(c => c.n).filter(n => n !== 'Home'))
    .filter(n => n && n.trim().length > 1)
    .sort((a, b) => b.length - a.length)
  let out = text
  for (const n of names) {
    const x = n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    // a name in another script may stand right against other words; a Latin one is a word of its own
    const start = /^[\p{Script=Latin}\s'-]+$/u.test(n) ? '(?<![\\p{L}\\p{N}])' : ''
    out = out.replace(
      new RegExp(
        '(?:[\\s,·&+、]*(?:(?:with|at|in|and|mit|bei|im|und)\\s+)?)' +
          start +
          x +
          '(?![\\p{Script=Latin}\\p{N}])(?:さん|ちゃん|くん)?(?:と|で)?',
        'giu',
      ),
      '',
    )
  }
  return out.replace(/\s+/g, ' ').replace(/^[\s,·&+-]+|[\s,·&+-]+$/g, '')
}
const line = (k: string, v: string | number | undefined) =>
  v === undefined || v === '' ? [] : [k + ': ' + v]
const one = (s: string | undefined) => (s || '').replace(/\s+/g, ' ').trim()
/** A link without what could belong to one person: a sign-in, a search or a session. */
export function plainLink(url: string): string {
  try {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol)) return ''
    return u.origin + u.pathname
  } catch {
    return ''
  }
}

export function shareActivity(m: Module): string {
  const links = (m.links || []).flatMap(l => {
      const u = plainLink(l.url)
      return u ? [withoutNames(one(l.name)) + ' = ' + u] : []
    }),
    fields = (m.fields || [])
      .map(f => withoutNames(one(f.label)) + (f.type === 'number' ? ' (number)' : ''))
      .filter(Boolean)
  return [
    HEAD,
    'activity: ' + (withoutNames(one(m.name)) || 'Activity'),
    ...line('icon', m.icon),
    ...line('minutes', m.minutes),
    ...line('size', m.size),
    ...line('sets', m.type === 'sets' || m.reps ? m.reps : undefined),
    ...line('count to', m.goal ? one(m.goal + ' ' + (m.unit || '')) : undefined),
    ...line('time', m.kind === 'open' ? 'open' : m.kind === 'fill' ? 'fills the gap' : undefined),
    ...line('what counts', effortFor(m.id) === 'timed' ? 'the time' : 'a tick'),
    ...line('details', fields.join(', ')),
    ...links.map(l => 'link: ' + l),
  ].join('\n')
}
/** A built-in activity goes by its id, so it is the same one in every language. */
const called = (id: string | undefined, name: string) =>
  id && builtinModules().some(b => b.id === id && b.name === name) ? id : withoutNames(one(name))
/** What is inside a bundle, by name: what goes on meanwhile, and what counts itself. No people, no places. */
export const insideNames = (t: CardTpl | undefined, name = (_id: string | undefined, n: string) => n) => [
  ...(t?.inside || []).map(k => name(k.k, k.t)),
  ...Object.entries(t?.linked || {}).flatMap(([id, x]) => {
    const m = counterOf(id)
    return m ? [(x.n > 1 ? x.n + ' x ' : '') + name(id, m.name)] : []
  }),
]
export function shareBundle(g: TreeGroup): string {
  const t = g.items[0],
    inside = insideNames(t, called).filter(Boolean)
  return [
    HEAD,
    'bundle: ' + (withoutNames(one(g.name)) || 'Bundle'),
    ...line('icon', g.icon),
    ...line('activity', called(t?.k, t?.t || '')),
    ...line('minutes', t?.m),
    ...line('inside', inside.join(', ')),
  ].join('\n')
}
export const shareTracker = (t: Tracker): string =>
  [
    HEAD,
    'tracker: ' + (withoutNames(one(t.name)) || 'Tracker'),
    ...line('icon', t.icon),
    'kind: ' + (t.type === 'yes' ? 'yes or no' : t.type),
    ...line('unit', t.unit),
    'how often: ' + (t.per === 'many' ? 'many times a day' : 'once a day'),
  ].join('\n')

// ---- reading ----
export const looksShared = (text: string) =>
  new RegExp('^[\\s>*`#-]*' + HEADS + '\\b', 'im').test(text.slice(0, MAX_TEXT))

const plainText = (v: string, n: number) =>
  v
    .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n)
    .trim()
const num = (v: string | undefined, lo: number, hi: number) => {
  const x = Number(/\d+/.exec(v || '')?.[0])
  return x >= lo && x <= hi ? x : undefined
}
const KINDS = ['activity', 'bundle', 'tracker'] as const
type Raw = { kind: Shared['kind']; name: string; f: Map<string, string[]> }

function blocks(text: string): Raw[] {
  const out: Raw[] = []
  let cur: Raw | null = null,
    lines = 0,
    begun = false
  for (const l of text.slice(0, MAX_TEXT).split(/\r?\n/)) {
    const clean = l.replace(/^[\s>*#-]+/, '').replace(/\*\*/g, '')
    if (new RegExp('^' + HEADS, 'i').test(clean)) {
      begun = true
      cur = null
      continue
    }
    if (!begun) continue
    if (/^\s*```/.test(l)) {
      begun = false
      continue
    }
    const m = /^([a-z ]{2,14})\s*[:：]\s*(.*)$/i.exec(clean)
    if (!m) continue
    const k = m[1].trim().toLowerCase(),
      v = plainText(m[2], k === 'link' ? 400 : 300)
    // "activity" inside a bundle says what the outer one is; anywhere else it starts a new thing
    if (
      KINDS.includes(k as Raw['kind']) &&
      !(k === 'activity' && cur?.kind === 'bundle' && !cur.f.has('activity'))
    ) {
      cur = null
      lines = 0
      if (v && out.length < MAX_THINGS)
        out.push((cur = { kind: k as Raw['kind'], name: v.slice(0, 80).trim(), f: new Map() }))
      continue
    }
    if (cur && lines++ < MAX_LINES) cur.f.set(k, [...(cur.f.get(k) || []), v])
  }
  return out
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const moduleNamed = (name: string) => allModules().find(m => same(m.name, name) || m.id === slug(name))

function readActivity(r: Raw): Shared | null {
  const get = (k: string) => r.f.get(k)?.[0],
    count = /^(\d+)\s*(.*)$/.exec(get('count to') || ''),
    sets = num(get('sets'), 1, 50),
    how = (get('time') || '').toLowerCase(),
    size = (get('size') || '').toLowerCase() as SizeName,
    keys = new Set<string>(),
    fields: Field[] = (get('details') || '')
      .split(/[,、]/)
      .map(x => x.trim())
      .filter(Boolean)
      .slice(0, 8)
      .flatMap((x): Field[] => {
        const isNum = /\((number|zahl|数)\)\s*$/i.test(x),
          label = plainText(x.replace(/\([^)]*\)\s*$/, ''), 30)
        let key = label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
        if (!key || !/^\p{L}/u.test(key)) return []
        while (keys.has(key)) key += '2'
        keys.add(key)
        return [{ key, label, type: (isNum ? 'number' : 'text') as FieldType }]
      }),
    links = (r.f.get('link') || []).slice(0, 5).flatMap(l => {
      const i = l.search(/https?:\/\//i),
        url = i < 0 ? '' : l.slice(i).split(/\s/)[0]
      if (!isWebLink(url)) return []
      try {
        // a web address that hides another one behind an @ is not what it says it is
        if (new URL(url).username) return []
      } catch {
        return []
      }
      return [{ name: plainText(l.slice(0, i).replace(/[=:\s]+$/, ''), 40) || new URL(url).hostname, url }]
    }),
    m: Module = {
      id: slug(r.name).slice(0, 60),
      name: r.name,
      minutes: num(get('minutes'), 1, 720) || 30,
      size: ['small', 'medium', 'big', 'anchor'].includes(size) ? size : 'medium',
      type: sets ? 'sets' : count ? 'counter' : 'timer',
    },
    icon = plainText(get('icon') || '', 8)
  if (icon) m.icon = icon
  if (sets) {
    m.reps = sets
    if (m.size === 'small') m.size = 'medium'
  } else if (count) {
    m.goal = Math.min(10000, Math.max(1, +count[1]))
    m.unit = plainText(count[2], 20) || 'cards'
  }
  if (/open/.test(how)) m.kind = 'open'
  else if (/gap/.test(how)) m.kind = 'fill'
  if (fields.length) m.fields = fields
  if (links.length) m.links = links
  // the same check a file goes through
  const ok = checkFile({ doneby: FORMAT, kind: 'modules', modules: [m] }),
    safe = ok.ok ? ok.file?.modules?.[0] : undefined
  if (!safe) return null
  const what = (get('what counts') || '').toLowerCase()
  return {
    kind: 'activity',
    name: safe.name,
    module: safe,
    ...(/time/.test(what)
      ? { counts: 'timed' as const }
      : /tick|done/.test(what)
        ? { counts: 'done' as const }
        : {}),
  }
}

function readBundle(r: Raw): Shared | null {
  const outer = plainText(r.f.get('activity')?.[0] || r.name, 80),
    m = moduleNamed(outer),
    tpl: CardTpl = {
      ...(m ? { k: m.id, id: m.id } : { extra: true }),
      t: m?.name || outer,
      m: num(r.f.get('minutes')?.[0], 1, 720) || m?.minutes || 30,
      w: sizeOf(m?.size) || 'mid',
      ic: plainText(r.f.get('icon')?.[0] || '', 8) || m?.icon || '',
      ...(m?.kind ? { kind: m.kind } : {}),
    }
  const inside: CardTpl[] = []
  for (const x of (r.f.get('inside') || []).join(',').split(/[,、]/).slice(0, 10)) {
    const c = /^\s*(?:(\d{1,2})\s*[x×]\s*)?(.+)$/i.exec(x),
      name = plainText(c?.[2] || '', 80)
    if (!name) continue
    const n = Math.max(1, Number(c?.[1]) || 1),
      thing = counters().find(k => same(k.name, name) || k.id === slug(name)),
      mod = moduleNamed(name)
    if (thing && thing.id !== m?.id) tpl.linked = { ...tpl.linked, [thing.id]: { n } }
    else
      inside.push({
        ...(mod ? { k: mod.id } : {}),
        t: mod?.name || name,
        m: Math.min(tpl.m, 60),
        w: 'minor',
        ic: mod?.icon || '',
        extra: true,
        kind: 'clock',
      })
  }
  if (inside.length) tpl.inside = inside
  if (!inside.length && !tpl.linked) return null
  return { kind: 'bundle', name: r.name, ...(tpl.ic ? { icon: tpl.ic } : {}), tpl }
}

function readTracker(r: Raw): Shared | null {
  const kind = (r.f.get('kind')?.[0] || '').toLowerCase(),
    often = (r.f.get('how often')?.[0] || '').toLowerCase(),
    t = cleanTracker({
      id: 'new',
      name: r.name,
      icon: r.f.get('icon')?.[0],
      unit: r.f.get('unit')?.[0],
      type: /yes|no\b/.test(kind) ? 'yes' : /count/.test(kind) ? 'count' : 'number',
      per: /many|several|times a|each time/.test(often) && !/once/.test(often) ? 'many' : 'day',
    })
  return t && { kind: 'tracker', name: t.name, tracker: t }
}

/** What is in a pasted text, checked. Nothing is saved. `bad`: how many things in it could not be used. */
export function readShared(text: string): { things: Shared[]; bad: number } {
  const raw = blocks(text),
    things = raw.flatMap(r => {
      try {
        return (
          (r.kind === 'activity' ? readActivity(r) : r.kind === 'bundle' ? readBundle(r) : readTracker(r)) ||
          []
        )
      } catch {
        return []
      }
    })
  return { things, bad: raw.length - things.length }
}

// ---- saving ----
const free = (name: string, taken: string[]) => {
  let out = name
  for (let n = 2; taken.some(t => same(t, out)); n++) out = name + ' ' + n
  return out
}
/** The name it is saved under: something of yours with the same name always stays as it is. */
export const nameFor = (x: Shared) =>
  free(
    x.name,
    x.kind === 'activity'
      ? allModules().map(m => m.name)
      : x.kind === 'bundle'
        ? (S.set.groups || []).map(g => g.name)
        : (S.set.trackers || []).map(t => t.name),
  )
/** Save it as one of the person's own. The caller saves the settings. False when there is no room for more. */
export function keepShared(x: Shared): boolean {
  const name = nameFor(x)
  if (x.kind === 'activity') {
    const ids = new Set(allModules().map(m => m.id))
    let id = slug(name)
    for (let n = 2; ids.has(id); n++) id = slug(name) + '-' + n
    saveUserModules([{ ...x.module, id, name }])
    if (x.counts && x.counts !== defaultEffort(id)) setEffort(id, x.counts)
    return true
  }
  if (x.kind === 'bundle') {
    const all = S.set.groups || []
    S.set.groups = all.concat({
      id: uniqueEntryId(name, all.concat(STARTER_GROUPS)),
      name,
      ...(x.icon ? { icon: x.icon } : {}),
      items: [structuredClone(x.tpl)],
      createdAt: Date.now(),
      bundle: true,
    })
    return true
  }
  if ((S.set.trackers || []).length >= MAX_TRACKERS) return false
  saveTracker({ ...x.tracker, id: newTrackerId(name), name, on: true })
  return true
}
