// Internationalisation dictionary completeness & interpolation tests (Phase 10).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DICTS, LANG_IDS, langId, localeTag, tr, type MsgKey } from '../src/core/i18n.ts'

test('all three locales (en, ja, de) define every translation key with non-empty text', () => {
  assert.deepEqual(LANG_IDS, ['en', 'ja', 'de'])
  const keys = Object.keys(DICTS.en) as MsgKey[]
  assert.ok(keys.length >= 40)
  for (const lang of LANG_IDS) {
    for (const key of keys) {
      const val = DICTS[lang][key]
      assert.equal(typeof val, 'string', `${lang}.${key} is a string`)
      assert.ok(val.trim().length > 0, `${lang}.${key} is non-empty`)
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
