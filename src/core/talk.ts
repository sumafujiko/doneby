// Planning with an AI happens in two apps: what has to survive while the other one is open, and what a pasted text that is
// no plan looks like. Pure, zero-DOM.

export interface Talk {
  mode: 'plan' | 'change'
  text: string
  /** the text for the AI is on its way: copied, or copying was refused */
  sent: '' | 'yes' | 'failed'
  /** when it was copied */
  at?: number
  /** the AI was opened, or doneby was left with this on screen: its answer is what comes next */
  away?: boolean
  /** it was asked for in Edit: the answer goes into its copy of today, also after a reload */
  edit?: boolean
  /** from My day: nothing was typed here, the day itself goes to the AI */
  tapped?: boolean
  /** at night: which day the plan was asked for */
  day?: string
}
/** An answer is waited for this long; after that the day is another one. */
const WAIT_MS = 8 * 3600_000

export function readTalk(raw: string | null, now = Date.now()): Talk {
  const fresh: Talk = { mode: 'plan', text: '', sent: '' }
  try {
    const t = JSON.parse(raw || '{}')
    if (!t || typeof t !== 'object' || (typeof t.at === 'number' && now - t.at > WAIT_MS)) return fresh
    return {
      mode: t.mode === 'change' ? 'change' : 'plan',
      text: String(t.text || ''),
      sent: t.sent === 'yes' || t.sent === 'failed' ? t.sent : '',
      edit: t.edit === true,
      ...(typeof t.at === 'number' ? { at: t.at } : {}),
      ...(t.away === true ? { away: true } : {}),
      ...(t.tapped === true ? { tapped: true } : {}),
      ...(typeof t.day === 'string' ? { day: t.day } : {}),
    }
  } catch {
    return fresh
  }
}

/** What today's plan is, in one word: another device may have brought the answer. */
export const planSign = (d: { items: unknown[]; startedAt?: number }) =>
  JSON.stringify([
    d.startedAt ?? 0,
    (d.items as { id: string; t: string; status: string; m: number; draft?: boolean }[])
      .filter(i => !i.draft)
      .map(i => [i.id, i.t, i.status, i.m]),
  ])
/** Today's plan came from elsewhere while this device was waiting for the AI: there is nothing to wait for any more. */
export const answeredElsewhere = (t: Talk, was: string, now: string) => !!t.sent && was !== now

/** The AIs to open. The one that was used last is offered alone. */
export const AIS = [
  ['ChatGPT', 'https://chatgpt.com/'],
  ['Claude', 'https://claude.ai/new'],
  ['Gemini', 'https://gemini.google.com/app'],
] as const
export const aiLink = (name: unknown) => AIS.find(a => a[0] === name)?.[1]

/** The first words of what was copied, to show that it is something else. */
export function firstWords(text: string, max = 40): string {
  const s = text.replace(/\s+/g, ' ').trim()
  return s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, '') + '…'
}

/**
 * Only a part of a plan card was copied: nothing but its first line, or it stops in the middle of a task ("- Film · ",
 * "- Film · 9").
 */
export function partOfCard(text: string): '' | 'top' | 'cut' {
  const lines = text.split(/\r?\n/).map(l => l.replace(/[`*_]/g, '').trim())
  const head = lines.map(l => /^#*\s*done\/?by plan\b/i.test(l)).lastIndexOf(true)
  if (head < 0) return ''
  const rest = lines.slice(head + 1).filter(Boolean)
  if (!rest.some(l => /^([-•✓☐]|\[)/.test(l))) return 'top'
  const last = rest.at(-1)!
  return /^[-•☐](\s*$|.*·\s*(?:at\s*)?[\d:]*$)/.test(last) ? 'cut' : ''
}
