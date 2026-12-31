// Reading who, where and what else out of words: "Walk, get coffee, with Sam" is Walk, with a coffee and Sam. Used for the
// plan card, quick add and "+ Now". Pure, no app imports, so plain Node can load it.
import type { Value } from './format.ts'

type Linked = Record<string, { n: number; values?: Record<string, Value> }>
const MAX_NAME = 60,
  MAX_PEOPLE = 20

/** What a piece of text turned out to be. */
export interface Said {
  with?: string[]
  place?: string
  /** a thing that counts itself (coffee): activity id → how many */
  things?: Linked
  /** something done meanwhile: a task inside this one */
  inside?: string[]
}
export interface Known {
  /** is this somebody's name already? */
  who?: (name: string) => boolean
  place?: (name: string) => boolean
  /** "coffee", "2 lattes": the thing that counts itself */
  thing?: (text: string) => { id: string; n: number; values?: Record<string, Value> } | null
}
/** What people do while they do something else. */
const MEANWHILE =
  /^(?:(?:an?|the|some|my|einen?|etwas) )?(?:(?:listen(?:ing)? to|hören?) )?(?:(?:an?|the|some|my) )?(music|musik|音楽|podcasts?|ポッドキャスト|audio ?books?|hörbuch|hörbücher|オーディオブック|radio|ラジオ|playlist|プレイリスト)$/iu
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
export const meanwhile = (s: string) => {
  const m = MEANWHILE.exec(s.trim())
  return m ? cap(m[1]) : undefined
}
const quoted = (s: string) => s.trim().replace(/^["“„«「『'](.*)["”“»」』']$/, '$1')
const nameList = (s: string) =>
  s
    .split(/\s*(?:[,;、，&＆+]|\s(?:and|und)\s)\s*/iu)
    .map(quoted)
    .filter(Boolean)
const ALONE = /^(?:nobody|no one|myself|me|niemand(?:em)?|誰も)$/i
const TIMES =
  /^(?:(?:the|my) )?(?:\d|noon|midnight|night|once|last|first|least|most|the (?:end|start|same)|morning|afternoon|evening|(?:mittag|abend|morgen|nacht)s?$|time|order|bed$|a time|peace|home time|total|all$|general|case|that$|this$|it$)/i
/** "at around 19:00" says when, not where */
const CLOCKISH = /^\d|\d[:.]\d\d|^(?:around|about|approximately|roughly|etwa|circa|ca\.?|ungefähr|gegen)\b/i
const WITH = /^(?:(?:and |und )?(?:together )?(?:with|w\/|mit|zusammen mit))\s*[:：]?\s+(.+)$/iu,
  WITH_KEY = /^(?:with|people|mit|personen|誰と|人)\s*[:：]\s*(.+)$/iu,
  WITH_JP =
    /^(.{1,20}?)と一緒に?$|^([\p{Script=Latin}\p{Script=Katakana}ー]{2,20}|.{1,12}(?:さん|くん|君|ちゃん|様|先生))と$/u,
  AT = /^(?:(?:at|bei|im)\s+(?:(?:the|my|dem|der) )?|in\s+(?:the|my|der) |@\s*|in\s+(?=\p{Lu}))(.+)$/iu,
  /** "in English" is no place */
  TONGUE = /^(?:english|german|deutsch|englisch|japan(?:ese|isch)|french|spanish|italian|chinese|korean)$/i,
  AT_KEY = /^(?:place|location|ort|場所)\s*[:：]\s*(.+)$/iu

/**
 * One piece of a line ("with Sam", "at the park", "coffee"), or null when it is none of these. `loose`: it was only
 * found at the end of a name, so a person has to look like one (Sam) or be known.
 */
export function readDetail(raw: string, k: Known = {}, loose = false): Said | null {
  const s = raw.trim().replace(/[.。]$/, '')
  if (!s || s.length > 200) return null
  const key = WITH_KEY.exec(s),
    m = key || WITH.exec(s) || WITH_JP.exec(s)
  if (m) {
    const out: Said = {},
      names = nameList(m[1] || m[2])
    if (!names.length || names.some(n => n.length > MAX_NAME)) return null
    for (const n of names) {
      const mw = meanwhile(n),
        th = mw ? null : k.thing?.(n)
      if (ALONE.test(n)) out.with ??= []
      else if (mw) out.inside = [...(out.inside || []), mw]
      else if (th && !k.who?.(n)) out.things = { ...out.things, [th.id]: { n: th.n, values: th.values } }
      else if (
        !loose ||
        k.who?.(n) ||
        (/^with\b|^w\//i.test(s) && /^\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*)?$/u.test(n))
      )
        out.with = [...(out.with || []), n].slice(0, MAX_PEOPLE)
      else return null
    }
    return out
  }
  const bg = meanwhile(s)
  if (bg) return { inside: [bg] }
  const th = k.thing?.(s)
  if (th) return { things: { [th.id]: { n: th.n, ...(th.values ? { values: th.values } : {}) } } }
  const at = AT_KEY.exec(s) || AT.exec(s)
  if (at) {
    const p = quoted(at[1])
    if (!p || p.length > MAX_NAME || TONGUE.test(p) || TIMES.test(p) || CLOCKISH.test(p)) return null
    if (loose && !k.place?.(p) && !/^\p{Lu}/u.test(p)) return null
    return { place: p }
  }
  return null
}
export function joinSaid(a: Said, b: Said): Said {
  const out: Said = { ...a }
  if (b.with) out.with = [...new Set([...(a.with || []), ...b.with])]
  if (b.place) out.place = b.place
  if (b.things) out.things = { ...a.things, ...b.things }
  if (b.inside) out.inside = [...new Set([...(a.inside || []), ...b.inside])]
  return out
}
/** Take the details out of a name: "Walk, get coffee, with Sam" is Walk. What can't be read stays in the name. */
export function splitName(text: string, k: Known = {}): { name: string } & Said {
  let name = text.trim(),
    said: Said = {}
  for (let i = 0; i < 8; i++) {
    const c = /^(.+?)\s*[,、，]\s*([^,、，]+)$/u.exec(name),
      x = c && readDetail(c[2], k)
    if (c && x) {
      name = c[1].replace(/\s+(?:and|und)$/i, '')
      said = joinSaid(x, said)
      continue
    }
    // "Dinner with Sam", "Lunch at Nero", "Walk and coffee"
    const t = /^(.*\S)\s+((?:with|w\/|mit|at)\s+\S.*?)$/iu.exec(name),
      y = t && !/,/.test(t[2]) ? readDetail(t[2], k, true) : null
    if (t && y) {
      name = t[1]
      said = joinSaid(y, said)
      continue
    }
    const a = /^(.*\S)\s+(?:and|und|\+|&)\s+((?:(?:get|grab|have|a|an|\d+)\s+)*\S+)$/iu.exec(name),
      z = a && k.thing?.(a[2])
    if (a && z && !k.thing?.(a[1])) {
      name = a[1]
      said = joinSaid({ things: { [z.id]: { n: z.n, ...(z.values ? { values: z.values } : {}) } } }, said)
      continue
    }
    break
  }
  return { name, ...said }
}
