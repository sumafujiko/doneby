// Live UI localisation applier (English, Japanese, German — Phase 10).
import { langId, localeTag, tr, type Lang, type MsgKey } from '../../core/i18n'
import { S } from '../../core/state'
import { savedLang } from '../../core/store'
import { hasText, textsLoaded, txt, useTexts } from '../../core/txt'
import { $, q } from '../../core/util'
import { localiseBuiltins } from './builtins'

export const curLang = (): Lang => langId(S.set.lang)
export const t = (key: MsgKey, params?: Record<string, string | number>) => tr(curLang(), key, params)
/** The app's own sentences, written in English where they are used and translated in core/texts.ts. */
export const tx = (en: string, params?: Record<string, string | number>) => txt(curLang(), en, params)

/** Load the sentences of a language, once. False when they can't be reached: the app then stays in English. */
export async function needTexts(lang: Lang): Promise<boolean> {
  if (lang === 'en' || textsLoaded()) return true
  try {
    useTexts((await import('../../core/texts')).TEXTS)
    return true
  } catch {
    return false
  }
}
// the app starts in the language it was closed in: everything that imports this file waits here
await needTexts(savedLang())

/** A date as "Tue, 15 Dec", in the app's language. */
/** Making one of these takes far longer than using it, and a page of charts writes hundreds of dates. */
const formats = new Map<string, Intl.DateTimeFormat>()
const dayIn = (d: Date, tag: string, o: Intl.DateTimeFormatOptions) => {
  // what isn't a day says so, and doesn't stop the page
  if (isNaN(+d)) return String(d)
  const k = tag + JSON.stringify(o)
  let f = formats.get(k)
  if (!f) formats.set(k, (f = new Intl.DateTimeFormat(tag, o)))
  return f.format(d)
}
export const shortDay = (d: Date) =>
  dayIn(d, localeTag(curLang()), { weekday: 'short', day: 'numeric', month: 'short' })

export const longDay = (d: Date) =>
  dayIn(d, localeTag(curLang()), { weekday: 'long', day: 'numeric', month: 'long' })

/** Only the name of the day, short. */
export const dayName = (d: Date, tag = localeTag(curLang())) => dayIn(d, tag, { weekday: 'short' })

/** The page's own labels (index.html): each keeps its English, so it can change language and back. */
let statics: { en: string; was: string; get: () => string; set: (s: string) => void }[] | null = null
function collectStatic() {
  const out: NonNullable<typeof statics> = []
  const add = (text: string, get: () => string, set: (s: string) => void) => {
    // a leading symbol stays ("✓ use this plan today")
    const [, mark, en] = /^([^\p{L}+]*)(.*)$/su.exec(text.trim())!
    if (hasText(en)) out.push({ en, was: get(), get, set: s => set(mark + s) })
  }
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const node = n as Text
    if (node.parentElement!.closest('#brand, .doneMk')) continue // the logo
    add(
      node.data.replace(/\s+/g, ' '),
      () => node.data,
      s => (node.data = s),
    )
  }
  for (const a of ['aria-label', 'title', 'placeholder'])
    document.querySelectorAll('body [' + a + ']').forEach(el =>
      add(
        el.getAttribute(a)!,
        () => el.getAttribute(a) || '',
        s => el.setAttribute(a, s),
      ),
    )
  return out
}
function applyStatic() {
  if (!textsLoaded()) return // English: the page says it already
  statics ||= collectStatic()
  for (const s of statics) {
    // changed by the app since: it says that itself
    if (s.get() !== s.was) continue
    s.set(tx(s.en))
    s.was = s.get()
  }
}

/** Apply the active language to static shell labels, built-in names and the document's language. */
export function applyLang() {
  const lang = curLang()
  // the language came from another device: the app is drawn again once its texts are here
  if (lang !== 'en' && !textsLoaded())
    void needTexts(lang).then(ok => ok && dispatchEvent(new Event('textschange')))
  document.documentElement.lang = lang
  localiseBuiltins()
  applyStatic()

  $('planH').textContent = t('planTitle')
  const backTop = document.getElementById('backTodayTop')
  if (backTop) backTop.textContent = '↑ ' + t('backToToday')

  const add = $('addBtn')
  if (add) add.textContent = t('addShort')

  const capSb = q('#capS b')
  if (capSb) capSb.textContent = t('wakeUp')
  const capEb = q('#capE b')
  // the end of the tasks reads like the logo: done/ (with a waiting cursor on the slash)
  if (capEb) capEb.innerHTML = 'done<span class="sl">/</span>'
  const capBb = q('#capB b')
  if (capBb) capBb.textContent = t('bedtime')
}
