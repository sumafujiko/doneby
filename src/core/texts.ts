// The app's sentences in Japanese and German, looked up by their English text (English itself needs no entry).
// Code writes tx('Load') and this file holds what that says in the other languages, so a new text only needs one
// line here. tests/texts.test.ts fails when a text in src has no line, or a {placeholder} went missing.
// Pure, zero-DOM. The older short labels with their own keys live in i18n.ts.
import type { Lang } from './i18n'

/** English text → [Japanese, German]. Words in {braces} are filled in and stay as they are. */
export const TEXTS: Record<string, readonly [string, string]> = {}

/** An English text in `lang`, with `{param}` tokens filled in. A text without a translation stays English. */
export function txt(lang: Lang, en: string, params?: Record<string, string | number>): string {
  const row = lang === 'en' ? undefined : TEXTS[en]
  let s = row ? row[lang === 'ja' ? 0 : 1] : en
  if (params) for (const [k, v] of Object.entries(params)) s = s.replaceAll('{' + k + '}', String(v))
  return s
}
