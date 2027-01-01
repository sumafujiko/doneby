// Pure parser and helpers for patch-note files in changes/ (see changes/README.md). No DOM or Vite globals.
import type { Lang } from '../../core/i18n'

export type ChangeGroup = 'New' | 'Better' | 'Fixed'

export interface ChangeLangBody {
  New: string[]
  Better: string[]
  Fixed: string[]
}

export interface ChangeEntry {
  id: string
  date: string
  version: string
  codename: string
  build: number
  title: Record<Lang, string>
  body: Record<Lang, ChangeLangBody>
}

/** A-to-Z tree codenames for rounds starting at 0.2 (0.2 Alder, 0.3 Birch, 0.4 Cedar, ...). */
export const TREE_NAMES = [
  'Alder',
  'Birch',
  'Cedar',
  'Dogwood',
  'Elm',
  'Fir',
  'Ginkgo',
  'Hazel',
  'Ivy',
  'Juniper',
  'Kauri',
  'Larch',
  'Maple',
  'Nutmeg',
  'Oak',
  'Pine',
  'Quince',
  'Redwood',
  'Spruce',
  'Teak',
  'Ulmus',
  'Viburnum',
  'Willow',
  'Xylosma',
  'Yew',
  'Zelkova',
] as const

const emptyBody = (): ChangeLangBody => ({ New: [], Better: [], Fixed: [] })

/** Parse major.minor.patch into comparable integers. */
function verParts(v: string): [number, number, number] {
  const m = v.match(/(\d+)\.(\d+)(?:\.(\d+))?/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : [0, 0, 0]
}

/** Short display version: "0.2.0" -> "0.2", "0.2.1" -> "0.2.1". */
export function shortVersion(v: string): string {
  const [maj, min, pat] = verParts(v)
  return pat ? `${maj}.${min}.${pat}` : `${maj}.${min}`
}

/** Tree name for a round version (0.2 -> Alder, 0.3 -> Birch, ...; 0.1 has none). */
export function treeNameForVersion(version: string): string {
  const [maj, min] = verParts(version)
  if (maj === 0 && min >= 2) return TREE_NAMES[min - 2] || ''
  if (maj >= 1) return TREE_NAMES[(maj * 10 + min) % TREE_NAMES.length] || ''
  return ''
}

/** Release label shown on each What's new card (e.g. "Alder · 0.2" or "0.1"). */
export function releaseLabel(entry: Pick<ChangeEntry, 'version' | 'codename'>): string {
  const sv = shortVersion(entry.version)
  const name = entry.codename || treeNameForVersion(entry.version)
  return name ? `${name} · ${sv}` : sv
}

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Safely render inline **bold** markers in a patch-note line without raw asterisks. */
export function formatChangeLine(text: string): string {
  return escHtml(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
}

/** Split an entry's groups into at most 3 short highlights (first New, Better, Fixed) and the rest for "All changes". */
export function splitChangeLines(body: ChangeLangBody): {
  highlights: { group: ChangeGroup; text: string }[]
  rest: { group: ChangeGroup; lines: string[] }[]
  restCount: number
} {
  const groups: readonly ChangeGroup[] = ['New', 'Better', 'Fixed']
  const highlights: { group: ChangeGroup; text: string }[] = []
  const rest: { group: ChangeGroup; lines: string[] }[] = []
  let restCount = 0
  for (const g of groups) {
    const lines = body[g]
    if (!lines.length) continue
    highlights.push({ group: g, text: lines[0] })
    if (lines.length > 1) {
      const more = lines.slice(1)
      rest.push({ group: g, lines: more })
      restCount += more.length
    }
  }
  return { highlights, rest, restCount }
}

/** Parse one changes/YYYY-MM-DD-slug.md file into a structured ChangeEntry. */
export function parseChangelog(raw: string, filename: string): ChangeEntry | null {
  const clean = raw.replace(/\r\n/g, '\n').trim()
  if (!clean.startsWith('---')) return null
  const endFm = clean.indexOf('\n---', 3)
  if (endFm < 0) return null
  const fm = clean.slice(3, endFm).trim()
  const rest = clean.slice(endFm + 4).trim()

  let date = ''
  let version = '0.1.0'
  let codename = ''
  let build = 0
  const title: Record<Lang, string> = { en: '', ja: '', de: '' }
  let inTitle = false
  for (const line of fm.split('\n')) {
    if (/^\s*title\s*:\s*$/.test(line)) {
      inTitle = true
      continue
    }
    if (inTitle && /^\s+(en|ja|de)\s*:\s*(.+)$/.test(line)) {
      const m = line.match(/^\s+(en|ja|de)\s*:\s*(.+)$/)!
      title[m[1] as Lang] = m[2].trim().replace(/^["']|["']$/g, '')
      continue
    }
    inTitle = false
    const kv = line.match(/^(date|version|codename|build)\s*:\s*(.+)$/)
    if (!kv) continue
    const val = kv[2].trim().replace(/^["']|["']$/g, '')
    if (kv[1] === 'date') date = val
    else if (kv[1] === 'version') version = val
    else if (kv[1] === 'codename') codename = val
    else if (kv[1] === 'build') build = Number.parseInt(val, 10) || 0
  }
  if (!date) return null
  if (!codename) codename = treeNameForVersion(version)
  if (!title.ja) title.ja = title.en
  if (!title.de) title.de = title.en

  const body: Record<Lang, ChangeLangBody> = { en: emptyBody(), ja: emptyBody(), de: emptyBody() }
  let curLang: Lang | null = null
  let curGrp: ChangeGroup | null = null
  for (const line of rest.split('\n')) {
    const langM = line.match(/^##\s+(en|ja|de)\s*$/)
    if (langM) {
      curLang = langM[1] as Lang
      curGrp = null
      continue
    }
    const grpM = line.match(/^###\s+(New|Better|Fixed)\s*$/)
    if (grpM) {
      curGrp = grpM[1] as ChangeGroup
      continue
    }
    if (curLang && curGrp && /^-\s+/.test(line)) {
      const text = line.replace(/^-\s+/, '').trim()
      if (text) body[curLang][curGrp].push(text)
    }
  }

  const base = filename.split(/[\\/]/).pop()?.replace(/\.md$/i, '') || date
  return {
    id: `${date}:${build}:${base}`,
    date,
    version,
    codename,
    build,
    title,
    body,
  }
}

/** Sort patch-note entries newest first (version desc, date desc, build desc, id desc). */
export function sortChangelogs(entries: ChangeEntry[]): ChangeEntry[] {
  return [...entries].sort((a, b) => {
    const va = verParts(a.version)
    const vb = verParts(b.version)
    for (let i = 0; i < 3; i++) {
      if (va[i] !== vb[i]) return vb[i] - va[i]
    }
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    if (a.build !== b.build) return b.build - a.build
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}

/** One entry per day, newest day first: what came on the same day is told together, under its newest version. */
export function mergeDays(entries: ChangeEntry[]): ChangeEntry[] {
  const days = new Map<string, ChangeEntry[]>()
  for (const e of sortChangelogs(entries)) days.set(e.date, [...(days.get(e.date) || []), e])
  return [...days.values()]
    .map(list => {
      const body = { en: emptyBody(), ja: emptyBody(), de: emptyBody() }
      for (const lang of ['en', 'ja', 'de'] as const)
        for (const g of ['New', 'Better', 'Fixed'] as const)
          // a part that isn't translated is told in English, not left out
          body[lang][g] = list.flatMap(e => (e.body[lang][g].length ? e.body[lang][g] : e.body.en[g]))
      return { ...list[0], body }
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1))
}
