// Free book title search via Open Library (CORS-enabled, no API key required). Pure parser + fetch helper.
export interface BookHit {
  key: string
  title: string
  author?: string
  year?: number
  url: string
}

const BOOK_IDS = new Set(['read', 'fun-reading'])
const BOOK_TITLE_RE = /\b(?:read(?:ing)?|books?|novel|manga|lesen|buch|bücher)\b|読書|本/i

/** True when an activity is book/reading related and should offer title search. */
export function isBookActivity(modId: string, name = '', hasBookField = false): boolean {
  return hasBookField || BOOK_IDS.has(modId) || BOOK_TITLE_RE.test(name)
}

/** Open Library search URL (free, CORS: *, no key). */
export function bookSearchUrl(query: string, limit = 6): string {
  return (
    'https://openlibrary.org/search.json?q=' +
    encodeURIComponent(query.trim()) +
    '&limit=' +
    limit +
    '&fields=key,title,author_name,first_publish_year'
  )
}

/** Parse and deduplicate Open Library search JSON into clean BookHit items. */
export function parseBookResults(json: unknown): BookHit[] {
  const docs = (json as { docs?: unknown[] })?.docs
  if (!Array.isArray(docs)) return []
  const out: BookHit[] = []
  const seen = new Set<string>()
  for (const raw of docs) {
    const d = raw as {
      key?: unknown
      title?: unknown
      author_name?: unknown
      first_publish_year?: unknown
    }
    const title = typeof d?.title === 'string' ? d.title.trim() : ''
    const key = typeof d?.key === 'string' && d.key.startsWith('/') ? d.key : ''
    if (!title || !key) continue
    const author =
      Array.isArray(d.author_name) && typeof d.author_name[0] === 'string'
        ? d.author_name[0].trim()
        : undefined
    const year =
      typeof d.first_publish_year === 'number' && isFinite(d.first_publish_year)
        ? d.first_publish_year
        : undefined
    const sig = title.toLowerCase() + '|' + (author || '').toLowerCase()
    if (seen.has(sig)) continue
    seen.add(sig)
    out.push({
      key,
      title,
      ...(author ? { author } : {}),
      ...(year ? { year } : {}),
      url: 'https://openlibrary.org' + key,
    })
  }
  return out
}

/** Search Open Library by title/author. Throws on network/HTTP failure (except AbortError which callers handle). */
export async function searchBooks(query: string, signal?: AbortSignal): Promise<BookHit[]> {
  const q = query.trim()
  if (q.length < 2) return []
  const res = await fetch(bookSearchUrl(q), {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  return parseBookResults(await res.json())
}
