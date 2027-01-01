// Settings -> What's new: loads changes/*.md at build time, shows at most 3 highlight lines per card, tracks unread dot.
import { esc } from '../../core/util'
import { curLang, tx } from './lang'
import {
  formatChangeLine,
  parseChangelog,
  releaseLabel,
  sortChangelogs,
  splitChangeLines,
  type ChangeEntry,
  type ChangeLangBody,
} from './changelog'

const SEEN_KEY = 'dp-seen-change'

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

/** Crisp original square-pixel release pictures (16x16 grid): tree, sprout, branch, leaf, spark. */
const RELEASE_ART: readonly string[] = [
  // Alder / pixel tree
  '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="6" y="2" width="4" height="2" fill="currentColor" opacity=".85"/>' +
    '<rect x="4" y="4" width="8" height="2" fill="currentColor"/>' +
    '<rect x="3" y="6" width="10" height="3" fill="currentColor"/>' +
    '<rect x="5" y="9" width="6" height="2" fill="currentColor" opacity=".9"/>' +
    '<rect x="7" y="10" width="2" height="4" fill="var(--acc-ink)"/>' +
    '<rect x="5" y="14" width="6" height="1" fill="var(--mut)"/>' +
    '</svg>',
  // Pixel branch & buds
  '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="7" y="2" width="2" height="12" fill="var(--mut)"/>' +
    '<rect x="3" y="4" width="4" height="2" fill="currentColor"/>' +
    '<rect x="9" y="6" width="4" height="2" fill="var(--acc-ink)"/>' +
    '<rect x="4" y="9" width="3" height="2" fill="currentColor" opacity=".85"/>' +
    '<rect x="9" y="11" width="3" height="2" fill="currentColor" opacity=".7"/>' +
    '</svg>',
  // Pixel twin leaves
  '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="7" y="4" width="2" height="10" fill="var(--mut)"/>' +
    '<rect x="3" y="5" width="4" height="3" fill="currentColor"/>' +
    '<rect x="4" y="4" width="2" height="1" fill="currentColor"/>' +
    '<rect x="9" y="7" width="4" height="3" fill="var(--acc-ink)"/>' +
    '<rect x="10" y="6" width="2" height="1" fill="var(--acc-ink)"/>' +
    '</svg>',
  // Pixel sprout
  '<svg viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">' +
    '<rect x="7" y="7" width="2" height="6" fill="var(--mut)"/>' +
    '<rect x="4" y="4" width="3" height="3" fill="var(--acc-ink)"/>' +
    '<rect x="9" y="5" width="3" height="3" fill="currentColor"/>' +
    '<rect x="4" y="13" width="8" height="1" fill="var(--mut)"/>' +
    '</svg>',
]

function artFor(entry: ChangeEntry, idx: number): string {
  if (entry.codename) return RELEASE_ART[0]
  return RELEASE_ART[(idx % (RELEASE_ART.length - 1)) + 1]
}

/** "0.4 Cedar": what runs here. */
export const releaseName = () => (ENTRIES[0] ? releaseLabel(ENTRIES[0]) : '')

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

function pickBody(entry: ChangeEntry): ChangeLangBody {
  const lang = curLang()
  const b = entry.body[lang]
  const en = entry.body.en
  const hasAny = b.New.length + b.Better.length + b.Fixed.length > 0
  if (!hasAny) return en
  return {
    New: b.New.length ? b.New : en.New,
    Better: b.Better.length ? b.Better : en.Better,
    Fixed: b.Fixed.length ? b.Fixed : en.Fixed,
  }
}

function renderCard(entry: ChangeEntry, idx: number): string {
  const lang = curLang()
  const title = entry.title[lang] || entry.title.en
  const badge = releaseLabel(entry)
  const { highlights, rest, restCount } = splitChangeLines(pickBody(entry))
  const isLatest = idx === 0

  const hiHtml =
    '<ul class="wnHi">' +
    highlights
      .map(
        h =>
          '<li><span class="wnGrpTag wn-' +
          h.group.toLowerCase() +
          '">' +
          esc(tx(h.group)) +
          '</span><span class="wnLine">' +
          formatChangeLine(h.text) +
          '</span></li>',
      )
      .join('') +
    '</ul>'

  const moreHtml = restCount
    ? '<details class="wnMore"><summary>' +
      '<span>' +
      esc(tx('All changes')) +
      ' <small>(' +
      restCount +
      ')</small></span><i class="wnArr" aria-hidden="true">›</i></summary><div class="wnMoreBody">' +
      rest
        .map(
          r =>
            '<div class="wnGrp"><div class="wnGrpTag wn-' +
            r.group.toLowerCase() +
            '">' +
            esc(tx(r.group)) +
            '</div><ul>' +
            r.lines.map(l => '<li>' + formatChangeLine(l) + '</li>').join('') +
            '</ul></div>',
        )
        .join('') +
      '</div></details>'
    : ''

  return (
    '<article class="wnCard' +
    (isLatest ? ' latest' : '') +
    '">' +
    '<div class="wnArt">' +
    artFor(entry, idx) +
    '</div>' +
    '<div class="wnMain">' +
    '<header class="wnHead">' +
    '<div class="wnMeta"><span class="wnVer">' +
    esc(badge) +
    '</span><small>' +
    esc(entry.date) +
    '</small></div>' +
    '<h4>' +
    esc(title) +
    '</h4>' +
    '</header>' +
    hiHtml +
    moreHtml +
    '</div>' +
    '</article>'
  )
}

export function whatsNewHTML(): string {
  if (!ENTRIES.length) {
    return '<p class="hint">' + esc(tx('No updates yet.')) + '</p>'
  }
  const latest = renderCard(ENTRIES[0], 0)
  const older = ENTRIES.slice(1)
  return (
    '<div class="wnList wide">' +
    latest +
    (older.length
      ? '<div class="wnGrid">' + older.map((e, i) => renderCard(e, i + 1)).join('') + '</div>'
      : '') +
    '</div>'
  )
}
