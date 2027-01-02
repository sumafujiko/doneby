// Patch notes parser and changes/ file validation (src/features/settings/changelog.ts).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import {
  formatChangeLine,
  mergeDays,
  parseChangelog,
  releaseLabel,
  sortChangelogs,
  splitChangeLines,
  treeNameForVersion,
} from '../src/features/settings/changelog.ts'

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
  if (sorted[0].version === sorted[1]?.version && sorted[0].date === sorted[1]?.date) {
    assert.ok(sorted[0].build >= sorted[1].build, 'same-day same-version builds sort newest first')
  }
})

test('A-Z tree names, bold rendering, 3-line highlight split, and English-only fallback work', () => {
  assert.equal(treeNameForVersion('0.1.0'), '')
  assert.equal(treeNameForVersion('0.2.0'), 'Alder')
  assert.equal(treeNameForVersion('0.3.0'), 'Birch')
  assert.equal(treeNameForVersion('0.4.0'), 'Cedar')
  assert.equal(releaseLabel({ version: '0.2.0', codename: '' }), 'Alder · 0.2')
  assert.equal(releaseLabel({ version: '0.1.0', codename: '' }), '0.1')
  assert.equal(
    formatChangeLine('Added **Notebook** & <script>'),
    'Added <strong>Notebook</strong> &amp; &lt;script&gt;',
  )

  const sample = `---
date: 2026-12-31
version: 0.2.0
build: 6
title:
  en: Small fixes
---

## en

### New
- Main new thing
- Extra new thing

### Better
- Main improvement
- Extra improvement

### Fixed
- Main fix
`
  const parsed = parseChangelog(sample, 'changes/2026-12-31-sample.md')!
  assert.equal(parsed.codename, 'Alder')
  assert.equal(parsed.title.ja, 'Small fixes')
  assert.equal(parsed.title.de, 'Small fixes')
  const { highlights, restCount } = splitChangeLines(parsed.body.en)
  assert.equal(highlights.length, 3)
  assert.equal(restCount, 2)
})

test('several updates on one day are one card: newest version on it, nothing left out', () => {
  const file = (date: string, version: string, build: number, en: string, ja = '') =>
    parseChangelog(
      `---\ndate: ${date}\nversion: ${version}\nbuild: ${build}\ntitle:\n  en: Round ${build}\n---\n\n## en\n\n${en}\n${ja}`,
      `changes/${date}-${build}.md`,
    )!
  const days = mergeDays([
    file('2031-05-01', '0.8.0', 20, '### New\n- Old day'),
    file(
      '2031-05-02',
      '0.8.1',
      21,
      '### New\n- First\n- First too\n### Fixed\n- A fix',
      '## ja\n### New\n- 最初',
    ),
    file('2031-05-02', '0.9.0', 22, '### New\n- Second\n### Better\n- Smoother'),
  ])
  assert.deepEqual(
    days.map(d => [d.date, d.version, d.title.en]),
    [
      ['2031-05-02', '0.9.0', 'Round 22'],
      ['2031-05-01', '0.8.0', 'Round 20'],
    ],
  )
  const { highlights, restCount } = splitChangeLines(days[0].body.en)
  assert.deepEqual(
    highlights.map(h => h.text),
    ['Second', 'Smoother', 'A fix'],
  )
  assert.equal(restCount, 2)
  assert.deepEqual(days[0].body.ja.New, ['Second', '最初'])
})

test('0.10 is newer than 0.9', () => {
  const file = (version: string) =>
    parseChangelog(
      `---\ndate: 2031-05-02\nversion: ${version}\nbuild: 1\ntitle:\n  en: x\n---\n\n## en\n\n### New\n- ${version}\n`,
      version + '.md',
    )!
  assert.deepEqual(
    sortChangelogs(['0.9.0', '0.10.0', '0.9.1', '0.11.0', '0.2.0'].map(file)).map(e => e.version),
    ['0.11.0', '0.10.0', '0.9.1', '0.9.0', '0.2.0'],
  )
  assert.equal(releaseLabel({ version: '0.10.0', codename: '' }), 'Ivy · 0.10')
})
