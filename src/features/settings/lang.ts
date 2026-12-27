// Live UI localisation applier (English, Japanese, German — Phase 10).
import { langId, localeTag, tr, type Lang, type MsgKey } from '../../core/i18n'
import { S } from '../../core/state'
import { txt } from '../../core/texts'
import { $, q } from '../../core/util'

export const curLang = (): Lang => langId(S.set.lang)
export const t = (key: MsgKey, params?: Record<string, string | number>) => tr(curLang(), key, params)
/** The app's own sentences, written in English where they are used and translated in core/texts.ts. */
export const tx = (en: string, params?: Record<string, string | number>) => txt(curLang(), en, params)

/** Apply the active language to static shell labels, document lang, and the locale-formatted date. */
export function applyLang() {
  const lang = curLang()
  document.documentElement.lang = lang

  const dt = new Date()
  const dateEl = $('date')
  if (dateEl) {
    dateEl.textContent = dt.toLocaleDateString(localeTag(lang), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  }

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
