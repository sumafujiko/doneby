// Settings -> What's new: loads changes/*.md at build time, renders newest first, tracks unread dot.
import { esc } from '../../core/util'
import { curLang, tx } from './lang'
import { parseChangelog, sortChangelogs, type ChangeEntry, type ChangeGroup } from './changelog'

const SEEN_KEY = 'dp-seen-change'
const GROUPS: readonly ChangeGroup[] = ['New', 'Better', 'Fixed']

const RAW_FILES = import.meta.glob('../../../changes/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const ENTRIES: ChangeEntry[] = sortChangelogs(
  Object.entries(RAW_FILES)
    .filter(([path]) => !/readme\.md$/i.test(path))
    .map(([path, raw]) => parseChangelog(raw, path))
    .filter((e): e is ChangeEntry => !!e),
)

export function latestChangeId(): string {
  return ENTRIES[0]?.id || ''
}

export function hasUnreadChanges(): boolean {
  const latest = latestChangeId()
  if (!latest) return false
  try {
    return localStorage.getItem(SEEN_KEY) !== latest
  } catch {
    return false
  }
}

export function markChangesRead(): void {
  const latest = latestChangeId()
  if (!latest) return
  try {
    localStorage.setItem(SEEN_KEY, latest)
  } catch {
    /* ignore storage limits */
  }
  syncSettingsUnreadDot()
}

/** Paint or clear the small unread square dot on the top Settings tab button. */
export function syncSettingsUnreadDot(): void {
  const tab = document.querySelector<HTMLElement>('#scrTabs [data-s="settings"]')
  if (!tab) return
  tab.classList.toggle('hasUnread', hasUnreadChanges())
}

export function whatsNewHTML(): string {
  const lang = curLang()
  if (!ENTRIES.length) {
    return '<p class="hint">' + esc(tx('No updates yet.')) + '</p>'
  }
  return (
    '<div class="wnList wide">' +
    ENTRIES.map((entry, idx) => {
      const title = entry.title[lang] || entry.title.en
      const b = entry.body[lang]
      const fallback = entry.body.en
      const groupsHtml = GROUPS.map(g => {
        const lines = b[g].length ? b[g] : fallback[g]
        if (!lines.length) return ''
        return (
          '<div class="wnGrp"><div class="wnGrpTag wn-' +
          g.toLowerCase() +
          '">' +
          esc(tx(g)) +
          '</div><ul>' +
          lines.map(l => '<li>' + esc(l) + '</li>').join('') +
          '</ul></div>'
        )
      }).join('')
      return (
        '<article class="wnCard' +
        (idx === 0 ? ' latest' : '') +
        '">' +
        '<header class="wnHead">' +
        '<div><h4>' +
        esc(title) +
        '</h4><small>' +
        esc(entry.date) +
        '</small></div>' +
        '<span class="wnVer">v' +
        esc(entry.version) +
        (entry.build ? ' · #' + entry.build : '') +
        '</span>' +
        '</header>' +
        groupsHtml +
        '</article>'
      )
    }).join('') +
    '</div>'
  )
}
