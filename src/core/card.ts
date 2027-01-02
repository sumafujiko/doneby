// The plan card: a day as a plain to-do list that people can read and any AI can write, turned into a plan.
//
//   doneby plan · 2026-12-30
//   Up 09:00 · Bed 23:30
//   MUST-DOS · done by 18:00
//   ✓ Breakfast · finished 09:40
//   - Shower · open
//   - Reading · 2 x 25 min · the big one · book: Example Book
//   FREE TIME
//   - Gaming · fills the gap
//
// The reader forgives: other bullets, dashes and quotes, bold, 2pm, words around the card, Japanese and German. A line
// it can't make sense of still becomes a task, marked "check this" in the preview; a card is never turned away.
// Pure, no app imports beyond the format, so plain Node can run it. How to write one: docs/FOR-AGENTS.md.
import {
  NOTES,
  cleanClock,
  cleanDate,
  isWebLink,
  type Check,
  type Note,
  type Plan,
  type PlanBlock,
  type PlanItem,
  type PlanState,
} from './format.ts'
import { readDetail, splitName, type Known, type Said } from './said.ts'
import { CHANGE_HEAD, changeHeading, changePiece, changeWord } from './changeCard.ts'
import { guessRole } from './kind.ts'
import type { DayPart } from './types.ts'

/** In `guessed`: the card had words here the app could not read. */
export const UNREAD = 'unread'
/** In `guessed`, alone or as "unconfirmed:book": a title in the person's own words that the AI could not be sure of. */
export const UNSURE = 'unconfirmed'

export interface CardOpts {
  /** today, YYYY-MM-DD: what "today" and "tomorrow" mean */
  today?: string
  /** is this the name of one of the user's activities? Then its own length and kind count. */
  known?: (name: string) => boolean
  /** the people, places and things the app knows, for "with Sam" and "coffee" */
  words?: Known
  /** the trackers there are, switched on or not */
  trackers?: CardTracker[]
}
export interface CardTracker {
  id: string
  name: string
  type: 'number' | 'count' | 'yes'
  unit?: string
  /** counted where it is mentioned: no value is written down for it */
  counter?: string
}
export interface Logged {
  id: string
  value: number | boolean
}
export interface Card {
  plan: Plan
  note?: string
  /** warnings from reading messy lines (invalid times, zero lengths, etc.) */
  notes?: Note[]
  /** skill version footer line (e.g. `skill: 2.1717a8`), if present */
  skillVersion?: string
  /** values for trackers: they are written down and are no tasks */
  tracked?: Logged[]
  /** more than one card was in the text: the last one was used */
  several: boolean
}

// ---- small readers ----
const APPROX =
  /^(?:~|≈|about|around|roughly|approx(?:\.|imately)?|circa|ca\.?|etwa|ungefähr|rund|gegen|約|およそ|だいたい)\s*/i
const NUM: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  eine: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
}

/** Minutes from "45 min", "1h 30", "1.5 hours", "2 Std", "1時間半"; null when it isn't a length. */
export function cardMinutes(raw: string): number | null {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(APPROX, '')
    .replace(/\s*(?:くらい|ぐらい|程度|ほど|long|lang)$/, '')
    .replace(/(\d),(\d)/g, '$1.$2')
  if (/^(?:half an hour|(?:eine )?halbe stunde|半時間)$/.test(s)) return 30
  if (/^(?:an?|one|eine) (?:hour|stunde)$/.test(s)) return 60
  let m =
    /^(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?|std\.?|stunden?|時間)\s*(半)?(?:\s*(?:and|und)?\s*(\d{1,2})\s*(?:m|mins?\.?|minutes?|minuten?|分)?)?$/.exec(
      s,
    )
  if (m) return Math.round(+m[1] * 60 + (m[2] ? 30 : 0) + +(m[3] || 0))
  m = /^(\d+(?:\.\d+)?)\s*-?\s*(?:m|mins?\.?|minutes?|minuten?|分間?)$/.exec(s)
  return m ? Math.round(+m[1]) : null
}

