// Internationalisation dictionary completeness & interpolation tests (Phase 10).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DICTS, LANG_IDS, langId, localeTag, tr, type MsgKey } from '../src/core/i18n.ts'

test('every translated label has a known key, some text and the same placeholders', () => {
  assert.deepEqual(LANG_IDS, ['en', 'ja', 'de'])
  const keys = (Object.keys(DICTS.en) as MsgKey[]).sort()
  assert.ok(keys.length >= 60)
  const placeholders = (s: string) => [...s.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map(m => m[0]).sort()
  for (const lang of LANG_IDS) {
    for (const key of Object.keys(DICTS[lang]) as MsgKey[]) {
      assert.ok(keys.includes(key), `${lang}.${key} is a known label`)
      const val = DICTS[lang][key]!
      assert.ok(val.trim().length > 0, `${lang}.${key} is non-empty`)
      assert.deepEqual(
        placeholders(val),
        placeholders(DICTS.en[key]),
        `${lang}.${key} preserves placeholder tokens`,
      )
    }
  }
})

test('milestone keys exist across en/ja/de with expected English tagline', () => {
  const milestoneKeys: MsgKey[] = [
    'tomorrow',
    'backToToday',
    'planTomorrow',
    'startDay',
    'emptyGroup',
    'separateMember',
    'ungroup',
    'landingTagline',
    'replayOnboarding',
    'skipOnboarding',
  ]
  assert.equal(tr('en', 'landingTagline'), 'Get your day done.')
  for (const k of milestoneKeys) {
    for (const lang of LANG_IDS) {
      assert.ok(tr(lang, k).trim().length > 0, `${lang}.${k} non-empty`)
    }
  }
})

test('tr interpolates parameters and falls back safely for unknown language codes', () => {
  assert.equal(langId('ja'), 'ja')
  assert.equal(langId('de'), 'de')
  assert.equal(langId('fr'), 'en')
  assert.equal(localeTag('ja'), 'ja-JP')
  assert.equal(localeTag('de'), 'de-DE')
  assert.equal(tr('en', 'doneCount', { n: 2, m: 5 }), '2/5 done')
  assert.equal(tr('ja', 'doneCount', { n: 2, m: 5 }), '2/5 完了')
  assert.equal(tr('de', 'doneCount', { n: 2, m: 5 }), '2/5 erledigt')
})
