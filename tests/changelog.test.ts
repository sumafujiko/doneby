// Patch notes parser and changes/ file validation (src/features/settings/changelog.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { parseChangelog, sortChangelogs } from '../src/features/settings/changelog.ts'

test('every changes/*.md file (except README.md) parses, with English in it', () => {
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
    // Japanese and German wait: What's new shows the English lines there
    assert.ok(entry!.title.en, f + ' missing title.en')
    const { New, Better, Fixed } = entry!.body.en
    assert.ok(New.length + Better.length + Fixed.length > 0, f + ' has no English lines')
    return entry!
  })
  const sorted = sortChangelogs(parsed)
  assert.ok(sorted[0].date >= sorted[sorted.length - 1].date)
  if (sorted[0].date === sorted[1]?.date) {
    assert.ok(sorted[0].build >= sorted[1].build, 'same-day builds sort newest first')
  }
})
