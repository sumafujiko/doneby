import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appIn, launch, nameOf, openFor, platformOf, toLink } from '../src/core/appLinks.ts'

const name = (title: string) => appIn(title)?.name

test('the obvious app is read from the name of a task, in whole words', () => {
  assert.equal(name('Anki'), 'Anki')
  assert.equal(name('20 anki cards'), 'Anki')
  assert.equal(name('アンキをやる'), 'Anki')
  assert.equal(name('YouTubeを見る'), 'YouTube')
  assert.equal(name('Lesson on Duolingo, then Netflix'), 'Duolingo')
  assert.equal(name('YouTube Music while cooking'), 'YouTube Music')
  for (const no of [
    'Anking',
    'Walk',
    'A notion of time',
    'No YouTube',
    'evening without Netflix',
    'YouTubeを見ない',
    'kein YouTube',
  ])
    assert.equal(name(no), undefined, no)
})

test('its own link comes first, then one written in it, the app in its name, and its activity', () => {
  const links = [{ name: 'Course page', url: 'https://example.com/course' }]
  assert.equal(openFor({ title: 'Anki', link: 'https://example.com/x' })?.url, 'https://example.com/x')
  assert.equal(
    openFor({ title: 'Reading', book: { t: 'A book', u: 'https://example.com/b' } })?.url,
    'https://example.com/b',
  )
  assert.equal(openFor({ title: 'Watch', note: 'see (https://youtu.be/abc).' })?.url, 'https://youtu.be/abc')
  assert.equal(openFor({ title: 'Watch https://youtu.be/abc' })?.name, 'YouTube')
  assert.equal(openFor({ title: 'YouTube course', links })?.name, 'YouTube')
  assert.equal(openFor({ title: 'Course', links })?.name, 'Course page')
  assert.equal(openFor({ title: 'Vocabulary', activity: 'anki' })?.app, 'anki')
  assert.equal(
    openFor({ title: 'Reading', link: 'https://example.com/b', linkName: 'A book' })?.name,
    'A book',
  )
  // nothing known: no button
  assert.equal(openFor({ title: 'Reading', activity: 'read' }), null)
  assert.equal(openFor({ title: 'Walk', link: 'javascript:alert(1)' }), null)
})

test('a typed link gets its https, and only web links are taken', () => {
  assert.equal(toLink('youtube.com/feed'), 'https://youtube.com/feed')
  assert.equal(toLink(' https://example.com/a '), 'https://example.com/a')
  for (const no of [
    '',
    'my book',
    'book',
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///a.b',
    'https://a:b@example.com',
    'https://.',
  ])
    assert.equal(toLink(no), undefined, no)
  assert.equal(nameOf('https://www.youtube.com/watch?v=1'), 'YouTube')
  assert.equal(nameOf('https://www.example.com/a'), 'example.com')
})

test('Anki opens the way each machine allows, always with a page to fall back to', () => {
  const anki = appIn('Anki')!
  const a = launch(anki, 'android')
  // Chrome's own form; the only link AnkiDroid takes from a browser
  assert.match(
    a.href,
    /^intent:\/\/x-callback-url\/browser#Intent;scheme=anki;package=com\.ichi2\.anki;S\.browser_fallback_url=https%3A%2F%2Fankiweb\.net%2Fdecks;end$/,
  )
  assert.deepEqual(launch(anki, 'ios'), {
    name: 'Anki',
    href: 'anki://x-callback-url/sync',
    web: 'https://ankiweb.net/decks',
  })
  // a computer has no way into the Anki program: the button says what it opens
  assert.deepEqual(launch(anki, 'pc'), { name: 'AnkiWeb', href: 'https://ankiweb.net/decks' })
  for (const on of ['android', 'ios', 'pc'] as const)
    assert.match(launch(appIn('YouTube')!, on).href, /^https:/)
})

test('which machine it is', () => {
  assert.equal(platformOf('Mozilla/5.0 (Linux; Android 15; A059P) Chrome/140 Mobile'), 'android')
  assert.equal(platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), 'ios')
  assert.equal(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), 'ios')
  assert.equal(platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0), 'pc')
  assert.equal(platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10), 'pc')
})
