// Pure parser for patch-note files in changes/ (see changes/README.md). No DOM or Vite globals.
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
  build: number
  title: Record<Lang, string>
  body: Record<Lang, ChangeLangBody>
}

const emptyBody = (): ChangeLangBody => ({ New: [], Better: [], Fixed: [] })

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
    const kv = line.match(/^(date|version|build)\s*:\s*(.+)$/)
    if (!kv) continue
    const val = kv[2].trim().replace(/^["']|["']$/g, '')
    if (kv[1] === 'date') date = val
    else if (kv[1] === 'version') version = val
    else if (kv[1] === 'build') build = Number.parseInt(val, 10) || 0
  }
  if (!date) return null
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
    build,
    title,
    body,
  }
}

/** Sort patch-note entries newest first (date desc, build desc, id desc). */
export function sortChangelogs(entries: ChangeEntry[]): ChangeEntry[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    if (a.build !== b.build) return b.build - a.build
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0
  })
}
