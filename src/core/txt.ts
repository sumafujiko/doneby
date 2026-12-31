// An English text in the app's language. Pure, zero-DOM. The sentences themselves are in texts.ts, which only loads
// for Japanese and German (features/settings/lang.ts); until then a text is English.
import type { Lang } from './i18n'
import { NAMES } from './names'

type Table = Record<string, readonly [string, string]>
let table: Table = NAMES
let loaded = false

/** The sentences are here: from now on every text can be translated. */
export function useTexts(texts: Table) {
  table = { ...NAMES, ...texts }
  loaded = true
}
export const textsLoaded = () => loaded
/** Does this text have a translation? */
export const hasText = (en: string) => en in table

/** An English text in `lang`, with `{param}` tokens filled in. A text without a translation stays English. */
export function txt(lang: Lang, en: string, params?: Record<string, string | number>): string {
  const row = lang === 'en' ? undefined : table[en]
  let s = row ? row[lang === 'ja' ? 0 : 1] : en
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll('{' + k + '}', String(v))
  return s
}
