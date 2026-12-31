// Patch notes parser and changes/ file validation (src/features/settings/changelog.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { parseChangelog, sortChangelogs } from '../src/features/settings/changelog.ts'

test('every changes/*.md file (except README.md) parses cleanly in en, ja, and de', () => {
  const files = readdirSync('changes', { recursive: true }).filter(
    f => f.endsWith('.md') && !/^readme\.md$/i.test(f),
  )
  assert.ok(files.length >= 3, 'expected Dec 30, Dec 31 backfill, and current round files')
  const parsed = files.map(f => {
    const raw = readFileSync('changes/' + f, 'utf8')
    const entry = parseChangelog(raw, f)
    assert.ok(entry, 'failed to parse ' + f)
    assert.match(entry!.date, /^\d{4}-\d{2}-\d{2}$/, f + ' date format')
    assert.ok(entry!.version.length > 0, f + ' version')
    for (const lang of ['en', 'ja', 'de'] as const) {
      assert.ok(entry!.title[lang].length > 0, `${f} missing title.${lang}`)
      const count =
        entry!.body[lang].New.length + entry!.body[lang].Better.length + entry!.body[lang].Fixed.length
      assert.ok(count > 0, `${f} missing bullets for ${lang}`)
    }
    return entry!
  })
  const sorted = sortChangelogs(parsed)
  assert.ok(sorted[0].date >= sorted[sorted.length - 1].date)
  if (sorted[0].date === sorted[1]?.date) {
    assert.ok(sorted[0].build >= sorted[1].build, 'same-day builds sort newest first')
  }
})
