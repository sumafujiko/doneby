// Book title search and suggested quick tags tests.
import './load.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const { bookSearchUrl, isBookActivity, parseBookResults } =
  (await import('../src/core/books.ts')) as typeof import('../src/core/books')
const { DEF, EXTRAS } = (await import('../src/core/content.ts')) as typeof import('../src/core/content')
const { quickTagsFor, suggestedTags } =
  (await import('../src/core/tags.ts')) as typeof import('../src/core/tags')

test('isBookActivity recognises reading activities and custom book fields', () => {
  assert.equal(isBookActivity('read', 'Reading'), true)
  assert.equal(isBookActivity('fun-reading', 'Fun reading'), true)
  assert.equal(isBookActivity('custom', 'Evening book'), true)
  assert.equal(isBookActivity('custom', '読書'), true)
  assert.equal(isBookActivity('custom', 'Study', true), true)
  assert.equal(isBookActivity('gym', 'Gym', false), false)
})

test('bookSearchUrl targets Open Library search API cleanly', () => {
  const url = bookSearchUrl('Dune Frank Herbert')
  assert.ok(url.startsWith('https://openlibrary.org/search.json?q=Dune%20Frank%20Herbert'))
  assert.ok(url.includes('fields=key,title,author_name,first_publish_year'))
})

test('parseBookResults cleans, deduplicates, and builds Open Library URLs', () => {
  const hits = parseBookResults({
    docs: [
      { key: '/works/OL893414W', title: 'Dune', author_name: ['Frank Herbert'], first_publish_year: 1965 },
      { key: '/works/OL999999W', title: 'dune', author_name: ['Frank Herbert'], first_publish_year: 1965 },
      {
        key: '/works/OL1W',
        title: 'Norwegian Wood',
        author_name: ['Haruki Murakami'],
        first_publish_year: 1987,
      },
      { key: 'bad-key', title: 'Missing slash' },
      { key: '/works/OL2W', title: '' },
    ],
  })
  assert.equal(hits.length, 2)
  assert.deepEqual(hits[0], {
    key: '/works/OL893414W',
    title: 'Dune',
    author: 'Frank Herbert',
    year: 1965,
    url: 'https://openlibrary.org/works/OL893414W',
  })
  assert.equal(hits[1].url, 'https://openlibrary.org/works/OL1W')
})

test('every built-in activity has suggested quick tags and quickTagsFor merges user tags first without duplicates', () => {
  const allIds = [...Object.keys(DEF), ...EXTRAS.map(x => x.id!)]
  for (const id of allIds) {
    const sug = suggestedTags(id)
    assert.ok(sug.length >= 2, `built-in ${id} should have suggested quick tags`)
  }
  const readSug = suggestedTags('read')
  assert.ok(readSug.some(x => x.t === 'Lo-fi' && x.u?.includes('youtube.com')))

  const merged = quickTagsFor(
    [{ t: 'Dune', u: 'https://openlibrary.org/works/OL893414W' }, { t: 'lo-fi' }],
    'read',
  )
  assert.equal(merged[0].t, 'Dune')
  assert.equal(merged[1].t, 'lo-fi')
  // Lo-fi should not be duplicated case-insensitively, while other suggested links stay available
  assert.equal(merged.filter(x => x.t.toLowerCase() === 'lo-fi').length, 1)
  assert.ok(merged.some(x => x.t === 'ッツ Reader'))
})
