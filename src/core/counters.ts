// Things that count themselves: an activity with `words` is counted wherever one of them is mentioned: a coffee in the
// name, note, tag or steps of a walk is a coffee. What else is said about it (where, how much, which kind) goes into the
// activity's details. Nothing is written down twice: a mention is read from the task each time, so changing the text
// changes the count, and only a correction made by hand is saved (`Item.counted`). Pure.
import { coffeeValuesFromCups, drinkNames } from './coffee'
import type { Field, Module, Value } from './format'
import type { Day, Item } from './types'

type Values = Record<string, Value>
/** What was read from a text. */
export interface Mention {
  n: number
  values: Values
}
export interface Hit extends Mention {
  /** task: said in one. own: a task of the activity itself. tap: the + button. note: the notes for tonight */
  from: 'task' | 'own' | 'tap' | 'note'
  itemId?: string
  t?: number
  /** its place in Day.coffee or Day.taps */
  at?: number
}

/** How many a task of the activity itself stands for: these details say it, whatever else is tracked. */
const COUNT_KEYS = ['cups', 'times']
const isCount = (f: Field) => COUNT_KEYS.includes(f.key)
export const countField = (m: Module) => (m.fields || []).find(isCount)
/** The details of one mention: everything but how many. */
export const detailFields = (m: Module) => (m.fields || []).filter(f => !isCount(f))

