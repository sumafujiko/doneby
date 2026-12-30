// Live UI localisation applier (English, Japanese, German — Phase 10).
import { langId, localeTag, tr, type Lang, type MsgKey } from '../../core/i18n'
import { S } from '../../core/state'
import { TEXTS, txt } from '../../core/texts'
import { $, q } from '../../core/util'
import { localiseBuiltins } from './builtins'

export const curLang = (): Lang => langId(S.set.lang)
export const t = (key: MsgKey, params?: Record<string, string | number>) => tr(curLang(), key, params)
/** The app's own sentences, written in English where they are used and translated in core/texts.ts. */
export const tx = (en: string, params?: Record<string, string | number>) => txt(curLang(), en, params)

/** A date as "Tue, 15 Dec", in the app's language. */
export const shortDay = (d: Date) =>
  d.toLocaleDateString(localeTag(curLang()), { weekday: 'short', day: 'numeric', month: 'short' })

/** The page's own labels (index.html): each keeps its English, so it can change language and back. */
let statics: { en: string; was: string; get: () => string; set: (s: string) => void }[] | null = null
function collectStatic() {
  const out: NonNullable<typeof statics> = []
  const add = (text: string, get: () => string, set: (s: string) => void) => {
    // a leading symbol stays ("✓ use this plan today")
    const [, mark, en] = /^([^\p{L}+]*)(.*)$/su.exec(text.trim())!
    if (TEXTS[en]) out.push({ en, was: get(), get, set: s => set(mark + s) })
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
  document.documentElement.lang = lang
  localiseBuiltins()
  applyStatic()

  const lv = $('lvB')
  if (lv) {
    lv.innerHTML =
      '<span class="sl2">//</span> ' +
      t('planTitle') +
      ' <span class="lvI" aria-hidden="true">&#8801; ' +
      t('listBtn') +
      '</span>'
  }
  const edB = q('#modeSw [data-m="edit"]')
  if (edB) edB.innerHTML = '<i aria-hidden="true"></i>' + t('editMode')
  const plB = q('#modeSw [data-m="play"]')
  if (plB) plB.innerHTML = '<i aria-hidden="true"></i>' + t('playMode')

  const zFit = q('#zoomSw [data-z="fit"]')
  if (zFit) zFit.textContent = t('scaleActivity')
  const zHour = q('#zoomSw [data-z="hour"]')
  if (zHour) zHour.textContent = t('scaleDay')
  const zDay = q('#zoomSw [data-z="day"]')
  if (zDay) zDay.textContent = t('scale24h')
  document
    .querySelectorAll<HTMLElement>('#sideSw button')
    .forEach(b => (b.textContent = tx(b.dataset.v === 'tree' ? 'tree' : 'compact')))
  const fSw = document.getElementById('freeSw')
  if (fSw) fSw.textContent = t('freeTime')

  const backTop = document.getElementById('backTodayTop')
  if (backTop) backTop.textContent = '↑ ' + t('backToToday')

  const rst = $('rstT')
  if (rst) rst.innerHTML = '&#8634; ' + t('resetToday')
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