/** A clock time from "14:00", "2pm", "14 Uhr 30", "午後2時半", "noon"; null when it isn't one. */
export function cardClock(raw: string): string | null {
  let s = raw
    .trim()
    .toLowerCase()
    .replace(APPROX, '')
    .replace(/\s*(?:頃|ごろ|くらい|ぐらい|から|まで|に|o['’]?clock|sharp|ish)$/, '')
    .trim()
  const jp = /^(午前|午後|朝|昼|夕方|夜|深夜)?\s*(\d{1,2})(?:時(?:(\d{1,2})分?|(半))?|:(\d{2}))$/.exec(s)
  if (jp && (jp[1] || s.includes('時'))) {
    let h = +jp[2]
    if (/午後|夕方|夜/.test(jp[1] || '') && h < 12) h += 12
    s = h + ':' + (jp[4] ? '30' : (jp[3] || jp[5] || '00').padStart(2, '0'))
  }
  s = s.replace(
    /^(\d{1,2})(?:[:.](\d{2}))?\s*uhr(?:\s*(\d{2}))?$/,
    (_, h, a, b) => h + ':' + (a || b || '00'),
  )
  if (/^(?:mittags?|midday|正午)$/.test(s)) return '12:00'
  if (/^(?:mitternacht|深夜0時)$/.test(s)) return '24:00'
  // a bare number is only a time next to a word that says so; the callers see to that
  return /^\d{1,2}(?:[:.h]\d{2})?\s*(?:[ap]\.?m?\.?)?$|^noon$|^midnight$/.test(s) ? cleanClock(s) : null
}
const HOURS = 'one two three four five six seven eight nine ten eleven twelve'.split(' ')
const PAST: Record<string, number> = {
  five: 5,
  ten: 10,
  quarter: 15,
  'a quarter': 15,
  twenty: 20,
  'twenty-five': 25,
  half: 30,
}
/** "half past two", "quarter to nine", "nine thirty", "half eleven" (11:30), "nine". */
function wordClock(raw: string): string | null {
  const s = raw
      .trim()
      .toLowerCase()
      .replace(/[\s,]*o['’]?clock$/, '')
      .replace(/\s+(?:ish|sharp)$/, ''),
    half = /\s*(?:([ap])\.?m\.?|in the (morning|afternoon|evening)|at night)$/.exec(s),
    t = half ? s.slice(0, half.index) : s,
    hour = (x: string) => HOURS.indexOf(x) + 1 || (/^\d{1,2}$/.test(x) && +x < 24 ? +x : 0),
    m =
      /^(?:(a quarter|quarter|half|five|ten|twenty|twenty-five|\d{1,2})(?: minutes?)? (past|after|to|before) )?([a-z]+|\d{1,2})$/.exec(
        t,
      ),
    say = (h: number, min: number) => {
      if (half && !/^a|morning/.test(half[1] || half[2] || 'p') && h < 12) h += 12
      return cleanClock(h + ':' + String(min).padStart(2, '0'))
    }
  const short = /^half ([a-z]+)$/.exec(t),
    long = /^([a-z]+) (thirty|fifteen|forty-five)$/.exec(t)
  if (short && hour(short[1])) return say(hour(short[1]), 30)
  if (long && hour(long[1]))
    return say(hour(long[1]), { thirty: 30, fifteen: 15, 'forty-five': 45 }[long[2]]!)
  if (!m || !hour(m[3]) || (!m[1] && /^\d/.test(m[3]))) return null
  if (!m[1]) return say(hour(m[3]), 0)
  // "2 to 3" is from when to when
  if (/^\d/.test(m[1]) && /to|before/.test(m[2]) && !/minutes?/.test(t)) return null
  const min = PAST[m[1]] ?? +m[1]
  return min > 59
    ? null
    : /past|after/.test(m[2])
      ? say(hour(m[3]), min)
      : say((hour(m[3]) + 11) % 12 || 12, 60 - min)
}
/** Roughly then: "just after 11:30", "shortly before nine", "half past two", "about 3pm". */
function roughClock(raw: string): string | null {
  const s = raw.trim().replace(/[.!]$/, '')
  if (/^from .+ (?:to|till|until|-|–) /i.test(s)) return null
  const m =
      /^(?:at |from |starting )?(?:(?:just|shortly|right|soon|a (?:bit|little|few minutes)|a little bit|sometime|some time)\s+(?:after|before|past|around|about|gone)|(?:a )?little (?:after|before)|(?:at )?(?:about|around|roughly|approximately|approx\.?|circa|ca\.?|towards?|near(?:ly)?|almost|~))\s*(?:at |around |about )?(.+)$/i.exec(
        s,
      ),
    at = (m ? m[1] : s.replace(/^(?:at|from)\s+/i, '')).replace(/\s+(?:or so|ish|-ish)$/i, '')
  // without a word that says so, only a time in words: "9:40" alone is read as it always was
  return m
    ? (cardClock(at) ?? wordClock(at))
    : /^[a-z]/i.test(at) && !/^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/i.test(at)
      ? wordClock(at)
      : /^(?:at|from)\s/i.test(s)
        ? wordClock(at)
        : null
}
const COOKED =
  /^(?:(?:home[- ]?)?cook(?:ed|ing)(?: (?:it )?(?:at home|myself))?|self[- ]?made|home[- ]?made|selbst gekocht|自炊)\s*(?:for |: ?|,? ?)(.*)$/i
/** "cooked", "cooking 45 min", "takeaway", "eating out": how a meal comes about. */
function madeIn(s: string): Pick<PlanItem, 'made' | 'cook'> | null {
  if (
    /^(?:take[- ]?(?:away|out)|delivery|delivered|ordered(?: in)?|to go|bestellt|lieferung|テイクアウト|出前)$/i.test(
      s,
    )
  )
    return { made: 'takeaway' }
  if (
    /^(?:eat(?:ing)?|ate|dining|dine) out$|^(?:at|in) a restaurant$|^restaurant$|^auswärts(?: essen)?$|^外食$/i.test(
      s,
    )
  )
    return { made: 'out' }
  const m = COOKED.exec(s),
    min = m?.[1] ? cardMinutes(m[1].replace(/^about |^~/i, '')) : 0
  return m && min !== null ? { made: 'cooked', ...(min ? { cook: min } : {}) } : null
}
/** Written out as a time, not just a number. */
const surelyClock = (s: string) => (/^\s*\d+\s*$/.test(s) ? null : cardClock(s))

/** An AI that fills in a form: these words say nothing, and "later" only says that it comes later. */
const LATER =
  /^(?:(?:a bit |some ?time )?later(?: on)?(?: today)?|at some point|in a (?:bit|while)|sometime later|später|後で|あとで)$/i
const SAYS_NOTHING =
  /^(?:not (?:specified|known|sure|given|stated|set|provided|mentioned|decided)(?: yet)?|unspecified|unknown|n\.?\/?a\.?|tb[ad]|to be (?:decided|determined|confirmed)|null|undefined|unbekannt|keine angabe|nicht angegeben|不明|指定なし)$/i
/** "book: [unknown]" and "with n/a" are as empty as "[unknown]". */
const emptyWords = (s: string) => {
  const v = s
    .trim()
    .replace(/^(?:[^:：]{1,30}[:：]|(?:with|at|around|until|for|from|mit)(?=\s))\s*/i, '')
    .replace(/^[[({（【]\s*(.*?)\s*[\])}）】]$/, '$1')
    .replace(/[.。]$/, '')
    .trim()
  return LATER.test(v) ? 'later' : SAYS_NOTHING.test(v) ? 'nothing' : null
}

// ---- trackers ----
const WEIGHT =
  /^(?:(?:my )?(?:body )?weight|weigh(?:ed|ing)?(?:[- ]?(?:myself|me|in))?|(?:körper)?gewicht|wiegen|体重(?:測定|を(?:測る|量る))?)$/i
/** "✓ Weigh myself · 83 kg", "Mood · 7 of 10", "Flossed · yes": a value for a tracker, or null. */
function trackedIn(parts: string[], all: CardTracker[] = []): Logged | null {
  const bits = parts.map(p => p.replace(GUESS, ' ').trim()).filter(Boolean),
    low = (s: string) => s.trim().toLowerCase(),
    called = (t: CardTracker, name: string) =>
      low(t.name) === low(name) || (t.id === 'weight' && WEIGHT.test(name.trim())),
    valueOf = (t: CardTracker, s: string): number | boolean | null => {
      if (t.type === 'yes')
        return /^(?:yes|ja|はい|true)$/i.test(s) ? true : /^(?:no|nein|いいえ|false)$/i.test(s) ? false : null
      const m = /^(-?\d+(?:[.,]\d+)?)\s*(.*)$/.exec(s),
        unit = m && low(m[2]).replace(/\.$/, '')
      if (!m) return null
      const v = Number(m[1].replace(',', '.'))
      if (t.id === 'weight') {
        const lb = /^(?:lbs?|pounds?|pfund)$/.test(unit!),
          kg = /^(?:kgs?|kilos?|kilograms?|キロ)$/.test(unit!)
        if (!(v > 0) || (unit && !lb && !kg)) return null
        const to = t.unit === 'lb'
        return !unit || lb === to ? v : Math.round((lb ? v * 0.45359237 : v / 0.45359237) * 10) / 10
      }
      return !unit || unit === low(t.unit || '') || (t.type === 'count' && /^(?:x|×|times?)$/.test(unit))
        ? v
        : null
    }
  for (const t of all) {
    if (t.counter) continue
    if (bits.length > 1 && called(t, bits[0]))
      for (const b of bits.slice(1)) {
        const v = valueOf(t, b)
        if (v !== null) return { id: t.id, value: v }
      }
    // "Weight: 83 kg", "Weight 83 kg"
    const m = /^(.+?)(?:\s*[:：=,]\s*|\s+)(-?\d.*|yes|no)$/i.exec(bits[0] || '')
    if (m && called(t, m[1])) {
      const v = valueOf(t, m[2])
      if (v !== null) return { id: t.id, value: v }
    }
  }
  return null
}

// ---- breaks and places that lean on another line ----
/** "10 min break after Anki": how long, and after what; without a name it is the task itself. */
function breakAfter(raw: string): { min: number; who?: string } | null {
  const s = raw.replace(GUESS, ' ').trim(),
    m =
      /^(?:an? )?(.+?)\s*(?:break|rest|pause|休憩)\s*(?:after(?:wards)?|danach|nach)(?:\s+(?:the |my )?(.+))?$/i.exec(
        s,
      ) ||
      /^(?:break|rest|pause|休憩)\s*(?:of\s*|:\s*)?(.+?)\s*(?:after(?:wards)?|danach|nach)(?:\s+(?:the |my )?(.+))?$/i.exec(
        s,
      ),
    min = m && cardMinutes(m[1])
  return m && min !== null && min !== undefined ? { min, ...(m[2] ? { who: m[2].trim() } : {}) } : null
}
/** What a line of a whole plan says about its neighbours, settled once all lines are read. */
const leans = new WeakMap<PlanItem, { to?: { after?: string; before?: string }; rest?: number }>()

// ---- one piece of a line ----
interface Piece {
  set: Partial<PlanItem>
  /** which field it was, so "(guess)" can name it */
  field?: string
  /** something done meanwhile: a task of its own, inside this one */
  inside?: string[]
}
/** Which detail nobody is sure of: "unconfirmed:book". */
const unsureOf = ({ set, field }: Piece) => {
  const about = set.values
    ? Object.keys(set.values)[0]
    : set.tag || field === 'with' || field === 'place'
      ? set.tag
        ? 'tag'
        : field
      : ''
  return about ? UNSURE + ':' + about : UNSURE
}
/** What a task has going on inside it, said on its own line. It becomes a line of its own (readCard). */
const meanwhile = new WeakMap<PlanItem, string[]>()
const fromSaid = (d: Said): Piece => ({
  set: {
    ...(d.with ? { with: d.with } : {}),
    ...(d.place ? { place: d.place } : {}),
    ...(d.things
      ? {
          counts: Object.fromEntries(
            Object.entries(d.things).map(([id, x]) => [id, x.values ? { ...x.values, n: x.n } : x.n]),
          ),
        }
      : {}),
  },
  field: d.with ? 'with' : d.place ? 'place' : d.things ? 'counts' : 'inside',
  ...(d.inside ? { inside: d.inside } : {}),
})
/** "without coffee", "no coffee": it was planned with one. */
const without = (s: string, k?: Known): Piece | null => {
  const m = /^(?:no|without|ohne|kein(?:en?)?)\s+(?:an?\s+)?(.+)$/i.exec(s),
    x = m && k?.thing?.(m[1])
  return x ? { set: { counts: { [x.id]: 0 } }, field: 'counts' } : null
}
const KEYS: Record<string, string> = {
  buch: 'book',
  本: 'book',
  書籍: 'book',
  本の名前: 'book',
  projekt: 'project',
  プロジェクト: 'project',
  gericht: 'dish',
  料理: 'dish',
  メニュー: 'dish',
  thema: 'topic',
  テーマ: 'topic',
  sprache: 'language',
  言語: 'language',
  spiel: 'game',
  ゲーム: 'game',
  strecke: 'distance',
  距離: 'distance',
}
const UNITS =
  /^(?:cards?|pages?|words?|km|miles?|problems?|exercises?|lines?|e-?mails?|push-?ups?|questions?|chapters?|items?|laps?|steps|karten?|seiten?|wörter|aufgaben|kapitel|fragen|枚|ページ|頁|単語|語|問|章|通|回|km)$/i
const OPEN =
  /^(?:open(?:[- ]ended)?|(?:no|unknown|any) (?:fixed |set )?(?:time|length|end)|(?:takes )?(?:however|as) long(?: as)?(?: it (?:takes|needs))?|takes what it takes|offen(?:es ende)?|ohne (?:feste )?(?:zeit|dauer|länge)|so lange (?:es|wie es) dauert|dauer (?:offen|unklar)|未定|時間未定|長さ未定|時間不明|オープン|かかるだけ|終わるまで)$/i
const FILL =
  /^(?:(?:just )?fill(?:s|ing)?(?: in)?(?: up)?(?: the)?(?: (?:gaps?|rest|time|space))?|(?:the )?rest of the (?:day|evening|time)|whatever(?:['’]s| is) left|until (?:bed(?:time)?|the next (?:thing|task))|füllt (?:die |den )?(?:lücke|rest)|lückenfüller|bis (?:zum schlafen|zur bettzeit)|(?:空き時間|隙間|すき間|すきま)(?:を埋める|に)?|余った時間|残り(?:の時間)?|寝るまで)$/i
const SIZE: Record<string, PlanItem['size']> = {
  big: 'big',
  large: 'big',
  groß: 'big',
  大: 'big',
  medium: 'medium',
  mittel: 'medium',
  中: 'medium',
  small: 'small',
  klein: 'small',
  小: 'small',
}
/** How much it matters: its colour in doneby. */
const PRIORITY: [NonNullable<PlanItem['priority']>, RegExp][] = [
  [
    'anchor',
    /^(?:(?:the |my )?(?:main|most important|number one|top|big(?:gest)?) (?:one|thing|task|priority|goal)(?: (?:today|of the day))?|(?:the )?one thing|gold|top priority|hauptsache|das wichtigste(?: heute)?|wichtigste aufgabe|一番大事(?:なこと)?|最重要|メイン)$/i,
  ],
  [
    'keystone',
    /^(?:bigger|größer|大きめ|(?:very )?important|high(?: priority)?|(?:sehr )?wichtig|重要|大事)$/i,
  ],
  [
    'steady',
    /^(?:blue|must(?:[- ]?do)?|has to be done|normal(?: priority)?|pflicht|muss(?: sein)?|必須|必ず)$/i,
  ],
  [
    'routine',
    /^(?:every ?day(?: (?:thing|stuff))?|small stuff|low(?: priority)?|alltäglich|日常|いつもの)$/i,
  ],
]
/** Nobody misses it when it is left, whatever its colour. */
const OPTIONAL =
  /^(?:optional|free time|if (?:there(?:['’]s| is)|i have) time(?: left)?|nice to have|freiwillig|freizeit|wenn zeit (?:ist|bleibt)|任意|自由時間|余裕があれば|時間があれば)$/i
/** Said loosely: "around 19:00", "19:00ish", "19時ごろ". */
const LOOSE = (s: string) =>
  APPROX.test(s.trim()) || /(?:頃|ごろ|くらい|ぐらい|ish)(?:から|まで|に)?$/i.test(s.trim())
/** "during Walk", "while cooking", "散歩中", "beim Kochen": what the task goes on alongside. */
const DURING =
  /^(?:(?:done )?(?:during|while(?: (?:on|doing|i(?:['’]m)?(?: am)?))?|alongside|at the same time as|as part of|währenddessen bei|während|beim|neben)\s+(?:the |my |der |des |dem |den )?)(.+)$/i
const DURING_JP = /^(.+?)(?:の(?:間|あいだ|最中|途中)(?:に)?|(?:し)?ながら|と同時に|中に?)$/
/** The part of the day a thing was finished in. */
const PARTS: [DayPart, RegExp][] = [
  [
    'morning',
    /^(?:(?:early |late(?:r)? |earlier )?(?:this |in the |the |on the )?morning|before (?:noon|lunch)|(?:heute |am |früh am )?(?:morgens?|früh|vormittags?)|(?:今日の?)?(?:今朝|朝|午前(?:中)?))$/i,
  ],
  [
    'midday',
    /^(?:(?:around |about |at )?(?:lunch(?:time| time)?|midday|noon)|(?:heute |am |gegen )?mittags?|(?:今日の?)?(?:お?昼(?:頃|ごろ)?))$/i,
  ],
  [
    'afternoon',
    /^(?:(?:early |late(?:r)? |earlier )?(?:this |in the |the )?afternoon|(?:heute |am )?nachmittags?|(?:今日の?)?(?:午後|夕方))$/i,
  ],
  [
    'evening',
    /^(?:(?:early |late(?:r)? |earlier )?(?:this |in the |the )?evening|(?:heute |am )?abends?|(?:今日の?)?(?:今晩|夜|晩))$/i,
  ],
  [
    'night',
    /^(?:(?:late |earlier )?(?:tonight|at night|in the night)|(?:heute |in der )?nachts?|(?:今日の?)?(?:深夜|今夜))$/i,
  ],
]
const partOf = (s: string) => PARTS.find(([, re]) => re.test(s.trim()))?.[0]
/** Done, and no more is known than that. */
const SOMETIME =
  /^(?:earlier(?: (?:today|on))?|before(?: now)?|already|today|just now|a while ago|vorhin|schon|bereits|heute|さっき|先ほど|すでに|もう)$/i

const X = '(?:x|×|\\*|mal|sets? of|rounds? of|sätze? (?:à|zu|von)|runden? (?:à|zu|von))'

function piece(raw: string, done: boolean): Piece | null {
  const s = raw.trim().replace(/[.。]$/, ''),
    low = s.toLowerCase()
  if (!s) return { set: {} }
  if (OPEN.test(s)) return { set: { kind: 'open' }, field: 'kind' }
  if (FILL.test(s)) return { set: { kind: 'fill' }, field: 'kind' }
  const matters = PRIORITY.find(([, re]) => re.test(s))
  if (matters) return { set: { priority: matters[0] }, field: 'priority' }
  if (OPTIONAL.test(s)) return { set: { optional: true }, field: 'priority' }
  if (SIZE[low]) return { set: { size: SIZE[low] }, field: 'size' }
  if (/^(?:fixed(?: length| time)?|feste? (?:länge|zeit)|固定)$/i.test(s))
    return { set: { kind: 'clock' }, field: 'kind' }
  const made = madeIn(s)
  if (made) return { set: made, field: 'made' }
  let m: RegExpExecArray | null
  const rough = roughClock(s)
  // the person said about when: that is where it belongs
  if (rough)
    return done ? { set: { start: rough }, field: 'start' } : { set: { around: rough }, field: 'around' }
  // done, and when
  m =
    /^(?:already )?(?:finished|done|completed|ended|over|fertig|erledigt|beendet|終了|完了|終わった|済み?)\s*(?:at|by|um|gegen|:|：)?\s*(.*)$/i.exec(
      s,
    )
  if (m) {
    if (!m[1]) return { set: { status: 'done' }, field: 'status' }
    const t = cardClock(m[1])
    if (t) return { set: { status: 'done', doneAt: t }, field: 'doneAt' }
    if (SOMETIME.test(m[1])) return { set: { status: 'done' }, field: 'status' }
    const part = partOf(m[1])
    if (part) return { set: { status: 'done', doneAbout: part }, field: 'doneAt' }
  }
  m = /^(.+?)\s*(?:に)?(?:終了|完了|終わった)$/.exec(s)
  if (m && cardClock(m[1])) return { set: { status: 'done', doneAt: cardClock(m[1])! }, field: 'doneAt' }
  if (m && partOf(m[1].replace(/に$/, '')))
    return { set: { status: 'done', doneAbout: partOf(m[1].replace(/に$/, '')) }, field: 'doneAt' }
  if (done && partOf(s)) return { set: { doneAbout: partOf(s) }, field: 'doneAt' }
  m = DURING.exec(s) || DURING_JP.exec(s)
  if (m)
    return { set: { during: m[1].trim().replace(/^["“„«「『'](.*)["”“»」』']$/, '$1') }, field: 'during' }
  // what nobody knows is simply not there
  if (
    /^(?:\?+\s*(?:min(?:utes?)?|h(?:ours?)?)?|(?:how long|length|time|start|end|since when|until when)\s*(?::\s*)?\?+|(?:length|time) (?:unknown|not known)|don['’]?t know how long)$/i.test(
      s,
    )
  )
    return { set: {} }
  if (done) {
    // it ended just now, or it began when something else ended
    if (
      /^(?:(?:up )?(?:until|till|til|to)|finished|ended|bis)\s+(?:just |right )?(?:now|jetzt)$/i.test(s) ||
      s === '今まで'
    )
      return { set: { doneAt: 'now' }, field: 'doneAt' }
    if (
      /^(?:since|from|after|right after)\s+(?:i\s+)?(?:woke(?: up)?|waking(?: up)?|got up|getting up|wake[- ]?up)$/i.test(
        s,
      )
    )
      return { set: { since: 'wake' }, field: 'start' }
    m =
      /^(?:ever since|since|(?:right|straight|directly) after|seit|direkt nach)\s+(?:the |my |der |dem )?(.+)$/i.exec(
        s,
      )
    if (m) {
      const [who, ...more] = m[1].split(/\s*,\s*|\s+(?=(?:until|till|to)\s)/),
        at = surelyClock(who),
        then = more.length ? piece(more.join(' '), true) : null
      return {
        set: {
          ...(at ? { start: at } : { since: /^(?:then|that|it|dann|dem)$/i.test(who) ? 'previous' : who }),
          ...(then?.set.doneAt ? { doneAt: then.set.doneAt } : {}),
        },
        field: 'start',
      }
    }
    m = /^(?:until|till|til|up to|bis)\s+(.+)$/i.exec(s)
    if (m && surelyClock(m[1])) return { set: { doneAt: surelyClock(m[1])! }, field: 'doneAt' }
    m = /^(?:began|started|begun)\s*(?:at|around|about)?\s+(.+)$/i.exec(s)
    if (m && surelyClock(m[1])) return { set: { start: surelyClock(m[1])! }, field: 'start' }
    m = /^(?:from |since )?(.+?)\s*(?:-|–|—|to|until|till)\s*(?:just |right )?now$/i.exec(s)
    if (m && cardClock(m[1])) return { set: { start: cardClock(m[1])!, doneAt: 'now' }, field: 'start' }
  }
  // until about 14:00
  m =
    /^(?:(?:goes |lasts |runs )?(?:until|till|til|up to|bis)|(?:ends?|finish(?:es)?|over)(?: at| by)?)\s+(.+)$/i.exec(
      s,
    ) || /^(.+?)まで$/.exec(s)
  if (m && !done && surelyClock(m[1].replace(/^(?:zu |gegen )/, '')))
    return { set: { until: surelyClock(m[1].replace(/^(?:zu |gegen )/, ''))! }, field: 'until' }
  if (/^(?:skipped|dropped|cancell?ed|not today|übersprungen|ausgefallen|スキップ|中止)$/i.test(s))
    return { set: { status: 'dropped' } }
  // sets: 2 x 25 min, 2 sets of 25, 25 min x 2, 25分×2, 3 sets
  m = new RegExp('^(\\d{1,2}|one|two|three|four|five|zwei|drei|vier)\\s*' + X + '\\s*(.+)$', 'i').exec(s)
  if (m) {
    const each = cardMinutes(m[2]) ?? (/^\d+$/.test(m[2]) ? +m[2] : null)
    if (each) return { set: { reps: +m[1] || NUM[m[1].toLowerCase()], minutes: each }, field: 'minutes' }
  }
  m = /^(.+?)\s*(?:x|×|\*|を|の)\s*(\d{1,2})\s*(?:sets?|rounds?|times|mal|セット|回|本)?$/i.exec(s)
  if (m && cardMinutes(m[1])) return { set: { reps: +m[2], minutes: cardMinutes(m[1])! }, field: 'minutes' }
  m = /^(\d{1,2})\s*(?:sets?|rounds?|sätze?|runden?|セット|ラウンド)(?:\s*(?:done|fertig|完了))?$/i.exec(s)
  if (m) return { set: /done|fertig|完了/i.test(s) ? { setsDone: +m[1] } : { reps: +m[1] }, field: 'reps' }
  // how far: 1 of 2 done, 12/50 cards
  m = /^(\d+)\s*(?:\/|of|von)\s*(\d+)\s*(.*)$/i.exec(s)
  if (m) {
    const unit = m[3].replace(/\s*(?:done|fertig|完了)$/i, '')
    if (UNITS.test(unit)) return { set: { type: 'counter', count: +m[1], goal: +m[2], unit }, field: 'goal' }
    if (/^(?:(?:sets?|rounds?|sätzen?|runden?|セット)?\s*(?:done|fertig|完了)?)$/i.test(m[3]) && +m[2] <= 20)
      return { set: { reps: +m[2], setsDone: +m[1] }, field: 'reps' }
  }
  m = /^(\d+)\s*(\S+)$/.exec(s)
  if (m && UNITS.test(m[2])) return { set: { type: 'counter', goal: +m[1], unit: m[2] }, field: 'goal' }
  // breaks: rest 5 min (between sets), break 10 min before
  m =
    /^(?:rest|breaks?|pausen?|休憩)\s*(?:of|von|:|：)?\s*(.+?)\s*(before(?:hand)?|first|davor|vorher|between sets|dazwischen)?$/i.exec(
      s,
    ) ||
    /^(.+?)\s*(?:rest|breaks?|pausen?|休憩)\s*(before(?:hand)?|first|davor|vorher|between sets|dazwischen)?$/i.exec(
      s,
    )
  if (m && cardMinutes(m[1]) !== null)
    return /before|first|davor|vorher/i.test(m[2] || '')
      ? { set: { breakBefore: cardMinutes(m[1])! }, field: 'breakBefore' }
      : { set: { rest: cardMinutes(m[1])! }, field: 'rest' }
  // clock times: at 14:00, 14:00-15:00, from 2 to 3pm
  const range = /^(?:from |von |ab )?(.+?)\s*(?:-|–|—|~|to|until|till|bis|から)\s*(.+)$/i.exec(s)
  if (range) {
    let a = cardClock(range[1]),
      b = surelyClock(range[2])
    if (a && b) {
      // "2 to 3pm": both are in the afternoon
      if (
        /p\.?m/i.test(range[2]) &&
        !/[ap]\.?m/i.test(range[1]) &&
        +a.split(':')[0] < 12 &&
        +a.split(':')[0] + 12 <= +b.split(':')[0]
      )
        a = +a.split(':')[0] + 12 + ':' + a.split(':')[1]
      const mins = (t: string) => +t.split(':')[0] * 60 + +t.split(':')[1],
        len = (mins(b) - mins(a) + 1440) % 1440
      return done
        ? { set: { start: a, doneAt: b }, field: 'doneAt' }
        : {
            set: {
              [LOOSE(range[1]) ? 'around' : 'start']: a,
              ...(len > 0 && len <= 600 ? { minutes: len } : {}),
            },
            field: LOOSE(range[1]) ? 'around' : 'start',
          }
    }
  }
  m =
    /^(?:(?:fixed |starts? |starting |begins? )?(?:at|from|@)|start(?:s|ing)?|begins?|um(?=\s)|ab(?=\s)|beginnt? um|開始)\s*:?\s*(.+)$/i.exec(
      s,
    )
  const at = m ? cardClock(m[1]) : surelyClock(s)
  if (at) {
    if (done && !m) return { set: { doneAt: at }, field: 'doneAt' }
    const soft = !done && LOOSE(m ? m[1] : s)
    return soft ? { set: { around: at }, field: 'around' } : { set: { start: at }, field: 'start' }
  }
  const min = cardMinutes(s)
  if (min !== null && min >= 1) return { set: { minutes: min }, field: 'minutes' }
  // "usually 25 min", "max 45 min", "length: 45 min"
  m =
    /^(?:usually|normally|max\.?|up to|for|length|duration|time|start|dauer|länge|zeit|normalerweise|meist|für|普段|いつも|所要時間|時間)\s*(?::|：)?\s*(.+)$/i.exec(
      s,
    )
  if (m && m[1] !== s) {
    const p = piece(m[1], done)
    if (p?.field === 'minutes' || p?.field === 'start') return p
  }
  if (isWebLink(s)) return { set: { link: s } }
  // details: book: Example Book
  m = /^([^:：]{1,30})\s*[:：]\s*(\S.*)$/.exec(s)
  if (m && !/^https?$|\d$/i.test(m[1])) {
    const k = m[1].trim().toLowerCase(),
      v = m[2].trim().replace(/^["“„«「『'](.*)["”“»」』']$/, '$1')
    if (/^(?:steps?|checklist|schritte?|手順|ステップ)$/.test(k))
      return {
        set: {
          checks: v
            .split(/\s*[,;、，]\s*/)
            .filter(Boolean)
            .map((text): Check => ({ text })),
        },
      }
    if (/^(?:notes?|notiz|hinweis|メモ|備考)$/.test(k)) return { set: { description: v } }
    if (/^(?:tag|label)$/.test(k)) return { set: { tag: v }, field: 'tag' }
    if (/^(?:link|url)$/.test(k) && isWebLink(v)) return { set: { link: v } }
    if (/^(?:icon|emoji)$/.test(k)) return { set: { icon: v } }
    const key = (KEYS[k] || k).replace(/["<>]/g, '')
    // a title that was cut off: "The Lantern Keeper's…"
    return { set: { values: { [key]: v.replace(/\s*(?:\.{2,}|…)$/, '') || v } }, field: key }
  }
  return null
}

// ---- lines ----
const GUESS =
  /\s*[([（]?\s*(?:\bmy guess\b|\bguess(?:ed)?\b|\bestimated?\b|\best\.|\bgeschätzt\b|\bschätzung\b|\bvermutet\b|推測|推定|仮)\s*[)\]）]?\s*/gi
/** "(unconfirmed)" after a title. Always in brackets, so a task may be called "Call about the unconfirmed order". */
const UNSURE_MARK =
  /\s*[([（]\s*(?:unconfirmed|not confirmed|to be confirmed|unbestätigt|nicht bestätigt|未確認|要確認)\s*[)\]）]\s*/gi
const DONE = /^(?:✓|✔️?|☑️?|✅|\[x\]|\(x\)|√|済)\s*/iu,
  TODO = /^(?:☐|□|◻️?|⬜️?|○|◯|\[\s?\]|\(\s\))\s*/u,
  GONE = /^(?:✗|✘|❌|✖️?|\[-\])\s*/u,
  BULLET = /^(?:[-–—−](?!\d)|[*•●▪▫◦‣▸►・･·➤→>]|\d{1,2}[.)](?=\s))\s*/u
const EMOJI =
  /^(\p{Extended_Pictographic}(?:\ufe0f|\u200d\p{Extended_Pictographic}|[\u{1f3fb}-\u{1f3ff}])*)\s*/u

const clean = (s: string) =>
  s
    .replace(/½/g, '.5')
    .normalize('NFKC')
    .replace(/[\u200b\u2060\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/\*\*|__|`/g, '')
    .replace(/[ \t]+$/, '')
/** The pieces of a line. A comma only splits where what follows is something the card can say. */
const split = (s: string) =>
  s
    // "16:30 - 17:15" is one piece
    .replace(
      /(\d[:.]\d{2}(?:\s?[ap]\.?m\.?)?|\d\s?[ap]m)\s+[–—-]\s+(?=\d{1,2}(?:[:.]\d{2}|\s?[ap]m))/gi,
      '$1-',
    )
    .split(/\s*[·•|‧∙⋅]\s*|\s+・\s+|\s*・\s*(?=[\d~約]|open|offen)|\s+[–—-]{1,2}\s+/u)
    .map(x => x.trim())
    .filter(Boolean)

/** The activities that ship with the app, by the words people use. */
const ACTIVITIES: [string, RegExp][] = [
  ['brk', /^(?:breakfast|frühstück(?:en)?|朝食|朝ご(?:はん|飯))$/i],
  ['shower', /^(?:(?:take a |have a )?shower|duschen?|シャワー)$/i],
  ['med', /^(?:meditat(?:ion|e)|meditieren|瞑想)$/i],
  ['walk', /^(?:(?:go for a |take a )?walk|spaziergang|spazieren(?: gehen)?|散歩|ウォーキング)$/i],
  ['read', /^(?:read(?:ing)?|lesen|読書)$/i],
  ['lunch', /^(?:lunch|mittagessen|昼食|昼ご(?:はん|飯)|ランチ)$/i],
  ['dinner', /^(?:dinner|supper|abendessen|夕食|夕飯|晩ご(?:はん|飯)|夜ご(?:はん|飯))$/i],
  [
    'meal',
    /^(?:(?:have |get )?(?:something to )?eat(?:ing)?|(?:have |get )?(?:some )?food|meal|essen|食事|ご飯(?:を食べる)?)$/i,
  ],
  ['cooking', /^(?:cook(?:ing)?(?: dinner| lunch)?|kochen|料理|自炊)$/i],
  ['run', /^(?:run(?:ning)?|go for a run|laufen|joggen|ランニング|ジョギング)$/i],
  ['gym', /^(?:gym|(?:go to the )gym|fitness(?:studio)?|ジム|筋トレ)$/i],
  ['games', /^(?:gam(?:ing|es?)|video ?games|play(?:ing)? (?:video ?)?games|zocken|spielen|ゲーム)$/i],
  ['coffee', /^(?:coffee|kaffee|コーヒー)$/i],
]
export const activityFor = (name: string) => ACTIVITIES.find(([, re]) => re.test(name.trim()))?.[0]

const merge = (it: PlanItem, p: Partial<PlanItem>) => {
  const { values, checks, with: who, counts, ...rest } = p
  Object.assign(it, rest)
  if (who) it.with = [...new Set([...(it.with || []), ...who])]
  if (counts) it.counts = { ...it.counts, ...counts }
  if (values) it.values = { ...it.values, ...values }
  if (checks) it.checks = [...(it.checks || []), ...checks]
}

/** Nothing said what it is or how long it takes: what a new task gets. */
export function settleNew(it: PlanItem, known?: CardOpts['known']): PlanItem {
  const name = it.name || '',
    mod = it.module || known?.(name) ? undefined : activityFor(name)
  if (mod) it.module = mod
  // nothing said how long: a task the app doesn't know takes what it takes
  else if (!it.kind && it.status !== 'done' && !it.goal && !known?.(name))
    it.kind = it.minutes || it.reps ? 'clock' : 'open'
  // "Breakfast 20m" is 20 minutes, also when breakfast normally takes as long as it takes. No kind is a plain countdown:
  // 'clock' would put focus rounds and their breaks into a meal
  if (
    it.kind === undefined &&
    it.minutes &&
    !(it.reps || it.until || it.goal || it.status === 'done' || it.guessed?.includes('minutes'))
  )
    it.kind = null
  if (it.kind === 'fill' && !mod && !it.minutes) it.minutes = 30
  return it
}

/** `bare`: a line of a change card, which says only what is different. */
function task(
  line: string,
  status?: PlanItem['status'],
  known?: CardOpts['known'],
  bare = false,
  cardNotes?: Note[],
  words?: Known,
): PlanItem {
  const it: PlanItem = {},
    guessed: string[] = [],
    odd: string[] = [],
    badTimes: string[] = [],
    zeroLens: string[] = []
  if (status && status !== 'todo') it.status = status
  const done = status === 'done'
  /** who, where and a coffee first: "with: Sam" is no detail called "with" */
  const read1 = (s: string): Piece | null => {
    const d = readDetail(s, words)
    return d ? fromSaid(d) : without(s, words) || piece(s, done)
  }
  const inside: string[] = []
  const icon = EMOJI.exec(line)
  if (icon) {
    it.icon = icon[1]
    line = line.slice(icon[0].length)
  }
  let parts = split(line)
  // Reject negative or impossible leading clock tokens ("-5:00 Negative", "12:75 Bad mins") instead of dropping or misreading them.
  const rawLead = /^([-–—−]\d{1,2}[:.]\d{2}|\d{1,2}[:.]\d{2})\s*:?\s+(.+)$/.exec(parts[0] || '')
  if (rawLead && (/^[-–—−]/.test(rawLead[1]) || !cardClock(rawLead[1]))) {
    badTimes.push(rawLead[1])
    parts = [rawLead[2], ...parts.slice(1)]
  }
  // "14:00 Dentist", "14:00-15:00 · Dentist": the time came first
  const lead =
    /^((?:\d{1,2}(?:[:.]\d{2})?\s?[ap]\.?m\b\.?|\d{1,2}[:.]\d{2}|\d{1,2}時(?:\d{1,2}分|半)?)(?:\s*[-–—]\s*(?:\d{1,2}(?:[:.]\d{2})?\s?[ap]\.?m\b\.?|\d{1,2}[:.]\d{2}))?)\s*:?\s+(?![ap]\.?m\b)(.+)$/i.exec(
      parts[0] || '',
    )
  if (lead) parts = [lead[2], ...parts.slice(1), lead[1]]
  else if (parts.length > 1 && piece(parts[0], done)?.field === 'start')
    parts = [parts[1], ...parts.slice(2), parts[0]]

  let name = parts[0] || ''
  const rest = parts.slice(1)
  const guessIn = (s: string) => {
    GUESS.lastIndex = 0
    return GUESS.test(s)
  }
  const unsureIn = (s: string) => {
    UNSURE_MARK.lastIndex = 0
    return UNSURE_MARK.test(s)
  }
  // what follows the name without a dot: "Reading (25 min)", "Reading, 25 min", "Dentist at 14:00", "Reading 2x25 min"
  if (unsureIn(name)) {
    name = name.replace(UNSURE_MARK, ' ').trim()
    guessed.push(UNSURE)
  }
  if (guessIn(name)) {
    name = name.replace(GUESS, ' ').trim()
    guessed.push('')
  }
  for (let k = 0; k < 4; k++) {
    const p = /^(.+?)\s*\(([^()]+)\)$/.exec(name)
    if (p && piece(p[2], done)) {
      name = p[1]
      rest.unshift(p[2])
      continue
    }
    const c = /^(.+?)\s*[,;、，:]\s*([^,;、，:]+(?::\d{2})?(?:\s*[ap]m)?)$/i.exec(name)
    if (c && read1(c[2])?.field && !/^\d+$/.test(c[1])) {
      name = c[1]
      rest.unshift(c[2])
      continue
    }
    const words = name.split(' ')
    let hit = false
    for (let n = Math.min(5, words.length - 1); n > 0 && !hit; n--) {
      const tail = words.slice(-n).join(' ').replace(/^for /i, ''),
        q = /\d/.test(tail) ? piece(tail, done) : null
      if (q && ['start', 'around', 'until', 'minutes', 'doneAt', 'reps'].includes(q.field || '')) {
        name = words.slice(0, -n).join(' ')
        rest.unshift(tail)
        hit = true
      } else if (n === 1 && cardMinutes(tail) === 0) {
        name = words.slice(0, -n).join(' ')
        zeroLens.push(tail)
        hit = true
      } else if (n === 1 && /^[-–—−]\d{1,2}[:.]\d{2}$/.test(tail)) {
        name = words.slice(0, -n).join(' ')
        badTimes.push(tail)
        hit = true
      }
    }
    if (!hit) break
  }
  // "Dinner with Sam" is Dinner. On a change card the name only says which task is meant
  if (!bare) {
    const { name: short, ...said } = splitName(name, words)
    if (short !== name && short) {
      name = short
      merge(it, fromSaid(said).set)
      inside.push(...(said.inside || []))
    }
  }
  it.name = name
    .replace(/^["“„«「『](.*)["”“»」』]$/, '$1')
    .replace(/[\s:,;-]+$/, '')
    .slice(0, 200)

  for (const raw of rest) {
    const asked = /\d.*\?$/.test(raw),
      guess = asked || guessIn(raw),
      unsure = unsureIn(raw),
      s = raw
        .replace(UNSURE_MARK, ' ')
        .replace(GUESS, ' ')
        .replace(asked ? /\?$/ : /$^/, '')
        .trim()
    if (!s) {
      if (guess) guessed.push('')
      if (unsure) guessed.push(UNSURE)
      continue
    }
    const says = emptyWords(s)
    if (says) {
      // dinner later is dinner in the evening; for anything else the order says it
      if (says === 'later' && activityFor(it.name) === 'dinner' && !rest.some(x => /\d/.test(x))) {
        it.around = '19:00'
        guessed.push('around')
      }
      continue
    }
    if (!bare) {
      const brk = breakAfter(s),
        to = changePiece(s)
      if (brk && !brk.who) {
        leans.set(it, { ...leans.get(it), rest: brk.min })
        continue
      }
      if (((to?.after && to.after !== '*') || (to?.before && to.before !== '*')) && !piece(s, done)) {
        leans.set(it, { ...leans.get(it), to: to as { after?: string; before?: string } })
        continue
      }
    }
    const read = (x: string): boolean => {
      const p = read1(x)
      if (!p) return false
      merge(it, p.set)
      if (p.inside) inside.push(...p.inside)
      if (guess && p.field) guessed.push(p.field)
      if (unsure) guessed.push(unsureOf(p))
      return true
    }
    if (read(s)) continue
    // "45 min (max)", "open (usually 25 min)", "25 min, book: Example"
    const paren = /^(.+?)\s*\(([^()]+)\)$/.exec(s)
    if (paren && read1(paren[1])) {
      read(paren[1])
      if (!read(paren[2])) odd.push(paren[2])
      continue
    }
    const list = s.split(/\s*[,;、，]\s*/)
    if (list.length > 1 && read1(list[0])) {
      for (const x of list) if (!read(x)) odd.push(x)
      continue
    }
    // "coffee with Sam"
    const both = /^(.+?)\s+((?:with|mit)\s+.+)$/i.exec(s)
    if (both && read1(both[1]) && read1(both[2])) {
      read(both[1])
      read(both[2])
      continue
    }
    const badClock = /^(?:(?:at|from|@)\s*)?([-–—−]\d{1,2}[:.]\d{2}|\d{1,2}[:.]\d{2})$/i.exec(s)
    if (badClock) {
      badTimes.push(badClock[1])
      continue
    }
    if (cardMinutes(s) === 0) {
      zeroLens.push(s)
      continue
    }
    odd.push(s)
  }
  if ((it.doneAt || it.doneAbout) && it.status === undefined) it.status = 'done'
  if (it.doneAt) delete it.doneAbout
  if (it.until) {
    // with a start or a length the end is known already
    const mins = (t: string) => +t.split(':')[0] * 60 + +t.split(':')[1],
      from = it.start || it.around
    if (from && !it.minutes)
      it.minutes = Math.min(600, (mins(it.until) - mins(from) + 1440) % 1440) || undefined
    if (it.kind === 'open') delete it.minutes
    else if (it.minutes && !it.reps && it.kind !== 'fill') {
      if (!from) {
        const at = (mins(it.until) - it.minutes + 1440) % 1440
        it.around = String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0')
      }
      delete it.until
    }
  }
  if (it.reps && it.kind) delete it.kind
  // everyday is a size: it counts like any other
  if (it.priority === 'routine') it.optional ??= false
  if (badTimes.length || zeroLens.length) {
    guessed.push(UNREAD)
    const label = it.name || 'Task'
    for (const raw of badTimes)
      cardNotes?.push({ kind: 'warn', text: NOTES.badTime, vars: { task: label, raw } })
    for (const raw of zeroLens)
      cardNotes?.push({ kind: 'warn', text: NOTES.zeroLen, vars: { task: label, raw } })
  }
  if (it.start && +it.start.split(':')[0] >= 24) {
    cardNotes?.push({ kind: 'fix', text: NOTES.nextDay, vars: { task: it.name || 'Task', t: it.start } })
  }
  if (odd.length) {
    // kept as a note, so nothing the person said is lost
    it.description = [it.description, ...odd].filter(Boolean).join(' · ')
    guessed.push(UNREAD)
  }
  if (!bare) settleNew(it, known)
  if (inside.length) meanwhile.set(it, [...new Set(inside)])
  if (guessed.length) it.guessed = [...new Set(guessed)]
  return it
}

const BLOCK_WORD =
  /^(?:must[- ]?dos?|to[- ]?dos?|have to|priorit(?:y|ies)|work|office|job|school|class(?:es)?|uni|free ?time|free|fun|leisure|chill|morning|afternoon|evening|night|errands|chores|muss(?:[- ]?do)?|pflicht(?:en)?|aufgaben|arbeit|schule|freizeit|freie zeit|vormittag|nachmittag|abend|やること|必須|必ずやること|仕事|学校|自由時間|空き時間|午前|午後|夜|朝)(?:\s*block)?$/i
const byOf = (s: string) => {
  const m =
    /^(?:(?:all )?(?:done|finished|ready|over)\s+(?:by|before|at)|by|until|till|before|ends?(?: at)?|(?:fertig |erledigt )?(?:bis|vor)|goal:?|ziel:?)\s*:?\s*(.+)$/i.exec(
      s,
    ) || /^(.+?)\s*(?:まで(?:に)?(?:終わらせる|完了)?|迄)$/.exec(s)
  const t = m && cardClock(m[1])
  if (t) return t
  const r = /^(.+?)\s*(?:-|–|—|to|bis|から)\s*(.+)$/.exec(s)
  return r && cardClock(r[1]) ? surelyClock(r[2]) : null
}

interface Meta {
  wake?: string
  bed?: string
  start?: string
  gap?: number
  guess?: boolean
  key?: string
}
function meta(raw: string): Meta | null {
  GUESS.lastIndex = 0
  const guess = GUESS.test(raw),
    s = raw.replace(GUESS, ' ').trim()
  const one = (re: RegExp) => {
    const m = re.exec(s)
    return m ? cardClock(m[1]) : null
  }
  const wake = one(
    /^(?:(?:i )?(?:got |get |getting )?up|wake(?:[- ]?up)?|woke(?: up)?|awake|auf(?:gestanden|stehen)?|wach|起床|起きた)\s*(?:since|at|um|seit|:)?\s*(.+)$/i,
  )
  if (wake) return { wake, guess, key: 'wake' }
  const bed = one(
    /^(?:(?:in |go to |to )?bed(?:[- ]?time)?|sleep|(?:ins )?bett(?:zeit)?|schlafen(?: gehen)?|就寝|寝る(?:時間)?)\s*(?:at|by|um|gegen|:)?\s*(.+)$/i,
  )
  if (bed) return { bed, guess, key: 'bed' }
  const start = one(/^(?:starts?|starting|begin|los|beginn|開始)\s*(?:at|um|ab|:)?\s*(.+)$/i)
  if (start) return { start, guess, key: 'start' }
  if (/^(?:no|without(?: any)?|keine|ohne) (?:breaks?|gaps?|pausen?)$|^休憩なし$/i.test(s))
    return { gap: 0, guess, key: 'gap' }
  const m = /^(?:breaks?|gaps?|pausen?|休憩)\s*(?:between tasks|dazwischen)?\s*(?:of|von|:)?\s*(.+)$/i.exec(
      s,
    ),
    gap = m && (/^(?:none|no|keine|なし|0)$/i.test(m[1]) ? 0 : cardMinutes(m[1]))
  return gap === null || gap === undefined ? null : { gap, guess, key: 'gap' }
}

/** "State: Ill · from 14:00": what a stretch of the day is like (core/states.ts). Null when the line is no state. */
function stateLine(s: string): PlanState | null {
  const m = /^(?:states?|zustand|状態)\s*[:：]\s*(\S.*)$/i.exec(s)
  if (!m) return null
  const [first, ...rest] = split(m[1].replace(GUESS, ' ').trim()),
    icon = EMOJI.exec(first || '')
  let name = (icon ? first.slice(icon[0].length) : first || '').trim()
  const st: PlanState = { name }
  // "Ill from 14:00", "Drinking, all day" without the dot
  const tail = /^(.+?)[\s,(]+((?:from|since|until|till|at|around|all day|ab|seit|bis)\b.*?)\)?$/i.exec(name)
  if (tail && timesOf(tail[2])) {
    name = tail[1]
    rest.unshift(tail[2])
  }
  for (const p of rest) {
    if (/^(?:(?:the )?must[- ]?dos? (?:(?:done|finished) )?before(?: (?:that|it))?|before that)$/i.test(p))
      st.before = true
    else if (/^(?:over|gone|off|no longer|not any ?more|removed)$/i.test(p)) st.change = 'removed'
    else Object.assign(st, timesOf(p))
  }
  st.name = name.replace(/[\s:,;-]+$/, '').slice(0, 40)
  if (icon) st.icon = icon[1]
  if (!st.start) delete st.before
  return st.name ? st : null
}
/** "from 14:00 to 18:00", "since 14:00", "until 12:00"; {} for the whole day, null when it says no time. */
function timesOf(p: string): Pick<PlanState, 'start' | 'end'> | null {
  if (/^(?:all|the whole|whole) day$|^ganztägig$|^一日中$/i.test(p)) return {}
  const range = /^(?:from |since |von |ab )?(.+?)\s*(?:-|–|—|~|to|until|till|bis|から)\s*(.+)$/i.exec(p),
    a = range && cardClock(range[1]),
    b = range && surelyClock(range[2])
  if (a && b) return { start: a, end: b }
  const until = /^(?:until|till|bis)\s+(.+)$/i.exec(p),
    to = until && cardClock(until[1])
  if (to) return { start: '00:00', end: to }
  const from = /^(?:from|since|starts?(?: at)?|at|ab|seit|um)\s+(.+)$/i.exec(p),
    at = from ? cardClock(from[1]) : surelyClock(p)
  return at ? { start: at } : null
}

const HEAD = /^\W*done\s*\/?\s*by[\s-]*(?:plan|day|tagesplan|プラン|の?予定|計画)?\b/i
const shift = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number),
    t = new Date(y, m - 1, d + n)
  return (
    t.getFullYear() +
    '-' +
    String(t.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(t.getDate()).padStart(2, '0')
  )
}
const MONTHS = 'jan|feb|mar mär|apr|may mai|jun|jul|aug|sep|oct okt|nov|dec dez'.split('|')
function dateIn(s: string, today?: string): string | undefined {
  const iso = /\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.exec(s) || null
  if (iso) return cleanDate(iso[0]) ?? undefined
  const jp = /(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/.exec(s)
  if (jp) return cleanDate(jp[1] + '-' + jp[2] + '-' + jp[3]) ?? undefined
  const de = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(s)
  if (de) return cleanDate(de[3] + '-' + de[2] + '-' + de[1]) ?? undefined
  const named =
    /\b(\d{1,2})(?:\.|st|nd|rd|th)?\s+(?:of\s+)?(\p{L}{3})\p{L}*\.?,?\s+(\d{4})\b/iu.exec(s) ||
    /\b(\p{L}{3})\p{L}*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/iu.exec(s)
  if (named) {
    const [d, name] = /\d/.test(named[1]) ? [named[1], named[2]] : [named[2], named[1]],
      month = MONTHS.findIndex(x => x.includes(name.toLowerCase())) + 1
    if (month) return cleanDate(named[3] + '-' + month + '-' + d) ?? undefined
  }
  if (!today) return undefined
  if (/\btomorrow\b|\bmorgen\b|明日/i.test(s)) return shift(today, 1)
  if (/\btoday\b|\bheute\b|今日|本日/i.test(s)) return today
  return undefined
}

/** The part of an AI's answer the card is in, without the words around it. */
function cardLines(text: string): { lines: string[]; several: boolean; boxed: boolean } {
  const boxes = [...text.matchAll(/(?:```|~~~)[^\n]*\n([\s\S]*?)(?:```|~~~|$)/g)].map(m => m[1])
  const cards = boxes.filter(b =>
    b.split('\n').some(l => HEAD.test(clean(l)) || BULLET.test(clean(l).trim())),
  )
  if (cards.length) return { lines: cards.at(-1)!.split('\n'), several: cards.length > 1, boxed: true }
  const lines = text.split(/\r?\n/)
  const heads = lines.flatMap((l, i) => (HEAD.test(clean(l)) && clean(l).length < 80 ? [i] : []))
  return { lines: lines.slice(heads.at(-1) ?? 0), several: heads.length > 1, boxed: false }
}

/** What a line can say about the task above it. Anything else with a colon may be a task of its own. */
const DETAIL_KEYS =
  /^(?:book|title|film|movie|series|show|video|game|project|dish|food|topic|course|podcast|album|deck|language|subject|focus|distance|exercise|notes?|notiz|steps?|checklist|tag|link|with|mit|who|place|ort|where|size|length|time|drink|amount|buch|projekt|gericht|thema|sprache|spiel|本|書籍|料理|メニュー|プロジェクト|テーマ|言語|ゲーム|メモ|場所|手順)$/i
interface Extra {
  p: Piece
  unsure: boolean
}
/** The details of a line that has nothing but details, or null: then it is a task, or words. */
function detailsOnly(
  line: string,
  parts: string[],
  last: { it: PlanItem; line: string } | null,
  o: CardOpts,
): Extra[] | null {
  // "· coffee" goes on with the line above, unless every line of the card begins like that
  const goesOn = /^[·・]/.test(line) && !/^[·・]/.test(last?.line ?? '·'),
    done = last?.it.status === 'done',
    out: Extra[] = []
  for (const raw of parts) {
    UNSURE_MARK.lastIndex = 0
    const unsure = UNSURE_MARK.test(raw),
      s = raw.replace(UNSURE_MARK, ' ').replace(GUESS, ' ').trim(),
      said = readDetail(s, o.words),
      p = said ? fromSaid(said) : piece(s, !!done)
    if (!p || !s) return null
    if (goesOn) {
      out.push({ p, unsure })
      continue
    }
    // a coffee, or "the rest of the evening", can be a task
    const named = /^([^:：]{1,20})\s*[:：]/.exec(s)?.[1].trim()
    if (named ? !DETAIL_KEYS.test(named) && p.field !== 'start' : !p.field || p.set.counts || p.inside)
      return null
    if (p.set.kind === 'fill' || (p.field === 'size' && !p.set.optional && parts.length < 2 && !last))
      return null
    if (o.known?.(s) || activityFor(s)) return null
    out.push({ p, unsure })
  }
  return out.length ? out : null
}

/** Read a card, or null when the text doesn't look like one. */
export function readCard(text: string, o: CardOpts = {}): Card | null {
  const { lines: raw, several, boxed } = cardLines(text)
  const lines = raw
    .map(l => clean(l.replace(/\t/g, '    ')))
    .filter(
      l => l.trim() && !/^\s*(?:[-=_*·]\s*){3,}$/.test(l) && !/^\s*```/.test(l) && !/^[\s|:-]+$/.test(l),
    )
    // a table: its rows are tasks, its first row only names the columns
    .filter((l, i, all) => !(/^\s*\|/.test(l) && !/^\s*\|/.test(all[i - 1] || '')))
    // broken after a dot: the next line goes on with it
    .reduce<string[]>((all, l) => {
      const was = all.at(-1)
      if (was && /\s·$/.test(was) && !HEAD.test(was))
        all[all.length - 1] = was + ' ' + l.trim().replace(/^[·・]\s*/, '')
      else all.push(l)
      return all
    }, [])
    .map(l => ({ pad: /^\s*/.exec(l)![0].length, s: l.trim() }))
  const plan: Plan = { items: [] },
    blocks: PlanBlock[] = [],
    guessed: string[] = [],
    cardNotes: Note[] = []
  let note: string | undefined,
    skillVersion: string | undefined,
    tracked: Logged[] = [],
    rests: { min: number; who: string }[] = [],
    block: PlanBlock | null = null,
    headed = false,
    structured = false,
    known = 0,
    section: PlanItem['change'],
    last: { pad: number; it: PlanItem; line: string } | null = null
  const add = (it: PlanItem, { p, unsure }: Extra) => {
    merge(it, p.set)
    if (p.inside) meanwhile.set(it, [...(meanwhile.get(it) || []), ...p.inside])
    if (unsure) it.guessed = [...new Set([...(it.guessed || []), unsureOf(p)])]
  }
  const marked = (s: string) => DONE.test(s) || TODO.test(s) || GONE.test(s) || BULLET.test(s)

  for (const [i, { pad, s: line }] of lines.entries()) {
    if (HEAD.test(line) && line.length < 80 && !headed) {
      headed = true
      if (CHANGE_HEAD.test(line)) plan.change = true
      const d = dateIn(line, o.today)
      if (d) plan.date = d
      // "doneby plan · 2026-12-30 · Up 09:00" on one line
      for (const p of split(line).slice(1)) addMeta(meta(p))
      continue
    }
    let s = line,
      status: PlanItem['status'] | undefined,
      bullet = false,
      op: PlanItem['change']
    if (plan.change) {
      const alone = changeHeading(s)
      if (alone) {
        section = alone
        last = null
        continue
      }
      const said = changeWord(s) || changeWord(s.replace(BULLET, ''))
      if (said) {
        op = said.op
        s = said.rest
        last = null
      }
    }
    for (let k = 0; k < 3; k++) {
      // in italics
      s = s.replace(/^\*(\S.*)\*$/, '$1')
      if (DONE.test(s)) {
        s = s.replace(DONE, '')
        status = 'done'
      } else if (GONE.test(s)) {
        s = s.replace(GONE, '')
        status = 'dropped'
      } else if (TODO.test(s)) {
        s = s.replace(TODO, '')
        status = 'todo'
      } else if (BULLET.test(s)) {
        s = s.replace(BULLET, '')
        bullet = true
      } else break
    }
    const struck = /^~~(.+)~~/.exec(s)
    if (struck) {
      s = s.replace(/~~/g, '')
      status ??= 'done'
    }
    s = s.replace(/^\*(.+)\*$/, '$1').trim()
    if (!s) continue

    const state = !status && stateLine(s)
    if (state) {
      if (op === 'removed' || (!op && section === 'removed')) state.change = 'removed'
      plan.states = [...(plan.states || []), state]
      known++
      last = null
      continue
    }
    const parts = split(s)
    // a value for a tracker is written down, and nothing to do
    const value =
      status !== 'dropped' && op !== 'removed' && section !== 'removed' && trackedIn(parts, o.trackers)
    if (value) {
      tracked = tracked.filter(x => x.id !== value.id).concat(value)
      last = null
      continue
    }
    // "10 min break after Anki" on a line of its own, and "Break · 10 min · after Anki"
    const pause = !status && !plan.change ? breakAfter(parts.join(' ')) : null
    if (pause) {
      const who = pause.who ?? last?.it.name
      if (who) rests.push({ min: pause.min, who })
      known++
      continue
    }
    // up, bed, breaks
    const metas = parts.map(meta)
    if (!status && metas.every(Boolean)) {
      metas.forEach(addMeta)
      known++
      continue
    }
    if (
      !status &&
      !plan.items.length &&
      !plan.date &&
      s.length < 40 &&
      /\d{4}|heute|morgen|today|tomorrow|今日|明日/i.test(s) &&
      dateIn(s, o.today)
    ) {
      plan.date = dateIn(s, o.today)
      continue
    }
    const said = /^(?:note|hinweis|notiz|メモ|備考)\s*[:：]\s*(.+)$/i.exec(s)
    if (said && !bullet) {
      note = said[1]
      continue
    }
    const sk = /^(?:skill|skillversion|done\/?by\s+planner)\s*[:：v]\s*v?([0-9]+\.[a-z0-9._-]+)$/i.exec(s)
    if (sk && !bullet) {
      skillVersion = sk[1]
      continue
    }
    // a part of the day: MUST-DOS · done by 18:00
    const next = lines[i + 1],
      bare = s
        .replace(GUESS, ' ')
        .trim()
        .replace(/^#+\s*/, '')
        .replace(/^[【[「](.+)[】\]」]/, '$1')
        .replace(/[:：]$/, ''),
      hp = split(bare.replace(EMOJI, '')).flatMap(x => {
        const m = /^(.+?)\s*[(,]\s*([^()]+?)\)?$/.exec(x)
        return m && byOf(m[2]) ? [m[1], m[2]] : [x]
      })
    let by = hp.slice(1).map(byOf).find(Boolean) || undefined
    let title = hp[0] || ''
    if (!by) {
      const m =
        /^(.+?)[\s:]+((?:(?:all )?done by|by|until|till|bis|fertig bis)\s+\S+(?:\s*(?:[ap]m|uhr))?)$/i.exec(
          title,
        )
      if (m && byOf(m[2])) {
        title = m[1]
        by = byOf(m[2])!
      }
    }
    const word = BLOCK_WORD.test(title.trim())
    const shout =
      /\p{Lu}/u.test(title) && title === title.toUpperCase() && title.replace(/\P{L}/gu, '').length > 2
    const above = !!next && (marked(next.s) || next.pad > pad)
    const heading =
      status || op
        ? false
        : bullet
          ? word && !!next && next.pad > pad
          : (/^#/.test(s) || /[:：]$/.test(s) || shout || word || !!by) &&
            (above || shout || word) &&
            title.length < 60
    if (heading && !(headed && !plan.items.length && !blocks.length && /^#/.test(s) && !above)) {
      const nm = shout ? title.charAt(0) + title.slice(1).toLowerCase() : title.trim()
      block = blocks.find(b => b.name === nm) || null
      if (!block) blocks.push((block = { name: nm, role: guessRole(nm) }))
      if (by) block.by = by
      known++
      last = null
      continue
    }
    // steps of the task above, further in
    if (last && pad >= last.pad + 2 && (bullet || status || TODO.test(line))) {
      const p = !status && split(s).length === 1 ? piece(s, last.it.status === 'done') : null
      if (p?.field || p?.set.values || p?.set.description) merge(last.it, p.set)
      else
        last.it.checks = [
          ...(last.it.checks || []),
          { text: s, ...(status === 'done' ? { done: true } : {}) },
        ]
      continue
    }
    // "optional", "· with Sam", "book: …": a line that holds only details belongs to the task above it
    if (!op && !(status === 'done' && parts.length === 1 && o.known?.(s))) {
      const more = detailsOnly(line, parts, last, o)
      if (more) {
        if (last) for (const p of more) add(last.it, p)
        continue
      }
    }
    // a sentence about the card with a dash in front of it
    if (bullet && !boxed && !status && parts.length < 2 && plan.items.length && /[.!。！]$/.test(s))
      if (s.split(/\s+/).length > 4 || /。$/.test(s)) continue
    if (!bullet && !status && !op) {
      // words around the card, or a task that lost its bullet
      const talk = /[.!?。！？]["”)]?$/.test(s) || s.split(/\s+/).length > 9 || s.length > 90
      const hasScheduleToken =
        !talk &&
        (/^(?:[-–—−]?\d{1,2}[:.]\d{2}|\d{1,2}\s?[ap]m|\d{1,2}時(?:\d{1,2}分|半)?)(?:\s|$)/i.test(s) ||
          /\b\d+(?:\.\d+)?\s*(?:m|mins?\.?|minutes?|minuten?|h|hrs?|hours?|std\.?|stunden?|分|時間)\b/i.test(
            s,
          ))
      if (parts.length < 2 && !hasScheduleToken && (talk || (!plan.items.length && !headed))) {
        if (boxed && talk && plan.items.length) plan.items.push(flag(s))
        continue
      }
      if (parts.length < 2 && !hasScheduleToken) {
        if (!boxed && !plan.items.length) continue
        plan.items.push(flag(s))
        continue
      }
      if (
        parts.length >= 2 &&
        !parts.slice(1).some(p => p.split(/[,;、，]/).some(x => piece(x.replace(GUESS, ' '), false)))
      ) {
        if (boxed || headed) plan.items.push(flag(s))
        continue
      }
    } else {
      structured = true
    }
    if (parts.length >= 2) structured = true
    if (plan.change) {
      const it = changed(s, op ?? section, status)
      if (!it.name) continue
      if (block) it.block = block.name
      plan.items.push(it)
      known++
      last = { pad, it, line }
      continue
    }
    const it = task(s, status, o.known, false, cardNotes, o.words)
    if (!it.name) continue
    if (parts.length > 1 || status || it.minutes || it.start) known++
    if (block) it.block = block.name
    // what only fills time, or sits in free time, is optional unless the card says otherwise
    if ((it.kind === 'fill' || block?.role === 'free') && (!it.priority || it.priority === 'routine'))
      it.optional = true
    plan.items.push(it)
    last = { pad, it, line }
  }
  if (!plan.items.length && !plan.states && !(plan.change && known) && !tracked.length) return null
  if (!plan.change) settleLeans()
  // "Podcast during Walk" without the dot, when there is a Walk
  for (const it of plan.items) {
    const m = !it.during && /^(.+?)\s+(?:during|while|während|beim)\s+(?:the |my )?(.+)$/i.exec(it.name || '')
    if (m && plan.items.some(o => o !== it && o.name?.toLowerCase() === m[2].toLowerCase()))
      Object.assign(it, { name: m[1], during: m[2] })
  }
  // "Walk · with a podcast": the podcast is a line of its own
  plan.items = plan.items.flatMap(it => {
    const has = (n: string) =>
      plan.items.some(
        o => o.name?.toLowerCase() === n.toLowerCase() && o.during?.toLowerCase() === it.name?.toLowerCase(),
      )
    return [
      it,
      ...(meanwhile.get(it) || [])
        .filter(n => !has(n))
        .map((n): PlanItem => ({
          name: n,
          module: /music|musik|音楽|playlist|プレイリスト/i.test(n) ? 'music' : 'podcast',
          during: it.name,
          ...(plan.change ? { change: 'new' as const } : {}),
          ...(it.status ? { status: it.status } : {}),
          ...(it.block ? { block: it.block } : {}),
        })),
    ]
  })
  // a shopping list or single unbulleted line is not a plan: something has to look like one
  if (!headed && !known && !tracked.length) return null
  if (!headed && !structured && !plan.states && !tracked.length && plan.items.length < 2) return null
  const used = blocks.filter(b => plan.items.some(i => i.block === b.name))
  if (used.length) plan.blocks = used
  afternoon()
  if (guessed.length) plan.guessed = guessed
  return {
    plan,
    ...(note ? { note } : {}),
    ...(cardNotes.length ? { notes: cardNotes } : {}),
    ...(skillVersion ? { skillVersion } : {}),
    ...(tracked.length ? { tracked } : {}),
    several,
  }

  /** "after Reading" is a place in the order, and a break after something stands before what comes next. */
  function settleLeans() {
    const key = (x?: string) => (x || '').trim().toLowerCase(),
      find = (name: string, not?: PlanItem) =>
        plan.items.find(i => i !== not && key(i.name) === key(name)) ??
        plan.items.find(
          i => i !== not && !!activityFor(name) && activityFor(i.name || '') === activityFor(name),
        ),
      put = new Map<PlanItem, PlanItem>()
    for (const it of [...plan.items]) {
      const to = leans.get(it)?.to,
        name = to?.after ?? to?.before
      if (!name) continue
      const at = find(name, it)
      if (!at) {
        // nothing of that name is here: the words are kept
        it.description = [it.description, (to!.after ? 'after ' : 'before ') + name]
          .filter(Boolean)
          .join(' · ')
        continue
      }
      if (it.status === 'done') continue
      plan.items.splice(plan.items.indexOf(it), 1)
      // two things after the same one keep the order they were written in
      const host = to!.after ? (put.get(at) ?? at) : at
      plan.items.splice(plan.items.indexOf(host) + (to!.after ? 1 : 0), 0, it)
      if (to!.after) put.set(at, it)
    }
    const restAfter = (it: PlanItem | undefined, min: number) => {
      const next = it && plan.items.slice(plan.items.indexOf(it) + 1).find(i => !i.during && !i.parent)
      if (next) next.breakBefore = min
    }
    for (const it of plan.items) if (leans.get(it)?.rest !== undefined) restAfter(it, leans.get(it)!.rest!)
    for (const r of rests) restAfter(find(r.who), r.min)
  }

  /** One line of a change card. Only what it says is set: the rest of the task stays as it is on the day. */
  function changed(s: string, op: PlanItem['change'], status?: PlanItem['status']): PlanItem {
    if (status === 'dropped') op = 'removed'
    if (op === 'removed') return { name: task(split(s)[0] || '', undefined, o.known, true).name, change: op }
    const more: Partial<PlanItem> = {},
      [name = '', ...rest] = split(s),
      kept = rest.filter(p => {
        const set =
          readDetail(p, o.words) ||
          (piece(p, status === 'done') && !/any ?time|no (?:fixed|set) time/i.test(p))
            ? null
            : changePiece(p)
        if (set) Object.assign(more, set)
        return !set
      })
    const read = task([name, ...kept].join(' · '), status, o.known, op !== 'new', undefined, o.words),
      it: PlanItem = { ...read, ...more, ...(op ? { change: op } : {}) }
    if (meanwhile.has(read)) meanwhile.set(it, meanwhile.get(read)!)
    return it
  }
  function flag(s: string): PlanItem {
    const it = task(s, undefined, o.known, false, cardNotes, o.words)
    it.guessed = [...new Set([...(it.guessed || []), UNREAD])]
    if (block) it.block = block.name
    return it
  }
  function addMeta(m: Meta | null) {
    if (!m) return
    if (m.wake) plan.wake = m.wake
    if (m.bed) plan.bed = m.bed
    if (m.start) plan.start = m.start
    if (m.gap !== undefined) plan.gap = m.gap
    if (m.guess && m.key) guessed.push(m.key)
  }
  /** "by 6:00" when I got up at 9:00 is the evening, unless it was written as 06:00. */
  function afternoon() {
    const mins = (t: string) => +t.split(':')[0] * 60 + +t.split(':')[1],
      from = plan.wake ? mins(plan.wake) : 0
    const written = raw.join('\n')
    const later = (t: string) => {
      const h = +t.split(':')[0]
      if (h < 1 || h > 11 || mins(t) >= from) return t
      const has = (x: string) => new RegExp('(?:^|[^\\d])' + x + '(?!\\d)').test(written)
      if (has(t) && t.startsWith('0')) return t
      if (new RegExp('(?:^|[^\\d:])' + h + '(?::\\d{2})?\\s*a\\.?m', 'i').test(written)) return t
      return h + 12 + ':' + t.split(':')[1]
    }
    // 00:30 comes after the evening, not before the morning
    const night = (t: string) =>
      mins(t) < Math.min(300, from || 300) ? +t.split(':')[0] + 24 + ':' + t.split(':')[1] : t
    for (const b of blocks) if (b.by) b.by = night(later(b.by))
    for (const it of plan.items)
      if (it.status === 'done') {
        // "half past two" on a day that began at ten was in the afternoon
        if (it.start && from) it.start = later(it.start)
      } else for (const k of ['start', 'around', 'until'] as const) if (it[k]) it[k] = night(later(it[k]!))
    for (const s of plan.states || [])
      for (const k of ['start', 'end'] as const) if (s[k] && s[k] !== '00:00') s[k] = night(later(s[k]!))
    if (plan.bed && !plan.bed.startsWith('0') && mins(plan.bed) < 12 * 60 && mins(plan.bed) >= 7 * 60)
      plan.bed = later(plan.bed)
  }
}

/** Does this text hold a card? */
export const looksLikeCard = (text: string) =>
  text
    .split(/\r?\n/)
    .some(l => HEAD.test(clean(l)) && (CHANGE_HEAD.test(clean(l)) || /plan|プラン|予定|計画/i.test(l))) &&
  !!readCard(text)

// ---- writing one ----
const MATTERS = { anchor: 'the big one', keystone: 'bigger', steady: 'normal', routine: 'everyday' }
const FINISHED: Record<DayPart, string> = {
  morning: 'finished this morning',
  midday: 'finished at midday',
  afternoon: 'finished this afternoon',
  evening: 'finished this evening',
  night: 'finished at night',
}
const span = (m: number) => (m >= 60 && m % 60 === 0 ? m / 60 + ' h' : m + ' min')
/** One detail can't hold the dot that separates them. */
export const plain = (s: string) =>
  s
    .replace(/\s*[·•|]\s*/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()

/** "coffee", "2 x coffee", "coffee: Latte, at Nero, 3.5 €" */
function thing(name: string, x: number | ({ n?: number } & Record<string, unknown>)): string {
  const o: Record<string, unknown> = typeof x === 'number' ? { n: x } : x,
    { n = 1, drink, where, spend, ...rest } = o,
    more = [
      drink,
      where && 'at ' + where,
      spend && spend + ' €',
      ...Object.entries(rest).map(([k, v]) => k + ': ' + [v].flat().join('/')),
    ].filter(Boolean)
  return (
    (n === 1 ? '' : n + ' x ') +
    plain(name).toLowerCase() +
    (more.length ? ': ' + plain(more.join(', ')) : '')
  )
}

/** A plan as a card: what the app hands to an AI, and what an AI hands back. */
/** `tapped`: for a day that was tapped together, where the app knows how long open tasks usually take. */
export function writeCard(
  p: Plan,
  names: (module: string) => string | undefined = () => undefined,
  tapped = false,
): string {
  const out = ['done/by plan' + (p.date ? ' · ' + p.date : '')]
  const top = [
    p.wake && 'Up ' + p.wake + (p.guessed?.includes('wake') ? ' (guess)' : ''),
    p.start && 'Start ' + p.start,
    p.bed && 'Bed ' + p.bed,
    !!p.gap && 'Breaks ' + p.gap + ' min',
  ].filter(Boolean)
  if (top.length) out.push(top.join(' · '))
  for (const s of p.states || [])
    out.push(
      ['State: ' + plain(s.name), s.start ? 'from ' + s.start + (s.end ? ' to ' + s.end : '') : 'all day']
        .concat(s.before ? 'must-dos before' : [])
        .join(' · '),
    )
  const nameOf = (it?: PlanItem) => it && (it.name || names(it.module || '') || it.module || 'Task')
  let block: string | null | undefined
  for (const it of p.items) {
    if (it.block && it.block !== block) {
      const b = p.blocks?.find(x => x.name === it.block)
      out.push('', it.block.toUpperCase() + (b?.by ? ' · done by ' + b.by : ''))
    }
    block = it.block
    const done = it.status === 'done',
      bits = [plain(nameOf(it)!)]
    if (done && it.start && it.doneAt)
      bits.push(it.start + '-' + it.doneAt + (it.guessed?.includes('start') ? ' (guess)' : ''))
    else if (done)
      bits.push(it.doneAt ? 'finished ' + it.doneAt : it.doneAbout ? FINISHED[it.doneAbout] : 'done')
    if (it.status === 'dropped') bits.push('skipped')
    const host = it.during || (it.parent && nameOf(p.items.find(x => x.id === it.parent)))
    if (host) bits.push('during ' + plain(host))
    if (it.start && !done) bits.push('at ' + it.start)
    if (it.around && !it.start && !done)
      bits.push('around ' + it.around + (it.guessed?.includes('around') ? ' (guess)' : ''))
    // what was tapped has a length, and an AI that only sees this card knows nothing of gaps
    const gap = it.kind === 'fill' && !(tapped && it.minutes)
    if (gap) bits.push('fills the gap')
    else if (it.kind === 'open' && !(tapped && it.minutes)) bits.push('open')
    if (it.until && !done) bits.push('until about ' + it.until)
    if (it.reps) {
      bits.push(it.reps + ' x ' + (it.minutes || 25) + ' min')
      if (it.setsDone && !done) bits.push(it.setsDone + ' of ' + it.reps + ' done')
    } else if (it.minutes && !gap && !(done && it.start && it.doneAt)) {
      const guess = it.guessed?.includes('minutes')
      // open says already that nobody knows
      if (tapped)
        bits.push((guess || it.kind === 'open' || it.kind === 'fill' ? 'about ' : '') + span(it.minutes))
      else if (!guess || it.kind !== 'open') bits.push(span(it.minutes) + (guess ? ' (guess)' : ''))
    }
    if (it.made)
      bits.push(
        it.made === 'cooked'
          ? it.cook
            ? 'cooking ' + span(it.cook)
            : 'cooked'
          : it.made === 'out'
            ? 'eating out'
            : 'takeaway',
      )
    if (it.goal) bits.push((it.count ? it.count + '/' : '') + it.goal + ' ' + (it.unit || 'items'))
    // the colour, and whether it is optional, where the line doesn't say it already
    const free = it.kind === 'fill' || p.blocks?.find(b => b.name === it.block)?.role === 'free',
      unsure = it.guessed?.includes('priority'),
      // without a word about it grey is optional, as it always was in files
      bare = it.priority === 'routine' && it.optional === undefined
    if (
      it.priority &&
      !bare &&
      (unsure || (it.priority === 'steady' ? free && !it.optional : it.priority !== 'routine' || !free))
    )
      bits.push(MATTERS[it.priority] + (unsure ? ' (guess)' : ''))
    if ((it.optional || bare) && !free) bits.push('optional')
    if (it.rest != null) bits.push('rest ' + it.rest + ' min')
    if (it.breakBefore != null) bits.push('break ' + it.breakBefore + ' min before')
    for (const [k, v] of Object.entries(it.values || {}))
      if (v != null) bits.push(k + ': ' + plain(Array.isArray(v) ? v.join(', ') : String(v)))
    if (it.with?.length) bits.push('with ' + it.with.map(plain).join(', '))
    if (it.place) bits.push('place: ' + plain(it.place))
    for (const [id, x] of Object.entries(it.counts || {})) if (x) bits.push(thing(names(id) || id, x))
    if (it.tag) bits.push('tag: ' + plain(it.tag))
    if (it.description) bits.push('note: ' + plain(it.description))
    out.push((done ? '✓ ' : it.status === 'dropped' ? '✗ ' : '- ') + bits.join(' · '))
    for (const c of it.checks || []) out.push('    ' + (c.done ? '✓ ' : '- ') + plain(c.text))
  }
  return out.join('\n')
}