const CJK = /[\u3040-\u30ff\u3400-\u9fff]/
const plain = (s: string) => s.normalize('NFKC')
const safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/\s+/g, '\\s+')
/** Any of these words: whole words in languages with spaces, anywhere in Japanese. */
function finder(words: string[]): RegExp | null {
  const all = [...new Set(words.map(w => plain(w).trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  )
  if (!all.length) return null
  const spaced = all.filter(w => !CJK.test(w)).map(safe),
    joined = all.filter(w => CJK.test(w)).map(safe)
  return new RegExp(
    [
      spaced.length
        ? `(?<![\\p{Script=Latin}\\p{N}-])(?:${spaced.join('|')})(?:s|es)?(?![\\p{Script=Latin}\\p{N}])`
        : '',
      joined.join('|'),
    ]
      .filter(Boolean)
      .join('|'),
    'giu',
  )
}
const finders = new Map<string, RegExp | null>()
const findWords = (words: string[]) => {
  const k = words.join('\n')
  if (!finders.has(k)) finders.set(k, finder(words))
  return finders.get(k)!
}

const NUMBERS: Record<string, number> = {
  ...{ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, 'couple of': 2 },
  ...{ zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 },
  ...{ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 },
}
const num = (s: string) => NUMBERS[s.toLowerCase().replace(/\s+/g, ' ')] ?? Number(s)
// "no coffee", "buy coffee", "matcha latte": the word is there, the thing is not
const NOT_BEFORE =
  /(?:(?<!\p{L})(?:no|not|without|skip|skipping|never|avoid|instead of|less|fewer|kein|keine|keinen|ohne|statt|weniger)\s+(?:(?:any|more|another|the|a|an|my|mehr|den)\s+)*|(?<!\p{L})(?:buy|kaufen|kaufe|matcha|chai)\s+|抹茶\s*)$/iu
const NOT_AFTER =
  /^(?:[\s-]*(?:beans?|machines?|makers?|grounds|grinders?|filters?|mugs?|shops?|tables?|free|bohnen|maschine|mühle|kaufen|art)(?!\p{L})|\s*(?:豆|メーカー|マシン|ミル|フィルター|ショップ|テーブル|なし|無し|抜き|を?買|[はを]?飲ま(?:な|ず)|[はを]?(?:や|控)め|[はを]?控え|禁止))/iu
const N_BEFORE =
  /(?<![\p{L}\p{N}:.,])(\d{1,3}|one|two|three|four|five|six|couple\s+of|zwei|drei|vier|fünf|sechs)\s*(?:[x×]\s*|mal\s+)?(?:(?:big|large|small|iced|hot|black|strong|quick|more|große|kleine|schwarze|weitere)\s+)?(?:(?:cups?|glass(?:es)?|cans?|bottles?|pieces?|tassen?|gläser|glas|becher|flaschen?|stück)\s+(?:of\s+)?)?$/iu
const CLOCK_BEFORE = /(?:^|\s)(?:at|um|ab|bis|until|around|room|gegen)\s*$/i
const N_AFTER =
  /^\s*(?:[x×]\s*(\d{1,3})(?!\p{N})|[をがはも]?\s*(\d{1,3}|[一二三四五六七八九十])\s*(?:杯|本|個|回|つ|枚))/iu

const MONEY: Record<string, string> = {
  '€': '€|eur|euros?',
  $: '\\$|usd|dollars?',
  '£': '£|gbp|pounds?',
  '¥': '¥|円|yen|jpy',
}
const moneyOf = (unit?: string) =>
  unit && Object.keys(MONEY).find(k => new RegExp('^(?:' + MONEY[k] + ')$', 'iu').test(plain(unit).trim()))
const N = '(\\d+(?:[.,]\\d+)?)'
const read = (s: string) => Number(s.replace(',', '.'))
const STOP =
  /\s+(?:with|for|and|then|after|before|while|during|to|because|mit|für|und|dann|nach|vor|während|zu|weil)(?!\p{L}).*$/iu
const TIMES =
  /^(?:the\s+)?(?:morning|afternoon|evening|night|noon|midnight|once|last|first|least|bed|between|general|total|morgen|abend|nachmittag|mittag|the end|a while|an hour)(?!\p{L})/iu
const isHome = (s: string) => /^(?:home|hause|daheim|家|自宅|うち|お?家)$/iu.test(s)

/** The place in what is said after the thing ("at Nero"), or before it in Japanese ("駅前のカフェで"). */
function placeIn(after: string, before: string, home: string): string | undefined {
  if (/(?:^|\s)(?:at home|zu hause|daheim)(?!\p{L})/iu.test(after)) return home
  const m = /(?:^|[\s,])(?:@\s*|(?:at|bei|beim|im|in)\s+)([^\d\s,;(€$£¥][^,;(€$£¥\n]*)/iu.exec(after)
  if (m && !TIMES.test(m[1])) {
    const p = m[1]
      .replace(STOP, '')
      .replace(/\s*\d.*$/, '')
      .replace(/^(?:the|der|dem|den|das)\s+/i, '')
      .replace(/[\s.!?:-]+$/, '')
    if (p && p.length <= 40) return isHome(p) ? home : p
  }
  const j = /([^\s、。,，「」『』でをはに:：]{1,20})で[^、。\n]*$/u.exec(before)
  if (j && CJK.test(before) && !/^(?:一人|ひとり|みんな|二人|歩い|急い)$/.test(j[1]))
    return isHome(j[1]) ? home : j[1]
  return undefined
}
const isPlace = (f: Field) => f.key === 'where'

function detailsOf(after: string, before: string, m: Module, whole: string): Values {
  const out: Values = {}
  for (const f of detailFields(m)) {
    const said = new RegExp(
      `(?<!\\p{L})(?:${safe(plain(f.label))}|${safe(f.key)})\\s*[:：=]\\s*([^,;.\\n、。]+)`,
      'iu',
    ).exec(whole)
    let v: Value | undefined
    if (f.type === 'number') {
      const money = moneyOf(f.unit),
        unit = money ? MONEY[money] : f.unit ? safe(plain(f.unit)) : '',
        tries = unit
          ? [
              new RegExp(`${N}\\s*(?:${unit})(?!\\p{L})`, 'iu'),
              ...(money ? [new RegExp(`(?:${unit})\\s*${N}`, 'iu')] : []),
            ]
          : [
              new RegExp(`(?:${safe(plain(f.label))})\\s*${N}`, 'iu'),
              new RegExp(`${N}\\s*(?:${safe(plain(f.label))})(?!\\p{L})`, 'iu'),
            ]
      for (const s of [after, before]) {
        const hit = tries.map(r => r.exec(s)).find(Boolean)
        if (hit) {
          v = read(hit[1])
          break
        }
      }
      // "Nero 3.50": an amount with cents, and not a time
      const bare =
        v === undefined &&
        money &&
        /(?<![\d:.,])(\d{1,3}[.,]\d{2})(?![\d:.,]|\s*(?:uhr|am|pm|km|[€$£¥円])(?!\p{L}))/iu.exec(after)
      if (bare && !CLOCK_BEFORE.test(after.slice(0, bare.index))) v = read(bare[1])
      if (v === undefined && said && Number.isFinite(read(said[1].trim()))) v = read(said[1].trim())
    } else if (f.type === 'choice') {
      const i = (f.options || []).find(
        o => findWords([o])?.test(whole) && ((findWords([o])!.lastIndex = 0), true),
      )
      v = i
    } else if (said) {
      const s = said[1].trim()
      v = f.type === 'tags' ? s.split('/').map(x => x.trim()) : s
    }
    if (v === undefined && isPlace(f)) v = placeIn(after, before, 'Home')
    if (v !== undefined && v !== '') out[f.key] = v
  }
  return out
}

/** After the thing, up to where something else begins: "3 coffees at Nero, 9€ | , groceries 40€". */
function aboutIt(s: string): string {
  const parts = s.split(/(?<!\d),|,(?!\d)|[、;；\n。]|\.\s/),
    out = [parts[0]]
  for (const p of parts.slice(1)) {
    if (!/^\s*(?:[\d€$£¥@]|(?:at|bei|beim|für|for)\s|[^\s:：=]+\s*[:：=])/i.test(p)) break
    out.push(p)
  }
  return out.join(', ')
}
const lastPart = (s: string) => s.split(/(?<!\d),|,(?!\d)|[;；\n。]|[.!?]\s/).pop()!

/** Is the thing mentioned in this text, how often, and what is said about it? */
export function readMention(text: string | undefined, m: Module): Mention | null {
  const find = text && m.words?.length ? findWords(m.words) : null
  if (!find) return null
  const s = m.id === 'coffee' ? drinkNames(plain(text!)) : plain(text!),
    options = new Set(
      detailFields(m)
        .flatMap(f => (f.type === 'choice' ? f.options || [] : []))
        .map(o => o.toLowerCase()),
    ),
    hits = [...s.matchAll(find)].filter(
      h => !NOT_BEFORE.test(s.slice(0, h.index)) && !NOT_AFTER.test(s.slice(h.index + h[0].length)),
    )
  if (!hits.length) return null
  let kinds = 0,
    things = 0,
    values: Values = {}
  hits.forEach((h, i) => {
    const before = s.slice(i ? hits[i - 1].index + hits[i - 1][0].length : 0, h.index),
      after = s.slice(h.index + h[0].length, hits[i + 1]?.index),
      a = N_AFTER.exec(after),
      b = a ? null : N_BEFORE.exec(before),
      n = a ? num(a[1] || a[2]) : b && !CLOCK_BEFORE.test(before.slice(0, b.index)) ? num(b[1]) : 1
    // "a coffee, a flat white" is one coffee: the kind says which
    if (options.has(h[0].toLowerCase())) kinds += n
    else things += n
    values = join(values, detailsOf(aboutIt(after), lastPart(before), m, h[0] + aboutIt(after)), m)
  })
  const n = Math.max(kinds, things)
  return n > 0 ? { n, values } : null
}

const sum = (a: number, b: number) => Math.round((a + b) * 100) / 100
/** Details of two mentions as one: numbers add up, the rest is listed. */
function join(a: Values, b: Values, m: Module, add = true): Values {
  const out = { ...a }
  for (const f of detailFields(m)) {
    const x = a[f.key],
      y = b[f.key]
    if (y === undefined) continue
    if (x === undefined) out[f.key] = y
    else if (typeof x === 'number' && typeof y === 'number') out[f.key] = add ? sum(x, y) : x
    else if (add) {
      const all = [
        ...new Set(
          [x, y]
            .flat()
            .map(String)
            .flatMap(v => v.split(', ')),
        ),
      ]
      out[f.key] = Array.isArray(x) || Array.isArray(y) ? all : all.join(', ')
    }
  }
  return out
}

/** What a task says about the thing, before any correction: `ownId` is the activity the task is of. */
export function mentionIn(it: Item, m: Module, ownId?: string, name = it.t): Mention | null {
  // put on the task as a detail of its own: what its words say about it is the same thing
  const put = ownId !== m.id && it.linked?.[m.id]
  if (put) return { n: Math.max(0, Number(put.n) || 0), values: put.values || {} }
  if (!m.words?.length && ownId !== m.id) return null
  const texts = [name, it.t !== name ? it.t : '', it.d, it.tag]
  if (ownId === m.id) {
    const cf = countField(m),
      given = cf && Number(it.values?.[cf.key]),
      said = texts.map(t => readMention(t, m)).filter(x => !!x)
    let values: Values = {}
    for (const x of said) values = join(values, x.values, m, false)
    // the task is the thing itself, so its note needs no word for it
    for (const t of [it.d, it.tag])
      if (t) values = join(values, detailsOf(aboutIt(plain(t)), '', m, plain(t)), m, false)
    for (const f of detailFields(m)) if (it.values?.[f.key] != null) values[f.key] = it.values[f.key]
    const n =
      given ||
      ((m.type === 'counter' || (it.goal || 0) > 0) && it.count) ||
      Math.max(1, ...said.map(x => x.n))
    return { n, values }
  }
  for (const v of Object.values(it.values || {})) if (typeof v !== 'number') texts.push([v].flat().join(', '))
  // the same coffee can stand in the name and in the note: it is one
  let out: Mention | null = null
  for (const t of texts) {
    const x = readMention(t, m)
    if (x) out = out ? { n: Math.max(out.n, x.n), values: join(out.values, x.values, m, false) } : x
  }
  let steps: Mention | null = null
  for (const c of it.checks || []) {
    if (!c.ok && it.status !== 'done') continue
    const x = readMention(c.t, m)
    if (x) steps = steps ? { n: steps.n + x.n, values: join(steps.values, x.values, m) } : x
  }
  if (!steps) return out
  return out ? { n: Math.max(out.n, steps.n), values: join(steps.values, out.values, m, false) } : steps
}

/** A note without what it says about tomorrow. */
const pastOnly = (s = '') =>
  s
    .split(/(?<=[\n。!?！？]|\.\s)/)
    .filter(x => !/(?<!\p{L})(?:tomorrow|morgen|next week)(?!\p{L})|明日|あした|来週/iu.test(x))
    .join('')

/** Has it happened? A task that is still to come is only planned, except for steps already ticked and what was tapped. */
const happened = (it: Item, m: Module, own: boolean) => {
  if (it.status === 'done' || it.counted?.[m.id]) return true
  if (own) return !!Number(it.values?.[countField(m)?.key || '']) || (it.count || 0) > 0
  return !!it.checks?.some(c => c.ok && readMention(c.t, m))
}

/** What a task counts as now: the correction made by hand, or what it says. */
export function countIn(it: Item, m: Module, ownId?: string, name?: string): Mention | null {
  const fixed = it.counted?.[m.id]
  if (fixed) return { n: Math.max(0, Number(fixed.n) || 0), values: fixed.values || {} }
  if (it.status === 'done' || ownId === m.id) return mentionIn(it, m, ownId, name)
  // only its ticked steps have happened
  return mentionIn(
    { ...it, t: '', d: undefined, tag: undefined, values: undefined, linked: undefined },
    m,
    ownId,
    '',
  )
}

/**
 * Everything counted on a day, each thing once: a tap during a task that mentions it is that mention, a coffee task
 * filled in from the coffee log is that log, and tonight's notes only add what nothing else said.
 */
export function countDay(
  d: Day,
  m: Module,
  who: { id: (it: Item) => string; name?: (it: Item) => string },
): Hit[] {
  const taps: Hit[] =
    m.id === 'coffee'
      ? (d.coffee || []).map((c, at) => ({
          from: 'tap',
          at,
          t: c.t,
          n: 1,
          values: {
            ...(c.w ? { where: c.w } : {}),
            ...(c.dr && c.w !== 'Home' ? { drink: c.dr } : {}),
            ...(c.p ? { spend: c.p } : {}),
          },
        }))
      : (d.taps || []).flatMap((x, at): Hit[] =>
          x.id === m.id ? [{ from: 'tap', at, t: x.t, n: x.n || 1, values: x.values || {} }] : [],
        )
  const free = taps.filter(x => x.n > 0),
    used = new Set<Hit>(),
    out: Hit[] = [],
    log = m.id === 'coffee' ? coffeeValuesFromCups(d.coffee) : undefined
  const items = (d.items || []).filter(i => !i.draft && i.status !== 'dropped')
  const inside = new Map<string, number>()
  const add = (it: Item) => {
    const own = who.id(it) === m.id
    if (!happened(it, m, own)) return
    const c = countIn(it, m, who.id(it), who.name?.(it))
    if (!c?.n) return
    let n = c.n
    // filled in from the log (core/coffee.ts syncCoffeeLeaf)
    if (own && log && it.values?.cups === log.cups && (it.values.spend || 0) === (log.spend || 0)) {
      if (String(it.values.where || '') === String(log.where || '')) return
    }
    if (it.parent) inside.set(it.parent, (inside.get(it.parent) || 0) + n)
    else n -= inside.get(it.id) || 0
    const from = it.startAt || 0,
      to = it.doneAt || Infinity
    if (from && !it.counted?.[m.id])
      for (const t of free)
        if (n > 0 && !used.has(t) && t.t! >= from && t.t! <= to) {
          used.add(t)
          n -= t.n
        }
    if (n > 0) out.push({ from: own ? 'own' : 'task', itemId: it.id, t: it.doneAt, n, values: c.values })
  }
  // what was done during a task first: the outer one may say the same
  for (const it of items) if (it.parent) add(it)
  for (const it of items) if (!it.parent) add(it)
  const all = taps.concat(out),
    have = all.reduce((s, x) => s + x.n, 0),
    said = readMention(pastOnly(d.wrap?.raw || d.wrap?.note), m)
  if (said && said.n > have) all.push({ from: 'note', n: said.n - have, values: have ? {} : said.values })
  return all
}

export interface Tally extends Mention {
  hits: Hit[]
}
export function tally(hits: Hit[], m: Module): Tally {
  let values: Values = {}
  for (const h of hits) values = join(values, h.values, m)
  return { n: hits.reduce((s, h) => s + h.n, 0), values, hits }
}
