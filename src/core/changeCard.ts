// The words of the short "doneby change" card, for a small change to a day that already has a plan:
//
//   doneby change · 2026-12-30
//   New: Pharmacy · 15 min · after Walk
//   Changed: Dentist · at 17:00
//   Removed: Laundry
//
// Only what is new, different or gone is on it; everything else stays. core/card.ts reads the rest of each line, and
// core/applyChange.ts puts it on the day. Pure, no app imports beyond the format.
import type { PlanItem } from './format.ts'

type Op = NonNullable<PlanItem['change']>

export const CHANGE_HEAD =
  /^\W*done\s*\/?\s*by[\s-]*(?:(?:day|plan|tages|プラン(?:の)?|予定(?:の)?)[\s-]*)?(?:changes?\b|updates?\b|änderung|変更)/i

const WORDS: [Op, string][] = [
  [
    'removed',
    'removed?|deleted?|drop(?:ped)?|cancel(?:l?ed)?|skip(?:ped)?|entfernt?|entfällt|gestrichen|gelöscht|削除|取り消し|中止|やめる',
  ],
  ['new', 'new|add(?:ed)?|neu|dazu|hinzugefügt|追加|新規'],
  ['changed', 'changed?|updated?|moved?|geändert|änderung|verschoben|変更|修正|移動'],
]
const LEAD = WORDS.map(([op, w]) => [op, new RegExp('^(?:' + w + ')\\s*[:：]\\s*(?=\\S)', 'i')] as const),
  ALONE = WORDS.map(([op, w]) => [op, new RegExp('^\\W*(?:' + w + ')\\W*$', 'iu')] as const)

/** "New: Pharmacy" and "+ Pharmacy": what happens to the task, and the line without that. */
export function changeWord(s: string): { op: Op; rest: string } | null {
  for (const [op, re] of LEAD) if (re.test(s)) return { op, rest: s.replace(re, '') }
  if (/^\+\s*(?=\S)/.test(s)) return { op: 'new', rest: s.replace(/^\+\s*/, '') }
  if (/^~\s+(?=\S)/.test(s)) return { op: 'changed', rest: s.replace(/^~\s+/, '') }
  return null
}
/** "NEW" on a line of its own: what the lines under it are. */
export const changeHeading = (s: string): Op | null => ALONE.find(([, re]) => re.test(s))?.[0] ?? null

const ARTICLE = '(?:the |my |der |dem |den |die |das )?'
const AFTER = new RegExp(
    '^(?:(?:right|straight|directly|direkt|gleich|comes|goes) )?(?:after|nach) ' + ARTICLE + '(.+)$',
    'i',
  ),
  BEFORE = new RegExp(
    '^(?:(?:right|just|directly|direkt|comes|goes) )?(?:before|vor) ' + ARTICLE + '(.+)$',
    'i',
  ),
  AFTER_JP = /^(.+?)の?(?:すぐ)?(?:後|あと)(?:に|で)?$/,
  BEFORE_JP = /^(.+?)の?(?:すぐ)?前(?:に)?$/,
  FIRST =
    /^(?:(?:comes |goes )?first|next|(?:right )?now|at the (?:start|beginning)|zuerst|als (?:erstes|nächstes)|最初(?:に)?|次(?:に)?)$/i,
  LAST = /^(?:(?:comes |goes )?last|at the (?:very )?end|zuletzt|am ende|als letztes|最後(?:に)?)$/i,
  ANY_TIME =
    /^(?:(?:at )?any ?time|no (?:fixed|set) (?:start(?: time)?|time)|whenever(?: i (?:like|want))?|(?:keine|ohne) feste (?:uhr)?zeit|jederzeit|いつでも|時間(?:指定)?なし|時間は決めない)$/i,
  ALONE_AGAIN = /^(?:on its own|by itself|at its own time|für sich|allein|単独で?|別々に)$/i

/** Where a task goes ("after Walk", "first"), or that it has no time any more: only a change card says these. */
export function changePiece(s: string): Partial<PlanItem> | null {
  if (FIRST.test(s)) return { before: '*' }
  if (LAST.test(s)) return { after: '*' }
  if (ANY_TIME.test(s)) return { start: null, around: null }
  if (ALONE_AGAIN.test(s)) return { during: null, parent: null }
  const after = AFTER.exec(s) || AFTER_JP.exec(s)
  if (after) return { after: after[1].trim() }
  const before = BEFORE.exec(s) || BEFORE_JP.exec(s)
  return before ? { before: before[1].trim() } : null
}
