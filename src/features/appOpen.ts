// The "Open" button of a task: one tap to its app or page. What it opens and how is worked out in core/appLinks.ts.
import { show } from '../fx/fold'
import { launch, openFor, platformOf, toLink, type Launch } from '../core/appLinks'
import { KIT } from '../core/content'
import { moduleIdOf, userModule } from '../core/modules'
import { info, title } from '../core/plan'
import { S } from '../core/state'
import { save } from '../core/store'
import { asEntry, tagKey, tagOf } from '../core/tags'
import type { Item } from '../core/types'
import { putTag } from '../core/useTags'
import { esc } from '../core/util'
import { keepClear } from '../fx/place'
import { tx } from './settings/lang'

export const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints)

/** The link on the task itself: with a tag (a book) it is the tag's, so the next time it is there already. */
const ownLink = (it: Item) => tagOf(S.set.tags, it)?.u || it.tagUrl

export function targetOf(it: Item) {
  const id = moduleIdOf(it),
    shipped = new Set(Object.values(KIT).flatMap(l => l.map(([, u]) => u))),
    book = String(it.values?.book || '')
      .trim()
      .toLowerCase()
  return openFor({
    title: title(it),
    note: it.d || info(it).d,
    activity: id,
    link: ownLink(it),
    linkName: tagOf(S.set.tags, it)?.t,
    book: book
      ? (S.set.tags?.[tagKey(it, title(it))] || []).map(asEntry).find(e => e.t.toLowerCase() === book)
      : null,
    // the reading links every activity comes with say nothing about this task
    links: userModule(id)?.links?.filter(l => /^https?:/i.test(l.url) && !shipped.has(l.url)),
  })
}
const launchOf = (it: Item): Launch | null => {
  const t = targetOf(it)
  return t && launch(t, platform)
}
/** For a render key: changes when the button would. */
export const openKey = (it: Item) => launchOf(it)?.href || ''

/** The button, or '' when there is nothing to open. A link straight into an app stays in this tab: a new one would
 *  be left behind empty. */
export function openHTML(it: Item, cls = '') {
  const l = launchOf(it)
  if (!l) return ''
  return (
    '<a class="openB ' +
    cls +
    '" href="' +
    esc(l.href) +
    '"' +
    (l.web ? ' data-web="' + esc(l.web) + '"' : ' target="_blank"') +
    ' rel="noopener" aria-label="' +
    esc(tx('Open {name}', { name: l.name })) +
    '">' +
    // a long name is shortened, never the word beside it
    tx('Open {name}', { name: '|' })
      .split('|')
      .map(w => esc(w.trim()))
      .map(w => (w ? '<span>' + w + '</span>' : ''))
      .join('<span class="oName">' + esc(l.name) + '</span>') +
    '<span class="oGo" aria-hidden="true">↗</span></a>'
  )
}
export function bindOpen(root: HTMLElement, then?: () => void) {
  root.querySelectorAll<HTMLAnchorElement>('.openB').forEach(a => {
    a.onclick = e => {
      e.stopPropagation()
      if (a.dataset.web) offerWeb(a.dataset.web)
      // after the link has been followed
      if (then) setTimeout(then, 0)
    }
  })
}

/** A link into an app says nothing when the app isn't there. Still on this page a moment later: offer the web page. */
function offerWeb(web: string) {
  let left = false
  const gone = () => {
    if (document.visibilityState === 'hidden') left = true
  }
  const bye = () => (left = true)
  document.addEventListener('visibilitychange', gone)
  addEventListener('pagehide', bye)
  setTimeout(() => {
    document.removeEventListener('visibilitychange', gone)
    removeEventListener('pagehide', bye)
    if (left) return
    document.getElementById('snipToast')?.remove()
    const el = document.createElement('div')
    el.id = 'snipToast'
    el.className = 'snipToast webToast'
    el.setAttribute('role', 'status')
    el.innerHTML =
      '<span>' +
      esc(tx('The app didn’t open?')) +
      '</span><a href="' +
      esc(web) +
      '" target="_blank" rel="noopener">' +
      esc(tx('Open {name}', { name: 'AnkiWeb' })) +
      '</a>'
    document.body.append(el)
    keepClear(el)
    el.querySelector('a')!.onclick = () => el.remove()
    setTimeout(() => el.remove(), 9000)
  }, 2200)
}

// ---- in the task's sheet ----
export const linkHTML = (it: Item) =>
  '<div class="lab">' +
  esc(tx('app or page')) +
  '</div><div class="linkBox"><input id="eLink" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' +
  esc(tx('paste a link')) +
  '" aria-label="' +
  esc(tx('Link of {name}', { name: title(it) })) +
  '" value="' +
  esc(ownLink(it) || '') +
  '"><span id="eOpen"></span></div><p class="hint" id="eLinkWhy" role="status" hidden></p>'

export function bindLink(root: HTMLElement, it: Item, changed: () => void) {
  const inp = root.querySelector<HTMLInputElement>('#eLink')!,
    at = root.querySelector<HTMLElement>('#eOpen')!,
    why = root.querySelector<HTMLElement>('#eLinkWhy')!
  const paint = () => {
    at.innerHTML = openHTML(it)
    bindOpen(at)
    const anki = targetOf(it)?.app === 'anki' && platform === 'android'
    why.textContent = anki ? tx('AnkiDroid opens on its list of cards. Your decks are in its menu ☰.') : ''
    show(why, anki)
  }
  inp.onchange = () => {
    const v = inp.value.trim(),
      u = toLink(v)
    if (v && !u) {
      why.textContent = tx('That is not a web address. It looks like https://example.com')
      show(why, true)
      return
    }
    const tag = tagOf(S.set.tags, it)
    if (tag) putTag(it, { t: tag.t, u })
    else if (u) it.tagUrl = u
    else delete it.tagUrl
    if (u) inp.value = u
    save()
    changed()
    paint()
  }
  inp.onkeydown = e => {
    if (e.key === 'Enter') inp.blur()
  }
  paint()
}
